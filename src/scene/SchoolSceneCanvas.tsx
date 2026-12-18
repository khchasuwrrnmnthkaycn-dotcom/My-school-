import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMPUS_LANDMARKS,
  CampusLandmark,
  OVERVIEW_CAMERA,
} from './campusData';
import { createCampusMaterials } from './materialsAndTextures';
import { buildCampusScene } from './builders';

export type MapInteractionMode = 'rotate' | 'pan';
export type Building1InteriorView = 'none' | 'floor1' | 'floor2';
export type BuildingInteriorView = Building1InteriorView;

export interface CameraFlyCommand {
  cameraPos: [number, number, number];
  targetPos: [number, number, number];
  nonce: number;
}

export interface CameraZoomCommand {
  factor: number; // < 1 zooms in, > 1 zooms out
  nonce: number;
}

interface SchoolSceneCanvasProps {
  timeOfDay: number; // 0..24 hours
  selectedLandmarkId: string | null;
  showLabels: boolean;
  interactionMode: MapInteractionMode;
  b1InteriorView: BuildingInteriorView;
  b2InteriorView: BuildingInteriorView;
  cameraCommand: CameraFlyCommand;
  zoomCommand: CameraZoomCommand;
  onSelectLandmark: (id: string) => void;
}

// Pre-allocated math helpers (zero GC in animation loop)
const _projVec = new THREE.Vector3();
const _b1Center = new THREE.Vector3(-5.4, 3.5, 6);
const _b2Center = new THREE.Vector3(-1.2, 3.5, -13.5);
const _skyDay = new THREE.Color(0x87d4f7);
const _skyDawn = new THREE.Color(0xf6ad7b);
const _skyDusk = new THREE.Color(0xf28b66);
const _skyNight = new THREE.Color(0x0b1630);
const _skyCurrent = new THREE.Color();

const _sunColorDay = new THREE.Color(0xfff6e0);
const _sunColorGolden = new THREE.Color(0xffa45b);
const _sunColorNight = new THREE.Color(0x9cb8ff);
const _sunColorCurr = new THREE.Color();

const _hemiSkyDay = new THREE.Color(0xbae6fd);
const _hemiSkyNight = new THREE.Color(0x1e3a6e);
const _hemiSkyCurr = new THREE.Color();

const _hemiGroundDay = new THREE.Color(0x4d7c3f);
const _hemiGroundNight = new THREE.Color(0x0f172a);
const _hemiGroundCurr = new THREE.Color();

const _targetCamVec = new THREE.Vector3();
const _targetLookVec = new THREE.Vector3();

function computeAtmosphere(hour: number) {
  // Normalize 0..24
  const h = ((hour % 24) + 24) % 24;

  // Daylight strength: 0 at night, 1 at midday
  let dayFactor = 0;
  if (h >= 5.5 && h < 8.0) {
    dayFactor = THREE.MathUtils.smoothstep(h, 5.5, 8.0);
  } else if (h >= 8.0 && h <= 16.5) {
    dayFactor = 1;
  } else if (h > 16.5 && h <= 19.0) {
    dayFactor = 1 - THREE.MathUtils.smoothstep(h, 16.5, 19.0);
  }

  // Golden hour warm peak around 6.5 and 17.75
  const dawnPeak = Math.exp(-Math.pow((h - 6.6) / 1.0, 2));
  const duskPeak = Math.exp(-Math.pow((h - 17.75) / 1.05, 2));
  const goldenFactor = Math.min(1, dawnPeak + duskPeak);

  // Night lamp/window activation
  const nightFactor = THREE.MathUtils.clamp(1 - dayFactor * 1.25, 0, 1);

  return { h, dayFactor, goldenFactor, nightFactor };
}

