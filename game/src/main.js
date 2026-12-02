// NITRO NEON — game loop and rules. One job: own the state, run the race.
// Canvas 2D pseudo-3D night street circuit. Keyboard: steer / accelerate /
// brake / nitro. R restarts, Enter starts, M mutes, click also starts.
import { CFG, PAL } from './config.js';
import { clamp, lerp, increase, overlap } from './random.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeWorld } from './world.js';
import { renderRace } from './render.js';
import { parseShot, applyShot } from './shots.js';

const SEG = CFG.segLen;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CFG.viewW;
canvas.height = CFG.viewH;

const input = makeInput();
const audio = makeAudio();
const { seed } = parseShot();
const race = makeWorld(seed);
const W = race.world;

const G = {
  phase: 'title', // title | race | over
  autopilot: true,
  time: 0,
  distance: 0,
  position: 0, // wrapped per lap — the renderer works in one lap of road
  totalDistance: 0, // unbounded — lap counting, finish, and car gaps use this
  playerX: 0,
  speed: 0,
  steerVisual: 0,
  braking: false,
  boosting: false,
  sliding: false,
  nitro: CFG.nitroMax,
  heat: 0,
  overheated: false,
  grip: CFG.gripBase,
  gripBonus: 0,
  oilTimer: 0,
  score: 0,
  combo: 0,
  comboTimer: 0,
  credits: CFG.credits,
  damage: 0,
  nearMisses: 0,
  overtakes: 0,
  raceTime: 0,
  lapStartTime: 0,
  lapFlash: 0,
  lapTimeLeft: CFG.lapTimeLimit,
  warning: '',
  warningColor: '#ffd23e',
  bigCallout: null,
  drafting: false,
  shake: 0,
  hitStop: 0,
  particles: [],
  rain: [],
  rainCount: 80,
  over: null,
  race,
  startRace,
  finishRace,
  addFloater,
  spawnSparks,
};

function makeRain(n) {
  const drops = [];
  for (let i = 0; i < n; i += 1) {
    drops.push({
      x: Math.random() * CFG.viewW,
      y: Math.random() * CFG.viewH,
      len: 12 + Math.random() * 18,
      v: 520 + Math.random() * 420,
    });
  }
  return drops;
}
G.rain = makeRain(G.rainCount);

function addFloater(text, x, y, color, size) {
  G.particles.push({ kind: 'text', text, x, y, color: color || '#ffd23e', size: size || 26, life: 1.4, maxLife: 1.4, vy: -46 });
}

function spawnSparks(x, y, n, color) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 180 + Math.random() * 420;
    G.particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
      color: color || '#ffd23e', life: 0.5 + Math.random() * 0.3, maxLife: 0.8,
    });
  }
}

function spawnSmoke(x, y, n) {
  for (let i = 0; i < n; i += 1) {
    G.particles.push({
      kind: 'smoke', x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 40,
      color: 'rgba(190,190,210,0.5)', size: 8 + Math.random() * 14,
      life: 0.9, maxLife: 0.9,
    });
  }
}

function startRace() {
  race.resetRace();
  G.phase = 'race';
  G.autopilot = false;
  G.position = 0;
  G.totalDistance = 0;
  G.playerX = 0;
  G.speed = 0;
  G.steerVisual = 0;
  G.nitro = CFG.nitroMax;
  G.heat = 0;
  G.overheated = false;
  G.grip = CFG.gripBase;
  G.gripBonus = 0;
  G.oilTimer = 0;
  G.score = 0;
  G.combo = 0;
  G.comboTimer = 0;
  G.credits = CFG.credits;
  G.damage = 0;
  G.nearMisses = 0;
  G.overtakes = 0;
  G.raceTime = 0;
  G.lapStartTime = 0;
  G.lapFlash = 0;
  G.lapTimeLeft = CFG.lapTimeLimit;
  G.warning = '';
  G.particles = [];
  G.over = null;
  G.rainCount = 80;
  audio.unlock();
}

function finishRace(pos, stats) {
  G.phase = 'over';
  G.autopilot = false;
  const posBonus = CFG.positionBonus[pos - 1] || 0;
  const lapBonus = (W.lap - 1) * 1000;
  const riskBonus = G.nearMisses * CFG.nearMissPoints + G.overtakes * CFG.overtakePoints;
  const finalScore = Math.floor((stats ? stats.score : G.score) + posBonus + lapBonus + riskBonus);
  G.over = {
    pos,
    score: finalScore,
    time: stats ? stats.time : G.raceTime,
    nearMisses: stats ? stats.nearMisses : G.nearMisses,
    overtakes: stats ? stats.overtakes : G.overtakes,
    posBonus,
    lapBonus,
    riskBonus,
  };
  G.score = finalScore;
  audio.engineOff();
  audio.win();
}

