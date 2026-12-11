// Generates examples/sample-2026.csv: a made-up frontalier's first half of 2026.
// Pattern: home Mondays and Fridays, plus every other Wednesday; one week of leave;
// three mission days in France and two in a third state. Seeded data, not a real person.
import { writeFileSync } from 'node:fs';
import { workingDaysBetween } from '../src/calendar.js';

const leave = new Set(['2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20']);
const missionFR = new Set(['2026-03-10', '2026-03-11', '2026-03-12']);
const missionOther = new Set(['2026-05-05', '2026-05-06']);

const rows = ['date,kind,country,fraction'];
let wedCount = 0;
for (const d of workingDaysBetween('2026-01-01', '2026-06-30')) {
  const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
  if (leave.has(d)) rows.push(`${d},off,,`);
  else if (missionFR.has(d)) rows.push(`${d},mission,FR,`);
  else if (missionOther.has(d)) rows.push(`${d},mission,OTHER,`);
  else if (wd === 1 || wd === 5) rows.push(`${d},home,,`);
  else if (wd === 3 && wedCount++ % 2 === 0) rows.push(`${d},home,,0.5`);
  else rows.push(`${d},office,,`);
}
writeFileSync(new URL('../examples/sample-2026.csv', import.meta.url), `${rows.join('\n')}\n`);
console.log(`wrote ${rows.length - 1} days`);
