// The game's rules and state, with no drawing and no browser in it: a seeded
// sector of star systems, the survey ship, fuel and hull, scanning and
// surveying, discoveries, and the win and lose conditions. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound.

import {
  DAMAGE, FIELD, FUEL, HULL, PLANET_KINDS, RANGES, RELICS_TO_WIN,
  SCORE, SHIP, SYSTEM_COUNT, SYSTEM_NAMES,
} from './config.js';
import { applyThrust, canWorkSite, integrateShip, speedOf } from './ship.js';
import { resolveScan, resolveSurvey } from './events.js';
import { pushLog } from './ui.js';

export const EVENT_SCAN = 1;
export const EVENT_SURVEY = 2;
export const EVENT_HIT = 4;
export const EVENT_RELIC = 8;
export const EVENT_DOCK = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;

const ROMAN = ['I', 'II', 'III', 'IV'];
const STAR_COLOURS = ['#ffd166', '#ffb703', '#f4f1de', '#a8d8ff', '#ff9f68', '#e0aaff'];
const KIND_KEYS = Object.keys(PLANET_KINDS);

/** A site's contents: what a survey brings home (zero means none). */
function emptyContents() {
  return { minerals: 0, data: 0, relic: false, fuel: 0 };
}

/** Build one planet for a system, with a kind and something worth finding. */
function makePlanet(rng, systemName, index, systemX, systemY) {
  const kind = rng.pick(KIND_KEYS);
  const angle = rng.range(0, Math.PI * 2);
  const orbit = rng.range(36, 104);
  const contents = emptyContents();
  if (kind === 'ice') contents.fuel = rng.int(20, 35);
  else if (kind === 'storm') { contents.minerals = rng.int(25, 45); }
  else if (rng.chance(0.55)) contents.minerals = rng.int(10, 35);
  else contents.data = rng.int(8, 25);
  return {
    type: 'planet',
    name: `${systemName} ${ROMAN[index]}`,
    kind,
    x: systemX + Math.cos(angle) * orbit,
    y: systemY + Math.sin(angle) * orbit,
    radius: rng.range(11, 22),
    orbit, angle,
    colours: PLANET_KINDS[kind].colours,
    ring: PLANET_KINDS[kind].ring,
    hazard: kind === 'storm' ? 'storm' : null,
    contents,
    scanned: false,
    surveyed: false,
  };
}

