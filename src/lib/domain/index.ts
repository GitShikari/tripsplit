/**
 * TripSplit domain library — pure, isomorphic money logic shared by API
 * routes and the browser (live split preview). No I/O, no clocks, no
 * environment-specific APIs. All money is integer minor units.
 */
export { DomainError, isDomainError } from "./errors";
export type { DomainErrorCode } from "./errors";
export { MAX_AMOUNT_MINOR, compareIds } from "./util";
export {
  MINUS_SIGN,
  currencyExponent,
  currencySymbol,
  formatMinor,
  minorToInputString,
  parseAmountToMinor,
} from "./money";
export { computeSplits, toHundredths } from "./split";
export type { ComputeSplitsInput } from "./split";
export { defaultParticipantIds, ineligibleParticipantIds, isEligibleOn } from "./eligibility";
export { computeBalances } from "./balances";
export type { ComputeBalancesInput } from "./balances";
export { EXACT_SETTLEMENT_LIMIT, simplifyDebts } from "./settle";
export { buildSummary, countRawDebts } from "./summary";
export type { BuildSummaryInput } from "./summary";
export { addDays, daysBetween, eachDay, isValidDateStr } from "./dates";
