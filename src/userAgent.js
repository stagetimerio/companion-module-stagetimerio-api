import pkg from '../package.json' with { type: 'json' }

/**
 * Sent with every request and event stream.
 * Lets the Stagetimer server tell Companion apart from other API clients.
 */
export const userAgent = `stagetimer-companion/${pkg.version}`
