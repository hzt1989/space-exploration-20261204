// Drawing only: the sector and the current screen in, pixels out. The
// 1280x720 sector is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Planets read as places (bands, rings, craters),
// the ship as a silhouette with a live engine flame, and the interface as a
// surveyor's console: fuel and hull bars, a resource figure, an objective
// line, and a discovery log.

import { FIELD, FONT, PALETTE, RELICS_TO_WIN } from './config.js';
import { RANGES } from './config.js';
import { fuelWarning, objectiveText, recentLog, solOf } from './ui.js';
import { speedOf } from './ship.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const LOG_LINES = 7;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Canvas pixels to sector coordinates, for mouse clicks. */
  function toSector(px, py) {
    return { x: (px * (window.devicePixelRatio || 1) - view.x) / view.scale, y: (py * (window.devicePixelRatio || 1) - view.y) / view.scale };
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, colour, label) {
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(x, y, width, height);
    context.fillStyle = colour;
    context.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text(label, x + 6, y + height - 4, 12, PALETTE.text, 'left', '600');
  }

  function drawSpace(state) {
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of state.nebulae) {
      const grad = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      grad.addColorStop(0, nebula.hue);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = grad;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    const ship = state.ship;
    const t = state.elapsed;
    for (const star of state.stars) {
      const x = (((star.x - ship.x * star.depth * 0.03) % FIELD.width) + FIELD.width) % FIELD.width;
      const y = (((star.y - ship.y * star.depth * 0.03) % FIELD.height) + FIELD.height) % FIELD.height;
      const alpha = 0.45 + 0.4 * Math.abs(Math.sin(t * 0.7 + star.twinkle));
      context.globalAlpha = alpha;
      context.fillStyle = '#cfe0ff';
      context.beginPath();
      context.arc(x, y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawPlanet(site, t) {
    const grad = context.createRadialGradient(
      site.x - site.radius * 0.35, site.y - site.radius * 0.35, site.radius * 0.1,
      site.x, site.y, site.radius,
    );
    grad.addColorStop(0, site.colours[1]);
    grad.addColorStop(0.7, site.colours[0]);
    grad.addColorStop(1, site.colours[2]);
    context.fillStyle = grad;
    context.beginPath();
    context.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
    context.fill();
    // Bands across the disc, clipped to it, so each world has weather.
    context.save();
    context.beginPath();
    context.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
    context.clip();
    context.globalAlpha = 0.25;
    context.fillStyle = site.colours[2];
    for (let i = -2; i <= 2; i += 1) {
      context.fillRect(site.x - site.radius, site.y + i * site.radius * 0.42 - 2, site.radius * 2, 4);
    }
    context.globalAlpha = 0.35;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(site.x - site.radius * 0.3, site.y - site.radius * 0.4, site.radius * 0.16, 0, Math.PI * 2);
    context.arc(site.x + site.radius * 0.4, site.y + site.radius * 0.3, site.radius * 0.11, 0, Math.PI * 2);
    context.fill();
    context.restore();
    if (site.ring) {
      context.strokeStyle = 'rgba(220, 200, 150, 0.75)';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(site.x, site.y, site.radius * 1.7, site.radius * 0.42, -0.35, 0, Math.PI * 2);
      context.stroke();
    }
    // Night side shading.
    const shade = context.createRadialGradient(
      site.x + site.radius * 0.5, site.y + site.radius * 0.5, site.radius * 0.2,
      site.x, site.y, site.radius * 1.15,
    );
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.45)');
    context.fillStyle = shade;
    context.beginPath();
    context.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
    context.fill();
    drawSiteMarker(site, t);
    // Uncharted worlds stay unnamed on the map: a name appears once scanned.
    if (site.scanned) text(site.name, site.x, site.y + site.radius + 16, 13, PALETTE.muted, 'center');
  }

  function drawSiteMarker(site, t) {
    const y = site.y - site.radius - 14;
    if (!site.scanned) {
      context.fillStyle = PALETTE.accent;
      context.beginPath();
      context.arc(site.x, y, 3 + Math.sin(t * 3) * 1, 0, Math.PI * 2);
      context.fill();
      text('?', site.x, y - 6, 13, PALETTE.accent, 'center', '700');
      return;
    }
    if (site.surveyed) {
      context.strokeStyle = PALETTE.hull;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(site.x - 5, y);
      context.lineTo(site.x - 1, y + 4);
      context.lineTo(site.x + 6, y - 5);
      context.stroke();
      return;
    }
    if (site.contents && site.contents.relic) {
      context.fillStyle = PALETTE.accent;
      context.save();
      context.translate(site.x, y);
      context.rotate(Math.PI / 4);
      context.fillRect(-4, -4, 8, 8);
      context.restore();
    }
  }

  function drawStation(site, t, isHome) {
    context.save();
    context.translate(site.x, site.y);
    context.fillStyle = isHome ? '#8fb8ff' : '#c9d4e8';
    context.fillRect(-18, -8, 36, 16);
    context.fillStyle = '#5a6b8c';
    context.fillRect(-26, -3, 8, 6);
    context.fillRect(18, -3, 8, 6);
    context.fillStyle = '#2c3a55';
    context.beginPath();
    context.arc(0, 0, 7, 0, Math.PI * 2);
    context.fill();
    const blink = Math.sin(t * 4) > 0;
    context.fillStyle = blink ? '#ff5b5b' : '#7a2a2a';
    context.beginPath();
    context.arc(0, -11, 2.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
    drawSiteMarker(site, t);
    text(site.name, site.x, site.y + 30, 13, PALETTE.muted, 'center');
  }

  function drawBeacon(site, t) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 2.5);
    const glow = context.createRadialGradient(site.x, site.y, 0, site.x, site.y, 46 * pulse);
    glow.addColorStop(0, 'rgba(255, 159, 67, 0.5)');
    glow.addColorStop(1, 'rgba(255, 159, 67, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(site.x, site.y, 46 * pulse, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.beacon;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(site.x, site.y - 22);
    context.lineTo(site.x, site.y + 18);
    context.stroke();
    context.fillStyle = PALETTE.beacon;
    context.beginPath();
    context.arc(site.x, site.y - 24, 5, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(site.x - 10, site.y + 18);
    context.lineTo(site.x + 10, site.y + 18);
    context.lineTo(site.x, site.y + 8);
    context.closePath();
    context.fill();
    drawSiteMarker(site, t);
    text(site.name, site.x, site.y + 40, 13, PALETTE.beacon, 'center', '600');
  }

  function drawDerelict(site, t) {
    context.save();
    context.translate(site.x, site.y);
    context.rotate(0.5);
    context.fillStyle = '#7d8aa5';
    context.fillRect(-16, -6, 32, 12);
    context.fillStyle = '#4a5568';
    context.fillRect(8, -10, 10, 6);
    context.strokeStyle = 'rgba(255, 209, 102, 0.8)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(-16, 0);
    context.lineTo(-22, 6);
    context.stroke();
    context.restore();
    drawSiteMarker(site, t);
    text(site.name, site.x, site.y + 30, 13, PALETTE.muted, 'center');
  }

  function drawDistress(site, t) {
    const blink = Math.sin(t * 5) > 0;
    context.fillStyle = '#e8eefc';
    context.beginPath();
    context.arc(site.x, site.y, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = blink ? '#ff5b5b' : '#7a2a2a';
    context.beginPath();
    context.arc(site.x, site.y - 12, 3, 0, Math.PI * 2);
    context.fill();
    drawSiteMarker(site, t);
    text(site.name, site.x, site.y + 28, 13, PALETTE.muted, 'center');
  }

  function drawAnomaly(site, t) {
    for (let ring = 0; ring < 3; ring += 1) {
      context.strokeStyle = `rgba(224, 170, 255, ${0.7 - ring * 0.2})`;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(site.x, site.y, 8 + ring * 7 + Math.sin(t * 2 + ring) * 2, 0, Math.PI * 2);
      context.stroke();
    }
    context.fillStyle = '#e0aaff';
    context.beginPath();
    context.arc(site.x, site.y, 4, 0, Math.PI * 2);
    context.fill();
    drawSiteMarker(site, t);
    text(site.name, site.x, site.y + 36, 13, '#d9b8ff', 'center');
  }

  function drawAsteroidField(site, state) {
    context.strokeStyle = 'rgba(160, 170, 190, 0.35)';
    context.setLineDash([4, 6]);
    context.lineWidth = 1;
    context.beginPath();
    context.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    for (const rock of state.rocks) {
      if (Math.hypot(rock.x - site.x, rock.y - site.y) > site.radius) continue;
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.angle);
      context.fillStyle = '#8a7f74';
      context.beginPath();
      context.moveTo(-rock.r, -rock.r * 0.4);
      context.lineTo(-rock.r * 0.3, -rock.r);
      context.lineTo(rock.r, -rock.r * 0.5);
      context.lineTo(rock.r * 0.7, rock.r * 0.6);
      context.lineTo(-rock.r * 0.5, rock.r);
      context.closePath();
      context.fill();
      context.restore();
    }
    text(site.name, site.x, site.y + site.radius + 14, 13, PALETTE.muted, 'center');
  }

  function drawStar(site, t) {
    const glow = context.createRadialGradient(site.x, site.y, 0, site.x, site.y, site.radius * 3);
    glow.addColorStop(0, site.colour);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    context.globalAlpha = 0.35 + 0.1 * Math.sin(t * 2);
    context.fillStyle = glow;
    context.beginPath();
    context.arc(site.x, site.y, site.radius * 3, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = site.colour;
    context.beginPath();
    context.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
    context.fill();
    text(site.name, site.x, site.y + site.radius + 16, 12, PALETTE.muted, 'center');
  }

  function drawSites(state) {
    const t = state.elapsed;
    for (const site of state.sites) {
      if (site.type === 'star') drawStar(site, t);
      else if (site.type === 'planet') drawPlanet(site, t);
      else if (site.type === 'home') drawStation(site, t, true);
      else if (site.type === 'station') drawStation(site, t, false);
      else if (site.type === 'beacon') drawBeacon(site, t);
      else if (site.type === 'derelict') drawDerelict(site, t);
      else if (site.type === 'distress') drawDistress(site, t);
      else if (site.type === 'anomaly') drawAnomaly(site, t);
      else if (site.type === 'asteroid') drawAsteroidField(site, state);
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    // Exhaust particles, fading as they age.
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = '#ffb703';
      context.beginPath();
      context.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // Blink while invulnerable after a hit.
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 12 + Math.random() * 8;
      const flame = context.createLinearGradient(-12, 0, -12 - flicker, 0);
      flame.addColorStop(0, 'rgba(255, 209, 102, 0.95)');
      flame.addColorStop(1, 'rgba(255, 107, 107, 0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-11, -4);
      context.lineTo(-12 - flicker, 0);
      context.lineTo(-11, 4);
      context.closePath();
      context.fill();
    }
    // The Kestrel: a dart silhouette with swept wings and a gold spine.
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(16, 0);
    context.lineTo(-8, -9);
    context.lineTo(-13, -4);
    context.lineTo(-9, 0);
    context.lineTo(-13, 4);
    context.lineTo(-8, 9);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipAccent;
    context.fillRect(-2, -1.5, 12, 3);
    context.fillStyle = '#2c3a55';
    context.beginPath();
    context.arc(6, 0, 2.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Course line to the clicked destination.
    if (state.course !== null) {
      context.strokeStyle = 'rgba(79, 195, 247, 0.55)';
      context.setLineDash([5, 5]);
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(state.course.x, state.course.y);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = 'rgba(79, 195, 247, 0.9)';
      context.beginPath();
      context.arc(state.course.x, state.course.y, 7, 0, Math.PI * 2);
      context.stroke();
    }
    if (state.docked) {
      text('DOCKED — refuelling · patching hull', ship.x, ship.y + 32, 13, PALETTE.hull, 'center', '600');
    }
  }

  function drawHud(state) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, 64);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, 64.5);
    context.lineTo(FIELD.width, 64.5);
    context.stroke();
    bar(16, 14, 150, 16, state.fuel / 100, state.fuel < 25 ? PALETTE.danger : PALETTE.fuel, `FUEL ${Math.round(state.fuel)}`);
    bar(16, 38, 150, 16, state.hull / 100, state.hull < 30 ? PALETTE.danger : PALETTE.hull, `HULL ${Math.round(state.hull)}`);
    text(`⛏ ${state.minerals}  ◈ ${state.data}  ◆ ${state.relics}/${RELICS_TO_WIN}`, 200, 26, 17, PALETTE.text, 'left', '600');
    text(`SOL ${solOf(state.elapsed)}`, 200, 50, 14, PALETTE.muted, 'left');
    text(objectiveText(state), FIELD.width / 2, 26, 15, PALETTE.accent, 'center');
    text(`SPEED ${Math.round(speedOf(state.ship))}`, FIELD.width / 2, 50, 13, PALETTE.muted, 'center');
    text(`SCORE ${state.score}`, FIELD.width - 16, 26, 17, PALETTE.text, 'right', '600');
    text(`BEST ${state.best || 0}`, FIELD.width - 16, 50, 13, PALETTE.muted, 'right');
    const warn = fuelWarning(state);
    if (warn !== '') {
      const blink = Math.sin(state.elapsed * 6) > 0;
      if (blink) text(warn, FIELD.width / 2, 84, 16, PALETTE.danger, 'center', '700');
    }
    // Discovery log, bottom left.
    const entries = recentLog(state, LOG_LINES);
    const logHeight = 26 + entries.length * 18 + 10;
    context.fillStyle = PALETTE.panel;
    context.fillRect(12, FIELD.height - logHeight - 12, 520, logHeight);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(12, FIELD.height - logHeight - 12, 520, logHeight);
    text('DISCOVERY LOG', 24, FIELD.height - logHeight + 8, 13, PALETTE.accent, 'left', '700');
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      text(`SOL ${entry.sol} — ${entry.text}`, 24, FIELD.height - logHeight + 28 + i * 18, 13, PALETTE.text, 'left');
    }
    // Controls hint, bottom right.
    text('WASD / arrows thrust · click sets course · Q scan · E survey · P pause · M mute', FIELD.width - 16, FIELD.height - 16, 13, PALETTE.muted, 'right');
    // Scan panel, when a scan is showing.
    if (state.scanResult !== null) {
      const { site } = state.scanResult;
      const px = FIELD.width - 400;
      const py = 84;
      context.fillStyle = PALETTE.panel;
      context.fillRect(px, py, 384, 132);
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 1.5;
      context.strokeRect(px, py, 384, 132);
      text(`SCAN — ${site.name}`, px + 16, py + 28, 16, PALETTE.accent, 'left', '700');
      const kindLabel = site.type === 'planet' ? site.kind : site.type;
      text(kindLabel.toUpperCase(), px + 16, py + 52, 13, PALETTE.muted, 'left');
      const summary = site.scanned ? scanSummary(site) : '';
      wrapText(summary, px + 16, py + 74, 352, 16, 13, PALETTE.text);
      text(site.surveyed ? 'SURVEYED ✓' : 'Fly close and slow, press E to survey', px + 16, py + 116, 13, site.surveyed ? PALETTE.hull : PALETTE.muted, 'left');
    }
    // Scan range ring around the ship when a site is near.
    const near = nearestInRange(state);
    if (near !== null) {
      context.strokeStyle = 'rgba(255, 209, 102, 0.6)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(near.x, near.y, near.radius + 8, 0, Math.PI * 2);
      context.stroke();
      text(near.scanned ? 'E — survey' : 'Q — scan', near.x, near.y - near.radius - 24, 13, PALETTE.accent, 'center', '600');
    }
  }

  function nearestInRange(state) {
    let best = null;
    let bestDist = RANGES.scan;
    for (const site of state.sites) {
      if (site.type === 'star' || site.type === 'asteroid') continue;
      const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
      if (d < bestDist) { bestDist = d; best = site; }
    }
    return best;
  }

  function scanSummary(site) {
    const parts = [];
    if (site.contents.minerals > 0) parts.push(`${site.contents.minerals} minerals`);
    if (site.contents.data > 0) parts.push(`${site.contents.data} data`);
    if (site.contents.relic) parts.push('RELIC FRAGMENT — survey to secure it');
    if (site.contents.fuel > 0) parts.push(`fuel ice +${site.contents.fuel}`);
    if (site.hazard === 'storm') parts.push('storm world — survey risks hull');
    if (site.hazard === 'field') parts.push('dense debris — hull risk');
    if (site.type === 'beacon') parts.push('Charting this beacon marks the rim. +40 score.');
    if (site.type === 'home') parts.push('Home port. Dock here with 3 relics to finish the chart.');
    if (site.type === 'station') parts.push('Dock here to refuel and patch the hull.');
    if (site.type === 'distress') parts.push('A survivor waits. Survey to bring them aboard.');
    if (site.type === 'derelict') parts.push('Old hull, good salvage.');
    if (parts.length === 0) return 'Nothing of value. Charted all the same.';
    return parts.join(' · ');
  }

  function wrapText(value, x, y, maxWidth, lineHeight, size, color) {
    const words = value.split(' ');
    let line = '';
    let cy = y;
    for (const word of words) {
      const test = line === '' ? word : `${line} ${word}`;
      context.font = `${size}px ${FONT}`;
      if (context.measureText(test).width > maxWidth && line !== '') {
        text(line, x, cy, size, color, 'left');
        line = word;
        cy += lineHeight;
      } else {
        line = test;
      }
    }
    if (line !== '') text(line, x, cy, size, color, 'left');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const hasTitle = title !== '';
    const height = (hasTitle ? 150 : 96) + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    const firstLineY = hasTitle ? y + 122 : y + 58;
    if (hasTitle) text(title, FIELD.width / 2, y + 72, 44, accent || PALETTE.text, 'center', '700');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, firstLineY + i * 32, 18, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 18, PALETTE.accent, 'center', '600');
  }

  /** Paint one frame: the sector, then the HUD or a panel for the screen. */
  function draw(state, screen, best) {
    state.best = best;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSpace(state);
    drawSites(state);
    drawShip(state);
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(4, 6, 14, 0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      text('FARLIGHT', FIELD.width / 2, 190, 72, PALETTE.text, 'center', '800');
      text('A CARTOGRAPHER’S VOYAGE', FIELD.width / 2, 228, 20, PALETTE.accent, 'center', '600');
      drawPanel('', [
        'Thrust with WASD or arrows — the ship drifts, so fly ahead of yourself.',
        'Click anywhere to set a course. Q scans a world, E surveys it.',
        'Fuel makes every route a decision: dock at stations to refuel.',
        `Recover ${RELICS_TO_WIN} relic fragments, then dock at Port Meridian to finish the chart.`,
        best > 0 ? `Best chart score: ${best}` : 'The sector is uncharted. The Far Beacon waits at the rim.',
      ], 'Press Space or click to launch', PALETTE.accent);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The stars will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_WIN) {
      drawPanel('CHART COMPLETE', [
        `Chart score ${state.score}  ·  ${state.minerals} minerals  ·  ${state.data} data`,
        `Finished on sol ${solOf(state.elapsed)} with ${Math.round(state.fuel)} fuel and ${Math.round(state.hull)} hull left.`,
        'The First Chart is whole again. Port Meridian lights the beacon home.',
      ], 'Press Space or click to fly again', PALETTE.accent);
    } else if (screen === SCREEN_OVER) {
      const stranded = state.overReason === 'stranded';
      drawPanel(stranded ? 'STRANDED' : 'SHIP LOST', [
        stranded
          ? 'Tanks dry, drifting dead — no station in reach.'
          : 'Hull failure. The Kestrel breaks apart among the stars.',
        `Chart score ${state.score}  ·  ${state.relics}/3 relics  ·  sol ${solOf(state.elapsed)}`,
        'The sector keeps its secrets — for now.',
      ], 'Press Space or click to try again', PALETTE.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toSector };
}