function crash(car) {
  G.damage += 1;
  G.credits = Math.max(0, CFG.credits - G.damage);
  G.speed *= 0.42;
  G.combo = 0;
  G.shake = 16;
  G.hitStop = 0.09;
  spawnSparks(CFG.viewW / 2, CFG.viewH - 190, 16, '#ff7a1a');
  spawnSmoke(CFG.viewW / 2, CFG.viewH - 120, 6);
  addFloater('CRASH! −1 CREDIT', CFG.viewW / 2, CFG.viewH * 0.42, '#ff3b30', 32);
  audio.crash();
  if (car) car.z += SEG * 2; // shove the car ahead so we don't re-hit instantly
  if (G.damage >= CFG.credits) {
    finishRace(race.position(), null);
  }
}

function collectPickup(pad, zone) {
  zone.taken = true;
  if (pad.kind === 'nitro') {
    G.nitro = Math.min(CFG.nitroMax, G.nitro + 50);
    addFloater('NITRO +50', CFG.viewW / 2, CFG.viewH * 0.4, '#ff2e88', 28);
  } else if (pad.kind === 'repair') {
    G.damage = Math.max(0, G.damage - 1);
    G.credits = Math.min(CFG.credits, G.credits + 1);
    addFloater('REPAIRED +1 CREDIT', CFG.viewW / 2, CFG.viewH * 0.4, '#37ffa4', 28);
  } else {
    G.gripBonus = Math.min(0.36, G.gripBonus + 0.18);
    addFloater('GRIP TIRES!', CFG.viewW / 2, CFG.viewH * 0.4, '#ffd23e', 28);
  }
  G.score += CFG.pickupPoints;
  audio.pickup();
}

function updateHazards(dt) {
  const playerSeg = Math.floor(G.position / SEG) % W.segments.length;
  const seg = W.segments[playerSeg];
  // Oil slicks: spin you if you drive over one at speed.
  for (const slick of W.slicks) {
    const dSeg = (slick.seg - playerSeg + W.segments.length) % W.segments.length;
    if (dSeg === 0 || dSeg === 1) {
      if (Math.abs(G.playerX - slick.offset) < 0.34 && G.speed > 4200 && G.oilTimer <= 0) {
        G.oilTimer = 1.4;
        G.speed *= 0.55;
        G.shake = 12;
        spawnSparks(CFG.viewW / 2, CFG.viewH - 140, 10, '#7c5cff');
        addFloater('OIL SLICK!', CFG.viewW / 2, CFG.viewH * 0.42, '#7c5cff', 30);
        audio.crash();
      }
    }
  }
  // Pickup zones: drive over ONE pad per zone.
  for (const zone of W.zones) {
    if (zone.taken) continue;
    const dSeg = (zone.seg - playerSeg + W.segments.length) % W.segments.length;
    if (dSeg >= 0 && dSeg <= 2) {
      for (const pad of zone.pads) {
        if (Math.abs(G.playerX - pad.offset) < 0.26) collectPickup(pad, zone);
      }
    }
  }
  // Warnings: nearest telegraphed threat ahead.
  G.warning = '';
  let warnDist = Infinity;
  for (const c of W.cars) {
    const dz = c.z - G.totalDistance;
    if (dz > 0 && dz < SEG * 22 && Math.abs(c.offset - G.playerX) < 0.7 && dz < warnDist) {
      warnDist = dz;
      G.warning = c.kind === 'traffic' ? '⚠ TRAFFIC AHEAD' : '⚠ RIVAL AHEAD — SLIPSTREAM!';
      G.warningColor = c.kind === 'traffic' ? '#ffd23e' : '#22e6ff';
    }
  }
  for (const slick of W.slicks) {
    const dz = ((slick.seg * SEG - G.position) % W.trackLength + W.trackLength) % W.trackLength;
    if (dz > 0 && dz < SEG * 16 && dz < warnDist) {
      warnDist = dz;
      G.warning = '⚠ OIL AHEAD — LIFT OFF';
      G.warningColor = '#ff7a1a';
    }
  }
  const ahead = W.segments[(playerSeg + 10) % W.segments.length];
  if (Math.abs(ahead.curve) >= 3 && SEG * 10 < warnDist) {
    G.warning = '⚠ SHARP TURN — BRAKE AT THE MARKERS';
    G.warningColor = '#ff3b30';
  }
}

