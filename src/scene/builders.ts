import * as THREE from 'three';
import { CampusMaterials, NightLightRefs } from './materialsAndTextures';

export interface CampusWalker {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  speed: number;
  phase: number;
}

export interface BuildSceneResult {
  clickables: THREE.Object3D[];
  flagMesh: THREE.Mesh;
  cloudsGroup: THREE.Group;
  waterMeshes: THREE.Mesh[];
  b1PeopleGroups: THREE.Group[];
  b1Cutaway: {
    roofGroup: THREE.Group;
    floor2Group: THREE.Group;
    frontUpperWallGroup: THREE.Group;
    frontLowerWallGroup: THREE.Group;
  };
  b2PeopleGroups: THREE.Group[];
  b2Cutaway: {
    roofGroup: THREE.Group;
    floor2Group: THREE.Group;
    frontUpperWallGroup: THREE.Group;
    frontLowerWallGroup: THREE.Group;
  };
  walkersGroup: THREE.Group;
  walkers: CampusWalker[];
  yumVendorsGroup: THREE.Group;
  yumVendors: THREE.Group[];
  flagAssemblyGroup: THREE.Group;
}

function trackGeo<T extends THREE.BufferGeometry>(
  geo: T,
  disposables: NightLightRefs['disposables'],
): T {
  disposables.geometries.push(geo);
  return geo;
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function registerClickable(
  group: THREE.Group,
  landmarkId: string,
  clickables: THREE.Object3D[],
) {
  group.userData.landmarkId = landmarkId;
  group.traverse((child) => {
    child.userData.landmarkId = landmarkId;
  });
  clickables.push(group);
}

function addNightPointLight(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  color: number,
  maxIntensity: number,
  distance: number,
  nightRefs: NightLightRefs,
) {
  const light = new THREE.PointLight(color, 0, distance, 1.6);
  light.position.set(x, y, z);
  light.castShadow = false;
  parent.add(light);
  nightRefs.pointLights.push({ light, maxIntensity });
}

// Helper: Low-poly hipped/gable roof using a tapered 4-sided pyramid/prism or custom roof
function createHippedRoof(
  width: number,
  depth: number,
  height: number,
  material: THREE.Material,
  ridgeMat: THREE.Material,
  disposables: NightLightRefs['disposables'],
): THREE.Group {
  const g = new THREE.Group();

  // Base eaves overhang
  const basePlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.8, 0.25, depth + 0.8), disposables),
    material,
  );
  basePlate.position.y = 0.125;
  g.add(basePlate);

  // Sloped roof using ExtrudeGeometry or tapered frustum
  const ridgeLen = Math.max(0.4, width - depth * 0.72);
  const halfW = (width + 0.7) / 2;
  const halfD = (depth + 0.7) / 2;
  const halfR = ridgeLen / 2;

  const positions = new Float32Array([
    // Front slope (z+)
    -halfW, 0.2, halfD,
    halfW, 0.2, halfD,
    halfR, height, 0,
    -halfW, 0.2, halfD,
    halfR, height, 0,
    -halfR, height, 0,

    // Back slope (z-)
    halfW, 0.2, -halfD,
    -halfW, 0.2, -halfD,
    -halfR, height, 0,
    halfW, 0.2, -halfD,
    -halfR, height, 0,
    halfR, height, 0,

    // Left hip (x-)
    -halfW, 0.2, -halfD,
    -halfW, 0.2, halfD,
    -halfR, height, 0,

    // Right hip (x+)
    halfW, 0.2, halfD,
    halfW, 0.2, -halfD,
    halfR, height, 0,
  ]);

  const roofGeo = trackGeo(new THREE.BufferGeometry(), disposables);
  roofGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  // Generate clean planar/slope UVs matching world meters for textured roof tiles
  const uvs = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < positions.length; i += 3) {
    const px = positions[i];
    const py = positions[i + 1];
    const pz = positions[i + 2];
    const uvIdx = (i / 3) * 2;
    uvs[uvIdx] = px + pz * 0.25;
    uvs[uvIdx + 1] = Math.hypot(py, pz);
  }
  roofGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  roofGeo.computeVertexNormals();

  const roofMesh = new THREE.Mesh(roofGeo, material);
  g.add(roofMesh);

  // Ridge cap beam
  const ridge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(ridgeLen + 0.35, 0.22, 0.3), disposables),
    ridgeMat,
  );
  ridge.position.y = height + 0.05;
  g.add(ridge);

  return g;
}

// Helper: Gable roof oriented along X or Z
function createGableRoof(
  width: number,
  depth: number,
  height: number,
  material: THREE.Material,
  trimMat: THREE.Material,
  disposables: NightLightRefs['disposables'],
): THREE.Group {
  const g = new THREE.Group();
  const halfW = (width + 0.8) / 2;
  const halfD = (depth + 0.8) / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-halfD, 0);
  shape.lineTo(halfD, 0);
  shape.lineTo(0, height);
  shape.closePath();

  const geo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: width + 0.8,
      bevelEnabled: false,
    }),
    disposables,
  );
  geo.rotateY(Math.PI / 2);
  geo.translate(-halfW, 0, 0);
  geo.computeVertexNormals();

  const roofMesh = new THREE.Mesh(geo, material);
  g.add(roofMesh);

  const ridge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 1.0, 0.2, 0.26), disposables),
    trimMat,
  );
  ridge.position.y = height + 0.05;
  g.add(ridge);

  return g;
}