/** Build the whole sector: systems, planets, stations, wrecks and wonders. */
function generateSector(rng) {
  const sites = [];
  const rocks = [];
  const stars = [];
  const nebulae = [];

  // Three layers of background stars for parallax, plus soft nebula blobs.
  for (let layer = 0; layer < 3; layer += 1) {
    for (let i = 0; i < 90 - layer * 20; i += 1) {
      stars.push({
        x: rng.range(0, FIELD.width), y: rng.range(0, FIELD.height),
        r: rng.range(0.5, 1.6 - layer * 0.3), depth: 0.15 + layer * 0.25,
        twinkle: rng.range(0, Math.PI * 2),
      });
    }
  }
  for (let i = 0; i < 6; i += 1) {
    nebulae.push({
      x: rng.range(0, FIELD.width), y: rng.range(0, FIELD.height),
      r: rng.range(140, 260), hue: rng.pick(['#16213d', '#2b1a3d', '#0f2a33']),
    });
  }

  // Twelve systems, one per grid cell so the map stays evenly worth crossing.
  const names = [...SYSTEM_NAMES];
  for (let i = names.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  const cols = 4;
  const rows = 3;
  for (let s = 0; s < SYSTEM_COUNT; s += 1) {
    const col = s % cols;
    const row = Math.floor(s / cols);
    const cx = 210 + col * 290 + rng.range(-70, 70);
    const cy = 120 + row * 240 + rng.range(-60, 60);
    const name = names[s];
    sites.push({
      type: 'star', name, x: cx, y: cy,
      radius: rng.range(10, 15), colour: rng.pick(STAR_COLOURS),
      scanned: false, surveyed: false, contents: emptyContents(),
    });
    const planetCount = rng.int(1, 3);
    for (let p = 0; p < planetCount; p += 1) {
      sites.push(makePlanet(rng, name, p, cx, cy));
    }
  }

  // Home: the station the voyage starts from and must return to.
  sites.push({
    type: 'home', name: 'Port Meridian', x: 100, y: 360, radius: 26,
    scanned: true, surveyed: false, contents: emptyContents(),
  });
  // A second refuelling station, mid-sector, so long routes stay possible.
  sites.push({
    type: 'station', name: 'Waystation Halcyon', x: 640, y: 128, radius: 22,
    scanned: false, surveyed: false, contents: emptyContents(),
  });
  // The three relic sites: a derelict, a lifepod, and a humming anomaly.
  const derelict = {
    type: 'derelict', name: 'Derelict Kestrel', x: 985, y: 565, radius: 20,
    scanned: false, surveyed: false,
    contents: { minerals: 20, data: 15, relic: true, fuel: 0 },
  };
  sites.push(derelict);
  sites.push({
    type: 'distress', name: 'Distress Lifepod', x: 415, y: 585, radius: 14,
    scanned: false, surveyed: false,
    contents: { minerals: 0, data: 10, relic: true, fuel: 0 },
  });
  sites.push({
    type: 'anomaly', name: 'Anomaly “Choir”', x: 1085, y: 145, radius: 18,
    scanned: false, surveyed: false, awakened: false,
    contents: { minerals: 0, data: 0, relic: true, fuel: 0 },
  });
  sites.push({
    type: 'anomaly', name: 'Anomaly “Static”', x: 295, y: 150, radius: 18,
    scanned: false, surveyed: false, awakened: false,
    contents: emptyContents(),
  });
  // The Far Beacon, at the map's far edge: charting it is the survey's prize.
  sites.push({
    type: 'beacon', name: 'The Far Beacon', x: 1190, y: 360, radius: 16,
    scanned: false, surveyed: false, charted: false, contents: emptyContents(),
  });

  // Two asteroid fields: hazards to thread, with drifting rocks.
  const fields = [
    { x: 760, y: 480, r: 95 },
    { x: 520, y: 305, r: 80 },
  ];
  for (const field of fields) {
    sites.push({
      type: 'asteroid', name: 'Asteroid Field', x: field.x, y: field.y,
      radius: field.r, hazard: 'field',
      scanned: false, surveyed: false, contents: emptyContents(),
    });
    for (let i = 0; i < 14; i += 1) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(0, field.r - 8);
      rocks.push({
        x: field.x + Math.cos(a) * d, y: field.y + Math.sin(a) * d,
        r: rng.range(5, 13), vx: rng.range(-14, 14), vy: rng.range(-10, 10),
        cx: field.x, cy: field.y, cr: field.r, spin: rng.range(-1, 1), angle: rng.range(0, Math.PI * 2),
      });
    }
  }

  return { sites, rocks, stars, nebulae };
}

/** The nearest site of any kind within maxDist of a point, or null. */
export function nearestSite(state, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const site of state.sites) {
    const d = Math.hypot(site.x - x, site.y - y);
    if (d < bestDist) { bestDist = d; best = site; }
  }
  return best;
}

/** The nearest place that can refuel the ship (a station or home). */
export function nearestRefuel(state, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const site of state.sites) {
    if (site.type !== 'station' && site.type !== 'home') continue;
    const d = Math.hypot(site.x - x, site.y - y);
    if (d < bestDist) { bestDist = d; best = site; }
  }
  return best;
}

