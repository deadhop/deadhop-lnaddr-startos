import { FileHelper } from '@start9labs/start-sdk'
import { chown, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { storeJson } from './fileModels/store.json'
import { invoiceOnly, restrictRune } from './rune'
import { sdk } from './sdk'
import {
  clnMount,
  clnRest,
  credentialsDir,
  lndMount,
  lndRest,
  nodeUid,
  settings,
  torSocks,
  uiPort,
} from './utils'

const defaultRelays =
  settings.find((s) => s.name === 'LNADDR_NODE_RELAYS')?.default ?? ''

/** A directory on one of this package's volumes, owned by the node's user. */
async function ownDir(path: string) {
  await mkdir(path, { recursive: true })
  await chown(path, nodeUid, nodeUid)
}

const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  )

export const main = sdk.setupMain(async ({ effects }) => {
  const entered = (await storeJson.read((s) => s.settings).const(effects)) ?? {}
  const backend =
    (await storeJson.read((s) => s.backend).const(effects)) ?? 'lnd'

  // StartOS creates volumes as root, and the image runs as its own user with
  // no shell to change that: the package does it here.
  await ownDir(sdk.volumes.main.subpath('node'))
  await ownDir(sdk.volumes.public.subpath(''))
  await ownDir(sdk.volumes.credentials.subpath(''))

  let mounts = sdk.Mounts.of()
    .mountVolume({
      volume: sdk.volumes.main,
      subpath: 'node',
      mountpoint: '/data',
      readonly: false,
    })
    .mountVolume({
      volume: sdk.volumes.credentials,
      subpath: null,
      mountpoint: credentialsDir,
      readonly: true,
    })
    .mountVolume({
      volume: sdk.volumes.public,
      subpath: null,
      mountpoint: '/public',
      readonly: false,
    })
  // LND's credentials for other packages: the `payments` tier, the
  // narrowest one that can make invoices. It can also pay, so the node
  // keeps it to itself; lnaddr only ever creates and looks up invoices.
  if (backend === 'lnd')
    mounts = mounts.mountDependency({
      dependencyId: 'lnd',
      volumeId: 'public',
      subpath: 'payments',
      mountpoint: lndMount,
      readonly: true,
    })
  const node = sdk.SubContainer.of(effects, { imageId: 'node' }, mounts, 'node')
  const page = sdk.SubContainer.of(
    effects,
    { imageId: 'node' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.public,
      subpath: null,
      mountpoint: '/public',
      readonly: true,
    }),
    'page',
  )

  // The Lightning node's credentials, copied into this package's own
  // credentials volume (not backed up), owner-only for the node's user: they
  // are written as root. Watching them restarts the node when they change.
  const save = async (name: string, content: string | Buffer) => {
    const to = sdk.volumes.credentials.subpath(name)
    await writeFile(to, content, { mode: 0o600 })
    await chown(to, nodeUid, nodeUid)
  }
  let credentials = false
  let rest: string | null = null
  if (backend === 'lnd') {
    await rm(sdk.volumes.credentials.subpath('rune'), { force: true })
    const rootfs = await node.rootfs
    const macaroonPath = `${rootfs}${lndMount}/payments.macaroon`
    const certPath = `${rootfs}${lndMount}/tls.cert`
    await FileHelper.string(macaroonPath).read().const(effects)
    await FileHelper.string(certPath).read().const(effects)
    if ((await exists(macaroonPath)) && (await exists(certPath))) {
      await save('payments.macaroon', await readFile(macaroonPath))
      await save('tls.cert', await readFile(certPath))
      credentials = true
    }
    rest = await lndRest(effects)
  } else {
    await rm(sdk.volumes.credentials.subpath('payments.macaroon'), {
      force: true,
    })
    await rm(sdk.volumes.credentials.subpath('tls.cert'), { force: true })
    // Core Lightning's rune for other packages can also pay. It is mounted
    // in a container of its own, where nothing runs, and the node only gets
    // a copy narrowed to making and looking up invoices.
    const source = sdk.SubContainer.of(
      effects,
      { imageId: 'node' },
      sdk.Mounts.of().mountDependency({
        dependencyId: 'c-lightning',
        volumeId: 'public',
        subpath: 'payments',
        mountpoint: clnMount,
        readonly: true,
      }),
      'rune',
    )
    const rune = await FileHelper.string(
      `${await source.rootfs}${clnMount}/rune`,
    )
      .read()
      .const(effects)
    if (rune?.trim()) {
      await save('rune', restrictRune(rune, invoiceOnly))
      credentials = true
    }
    rest = await clnRest(effects)
  }

  // The node: only outbound connections, to the relays and to the
  // Lightning node over the bridge. Until it has a gateway and that node, it
  // waits in setup mode and the Status page says what is missing.
  const env: Record<string, string> = {
    LNADDR_NODE_DATA_DIR: '/data',
    LNADDR_NODE_PUBLIC_DIR: '/public',
    LNADDR_NODE_RELAYS: defaultRelays,
    ...entered,
  }
  // What only this package knows: StartOS runs the node, the Lightning node is
  // StartOS's on this server (mainnet: the only chain StartOS's Bitcoin runs),
  // and where the Tor service's proxy is.
  env.LNADDR_NODE_PLATFORM = 'startos'
  env.LNADDR_NODE_NETWORK = 'bitcoin'
  if (rest && credentials && backend === 'cln') {
    env.LNADDR_NODE_BACKEND = 'cln'
    env.LNADDR_NODE_BACKEND_URL = `http://${rest}`
    env.LNADDR_NODE_BACKEND_SECRET_FILE = `${credentialsDir}/rune`
  } else if (rest && credentials) {
    env.LNADDR_NODE_BACKEND = 'lnd'
    env.LNADDR_NODE_BACKEND_URL = `https://${rest}`
    env.LNADDR_NODE_BACKEND_SECRET_FILE = `${credentialsDir}/payments.macaroon`
    // The bridge presents StartOS's certificate for its address, not LND's
    // own; LND's tls.cert holds the authority that signs both.
    env.LNADDR_NODE_BACKEND_TLS_CA_FILE = `${credentialsDir}/tls.cert`
  }
  const tor = await torSocks(effects)
  if (tor) env.LNADDR_NODE_TOR_PROXY = `socks5://${tor}`

  return sdk.Daemons.of(effects)
    .addDaemon('node', {
      subcontainer: node,
      exec: { command: sdk.useEntrypoint(), env },
      ready: {
        display: 'Lightning address node',
        gracePeriod: 120_000,
        fn: async () => {
          const ready = await node.exec(['/lnaddr-node', 'ready'], {
            env: { LNADDR_NODE_PUBLIC_DIR: '/public' },
          })
          if (ready.exitCode === 0)
            return { result: 'success', message: 'Serving through its relays' }
          if (!rest || !credentials)
            return {
              result: 'loading',
              message:
                backend === 'cln'
                  ? 'Waiting for Core Lightning (CLNrest must be on)'
                  : 'Waiting for LND',
            }
          if (await exists(sdk.volumes.public.subpath('node.pubkey')))
            return {
              result: 'loading',
              message:
                'Waiting for its settings: open the Status page, then Configure',
            }
          return { result: 'starting', message: null }
        },
      },
      requires: [],
    })
    .addDaemon('page', {
      subcontainer: page,
      exec: {
        command: ['/lnaddr-node', 'page'],
        env: {
          LNADDR_NODE_PLATFORM: 'startos',
          LNADDR_NODE_PUBLIC_DIR: '/public',
          LNADDR_NODE_PAGE_LISTEN: `0.0.0.0:${uiPort}`,
        },
      },
      ready: {
        display: 'Status page',
        gracePeriod: 30_000,
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, uiPort, {
            successMessage: 'The status page is ready',
            errorMessage: 'The status page is not ready',
          }),
      },
      requires: [],
    })
})