// Helper: Smooth beveled arch panel with rounded top corners
function createRoundedTopArchGeo(
  width: number,
  height: number,
  thickness: number,
  topRadius: number,
  disposables: NightLightRefs['disposables'],
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const r = Math.min(topRadius, hw - 0.1, height - 0.1);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height - r);
  shape.quadraticCurveTo(hw, height, hw - r, height);
  shape.lineTo(-hw + r, height);
  shape.quadraticCurveTo(-hw, height, -hw, height - r);
  shape.closePath();

  const geo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.07,
      bevelSegments: 4,
      curveSegments: 28,
    }),
    disposables,
  );
  geo.translate(0, 0, -thickness / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildCampusScene(
  scene: THREE.Scene,
  mats: CampusMaterials,
  nightRefs: NightLightRefs,
): BuildSceneResult {
  const clickables: THREE.Object3D[] = [];
  const waterMeshes: THREE.Mesh[] = [];
  const d = nightRefs.disposables;

  // ============================================================================
  // 1. OUTER COUNTRYSIDE, SURROUNDING HILLS & CAMPUS BASE
  // ============================================================================
  const worldGround = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(540, 540), d),
    mats.outerGround,
  );
  worldGround.rotation.x = -Math.PI / 2;
  worldGround.position.y = -0.05;
  worldGround.receiveShadow = true;
  scene.add(worldGround);

  // Smooth rolling distant hills framing the horizon (natural outdoor perimeter)
  const hillMat = new THREE.MeshStandardMaterial({
    color: 0x74be5c,
    roughness: 0.92,
  });
  d.materials.push(hillMat);
  const hillPositions: Array<[number, number, number, number]> = [
    [-145, -125, 38, 16],
    [-40, -145, 48, 20],
    [78, -135, 42, 18],
    [155, -85, 36, 15],
    [-160, 20, 40, 14],
    [162, 35, 38, 15],
    [-135, 155, 34, 13],
    [135, 155, 36, 14],
  ];
  hillPositions.forEach(([hx, hz, radius, height]) => {
    const hill = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(radius, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), d),
      hillMat,
    );
    hill.scale.set(1.2, height / radius, 1.0);
    hill.position.set(hx, -0.1, hz);
    hill.rotation.y = hx * 0.1;
    hill.receiveShadow = true;
    scene.add(hill);
  });

  // Campus main lawn ground
  const campusBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(102, 0.12, 114), d),
    mats.grassLawn,
  );
  campusBase.position.set(0, -0.02, -3);
  campusBase.receiveShadow = true;
  scene.add(campusBase);

  // ============================================================================
  // 2. ROADS (MAIN HIGHWAY, INTERNAL CAMPUS ROADS, LATERITE ROAD)
  // ============================================================================
  // Main highway outside front gate (Z = +61)
  const highway = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(360, 0.14, 11), d),
    mats.highwayMat,
  );
  highway.position.set(0, 0.0, 61);
  highway.receiveShadow = true;
  scene.add(highway);

  // Sidewalk along front wall
  const frontSidewalk = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(116, 0.18, 3.2), d),
    mats.sidewalk,
  );
  frontSidewalk.position.set(0, 0.02, 54.4);
  frontSidewalk.receiveShadow = true;
  scene.add(frontSidewalk);

  // Crosswalk in front of gate
  const crosswalk = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(7.2, 10.2), d),
    mats.crosswalkMat,
  );
  crosswalk.rotation.x = -Math.PI / 2;
  crosswalk.position.set(10, 0.09, 61);
  crosswalk.receiveShadow = true;
  scene.add(crosswalk);

  // Main internal avenue from gate (X = +10, Z = +55 down to Z = -46)
  const addRoad = (x: number, z: number, w: number, depth: number, mat = mats.asphaltRoad) => {
    const road = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, 0.1, depth), d),
      mat,
    );
    road.position.set(x, 0.02, z);
    road.receiveShadow = true;
    scene.add(road);
  };

  addRoad(10, 4, 5.4, 104); // Main North-South internal road
  addRoad(8, 15.5, 68, 4.8); // Cross Road 1 (between Front & Academic Zone)
  addRoad(-18, -10, 4.4, 52); // West side of academic loop
  addRoad(-4, -36.5, 32, 4.6); // South loop behind courtyard pond
  addRoad(-5, -43.5, 36, 4.2); // Road in front of คหกรรม & โรงฝึกงานช่าง
  addRoad(21, -42, 18, 4.2); // Branch road meeting the restroom connecting path at X = 30
  addRoad(-34, 15.5, 22, 4.8, mats.lateriteRoad); // ถนนลูกรัง (Dirt/Laterite road to left sports zone)

  // ============================================================================
  // 3. GREEN-AND-YELLOW PERIMETER WALL (กำแพงสีเขียวเหลือง) & GATE
  // ============================================================================
  const wallGroup = new THREE.Group();
  const addWallSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    pillars: number,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    // Base plinth
    const base = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.65, 0.55, len), d),
      mats.concreteBase,
    );
    base.position.set((x1 + x2) / 2, 0.275, (z1 + z2) / 2);
    base.rotation.y = angle;
    wallGroup.add(base);

    // Green panel
    const panel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.36, 1.45, len), d),
      mats.fenceGreen,
    );
    panel.position.set((x1 + x2) / 2, 1.25, (z1 + z2) / 2);
    panel.rotation.y = angle;
    wallGroup.add(panel);

    // Yellow top trim
    const trim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.22, len), d),
      mats.fenceYellow,
    );
    trim.position.set((x1 + x2) / 2, 2.05, (z1 + z2) / 2);
    trim.rotation.y = angle;
    wallGroup.add(trim);

    // Yellow-green pillars
    for (let i = 0; i <= pillars; i++) {
      const t = i / pillars;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const pillar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.7, 2.4, 0.7), d),
        mats.fenceYellow,
      );
      pillar.position.set(px, 1.2, pz);
      wallGroup.add(pillar);

      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.84, 0.18, 0.84), d),
        mats.fenceGreen,
      );
      cap.position.set(px, 2.45, pz);
      wallGroup.add(cap);
    }
  };

  // Front wall split by main gate (X = +6.5..13.5) and school sign monument (X = +15.8..28.2)
  addWallSegment(-49, 52, 6.2, 52, 11);
  addWallSegment(13.8, 52, 15.6, 52, 1);
  addWallSegment(28.4, 52, 49, 52, 4);
  // Left wall
  addWallSegment(-49, 52, -49, -58, 18);
  // Right wall
  addWallSegment(49, 52, 49, -58, 18);
  // Back wall
  addWallSegment(-49, -58, 49, -58, 16);

  enableShadows(wallGroup, true, true);
  scene.add(wallGroup);

  // Entrance Gate & Prominent School Sign ("ป้ายชื่อโรงเรียนสามบ่อวิทยา (อุดมคณารักษ์)")
  const gateSignGroup = new THREE.Group();
  // Gate pillars
  [6.5, 13.5].forEach((gx) => {
    const pillar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.15, 3.85, 1.15), d),
      mats.wallCreamPink,
    );
    pillar.position.set(gx, 1.92, 52);
    gateSignGroup.add(pillar);

    const neck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.3, 0.22, 1.3), d),
      mats.signWallGreen,
    );
    neck.position.set(gx, 3.85, 52);
    gateSignGroup.add(neck);

    const cap = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.55, 0.85, 20), d),
      mats.wallWhite,
    );
    cap.position.set(gx, 4.38, 52);
    gateSignGroup.add(cap);
  });

  // Open sliding metal gate wings
  [5.4, 14.6].forEach((gx) => {
    const gateLeaf = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.6, 1.9, 0.16), d),
      mats.metalPole,
    );
    gateLeaf.position.set(gx, 1.0, 51.3);
    gateSignGroup.add(gateLeaf);
  });

  // Monument School Sign at X = +22, Z = +52.5 (Green-White School Identity matching Wall + Black Granite Arch)
  const signMonument = new THREE.Group();
  signMonument.position.set(22, 0, 52.5);

  // Smooth white-cream base plinth & wall-green planter curb
  const signBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.8, 0.65, 2.2), d),
    mats.wallWhite,
  );
  signBase.position.set(0, 0.325, 0.15);
  signMonument.add(signBase);

  const planterCurb = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.4, 0.42, 1.15), d),
    mats.signWallGreen,
  );
  planterCurb.position.set(0, 0.21, 1.05);
  signMonument.add(planterCurb);

  // Manicured lush green hedge along front of sign (smooth rounded clusters)
  const hedgeCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.7, 0.72, 0.76), d),
    mats.fenceGreen,
  );
  hedgeCore.position.set(0, 0.7, 1.04);
  signMonument.add(hedgeCore);

  for (let i = 0; i < 15; i++) {
    const bx = -4.95 + (i / 14) * 9.9;
    const puff = new THREE.Mesh(
      trackGeo(new THREE.IcosahedronGeometry(0.42, 2), d),
      mats.fenceGreen,
    );
    puff.scale.set(1.1, 0.82, 0.92);
    puff.position.set(bx, 1.02 + (i % 2) * 0.04, 1.04);
    signMonument.add(puff);
  }

  // Flanking smooth white architectural pillars with wall-green neck & tiered finials
  [-6.05, 6.05].forEach((px) => {
    const colBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.35, 4.35, 1.55), d),
      mats.wallWhite,
    );
    colBody.position.set(px, 2.18, 0);
    signMonument.add(colBody);

    const neckTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.52, 0.26, 1.72), d),
      mats.signWallGreen,
    );
    neckTrim.position.set(px, 4.32, 0);
    signMonument.add(neckTrim);

    const capStep = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.22, 0.26, 1.4), d),
      mats.wallWhite,
    );
    capStep.position.set(px, 4.56, 0);
    signMonument.add(capStep);

    const finialCone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.58, 0.92, 20), d),
      mats.signWallGreen,
    );
    finialCone.position.set(px, 5.15, 0);
    signMonument.add(finialCone);

    const finialTip = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.16, 16, 12), d),
      mats.thaiRoofGold,
    );
    finialTip.position.set(px, 5.65, 0);
    signMonument.add(finialTip);
  });

  // Smooth rounded wall-green concrete arch frame (matching perimeter wall green)
  const archFrameGeo = createRoundedTopArchGeo(11.3, 3.85, 0.82, 0.95, d);
  const archFrame = new THREE.Mesh(archFrameGeo, mats.signWallGreen);
  archFrame.position.set(0, 0.55, 0);
  signMonument.add(archFrame);

  // Glossy black granite curved inner slab
  const graniteSlabGeo = createRoundedTopArchGeo(10.55, 3.45, 0.96, 0.78, d);
  const graniteSlab = new THREE.Mesh(graniteSlabGeo, mats.signGraniteBlack);
  graniteSlab.position.set(0, 0.65, 0);
  signMonument.add(graniteSlab);

  // Front & Back Gold-on-Black Marble Sign Plaques (flush inside rounded frame)
  const signPlaqueFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(9.7, 2.88), d),
    mats.signEntranceMat,
  );
  signPlaqueFront.position.set(0, 2.42, 0.56);
  signMonument.add(signPlaqueFront);

  const signPlaqueBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(9.7, 2.88), d),
    mats.signEntranceMat,
  );
  signPlaqueBack.position.set(0, 2.42, -0.56);
  signPlaqueBack.rotation.y = Math.PI;
  signMonument.add(signPlaqueBack);

  // Upper Sleek Dark-Steel Frame & Royal Award Blue Plaque (like photo!)
  [-3.2, 3.2].forEach((vx) => {
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 4.35, 20), d),
      mats.signSteelDark,
    );
    post.position.set(vx, 6.25, 0);
    signMonument.add(post);

    const postCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.16, 16, 12), d),
      mats.thaiRoofGold,
    );
    postCap.position.set(vx, 8.46, 0);
    signMonument.add(postCap);
  });

  // Two horizontal crossbars with turned gold/silver end-caps
  [
    { y: 5.52, mat: mats.thaiRoofGold },
    { y: 7.98, mat: mats.metalPole },
  ].forEach(({ y: barY, mat: tipMat }) => {
    const crossbar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 8.8, 20), d),
      mats.signSteelDark,
    );
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, barY, 0);
    signMonument.add(crossbar);

    [-4.5, 4.5].forEach((ex) => {
      const tip = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.14, 0.34, 16), d),
        tipMat,
      );
      tip.rotation.z = ex < 0 ? Math.PI / 2 : -Math.PI / 2;
      tip.position.set(ex, barY, 0);
      signMonument.add(tip);
    });
  });

  // Royal Award Sign Panel (Double-sided with brushed silver frame)
  const awardBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.65, 2.55, 0.14), d),
    mats.metalPole,
  );
  awardBacking.position.set(0, 6.76, 0);
  signMonument.add(awardBacking);

  const awardFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.45, 2.38), d),
    mats.signAwardMat,
  );
  awardFront.position.set(0, 6.76, 0.08);
  signMonument.add(awardFront);

  const awardBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.45, 2.38), d),
    mats.signAwardMat,
  );
  awardBack.position.set(0, 6.76, -0.08);
  awardBack.rotation.y = Math.PI;
  signMonument.add(awardBack);

  // Small blue donor sub-plaque underneath award plaque
  const donorBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.75, 0.62, 0.1), d),
    mats.metalPole,
  );
  donorBacking.position.set(0, 5.05, 0);
  signMonument.add(donorBacking);

  const donorFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.6, 0.52), d),
    mats.signDonorMat,
  );
  donorFront.position.set(0, 5.05, 0.06);
  signMonument.add(donorFront);

  const donorBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.6, 0.52), d),
    mats.signDonorMat,
  );
  donorBack.position.set(0, 5.05, -0.06);
  donorBack.rotation.y = Math.PI;
  signMonument.add(donorBack);

  // Recessed modern landscape spotlights illuminating both granite sign & award plaque
  [-3.4, 0, 3.4].forEach((sx) => {
    const spotHousing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.36, 16), d),
      mats.signSpotMat,
    );
    spotHousing.position.set(sx, 0.38, 1.85);
    spotHousing.rotation.x = -0.55;
    signMonument.add(spotHousing);
  });
  gateSignGroup.add(signMonument);

  addNightPointLight(gateSignGroup, 22, 3.6, 55.6, 0xffe8a3, 22, 18, nightRefs);
  addNightPointLight(gateSignGroup, 22, 7.2, 54.4, 0xfff3c4, 14, 14, nightRefs);
  addNightPointLight(gateSignGroup, 10, 4.5, 52.5, 0xffd27d, 16, 18, nightRefs);

  enableShadows(gateSignGroup);
  registerClickable(gateSignGroup, 'gate_sign', clickables);
  scene.add(gateSignGroup);

  // ============================================================================
  // 4. WATER DITCHES (คูน้ำ) & PONDS (บ่อน้ำ)
  // ============================================================================
  const addPond = (
    cx: number,
    cz: number,
    w: number,
    depth: number,
    rotY = 0,
  ) => {
    const pondGroup = new THREE.Group();
    pondGroup.position.set(cx, 0, cz);
    pondGroup.rotation.y = rotY;

    const rim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(w * 0.54, w * 0.58, 0.28, 24), d),
      mats.stoneRim,
    );
    rim.scale.set(1, 1, depth / w);
    rim.position.y = 0.12;
    pondGroup.add(rim);

    const water = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(w * 0.49, w * 0.49, 0.18, 24), d),
      mats.waterPond,
    );
    water.scale.set(1, 1, depth / w);
    water.position.y = 0.2;
    pondGroup.add(water);
    waterMeshes.push(water);

    // Cute smooth lily pads
    const padMat = mats.grassCourtyard;
    for (let i = 0; i < 4; i++) {
      const pad = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 14), d),
        padMat,
      );
      pad.position.set(
        (i - 1.5) * (w * 0.18),
        0.31,
        Math.sin(i * 1.7) * (depth * 0.18),
      );
      pondGroup.add(pad);
    }

    enableShadows(pondGroup, false, true);
    scene.add(pondGroup);
  };

  // Front ditch inside green-yellow wall (คูน้ำหน้าโรงเรียน)
  const frontDitch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(24, 0.16, 2.2), d),
    mats.waterPond,
  );
  frontDitch.position.set(-8, 0.08, 49.3);
  frontDitch.receiveShadow = true;
  scene.add(frontDitch);
  waterMeshes.push(frontDitch);

  // Side ditch between ห้องพยาบาล & โรงอาหาร
  const leftDitch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(29, 0.16, 1.8), d),
    mats.waterPond,
  );
  leftDitch.position.set(31, 0.08, 24.4);
  leftDitch.receiveShadow = true;
  scene.add(leftDitch);
  waterMeshes.push(leftDitch);

  // Top-left corner pond (บ่อน้ำมุมซ้ายหน้า)
  addPond(-35, 43, 14, 9.5);
  // Pond in front-right garden strip of Building 1 (clear of portico & dual stairs)
  addPond(1.0, 11.4, 4.2, 2.2);
  // Pond behind Building 2 (บ่อน้ำหลังอาคาร 2)
  addPond(-8.5, -26, 11.5, 8.8);

  // ============================================================================
  // 5. FRONT-RIGHT ZONE: ศาลาพระครูอุดมคณารักษ์, ศาลเจ้า, ห้องพยาบาล, โรงอาหาร
  // ============================================================================
  // 5a. ศาลาพระครูอุดมคณารักษ์ (Ornate Multi-Tiered Thai Pavilion)
  const salaGroup = new THREE.Group();
  salaGroup.position.set(25, 0, 40);

  // 3-tier stepped marble/concrete base
  const salaBase1 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.2, 0.4, 9.4), d),
    mats.concreteBase,
  );
  salaBase1.position.y = 0.2;
  salaGroup.add(salaBase1);

  const salaBase2 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.0, 0.35, 8.2), d),
    mats.wallWhite,
  );
  salaBase2.position.y = 0.575;
  salaGroup.add(salaBase2);

  const salaFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.2, 0.22, 7.4), d),
    mats.wallCream,
  );
  salaFloor.position.y = 0.86;
  salaGroup.add(salaFloor);

  // Front entry stairs & Naga-style low-poly balustrade rails
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.2, 0.24, 0.65), d),
      mats.wallWhite,
    );
    step.position.set(0, 0.14 + s * 0.24, 4.9 - s * 0.5);
    salaGroup.add(step);
  }
  [-1.7, 1.7].forEach((rx) => {
    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.26, 0.55, 2.0), d),
      mats.thaiRoofGold,
    );
    rail.position.set(rx, 0.65, 4.35);
    rail.rotation.x = 0.35;
    salaGroup.add(rail);
  });

  // 8 ornate red pillars with golden lotus-bud capitals
  [-3.8, -1.3, 1.3, 3.8].forEach((px) => {
    [-2.9, 2.9].forEach((pz) => {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 3.5, 8), d),
        mats.shrineRed,
      );
      col.position.set(px, 2.7, pz);
      salaGroup.add(col);

      const capital = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.36, 0.22, 0.35, 8), d),
        mats.thaiRoofGold,
      );
      capital.position.set(px, 4.35, pz);
      salaGroup.add(capital);
    });
  });

  // Altar, golden halo arch & Buddha/Monk statue inside
  const altar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.0, 1.15, 1.7), d),
    mats.woodWarm,
  );
  altar.position.set(0, 1.55, -1.4);
  salaGroup.add(altar);

  const haloArch = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.1, 1.1, 0.16, 12, 1, false, 0, Math.PI), d),
    mats.thaiRoofGold,
  );
  haloArch.rotation.z = Math.PI / 2;
  haloArch.rotation.y = Math.PI / 2;
  haloArch.position.set(0, 2.9, -1.85);
  salaGroup.add(haloArch);

  const statueBody = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.68, 1.45, 7), d),
    mats.thaiRoofGold,
  );
  statueBody.position.set(0, 2.8, -1.35);
  salaGroup.add(statueBody);

  const statueHead = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.36, 1), d),
    mats.thaiRoofGold,
  );
  statueHead.position.set(0, 3.65, -1.35);
  salaGroup.add(statueHead);

  // Flower offering vases
  [-0.95, 0.95].forEach((vx) => {
    const vase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.1, 0.36, 6), d),
      mats.thaiRoofGold,
    );
    vase.position.set(vx, 2.3, -0.85);
    salaGroup.add(vase);
  });

  // 3-Tiered Thai Roof with ornate golden gable tympanum (หน้าบัน)
  const salaRoof1 = createGableRoof(11.0, 9.2, 2.5, mats.thaiRoofOrange, mats.thaiRoofGold, d);
  salaRoof1.position.y = 4.45;
  salaGroup.add(salaRoof1);

  const salaRoof2 = createGableRoof(8.4, 6.8, 2.2, mats.thaiRoofOrange, mats.thaiRoofGold, d);
  salaRoof2.position.y = 5.45;
  salaGroup.add(salaRoof2);

  const salaRoof3 = createGableRoof(5.8, 4.6, 1.7, mats.thaiRoofOrange, mats.thaiRoofGold, d);
  salaRoof3.position.y = 6.35;
  salaGroup.add(salaRoof3);

  // Golden gable face plaques (หน้าบันซ้าย-ขวา)
  [-5.9, 5.9].forEach((gx) => {
    const gableGold = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(2.8, 1.9, 3), d),
      mats.thaiRoofGold,
    );
    gableGold.rotation.y = gx < 0 ? -Math.PI / 2 : Math.PI / 2;
    gableGold.scale.set(1, 1, 0.18);
    gableGold.position.set(gx, 5.45, 0);
    salaGroup.add(gableGold);
  });

  // Cho-fa finials & corner eaves
  [-4.6, 4.6].forEach((fx) => {
    const chofa = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.24, 1.45, 5), d),
      mats.thaiRoofGold,
    );
    chofa.position.set(fx, 8.3, 0);
    chofa.rotation.z = fx < 0 ? 0.36 : -0.36;
    salaGroup.add(chofa);
  });

  // Glowing lanterns
  [-3.8, 0, 3.8].forEach((lx) => {
    const lantern = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.28, 8, 8), d),
      mats.lanternMat,
    );
    lantern.position.set(lx, 3.85, 3.3);
    salaGroup.add(lantern);
  });
  addNightPointLight(salaGroup, 0, 3.5, 0.5, 0xffaa33, 20, 18, nightRefs);

  enableShadows(salaGroup);
  registerClickable(salaGroup, 'sala_udom', clickables);
  scene.add(salaGroup);

  // 5b. ศาลเจ้า (Traditional Shrine with Curved Eaves & Incense Urn)
  const shrineGroup = new THREE.Group();
  shrineGroup.position.set(40, 0, 39);

  const shrinePlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.0, 0.55, 5.0), d),
    mats.concreteBase,
  );
  shrinePlinth.position.y = 0.275;
  shrineGroup.add(shrinePlinth);

  const shrineStep = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.4, 0.3, 1.2), d),
    mats.wallWhite,
  );
  shrineStep.position.set(0, 0.15, 2.8);
  shrineGroup.add(shrineStep);

  const shrineBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.4, 2.3, 3.2), d),
    mats.wallCream,
  );
  shrineBody.position.y = 1.7;
  shrineGroup.add(shrineBody);

  // Front red columns
  [-1.4, 1.4].forEach((sx) => {
    const col = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 2.3, 8), d),
      mats.shrineRed,
    );
    col.position.set(sx, 1.7, 1.75);
    shrineGroup.add(col);
  });

  const shrineDoor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.35, 1.65, 0.18), d),
    mats.lanternMat,
  );
  shrineDoor.position.set(0, 1.45, 1.62);
  shrineGroup.add(shrineDoor);

  // Incense urn in front
  const urn = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.32, 0.24, 0.55, 8), d),
    mats.thaiRoofGold,
  );
  urn.position.set(0, 0.82, 2.15);
  shrineGroup.add(urn);

  // Double-tiered upturned red shrine roof
  const shrineRoof1 = createHippedRoof(4.6, 4.4, 1.4, mats.shrineRed, mats.thaiRoofGold, d);
  shrineRoof1.position.y = 2.85;
  shrineGroup.add(shrineRoof1);

  const shrineRoof2 = createHippedRoof(3.0, 2.8, 1.2, mats.shrineRed, mats.thaiRoofGold, d);
  shrineRoof2.position.y = 3.85;
  shrineGroup.add(shrineRoof2);

  // Twin golden ridge pearls & corner eaves
  [-1.4, 1.4].forEach((lx) => {
    const l = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.24, 8, 8), d),
      mats.lanternMat,
    );
    l.position.set(lx, 2.45, 2.05);
    shrineGroup.add(l);

    const pearl = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.18, 6, 6), d),
      mats.thaiRoofGold,
    );
    pearl.position.set(lx * 0.6, 5.15, 0);
    shrineGroup.add(pearl);
  });
  addNightPointLight(shrineGroup, 0, 2.4, 2.2, 0xff8833, 12, 12, nightRefs);

  enableShadows(shrineGroup);
  registerClickable(shrineGroup, 'shrine', clickables);
  scene.add(shrineGroup);

  // 5c. ห้องพยาบาล (Infirmary with Entry Canopy & Medical Emblem)
  const infirmaryGroup = buildSimpleBuilding({
    x: 32,
    z: 29.5,
    width: 11.4,
    depth: 5.8,
    height: 3.4,
    wallMat: mats.wallMint,
    roofMat: mats.blueRoof,
    mats,
    disposables: d,
    nightRefs,
    windowsCount: 4,
    addPointLight: true,
    style: 'infirmary',
  });
  enableShadows(infirmaryGroup);
  registerClickable(infirmaryGroup, 'infirmary', clickables);
  scene.add(infirmaryGroup);

  // 5d. โรงอาหาร (Canteen with Colorful Food Stall Awnings & Pendant Lamps)
  const canteenGroup = new THREE.Group();
  canteenGroup.position.set(32, 0, 19);

  const canteenSlab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(16.0, 0.4, 8.2), d),
    mats.concreteBase,
  );
  canteenSlab.position.y = 0.2;
  canteenGroup.add(canteenSlab);

  // Open dining pillars with bases
  [-7.1, -2.4, 2.4, 7.1].forEach((px) => {
    [-3.4, 3.4].forEach((pz) => {
      const p = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.34, 3.6, 0.34), d),
        mats.wallWhite,
      );
      p.position.set(px, 2.1, pz);
      canteenGroup.add(p);
    });
  });

  // Food counter + colorful stall awnings along back
  const counter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(14.0, 1.15, 1.5), d),
    mats.wallCream,
  );
  counter.position.set(0, 0.95, -2.6);
  canteenGroup.add(counter);

  const awningMats = [mats.blueRoof, mats.thaiRoofOrange, mats.fenceGreen, mats.carRed];
  [-5.1, -1.7, 1.7, 5.1].forEach((ax, idx) => {
    const awning = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.1, 0.14, 1.45), d),
      awningMats[idx % awningMats.length],
    );
    awning.position.set(ax, 2.55, -2.2);
    awning.rotation.x = 0.32;
    canteenGroup.add(awning);
  });

  // Cute dining tables & benches
  [-4.6, 0, 4.6].forEach((tx) => {
    const table = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.0, 0.14, 1.25), d),
      mats.woodWarm,
    );
    table.position.set(tx, 1.05, 1.05);
    canteenGroup.add(table);

    [-0.95, 0.95].forEach((bz) => {
      const bench = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.8, 0.12, 0.42), d),
        mats.woodDark,
      );
      bench.position.set(tx, 0.68, 1.05 + bz);
      canteenGroup.add(bench);
    });
  });

  // Glowing hanging pendant lamps with shades inside canteen
  [-4.4, 0, 4.4].forEach((lx) => {
    const shade = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.42, 0.28, 8), d),
      mats.blueRoofDark,
    );
    shade.position.set(lx, 3.45, 0.4);
    canteenGroup.add(shade);

    const bulb = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.22, 8, 8), d),
      mats.lampBulbMat,
    );
    bulb.position.set(lx, 3.25, 0.4);
    canteenGroup.add(bulb);
  });
  addNightPointLight(canteenGroup, 0, 3.1, 0.4, 0xffd275, 22, 18, nightRefs);

  const canteenFascia = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(16.8, 0.22, 8.8), d),
    mats.wallWhite,
  );
  canteenFascia.position.y = 3.82;
  canteenGroup.add(canteenFascia);

  const canteenRoof = createHippedRoof(16.4, 8.4, 2.4, mats.blueRoof, mats.blueRoofDark, d);
  canteenRoof.position.y = 3.92;
  canteenGroup.add(canteenRoof);

  enableShadows(canteenGroup);
  registerClickable(canteenGroup, 'canteen', clickables);
  scene.add(canteenGroup);

  // ============================================================================
  // 6. FRONT-LEFT ZONE: ป้อมยาม, เสาธงชาติ, สนามตะกร้อ, โรงน้ำ, ศาลา6เหลี่ยม
  // ============================================================================
  // 6a. ป้อมยาม (Guardhouse with Canopy Overhang & Striped Barrier)
  const guardGroup = new THREE.Group();
  guardGroup.position.set(1.2, 0, 44);

  const guardBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.2, 0.35, 4.2), d),
    mats.concreteBase,
  );
  guardBase.position.y = 0.175;
  guardGroup.add(guardBase);

  const guardWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.2, 2.8, 3.2), d),
    mats.wallCream,
  );
  guardWall.position.y = 1.75;
  guardGroup.add(guardWall);

  // Green-white school wraparound desk band & sun canopy
  const guardBand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.35, 0.35, 3.35), d),
    mats.fenceGreen,
  );
  guardBand.position.y = 1.35;
  guardGroup.add(guardBand);

  const guardWin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.28, 1.05, 2.1), d),
    mats.windowMat,
  );
  guardWin.position.y = 2.05;
  guardGroup.add(guardWin);

  const guardWin2 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 1.05, 3.28), d),
    mats.windowMat,
  );
  guardWin2.position.y = 2.05;
  guardGroup.add(guardWin2);

  const guardRoof = createHippedRoof(4.3, 4.3, 1.5, mats.blueRoof, mats.blueRoofDark, d);
  guardRoof.position.y = 3.15;
  guardGroup.add(guardRoof);

  const beacon = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.22, 8, 8), d),
    mats.lanternMat,
  );
  beacon.position.y = 4.8;
  guardGroup.add(beacon);

  // Red-white striped barrier arm extending toward entrance road
  for (let s = 0; s < 5; s++) {
    const seg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.84, 0.16, 0.16), d),
      s % 2 === 0 ? mats.redCrossMat : mats.wallWhite,
    );
    seg.position.set(1.9 + s * 0.84, 1.2 + s * 0.08, 0.9);
    seg.rotation.z = 0.1;
    guardGroup.add(seg);
  }

  addNightPointLight(guardGroup, 0, 2.6, 0, 0xffd275, 12, 12, nightRefs);
  enableShadows(guardGroup);
  registerClickable(guardGroup, 'guardhouse', clickables);
  scene.add(guardGroup);

  // 6b. Front Courtyard Lawn + เสาธงชาติ (Flagpole)
  const frontLawn = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(22, 0.08, 26), d),
    mats.grassCourtyard,
  );
  frontLawn.position.set(-8.5, 0.02, 33);
  frontLawn.receiveShadow = true;
  scene.add(frontLawn);

  const flagGroup = new THREE.Group();
  flagGroup.position.set(-8.5, 0, 24);

  // Outer stone apron & two-tier flagpole base (ฐานโดยรอบ)
  const flagApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.0, 0.14, 7.0), d),
    mats.sidewalk,
  );
  flagApron.position.y = 0.07;
  flagGroup.add(flagApron);

  const pod1 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.8, 0.36, 5.8), d),
    mats.wallWhite,
  );
  pod1.position.y = 0.32;
  flagGroup.add(pod1);

  const pod1Trim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.92, 0.07, 5.92), d),
    mats.fenceGreen,
  );
  pod1Trim.position.y = 0.51;
  flagGroup.add(pod1Trim);

  const pod2 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.5, 0.44, 3.5), d),
    mats.fenceGreen,
  );
  pod2.position.y = 0.74;
  flagGroup.add(pod2);

  const pod2Cap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.68, 0.09, 3.68), d),
    mats.wallWhite,
  );
  pod2Cap.position.y = 0.98;
  flagGroup.add(pod2Cap);

  // Small staircases on all 4 sides (บันไดเล็กๆ ขึ้นเสาธงสี่ด้าน) + bright red Ixora rows (แนวต้นเข็มสีแดงสดใส)
  const ixoraLeafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 });
  const ixoraRedMat1 = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.52,
    emissive: 0x991b1b,
    emissiveIntensity: 0.12,
  });
  const ixoraRedMat2 = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.55,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.1,
  });
  d.materials.push(ixoraLeafMat, ixoraRedMat1, ixoraRedMat2);

  const step1Geo = trackGeo(new THREE.BoxGeometry(1.72, 0.17, 0.36), d);
  const step2Geo = trackGeo(new THREE.BoxGeometry(1.72, 0.34, 0.36), d);
  const step3Geo = trackGeo(new THREE.BoxGeometry(1.72, 0.5, 0.34), d);
  const stairCurbGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.48, 0.96), d);
  const planterBoxGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.22, 0.54), d);
  const ixoraBushGeo = trackGeo(new THREE.IcosahedronGeometry(0.28, 1), d);
  const ixoraBloomGeo = trackGeo(new THREE.IcosahedronGeometry(0.16, 1), d);

  for (let side = 0; side < 4; side++) {
    const sideGroup = new THREE.Group();
    sideGroup.rotation.y = (side * Math.PI) / 2;

    // 3 small steps leading onto pod1
    const s1 = new THREE.Mesh(step1Geo, mats.sidewalk);
    s1.position.set(0, 0.085, 3.48);
    const s2 = new THREE.Mesh(step2Geo, mats.wallWhite);
    s2.position.set(0, 0.17, 3.18);
    const s3 = new THREE.Mesh(step3Geo, mats.sidewalk);
    s3.position.set(0, 0.25, 2.9);
    sideGroup.add(s1, s2, s3);

    [-0.93, 0.93].forEach((cx) => {
      const curb = new THREE.Mesh(stairCurbGeo, mats.wallWhite);
      curb.position.set(cx, 0.24, 3.16);
      sideGroup.add(curb);
    });

    // Two flanking bright-red Ixora planter strips per side (plus corner wrap)
    [-2.02, 2.02].forEach((px) => {
      const pBox = new THREE.Mesh(planterBoxGeo, mats.wallWhite);
      pBox.position.set(px, 0.15, 3.18);
      sideGroup.add(pBox);

      for (let b = -2; b <= 2; b++) {
        const bx = px + b * 0.34;
        const bush = new THREE.Mesh(ixoraBushGeo, ixoraLeafMat);
        bush.scale.set(1.0, 0.9, 1.0);
        bush.position.set(bx, 0.36, 3.18);
        sideGroup.add(bush);

        const bloomTop = new THREE.Mesh(
          ixoraBloomGeo,
          (b + side) % 2 === 0 ? ixoraRedMat1 : ixoraRedMat2,
        );
        bloomTop.position.set(bx + (b % 2) * 0.05, 0.56, 3.18);
        sideGroup.add(bloomTop);

        const bloomFront = new THREE.Mesh(
          ixoraBloomGeo,
          (b + side) % 2 === 0 ? ixoraRedMat2 : ixoraRedMat1,
        );
        bloomFront.scale.setScalar(0.82);
        bloomFront.position.set(bx - (b % 2) * 0.06, 0.44, 3.36);
        sideGroup.add(bloomFront);
      }
    });

    // Corner red Ixora cluster bridging adjacent sides
    const cornerBush = new THREE.Mesh(ixoraBushGeo, ixoraLeafMat);
    cornerBush.scale.set(1.15, 1.0, 1.15);
    cornerBush.position.set(3.16, 0.38, 3.16);
    const cornerBloom1 = new THREE.Mesh(ixoraBloomGeo, ixoraRedMat1);
    cornerBloom1.scale.setScalar(1.15);
    cornerBloom1.position.set(3.16, 0.6, 3.16);
    const cornerBloom2 = new THREE.Mesh(ixoraBloomGeo, ixoraRedMat2);
    cornerBloom2.scale.setScalar(0.95);
    cornerBloom2.position.set(3.26, 0.48, 3.26);
    sideGroup.add(cornerBush, cornerBloom1, cornerBloom2);

    flagGroup.add(sideGroup);
  }

  const pole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.18, 12.2, 16), d),
    mats.metalPole,
  );
  pole.position.y = 7.1;
  flagGroup.add(pole);

  const poleTop = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.24, 16, 12), d),
    mats.goldAccent,
  );
  poleTop.position.y = 13.3;
  flagGroup.add(poleTop);

  // Subdivided flag plane for smooth wave animation
  const flagGeo = trackGeo(new THREE.PlaneGeometry(3.2, 2.0, 10, 4), d);
  flagGeo.translate(1.6, 0, 0);
  const flagMesh = new THREE.Mesh(flagGeo, mats.thaiFlagMat);
  flagMesh.position.set(0.1, 11.7, 0);
  flagGroup.add(flagMesh);

  addNightPointLight(flagGroup, 0, 2.2, 2.2, 0xfff3c4, 14, 16, nightRefs);
  enableShadows(flagGroup);
  registerClickable(flagGroup, 'flagpole', clickables);
  scene.add(flagGroup);

  // 6c. สนามตะกร้อ + ศาลา6เหลี่ยม + โรงน้ำโรงเรียน
  const rightSportsGroup = new THREE.Group();
  rightSportsGroup.position.set(-34, 0, 30);

  // Takraw court
  const takrawCourt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.2, 0.12, 13.6), d),
    mats.takrawCourtMat,
  );
  takrawCourt.position.set(-2, 0.06, 1);
  rightSportsGroup.add(takrawCourt);

  // Net posts & net
  [-5.6, 1.6].forEach((nx) => {
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 8), d),
      mats.metalPole,
    );
    post.position.set(nx, 0.9, 1);
    rightSportsGroup.add(post);
  });
  const takrawNet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.1, 0.7, 0.06), d),
    mats.netWhite,
  );
  takrawNet.position.set(-2, 1.4, 1);
  rightSportsGroup.add(takrawNet);

  // Spectator benches
  [3.8, 3.8].forEach((bx, idx) => {
    const bench = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.1, 0.45, 3.6), d),
      mats.woodWarm,
    );
    bench.position.set(bx, 0.25, idx === 0 ? -2 : 4);
    rightSportsGroup.add(bench);
  });

  // ศาลา6เหลี่ยม (Hexagonal Pavilion with Perimeter Bench & Tiered Spire)
  const hexBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(3.4, 3.7, 0.55, 6), d),
    mats.concreteBase,
  );
  hexBase.position.set(8, 0.275, -8.5);
  rightSportsGroup.add(hexBase);

  const hexBenchRing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.75, 2.75, 0.4, 6), d),
    mats.woodWarm,
  );
  hexBenchRing.position.set(8, 0.72, -8.5);
  rightSportsGroup.add(hexBenchRing);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.12, 0.15, 2.7, 6), d),
      mats.wallWhite,
    );
    post.position.set(8 + Math.cos(a) * 2.55, 1.85, -8.5 + Math.sin(a) * 2.55);
    rightSportsGroup.add(post);
  }

  const hexFascia = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(3.7, 3.7, 0.2, 6), d),
    mats.wallWhite,
  );
  hexFascia.position.set(8, 3.25, -8.5);
  rightSportsGroup.add(hexFascia);

  const hexRoof = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(4.0, 2.0, 6), d),
    mats.blueRoof,
  );
  hexRoof.position.set(8, 4.3, -8.5);
  rightSportsGroup.add(hexRoof);

  const hexRoofTop = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(1.8, 1.3, 6), d),
    mats.blueRoofDark,
  );
  hexRoofTop.position.set(8, 5.4, -8.5);
  rightSportsGroup.add(hexRoofTop);

  const octSpire = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.24, 0.9, 6), d),
    mats.thaiRoofGold,
  );
  octSpire.position.set(8, 6.35, -8.5);
  rightSportsGroup.add(octSpire);

  const octLantern = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.25, 8, 8), d),
    mats.lanternMat,
  );
  octLantern.position.set(8, 2.95, -8.5);
  rightSportsGroup.add(octLantern);

  // โรงน้ำโรงเรียน (Water Station with Blue Water Tanks)
  const waterHouse = buildSimpleBuilding({
    x: -10.5,
    z: -7.5,
    width: 4.5,
    depth: 5.5,
    height: 2.7,
    wallMat: mats.wallWhite,
    roofMat: mats.blueRoof,
    mats,
    disposables: d,
    nightRefs,
    windowsCount: 2,
    addPointLight: false,
    style: 'water',
  });
  rightSportsGroup.add(waterHouse);

  enableShadows(rightSportsGroup);
  registerClickable(rightSportsGroup, 'takraw_pavilion', clickables);
  scene.add(rightSportsGroup);

  // ============================================================================
  // 7. MIDDLE-CENTER ZONE: อาคาร 1 (2 ชั้น), ทางเชื่อม, อาคาร 2 (2 ชั้น), ศาลากลางน้ำ, โรงจอดรถ
  // ============================================================================
  // 7a. อาคาร 1 (2 ชั้น หลังคาสีฟ้า · บันได 2 ฝั่ง · ห้องคอมฯ 2 ห้อง / ห้องเรียน / ห้อง ผอ. / ห้องบานบุรี)
  const bldg1Built = buildBuilding1WithRooms({
    x: -5.4,
    z: 6,
    width: 15.6,
    depth: 6.8,
    mats,
    disposables: d,
    nightRefs,
    clickables,
  });
  scene.add(bldg1Built.group);

  // Decorative front garden stone sign + ตู้กดน้ำ (positioned cleanly east of Building 1 right stairs)
  const gardenSign = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.6, 1.65, 0.36), d),
    mats.concreteBase,
  );
  gardenSign.position.set(5.9, 0.825, 10.2);
  gardenSign.castShadow = true;
  scene.add(gardenSign);

  const gardenSignFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.35, 1.32), d),
    mats.signGardenMat,
  );
  gardenSignFace.position.set(5.9, 0.86, 10.4);
  scene.add(gardenSignFace);

  const coolerKiosk = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.3, 1.6, 0.9), d),
    mats.metalPole,
  );
  coolerKiosk.position.set(5.9, 0.8, 0.2);
  coolerKiosk.castShadow = true;
  scene.add(coolerKiosk);

  // 7b. ทางเชื่อมอาคาร 1–2 (Covered Walkway Bridge)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(-4.5, 0, -4);

  const bridgeFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 0.28, 13.5), d),
    mats.concreteBase,
  );
  bridgeFloor.position.y = 0.14;
  bridgeGroup.add(bridgeFloor);

  [-4.5, 0, 4.5].forEach((bz) => {
    [-1.1, 1.1].forEach((bx) => {
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 3.2, 6), d),
        mats.metalPole,
      );
      post.position.set(bx, 1.7, bz);
      bridgeGroup.add(post);
    });
  });

  const bridgeRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.2, 0.35, 14.0), d),
    mats.blueRoof,
  );
  bridgeRoof.position.y = 3.4;
  bridgeGroup.add(bridgeRoof);

  enableShadows(bridgeGroup);
  registerClickable(bridgeGroup, 'bridge_1_2', clickables);
  scene.add(bridgeGroup);

  // 7c. อาคาร 2 (2 ชั้น · ห้องสมุด+ดิจิทัล / แลปวิทย์ 2 ห้อง / ม.3-6 / พระพุทธศาสนา)
  const bldg2Built = buildBuilding2WithRooms({
    x: -1.2,
    z: -13.5,
    width: 14.2,
    depth: 6.8,
    mats,
    disposables: d,
    nightRefs,
    clickables,
  });
  scene.add(bldg2Built.group);

  // Small cozy courtyard lawn ("หญ้าเล็กๆ")
  const smallLawn = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.0, 0.08, 8.2), d),
    mats.grassCourtyard,
  );
  smallLawn.position.set(2.5, 0.02, -26);
  smallLawn.receiveShadow = true;
  scene.add(smallLawn);

  // 7d. ศาลากลางน้ำ (Ornate Water Pavilion with Railed Bridge over Pond)
  const waterPavGroup = new THREE.Group();
  waterPavGroup.position.set(-8.5, 0, -26);

  const deck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.6, 0.38, 4.6), d),
    mats.woodWarm,
  );
  deck.position.y = 0.48;
  waterPavGroup.add(deck);

  // Wooden footbridge with side railings connecting from smallLawn side
  const footbridge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 0.24, 1.65), d),
    mats.woodDark,
  );
  footbridge.position.set(4.0, 0.44, 0);
  waterPavGroup.add(footbridge);

  [-0.78, 0.78].forEach((rz) => {
    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.2, 0.1, 0.1), d),
      mats.woodWarm,
    );
    rail.position.set(4.0, 1.02, rz);
    waterPavGroup.add(rail);

    [2.4, 4.0, 5.6].forEach((rx) => {
      const post = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.12, 0.65, 0.12), d),
        mats.woodDark,
      );
      post.position.set(rx, 0.75, rz);
      waterPavGroup.add(post);
    });
  });

  // Perimeter benches & rails on pavilion deck
  [-1.9, 1.9].forEach((pz) => {
    const seat = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.4, 0.18, 0.5), d),
      mats.woodWarm,
    );
    seat.position.set(0, 0.9, pz);
    waterPavGroup.add(seat);
  });

  [-1.75, 1.75].forEach((px) => {
    [-1.75, 1.75].forEach((pz) => {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.13, 0.15, 2.6, 6), d),
        mats.shrineRed,
      );
      col.position.set(px, 1.95, pz);
      waterPavGroup.add(col);
    });
  });

  const wpRoof1 = createHippedRoof(5.0, 5.0, 1.5, mats.thaiRoofOrange, mats.thaiRoofGold, d);
  wpRoof1.position.y = 3.25;
  waterPavGroup.add(wpRoof1);

  const wpRoof2 = createHippedRoof(3.0, 3.0, 1.3, mats.thaiRoofOrange, mats.thaiRoofGold, d);
  wpRoof2.position.y = 4.2;
  waterPavGroup.add(wpRoof2);

  const wpSpire = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.2, 0.8, 6), d),
    mats.thaiRoofGold,
  );
  wpSpire.position.y = 5.75;
  waterPavGroup.add(wpSpire);

  const wpLantern = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.26, 8, 8), d),
    mats.lanternMat,
  );
  wpLantern.position.set(0, 2.9, 0);
  waterPavGroup.add(wpLantern);
  addNightPointLight(waterPavGroup, 0, 2.6, 0, 0xffaa44, 14, 14, nightRefs);

  enableShadows(waterPavGroup);
  registerClickable(waterPavGroup, 'water_pavilion', clickables);
  scene.add(waterPavGroup);

  // 7e. โรงจอดรถข้างอาคาร 2 ฝั่งซ้าย (Carport on Opposite Side of Building 2)
  const parkingGroup = new THREE.Group();
  parkingGroup.position.set(-12.8, 0, -14.2);

  // Asphalt apron connecting directly to West academic loop road (X = -15.8)
  const parkApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.2, 0.1, 10.6), d),
    mats.asphaltRoad,
  );
  parkApron.position.set(-2.5, 0.02, 0);
  parkingGroup.add(parkApron);

  const parkSlab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.8, 0.18, 11.2), d),
    mats.concreteBase,
  );
  parkSlab.position.y = 0.09;
  parkingGroup.add(parkSlab);

  // White parking bay stripes
  [-1.7, 1.7].forEach((sz) => {
    const stripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.0, 0.04, 0.14), d),
      mats.wallWhite,
    );
    stripe.position.set(-0.1, 0.19, sz);
    parkingGroup.add(stripe);
  });

  // Steel carport columns & beams
  [-1.95, 1.95].forEach((px) => {
    [-4.9, -1.7, 1.7, 4.9].forEach((pz) => {
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 3.05, 6), d),
        mats.metalPole,
      );
      post.position.set(px, 1.6, pz);
      parkingGroup.add(post);
    });
  });

  // White roof fascia trim & sloped dark blue carport canopy
  const parkFascia = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.6, 0.16, 11.9), d),
    mats.wallWhite,
  );
  parkFascia.position.y = 3.12;
  parkFascia.rotation.z = 0.08;
  parkingGroup.add(parkFascia);

  const parkRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.3, 0.22, 11.6), d),
    mats.blueRoofDark,
  );
  parkRoof.position.y = 3.24;
  parkRoof.rotation.z = 0.08;
  parkingGroup.add(parkRoof);

  // Overhead carport ceiling lamps
  [-3.2, 3.2].forEach((lz) => {
    const bulb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 0.1, 1.2), d),
      mats.lampBulbMat,
    );
    bulb.position.set(0, 3.02, lz);
    parkingGroup.add(bulb);
  });
  addNightPointLight(parkingGroup, -1.5, 2.8, 0, 0xffe4a0, 14, 15, nightRefs);

  // Cute low-poly parked cars facing West toward the academic loop road
  const carColors = [mats.carSilver, mats.carRed, mats.carBlue];
  [-3.4, 0, 3.4].forEach((cz, i) => {
    const car = buildLowPolyCar(carColors[i], mats, d);
    car.position.set(-0.1, 0.18, cz);
    car.rotation.y = -Math.PI / 2;
    parkingGroup.add(car);
  });

  enableShadows(parkingGroup);
  registerClickable(parkingGroup, 'parking', clickables);
  scene.add(parkingGroup);

  // ============================================================================
  // 8. MIDDLE-RIGHT ROW ("ทั้ง 4 อันติดกัน"), โรงเพาะชำ, ห้องน้ำหญิง/ชาย
  // ============================================================================
  // 4 attached rooms: ห้องดนตรี, ห้องเก็บของ 1, ห้องเก็บของ 2, โรงปุ๋ยหมัก
  const fourRowGroup = new THREE.Group();
  fourRowGroup.position.set(32, 0, -2);
  const rowStyles: Array<'music' | 'storage' | 'compost'> = [
    'music',
    'storage',
    'storage',
    'compost',
  ];
  [12, 4, -4, -12].forEach((rz, idx) => {
    const unit = buildSimpleBuilding({
      x: 0,
      z: rz,
      width: 10.5,
      depth: 6.4,
      height: 3.15,
      wallMat: idx === 3 ? mats.wallMint : mats.wallCream,
      roofMat: idx === 3 ? mats.blueRoofDark : mats.blueRoof,
      mats,
      disposables: d,
      nightRefs,
      windowsCount: 3,
      addPointLight: idx === 0,
      rotateY: Math.PI / 2,
      style: rowStyles[idx],
    });
    fourRowGroup.add(unit);
  });
  enableShadows(fourRowGroup);
  registerClickable(fourRowGroup, 'music_storage_row', clickables);
  scene.add(fourRowGroup);

  // โรงเพาะชำ (Greenhouse Nursery with Structural Ribs & Seedlings)
  const nurseryGroup = new THREE.Group();
  nurseryGroup.position.set(36, 0, -24);

  const nBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.8, 0.55, 6.0), d),
    mats.concreteBase,
  );
  nBase.position.y = 0.275;
  nurseryGroup.add(nBase);

  const nGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.0, 2.5, 5.2), d),
    mats.greenhouseGlass,
  );
  nGlass.position.y = 1.8;
  nurseryGroup.add(nGlass);

  // Aluminum structural ribs
  [-4.9, -1.6, 1.6, 4.9].forEach((rx) => {
    const ribL = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 2.6, 0.14), d),
      mats.metalPole,
    );
    ribL.position.set(rx, 1.8, 2.62);
    nurseryGroup.add(ribL);

    const ribR = ribL.clone();
    ribR.position.z = -2.62;
    nurseryGroup.add(ribR);
  });

  const nRoof = createGableRoof(10.2, 5.4, 1.6, mats.greenhouseGlass, mats.metalPole, d);
  nRoof.position.y = 3.05;
  nurseryGroup.add(nRoof);

  // Plant beds & cute green seedling rows inside
  [-2.6, 2.6].forEach((px) => {
    const bed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.8, 0.6, 3.4), d),
      mats.woodWarm,
    );
    bed.position.set(px, 0.85, 0);
    nurseryGroup.add(bed);

    const plants = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.4, 0.35, 3.0), d),
      mats.grassLawn,
    );
    plants.position.set(px, 1.25, 0);
    nurseryGroup.add(plants);
  });

  enableShadows(nurseryGroup);
  registerClickable(nurseryGroup, 'nursery', clickables);
  scene.add(nurseryGroup);

  // ห้องน้ำหญิง (สีชมพู + กระจกหน้าห้องน้ำ) & ห้องน้ำชาย (สีฟ้า) + ป้าย + ทางเดินเข้าสั้นๆ
  const restroomGroup = buildSplitRestrooms(mats, nightRefs, d);
  enableShadows(restroomGroup);
  registerClickable(restroomGroup, 'restrooms', clickables);
  scene.add(restroomGroup);

  // ============================================================================
  // 9. LEFT & BACK ZONE: ยิม, สนามฟุตบอล, คหกรรม, โรงฝึกงานช่าง
  // ============================================================================
  // 9a. ยิม (Grand Gymnasium with Clerestory Monitor Roof & Portico)
  const gymGroup = new THREE.Group();
  gymGroup.position.set(-28, 0, 3);

  const gymPlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.2, 0.55, 17.2), d),
    mats.concreteBase,
  );
  gymPlinth.position.y = 0.275;
  gymGroup.add(gymPlinth);

  const gymBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.8, 5.4, 15.6), d),
    mats.wallCream,
  );
  gymBody.position.y = 3.25;
  gymGroup.add(gymBody);

  // Structural side pilasters & school-colored trim stripe
  const gymStripe = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.0, 0.35, 15.8), d),
    mats.fenceGreen,
  );
  gymStripe.position.y = 5.65;
  gymGroup.add(gymStripe);

  [-5.45, 5.45].forEach((wx) => {
    [-5.8, -2.0, 2.0, 5.8].forEach((pz) => {
      const pilaster = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.32, 5.4, 0.45), d),
        mats.wallWhite,
      );
      pilaster.position.set(wx, 3.25, pz);
      gymGroup.add(pilaster);
    });
    [-4.0, 0, 4.0].forEach((wz) => {
      const win = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.16, 1.5, 2.8), d),
        mats.windowMat,
      );
      win.position.set(wx, 4.35, wz);
      gymGroup.add(win);

      const hood = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.42, 0.14, 3.0), d),
        mats.blueRoofDark,
      );
      hood.position.set(wx + (wx < 0 ? -0.15 : 0.15), 5.15, wz);
      gymGroup.add(hood);
    });
  });

  // Grand entrance portico & steps
  const gymSteps = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.6, 0.4, 1.6), d),
    mats.wallWhite,
  );
  gymSteps.position.set(0, 0.2, 8.6);
  gymGroup.add(gymSteps);

  const gymDoor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 3.0, 0.25), d),
    mats.blueRoofDark,
  );
  gymDoor.position.set(0, 2.05, 7.82);
  gymGroup.add(gymDoor);

  const gymCanopy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.8, 0.28, 2.2), d),
    mats.blueRoof,
  );
  gymCanopy.position.set(0, 3.7, 8.6);
  gymGroup.add(gymCanopy);

  // Main blue hipped roof + elevated clerestory monitor roof
  const gymRoof = createHippedRoof(11.8, 16.4, 2.4, mats.blueRoof, mats.blueRoofDark, d);
  gymRoof.position.y = 5.95;
  gymGroup.add(gymRoof);

  const monitorBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.2, 0.9, 9.6), d),
    mats.windowMat,
  );
  monitorBox.position.y = 7.9;
  gymGroup.add(monitorBox);

  const monitorRoof = createHippedRoof(4.6, 10.0, 1.2, mats.blueRoofDark, mats.thaiRoofGold, d);
  monitorRoof.position.y = 8.35;
  gymGroup.add(monitorRoof);

  addNightPointLight(gymGroup, 0, 4.5, 9.2, 0xffe4a0, 18, 18, nightRefs);
  enableShadows(gymGroup);
  registerClickable(gymGroup, 'gym', clickables);
  scene.add(gymGroup);

  // 9b. สนามฟุตบอล (Football Pitch & Goals)
  const fieldGroup = new THREE.Group();
  fieldGroup.position.set(-40, 0, -13);

  const pitch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(14.5, 0.1, 25), d),
    mats.footballPitchMat,
  );
  pitch.position.y = 0.05;
  fieldGroup.add(pitch);

  // Two soccer goals (north & south ends)
  [-11.3, 11.3].forEach((gz) => {
    const goal = buildSoccerGoal(mats, d);
    goal.position.set(0, 0.1, gz);
    if (gz > 0) goal.rotation.y = Math.PI;
    fieldGroup.add(goal);
  });

  enableShadows(fieldGroup, true, true);
  registerClickable(fieldGroup, 'football_field', clickables);
  scene.add(fieldGroup);

  // 9c. คหกรรม & โรงฝึกงานช่าง (Back Buildings)
  const backGroup = new THREE.Group();
  const homeEc = buildSimpleBuilding({
    x: -1,
    z: -49.5,
    width: 11.5,
    depth: 6.5,
    height: 3.35,
    wallMat: mats.wallCream,
    roofMat: mats.blueRoof,
    mats,
    disposables: d,
    nightRefs,
    windowsCount: 4,
    addPointLight: false,
    style: 'home_ec',
  });
  const workshop = buildSimpleBuilding({
    x: -15.5,
    z: -49.5,
    width: 11.8,
    depth: 6.8,
    height: 3.65,
    wallMat: mats.wallWhite,
    roofMat: mats.blueRoofDark,
    mats,
    disposables: d,
    nightRefs,
    windowsCount: 4,
    addPointLight: true,
    style: 'workshop',
  });
  backGroup.add(homeEc, workshop);
  enableShadows(backGroup);
  registerClickable(backGroup, 'home_ec_workshop', clickables);
  scene.add(backGroup);

  // ============================================================================
  // 10. SURROUNDING COMMUNITY & OPPOSITE SCHOOL ("ชุมชนวัดสามบ่อ")
  // ============================================================================
  buildSurroundingCommunityAndOppositeSchool(scene, mats, nightRefs, clickables, d);

  // ============================================================================
  // 11. INSTANCED SMOOTH TREES, BUSHES, STREETLIGHTS & CLOUDS
  // ============================================================================
  buildInstancedFoliage(scene, mats, d);
  buildStreetlights(scene, mats, nightRefs, d);
  const cloudsGroup = buildLowPolyClouds(scene, d);

  // Add a few realistic cute cars along the front main highway!
  const roadCar1 = buildLowPolyCar(mats.carYellow, mats, d);
  roadCar1.position.set(28, 0.08, 63.3);
  roadCar1.rotation.y = Math.PI / 2;
  enableShadows(roadCar1);
  scene.add(roadCar1);

  const roadCar2 = buildLowPolyCar(mats.carRed, mats, d);
  roadCar2.position.set(-22, 0.08, 58.6);
  roadCar2.rotation.y = -Math.PI / 2;
  enableShadows(roadCar2);
  scene.add(roadCar2);

  // ============================================================================
  // 12. 12 WALKING STUDENTS & TEACHERS (07:00–16:00 น.) + 3 YUM STALLS + FLAG ASSEMBLY (07:50–08:30 น.)
  // ============================================================================
  const { walkersGroup, walkers } = buildCampusWalkers(scene, mats, d);
  const { yumVendorsGroup, yumVendors } = buildYumStallsAndVendors(
    scene,
    mats,
    clickables,
    d,
  );
  const flagAssemblyGroup = buildFlagAssembly(scene, mats, d);

  return {
    clickables,
    flagMesh,
    cloudsGroup,
    waterMeshes,
    b1PeopleGroups: bldg1Built.peopleGroups,
    b1Cutaway: bldg1Built.cutaway,
    b2PeopleGroups: bldg2Built.peopleGroups,
    b2Cutaway: bldg2Built.cutaway,
    walkersGroup,
    walkers,
    yumVendorsGroup,
    yumVendors,
    flagAssemblyGroup,
  };
}