export function createWorld(rng) {
  const sector = generateSector(rng);
  const ship = { x: 150, y: 360, vx: 0, vy: 0, angle: 0, invulnerable: 0, thrusting: false };
  const state = {
    sites: sector.sites,
    rocks: sector.rocks,
    stars: sector.stars,
    nebulae: sector.nebulae,
    ship,
    fuel: FUEL.start,
    hull: HULL.start,
    minerals: 0,
    data: 0,
    relics: 0,
    score: 0,
    elapsed: 0,
    log: [],
    particles: [],
    course: null,
    scanResult: null,
    scanTimer: 0,
    docked: false,
    dockAnnounced: false,
    victory: false,
    over: false,
    overReason: '',
    beaconCharted: false,
  };

  function reset() {
    ship.x = 150;
    ship.y = 360;
    ship.vx = 12;
    ship.vy = -6;
    ship.angle = 0;
    ship.invulnerable = 0;
    ship.thrusting = false;
    state.fuel = FUEL.start;
    state.hull = HULL.start;
    state.minerals = 0;
    state.data = 0;
    state.relics = 0;
    state.score = 0;
    state.elapsed = 0;
    state.log = [];
    state.particles = [];
    state.course = null;
    state.scanResult = null;
    state.scanTimer = 0;
    state.docked = false;
    state.dockAnnounced = false;
    state.victory = false;
    state.over = false;
    state.overReason = '';
    state.beaconCharted = false;
    for (const site of state.sites) {
      site.scanned = site.type === 'home';
      site.surveyed = false;
      if (site.type === 'beacon') site.charted = false;
      if (site.type === 'anomaly') site.awakened = false;
    }
    pushLog(state, 'Departed Port Meridian. The sector is uncharted; the Far Beacon waits at the rim.');
    pushLog(state, 'Recover 3 relic fragments, then dock home to finish the chart.');
  }

  function spawnExhaust(dt) {
    const back = ship.angle + Math.PI;
    state.particles.push({
      x: ship.x + Math.cos(back) * 14,
      y: ship.y + Math.sin(back) * 14,
      vx: Math.cos(back) * 90 + (rng.next() - 0.5) * 40,
      vy: Math.sin(back) * 90 + (rng.next() - 0.5) * 40,
      life: 0.5, maxLife: 0.5,
    });
    if (state.particles.length > 160) state.particles.splice(0, state.particles.length - 160);
  }

  function damageShip(amount, reason) {
    if (ship.invulnerable > 0) return 0;
    state.hull = Math.max(0, state.hull - amount);
    ship.invulnerable = SHIP.invulnerableSeconds;
    pushLog(state, `${reason} — hull ${state.hull}.`);
    return EVENT_HIT;
  }

  function doScan() {
    const site = nearestSite(state, ship.x, ship.y, RANGES.scan);
    if (site === null) {
      pushLog(state, 'Scan: nothing in range. Fly closer to a world or a signal.');
      return 0;
    }
    const already = site.scanned;
    site.scanned = true;
    state.scanResult = { site, text: resolveScan(site, state, rng) };
    state.scanTimer = 9;
    pushLog(state, state.scanResult.text);
    if (site.type === 'beacon' && !state.beaconCharted) {
      state.beaconCharted = true;
      state.score += SCORE.beacon;
      state.data += 20;
      pushLog(state, 'The Far Beacon is charted — its pulse now marks the rim. +40 chart score.');
    }
    if (!already) {
      state.fuel = Math.max(0, state.fuel - SHIP.scanFuelCost);
      state.score += SCORE.scan;
    }
    return EVENT_SCAN;
  }

  function doSurvey() {
    const site = nearestSite(state, ship.x, ship.y, RANGES.survey);
    if (site === null || !canWorkSite(ship, site, RANGES.survey)) return 0;
    if (site.type === 'station' || site.type === 'home' || site.type === 'star') return 0;
    if (site.surveyed) {
      pushLog(state, `${site.name} is already surveyed — nothing left to take.`);
      return 0;
    }
    if (site.type === 'beacon') {
      site.surveyed = true;
      if (!state.beaconCharted) {
        state.beaconCharted = true;
        state.score += SCORE.beacon;
      }
      state.data += 20;
      pushLog(state, 'Beacon surveyed: its archive is copied. +20 data.');
      return EVENT_SURVEY;
    }
    const before = state.relics;
    const text = resolveSurvey(site, state);
    state.score += SCORE.survey + site.contents.minerals + site.contents.data;
    pushLog(state, text);
    let events = EVENT_SURVEY;
    if (state.relics > before) {
      state.score += SCORE.relic;
      events |= EVENT_RELIC;
      pushLog(state, `Relic fragment secured (${state.relics}/${RELICS_TO_WIN}). It hums against the hull.`);
      if (state.relics >= RELICS_TO_WIN) {
        pushLog(state, 'All three fragments aboard. Set course for Port Meridian — home finishes the chart.');
      }
    }
    if (site.type === 'distress') {
      state.score += SCORE.rescue;
      pushLog(state, 'Lifepod recovered: one survivor, and her chart fragment. The Cartographers’ Guild will hear of this.');
    }
    return events;
  }

  /**
   * One fixed step. controls: {tx, ty} thrust, scan/survey one-shot flags,
   * and course {x,y} to fly toward. harmless (title backdrop): drift only,
   * no fuel burn, no damage, no scoring.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.scanTimer > 0) {
      state.scanTimer -= dt;
      if (state.scanTimer <= 0) state.scanResult = null;
    }
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    const manual = Math.hypot(controls.tx, controls.ty) > 0.01;
    if (manual) state.course = null;

    let tx = controls.tx;
    let ty = controls.ty;
    if (!manual && state.course !== null && !harmless) {
      const dist = Math.hypot(state.course.x - ship.x, state.course.y - ship.y);
      if (dist < 24 && speedOf(ship) < 40) {
        state.course = null;
      } else {
        const want = Math.min(240, 50 + dist * 0.8);
        const dx = (state.course.x - ship.x) / dist;
        const dy = (state.course.y - ship.y) / dist;
        tx = dx * want - ship.vx;
        ty = dy * want - ship.vy;
        const m = Math.hypot(tx, ty);
        if (m > 1) { tx /= m; ty /= m; }
      }
    }

    ship.thrusting = false;
    if (!harmless && state.fuel > 0 && (tx !== 0 || ty !== 0)) {
      if (applyThrust(ship, tx, ty, dt)) {
        ship.thrusting = true;
        state.fuel = Math.max(0, state.fuel - SHIP.thrustFuelPerSecond * dt);
        spawnExhaust(dt);
      }
    }
    integrateShip(ship, dt);

    // Exhaust particles fade and drift.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // Asteroid rocks drift inside their fields.
    for (const rock of state.rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      const d = Math.hypot(rock.x - rock.cx, rock.y - rock.cy);
      if (d > rock.cr - rock.r) {
        rock.vx = -rock.vx * 0.9;
        rock.vy = -rock.vy * 0.9;
        rock.x = rock.cx + ((rock.x - rock.cx) / d) * (rock.cr - rock.r);
        rock.y = rock.cy + ((rock.y - rock.cy) / d) * (rock.cr - rock.r);
      }
    }

    if (!harmless) {
      // Docking: slow and close to a station refuels and repairs.
      state.docked = false;
      for (const site of state.sites) {
        if (site.type !== 'station' && site.type !== 'home') continue;
        if (canWorkSite(ship, site, RANGES.dock)) {
          state.docked = true;
          const fuelBefore = state.fuel;
          state.fuel = Math.min(FUEL.max, state.fuel + 25 * dt);
          state.hull = Math.min(HULL.max, state.hull + 8 * dt);
          if (fuelBefore < FUEL.max && state.fuel >= FUEL.max && state.hull >= HULL.max && !state.dockAnnounced) {
            state.dockAnnounced = true;
            pushLog(state, `Docked at ${site.name}: tanks full, hull patched.`);
            events |= EVENT_DOCK;
          }
          if (site.type === 'home' && state.relics >= RELICS_TO_WIN) {
            state.victory = true;
            state.scanResult = null;
            state.score += SCORE.victoryBase + Math.round(state.fuel) * 2 + Math.round(state.hull);
            events |= EVENT_WIN | EVENT_OVER;
            pushLog(state, 'Docked home with all three fragments. The chart is complete.');
            return events;
          }
        }
      }
      if (!state.docked) state.dockAnnounced = false;

      // Planet bumps: flying into a world costs hull and bounces the ship off.
      for (const site of state.sites) {
        if (site.type !== 'planet' && site.type !== 'star') continue;
        const d = Math.hypot(site.x - ship.x, site.y - ship.y);
        const min = site.radius + SHIP.radius - 2;
        if (d < min && d > 0.01) {
          const nx = (ship.x - site.x) / d;
          const ny = (ship.y - site.y) / d;
          ship.x = site.x + nx * min;
          ship.y = site.y + ny * min;
          const into = ship.vx * nx + ship.vy * ny;
          if (into < 0) {
            ship.vx -= 2 * into * nx;
            ship.vy -= 2 * into * ny;
          }
          events |= damageShip(DAMAGE.planetBump, `Clipped ${site.name}`);
        }
      }

      // Asteroid strikes.
      for (const rock of state.rocks) {
        const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
        if (d < rock.r + SHIP.radius) {
          const nx = (ship.x - rock.x) / (d || 1);
          const ny = (ship.y - rock.y) / (d || 1);
          ship.x = rock.x + nx * (rock.r + SHIP.radius);
          ship.y = rock.y + ny * (rock.r + SHIP.radius);
          ship.vx = nx * 120;
          ship.vy = ny * 120;
          events |= damageShip(DAMAGE.asteroid, 'Asteroid strike');
        }
      }

      if (controls.scan) events |= doScan();
      if (controls.survey) events |= doSurvey();

      if (state.hull <= 0) {
        state.over = true;
        state.overReason = 'destroyed';
        state.scanResult = null;
        pushLog(state, 'Hull failure. The Kestrel breaks apart among the stars.');
        return events | EVENT_OVER;
      }
      if (state.fuel <= 0 && speedOf(ship) < 10) {
        const near = nearestRefuel(state, ship.x, ship.y);
        const nearDist = near === null ? Infinity : Math.hypot(near.x - ship.x, near.y - ship.y);
        if (nearDist > 200) {
          state.over = true;
          state.overReason = 'stranded';
          state.scanResult = null;
          pushLog(state, 'Tanks dry, drifting dead. No station in reach — the voyage ends here.');
          return events | EVENT_OVER;
        }
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
