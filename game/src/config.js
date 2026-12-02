// NITRO NEON — tuning and palette. One job: every number the game uses.
export const CFG = {
  viewW: 1280,
  viewH: 720,
  // Pseudo-3D road
  segLen: 200,
  roadWidth: 2300,
  camHeight: 1080,
  camDepth: 0.84,
  drawDist: 190,
  roadLanes: 3,
  // Race
  laps: 3,
  lapTimeLimit: 95,
  maxSpeed: 13200, // world units / s at full throttle
  accel: 6200,
  brake: 15000,
  offRoadDecel: 9000,
  offRoadLimit: 5200,
  steer: 2.35,
  centrifugal: 0.32,
  nitroBoost: 5200,
  nitroMax: 100,
  nitroDrain: 34,
  nitroRegen: 7,
  heatMax: 100,
  heatGain: 26,
  heatCool: 15,
  overheatPenalty: 4200, // speed cap while overheated
  gripBase: 1.0,
  gripRain: 0.72,
  // Scoring
  nearMissPoints: 250,
  overtakePoints: 150,
  pickupPoints: 100,
  lapBonus: 1000,
  positionBonus: [5000, 3500, 2500, 1800, 1200, 800, 500, 300],
  // Lives
  credits: 3,
};

// Neon night palette — deep blue/purple road, pink/cyan light.
export const PAL = {
  skyTop: '#070312',
  skyMid: '#160a33',
  skyLow: '#3b1157',
  horizonGlow: '#ff2e88',
  moon: '#ffe9f6',
  roadDark: '#221338',
  roadLight: '#2e1c54',
  edgePink: '#ff2e88',
  edgeCyan: '#22e6ff',
  line: '#e8f6ff',
  grassDark: '#0b0620',
  grassLight: '#120a2e',
  fog: '#2a1050',
  hudBg: 'rgba(8,4,24,0.72)',
  hudPink: '#ff2e88',
  hudCyan: '#22e6ff',
  hudGold: '#ffd23e',
  hudWhite: '#f4f6ff',
  hudDim: '#9aa3c7',
  danger: '#ff3b30',
  good: '#37ffa4',
};

// The eight rivals: name, colour, personality tag shown on the position bar.
export const RIVALS = [
  { name: 'VEX', color: '#ff2e88', style: 'blocker', base: 0.985 },
  { name: 'GHOST', color: '#22e6ff', style: 'drafter', base: 0.975 },
  { name: 'MIRA', color: '#ffd23e', style: 'latebraker', base: 0.965 },
  { name: 'JOLT', color: '#7c5cff', style: 'steady', base: 0.95 },
  { name: 'NOVA', color: '#37ffa4', style: 'steady', base: 0.935 },
  { name: 'ONYX', color: '#ff7a1a', style: 'blocker', base: 0.92 },
  { name: 'LUMEN', color: '#ff5ce1', style: 'drafter', base: 0.905 },
  { name: 'PIXL', color: '#8ef0ff', style: 'latebraker', base: 0.89 },
];

// Player car colours.
export const PLAYER_COLORS = { body: '#ff2e88', dark: '#a3124d', glow: '#ff5ca8', trim: '#22e6ff' };

// Neon roadside sign texts, cycled along the track.
export const SIGNS = [
  { text: 'NITRO', color: '#ff2e88' },
  { text: 'NEON GP', color: '#22e6ff' },
  { text: 'MIDNIGHT', color: '#ffd23e' },
  { text: 'TURBO', color: '#37ffa4' },
  { text: '24H RAMEN', color: '#ff7a1a' },
  { text: 'DRIFT', color: '#7c5cff' },
  { text: 'PIT STOP', color: '#ff5ce1' },
  { text: 'NEON CITY', color: '#22e6ff' },
];

// Track plan: [length in segments, curve, hill] — one lap of the neon circuit.
export const TRACK_PLAN = [
  [40, 0, 0],
  [25, 2, 6],
  [25, -3, -4],
  [30, 0, 8],
  [20, 4, 0],
  [25, -2, -8],
  [35, 0, 0],
  [20, -4, 5],
  [25, 3, -5],
  [30, 0, 0],
  [15, -2, 10],
  [25, 2, -6],
  [30, 0, 0],
];