// ============================================================================
// BUILDING & PROP HELPER CONSTRUCTORS
// ============================================================================

function buildTwoStoryBuilding(opts: {
  x: number;
  z: number;
  width: number;
  depth: number;
  mats: CampusMaterials;
  disposables: NightLightRefs['disposables'];
  nightRefs: NightLightRefs;
  stairSide: 'left' | 'right';
}): THREE.Group {
  const { x, z, width, depth, mats, disposables: d, nightRefs, stairSide } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Stepped concrete plinth
  const plinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 1.4, 0.5, depth + 1.4), d),
    mats.concreteBase,
  );
  plinth.position.y = 0.25;
  g.add(plinth);

  // Main 2-story body
  const body = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 6.5, depth - 1.2), d),
    mats.wallCream,
  );
  body.position.set(0, 3.75, -0.4);
  g.add(body);

  // Decorative central portico (มุขหน้าอาคาร) + entry steps
  const porticoW = 4.2;
  const porticoSteps = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(porticoW + 0.6, 0.35, 1.4), d),
    mats.wallWhite,
  );
  porticoSteps.position.set(0, 0.25, depth / 2 + 0.9);
  g.add(porticoSteps);

  const porticoCanopy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(porticoW, 0.24, 1.8), d),
    mats.fenceGreen,
  );
  porticoCanopy.position.set(0, 3.3, depth / 2 + 0.6);
  g.add(porticoCanopy);

  // Realistic glass entrance double-doors under portico
  const doorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.5, 2.35, 0.2), d),
    mats.wallWhite,
  );
  doorFrame.position.set(0, 1.65, depth / 2 - 0.96);
  g.add(doorFrame);

  [-0.56, 0.56].forEach((dx) => {
    const doorGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.02, 2.1, 0.24), d),
      mats.windowMat,
    );
    doorGlass.position.set(dx, 1.62, depth / 2 - 0.95);
    g.add(doorGlass);
  });

  const porticoGable = createGableRoof(porticoW + 0.4, 2.2, 1.5, mats.blueRoof, mats.thaiRoofGold, d);
  porticoGable.rotation.y = Math.PI / 2;
  porticoGable.position.set(0, 6.95, depth / 2 - 0.1);
  g.add(porticoGable);

  // Green & Gold school emblem medallion on portico gable
  const crestRim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.48, 0.48, 0.14, 20), d),
    mats.thaiRoofGold,
  );
  crestRim.rotation.x = Math.PI / 2;
  crestRim.position.set(0, 7.6, depth / 2 + 0.98);
  g.add(crestRim);

  const crest = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.18, 20), d),
    mats.fenceGreen,
  );
  crest.rotation.x = Math.PI / 2;
  crest.position.set(0, 7.6, depth / 2 + 1.0);
  g.add(crest);

  // Green-white school accent horizontal band & cornice trim
  const band = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.22, 0.38, depth + 0.5), d),
    mats.fenceGreen,
  );
  band.position.set(0, 3.7, 0.18);
  g.add(band);

  // Front open corridor balcony slab (2nd floor)
  const balcony = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 0.24, 1.6), d),
    mats.wallWhite,
  );
  balcony.position.set(0, 3.6, depth / 2 - 0.45);
  g.add(balcony);

  // Railing top bar + vertical balusters along 2nd floor balcony
  const railTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 0.14, 0.16), d),
    mats.wallWhite,
  );
  railTop.position.set(0, 4.5, depth / 2 + 0.2);
  g.add(railTop);

  const balusterCount = 16;
  for (let b = 0; b < balusterCount; b++) {
    const bx = -width / 2 + 0.8 + (b / (balusterCount - 1)) * (width - 1.6);
    const bal = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 0.82, 0.1), d),
      mats.wallWhite,
    );
    bal.position.set(bx, 4.08, depth / 2 + 0.2);
    g.add(bal);
  }

  // Ground-floor planter boxes flanking entry
  [-4.6, 4.6].forEach((fx) => {
    const planter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.4, 0.42, 0.7), d),
      mats.concreteBase,
    );
    planter.position.set(fx, 0.65, depth / 2 + 0.55);
    g.add(planter);

    const shrub = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.1, 0.36, 0.5), d),
      mats.grassLawn,
    );
    shrub.position.set(fx, 0.96, depth / 2 + 0.55);
    g.add(shrub);
  });

  // Balcony columns
  const colCount = 6;
  for (let i = 0; i < colCount; i++) {
    const cx = -width / 2 + 0.5 + (i / (colCount - 1)) * (width - 1.0);
    const col = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.3, 6.5, 0.3), d),
      mats.wallWhite,
    );
    col.position.set(cx, 3.75, depth / 2 + 0.15);
    g.add(col);
  }

  // Classroom windows with frames, vertical mullions & green-white sunshades
  for (let floor = 0; floor < 2; floor++) {
    const wy = floor === 0 ? 2.05 : 5.3;
    for (let i = 0; i < 6; i++) {
      const wx = -width / 2 + 1.8 + i * ((width - 3.6) / 5);

      const frameF = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.9, 1.42, 0.16), d),
        mats.wallWhite,
      );
      frameF.position.set(wx, wy, depth / 2 - 1.02);
      g.add(frameF);

      const winF = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.68, 1.22, 0.18), d),
        mats.windowMat,
      );
      winF.position.set(wx, wy, depth / 2 - 1.01);
      g.add(winF);

      const mullionF = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.08, 1.24, 0.22), d),
        mats.wallWhite,
      );
      mullionF.position.set(wx, wy, depth / 2 - 1.0);
      g.add(mullionF);

      const winB = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.68, 1.22, 0.16), d),
        mats.windowMat,
      );
      winB.position.set(wx, wy, -depth / 2 + 0.2);
      g.add(winB);

      // Sunshade awning on back windows (exterior)
      const hoodB = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.88, 0.12, 0.42), d),
        mats.fenceGreen,
      );
      hoodB.position.set(wx, wy + 0.72, -depth / 2 + 0.05);
      g.add(hoodB);
    }
  }

  // External covered staircase wing with green-white band & tall window
  const sx = stairSide === 'left' ? -width / 2 - 1.1 : width / 2 + 1.1;
  const stairBlock = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.3, 6.5, depth - 0.5), d),
    mats.wallWhite,
  );
  stairBlock.position.set(sx, 3.75, -0.2);
  g.add(stairBlock);

  const stairBand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.4, 0.36, depth - 0.3), d),
    mats.fenceGreen,
  );
  stairBand.position.set(sx, 3.7, -0.2);
  g.add(stairBand);

  const stairWin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.2, 2.2, 0.16), d),
    mats.windowMat,
  );
  stairWin.position.set(sx, 4.4, depth / 2 - 0.44);
  g.add(stairWin);

  // White roof fascia & iconic bright blue hipped roof
  const roofFascia = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 3.0, 0.24, depth + 1.0), d),
    mats.wallWhite,
  );
  roofFascia.position.set(stairSide === 'left' ? -1.0 : 1.0, 6.95, 0);
  g.add(roofFascia);

  const roof = createHippedRoof(width + 2.5, depth + 0.6, 2.6, mats.blueRoof, mats.blueRoofDark, d);
  roof.position.set(stairSide === 'left' ? -1.0 : 1.0, 7.05, 0);
  g.add(roof);

  addNightPointLight(g, 0, 3.8, depth / 2 + 2.2, 0xffd275, 18, 18, nightRefs);

  return g;
}

