import * as THREE from 'three';
import type { Environment } from './sky';
import {
  BOAT_CRYSTAL_PROGRESS,
  BOAT_MOUTH_PROGRESS,
  BOAT_TOUR_SECONDS,
  BOAT_WATERFALL_PROGRESS,
  sampleBoat,
  type RidePose,
} from '../core/amusement';
import { Rng } from '../core/rng';
import { CAVE } from '../core/world/blueprint';
import { GeoBatch, makeCanvasTexture, makeSignMesh, toonVertexMaterial } from './materials';
import type { Collider } from './props/shared';

export type CaveEvent = 'boatDepart' | 'boatEnterCave' | 'boatCrystal' | 'boatWaterfall' | 'boatDone';

const UP = new THREE.Vector3(0, 1, 0);
const ROCK_COLORS = ['#5a5750', '#4c4a45', '#66625a', '#55524c', '#4f4d48'];
const CRYSTAL_KINDS = ['cyan', 'violet', 'amber'] as const;
type CrystalKind = (typeof CRYSTAL_KINDS)[number];
const CRYSTAL_COLORS: Record<CrystalKind, string> = {
  cyan: '#5fdcf5',
  violet: '#b07cff',
  amber: '#ffb44f',
};

function addBeam(
  b: GeoBatch,
  a: [number, number, number],
  c: [number, number, number],
  thickness: number,
  color: string,
): void {
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const dz = c[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const q = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(dx / len, dy / len, dz / len));
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  b.add(new THREE.BoxGeometry(thickness, len, thickness), color, {
    pos: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2],
    rot: [e.x, e.y, e.z],
  });
}

/** 进洞水道在 x 处的中心线 z 坐标。 */
function channelZ(x: number): number {
  return 343 + Math.max(0, Math.min(1, (x - 250) / 88)) * 2;
}

