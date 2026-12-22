import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CAMPUS_LANDMARKS,
  CampusLandmark,
  OVERVIEW_CAMERA,
} from './campusData';
import { createCampusMaterials } from './materialsAndTextures';
import { buildCampusScene, RoomEntryWaypoints } from './builders';

export type MapInteractionMode = 'rotate' | 'pan';
export type Building1InteriorView = 'none' | 'floor1' | 'floor2';
export type BuildingInteriorView = Building1InteriorView;
export type WalkInStatus =
  | 'idle'
  | 'walking_to_door'
  | 'opening_door'
  | 'entering'
  | 'inside';

export interface WalkInCommand {
  roomId: string;
  nonce: number;
}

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
  walkInCommand?: WalkInCommand | null;
  onSelectLandmark: (id: string) => void;
  onWalkInStatusChange?: (status: WalkInStatus, roomId: string | null) => void;
}

// Pre-allocated math helpers (zero GC in animation loop)
const _projVec = new THREE.Vector3();
const _b1Center = new THREE.Vector3(-5.4, 3.5, 6);
const _b2Center = new THREE.Vector3(-1.2, 3.5, -13.5);
const _skyDay = new THREE.Color(0x9bd6fa);
const _skyDawn = new THREE.Color(0xf6b082);
const _skyDusk = new THREE.Color(0xf08c62);
const _skyNight = new THREE.Color(0x0b1630);
const _skyCurrent = new THREE.Color();

const _sunColorDay = new THREE.Color(0xfff4de);
const _sunColorGolden = new THREE.Color(0xffa04d);
const _sunColorNight = new THREE.Color(0x9bb8ff);
const _sunColorCurr = new THREE.Color();

const _hemiSkyDay = new THREE.Color(0xa6dbff);
const _hemiSkyNight = new THREE.Color(0x1b3464);
const _hemiSkyCurr = new THREE.Color();

const _hemiGroundDay = new THREE.Color(0x5b7344);
const _hemiGroundNight = new THREE.Color(0x0f172a);
const _hemiGroundCurr = new THREE.Color();

const _waterDayColor = new THREE.Color(0x0b7ea8);
const _waterNightColor = new THREE.Color(0x093b5e);
const _waterCurrColor = new THREE.Color();

