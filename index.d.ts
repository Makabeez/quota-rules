export interface Source { title: string; url: string }

export interface RuleSet {
  id: string;
  label: string;
  asOf: string;
  disclaimer: string;
  tax: {
    period: 'calendar-year';
    teleworkCap: number;
    missionDayCap: number;
    missionImputationOrder: Array<'FR' | 'OTHER'>;
    simplifiedAnnualDays: number;
    rules: string[];
    sources: Source[];
  };
  socialSecurity: {
    period: '12-months';
    estimateOnly: true;
    lowerBound: number;
    upperBound: number;
    rules: string[];
    sources: Source[];
  };
}

export type DayKind = 'office' | 'home' | 'mission' | 'off';
export interface Day { date: string; kind: DayKind; country?: 'FR' | 'OTHER'; fraction: 1 | 0.5 }
export interface Tally { telework: number; missionFR: number; missionOther: number; office: number; off: number }

export interface TaxInput { teleworkDays: number; missionDaysFR?: number; missionDaysOther?: number; workingDays: number }
export interface TaxResult {
  agreementApplies: boolean;
  quotaDays: number;
  teleworkDaysLeft: number;
  missionDaysImputed: { FR: number; OTHER: number; total: number };
  missionDaysExcess: number;
  taxedInSwitzerland: number;
  taxedInFrance: number;
  reportedRate: number;
  status: 'ok' | 'missions-over' | 'over';
}

export interface SocialSecurityResult {
  share: number;
  status: 'employer-state' | 'framework-agreement' | 'residence-state';
  daysBeforeLowerBound: number;
  daysBeforeUpperBound: number;
  estimateOnly: true;
}

export interface WhatIf { homePerWeek?: number; missionFRPerMonth?: number; missionOtherPerMonth?: number }
export interface ForecastOptions {
  days: Day[];
  year: number;
  asOf: string;
  workRate?: number;
  workingDays?: number;
  whatIf?: WhatIf;
  lookbackWeeks?: number;
}
export type Crossing = string | 'already' | null;
export interface Forecast {
  year: number;
  asOf: string;
  method: 'simplified' | 'exact';
  workingDays: number;
  pace: { source: 'history' | 'what-if' | 'none'; homePerWeek: number; missionFRPerMonth: number; missionOtherPerMonth: number; lookbackWeeks: number };
  soFar: { days: Tally; tax: TaxResult; socialSecurity: SocialSecurityResult };
  projected: { days: { telework: number; missionFR: number; missionOther: number }; tax: TaxResult; socialSecurity: SocialSecurityResult };
  crossings: { tax40: Crossing; ss25: Crossing; ss50: Crossing };
  daysLeftInYear: number;
}

export interface OfficialExample { id: string; source: string; title: string; input: TaxInput; expect: Record<string, unknown> }

export function loadRules(): RuleSet;
export function assessTax(input: TaxInput, rules: RuleSet['tax']): TaxResult;
export function assessSocialSecurity(input: { daysInResidenceState: number; workingDays: number }, rules: RuleSet['socialSecurity']): SocialSecurityResult;
export function parseDaysCsv(text: string): Day[];
export function tally(days: Day[]): Tally;
export function forecastYear(opts: ForecastOptions, rules: RuleSet): Forecast;
export function easter(year: number): string;
export function genevaHolidays(year: number): Set<string>;
export function workingDaysBetween(from: string, to: string): string[];
export const OFFICIAL_EXAMPLES: OfficialExample[];
