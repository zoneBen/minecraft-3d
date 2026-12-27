import { useEffect, useRef } from 'react';
import { getGameApi, type MapInfo } from '../../app/bridge';
import { makeRng } from '../../core/rng';
import { fbm2D, smoothstep } from '../../core/noise';
import {
  ANCHOR_BY_ID,
  DISTRICTS,
  LAKE,
  PATHS,
  RAIL_POINTS,
  getAnchor,
} from '../../core/world/blueprint';
import { analyticHeight } from '../../core/world/heightfield';
import { useUIStore } from '../store';

const KAI = '"STKaiti","KaiTi","Kaiti SC","Songti SC","SimSun",serif';

function localSpline(points: Array<[number, number]>, per = 8): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const p = (i: number): [number, number] => points[Math.max(0, Math.min(points.length - 1, i))]!;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    for (let s = 0; s < per; s++) {
      const t = s / per;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

const MAP = { x: 28, y: 22, size: 592, worldMin: -630, worldSpan: 1260 };

function w2m(wx: number, wz: number): [number, number] {
  return [MAP.x + ((wx - MAP.worldMin) / MAP.worldSpan) * MAP.size, MAP.y + ((wz - MAP.worldMin) / MAP.worldSpan) * MAP.size];
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const DISTRICT_MARKS: Array<{ id: string; char: string; color: string; label: string; lx?: number; ly?: number }> = [
  { id: 'post', char: '邮', color: '#b8452f', label: '风禾邮局', ly: -17 },
  { id: 'workshop', char: '械', color: '#3e567f', label: '机修间' },
  { id: 'tinshop', char: '铺', color: '#a6782c', label: '铁皮铺' },
  { id: 'station', char: '站', color: '#3e567f', label: '湖畔站' },
  { id: 'school', char: '学', color: '#3f7d6a', label: '汽笛学堂' },
  { id: 'windmill', char: '车', color: '#a6782c', label: '风车坡', ly: -19 },
  { id: 'ridge', char: '岭', color: '#3f7d6a', label: '松风岭' },
  { id: 'park', char: '乐', color: '#b8452f', label: '云轮乐园', ly: -20 },
  { id: 'cave', char: '洞', color: '#2f7f8f', label: '萤晶溶洞', ly: -20 },
];

function paintMap(ctx: CanvasRenderingContext2D, info: MapInfo, stampCount: number, rankTitle: string): void {
  const W = 900;
  const H = 640;
  // 纸张底
  ctx.fillStyle = '#f2e9d3';
  ctx.fillRect(0, 0, W, H);
  const grain = makeRng(2468, 'map-grain');
  for (let i = 0; i < 900; i++) {
    const x = grain.range(0, W);
    const y = grain.range(0, H);
    ctx.fillStyle = grain.chance(0.5) ? 'rgba(120,95,60,0.05)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, grain.range(0.6, 2.4), grain.range(0.6, 2.4));
  }
  // 两处茶渍
  for (const [cx, cy, r] of [
    [120, 590, 70],
    [610, 64, 48],
  ] as Array<[number, number, number]>) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
    g.addColorStop(0, 'rgba(150,110,60,0)');
    g.addColorStop(0.85, 'rgba(150,110,60,0.05)');
    g.addColorStop(1, 'rgba(150,110,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 地图区域外框（手绘双线）
  ctx.save();
  roundedRect(ctx, MAP.x - 8, MAP.y - 8, MAP.size + 16, MAP.size + 16, 14);
  ctx.fillStyle = '#ece2c8';
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,45,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  roundedRect(ctx, MAP.x - 3, MAP.y - 3, MAP.size + 6, MAP.size + 6, 10);
  ctx.strokeStyle = 'rgba(90,70,45,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // 地形水彩晕染
  ctx.save();
  roundedRect(ctx, MAP.x, MAP.y, MAP.size, MAP.size, 8);
  ctx.clip();
  ctx.fillStyle = '#efead8';
  ctx.fillRect(MAP.x, MAP.y, MAP.size, MAP.size);
  const N = 50;
  const cell = MAP.size / N;
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const wx = MAP.worldMin + ((ix + 0.5) / N) * MAP.worldSpan;
      const wz = MAP.worldMin + ((iz + 0.5) / N) * MAP.worldSpan;
      const h = analyticHeight(wx, wz);
      const [px, py] = w2m(wx, wz);
      const n = fbm2D(wx * 0.008 + 3, wz * 0.008 - 5, 2, 41);
      let col: string;
      if (h < 0.15) col = '#93c6d4';
      else if (h < 2.2) col = '#e4d4a8';
      else if (h > 98) col = n > 0.48 ? '#c8c6b4' : '#b9c4a2';
      else if (h > 72) col = '#c3cc98';
      else if (h > 48) col = '#b4cd8c';
      else col = n > 0.55 ? '#b7d08f' : '#c6da9d';
      // 风车坡花田
      if (Math.hypot(wx - 340, wz - 70) < 95) col = n > 0.5 ? '#d6cb8a' : '#cfc58c';
      const r = cell * (0.78 + (n - 0.5) * 0.3);
      ctx.globalAlpha = h < 0.15 ? 0.42 : 0.46;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 坡面等高笔触（浅棕细线）
  ctx.strokeStyle = 'rgba(120,100,70,0.16)';
  ctx.lineWidth = 1;
  for (const band of [45, 75, 105]) {
    ctx.beginPath();
    let started = false;
    for (let iz = 0; iz <= 48; iz++) {
      for (let ix = 0; ix <= 48; ix++) {
        const wx = MAP.worldMin + (ix / 48) * MAP.worldSpan;
        const wz = MAP.worldMin + (iz / 48) * MAP.worldSpan;
        const h = analyticHeight(wx, wz);
        if (Math.abs(h - band) < 2.2) {
          const [px, py] = w2m(wx, wz);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else ctx.lineTo(px, py);
        } else started = false;
      }
    }
    ctx.stroke();
  }

  // 松林小树
  const tr = makeRng(88, 'map-trees');
  for (let i = 0; i < 240; i++) {
    const wx = tr.range(-600, 600);
    const wz = tr.range(-600, 600);
    const h = analyticHeight(wx, wz);
    if (h < 5 || h > 140) continue;
    const ridge = Math.hypot(wx + 32, wz + 310);
    const north = smoothstep(-140, -360, wz);
    const chance = 0.1 + north * 0.5 + (1 - smoothstep(60, 190, ridge)) * 0.6;
    if (!tr.chance(chance)) continue;
    const [px, py] = w2m(wx, wz);
    const pine = tr.chance(0.65);
    ctx.fillStyle = pine ? 'rgba(64,118,92,0.5)' : 'rgba(100,150,80,0.45)';
    if (pine) {
      ctx.beginPath();
      ctx.moveTo(px, py - 4.6);
      ctx.lineTo(px + 3.2, py + 2.6);
      ctx.lineTo(px - 3.2, py + 2.6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(px, py, tr.range(2.2, 3.8), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 镜湖
  ctx.save();
  ctx.beginPath();
  const lx = w2m(LAKE.cx, LAKE.cz - LAKE.rz)[1];
  const lxR = w2m(LAKE.cx, LAKE.cz + LAKE.rz)[1];
  const rxPx = (LAKE.rx / MAP.worldSpan) * MAP.size;
  const rzPx = (LAKE.rz / MAP.worldSpan) * MAP.size;
  const cxP = w2m(LAKE.cx, LAKE.cz)[0];
  const cyP = (lx + lxR) / 2;
  ctx.ellipse(cxP, cyP, rxPx * 0.76, rzPx * 0.76, -0.04, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(130,188,204,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,125,145,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(cxP - 42 + i * 22, cyP - 10 + (i % 3) * 9, 18, 4, -0.1, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(38,82,104,0.8)';
  ctx.font = `700 20px ${KAI}`;
  ctx.textAlign = 'center';
  ctx.fillText('镜  湖', cxP - 34, cyP + 28);
  ctx.restore();

  // 铁路与栈桥
  const railPts = localSpline(RAIL_POINTS, 8).map(([x, z]) => w2m(x, z));
  const strokePolyline = (pts: Array<[number, number]>): void => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,248,230,0.75)';
  ctx.lineWidth = 5.5;
  strokePolyline(railPts);
  ctx.strokeStyle = '#5e5044';
  ctx.lineWidth = 2.4;
  strokePolyline(railPts);
  ctx.strokeStyle = '#5e5044';
  ctx.lineWidth = 1.6;
  for (let i = 2; i < railPts.length; i += 2) {
    const [x, y] = railPts[i]!;
    ctx.beginPath();
    ctx.arc(x, y, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = '#5e5044';
    ctx.fill();
  }
  // 栈桥标注（湖面上方）
  const bridge = w2m(110, 283);
  ctx.font = `600 11px ${KAI}`;
  ctx.fillStyle = 'rgba(70,60,48,0.85)';
  ctx.textAlign = 'left';
  ctx.fillText('铁路栈桥 · 镜湖慢车 →', bridge[0] + 6, bridge[1] - 8);

  // 乡间小路
  for (const path of PATHS) {
    const pts = localSpline(path.points, 6).map(([x, z]) => w2m(x, z));
    ctx.strokeStyle = 'rgba(255,248,232,0.65)';
    ctx.lineWidth = path.width * 1.25 + 2.2;
    strokePolyline(pts);
    ctx.strokeStyle = 'rgba(160,118,68,0.85)';
    ctx.lineWidth = path.width * 1.05;
    strokePolyline(pts);
    ctx.strokeStyle = 'rgba(255,244,220,0.55)';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([4, 5]);
    strokePolyline(pts);
    ctx.setLineDash([]);
  }

  // 空投亮圈
  for (const id of ['ring_field', 'ring_terrace', 'ring_lawn']) {
    const a = ANCHOR_BY_ID[id]!;
    const [px, py] = w2m(a.x, a.z);
    const r = ((a.radius ?? 6.5) / MAP.worldSpan) * MAP.size * 2.2 + 5;
    ctx.strokeStyle = '#d9a43c';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(px, py, r + 4, r, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const ringLabel = (id: string, text: string, dx: number, dy: number): void => {
    const a = getAnchor(id);
    const [px, py] = w2m(a.x, a.z);
    ctx.font = `600 11px ${KAI}`;
    ctx.fillStyle = 'rgba(90,70,40,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(text, px + dx, py + dy);
  };
  ringLabel('ring_field', '大草场 · 亮圈', 34, 22);
  ringLabel('ring_terrace', '风车花田', -36, 22);
  ringLabel('ring_lawn', '湖畔草坪', 30, 18);

  // 片区图章
  for (const dm of DISTRICT_MARKS) {
    const d = DISTRICTS.find((x) => x.id === dm.id)!;
    const [px, py] = w2m(d.x, d.z);
    const bx = px + (dm.lx ?? 0);
    const by = py + (dm.ly ?? 0);
    ctx.fillStyle = 'rgba(255,250,236,0.92)';
    ctx.strokeStyle = dm.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(bx, by, 8.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = dm.color;
    ctx.font = `700 14px ${KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dm.char, bx, by + 1.2);
    // 标签
    ctx.font = `600 12px ${KAI}`;
    const w = ctx.measureText(dm.label).width + 12;
    const ly = by + 20;
    ctx.fillStyle = 'rgba(248,241,220,0.9)';
    roundedRect(ctx, bx - w / 2, ly - 9, w, 17, 6);
    ctx.fill();
    ctx.fillStyle = '#3b3228';
    ctx.textBaseline = 'middle';
    ctx.fillText(dm.label, bx, ly + 0.5);
    ctx.strokeStyle = 'rgba(80,62,40,0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.textBaseline = 'alphabetic';

  // 代步车：青绿圆章「单」= 自行车，朱红方章「卡」= 卡丁车
  for (const v of info.vehicles ?? []) {
    const [vx, vy] = w2m(v.x, v.z);
    ctx.save();
    if (v.kind === 'kart') {
      ctx.fillStyle = '#b8452f';
      ctx.strokeStyle = '#fbf4df';
      ctx.lineWidth = 1.4;
      roundedRect(ctx, vx - 7.5, vy - 7.5, 15, 15, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff8ea';
      ctx.font = `700 9.5px ${KAI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('卡', vx, vy + 0.6);
    } else {
      ctx.beginPath();
      ctx.arc(vx, vy, 6.8, 0, Math.PI * 2);
      ctx.fillStyle = '#3f7d6a';
      ctx.fill();
      ctx.strokeStyle = '#fbf4df';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#fff8ea';
      ctx.font = `700 9px ${KAI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('单', vx, vy + 0.6);
    }
    ctx.restore();
  }
  ctx.textBaseline = 'alphabetic';

  // 追踪目标与玩家
  const [ppx, ppy] = w2m(info.playerX, info.playerZ);
  if (info.trackedAnchorId && ANCHOR_BY_ID[info.trackedAnchorId]) {
    const a = ANCHOR_BY_ID[info.trackedAnchorId]!;
    const [tx, ty] = w2m(a.x, a.z);
    ctx.strokeStyle = 'rgba(184,69,47,0.8)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    const mx = (ppx + tx) / 2 + (ty - ppy) * 0.12;
    const my = (ppy + ty) / 2 - (tx - ppx) * 0.12;
    ctx.moveTo(ppx, ppy);
    ctx.quadraticCurveTo(mx, my, tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    // 红圈
    ctx.strokeStyle = 'rgba(184,69,47,0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(tx, ty, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(184,69,47,0.14)';
    ctx.fill();
    // 小旗
    ctx.fillStyle = '#b8452f';
    ctx.beginPath();
    ctx.moveTo(tx, ty - 14);
    ctx.lineTo(tx, ty - 30);
    ctx.lineTo(tx + 16, ty - 25);
    ctx.lineTo(tx, ty - 20);
    ctx.closePath();
    ctx.fill();
    ctx.font = `700 11px ${KAI}`;
    ctx.fillStyle = '#fbf4df';
    const name = a.name;
    const tw = ctx.measureText(name).width + 12;
    ctx.fillStyle = '#b8452f';
    roundedRect(ctx, tx + 18, ty - 22, tw, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#fff8ea';
    ctx.textAlign = 'left';
    ctx.fillText(name, tx + 24, ty - 9);
  }
  // 玩家箭头
  ctx.save();
  ctx.translate(ppx, ppy);
  ctx.fillStyle = 'rgba(255,250,236,0.85)';
  ctx.beginPath();
  ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(184,69,47,0.5)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([3, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(Math.PI - info.playerYaw);
  ctx.fillStyle = '#b8452f';
  ctx.strokeStyle = '#fff8ea';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(8.5, 9);
  ctx.lineTo(0, 4.5);
  ctx.lineTo(-8.5, 9);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
  ctx.font = `700 11px ${KAI}`;
  ctx.fillStyle = '#7c3627';
  ctx.textAlign = 'center';
  ctx.fillText('你在这里', ppx, ppy + 27);
  ctx.restore();

  // 比例尺
  const [sx, sy] = w2m(-590, 575);
  ctx.strokeStyle = '#3b3228';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + (200 / MAP.worldSpan) * MAP.size, sy);
  ctx.moveTo(sx, sy - 4);
  ctx.lineTo(sx, sy + 4);
  ctx.moveTo(sx + (200 / MAP.worldSpan) * MAP.size, sy - 4);
  ctx.lineTo(sx + (200 / MAP.worldSpan) * MAP.size, sy + 4);
  ctx.stroke();
  ctx.font = `600 10px ${KAI}`;
  ctx.fillStyle = 'rgba(59,50,40,0.85)';
  ctx.textAlign = 'left';
  ctx.fillText('约 200 米', sx + 4, sy - 8);

  /* ---------- 右栏：标题、指南针、图例 ---------- */
  const rx = 652;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8c7a60';
  ctx.font = `600 11px ${KAI}`;
  ctx.fillText('风 禾 邮 局 · 邮 差 手 账', rx, 48);
  ctx.fillStyle = '#3b3228';
  ctx.font = `700 40px ${KAI}`;
  ctx.fillText('青岚谷', rx - 2, 94);
  ctx.fillStyle = '#6b5b47';
  ctx.font = `600 14px ${KAI}`;
  ctx.fillText('手绘邮差地图', rx + 2, 118);
  ctx.strokeStyle = 'rgba(90,70,45,0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rx, 132);
  ctx.lineTo(rx + 216, 132);
  ctx.stroke();

  // 指南针
  const cxp = rx + 184;
  const cyp = 66;
  ctx.strokeStyle = 'rgba(90,70,45,0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cxp, cyp, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cxp, cyp, 21, 0, Math.PI * 2);
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = '#b8452f';
  ctx.beginPath();
  ctx.moveTo(cxp, cyp - 22);
  ctx.lineTo(cxp + 5.5, cyp + 2);
  ctx.lineTo(cxp, cyp - 2);
  ctx.lineTo(cxp - 5.5, cyp + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(90,70,45,0.55)';
  ctx.beginPath();
  ctx.moveTo(cxp, cyp + 21);
  ctx.lineTo(cxp + 4.5, cyp + 3);
  ctx.lineTo(cxp - 4.5, cyp + 3);
  ctx.closePath();
  ctx.fill();
  ctx.font = `700 11px ${KAI}`;
  ctx.fillStyle = '#3b3228';
  ctx.textAlign = 'center';
  ctx.fillText('北', cxp, cyp - 31);

  // 今日信息
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f7eeda';
  roundedRect(ctx, rx, 148, 214, 60, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,45,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#3b3228';
  ctx.font = `700 15px ${KAI}`;
  ctx.fillText(`第 ${info.day} 天 · ${rankTitle}`, rx + 12, 172);
  ctx.fillStyle = '#6b5b47';
  ctx.font = `600 12px ${KAI}`;
  ctx.fillText(`邮戳集 ${stampCount} 枚 · 跟着旗帜走`, rx + 12, 194);

  // 图例
  ctx.fillStyle = '#3b3228';
  ctx.font = `700 16px ${KAI}`;
  ctx.fillText('图例', rx, 242);
  const legend: Array<[string, string]> = [
    ['player', '你在这里（红箭头）'],
    ['quest', '今日追踪的邮递单'],
    ['place', '片区邮局 / 地标'],
    ['rail', '铁路与湖上栈桥'],
    ['path', '乡间小路'],
    ['ring', '空投粉笔亮圈'],
    ['bike', '自行车（青绿「单」章）'],
    ['kart', '卡丁车（朱红「卡」章）'],
  ];
  legend.forEach(([kind, label], i) => {
    const ly = 260 + i * 25;
    const lx = rx + 12;
    if (kind === 'player') {
      ctx.fillStyle = '#b8452f';
      ctx.beginPath();
      ctx.moveTo(lx, ly - 7);
      ctx.lineTo(lx + 6, ly + 5);
      ctx.lineTo(lx - 6, ly + 5);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'quest') {
      ctx.strokeStyle = '#b8452f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#b8452f';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'place') {
      ctx.fillStyle = '#fbf4df';
      ctx.strokeStyle = '#7a5a3a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b8452f';
      ctx.font = `700 8px ${KAI}`;
      ctx.textAlign = 'center';
      ctx.fillText('邮', lx, ly + 3);
      ctx.textAlign = 'left';
    } else if (kind === 'rail') {
      ctx.strokeStyle = '#5e5044';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(lx - 9, ly);
      ctx.lineTo(lx + 9, ly);
      ctx.stroke();
      for (const dx of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(lx + dx, ly - 3);
        ctx.lineTo(lx + dx, ly + 3);
        ctx.stroke();
      }
    } else if (kind === 'path') {
      ctx.strokeStyle = '#a07644';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(lx - 9, ly);
      ctx.lineTo(lx + 9, ly);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (kind === 'bike') {
      ctx.fillStyle = '#3f7d6a';
      ctx.beginPath();
      ctx.arc(lx, ly, 6.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8ea';
      ctx.font = `700 8px ${KAI}`;
      ctx.textAlign = 'center';
      ctx.fillText('单', lx, ly + 3);
      ctx.textAlign = 'left';
    } else if (kind === 'kart') {
      ctx.fillStyle = '#b8452f';
      roundedRect(ctx, lx - 7, ly - 6.5, 14, 13, 3.5);
      ctx.fill();
      ctx.fillStyle = '#fff8ea';
      ctx.font = `700 8px ${KAI}`;
      ctx.textAlign = 'center';
      ctx.fillText('卡', lx, ly + 3);
      ctx.textAlign = 'left';
    } else {
      ctx.strokeStyle = '#d9a43c';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.ellipse(lx, ly, 8, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#4f4335';
    ctx.font = `600 11.5px ${KAI}`;
    ctx.fillText(label, rx + 32, ly + 4);
  });

  ctx.fillStyle = 'rgba(110,95,75,0.85)';
  ctx.font = `500 11px ${KAI}`;
  ctx.fillText('手绘示意 · 北方在上 · 间距不按严格比例', rx, 462);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(140,122,96,0.7)';
  ctx.font = `600 11px ${KAI}`;
  ctx.fillText('— 风从西北来，信往东南去 —', rx + 108, H - 34);
}

export function MapView(): React.JSX.Element | null {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hud = useUIStore((s) => s.hud);
  const api = getGameApi();
  const stampCount = hud.stampCount;
  const rankTitle = hud.rankTitle;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !api) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = 900;
    const H = 640;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const info = api.getMapInfo();
    paintMap(ctx, info, stampCount, rankTitle);
  }, [api, stampCount, rankTitle]);

  if (!api) return null;
  return (
    <div className="modal-backdrop map-backdrop" onMouseDown={() => api.closeModal()}>
      <div className="map-wrap" onMouseDown={(e) => e.stopPropagation()}>
        <div className="map-paper">
          <canvas ref={canvasRef} className="map-canvas" style={{ aspectRatio: '900 / 640' }} aria-label="青岚谷手绘地图" />
          <div className="map-foot">
            <span>M / Esc 收起地图</span>
            <span>追踪目标用红色小旗标出；没有头绪时，跟着它走就好。</span>
          </div>
        </div>
        <button type="button" className="modal-close-x" onClick={() => api.closeModal()} aria-label="关闭地图">
          ×
        </button>
      </div>
    </div>
  );
}
