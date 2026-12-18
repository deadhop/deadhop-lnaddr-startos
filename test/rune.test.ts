// rune.ts writes SHA-256 out by hand, so it is checked against fixed vectors:
// a wrong constant or padding would still produce a rune, just a useless one.
// The rune below has the restriction text "=1" (its unique id).
// Run with: node --experimental-strip-types --test test/rune.test.ts
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { invoiceOnly, restrictRune } from '../startos/rune.ts'

// From the documentation of ccan's rune library (the C code Core Lightning uses).
test('matches the ccan documentation vector', () => {
  assert.equal(
    restrictRune('kr7AW-eJ2Munhv5ftu4rHqAnhxUpPQM8aOyWOmqiytk9MQ==', [
      'uid=rusty',
    ]),
    'Xyt5S6FKUnA2ppGB62c6HTPGojt2S7k2n7Cf7Tjj6zM9MSZ1aWQ9cnVzdHk=',
  )
})

test('appends the invoice-only restriction as one alternative list', () => {
  const rune = restrictRune(
    'kr7AW-eJ2Munhv5ftu4rHqAnhxUpPQM8aOyWOmqiytk9MQ==',
    invoiceOnly,
  )
  const text = Buffer.from(rune, 'base64url').subarray(32).toString()
  assert.equal(text, '=1&method=invoice|method=listinvoices')
})