function makeRockShell(): THREE.BufferGeometry {
  const b = new GeoBatch();
  const rng = new Rng(20261227);
  const rock = (x: number, y: number, z: number, r: number, scale: [number, number, number]): void => {
    const color = ROCK_COLORS[rng.int(0, ROCK_COLORS.length - 1)]!;
    b.ico(r, 1, color, x, y, z, scale, [rng.range(-0.5, 0.5), rng.range(0, 6.28), rng.range(-0.5, 0.5)]);
  };

  // 进洞隧道：沿中心线一圈拱形岩块
  for (let x = 250; x <= 342; x += 2.6) {
    const zc = channelZ(x);
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI;
      const jitter = rng.range(-0.6, 0.6);
      const rz = Math.cos(a) * (9.2 + jitter);
      const ry = 0.6 + Math.sin(a) * (9.6 + jitter);
      rock(x + rng.range(-0.8, 0.8), ry, zc + rz, rng.range(2.5, 3.3), [1.35, 1.0, 1.1]);
    }
    // 外侧加厚，防止从山体背面看穿
    if (Math.round(x * 10) % 2 === 0) {
      rock(x, 10.8 + rng.range(-0.4, 0.6), zc + rng.range(-4, 4), 3.4, [1.5, 0.9, 1.2]);
    }
  }

  // 洞厅穹顶
  const cx = CAVE.center.x;
  const cz = CAVE.center.z;
  const elevations = [0, 0.3, 0.62, 0.95, 1.28, 1.48];
  for (const el of elevations) {
    const count = el === 0 ? 16 : 15;
    for (let k = 0; k < count; k++) {
      const az = (k / count) * Math.PI * 2 + el * 0.7;
      const R = 20 + rng.range(-1.2, 1.4);
      const x = cx + Math.cos(el) * Math.cos(az) * R;
      const z = cz + Math.cos(el) * Math.sin(az) * R;
      const y = 0.5 + Math.sin(el) * R * 0.86;
      // 西侧留出与隧道相接的洞口
      if (x < cx - 13.5 && Math.abs(z - cz) < 6.5 && y < 12.5) continue;
      rock(x, y, z, rng.range(3.0, 4.0), [1.2, 1.0, 1.25]);
    }
  }

  // 洞口大岩柱与门楣
  rock(250.5, 3.6, channelZ(250) - 9.6, 3.6, [1.2, 1.5, 1.1]);
  rock(250.5, 3.6, channelZ(250) + 9.6, 3.6, [1.2, 1.5, 1.1]);
  rock(250, 12.0, channelZ(250), 4.2, [1.3, 1.0, 1.5]);
  rock(254, 13.5, channelZ(254) - 4, 3.4, [1.3, 1.0, 1.2]);
  rock(254, 13.2, channelZ(254) + 4.5, 3.4, [1.3, 1.0, 1.2]);

  // 洞厅深处瀑布后的岩壁
  for (const zOff of [-3.2, -1.4, 0.4, 2.2, 3.6]) {
    for (const y of [1.8, 4.6, 7.4, 10.0]) {
      rock(cx + 14.7 + rng.range(-0.5, 0.5), y, cz + zOff + rng.range(-0.5, 0.5), 2.5, [1.1, 1.25, 1.15]);
    }
  }

  // 钟乳石：隧道与洞厅顶部垂下
  for (let x = 258; x <= 336; x += 4.6) {
    const zc = channelZ(x);
    const zOff = rng.range(-4.2, 4.2);
    const topY = 1.0 + Math.sqrt(Math.max(0, 1 - (zOff / 9.2) ** 2)) * 9.2;
    const h = rng.range(1.6, 3.4);
    b.cone(rng.range(0.35, 0.85), h, '#6b665d', x + rng.range(-1, 1), topY - h / 2 + 0.3, zc + zOff, Math.PI, 0, 6);
  }
  for (let i = 0; i < 26; i++) {
    const rr = rng.range(2.5, 14.5);
    const az = rng.range(0, Math.PI * 2);
    const x = cx + Math.cos(az) * rr;
    const z = cz + Math.sin(az) * rr;
    const ceil = 1.5 + Math.sqrt(Math.max(0, 1 - (rr / 19) ** 2)) * 16.5;
    const h = rng.range(1.4, 3.8);
    b.cone(rng.range(0.35, 0.9), h, '#6b665d', x, ceil - h / 2 + 0.5, z, Math.PI, 0, 6);
  }

  // 石笋：洞厅与隧道边缘的水面石柱
  for (let i = 0; i < 22; i++) {
    const az = (i / 22) * Math.PI * 2 + rng.range(-0.1, 0.1);
    const rr = rng.range(13.6, 17.0);
    const x = cx + Math.cos(az) * rr;
    const z = cz + Math.sin(az) * rr;
    if (x < cx - 12 && Math.abs(z - cz) < 5) continue;
    const h = rng.range(2.2, 5.6);
    b.cone(rng.range(0.5, 1.1), h, rng.chance(0.5) ? '#6f6a60' : '#5e5a53', x, h / 2 - 0.4, z, 0, 0, 6);
  }
  for (let x = 266; x <= 334; x += 8.5) {
    for (const side of [-1, 1]) {
      const z = channelZ(x) + side * rng.range(7.0, 8.2);
      const h = rng.range(1.6, 3.2);
      b.cone(rng.range(0.4, 0.8), h, '#67635b', x + rng.range(-1, 1), h / 2 - 0.3, z, 0, 0, 6);
    }
  }

  const geo = b.toGeometry();
  if (!geo) throw new Error('cave rock shell failed');
  return geo;
}

function addCrystalCluster(
  batches: Record<CrystalKind, GeoBatch>,
  kind: CrystalKind,
  x: number,
  y: number,
  z: number,
  scale: number,
  rng: Rng,
): void {
  const b = batches[kind];
  const n = rng.int(3, 5);
  for (let i = 0; i < n; i++) {
    const h = rng.range(0.8, 2.0) * scale;
    const r = rng.range(0.2, 0.4) * scale;
    const ox = rng.range(-0.55, 0.55) * scale;
    const oz = rng.range(-0.55, 0.55) * scale;
    const tiltX = rng.range(-0.45, 0.45);
    const tiltZ = rng.range(-0.45, 0.45);
    b.add(new THREE.OctahedronGeometry(1, 0), '#ffffff', {
      pos: [x + ox, y + h * 0.5, z + oz],
      scale: [r, h * 0.58, r],
      rot: [tiltX, rng.range(0, 6.28), tiltZ],
    });
  }
}

