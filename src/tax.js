/**
 * Tax assessment for a resident of France employed in Geneva.
 * Implements the 40% telework rule and the 10-day temporary-mission cap,
 * as described by ge.ch and the ESTV worked examples (see rules JSON).
 */

const EPS = 1e-9;

/** Round down to the nearest half day (the finest unit the app logs). */
const floorHalf = (x) => Math.floor(x * 2 + EPS) / 2;

/**
 * @param {object} input
 * @param {number} input.teleworkDays     days worked from home in France (half days allowed)
 * @param {number} [input.missionDaysFR]  temporary-mission days in France
 * @param {number} [input.missionDaysOther] temporary-mission days in a third state
 * @param {number} input.workingDays      annual working days (240 x rate under the simplified method)
 * @param {object} rules                  the `tax` block of a rule set
 */
export function assessTax(input, rules) {
  const tt = num(input.teleworkDays, 'teleworkDays');
  const mtFR = num(input.missionDaysFR ?? 0, 'missionDaysFR');
  const mtOther = num(input.missionDaysOther ?? 0, 'missionDaysOther');
  const D = num(input.workingDays, 'workingDays');
  if (D <= 0) throw new RangeError('workingDays must be greater than 0');
  const mt = mtFR + mtOther;
  if (tt + mt > D + EPS) throw new RangeError('telework + mission days exceed working days');

  const quota = rules.teleworkCap * D;
  const presenceCH = D - tt - mt;

  if (tt > quota + EPS) {
    // Agreement does not apply: all telework and mission days taxed in France from day one.
    return {
      agreementApplies: false,
      quotaDays: quota,
      teleworkDaysLeft: 0,
      missionDaysImputed: { FR: 0, OTHER: 0, total: 0 },
      missionDaysExcess: mt,
      taxedInSwitzerland: presenceCH,
      taxedInFrance: tt + mt,
      reportedRate: tt / D,
      status: 'over',
    };
  }

  const room = floorHalf(quota - tt);
  const imputable = Math.min(rules.missionDayCap, mt, room);
  const imputedFR = Math.min(mtFR, imputable);
  const imputedOther = imputable - imputedFR;
  const excess = mt - imputable;
  const rate = (tt + imputable) / D;

  return {
    agreementApplies: true,
    quotaDays: quota,
    teleworkDaysLeft: floorHalf(quota - tt),
    missionDaysImputed: { FR: imputedFR, OTHER: imputedOther, total: imputable },
    missionDaysExcess: excess,
    taxedInSwitzerland: presenceCH + tt + imputable,
    taxedInFrance: excess,
    reportedRate: rate,
    status: excess > 0 ? 'missions-over' : 'ok',
  };
}

function num(v, name) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
    throw new TypeError(`${name} must be a non-negative number`);
  }
  return v;
}
