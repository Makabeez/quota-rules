/**
 * Worked examples published by the Geneva tax authority and the Swiss Federal Tax Administration (ESTV).
 * All assume 240 working days. `expect` is what the source states.
 */
const GE = 'https://www.ge.ch/document/43032/annexe/file/609329';
const ESTV =
  'https://www.estv.admin.ch/dam/fr/sd-web/Hy-Y-kaO7eLV/int-laender-fr-dba-exemplare-ai-cdi-20260429-fr.pdf';

export const OFFICIAL_EXAMPLES = [
  {
    id: 'ge-1',
    source: GE,
    title: 'Geneva ex. 1: 30% telework, no missions',
    input: { teleworkDays: 72, missionDaysFR: 0, missionDaysOther: 0, workingDays: 240 },
    expect: { agreementApplies: true, taxedInSwitzerland: 240, taxedInFrance: 0, reportedRate: 72 / 240 },
  },
  {
    id: 'ge-2',
    source: GE,
    title: 'Geneva ex. 2: no telework, 30 mission days',
    input: { teleworkDays: 0, missionDaysFR: 30, missionDaysOther: 0, workingDays: 240 },
    expect: { agreementApplies: true, taxedInSwitzerland: 220, taxedInFrance: 20, reportedRate: 10 / 240 },
  },
  {
    id: 'ge-3',
    source: GE,
    title: 'Geneva ex. 3: 38% telework + 8 missions, only 5 fit under 40%',
    input: { teleworkDays: 91, missionDaysFR: 8, missionDaysOther: 0, workingDays: 240 },
    expect: { agreementApplies: true, taxedInSwitzerland: 237, taxedInFrance: 3, reportedRate: 96 / 240 },
  },
  {
    id: 'ge-4',
    source: GE,
    title: 'Geneva ex. 4: 35% telework + 24 missions, 10 count',
    input: { teleworkDays: 84, missionDaysFR: 24, missionDaysOther: 0, workingDays: 240 },
    expect: { agreementApplies: true, taxedInSwitzerland: 226, taxedInFrance: 14, reportedRate: 94 / 240 },
  },
  {
    id: 'ge-5',
    source: GE,
    title: 'Geneva ex. 5: 60% telework, agreement does not apply',
    input: { teleworkDays: 144, missionDaysFR: 10, missionDaysOther: 0, workingDays: 240 },
    expect: { agreementApplies: false, taxedInSwitzerland: 86, taxedInFrance: 154, reportedRate: 144 / 240 },
  },
  {
    id: 'estv-1',
    source: ESTV,
    title: 'ESTV ex. 1: 43 telework + 31 missions (12 FR, 19 third state)',
    input: { teleworkDays: 43, missionDaysFR: 12, missionDaysOther: 19, workingDays: 240 },
    expect: {
      agreementApplies: true,
      taxedInFrance: 21,
      imputed: { FR: 10, OTHER: 0 },
      teleworkAndImputedTaxedInSwitzerland: 53,
    },
  },
  {
    id: 'estv-2',
    source: ESTV,
    title: 'ESTV ex. 2: 53 telework + 43 missions (7 FR, 36 third state)',
    input: { teleworkDays: 53, missionDaysFR: 7, missionDaysOther: 36, workingDays: 240 },
    expect: {
      agreementApplies: true,
      taxedInFrance: 33,
      imputed: { FR: 7, OTHER: 3 },
      teleworkAndImputedTaxedInSwitzerland: 63,
    },
  },
  {
    id: 'estv-3',
    source: ESTV,
    title: 'ESTV ex. 3: 91 telework + 10 missions (5 FR, 5 third state)',
    input: { teleworkDays: 91, missionDaysFR: 5, missionDaysOther: 5, workingDays: 240 },
    expect: {
      agreementApplies: true,
      taxedInFrance: 5,
      imputed: { FR: 5, OTHER: 0 },
      teleworkAndImputedTaxedInSwitzerland: 96,
    },
  },
];

/** Compare an assessTax result with an example's expectation. Returns a list of mismatches. */
export function checkExample(example, result) {
  const e = example.expect;
  const bad = [];
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  if (e.agreementApplies !== undefined && e.agreementApplies !== result.agreementApplies) {
    bad.push(`agreementApplies ${result.agreementApplies} != ${e.agreementApplies}`);
  }
  for (const k of ['taxedInSwitzerland', 'taxedInFrance', 'reportedRate']) {
    if (e[k] !== undefined && !close(e[k], result[k])) bad.push(`${k} ${result[k]} != ${e[k]}`);
  }
  if (e.imputed) {
    if (!close(e.imputed.FR, result.missionDaysImputed.FR)) bad.push(`imputed FR ${result.missionDaysImputed.FR} != ${e.imputed.FR}`);
    if (!close(e.imputed.OTHER, result.missionDaysImputed.OTHER)) {
      bad.push(`imputed OTHER ${result.missionDaysImputed.OTHER} != ${e.imputed.OTHER}`);
    }
  }
  if (e.teleworkAndImputedTaxedInSwitzerland !== undefined) {
    const got = example.input.teleworkDays + result.missionDaysImputed.total;
    if (!close(got, e.teleworkAndImputedTaxedInSwitzerland)) {
      bad.push(`telework+imputed ${got} != ${e.teleworkAndImputedTaxedInSwitzerland}`);
    }
  }
  return bad;
}
