// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, victory and game over.
//
// ?seed=N fixes the sector. ?shot=start|play|scan|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom, hashSeed } from './random.js';
import { createWorld, EVENT_DOCK, EVENT_HIT, EVENT_OVER, EVENT_RELIC, EVENT_SCAN, EVENT_SURVEY, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, ACTION_SURVEY, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedText = params.get('seed') ?? '';
const seed = seedText === '' ? Math.floor(Math.random() * 4294967296)
  : (/^-?\d+$/.test(seedText) ? (Number.parseInt(seedText, 10) >>> 0) : hashSeed(seedText));

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lowFuelWarned = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each find.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    lowFuelWarned = false;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Recover 3 relic fragments, then dock at Port Meridian.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won
      ? `Chart complete. Score ${world.state.score}. Best ${best}.`
      : `Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_SURVEY) audio.collect();
    if (events & EVENT_RELIC) audio.relic();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_WIN) audio.win();
    if (events & EVENT_OVER) endGame(Boolean(events & EVENT_WIN));
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { tx: 0, ty: 0, scan: false, survey: false }, true);
      return;
    }
    const thrust = input.thrust();
    const click = input.takeClick();
    if (click !== null && screen === SCREEN_PLAY) {
      const point = renderer.toSector(click.x, click.y);
      world.state.course = point;
    }
    const events = world.step(STEP, {
      tx: thrust.x,
      ty: thrust.y,
      scan: false,
      survey: false,
    }, false);
    handleEvents(events);
    if (!lowFuelWarned && world.state.fuel < 25 && world.state.fuel > 0) {
      lowFuelWarned = true;
      audio.alarm();
      announce('Low fuel. Find a station.');
    }
    if (world.state.fuel >= 25) lowFuelWarned = false;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) {
      handleEvents(world.step(0, { tx: 0, ty: 0, scan: true, survey: false }, false));
    } else if (actions & ACTION_SURVEY && screen === SCREEN_PLAY) {
      handleEvents(world.step(0, { tx: 0, ty: 0, scan: false, survey: true }, false));
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Farlight, a cartographer’s voyage. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
