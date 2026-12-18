<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://deadhop.run/docs/mark-fog.svg">
  <img alt="deadhop mark" src="https://deadhop.run/docs/mark.svg" width="72">
</picture>

# deadhop lnaddr for StartOS

A Lightning address (`you@yourdomain.com`) for your node with no open port, packaged for
[StartOS](https://start9.com).

[![CI](https://img.shields.io/github/actions/workflow/status/deadhop/deadhop-lnaddr-startos/ci.yml?branch=main&style=for-the-badge&label=ci)](https://github.com/deadhop/deadhop-lnaddr-startos/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/deadhop/deadhop-lnaddr-startos?style=for-the-badge)](LICENSE)
[![Docs](https://img.shields.io/badge/docs-deadhop.run-e8c547?style=for-the-badge)](https://deadhop.run/docs/lnaddr/)

</div>

> [!WARNING]
> **Beta.** deadhop lnaddr is beta software, and there could be bugs. It has only been tested
> with small amounts: start small, with sums you can afford to lose. Known problems are in the
> [open issues](https://github.com/deadhop/deadhop-lnaddr-startos/issues); please report anything else you find.

## Read this first: with LND on StartOS, this package can spend

StartOS's LND exports no invoice-only macaroon for other apps. The narrowest one it offers,
`payments.macaroon`, can create and look up invoices, and it can also send Lightning payments
from your node. This package uses it because there is no narrower one. lnaddr itself only ever
creates and looks up invoices, but anyone who took over this package's container could spend
from your node.

On umbrelOS, and anywhere you run `lnaddr-node` yourself, the node uses LND's invoice-only
`invoice.macaroon`, which cannot spend. If that difference matters to you, run `lnaddr-node` on
another host with an invoice-only macaroon
([backends](https://deadhop.run/docs/lnaddr/backends.html)) instead of installing this package.

With Core Lightning, the node holds a key that cannot spend. Core Lightning's package exports a
rune that can also pay, but whoever holds a rune can narrow it. This package narrows it to
`invoice` and `listinvoices` before `lnaddr-node` sees it. The original is read in a separate
container where nothing runs. Someone who took over the whole package, and not just the node,
could still read it.

This package runs [lnaddr-node](https://github.com/deadhop/lnaddr) and its status page on
StartOS 0.4, next to LND or Core Lightning on the same server. A Lightning address is a web address, so it also
needs `lnaddr-gateway` on a public host with your domain
([quick start](https://deadhop.run/docs/lnaddr/quickstart.html)). The node opens no port. The
gateway asks it for invoices over Nostr relays, end-to-end encrypted, and checks every invoice
before a payer's wallet sees it.

**The credential.** With Core Lightning: the narrowed rune above, over CLNrest. StartOS's LND gives other packages three macaroons, and none of them is
limited to invoices. With LND, this package uses the narrowest one that can make invoices, the `payments`
tier, which can also send payments. lnaddr itself only creates and looks up invoices. The
credential is copied into a volume of this package that is never backed up, readable only by the
node.

## Install

1. Download `deadhop-lnaddr_x86_64.s9pk` (or `_aarch64`) from the
   [releases page](https://github.com/deadhop/deadhop-lnaddr-startos/releases).
2. In StartOS, choose **Sideload** (top bar) and pick the file.
3. Before the first start, open **Actions & Config → Configure**, choose your Lightning node (LND or Core Lightning),
   enter the gateway's public key and your addresses, and save. Configure works while the service is stopped.
4. Start the service and open the **Status page** interface. It shows this node's public key.
   Give it to your gateway (`LNADDR_GATEWAY_NODE`).

## Updates

The package follows lnaddr's releases, usually within a day and always within 7 days of a
release (the same day for a security fix). Sideload the new release over the installed one.
[RELEASING.md](RELEASING.md) says how each one is made.

## Problems

For problems with the package itself (installing, Configure, updates on StartOS),
[open an issue here](https://github.com/deadhop/deadhop-lnaddr-startos/issues). Problems with
lnaddr's behaviour (invoices, the gateway, relays) go to
[deadhop/lnaddr](https://github.com/deadhop/lnaddr/issues).

## This repository

| Path | What |
| --- | --- |
| `startos/` | The package: manifest, daemons, actions, interfaces, backups, versions (SDK 4.1.0) |
| `release.json` | What the package ships: the lnaddr version, the packaging revision, the image pinned by digest. Only `just bump` writes it. |
| `profile.json` | The settings Configure offers. The Umbrel app ([deadhop/umbrel](https://github.com/deadhop/umbrel)) has the same file. |
| `scripts/` | `startos.mjs` (bump, check, parity) and `release-lib.mjs`, shared byte for byte with deadhop/umbrel and the other StartOS packages |

`just check` is the gate, and CI builds both `.s9pk` files on every pull request.
[RELEASING.md](RELEASING.md) has the release steps.

## License

[MIT](LICENSE)
