// The survey ship's motion: thrust with visible drift, and a steering
// helper that flies the ship toward a point and brakes to arrive slow.
// Nothing here knows about screens or input; it only moves a ship.

import { SHIP } from './config.js';

/** Speed of a ship from its velocity. */
export function speedOf(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/** Distance between the ship and a point. */
export function distanceTo(ship, x, y) {
  return Math.hypot(x - ship.x, y - ship.y);
}

/**
 * Apply a thrust vector (each component -1..1) for one step: acceleration,
 * light damping so drift lingers, a speed cap, then the position update.
 * Returns true when the engines were actually firing.
 */
export function applyThrust(ship, tx, ty, dt) {
  const mag = Math.hypot(tx, ty);
  if (mag < 0.01) return false;
  const nx = tx / mag;
  const ny = ty / mag;
  ship.vx += nx * SHIP.accel * dt;
  ship.vy += ny * SHIP.accel * dt;
  return true;
}

/** Damp velocity, cap speed and move the ship; call after applyThrust. */
export function integrateShip(ship, dt) {
  const damp = Math.exp(-SHIP.damping * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = speedOf(ship);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The sector has an edge: bounce softly off it instead of leaving the map.
  if (ship.x < 16) { ship.x = 16; ship.vx = Math.abs(ship.vx) * 0.4; }
  if (ship.x > 1264) { ship.x = 1264; ship.vx = -Math.abs(ship.vx) * 0.4; }
  if (ship.y < 16) { ship.y = 16; ship.vy = Math.abs(ship.vy) * 0.4; }
  if (ship.y > 704) { ship.y = 704; ship.vy = -Math.abs(ship.vy) * 0.4; }
  if (speed > 24) ship.angle = Math.atan2(ship.vy, ship.vx);
}

/**
 * Steer toward a point and arrive slow: aim for a speed that shrinks as the
 * target gets closer, and thrust against the difference from the current
 * velocity. Returns a thrust vector, or {x:0,y:0} once arrived.
 */
export function steerToward(ship, tx, ty, arriveRadius) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < arriveRadius && speedOf(ship) < 60) return { x: 0, y: 0 };
  const want = Math.min(260, 60 + dist * 0.9);
  const wx = (dx / dist) * want;
  const wy = (dy / dist) * want;
  let ax = wx - ship.vx;
  let ay = wy - ship.vy;
  const aMag = Math.hypot(ax, ay);
  if (aMag < 1) return { x: 0, y: 0 };
  return { x: ax / aMag, y: ay / aMag };
}

/** True when the ship is close enough and slow enough to work a site. */
export function canWorkSite(ship, site, range) {
  return distanceTo(ship, site.x, site.y) < range && speedOf(ship) < 80;
}
