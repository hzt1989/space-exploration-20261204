// What a scan finds and what an anomaly does: the discoveries that change
// the next move. Every resolver returns the log line the discovery writes,
// and applies its effect to the state.

import { DAMAGE, SCAN_LINES } from './config.js';

/** Pick one flavour line from a list with the world's random source. */
function line(rng, list) {
  return list[Math.floor(rng.next() * list.length)];
}

/** The one-line summary a scan panel shows for a site's contents. */
export function contentsSummary(site) {
  const parts = [];
  if (site.contents.minerals > 0) parts.push(`${site.contents.minerals} minerals`);
  if (site.contents.data > 0) parts.push(`${site.contents.data} data`);
  if (site.contents.relic) parts.push('RELIC FRAGMENT');
  if (site.contents.fuel > 0) parts.push(`+${site.contents.fuel} fuel ice`);
  if (site.hazard === 'storm') parts.push('storm — survey risks hull');
  if (site.hazard === 'field') parts.push('dense debris — hull risk');
  return parts.length > 0 ? parts.join(' · ') : 'Nothing of value. Charted all the same.';
}

/**
 * What the scan of a site reports. Anomalies are resolved here too, because
 * a scan is what wakes them: a cache, a flare, or a burst of old data.
 */
export function resolveScan(site, state, rng) {
  if (site.type === 'anomaly' && !site.awakened) {
    site.awakened = true;
    const roll = rng.next();
    let found;
    if (roll < 0.34) {
      const gain = 25;
      state.fuel = Math.min(100, state.fuel + gain);
      found = `Anomaly: a frozen fuel cache! +${gain} fuel cracked from the ice.`;
    } else if (roll < 0.62) {
      state.hull = Math.max(1, state.hull - DAMAGE.flare);
      found = `Anomaly: a solar flare lashes the hull (−${DAMAGE.flare} hull). Shields held, barely.`;
    } else {
      const data = 30;
      state.data += data;
      found = `Anomaly: a burst of archived star charts. +${data} data recovered.`;
    }
    if (site.contents.relic) {
      found += ' Beneath the static, something old hums — a relic fragment waits here.';
    }
    return found;
  }
  if (site.contents.relic) return `Scan: ${line(rng, SCAN_LINES.relic)}`;
  if (site.contents.minerals > 0) return `Scan: ${site.name} — ${line(rng, SCAN_LINES.minerals)}`;
  if (site.contents.data > 0) return `Scan: ${site.name} — ${line(rng, SCAN_LINES.data)}`;
  if (site.contents.fuel > 0) return `Scan: ${site.name} — ${line(rng, SCAN_LINES.fuel)}`;
  if (site.hazard) return `Scan: ${site.name} — ${line(rng, SCAN_LINES.hazard)}`;
  return `Scan: ${site.name} — quiet rock, nothing to take.`;
}

/** What surveying (landing on / working) a site yields, as a log line. */
export function resolveSurvey(site, state) {
  const got = [];
  if (site.contents.minerals > 0) {
    state.minerals += site.contents.minerals;
    got.push(`${site.contents.minerals} minerals`);
  }
  if (site.contents.data > 0) {
    state.data += site.contents.data;
    got.push(`${site.contents.data} data`);
  }
  if (site.contents.fuel > 0) {
    state.fuel = Math.min(100, state.fuel + site.contents.fuel);
    got.push(`+${site.contents.fuel} fuel`);
  }
  if (site.contents.relic) {
    state.relics += 1;
    got.push('RELIC FRAGMENT');
  }
  if (site.hazard === 'storm') {
    state.hull = Math.max(1, state.hull - DAMAGE.stormSurvey);
    got.push(`storm burns the hull (−${DAMAGE.stormSurvey})`);
  }
  site.surveyed = true;
  if (got.length === 0) return `Surveyed ${site.name}: nothing to bring home.`;
  return `Surveyed ${site.name}: ${got.join(', ')}.`;
}