function updateCollisions(dt) {
  const playerSegIdx = Math.floor(G.position / SEG) % W.segments.length;
  for (const c of W.cars) {
    const dz = c.z - G.totalDistance;
    const absDz = Math.abs(dz);
    // Overtake: a rival falls behind us.
    if (c.kind === 'rival' && !c.passed && dz < -SEG) {
      c.passed = true;
      G.overtakes += 1;
      G.score += CFG.overtakePoints;
      G.combo += 1;
      G.comboTimer = 4;
      addFloater(`OVERTAKE +${CFG.overtakePoints}`, CFG.viewW / 2, CFG.viewH * 0.48, '#22e6ff', 26);
      G.bigCallout = { text: 'OVERTAKE!', color: '#22e6ff', t: 1.2 };
      audio.overtake();
    }
    if (absDz > SEG * 0.9) continue;
    const hit = overlap(G.playerX, 0.62, c.offset, c.w, 0.82);
    if (hit) {
      crash(c);
      return;
    }
    // Near miss: close, fast, no contact — pays for risk.
    if (!c.nearMissed && dz > 0 && absDz < SEG * 0.7 && Math.abs(G.playerX - c.offset) < 0.85 && G.speed > 8000) {
      c.nearMissed = true;
      G.nearMisses += 1;
      G.score += CFG.nearMissPoints;
      G.combo += 1;
      G.comboTimer = 4;
      G.nitro = Math.min(CFG.nitroMax, G.nitro + 12);
      G.shake = Math.max(G.shake, 5);
      spawnSparks(CFG.viewW / 2 + (c.offset - G.playerX) * 200, CFG.viewH - 260, 8, '#ffd23e');
      addFloater(`NEAR MISS +${CFG.nearMissPoints}`, CFG.viewW / 2, CFG.viewH * 0.46, '#ffd23e', 30);
      G.bigCallout = { text: 'NEAR MISS!', color: '#ffd23e', t: 1.2 };
      audio.nearMiss();
    }
  }
  // Slipstream: sitting behind a rival feeds the nitro tank.
  let draftingNow = false;
  for (const c of W.cars) {
    if (c.kind !== 'rival') continue;
    const dz = c.z - G.totalDistance;
    if (dz > 0 && dz < SEG * 6 && Math.abs(c.offset - G.playerX) < 0.4) {
      G.nitro = Math.min(CFG.nitroMax, G.nitro + 9 * dt);
      draftingNow = true;
    }
  }
  if (draftingNow && !G.drafting) {
    G.bigCallout = { text: 'DRAFTING!', color: '#37ffa4', t: 1.1 };
  }
  G.drafting = draftingNow;
}

