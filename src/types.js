//
// Companion type aliases
//

/** @typedef {import('@companion-module/base').SomeCompanionConfigField} SomeCompanionConfigField */
/** @typedef {import('@companion-module/base').CompanionOptionValues} CompanionOptionValues */

/** @typedef {import('@companion-module/base').CompanionActionDefinitions} CompanionActionDefinitions */
/** @typedef {import('@companion-module/base').CompanionActionEvent} CompanionActionEvent */
/** @typedef {import('@companion-module/base').DropdownChoice[]} CompanionDropdownOptions */

/** @typedef {import('@companion-module/base').CompanionButtonStepActions} CompanionButtonStepActions */
/** @typedef {import('@companion-module/base').SomeCompanionActionInputField} SomeCompanionActionInputField */
/** @typedef {import('@companion-module/base').CompanionButtonStyleProps} CompanionButtonStyleProps */

/** @typedef {import('@companion-module/base').CompanionPresetDefinitions} CompanionPresetDefinitions */
/** @typedef {import('@companion-module/base').CompanionPresetFeedback} CompanionPresetFeedback */

/** @typedef {import('@companion-module/base').CompanionVariableDefinition} CompanionVariableDefinition */

/** @typedef {import('@companion-module/base').CompanionFeedbackDefinitions} CompanionFeedbackDefinitions */
/** @typedef {import('@companion-module/base').CompanionBooleanFeedbackDefinition} CompanionBooleanFeedbackDefinition */

/** @typedef {Object<string, import('@companion-module/base').CompanionFeedbackDefinition>} Feedbacks */
/** @typedef {Object<string, import('@companion-module/base').CompanionPresetFeedback>} PresetFeedbacks */

//
// Module types
//

/** @typedef {import('./index.js').ModuleInstance} ModuleInstance */

/**
 * Module configuration
 *
 * @typedef { object } StagetimerConfig
 * @property { string } roomId
 * @property { string } apiKey
 * @property { string } apiUrl
 */

//
// API v2. The full description is in the OpenAPI document of the API.
//

/**
 * @typedef {object} ApiResponse
 * @property {string} message
 * @property {any} data
 * @property {{ timers: Timer[] }} [included]
 * @property {{ server_time: number }} meta
 */

/**
 * One of `ends_at` and `remaining_ms` is set, the other one is `null`.
 *
 * @typedef {object} Playback
 * @property {'ready' | 'running' | 'paused'} state
 * @property {number | null} started_at - a new value is a new start
 * @property {number | null} ends_at - only while it runs
 * @property {number | null} remaining_ms - only while it does not run
 * @property {number} total_ms
 * @property {number} speed - not 1 only for time_warp
 */

/**
 * @typedef {object} Status
 * @property {string} room_id
 * @property {Playback} playback
 * @property {LiveTimer | null} active_timer
 * @property {LiveTimer | null} next_timer
 * @property {(Omit<Message, 'index'> & { fullscreen: boolean })[]} active_messages
 * @property {boolean} blackout
 * @property {boolean} on_air
 */

/**
 * @typedef {object} LiveTimer
 * @property {string} id
 * @property {string} name
 * @property {string} speaker
 * @property {string} type
 * @property {string} appearance
 * @property {number | null} duration_ms - null for finish_time
 * @property {{ yellow: { at_ms: number }, red: { at_ms: number } }} wrap_up
 * @property {string | null} cue_number - number as the controller shows it, for example `2.1`
 * @property {{ id: string, title: string, color: string | null } | null} group
 */

/**
 * @typedef {LiveTimer & {
 *   notes: string,
 *   labels: { name: string, color: string }[],
 *   start_time: string | null,
 *   fields: Record<string, unknown>,
 * }} Timer
 */

/**
 * @typedef {object} Message
 * @property {string} id
 * @property {number} index - from 1
 * @property {string} text
 * @property {string} color
 * @property {boolean} bold
 * @property {boolean} uppercase
 */

/**
 * @typedef {object} Room
 * @property {string} id
 * @property {string} name
 * @property {string} timezone
 * @property {{ tod_format: string, overtime_prefix: '+' | '-', behavior: 'continue' | 'stop' | 'hide' }} settings
 */

/**
 * All instants are in epoch ms.
 *
 * @typedef {object} RoomTiming
 * @property {'ready' | 'live' | 'ended'} state
 * @property {number | null} planned_end
 * @property {number | null} expected_end
 * @property {number | null} slips_from - from here, `expected_end` moves with the clock
 * @property {number | null} over_under_ms
 * @property {'over' | 'on_time' | 'under' | null} over_under
 * @property {number} tolerance_ms
 */

//
// State
//

/** @typedef {{ room: Room, timers: Timer[], messages: Message[] }} Snapshot */

/**
 * @typedef {object} State
 * @property {boolean} isConnected
 * @property {number} serverTimeDiff
 * @property {Room | null} room
 * @property {Status | null} status
 * @property {Map<string, Timer>} timers
 * @property {Map<string, Message>} messages
 * @property {RoomTiming | null} timing
 * @property {boolean} isFlashing
 * @property {number | null} lastStartedAt
 */

/**
 * @typedef {object} View
 * @property {Record<string, string | number | boolean | undefined>} variables
 * @property {Record<string, string | boolean | null>} feedbacks - each feedback is checked when its value changes
 * @property {string[]} newSlugs - fields that have no variable yet
 */

/**
 * @typedef {object} ActionContext
 * @property {CompanionOptionValues} options
 * @property {import('./api.js').ApiClient} api
 * @property {(verb: string, body?: object) => Promise<ApiResponse>} control - a live action, for example `start`
 * @property {(response: ApiResponse) => ApiResponse} useStatus
 * @property {() => Promise<unknown>} waitForEarlier - until the API answered all earlier actions
 * @property {() => Promise<State>} readState - after all earlier actions
 */

/**
 * A DHMS object containing the components for calculating and formatting durations.
 *
 * @typedef {object} DhmsObj
 * @property { 0 | 1 } negative
 * @property {number} days
 * @property {number} hours
 * @property {number} minutes
 * @property {number} seconds
 * @property {number} hoursSum
 */

/**
 * An object containing formatted duration components
 *
 * @typedef {object} FormattedDhmsObj
 * @property {string} hhh   formatted hoursSum
 * @property {string} mm    formatted minutes
 * @property {string} ss    formatted seconds
 * @property {string} human hhh:mm:ss
 */

/**
 * Custom type for defining buttons for Presets,
 * that will be turned into {@link CompanionPresetDefinitions}
 *
 * @typedef {object} PresetDefinition
 * @property {string} name Name of the button
 * @property {string} actionId ID of the Action
 * @property {CompanionOptionValues} [actionOptions] Override Action options
 * @property {CompanionButtonStepActions[]} [steps] Button action steps
 * @property {CompanionButtonStyleProps} [style] Button style
 * @property {CompanionPresetFeedback[]} [feedbacks] Button action feedbacks
 */

/**
 * Dictionary of custom button definitions ({@link PresetDefinition})
 *
 * @typedef {Object.<string, Array<PresetDefinition>>} PresetDefinitions
 */
