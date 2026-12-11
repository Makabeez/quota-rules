<div align="center">

<img src="assets/banner.svg" alt="quota-rules banner" width="100%"/>

**The France–Geneva telework rules as tested code: how many home-office days you have left, and the date you cross the line.**

[![Live app](https://img.shields.io/badge/Live_app-coming_soon-38bdf8?style=for-the-badge)](#)
[![Official examples](https://img.shields.io/badge/Official_examples-8%2F8_pass-22c55e?style=for-the-badge)](#verified-against-the-official-examples)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](LICENSE)
[![Built for AWS Amplify](https://img.shields.io/badge/Built_for-AWS_Amplify-ff9900?style=for-the-badge)](https://aws.amazon.com/amplify/)

![Node](https://img.shields.io/badge/node-%E2%89%A522.12-339933) ![Dependencies](https://img.shields.io/badge/dependencies-0-blue) ![Tests](https://img.shields.io/badge/tests-12_passing-22c55e)

</div>

> About 96,000 people live in France and work in Geneva. Work from home more than 40% of the year, and every home day becomes taxable in France, from day one. Employers report the year's rate only after it ends. `quota-rules` is the engine behind **Quota**, the app that shows you the line before you cross it.

## Try it in 30 seconds

No install, no account, no keys. Node 22.12 or later:

```bash
git clone https://github.com/Makabeez/quota-rules.git && cd quota-rules
node bin/quota-rules.js examples
node bin/quota-rules.js forecast --days examples/sample-2026.csv --as-of 2026-06-30
```

```text
Quota 2026 - as of 2026-06-30 (simplified method, 240 working days)

So far
  Home days        52.5 of 96 allowed  (43.5 left)
  Mission days     3 France, 2 elsewhere  (5 of 10 covered)
  Rate so far      24.0% of the year (limit 40%)
  Social security  23.1% worked in France (estimate)

Projection to 31 Dec (pace: 2.2 home days/week, history)
  Home days        105  -> tax rate 43.8%
  Tax status       OVER 40%: every home and mission day taxable in France
  Crosses 40%      2026-11-27
  Social security  45.0% in France -> framework-agreement (25% line: 2026-07-16, 50% line: not this year)
```

What if this person drops to 1.5 home days a week from July?

```bash
node bin/quota-rules.js forecast --days examples/sample-2026.csv --as-of 2026-06-30 --home-per-week 1.5
#   Crosses 40%      not this year
```

## Why

Two rule sets apply to the same home-office days, and their thresholds don't line up:

| Rule | Threshold | What happens if you cross it |
| --- | --- | --- |
| **Tax** (France–Switzerland agreement, Geneva) | 40% of annual working time, temporary missions included up to 10 days | The salary for **every** telework day is taxable in France, from day one |
| **Social security** (EU/EEA/CH Framework Agreement) | 25% / under 50% over 12 months | 25–49.9%: stays Swiss only if the employer files an A1. 50%+: moves to France |

Employers track this for payroll. Employees get a yearly figure after the fact. `quota-rules` turns the rules into a budget you can see during the year, and a forecast of when you will run out.

## Verified against the official examples

`node bin/quota-rules.js examples` runs the engine against every worked example the authorities publish. All assume 240 working days.

| Example | Telework | Missions | Official outcome | Engine |
| --- | --- | --- | --- | --- |
| Geneva 1 | 72 | 0 | All 240 days taxed in CH, rate 30% | PASS |
| Geneva 2 | 0 | 30 | 10 missions count, 20 taxed in FR | PASS |
| Geneva 3 | 91 | 8 | Only 5 missions fit under 40%, 3 taxed in FR | PASS |
| Geneva 4 | 84 | 24 | 10 missions count, 14 taxed in FR | PASS |
| Geneva 5 | 144 | 10 | Over 40%: agreement does not apply, 154 days taxed in FR | PASS |
| ESTV 1 | 43 | 12 FR + 19 other | 10 imputed, 21 taxed in FR | PASS |
| ESTV 2 | 53 | 7 FR + 36 other | French missions imputed first (7 + 3), 33 taxed in FR | PASS |
| ESTV 3 | 91 | 5 FR + 5 other | Only the 5 French missions fit, 5 taxed in FR | PASS |

Sources: [Geneva tax authority, employer presentation](https://www.ge.ch/document/43032/annexe/file/609329) · [ESTV worked examples, interpretive agreement of 29 April 2026](https://www.estv.admin.ch/dam/fr/sd-web/Hy-Y-kaO7eLV/int-laender-fr-dba-exemplare-ai-cdi-20260429-fr.pdf)

## The rules, as data

Every threshold lives in [`rules/fr-ch-geneva.json`](rules/fr-ch-geneva.json) with its source URL and an as-of date (**9 December 2026**). The code reads the numbers from there; nothing is hard-coded.

1. Telework from France up to **40%** of annual working time keeps the whole salary taxable in Switzerland ([ge.ch](https://www.ge.ch/imposition-du-teletravail-personnes-frontalieres/40-activite-teletravail)).
2. Up to **10 mission days** a year (France or a third state) count toward the same 40%. They are imputed **after** telework, only within the remaining quota, French days first ([ESTV](https://www.estv.admin.ch/dam/fr/sd-web/Hy-Y-kaO7eLV/int-laender-fr-dba-exemplare-ai-cdi-20260429-fr.pdf)).
3. Mission days beyond the cap or the quota are taxable in France.
4. If telework **alone** exceeds 40%, the agreement does not apply: every telework and mission day is taxable in France from day one ([ge.ch](https://www.ge.ch/imposition-du-teletravail-personnes-frontalieres/au-dela-40-activite-teletravail)).
5. Part-time: the limit is pro rata (80% → 192 days → 76.8 home days).
6. Social security: under 25% / 25–49.9% with an A1 / 50%+ ([PwC](https://pwc.ch/en/insights/mybusiness/cross-border-homeoffice-work.html), [KPMG](https://kpmg.com/xx/en/our-insights/gms-flash-alert/flash-alert-2024-020.html)).

## Architecture

```text
 days.csv / app database
          │
          ▼
 ┌─────────────────┐     ┌──────────────────────────┐
 │ parseDaysCsv    │     │ rules/fr-ch-geneva.json  │
 │ tally           │     │ thresholds + sources     │
 └────────┬────────┘     └────────────┬─────────────┘
          │                           │
          ▼                           ▼
 ┌──────────────────────────────────────────────────┐
 │ forecastYear                                     │
 │  ├─ assessTax            40% + 10 mission days   │
 │  ├─ assessSocialSecurity 25% / 50% (estimate)    │
 │  └─ workingDaysBetween   Geneva holidays         │
 └──────────────────────────┬───────────────────────┘
                            ▼
        budget so far · projection · crossing dates
```

## How the forecast works

1. Logged days up to `--as-of` give the budget so far.
2. The pace is the share of home days over the last 8 weeks of logged working days, or your what-if (`--home-per-week`). Business trips are one-offs: they count when you log or plan them and are never extrapolated.
3. The remaining Geneva working days (weekdays minus cantonal holidays) are scaled so the year adds up to 240 × your rate. This spreads leave evenly.
4. Days you already planned (for example a holiday or a known home week) are used as planned.
5. The first date where cumulative home days pass 40% is the crossing date.

## Log format

```csv
date,kind,country,fraction
2027-01-04,home,,
2027-01-05,office,,
2027-01-06,home,,0.5
2027-01-07,mission,FR,
2027-01-08,mission,OTHER,
2027-01-11,off,,
```

`kind` is `office`, `home`, `mission` or `off`. `country` applies to missions: `FR` (default) or `OTHER`. `fraction` is `1` (default) or `0.5`; a half home day counts half home, half office.

## Use it as a library

```js
import { loadRules, parseDaysCsv, forecastYear } from 'quota-rules';

const rules = loadRules();
const days = parseDaysCsv(csvText);
const f = forecastYear({ days, year: 2027, asOf: '2027-03-31', workRate: 0.8 }, rules);
console.log(f.crossings.tax40); // '2027-10-14', 'already' or null
```

Types ship in `index.d.ts`. Zero runtime dependencies.

## What it does not do

- **It is not tax advice.** It counts days against published thresholds. It does not compute any tax in francs or euros.
- **Only one profile:** a resident of France employed in Geneva. Other cantons, Luxembourg, Belgium and Germany have different rules and are not modelled.
- **Quasi-resident status** (the 90% income test) is not modelled.
- **Social security is an estimate.** The legal test runs over 12 months and depends on your employer's A1 filing. The engine uses the calendar year.
- **Exact counting method:** the engine defaults to the simplified method (240 days). Pass `--working-days` for your exact count; hour-based counting is not supported.
- **Your employer's count wins.** Employers choose the unit (days, half days or hours) and report the official rate.

## Real vs simulated

| Item | Status |
| --- | --- |
| Rules and thresholds | Real, from official sources, as of 9 Dec 2026 |
| Official worked examples | Real, copied from the sources above |
| `examples/sample-2026.csv` | **Simulated**: generated by `scripts/make-sample.js`, not a real person |

## Local development

```bash
npm test          # 12 tests, Node's built-in runner, no install
npm run demo      # examples + sample forecast
```

## License

[MIT](LICENSE) © 2026 Makabeez. Built for the AWS Amplify your Ideas Competition.
