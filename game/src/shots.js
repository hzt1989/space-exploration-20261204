// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the
// real rules forward from a fresh sector for a fixed number of steps, steered
// by a mission autopilot that flies like a player would — scanning the nearest
// uncharted site, surveying what it finds, refuelling when the tank runs low,
// and flying home once the relics are aboard — so each frame is what a real
// game looks like and the same seed always gives the same frame.
//
// The pilot never aims at a world's centre: it holds off at a standoff
// point on the near side, brakes to arrive slow, and steers around planets
// and asteroid fields, so it survives the trip the way a careful player does.

import { RANGES, RELICS_TO_WIN, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN, nearestRefuel } from './world.js';
import { canWorkSite, distanceTo, speedOf, steerToward } from './ship.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 34;
const END_LIMIT_SECONDS = 420;
const SAMPLE = STEP;

/** The special sites: wrecks, lifepods, anomalies and the beacon, where the relics hide. */
function isSpecial(site) {
  return site.type === 'derelict' || site.type === 'distress'
    || site.type === 'anomaly' || site.type === 'beacon';
}

/** Sites the autopilot will fly to and work. */
function isWorkable(site) {
  return site.type === 'planet' || isSpecial(site);
}

/** Distance from a point to the segment between two points. */
function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * A mission autopilot: one small state machine that picks the next thing to
 * do, steers the ship there, and works the site when it arrives slow.
 */
function createMissionPilot() {
  let target = null;

  /** Nearest site matching `test`, or null. */
  function nearest(state, test) {
    const ship = state.ship;
    let best = null;
    let bestDist = Infinity;
    for (const site of state.sites) {
      if (!test(site)) continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d < bestDist) { bestDist = d; best = site; }
    }
    return best;
  }

  function pickTarget(state) {
    if (state.fuel < 35) {
      const station = nearestRefuel(state, state.ship.x, state.ship.y);
      if (station !== null) return { site: station, job: 'refuel' };
    }
    if (state.relics >= RELICS_TO_WIN) {
      return { site: state.sites.find((s) => s.type === 'home'), job: 'home' };
    }
    // Relics hide at the special sites: work those before the plain worlds.
    const special = nearest(state, (s) => isSpecial(s) && !s.surveyed);
    if (special !== null) return { site: special, job: 'work' };
    const planet = nearest(state, (s) => s.type === 'planet' && !s.surveyed);
    if (planet !== null) return { site: planet, job: 'work' };
    return { site: state.sites.find((s) => s.type === 'home'), job: 'home' };
  }

  /**
   * Where to fly to work a site: a standoff point on the ship's side of it,
   * far enough out that the ship never clips the world it is surveying.
   */
  function approachPoint(ship, site) {
    const d = Math.hypot(site.x - ship.x, site.y - ship.y) || 1;
    const stand = site.radius + 55;
    return {
      x: site.x + ((ship.x - site.x) / d) * stand,
      y: site.y + ((ship.y - site.y) / d) * stand,
    };
  }

  /** A detour around an asteroid field, when the direct line crosses it. */
  function fieldDetour(ship, point, state) {
    for (const site of state.sites) {
      if (site.type !== 'asteroid') continue;
      const clear = site.radius + 40;
      if (segmentDistance(site.x, site.y, ship.x, ship.y, point.x, point.y) > clear) continue;
      if (Math.hypot(site.x - ship.x, site.y - ship.y) < clear) continue;
      const dx = point.x - ship.x;
      const dy = point.y - ship.y;
      const len = Math.hypot(dx, dy) || 1;
      // Step to the side the field's centre is not on.
      const side = (site.x - ship.x) * dy - (site.y - ship.y) * dx >= 0 ? 1 : -1;
      return {
        x: site.x + (-dy / len) * side * (site.radius + 70),
        y: site.y + (dx / len) * side * (site.radius + 70),
      };
    }
    return null;
  }

  /** A thrust away from any world the ship is about to clip (not its target). */
  function fleeThrust(ship, state, targetSite) {
    for (const site of state.sites) {
      if (site === targetSite) continue;
      if (site.type !== 'planet' && site.type !== 'star') continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d < site.radius + 45 && d > 0.01) {
        return { x: (ship.x - site.x) / d, y: (ship.y - site.y) / d };
      }
    }
    for (const site of state.sites) {
      if (site.type !== 'asteroid') continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d < site.radius + 10 && d > 0.01) {
        return { x: (ship.x - site.x) / d, y: (ship.y - site.y) / d };
      }
    }
    return null;
  }

  return {
    /** One step of flying: the controls for this step, given the state. */
    controls(state) {
      const ship = state.ship;
      if (target === null || (target.job === 'work' && target.site.surveyed)) {
        target = pickTarget(state);
      }
      const site = target.site;
      const dist = distanceTo(ship, site.x, site.y);
      const speed = speedOf(ship);

      // Arrived slow at a station: sit still and let the tanks fill.
      if (target.job === 'refuel') {
        if (dist < RANGES.dock && speed < 60) {
          if (state.fuel >= 98) target = null;
          return { tx: 0, ty: 0, scan: false, survey: false };
        }
      }

      // Arrived slow at a site to work: scan it, then survey it.
      if (target.job === 'work') {
        const stand = site.radius + 70;
        if (dist < stand && speed < 60) {
          if (!site.scanned) return { tx: 0, ty: 0, scan: true, survey: false };
          if (!site.surveyed && canWorkSite(ship, site, RANGES.survey)) {
            return { tx: 0, ty: 0, scan: false, survey: true };
          }
          if (site.surveyed) {
            target = null;
            return { tx: 0, ty: 0, scan: false, survey: false };
          }
        }
      }

      const flee = fleeThrust(ship, state, site);
      if (flee !== null) return { tx: flee.x, ty: flee.y, scan: false, survey: false };

      // Stations are not solid: fly right up to one. Worlds get the standoff point.
      if (site.type === 'station' || site.type === 'home') {
        const thrust = steerToward(ship, site.x, site.y, 15);
        return { tx: thrust.x, ty: thrust.y, scan: false, survey: false };
      }
      const point = approachPoint(ship, site);
      const detour = fieldDetour(ship, point, state);
      const aim = detour !== null ? detour : point;
      const thrust = steerToward(ship, aim.x, aim.y, 10);
      return { tx: thrust.x, ty: thrust.y, scan: false, survey: false };
    },
  };
}

/** Fly the mission pilot forward until `done(state)` or the time limit. */
function flyMission(world, seconds, done) {
  const pilot = createMissionPilot();
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(SAMPLE, pilot.controls(world.state), false);
    if (events & EVENT_OVER) break;
    if (done !== null && done(world.state)) break;
  }
}

/**
 * Set `world` to the named scene (start, play, scan or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    flyMission(world, PLAY_SECONDS, (state) => state.score >= 40);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'scan') {
    flyMission(world, 120, (state) => state.scanResult !== null);
    // Hold the frame: the scan panel stays open for its timer, unadvanced.
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    flyMission(world, END_LIMIT_SECONDS, (state) => state.victory);
    const won = world.state.victory;
    return { screen: won ? SCREEN_WIN : SCREEN_OVER, best: world.state.score };
  }
  for (let i = 0; i < START_SECONDS / STEP; i += 1) {
    world.step(STEP, { tx: 0, ty: 0, scan: false, survey: false }, true);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
