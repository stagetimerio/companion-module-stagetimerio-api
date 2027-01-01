const FALLBACK_MS = 60_000
const roundUp = (ms) => Math.ceil(ms / 1000) * 1000

/**
 * The clock at one instant, in whole seconds, rounded up as the outputs do. A TIME_WARP timer shows a
 * different time than the real one: `shown` is for display, the other two are real.
 *
 * @param {Playback | undefined} playback
 * @param {number} now - server time in ms
 * @returns {{ totalMs: number, remainingMs: number, shown: { totalMs: number, remainingMs: number } }}
 */
export function computeClock (playback, now) {
  const total = playback?.total_ms ?? FALLBACK_MS
  const remaining = playback ? computeRemaining(playback, now) : FALLBACK_MS
  const speed = playback?.speed ?? 1
  return {
    totalMs: roundUp(total),
    remainingMs: roundUp(remaining),
    shown: { totalMs: roundUp(Math.round(total * speed)), remainingMs: roundUp(Math.round(remaining * speed)) },
  }
}

function computeRemaining ({ ends_at: endsAt, remaining_ms: remainingMs, total_ms: totalMs }, now) {
  // A wrong clock must not add time
  return endsAt === null ? remainingMs : Math.min(totalMs, endsAt - now)
}