function makeCrystalGeometry(): Record<CrystalKind, THREE.BufferGeometry> {
  const batches: Record<CrystalKind, GeoBatch> = {
    cyan: new GeoBatch(),
    violet: new GeoBatch(),
    amber: new GeoBatch(),
  };
  const rng = new Rng(20261228);
  const cx = CAVE.center.x;
  const cz = CAVE.center.z;
  // 隧道两侧石壁
  for (let x = 262; x <= 334; x += 8) {
    for (const side of [-1, 1]) {
      const kind = CRYSTAL_KINDS[rng.int(0, 2)]!;
      addCrystalCluster(batches, kind, x + rng.range(-1.5, 1.5), rng.range(1.0, 3.6), channelZ(x) + side * rng.range(7.6, 8.6), rng.range(0.8, 1.35), rng);
    }
  }
  // 洞厅四壁
  for (let i = 0; i < 16; i++) {
    const az = (i / 16) * Math.PI * 2 + rng.range(-0.12, 0.12);
    const rr = rng.range(15.2, 17.4);
    const x = cx + Math.cos(az) * rr;
    const z = cz + Math.sin(az) * rr;
    if (x < cx - 12 && Math.abs(z - cz) < 6) continue;
    const kind = CRYSTAL_KINDS[i % 3]!;
    addCrystalCluster(batches, kind, x, rng.range(0.8, 5.5), z, rng.range(1.1, 2.1), rng);
  }
  // 洞厅顶部的发光晶簇
  for (let i = 0; i < 7; i++) {
    const az = rng.range(0, Math.PI * 2);
    const rr = rng.range(4, 12);
    const x = cx + Math.cos(az) * rr;
    const z = cz + Math.sin(az) * rr;
    const ceil = 1.5 + Math.sqrt(Math.max(0, 1 - (rr / 19) ** 2)) * 16.5;
    const kind = CRYSTAL_KINDS[i % 3]!;
    addCrystalCluster(batches, kind, x, ceil - 3.2, z, 1.1, rng);
  }
  const out = {} as Record<CrystalKind, THREE.BufferGeometry>;
  for (const kind of CRYSTAL_KINDS) {
    const geo = batches[kind].toGeometry();
    if (!geo) throw new Error(`crystal geometry failed: ${kind}`);
    out[kind] = geo;
  }
  return out;
}

function makePierGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  const { x, z, hx, hz, top } = CAVE.pier;
  // 桥面木板（沿 x 方向逐条铺设）
  const planks = Math.round((hz * 2) / 0.62);
  for (let i = 0; i < planks; i++) {
    const pz = z - hz + (i + 0.5) * ((hz * 2) / planks);
    b.box(hx * 2, 0.22, (hz * 2) / planks - 0.05, i % 2 === 0 ? '#b08a5c' : '#a47e52', x, top - 0.11, pz);
  }
  // 木桩
  for (let px = x - hx + 0.4; px <= x + hx - 0.2; px += 3.9) {
    for (const pz of [z - hz + 0.3, z + hz - 0.3]) {
      b.cyl(0.17, 0.2, 4.2, '#6f5035', px, top - 2.1, pz, 0, 0, 0, 7);
      b.cyl(0.21, 0.21, 0.12, '#8a6a46', px, top + 0.06, pz, 0, 0, 0, 7);
    }
  }
  // 北侧与东侧栏杆（南侧留给游船）
  const railY = top + 0.95;
  for (let px = x - hx + 0.4; px <= x + hx - 0.2; px += 3.2) {
    b.box(0.1, 1.0, 0.1, '#7b5b3c', px, top + 0.5, z - hz + 0.15);
  }
  addBeam(b, [x - hx + 0.3, railY, z - hz + 0.15], [x + hx - 0.2, railY, z - hz + 0.15], 0.09, '#d8ab4e');
  addBeam(b, [x - hx + 0.3, top + 0.55, z - hz + 0.15], [x + hx - 0.2, top + 0.55, z - hz + 0.15], 0.07, '#8a6a46');
  for (const pz of [z - hz + 0.15, z - 1.4, z + 0.4]) {
    b.box(0.1, 1.0, 0.1, '#7b5b3c', x + hx - 0.2, top + 0.5, pz);
  }
  addBeam(b, [x + hx - 0.2, railY, z - hz + 0.15], [x + hx - 0.2, railY, z + 0.4], 0.09, '#d8ab4e');
  // 灯柱
  for (const [lx, lz] of [
    [x + hx - 0.4, z - hz + 0.35],
    [x - hx + 0.4, z - hz + 0.35],
  ] as Array<[number, number]>) {
    b.cyl(0.24, 0.3, 0.24, '#9a9384', lx, top + 0.12, lz, 0, 0, 0, 8);
    b.box(0.12, 3.3, 0.12, '#4f8b83', lx, top + 1.65, lz);
    b.box(0.3, 0.36, 0.3, '#f0c66b', lx, top + 3.35, lz);
    b.box(0.4, 0.07, 0.4, '#3f6f69', lx, top + 3.57, lz);
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('cave pier geometry failed');
  return geo;
}

function makeBoatGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  const wood = '#9c6a44';
  const dark = '#7a5236';
  const gold = '#d8ab4e';
  b.box(1.5, 0.25, 3.4, dark, 0, 0.3, 0);
  b.box(1.2, 0.12, 2.9, '#b38a5c', 0, 0.5, -0.1);
  for (const sx of [-1, 1]) {
    b.box(0.14, 0.56, 3.2, wood, sx * 0.76, 0.72, 0);
    b.box(0.18, 0.1, 3.3, gold, sx * 0.78, 1.0, 0);
  }
  b.box(1.5, 0.55, 0.14, wood, 0, 0.72, -1.68);
  b.box(1.56, 0.1, 0.18, gold, 0, 1.0, -1.68);
  // 船头
  b.cone(0.78, 1.5, wood, 0, 0.68, 2.1, Math.PI / 2, 0, 8);
  b.box(0.12, 0.1, 1.2, gold, 0, 1.0, 2.15);
  // 长椅
  b.box(1.25, 0.1, 0.36, '#c9a26e', 0, 0.82, -0.45);
  b.box(1.25, 0.1, 0.36, '#c9a26e', 0, 0.82, 0.55);
  b.box(1.25, 0.4, 0.08, '#b38a5c', 0, 1.02, -0.66);
  // 船头灯杆
  b.box(0.07, 1.55, 0.07, '#5b4633', 0, 1.65, 1.5);
  b.box(0.28, 0.34, 0.28, '#f0c66b', 0, 2.5, 1.5);
  b.box(0.36, 0.07, 0.36, '#3f6f69', 0, 2.7, 1.5);
  b.box(0.36, 0.07, 0.36, '#3f6f69', 0, 2.31, 1.5);
  // 船桨
  b.box(0.06, 0.06, 2.4, '#c9a26e', 0.55, 0.95, -0.2, 0, 0, 0.25);
  b.box(0.06, 0.06, 2.4, '#c9a26e', -0.55, 0.95, -0.2, 0, 0, -0.25);
  const geo = b.toGeometry();
  if (!geo) throw new Error('cave boat geometry failed');
  return geo;
}

