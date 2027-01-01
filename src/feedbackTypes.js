import { actionFailedFeedbackId } from './actionErrors.js'

/**
 * Enum of allowed feedbacks
 *
 * @readonly
 * @enum {string}
 */
export const feedbackType = {
  isRunning: 'isRunning',
  isStopped: 'isStopped',
  isOnTime: 'isOnTime',
  isOverTime: 'isOverTime',
  isWarningYellow: 'isYellowPhase',
  isWarningRed: 'isRedPhase',
  isFlashing: 'isFlashing',
  blackoutEnabled: 'blackoutEnabled',
  focusEnabled: 'focusEnabled',
  onAirEnabled: 'onAirEnabled',
  messageIsShowing: 'messageIsShowing',
  isConnected: 'isConnected',
  groupColor: 'groupColor',
  overUnder: 'overUnder',
  actionFailed: actionFailedFeedbackId,
}
