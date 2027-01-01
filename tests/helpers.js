import { ApiClient } from '../src/api.js'
import { createState } from '../src/state.js'

export const NOW = 1_800_000_000_000

/** A timer of API v2 */
export function timer (id, values = {}) {
  return {
    id, name: '', speaker: '', notes: '', labels: [], type: 'DURATION', appearance: 'COUNTDOWN', trigger: 'MANUAL',
    duration_ms: 600_000, start_time: null, finish_time: null, yellow_ms: 60_000, red_ms: 15_000, fields: {}, cue_number: '1', group: null,
    ...values,
  }
}

export function room (values = {}) {
  return { id: 'ABCD1234', name: 'Show', timezone: 'UTC', settings: { tod_format: 'H:mm:ss', behavior: 'continue', overtime_prefix: '+' }, ...values }
}

/** Runs since NOW when `running` */
export function status (values = {}, timeset = {}) {
  return {
    room_id: 'ABCD1234',
    timeset: { running: false, kickoff: NOW, deadline: NOW + 600_000, last_stop: NOW, warped_deadline: null, ...timeset },
    active_timer: null, next_timer: null, active_messages: [], blackout: false, on_air: false,
    ...values,
  }
}

/** Stand-in for the module instance. It records all that Companion gets. */
export function fakeInstance (state = {}) {
  const instance = {
    config: {},
    state: { ...createState(), ...state },
    view: null,
    fieldSlugs: new Set(),
    variables: {},
    feedbackChecks: [],
    logs: [],
    log: (level, text) => instance.logs.push({ level, text }),
    updateStatus: (...args) => { instance.status = args },
    setActionDefinitions: (definitions) => { instance.actions = definitions },
    setFeedbackDefinitions: (definitions) => { instance.feedbacks = definitions },
    setPresetDefinitions: (definitions) => { instance.presets = definitions },
    setVariableDefinitions: (definitions) => { instance.definitions = definitions },
    setVariableValues: (values) => Object.assign(instance.variables, values),
    checkFeedbacks: (...ids) => instance.feedbackChecks.push(...ids),
  }
  return instance
}

/** API client that records the requests below the room. `answer` can throw. */
export function fakeApi (answer = () => ({})) {
  const api = new ApiClient({ apiUrl: 'http://localhost/v2/', apiKey: 'KEY', roomId: 'ABCD1234' })
  api.sent = []
  api.send = async (method, path, body) => {
    const request = [method, path.replace('rooms/ABCD1234', ''), ...(body ? [body] : [])]
    api.sent.push(request)
    return { message: 'ok', data: {}, meta: { server_time: Date.now() }, ...await answer(...request) }
  }
  return api
}
