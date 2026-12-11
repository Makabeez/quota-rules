import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadRules,
  assessTax,
  assessSocialSecurity,
  parseDaysCsv,
  tally,
  forecastYear,
  easter,
  genevaHolidays,
  workingDaysBetween,
  OFFICIAL_EXAMPLES,
} from '../src/index.js';
import { checkExample } from '../src/examples.js';

const rules = loadRules();

test('every official worked example matches', () => {
  for (const ex of OFFICIAL_EXAMPLES) {
    const bad = checkExample(ex, assessTax(ex.input, rules.tax));
    assert.deepEqual(bad, [], `${ex.id}: ${bad.join('; ')}`);
  }
});

test('exactly 40% is allowed, 40% plus half a day is not', () => {
  const at = assessTax({ teleworkDays: 96, workingDays: 240 }, rules.tax);
  assert.equal(at.agreementApplies, true);
  assert.equal(at.teleworkDaysLeft, 0);
  const over = assessTax({ teleworkDays: 96.5, workingDays: 240 }, rules.tax);
  assert.equal(over.agreementApplies, false);
  assert.equal(over.taxedInFrance, 96.5);
});

test('part-time quota is pro rata (80% -> 192 days -> 76.8 allowed)', () => {
  const r = assessTax({ teleworkDays: 70, missionDaysFR: 10, workingDays: 192 }, rules.tax);
  assert.ok(Math.abs(r.quotaDays - 76.8) < 1e-9);
  assert.equal(r.teleworkDaysLeft, 6.5); // floored to half days
  assert.equal(r.missionDaysImputed.total, 6.5);
  assert.equal(r.missionDaysExcess, 3.5);
});

test('French mission days are imputed before third-state days', () => {
  const r = assessTax({ teleworkDays: 0, missionDaysFR: 4, missionDaysOther: 9, workingDays: 240 }, rules.tax);
  assert.deepEqual(r.missionDaysImputed, { FR: 4, OTHER: 6, total: 10 });
  assert.equal(r.missionDaysExcess, 3);
});

test('rejects impossible inputs', () => {
  assert.throws(() => assessTax({ teleworkDays: -1, workingDays: 240 }, rules.tax), TypeError);
  assert.throws(() => assessTax({ teleworkDays: 1, workingDays: 0 }, rules.tax), RangeError);
  assert.throws(() => assessTax({ teleworkDays: 200, missionDaysFR: 50, workingDays: 240 }, rules.tax), RangeError);
});

test('social security bands: <25%, 25-49.9%, >=50%', () => {
  const ss = (r) => assessSocialSecurity({ daysInResidenceState: r, workingDays: 240 }, rules.socialSecurity).status;
  assert.equal(ss(59), 'employer-state');
  assert.equal(ss(60), 'framework-agreement');
  assert.equal(ss(119), 'framework-agreement');
  assert.equal(ss(120), 'residence-state');
});

test('Easter and Geneva holidays', () => {
  assert.equal(easter(2026), '2026-04-05');
  assert.equal(easter(2027), '2027-03-28');
  const h = genevaHolidays(2026);
  for (const d of ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-14', '2026-05-25', '2026-08-01', '2026-09-10', '2026-12-25', '2026-12-31']) {
    assert.ok(h.has(d), `missing ${d}`);
  }
  assert.ok(genevaHolidays(2027).has('2027-09-09'), 'Jeune genevois 2027');
  // A week with Good Friday and Easter Monday around it.
  assert.deepEqual(workingDaysBetween('2026-04-03', '2026-04-07'), ['2026-04-07']);
});

test('CSV parsing: half days, missions, errors with line numbers', () => {
  const days = parseDaysCsv('date,kind,country,fraction\n2026-01-05,home,,0.5\n2026-01-06,mission,other,\n2026-01-07,office\n');
  assert.equal(days.length, 3);
  assert.deepEqual(tally(days), { telework: 0.5, missionFR: 0, missionOther: 1, office: 1.5, off: 0 });
  assert.throws(
    () => parseDaysCsv('2026-01-05,home\n2026-01-05,office\n2026-13-01,home\n2026-01-08,beach\n'),
    (err) => err.details.length === 3 && err.details[0].startsWith('line 2'),
  );
});

test('forecast: crossing date appears at a 3-day home pace and not at 1 day', () => {
  const csv = ['date,kind'];
  for (const d of workingDaysBetween('2027-01-01', '2027-03-31')) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    csv.push(`${d},${wd === 1 || wd === 3 || wd === 5 ? 'home' : 'office'}`);
  }
  const days = parseDaysCsv(csv.join('\n'));
  const busy = forecastYear({ days, year: 2027, asOf: '2027-03-31' }, rules);
  assert.equal(busy.pace.source, 'history');
  assert.match(busy.crossings.tax40, /^2027-/);
  assert.equal(busy.projected.tax.agreementApplies, false);

  const calm = forecastYear({ days, year: 2027, asOf: '2027-03-31', whatIf: { homePerWeek: 1 } }, rules);
  assert.equal(calm.pace.source, 'what-if');
  assert.equal(calm.crossings.tax40, null);
  assert.equal(calm.projected.tax.agreementApplies, true);
});

test('forecast: planned future days are used as planned', () => {
  const days = parseDaysCsv('date,kind\n2027-01-04,office\n2027-12-20,home\n2027-12-21,home\n');
  const f = forecastYear({ days, year: 2027, asOf: '2027-01-04', whatIf: { homePerWeek: 0 } }, rules);
  assert.equal(f.projected.days.telework, 2);
});

test('forecast: projected working days never exceed the annual total', () => {
  const days = parseDaysCsv('date,kind\n2027-01-04,home\n');
  const f = forecastYear({ days, year: 2027, asOf: '2027-01-04', whatIf: { homePerWeek: 5 } }, rules);
  assert.ok(f.projected.days.telework <= 240 + 1e-9);
});

test('forecast: a one-off trip is not extrapolated', () => {
  const csv = ['date,kind,country'];
  for (const d of workingDaysBetween('2027-01-04', '2027-03-12')) {
    csv.push(d >= '2027-03-10' ? `${d},mission,FR` : `${d},office,`);
  }
  const f = forecastYear({ days: parseDaysCsv(csv.join('\n')), year: 2027, asOf: '2027-03-12' }, rules);
  assert.equal(f.projected.days.missionFR, 3);
  assert.equal(f.pace.missionFRPerMonth, 0);
});
