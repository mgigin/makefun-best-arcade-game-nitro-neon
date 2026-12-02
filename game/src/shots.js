// NITRO NEON — screenshot staging. One job: pose the game for each capture.
// ?shot=title | action | rain | end — each sets a real, playable state and
// raises window.__shotReady when the frame is settled. The game itself is
// never faked: shots are reached by playing (or by placing the same state
// the player reaches by racing).
import { CFG } from './config.js';

export function parseShot() {
  const q = new URLSearchParams(window.location.search);
  return { shot: q.get('shot') || '', seed: Number(q.get('seed') || 7) };
}

function rivalNear(game, dz, offset, name) {
  const cars = game.race.world.cars;
  const r = cars.find((c) => c.kind === 'rival' && c.name === name);
  if (r) {
    r.z = game.totalDistance + dz;
    r.offset = offset;
    r.speed = game.speed * 0.92;
  }
}

function trafficNear(game, dz, offset) {
  const cars = game.race.world.cars;
  const t = cars.find((c) => c.kind === 'traffic');
  if (t) {
    t.z = game.totalDistance + dz;
    t.offset = offset;
    t.speed = game.speed * 0.55;
  }
}

export function applyShot(game, mode) {
  const SEG = CFG.segLen;
  if (mode === 'title') {
    game.phase = 'title';
    game.autopilot = true;
    game.speed = 8800;
    return 1200;
  }
  if (mode === 'action') {
    // Epic overtake: full boost past a rival, sparks flying, near-miss text up.
    game.startRace();
    game.totalDistance = game.race.world.trackLength * 1.18;
    game.position = game.totalDistance % game.race.world.trackLength;
    game.race.world.playerZ = game.totalDistance;
    game.race.world.lap = 2;
    game.lapStartTime = 60;
    game.raceTime = 96;
    game.speed = CFG.maxSpeed * 0.97;
    game.boosting = true;
    game.nitro = 62;
    game.heat = 58;
    game.score = 18450;
    game.combo = 3;
    game.nearMisses = 5;
    game.overtakes = 4;
    rivalNear(game, SEG * 4, -0.55, 'VEX');
    trafficNear(game, SEG * 18, 0.62);
    game.addFloater('NEAR MISS +250', 640, 400, '#ffd23e', 30);
    game.bigCallout = { text: 'OVERTAKE!', color: '#22e6ff', t: 3 };
    game.spawnSparks(430, 640, 10, '#ffd23e');
    game.spawnSparks(850, 650, 8, '#22e6ff');
    game.warning = '⚠ TRAFFIC AHEAD';
    game.warningColor = '#ffd23e';
    game.rainCount = 90;
    return 1400;
  }
  if (mode === 'rain') {
    // Final lap in the rain: P2, chasing the leader, heavy spray.
    game.startRace();
    game.totalDistance = game.race.world.trackLength * 2.32;
    game.position = game.totalDistance % game.race.world.trackLength;
    game.race.world.playerZ = game.totalDistance;
    game.race.world.lap = 3;
    game.lapStartTime = 170;
    game.raceTime = 188;
    game.speed = CFG.maxSpeed * 0.88;
    game.nitro = 34;
    game.heat = 71;
    game.score = 31200;
    game.combo = 2;
    game.nearMisses = 9;
    game.overtakes = 7;
    rivalNear(game, SEG * 5.5, 0.1, 'GHOST');
    trafficNear(game, SEG * 20, -0.62);
    game.addFloater('SLIPSTREAM +NITRO', 640, 400, '#22e6ff', 24);
    game.bigCallout = { text: 'DRAFTING!', color: '#37ffa4', t: 3 };
    game.warning = '⚠ SHARP TURN — BRAKE';
    game.warningColor = '#ff3b30';
    game.rainCount = 190;
    game.lapFlash = 1.6;
    return 1400;
  }
  if (mode === 'end') {
    // Game over: a P1 win with the final score front and centre.
    game.startRace();
    game.nearMisses = 11;
    game.overtakes = 9;
    game.race.world.lap = 3;
    game.finishRace(1, { score: 48750, time: 214.36, nearMisses: 11, overtakes: 9, posBonus: 5000, lapBonus: 2000, riskBonus: 4250 });
    return 900;
  }
  return 0;
}
