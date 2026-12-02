// NITRO NEON — track, rivals, traffic, pickups, oil. One job: the race world.
// The road is a loop of segments with curve + hill. Rivals race the same loop;
// traffic re-spawns ahead each lap so density can escalate.
import { CFG, RIVALS, TRACK_PLAN, SIGNS } from './config.js';
import { clamp, easeInOut, increase, makeRng, overlap } from './random.js';

const SEG = CFG.segLen;

function buildTrack(rng) {
  const segments = [];
  let lastY = 0;
  for (const [len, curve, hill] of TRACK_PLAN) {
    const startY = lastY;
    const endY = startY + hill * SEG * 0.55;
    for (let n = 0; n < len; n += 1) {
      const t = n / len;
      segments.push({
        index: segments.length,
        curve,
        p1: { y: easeInOut(startY, endY, t), z: segments.length * SEG },
        p2: { y: easeInOut(startY, endY, (n + 1) / len), z: (segments.length + 1) * SEG },
        sprites: [],
        cars: [],
        clip: 0,
        fog: 0,
      });
    }
    lastY = endY;
  }
  // Roadside dressing: neon signs, lamp posts, towers — denser near the start.
  const total = segments.length;
  for (let i = 0; i < total; i += 1) {
    const seg = segments[i];
    if (i % 8 === 0) {
      const sign = SIGNS[Math.floor(i / 8) % SIGNS.length];
      seg.sprites.push({ kind: 'sign', text: sign.text, color: sign.color, offset: i % 16 === 0 ? -1.35 : 1.35, w: 1 });
    }
    if (i % 6 === 0) seg.sprites.push({ kind: 'lamp', offset: i % 12 === 0 ? -1.12 : 1.12, w: 0.5 });
    if (i % 7 === 3) seg.sprites.push({ kind: 'tower', offset: (i % 14 === 3 ? -1 : 1) * rng.range(1.9, 2.6), w: 1.4, h: rng.range(0.8, 1.6) });
    if (i % 23 === 5) seg.sprites.push({ kind: 'arch', offset: 0, w: 2.4 });
  }
  // Brake markers + chevrons before the sharp corners (telegraphing, never blind).
  for (let i = 0; i < total; i += 1) {
    const seg = segments[i];
    if (Math.abs(seg.curve) >= 3) {
      for (let k = 6; k >= 1; k -= 1) {
        const at = (i - k + total) % total;
        segments[at].sprites.push({ kind: k === 1 ? 'chevron' : 'brake', dir: Math.sign(seg.curve), offset: Math.sign(seg.curve) * 0.55, w: 0.6 });
      }
    }
  }
  // Oil slicks + their warning signs, one per lap third.
  const slicks = [];
  for (const frac of [0.3, 0.62, 0.88]) {
    const idx = Math.floor(total * frac);
    slicks.push({ seg: idx, offset: rng.range(-0.5, 0.5) });
    segments[(idx - 8 + total) % total].sprites.push({ kind: 'oilwarn', offset: 0.9, w: 0.7 });
  }
  // Pickup zones: two per lap, three pads each — take ONE per zone.
  const zones = [];
  for (const frac of [0.18, 0.55]) {
    zones.push({
      seg: Math.floor(total * frac),
      pads: [
        { offset: -0.58, kind: 'nitro', label: 'NITRO +50' },
        { offset: 0, kind: 'repair', label: 'REPAIR +1' },
        { offset: 0.58, kind: 'grip', label: 'GRIP TIRES' },
      ],
    });
  }
  return { segments, trackLength: total * SEG, slicks, zones };
}

function findSegment(world, z) {
  const n = world.segments.length;
  const idx = Math.floor(z / SEG) % n;
  return world.segments[(idx + n) % n];
}

