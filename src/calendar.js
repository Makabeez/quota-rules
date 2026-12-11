/**
 * Geneva public holidays and working-day helpers. Dates are ISO strings (YYYY-MM-DD), UTC-safe.
 */

const DAY = 864e5;

export const toTime = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const toIso = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (iso, n) => toIso(toTime(iso) + n * DAY);
const weekday = (iso) => new Date(toTime(iso)).getUTCDay(); // 0 Sun .. 6 Sat

/** Easter Sunday (Gregorian), anonymous algorithm. */
export function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Geneva cantonal public holidays for a year. */
export function genevaHolidays(year) {
  const e = easter(year);
  // Jeune genevois: Thursday after the first Sunday of September.
  let firstSunday = `${year}-09-01`;
  while (weekday(firstSunday) !== 0) firstSunday = addDays(firstSunday, 1);
  return new Set([
    `${year}-01-01`,
    addDays(e, -2), // Good Friday
    addDays(e, 1), // Easter Monday
    addDays(e, 39), // Ascension
    addDays(e, 50), // Whit Monday
    `${year}-08-01`,
    addDays(firstSunday, 4),
    `${year}-12-25`,
    `${year}-12-31`, // Restauration de la Republique
  ]);
}

/** Weekdays that are not Geneva public holidays, from `from` to `to` inclusive. */
export function workingDaysBetween(from, to) {
  const out = [];
  const holidays = new Map();
  for (let t = toTime(from); t <= toTime(to); t += DAY) {
    const iso = toIso(t);
    const y = +iso.slice(0, 4);
    if (!holidays.has(y)) holidays.set(y, genevaHolidays(y));
    const wd = weekday(iso);
    if (wd !== 0 && wd !== 6 && !holidays.get(y).has(iso)) out.push(iso);
  }
  return out;
}
