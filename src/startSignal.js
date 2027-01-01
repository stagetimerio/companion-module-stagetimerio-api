/** An older start is a connect or a reconnect. A late cue is worse than a missed one. */
const LIVE_START_MAX_AGE_MS = 2000

/**
 * A fresh start sets `kickoff` and `last_stop` to the same time. A resume moves `kickoff` and keeps the distance.
 *
 * @param {Timeset} timeset
 * @param {number} serverTime
 * @returns {boolean}
 */
export function isLiveFreshStart ({ running, kickoff, last_stop: lastStop }, serverTime) {
  return running && kickoff === lastStop && serverTime - kickoff < LIVE_START_MAX_AGE_MS
}
