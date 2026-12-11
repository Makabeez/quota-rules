/**
 * Day log parsing and aggregation.
 * CSV columns: date,kind[,country][,fraction]
 *   kind: office | home | mission | off
 *   country (missions only): FR | OTHER   (default FR)
 *   fraction: 1 or 0.5 (default 1). A half day of home counts 0.5 home + 0.5 office.
 */

const KINDS = new Set(['office', 'home', 'mission', 'off']);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function parseDaysCsv(text) {
  const lines = text.split(/\r?\n/);
  const days = [];
  const errors = [];
  const seen = new Set();
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const cols = line.split(',').map((c) => c.trim());
    if (i === 0 && cols[0].toLowerCase() === 'date') return; // header
    const [date, kindRaw, countryRaw = '', fractionRaw = ''] = cols;
    const where = `line ${i + 1}`;
    const kind = (kindRaw || '').toLowerCase();
    if (!ISO.test(date) || Number.isNaN(Date.parse(date))) return errors.push(`${where}: bad date "${date}"`);
    if (!KINDS.has(kind)) return errors.push(`${where}: kind must be office, home, mission or off`);
    if (seen.has(date)) return errors.push(`${where}: duplicate date ${date}`);
    const country = (countryRaw || 'FR').toUpperCase();
    if (kind === 'mission' && country !== 'FR' && country !== 'OTHER') {
      return errors.push(`${where}: mission country must be FR or OTHER`);
    }
    const fraction = fractionRaw === '' ? 1 : Number(fractionRaw);
    if (fraction !== 1 && fraction !== 0.5) return errors.push(`${where}: fraction must be 1 or 0.5`);
    seen.add(date);
    days.push({ date, kind, country: kind === 'mission' ? country : undefined, fraction });
  });
  if (errors.length) {
    const err = new Error(`Invalid day log:\n  ${errors.join('\n  ')}`);
    err.details = errors;
    throw err;
  }
  return days.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Sum a list of logged days into telework / mission / office / off counts. */
export function tally(days) {
  const t = { telework: 0, missionFR: 0, missionOther: 0, office: 0, off: 0 };
  for (const d of days) {
    const f = d.fraction ?? 1;
    if (d.kind === 'home') {
      t.telework += f;
      t.office += 1 - f;
    } else if (d.kind === 'mission') {
      if (d.country === 'OTHER') t.missionOther += f;
      else t.missionFR += f;
      t.office += 1 - f;
    } else if (d.kind === 'office') t.office += 1;
    else t.off += 1;
  }
  return t;
}
