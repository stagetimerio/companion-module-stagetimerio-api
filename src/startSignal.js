/** An older start is a connect or a reconnect. A late cue is worse than a missed one. */
const LIVE_START_MAX_AGE_MS = 2000

/**
 * @param {Playback} playback
 * @param {number} serverTime
 * @returns {boolean}
 */
export function isLiveStart ({ state, started_at: startedAt }, serverTime) {
  return state === 'running' && startedAt !== null && serverTime - startedAt < LIVE_START_MAX_AGE_MS
}