function updateRace(dt) {
  G.raceTime += dt;
  const seg = W.findSegment(G.position);
  const speedRatio = G.speed / CFG.maxSpeed;
  // --- Steering ---
  let steer = 0;
  if (input.left()) steer -= 1;
  if (input.right()) steer += 1;
  const gripNow = (1 + G.gripBonus) * (W.lap === 3 ? CFG.gripRain : 1) * (G.boosting ? 0.72 : 1) * (G.oilTimer > 0 ? 0.45 : 1);
  G.grip = gripNow;
  const steerPower = CFG.steer * (0.55 + 0.45 * gripNow);
  G.playerX += steer * steerPower * speedRatio * dt * 2.2;
  G.steerVisual = lerp(G.steerVisual, steer, Math.min(1, dt * 8));
  // Centrifugal push on corners; grip decides how much you slide wide.
  G.playerX -= dt * 2 * speedRatio * seg.curve * CFG.centrifugal * (1.25 - gripNow * 0.45);
  G.sliding = Math.abs(steer) > 0.5 && speedRatio > 0.75 && gripNow < 0.8;
  // --- Speed ---
  const offRoad = Math.abs(G.playerX) > 1;
  if (input.up()) G.speed += CFG.accel * dt;
  else G.speed -= CFG.maxSpeed * 0.12 * dt;
  if (input.down()) {
    G.speed -= CFG.brake * dt;
    G.braking = true;
  } else G.braking = false;
  // Nitro: +speed, but heat climbs and grip falls — printed on the meter.
  const wantBoost = input.nitro() && !G.overheated && G.nitro > 0 && G.speed > 2000;
  if (wantBoost) {
    if (!G.boosting) audio.nitro();
    G.boosting = true;
    G.speed += CFG.nitroBoost * dt;
    G.nitro = Math.max(0, G.nitro - CFG.nitroDrain * dt);
    G.heat = Math.min(CFG.heatMax, G.heat + CFG.heatGain * dt);
    if (G.heat >= CFG.heatMax) {
      G.overheated = true;
      G.boosting = false;
      addFloater('ENGINE OVERHEAT!', CFG.viewW / 2, CFG.viewH * 0.42, '#ff3b30', 30);
      audio.overheat();
    }
  } else {
    G.boosting = false;
    G.nitro = Math.min(CFG.nitroMax, G.nitro + CFG.nitroRegen * dt);
    G.heat = Math.max(0, G.heat - CFG.heatCool * dt);
    if (G.overheated && G.heat < 30) G.overheated = false;
  }
  if (G.overheated) G.speed = Math.min(G.speed, CFG.overheatPenalty * 1.9);
  if (offRoad) {
    G.speed -= CFG.offRoadDecel * dt;
    if (G.speed > CFG.offRoadLimit) G.speed = Math.max(CFG.offRoadLimit, G.speed - CFG.offRoadDecel * dt * 2);
    if (Math.random() < dt * 8) spawnSmoke(CFG.viewW / 2 + G.playerX * 100, CFG.viewH - 90, 1);
  }
  G.speed = clamp(G.speed, 0, CFG.maxSpeed + (G.boosting ? CFG.nitroBoost * 0.6 : 0));
  // Clamp to the road shoulders.
  if (G.playerX < -1.6) G.playerX = -1.6;
  if (G.playerX > 1.6) G.playerX = 1.6;
  // --- Advance ---
  G.totalDistance += G.speed * dt;
  G.position = G.totalDistance % W.trackLength;
  G.distance += G.speed * dt;
  G.score += G.speed * dt * 0.0016;
  W.playerZ = G.totalDistance;
  W.playerX = G.playerX;
  W.playerSpeed = G.speed;
  const lapBefore = W.lap;
  race.update(dt, G.speed);
  if (W.lap !== lapBefore) {
    G.score += CFG.lapBonus;
    G.lapStartTime = G.raceTime;
    G.lapFlash = 2;
    G.lapTimeLeft = CFG.lapTimeLimit;
    if (W.lap === 3) {
      G.rainCount = 190;
      addFloater('FINAL LAP — RAIN GETS HEAVIER', CFG.viewW / 2, CFG.viewH * 0.3, '#22e6ff', 26);
    }
    audio.lap();
  }
  G.lapTimeLeft = CFG.lapTimeLimit - (G.raceTime - G.lapStartTime);
  if (G.lapTimeLeft <= 0 && !W.finished) {
    addFloater('TIME UP!', CFG.viewW / 2, CFG.viewH * 0.42, '#ff3b30', 34);
    finishRace(race.position(), null);
    return;
  }
  if (G.oilTimer > 0) G.oilTimer -= dt;
  if (G.comboTimer > 0) {
    G.comboTimer -= dt;
    if (G.comboTimer <= 0) G.combo = 0;
  }
  updateHazards(dt);
  updateCollisions(dt);
  if (W.finished) {
    finishRace(race.position(), null);
    return;
  }
  audio.engine(G.speed / CFG.maxSpeed, G.boosting);
}

function updateTitle(dt) {
  // Attract mode: the car cruises the neon circuit behind the title.
  G.speed = 8200;
  const seg = W.findSegment(G.position);
  G.playerX = lerp(G.playerX, clamp(-seg.curve * 0.12, -0.6, 0.6), Math.min(1, dt * 1.5));
  G.totalDistance += G.speed * dt;
  G.position = G.totalDistance % W.trackLength;
  G.distance += G.speed * dt;
  W.playerZ = G.totalDistance;
  W.playerX = G.playerX;
  W.playerSpeed = G.speed;
  race.update(dt, G.speed);
  audio.engine(0.4, false);
}

function assignSegmentCars() {
  for (const s of W.segments) s.cars.length = 0;
  const N = W.segments.length;
  for (const c of W.cars) {
    const idx = ((Math.floor(c.z / SEG) % N) + N) % N;
    W.segments[idx].cars.push(c);
  }
}