function buildBuilding1WithRooms(opts: {
  x: number;
  z: number;
  width: number;
  depth: number;
  mats: CampusMaterials;
  disposables: NightLightRefs['disposables'];
  nightRefs: NightLightRefs;
  clickables: THREE.Object3D[];
}): {
  group: THREE.Group;
  peopleGroups: THREE.Group[];
  cutaway: BuildSceneResult['b1Cutaway'];
} {
  const { x, z, width, depth, mats, disposables: d, nightRefs, clickables } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Local materials for detailed interior rooms, electronics, classroom & people
  const makeMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    d.materials.push(m);
    return m;
  };
  const floorTileWarm = makeMat({ color: 0xf1ece1, roughness: 0.72 });
  const floorLabCool = makeMat({ color: 0xdbeafe, roughness: 0.58 });
  const floorWoodExec = makeMat({ color: 0x9a643b, roughness: 0.62 });
  const innerWallCream = makeMat({ color: 0xfcfbf7, roughness: 0.85 });
  const boardGreenMat = makeMat({ color: 0x164e3b, roughness: 0.78 });
  const screenGlowMat = makeMat({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const tvScreenMat = makeMat({
    color: 0x0f172a,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.42,
    roughness: 0.2,
  });
  const serverDarkMat = makeMat({ color: 0x1e293b, roughness: 0.45, metalness: 0.35 });
  const ledGreenMat = makeMat({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const techGreyMat = makeMat({ color: 0x64748b, roughness: 0.5, metalness: 0.25 });
  const chairBlueMat = makeMat({ color: 0x1d4ed8, roughness: 0.72 });
  const sofaGreenMat = makeMat({ color: 0x15803d, roughness: 0.82 });
  const rugEmeraldMat = makeMat({ color: 0x166534, roughness: 0.92 });
  const skinMat = makeMat({ color: 0xf3c6a5, roughness: 0.75 });
  const hairDarkMat = makeMat({ color: 0x1e1b18, roughness: 0.85 });
  const studentNavyMat = makeMat({ color: 0x1e3a8a, roughness: 0.78 });
  const teacherSkyMat = makeMat({ color: 0x93c5fd, roughness: 0.72 });
  const hitboxMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  d.materials.push(hitboxMat);

  // Interior Z spans [-2.85, +1.95] (total interior depth 4.8), front corridor [+1.95, +3.4]
  const backWallZ = -2.95;
  const frontWallZ = 1.95;
  const roomDepth = frontWallZ - backWallZ; // 4.9
  const roomCenterZ = (backWallZ + frontWallZ) / 2; // -0.5

  // Cutaway layer groups
  const roofGroup = new THREE.Group();
  const floor2Group = new THREE.Group();
  const frontUpperWallGroup = new THREE.Group();
  const frontLowerWallGroup = new THREE.Group();
  g.add(floor2Group, frontLowerWallGroup, frontUpperWallGroup, roofGroup);

  const peopleGroups: THREE.Group[] = [];

  // Reusable helpers for furniture, electronics & people
  const addPerson = (
    parent: THREE.Group,
    px: number,
    py: number,
    pz: number,
    rotY: number,
    seated: boolean,
    isTeacher: boolean,
  ) => {
    const pg = new THREE.Group();
    pg.position.set(px, py, pz);
    pg.rotation.y = rotY;

    const shirtMat = isTeacher ? teacherSkyMat : mats.wallWhite;
    const lowerMat = isTeacher ? serverDarkMat : studentNavyMat;
    const scale = isTeacher ? 1.06 : 0.88;

    if (seated) {
      const legs = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.28, 0.24, 0.32), d),
        lowerMat,
      );
      legs.position.set(0, 0.42, 0.08);
      pg.add(legs);

      const torso = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.32, 0.42, 0.22), d),
        shirtMat,
      );
      torso.position.set(0, 0.72, -0.02);
      pg.add(torso);

      const head = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.14, 12, 10), d),
        skinMat,
      );
      head.position.set(0, 1.06, -0.02);
      pg.add(head);

      const hair = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.146, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), d),
        hairDarkMat,
      );
      hair.position.set(0, 1.08, -0.02);
      pg.add(hair);
    } else {
      const legs = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.28, 0.62, 0.22), d),
        lowerMat,
      );
      legs.position.set(0, 0.31, 0);
      pg.add(legs);

      const torso = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.36, 0.48, 0.24), d),
        shirtMat,
      );
      torso.position.set(0, 0.84, 0);
      pg.add(torso);

      const head = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.15, 12, 10), d),
        skinMat,
      );
      head.position.set(0, 1.24, 0);
      pg.add(head);

      const hair = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.156, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), d),
        hairDarkMat,
      );
      hair.position.set(0, 1.26, 0);
      pg.add(hair);
    }

    pg.scale.setScalar(scale);
    parent.add(pg);
  };

  const addDesktopPC = (
    parent: THREE.Group,
    px: number,
    tableTopY: number,
    pz: number,
    rotY = 0,
  ) => {
    const pc = new THREE.Group();
    pc.position.set(px, tableTopY, pz);
    pc.rotation.y = rotY;

    // Monitor stand + glowing flat monitor
    const stand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.12, 0.14, 0.1), d),
      serverDarkMat,
    );
    stand.position.set(0, 0.07, -0.14);
    pc.add(stand);

    const frame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.48, 0.3, 0.04), d),
      serverDarkMat,
    );
    frame.position.set(0, 0.25, -0.13);
    pc.add(frame);

    const screen = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.43, 0.25), d),
      screenGlowMat,
    );
    screen.position.set(0, 0.25, -0.108);
    pc.add(screen);

    // Keyboard & mouse
    const kb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.34, 0.025, 0.12), d),
      techGreyMat,
    );
    kb.position.set(-0.04, 0.015, 0.08);
    pc.add(kb);

    const mouse = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, 0.025, 0.09), d),
      serverDarkMat,
    );
    mouse.position.set(0.2, 0.015, 0.08);
    pc.add(mouse);

    // System tower
    const tower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.36, 0.34), d),
      serverDarkMat,
    );
    tower.position.set(0.34, 0.18, -0.04);
    pc.add(tower);

    const powerLed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.03, 0.03, 0.02), d),
      ledGreenMat,
    );
    powerLed.position.set(0.34, 0.29, 0.135);
    pc.add(powerLed);

    parent.add(pc);
  };

  // ============================================================================
  // OUTER SHELL, BASE, DUAL-SIDE STAIRCASES & CUTAWAY ROOFS
  // ============================================================================
  const plinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 1.4, 0.5, depth + 1.2), d),
    mats.concreteBase,
  );
  plinth.position.y = 0.25;
  g.add(plinth);

  // Back wall (spans both floors smoothly, lower & upper split for clean floor1 cutaway)
  const backLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 3.2, 0.22), d),
    mats.wallCream,
  );
  backLower.position.set(0, 2.1, backWallZ);
  g.add(backLower);

  const backUpper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 3.25, 0.22), d),
    mats.wallCream,
  );
  backUpper.position.set(0, 5.32, backWallZ);
  floor2Group.add(backUpper);

  // Side walls (open to stairs via landing doorway, solid outer upper framing)
  [-width / 2 + 0.1, width / 2 - 0.1].forEach((sx) => {
    const sideLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 3.2, roomDepth), d),
      mats.wallCream,
    );
    sideLower.position.set(sx, 2.1, roomCenterZ);
    g.add(sideLower);

    const sideUpper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 3.25, roomDepth), d),
      mats.wallCream,
    );
    sideUpper.position.set(sx, 5.32, roomCenterZ);
    floor2Group.add(sideUpper);
  });

  // Back windows (decorative exterior)
  for (let i = 0; i < 6; i++) {
    const wx = -width / 2 + 1.6 + i * ((width - 3.2) / 5);
    const wb1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.55, 1.18, 0.16), d),
      mats.windowMat,
    );
    wb1.position.set(wx, 2.15, backWallZ - 0.1);
    g.add(wb1);

    const hood1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.75, 0.12, 0.36), d),
      mats.fenceGreen,
    );
    hood1.position.set(wx, 2.82, backWallZ - 0.22);
    g.add(hood1);

    const wb2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.55, 1.18, 0.16), d),
      mats.windowMat,
    );
    wb2.position.set(wx, 5.35, backWallZ - 0.1);
    floor2Group.add(wb2);

    const hood2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.75, 0.12, 0.36), d),
      mats.fenceGreen,
    );
    hood2.position.set(wx, 6.02, backWallZ - 0.22);
    floor2Group.add(hood2);
  }

  // Front Ground Floor Portico + Entry Steps + Green Planters
  const porticoW = 4.0;
  const porticoSteps = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(porticoW + 0.6, 0.35, 1.3), d),
    mats.wallWhite,
  );
  porticoSteps.position.set(0, 0.25, depth / 2 + 0.75);
  g.add(porticoSteps);

  const porticoCanopy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(porticoW, 0.22, 1.7), d),
    mats.fenceGreen,
  );
  porticoCanopy.position.set(0, 3.3, depth / 2 + 0.5);
  frontLowerWallGroup.add(porticoCanopy);

  [-4.3, 4.3].forEach((fx) => {
    const planter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.2, 0.4, 0.66), d),
      mats.concreteBase,
    );
    planter.position.set(fx, 0.62, depth / 2 + 0.45);
    g.add(planter);

    const shrub = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.9, 0.34, 0.46), d),
      mats.grassLawn,
    );
    shrub.position.set(fx, 0.92, depth / 2 + 0.45);
    g.add(shrub);
  });

  // Balcony & Front Columns
  const balcony = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 0.24, 1.65), d),
    mats.wallWhite,
  );
  balcony.position.set(0, 3.6, depth / 2 - 0.55);
  floor2Group.add(balcony);

  const band = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.2, 0.34, 0.24), d),
    mats.fenceGreen,
  );
  band.position.set(0, 3.65, depth / 2 + 0.26);
  floor2Group.add(band);

  const railTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 0.14, 0.16), d),
    mats.wallWhite,
  );
  railTop.position.set(0, 4.5, depth / 2 + 0.2);
  floor2Group.add(railTop);

  for (let b = 0; b < 14; b++) {
    const bx = -width / 2 + 0.8 + (b / 13) * (width - 1.6);
    const bal = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 0.82, 0.1), d),
      mats.wallWhite,
    );
    bal.position.set(bx, 4.08, depth / 2 + 0.2);
    floor2Group.add(bal);
  }

  for (let i = 0; i < 6; i++) {
    const cx = -width / 2 + 0.5 + (i / 5) * (width - 1.0);
    const colLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 3.2, 0.28), d),
      mats.wallWhite,
    );
    colLower.position.set(cx, 2.1, depth / 2 + 0.15);
    g.add(colLower);

    const colUpper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 3.25, 0.28), d),
      mats.wallWhite,
    );
    colUpper.position.set(cx, 5.32, depth / 2 + 0.15);
    frontUpperWallGroup.add(colUpper);
  }

  // DUAL-SIDE STAIRCASES (ซ้าย -X และ ขวา +X ขึ้นสู่ชั้น 2)
  ([-1, 1] as const).forEach((dir) => {
    const sx = dir * (width / 2 + 1.1); // ±8.9
    const stairGroup = new THREE.Group();
    stairGroup.position.set(sx, 0, 0);

    // Stairwell plinth & side landing slab
    const stairBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.2, 0.5, depth + 0.4), d),
      mats.concreteBase,
    );
    stairBase.position.set(0, 0.25, -0.3);
    stairGroup.add(stairBase);

    // Outer open-framed columns + side balustrade wall so stairs are visibly ascending!
    [-1.02, 1.02].forEach((px) => {
      [-3.1, 2.8].forEach((pz) => {
        const post = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.22, 6.5, 0.22), d),
          mats.wallWhite,
        );
        post.position.set(px, 3.75, pz);
        stairGroup.add(post);
      });
    });

    // Outer stairwell rear/mid landing support wall & green trim
    const backStairWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.2, 6.5, 0.22), d),
      mats.wallCream,
    );
    backStairWall.position.set(0, 3.75, -3.15);
    stairGroup.add(backStairWall);

    const stairBand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.3, 0.34, depth + 0.1), d),
      mats.fenceGreen,
    );
    stairBand.position.set(0, 3.65, -0.2);
    stairGroup.add(stairBand);

    // 2nd Floor stair landing platform connecting straight into balcony
    const upperLanding = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.15, 0.22, 2.2), d),
      mats.wallWhite,
    );
    upperLanding.position.set(0, 3.6, 1.85);
    stairGroup.add(upperLanding);

    // Stepped concrete stair flight ascending from front/ground to 2nd floor landing
    const stepCount = 9;
    for (let s = 0; s < stepCount; s++) {
      const t = s / (stepCount - 1);
      const stepY = 0.65 + t * 2.85;
      const stepZ = 2.4 - t * 4.4;
      const tread = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.55, 0.26, 0.56), d),
        mats.concreteBase,
      );
      tread.position.set(0, stepY, stepZ);
      stairGroup.add(tread);
    }

    // Diagonal steel stair handrails on outer side
    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 0.1, 5.2), d),
      mats.fenceGreen,
    );
    rail.position.set(dir * 0.88, 2.75, 0.2);
    rail.rotation.x = 0.56;
    stairGroup.add(rail);

    g.add(stairGroup);
  });

  // Main Roof + Staircase Wings Roof + Portico Gable (inside roofGroup for clean cutaway!)
  const roofFascia = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 4.8, 0.24, depth + 0.9), d),
    mats.wallWhite,
  );
  roofFascia.position.set(0, 6.95, -0.2);
  roofGroup.add(roofFascia);

  const mainRoof = createHippedRoof(width + 4.3, depth + 0.5, 2.55, mats.blueRoof, mats.blueRoofDark, d);
  mainRoof.position.set(0, 7.05, -0.2);
  roofGroup.add(mainRoof);

  const porticoGable = createGableRoof(porticoW + 0.4, 2.2, 1.45, mats.blueRoof, mats.thaiRoofGold, d);
  porticoGable.rotation.y = Math.PI / 2;
  porticoGable.position.set(0, 6.95, depth / 2 - 0.2);
  roofGroup.add(porticoGable);

  const crestRim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 20), d),
    mats.thaiRoofGold,
  );
  crestRim.rotation.x = Math.PI / 2;
  crestRim.position.set(0, 7.58, depth / 2 + 0.88);
  roofGroup.add(crestRim);

  const crest = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.18, 20), d),
    mats.fenceGreen,
  );
  crest.rotation.x = Math.PI / 2;
  crest.position.set(0, 7.58, depth / 2 + 0.9);
  roofGroup.add(crest);

  // Register outer shell as 'building_1' first (rooms below override their own children!)
  registerClickable(g, 'building_1', clickables);

  // Helper: Modern Room Entrance Door + Golden Handle + Thai Door Plaque
  const addRoomDoorAndSign = (
    parent: THREE.Group,
    roomId: string,
    doorX: number,
    floorBaseY: number,
    doorZ: number,
    compact = false,
  ) => {
    const dg = new THREE.Group();
    const dw = compact ? 0.84 : 1.04;
    const dh = 2.08;

    const frame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dw + 0.14, dh + 0.08, 0.24), d),
      mats.wallWhite,
    );
    frame.position.set(doorX, floorBaseY + dh / 2, doorZ + 0.03);
    dg.add(frame);

    const doorPanel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dw, dh - 0.06, 0.26), d),
      mats.woodWarm,
    );
    doorPanel.position.set(doorX, floorBaseY + dh / 2 - 0.02, doorZ + 0.04);
    dg.add(doorPanel);

    const doorGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dw * 0.62, 0.72, 0.28), d),
      mats.windowMat,
    );
    doorGlass.position.set(doorX, floorBaseY + dh - 0.52, doorZ + 0.04);
    dg.add(doorGlass);

    const handle = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.055, 10, 8), d),
      mats.thaiRoofGold,
    );
    handle.position.set(doorX + dw * 0.34, floorBaseY + 0.98, doorZ + 0.19);
    dg.add(handle);

    const signMat = mats.roomDoorSigns[roomId];
    if (signMat) {
      const signBack = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(compact ? 1.12 : 1.38, 0.34, 0.06), d),
        mats.wallWhite,
      );
      signBack.position.set(doorX, floorBaseY + dh + 0.26, doorZ + 0.14);
      dg.add(signBack);

      const signFace = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(compact ? 1.06 : 1.3, 0.29), d),
        signMat,
      );
      signFace.position.set(doorX, floorBaseY + dh + 0.26, doorZ + 0.18);
      dg.add(signFace);
    }

    registerClickable(dg, roomId, clickables);
    parent.add(dg);
  };

  // Helper: Modern Sparkling Warm-Yellow Ceiling Light Bars inside every room
  const addSparklingYellowLight = (
    parent: THREE.Group,
    cx: number,
    floorBaseY: number,
    barWidth: number,
  ) => {
    const housing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(barWidth, 0.08, 0.26), d),
      mats.thaiRoofGold,
    );
    housing.position.set(cx, floorBaseY + 2.78, backWallZ + 0.32);
    parent.add(housing);

    const ledStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(barWidth - 0.12, 0.06, 0.22), d),
      mats.sparkleLedYellow,
    );
    ledStrip.position.set(cx, floorBaseY + 2.73, backWallZ + 0.34);
    parent.add(ledStrip);

    // Second warm ceiling beam near mid-room (inside upper trim)
    const midStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(barWidth * 0.72, 0.05, 0.16), d),
      mats.sparkleLedYellow,
    );
    midStrip.position.set(cx, floorBaseY + 2.86, roomCenterZ + 0.1);
    parent.add(midStrip);
  };

  // ============================================================================
  // FLOOR 1 INTERIOR ROOMS: ห้องบานบุรี (West -X) & ห้อง ผอ. (Canteen +X)
  // ============================================================================
  // Center divider wall on Floor 1
  const f1Divider = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 3.15, roomDepth), d),
    innerWallCream,
  );
  f1Divider.position.set(0, 2.08, roomCenterZ);
  g.add(f1Divider);

  // 1A. ห้องบานบุรี (ฝ่ายวิชาการ) - Floor 1 West Half (-7.7..-0.1, center -3.9)
  const banburiGroup = new THREE.Group();
  const f1BanburiFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.55, 0.12, roomDepth), d),
    floorTileWarm,
  );
  f1BanburiFloor.position.set(-3.9, 0.56, roomCenterZ);
  banburiGroup.add(f1BanburiFloor);
  addSparklingYellowLight(banburiGroup, -3.9, 0.6, 3.6);

  // Green-white academic accent back panel & document shelves
  const banburiPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 1.5, 0.1), d),
    mats.fenceGreen,
  );
  banburiPanel.position.set(-3.9, 2.05, backWallZ + 0.16);
  banburiGroup.add(banburiPanel);

  [-6.2, -1.6].forEach((cx) => {
    const cabinet = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.1, 2.1, 0.52), d),
      mats.woodWarm,
    );
    cabinet.position.set(cx, 1.65, backWallZ + 0.42);
    banburiGroup.add(cabinet);
  });

  // Academic service reception counter + 2 work desks + computers
  const counter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.4, 0.98, 0.65), d),
    mats.wallWhite,
  );
  counter.position.set(-3.9, 1.09, 0.85);
  banburiGroup.add(counter);

  const counterTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.44, 0.25, 0.68), d),
    mats.fenceGreen,
  );
  counterTrim.position.set(-3.9, 0.75, 0.85);
  banburiGroup.add(counterTrim);

  [-5.2, -2.6].forEach((dx) => {
    const desk = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.45, 0.72, 0.78), d),
      mats.woodWarm,
    );
    desk.position.set(dx, 0.96, -0.95);
    banburiGroup.add(desk);
    addDesktopPC(banburiGroup, dx, 1.32, -0.95, 0);

    const chair = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 0.55, 0.45), d),
      chairBlueMat,
    );
    chair.position.set(dx, 0.88, -1.55);
    banburiGroup.add(chair);
  });

  // Invisible click hitbox for ห้องบานบุรี
  const banburiHit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.5, 2.9, roomDepth), d),
    hitboxMat,
  );
  banburiHit.position.set(-3.9, 2.05, roomCenterZ);
  banburiGroup.add(banburiHit);
  registerClickable(banburiGroup, 'b1_banburi', clickables);
  g.add(banburiGroup);

  // 1B. ห้อง ผอ. (ผู้อำนวยการ) - Floor 1 East/Canteen Half (+0.1..+7.7, center +3.9)
  const directorGroup = new THREE.Group();
  const f1DirFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.55, 0.12, roomDepth), d),
    floorWoodExec,
  );
  f1DirFloor.position.set(3.9, 0.56, roomCenterZ);
  directorGroup.add(f1DirFloor);
  addSparklingYellowLight(directorGroup, 3.9, 0.6, 3.6);

  const dirRug = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.4, 0.04, 2.5), d),
    rugEmeraldMat,
  );
  dirRug.position.set(4.3, 0.64, -0.45);
  directorGroup.add(dirRug);

  // Executive wooden desk + leather chair + computer
  const execDesk = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.3, 0.78, 1.05), d),
    mats.woodDark,
  );
  execDesk.position.set(4.6, 1.0, -0.85);
  directorGroup.add(execDesk);
  addDesktopPC(directorGroup, 4.9, 1.39, -0.85, Math.PI);

  const execChair = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 1.05, 0.56), d),
    serverDarkMat,
  );
  execChair.position.set(4.6, 1.15, -1.68);
  directorGroup.add(execChair);

  // Visitor sofa set + low coffee table on left side of Director's room
  const sofa = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.85, 0.74, 0.78), d),
    sofaGreenMat,
  );
  sofa.position.set(1.5, 0.99, -0.4);
  sofa.rotation.y = Math.PI / 2;
  directorGroup.add(sofa);

  const coffeeTable = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.7, 0.42, 1.1), d),
    mats.woodWarm,
  );
  coffeeTable.position.set(2.45, 0.83, -0.4);
  directorGroup.add(coffeeTable);

  // Trophy cabinet & school/national flag stands behind Director desk
  const trophyShelf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 2.15, 0.48), d),
    mats.woodDark,
  );
  trophyShelf.position.set(4.6, 1.68, backWallZ + 0.42);
  directorGroup.add(trophyShelf);

  [-0.7, 0, 0.7].forEach((tx) => {
    const trophy = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.07, 0.28, 10), d),
      mats.thaiRoofGold,
    );
    trophy.position.set(4.6 + tx, 2.15, backWallZ + 0.44);
    directorGroup.add(trophy);
  });

  [2.7, 6.4].forEach((fx) => {
    const pole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.035, 0.045, 2.2, 8), d),
      mats.thaiRoofGold,
    );
    pole.position.set(fx, 1.72, backWallZ + 0.46);
    directorGroup.add(pole);
  });

  const directorHit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.5, 2.9, roomDepth), d),
    hitboxMat,
  );
  directorHit.position.set(3.9, 2.05, roomCenterZ);
  directorGroup.add(directorHit);
  registerClickable(directorGroup, 'b1_director', clickables);
  g.add(directorGroup);

  // Front Lower Wall (hidden when viewing Floor 1 interior; each room has its own entrance door & sign!)
  const frontLowerPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 3.15, 0.2), d),
    mats.wallCream,
  );
  frontLowerPanel.position.set(0, 2.08, frontWallZ);
  frontLowerWallGroup.add(frontLowerPanel);

  // Central double lobby doors + Room Entrance Doors & Thai Plaques for ห้องบานบุรี & ห้อง ผอ.
  const doorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 2.3, 0.24), d),
    mats.wallWhite,
  );
  doorFrame.position.set(0, 1.65, frontWallZ + 0.04);
  frontLowerWallGroup.add(doorFrame);

  [-0.48, 0.48].forEach((dx) => {
    const doorGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.84, 2.06, 0.26), d),
      mats.windowMat,
    );
    doorGlass.position.set(dx, 1.62, frontWallZ + 0.05);
    frontLowerWallGroup.add(doorGlass);
  });

  addRoomDoorAndSign(frontLowerWallGroup, 'b1_banburi', -5.9, 0.6, frontWallZ);
  addRoomDoorAndSign(frontLowerWallGroup, 'b1_director', 2.2, 0.6, frontWallZ);

  [-3.8, -2.1, 4.4, 6.2].forEach((wx) => {
    const fRoomId = wx < 0 ? 'b1_banburi' : 'b1_director';
    const wGroup = new THREE.Group();
    const frame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.42, 1.32, 0.22), d),
      mats.wallWhite,
    );
    frame.position.set(wx, 2.05, frontWallZ + 0.04);
    const pane = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.24, 1.14, 0.24), d),
      mats.windowMat,
    );
    pane.position.set(wx, 2.05, frontWallZ + 0.05);
    wGroup.add(frame, pane);
    registerClickable(wGroup, fRoomId, clickables);
    frontLowerWallGroup.add(wGroup);
  });

  // ============================================================================
  // FLOOR 2 INTERIOR ROOMS: ห้องเรียน (West -X) & ห้องคอมฯ 1-2 (Canteen +X)
  // ============================================================================
  // Structural ceiling/slab for Floor 2
  const f2MainSlab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 0.22, roomDepth), d),
    mats.wallWhite,
  );
  f2MainSlab.position.set(0, 3.68, roomCenterZ);
  floor2Group.add(f2MainSlab);

  // Partition walls between ห้องเรียน | ห้องคอม 1 | ห้องคอม 2
  [0, 3.9].forEach((divX) => {
    const div = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 3.15, roomDepth), d),
      innerWallCream,
    );
    div.position.set(divX, 5.32, roomCenterZ);
    floor2Group.add(div);
  });

  // 2A. ห้องเรียน (ชั้น 2 ฝั่งตะวันตก: -7.7..-0.1, center -3.9)
  const classroomGroup = new THREE.Group();
  const f2ClassFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.55, 0.08, roomDepth), d),
    floorTileWarm,
  );
  f2ClassFloor.position.set(-3.9, 3.82, roomCenterZ);
  classroomGroup.add(f2ClassFloor);
  addSparklingYellowLight(classroomGroup, -3.9, 3.86, 3.6);

  // กระดานดำ (Green Chalkboard + wooden frame + chalk ledge) on back wall
  const boardFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 1.35, 0.1), d),
    mats.woodWarm,
  );
  boardFrame.position.set(-3.9, 5.25, backWallZ + 0.16);
  classroomGroup.add(boardFrame);

  const chalkboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.55, 1.12, 0.12), d),
    boardGreenMat,
  );
  chalkboard.position.set(-3.9, 5.25, backWallZ + 0.18);
  classroomGroup.add(chalkboard);

  // Chalk lines accent on board
  const chalkNote = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 0.05, 0.03), d),
    mats.wallWhite,
  );
  chalkNote.position.set(-4.2, 5.42, backWallZ + 0.25);
  classroomGroup.add(chalkNote);

  // Teacher desk & chair at front-left facing students
  const teacherDesk = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.35, 0.72, 0.68), d),
    mats.woodWarm,
  );
  teacherDesk.position.set(-6.1, 4.22, -1.85);
  classroomGroup.add(teacherDesk);

  // 6 Student Desks & Chairs arranged in 2 rows x 3 columns facing the blackboard
  const classPeople = new THREE.Group();
  addPerson(classPeople, -4.6, 3.86, -2.05, 0, false, true); // คุณครูหน้ากระดาน

  [-5.7, -3.9, -2.1].forEach((dx) => {
    [-0.45, 0.85].forEach((dz) => {
      const deskTop = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.92, 0.08, 0.56), d),
        mats.woodWarm,
      );
      deskTop.position.set(dx, 4.48, dz);
      classroomGroup.add(deskTop);

      const deskBase = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.8, 0.6, 0.44), d),
        techGreyMat,
      );
      deskBase.position.set(dx, 4.16, dz);
      classroomGroup.add(deskBase);

      const chairSeat = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.42, 0.06, 0.42), d),
        mats.woodWarm,
      );
      chairSeat.position.set(dx, 4.22, dz + 0.44);
      classroomGroup.add(chairSeat);

      const chairBack = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.06), d),
        mats.woodWarm,
      );
      chairBack.position.set(dx, 4.44, dz + 0.62);
      classroomGroup.add(chairBack);

      // Seated student (toggled by 08:30-16:00 schedule!)
      addPerson(classPeople, dx, 3.86, dz + 0.42, Math.PI, true, false);
    });
  });

  peopleGroups.push(classPeople);
  classroomGroup.add(classPeople);

  const classHit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.5, 2.9, roomDepth), d),
    hitboxMat,
  );
  classHit.position.set(-3.9, 5.25, roomCenterZ);
  classroomGroup.add(classHit);
  registerClickable(classroomGroup, 'b1_classroom', clickables);
  floor2Group.add(classroomGroup);

  // Helper to build each equipped Computer Room on Floor 2 Canteen Side
  const buildComputerRoom = (
    roomId: 'b1_computer_1' | 'b1_computer_2',
    centerX: number,
    roomWidth: number,
  ) => {
    const compGroup = new THREE.Group();
    const labFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(roomWidth, 0.08, roomDepth), d),
      floorLabCool,
    );
    labFloor.position.set(centerX, 3.82, roomCenterZ);
    compGroup.add(labFloor);
    addSparklingYellowLight(compGroup, centerX, 3.86, 2.4);

    // Wall-mounted Smart TV / Projector Screen on back wall
    const tvFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.75, 0.98, 0.08), d),
      serverDarkMat,
    );
    tvFrame.position.set(centerX - 0.35, 5.38, backWallZ + 0.16);
    compGroup.add(tvFrame);

    const tvScreen = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.58, 0.82), d),
      tvScreenMat,
    );
    tvScreen.position.set(centerX - 0.35, 5.38, backWallZ + 0.21);
    compGroup.add(tvScreen);

    // Wall-mounted Air Conditioner unit above smart TV
    const acUnit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.25, 0.32, 0.24), d),
      mats.wallWhite,
    );
    acUnit.position.set(centerX - 0.35, 6.28, backWallZ + 0.22);
    compGroup.add(acUnit);

    // Electronic Server Rack + Network Router/Switch + Green LED indicators
    const rack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.68, 1.95, 0.56), d),
      serverDarkMat,
    );
    rack.position.set(centerX + 1.25, 4.84, backWallZ + 0.42);
    compGroup.add(rack);

    [4.45, 4.85, 5.25, 5.55].forEach((ly) => {
      const ledBar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.46, 0.05, 0.04), d),
        ledGreenMat,
      );
      ledBar.position.set(centerX + 1.25, ly, backWallZ + 0.71);
      compGroup.add(ledBar);
    });

    // Wi-Fi Router / Electronics Switch box on side table
    const routerBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.09, 0.22), d),
      techGreyMat,
    );
    routerBox.position.set(centerX + 1.25, 5.88, backWallZ + 0.42);
    compGroup.add(routerBox);

    // 2 Lab Rows of Long Computer Tables with 6 PCs (3 per row) + chairs
    const compPeople = new THREE.Group();
    addPerson(compPeople, centerX - 1.15, 3.86, -1.9, 0, false, true); // คุณครูคอมพิวเตอร์

    [-0.55, 0.8].forEach((rowZ) => {
      const bench = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.85, 0.08, 0.68), d),
        mats.wallWhite,
      );
      bench.position.set(centerX, 4.52, rowZ);
      compGroup.add(bench);

      const legs = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.65, 0.64, 0.5), d),
        techGreyMat,
      );
      legs.position.set(centerX, 4.18, rowZ);
      compGroup.add(legs);

      [-0.92, 0, 0.92].forEach((offsetX, idx) => {
        addDesktopPC(compGroup, centerX + offsetX, 4.56, rowZ, Math.PI);

        const chair = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.38, 0.44, 0.38), d),
          chairBlueMat,
        );
        chair.position.set(centerX + offsetX, 4.12, rowZ + 0.52);
        compGroup.add(chair);

        // Seated students at computers during school hours (08:30-16:00)
        if (!(roomId === 'b1_computer_2' && rowZ > 0 && idx === 2)) {
          addPerson(compPeople, centerX + offsetX, 3.86, rowZ + 0.5, Math.PI, true, false);
        }
      });
    });

    peopleGroups.push(compPeople);
    compGroup.add(compPeople);

    const compHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(roomWidth, 2.9, roomDepth), d),
      hitboxMat,
    );
    compHit.position.set(centerX, 5.25, roomCenterZ);
    compGroup.add(compHit);
    registerClickable(compGroup, roomId, clickables);
    floor2Group.add(compGroup);
  };

  // 2B. ห้องคอมพิวเตอร์ 1 (+0.1..+3.85, center +2.0) & ห้องคอมพิวเตอร์ 2 (+3.95..+7.7, center +5.8)
  buildComputerRoom('b1_computer_1', 2.0, 3.65);
  buildComputerRoom('b1_computer_2', 5.8, 3.65);

  // Front Upper Wall (hidden in 'floor2' & 'floor1' cutaway modes; each room has its own entrance door & sign!)
  const frontUpperPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 3.22, 0.2), d),
    mats.wallCream,
  );
  frontUpperPanel.position.set(0, 5.32, frontWallZ);
  frontUpperWallGroup.add(frontUpperPanel);

  addRoomDoorAndSign(frontUpperWallGroup, 'b1_classroom', -6.3, 3.82, frontWallZ);
  addRoomDoorAndSign(frontUpperWallGroup, 'b1_computer_1', 0.9, 3.82, frontWallZ, true);
  addRoomDoorAndSign(frontUpperWallGroup, 'b1_computer_2', 4.7, 3.82, frontWallZ, true);

  [-4.4, -2.1, 2.6, 6.4].forEach((wx) => {
    const f2RoomId =
      wx < 0 ? 'b1_classroom' : wx < 3.9 ? 'b1_computer_1' : 'b1_computer_2';
    const wGroup = new THREE.Group();
    const wWidth = wx < 0 ? 1.55 : 1.15;
    const frame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(wWidth, 1.32, 0.22), d),
      mats.wallWhite,
    );
    frame.position.set(wx, 5.3, frontWallZ + 0.04);
    const pane = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(wWidth - 0.18, 1.14, 0.24), d),
      mats.windowMat,
    );
    pane.position.set(wx, 5.3, frontWallZ + 0.05);
    wGroup.add(frame, pane);
    registerClickable(wGroup, f2RoomId, clickables);
    frontUpperWallGroup.add(wGroup);
  });

  // Bright warm-yellow sparkling interior lighting inside Building 1 rooms (always active & vibrant!)
  [
    [-3.9, 2.9],
    [3.9, 2.9],
    [-3.9, 6.0],
    [3.9, 6.0],
  ].forEach(([lx, ly]) => {
    const roomLight = new THREE.PointLight(0xffe066, 2.8, 11, 1.4);
    roomLight.position.set(lx, ly, roomCenterZ + 0.2);
    g.add(roomLight);
  });

  enableShadows(g);
  addNightPointLight(g, 0, 3.8, depth / 2 + 2.2, 0xffd275, 18, 18, nightRefs);

  return {
    group: g,
    peopleGroups,
    cutaway: {
      roofGroup,
      floor2Group,
      frontUpperWallGroup,
      frontLowerWallGroup,
    },
  };
}

