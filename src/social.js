/**
 * Social-security estimate under the EU/EEA/CH Framework Agreement on cross-border telework.
 * Estimate only: the legal test runs over 12 months and depends on the employer's A1 filing.
 *
 * @param {object} input
 * @param {number} input.daysInResidenceState  telework + mission days worked in France
 * @param {number} input.workingDays
 * @param {object} rules  the `socialSecurity` block of a rule set
 */
export function assessSocialSecurity(input, rules) {
  const { daysInResidenceState: r, workingDays: D } = input;
  if (!(D > 0)) throw new RangeError('workingDays must be greater than 0');
  if (!(r >= 0)) throw new RangeError('daysInResidenceState must be non-negative');
  const share = r / D;
  let status;
  if (share < rules.lowerBound) status = 'employer-state';
  else if (share < rules.upperBound) status = 'framework-agreement';
  else status = 'residence-state';
  return {
    share,
    status,
    daysBeforeLowerBound: Math.max(0, Math.ceil(rules.lowerBound * D) - r),
    daysBeforeUpperBound: Math.max(0, Math.ceil(rules.upperBound * D) - r),
    estimateOnly: true,
  };
}
