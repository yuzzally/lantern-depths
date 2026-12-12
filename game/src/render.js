// All drawing: the moonlit labyrinth under lantern light, the golden exit gate, firefly wisps,
// stone sentinels, the keeper, a HUD with the run clock and step count, and a corner map that
// fills in tile by tile as the maze is explored. Pure canvas, no images, no fonts to load.

import {
  DEPTHS,
  HUD_HEIGHT,
  LANTERN_RADIUS_TILES,
  TILE_PIXELS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WISPS_PER_DEPTH,
  formatClock,
  ratingForTime,
} from './config.js';
import { isWall } from './maze.js';
import { tileHash } from './random.js';
import { MODE_DEPTH_COMPLETE, MODE_PAUSED, MODE_TITLE, MODE_VICTORY } from './world.js';

const GOLD = '#ffd166';
const PARCHMENT = '#f4ead2';
const INK = '#0b1026';

export function createRenderer(canvas) {
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const ctx = canvas.getContext('2d');
  const buttons = [];
  let camera = { x: 0, y: 0 };

  function fitCanvasToWindow() {
    const scale = Math.min(window.innerWidth / VIEW_WIDTH, window.innerHeight / VIEW_HEIGHT);
    canvas.style.width = `${Math.floor(VIEW_WIDTH * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW_HEIGHT * scale)}px`;
  }
  window.addEventListener('resize', fitCanvasToWindow);
  fitCanvasToWindow();

  /** Camera in tile units, centred on the keeper and clamped to the maze (maze-centred backdrop). */
  function updateCamera(state, backdropOnly) {
    const viewTilesX = VIEW_WIDTH / TILE_PIXELS;
    const viewTilesY = (VIEW_HEIGHT - HUD_HEIGHT) / TILE_PIXELS;
    const focusX = backdropOnly ? state.maze.columns / 2 : state.player.x;
    const focusY = backdropOnly ? state.maze.rows / 2 : state.player.y;
    camera.x = clamp(focusX - viewTilesX / 2, 0, Math.max(0, state.maze.columns - viewTilesX));
    camera.y = clamp(focusY - viewTilesY / 2, 0, Math.max(0, state.maze.rows - viewTilesY));
    if (state.maze.columns < viewTilesX) camera.x = (state.maze.columns - viewTilesX) / 2;
    if (state.maze.rows < viewTilesY) camera.y = (state.maze.rows - viewTilesY) / 2;
  }

  function tileToScreen(tileX, tileY) {
    return {
      x: (tileX - camera.x) * TILE_PIXELS,
      y: HUD_HEIGHT + (tileY - camera.y) * TILE_PIXELS,
    };
  }

  /** Inverse of tileToScreen, for click-to-walk. */
  function screenToTile(screenX, screenY) {
    return {
      x: Math.floor(screenX / TILE_PIXELS + camera.x),
      y: Math.floor((screenY - HUD_HEIGHT) / TILE_PIXELS + camera.y),
    };
  }

  function draw(state, exploredPercent, extras) {
    buttons.length = 0;
    const backdropOnly = state.mode === MODE_TITLE || state.mode === MODE_VICTORY;
    updateCamera(state, backdropOnly);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    drawMaze(state, !backdropOnly);
    if (!backdropOnly) {
      drawObjectiveChip(state);
      drawMinimap(state, exploredPercent);
      drawMessageToast(state);
      if (state.clock < state.penaltyFlashUntil) drawPenaltyFlash(state);
    }
    drawHud(state, extras);
    if (state.mode === MODE_TITLE) drawTitleScreen(state, extras);
    if (state.mode === MODE_PAUSED) drawPausePanel();
    if (state.mode === MODE_DEPTH_COMPLETE) drawDepthCompletePanel(state);
    if (state.mode === MODE_VICTORY) drawVictoryScreen(state, extras);
  }

  function drawMaze(state, withFog) {
    const depth = DEPTHS[state.depthIndex];
    const minTileX = Math.max(0, Math.floor(camera.x) - 1);
    const maxTileX = Math.min(state.maze.columns - 1, Math.ceil(camera.x + VIEW_WIDTH / TILE_PIXELS) + 1);
    const minTileY = Math.max(0, Math.floor(camera.y) - 1);
    const maxTileY = Math.min(state.maze.rows - 1, Math.ceil(camera.y + (VIEW_HEIGHT - HUD_HEIGHT) / TILE_PIXELS) + 1);
    for (let y = minTileY; y <= maxTileY; y += 1) {
      for (let x = minTileX; x <= maxTileX; x += 1) {
        if (isWall(state.maze, x, y)) drawWallTile(state, depth, x, y);
        else drawFloorTile(depth, x, y);
      }
    }
    drawEntranceMarker(state);
    drawExitGate(state);
    for (const wisp of state.wisps) if (!wisp.taken) drawWisp(state, wisp, withFog);
    for (const sentinel of state.sentinels) drawSentinel(state, sentinel, withFog);
    drawAutoWalkTrail(state);
    drawParticles(state);
    drawKeeper(state);
    if (withFog) drawLanternDarkness(state, minTileX, maxTileX, minTileY, maxTileY);
    else {
      ctx.fillStyle = 'rgba(5,8,24,0.36)';
      ctx.fillRect(0, HUD_HEIGHT, VIEW_WIDTH, VIEW_HEIGHT - HUD_HEIGHT);
    }
    if (state.gateOpen) drawExitLightBeam(state);
    drawAmbientFireflies(state);
  }

  function drawFloorTile(depth, x, y) {
    const { x: sx, y: sy } = tileToScreen(x, y);
    ctx.fillStyle = (x + y) % 2 === 0 ? depth.floorA : depth.floorB;
    ctx.fillRect(sx, sy, TILE_PIXELS + 1, TILE_PIXELS + 1);
    ctx.strokeStyle = 'rgba(10,14,34,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, TILE_PIXELS - 1, TILE_PIXELS - 1);
    const speckle = tileHash(x, y, 3);
    if (speckle > 0.55) {
      ctx.fillStyle = 'rgba(190,205,255,0.13)';
      ctx.beginPath();
      ctx.arc(sx + 8 + speckle * 30, sy + 10 + tileHash(x, y, 4) * 26, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (speckle < 0.16) {
      ctx.strokeStyle = 'rgba(8,10,26,0.4)';
      ctx.beginPath();
      ctx.moveTo(sx + 8, sy + TILE_PIXELS - 9);
      ctx.lineTo(sx + 20, sy + TILE_PIXELS - 17);
      ctx.lineTo(sx + 30, sy + TILE_PIXELS - 12);
      ctx.stroke();
    }
  }

  function drawWallTile(state, depth, x, y) {
    const { x: sx, y: sy } = tileToScreen(x, y);
    ctx.fillStyle = depth.wallFace;
    ctx.fillRect(sx, sy, TILE_PIXELS + 1, TILE_PIXELS + 1);
    const openAbove = !isWall(state.maze, x, y - 1);
    const openBelow = !isWall(state.maze, x, y + 1);
    if (openAbove) {
      ctx.fillStyle = depth.wallTop;
      ctx.fillRect(sx, sy, TILE_PIXELS + 1, 13);
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.fillRect(sx, sy, TILE_PIXELS + 1, 3);
      for (let i = 0; i < 3; i += 1) {
        const tuft = tileHash(x, y, 10 + i);
        ctx.fillStyle = depth.wallTop;
        ctx.beginPath();
        ctx.arc(sx + 8 + i * 15 + tuft * 6, sy + 4 + tuft * 4, 6 + tuft * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (openBelow) {
      ctx.fillStyle = depth.wallShade;
      ctx.fillRect(sx, sy + TILE_PIXELS - 9, TILE_PIXELS + 1, 9);
    }
    const stone = tileHash(x, y, 7);
    if (stone > 0.6) {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(sx + 6 + stone * 22, sy + 18 + tileHash(x, y, 8) * 16, 9, 5);
    }
  }

  function drawEntranceMarker(state) {
    const { x: sx, y: sy } = tileToScreen(state.entrance.x, state.entrance.y);
    ctx.strokeStyle = 'rgba(160,220,255,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(sx + 6, sy + 6, TILE_PIXELS - 12, TILE_PIXELS - 12);
    ctx.setLineDash([]);
  }

  function drawExitGate(state) {
    const { x: sx, y: sy } = tileToScreen(state.exit.x, state.exit.y);
    const centreX = sx + TILE_PIXELS / 2;
    const pulse = 0.75 + Math.sin(state.clock * 3.2) * 0.25;
    const glow = ctx.createRadialGradient(centreX, sy + TILE_PIXELS / 2, 4, centreX, sy + TILE_PIXELS / 2, 64);
    glow.addColorStop(0, state.gateOpen ? `rgba(255,209,102,${0.55 * pulse})` : 'rgba(255,209,102,0.16)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 42, sy - 42, TILE_PIXELS + 84, TILE_PIXELS + 84);
    // Two pillars and a lintel: the gate arch.
    ctx.fillStyle = state.gateOpen ? '#c9922e' : '#6b6f86';
    ctx.fillRect(sx + 3, sy + 8, 8, TILE_PIXELS - 8);
    ctx.fillRect(sx + TILE_PIXELS - 11, sy + 8, 8, TILE_PIXELS - 8);
    ctx.fillRect(sx + 1, sy + 2, TILE_PIXELS - 2, 9);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(centreX, sy + 6, 4, 0, Math.PI * 2);
    ctx.fill();
    if (state.gateOpen) {
      ctx.fillStyle = `rgba(255,236,170,${0.75 * pulse})`;
      ctx.fillRect(sx + 12, sy + 12, TILE_PIXELS - 24, TILE_PIXELS - 12);
    } else {
      ctx.strokeStyle = '#3c405a';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const barX = sx + 15 + i * 8;
        ctx.beginPath();
        ctx.moveTo(barX, sy + 12);
        ctx.lineTo(barX, sy + TILE_PIXELS - 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#2c3050';
      ctx.beginPath();
      ctx.arc(centreX, sy + TILE_PIXELS / 2 + 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(centreX, sy + TILE_PIXELS / 2 + 4, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    drawExitLabel(centreX, sy - 8, state.gateOpen);
  }

  function drawExitLabel(centreX, bottomY, open) {
    ctx.font = 'bold 15px system-ui, sans-serif';
    const label = open ? 'EXIT - OPEN' : 'EXIT';
    const width = ctx.measureText(label).width + 18;
    roundRect(centreX - width / 2, bottomY - 22, width, 22, 11);
    ctx.fillStyle = open ? GOLD : 'rgba(16,20,44,0.92)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = open ? '#3a2a05' : GOLD;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, centreX, bottomY - 10);
  }

  /** Once the gate opens its light pillar is visible over the whole maze: the way out, marked. */
  function drawExitLightBeam(state) {
    const { x: sx, y: sy } = tileToScreen(state.exit.x, state.exit.y);
    const centreX = sx + TILE_PIXELS / 2;
    if (centreX < -80 || centreX > VIEW_WIDTH + 80) return;
    const beam = ctx.createLinearGradient(0, HUD_HEIGHT, 0, sy + TILE_PIXELS);
    beam.addColorStop(0, 'rgba(255,209,102,0)');
    beam.addColorStop(1, 'rgba(255,209,102,0.34)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(centreX - 7, sy + 6);
    ctx.lineTo(centreX + 7, sy + 6);
    ctx.lineTo(centreX + 30, HUD_HEIGHT);
    ctx.lineTo(centreX - 30, HUD_HEIGHT);
    ctx.closePath();
    ctx.fill();
    drawExitLabel(centreX, Math.max(sy - 8, HUD_HEIGHT + 34), true);
  }

  function drawWisp(state, wisp, withFog) {
    if (withFog && !state.explored.has(wisp.tileY * state.maze.columns + wisp.tileX)) return;
    const { x: sx, y: sy } = tileToScreen(wisp.x, wisp.y);
    const bob = Math.sin(state.clock * 2.6 + wisp.phase) * 4;
    const flap = Math.sin(state.clock * 14 + wisp.phase) * 0.5;
    const halo = ctx.createRadialGradient(sx, sy + bob, 2, sx, sy + bob, 34);
    halo.addColorStop(0, 'rgba(255,224,138,0.65)');
    halo.addColorStop(1, 'rgba(255,224,138,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 34, sy + bob - 34, 68, 68);
    ctx.fillStyle = 'rgba(220,240,255,0.75)';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(sx, sy + bob);
      ctx.rotate(side * (0.5 + flap * 0.35));
      ctx.beginPath();
      ctx.ellipse(side * 10, -3, 10, 4.5, side * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(sx, sy + bob, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a6414';
    ctx.beginPath();
    ctx.arc(sx - 2.4, sy + bob - 1, 1.4, 0, Math.PI * 2);
    ctx.arc(sx + 2.4, sy + bob - 1, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSentinel(state, sentinel, withFog) {
    const tileX = Math.floor(sentinel.x);
    const tileY = Math.floor(sentinel.y);
    if (withFog && !state.explored.has(tileY * state.maze.columns + tileX)) return;
    const { x: sx, y: sy } = tileToScreen(sentinel.x, sentinel.y);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 17, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#59637e';
    roundRect(sx - 13, sy - 8, 26, 26, 7);
    ctx.fill();
    ctx.fillStyle = '#6d7794';
    roundRect(sx - 10, sy - 22, 20, 17, 6);
    ctx.fill();
    ctx.fillStyle = '#454e68';
    ctx.fillRect(sx - 15, sy + 15, 30, 5);
    const eyeGlow = 0.7 + Math.sin(state.clock * 4 + sentinel.seedOffset) * 0.3;
    ctx.fillStyle = `rgba(120,230,255,${eyeGlow})`;
    ctx.beginPath();
    ctx.arc(sx - 4.5, sy - 14, 2.6, 0, Math.PI * 2);
    ctx.arc(sx + 4.5, sy - 14, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,26,48,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy + 2);
    ctx.lineTo(sx - 2, sy + 9);
    ctx.lineTo(sx - 6, sy + 15);
    ctx.stroke();
  }

  function drawKeeper(state) {
    const player = state.player;
    if (state.clock < player.invulnerableUntil && Math.floor(state.clock * 10) % 2 === 0) return;
    const { x: sx, y: sy } = tileToScreen(player.x, player.y);
    const bob = player.moving ? Math.abs(Math.sin(state.clock * 11)) * 3 : Math.sin(state.clock * 2.2) * 1.2;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 16, 13, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#46639f';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 14 - bob);
    ctx.quadraticCurveTo(sx + 14, sy + 2 - bob, sx + 11, sy + 16);
    ctx.quadraticCurveTo(sx, sy + 20, sx - 11, sy + 16);
    ctx.quadraticCurveTo(sx - 14, sy + 2 - bob, sx, sy - 14 - bob);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy + 13);
    ctx.quadraticCurveTo(sx, sy + 17, sx + 9, sy + 13);
    ctx.stroke();
    // Hood and face.
    ctx.fillStyle = '#2c4470';
    ctx.beginPath();
    ctx.arc(sx, sy - 11 - bob, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#101830';
    ctx.beginPath();
    ctx.arc(sx + player.facingX * 2.5, sy - 10 - bob + player.facingY * 2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.arc(sx + player.facingX * 3 - 2.6, sy - 11 - bob, 1.5, 0, Math.PI * 2);
    ctx.arc(sx + player.facingX * 3 + 2.6, sy - 11 - bob, 1.5, 0, Math.PI * 2);
    ctx.fill();
    // The lantern, held toward the facing direction.
    const lanternX = sx + player.facingX * 15 + (player.facingY !== 0 ? 9 : 0);
    const lanternY = sy + 2 - bob + player.facingY * 8;
    ctx.strokeStyle = '#0e1430';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sx + player.facingX * 6, sy - 2 - bob);
    ctx.lineTo(lanternX, lanternY - 7);
    ctx.stroke();
    ctx.fillStyle = '#2a2f4a';
    roundRect(lanternX - 5.5, lanternY - 7, 11, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    roundRect(lanternX - 3.5, lanternY - 4.5, 7, 9, 2);
    ctx.fill();
  }

  function drawAutoWalkTrail(state) {
    if (state.autoWalkPath.length === 0) return;
    ctx.fillStyle = 'rgba(255,209,102,0.75)';
    for (const waypoint of state.autoWalkPath) {
      const { x: sx, y: sy } = tileToScreen(waypoint.x + 0.5, waypoint.y + 0.5);
      ctx.beginPath();
      ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      const { x: sx, y: sy } = tileToScreen(particle.x, particle.y);
      ctx.globalAlpha = Math.max(0, 1 - particle.age / particle.life);
      ctx.fillStyle = particle.colour;
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Fog of war: unseen tiles near-black, explored tiles dim, lantern radius warm and clear. */
  function drawLanternDarkness(state, minTileX, maxTileX, minTileY, maxTileY) {
    for (let y = minTileY; y <= maxTileY; y += 1) {
      for (let x = minTileX; x <= maxTileX; x += 1) {
        const { x: sx, y: sy } = tileToScreen(x, y);
        const seen = state.explored.has(y * state.maze.columns + x);
        const distance = Math.hypot(x + 0.5 - state.player.x, y + 0.5 - state.player.y);
        let alpha;
        if (!seen) alpha = 0.86;
        else if (distance < 2.1) alpha = 0;
        else alpha = Math.min(0.32, (distance - 2.1) / (LANTERN_RADIUS_TILES - 2.1)) * 0.32;
        if (alpha <= 0.01) continue;
        ctx.fillStyle = `rgba(4,6,20,${alpha})`;
        ctx.fillRect(sx, sy, TILE_PIXELS + 1, TILE_PIXELS + 1);
      }
    }
    const { x: px, y: py } = tileToScreen(state.player.x, state.player.y);
    const glowRadius = LANTERN_RADIUS_TILES * TILE_PIXELS;
    const glow = ctx.createRadialGradient(px, py, 10, px, py, glowRadius);
    glow.addColorStop(0, 'rgba(255,196,96,0.30)');
    glow.addColorStop(0.55, 'rgba(255,170,80,0.12)');
    glow.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = glow;
    ctx.fillRect(px - glowRadius, py - glowRadius, glowRadius * 2, glowRadius * 2);
    ctx.globalCompositeOperation = 'source-over';
    const vignette = ctx.createRadialGradient(
      VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.42,
      VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.95,
    );
    vignette.addColorStop(0, 'rgba(2,4,14,0)');
    vignette.addColorStop(1, 'rgba(2,4,14,0.32)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, HUD_HEIGHT, VIEW_WIDTH, VIEW_HEIGHT - HUD_HEIGHT);
  }

  function drawAmbientFireflies(state) {
    ctx.fillStyle = 'rgba(255,232,160,0.8)';
    for (let i = 0; i < 26; i += 1) {
      const seedX = tileHash(i, state.depthIndex, 21);
      const seedY = tileHash(i, state.depthIndex, 22);
      const wx = camera.x + seedX * (VIEW_WIDTH / TILE_PIXELS);
      const wy = camera.y + seedY * ((VIEW_HEIGHT - HUD_HEIGHT) / TILE_PIXELS);
      if (Math.hypot(wx - state.player.x, wy - state.player.y) > LANTERN_RADIUS_TILES) continue;
      const { x: sx, y: sy } = tileToScreen(
        wx + Math.sin(state.clock * 0.7 + i * 1.7) * 0.35,
        wy + Math.cos(state.clock * 0.55 + i * 2.3) * 0.3,
      );
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(state.clock * 1.8 + i * 2.9));
      ctx.globalAlpha = twinkle;
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state, extras) {
    const bar = ctx.createLinearGradient(0, 0, 0, HUD_HEIGHT);
    bar.addColorStop(0, '#18224a');
    bar.addColorStop(1, '#101736');
    ctx.fillStyle = bar;
    ctx.fillRect(0, 0, VIEW_WIDTH, HUD_HEIGHT);
    ctx.fillStyle = GOLD;
    ctx.fillRect(0, HUD_HEIGHT - 2, VIEW_WIDTH, 2);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    drawLanternIcon(30, 32, 1);
    ctx.fillStyle = PARCHMENT;
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText('LANTERN DEPTHS', 52, 24);
    ctx.fillStyle = '#9fb0dd';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(DEPTHS[state.depthIndex].name.toUpperCase(), 53, 45);

    const items = [
      { label: 'DEPTH', value: `${state.depthIndex + 1} / ${DEPTHS.length}`, x: 360 },
      { label: 'TIME', value: formatClock(state.runTime), x: 470 },
      { label: 'STEPS', value: String(state.steps), x: 620 },
      { label: 'SCORE', value: String(state.score), x: 730 },
    ];
    for (const item of items) {
      ctx.fillStyle = '#8fa3d8';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(item.label, item.x, 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 27px system-ui, sans-serif';
      ctx.fillText(item.value, item.x, 42);
    }
    // Wisp pips: filled gold once collected.
    ctx.fillStyle = '#8fa3d8';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('FIREFLY WISPS', 860, 18);
    for (let i = 0; i < WISPS_PER_DEPTH; i += 1) {
      const cx = 876 + i * 34;
      const found = i < state.wispsCollected;
      if (found) {
        const halo = ctx.createRadialGradient(cx, 42, 2, cx, 42, 17);
        halo.addColorStop(0, 'rgba(255,224,138,0.7)');
        halo.addColorStop(1, 'rgba(255,224,138,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(cx - 17, 25, 34, 34);
      }
      ctx.fillStyle = found ? '#ffe08a' : 'rgba(150,165,210,0.35)';
      ctx.beginPath();
      ctx.arc(cx, 42, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`${state.wispsCollected}/${WISPS_PER_DEPTH}`, 972, 42);
    ctx.fillStyle = '#8fa3d8';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(extras.muted ? 'M: SOUND OFF' : 'M: SOUND ON', VIEW_WIDTH - 18, 20);
    ctx.fillText('P PAUSE - R RESTART', VIEW_WIDTH - 18, 42);
    ctx.textAlign = 'left';
  }

  function drawLanternIcon(cx, cy, scale) {
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 22 * scale);
    halo.addColorStop(0, 'rgba(255,209,102,0.65)');
    halo.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - 22 * scale, cy - 22 * scale, 44 * scale, 44 * scale);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2 * scale;
    roundRect(cx - 7 * scale, cy - 10 * scale, 14 * scale, 20 * scale, 4 * scale);
    ctx.stroke();
    ctx.fillStyle = '#ffe6a8';
    roundRect(cx - 4 * scale, cy - 6 * scale, 8 * scale, 12 * scale, 3 * scale);
    ctx.fill();
  }

  function drawObjectiveChip(state) {
    const text = state.gateOpen
      ? 'GATE OPEN - reach the golden EXIT'
      : `Find ${WISPS_PER_DEPTH} firefly wisps to open the gate (${state.wispsCollected}/${WISPS_PER_DEPTH})`;
    ctx.font = 'bold 16px system-ui, sans-serif';
    const width = ctx.measureText(text).width + 34;
    roundRect(14, VIEW_HEIGHT - 50, width, 34, 17);
    ctx.fillStyle = state.gateOpen ? 'rgba(90,64,8,0.92)' : 'rgba(13,18,42,0.9)';
    ctx.fill();
    ctx.strokeStyle = state.gateOpen ? GOLD : 'rgba(159,176,221,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = state.gateOpen ? '#ffe9b0' : PARCHMENT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 31, VIEW_HEIGHT - 32);
  }

  /** The corner map: only explored tiles are drawn, so it visibly fills as you explore. */
  function drawMinimap(state, exploredPercent) {
    const panelWidth = 272;
    const panelHeight = 206;
    const panelX = VIEW_WIDTH - panelWidth - 14;
    const panelY = HUD_HEIGHT + 12;
    roundRect(panelX, panelY, panelWidth, panelHeight, 14);
    ctx.fillStyle = 'rgba(10,14,36,0.93)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('MAP', panelX + 16, panelY + 20);
    ctx.fillStyle = PARCHMENT;
    ctx.textAlign = 'right';
    ctx.fillText(`${exploredPercent}% explored`, panelX + panelWidth - 16, panelY + 20);
    ctx.textAlign = 'left';

    const mapX = panelX + 14;
    const mapY = panelY + 36;
    const mapWidth = panelWidth - 28;
    const mapHeight = panelHeight - 50;
    const cell = Math.min(mapWidth / state.maze.columns, mapHeight / state.maze.rows);
    const originX = mapX + (mapWidth - cell * state.maze.columns) / 2;
    const originY = mapY + (mapHeight - cell * state.maze.rows) / 2;
    ctx.fillStyle = '#0d1230';
    ctx.fillRect(originX, originY, cell * state.maze.columns, cell * state.maze.rows);
    for (let y = 0; y < state.maze.rows; y += 1) {
      for (let x = 0; x < state.maze.columns; x += 1) {
        if (!state.explored.has(y * state.maze.columns + x)) continue;
        ctx.fillStyle = isWall(state.maze, x, y) ? '#3d4c78' : '#8fd8c8';
        ctx.fillRect(originX + x * cell, originY + y * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
    for (const wisp of state.wisps) {
      if (wisp.taken || !state.explored.has(wisp.tileY * state.maze.columns + wisp.tileX)) continue;
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath();
      ctx.arc(originX + wisp.x * cell, originY + wisp.y * cell, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.exitSeen || state.gateOpen) {
      const ex = originX + (state.exit.x + 0.5) * cell;
      const ey = originY + (state.exit.y + 0.5) * cell;
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(ex, ey, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a5410';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 3.4, ey - 3.4);
      ctx.lineTo(ex + 3.4, ey + 3.4);
      ctx.moveTo(ex + 3.4, ey - 3.4);
      ctx.lineTo(ex - 3.4, ey + 3.4);
      ctx.stroke();
    }
    const playerX = originX + state.player.x * cell;
    const playerY = originY + state.player.y * cell;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(playerX, playerY, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.arc(playerX, playerY, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMessageToast(state) {
    if (!state.message || state.clock > state.messageUntil) return;
    ctx.font = 'bold 19px system-ui, sans-serif';
    const width = Math.min(VIEW_WIDTH - 80, ctx.measureText(state.message).width + 44);
    const x = (VIEW_WIDTH - width) / 2;
    const y = VIEW_HEIGHT - 112;
    roundRect(x, y, width, 42, 21);
    ctx.fillStyle = 'rgba(12,16,40,0.94)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PARCHMENT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.message, VIEW_WIDTH / 2, y + 22);
    ctx.textAlign = 'left';
  }

  function drawPenaltyFlash(state) {
    const remaining = state.penaltyFlashUntil - state.clock;
    ctx.fillStyle = `rgba(190,40,40,${Math.min(0.22, remaining * 0.16)})`;
    ctx.fillRect(0, HUD_HEIGHT, VIEW_WIDTH, VIEW_HEIGHT - HUD_HEIGHT);
    ctx.fillStyle = '#ffb3a7';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('+10s', VIEW_WIDTH / 2, HUD_HEIGHT + 64);
    ctx.textAlign = 'left';
  }

  function drawButton(id, x, y, width, height, label) {
    roundRect(x, y, width, height, height / 2);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.strokeStyle = '#9a6d14';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#3a2a05';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + width / 2, y + height / 2 + 1);
    ctx.textAlign = 'left';
    buttons.push({ id, x, y, width, height });
  }

  function drawPanel(x, y, width, height) {
    roundRect(x, y, width, height, 22);
    ctx.fillStyle = 'rgba(13,18,44,0.96)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  function drawTitleScreen(state, extras) {
    const panelWidth = 760;
    const panelHeight = 512;
    const x = (VIEW_WIDTH - panelWidth) / 2;
    const y = HUD_HEIGHT + 52;
    drawPanel(x, y, panelWidth, panelHeight);
    drawLanternIcon(VIEW_WIDTH / 2, y + 62, 1.7);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PARCHMENT;
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('LANTERN DEPTHS', VIEW_WIDTH / 2, y + 128);
    ctx.fillStyle = GOLD;
    ctx.font = 'italic 21px Georgia, serif';
    ctx.fillText('Three moonlit labyrinths. One lantern. Find the way out.', VIEW_WIDTH / 2, y + 166);
    ctx.fillStyle = '#d7def5';
    ctx.font = '19px system-ui, sans-serif';
    const lines = [
      'Each depth hides 3 firefly wisps in its dead ends.',
      'Collect them all to open the golden EXIT gate, then escape.',
      'Your map fills in as you explore. The run is timed and counted.',
      'Stone sentinels patrol the deeper maze: caught means +10 seconds.',
    ];
    lines.forEach((line, index) => ctx.fillText(line, VIEW_WIDTH / 2, y + 208 + index * 30));
    ctx.fillStyle = '#9fb0dd';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('WASD / ARROWS move   -   CLICK an explored tile to walk there', VIEW_WIDTH / 2, y + 344);
    ctx.fillText('P pause   -   R restart depth   -   M sound', VIEW_WIDTH / 2, y + 372);
    if (extras.bestTime > 0) {
      ctx.fillStyle = GOLD;
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(
        `Best escape: ${formatClock(extras.bestTime)}   -   Best score: ${extras.bestScore}`,
        VIEW_WIDTH / 2,
        y + 404,
      );
    }
    drawButton('start', VIEW_WIDTH / 2 - 150, y + 424, 300, 56, 'ENTER THE MAZE');
    ctx.fillStyle = '#8fa3d8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('or press Enter', VIEW_WIDTH / 2, y + 496);
    ctx.textAlign = 'left';
    void state;
  }

  function drawPausePanel() {
    const width = 460;
    const height = 300;
    const x = (VIEW_WIDTH - width) / 2;
    const y = (VIEW_HEIGHT - height) / 2 + 20;
    drawPanel(x, y, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PARCHMENT;
    ctx.font = 'bold 42px Georgia, serif';
    ctx.fillText('PAUSED', VIEW_WIDTH / 2, y + 64);
    ctx.fillStyle = '#d7def5';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('The lantern waits. The clock is stopped.', VIEW_WIDTH / 2, y + 108);
    drawButton('resume', VIEW_WIDTH / 2 - 130, y + 140, 260, 52, 'RESUME (P)');
    drawButton('restart', VIEW_WIDTH / 2 - 130, y + 208, 260, 52, 'RESTART DEPTH (R)');
    ctx.textAlign = 'left';
  }

  function drawDepthCompletePanel(state) {
    const result = state.lastDepthResult;
    const width = 560;
    const height = 392;
    const x = (VIEW_WIDTH - width) / 2;
    const y = (VIEW_HEIGHT - height) / 2 + 24;
    drawPanel(x, y, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText('DEPTH CLEARED', VIEW_WIDTH / 2, y + 56);
    ctx.fillStyle = PARCHMENT;
    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillText(DEPTHS[state.depthIndex].name, VIEW_WIDTH / 2, y + 94);
    drawStatRows(x + 90, y + 132, width - 180, [
      ['Depth time', formatClock(result.time)],
      ['Steps', String(result.steps)],
      ['Map explored', `${result.explored}%`],
      ['Clear bonus', `+${result.bonus}`],
      ['Run so far', `${formatClock(state.runTime)} - ${state.steps} steps - ${state.score} pts`],
    ]);
    drawButton('next-depth', VIEW_WIDTH / 2 - 160, y + 306, 320, 54, `DESCEND TO DEPTH ${state.depthIndex + 2}`);
    ctx.fillStyle = '#8fa3d8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('or press Enter', VIEW_WIDTH / 2, y + 374);
    ctx.textAlign = 'left';
  }

  function drawVictoryScreen(state, extras) {
    const width = 680;
    const height = 520;
    const x = (VIEW_WIDTH - width) / 2;
    const y = HUD_HEIGHT + 48;
    drawPanel(x, y, width, height);
    drawLanternIcon(VIEW_WIDTH / 2, y + 54, 1.5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 50px Georgia, serif';
    ctx.fillText('YOU ESCAPED', VIEW_WIDTH / 2, y + 116);
    ctx.fillStyle = PARCHMENT;
    ctx.font = 'italic 21px Georgia, serif';
    ctx.fillText(`Rating: ${ratingForTime(state.runTime)}`, VIEW_WIDTH / 2, y + 154);
    drawStatRows(x + 110, y + 186, width - 220, [
      ['Total time', formatClock(state.runTime)],
      ['Total steps', String(state.steps)],
      ['Firefly wisps', `${WISPS_PER_DEPTH * DEPTHS.length} / ${WISPS_PER_DEPTH * DEPTHS.length}`],
      ['Final score', String(state.score)],
      ['Best escape', extras.bestTime > 0 ? formatClock(extras.bestTime) : formatClock(state.runTime)],
    ]);
    drawButton('play-again', VIEW_WIDTH / 2 - 150, y + 404, 300, 56, 'PLAY AGAIN');
    ctx.fillStyle = '#8fa3d8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('or press Enter - a new run grows new mazes', VIEW_WIDTH / 2, y + 484);
    ctx.textAlign = 'left';
  }

  function drawStatRows(x, y, width, rows) {
    rows.forEach(([label, value], index) => {
      const rowY = y + index * 34;
      ctx.fillStyle = '#9fb0dd';
      ctx.font = '17px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, x, rowY);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(value, x + width, rowY);
    });
    ctx.textAlign = 'left';
  }

  function roundRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  return { draw, screenToTile, buttons };
}
