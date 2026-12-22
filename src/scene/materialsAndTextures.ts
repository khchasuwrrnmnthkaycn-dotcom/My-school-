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

function makeSeededRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
  disposables: NightLightRefs['disposables'],
  isLinear = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  disposables.textures.push(tex);
  return tex;
}

/**
 * Generates a tileable tangent-space normal map from a scalar height field [0..1]
 * using wrapped central-difference Sobel gradients (linear color space).
 */
function makeNormalMapFromHeight(
  size: number,
  sampleHeight: (x: number, y: number, s: number) => number,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  disposables: NightLightRefs['disposables'],
): THREE.DataTexture {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = sampleHeight(x, y, size);
    }
  }
  const at = (x: number, y: number) =>
    heights[((y + size) % size) * size + ((x + size) % size)];

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = at(x - 1, y);
      const hR = at(x + 1, y);
      const hD = at(x, y - 1);
      const hU = at(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const i = (y * size + x) * 4;
      data[i] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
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

  // Modern Black Granite & Gold Lettering Entrance Sign Texture (speckled polished granite)
  const entranceSignTex = makeCanvasTexture(
    1280,
    384,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#070b12');
      grad.addColorStop(0.45, '#151e2d');
      grad.addColorStop(1, '#090e18');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Fine crystalline granite flecks
      const rand = makeSeededRand(9901);
      for (let i = 0; i < 6500; i++) {
        const lum = rand() > 0.5 ? 180 + Math.floor(rand() * 70) : 25 + Math.floor(rand() * 45);
        const alpha = 0.04 + rand() * 0.09;
        ctx.fillStyle = `rgba(${lum},${lum + 6},${lum + 14},${alpha.toFixed(3)})`;
        ctx.fillRect(rand() * w, rand() * h, rand() > 0.8 ? 2 : 1, rand() > 0.8 ? 2 : 1);
      }

      // Subtle granite tile seams & soft specular sheen
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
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

      const sheen = ctx.createLinearGradient(0, 0, w * 0.4, h * 0.6);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.02)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h * 0.6);

      // Metallic gold text gradient
      const goldGrad = ctx.createLinearGradient(0, 50, 0, 320);
      goldGrad.addColorStop(0, '#fef9c3');
      goldGrad.addColorStop(0.38, '#facc15');
      goldGrad.addColorStop(0.75, '#eab308');
      goldGrad.addColorStop(1, '#a16207');

      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
      ctx.shadowBlur = 10;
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

  // Thai Flag Texture with subtle woven cotton fabric texture
  const flagTex = makeCanvasTexture(
    512,
    340,
    (ctx, w, h) => {
      const unit = h / 6;
      ctx.fillStyle = '#c81e1e';
      ctx.fillRect(0, 0, w, unit);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, unit, w, unit);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, unit * 2, w, unit * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, unit * 4, w, unit);
      ctx.fillStyle = '#c81e1e';
      ctx.fillRect(0, unit * 5, w, unit);

      // Subtle cloth weave shading
      ctx.fillStyle = 'rgba(0,0,0,0.035)';
      for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      // Soft hoist shadow seam
      const seam = ctx.createLinearGradient(0, 0, 26, 0);
      seam.addColorStop(0, 'rgba(0,0,0,0.18)');
      seam.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = seam;
      ctx.fillRect(0, 0, 26, h);
    },
    maxAnisotropy,
    disposables,
  );
  const fabricNormalTex = makeNormalMapFromHeight(
    128,
    (x, y) => Math.sin(x * 1.57) * 0.35 + Math.sin(y * 1.57) * 0.35,
    0.55,
    4,
    3,
    maxAnisotropy,
    disposables,
  );

  // Realistic Organic Football Pitch Texture (mowed stripes, turf grain, soft worn penalty spots)
  const footballTex = makeCanvasTexture(
    512,
    1024,
    (ctx, w, h) => {
      const stripes = 12;
      const sh = h / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#2f8f46' : '#287d3c';
        ctx.fillRect(0, i * sh, w, sh);
      }
      // Subtle organic grass patches & dry olive tones
      const rand = makeSeededRand(5512);
      for (let i = 0; i < 65; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const pr = 18 + rand() * 52;
        const pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
        pg.addColorStop(
          0,
          rand() > 0.45 ? 'rgba(92, 148, 52, 0.14)' : 'rgba(20, 74, 34, 0.12)',
        );
        pg.addColorStop(1, 'rgba(40, 125, 60, 0)');
        ctx.fillStyle = pg;
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
      // Slight sandy worn spots near goal mouths & center spot
      const wearSpots: Array<[number, number, number]> = [
        [w / 2, 74, 52],
        [w / 2, h - 74, 52],
        [w / 2, h / 2, 34],
      ];
      for (const [wx, wy, wr] of wearSpots) {
        const wg = ctx.createRadialGradient(wx, wy, 2, wx, wy, wr);
        wg.addColorStop(0, 'rgba(138, 126, 76, 0.24)');
        wg.addColorStop(1, 'rgba(138, 126, 76, 0)');
        ctx.fillStyle = wg;
        ctx.fillRect(wx - wr, wy - wr, wr * 2, wr * 2);
      }
      // Fine turf blades
      for (let i = 0; i < 12000; i++) {
        const gx = rand() * w;
        const gy = rand() * h;
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(220,255,190,0.065)' : 'rgba(12,50,24,0.09)';
        ctx.fillRect(gx, gy, 1.5, 3);
      }
      // Chalk field markings
      ctx.strokeStyle = 'rgba(248,250,252,0.88)';
      ctx.lineWidth = 6.5;
      const pad = 28;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
      ctx.beginPath();
      ctx.moveTo(pad, h / 2);
      ctx.lineTo(w - pad, h / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(248,250,252,0.9)';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeRect(w / 2 - 110, pad, 220, 110);
      ctx.strokeRect(w / 2 - 110, h - pad - 110, 220, 110);
      ctx.strokeRect(w / 2 - 58, pad, 116, 46);
      ctx.strokeRect(w / 2 - 58, h - pad - 46, 116, 46);
    },
    maxAnisotropy,
    disposables,
  );

  // Realistic Painted Concrete Takraw Court Texture
  const takrawTex = makeCanvasTexture(
    512,
    1024,
    (ctx, w, h) => {
      ctx.fillStyle = '#c88c52';
      ctx.fillRect(0, 0, w, h);
      const rand = makeSeededRand(8821);
      for (let i = 0; i < 4000; i++) {
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(255,235,205,0.06)' : 'rgba(92,52,20,0.07)';
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      ctx.fillStyle = '#b47842';
      ctx.fillRect(40, 48, w - 80, h - 96);
      ctx.strokeStyle = 'rgba(248,250,252,0.92)';
      ctx.lineWidth = 10;
      ctx.strokeRect(40, 48, w - 80, h - 96);
      ctx.beginPath();
      ctx.moveTo(40, h / 2);
      ctx.lineTo(w - 40, h / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.25, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.75, 44, 0, Math.PI * 2);
      ctx.stroke();
    },
    maxAnisotropy,
    disposables,
  );

  // Realistic Weathered Highway Road Texture (aggregate + subtle worn tire tracks)
  const highwayTex = makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#38414e';
      ctx.fillRect(0, 0, w, h);
      // Darker tire wear tracks in both lanes
      const trackYs = [h * 0.26, h * 0.37, h * 0.63, h * 0.74];
      for (const ty of trackYs) {
        const tg = ctx.createLinearGradient(0, ty - 16, 0, ty + 16);
        tg.addColorStop(0, 'rgba(15,23,42,0)');
        tg.addColorStop(0.5, 'rgba(15,23,42,0.22)');
        tg.addColorStop(1, 'rgba(15,23,42,0)');
        ctx.fillStyle = tg;
        ctx.fillRect(0, ty - 16, w, 32);
      }
      const rand = makeSeededRand(7741);
      for (let i = 0; i < 6500; i++) {
        ctx.fillStyle =
          rand() > 0.48 ? 'rgba(226,232,240,0.065)' : 'rgba(10,15,24,0.16)';
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      // Edge shoulder dust lines
      ctx.fillStyle = 'rgba(148,136,118,0.22)';
      ctx.fillRect(0, 0, w, 14);
      ctx.fillRect(0, h - 14, w, 14);
      // Edge white lines
      ctx.fillStyle = 'rgba(241,245,249,0.9)';
      ctx.fillRect(0, 14, w, 6);
      ctx.fillRect(0, h - 20, w, 6);
      // Dashed yellow center line
      ctx.fillStyle = 'rgba(250,204,21,0.92)';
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

  // Realistic Curved Thai CPAC Ceramic Roof Tile Albedo + Normal Map
  const makeRoofTileSet = (
    topHex: string,
    midHex: string,
    valleyHex: string,
    seedVal: number,
  ) => {
    const tex = makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        const ribW = 32;
        const rowH = 48;
        const rand = makeSeededRand(seedVal);

        for (let x = 0; x < w; x += ribW) {
          const g = ctx.createLinearGradient(x, 0, x + ribW, 0);
          g.addColorStop(0.0, valleyHex);
          g.addColorStop(0.28, midHex);
          g.addColorStop(0.5, topHex);
          g.addColorStop(0.75, midHex);
          g.addColorStop(1.0, valleyHex);
          ctx.fillStyle = g;
          ctx.fillRect(x, 0, ribW, h);
        }

        // Overlapping tile course steps & subtle shade variation per tile
        for (let y = 0; y < h; y += rowH) {
          for (let x = 0; x < w; x += ribW) {
            const delta = (rand() - 0.5) * 0.08;
            ctx.fillStyle =
              delta > 0
                ? `rgba(255,255,255,${delta.toFixed(3)})`
                : `rgba(0,0,0,${(-delta).toFixed(3)})`;
            ctx.fillRect(x, y, ribW, rowH);
          }
          // Shadow under horizontal lap lip
          const lip = ctx.createLinearGradient(0, y, 0, y + 10);
          lip.addColorStop(0, 'rgba(0,0,0,0.34)');
          lip.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = lip;
          ctx.fillRect(0, y, w, 10);
          // Highlight on lip crest
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(0, y + rowH - 3, w, 3);
        }
      },
      maxAnisotropy,
      disposables,
    );
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(0.32, 0.32);
    return tex;
  };
  const roofNormalTex = makeNormalMapFromHeight(
    256,
    (x, y) => {
      const rib = Math.sin(((x % 16) / 16) * Math.PI);
      const lap = ((y % 24) / 24) * 0.45;
      return rib * 0.72 + lap;
    },
    3.6,
    0.32,
    0.32,
    maxAnisotropy,
    disposables,
  );
  const roofBlueTex = makeRoofTileSet('#3b73df', '#2558c4', '#173b8f', 3101);
  const roofOrangeTex = makeRoofTileSet('#ea6c25', '#c85015', '#8f310b', 3202);
  const roofTerracottaTex = makeRoofTileSet('#c85a32', '#a84422', '#732a12', 3303);
  const roofSageTex = makeRoofTileSet('#278c4f', '#1c6d3b', '#124a28', 3404);
  const roofSlateTex = makeRoofTileSet('#5b6a7d', '#435163', '#2d3748', 3505);

  // Crosswalk texture
  const crosswalkTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(241,245,249,0.92)';
      for (let x = 16; x < w - 16; x += 44) {
        ctx.fillRect(x, 12, 24, h - 24);
      }
    },
    maxAnisotropy,
    disposables,
  );

  // Procedural Organic Tropical Grass Lawn Texture (512x512 layered patches + blades)
  const makeGrassTex = (
    baseHex: string,
    stripeHex: string,
    patchWarm: string,
    patchCool: string,
    repeatVal: number,
    seedVal: number,
  ) => {
    const tex = makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        // Subtle mowing stripes
        ctx.fillStyle = stripeHex;
        ctx.fillRect(0, 0, w / 2, h);

        const rand = makeSeededRand(seedVal);
        // Soft natural organic soil/sun-baked patches
        for (let i = 0; i < 85; i++) {
          const px = rand() * w;
          const py = rand() * h;
          const pr = 22 + rand() * 56;
          const pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
          pg.addColorStop(0, rand() > 0.45 ? patchWarm : patchCool);
          pg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = pg;
          ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
        }

        // Dense grass blade micro-texture
        for (let i = 0; i < 14000; i++) {
          const gx = rand() * w;
          const gy = rand() * h;
          const light = rand() > 0.48;
          ctx.fillStyle = light
            ? 'rgba(220,252,168,0.085)'
            : 'rgba(14,58,24,0.11)';
          ctx.fillRect(gx, gy, 1.5, 4);
        }
      },
      maxAnisotropy,
      disposables,
    );
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatVal, repeatVal);
    return tex;
  };

  const grassNormalTex = makeNormalMapFromHeight(
    256,
    (x, y) =>
      Math.sin(x * 0.45 + Math.cos(y * 0.27) * 1.9) * 0.35 +
      Math.cos(y * 0.62 - Math.sin(x * 0.33) * 1.4) * 0.35 +
      Math.sin((x + y) * 1.7) * 0.3,
    1.15,
    18,
    18,
    maxAnisotropy,
    disposables,
  );
  const outerGrassTex = makeGrassTex(
    '#5e9e4a',
    '#569444',
    'rgba(128,158,64,0.18)',
    'rgba(32,96,42,0.15)',
    26,
    1337,
  );
  const lawnGrassTex = makeGrassTex(
    '#4c9438',
    '#458a33',
    'rgba(116,158,52,0.16)',
    'rgba(24,84,34,0.14)',
    14,
    2441,
  );
  const courtGrassTex = makeGrassTex(
    '#57a33f',
    '#4f9739',
    'rgba(128,170,62,0.14)',
    'rgba(28,92,38,0.12)',
    8,
    3551,
  );

  // Procedural Realistic Concrete Slab Texture (512x512 joints + weathering + aggregate)
  const concreteTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#d3dae2';
      ctx.fillRect(0, 0, w, h);
      const rand = makeSeededRand(4219);

      // Soft moisture & weathering patches
      for (let i = 0; i < 45; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const pr = 26 + rand() * 68;
        const pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
        pg.addColorStop(
          0,
          rand() > 0.5 ? 'rgba(248,250,252,0.14)' : 'rgba(100,116,139,0.14)',
        );
        pg.addColorStop(1, 'rgba(148,163,184,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
      // Fine sand aggregate speckles
      for (let i = 0; i < 7500; i++) {
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(255,255,255,0.13)' : 'rgba(71,85,105,0.12)';
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      // Expansion joints with subtle recessed shading
      for (let g = 0; g < w; g += 128) {
        ctx.fillStyle = 'rgba(71,85,105,0.34)';
        ctx.fillRect(g, 0, 3, h);
        ctx.fillRect(0, g, w, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(g + 3, 0, 2, h);
        ctx.fillRect(0, g + 3, w, 2);
      }
    },
    maxAnisotropy,
    disposables,
  );
  concreteTex.wrapS = THREE.RepeatWrapping;
  concreteTex.wrapT = THREE.RepeatWrapping;
  concreteTex.repeat.set(6, 6);

  const concreteNormalTex = makeNormalMapFromHeight(
    256,
    (x, y) => {
      const gx = x % 64;
      const gy = y % 64;
      const seam = gx < 2 || gy < 2 ? -0.8 : 0;
      const grain = Math.sin(x * 1.13 + y * 0.71) * 0.1 + Math.cos(x * 2.3 - y * 1.9) * 0.08;
      return seam + grain;
    },
    2.4,
    6,
    6,
    maxAnisotropy,
    disposables,
  );

  // Procedural Asphalt Road Aggregate + Normal + Roughness Variation
  const asphaltTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#3b4554';
      ctx.fillRect(0, 0, w, h);
      const rand = makeSeededRand(7919);
      for (let i = 0; i < 42; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const pr = 24 + rand() * 58;
        const pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
        pg.addColorStop(
          0,
          rand() > 0.5 ? 'rgba(148,163,184,0.1)' : 'rgba(15,23,42,0.18)',
        );
        pg.addColorStop(1, 'rgba(30,41,59,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
      for (let i = 0; i < 12000; i++) {
        const bright = rand();
        ctx.fillStyle =
          bright > 0.65
            ? 'rgba(226,232,240,0.085)'
            : bright > 0.3
              ? 'rgba(15,23,42,0.17)'
              : 'rgba(100,116,139,0.09)';
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    maxAnisotropy,
    disposables,
  );
  asphaltTex.wrapS = THREE.RepeatWrapping;
  asphaltTex.wrapT = THREE.RepeatWrapping;
  asphaltTex.repeat.set(10, 10);

  const asphaltNormalTex = makeNormalMapFromHeight(
    256,
    (x, y) =>
      Math.sin(x * 2.1 + Math.sin(y * 1.4)) * 0.45 +
      Math.cos(y * 2.7 - Math.cos(x * 1.9)) * 0.45,
    1.8,
    12,
    12,
    maxAnisotropy,
    disposables,
  );

  // Realistic Architectural Stucco / Plaster Normal Map & Subtle Variation Map
  const stuccoNormalTex = makeNormalMapFromHeight(
    256,
    (x, y) =>
      Math.sin(x * 0.38 + Math.cos(y * 0.24) * 1.7) * 0.35 +
      Math.cos(y * 0.52 + Math.sin(x * 0.41) * 1.5) * 0.35 +
      Math.sin(x * 1.7 - y * 1.3) * 0.22,
    1.25,
    4,
    4,
    maxAnisotropy,
    disposables,
  );

  const wallWeatherTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#fafafa';
      ctx.fillRect(0, 0, w, h);
      const rand = makeSeededRand(9187);
      // Soft plaster trowel mottling
      for (let i = 0; i < 60; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const pr = 18 + rand() * 44;
        const pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
        pg.addColorStop(
          0,
          rand() > 0.45 ? 'rgba(255,255,255,0.08)' : 'rgba(100,110,120,0.055)',
        );
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
      // Subtle vertical rain sheen variation
      for (let i = 0; i < 16; i++) {
        const x = rand() * w;
        ctx.fillStyle = 'rgba(120,120,110,0.028)';
        ctx.fillRect(x, 0, 3 + rand() * 8, h);
      }
    },
    maxAnisotropy,
    disposables,
  );
  wallWeatherTex.wrapS = THREE.RepeatWrapping;
  wallWeatherTex.wrapT = THREE.RepeatWrapping;
  wallWeatherTex.repeat.set(2, 2);

  // Tiled Water Ripple Tangent-Space Normal Map (animated smoothly in render loop!)
  const waterNormalTex = makeNormalMapFromHeight(
    256,
    (x, y, s) => {
      const u = (x / s) * Math.PI * 2;
      const v = (y / s) * Math.PI * 2;
      return (
        Math.sin(u * 3 + Math.cos(v * 2) * 1.1) * 0.4 +
        Math.cos(v * 4 - Math.sin(u * 3) * 0.9) * 0.32 +
        Math.sin((u + v) * 7) * 0.16 +
        Math.cos((u * 5 - v * 6)) * 0.12
      );
    },
    2.1,
    5,
    5,
    maxAnisotropy,
    disposables,
  );

  // Organic Hardwood Plank Grain + Normal Map
  const woodGrainTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#f5ebe0';
      ctx.fillRect(0, 0, w, h);
      const rand = makeSeededRand(6113);
      for (let y = 0; y < h; y += 2) {
        const wave = Math.sin(y * 0.11) * 0.5 + 0.5;
        ctx.fillStyle =
          wave > 0.55
            ? `rgba(110,48,14,${(0.08 + rand() * 0.09).toFixed(3)})`
            : `rgba(255,244,225,${(0.05 + rand() * 0.05).toFixed(3)})`;
        ctx.fillRect(0, y, w, 2);
      }
      // Subtle plank dividers
      ctx.fillStyle = 'rgba(72,30,10,0.22)';
      for (let p = 0; p < h; p += 64) {
        ctx.fillRect(0, p, w, 2);
      }
    },
    maxAnisotropy,
    disposables,
  );
  woodGrainTex.wrapS = THREE.RepeatWrapping;
  woodGrainTex.wrapT = THREE.RepeatWrapping;
  woodGrainTex.repeat.set(2, 2);

  const woodNormalTex = makeNormalMapFromHeight(
    256,
    (x, y) => {
      const plank = y % 64 < 2 ? -0.75 : 0;
      return plank + Math.sin(y * 0.42 + Math.sin(x * 0.06) * 2.2) * 0.25;
    },
    1.5,
    2,
    2,
    maxAnisotropy,
    disposables,
  );

  const barkNormalTex = makeNormalMapFromHeight(
    256,
    (x, y) =>
      Math.sin(x * 0.65 + Math.cos(y * 0.18) * 1.4) * 0.55 +
      Math.cos(x * 1.45 - Math.sin(y * 0.28)) * 0.35,
    2.6,
    2,
    3,
    maxAnisotropy,
    disposables,
  );

  // Architectural Reflective Glazing (reflects sky dome outdoors, glows warmly at night)
  const windowMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b7ea1,
      roughness: 0.09,
      metalness: 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
      emissive: new THREE.Color(0xffc966),
      emissiveIntensity: 0.0,
    }),
  );

  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      roughness: 0.28,
      metalness: 0.1,
      emissive: new THREE.Color(0xffd275),
      emissiveIntensity: 0.0,
    }),
  );

  const lanternMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.36,
      metalness: 0.05,
      emissive: new THREE.Color(0xff9f1c),
      emissiveIntensity: 0.0,
    }),
  );

  const signSpotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.55,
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
      new THREE.MeshStandardMaterial({
        color: 0xfbf3e4,
        map: wallWeatherTex,
        roughness: 0.86,
        metalness: 0.02,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.32, 0.32),
      }),
    ),
    wallWhite: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4f6f9,
        map: wallWeatherTex,
        roughness: 0.82,
        metalness: 0.03,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
      }),
    ),
    wallMint: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc8f0dc,
        map: wallWeatherTex,
        roughness: 0.82,
        metalness: 0.02,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.3, 0.3),
      }),
    ),
    concreteBase: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd0d7e0,
        map: concreteTex,
        normalMap: concreteNormalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.86,
        metalness: 0.03,
      }),
    ),
    blueRoof: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: roofBlueTex,
        normalMap: roofNormalTex,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.42,
        metalness: 0.14,
        clearcoat: 0.58,
        clearcoatRoughness: 0.26,
      }),
    ),
    blueRoofDark: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1b45a8,
        roughness: 0.36,
        metalness: 0.22,
        clearcoat: 0.48,
        clearcoatRoughness: 0.28,
      }),
    ),
    thaiRoofOrange: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: roofOrangeTex,
        normalMap: roofNormalTex,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.4,
        metalness: 0.1,
        clearcoat: 0.62,
        clearcoatRoughness: 0.24,
      }),
    ),
    thaiRoofGold: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4b62b,
        roughness: 0.22,
        metalness: 0.9,
        clearcoat: 0.5,
        clearcoatRoughness: 0.18,
      }),
    ),
    shrineRed: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xb91c1c,
        roughness: 0.42,
        metalness: 0.08,
        clearcoat: 0.35,
        clearcoatRoughness: 0.32,
      }),
    ),
    woodWarm: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb05e1a,
        map: woodGrainTex,
        normalMap: woodNormalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.68,
        metalness: 0.04,
      }),
    ),
    woodDark: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b3412,
        map: woodGrainTex,
        normalMap: woodNormalTex,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.72,
        metalness: 0.04,
      }),
    ),
    metalPole: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.2,
        metalness: 0.88,
        envMapIntensity: 1.25,
      }),
    ),
    fenceGreen: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x15803d,
        roughness: 0.62,
        metalness: 0.15,
      }),
    ),
    fenceYellow: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeab308,
        roughness: 0.58,
        metalness: 0.14,
      }),
    ),
    greenhouseGlass: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xdcfce7,
        roughness: 0.08,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.45,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    ),
    windowMat,
    lampBulbMat,
    lanternMat,
    signSpotMat,
    haloMat,

    outerGround: trackMat(
      new THREE.MeshStandardMaterial({
        map: outerGrassTex,
        normalMap: grassNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.94,
        metalness: 0.0,
      }),
    ),
    grassLawn: trackMat(
      new THREE.MeshStandardMaterial({
        map: lawnGrassTex,
        normalMap: grassNormalTex,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughness: 0.91,
        metalness: 0.0,
      }),
    ),
    grassCourtyard: trackMat(
      new THREE.MeshStandardMaterial({
        map: courtGrassTex,
        normalMap: grassNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.9,
        metalness: 0.0,
      }),
    ),
    asphaltRoad: trackMat(
      new THREE.MeshStandardMaterial({
        map: asphaltTex,
        normalMap: asphaltNormalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.84,
        metalness: 0.04,
      }),
    ),
    lateriteRoad: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb96e3c,
        normalMap: asphaltNormalTex,
        normalScale: new THREE.Vector2(0.38, 0.38),
        roughness: 0.95,
        metalness: 0.02,
      }),
    ),
    sidewalk: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6ebf0,
        map: concreteTex,
        normalMap: concreteNormalTex,
        normalScale: new THREE.Vector2(0.38, 0.38),
        roughness: 0.82,
        metalness: 0.02,
      }),
    ),
    waterPond: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b7ea8,
        roughness: 0.06,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.45,
        normalMap: waterNormalTex,
        normalScale: new THREE.Vector2(0.36, 0.36),
        transparent: true,
        opacity: 0.9,
      }),
    ),
    stoneRim: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8e9aab,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.82,
        metalness: 0.05,
      }),
    ),
    trunkBrown: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x70421c,
        map: woodGrainTex,
        normalMap: barkNormalTex,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.93,
        metalness: 0.02,
      }),
    ),

    signEntranceMat: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: entranceSignTex,
        roughness: 0.18,
        metalness: 0.22,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      }),
    ),
    signAwardMat: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: awardSignTex,
        roughness: 0.32,
        metalness: 0.12,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
      }),
    ),
    signDonorMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: donorSignTex,
        roughness: 0.36,
        metalness: 0.08,
      }),
    ),
    signOppositeSchoolMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: oppositeSchoolTex,
        roughness: 0.36,
        metalness: 0.08,
      }),
    ),
    signWallGreen: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x15803d,
        map: wallWeatherTex,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughness: 0.52,
        metalness: 0.06,
      }),
    ),
    signGraniteBlack: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x101622,
        roughness: 0.16,
        metalness: 0.28,
        clearcoat: 0.92,
        clearcoatRoughness: 0.1,
      }),
    ),
    signSteelDark: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.28,
        metalness: 0.78,
      }),
    ),
    wallCreamPink: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7eae2,
        map: wallWeatherTex,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.78,
        metalness: 0.03,
      }),
    ),
    signGardenMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: gardenSignTex,
        roughness: 0.52,
        metalness: 0.05,
      }),
    ),
    thaiFlagMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: flagTex,
        normalMap: fabricNormalTex,
        normalScale: new THREE.Vector2(0.25, 0.25),
        roughness: 0.76,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    ),
    footballPitchMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: footballTex,
        normalMap: grassNormalTex,
        normalScale: new THREE.Vector2(0.26, 0.26),
        roughness: 0.9,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
    takrawCourtMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: takrawTex,
        normalMap: concreteNormalTex,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughness: 0.84,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
    highwayMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: highwayTex,
        normalMap: asphaltNormalTex,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughness: 0.82,
        metalness: 0.05,
      }),
    ),
    crosswalkMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: crosswalkTex,
        transparent: true,
        roughness: 0.74,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ),

    // Automotive Metallic Clearcoat Car Finishes
    carRed: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xc92a2a,
        roughness: 0.24,
        metalness: 0.56,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
      }),
    ),
    carBlue: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x2563eb,
        roughness: 0.24,
        metalness: 0.58,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
      }),
    ),
    carSilver: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9e1eb,
        roughness: 0.22,
        metalness: 0.72,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      }),
    ),
    carYellow: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xebb305,
        roughness: 0.26,
        metalness: 0.42,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      }),
    ),
    tireDark: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a202c,
        roughness: 0.9,
        metalness: 0.04,
      }),
    ),
    redCrossMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        roughness: 0.36,
        metalness: 0.06,
      }),
    ),
    goldAccent: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf0ad1e,
        roughness: 0.22,
        metalness: 0.92,
        clearcoat: 0.45,
        clearcoatRoughness: 0.16,
      }),
    ),
    netWhite: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.72,
        wireframe: true,
      }),
    ),
    houseWallPeach: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8e0d0,
        map: wallWeatherTex,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.85,
        metalness: 0.02,
      }),
    ),
    houseWallSky: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd7ecfa,
        map: wallWeatherTex,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.85,
        metalness: 0.02,
      }),
    ),
    houseWallButter: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf9ecc0,
        map: wallWeatherTex,
        normalMap: stuccoNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.85,
        metalness: 0.02,
      }),
    ),
    houseRoofTerracotta: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: roofTerracottaTex,
        normalMap: roofNormalTex,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.48,
        metalness: 0.08,
        clearcoat: 0.35,
        clearcoatRoughness: 0.34,
      }),
    ),
    houseRoofSage: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: roofSageTex,
        normalMap: roofNormalTex,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.46,
        metalness: 0.08,
        clearcoat: 0.38,
        clearcoatRoughness: 0.32,
      }),
    ),
    houseRoofSlate: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: roofSlateTex,
        normalMap: roofNormalTex,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.48,
        metalness: 0.14,
        clearcoat: 0.35,
        clearcoatRoughness: 0.32,
      }),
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
        ['canteen', 'โรงอาหาร', '#0369a1'],
        ['infirmary', 'ห้องพยาบาล', '#dc2626'],
        ['music', 'ห้องดนตรี', '#7c3aed'],
        ['storage', 'ห้องเก็บของ', '#475569'],
        ['compost', 'โรงปุ๋ยหมัก', '#15803d'],
        ['home_ec', 'อาคารคหกรรม', '#db2777'],
        ['workshop', 'โรงฝึกงานช่าง', '#b45309'],
        ['water', 'โรงน้ำโรงเรียน', '#0284c7'],
        ['gym', 'อาคารยิม · พลศึกษา', '#1d4ed8'],
        ['nursery', 'โรงเพาะชำ', '#15803d'],
        ['guardhouse', 'ป้อมยาม', '#1e40af'],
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
