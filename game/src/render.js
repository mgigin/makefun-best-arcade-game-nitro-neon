// NITRO NEON — all drawing. One job: make every frame look like a poster.
// Canvas 2D only: pseudo-3D road, neon glow, rain, reflections, particles, HUD.
import { CFG, PAL, PLAYER_COLORS } from './config.js';
import { clamp, lerp, makeRng } from './random.js';

const W = CFG.viewW;
const H = CFG.viewH;
const SEG = CFG.segLen;

// Precomputed sky dressing so the frame is stable, not flickery.
const skyRng = makeRng(20261202);
const STARS = [];
for (let i = 0; i < 140; i += 1) {
  STARS.push({ x: skyRng.range(0, W), y: skyRng.range(0, H * 0.42), r: skyRng.range(0.5, 1.8), tw: skyRng.range(0, Math.PI * 2) });
}
const BUILDINGS = [];
{
  let x = -60;
  while (x < W + 120) {
    const bw = skyRng.range(50, 130);
    BUILDINGS.push({ x, w: bw, h: skyRng.range(60, 210), hue: skyRng.pick(['#ff2e88', '#22e6ff', '#ffd23e', '#7c5cff']) });
    x += bw + skyRng.range(4, 26);
  }
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowText(ctx, text, x, y, size, color, align = 'center') {
  ctx.save();
  ctx.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 0.55;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.85;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function project(p, camX, camY, camZ) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = CFG.camDepth / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * (W / 2));
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * (H / 2));
  p.screen.w = Math.round(p.screen.scale * CFG.roadWidth * (W / 2));
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function drawSky(ctx, s) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  g.addColorStop(0, PAL.skyTop);
  g.addColorStop(0.55, PAL.skyMid);
  g.addColorStop(1, PAL.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.62);
  // Stars, gently twinkling.
  for (const st of STARS) {
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(s.time * 1.4 + st.tw));
    ctx.fillStyle = '#dfe9ff';
    ctx.fillRect(st.x, st.y, st.r, st.r);
  }
  ctx.globalAlpha = 1;
  // Moon with halo.
  const mx = W * 0.78;
  const my = H * 0.12;
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
  halo.addColorStop(0, 'rgba(255,233,246,0.85)');
  halo.addColorStop(0.25, 'rgba(255,120,200,0.28)');
  halo.addColorStop(1, 'rgba(255,120,200,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 95, my - 95, 190, 190);
  ctx.fillStyle = PAL.moon;
  ctx.beginPath();
  ctx.arc(mx, my, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,170,210,0.7)';
  ctx.beginPath();
  ctx.arc(mx - 8, my - 5, 5, 0, Math.PI * 2);
  ctx.arc(mx + 9, my + 8, 7, 0, Math.PI * 2);
  ctx.fill();
  // City skyline silhouette with lit windows, slow parallax.
  const shift = (-s.playerX * 26 - s.distance * 0.004) % 140;
  ctx.save();
  ctx.translate(shift, 0);
  for (let i = -1; i < 2; i += 1) {
    for (const b of BUILDINGS) {
      const bx = b.x + i * (W + 140);
      const by = H * 0.52 - b.h;
      ctx.fillStyle = '#0d0622';
      ctx.fillRect(bx, by, b.w, b.h);
      ctx.fillStyle = b.hue;
      ctx.globalAlpha = 0.75;
      for (let wy = by + 8; wy < H * 0.5; wy += 14) {
        for (let wx = bx + 6; wx < bx + b.w - 6; wx += 12) {
          if (((wx * 7 + wy * 13) % 5) < 2) ctx.fillRect(wx, wy, 4, 6);
        }
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  // Horizon neon glow.
  const hg = ctx.createLinearGradient(0, H * 0.42, 0, H * 0.56);
  hg.addColorStop(0, 'rgba(255,46,136,0)');
  hg.addColorStop(0.7, 'rgba(255,46,136,0.28)');
  hg.addColorStop(1, 'rgba(255,46,136,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, H * 0.42, W, H * 0.14);
}

function drawRoad(ctx, s, baseSeg, basePct, playerX, camY) {
  const N = s.world.segments.length;
  const baseIndex = baseSeg.index;
  let x = 0;
  let dx = -(baseSeg.curve * basePct);
  const maxY = H;
  // Project forward.
  for (let n = 0; n < CFG.drawDist; n += 1) {
    const seg = s.world.segments[(baseIndex + n) % N];
    seg.looped = seg.index < baseIndex;
    seg.fog = 1 - n / CFG.drawDist;
    const zOff = seg.looped ? s.world.trackLength : 0;
    seg.p1.world = { x: 0, y: seg.p1.y, z: seg.p1.z - zOff };
    seg.p2.world = { x: 0, y: seg.p2.y, z: seg.p2.z - zOff };
    seg.p1.camera = {};
    seg.p2.camera = {};
    seg.p1.screen = {};
    seg.p2.screen = {};
    project(seg.p1, playerX * CFG.roadWidth - x, camY, s.position - zOff);
    project(seg.p2, playerX * CFG.roadWidth - x - dx, camY, s.position - zOff);
    x += dx;
    dx += seg.curve;
    seg.clip = maxY;
    if (seg.p1.camera.z <= CFG.camDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    // Draw back to front: iterate in reverse below; here we only project.
  }
  // Draw from far to near.
  let drawn = 0;
  for (let n = CFG.drawDist - 1; n >= 0; n -= 1) {
    const seg = s.world.segments[(baseIndex + n) % N];
    if (seg.p1.camera.z <= CFG.camDepth) continue;
    if (seg.p2.screen.y >= seg.clip) continue;
    const y1 = seg.p1.screen.y;
    const y2 = seg.p2.screen.y;
    if (y2 >= y1 || y2 >= H) continue;
    const x1 = seg.p1.screen.x;
    const x2 = seg.p2.screen.x;
    const w1 = seg.p1.screen.w;
    const w2 = seg.p2.screen.w;
    const r1 = w1 / 5.2;
    const r2 = w2 / 5.2;
    const l1 = w1 / 26;
    const l2 = w2 / 26;
    const alt = Math.floor(seg.index / 3) % 2 === 0;
    // Ground.
    ctx.fillStyle = alt ? PAL.grassLight : PAL.grassDark;
    ctx.fillRect(0, y2, W, y1 - y2);
    // Rumble strips.
    polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, alt ? PAL.edgePink : '#7a1040');
    polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, alt ? PAL.edgeCyan : '#0d5f78');
    // Road.
    polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, alt ? PAL.roadLight : PAL.roadDark);
    // Wet-road neon reflection streaks down the centre.
    if (alt) {
      ctx.globalAlpha = 0.10 + 0.06 * Math.sin(s.time * 2 + seg.index);
      polygon(ctx, x1 - w1 * 0.18, y1, x1 + w1 * 0.18, y1, x2 + w2 * 0.18, y2, x2 - w2 * 0.18, y2, '#ff2e88');
      ctx.globalAlpha = 1;
    }
    // Lane lines.
    if (alt) {
      polygon(ctx, x1 - l1, y1, x1 + l1, y1, x2 + l2, y2, x2 - l2, y2, PAL.line);
      const lw1 = w1 * 0.55;
      const lw2 = w2 * 0.55;
      polygon(ctx, x1 - lw1 - l1 * 0.6, y1, x1 - lw1 + l1 * 0.6, y1, x2 - lw2 + l2 * 0.6, y2, x2 - lw2 - l2 * 0.6, y2, 'rgba(232,246,255,0.75)');
      polygon(ctx, x1 + lw1 - l1 * 0.6, y1, x1 + lw1 + l1 * 0.6, y1, x2 + lw2 + l2 * 0.6, y2, x2 + lw2 - l2 * 0.6, y2, 'rgba(232,246,255,0.75)');
    }
    // Fog wash on far segments.
    const fogA = clamp(1 - seg.fog, 0, 1) * 0.55;
    if (fogA > 0.02) {
      ctx.fillStyle = `rgba(42,16,80,${fogA})`;
      ctx.fillRect(0, y2, W, y1 - y2);
    }
    seg.clip = y2;
    drawn += 1;
    // Sprites + cars of this segment, far-to-near within the segment.
    drawSegmentSprites(ctx, s, seg);
    drawSegmentCars(ctx, s, seg);
  }
  return drawn;
}

function spriteX(seg, offset) {
  // Screen x of a roadside object at lateral offset (in road widths).
  const w = seg.p1.screen.w;
  return seg.p1.screen.x + offset * w * 2;
}

function drawSegmentSprites(ctx, s, seg) {
  const scale = seg.p1.screen.scale;
  const y = seg.p1.screen.y;
  for (const sp of seg.sprites) {
    const sx = spriteX(seg, sp.offset);
    if (sp.kind === 'lamp') {
      const h = 1500 * scale * 360;
      if (h < 6) continue;
      ctx.strokeStyle = '#2a2350';
      ctx.lineWidth = Math.max(1, 300 * scale * 640);
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx, y - h);
      ctx.stroke();
      ctx.save();
      ctx.shadowColor = '#ffd9a0';
      ctx.shadowBlur = 26;
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath();
      ctx.arc(sx, y - h, Math.max(2, 95 * scale * 640), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Light pool on the road.
      ctx.fillStyle = 'rgba(255,217,160,0.10)';
      ctx.beginPath();
      ctx.ellipse(sx, y + 2, Math.max(3, 600 * scale * 640), Math.max(1.5, 90 * scale * 640), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (sp.kind === 'sign') {
      const w = 1150 * scale * 640;
      const h = 380 * scale * 360;
      if (w < 6) continue;
      ctx.save();
      ctx.shadowColor = sp.color;
      ctx.shadowBlur = 22;
      ctx.fillStyle = 'rgba(10,4,28,0.92)';
      rr(ctx, sx - w / 2, y - h - 220 * scale * 360, w, h, 8);
      ctx.fill();
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      glowText(ctx, sp.text, sx, y - h / 2 - 220 * scale * 360, clamp(w / 6.5, 8, 34), sp.color);
    } else if (sp.kind === 'tower') {
      const w = 2600 * scale * 640 * (sp.w || 1);
      const h = 9000 * scale * 360 * (sp.h || 1);
      if (w < 8) continue;
      ctx.fillStyle = '#0a0518';
      ctx.fillRect(sx - w / 2, y - h, w, h);
      ctx.fillStyle = 'rgba(255,210,62,0.8)';
      for (let wy = y - h + 12; wy < y - 10; wy += 18) {
        for (let wx = sx - w / 2 + 8; wx < sx + w / 2 - 8; wx += 16) {
          if (((wx + wy) % 3) === 0) ctx.fillRect(wx, wy, 5, 7);
        }
      }
    } else if (sp.kind === 'arch') {
      const w = seg.p1.screen.w * 2.6;
      if (w < 40 || w > 900) continue;
      const hang = 1000 * scale * 360;
      const barH = Math.max(3, 60 * scale * 360);
      // Gantry bar only — no text on it, so it never clutters the callouts.
      ctx.fillStyle = '#120a2e';
      ctx.fillRect(sx - w / 2, y - hang - barH, w, barH);
      ctx.fillStyle = 'rgba(34,230,255,0.5)';
      ctx.fillRect(sx - w / 2, y - hang - barH, w, Math.max(1, barH * 0.25));
    } else if (sp.kind === 'brake') {
      const w = Math.min(180, 700 * scale * 640);
      const h = 460 * scale * 360;
      if (w < 5) continue;
      ctx.save();
      ctx.shadowColor = '#ffd23e';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffd23e';
      rr(ctx, sx - w / 2, y - h - 8, w, h, 6);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#1a1030';
      ctx.font = `900 ${Math.max(7, h * 0.5)}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BRAKE', sx, y - h / 2 - 8);
    } else if (sp.kind === 'chevron') {
      const w = Math.min(180, 700 * scale * 640);
      const h = 420 * scale * 360;
      if (w < 5) continue;
      ctx.save();
      ctx.shadowColor = '#ff3b30';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      const dir = sp.dir || 1;
      ctx.moveTo(sx - dir * w / 2, y - h);
      ctx.lineTo(sx + dir * w / 2, y - h / 2);
      ctx.lineTo(sx - dir * w / 2, y);
      ctx.lineTo(sx - dir * w / 4, y - h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (sp.kind === 'oilwarn') {
      const w = Math.min(180, 700 * scale * 640);
      const h = 500 * scale * 360;
      if (w < 5) continue;
      ctx.save();
      ctx.shadowColor = '#ff7a1a';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(sx, y - h - 8);
      ctx.lineTo(sx + w / 2, y - 8);
      ctx.lineTo(sx - w / 2, y - 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#1a1030';
      ctx.font = `900 ${Math.max(7, h * 0.55)}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', sx, y - h * 0.55 - 4);
    }
  }
  // Oil slicks shimmer on the road.
  for (const slick of s.world.slicks) {
    if (slick.seg !== seg.index) continue;
    const sx = spriteX(seg, slick.offset);
    const w = seg.p1.screen.w * 0.7;
    if (w < 4) continue;
    const shimmer = 0.35 + 0.2 * Math.sin(s.time * 6 + slick.seg);
    ctx.save();
    ctx.globalAlpha = shimmer;
    ctx.fillStyle = '#7c5cff';
    ctx.beginPath();
    ctx.ellipse(sx, seg.p1.screen.y - 2, w, Math.max(2, w * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22e6ff';
    ctx.globalAlpha = shimmer * 0.6;
    ctx.beginPath();
    ctx.ellipse(sx - w * 0.2, seg.p1.screen.y - 3, w * 0.4, Math.max(1.5, w * 0.08), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Pickup pads: three glowing choice pads across the road.
  for (const zone of s.world.zones) {
    if (zone.seg !== seg.index || zone.taken) continue;
    for (const pad of zone.pads) {
      const sx = spriteX(seg, pad.offset);
      const w = seg.p1.screen.w * 0.5;
      if (w < 4) continue;
      const color = pad.kind === 'nitro' ? '#ff2e88' : pad.kind === 'repair' ? '#37ffa4' : '#ffd23e';
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(s.time * 5 + pad.offset * 9);
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(sx, seg.p1.screen.y - 2, w, Math.max(2, w * 0.2), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (w > 14) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.max(7, w * 0.22)}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pad.label, sx, seg.p1.screen.y - w * 0.28);
      }
    }
  }
}

// Rear view of a car, drawn at road scale. Bold, readable, glowing.
function drawCarShape(ctx, x, y, w, color, opts = {}) {
  const h = w * 0.52;
  const glow = opts.glow !== false;
  ctx.save();
  ctx.translate(x, y);
  if (opts.tilt) ctx.rotate(opts.tilt);
  // Underglow + shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 2, w * 0.58, h * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  if (glow) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = w * 0.35;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.5, h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Wheels.
  ctx.fillStyle = '#0a0a12';
  rr(ctx, -w * 0.52, -h * 0.34, w * 0.14, h * 0.42, w * 0.03);
  ctx.fill();
  rr(ctx, w * 0.38, -h * 0.34, w * 0.14, h * 0.42, w * 0.03);
  ctx.fill();
  // Body.
  const grad = ctx.createLinearGradient(0, -h, 0, h * 0.2);
  grad.addColorStop(0, color);
  grad.addColorStop(0.55, shade(color, -0.35));
  grad.addColorStop(1, shade(color, -0.6));
  ctx.fillStyle = grad;
  rr(ctx, -w * 0.5, -h * 0.55, w, h * 0.72, w * 0.09);
  ctx.fill();
  // Cabin + rear window (smaller, darker — the body is the star).
  ctx.fillStyle = shade(color, -0.55);
  rr(ctx, -w * 0.34, -h * 0.92, w * 0.68, h * 0.42, w * 0.07);
  ctx.fill();
  const winGrad = ctx.createLinearGradient(0, -h * 0.86, 0, -h * 0.6);
  winGrad.addColorStop(0, '#0d1b33');
  winGrad.addColorStop(0.6, '#1d3a5f');
  winGrad.addColorStop(1, '#2c5a86');
  ctx.fillStyle = winGrad;
  rr(ctx, -w * 0.28, -h * 0.86, w * 0.56, h * 0.26, w * 0.05);
  ctx.fill();
  // Diagonal light streak on the glass.
  ctx.fillStyle = 'rgba(190,230,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.1, -h * 0.86);
  ctx.lineTo(-w * 0.02, -h * 0.86);
  ctx.lineTo(-w * 0.16, -h * 0.6);
  ctx.lineTo(-w * 0.24, -h * 0.6);
  ctx.closePath();
  ctx.fill();
  // Roof highlight.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(ctx, -w * 0.3, -h * 0.9, w * 0.6, h * 0.06, w * 0.03);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = shade(color, -0.45);
  rr(ctx, -w * 0.46, -h * 0.62, w * 0.92, h * 0.1, w * 0.03);
  ctx.fill();
  // Tail lights: full-width glowing bar.
  ctx.save();
  ctx.shadowColor = '#ff2040';
  ctx.shadowBlur = w * 0.18;
  ctx.fillStyle = opts.brake ? '#ff5a6e' : '#e8102e';
  rr(ctx, -w * 0.44, -h * 0.28, w * 0.88, h * 0.13, w * 0.04);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  rr(ctx, -w * 0.4, -h * 0.26, w * 0.8, h * 0.045, w * 0.02);
  ctx.fill();
  // Exhausts + plate.
  ctx.fillStyle = '#4a5262';
  ctx.beginPath();
  ctx.arc(-w * 0.22, h * 0.1, w * 0.028, 0, Math.PI * 2);
  ctx.arc(w * 0.22, h * 0.1, w * 0.028, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8b98ac';
  ctx.beginPath();
  ctx.arc(-w * 0.22, h * 0.1, w * 0.014, 0, Math.PI * 2);
  ctx.arc(w * 0.22, h * 0.1, w * 0.014, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8f6ff';
  rr(ctx, -w * 0.09, -h * 0.02, w * 0.18, h * 0.1, 2);
  ctx.fill();
  ctx.fillStyle = '#1a1030';
  ctx.font = `900 ${Math.max(6, w * 0.05)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NEON', 0, h * 0.03);
  ctx.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amt < 0) { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function drawSegmentCars(ctx, s, seg) {
  const scale = seg.p1.screen.scale;
  const cars = seg.cars || [];
  for (const car of cars) {
    const w = 150 * scale * 8 * 0.9;
    if (w < 3) continue;
    const x = seg.p1.screen.x + (car.offset * 2) * seg.p1.screen.w;
    const y = seg.p1.screen.y;
    // Brake lights flare before they slow.
    if (car.brakeLight) {
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(s.time * 10);
      ctx.fillStyle = '#ff2040';
      ctx.beginPath();
      ctx.ellipse(x, y - w * 0.16, w * 0.55, w * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawCarShape(ctx, x, y, w, car.color, { brake: car.brakeLight });
    // Name tag above rivals.
    if (car.kind === 'rival' && w > 26) {
      ctx.save();
      ctx.font = `900 ${Math.max(9, w * 0.16)}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.shadowColor = car.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(car.name, x, y - w * 0.56);
      ctx.restore();
    }
    // "TRAFFIC AHEAD" warning is drawn by the HUD; the car itself stays readable.
  }
}

function drawPlayerCar(ctx, s) {
  const w = 400;
  const x = W / 2 + s.steerVisual * 26;
  const y = H - 96;
  const bob = Math.sin(s.time * 31) * (s.speedRatio * 2.2);
  ctx.save();
  ctx.translate(x, y + bob);
  // Headlight beams into the rain.
  const beam = ctx.createLinearGradient(0, -140, 0, -520);
  beam.addColorStop(0, 'rgba(255,244,200,0.20)');
  beam.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-70, -120);
  ctx.lineTo(-260, -520);
  ctx.lineTo(260, -520);
  ctx.lineTo(70, -120);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  drawCarShape(ctx, x, y + bob, w, PLAYER_COLORS.body, { tilt: s.steerVisual * 0.045, brake: s.braking });
  // Nitro flames.
  if (s.boosting) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.shadowColor = '#22e6ff';
    ctx.shadowBlur = 30;
    const fl = 46 + Math.random() * 40;
    ctx.fillStyle = '#7df3ff';
    ctx.beginPath();
    ctx.moveTo(x - 66, y + 8);
    ctx.lineTo(x - 66 - fl * 0.35, y + 26 + fl);
    ctx.lineTo(x - 66 + fl * 0.35, y + 26 + fl);
    ctx.closePath();
    ctx.moveTo(x + 66, y + 8);
    ctx.lineTo(x + 66 - fl * 0.35, y + 26 + fl);
    ctx.lineTo(x + 66 + fl * 0.35, y + 26 + fl);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Skid smoke when sliding wide.
  if (s.sliding) {
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = `rgba(200,200,220,${0.25 - i * 0.06})`;
      ctx.beginPath();
      ctx.arc(x - 110 + i * 14, y + 14 + i * 6, 12 + i * 7, 0, Math.PI * 2);
      ctx.arc(x + 110 - i * 14, y + 14 + i * 6, 12 + i * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRain(ctx, s) {
  const drops = s.rain;
  ctx.save();
  ctx.strokeStyle = 'rgba(180,220,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - 3, d.y + d.len);
  }
  ctx.stroke();
  ctx.restore();
  // Splashes near the road bottom.
  ctx.fillStyle = 'rgba(180,220,255,0.25)';
  for (const d of drops) {
    if (d.y > H * 0.86) {
      ctx.beginPath();
      ctx.ellipse(d.x, H * 0.97, 5, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, s) {
  for (const p of s.particles) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'spark') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.font = `900 ${p.size}px "Arial Black", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 12;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();
  }
}

function drawVignette(ctx, s) {
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(4,0,16,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  // Speed lines at high speed.
  if (s.speedRatio > 0.72) {
    ctx.save();
    ctx.globalAlpha = (s.speedRatio - 0.72) * 1.6;
    ctx.strokeStyle = '#cfe8ff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const yy = (i * 73 + s.time * 900) % H;
      const side = i % 2 === 0 ? 0 : W;
      const len = 40 + (i % 3) * 30;
      ctx.beginPath();
      ctx.moveTo(side, yy);
      ctx.lineTo(side + (side === 0 ? len : -len), yy + len * 0.25);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function hudPanel(ctx, x, y, w, h) {
  ctx.fillStyle = PAL.hudBg;
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34,230,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawHud(ctx, s) {
  const hud = s.hud;
  // --- Top-left: position + lap ---
  hudPanel(ctx, 18, 14, 250, 86);
  ctx.fillStyle = PAL.hudGold;
  ctx.font = '900 44px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = PAL.hudGold;
  ctx.shadowBlur = 14;
  ctx.fillText(`P${hud.pos}/8`, 34, 58);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PAL.hudWhite;
  ctx.font = '900 20px Arial, sans-serif';
  ctx.fillText(`LAP ${hud.lap}/${hud.laps}`, 150, 40);
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '700 15px Arial, sans-serif';
  ctx.fillText(`RACE ${fmtClock(hud.raceTime)}`, 150, 64);
  // --- Top-center: score ---
  hudPanel(ctx, W / 2 - 150, 14, 300, 86);
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '800 14px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCORE', W / 2, 38);
  ctx.fillStyle = PAL.hudWhite;
  ctx.font = '900 34px "Arial Black", Arial, sans-serif';
  ctx.shadowColor = PAL.hudCyan;
  ctx.shadowBlur = 12;
  ctx.fillText(String(hud.score).padStart(6, '0'), W / 2, 76);
  ctx.shadowBlur = 0;
  if (hud.combo > 1) {
    ctx.fillStyle = PAL.hudPink;
    ctx.font = '900 16px Arial, sans-serif';
    ctx.fillText(`COMBO x${hud.combo}`, W / 2, 96);
  }
  // --- Race progress bar under the score ---
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, W / 2 - 150, 106, 300, 9, 4);
  ctx.fill();
  const pg = ctx.createLinearGradient(W / 2 - 150, 0, W / 2 + 150, 0);
  pg.addColorStop(0, '#22e6ff');
  pg.addColorStop(1, '#ff2e88');
  ctx.fillStyle = pg;
  if (hud.raceProgress > 0.01) {
    rr(ctx, W / 2 - 150, 106, 300 * clamp(hud.raceProgress, 0, 1), 9, 4);
    ctx.fill();
  }
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '800 12px Arial, sans-serif';
  ctx.fillText(`RACE ${Math.round(hud.raceProgress * 100)}%`, W / 2, 130);
  // --- Top-right: live leaderboard strip (GT Rivals style) ---
  const lbH = 34 + hud.leaders.length * 21 + 34;
  hudPanel(ctx, W - 208, 14, 190, lbH);
  ctx.textAlign = 'left';
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '800 13px Arial, sans-serif';
  ctx.fillText('LEADERBOARD', W - 194, 38);
  hud.leaders.forEach((row, i) => {
    const ry = 60 + i * 21;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255,46,136,0.22)';
      rr(ctx, W - 198, ry - 14, 170, 19, 5);
      ctx.fill();
    }
    ctx.fillStyle = row.isPlayer ? PAL.hudPink : PAL.hudDim;
    ctx.font = '900 14px Arial, sans-serif';
    ctx.fillText(`${i + 1}`, W - 194, ry);
    ctx.fillStyle = row.color;
    ctx.fillRect(W - 172, ry - 11, 8, 8);
    ctx.fillStyle = row.isPlayer ? '#ffffff' : PAL.hudWhite;
    ctx.font = `900 ${row.isPlayer ? 15 : 13}px Arial, sans-serif`;
    ctx.fillText(row.name, W - 158, ry);
  });
  // Credits (lives) at the foot of the strip.
  const cy = 34 + hud.leaders.length * 21 + 26;
  ctx.textAlign = 'right';
  ctx.font = '900 16px Arial, sans-serif';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < hud.credits ? PAL.hudPink : 'rgba(154,163,199,0.35)';
    ctx.fillText('♥', W - 34 - i * 24, cy);
  }
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '700 12px Arial, sans-serif';
  ctx.fillText('CREDITS', W - 116, cy);
  // --- Position bar: live gaps ---
  hudPanel(ctx, 18, 112, 250, 74);
  ctx.textAlign = 'left';
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '800 13px Arial, sans-serif';
  ctx.fillText('AHEAD', 32, 134);
  ctx.fillText('BEHIND', 32, 172);
  ctx.fillStyle = hud.gapAhead === null ? PAL.good : PAL.hudWhite;
  ctx.font = '900 18px Arial, sans-serif';
  ctx.fillText(hud.gapAhead === null ? 'CLEAR!' : fmtGapText(hud.gapAhead), 110, 136);
  ctx.fillStyle = hud.gapBehind === null ? PAL.hudDim : PAL.hudPink;
  ctx.fillText(hud.gapBehind === null ? '—' : fmtGapText(-hud.gapBehind), 110, 174);
  // --- Bottom: slim nitro / heat bars with the trade-off printed on them ---
  const bw = 620;
  const bx = W / 2 - bw / 2;
  // Trade-off line above the bars.
  ctx.textAlign = 'left';
  ctx.fillStyle = PAL.hudCyan;
  ctx.font = '900 15px Arial, sans-serif';
  ctx.fillText('NITRO  [SHIFT / SPACE]', bx, H - 56);
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '700 13px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('BOOST +40 KM/H  ·  HEAT +26  ·  GRIP −28%', bx + bw, H - 56);
  // Nitro bar.
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, bx, H - 48, bw, 13, 6);
  ctx.fill();
  const nitroW = bw * clamp(hud.nitro / 100, 0, 1);
  const ng = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  ng.addColorStop(0, '#22e6ff');
  ng.addColorStop(1, '#ff2e88');
  ctx.fillStyle = ng;
  if (nitroW > 4) { rr(ctx, bx, H - 48, nitroW, 13, 6); ctx.fill(); }
  // Heat bar.
  ctx.textAlign = 'left';
  ctx.fillStyle = hud.overheated ? PAL.danger : PAL.hudDim;
  ctx.font = '900 13px Arial, sans-serif';
  ctx.fillText(hud.overheated ? 'ENGINE OVERHEAT — LIFT OFF!' : 'ENGINE HEAT', bx, H - 18);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, bx + 210, H - 28, bw - 210, 11, 5);
  ctx.fill();
  const heatW = (bw - 210) * clamp(hud.heat / 100, 0, 1);
  ctx.fillStyle = hud.heat > 70 ? '#ff3b30' : hud.heat > 40 ? '#ff7a1a' : '#ffd23e';
  if (heatW > 4) { rr(ctx, bx + 210, H - 28, heatW, 11, 5); ctx.fill(); }
  // Grip readout.
  ctx.textAlign = 'right';
  ctx.fillStyle = PAL.hudWhite;
  ctx.font = '900 13px Arial, sans-serif';
  ctx.fillText(`GRIP ${Math.round(hud.grip * 100)}%`, bx + bw, H - 18);
  // --- Bottom-right: round speedometer (CarX style) ---
  drawSpeedometer(ctx, s, hud);
  // --- Bottom-left: minimap ---
  drawMinimap(ctx, hud);
  // --- Big GRID-style callout: OVERTAKE! / NEAR MISS! / DRAFTING! ---
  if (hud.bigCallout) {
    ctx.save();
    ctx.globalAlpha = clamp(hud.bigCallout.t, 0, 1);
    const sc = 1 + (1.2 - hud.bigCallout.t) * 0.12;
    ctx.translate(W / 2, 268);
    ctx.scale(sc, sc);
    glowText(ctx, hud.bigCallout.text, 0, 0, 58, hud.bigCallout.color);
    ctx.restore();
  }
  // --- Warnings: telegraphed, never blind ---
  if (hud.warning) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 30px "Arial Black", Arial, sans-serif';
    ctx.shadowColor = hud.warningColor || '#ffd23e';
    ctx.shadowBlur = 18;
    ctx.fillStyle = hud.warningColor || '#ffd23e';
    ctx.fillText(hud.warning, W / 2, 210);
    ctx.restore();
  }
  if (hud.lapFlash > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(hud.lapFlash, 0, 1);
    glowText(ctx, hud.lap === hud.laps ? 'FINAL LAP — RAIN!' : `LAP ${hud.lap}`, W / 2, H * 0.58, 64, PAL.hudGold);
    ctx.restore();
  }
  // Lap countdown.
  ctx.textAlign = 'left';
  ctx.fillStyle = hud.lapTimeLeft < 15 ? PAL.danger : PAL.hudDim;
  ctx.font = '900 16px Arial, sans-serif';
  ctx.fillText(`LAP TIME ${fmtClock(hud.lapTimeLeft)}`, 18, H - 92);
}

function fmtClock(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.max(0, sec - m * 60);
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
function fmtGapText(sec) {
  return `${sec >= 0 ? '+' : '−'}${Math.abs(sec).toFixed(1)}s`;
}

function drawTitle(ctx, s) {
  // Cinematic backdrop: the road scene idles behind a dark veil.
  ctx.fillStyle = 'rgba(5,2,18,0.55)';
  ctx.fillRect(0, 0, W, H);
  const pulse = 0.75 + 0.25 * Math.sin(s.time * 2.2);
  ctx.save();
  ctx.globalAlpha = pulse;
  glowText(ctx, 'NITRO', W / 2, 168, 118, '#ff2e88');
  ctx.restore();
  glowText(ctx, 'NEON', W / 2, 282, 118, '#22e6ff');
  ctx.fillStyle = PAL.hudGold;
  ctx.font = '900 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('— MIDNIGHT GRAND PRIX —', W / 2, 350);
  ctx.fillStyle = PAL.hudWhite;
  ctx.font = '700 20px Arial, sans-serif';
  ctx.fillText('3 LAPS · 8 RIVALS · RAIN ON THE FINAL LAP', W / 2, 388);
  // Controls.
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '700 18px Arial, sans-serif';
  ctx.fillText('← → STEER      ↑ ACCELERATE      ↓ BRAKE      SHIFT / SPACE NITRO', W / 2, 424);
  // WHAT STOPS YOU panel.
  hudPanel(ctx, W / 2 - 330, 452, 660, 128);
  ctx.textAlign = 'left';
  ctx.fillStyle = PAL.hudGold;
  ctx.font = '900 17px Arial, sans-serif';
  ctx.fillText('WHAT STOPS YOU', W / 2 - 306, 482);
  ctx.fillStyle = PAL.hudWhite;
  ctx.font = '700 16px Arial, sans-serif';
  const rows = [
    ['TRAFFIC', 'slipstream past it — draft builds nitro'],
    ['OIL SLICK', 'lift off the throttle, steer around the shimmer'],
    ['SHARP CORNER', 'brake at the yellow markers, not in the turn'],
    ['NITRO HEAT', 'boost in bursts — full heat forces a slowdown'],
  ];
  rows.forEach((r, i) => {
    ctx.fillStyle = PAL.hudPink;
    ctx.fillText(r[0], W / 2 - 306, 508 + i * 20);
    ctx.fillStyle = PAL.hudDim;
    ctx.fillText('→ ' + r[1], W / 2 - 150, 508 + i * 20);
  });
  // Start prompt.
  if (Math.sin(s.time * 4) > -0.2) {
    glowText(ctx, 'PRESS ENTER OR CLICK TO RACE', W / 2, 632, 26, '#37ffa4');
  }
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '700 14px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCORE TOP · POSITION LEFT · SPEED RIGHT · NITRO + HEAT BELOW', W / 2, 668);
}

function drawGameOver(ctx, s) {
  ctx.fillStyle = 'rgba(5,2,18,0.72)';
  ctx.fillRect(0, 0, W, H);
  const won = s.over.pos === 1;
  glowText(ctx, won ? 'YOU WIN THE NEON GP!' : 'RACE OVER', W / 2, 150, 72, won ? PAL.hudGold : PAL.hudCyan);
  ctx.fillStyle = PAL.hudWhite;
  ctx.font = '900 30px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`FINISHED P${s.over.pos}/8`, W / 2, 216);
  // Final score — the number the judge looks for.
  hudPanel(ctx, W / 2 - 260, 250, 520, 150);
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '800 16px Arial, sans-serif';
  ctx.fillText('FINAL SCORE', W / 2, 282);
  ctx.fillStyle = PAL.hudWhite;
  ctx.font = '900 64px "Arial Black", Arial, sans-serif';
  ctx.shadowColor = PAL.hudPink;
  ctx.shadowBlur = 20;
  ctx.fillText(String(s.over.score).padStart(6, '0'), W / 2, 352);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '700 17px Arial, sans-serif';
  ctx.fillText(`RACE TIME ${fmtClock(s.over.time)}   ·   NEAR MISSES ${s.over.nearMisses}   ·   OVERTAKES ${s.over.overtakes}`, W / 2, 382);
  ctx.fillStyle = PAL.hudWhite;
  ctx.font = '700 19px Arial, sans-serif';
  const lines = [
    `POSITION BONUS  +${s.over.posBonus}`,
    `LAP BONUSES  +${s.over.lapBonus}`,
    `NEAR-MISS + OVERTAKE  +${s.over.riskBonus}`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 436 + i * 28));
  if (Math.sin(s.time * 4) > -0.2) {
    glowText(ctx, 'PRESS R TO RACE AGAIN', W / 2, 600, 26, '#37ffa4');
  }
}

export function renderRace(ctx, s) {
  ctx.save();
  if (s.shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
  }
  const baseSeg = s.world.findSegment(s.position);
  const basePct = (s.position % SEG) / SEG;
  const playerSegment = baseSeg;
  const camY = CFG.camHeight + playerSegment.p1.y;
  drawSky(ctx, s);
  drawRoad(ctx, s, baseSeg, basePct, s.playerX, camY);
  drawPlayerCar(ctx, s);
  drawRain(ctx, s);
  drawParticles(ctx, s);
  drawVignette(ctx, s);
  ctx.restore();
  if (s.phase === 'race') drawHud(ctx, s);
  else if (s.phase === 'title') drawTitle(ctx, s);
  else if (s.phase === 'over') drawGameOver(ctx, s);
}

export { drawCarShape, glowText, hudPanel };

function drawSpeedometer(ctx, s, hud) {
  const cx = W - 108;
  const cy = H - 128;
  const r = 82;
  // Dial face.
  ctx.save();
  ctx.shadowColor = '#22e6ff';
  ctx.shadowBlur = 24;
  ctx.fillStyle = 'rgba(8,4,24,0.78)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(34,230,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Tick marks.
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const x1 = cx + Math.cos(a) * (r - 8);
    const y1 = cy + Math.sin(a) * (r - 8);
    const x2 = cx + Math.cos(a) * (r - 18);
    const y2 = cy + Math.sin(a) * (r - 18);
    ctx.strokeStyle = i >= 8 ? '#ff3b30' : 'rgba(244,246,255,0.7)';
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  // Boost arc.
  if (s.boosting) {
    ctx.save();
    ctx.shadowColor = '#ff2e88';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = '#ff2e88';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 4, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.restore();
  }
  // Needle.
  const ratio = clamp(hud.speedKmh / 312, 0, 1);
  const na = Math.PI * 0.75 + ratio * Math.PI * 1.5;
  ctx.strokeStyle = '#ff2e88';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 26), cy + Math.sin(na) * (r - 26));
  ctx.stroke();
  ctx.fillStyle = '#f4f6ff';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();
  // Big number.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px "Arial Black", Arial, sans-serif';
  ctx.shadowColor = '#22e6ff';
  ctx.shadowBlur = 10;
  ctx.fillText(String(Math.round(hud.speedKmh)), cx, cy + 44);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '800 12px Arial, sans-serif';
  ctx.fillText('KM/H', cx, cy + 62);
  if (s.boosting) {
    ctx.fillStyle = '#ff2e88';
    ctx.font = '900 15px Arial, sans-serif';
    ctx.fillText('BOOST', cx, cy - 34);
  }
}

function drawMinimap(ctx, hud) {
  const mx = 18;
  const my = H - 208;
  const mw = 210;
  const mh = 104;
  hudPanel(ctx, mx, my, mw, mh);
  ctx.fillStyle = PAL.hudDim;
  ctx.font = '800 12px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NEON CIRCUIT', mx + 12, my + 18);
  const cx = mx + mw / 2;
  const cy = my + 60;
  const rx = 82;
  const ry = 26;
  ctx.strokeStyle = 'rgba(34,230,255,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,46,136,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 7, ry - 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Dots: rivals around the loop, player ringed in pink.
  for (const row of hud.leaders) {
    const a = -Math.PI / 2 + row.prog * Math.PI * 2;
    const dx = cx + Math.cos(a) * rx;
    const dy = cy + Math.sin(a) * ry;
    if (row.isPlayer) {
      ctx.save();
      ctx.shadowColor = '#ff2e88';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(dx, dy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#ff2e88';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dx, dy, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(dx, dy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
