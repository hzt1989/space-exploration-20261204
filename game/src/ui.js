// The discovery log and the HUD's words: what the pilot reads, in the
// fiction's voice. The log stamps every find with the sol it happened on.

import { RELICS_TO_WIN, SOL_SECONDS } from './config.js';

/** Current sol from elapsed seconds (sol 1 is the first SOL_SECONDS). */
export function solOf(elapsed) {
  return 1 + Math.floor(elapsed / SOL_SECONDS);
}

/** Append a stamped entry to the log, keeping the newest 30. */
export function pushLog(state, text) {
  state.log.push({ sol: solOf(state.elapsed), text });
  if (state.log.length > 30) state.log.splice(0, state.log.length - 30);
}

/** The newest entries, oldest first, for the log panel. */
export function recentLog(state, count) {
  return state.log.slice(-count);
}

/** The objective line the HUD shows: what to do next, in one sentence. */
export function objectiveText(state) {
  if (state.relics >= RELICS_TO_WIN) {
    return 'All relics aboard — return to Port Meridian and dock to finish the chart.';
  }
  const missing = RELICS_TO_WIN - state.relics;
  return `Find ${missing} more relic fragment${missing === 1 ? '' : 's'} — scan sites, survey the ones that hum.`;
}

/** A short fuel warning for the HUD when the tank runs low. */
export function fuelWarning(state) {
  if (state.fuel <= 0) return 'TANK EMPTY';
  if (state.fuel < 25) return 'LOW FUEL';
  return '';
}