function buildBuilding2WithRooms(opts: {
  x: number;
  z: number;
  width: number;
  depth: number;
  mats: CampusMaterials;
  disposables: NightLightRefs['disposables'];
  nightRefs: NightLightRefs;
  clickables: THREE.Object3D[];
}): {
  group: THREE.Group;
  peopleGroups: THREE.Group[];
  cutaway: BuildSceneResult['b2Cutaway'];
} {
  const { x, z, width, depth, mats, disposables: d, nightRefs, clickables } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const makeMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    d.materials.push(m);
    return m;
  };
  const floorTileCream = makeMat({ color: 0xf7f2e7, roughness: 0.7 });
  const floorLabClean = makeMat({ color: 0xe0f2fe, roughness: 0.56 });
  const floorWoodLib = makeMat({ color: 0xa67346, roughness: 0.65 });
  const floorBuddhism = makeMat({ color: 0xb91c1c, roughness: 0.88 });
  const innerWallCream = makeMat({ color: 0xfefcf6, roughness: 0.85 });
  const boardGreenMat = makeMat({ color: 0x164e3b, roughness: 0.78 });
  const labBenchDark = makeMat({ color: 0x1f2937, roughness: 0.42, metalness: 0.2 });
  const serverDarkMat = makeMat({ color: 0x1e293b, roughness: 0.45, metalness: 0.35 });
  const screenGlowMat = makeMat({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const chemCyanMat = makeMat({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.7,
    roughness: 0.2,
  });
  const chemGreenMat = makeMat({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const chemAmberMat = makeMat({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const techGreyMat = makeMat({ color: 0x64748b, roughness: 0.5, metalness: 0.25 });
  const chairTealMat = makeMat({ color: 0x0f766e, roughness: 0.72 });
  const flowerPinkMat = makeMat({ color: 0xf472b6, roughness: 0.65 });
  const candleFlameMat = makeMat({
    color: 0xfef08a,
    emissive: 0xf97316,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const skinMat = makeMat({ color: 0xf3c6a5, roughness: 0.75 });
  const hairDarkMat = makeMat({ color: 0x1e1b18, roughness: 0.85 });
  const studentNavyMat = makeMat({ color: 0x1e3a8a, roughness: 0.78 });
  const teacherSkyMat = makeMat({ color: 0x93c5fd, roughness: 0.72 });
  const bookColors = [
    makeMat({ color: 0xef4444, roughness: 0.75 }),
    makeMat({ color: 0x3b82f6, roughness: 0.75 }),
    makeMat({ color: 0x10b981, roughness: 0.75 }),
    makeMat({ color: 0xf59e0b, roughness: 0.75 }),
  ];
  const glassPartMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
  });
  d.materials.push(glassPartMat);
  const hitboxMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  d.materials.push(hitboxMat);

  const backWallZ = -2.95;
  const frontWallZ = 1.95;
  const roomDepth = frontWallZ - backWallZ; // 4.9
  const roomCenterZ = (backWallZ + frontWallZ) / 2; // -0.5

  const roofGroup = new THREE.Group();
  const floor2Group = new THREE.Group();
  const frontUpperWallGroup = new THREE.Group();
  const frontLowerWallGroup = new THREE.Group();
  g.add(floor2Group, frontLowerWallGroup, frontUpperWallGroup, roofGroup);

  const peopleGroups: THREE.Group[] = [];

  const addPerson = (
    parent: THREE.Group,
    px: number,
    py: number,
    pz: number,
    rotY: number,
    seated: boolean,
    isTeacher: boolean,
  ) => {
    const pg = new THREE.Group();
    pg.position.set(px, py, pz);
    pg.rotation.y = rotY;
    const shirtMat = isTeacher ? teacherSkyMat : mats.wallWhite;
    const lowerMat = isTeacher ? serverDarkMat : studentNavyMat;
    const scale = isTeacher ? 1.02 : 0.85;

    if (seated) {
      const legs = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.22, 0.3), d), lowerMat);
      legs.position.set(0, 0.4, 0.08);
      pg.add(legs);
      const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.4, 0.2), d), shirtMat);
      torso.position.set(0, 0.7, -0.02);
      pg.add(torso);
      const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.135, 10, 8), d), skinMat);
      head.position.set(0, 1.02, -0.02);
      pg.add(head);
      const hair = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), d),
        hairDarkMat,
      );
      hair.position.set(0, 1.04, -0.02);
      pg.add(hair);
    } else {
      const legs = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.6, 0.2), d), lowerMat);
      legs.position.set(0, 0.3, 0);
      pg.add(legs);
      const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.46, 0.22), d), shirtMat);
      torso.position.set(0, 0.82, 0);
      pg.add(torso);
      const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.145, 10, 8), d), skinMat);
      head.position.set(0, 1.2, 0);
      pg.add(head);
      const hair = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), d),
        hairDarkMat,
      );
      hair.position.set(0, 1.22, 0);
      pg.add(hair);
    }
    pg.scale.setScalar(scale);
    parent.add(pg);
  };

  const addSearchPC = (parent: THREE.Group, px: number, tableTopY: number, pz: number, rotY = 0) => {
    const pc = new THREE.Group();
    pc.position.set(px, tableTopY, pz);
    pc.rotation.y = rotY;
    const stand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.12, 0.08), d), serverDarkMat);
    stand.position.set(0, 0.06, -0.1);
    pc.add(stand);
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.28, 0.04), d), serverDarkMat);
    frame.position.set(0, 0.22, -0.09);
    pc.add(frame);
    const screen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.37, 0.23), d), screenGlowMat);
    screen.position.set(0, 0.22, -0.068);
    pc.add(screen);
    const kb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.02, 0.1), d), techGreyMat);
    kb.position.set(0, 0.012, 0.08);
    pc.add(kb);
    parent.add(pc);
  };

  const addRoomDoorAndSign = (
    parent: THREE.Group,
    roomId: string,
    doorX: number,
    floorBaseY: number,
    doorZ: number,
    compact = false,
  ) => {
    const dg = new THREE.Group();
    const dw = compact ? 0.78 : 0.98;
    const dh = 2.05;

    const frame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dw + 0.14, dh + 0.08, 0.24), d),
      mats.wallWhite,
    );
    frame.position.set(doorX, floorBaseY + dh / 2, doorZ + 0.03);
    dg.add(frame);

    const doorPanel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dw, dh - 0.06, 0.26), d),
      mats.woodWarm,
    );
    doorPanel.position.set(doorX, floorBaseY + dh / 2 - 0.02, doorZ + 0.04);
    dg.add(doorPanel);

    const doorGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dw * 0.62, 0.7, 0.28), d),
      mats.windowMat,
    );
    doorGlass.position.set(doorX, floorBaseY + dh - 0.5, doorZ + 0.04);
    dg.add(doorGlass);

    const handle = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.05, 10, 8), d),
      mats.thaiRoofGold,
    );
    handle.position.set(doorX + dw * 0.33, floorBaseY + 0.96, doorZ + 0.19);
    dg.add(handle);

    const signMat = mats.roomDoorSigns[roomId];
    if (signMat) {
      const signBack = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(compact ? 1.08 : 1.32, 0.32, 0.06), d),
        mats.wallWhite,
      );
      signBack.position.set(doorX, floorBaseY + dh + 0.25, doorZ + 0.14);
      dg.add(signBack);

      const signFace = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(compact ? 1.02 : 1.24, 0.27), d),
        signMat,
      );
      signFace.position.set(doorX, floorBaseY + dh + 0.25, doorZ + 0.18);
      dg.add(signFace);
    }

    registerClickable(dg, roomId, clickables);
    parent.add(dg);
  };

  const addSparklingYellowLight = (
    parent: THREE.Group,
    cx: number,
    floorBaseY: number,
    barWidth: number,
  ) => {
    const housing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(barWidth, 0.08, 0.24), d),
      mats.thaiRoofGold,
    );
    housing.position.set(cx, floorBaseY + 2.78, backWallZ + 0.32);
    parent.add(housing);

    const ledStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(barWidth - 0.1, 0.06, 0.2), d),
      mats.sparkleLedYellow,
    );
    ledStrip.position.set(cx, floorBaseY + 2.73, backWallZ + 0.34);
    parent.add(ledStrip);

    const midStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(barWidth * 0.72, 0.05, 0.16), d),
      mats.sparkleLedYellow,
    );
    midStrip.position.set(cx, floorBaseY + 2.86, roomCenterZ + 0.1);
    parent.add(midStrip);
  };

  // ============================================================================
  // OUTER SHELL, BASE, LEFT STAIRCASE BESIDE LIBRARY DOOR & CUTAWAY ROOFS
  // ============================================================================
  const plinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 1.2, 0.5, depth + 1.2), d),
    mats.concreteBase,
  );
  plinth.position.y = 0.25;
  g.add(plinth);

  const backLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 3.2, 0.22), d),
    mats.wallCream,
  );
  backLower.position.set(0, 2.1, backWallZ);
  g.add(backLower);

  const backUpper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 3.25, 0.22), d),
    mats.wallCream,
  );
  backUpper.position.set(0, 5.32, backWallZ);
  floor2Group.add(backUpper);

  // Right wall solid; Left wall has doorway gap at front-left for Library exit onto stairs!
  const rightSideLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.2, 3.2, roomDepth), d),
    mats.wallCream,
  );
  rightSideLower.position.set(width / 2 - 0.1, 2.1, roomCenterZ);
  g.add(rightSideLower);

  const leftSideBackLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.2, 3.2, 3.2), d),
    mats.wallCream,
  );
  leftSideBackLower.position.set(-width / 2 + 0.1, 2.1, -1.35);
  g.add(leftSideBackLower);

  // Left library doorway lintel above exit door to stairs
  const leftSideLintel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, 1.0, 1.7), d),
    mats.wallCream,
  );
  leftSideLintel.position.set(-width / 2 + 0.1, 3.2, 1.1);
  g.add(leftSideLintel);

  [-width / 2 + 0.1, width / 2 - 0.1].forEach((sx) => {
    const sideUpper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 3.25, roomDepth), d),
      mats.wallCream,
    );
    sideUpper.position.set(sx, 5.32, roomCenterZ);
    floor2Group.add(sideUpper);
  });

  // Back exterior windows
  for (let i = 0; i < 5; i++) {
    const wx = -width / 2 + 1.6 + i * ((width - 3.2) / 4);
    const wb1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 1.15, 0.16), d), mats.windowMat);
    wb1.position.set(wx, 2.15, backWallZ - 0.1);
    g.add(wb1);

    const wb2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 1.15, 0.16), d), mats.windowMat);
    wb2.position.set(wx, 5.35, backWallZ - 0.1);
    floor2Group.add(wb2);
  }

  // Balcony & Front Columns
  const balcony = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 0.24, 1.65), d),
    mats.wallWhite,
  );
  balcony.position.set(0, 3.6, depth / 2 - 0.55);
  floor2Group.add(balcony);

  const band = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.2, 0.34, 0.24), d),
    mats.fenceGreen,
  );
  band.position.set(0, 3.65, depth / 2 + 0.26);
  floor2Group.add(band);

  const railTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 0.14, 0.16), d),
    mats.wallWhite,
  );
  railTop.position.set(0, 4.5, depth / 2 + 0.2);
  floor2Group.add(railTop);

  for (let b = 0; b < 13; b++) {
    const bx = -width / 2 + 0.8 + (b / 12) * (width - 1.6);
    const bal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.82, 0.1), d), mats.wallWhite);
    bal.position.set(bx, 4.08, depth / 2 + 0.2);
    floor2Group.add(bal);
  }

  for (let i = 0; i < 6; i++) {
    const cx = -width / 2 + 0.5 + (i / 5) * (width - 1.0);
    const colLower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 3.2, 0.26), d), mats.wallWhite);
    colLower.position.set(cx, 2.1, depth / 2 + 0.15);
    g.add(colLower);

    const colUpper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 3.25, 0.26), d), mats.wallWhite);
    colUpper.position.set(cx, 5.32, depth / 2 + 0.15);
    frontUpperWallGroup.add(colUpper);
  }

  // LEFT STAIRCASE WING (Right outside the Library corner exit door, parking side!)
  const stairX = -width / 2 - 0.95; // -8.05 (world X = -9.25)
  const stairGroup = new THREE.Group();
  stairGroup.position.set(stairX, 0, 0);

  const stairBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.9, 0.5, depth + 0.3), d),
    mats.concreteBase,
  );
  stairBase.position.set(0, 0.25, -0.3);
  stairGroup.add(stairBase);

  [-0.86, 0.86].forEach((px) => {
    [-3.1, 2.8].forEach((pz) => {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 6.5, 0.2), d), mats.wallWhite);
      post.position.set(px, 3.75, pz);
      stairGroup.add(post);
    });
  });

  const backStairWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.9, 6.5, 0.2), d),
    mats.wallCream,
  );
  backStairWall.position.set(0, 3.75, -3.15);
  stairGroup.add(backStairWall);

  const stairBand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.0, 0.34, depth), d),
    mats.fenceGreen,
  );
  stairBand.position.set(0, 3.65, -0.2);
  stairGroup.add(stairBand);

  const upperLanding = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.85, 0.22, 2.1), d),
    mats.wallWhite,
  );
  upperLanding.position.set(0, 3.6, 1.85);
  stairGroup.add(upperLanding);

  for (let s = 0; s < 9; s++) {
    const t = s / 8;
    const stepY = 0.65 + t * 2.85;
    const stepZ = 2.1 - t * 4.2;
    const tread = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.38, 0.26, 0.54), d),
      mats.concreteBase,
    );
    tread.position.set(0, stepY, stepZ);
    stairGroup.add(tread);
  }

  const stairRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.1, 0.1, 5.0), d),
    mats.fenceGreen,
  );
  stairRail.position.set(-0.76, 2.75, 0.05);
  stairRail.rotation.x = 0.56;
  stairGroup.add(stairRail);
  g.add(stairGroup);

  // Main Roof + Left Staircase Roof (hidden cleanly in cutaway mode)
  const roofFascia = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 2.4, 0.24, depth + 0.9), d),
    mats.wallWhite,
  );
  roofFascia.position.set(-0.95, 6.95, -0.2);
  roofGroup.add(roofFascia);

  const mainRoof = createHippedRoof(width + 2.1, depth + 0.5, 2.5, mats.blueRoof, mats.blueRoofDark, d);
  mainRoof.position.set(-0.95, 7.05, -0.2);
  roofGroup.add(mainRoof);

  registerClickable(g, 'building_2', clickables);

  // ============================================================================
  // FLOOR 1 INTERIOR ROOMS: ห้องสมุด+ดิจิทัล | แลปวิทย์ 1 | สื่อการสอนวิทย์ 2
  // ============================================================================
  // Partition walls on Floor 1: at -1.55 and +2.75
  [-1.55, 2.75].forEach((divX) => {
    const div = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 3.15, roomDepth), d),
      innerWallCream,
    );
    div.position.set(divX, 2.08, roomCenterZ);
    g.add(div);
  });

  // 1A. ห้องสมุด และห้องดิจิทัล/สืบค้น (-7.0..-1.6, center -4.3, width 5.4)
  const libGroup = new THREE.Group();
  const libFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.35, 0.12, roomDepth), d),
    floorWoodLib,
  );
  libFloor.position.set(-4.3, 0.56, roomCenterZ);
  libGroup.add(libFloor);
  addSparklingYellowLight(libGroup, -4.3, 0.6, 3.8);

  // Glass partition inside Library enclosing ห้องดิจิทัล/สืบค้น (-6.9..-4.4, back corner)
  const digiGlassFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.45, 2.4, 0.08), d),
    glassPartMat,
  );
  digiGlassFront.position.set(-5.65, 1.82, -0.35);
  libGroup.add(digiGlassFront);

  const digiGlassSide = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 2.4, 2.45), d),
    glassPartMat,
  );
  digiGlassSide.position.set(-4.42, 1.82, -1.6);
  libGroup.add(digiGlassSide);

  // Digital search bench + 3 glowing search terminals + digital kiosk inside glass zone
  const digiBench = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 0.72, 0.62), d),
    mats.wallWhite,
  );
  digiBench.position.set(-5.7, 0.96, -2.35);
  libGroup.add(digiBench);

  [-6.35, -5.7, -5.05].forEach((tx) => {
    addSearchPC(libGroup, tx, 1.32, -2.35, 0);
    const stool = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.44, 10), d),
      chairTealMat,
    );
    stool.position.set(tx, 0.84, -1.78);
    libGroup.add(stool);
  });

  // Tall Digital Search Kiosk facing library floor
  const kiosk = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.5, 1.45, 0.35), d),
    serverDarkMat,
  );
  kiosk.position.set(-4.75, 1.35, -0.75);
  libGroup.add(kiosk);

  // Library Bookshelves filled with colorful books (east side of Library)
  [-3.2, -2.1].forEach((bx) => {
    const shelf = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 2.1, 2.6), d),
      mats.woodDark,
    );
    shelf.position.set(bx, 1.65, -1.35);
    libGroup.add(shelf);

    [1.15, 1.65, 2.15].forEach((ry, rIdx) => {
      const bookRow = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.46, 0.24, 2.35), d),
        bookColors[rIdx % bookColors.length],
      );
      bookRow.position.set(bx, ry, -1.35);
      libGroup.add(bookRow);
    });
  });

  // Reading table + chairs + librarian counter near front/stairs
  const readTable = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.75, 0.72, 0.95), d),
    mats.woodWarm,
  );
  readTable.position.set(-3.1, 0.96, 0.75);
  libGroup.add(readTable);

  [-3.6, -2.6].forEach((cx) => {
    const c1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.45, 0.38), d), chairTealMat);
    c1.position.set(cx, 0.85, 0.12);
    libGroup.add(c1);
  });

  // Corner Doorway threshold directly connecting Library to Left Staircase!
  const sideDoorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 2.25, 1.25), d),
    mats.wallWhite,
  );
  sideDoorFrame.position.set(-width / 2 + 0.08, 1.68, 1.05);
  libGroup.add(sideDoorFrame);

  const libHit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.3, 2.9, roomDepth), d), hitboxMat);
  libHit.position.set(-4.3, 2.05, roomCenterZ);
  libGroup.add(libHit);
  registerClickable(libGroup, 'b2_library', clickables);
  g.add(libGroup);

  // 1B. ห้องทดลองทางวิทยาศาสตร์ 1 (ห้องแลป: -1.5..+2.7, center +0.6, width 4.2)
  const labGroup = new THREE.Group();
  const labFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.15, 0.12, roomDepth), d),
    floorLabClean,
  );
  labFloor.position.set(0.6, 0.56, roomCenterZ);
  labGroup.add(labFloor);
  addSparklingYellowLight(labGroup, 0.6, 0.6, 3.0);

  // Chemical & glassware storage cabinet along back wall
  const chemCabinet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.5, 2.1, 0.48), d),
    mats.wallWhite,
  );
  chemCabinet.position.set(0.6, 1.65, backWallZ + 0.4);
  labGroup.add(chemCabinet);

  // 2 Dark Lab Island Benches with glowing flasks/beakers & microscope
  [-0.9, 0.6].forEach((lz, bIdx) => {
    const bench = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.0, 0.82, 0.84), d),
      labBenchDark,
    );
    bench.position.set(0.6, 1.02, lz);
    labGroup.add(bench);

    // Colorful beakers / flasks
    [
      { ox: -0.95, mat: chemCyanMat },
      { ox: -0.65, mat: chemGreenMat },
      { ox: 0.7, mat: chemAmberMat },
    ].forEach(({ ox, mat }) => {
      const flask = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.06, 0.11, 0.24, 10), d),
        mat,
      );
      flask.position.set(0.6 + ox, 1.55, lz);
      labGroup.add(flask);
    });

    // Microscope on first bench
    if (bIdx === 0) {
      const scopeBase = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.2, 0.08, 0.24), d),
        serverDarkMat,
      );
      scopeBase.position.set(0.65, 1.47, lz);
      labGroup.add(scopeBase);
      const scopeArm = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.08, 0.28, 0.08), d),
        mats.wallWhite,
      );
      scopeArm.position.set(0.65, 1.63, lz - 0.05);
      labGroup.add(scopeArm);
    }
  });

  const labHit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.1, 2.9, roomDepth), d), hitboxMat);
  labHit.position.set(0.6, 2.05, roomCenterZ);
  labGroup.add(labHit);
  registerClickable(labGroup, 'b2_sci_lab', clickables);
  g.add(labGroup);

  // 1C. ห้องทดลองวิทยาศาสตร์ 2 (สื่อการสอนวิทย์: +2.8..+7.0, center +4.9, width 4.2)
  const sciMediaGroup = new THREE.Group();
  const sciMediaFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.15, 0.12, roomDepth), d),
    floorTileCream,
  );
  sciMediaFloor.position.set(4.9, 0.56, roomCenterZ);
  sciMediaGroup.add(sciMediaFloor);
  addSparklingYellowLight(sciMediaGroup, 4.9, 0.6, 3.0);

  // Back-wall Science Display Screen + Science Teaching Media Cabinet
  const mediaBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 1.15, 0.08), d),
    serverDarkMat,
  );
  mediaBoard.position.set(4.3, 1.92, backWallZ + 0.18);
  sciMediaGroup.add(mediaBoard);

  const mediaScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.9, 0.96), d),
    screenGlowMat,
  );
  mediaScreen.position.set(4.3, 1.92, backWallZ + 0.23);
  sciMediaGroup.add(mediaScreen);

  const mediaCabinet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.1, 2.0, 0.48), d),
    mats.woodWarm,
  );
  mediaCabinet.position.set(6.15, 1.6, backWallZ + 0.4);
  sciMediaGroup.add(mediaCabinet);

  // Teacher demonstration bench + Terrestrial Globe teaching model + Student lab tables
  const demoBench = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.75, 0.78, 0.72), d),
    mats.woodDark,
  );
  demoBench.position.set(4.6, 0.99, -1.55);
  sciMediaGroup.add(demoBench);

  const globeStand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 0.22, 10), d),
    mats.thaiRoofGold,
  );
  globeStand.position.set(4.15, 1.49, -1.55);
  sciMediaGroup.add(globeStand);

  const globeSphere = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.2, 14, 12), d),
    chemCyanMat,
  );
  globeSphere.position.set(4.15, 1.72, -1.55);
  sciMediaGroup.add(globeSphere);

  [-0.2, 0.95].forEach((tz) => {
    const sTable = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.6, 0.72, 0.68), d),
      mats.wallWhite,
    );
    sTable.position.set(4.9, 0.96, tz);
    sciMediaGroup.add(sTable);
  });

  const mediaHit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.1, 2.9, roomDepth), d), hitboxMat);
  mediaHit.position.set(4.9, 2.05, roomCenterZ);
  sciMediaGroup.add(mediaHit);
  registerClickable(sciMediaGroup, 'b2_sci_media', clickables);
  g.add(sciMediaGroup);

  // Front Lower Wall (with Entrance Doors + Thai Door Plaques for all 3 Floor 1 rooms)
  const frontLowerPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 3.15, 0.2), d),
    mats.wallCream,
  );
  frontLowerPanel.position.set(0, 2.08, frontWallZ);
  frontLowerWallGroup.add(frontLowerPanel);

  addRoomDoorAndSign(frontLowerWallGroup, 'b2_library', -5.8, 0.6, frontWallZ);
  addRoomDoorAndSign(frontLowerWallGroup, 'b2_sci_lab', -0.5, 0.6, frontWallZ);
  addRoomDoorAndSign(frontLowerWallGroup, 'b2_sci_media', 3.8, 0.6, frontWallZ);

  [
    { wx: -3.2, id: 'b2_library' },
    { wx: 1.4, id: 'b2_sci_lab' },
    { wx: 5.7, id: 'b2_sci_media' },
  ].forEach(({ wx, id }) => {
    const wGroup = new THREE.Group();
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 1.32, 0.22), d), mats.wallWhite);
    frame.position.set(wx, 2.05, frontWallZ + 0.04);
    const pane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 1.14, 0.24), d), mats.windowMat);
    pane.position.set(wx, 2.05, frontWallZ + 0.05);
    wGroup.add(frame, pane);
    registerClickable(wGroup, id, clickables);
    frontLowerWallGroup.add(wGroup);
  });

  // ============================================================================
  // FLOOR 2 INTERIOR ROOMS: ห้องเรียน ม.3, ม.4, ม.5, ม.6 ตามลำดับ & ห้องพระพุทธศาสนา
  // ============================================================================
  const f2MainSlab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 0.22, roomDepth), d),
    mats.wallWhite,
  );
  f2MainSlab.position.set(0, 3.68, roomCenterZ);
  floor2Group.add(f2MainSlab);

  // Partition walls splitting 5 bays: [-7.1..-4.25 | -4.25..-1.45 | -1.45..+1.35 | +1.35..+4.15 | +4.15..+7.1]
  [-4.25, -1.45, 1.35, 4.15].forEach((divX) => {
    const div = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.12, 3.15, roomDepth), d),
      innerWallCream,
    );
    div.position.set(divX, 5.32, roomCenterZ);
    floor2Group.add(div);
  });

  const mSpecs: Array<{ id: 'b2_m3' | 'b2_m4' | 'b2_m5' | 'b2_m6'; cx: number }> = [
    { id: 'b2_m3', cx: -5.65 },
    { id: 'b2_m4', cx: -2.85 },
    { id: 'b2_m5', cx: -0.05 },
    { id: 'b2_m6', cx: 2.75 },
  ];

  mSpecs.forEach(({ id, cx }) => {
    const roomGroup = new THREE.Group();
    const rFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.68, 0.08, roomDepth), d),
      floorTileCream,
    );
    rFloor.position.set(cx, 3.82, roomCenterZ);
    roomGroup.add(rFloor);
    addSparklingYellowLight(roomGroup, cx, 3.86, 1.85);

    // Chalkboard
    const bFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.05, 1.18, 0.08), d), mats.woodWarm);
    bFrame.position.set(cx, 5.25, backWallZ + 0.16);
    roomGroup.add(bFrame);

    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.88, 0.98, 0.1), d), boardGreenMat);
    board.position.set(cx, 5.25, backWallZ + 0.18);
    roomGroup.add(board);

    const chalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.04, 0.02), d), mats.wallWhite);
    chalk.position.set(cx - 0.2, 5.4, backWallZ + 0.24);
    roomGroup.add(chalk);

    // Teacher desk
    const tDesk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.68, 0.52), d), mats.woodWarm);
    tDesk.position.set(cx - 0.68, 4.2, -1.9);
    roomGroup.add(tDesk);

    // Teacher & 4 students (08:30–16:00 น.)
    const roomPeople = new THREE.Group();
    addPerson(roomPeople, cx + 0.25, 3.86, -2.05, 0, false, true);

    [-0.58, 0.58].forEach((ox) => {
      [-0.45, 0.85].forEach((dz) => {
        const dTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.07, 0.48), d), mats.woodWarm);
        dTop.position.set(cx + ox, 4.46, dz);
        roomGroup.add(dTop);

        const dLeg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.66, 0.58, 0.38), d), techGreyMat);
        dLeg.position.set(cx + ox, 4.15, dz);
        roomGroup.add(dLeg);

        const cSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.05, 0.36), d), mats.woodWarm);
        cSeat.position.set(cx + ox, 4.2, dz + 0.4);
        roomGroup.add(cSeat);

        const cBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.36, 0.05), d), mats.woodWarm);
        cBack.position.set(cx + ox, 4.38, dz + 0.56);
        roomGroup.add(cBack);

        addPerson(roomPeople, cx + ox, 3.86, dz + 0.38, Math.PI, true, false);
      });
    });

    peopleGroups.push(roomPeople);
    roomGroup.add(roomPeople);

    const rHit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.65, 2.9, roomDepth), d), hitboxMat);
    rHit.position.set(cx, 5.25, roomCenterZ);
    roomGroup.add(rHit);
    registerClickable(roomGroup, id, clickables);
    floor2Group.add(roomGroup);
  });

  // 2E. ห้องพระพุทธศาสนา (+4.2..+7.0, center +5.6, width 2.8)
  const budGroup = new THREE.Group();
  const budFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.75, 0.08, roomDepth), d),
    floorWoodLib,
  );
  budFloor.position.set(5.6, 3.82, roomCenterZ);
  budGroup.add(budFloor);

  const budCarpet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 0.04, 3.6), d),
    floorBuddhism,
  );
  budCarpet.position.set(5.6, 3.88, -0.35);
  budGroup.add(budCarpet);
  addSparklingYellowLight(budGroup, 5.6, 3.86, 2.1);

  // Multi-tiered Golden โต๊ะหมู่บูชา (Altar Tables)
  const altarTier1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.58, 1.15), d), mats.woodDark);
  altarTier1.position.set(5.6, 4.18, -2.05);
  budGroup.add(altarTier1);

  const altarTier2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 0.42, 0.72), d), mats.thaiRoofGold);
  altarTier2.position.set(5.6, 4.68, -2.18);
  budGroup.add(altarTier2);

  // Golden พระพุทธรูป (Seated Buddha Statue + Halo)
  const buddhaBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 12), d), mats.thaiRoofGold);
  buddhaBase.position.set(5.6, 4.97, -2.2);
  budGroup.add(buddhaBase);

  const buddhaBody = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.34, 0.72, 10), d), mats.thaiRoofGold);
  buddhaBody.position.set(5.6, 5.4, -2.2);
  budGroup.add(buddhaBody);

  const buddhaHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 12, 10), d), mats.thaiRoofGold);
  buddhaHead.position.set(5.6, 5.84, -2.2);
  budGroup.add(buddhaHead);

  const buddhaTip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.06, 0.16, 8), d), mats.thaiRoofGold);
  buddhaTip.position.set(5.6, 6.06, -2.2);
  budGroup.add(buddhaTip);

  // พานดอกไม้, กระถางธูป, และเทียนคู่เปลวไฟสว่าง
  [-0.62, 0.62].forEach((ox) => {
    // Flower offering pedestal
    const phan = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.09, 0.18, 10), d), mats.thaiRoofGold);
    phan.position.set(5.6 + ox, 4.56, -1.72);
    budGroup.add(phan);
    const flowers = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.14, 1), d), flowerPinkMat);
    flowers.position.set(5.6 + ox, 4.72, -1.72);
    budGroup.add(flowers);

    // Tall candle & glowing flame
    const candle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.04, 0.28, 8), d), mats.sparkleLedYellow);
    candle.position.set(5.6 + ox * 0.55, 4.62, -1.62);
    budGroup.add(candle);
    const flame = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.035, 0.1, 8), d), candleFlameMat);
    flame.position.set(5.6 + ox * 0.55, 4.8, -1.62);
    budGroup.add(flame);
  });

  // Incense pot & incense sticks
  const incensePot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.08, 0.14, 10), d), mats.thaiRoofGold);
  incensePot.position.set(5.6, 4.54, -1.62);
  budGroup.add(incensePot);

  // Prayer cushions in front
  [-0.52, 0.52].forEach((mx) => {
    [0.05, 0.95].forEach((mz) => {
      const matCushion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.08, 0.55), d), mats.thaiRoofGold);
      matCushion.position.set(5.6 + mx, 3.92, mz);
      budGroup.add(matCushion);
    });
  });

  const budHit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.75, 2.9, roomDepth), d), hitboxMat);
  budHit.position.set(5.6, 5.25, roomCenterZ);
  budGroup.add(budHit);
  registerClickable(budGroup, 'b2_buddhism', clickables);
  floor2Group.add(budGroup);

  // Front Upper Wall (Doors + Thai Room Signs for ม.3, ม.4, ม.5, ม.6 & ห้องพระพุทธศาสนา)
  const frontUpperPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, 3.22, 0.2), d),
    mats.wallCream,
  );
  frontUpperPanel.position.set(0, 5.32, frontWallZ);
  frontUpperWallGroup.add(frontUpperPanel);

  [
    { id: 'b2_m3', dx: -6.15, wx: -4.95 },
    { id: 'b2_m4', dx: -3.35, wx: -2.15 },
    { id: 'b2_m5', dx: -0.55, wx: 0.65 },
    { id: 'b2_m6', dx: 2.25, wx: 3.45 },
    { id: 'b2_buddhism', dx: 5.05, wx: 6.25 },
  ].forEach(({ id, dx, wx }) => {
    addRoomDoorAndSign(frontUpperWallGroup, id, dx, 3.82, frontWallZ, true);

    const wGroup = new THREE.Group();
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 1.24, 0.22), d), mats.wallWhite);
    frame.position.set(wx, 5.3, frontWallZ + 0.04);
    const pane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 1.06, 0.24), d), mats.windowMat);
    pane.position.set(wx, 5.3, frontWallZ + 0.05);
    wGroup.add(frame, pane);
    registerClickable(wGroup, id, clickables);
    frontUpperWallGroup.add(wGroup);
  });

  // Bright warm-yellow sparkling interior lighting inside Building 2 rooms (always vibrant!)
  [
    [-4.3, 2.9],
    [2.6, 2.9],
    [-2.8, 6.0],
    [3.8, 6.0],
  ].forEach(([lx, ly]) => {
    const roomLight = new THREE.PointLight(0xffe066, 2.8, 11, 1.4);
    roomLight.position.set(lx, ly, roomCenterZ + 0.2);
    g.add(roomLight);
  });

  enableShadows(g);
  addNightPointLight(g, 0, 3.8, depth / 2 + 2.2, 0xffd275, 18, 18, nightRefs);

  return {
    group: g,
    peopleGroups,
    cutaway: {
      roofGroup,
      floor2Group,
      frontUpperWallGroup,
      frontLowerWallGroup,
    },
  };
}