const _targetCamVec = new THREE.Vector3();
const _targetLookVec = new THREE.Vector3();
const _walkPosA = new THREE.Vector3();
const _walkPosB = new THREE.Vector3();
const _walkCamA = new THREE.Vector3();
const _walkCamB = new THREE.Vector3();
const _walkCamC = new THREE.Vector3();
const _walkLookTarget = new THREE.Vector3();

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
  walkInCommand = null,
  onSelectLandmark,
  onWalkInStatusChange,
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

  const onWalkInStatusChangeRef = useRef(onWalkInStatusChange);
  onWalkInStatusChangeRef.current = onWalkInStatusChange;

  const pendingWalkRef = useRef<WalkInCommand | null>(null);
  const cancelWalkRef = useRef<boolean>(false);
  const lastProcessedWalkNonceRef = useRef<number>(0);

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
    if (walkInCommand && walkInCommand.nonce > 0) {
      pendingWalkRef.current = walkInCommand;
      cancelWalkRef.current = false;
    } else {
      pendingWalkRef.current = null;
      cancelWalkRef.current = true;
    }
  }, [walkInCommand]);

  useEffect(() => {
    if (b1InteriorView !== 'none' || b2InteriorView !== 'none') {
      pendingWalkRef.current = null;
      cancelWalkRef.current = true;
    }
  }, [b1InteriorView, b2InteriorView]);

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
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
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
    scene.fog = new THREE.FogExp2(0x87d4f7, 0.0024);

    // Atmospheric Sky Dome with Horizon Haze, Mie Sun Scattering & Drifting Volumetric-Style Clouds
    const skyDomeGeo = new THREE.SphereGeometry(275, 40, 28);
    const skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uHorizonColor: { value: new THREE.Color(0xc2e6fc) },
        uZenithColor: { value: new THREE.Color(0x2870c4) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
        uSunGlowColor: { value: new THREE.Color(0xfff2d2) },
        uSunGlowStrength: { value: 0.65 },
        uTime: { value: 0 },
        uCloudOpacity: { value: 0.85 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uHorizonColor;
        uniform vec3 uZenithColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunGlowColor;
        uniform float uSunGlowStrength;
        uniform float uTime;
        uniform float uCloudOpacity;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.53);
          return fract(p.x * p.y);
        }

        float valueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 3; i++) {
            v += a * valueNoise(p);
            p = rot * p * 2.03;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          float skyT = pow(h, 0.52);
          vec3 col = mix(uHorizonColor, uZenithColor, skyT);

          // Soft aerial perspective band right along horizon
          float haze = exp(-h * 11.5);
          col = mix(col, mix(uHorizonColor, uSunGlowColor, 0.16), haze * 0.65);

          // Mie scattering sun glow & solar disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float mie = pow(sunDot, 7.0) * 0.34 + pow(sunDot, 42.0) * 0.38;
          float disc = smoothstep(0.9985, 0.9996, sunDot) * 1.4;
          col += uSunGlowColor * (mie + disc) * uSunGlowStrength;

          // Layered drifting cumulus & wispy high cirrus clouds
          if (dir.y > 0.03) {
            vec2 uv = dir.xz / (dir.y + 0.18);
            float wind = uTime * 0.012;
            float nCumulus = fbm(uv * 1.45 + vec2(wind, wind * 0.35));
            float nDetail = fbm(uv * 3.1 - vec2(wind * 0.6, -wind * 0.25));
            float cloudMask = smoothstep(0.49, 0.78, nCumulus * 0.8 + nDetail * 0.25);
            float horizonFade = smoothstep(0.03, 0.22, dir.y);
            float alpha = cloudMask * horizonFade * uCloudOpacity * 0.72;

            vec3 cloudLit = mix(vec3(0.96, 0.98, 1.0), uSunGlowColor, 0.28 + 0.22 * pow(sunDot, 4.0));
            vec3 cloudShadow = mix(uHorizonColor * 0.76, uZenithColor * 0.78, 0.3);
            float shade = clamp(0.45 + (nDetail - 0.35) * 0.9 + pow(sunDot, 3.0) * 0.35, 0.0, 1.0);
            vec3 cloudCol = mix(cloudShadow, cloudLit, shade);
            col = mix(col, cloudCol, alpha);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    scene.add(skyDome);

    // Procedural Outdoor Tropical Sky PMREM Environment (realistic outdoor reflections on roofs, glass, cars & water)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envDomeGeo = new THREE.SphereGeometry(40, 24, 16);
    const envDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 skyTop = vec3(0.24, 0.56, 0.94);
          vec3 skyHor = vec3(0.84, 0.93, 1.0);
          vec3 groundCol = vec3(0.22, 0.31, 0.16);
          vec3 col = y >= 0.0
            ? mix(skyHor, skyTop, pow(y, 0.55))
            : mix(skyHor * 0.65, groundCol, clamp(-y * 2.5, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(envDomeGeo, envDomeMat));

    const sunCardGeo = new THREE.SphereGeometry(3.8, 12, 10);
    const sunCardMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
    const sunCard = new THREE.Mesh(sunCardGeo, sunCardMat);
    sunCard.position.set(18, 26, 16);
    envScene.add(sunCard);

    const cloudCardGeo = new THREE.PlaneGeometry(18, 9);
    const cloudCardMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    const envCloud1 = new THREE.Mesh(cloudCardGeo, cloudCardMat);
    envCloud1.position.set(-16, 18, -14);
    envCloud1.lookAt(0, 0, 0);
    const envCloud2 = new THREE.Mesh(cloudCardGeo, cloudCardMat);
    envCloud2.position.set(14, 15, -18);
    envCloud2.lookAt(0, 0, 0);
    envScene.add(envCloud1, envCloud2);

    const envRT = pmremGenerator.fromScene(envScene, 0.035);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.96;
    envDomeGeo.dispose();
    envDomeMat.dispose();
    sunCardGeo.dispose();
    sunCardMat.dispose();
    cloudCardGeo.dispose();
    cloudCardMat.dispose();
    pmremGenerator.dispose();

    // Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.22, 450);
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
    controls.minDistance = 0.8;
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

    const walkState = {
      active: false,
      entry: null as RoomEntryWaypoints | null,
      elapsed: 0,
      cameraFollow: false,
      lastStatus: 'idle' as WalkInStatus,
    };

    const onControlStart = () => {
      flyStateRef.current.active = false;
      walkState.cameraFollow = false;
    };
    controls.addEventListener('start', onControlStart);

    // Lighting Rig: Hemisphere Sky/Earth Bounce + High-Res Warm Sun Key + Cool Sky Fill
    const hemiLight = new THREE.HemisphereLight(0xa6dbff, 0x5b7344, 0.82);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4de, 2.4);
    keyLight.position.set(48, 76, 52);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.mapSize.height = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 220;
    const dShadow = 68;
    keyLight.shadow.camera.left = -dShadow;
    keyLight.shadow.camera.right = dShadow;
    keyLight.shadow.camera.top = dShadow;
    keyLight.shadow.camera.bottom = -dShadow;
    keyLight.shadow.radius = 2.0;
    keyLight.shadow.bias = -0.00028;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbde0ff, 0.56);
    rimLight.position.set(-55, 42, -62);
    scene.add(rimLight);

    // Single reusable interior light for entered room or active cutaway floor (avoids dozens of always-on point lights)
    const interiorTourLight = new THREE.PointLight(0xffe066, 0, 18, 1.35);
    interiorTourLight.castShadow = false;
    scene.add(interiorTourLight);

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
      if (
        isDragging ||
        e.buttons !== 0 ||
        flyStateRef.current.active ||
        (walkState.active && walkState.cameraFollow)
      ) {
        return;
      }
      const now = performance.now();
      if (now - lastHoverCheck < 140) return;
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

    // Smooth rendering loop + Software WebGL pacing + tab-hidden pause
    let frameId = 0;
    let disposed = false;
    let pausedByHidden = document.hidden;
    let lastFlagNormalTime = -1;
    let lastShadowHour = -99;
    let lastShadowB1View: BuildingInteriorView = 'none';
    let lastShadowB2View: BuildingInteriorView = 'none';
    let lastShadowWalkers = false;
    let lastShadowYum = false;
    let lastShadowAssembly = false;
    let lastShadowSchoolHours = false;
    let lastDynamicShadowTime = -99;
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

        const hideForInterior =
          walkState.active &&
          (walkState.lastStatus === 'entering' ||
            walkState.lastStatus === 'inside');

        if (!visible || !roomAllowed || hideForInterior) {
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
      if (disposed || pausedByHidden) return;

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
        scene.fog.density = THREE.MathUtils.lerp(0.0018, 0.0032, nightFactor);
      }

      _hemiSkyCurr.copy(_hemiSkyNight).lerp(_hemiSkyDay, dayFactor);
      _hemiGroundCurr.copy(_hemiGroundNight).lerp(_hemiGroundDay, dayFactor);

      // Sync Atmospheric Sky Dome gradient, clouds & Mie sun halo
      skyDomeMat.uniforms.uHorizonColor.value.copy(_skyCurrent);
      skyDomeMat.uniforms.uZenithColor.value
        .setHex(0x091326)
        .lerp(_hemiSkyCurr, dayFactor)
        .offsetHSL(0, 0.14, -0.18 * dayFactor);
      skyDomeMat.uniforms.uSunGlowStrength.value = THREE.MathUtils.lerp(
        0.08,
        0.68 + goldenFactor * 0.55,
        dayFactor,
      );
      skyDomeMat.uniforms.uTime.value = elapsed;
      skyDomeMat.uniforms.uCloudOpacity.value = THREE.MathUtils.lerp(
        0.14,
        0.92,
        dayFactor,
      );

      // Sun / Moon directional arc
      const sunAngle = ((h - 6) / 12) * Math.PI;
      if (dayFactor > 0.05) {
        keyLight.position.set(
          Math.cos(sunAngle) * 78,
          Math.max(12, Math.sin(sunAngle) * 86),
          46,
        );
      } else {
        keyLight.position.set(-55, 68, -45);
      }
      skyDomeMat.uniforms.uSunDir.value.copy(keyLight.position).normalize();

      _sunColorCurr
        .copy(_sunColorNight)
        .lerp(_sunColorDay, dayFactor)
        .lerp(_sunColorGolden, goldenFactor * 0.8);
      keyLight.color.copy(_sunColorCurr);
      keyLight.intensity = THREE.MathUtils.lerp(0.45, 2.45, dayFactor);

      hemiLight.color.copy(_hemiSkyCurr);
      hemiLight.groundColor.copy(_hemiGroundCurr);
      hemiLight.intensity = THREE.MathUtils.lerp(0.32, 0.84, dayFactor);

      rimLight.intensity = THREE.MathUtils.lerp(0.24, 0.56, dayFactor);
      scene.environmentIntensity = THREE.MathUtils.lerp(0.28, 0.96, dayFactor);
      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        0.94,
        1.04 - goldenFactor * 0.04,
        dayFactor,
      );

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

      // 2. Ambient Realism Animations (Flag wave + specular normals, Clouds drift, Water ripple scroll)
      for (let i = 0; i < flagPosAttr.count; i++) {
        const vx = flagPosAttr.getX(i);
        const wave =
          Math.sin(elapsed * 4.2 - vx * 1.45) * 0.19 * (vx / 3.2) +
          Math.sin(elapsed * 7.5 - vx * 2.8) * 0.045 * (vx / 3.2);
        flagPosAttr.setZ(i, flagBaseZ[i] + wave);
      }
      flagPosAttr.needsUpdate = true;
      if (elapsed - lastFlagNormalTime > 0.05) {
        lastFlagNormalTime = elapsed;
        built.flagMesh.geometry.computeVertexNormals();
      }

      built.cloudsGroup.children.forEach((c, idx) => {
        c.position.x += delta * (0.3 + idx * 0.05);
        if (c.position.x > 125) c.position.x = -125;
        c.visible = dayFactor > 0.15;
      });

      _waterCurrColor.copy(_waterDayColor).lerp(_waterNightColor, nightFactor);
      mats.waterPond.color.copy(_waterCurrColor);
      if (mats.waterPond.normalMap) {
        mats.waterPond.normalMap.offset.x = (elapsed * 0.045) % 1;
        mats.waterPond.normalMap.offset.y = (elapsed * 0.028) % 1;
      }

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
      const showAssembly = h >= 7 + 50 / 60 && h <= 8.5;
      built.flagAssemblyGroup.visible = showAssembly;

      // 2e-ii. Move single reusable interiorTourLight to active entered room or opened cutaway floor
      if (walkState.active && walkState.entry) {
        const ep = walkState.entry.insidePos;
        interiorTourLight.position.set(ep[0], ep[1] + 2.0, ep[2]);
        interiorTourLight.distance = 14;
        interiorTourLight.intensity = 3.0;
      } else if (interiorView !== 'none') {
        interiorTourLight.position.set(
          -5.4,
          interiorView === 'floor1' ? 3.2 : 6.4,
          6.0,
        );
        interiorTourLight.distance = 24;
        interiorTourLight.intensity = 3.4;
      } else if (b2View !== 'none') {
        interiorTourLight.position.set(
          -1.2,
          b2View === 'floor1' ? 3.2 : 6.4,
          -13.5,
        );
        interiorTourLight.distance = 24;
        interiorTourLight.intensity = 3.4;
      } else {
        interiorTourLight.intensity = 0;
      }

      // 2f. Student-Guided Door-Opening Room Walk-In Choreography
      if (cancelWalkRef.current) {
        cancelWalkRef.current = false;
        if (walkState.active || built.guideStudent.group.visible) {
          walkState.active = false;
          walkState.entry = null;
          walkState.cameraFollow = false;
          walkState.elapsed = 0;
          built.guideStudent.group.visible = false;
          controls.maxPolarAngle = Math.PI / 2 - 0.05;
          for (const key in built.doorAnimators) {
            built.doorAnimators[key].targetOpen = 0;
          }
          if (walkState.lastStatus !== 'idle') {
            walkState.lastStatus = 'idle';
            onWalkInStatusChangeRef.current?.('idle', null);
          }
        }
      }

      const pendingWalk = pendingWalkRef.current;
      if (pendingWalk && pendingWalk.nonce > lastProcessedWalkNonceRef.current) {
        lastProcessedWalkNonceRef.current = pendingWalk.nonce;
        const entry = built.roomEntries[pendingWalk.roomId];
        if (entry) {
          flyStateRef.current.active = false;
          for (const key in built.doorAnimators) {
            const anim = built.doorAnimators[key];
            anim.targetOpen = 0;
          }
          const doorAnim = built.doorAnimators[entry.doorKey];
          if (doorAnim) {
            doorAnim.currentOpen = 0;
            doorAnim.targetOpen = 0;
            for (let p = 0; p < doorAnim.pivots.length; p++) {
              const spec = doorAnim.pivots[p];
              spec.pivot.rotation.y = spec.closedAngle;
            }
          }

          const gs = built.guideStudent;
          gs.group.visible = true;
          gs.group.position.set(...entry.approachPos);
          const initDx = entry.doorFrontPos[0] - entry.approachPos[0];
          const initDz = entry.doorFrontPos[2] - entry.approachPos[2];
          if (Math.hypot(initDx, initDz) > 0.001) {
            gs.group.rotation.y = Math.atan2(initDx, initDz);
          }
          gs.leftLeg.rotation.x = 0;
          gs.rightLeg.rotation.x = 0;
          gs.leftArm.rotation.x = 0;
          gs.rightArm.rotation.x = 0;
          gs.rightArm.rotation.z = 0;

          controls.maxPolarAngle = Math.PI / 2 - 0.05;
          walkState.active = true;
          walkState.entry = entry;
          walkState.elapsed = 0;
          walkState.cameraFollow = true;
          walkState.lastStatus = 'walking_to_door';
          onWalkInStatusChangeRef.current?.('walking_to_door', entry.id);
        }
      }

      if (walkState.active && walkState.entry) {
        walkState.elapsed += delta;
        const wt = walkState.elapsed;
        const entry = walkState.entry;
        const gs = built.guideStudent;
        const doorAnim = built.doorAnimators[entry.doorKey];
        let nextStatus: WalkInStatus = walkState.lastStatus;

        if (wt < 1.25) {
          // Phase 1: Guide student walks from approach spot to front of closed door
          nextStatus = 'walking_to_door';
          const u = THREE.MathUtils.smoothstep(wt, 0, 1.25);
          _walkPosA.set(...entry.approachPos);
          _walkPosB.set(...entry.doorFrontPos);
          gs.group.position.lerpVectors(_walkPosA, _walkPosB, u);
          const stride = wt * 9.5;
          const swing = Math.sin(stride) * 0.56;
          gs.group.position.y += Math.abs(Math.sin(stride)) * 0.032;
          gs.leftLeg.rotation.x = swing;
          gs.rightLeg.rotation.x = -swing;
          gs.leftArm.rotation.x = -swing * 0.72;
          gs.rightArm.rotation.x = swing * 0.72;
          gs.rightArm.rotation.z = 0;

          const dx = _walkPosB.x - _walkPosA.x;
          const dz = _walkPosB.z - _walkPosA.z;
          if (Math.hypot(dx, dz) > 0.001) {
            gs.group.rotation.y = Math.atan2(dx, dz);
          }

          if (walkState.cameraFollow) {
            _targetCamVec.set(...entry.camOutsidePos);
            _targetLookVec.set(
              entry.doorFrontPos[0],
              entry.doorFrontPos[1] + 1.2,
              entry.doorFrontPos[2],
            );
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamVec.x, 5.2, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamVec.y, 5.2, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamVec.z, 5.2, delta);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookVec.x, 6.0, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookVec.y, 6.0, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookVec.z, 6.0, delta);
          }
        } else if (wt < 2.15) {
          // Phase 2: Student reaches forward to open the door outward
          nextStatus = 'opening_door';
          gs.group.position.set(...entry.doorFrontPos);
          const dx = entry.insidePos[0] - entry.doorFrontPos[0];
          const dz = entry.insidePos[2] - entry.doorFrontPos[2];
          if (Math.hypot(dx, dz) > 0.001) {
            gs.group.rotation.y = Math.atan2(dx, dz);
          }

          gs.leftLeg.rotation.x = THREE.MathUtils.damp(gs.leftLeg.rotation.x, 0, 12, delta);
          gs.rightLeg.rotation.x = THREE.MathUtils.damp(gs.rightLeg.rotation.x, 0, 12, delta);
          gs.leftArm.rotation.x = THREE.MathUtils.damp(gs.leftArm.rotation.x, -0.08, 10, delta);
          const reach = THREE.MathUtils.clamp((wt - 1.25) / 0.35, 0, 1);
          const pullBack = THREE.MathUtils.clamp((wt - 1.75) / 0.38, 0, 1);
          const targetReach = -1.22 * reach * (1 - pullBack * 0.72);
          gs.rightArm.rotation.x = THREE.MathUtils.damp(gs.rightArm.rotation.x, targetReach, 12, delta);
          gs.rightArm.rotation.z = THREE.MathUtils.damp(gs.rightArm.rotation.z, 0, 12, delta);

          if (doorAnim && wt >= 1.38) {
            doorAnim.targetOpen = 1;
          }

          if (walkState.cameraFollow) {
            const glide = THREE.MathUtils.smoothstep(wt, 1.35, 2.15) * 0.35;
            _walkCamA.set(...entry.camOutsidePos);
            _walkCamB.set(...entry.camDoorPos);
            _targetCamVec.lerpVectors(_walkCamA, _walkCamB, glide);
            _targetLookVec.set(
              entry.doorFrontPos[0],
              entry.doorFrontPos[1] + 1.24,
              entry.doorFrontPos[2],
            );
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamVec.x, 5.2, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamVec.y, 5.2, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamVec.z, 5.2, delta);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookVec.x, 6.0, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookVec.y, 6.0, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookVec.z, 6.0, delta);
          }
        } else if (wt < 3.7) {
          // Phase 3: Student walks through open doorway and leads camera inside
          nextStatus = 'entering';
          if (doorAnim) doorAnim.targetOpen = 1;
          controls.maxPolarAngle = Math.PI / 2 + 0.14;

          const u = THREE.MathUtils.smoothstep(wt, 2.15, 3.7);
          _walkPosA.set(...entry.doorFrontPos);
          _walkPosB.set(...entry.insidePos);
          gs.group.position.lerpVectors(_walkPosA, _walkPosB, u);
          const stride = (wt - 2.15) * 9.2;
          const swing = Math.sin(stride) * 0.54;
          gs.group.position.y += Math.abs(Math.sin(stride)) * 0.03;
          gs.leftLeg.rotation.x = swing;
          gs.rightLeg.rotation.x = -swing;
          gs.leftArm.rotation.x = -swing * 0.7;
          gs.rightArm.rotation.x = swing * 0.7;
          gs.rightArm.rotation.z = 0;

          const dx = _walkPosB.x - _walkPosA.x;
          const dz = _walkPosB.z - _walkPosA.z;
          if (Math.hypot(dx, dz) > 0.001) {
            gs.group.rotation.y = Math.atan2(dx, dz);
          }

          if (walkState.cameraFollow) {
            _walkCamA.set(...entry.camOutsidePos);
            _walkCamB.set(...entry.camDoorPos);
            _walkCamC.set(...entry.camInsidePos);
            if (u < 0.48) {
              const s1 = THREE.MathUtils.smoothstep(u, 0, 0.48);
              _targetCamVec.lerpVectors(_walkCamA, _walkCamB, s1);
            } else {
              const s2 = THREE.MathUtils.smoothstep(u, 0.48, 1.0);
              _targetCamVec.lerpVectors(_walkCamB, _walkCamC, s2);
            }
            _walkLookTarget.set(...entry.camInsideLook);
            _walkPosA.set(
              entry.doorFrontPos[0],
              entry.doorFrontPos[1] + 1.24,
              entry.doorFrontPos[2],
            );
            _targetLookVec.lerpVectors(_walkPosA, _walkLookTarget, u);

            camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamVec.x, 6.2, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamVec.y, 6.2, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamVec.z, 6.2, delta);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookVec.x, 6.5, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookVec.y, 6.5, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookVec.z, 6.5, delta);
          }
        } else {
          // Phase 4: Inside room — student turns to greet & waves gently while user explores 360°
          nextStatus = 'inside';
          if (doorAnim) doorAnim.targetOpen = 1;
          controls.maxPolarAngle = Math.PI / 2 + 0.14;

          gs.group.position.set(...entry.insidePos);
          const toCamX = entry.camInsidePos[0] - entry.insidePos[0];
          const toCamZ = entry.camInsidePos[2] - entry.insidePos[2];
          if (Math.hypot(toCamX, toCamZ) > 0.001) {
            const targetYaw = Math.atan2(toCamX, toCamZ);
            const diff = Math.atan2(
              Math.sin(targetYaw - gs.group.rotation.y),
              Math.cos(targetYaw - gs.group.rotation.y),
            );
            gs.group.rotation.y += diff * Math.min(1, delta * 6.5);
          }

          gs.leftLeg.rotation.x = THREE.MathUtils.damp(gs.leftLeg.rotation.x, 0, 10, delta);
          gs.rightLeg.rotation.x = THREE.MathUtils.damp(gs.rightLeg.rotation.x, 0, 10, delta);
          gs.leftArm.rotation.x = THREE.MathUtils.damp(gs.leftArm.rotation.x, -0.06, 8, delta);

          if (wt < 5.1) {
            gs.rightArm.rotation.x = THREE.MathUtils.damp(gs.rightArm.rotation.x, -1.65, 9, delta);
            const waveZ = -0.35 - Math.sin((wt - 3.7) * 7.2) * 0.25;
            gs.rightArm.rotation.z = THREE.MathUtils.damp(gs.rightArm.rotation.z, waveZ, 12, delta);
          } else {
            gs.rightArm.rotation.x = THREE.MathUtils.damp(gs.rightArm.rotation.x, -0.08, 7, delta);
            gs.rightArm.rotation.z = THREE.MathUtils.damp(gs.rightArm.rotation.z, 0, 7, delta);
          }

          if (walkState.cameraFollow) {
            _targetCamVec.set(...entry.camInsidePos);
            _targetLookVec.set(...entry.camInsideLook);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamVec.x, 6.2, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamVec.y, 6.2, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamVec.z, 6.2, delta);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookVec.x, 6.5, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookVec.y, 6.5, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookVec.z, 6.5, delta);
            if (
              camera.position.distanceTo(_targetCamVec) < 0.08 &&
              controls.target.distanceTo(_targetLookVec) < 0.08 &&
              wt > 4.2
            ) {
              walkState.cameraFollow = false;
            }
          }
        }

        if (nextStatus !== walkState.lastStatus) {
          walkState.lastStatus = nextStatus;
          onWalkInStatusChangeRef.current?.(nextStatus, entry.id);
        }
      }

      // Smoothly animate all hinged door pivots every frame
      let anyDoorMoving = false;
      for (const key in built.doorAnimators) {
        const da = built.doorAnimators[key];
        if (Math.abs(da.currentOpen - da.targetOpen) > 0.008) {
          anyDoorMoving = true;
        }
        da.currentOpen = THREE.MathUtils.damp(da.currentOpen, da.targetOpen, 6.0, delta);
        for (let p = 0; p < da.pivots.length; p++) {
          const spec = da.pivots[p];
          spec.pivot.rotation.y = THREE.MathUtils.lerp(
            spec.closedAngle,
            spec.openAngle,
            da.currentOpen,
          );
        }
      }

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

      // Update shadow map only when lighting, cutaway, doors, or schedules meaningfully change
      if (!isSoftwareGl) {
        const sunMoved = Math.abs(h - lastShadowHour) > 0.03;
        const viewChanged =
          interiorView !== lastShadowB1View || b2View !== lastShadowB2View;
        const schedChanged =
          showWalkers !== lastShadowWalkers ||
          showYumStalls !== lastShadowYum ||
          showAssembly !== lastShadowAssembly ||
          isSchoolHours !== lastShadowSchoolHours;
        const dynamicPulse =
          (showWalkers || walkState.active) &&
          elapsed - lastDynamicShadowTime > 0.14;

        if (sunMoved || viewChanged || schedChanged || anyDoorMoving || dynamicPulse) {
          renderer.shadowMap.needsUpdate = true;
          lastShadowHour = h;
          lastShadowB1View = interiorView;
          lastShadowB2View = b2View;
          lastShadowWalkers = showWalkers;
          lastShadowYum = showYumStalls;
          lastShadowAssembly = showAssembly;
          lastShadowSchoolHours = isSchoolHours;
          lastDynamicShadowTime = elapsed;
        }
      }

      renderer.render(scene, camera);
      updateLabelsProjection();

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const onVisibilityChange = () => {
      pausedByHidden = document.hidden;
      if (pausedByHidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      } else if (!disposed) {
        // Reset delta clock so returning to the tab never jumps animations
        clock.getDelta();
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!pausedByHidden) {
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
      skyDomeGeo.dispose();
      skyDomeMat.dispose();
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
