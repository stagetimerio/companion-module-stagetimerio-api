import { colors } from './assets.js'
import { hexToCompanionColor } from './groupColor.js'
import { feedbackType } from './feedbackTypes.js'
import { overUnderStates } from './overUnder.js'
import { hasFailed, warningIconResult } from './actionErrors.js'

/**
 * @type {Feedbacks}
 */
export let feedbacks = {}

/**
 * @param { ModuleInstance } instance
 * @returns {Feedbacks}
 */
function generateFeedbacks (instance) {
  const isOn = ({ feedbackId }) => instance.view.feedbacks[feedbackId]

  feedbacks = {

    [feedbackType.isRunning]: {
      name: 'Playback running',
      type: 'boolean',
      defaultStyle: {
        bgcolor: colors.red,
        color: colors.white,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.isStopped]: {
      name: 'Playback stopped',
      type: 'boolean',
      defaultStyle: {
        bgcolor: colors.red,
        color: colors.white,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.isOnTime]: {
      name: 'Timer is running and on time',
      type: 'boolean',
      defaultStyle: {
        color: colors.green,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.isOverTime]: {
      name: 'Timer is over time',
      type: 'boolean',
      defaultStyle: {
        color: colors.red,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.isWarningYellow]: {
      name: 'Timer is showing yellow wrap-up warning',
      type: 'boolean',
      defaultStyle: {
        color: colors.yellow,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.isWarningRed]: {
      name: 'Timer is showing red wrap-up warning',
      type: 'boolean',
      defaultStyle: {
        color: colors.red,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.isFlashing]: {
      name: 'Flashing',
      type: 'boolean',
      defaultStyle: {
        bgcolor: colors.red,
        color: colors.white,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.blackoutEnabled]: {
      name: 'Blackout mode',
      type: 'boolean',
      defaultStyle: {
        bgcolor: colors.red,
        color: colors.white,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.focusEnabled]: {
      name: 'Message is fullscreen',
      type: 'boolean',
      defaultStyle: {
        bgcolor: colors.red,
        color: colors.white,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.onAirEnabled]: {
      name: 'ON AIR mode',
      type: 'boolean',
      defaultStyle: {
        bgcolor: colors.red,
        color: colors.white,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.messageIsShowing]: {
      name: 'Message showing',
      type: 'boolean',
      defaultStyle: {
        bgcolor: colors.red,
        color: colors.white,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.isConnected]: {
      name: 'Connected',
      type: 'boolean',
      defaultStyle: {
        bgcolor: colors.green,
        color: colors.white,
      },
      options: [],
      callback: isOn,
    },

    [feedbackType.groupColor]: {
      name: 'Group color',
      description: 'Background in the color of the timer\'s group. No change outside a group',
      type: 'advanced',
      options: [{
        type: 'dropdown',
        id: 'timer',
        label: 'Timer',
        default: 'current',
        choices: [{ id: 'current', label: 'Current timer' }, { id: 'next', label: 'Next timer' }],
      }],
      callback: (feedback) => {
        const { nextTimerGroupColor, currentTimerGroupColor } = instance.view.variables
        const bgcolor = hexToCompanionColor(feedback.options.timer === 'next' ? nextTimerGroupColor : currentTimerGroupColor)
        return bgcolor === null ? {} : { bgcolor, color: colors.white }
      },
    },

    [feedbackType.overUnder]: {
      name: 'Show is over/under',
      description: 'Over and under start at the tolerance of the room',
      type: 'boolean',
      defaultStyle: {
        color: colors.red,
      },
      options: [{
        type: 'dropdown',
        id: 'state',
        label: 'State',
        default: overUnderStates.over,
        choices: [
          { id: overUnderStates.over, label: 'Over' },
          { id: overUnderStates.on_time, label: 'On time' },
          { id: overUnderStates.under, label: 'Under' },
        ],
      }],
      callback: (feedback) => instance.view.feedbacks[feedbackType.overUnder] === feedback.options.state,
    },

    [feedbackType.actionFailed]: {
      name: 'Action failed',
      description: 'The last Stagetimer action of this button failed. Clears when it succeeds again. The error is in $(stagetimer:lastActionError)',
      type: 'advanced',
      options: [],
      callback: (feedback) => hasFailed(instance, feedback.controlId) ? warningIconResult(feedback.image) : {},
    },
  }

  return feedbacks
}

/**
 * @param { ModuleInstance } instance
 * @returns {void}
 */
export function loadFeedbacks (instance) {

  instance.setFeedbackDefinitions(
    generateFeedbacks(instance),
  )

}