export function makeWorld(seed) {
  const rng = makeRng(seed);
  const { segments, trackLength, slicks, zones } = buildTrack(rng);
  const world = {
    segments, trackLength, slicks, zones,
    cars: [], // rivals + traffic, each {z, offset, speed, w, kind, ...}
    playerZ: 0,
    playerX: 0,
    playerSpeed: 0,
    lap: 1,
    lapStartTime: 0,
    raceTime: 0,
    finished: false,
    finishTime: 0,
    findSegment(z) { return findSegment(world, z); },
  };

  function spawnRivals() {
    world.cars = world.cars.filter((c) => c.kind !== 'rival');
    RIVALS.forEach((r, i) => {
      world.cars.push({
        kind: 'rival',
        name: r.name,
        color: r.color,
        style: r.style,
        base: r.base,
        z: (i + 1) * SEG * 3.2, // staggered grid ahead of the player
        offset: (i % 3 - 1) * 0.45,
        speed: 0,
        w: 0.62,
        wobble: rng.range(0, Math.PI * 2),
        passed: false,
        nearMissed: false,
        brakeLight: false,
      });
    });
  }

  function spawnTraffic(count, aheadMin) {
    for (let i = 0; i < count; i += 1) {
      world.cars.push({
        kind: 'traffic',
        z: world.playerZ + aheadMin + rng.range(0, trackLength * 0.9),
        offset: rng.range(-0.62, 0.62),
        speed: rng.range(5200, 7600),
        w: 0.62,
        color: rng.pick(['#c7cede', '#ffb14d', '#8ef0ff', '#d9a0ff', '#9dffb0']),
        passed: false,
        nearMissed: false,
        brakeLight: false,
      });
    }
  }

  function resetRace() {
    world.playerZ = 0;
    world.playerX = 0;
    world.playerSpeed = 0;
    world.lap = 1;
    world.raceTime = 0;
    world.finished = false;
    world.finishTime = 0;
    world.cars = [];
    spawnRivals();
    spawnTraffic(9, SEG * 40);
    for (const z of world.zones) z.taken = false;
  }

  function trafficDensity() {
    return world.lap === 1 ? 9 : world.lap === 2 ? 13 : 17;
  }

  function updateRivals(dt, playerSpeed) {
    for (const c of world.cars) {
      if (c.kind !== 'rival') continue;
      const seg = findSegment(world, c.z);
      const curveSlow = c.style === 'latebraker' ? Math.abs(seg.curve) * 0.012 : Math.abs(seg.curve) * 0.03;
      let target = CFG.maxSpeed * c.base * (1 - curveSlow);
      // Personality: blocker weaves across the road; drafter surges behind you.
      if (c.style === 'blocker') {
        c.offset = clamp(Math.sin(world.raceTime * 0.9 + c.wobble) * 0.55, -0.65, 0.65);
        target *= 0.99;
      }
      if (c.style === 'drafter') {
        const behind = world.playerZ - c.z;
        if (behind > 0 && behind < SEG * 14) target *= 1.06;
      }
      if (c.style === 'steady') target *= 1 + Math.sin(world.raceTime * 0.4 + c.wobble) * 0.012;
      c.speed += clamp(target - c.speed, -CFG.brake * dt, CFG.accel * 0.8 * dt);
      c.brakeLight = Math.abs(seg.curve) >= 3 && c.speed > target * 1.02;
      c.z += c.speed * dt;
    }
  }

  function updateTraffic(dt) {
    const want = trafficDensity();
    let count = 0;
    for (const c of world.cars) if (c.kind === 'traffic') count += 1;
    // Recycle traffic that fell a full lap behind: back ahead, denser by lap.
    for (const c of world.cars) {
      if (c.kind !== 'traffic') continue;
      c.z += c.speed * dt;
      if (c.z < world.playerZ - SEG * 10) {
        c.z = world.playerZ + rng.range(SEG * 60, trackLength * 0.95);
        c.offset = rng.range(-0.62, 0.62);
        c.speed = rng.range(5200, 7600) * (world.lap === 3 ? 0.92 : 1);
        c.passed = false;
        c.nearMissed = false;
      }
    }
    while (count < want) {
      spawnTraffic(1, SEG * 80);
      count += 1;
    }
  }

  function position() {
    let pos = 1;
    for (const c of world.cars) if (c.kind === 'rival' && c.z > world.playerZ) pos += 1;
    return pos;
  }

  function gapTo(target) {
    // Seconds to the nearest rival ahead (positive) or behind (negative).
    let best = null;
    for (const c of world.cars) {
      if (c.kind !== 'rival') continue;
      const dz = c.z - world.playerZ;
      if (target === 'ahead' && dz > 0 && (best === null || dz < best)) best = dz;
      if (target === 'behind' && dz < 0 && (best === null || dz > best)) best = dz;
    }
    if (best === null) return null;
    const rel = Math.max(1200, Math.abs(world.playerSpeed - 9000));
    return best / rel;
  }

  return {
    world, resetRace, findSegment, position, gapTo,
    update(dt, playerSpeed) {
      world.raceTime += dt;
      updateRivals(dt, playerSpeed);
      updateTraffic(dt);
      const lapNow = Math.floor(world.playerZ / trackLength) + 1;
      if (lapNow !== world.lap && lapNow <= CFG.laps) {
        world.lap = lapNow;
        for (const z of world.zones) z.taken = false;
      }
      if (world.playerZ >= trackLength * CFG.laps && !world.finished) {
        world.finished = true;
        world.finishTime = world.raceTime;
      }
    },
  };
}
