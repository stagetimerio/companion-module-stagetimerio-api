import { InstanceBase, runEntrypoint, InstanceStatus } from '@companion-module/base'
import { UpgradeScripts } from './upgrades.js'
import { initialConfig, validateConfig, configFields } from './config.js'
import { createState, startClock, stopClock } from './state.js'
import { ApiClient } from './api.js'
import { connectionStart, connectionStop } from './connection.js'
import { loadActions } from './actions.js'
import { loadFeedbacks } from './feedbacks.js'
import { loadVariables } from './variables.js'
import { loadPresets } from './presets.js'
import { clearActionResults } from './actionErrors.js'

/**
 * @extends {InstanceBase<StagetimerConfig>}
 */
export class ModuleInstance extends InstanceBase {

  config = initialConfig
  state = createState()

  /** @type {View | null} What Companion shows now */
  view = null

  /** @type {ApiClient | null} */
  apiClient = null

  /** @type {Set<string>} Field variables only grow, so an action that uses one survives a timer without it */
  fieldSlugs = new Set()

  /**
   * @param {StagetimerConfig} config
   * @returns {Promise<void>}
   */
  async init (config) {
    await this.configure(config)
  }

  /**
   * @param {StagetimerConfig} config
   * @returns {Promise<void>}
   */
  async configUpdated (config) {
    await this.configure(config)
  }

  /**
   * @param {StagetimerConfig} config
   * @returns {Promise<void>}
   */
  async configure (config) {
    connectionStop()
    this.config = config
    this.apiClient = new ApiClient(config)
    // The data of a different room must not stay
    clearTimeout(this.flashTimer)
    this.state = createState()

    loadVariables(this)
    startClock(this)
    loadActions(this)
    loadFeedbacks(this)
    loadPresets(this)
    // New settings start clean: no warning signs, empty `lastActionError`
    clearActionResults(this)

    try {
      validateConfig(config)
    } catch (error) {
      this.updateStatus(InstanceStatus.BadConfig)
      this.log('error', error.message)
      return
    }
    connectionStart(this)
  }

  getConfigFields () {
    return configFields
  }

  async destroy () {
    connectionStop()
    stopClock()
    clearTimeout(this.flashTimer)
  }
}

runEntrypoint(ModuleInstance, UpgradeScripts)
