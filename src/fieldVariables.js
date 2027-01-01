const CURRENT_PREFIX = 'currentTimerField.'
const NEXT_PREFIX = 'nextTimerField.'

/**
 * Companion drops a variable ID with other characters than letters, digits, `-`, `_` and `.`.
 *
 * @param {string} key
 * @returns {string} `VT image` becomes `vt_image`. Empty when no usable character remains.
 */
export function slugifyFieldKey (key) {
  return key
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

/**
 * @param {unknown} value - any JSON value
 * @returns {string|number|boolean|undefined} nested values as a JSON string, for `jsonpath`
 */
export function toVariableValue (value) {
  if (value === null || value === undefined) return undefined
  return typeof value === 'object' ? JSON.stringify(value) : /** @type {string|number|boolean} */ (value)
}

/**
 * @param {Record<string, unknown>} [fields]
 * @returns {string} empty when the timer has no fields
 */
export function formatFieldsJson (fields) {
  return fields && Object.keys(fields).length ? JSON.stringify(fields) : ''
}

/**
 * @param {Iterable<string>} slugs
 * @returns {{variableId: string, name: string}[]}
 */
export function fieldVariableDefinitions (slugs) {
  return [...slugs].flatMap((slug) => [
    { variableId: `${CURRENT_PREFIX}${slug}`, name: `Current timer field: ${slug}` },
    { variableId: `${NEXT_PREFIX}${slug}`, name: `Next timer field: ${slug}` },
  ])
}

/**
 * @param {Set<string>} knownSlugs
 * @param {Record<string, unknown>} [currentFields]
 * @param {Record<string, unknown>} [nextFields]
 * @returns {{newSlugs: string[], values: Record<string, string|number|boolean|undefined>}}
 *   `values` holds every known slug. A key a timer lacks is undefined, or the variable keeps
 *   the previous timer's value.
 */
export function buildFieldValues (knownSlugs, currentFields, nextFields) {
  const current = bySlug(currentFields)
  const next = bySlug(nextFields)
  const slugs = new Set([...knownSlugs, ...current.keys(), ...next.keys()])
  const values = Object.fromEntries([...slugs].flatMap((slug) => [
    [`${CURRENT_PREFIX}${slug}`, current.get(slug)],
    [`${NEXT_PREFIX}${slug}`, next.get(slug)],
  ]))
  return { newSlugs: [...slugs].filter((slug) => !knownSlugs.has(slug)), values }
}

/**
 * @param {Record<string, unknown>} [fields]
 * @returns {Map<string, string|number|boolean|undefined>}
 */
function bySlug (fields) {
  const entries = Object.entries(fields ?? {}).map(([key, value]) => [slugifyFieldKey(key), toVariableValue(value)])
  return new Map(entries.filter(([slug]) => slug))
}
