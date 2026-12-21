export const DEFAULT_LANG = 'en_US'

// The package's own strings are plain English and not translated yet.
const dict = {} as const

/**
 * Plumbing. DO NOT EDIT.
 */
export type I18nKey = keyof typeof dict
export type LangDict = Record<(typeof dict)[I18nKey], string>
export default dict
