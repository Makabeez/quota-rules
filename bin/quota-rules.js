#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadRules, assessTax, parseDaysCsv, forecastYear } from '../src/index.js';
import { OFFICIAL_EXAMPLES, checkExample } from '../src/examples.js';

const HELP = `quota-rules - home-office day budget for cross-border workers (France -> Geneva)

Usage:
  quota-rules examples                      check the engine against the official worked examples
  quota-rules forecast --days <file.csv>    budget so far, projection and crossing dates
  quota-rules rules                         print the rules and their sources

forecast options:
  --days <file>        CSV: date,kind[,country][,fraction]   kind = office|home|mission|off
  --year <yyyy>        default: year of the last logged day
  --as-of <date>       default: last logged day
  --work-rate <0-1>    default 1 (e.g. 0.8 for 80%)
  --working-days <n>   exact annual working days (default: 240 x work-rate, simplified method)
  --home-per-week <n>  what-if: replace the observed home-day pace
  --json               machine-readable output

Not tax or legal advice. Rules as of the date printed.`;

const pct = (x) => `${(x * 100).toFixed(1)}%`;
const d1 = (x) => (Math.round(x * 10) / 10).toString();

function main(argv) {
  const [cmd, ...rest] = argv;
  const rules = loadRules();
  if (!cmd || cmd === '-h' || cmd === '--help') {
    out(HELP);
    return 0;
  }

  if (cmd === 'examples') {
    let failed = 0;
    for (const ex of OFFICIAL_EXAMPLES) {
      const res = assessTax(ex.input, rules.tax);
      const bad = checkExample(ex, res);
      failed += bad.length ? 1 : 0;
      out(`${bad.length ? 'FAIL' : 'PASS'}  ${ex.title}${bad.length ? `\n      ${bad.join('\n      ')}` : ''}`);
    }
    out(`\n${OFFICIAL_EXAMPLES.length - failed}/${OFFICIAL_EXAMPLES.length} official examples match. Rules as of ${rules.asOf}.`);
    return failed ? 1 : 0;
  }

  if (cmd === 'rules') {
    out(`${rules.label} (as of ${rules.asOf})\n`);
    for (const block of ['tax', 'socialSecurity']) {
      out(block === 'tax' ? 'Tax' : 'Social security (estimate)');
      for (const r of rules[block].rules) out(`  - ${r}`);
      for (const s of rules[block].sources) out(`    source: ${s.url}`);
      out('');
    }
    out(rules.disclaimer);
    return 0;
  }

  if (cmd === 'forecast') {
    const { values } = parseArgs({
      args: rest,
      options: {
        days: { type: 'string' },
        year: { type: 'string' },
        'as-of': { type: 'string' },
        'work-rate': { type: 'string' },
        'working-days': { type: 'string' },
        'home-per-week': { type: 'string' },
        json: { type: 'boolean', default: false },
      },
      strict: true,
    });
    if (!values.days) throw new UsageError('forecast needs --days <file.csv>');
    let text;
    try {
      text = readFileSync(values.days, 'utf8');
    } catch {
      throw new UsageError(`cannot read ${values.days}`);
    }
    const days = parseDaysCsv(text);
    if (!days.length) throw new UsageError('the day log is empty');
    const last = days.at(-1).date;
    const year = values.year ? Number(values.year) : Number(last.slice(0, 4));
    // Nothing logged in that year yet: treat the whole year as future.
    const asOf = values['as-of'] ?? (last.startsWith(String(year)) ? last : `${year - 1}-12-31`);
    const f = forecastYear(
      {
        days,
        year,
        asOf,
        workRate: values['work-rate'] ? Number(values['work-rate']) : 1,
        workingDays: values['working-days'] ? Number(values['working-days']) : undefined,
        whatIf: values['home-per-week'] ? { homePerWeek: Number(values['home-per-week']) } : {},
      },
      rules,
    );
    if (values.json) {
      out(JSON.stringify({ rulesAsOf: rules.asOf, ...f }, null, 2));
      return 0;
    }
    printForecast(f, rules);
    return 0;
  }

  throw new UsageError(`unknown command "${cmd}"`);
}

function printForecast(f, rules) {
  const s = f.soFar;
  const p = f.projected;
  const cross = (c) => (c === 'already' ? 'already crossed' : c ?? 'not this year');
  const asOfLabel = f.asOf < `${f.year}-01-01` ? 'nothing logged yet' : `as of ${f.asOf}`;
  out(`Quota ${f.year} - ${asOfLabel} (${f.method} method, ${d1(f.workingDays)} working days)\n`);
  out('So far');
  out(`  Home days        ${d1(s.days.telework)} of ${d1(s.tax.quotaDays)} allowed  (${d1(s.tax.teleworkDaysLeft)} left)`);
  out(`  Mission days     ${d1(s.days.missionFR)} France, ${d1(s.days.missionOther)} elsewhere  (${d1(s.tax.missionDaysImputed.total)} of ${rules.tax.missionDayCap} covered)`);
  out(`  Rate so far      ${pct(s.tax.reportedRate)} of the year (limit 40%)`);
  out(`  Social security  ${pct(s.socialSecurity.share)} worked in France (estimate)\n`);
  out(`Projection to 31 Dec (pace: ${f.pace.homePerWeek} home days/week, ${f.pace.source})`);
  out(`  Home days        ${d1(p.days.telework)}  -> tax rate ${pct(p.tax.reportedRate)}`);
  out(`  Tax status       ${p.tax.agreementApplies ? (p.tax.status === 'ok' ? 'all taxed in Switzerland' : `${d1(p.tax.taxedInFrance)} mission days taxable in France`) : 'OVER 40%: every home and mission day taxable in France'}`);
  out(`  Crosses 40%      ${cross(f.crossings.tax40)}`);
  out(`  Social security  ${pct(p.socialSecurity.share)} in France -> ${p.socialSecurity.status} (25% line: ${cross(f.crossings.ss25)}, 50% line: ${cross(f.crossings.ss50)})\n`);
  out(rules.disclaimer);
}

class UsageError extends Error {}

// Exit quietly when output is piped into a command that closes early (e.g. `| head`).
process.stdout.on('error', (err) => {
  if (err.code === 'EPIPE') process.exit(0);
  throw err;
});
const out = (s) => {
  process.stdout.write(`${s}\n`);
};

try {
  process.exitCode = main(process.argv.slice(2)) ?? 0;
} catch (err) {
  process.stderr.write(`quota-rules: ${err.message}\n`);
  if (err instanceof UsageError) process.stderr.write('Run "quota-rules --help" for usage.\n');
  process.exitCode = 2;
}
