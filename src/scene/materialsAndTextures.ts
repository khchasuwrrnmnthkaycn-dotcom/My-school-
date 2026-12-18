import * as THREE from 'three';

export interface NightLightRefs {
  windowMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  lanternMat: THREE.MeshStandardMaterial;
  signSpotMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  pointLights: Array<{ light: THREE.PointLight; maxIntensity: number }>;
  disposables: {
    textures: THREE.Texture[];
    materials: THREE.Material[];
    geometries: THREE.BufferGeometry[];
  };
}

export interface CampusMaterials {
  // Architectural surfaces
  wallCream: THREE.MeshStandardMaterial;
  wallWhite: THREE.MeshStandardMaterial;
  wallMint: THREE.MeshStandardMaterial;
  concreteBase: THREE.MeshStandardMaterial;
  blueRoof: THREE.MeshStandardMaterial;
  blueRoofDark: THREE.MeshStandardMaterial;
  thaiRoofOrange: THREE.MeshStandardMaterial;
  thaiRoofGold: THREE.MeshStandardMaterial;
  shrineRed: THREE.MeshStandardMaterial;
  woodWarm: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  metalPole: THREE.MeshStandardMaterial;
  fenceGreen: THREE.MeshStandardMaterial;
  fenceYellow: THREE.MeshStandardMaterial;
  greenhouseGlass: THREE.MeshPhysicalMaterial;
  windowMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  lanternMat: THREE.MeshStandardMaterial;
  signSpotMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;

  // Ground & Nature
  outerGround: THREE.MeshStandardMaterial;
  grassLawn: THREE.MeshStandardMaterial;
  grassCourtyard: THREE.MeshStandardMaterial;
  asphaltRoad: THREE.MeshStandardMaterial;
  lateriteRoad: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  waterPond: THREE.MeshStandardMaterial;
  stoneRim: THREE.MeshStandardMaterial;
  trunkBrown: THREE.MeshStandardMaterial;

  // Procedural Textured Materials
  signEntranceMat: THREE.MeshStandardMaterial;
  signAwardMat: THREE.MeshStandardMaterial;
  signDonorMat: THREE.MeshStandardMaterial;
  signOppositeSchoolMat: THREE.MeshStandardMaterial;
  signWallGreen: THREE.MeshStandardMaterial;
  signGraniteBlack: THREE.MeshStandardMaterial;
  signSteelDark: THREE.MeshStandardMaterial;
  wallCreamPink: THREE.MeshStandardMaterial;
  signGardenMat: THREE.MeshStandardMaterial;
  thaiFlagMat: THREE.MeshStandardMaterial;
  footballPitchMat: THREE.MeshStandardMaterial;
  takrawCourtMat: THREE.MeshStandardMaterial;
  highwayMat: THREE.MeshStandardMaterial;
  crosswalkMat: THREE.MeshStandardMaterial;

  // Community & Vehicles
  houseWallPeach: THREE.MeshStandardMaterial;
  houseWallSky: THREE.MeshStandardMaterial;
  houseWallButter: THREE.MeshStandardMaterial;
  houseRoofTerracotta: THREE.MeshStandardMaterial;
  houseRoofSage: THREE.MeshStandardMaterial;
  houseRoofSlate: THREE.MeshStandardMaterial;

  // Vehicles & Props
  carRed: THREE.MeshStandardMaterial;
  carBlue: THREE.MeshStandardMaterial;
  carSilver: THREE.MeshStandardMaterial;
  carYellow: THREE.MeshStandardMaterial;
  tireDark: THREE.MeshStandardMaterial;
  redCrossMat: THREE.MeshStandardMaterial;
  goldAccent: THREE.MeshStandardMaterial;
  netWhite: THREE.MeshStandardMaterial;
  sparkleLedYellow: THREE.MeshStandardMaterial;
  roomDoorSigns: Record<string, THREE.MeshStandardMaterial>;
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
  disposables: NightLightRefs['disposables'],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  disposables.textures.push(tex);
  return tex;
}