export class CaveBoatTour {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];

  private readonly boat: THREE.Group;
  private readonly boatLight: THREE.PointLight;
  private readonly boatGlowMat: THREE.SpriteMaterial;
  private readonly lampGlowMat: THREE.SpriteMaterial;
  private readonly crystalGlowMats: Record<CrystalKind, THREE.SpriteMaterial>;
  private readonly caveLights: THREE.PointLight[] = [];
  private readonly waterfallTex: THREE.Texture;

  private touring = false;
  private tourT = 0;
  private pose: RidePose = sampleBoat(0);
  private events: CaveEvent[] = [];
  private entered = false;
  private crystalSeen = false;
  private waterfallSeen = false;

  constructor(opts: { glowTex: THREE.Texture }) {
    this.group.name = 'crystal-cave';
    const rng = new Rng(20261229);

    /* ------------------------------ 岩体与洞厅 ------------------------------ */
    const shell = new THREE.Mesh(makeRockShell(), toonVertexMaterial);
    shell.castShadow = true;
    shell.receiveShadow = true;
    this.group.add(shell);

    // 深色内穹顶：封住岩块之间的缝隙，同时给西侧隧道留出开口
    const cx = CAVE.center.x;
    const cz = CAVE.center.z;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(19.4, 28, 10, 0.5, Math.PI * 2 - 1.0, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#1b2226', side: THREE.BackSide, fog: false }),
    );
    dome.position.set(cx, 0.5, cz);
    dome.scale.y = 0.86;
    dome.name = 'cave-dome';
    this.group.add(dome);

    const crystals = makeCrystalGeometry();
    for (const kind of CRYSTAL_KINDS) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(CRYSTAL_COLORS[kind]), toneMapped: false });
      const mesh = new THREE.Mesh(crystals[kind], mat);
      mesh.name = `crystals-${kind}`;
      this.group.add(mesh);
    }

    /* ------------------------------ 晶石光晕 ------------------------------ */
    this.crystalGlowMats = {
      cyan: new THREE.SpriteMaterial({
        map: opts.glowTex,
        color: 0x7fe9ff,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      violet: new THREE.SpriteMaterial({
        map: opts.glowTex,
        color: 0xb07cff,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      amber: new THREE.SpriteMaterial({
        map: opts.glowTex,
        color: 0xffb44f,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    };
    const glowSpots: Array<[CrystalKind, number, number, number, number]> = [
      ['cyan', cx - 8, 3.2, cz - 9, 5.5],
      ['violet', cx + 6, 4.4, cz + 10, 6],
      ['amber', cx + 9, 2.4, cz - 8, 4.5],
      ['cyan', 286, 3.0, channelZ(286) + 7.6, 4],
      ['violet', 312, 3.2, channelZ(312) - 7.6, 4],
      ['amber', 272, 2.6, channelZ(272) - 7.4, 3.6],
    ];
    for (const [kind, x, y, z, s] of glowSpots) {
      const sp = new THREE.Sprite(this.crystalGlowMats[kind]);
      sp.position.set(x, y, z);
      sp.scale.setScalar(s);
      this.group.add(sp);
    }

    /* ------------------------------ 洞内灯光 ------------------------------ */
    const lightSpecs: Array<[number, number, number, number, number, number]> = [
      [cx - 5, 5.2, cz - 3, 0x7fe9ff, 34, 30],
      [cx + 7, 5.0, cz + 5, 0xc59bff, 28, 28],
      [302, 4.6, channelZ(302), 0x8fd8e8, 22, 24],
      [274, 4.2, channelZ(274), 0xffc46b, 16, 20],
    ];
    for (const [x, y, z, color, intensity, distance] of lightSpecs) {
      const light = new THREE.PointLight(color, intensity, distance, 2);
      light.position.set(x, y, z);
      this.group.add(light);
      this.caveLights.push(light);
    }

    /* ------------------------------ 洞内瀑布 ------------------------------ */
    this.waterfallTex = makeCanvasTexture(64, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(120,200,224,0.18)');
      g.addColorStop(0.5, 'rgba(150,220,240,0.6)');
      g.addColorStop(1, 'rgba(200,240,250,0.8)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 22; i++) {
        ctx.strokeStyle = `rgba(235,250,255,${rng.range(0.2, 0.6)})`;
        ctx.lineWidth = rng.range(1, 3);
        const x = rng.range(0, w);
        const y = rng.range(0, h);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + rng.range(-3, 3), y + rng.range(20, 70));
        ctx.stroke();
      }
    });
    this.waterfallTex.wrapS = THREE.RepeatWrapping;
    this.waterfallTex.wrapT = THREE.RepeatWrapping;
    const waterfallMat = new THREE.MeshBasicMaterial({
      map: this.waterfallTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 8.4), waterfallMat);
    waterfall.position.set(cx + 12.6, 4.8, cz);
    waterfall.rotation.y = -Math.PI / 2;
    this.group.add(waterfall);
    const fallGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: opts.glowTex,
        color: 0x9fe8ff,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    fallGlow.position.set(cx + 11.6, 5.0, cz);
    fallGlow.scale.setScalar(8);
    this.group.add(fallGlow);

    /* ------------------------------ 游船码头 ------------------------------ */
    const pier = new THREE.Mesh(makePierGeometry(), toonVertexMaterial);
    pier.castShadow = true;
    pier.receiveShadow = true;
    this.group.add(pier);
    this.lampGlowMat = new THREE.SpriteMaterial({
      map: opts.glowTex,
      color: 0xffc56b,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    for (const [lx, lz] of [
      [CAVE.pier.x + CAVE.pier.hx - 0.4, CAVE.pier.z - CAVE.pier.hz + 0.35],
      [CAVE.pier.x - CAVE.pier.hx + 0.4, CAVE.pier.z - CAVE.pier.hz + 0.35],
    ] as Array<[number, number]>) {
      const sp = new THREE.Sprite(this.lampGlowMat);
      sp.position.set(lx, CAVE.pier.top + 3.35, lz);
      sp.scale.setScalar(3.2);
      this.group.add(sp);
      this.colliders.push({ x: lx, z: lz, r: 0.28 });
    }
    const pierSign = makeSignMesh('溶洞码头', 2.6, 0.85, {
      sub: 'CRYSTAL CAVE PIER',
      bg: '#f6ecd4',
      fg: '#2c5a66',
      border: '#3f7d6a',
      fontSize: 84,
    });
    pierSign.position.set(CAVE.pier.x + CAVE.pier.hx - 0.1, CAVE.pier.top + 2.2, CAVE.pier.z - 1.6);
    pierSign.rotation.y = Math.PI / 2;
    this.group.add(pierSign);

    // 洞口招牌
    const caveSign = makeSignMesh('萤晶溶洞', 4.4, 1.25, {
      sub: 'FIREFLY CRYSTAL CAVE',
      bg: '#1f2c35',
      fg: '#c8f6ff',
      border: '#5fd0e0',
      fontSize: 92,
    });
    caveSign.position.set(CAVE.mouth.x - 3.4, 8.9, CAVE.mouth.z);
    caveSign.rotation.y = -Math.PI / 2;
    this.group.add(caveSign);

    // 洞口与洞厅碰撞体（船在乘坐状态不参与碰撞，镜头也会跳过）
    this.colliders.push({ x: 250.5, z: channelZ(250) - 9.6, r: 3.3 });
    this.colliders.push({ x: 250.5, z: channelZ(250) + 9.6, r: 3.3 });
    for (let k = 0; k < 16; k++) {
      const az = (k / 16) * Math.PI * 2;
      if (Math.cos(az) < -0.72 && Math.abs(Math.sin(az)) < 0.55) continue;
      this.colliders.push({
        x: cx + Math.cos(az) * 19.6,
        z: cz + Math.sin(az) * 19.6,
        r: 3.4,
      });
    }

    /* ------------------------------ 游船 ------------------------------ */
    this.boat = new THREE.Group();
    this.boat.name = 'cave-boat';
    const boatMesh = new THREE.Mesh(makeBoatGeometry(), toonVertexMaterial);
    boatMesh.castShadow = true;
    boatMesh.receiveShadow = true;
    this.boat.add(boatMesh);
    this.boatGlowMat = new THREE.SpriteMaterial({
      map: opts.glowTex,
      color: 0xffd98a,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const boatGlow = new THREE.Sprite(this.boatGlowMat);
    boatGlow.position.set(0, 2.5, 1.5);
    boatGlow.scale.setScalar(3.2);
    this.boat.add(boatGlow);
    this.boatLight = new THREE.PointLight(0xffc56b, 7, 14, 2);
    this.boatLight.position.set(0, 2.6, 1.4);
    this.boat.add(this.boatLight);
    this.group.add(this.boat);

    this.applyPose();
  }

  /* ------------------------------ 状态 ------------------------------ */

  isTouring(): boolean {
    return this.touring;
  }

  progress(): number {
    return Math.min(1, this.tourT / BOAT_TOUR_SECONDS);
  }

  consumeEvents(): CaveEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  startTour(): void {
    this.touring = true;
    this.tourT = 0;
    this.entered = false;
    this.crystalSeen = false;
    this.waterfallSeen = false;
    this.events.push('boatDepart');
  }

  cancelTour(): void {
    this.touring = false;
    this.tourT = 0;
    this.events = [];
    this.pose = sampleBoat(0);
    this.applyPose();
  }

  skipToEnd(): void {
    if (this.touring) this.tourT = BOAT_TOUR_SECONDS - 0.05;
  }

  seatPose(): RidePose {
    return { ...this.pose, yaw: this.pose.yaw, speed: this.touring ? this.pose.speed : 0 };
  }

  debugState(): Record<string, number | boolean> {
    return {
      touring: this.touring,
      progress: Math.round(this.progress() * 1000) / 1000,
      boatX: Math.round(this.pose.x * 100) / 100,
      boatZ: Math.round(this.pose.z * 100) / 100,
      boatYaw: Math.round(this.pose.yaw * 100) / 100,
    };
  }

  /* ------------------------------ 每帧更新 ------------------------------ */

  update(dt: number, elapsed: number): void {
    if (this.touring) {
      this.tourT += dt;
      const p = this.progress();
      if (!this.entered && p >= BOAT_MOUTH_PROGRESS) {
        this.entered = true;
        this.events.push('boatEnterCave');
      }
      if (!this.crystalSeen && p >= BOAT_CRYSTAL_PROGRESS) {
        this.crystalSeen = true;
        this.events.push('boatCrystal');
      }
      if (!this.waterfallSeen && p >= BOAT_WATERFALL_PROGRESS) {
        this.waterfallSeen = true;
        this.events.push('boatWaterfall');
      }
      if (p >= 1) {
        this.touring = false;
        this.tourT = 0;
        this.events.push('boatDone');
        this.pose = sampleBoat(0);
      } else {
        this.pose = sampleBoat(p);
      }
    }
    this.applyPose(elapsed);
    this.boatLight.intensity = 7 + Math.sin(elapsed * 6.2) * 1.2;
  }

  private applyPose(elapsed = 0): void {
    const bob = this.touring ? Math.sin(elapsed * 1.9) * 0.035 : Math.sin(elapsed * 1.2) * 0.02;
    this.boat.position.set(this.pose.x, this.pose.y + bob, this.pose.z);
    this.boat.rotation.set(Math.sin(elapsed * 1.5) * 0.018, this.pose.yaw, Math.sin(elapsed * 1.1) * 0.025);
  }

  applyEnv(env: Environment, elapsed: number): void {
    this.waterfallTex.offset.y = -elapsed * 0.45;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.6);
    this.crystalGlowMats.cyan.opacity = 0.26 + pulse * 0.14;
    this.crystalGlowMats.violet.opacity = 0.24 + (1 - pulse) * 0.12;
    this.crystalGlowMats.amber.opacity = 0.22 + pulse * 0.1;
    const night = Math.min(1, Math.max(0, env.night));
    this.lampGlowMat.opacity = 0.45 + night * 0.3;
    this.caveLights[0]!.intensity = 30 + pulse * 6;
    this.caveLights[1]!.intensity = 25 + (1 - pulse) * 5;
    this.caveLights[2]!.intensity = 20 + pulse * 4;
    this.caveLights[3]!.intensity = 15 + (1 - pulse) * 3;
    this.boatGlowMat.opacity = 0.45 + night * 0.15;
  }
}