export const SchoolSceneCanvas: React.FC<SchoolSceneCanvasProps> = ({
  timeOfDay,
  selectedLandmarkId,
  showLabels,
  interactionMode,
  b1InteriorView,
  b2InteriorView,
  cameraCommand,
  zoomCommand,
  onSelectLandmark,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const domElRef = useRef<HTMLCanvasElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Live refs read by animation loop without recreating scene
  const timeRef = useRef(timeOfDay);
  timeRef.current = timeOfDay;

  const selectedIdRef = useRef<string | null>(selectedLandmarkId);
  selectedIdRef.current = selectedLandmarkId;

  const showLabelsRef = useRef(showLabels);
  showLabelsRef.current = showLabels;

  const interactionModeRef = useRef<MapInteractionMode>(interactionMode);
  interactionModeRef.current = interactionMode;

  const b1InteriorViewRef = useRef<BuildingInteriorView>(b1InteriorView);
  b1InteriorViewRef.current = b1InteriorView;

  const b2InteriorViewRef = useRef<BuildingInteriorView>(b2InteriorView);
  b2InteriorViewRef.current = b2InteriorView;

  const onSelectRef = useRef(onSelectLandmark);
  onSelectRef.current = onSelectLandmark;

  const flyStateRef = useRef<{
    active: boolean;
    cam: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    cam: OVERVIEW_CAMERA.cameraPos,
    target: OVERVIEW_CAMERA.targetPos,
  });

  useEffect(() => {
    if (cameraCommand.nonce > 0) {
      flyStateRef.current = {
        active: true,
        cam: cameraCommand.cameraPos,
        target: cameraCommand.targetPos,
      };
    }
  }, [cameraCommand]);

  useEffect(() => {
    if (zoomCommand.nonce <= 0) return;
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;

    const offset = camera.position.clone().sub(controls.target);
    const currentDist = offset.length();
    if (currentDist < 0.001) return;

    const nextDist = THREE.MathUtils.clamp(
      currentDist * zoomCommand.factor,
      controls.minDistance,
      controls.maxDistance,
    );
    offset.setLength(nextDist);
    const nextCam = controls.target.clone().add(offset);

    flyStateRef.current = {
      active: true,
      cam: [nextCam.x, nextCam.y, nextCam.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
    };
  }, [zoomCommand]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (interactionMode === 'pan') {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      controls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      };
    } else {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    }
    if (domElRef.current) {
      domElRef.current.style.cursor = 'grab';
    }
  }, [interactionMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL guard
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored,
    );

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87d4f7);
    scene.fog = new THREE.FogExp2(0x87d4f7, 0.0028);

    // Studio environment reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;
    pmremGenerator.dispose();

    // Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 450);
    camera.position.set(...OVERVIEW_CAMERA.cameraPos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    domElRef.current = renderer.domElement;
    controls.target.set(...OVERVIEW_CAMERA.targetPos);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.panSpeed = 1.05;
    controls.minDistance = 5;
    controls.maxDistance = 220;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    if (interactionModeRef.current === 'pan') {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      controls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      };
    } else {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    }
    controls.update();

    const onControlStart = () => {
      flyStateRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Lighting Rig: Hemisphere + Sun/Moon Directional Key + Rim Fill
    const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x4d7c3f, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e0, 1.8);
    keyLight.position.set(48, 76, 52);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 220;
    const dShadow = 74;
    keyLight.shadow.camera.left = -dShadow;
    keyLight.shadow.camera.right = dShadow;
    keyLight.shadow.camera.top = dShadow;
    keyLight.shadow.camera.bottom = -dShadow;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc7e6ff, 0.45);
    rimLight.position.set(-55, 40, -65);
    scene.add(rimLight);

    // Night Stars & Moon Sphere
    const starCount = 260;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * (Math.PI * 0.42);
      const r = 185;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi) + 12;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xfef9c3,
      size: 1.5,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    const moonGeo = new THREE.IcosahedronGeometry(5.5, 1);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.position.set(-95, 88, -110);
    scene.add(moonMesh);

    // Build Low-Poly Campus
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { mats, nightRefs } = createCampusMaterials(maxAniso, isSoftwareGl);
    const built = buildCampusScene(scene, mats, nightRefs);

    // Store initial flag positions for wave animation
    const flagPosAttr = built.flagMesh.geometry.attributes
      .position as THREE.BufferAttribute;
    const flagBaseZ = new Float32Array(flagPosAttr.count);
    for (let i = 0; i < flagPosAttr.count; i++) {
      flagBaseZ[i] = flagPosAttr.getZ(i);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for clicking & hovering 3D buildings
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHoverCheck = 0;

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    let isDragging = false;

    const isObjectChainVisible = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      isDragging = true;
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // Dragged camera, not a click
      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(built.clickables, true);
      const visibleHit = hits.find((hit) => isObjectChainVisible(hit.object));
      if (visibleHit) {
        const lid = visibleHit.object.userData.landmarkId as string | undefined;
        if (lid) {
          onSelectRef.current(lid);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) return;
      const now = performance.now();
      if (now - lastHoverCheck < 65) return;
      lastHoverCheck = now;
      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(built.clickables, true);
      const hasVisibleHit = hits.some((hit) => isObjectChainVisible(hit.object));
      renderer.domElement.style.cursor = hasVisibleHit ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // Resize handling
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Smooth rendering loop + Software WebGL pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateLabelsProjection() {
      const w = container?.clientWidth || window.innerWidth;
      const h = container?.clientHeight || window.innerHeight;
      const visible = showLabelsRef.current;
      const selId = selectedIdRef.current;
      const b1View = b1InteriorViewRef.current;
      const b2View = b2InteriorViewRef.current;
      const showB1Rooms =
        selId === 'building_1' ||
        (selId?.startsWith('b1_') ?? false) ||
        b1View !== 'none' ||
        camera.position.distanceTo(_b1Center) < 28;
      const showB2Rooms =
        selId === 'building_2' ||
        (selId?.startsWith('b2_') ?? false) ||
        b2View !== 'none' ||
        camera.position.distanceTo(_b2Center) < 28;

      for (const lm of CAMPUS_LANDMARKS) {
        if (!lm.showFloatingLabel) continue;
        const el = labelElsRef.current[lm.id];
        if (!el) continue;

        let roomAllowed = true;
        if (lm.id.startsWith('b1_')) {
          if (!showB1Rooms) {
            roomAllowed = false;
          } else if (b1View === 'floor1') {
            roomAllowed = lm.id === 'b1_director' || lm.id === 'b1_banburi';
          } else if (b1View === 'floor2') {
            roomAllowed =
              lm.id === 'b1_classroom' ||
              lm.id === 'b1_computer_1' ||
              lm.id === 'b1_computer_2';
          }
        } else if (lm.id.startsWith('b2_')) {
          if (!showB2Rooms) {
            roomAllowed = false;
          } else if (b2View === 'floor1') {
            roomAllowed =
              lm.id === 'b2_library' ||
              lm.id === 'b2_sci_lab' ||
              lm.id === 'b2_sci_media';
          } else if (b2View === 'floor2') {
            roomAllowed =
              lm.id === 'b2_m3' ||
              lm.id === 'b2_m4' ||
              lm.id === 'b2_m5' ||
              lm.id === 'b2_m6' ||
              lm.id === 'b2_buddhism';
          }
        }

        if (!visible || !roomAllowed) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        _projVec.set(lm.labelPos[0], lm.labelPos[1], lm.labelPos[2]);
        _projVec.project(camera);

        const inFront = _projVec.z < 1 && _projVec.z > -1;
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;

        const inBounds =
          inFront && sx > 44 && sx < w - 44 && sy > 32 && sy < h - 32;

        if (!inBounds) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        } else {
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
        }
      }
    }

    function tick() {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // 1. Update Day/Night Atmosphere
      const { h, dayFactor, goldenFactor, nightFactor } = computeAtmosphere(
        timeRef.current,
      );

      if (dayFactor > 0.01) {
        _skyCurrent.copy(_skyNight).lerp(_skyDay, dayFactor);
      } else {
        _skyCurrent.copy(_skyNight);
      }
      if (goldenFactor > 0.02) {
        const warmRef = h < 12 ? _skyDawn : _skyDusk;
        _skyCurrent.lerp(warmRef, goldenFactor * 0.72);
      }

      (scene.background as THREE.Color).copy(_skyCurrent);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_skyCurrent);
        scene.fog.density = THREE.MathUtils.lerp(0.0026, 0.0038, nightFactor);
      }

      // Sun / Moon directional arc
      const sunAngle = ((h - 6) / 12) * Math.PI;
      if (dayFactor > 0.05) {
        keyLight.position.set(
          Math.cos(sunAngle) * 78,
          Math.max(14, Math.sin(sunAngle) * 84),
          46,
        );
      } else {
        keyLight.position.set(-55, 68, -45);
      }

      _sunColorCurr
        .copy(_sunColorNight)
        .lerp(_sunColorDay, dayFactor)
        .lerp(_sunColorGolden, goldenFactor * 0.75);
      keyLight.color.copy(_sunColorCurr);
      keyLight.intensity = THREE.MathUtils.lerp(0.42, 1.85, dayFactor);

      _hemiSkyCurr.copy(_hemiSkyNight).lerp(_hemiSkyDay, dayFactor);
      _hemiGroundCurr.copy(_hemiGroundNight).lerp(_hemiGroundDay, dayFactor);
      hemiLight.color.copy(_hemiSkyCurr);
      hemiLight.groundColor.copy(_hemiGroundCurr);
      hemiLight.intensity = THREE.MathUtils.lerp(0.32, 0.78, dayFactor);

      rimLight.intensity = THREE.MathUtils.lerp(0.22, 0.48, dayFactor);
      scene.environmentIntensity = THREE.MathUtils.lerp(0.2, 0.74, dayFactor);
      renderer.toneMappingExposure = THREE.MathUtils.lerp(0.95, 1.08, dayFactor);

      // Stars & Moon visibility
      starMat.opacity = nightFactor * 0.92;
      moonMat.opacity = nightFactor * 0.95;

      // Building Windows, Streetlamps & PointLights at Night
      const lampOn = THREE.MathUtils.smoothstep(nightFactor, 0.25, 0.75);
      nightRefs.windowMat.emissiveIntensity = lampOn * 1.45;
      nightRefs.lampBulbMat.emissiveIntensity = lampOn * 2.2;
      nightRefs.lanternMat.emissiveIntensity = lampOn * 1.85;
      nightRefs.signSpotMat.emissiveIntensity = lampOn * 1.5;
      nightRefs.haloMat.opacity = lampOn * 0.14;

      for (const pl of nightRefs.pointLights) {
        pl.light.intensity = pl.maxIntensity * lampOn;
      }

      // 2. Gentle Ambient Animations (Flag wave, Clouds drift, Water shimmer)
      for (let i = 0; i < flagPosAttr.count; i++) {
        const vx = flagPosAttr.getX(i);
        const wave =
          Math.sin(elapsed * 4.2 - vx * 1.35) * 0.18 * (vx / 3.2);
        flagPosAttr.setZ(i, flagBaseZ[i] + wave);
      }
      flagPosAttr.needsUpdate = true;

      built.cloudsGroup.children.forEach((c, idx) => {
        c.position.x += delta * (0.45 + idx * 0.08);
        if (c.position.x > 115) c.position.x = -115;
        c.visible = dayFactor > 0.15;
      });

      mats.waterPond.color.setHex(
        nightFactor > 0.6 ? 0x0ea5e9 : 0x38bdf8,
      );

      // 2b. Building 1 & Building 2 Floor Cutaways + 08:30–16:00 Class Occupancy Schedule
      const interiorView = b1InteriorViewRef.current;
      built.b1Cutaway.roofGroup.visible = interiorView === 'none';
      built.b1Cutaway.frontUpperWallGroup.visible = interiorView === 'none';
      built.b1Cutaway.floor2Group.visible = interiorView !== 'floor1';
      built.b1Cutaway.frontLowerWallGroup.visible = interiorView !== 'floor1';

      const b2View = b2InteriorViewRef.current;
      built.b2Cutaway.roofGroup.visible = b2View === 'none';
      built.b2Cutaway.frontUpperWallGroup.visible = b2View === 'none';
      built.b2Cutaway.floor2Group.visible = b2View !== 'floor1';
      built.b2Cutaway.frontLowerWallGroup.visible = b2View !== 'floor1';

      const isSchoolHours = h >= 8.5 && h <= 16.0;
      for (let i = 0; i < built.b1PeopleGroups.length; i++) {
        built.b1PeopleGroups[i].visible = isSchoolHours;
      }
      for (let i = 0; i < built.b2PeopleGroups.length; i++) {
        built.b2PeopleGroups[i].visible = isSchoolHours;
      }

      // 2c. 12 Walking Students & Teachers (07:00–16:00 น.)
      const showWalkers = h >= 7.0 && h <= 16.0;
      built.walkersGroup.visible = showWalkers;
      if (showWalkers) {
        for (let i = 0; i < built.walkers.length; i++) {
          const w = built.walkers[i];
          const cycle = (elapsed * w.speed + w.phase) % 2;
          const alpha = cycle <= 1 ? cycle : 2 - cycle;
          const dir = cycle <= 1 ? 1 : -1;

          const dx = w.endX - w.startX;
          const dz = w.endZ - w.startZ;
          w.group.position.x = w.startX + dx * alpha;
          w.group.position.z = w.startZ + dz * alpha;
          w.group.rotation.y = Math.atan2(dx * dir, dz * dir);

          const stridePhase = elapsed * 6.8 + w.phase * 5.0;
          const swing = Math.sin(stridePhase) * 0.55;
          w.leftLeg.rotation.x = swing;
          w.rightLeg.rotation.x = -swing;
          w.leftArm.rotation.x = -swing * 0.72;
          w.rightArm.rotation.x = swing * 0.72;
          w.group.position.y = 0.08 + Math.abs(Math.sin(stridePhase)) * 0.03;
        }
      }

      // 2d. 3 Yum Salad Carts & Vendors in front of Wat Sam Bo School (06:30–08:30 & 16:00–17:00 น.)
      const showYumStalls =
        (h >= 6.5 && h <= 8.5) || (h >= 16.0 && h <= 17.0);
      built.yumVendorsGroup.visible = showYumStalls;
      if (showYumStalls) {
        for (let i = 0; i < built.yumVendors.length; i++) {
          const vendor = built.yumVendors[i];
          vendor.rotation.y = Math.sin(elapsed * 2.1 + i * 1.6) * 0.14;
          vendor.position.y = Math.abs(Math.sin(elapsed * 3.4 + i)) * 0.02;
        }
      }

      // 2e. Flagpole Morning Assembly: 140 Students (7 rooms, boys/girls) & 10 Teachers (3M/7F) (07:50–08:30 น.)
      built.flagAssemblyGroup.visible = h >= 7 + 50 / 60 && h <= 8.5;

      // 3. Smooth Camera Fly-To Transition
      if (flyStateRef.current.active) {
        _targetCamVec.set(...flyStateRef.current.cam);
        _targetLookVec.set(...flyStateRef.current.target);

        const lambda = 5.4;
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _targetCamVec.x,
          lambda,
          delta,
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _targetCamVec.y,
          lambda,
          delta,
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _targetCamVec.z,
          lambda,
          delta,
        );

        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _targetLookVec.x,
          lambda,
          delta,
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _targetLookVec.y,
          lambda,
          delta,
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _targetLookVec.z,
          lambda,
          delta,
        );

        if (
          camera.position.distanceTo(_targetCamVec) < 0.12 &&
          controls.target.distanceTo(_targetLookVec) < 0.12
        ) {
          flyStateRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      updateLabelsProjection();

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost,
      );
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored,
      );

      controlsRef.current = null;
      cameraRef.current = null;
      domElRef.current = null;
      controls.dispose();
      envRT.dispose();
      starGeo.dispose();
      starMat.dispose();
      moonGeo.dispose();
      moonMat.dispose();
      nightRefs.disposables.geometries.forEach((g) => g.dispose());
      nightRefs.disposables.materials.forEach((m) => m.dispose());
      nightRefs.disposables.textures.forEach((t) => t.dispose());
      renderer.dispose();

      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const isNightUi = timeOfDay >= 18.2 || timeOfDay < 5.8;

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Dedicated WebGL Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected Floating Thai Building Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {CAMPUS_LANDMARKS.filter((lm) => lm.showFloatingLabel).map(
          (lm: CampusLandmark) => {
            const isSelected = selectedLandmarkId === lm.id;
            return (
              <button
                key={lm.id}
                ref={(el) => {
                  labelElsRef.current[lm.id] = el;
                }}
                type="button"
                onClick={() => onSelectLandmark(lm.id)}
                style={{ opacity: 0 }}
                className={`absolute top-0 left-0 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shadow-sm border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
                  isSelected
                    ? 'bg-sky-600 text-white border-sky-400 shadow-md z-20'
                    : isNightUi
                      ? 'bg-slate-900/90 text-slate-100 border-slate-700 hover:bg-sky-700 hover:border-sky-500'
                      : 'bg-white/92 text-slate-800 border-slate-300/80 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300'
                }`}
              >
                {lm.shortName}
              </button>
            );
          },
        )}
      </div>

      {/* Graceful WebGL Context Loss Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/90 text-white p-6">
          <div className="max-w-md text-center space-y-2">
            <h2 className="font-display text-lg font-semibold">
              กำลังกู้คืนการแสดงผลแผนที่ 3 มิติ
            </h2>
            <p className="text-sm text-slate-300">
              กรุณารอสักครู่หรือรีเฟรชหน้าเว็บหากการแสดงผลไม่กลับมาอัตโนมัติ
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