export function createCampusMaterials(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): { mats: CampusMaterials; nightRefs: NightLightRefs } {
  const disposables: NightLightRefs['disposables'] = {
    textures: [],
    materials: [],
    geometries: [],
  };

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.materials.push(m);
    return m;
  };

  // Modern Black Granite & Gold Lettering Entrance Sign Texture (inspired by photo)
  const entranceSignTex = makeCanvasTexture(
    1280,
    384,
    (ctx, w, h) => {
      // Polished black granite gradient
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#090d16');
      grad.addColorStop(0.45, '#171f2e');
      grad.addColorStop(1, '#0b101b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle granite tile seams & soft specular sheen
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 2;
      for (let x = 213; x < w; x += 213) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, h * 0.52);
      ctx.lineTo(w, h * 0.52);
      ctx.stroke();

      const sheen = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.09)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h * 0.55);

      // Metallic gold text gradient
      const goldGrad = ctx.createLinearGradient(0, 50, 0, 320);
      goldGrad.addColorStop(0, '#fef08a');
      goldGrad.addColorStop(0.45, '#facc15');
      goldGrad.addColorStop(1, '#ca8a04');

      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;

      ctx.fillStyle = goldGrad;
      ctx.font = '700 66px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('โรงเรียนสามบ่อวิทยา (อุดมคณารักษ์)', w / 2, 134);

      ctx.font = '600 40px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน', w / 2, 224);

      ctx.font = '600 38px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('กระทรวงศึกษาธิการ', w / 2, 294);

      // Subtle donor line bottom-right
      ctx.shadowBlur = 3;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fde68a';
      ctx.font = '500 21px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('อ.วิไล กูลเกื้อ  ผู้บริจาค', w - 48, h - 26);
    },
    maxAnisotropy,
    disposables,
  );

  // Upper Royal Award Blue Plaque Texture
  const awardSignTex = makeCanvasTexture(
    1024,
    460,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#1e40af');
      grad.addColorStop(0.5, '#1d4ed8');
      grad.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Crisp white double border
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 8;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.lineWidth = 3;
      ctx.strokeRect(26, 26, w - 52, h - 52);

      // Stylized golden Royal Award Emblem on left
      const ex = 158;
      const ey = h / 2;
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;

      // Pedestal
      ctx.beginPath();
      ctx.moveTo(ex - 58, ey + 98);
      ctx.lineTo(ex + 58, ey + 98);
      ctx.lineTo(ex + 42, ey + 66);
      ctx.lineTo(ex - 42, ey + 66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Arch crest
      ctx.beginPath();
      ctx.arc(ex, ey - 10, 68, 0, Math.PI * 2);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ex, ey - 10, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#1d4ed8';
      ctx.fill();

      // Wheel spokes
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ex, ey - 10);
        ctx.lineTo(ex + Math.cos(a) * 42, ey - 10 + Math.sin(a) * 42);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(ex, ey - 10, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();

      // Award text on right
      ctx.textAlign = 'center';
      const tx = 610;
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 44px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('สถานศึกษาสามบ่อวิทยา', tx, 102);

      // Decorative divider bar
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tx - 190, 124);
      ctx.lineTo(tx + 190, 124);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '500 32px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('ได้รับการคัดเลือกจากกระทรวงศึกษาธิการ', tx, 194);
      ctx.fillText('ให้เป็นสถานศึกษาที่ได้รับรางวัลพระราชทาน', tx, 260);
      ctx.fillText('ระดับมัธยมศึกษา ประจำปีการศึกษา ๒๕๔๖', tx, 326);
    },
    maxAnisotropy,
    disposables,
  );

  // Small blue donor sub-plaque
  const donorSignTex = makeCanvasTexture(
    512,
    112,
    (ctx, w, h) => {
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 30px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('บริจาคโดย.. อาจารย์วิไล กูลเกื้อ', w / 2, 68);
    },
    maxAnisotropy,
    disposables,
  );

  const gardenSignTex = makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#166534';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.font = '600 30px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('โรงเรียนดีศรีสุราษฎร์', w / 2, 105);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 40px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('โรงเรียนสามบ่อวิทยา', w / 2, 175);
    },
    maxAnisotropy,
    disposables,
  );

  // Thai Flag Texture (Red-White-Blue-White-Red ratio 1:1:2:1:1)
  const flagTex = makeCanvasTexture(
    512,
    340,
    (ctx, w, h) => {
      const unit = h / 6;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, w, unit);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, unit, w, unit);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, unit * 2, w, unit * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, unit * 4, w, unit);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, unit * 5, w, unit);
    },
    maxAnisotropy,
    disposables,
  );

  // Football pitch texture
  const footballTex = makeCanvasTexture(
    512,
    1024,
    (ctx, w, h) => {
      const stripes = 10;
      const sh = h / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#34a853' : '#2e9849';
        ctx.fillRect(0, i * sh, w, sh);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 7;
      const pad = 28;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
      // Halfway line
      ctx.beginPath();
      ctx.moveTo(pad, h / 2);
      ctx.lineTo(w - pad, h / 2);
      ctx.stroke();
      // Center circle
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 68, 0, Math.PI * 2);
      ctx.stroke();
      // Penalty boxes
      ctx.strokeRect(w / 2 - 110, pad, 220, 110);
      ctx.strokeRect(w / 2 - 110, h - pad - 110, 220, 110);
    },
    maxAnisotropy,
    disposables,
  );

  // Takraw court texture
  const takrawTex = makeCanvasTexture(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#d9a066';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#c48952';
      ctx.fillRect(20, 24, w - 40, h - 48);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(20, 24, w - 40, h - 48);
      ctx.beginPath();
      ctx.moveTo(20, h / 2);
      ctx.lineTo(w - 20, h / 2);
      ctx.stroke();
      // Service circles
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.25, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.75, 22, 0, Math.PI * 2);
      ctx.stroke();
    },
    maxAnisotropy,
    disposables,
  );

  // Highway road texture
  const highwayTex = makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, w, h);
      // Edge white lines
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 14, w, 6);
      ctx.fillRect(0, h - 20, w, 6);
      // Dashed yellow center line
      ctx.fillStyle = '#facc15';
      for (let x = 16; x < w; x += 64) {
        ctx.fillRect(x, h / 2 - 4, 36, 8);
      }
    },
    maxAnisotropy,
    disposables,
  );
  highwayTex.wrapS = THREE.RepeatWrapping;
  highwayTex.wrapT = THREE.ClampToEdgeWrapping;
  highwayTex.repeat.set(14, 1);

  // Opposite Wat Sambo Community School Sign Texture
  const oppositeSchoolTex = makeCanvasTexture(
    1024,
    320,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#14532d');
      grad.addColorStop(1, '#166534');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 10;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(26, 26, w - 52, h - 52);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.font = '700 60px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('โรงเรียนชุมชนวัดสามบ่อ', w / 2, 148);

      ctx.fillStyle = '#ffffff';
      ctx.font = '500 32px "Prompt", "Noto Sans Thai", sans-serif';
      ctx.fillText('สำนักงานเขตพื้นที่การศึกษาประถมศึกษา · ชุมชนวัดสามบ่อ', w / 2, 224);
    },
    maxAnisotropy,
    disposables,
  );

  // Subtle Roof Shingle / Corrugated Tile Texture for Smooth Realistic Shading
  const makeRoofTileTex = (baseHex: string, ribHex: string) => {
    const tex = makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = ribHex;
        for (let x = 0; x < w; x += 16) {
          ctx.fillRect(x, 0, 4, h);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        for (let y = 0; y < h; y += 32) {
          ctx.fillRect(0, y, w, 2);
        }
      },
      maxAnisotropy,
      disposables,
    );
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(0.35, 0.35);
    return tex;
  };
  const roofBlueTex = makeRoofTileTex('#2563eb', '#1d4ed8');
  const roofOrangeTex = makeRoofTileTex('#ea580c', '#c2410c');

  // Crosswalk texture
  const crosswalkTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#f8fafc';
      for (let x = 16; x < w - 16; x += 44) {
        ctx.fillRect(x, 12, 24, h - 24);
      }
    },
    maxAnisotropy,
    disposables,
  );

  const windowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.14,
      metalness: 0.42,
      emissive: new THREE.Color(0xffc966),
      emissiveIntensity: 0.0,
    }),
  );

  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      roughness: 0.3,
      metalness: 0.1,
      emissive: new THREE.Color(0xffd275),
      emissiveIntensity: 0.0,
    }),
  );

  const lanternMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.4,
      metalness: 0.05,
      emissive: new THREE.Color(0xff9f1c),
      emissiveIntensity: 0.0,
    }),
  );

  const signSpotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.3,
      metalness: 0.5,
      emissive: new THREE.Color(0xfff3c4),
      emissiveIntensity: 0.0,
    }),
  );

  const haloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd27d,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const mats: CampusMaterials = {
    wallCream: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfcf6e8, roughness: 0.85, metalness: 0.02 }),
    ),
    wallWhite: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82, metalness: 0.04 }),
    ),
    wallMint: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd1fae5, roughness: 0.8, metalness: 0.02 }),
    ),
    concreteBase: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9, metalness: 0.05 }),
    ),
    blueRoof: trackMat(
      new THREE.MeshStandardMaterial({
        map: roofBlueTex,
        roughness: 0.34,
        metalness: 0.16,
      }),
    ),
    blueRoofDark: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.38,
        metalness: 0.2,
      }),
    ),
    thaiRoofOrange: trackMat(
      new THREE.MeshStandardMaterial({
        map: roofOrangeTex,
        roughness: 0.34,
        metalness: 0.12,
      }),
    ),
    thaiRoofGold: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        roughness: 0.24,
        metalness: 0.68,
      }),
    ),
    shrineRed: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        roughness: 0.45,
        metalness: 0.08,
      }),
    ),
    woodWarm: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78, metalness: 0.04 }),
    ),
    woodDark: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82, metalness: 0.04 }),
    ),
    metalPole: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.8 }),
    ),
    fenceGreen: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75, metalness: 0.05 }),
    ),
    fenceYellow: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.72, metalness: 0.05 }),
    ),
    greenhouseGlass: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xdcfce7,
        roughness: 0.12,
        metalness: 0.05,
        transmission: isSoftwareGl ? 0 : 0.72,
        transparent: true,
        opacity: isSoftwareGl ? 0.52 : 0.85,
        ior: 1.48,
      }),
    ),
    windowMat,
    lampBulbMat,
    lanternMat,
    signSpotMat,
    haloMat,

    outerGround: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x86c96c, roughness: 0.95, metalness: 0.0 }),
    ),
    grassLawn: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x65b741, roughness: 0.92, metalness: 0.0 }),
    ),
    grassCourtyard: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x74c652, roughness: 0.9, metalness: 0.0 }),
    ),
    asphaltRoad: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x526071, roughness: 0.88, metalness: 0.05 }),
    ),
    lateriteRoad: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc87d4b, roughness: 0.94, metalness: 0.02 }),
    ),
    sidewalk: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.84, metalness: 0.02 }),
    ),
    waterPond: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.14,
        metalness: 0.2,
        transparent: true,
        opacity: 0.9,
      }),
    ),
    stoneRim: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.82,
        metalness: 0.05,
      }),
    ),
    trunkBrown: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x854d0e,
        roughness: 0.88,
        metalness: 0.02,
      }),
    ),

    signEntranceMat: trackMat(
      new THREE.MeshStandardMaterial({ map: entranceSignTex, roughness: 0.2, metalness: 0.16 }),
    ),
    signAwardMat: trackMat(
      new THREE.MeshStandardMaterial({ map: awardSignTex, roughness: 0.35, metalness: 0.08 }),
    ),
    signDonorMat: trackMat(
      new THREE.MeshStandardMaterial({ map: donorSignTex, roughness: 0.38, metalness: 0.06 }),
    ),
    signOppositeSchoolMat: trackMat(
      new THREE.MeshStandardMaterial({ map: oppositeSchoolTex, roughness: 0.38, metalness: 0.06 }),
    ),
    signWallGreen: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.42, metalness: 0.06 }),
    ),
    signGraniteBlack: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.18, metalness: 0.25 }),
    ),
    signSteelDark: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.72 }),
    ),
    wallCreamPink: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfbeee6, roughness: 0.72, metalness: 0.04 }),
    ),
    signGardenMat: trackMat(
      new THREE.MeshStandardMaterial({ map: gardenSignTex, roughness: 0.55, metalness: 0.05 }),
    ),
    thaiFlagMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: flagTex,
        roughness: 0.7,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    ),
    footballPitchMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: footballTex,
        roughness: 0.88,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
    takrawCourtMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: takrawTex,
        roughness: 0.86,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
    highwayMat: trackMat(
      new THREE.MeshStandardMaterial({ map: highwayTex, roughness: 0.86, metalness: 0.04 }),
    ),
    crosswalkMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: crosswalkTex,
        transparent: true,
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ),

    carRed: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3, metalness: 0.25 }),
    ),
    carBlue: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.3, metalness: 0.25 }),
    ),
    carSilver: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.45 }),
    ),
    carYellow: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.2 }),
    ),
    tireDark: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.05 }),
    ),
    redCrossMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.05 }),
    ),
    goldAccent: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.8 }),
    ),
    netWhite: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.7,
        wireframe: true,
      }),
    ),
    houseWallPeach: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfde6d8, roughness: 0.84, metalness: 0.02 }),
    ),
    houseWallSky: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.84, metalness: 0.02 }),
    ),
    houseWallButter: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.84, metalness: 0.02 }),
    ),
    houseRoofTerracotta: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.45, metalness: 0.08 }),
    ),
    houseRoofSage: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.08 }),
    ),
    houseRoofSlate: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.12 }),
    ),
    sparkleLedYellow: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 1.85,
        roughness: 0.16,
        metalness: 0.1,
      }),
    ),
    roomDoorSigns: (() => {
      const specs: Array<[string, string, string]> = [
        ['b1_computer_1', 'ห้องคอมฯ 1', '#0284c7'],
        ['b1_computer_2', 'ห้องคอมฯ 2', '#0284c7'],
        ['b1_classroom', 'ห้องเรียน ชั้น 2', '#0369a1'],
        ['b1_director', 'ห้อง ผอ.', '#b45309'],
        ['b1_banburi', 'ห้องบานบุรี', '#15803d'],
        ['b2_library', 'ห้องสมุด / ดิจิทัล', '#0f766e'],
        ['b2_sci_lab', 'ห้องแลปวิทย์ 1', '#1d4ed8'],
        ['b2_sci_media', 'สื่อการสอนวิทย์ 2', '#2563eb'],
        ['b2_m3', 'ห้องเรียน ม.3', '#166534'],
        ['b2_m4', 'ห้องเรียน ม.4', '#166534'],
        ['b2_m5', 'ห้องเรียน ม.5', '#166534'],
        ['b2_m6', 'ห้องเรียน ม.6', '#166534'],
        ['b2_buddhism', 'ห้องพระพุทธฯ', '#b45309'],
      ];
      const map: Record<string, THREE.MeshStandardMaterial> = {};
      for (const [id, text, bg] of specs) {
        const tex = makeCanvasTexture(
          256,
          72,
          (ctx, w, h) => {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = bg;
            ctx.fillRect(4, 4, w - 8, h - 8);
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 3;
            ctx.strokeRect(5, 5, w - 10, h - 10);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 28px "Noto Sans Thai", "Sarabun", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, w / 2, h / 2 + 2);
          },
          maxAnisotropy,
          disposables,
        );
        map[id] = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.35,
            emissive: 0x334155,
            emissiveIntensity: 0.35,
          }),
        );
      }
      return map;
    })(),
  };

  return {
    mats,
    nightRefs: {
      windowMat,
      lampBulbMat,
      lanternMat,
      signSpotMat,
      haloMat,
      pointLights: [],
      disposables,
    },
  };
}
