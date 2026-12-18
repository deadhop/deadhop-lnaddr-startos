# deadhop lnaddr

> **Beta.** deadhop lnaddr is beta software, and there could be bugs. It has only been tested
> with small amounts: start small, with sums you can afford to lose. Known problems are in the
> open issues: https://github.com/deadhop/lnaddr/issues

This service is the node half of a Lightning address (you@yourdomain.com). It makes invoices
with LND or Core Lightning on this server for your gateway, which it reaches only through Nostr relays. It opens
no port.

## Before you start

A Lightning address is a web address, so it needs a public host with your domain. Run
`lnaddr-gateway` there and have its public key ready (`lnaddr-gateway pubkey` prints it):
https://deadhop.run/docs/lnaddr/quickstart.html

LND or Core Lightning must be installed. LND needs its wallet created and unlocked; Core
Lightning needs CLNrest turned on, which is its default.

## Set it up

1. Before the first start, **Actions & Config → Configure**: choose your Lightning node, enter the gateway's public key
   and the addresses this node serves (the names before the @), and save.
2. Start the service and open the **Status page** interface. It shows this node's public key.
3. On the gateway, add that key (`LNADDR_GATEWAY_NODE`). The node starts serving once the gateway knows it.
4. Check the Status page, then ask your gateway for a small invoice and pay it.

## The credential

With Core Lightning, the node gets a key that can only make and look up invoices.

StartOS's LND has no invoice-only macaroon for other services. With LND, this service uses its
`payments` macaroon, which can also send payments; lnaddr only creates and looks up invoices.
The copy it keeps is not in its backup.

## Backups

The backup holds the node's Nostr key, its invoice record and your settings. The Lightning
node's credentials are copied again from it at each start.

More: https://deadhop.run/docs/lnaddr/
