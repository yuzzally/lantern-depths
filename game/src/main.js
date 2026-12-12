// Boot and the one loop for Lantern Depths. The world advances in fixed 1/60 s steps from the
// keyboard direction; clicks hit panel buttons first, otherwise they walk the keeper to the
// clicked explored tile. ?shot=cover|title|depth|victory stages a deterministic scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { createAudio } from './audio.js';
import { BEST_SCORE_KEY, BEST_TIME_KEY, DEFAULT_SEED, STEP_SECONDS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import {
  MODE_DEPTH_COMPLETE,
  MODE_PAUSED,
  MODE_PLAYING,
  MODE_TITLE,
  MODE_VICTORY,
  createWorld,
} from './world.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
world.stageDepth(0);
world.state.mode = MODE_TITLE;

let bestTime = readStoredNumber(BEST_TIME_KEY);
let bestScore = readStoredNumber(BEST_SCORE_KEY);
let announcedMode = '';

function readStoredNumber(key) {
  try {
    return Number.parseFloat(window.localStorage.getItem(key) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function storeNumber(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function extras() {
  return { muted: audio.muted, bestTime, bestScore };
}

function paint() {
  renderer.draw(world.state, world.exploredPercent(), extras());
}

/** Turn world events (wisp found, gate opened, sentinel catch...) into sound and status text. */
function drainWorldEvents() {
  for (const event of world.state.events.splice(0)) {
    if (event === 'step') audio.stepTick();
    else if (event.startsWith('wisp:')) audio.wispChime(Number(event.slice(5)));
    else if (event === 'gate-open') audio.gateOpenFanfare();
    else if (event === 'locked') audio.lockedBuzz();
    else if (event === 'sentinel') audio.sentinelThud();
    else if (event === 'depth-complete') audio.depthComplete();
    else if (event === 'victory') {
      audio.victoryArpeggio();
      if (bestTime === 0 || world.state.runTime < bestTime) {
        bestTime = world.state.runTime;
        storeNumber(BEST_TIME_KEY, bestTime);
      }
      if (world.state.score > bestScore) {
        bestScore = world.state.score;
        storeNumber(BEST_SCORE_KEY, bestScore);
      }
    }
  }
  if (world.state.mode !== announcedMode) {
    announcedMode = world.state.mode;
    status.textContent = {
      [MODE_TITLE]: 'Lantern Depths title screen. Press Enter to enter the maze.',
      [MODE_PLAYING]: 'Exploring the labyrinth. Find three firefly wisps to open the exit gate.',
      [MODE_PAUSED]: 'Paused.',
      [MODE_DEPTH_COMPLETE]: 'Depth cleared. Press Enter to descend.',
      [MODE_VICTORY]: 'You escaped all three depths.',
    }[announcedMode];
  }
}

function confirmAction() {
  audio.unlock();
  const mode = world.state.mode;
  if (mode === MODE_TITLE || mode === MODE_VICTORY) {
    if (mode === MODE_VICTORY) world.state.runNumber += 1;
    world.startRun();
    audio.click();
  } else if (mode === MODE_DEPTH_COMPLETE) {
    world.nextDepth();
    audio.click();
  } else if (mode === MODE_PAUSED) {
    world.togglePause();
  }
}

function handleAction(action) {
  audio.unlock();
  if (action === 'confirm') confirmAction();
  else if (action === 'pause') world.togglePause();
  else if (action === 'restart') world.restartDepth();
  else if (action === 'mute') audio.toggleMute();
}

function handleClick(x, y) {
  audio.unlock();
  const button = renderer.buttons.find(
    (candidate) => x >= candidate.x && x <= candidate.x + candidate.width && y >= candidate.y && y <= candidate.y + candidate.height,
  );
  if (button) {
    audio.click();
    if (button.id === 'start' || button.id === 'play-again' || button.id === 'next-depth') confirmAction();
    else if (button.id === 'resume') world.togglePause();
    else if (button.id === 'restart') world.restartDepth();
    return;
  }
  if (world.state.mode === MODE_PLAYING) {
    const tile = renderer.screenToTile(x, y);
    if (world.walkToTile(tile.x, tile.y)) audio.click();
  }
}

function runShot(name) {
  stageShot(name, world);
  let painted = 0;
  function paintFrame() {
    paint();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintFrame);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintFrame);
}

function runGame() {
  const input = createInput(canvas, VIEW_WIDTH, VIEW_HEIGHT);
  input.onAction(handleAction);
  input.onClick(handleClick);
  input.onAnyKey(() => audio.unlock());
  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    accumulator += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (accumulator >= STEP_SECONDS) {
      world.step(STEP_SECONDS, input.direction());
      accumulator -= STEP_SECONDS;
    }
    drainWorldEvents();
    paint();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Exposed for play-testing and screenshot staging: the live world and its staging helpers.
window.__game = {
  world,
  state: world.state,
  stageShot: (name) => {
    stageShot(name, world);
    paint();
  },
  paint,
};

const shot = params.get('shot');
if (shot) runShot(shot);
else runGame();