function buildSimpleBuilding(opts: {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  wallMat: THREE.Material;
  roofMat: THREE.Material;
  mats: CampusMaterials;
  disposables: NightLightRefs['disposables'];
  nightRefs: NightLightRefs;
  windowsCount: number;
  addPointLight: boolean;
  rotateY?: number;
  style?: 'infirmary' | 'music' | 'storage' | 'compost' | 'home_ec' | 'workshop' | 'water' | 'restroom';
}): THREE.Group {
  const {
    x,
    z,
    width,
    depth,
    height,
    wallMat,
    roofMat,
    mats,
    disposables: d,
    nightRefs,
    windowsCount,
    addPointLight,
    rotateY = 0,
    style = 'storage',
  } = opts;

  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotateY;

  const plinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.8, 0.4, depth + 0.8), d),
    mats.concreteBase,
  );
  plinth.position.y = 0.2;
  g.add(plinth);

  const body = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width, height, depth), d),
    wallMat,
  );
  body.position.y = 0.4 + height / 2;
  g.add(body);

  // Green-white school baseboard trim
  const trim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.1, 0.28, depth + 0.1), d),
    mats.fenceGreen,
  );
  trim.position.y = 0.54;
  g.add(trim);

  // Windows with white frames & sunshades
  for (let i = 0; i < windowsCount; i++) {
    const wx =
      windowsCount === 1
        ? 0
        : -width / 2 + 1.5 + (i / (windowsCount - 1)) * (width - 3.0);

    const frameF = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.48, 1.24, 0.12), d),
      mats.wallWhite,
    );
    frameF.position.set(wx, 0.4 + height * 0.58, depth / 2 + 0.02);
    g.add(frameF);

    const wf = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.28, 1.06, 0.14), d),
      mats.windowMat,
    );
    wf.position.set(wx, 0.4 + height * 0.58, depth / 2 + 0.04);
    g.add(wf);

    const shadeF = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.56, 0.12, 0.36), d),
      roofMat,
    );
    shadeF.position.set(wx, 0.4 + height * 0.58 + 0.66, depth / 2 + 0.18);
    g.add(shadeF);

    const wb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.28, 1.06, 0.12), d),
      mats.windowMat,
    );
    wb.position.set(wx, 0.4 + height * 0.58, -depth / 2 - 0.03);
    g.add(wb);
  }

  // White roof fascia
  const fascia = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.9, 0.2, depth + 0.9), d),
    mats.wallWhite,
  );
  fascia.position.y = 0.4 + height + 0.05;
  g.add(fascia);

  const roof = createHippedRoof(width + 0.7, depth + 0.7, 1.85, roofMat, mats.blueRoofDark, d);
  roof.position.y = 0.4 + height + 0.12;
  g.add(roof);

  // Style-specific architectural highlights!
  if (style === 'infirmary') {
    const porch = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.8, 0.22, 1.6), d),
      mats.blueRoof,
    );
    porch.position.set(0, 2.8, depth / 2 + 0.8);
    g.add(porch);

    [-1.6, 1.6].forEach((px) => {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), d),
        mats.wallWhite,
      );
      col.position.set(px, 1.55, depth / 2 + 1.35);
      g.add(col);
    });

    const badge = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.92, 0.92, 0.16, 12), d),
      mats.wallWhite,
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 4.15, depth / 2 + 0.35);
    g.add(badge);

    const crossV = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.36, 1.15, 0.22), d),
      mats.redCrossMat,
    );
    crossV.position.set(0, 4.15, depth / 2 + 0.4);
    g.add(crossV);

    const crossH = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.15, 0.36, 0.22), d),
      mats.redCrossMat,
    );
    crossH.position.set(0, 4.15, depth / 2 + 0.4);
    g.add(crossH);
  } else if (style === 'workshop') {
    // Wide industrial rolling shutter bays + safety trim
    [-3.2, 3.2].forEach((bx) => {
      const shutter = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(3.4, 2.3, 0.16), d),
        mats.concreteBase,
      );
      shutter.position.set(bx, 1.55, depth / 2 + 0.05);
      g.add(shutter);

      const canopy = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(3.7, 0.16, 0.9), d),
        mats.thaiRoofGold,
      );
      canopy.position.set(bx, 2.85, depth / 2 + 0.42);
      g.add(canopy);
    });
  } else if (style === 'water') {
    // Twin blue water storage tanks on concrete pad beside water house
    [-1.1, 1.1].forEach((tx) => {
      const tank = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.75, 0.78, 2.1, 10), d),
        mats.blueRoof,
      );
      tank.position.set(tx, 1.4, -depth / 2 - 1.15);
      g.add(tank);

      const lid = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.45, 0.75, 0.28, 10), d),
        mats.blueRoofDark,
      );
      lid.position.set(tx, 2.55, -depth / 2 - 1.15);
      g.add(lid);
    });
  } else if (style === 'music') {
    // Decorative golden treble-clef/music emblem on front roof fascia
    const note = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.32, 8, 8), d),
      mats.thaiRoofGold,
    );
    note.position.set(0, 0.4 + height + 0.45, depth / 2 + 0.45);
    g.add(note);
  } else if (style === 'compost') {
    // Wooden slat vents
    [-2.5, 0, 2.5].forEach((vx) => {
      const slat = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.6, 0.9, 0.16), d),
        mats.woodWarm,
      );
      slat.position.set(vx, 1.3, depth / 2 + 0.06);
      g.add(slat);
    });
  }

  if (addPointLight) {
    addNightPointLight(g, 0, 2.8, depth / 2 + 1.8, 0xffd275, 14, 15, nightRefs);
  }

  return g;
}

function buildSoccerGoal(
  mats: CampusMaterials,
  d: NightLightRefs['disposables'],
): THREE.Group {
  const g = new THREE.Group();
  const postMat = mats.wallWhite;

  [-2.1, 2.1].forEach((px) => {
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6), d),
      postMat,
    );
    post.position.set(px, 0.9, 0);
    g.add(post);
  });

  const crossbar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 4.35, 6), d),
    postMat,
  );
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, 1.8, 0);
  g.add(crossbar);

  const net = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.1, 1.75, 1.2), d),
    mats.netWhite,
  );
  net.position.set(0, 0.9, -0.62);
  g.add(net);

  return g;
}

function buildLowPolyCar(
  bodyMat: THREE.Material,
  mats: CampusMaterials,
  d: NightLightRefs['disposables'],
): THREE.Group {
  const g = new THREE.Group();

  // Smooth multi-part sedan silhouette
  const lowerBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.92, 0.54, 3.7), d),
    bodyMat,
  );
  lowerBody.position.y = 0.5;
  g.add(lowerBody);

  // Bumpers
  [-1.88, 1.88].forEach((bz) => {
    const bumper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.88, 0.22, 0.14), d),
      mats.tireDark,
    );
    bumper.position.set(0, 0.34, bz);
    g.add(bumper);
  });

  // Cabin & tinted wrap-around glass
  const cabin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.62, 0.56, 1.95), d),
    bodyMat,
  );
  cabin.position.set(0, 1.04, -0.15);
  g.add(cabin);

  const glassBand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.66, 0.38, 1.72), d),
    mats.windowMat,
  );
  glassBand.position.set(0, 1.04, -0.15);
  g.add(glassBand);

  const windshield = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.52, 0.44, 0.45), d),
    mats.windowMat,
  );
  windshield.position.set(0, 0.96, 0.84);
  windshield.rotation.x = -0.62;
  g.add(windshield);

  // Headlights & Taillights
  [-0.64, 0.64].forEach((lx) => {
    const hl = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.08), d),
      mats.lampBulbMat,
    );
    hl.position.set(lx, 0.56, 1.86);
    g.add(hl);

    const tl = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.08), d),
      mats.redCrossMat,
    );
    tl.position.set(lx, 0.56, -1.86);
    g.add(tl);
  });

  // Smooth 16-segment wheels with silver alloy hubs
  [-0.94, 0.94].forEach((wx) => {
    [-1.12, 1.12].forEach((wz) => {
      const wheel = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16), d),
        mats.tireDark,
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.33, wz);
      g.add(wheel);

      const hub = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 12), d),
        mats.metalPole,
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.33, wz);
      g.add(hub);
    });
  });

  return g;
}

function buildCommunityHouse(opts: {
  x: number;
  z: number;
  w: number;
  depth: number;
  h: number;
  wallMat: THREE.Material;
  roofMat: THREE.Material;
  mats: CampusMaterials;
  d: NightLightRefs['disposables'];
  rotateY?: number;
  twoStory?: boolean;
}): THREE.Group {
  const { x, z, w, depth, h, wallMat, roofMat, mats, d, rotateY = 0, twoStory = false } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotateY;

  const base = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(w + 0.6, 0.35, depth + 0.6), d),
    mats.concreteBase,
  );
  base.position.y = 0.175;
  g.add(base);

  const totalH = twoStory ? h * 1.68 : h;
  const body = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(w, totalH, depth), d),
    wallMat,
  );
  body.position.y = 0.35 + totalH / 2;
  g.add(body);

  // Porch canopy & wooden door
  const porch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(w * 0.55, 0.16, 1.3), d),
    roofMat,
  );
  porch.position.set(0, 2.35, depth / 2 + 0.6);
  g.add(porch);

  const door = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.1, 1.9, 0.12), d),
    mats.woodDark,
  );
  door.position.set(0, 1.3, depth / 2 + 0.03);
  g.add(door);

  // Glowing front windows
  [-w * 0.3, w * 0.3].forEach((wx) => {
    const win1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.05, 0.95, 0.12), d),
      mats.windowMat,
    );
    win1.position.set(wx, 1.75, depth / 2 + 0.03);
    g.add(win1);

    if (twoStory) {
      const win2 = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.05, 0.95, 0.12), d),
        mats.windowMat,
      );
      win2.position.set(wx, totalH * 0.72, depth / 2 + 0.03);
      g.add(win2);
    }
  });

  const roof = createHippedRoof(w + 0.6, depth + 0.6, 1.65, roofMat, mats.wallWhite, d);
  roof.position.y = 0.35 + totalH;
  g.add(roof);

  return g;
}

function buildSurroundingCommunityAndOppositeSchool(
  scene: THREE.Scene,
  mats: CampusMaterials,
  nightRefs: NightLightRefs,
  clickables: THREE.Object3D[],
  d: NightLightRefs['disposables'],
) {
  // 1. Secondary neighborhood lanes around left, right, and rear of school
  const addLane = (x: number, z: number, w: number, depth: number) => {
    const lane = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, 0.09, depth), d),
      mats.asphaltRoad,
    );
    lane.position.set(x, 0.01, z);
    lane.receiveShadow = true;
    scene.add(lane);
  };
  addLane(-57, -5, 4.6, 134); // West community lane
  addLane(57, -5, 4.6, 134); // East community lane
  addLane(0, -69, 136, 4.6); // Rear community lane

  // Opposite sidewalk along main highway (+Z = 67.8)
  const oppSidewalk = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(165, 0.18, 3.2), d),
    mats.sidewalk,
  );
  oppSidewalk.position.set(0, 0.02, 67.8);
  oppSidewalk.receiveShadow = true;
  scene.add(oppSidewalk);

  // 2. Surrounding Community Houses & Village Shops (Left, Right, Back & Opposite Sides)
  const communityGroup = new THREE.Group();
  const wallPalette = [
    mats.wallCream,
    mats.houseWallPeach,
    mats.houseWallSky,
    mats.houseWallButter,
    mats.wallMint,
  ];
  const roofPalette = [
    mats.houseRoofTerracotta,
    mats.houseRoofSage,
    mats.houseRoofSlate,
    mats.blueRoofDark,
  ];

  const houseSpecs: Array<[number, number, number, boolean]> = [
    // Left community (-X)
    [-66, 42, Math.PI / 2, true],
    [-66, 26, Math.PI / 2, false],
    [-66, 10, Math.PI / 2, true],
    [-66, -6, Math.PI / 2, false],
    [-66, -24, Math.PI / 2, false],
    [-66, -42, Math.PI / 2, true],
    [-80, 32, Math.PI / 2, false],
    [-80, 0, Math.PI / 2, true],
    // Right community (+X)
    [66, 42, -Math.PI / 2, false],
    [66, 26, -Math.PI / 2, true],
    [66, 10, -Math.PI / 2, false],
    [66, -8, -Math.PI / 2, true],
    [66, -26, -Math.PI / 2, false],
    [66, -44, -Math.PI / 2, false],
    [80, 30, -Math.PI / 2, true],
    [80, -4, -Math.PI / 2, false],
    // Back village (-Z)
    [-40, -78, 0, false],
    [-20, -78, 0, true],
    [2, -78, 0, false],
    [24, -78, 0, true],
    [42, -78, 0, false],
    // Opposite roadside shops & homes flanking Wat Sambo School (+Z)
    [-34, 78, Math.PI, true],
    [-48, 78, Math.PI, false],
    [54, 78, Math.PI, true],
    [68, 78, Math.PI, false],
  ];

  houseSpecs.forEach(([hx, hz, rotY, twoStory], i) => {
    const house = buildCommunityHouse({
      x: hx,
      z: hz,
      w: 7.4 + (i % 3) * 1.1,
      depth: 5.6 + (i % 2) * 0.8,
      h: 2.85,
      wallMat: wallPalette[i % wallPalette.length],
      roofMat: roofPalette[i % roofPalette.length],
      mats,
      d,
      rotateY: rotY,
      twoStory,
    });
    communityGroup.add(house);
  });

  enableShadows(communityGroup);
  scene.add(communityGroup);

  // 3. Opposite Side of Highway: โรงเรียนชุมชนวัดสามบ่อ & ศาลาวัดสามบ่อ
  const oppSchoolGroup = new THREE.Group();

  // Campus base lawn across highway
  const oppLawn = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(66, 0.12, 46), d),
    mats.grassLawn,
  );
  oppLawn.position.set(10, -0.02, 93);
  oppLawn.receiveShadow = true;
  oppSchoolGroup.add(oppLawn);

  // Green-and-white perimeter front wall along Z = 70 (split for gate at X = +10)
  [
    { x1: -22, x2: 6.2 },
    { x1: 13.8, x2: 42 },
  ].forEach(({ x1, x2 }) => {
    const len = x2 - x1;
    const panel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(len, 1.5, 0.36), d),
      mats.fenceGreen,
    );
    panel.position.set((x1 + x2) / 2, 0.85, 70);
    oppSchoolGroup.add(panel);

    const trim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(len, 0.24, 0.44), d),
      mats.wallWhite,
    );
    trim.position.set((x1 + x2) / 2, 1.7, 70);
    oppSchoolGroup.add(trim);
  });

  // Entrance gate pillars + โรงเรียนชุมชนวัดสามบ่อ welcome sign
  [6.4, 13.6].forEach((gx) => {
    const p = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.05, 3.4, 1.05), d),
      mats.wallWhite,
    );
    p.position.set(gx, 1.7, 70);
    oppSchoolGroup.add(p);

    const pBand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.16, 0.25, 1.16), d),
      mats.fenceGreen,
    );
    pBand.position.set(gx, 3.45, 70);
    oppSchoolGroup.add(pBand);
  });

  // Entrance Sign facing main highway (-Z)
  const oppSignBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.6, 2.8, 0.85), d),
    mats.wallWhite,
  );
  oppSignBody.position.set(21, 2.0, 70.6);
  oppSchoolGroup.add(oppSignBody);

  const oppSignFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(8.9, 2.35), d),
    mats.signOppositeSchoolMat,
  );
  oppSignFront.position.set(21, 2.05, 70.14);
  oppSignFront.rotation.y = Math.PI;
  oppSchoolGroup.add(oppSignFront);

  const oppSignBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(8.9, 2.35), d),
    mats.signOppositeSchoolMat,
  );
  oppSignBack.position.set(21, 2.05, 71.06);
  oppSchoolGroup.add(oppSignBack);

  // Entrance avenue & courtyard basketball pad
  const oppRoad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.2, 0.1, 22), d),
    mats.asphaltRoad,
  );
  oppRoad.position.set(10, 0.03, 79);
  oppSchoolGroup.add(oppRoad);

  const oppCourt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(15, 0.12, 10), d),
    mats.concreteBase,
  );
  oppCourt.position.set(-8, 0.05, 86);
  oppSchoolGroup.add(oppCourt);

  // Flagpole
  const oppPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.1, 0.15, 10.5, 14), d),
    mats.metalPole,
  );
  oppPole.position.set(10, 5.25, 84);
  oppSchoolGroup.add(oppPole);

  const oppFlag = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.8, 1.8), d),
    mats.thaiFlagMat,
  );
  oppFlag.position.set(11.4, 9.5, 84);
  oppSchoolGroup.add(oppFlag);

  // Main 2-story school building (โรงเรียนชุมชนวัดสามบ่อ) facing the highway
  const oppBldg = buildTwoStoryBuilding({
    x: 2,
    z: 102,
    width: 19,
    depth: 6.8,
    mats,
    disposables: d,
    nightRefs,
    stairSide: 'left',
  });
  oppBldg.rotation.y = Math.PI;
  oppSchoolGroup.add(oppBldg);

  // Adjacent วัดสามบ่อ Thai Temple Pavilion / Sala beside the school
  const templeX = 29;
  const templeZ = 93;
  const tBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.5, 0.75, 16.0), d),
    mats.wallWhite,
  );
  tBase.position.set(templeX, 0.375, templeZ);
  oppSchoolGroup.add(tBase);

  const tHall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.6, 4.2, 12.6), d),
    mats.wallCream,
  );
  tHall.position.set(templeX, 2.85, templeZ);
  oppSchoolGroup.add(tHall);

  const tRoof1 = createGableRoof(11.4, 14.4, 2.4, mats.thaiRoofOrange, mats.thaiRoofGold, d);
  tRoof1.rotation.y = Math.PI / 2;
  tRoof1.position.set(templeX, 4.95, templeZ);
  oppSchoolGroup.add(tRoof1);

  const tRoof2 = createGableRoof(8.6, 11.2, 2.0, mats.thaiRoofOrange, mats.thaiRoofGold, d);
  tRoof2.rotation.y = Math.PI / 2;
  tRoof2.position.set(templeX, 5.95, templeZ);
  oppSchoolGroup.add(tRoof2);

  addNightPointLight(oppSchoolGroup, 12, 4.5, 72, 0xffd275, 16, 18, nightRefs);
  addNightPointLight(oppSchoolGroup, templeX, 4.5, templeZ - 7, 0xffaa33, 18, 18, nightRefs);

  enableShadows(oppSchoolGroup);
  registerClickable(oppSchoolGroup, 'opposite_school', clickables);
  scene.add(oppSchoolGroup);
}

