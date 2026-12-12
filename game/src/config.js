// Lantern Depths: every tuning number in one place. The keeper carries a lantern through three
// moonlit labyrinths; each depth hides three firefly wisps that unlock the golden exit gate.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const TILE_PIXELS = 46;
export const HUD_HEIGHT = 64;
export const STEP_SECONDS = 1 / 60;
export const DEFAULT_SEED = 20261212;

export const PLAYER_SPEED_TILES = 4.4;
export const PLAYER_RADIUS_TILES = 0.32;
export const LANTERN_RADIUS_TILES = 4.6;
export const REVEAL_RADIUS_TILES = 4.4;
export const SENTINEL_SPEED_TILES = 1.55;
export const SENTINEL_CATCH_TILES = 0.58;
export const SENTINEL_PENALTY_SECONDS = 10;
export const WISP_PICKUP_TILES = 0.62;
export const WISPS_PER_DEPTH = 3;
export const WISP_SCORE = 150;

export const DEPTHS = [
  {
    name: 'Depth I - The Hedge Gate',
    shortName: 'DEPTH 1/3',
    columns: 25,
    rows: 17,
    loops: 5,
    sentinels: 0,
    wallTop: '#3fae8c',
    wallFace: '#22755f',
    wallShade: '#155243',
    floorA: '#33406e',
    floorB: '#2c3862',
    accent: '#ffd166',
  },
  {
    name: 'Depth II - The Stone Hollow',
    shortName: 'DEPTH 2/3',
    columns: 31,
    rows: 21,
    loops: 8,
    sentinels: 1,
    wallTop: '#6393cf',
    wallFace: '#40679c',
    wallShade: '#2b4a73',
    floorA: '#363d6e',
    floorB: '#2f3562',
    accent: '#ffd166',
  },
  {
    name: 'Depth III - The Moon Vault',
    shortName: 'DEPTH 3/3',
    columns: 37,
    rows: 25,
    loops: 12,
    sentinels: 2,
    wallTop: '#8d77c9',
    wallFace: '#5d4c96',
    wallShade: '#40336e',
    floorA: '#3a3568',
    floorB: '#332e5c',
    accent: '#ffd166',
  },
];

export const BEST_TIME_KEY = 'lantern-depths-best-time';
export const BEST_SCORE_KEY = 'lantern-depths-best-score';

/** Format seconds as mm:ss.t, the run clock shown in the HUD. */
export function formatClock(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = Math.floor(safe % 60);
  const tenth = Math.floor((safe * 10) % 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenth}`;
}

/** Rating word for a finished run, by total time. */
export function ratingForTime(totalSeconds) {
  if (totalSeconds <= 240) return 'Moonlit Master';
  if (totalSeconds <= 360) return 'Lantern Keeper';
  if (totalSeconds <= 540) return 'Steady Wanderer';
  return 'Out of the Dark';
}