function updateParticles(dt) {
  for (const p of G.particles) {
    p.life -= dt;
    if (p.kind === 'text') p.y += (p.vy || -40) * dt;
    else {
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
      if (p.vy) p.vy += 300 * dt;
      if (p.kind === 'smoke') p.size += 14 * dt;
    }
  }
  G.particles = G.particles.filter((p) => p.life > 0);
}

function updateRain(dt) {
  const want = G.phase === 'title' ? 80 : G.rainCount;
  while (G.rain.length < want) {
    G.rain.push({ x: Math.random() * CFG.viewW, y: -20, len: 12 + Math.random() * 18, v: 520 + Math.random() * 420 });
  }
  if (G.rain.length > want) G.rain.length = want;
  for (const d of G.rain) {
    d.y += d.v * dt;
    d.x -= 60 * dt;
    if (d.y > CFG.viewH + 20) {
      d.y = -20;
      d.x = Math.random() * (CFG.viewW + 100);
    }
    if (d.x < -20) d.x = CFG.viewW + 10;
  }
}

function hudState() {
  return {
    score: Math.floor(G.score),
    speedKmh: (G.speed / CFG.maxSpeed) * 312,
    pos: race.position(),
    lap: Math.min(W.lap, CFG.laps),
    laps: CFG.laps,
    raceTime: G.raceTime,
    lapTimeLeft: Math.max(0, G.lapTimeLeft),
    combo: G.combo,
    credits: G.credits,
    gapAhead: race.gapTo('ahead'),
    gapBehind: race.gapTo('behind'),
    nitro: G.nitro,
    heat: G.heat,
    overheated: G.overheated,
    grip: G.grip,
    warning: G.warning,
    warningColor: G.warningColor,
    lapFlash: G.lapFlash,
    bigCallout: G.bigCallout,
    raceProgress: clamp(G.totalDistance / (W.trackLength * CFG.laps), 0, 1),
    leaders: (() => {
      const rows = W.cars
        .filter((c) => c.kind === 'rival')
        .map((c) => ({ name: c.name, color: c.color, z: c.z, isPlayer: false, prog: (c.z % W.trackLength) / W.trackLength }));
      rows.push({ name: 'YOU', color: '#ff2e88', z: G.totalDistance, isPlayer: true, prog: (G.totalDistance % W.trackLength) / W.trackLength });
      rows.sort((a, b) => b.z - a.z);
      return rows.slice(0, 8);
    })(),
  };
}

let last = performance.now();
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time += dt;
  if (G.hitStop > 0) {
    G.hitStop -= dt;
    dt = 0;
  }
  if (input.wasPressed('enter') || input.wasPressed(' ')) {
    if (G.phase === 'title') { audio.click(); startRace(); }
  }
  if (input.wasPressed('r')) {
    if (G.phase === 'over' || G.phase === 'race') { audio.click(); startRace(); }
  }
  if (input.wasPressed('m')) audio.toggleMute();
  if (G.phase === 'race') updateRace(dt);
  else if (G.phase === 'title') updateTitle(dt);
  if (G.lapFlash > 0) G.lapFlash -= dt;
  if (G.bigCallout) {
    G.bigCallout.t -= dt;
    if (G.bigCallout.t <= 0) G.bigCallout = null;
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 34);
  assignSegmentCars();
  updateParticles(dt);
  updateRain(dt);
  renderRace(ctx, {
    time: G.time,
    world: W,
    position: G.position,
    playerX: G.playerX,
    distance: G.distance,
    speedRatio: G.speed / CFG.maxSpeed,
    steerVisual: G.steerVisual,
    braking: G.braking,
    boosting: G.boosting,
    sliding: G.sliding,
    shake: G.shake,
    rain: G.rain,
    particles: G.particles,
    phase: G.phase,
    hud: hudState(),
    over: G.over,
  });
  input.endFrame();
  requestAnimationFrame(frame);
}

// Boot.
race.resetRace();
G.raceTime = 0;
window.__nitro = G; // debug handle for playtests (read-only inspection)
input.bindClick(canvas, () => {
  audio.unlock();
  if (G.phase === 'title') startRace();
});
const { shot } = parseShot();
if (shot) {
  const delay = applyShot(G, shot);
  window.__shotReady = false;
  setTimeout(() => { window.__shotReady = true; }, delay);
} else {
  window.__shotReady = true;
}
requestAnimationFrame(frame);
