import * as THREE from 'three';
import { PATHS } from '../core/world/blueprint';
import type { Heightfield } from '../core/world/heightfield';
import { getToonGradient } from './materials';
import { sampleSpline } from './terrain';

const EDGE = new THREE.Color('#b39361');
const RUT = new THREE.Color('#c7a46c');
const CENTER = new THREE.Color('#d7b67e');
const EDGE_GREEN = new THREE.Color('#93a35a');

/** 一条贴合地形的土路带：5 列顶点（草缘-车辙-路心-车辙-草缘）。 */
export function buildPaths(hf: Heightfield): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const col = new THREE.Color();
  let baseVertex = 0;

  for (const path of PATHS) {
    const pts = sampleSpline(path.points, 12);
    const cols = 5;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const prev = pts[Math.max(0, i - 1)]!;
      const next = pts[Math.min(pts.length - 1, i + 1)]!;
      let tx = next[0] - prev[0];
      let tz = next[1] - prev[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const nx = -tz;
      const nz = tx;
      const t = i / (pts.length - 1);
      // 平滑路宽：两端略收窄，中段轻微呼吸
      const taper = Math.min(1, Math.min(t, 1 - t) * 14 + 0.45);
      const wobble = 1 + 0.09 * Math.sin(t * 37 + path.id.length);
      const halfW = (path.width * 0.5) * taper * wobble;
      const offsets = [-halfW, -halfW * 0.52, 0, halfW * 0.52, halfW];
      for (let c = 0; c < cols; c++) {
        const off = offsets[c]!;
        const x = p[0] + nx * off;
        const z = p[1] + nz * off;
        const edgeBlend = c === 0 || c === cols - 1;
        const y = hf.getHeight(x, z) + (edgeBlend ? 0.2 : 0.25) + 0.025 * Math.sin((x + z) * 0.35);
        positions.push(x, y, z);
        if (c === 0 || c === 4) col.copy(EDGE_GREEN).lerp(EDGE, 0.55 + 0.25 * Math.sin(i * 0.31));
        else if (c === 2) col.copy(CENTER).lerp(RUT, 0.35 + 0.3 * Math.sin(i * 0.53));
        else col.copy(RUT).lerp(EDGE, 0.25 + 0.25 * Math.cos(i * 0.27 + c));
        col.offsetHSL(0, 0, 0.025 * Math.sin(i * 0.41 + c * 1.7));
        colors.push(col.r, col.g, col.b);
      }
      if (i < pts.length - 1) {
        for (let c = 0; c < cols - 1; c++) {
          const a = baseVertex + i * cols + c;
          const b = a + 1;
          const d = a + cols;
          const e = d + 1;
          indices.push(a, b, d, b, e, d);
        }
      }
    }
    baseVertex += pts.length * cols;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: getToonGradient(),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'paths';
  return mesh;
}
