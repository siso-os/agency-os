# 30-Second URL-to-Sandbox Demo Generator & SaaS-Replacement Calculator

Pure white-label, zero-dependency domain unit implementing:

1. **SSRF-Safe URL Intake & Brand Extractor** ([intake.ts](intake.ts)): fail-closed URL validator blocking private, loopback, link-local, metadata, internal TLD, obfuscated numeric IP, and non-HTTP(S) schemes (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`, `file://`, `gopher://`), paired with a pure HTML metadata parser that extracts brand name, WCAG AA contrast-adjusted primary color, currency (`VND`/`USD`/`GBP`/`EUR`), locale (`vi`/`en`), and business industry (`retail_shop`, `agency`, `clinic`, `hospitality`, `services`).
2. **Instant `<100ms` Synthetic Sandbox Seeder** ([seeder.ts](seeder.ts)): seeded Mulberry32 PRNG (zero unseeded `Math.random()`) producing deterministic white-label products/SKUs, synthetic `.sandbox.invalid` customers, orders, balanced `BigInt` double-entry journal lines, staff roles, ephemeral expiry token, and hard `outboundDisabled: true` safety policy.
3. **Transparent SaaS-Replacement & Token-Economics Calculator** ([roi-calculator.ts](roi-calculator.ts)): exact integer / `BigInt` minor-unit TCO model comparing a caller's current monthly SaaS subscriptions (per-seat, flat, hybrid, optional revenue-share plugins) against an owned local-first deployment (`0` per-seat SaaS tax) plus a metered AI token budget (`byok` or `prepaid_wallet`), with explicit `assumptions` and zero hidden multipliers.

No HTTP clients, databases, or system clocks live in this unit. Hosts supply fetched or offline HTML, explicit timestamps, and SaaS stack figures. The module door stays empty (`[]`) until a workspace screen adopts it; tests import [index.ts](index.ts).

## Where it is live

`node bos/bin/try-sandbox.mjs --serve` opens a page to paste an address into: their name and colour on the workspace named by
`SANDBOX_WORKSPACE`, and what their tools cost next to it. `node bos/bin/try-sandbox.mjs <address>` prints the same as JSON. The
figures are examples until somebody types their own.

## Guarantees

- **Fail-closed SSRF refusal**: `validatePublicUrl` rejects loopback, RFC 1918, CGNAT, link-local/IMDS (`169.254.169.254`), IPv6 loopback/ULA/link-local/IPv4-mapped (`[::1]`, `[::ffff:127.0.0.1]`, `[fc00::1]`), hex/octal/integer IP obfuscation, embedded credentials, and non-HTTP(S) schemes before any host fetch layer runs.
- **WCAG AA contrast safety**: `ensureWcagAaContrast` preserves brand hue and binary-searches HSL lightness so the returned `primaryHex` always reaches at least `4.5:1` contrast against `surfaceHex` (default `#FFFFFF`), along with optimal foreground ink (`#FFFFFF` or `#111827`).
- **Balanced BigInt double-entry ledger & sandbox safety**: Every seeded order posts balanced `BigInt` journal entries (`totalDebitsMinor === totalCreditsMinor` and net trial balance `=== 0n`). Every sandbox enforces `outboundDisabled: true`, `outboundMessagingAllowed: false`, `webhookDeliveryAllowed: false`, `realPaymentsAllowed: false`, and an explicit `expiresAt` session token.
- **Transparent integer ROI math**: Every SaaS comparison figure is derived strictly from caller-supplied line items and explicit caps in `BigInt` minor units, exposing `assumptions` and `conservationCheck` with zero unsourced multipliers.

## The page

- `offer.ts`: one address in, the whole answer out, with the link that opens the workspace. `page.ts`: its words and tables as text. `browser.ts`: the page at work without a server.
- `node bos/bin/try-sandbox.mjs --serve` serves it here. `node bos/bin/try-sandbox.mjs --build <new folder>` writes it as plain files for any host that serves a folder.
  `SANDBOX_WORKSPACE` is what it opens, `SANDBOX_NAME`, `SANDBOX_LOOK` (a stylesheet in place of `page.css`) and `SANDBOX_NOTE` make it yours.
- What somebody picks (`currency`, `look`, `lang`) goes before what is read. Their front page is only asked for when somebody presses the button; most sites refuse, and then the address does.

## Usage

```ts
import {
  generateDemoSandboxPackage,
  isSandboxSessionExpired,
  verifySandboxLedgerConservation,
} from './index.ts'

const result = generateDemoSandboxPackage({
  url: 'https://harbor-roasters.co.uk',
  intake: {
    html: `<!doctype html>
      <html lang="en">
        <head>
          <title>Harbor Roasters | Specialty Coffee & Bakery</title>
          <meta name="theme-color" content="#FACC15" />
          <meta name="description" content="Small-batch roastery, cafe menu, and table reservations." />
        </head>
        <body>£18.00 filter flight</body>
      </html>`,
  },
  seed: {
    nowMs: 1_760_000_000_000,
    ttlSeconds: 1800,
  },
  roi: {
    seatCount: 15,
    horizonMonths: 36,
    saasStack: [
      {
        id: 'pos',
        name: 'Cloud POS & Inventory',
        category: 'pos_erp',
        pricingModel: 'hybrid',
        baseMonthlyMinor: 7_900n,
        perSeatMonthlyMinor: 2_500n,
      },
      {
        id: 'crm',
        name: 'Team CRM & Helpdesk',
        category: 'crm',
        pricingModel: 'per_seat',
        baseMonthlyMinor: 0n,
        perSeatMonthlyMinor: 3_500n,
      },
    ],
    ownedDeployment: {
      oneTimeSetupMinor: 250_000n,
      monthlyHostingMinor: 4_500n,
    },
    aiTokenBudget: {
      mode: 'prepaid_wallet',
      monthlyCapMinor: 10_000n,
      estimatedMonthlyInputTokens: 4_000_000n,
      estimatedMonthlyOutputTokens: 1_000_000n,
      inputRatePerMillionTokensMinor: 150n,
      outputRatePerMillionTokensMinor: 600n,
    },
  },
})

if (result.ok) {
  const ledgerProof = verifySandboxLedgerConservation(result.sandbox)
  const expired = isSandboxSessionExpired(result.sandbox.session, 1_760_000_000_000)
  console.log(result.brand.brandName, ledgerProof.ok, expired, result.roi?.horizonDeltaMinor)
}
```

## Verification

From the package root:

```sh
npx vitest run bos/test/wave5-demo-sandbox.test.ts host/test/brand-tree.test.ts host/test/scratch-paths.test.ts bos/test/module.test.ts
```

## MIT License

Copyright (c) 2026 Agency OS contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
