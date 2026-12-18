import { storeJson } from '../fileModels/store.json'
import { sdk } from '../sdk'
import { settings } from '../utils'

const { InputSpec, Value } = sdk

// One field per setting in profile.json, the file the Umbrel app is checked
// against too: both platforms offer the same settings with the same notes.
const fields = Object.fromEntries(
  settings.map((s) => [
    s.name,
    s.options
      ? Value.select({
          name: s.label,
          description: s.note,
          default: s.default ?? s.options[0],
          values: Object.fromEntries(s.options.map((o) => [o, o])),
        })
      : Value.text({
          name: s.label,
          description: s.note,
          default: s.default ?? null,
          required: s.required,
        }),
  ]),
)

// StartOS only: which of this server's Lightning nodes makes the invoices.
// Umbrel has LND alone, so this is not in profile.json.
const inputSpec = InputSpec.of({
  backend: Value.select({
    name: 'Lightning node',
    description:
      'The Lightning node on this server that makes the invoices. Core Lightning needs CLNrest turned on (its default), and lnaddr gets a key that can only make and look up invoices. LND has no such key for other services: the one lnaddr gets can also pay. Switch nodes only when no invoices are waiting to be paid: afterwards lnaddr asks the new node, so a late payment to an old invoice still arrives but does not show as paid.',
    default: 'lnd',
    values: { lnd: 'LND', cln: 'Core Lightning' },
  }),
  ...fields,
})

export const configure = sdk.Action.withInput(
  'configure',
  {
    name: 'Configure',
    description:
      "Your Lightning node, your gateway's key, the addresses this node serves, who may manage it, and its relays. The Status page shows this node's key, for your gateway.",
    warning: null,
    allowedStatuses: 'any',
    group: 'Configuration',
    visibility: 'enabled',
  },
  inputSpec,
  async ({ effects }) => {
    const store = await storeJson.read().const(effects)
    return { backend: store?.backend ?? 'lnd', ...store?.settings }
  },
  async ({ effects, input }) => {
    // Keep only what was entered: an empty field leaves the setting unset,
    // and so does "false" (a select always has a value). That matches Umbrel,
    // where an untouched setting is absent, and keeps a node with no
    // gateway yet in setup mode.
    const values: Record<string, string> = {}
    const { backend, ...entered } = input as Record<string, unknown>
    for (const [k, v] of Object.entries(entered)) {
      if (typeof v === 'string' && v.trim() !== '' && v !== 'false')
        values[k] = v.trim()
    }
    // Replace, not merge: a field emptied here must disappear from the service.
    const store = await storeJson.read().once()
    await storeJson.write(effects, {
      ...store,
      backend: backend === 'cln' ? 'cln' : 'lnd',
      settings: values,
    })
  },
)
