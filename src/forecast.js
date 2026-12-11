import { assessTax } from './tax.js';
import { assessSocialSecurity } from './social.js';
import { tally } from './days.js';
import { addDays, toTime, workingDaysBetween } from './calendar.js';

const DAY = 864e5;

/**
 * Forecast a calendar year from a partial day log.
 *
 * Future working days are the Geneva weekdays left in the year, scaled so the year adds
 * up to `workingDays` (this spreads remaining leave evenly). Days already planned in the
 * log after `asOf` are used as planned.
 *
 * @param {object} opts
 * @param {Array}  opts.days         parsed day log (see parseDaysCsv)
 * @param {number} opts.year
 * @param {string} opts.asOf         ISO date: the last day treated as logged
 * @param {number} [opts.workRate=1] activity rate, e.g. 0.8
 * @param {number} [opts.workingDays] annual working days; default 240 x workRate (simplified method)
 * @param {object} [opts.whatIf]     { homePerWeek, missionFRPerMonth, missionOtherPerMonth } overrides the observed pace
 * @param {number} [opts.lookbackWeeks=8]
 * @param {object} rules             full rule set (loadRules())
 */
export function forecastYear(opts, rules) {
  const { days, year, asOf, whatIf = {}, lookbackWeeks = 8 } = opts;
  const workRate = opts.workRate ?? 1;
  if (!(workRate > 0 && workRate <= 1)) throw new RangeError('workRate must be in (0, 1]');
  const D = opts.workingDays ?? rules.tax.simplifiedAnnualDays * workRate;
  const yStart = `${year}-01-01`;
  const yEnd = `${year}-12-31`;
  if (!Number.isInteger(year)) throw new RangeError('year must be an integer');
  if (!(D > 0)) throw new RangeError('workingDays must be greater than 0');
  if (asOf < addDays(yStart, -1) || asOf > yEnd) throw new RangeError(`asOf must fall within ${year}`);
  for (const [k, v] of Object.entries(whatIf)) {
    if (v != null && !(Number.isFinite(v) && v >= 0)) throw new RangeError(`whatIf.${k} must be a non-negative number`);
  }

  const inYear = days.filter((d) => d.date >= yStart && d.date <= yEnd);
  const logged = inYear.filter((d) => d.date <= asOf);
  const planned = new Map(inYear.filter((d) => d.date > asOf).map((d) => [d.date, d]));
  const now = tally(logged);

  // Observed pace over the lookback window, per working day.
  const fromWindow = addDays(asOf, -7 * lookbackWeeks + 1);
  const recent = logged.filter((d) => d.date >= fromWindow && d.kind !== 'off');
  const r = tally(recent);
  const n = recent.length;
  const perMonth = 21.7 * workRate; // average working days a month, used to turn monthly inputs into a daily pace
  // Trips are one-offs, usually known in advance: they count only when logged or planned,
  // never extrapolated from history. A what-if can still set a trip pace explicitly.
  const pace = {
    home: whatIf.homePerWeek != null ? whatIf.homePerWeek / 5 : n ? r.telework / n : 0,
    missionFR: whatIf.missionFRPerMonth != null ? whatIf.missionFRPerMonth / perMonth : 0,
    missionOther: whatIf.missionOtherPerMonth != null ? whatIf.missionOtherPerMonth / perMonth : 0,
  };
  const paceSource = whatIf.homePerWeek != null ? 'what-if' : n ? 'history' : 'none';
  if (pace.home + pace.missionFR + pace.missionOther > 1 + 1e-9) {
    throw new RangeError('pace adds up to more than one day per working day');
  }

  // Remaining capacity, spread over the remaining Geneva weekdays.
  const slots = workingDaysBetween(addDays(asOf, 1), yEnd);
  const loggedWorking = logged.filter((d) => d.kind !== 'off').length;
  const plannedWorking = [...planned.values()].filter((d) => d.kind !== 'off').length;
  const freeSlots = slots.filter((d) => !planned.has(d)).length;
  const capacity = Math.max(0, D - loggedWorking - plannedWorking);
  const scale = freeSlots ? Math.min(1, capacity / freeSlots) : 0;

  const quota = rules.tax.teleworkCap * D;
  const ssLow = rules.socialSecurity.lowerBound * D;
  const ssHigh = rules.socialSecurity.upperBound * D;
  let tt = now.telework;
  let mFR = now.missionFR;
  let mOther = now.missionOther;
  const crossings = { tax40: null, ss25: null, ss50: null };
  if (tt > quota) crossings.tax40 = 'already';
  if (tt + mFR >= ssLow) crossings.ss25 = 'already';
  if (tt + mFR >= ssHigh) crossings.ss50 = 'already';

  for (const date of slots) {
    const p = planned.get(date);
    if (p) {
      const one = tally([p]);
      tt += one.telework;
      mFR += one.missionFR;
      mOther += one.missionOther;
    } else {
      tt += pace.home * scale;
      mFR += pace.missionFR * scale;
      mOther += pace.missionOther * scale;
    }
    if (!crossings.tax40 && tt > quota + 1e-9) crossings.tax40 = date;
    if (!crossings.ss25 && tt + mFR >= ssLow - 1e-9) crossings.ss25 = date;
    if (!crossings.ss50 && tt + mFR >= ssHigh - 1e-9) crossings.ss50 = date;
  }
  // Planned days that fall on weekends or holidays still count.
  for (const [date, p] of planned) {
    if (slots.includes(date)) continue;
    const one = tally([p]);
    tt += one.telework;
    mFR += one.missionFR;
    mOther += one.missionOther;
  }

  const round = (x) => Math.round(x * 10) / 10;
  const projected = { telework: round(tt), missionFR: round(mFR), missionOther: round(mOther) };
  const clampTotal = (a) => Math.min(a, D);

  return {
    year,
    asOf,
    method: opts.workingDays != null ? 'exact' : 'simplified',
    workingDays: D,
    pace: {
      source: paceSource,
      homePerWeek: round(pace.home * 5),
      missionFRPerMonth: round(pace.missionFR * perMonth),
      missionOtherPerMonth: round(pace.missionOther * perMonth),
      lookbackWeeks,
    },
    soFar: {
      days: now,
      tax: assessTax(
        { teleworkDays: now.telework, missionDaysFR: now.missionFR, missionDaysOther: now.missionOther, workingDays: D },
        rules.tax,
      ),
      socialSecurity: assessSocialSecurity(
        { daysInResidenceState: now.telework + now.missionFR, workingDays: D },
        rules.socialSecurity,
      ),
    },
    projected: {
      days: projected,
      tax: assessTax(
        {
          teleworkDays: clampTotal(projected.telework),
          missionDaysFR: Math.min(projected.missionFR, Math.max(0, D - projected.telework)),
          missionDaysOther: Math.min(
            projected.missionOther,
            Math.max(0, D - projected.telework - projected.missionFR),
          ),
          workingDays: D,
        },
        rules.tax,
      ),
      socialSecurity: assessSocialSecurity(
        { daysInResidenceState: clampTotal(projected.telework + projected.missionFR), workingDays: D },
        rules.socialSecurity,
      ),
    },
    crossings,
    daysLeftInYear: Math.round((toTime(yEnd) - toTime(asOf)) / DAY),
  };
}
