const FALLBACK_MS = 60_000
const roundUp = (ms) => Math.ceil(ms / 1000) * 1000

/**
 * The clock at one instant, in whole seconds, rounded up as the outputs do. A TIME_WARP timer shows a
 * different time than the real one: `shown` is for display, the other two are real.
 *
 * @param {Timeset | undefined} timeset
 * @param {number} now - server time in ms
 * @returns {{ totalMs: number, remainingMs: number, shown: { totalMs: number, remainingMs: number } }}
 */
export function computeClock (timeset, now) {
  const { total, remaining } = computeExact(timeset, now)
  const warp = timeset?.warped_deadline && total ? (timeset.warped_deadline - timeset.kickoff) / total : 1
  return {
    totalMs: roundUp(total),
    remainingMs: roundUp(remaining),
    shown: { totalMs: roundUp(Math.round(total * warp)), remainingMs: roundUp(Math.round(remaining * warp)) },
  }
}

function computeExact (timeset, now) {
  if (!timeset?.deadline) return { total: FALLBACK_MS, remaining: FALLBACK_MS }
  const { running, kickoff, deadline, last_stop: lastStop } = timeset
  const atLastStop = deadline - lastStop
  // A wrong clock must not add time
  return { total: deadline - kickoff, remaining: Math.min(deadline - kickoff, running ? Math.min(deadline - now, atLastStop) : atLastStop) }
}