function buildInstancedFoliage(
  scene: THREE.Scene,
  mats: CampusMaterials,
  d: NightLightRefs['disposables'],
) {
  // Coordinates carefully placed around lawns, walls, roads, and outer perimeter
  const treeCoords: Array<[number, number, number]> = [
    // Front sidewalk & wall (centered cleanly on frontSidewalk Z = 54.4)
    [44, 54.4, 1.1],
    [34, 54.4, 0.95],
    [31.2, 54.4, 1.0],
    [5, 54.4, 1.05],
    [-10, 54.4, 1.15],
    [-23.5, 54.4, 1.0],
    [-40, 54.4, 1.1],

    // Right zone around Sala / Infirmary / Canteen
    [45, 47, 1.15],
    [45, 32, 1.0],
    [45, 21, 1.1],
    [17, 45, 0.95],
    [17, 30, 1.05],
    [17, 20, 1.0],

    // Flagpole lawn perimeter
    [2, 37, 0.95],
    [2, 29, 0.9],
    [2, 20, 1.0],
    [-19, 44, 1.1],
    [-19, 34, 1.0],
    [-19, 23, 1.05],

    // Left corner pond & Takraw
    [-25, 47, 1.1],
    [-45, 47, 1.15],
    [-45, 30, 1.0],

    // Academic courtyard around Building 1 & 2
    [5.2, 12, 0.9],
    [5.2, 2, 0.95],
    [5.2, -6.5, 0.95],
    [5.2, -22, 0.9],
    [-14.5, -22.5, 0.85],
    [-14.5, -31.5, 0.95],
    [5.2, -32, 1.0],

    // Right back row
    [45, 10, 1.0],
    [45, -5, 1.1],
    [45, -20, 1.0],
    [45, -38, 1.1],
    [45, -52, 1.05],
    [20, 5, 0.9],
    [20, -10, 0.95],

    // Back & Gym perimeter
    [10, -52, 1.1],
    [-28, -48, 1.15],
    [-44, -42, 1.1],
    [-44, 12, 1.05],

    // Outer countryside & surrounding community yards
    [92, 35, 1.3],
    [92, 10, 1.35],
    [92, -25, 1.25],
    [-92, 36, 1.3],
    [-92, -14, 1.35],
    [-92, -45, 1.2],
    [35, -92, 1.3],
    [-25, -92, 1.4],

    // Opposite school & Wat Sambo yard (+Z)
    [-16, 75, 1.1],
    [36, 75, 1.15],
    [-14, 108, 1.15],
    [36, 110, 1.2],
  ];

  const count = treeCoords.length;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 1.8, 12), d);
  trunkGeo.translate(0, 0.9, 0);

  const canopy1Geo = trackGeo(new THREE.IcosahedronGeometry(1.45, 2), d);
  canopy1Geo.translate(0, 2.75, 0);

  const canopy2Geo = trackGeo(new THREE.IcosahedronGeometry(1.05, 2), d);
  canopy2Geo.translate(0.35, 3.65, -0.2);

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
  });
  d.materials.push(canopyMat);

  const trunks = new THREE.InstancedMesh(trunkGeo, mats.trunkBrown, count);
  const crowns1 = new THREE.InstancedMesh(canopy1Geo, canopyMat, count);
  const crowns2 = new THREE.InstancedMesh(canopy2Geo, canopyMat, count);
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  crowns1.castShadow = true;
  crowns1.receiveShadow = true;
  crowns2.castShadow = true;

  // Identify every tree belonging to โรงเรียนสามบ่อวิทยา (inside campus & front sidewalk)
  const schoolTreeIndices: number[] = [];
  treeCoords.forEach(([tx, tz], idx) => {
    if (Math.abs(tx) <= 50 && tz >= -58 && tz <= 56) {
      schoolTreeIndices.push(idx);
    }
  });
  const schoolCount = schoolTreeIndices.length;

  // Circular planter pots (กระถางวงกลม): warm terracotta body, cream circular rim, rich dark soil
  const potBodyGeo = trackGeo(new THREE.CylinderGeometry(0.82, 0.68, 0.44, 24), d);
  potBodyGeo.translate(0, 0.22, 0);

  const potRimGeo = trackGeo(new THREE.CylinderGeometry(0.9, 0.85, 0.11, 24), d);
  potRimGeo.translate(0, 0.43, 0);

  const potSoilGeo = trackGeo(new THREE.CylinderGeometry(0.76, 0.76, 0.06, 20), d);
  potSoilGeo.translate(0, 0.42, 0);

  const potBodyMat = new THREE.MeshStandardMaterial({
    color: 0xc8643b,
    roughness: 0.76,
    metalness: 0.02,
  });
  const potRimMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.58,
    metalness: 0.04,
  });
  const potSoilMat = new THREE.MeshStandardMaterial({
    color: 0x3f2416,
    roughness: 0.95,
    metalness: 0.0,
  });
  d.materials.push(potBodyMat, potRimMat, potSoilMat);

  const potBodies = new THREE.InstancedMesh(potBodyGeo, potBodyMat, schoolCount);
  const potRims = new THREE.InstancedMesh(potRimGeo, potRimMat, schoolCount);
  const potSoils = new THREE.InstancedMesh(potSoilGeo, potSoilMat, schoolCount);
  potBodies.castShadow = true;
  potBodies.receiveShadow = true;
  potRims.castShadow = true;
  potRims.receiveShadow = true;
  potSoils.receiveShadow = true;

  // Yellow flowers (ดอกสีเหลือง) across canopies & inside circular pots
  const flowerOffsets: Array<[number, number, number, number]> = [
    // Canopy 1 clusters
    [0.95, 3.15, 0.85, 1.05],
    [-0.98, 2.95, 0.82, 1.0],
    [0.88, 2.65, -0.98, 0.95],
    [-0.92, 3.1, -0.88, 1.05],
    [0.05, 2.45, 1.3, 0.95],
    [-1.25, 2.6, 0.05, 0.95],
    [1.22, 2.7, -0.15, 0.9],
    // Canopy 2 upper clusters
    [0.65, 4.45, 0.35, 0.95],
    [-0.25, 4.25, -0.55, 0.9],
    [0.95, 3.85, -0.75, 0.85],
    // Base flowers on pot soil
    [0.48, 0.48, 0.25, 0.44],
    [-0.45, 0.48, 0.3, 0.42],
    [0.15, 0.48, -0.5, 0.44],
    [-0.35, 0.48, -0.38, 0.4],
  ];

  const flowerGeo = trackGeo(new THREE.IcosahedronGeometry(0.32, 1), d);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.0,
    emissive: 0x854d0e,
    emissiveIntensity: 0.08,
  });
  d.materials.push(flowerMat);

  const flowersMesh = new THREE.InstancedMesh(
    flowerGeo,
    flowerMat,
    schoolCount * flowerOffsets.length,
  );
  flowersMesh.castShadow = true;

  const dummy = new THREE.Object3D();
  const flowerLocal = new THREE.Object3D();
  const finalFlowerMat = new THREE.Matrix4();
  const cColor = new THREE.Color();
  const greens = [0x4ade80, 0x22c55e, 0x16a34a, 0x84cc16];
  const yellows = [0xfde047, 0xfacc15, 0xfbbf24, 0xfef08a];

  let schoolCursor = 0;
  let flowerCursor = 0;

  treeCoords.forEach(([tx, tz, s], idx) => {
    dummy.position.set(tx, 0, tz);
    dummy.rotation.set(0, (idx * 1.37) % (Math.PI * 2), 0);
    dummy.scale.set(s, s * (0.92 + (idx % 3) * 0.08), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    crowns1.setMatrixAt(idx, dummy.matrix);
    crowns2.setMatrixAt(idx, dummy.matrix);

    cColor.setHex(greens[idx % greens.length]);
    crowns1.setColorAt(idx, cColor);
    cColor.offsetHSL(0.01, 0.03, 0.05);
    crowns2.setColorAt(idx, cColor);

    if (Math.abs(tx) <= 50 && tz >= -58 && tz <= 56) {
      // Circular pot matches tree footprint cleanly (slightly capped height)
      const potScale = Math.max(0.92, Math.min(1.12, s));
      flowerLocal.position.set(tx, 0, tz);
      flowerLocal.rotation.set(0, (idx * 1.37) % (Math.PI * 2), 0);
      flowerLocal.scale.set(potScale, potScale, potScale);
      flowerLocal.updateMatrix();
      potBodies.setMatrixAt(schoolCursor, flowerLocal.matrix);
      potRims.setMatrixAt(schoolCursor, flowerLocal.matrix);
      potSoils.setMatrixAt(schoolCursor, flowerLocal.matrix);
      schoolCursor++;

      // Populate yellow blossoms in local tree space
      for (let f = 0; f < flowerOffsets.length; f++) {
        const [fx, fy, fz, fs] = flowerOffsets[f];
        flowerLocal.position.set(fx, fy, fz);
        flowerLocal.rotation.set(f * 0.6, f * 1.1, 0);
        flowerLocal.scale.set(fs, fs * 0.85, fs);
        flowerLocal.updateMatrix();
        finalFlowerMat.multiplyMatrices(dummy.matrix, flowerLocal.matrix);
        flowersMesh.setMatrixAt(flowerCursor, finalFlowerMat);

        cColor.setHex(yellows[(idx + f) % yellows.length]);
        flowersMesh.setColorAt(flowerCursor, cColor);
        flowerCursor++;
      }
    }
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns1.instanceMatrix.needsUpdate = true;
  crowns2.instanceMatrix.needsUpdate = true;
  potBodies.instanceMatrix.needsUpdate = true;
  potRims.instanceMatrix.needsUpdate = true;
  potSoils.instanceMatrix.needsUpdate = true;
  flowersMesh.instanceMatrix.needsUpdate = true;

  if (crowns1.instanceColor) crowns1.instanceColor.needsUpdate = true;
  if (crowns2.instanceColor) crowns2.instanceColor.needsUpdate = true;
  if (flowersMesh.instanceColor) flowersMesh.instanceColor.needsUpdate = true;

  trunks.computeBoundingSphere();
  crowns1.computeBoundingSphere();
  crowns2.computeBoundingSphere();
  potBodies.computeBoundingSphere();
  potRims.computeBoundingSphere();
  potSoils.computeBoundingSphere();
  flowersMesh.computeBoundingSphere();

  scene.add(trunks, crowns1, crowns2, potBodies, potRims, potSoils, flowersMesh);
}

function buildStreetlights(
  scene: THREE.Scene,
  mats: CampusMaterials,
  nightRefs: NightLightRefs,
  d: NightLightRefs['disposables'],
) {
  const lampPositions: Array<[number, number, number, boolean]> = [
    // Main Highway Front (+Z)
    [38, 55.2, Math.PI, false],
    [30, 55.2, Math.PI, false],
    [-4, 55.2, Math.PI, true],
    [-26, 55.2, Math.PI, false],
    [-44, 55.2, Math.PI, false],

    // Internal Main Avenue (X = +10)
    [13, 40, -Math.PI / 2, false],
    [7, 28, Math.PI / 2, true],
    [13, 12, -Math.PI / 2, false],
    [13, -4, -Math.PI / 2, false],
    [13, -24, -Math.PI / 2, true],
    [13, -40, -Math.PI / 2, false],

    // Cross Road 1
    [25, 13, 0, false],
    [-8, 13, 0, true],
    [-22, 13, 0, false],

    // West Academic Loop
    [-20.4, -4, Math.PI / 2, false],
    [-20.4, -24, Math.PI / 2, false],
    [-5, -39, 0, true],
  ];

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 4.4, 12), d);
  const armGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.09, 0.9), d);
  const headGeo = trackGeo(new THREE.SphereGeometry(0.24, 14, 10), d);
  const haloGeo = trackGeo(new THREE.ConeGeometry(1.8, 3.8, 20, 1, true), d);

  lampPositions.forEach(([lx, lz, rotY, hasPointLight]) => {
    const g = new THREE.Group();
    g.position.set(lx, 0, lz);
    g.rotation.y = rotY;

    const pole = new THREE.Mesh(poleGeo, mats.metalPole);
    pole.position.y = 2.2;
    pole.castShadow = true;
    g.add(pole);

    const arm = new THREE.Mesh(armGeo, mats.metalPole);
    arm.position.set(0, 4.35, -0.4);
    g.add(arm);

    const bulb = new THREE.Mesh(headGeo, mats.lampBulbMat);
    bulb.position.set(0, 4.2, -0.78);
    g.add(bulb);

    const halo = new THREE.Mesh(haloGeo, mats.haloMat);
    halo.position.set(0, 2.3, -0.78);
    g.add(halo);

    if (hasPointLight) {
      addNightPointLight(g, 0, 3.9, -0.78, 0xffd275, 16, 18, nightRefs);
    }

    scene.add(g);
  });
}

function buildLowPolyClouds(
  scene: THREE.Scene,
  d: NightLightRefs['disposables'],
): THREE.Group {
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });
  d.materials.push(cloudMat);

  const cloudSpots: Array<[number, number, number, number]> = [
    [-65, 42, -55, 1.3],
    [45, 46, -68, 1.5],
    [-20, 44, -85, 1.1],
    [72, 40, 18, 1.2],
    [-80, 45, 25, 1.4],
  ];

  cloudSpots.forEach(([cx, cy, cz, scale]) => {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(scale);

    const p1 = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(3.2, 1), d), cloudMat);
    const p2 = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(2.4, 1), d), cloudMat);
    p2.position.set(-2.6, -0.4, 0.3);
    const p3 = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(2.5, 1), d), cloudMat);
    p3.position.set(2.5, -0.3, -0.2);

    cg.add(p1, p2, p3);
    cloudsGroup.add(cg);
  });

  scene.add(cloudsGroup);
  return cloudsGroup;
}

// ============================================================================
// 12. WALKING STUDENTS & TEACHERS (07:00–16:00) + YUM STALLS (06:30–08:30 & 16:00–17:00)
// ============================================================================

function buildCampusWalkers(
  scene: THREE.Scene,
  mats: CampusMaterials,
  d: NightLightRefs['disposables'],
): { walkersGroup: THREE.Group; walkers: CampusWalker[] } {
  const walkersGroup = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const studentNavyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.78 });
  const teacherSkyMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.65 });
  const teacherSlacksMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.82 });
  const backpackMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.75 });
  const clipboardMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 });
  d.materials.push(
    skinMat,
    hairMat,
    studentNavyMat,
    teacherSkyMat,
    teacherSlacksMat,
    shoeMat,
    backpackMat,
    clipboardMat,
  );

  const legGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.52, 0.16), d);
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.1, 0.22), d);
  const armGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.42, 0.12), d);
  const torsoGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.48, 0.22), d);
  const headGeo = trackGeo(new THREE.SphereGeometry(0.17, 12, 10), d);
  const hairCapGeo = trackGeo(
    new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    d,
  );
  const bagGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.32, 0.12), d);
  const clipGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.24, 0.03), d);

  // 12 walkers distributed across every zone of โรงเรียนสามบ่อวิทยา
  const specs: Array<{
    role: 'student' | 'teacher';
    startX: number;
    startZ: number;
    endX: number;
    endZ: number;
    speed: number;
    phase: number;
    scale: number;
  }> = [
    // 1. Main Avenue South (near front gate & flagpole)
    { role: 'student', startX: 9.2, startZ: 46.5, endX: 9.2, endZ: 27.5, speed: 0.14, phase: 0.15, scale: 0.96 },
    // 2. Main Avenue Mid (between courtyard & Building 1)
    { role: 'teacher', startX: 10.9, startZ: 29.0, endX: 10.9, endZ: 10.5, speed: 0.12, phase: 0.72, scale: 1.06 },
    // 3. Flagpole Courtyard Front Apron (clear of morning assembly lines)
    { role: 'student', startX: -16.5, startZ: 46.8, endX: -2.5, endZ: 46.8, speed: 0.14, phase: 1.24, scale: 0.94 },
    // 4. Cross Road in front of Building 1
    { role: 'student', startX: -15.0, startZ: 15.2, endX: 5.0, endZ: 15.6, speed: 0.13, phase: 0.45, scale: 0.98 },
    // 5. Walkway / Covered Bridge between Building 1 & Building 2
    { role: 'student', startX: -4.4, startZ: 2.0, endX: -4.4, endZ: -9.2, speed: 0.17, phase: 1.55, scale: 0.95 },
    // 6. Building 2 Front Path (near library & science wing)
    { role: 'teacher', startX: -9.5, startZ: -9.0, endX: 4.5, endZ: -9.0, speed: 0.11, phase: 0.88, scale: 1.05 },
    // 7. Water Pavilion / Central Lawn
    { role: 'student', startX: -1.5, startZ: -22.5, endX: 4.5, endZ: -28.5, speed: 0.15, phase: 1.82, scale: 0.97 },
    // 8. West Loop Road (beside Building 1 & 2)
    { role: 'student', startX: -18.2, startZ: 7.5, endX: -18.2, endZ: -17.5, speed: 0.13, phase: 0.34, scale: 1.0 },
    // 9. Left Sports / Football & Takraw Zone
    { role: 'student', startX: -35.0, startZ: 21.5, endX: -24.5, endZ: 33.5, speed: 0.16, phase: 1.12, scale: 0.96 },
    // 10. Canteen Path (east of Building 1)
    { role: 'student', startX: 17.0, startZ: 15.8, endX: 28.5, endZ: 18.8, speed: 0.16, phase: 0.61, scale: 0.93 },
    // 11. Hexagonal Sala / Infirmary Zone
    { role: 'teacher', startX: 22.0, startZ: 34.0, endX: 34.5, endZ: 32.5, speed: 0.12, phase: 1.42, scale: 1.07 },
    // 12. Back Campus Road (near Home Ec & Workshop)
    { role: 'student', startX: -14.0, startZ: -43.5, endX: 12.0, endZ: -43.5, speed: 0.14, phase: 0.95, scale: 0.98 },
  ];

  const walkers: CampusWalker[] = specs.map((spec) => {
    const g = new THREE.Group();
    g.scale.setScalar(spec.scale);
    g.position.set(spec.startX, 0.08, spec.startZ);

    const isTeacher = spec.role === 'teacher';
    const shirtMat = isTeacher ? teacherSkyMat : mats.wallWhite;
    const bottomMat = isTeacher ? teacherSlacksMat : studentNavyMat;

    // Hip pivot for legs (y = 0.60)
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.09, 0.6, 0);
    const lLegMesh = new THREE.Mesh(legGeo, bottomMat);
    lLegMesh.position.y = -0.26;
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    lShoe.position.set(0, -0.52, 0.03);
    leftLeg.add(lLegMesh, lShoe);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.09, 0.6, 0);
    const rLegMesh = new THREE.Mesh(legGeo, bottomMat);
    rLegMesh.position.y = -0.26;
    const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rShoe.position.set(0, -0.52, 0.03);
    rightLeg.add(rLegMesh, rShoe);

    // Torso & head
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.y = 0.84;

    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.26;

    const hair = new THREE.Mesh(hairCapGeo, hairMat);
    hair.position.set(0, 1.28, -0.01);
    hair.rotation.x = -0.15;

    // Shoulder pivots for arms (y = 1.04)
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.24, 1.04, 0);
    const lArmMesh = new THREE.Mesh(armGeo, shirtMat);
    lArmMesh.position.y = -0.18;
    leftArm.add(lArmMesh);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.24, 1.04, 0);
    const rArmMesh = new THREE.Mesh(armGeo, shirtMat);
    rArmMesh.position.y = -0.18;
    rightArm.add(rArmMesh);

    if (isTeacher) {
      const clip = new THREE.Mesh(clipGeo, clipboardMat);
      clip.position.set(0, -0.34, 0.1);
      clip.rotation.x = -0.45;
      rightArm.add(clip);
    } else {
      const backpack = new THREE.Mesh(bagGeo, backpackMat);
      backpack.position.set(0, 0.86, -0.16);
      g.add(backpack);
    }

    g.add(leftLeg, rightLeg, torso, head, hair, leftArm, rightArm);
    walkersGroup.add(g);

    return {
      group: g,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      startX: spec.startX,
      startZ: spec.startZ,
      endX: spec.endX,
      endZ: spec.endZ,
      speed: spec.speed,
      phase: spec.phase,
    };
  });

  enableShadows(walkersGroup, true, false);
  scene.add(walkersGroup);
  return { walkersGroup, walkers };
}

function buildYumStallsAndVendors(
  scene: THREE.Scene,
  mats: CampusMaterials,
  clickables: THREE.Object3D[],
  d: NightLightRefs['disposables'],
): { yumVendorsGroup: THREE.Group; yumVendors: THREE.Group[] } {
  const yumVendorsGroup = new THREE.Group();
  const yumVendors: THREE.Group[] = [];

  // Shared Yum Signboard CanvasTexture ("ร้านยำแซ่บ · รสเด็ด")
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 84;
  const sCtx = signCanvas.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#b91c1c';
    sCtx.fillRect(0, 0, 256, 84);
    sCtx.strokeStyle = '#fde047';
    sCtx.lineWidth = 6;
    sCtx.strokeRect(5, 5, 246, 74);
    sCtx.fillStyle = '#fef08a';
    sCtx.font = 'bold 28px "Prompt", "Noto Sans Thai", sans-serif';
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText('ร้านยำแซ่บ', 128, 30);
    sCtx.fillStyle = '#ffffff';
    sCtx.font = '600 17px "Prompt", "Noto Sans Thai", sans-serif';
    sCtx.fillText('หน้า รร.ชุมชนวัดสามบ่อ', 128, 60);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.needsUpdate = true;
  d.textures.push(signTex);

  const yumSignMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.3 });
  const glassCabinetMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const chiliRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
  const limeGreenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 });
  const carrotOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
  const noodleGoldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
  const wheelTireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });

  d.materials.push(
    yumSignMat,
    steelMat,
    glassCabinetMat,
    skinMat,
    hairMat,
    chiliRedMat,
    limeGreenMat,
    carrotOrangeMat,
    noodleGoldMat,
    wheelTireMat,
  );

  // Shared geometries
  const cartBodyGeo = trackGeo(new THREE.BoxGeometry(2.3, 0.88, 1.05), d);
  const counterTopGeo = trackGeo(new THREE.BoxGeometry(2.42, 0.08, 1.15), d);
  const glassBoxGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.56, 0.68), d);
  const trayGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.09, 0.24), d);
  const bowlGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.14, 0.18, 14), d);
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 16), d);
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 2.35, 10), d);
  const roofPoleGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.65, 10), d);
  const umbrellaConeGeo = trackGeo(new THREE.ConeGeometry(1.72, 0.55, 8), d);
  const signBoardGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.54, 0.06), d);
  const vendorTorsoGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.54, 0.24), d);
  const apronGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.62, 0.04), d);
  const skirtGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.56, 0.24), d);
  const headGeo = trackGeo(new THREE.SphereGeometry(0.18, 12, 10), d);
  const bunGeo = trackGeo(new THREE.SphereGeometry(0.1, 10, 8), d);
  const armGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.4, 0.11), d);

  // 3 stalls on oppSidewalk directly in front of โรงเรียนชุมชนวัดสามบ่อ (flanking the gate at X=6.4..13.6)
  const stallConfigs = [
    { x: -3.2, z: 67.6, panelColor: 0xef4444, canopyColor: 0xf59e0b, shirtColor: 0xfb7185, apronColor: 0xffffff },
    { x: 2.2, z: 67.6, panelColor: 0x16a34a, canopyColor: 0x22c55e, shirtColor: 0xfbbf24, apronColor: 0xfef2f2 },
    { x: 16.5, z: 67.6, panelColor: 0xea580c, canopyColor: 0xec4899, shirtColor: 0x38bdf8, apronColor: 0xffffff },
  ];

  stallConfigs.forEach((cfg) => {
    const stallGroup = new THREE.Group();
    stallGroup.position.set(cfg.x, 0.06, cfg.z);
    // Face -Z (towards the main street & crosswalk in front of Wat Sam Bo school)
    stallGroup.rotation.y = Math.PI;

    const panelMat = new THREE.MeshStandardMaterial({ color: cfg.panelColor, roughness: 0.55 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: cfg.canopyColor, roughness: 0.65 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirtColor, roughness: 0.7 });
    const apronMat = new THREE.MeshStandardMaterial({ color: cfg.apronColor, roughness: 0.72 });
    d.materials.push(panelMat, canopyMat, shirtMat, apronMat);

    // Pushcart frame & stainless counter
    const body = new THREE.Mesh(cartBodyGeo, panelMat);
    body.position.y = 0.72;
    const counter = new THREE.Mesh(counterTopGeo, steelMat);
    counter.position.y = 1.18;
    stallGroup.add(body, counter);

    // Spoked cart wheels on left & right ends
    [-1.16, 1.16].forEach((wx) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelTireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.28, 0);
      stallGroup.add(wheel);
    });

    // Transparent glass ingredient display + colorful yum bowls
    const glassCase = new THREE.Mesh(glassBoxGeo, glassCabinetMat);
    glassCase.position.set(-0.42, 1.5, 0.06);
    stallGroup.add(glassCase);

    const ingredMats = [chiliRedMat, limeGreenMat, carrotOrangeMat, noodleGoldMat];
    ingredMats.forEach((iMat, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const tray = new THREE.Mesh(trayGeo, iMat);
      tray.position.set(-0.72 + col * 0.42, 1.28, -0.08 + row * 0.3);
      stallGroup.add(tray);
    });

    // Stainless yum mixing bowl & ladle on prep side
    const mixBowl = new THREE.Mesh(bowlGeo, steelMat);
    mixBowl.position.set(0.65, 1.31, 0.12);
    stallGroup.add(mixBowl);

    // Front Signboard + Overhead Canopy Support Poles
    [-1.08, 1.08].forEach((px) => {
      const pole = new THREE.Mesh(poleGeo, steelMat);
      pole.position.set(px, 1.55, 0.44);
      stallGroup.add(pole);
    });

    const sign = new THREE.Mesh(signBoardGeo, yumSignMat);
    sign.position.set(0, 2.38, 0.46);
    stallGroup.add(sign);

    // Market Umbrella Canopy
    const umbPole = new THREE.Mesh(roofPoleGeo, steelMat);
    umbPole.position.set(0, 2.0, -0.25);
    const umbrella = new THREE.Mesh(umbrellaConeGeo, canopyMat);
    umbrella.position.set(0, 3.3, -0.25);
    stallGroup.add(umbPole, umbrella);

    // Standing Vendor (แม่ค้า) behind the cart (-Z in local space => +Z world side on sidewalk)
    const vendorGroup = new THREE.Group();
    vendorGroup.position.set(0.35, 0.0, -0.92);

    const skirt = new THREE.Mesh(skirtGeo, mats.signSteelDark);
    skirt.position.y = 0.46;
    const torso = new THREE.Mesh(vendorTorsoGeo, shirtMat);
    torso.position.y = 0.98;
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(0, 0.78, 0.13);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.42;
    const hair = new THREE.Mesh(headGeo, hairMat);
    hair.scale.set(1.06, 0.98, 1.06);
    hair.position.set(0, 1.45, -0.02);
    const bun = new THREE.Mesh(bunGeo, hairMat);
    bun.position.set(0, 1.56, -0.14);

    const leftArm = new THREE.Mesh(armGeo, skinMat);
    leftArm.position.set(-0.26, 0.95, 0.12);
    leftArm.rotation.x = -0.75;

    const rightArm = new THREE.Mesh(armGeo, skinMat);
    rightArm.position.set(0.26, 0.95, 0.14);
    rightArm.rotation.x = -0.95;

    vendorGroup.add(skirt, torso, apron, head, hair, bun, leftArm, rightArm);
    stallGroup.add(vendorGroup);
    yumVendors.push(vendorGroup);

    yumVendorsGroup.add(stallGroup);
  });

  enableShadows(yumVendorsGroup, true, true);
  registerClickable(yumVendorsGroup, 'yum_stalls', clickables);
  scene.add(yumVendorsGroup);

  return { yumVendorsGroup, yumVendors };
}

function buildFlagAssembly(
  scene: THREE.Scene,
  mats: CampusMaterials,
  d: NightLightRefs['disposables'],
): THREE.Group {
  const flagAssemblyGroup = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const boyShortsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.78 });
  const girlSkirtMat = new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.82 });
  const teacherShirtMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.65 });
  const teacherBottomMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const clipboardMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 });
  d.materials.push(
    skinMat,
    hairMat,
    boyShortsMat,
    girlSkirtMat,
    shoeMat,
    teacherShirtMat,
    teacherBottomMat,
    clipboardMat,
  );

  // --------------------------------------------------------------------------
  // A. 140 Students (7 rooms x 2 gender lines [70 Boys, 70 Girls] x 10 rows)
  // --------------------------------------------------------------------------
  const totalBoys = 70;
  const totalGirls = 70;

  const legGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.42, 0.12), d);
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.08, 0.18), d);
  const shortsGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.24, 0.2), d);
  const skirtGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.25, 0.34, 12), d);
  const torsoGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.42, 0.2), d);
  const armGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.38, 0.1), d);
  const headGeo = trackGeo(new THREE.SphereGeometry(0.155, 10, 8), d);
  const boyHairGeo = trackGeo(
    new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
    d,
  );
  const girlPonytailGeo = trackGeo(new THREE.SphereGeometry(0.085, 8, 6), d);

  const boyLegs = new THREE.InstancedMesh(legGeo, skinMat, totalBoys * 2);
  const boyShoes = new THREE.InstancedMesh(shoeGeo, shoeMat, totalBoys * 2);
  const boyShorts = new THREE.InstancedMesh(shortsGeo, boyShortsMat, totalBoys);
  const boyTorsos = new THREE.InstancedMesh(torsoGeo, mats.wallWhite, totalBoys);
  const boyArms = new THREE.InstancedMesh(armGeo, mats.wallWhite, totalBoys * 2);
  const boyHeads = new THREE.InstancedMesh(headGeo, skinMat, totalBoys);
  const boyHairs = new THREE.InstancedMesh(boyHairGeo, hairMat, totalBoys);

  const girlLegs = new THREE.InstancedMesh(legGeo, skinMat, totalGirls * 2);
  const girlShoes = new THREE.InstancedMesh(shoeGeo, shoeMat, totalGirls * 2);
  const girlSkirts = new THREE.InstancedMesh(skirtGeo, girlSkirtMat, totalGirls);
  const girlTorsos = new THREE.InstancedMesh(torsoGeo, mats.wallWhite, totalGirls);
  const girlArms = new THREE.InstancedMesh(armGeo, mats.wallWhite, totalGirls * 2);
  const girlHeads = new THREE.InstancedMesh(headGeo, skinMat, totalGirls);
  const girlHairs = new THREE.InstancedMesh(boyHairGeo, hairMat, totalGirls);
  const girlTails = new THREE.InstancedMesh(girlPonytailGeo, hairMat, totalGirls);

  const rootMat = new THREE.Object3D();
  const partLocal = new THREE.Object3D();
  const finalM = new THREE.Matrix4();

  const placePart = (
    mesh: THREE.InstancedMesh,
    idx: number,
    lx: number,
    ly: number,
    lz: number,
    rx = 0,
  ) => {
    partLocal.position.set(lx, ly, lz);
    partLocal.rotation.set(rx, 0, 0);
    partLocal.scale.set(1, 1, 1);
    partLocal.updateMatrix();
    finalM.multiplyMatrices(rootMat.matrix, partLocal.matrix);
    mesh.setMatrixAt(idx, finalM);
  };

  let boyIdx = 0;
  let girlIdx = 0;
  const rooms = 7;
  const rows = 10;

  for (let r = 0; r < rooms; r++) {
    const roomCenterX = -8.5 + (r - 3) * 2.2;
    const roomScale = 0.9 + (r / (rooms - 1)) * 0.14;

    for (let row = 0; row < rows; row++) {
      const z = 29.2 + row * 1.18;

      // Boys line (ชาย) on left side of each room
      {
        const bx = roomCenterX - 0.38;
        rootMat.position.set(bx, 0.06, z);
        rootMat.rotation.set(0, Math.PI, 0); // face -Z toward flagpole
        rootMat.scale.setScalar(roomScale);
        rootMat.updateMatrix();

        placePart(boyLegs, boyIdx * 2, -0.08, 0.25, 0);
        placePart(boyLegs, boyIdx * 2 + 1, 0.08, 0.25, 0);
        placePart(boyShoes, boyIdx * 2, -0.08, 0.04, 0.03);
        placePart(boyShoes, boyIdx * 2 + 1, 0.08, 0.04, 0.03);
        placePart(boyShorts, boyIdx, 0, 0.5, 0);
        placePart(boyTorsos, boyIdx, 0, 0.82, 0);
        placePart(boyArms, boyIdx * 2, -0.22, 0.82, 0);
        placePart(boyArms, boyIdx * 2 + 1, 0.22, 0.82, 0);
        placePart(boyHeads, boyIdx, 0, 1.19, 0);
        placePart(boyHairs, boyIdx, 0, 1.21, -0.01, -0.15);
        boyIdx++;
      }

      // Girls line (หญิง) on right side of each room
      {
        const gx = roomCenterX + 0.38;
        rootMat.position.set(gx, 0.06, z);
        rootMat.rotation.set(0, Math.PI, 0); // face -Z toward flagpole
        rootMat.scale.setScalar(roomScale);
        rootMat.updateMatrix();

        placePart(girlLegs, girlIdx * 2, -0.07, 0.24, 0);
        placePart(girlLegs, girlIdx * 2 + 1, 0.07, 0.24, 0);
        placePart(girlShoes, girlIdx * 2, -0.07, 0.04, 0.03);
        placePart(girlShoes, girlIdx * 2 + 1, 0.07, 0.04, 0.03);
        placePart(girlSkirts, girlIdx, 0, 0.46, 0);
        placePart(girlTorsos, girlIdx, 0, 0.82, 0);
        placePart(girlArms, girlIdx * 2, -0.22, 0.82, 0);
        placePart(girlArms, girlIdx * 2 + 1, 0.22, 0.82, 0);
        placePart(girlHeads, girlIdx, 0, 1.19, 0);
        placePart(girlHairs, girlIdx, 0, 1.21, -0.01, -0.15);
        placePart(girlTails, girlIdx, 0, 1.17, -0.17);
        girlIdx++;
      }
    }
  }

  [
    boyLegs,
    boyShoes,
    boyShorts,
    boyTorsos,
    boyArms,
    boyHeads,
    boyHairs,
    girlLegs,
    girlShoes,
    girlSkirts,
    girlTorsos,
    girlArms,
    girlHeads,
    girlHairs,
    girlTails,
  ].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    flagAssemblyGroup.add(m);
  });

  // --------------------------------------------------------------------------
  // B. 10 Supervising Teachers (ชาย 3 คน + หญิง 7 คน)
  // --------------------------------------------------------------------------
  const tTrouserGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.56, 0.16), d);
  const tSkirtGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.24, 0.56, 12), d);
  const tShoeGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.09, 0.22), d);
  const tTorsoGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.5, 0.22), d);
  const tArmGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.44, 0.11), d);
  const tHeadGeo = trackGeo(new THREE.SphereGeometry(0.17, 12, 10), d);
  const tBunGeo = trackGeo(new THREE.SphereGeometry(0.09, 8, 6), d);
  const tClipGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.24, 0.03), d);

  const teacherSpecs: Array<{ gender: 'male' | 'female'; x: number; z: number; rotY: number }> = [
    // 3 Male Teachers (ชาย 3) standing at front & central inspection spots facing students
    { gender: 'male', x: -12.6, z: 28.0, rotY: 0.15 },
    { gender: 'male', x: -8.5, z: 28.0, rotY: 0.0 },
    { gender: 'male', x: -4.4, z: 28.0, rotY: -0.15 },
    // 7 Female Teachers (หญิง 7) supervising along left & right sides of the 7 rooms
    { gender: 'female', x: -16.6, z: 30.2, rotY: Math.PI * 0.62 },
    { gender: 'female', x: -16.6, z: 33.6, rotY: Math.PI * 0.55 },
    { gender: 'female', x: -16.6, z: 37.0, rotY: Math.PI * 0.48 },
    { gender: 'female', x: -16.6, z: 40.4, rotY: Math.PI * 0.4 },
    { gender: 'female', x: -0.4, z: 31.2, rotY: -Math.PI * 0.6 },
    { gender: 'female', x: -0.4, z: 35.4, rotY: -Math.PI * 0.52 },
    { gender: 'female', x: -0.4, z: 39.6, rotY: -Math.PI * 0.42 },
  ];

  teacherSpecs.forEach((ts) => {
    const tg = new THREE.Group();
    tg.position.set(ts.x, 0.06, ts.z);
    tg.rotation.y = ts.rotY;
    tg.scale.setScalar(ts.gender === 'male' ? 1.1 : 1.05);

    if (ts.gender === 'male') {
      [-0.09, 0.09].forEach((lx) => {
        const leg = new THREE.Mesh(tTrouserGeo, teacherBottomMat);
        leg.position.set(lx, 0.32, 0);
        const shoe = new THREE.Mesh(tShoeGeo, shoeMat);
        shoe.position.set(lx, 0.045, 0.03);
        tg.add(leg, shoe);
      });
    } else {
      const skirt = new THREE.Mesh(tSkirtGeo, teacherBottomMat);
      skirt.position.y = 0.36;
      tg.add(skirt);
      [-0.08, 0.08].forEach((lx) => {
        const shoe = new THREE.Mesh(tShoeGeo, shoeMat);
        shoe.position.set(lx, 0.045, 0.02);
        tg.add(shoe);
      });
    }

    const torso = new THREE.Mesh(tTorsoGeo, teacherShirtMat);
    torso.position.y = 0.85;
    const head = new THREE.Mesh(tHeadGeo, skinMat);
    head.position.y = 1.28;
    const hair = new THREE.Mesh(boyHairGeo, hairMat);
    hair.scale.setScalar(1.08);
    hair.position.set(0, 1.3, -0.01);
    hair.rotation.x = -0.15;

    if (ts.gender === 'female') {
      const bun = new THREE.Mesh(tBunGeo, hairMat);
      bun.position.set(0, 1.28, -0.18);
      tg.add(bun);
    }

    const leftArm = new THREE.Mesh(tArmGeo, teacherShirtMat);
    leftArm.position.set(-0.25, 0.86, 0);
    const rightArm = new THREE.Mesh(tArmGeo, teacherShirtMat);
    rightArm.position.set(0.25, 0.88, 0.07);
    rightArm.rotation.x = -0.45;
    const clip = new THREE.Mesh(tClipGeo, clipboardMat);
    clip.position.set(0.25, 0.72, 0.2);
    clip.rotation.x = -0.75;

    tg.add(torso, head, hair, leftArm, rightArm, clip);
    flagAssemblyGroup.add(tg);
  });

  enableShadows(flagAssemblyGroup, true, false);
  scene.add(flagAssemblyGroup);
  return flagAssemblyGroup;
}

function buildSplitRestrooms(
  mats: CampusMaterials,
  nightRefs: NightLightRefs,
  d: NightLightRefs['disposables'],
): THREE.Group {
  const restroomGroup = new THREE.Group();

  // Shared pink (Women's) & sky-blue (Men's) materials
  const femaleWallMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.72 });
  const femaleTrimMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.58 });
  const femaleRoofMat = new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.52 });
  const femaleRidgeMat = new THREE.MeshStandardMaterial({ color: 0x9d174d, roughness: 0.5 });

  const maleWallMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.72 });
  const maleTrimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.58 });
  const maleRoofMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.52 });
  const maleRidgeMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.5 });

  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    metalness: 0.92,
    roughness: 0.05,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const mirrorFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.45,
    roughness: 0.28,
  });
  const vanityLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });

  d.materials.push(
    femaleWallMat,
    femaleTrimMat,
    femaleRoofMat,
    femaleRidgeMat,
    maleWallMat,
    maleTrimMat,
    maleRoofMat,
    maleRidgeMat,
    mirrorGlassMat,
    mirrorFrameMat,
    vanityLightMat,
  );

  // Helper to create crisp Thai restroom signage
  const makeRestroomSignMat = (
    title: string,
    subtitle: string,
    symbol: string,
    bgHex: string,
    borderHex: string,
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, 320, 112);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, 310, 102);
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 3;
      ctx.strokeRect(11, 11, 298, 90);

      // Left symbol badge
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(54, 56, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bgHex;
      ctx.font = 'bold 38px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, 54, 58);

      // Thai & English labels
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, 98, 43);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 17px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText(subtitle, 100, 77);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    d.textures.push(tex);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
    d.materials.push(mat);
    return mat;
  };

  const femaleSignMat = makeRestroomSignMat('ห้องน้ำหญิง', 'WOMEN · สีชมพู', '♀', '#db2777', '#fbcfe8');
  const maleSignMat = makeRestroomSignMat('ห้องน้ำชาย', 'MEN · สีฟ้า', '♂', '#0284c7', '#bae6fd');

  // Connecting sidewalk spine along X = 29.5 linking the branch road (Z = -42) to both restrooms
  const spineWalkway = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.9, 0.1, 17.6), d),
    mats.sidewalk,
  );
  spineWalkway.position.set(29.5, 0.05, -39.2);
  restroomGroup.add(spineWalkway);

  const buildUnit = (opts: {
    z: number;
    isFemale: boolean;
    wallMat: THREE.Material;
    trimMat: THREE.Material;
    roofMat: THREE.Material;
    ridgeMat: THREE.Material;
    signMat: THREE.Material;
  }) => {
    const { z, isFemale, wallMat, trimMat, roofMat, ridgeMat, signMat } = opts;
    const width = 8.4;
    const depth = 5.8;
    const height = 3.1;

    const g = new THREE.Group();
    g.position.set(36, 0, z);
    // Rotate so local +Z front faces West (-X) toward the campus road and camera
    g.rotation.y = -Math.PI / 2;

    // Building plinth & body
    const plinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.7, 0.38, depth + 0.7), d),
      mats.concreteBase,
    );
    plinth.position.y = 0.19;
    g.add(plinth);

    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width, height, depth), d),
      wallMat,
    );
    body.position.y = 0.38 + height / 2;
    g.add(body);

    const baseboard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.12, 0.32, depth + 0.12), d),
      trimMat,
    );
    baseboard.position.y = 0.54;
    g.add(baseboard);

    // Front entrance door (right-center at x = +1.35 so left side houses mirror/vanity on Women's)
    const doorX = isFemale ? 1.45 : 0;
    const doorFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.65, 2.32, 0.14), d),
      mats.wallWhite,
    );
    doorFrame.position.set(doorX, 1.54, depth / 2 + 0.03);
    g.add(doorFrame);

    const doorPanel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.38, 2.15, 0.16), d),
      trimMat,
    );
    doorPanel.position.set(doorX, 1.5, depth / 2 + 0.05);
    g.add(doorPanel);

    const doorHandle = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.28, 0.08), d),
      mats.metalPole,
    );
    doorHandle.position.set(doorX + 0.45, 1.42, depth / 2 + 0.14);
    g.add(doorHandle);

    // Ventilation louver windows
    const winPositions = isFemale ? [3.2, -3.35] : [-2.75, 2.75];
    winPositions.forEach((wx) => {
      const wf = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.35, 0.88, 0.12), d),
        mats.wallWhite,
      );
      wf.position.set(wx, 2.38, depth / 2 + 0.02);
      g.add(wf);

      const wg = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.15, 0.7, 0.14), d),
        mats.windowMat,
      );
      wg.position.set(wx, 2.38, depth / 2 + 0.04);
      g.add(wg);
    });

    // Front Porch Awning & Support Columns
    const canopyWidth = isFemale ? 5.6 : 3.6;
    const canopyX = isFemale ? -0.15 : 0;
    const canopy = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(canopyWidth, 0.18, 1.55), d),
      roofMat,
    );
    canopy.position.set(canopyX, 2.86, depth / 2 + 0.76);
    g.add(canopy);

    [canopyX - canopyWidth / 2 + 0.25, canopyX + canopyWidth / 2 - 0.25].forEach((cx) => {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 2.45, 10), d),
        mats.wallWhite,
      );
      col.position.set(cx, 1.6, depth / 2 + 1.32);
      g.add(col);
    });

    // Prominent Thai Restroom Signboard mounted on front canopy fascia
    const signBacking = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.85, 0.98, 0.1), d),
      mats.wallWhite,
    );
    signBacking.position.set(doorX, 3.45, depth / 2 + 1.48);
    g.add(signBacking);

    const signFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.7, 0.88), d),
      signMat,
    );
    signFace.position.set(doorX, 3.45, depth / 2 + 1.54);
    g.add(signFace);

    // Side plaque right beside door
    const doorPlaque = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.15, 0.38), d),
      signMat,
    );
    doorPlaque.position.set(doorX, 2.38, depth / 2 + 0.14);
    g.add(doorPlaque);

    // Women's Restroom Front Mirror & Hand-Wash Vanity Counter (กระจกอยู่หน้าห้องน้ำหญิง)
    if (isFemale) {
      const vanityX = -1.65;
      // Marble counter + twin basins
      const counterBase = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.2, 0.56, 0.58), d),
        trimMat,
      );
      counterBase.position.set(vanityX, 0.66, depth / 2 + 0.34);
      g.add(counterBase);

      const counterTop = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.3, 0.08, 0.66), d),
        mats.wallWhite,
      );
      counterTop.position.set(vanityX, 0.98, depth / 2 + 0.35);
      g.add(counterTop);

      [-0.55, 0.55].forEach((bx) => {
        const basin = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.12, 14), d),
          mats.wallWhite,
        );
        basin.position.set(vanityX + bx, 1.04, depth / 2 + 0.38);
        const faucet = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 8), d),
          mats.metalPole,
        );
        faucet.position.set(vanityX + bx, 1.12, depth / 2 + 0.18);
        g.add(basin, faucet);
      });

      // Framed glossy wall mirror (กระจกหน้าห้องน้ำหญิง)
      const mirrorFrame = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.15, 1.24, 0.08), d),
        mirrorFrameMat,
      );
      mirrorFrame.position.set(vanityX, 1.88, depth / 2 + 0.06);
      g.add(mirrorFrame);

      const mirrorGlass = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.96, 1.06, 0.04), d),
        mirrorGlassMat,
      );
      mirrorGlass.position.set(vanityX, 1.88, depth / 2 + 0.1);
      g.add(mirrorGlass);

      // Vanity lamp bar above mirror
      const vanityLight = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.75, 0.08, 0.14), d),
        vanityLightMat,
      );
      vanityLight.position.set(vanityX, 2.56, depth / 2 + 0.14);
      g.add(vanityLight);
    }

    // Short Entrance Walkway (ทางเดินเข้าสั้นๆ) connecting plinth steps to spine path
    const walkX = doorX;
    const step1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.1, 0.14, 0.44), d),
      mats.sidewalk,
    );
    step1.position.set(walkX, 0.07, depth / 2 + 0.72);
    const step2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.1, 0.28, 0.36), d),
      mats.wallWhite,
    );
    step2.position.set(walkX, 0.14, depth / 2 + 0.46);
    g.add(step1, step2);

    const shortPath = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.05, 0.1, 3.25), d),
      mats.sidewalk,
    );
    shortPath.position.set(walkX, 0.05, depth / 2 + 2.45);
    g.add(shortPath);

    [-1.08, 1.08].forEach((cx) => {
      const curb = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.14, 0.15, 3.25), d),
        trimMat,
      );
      curb.position.set(walkX + cx, 0.075, depth / 2 + 2.45);
      g.add(curb);
    });

    // Roof fascia & hipped roof
    const fascia = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.85, 0.2, depth + 0.85), d),
      mats.wallWhite,
    );
    fascia.position.y = 0.38 + height + 0.06;
    g.add(fascia);

    const roof = createHippedRoof(width + 0.65, depth + 0.65, 1.75, roofMat, ridgeMat, d);
    roof.position.y = 0.38 + height + 0.14;
    g.add(roof);

    addNightPointLight(g, doorX, 2.55, depth / 2 + 1.4, 0xfff3c4, 10, 12, nightRefs);

    return g;
  };

  const femaleBath = buildUnit({
    z: -33.5,
    isFemale: true,
    wallMat: femaleWallMat,
    trimMat: femaleTrimMat,
    roofMat: femaleRoofMat,
    ridgeMat: femaleRidgeMat,
    signMat: femaleSignMat,
  });

  const maleBath = buildUnit({
    z: -46.5,
    isFemale: false,
    wallMat: maleWallMat,
    trimMat: maleTrimMat,
    roofMat: maleRoofMat,
    ridgeMat: maleRidgeMat,
    signMat: maleSignMat,
  });

  restroomGroup.add(femaleBath, maleBath);
  return restroomGroup;
}


