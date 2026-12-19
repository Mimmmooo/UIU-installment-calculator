import trimesters from "./trimesters.json";

/**
 * Every UIU policy value the app uses. Compare it with the pages in `sources`
 * each trimester, then update `lastVerifiedAt`. Nothing is fetched at runtime.
 */
export interface RegistrationRule {
  /** First and last admission batch the rule covers, inclusive. */
  cohortFrom: number;
  cohortTo: number;
  /** Fixed amount due at registration, before the percentage milestones. */
  registrationPayment: number;
}

export interface Trimester {
  id: string;
  name: string;
  /** Last dates of the 1st, 2nd and 3rd installments, ISO format. */
  deadlines: string[];
  sourceUrl: string;
}

const UIU = "https://www.uiu.ac.bd";

export const policy = {
  lastVerifiedAt: "2026-12-19",
  trimesterFee: 6500,
  publishedFeePerCredit: 6500,
  spouseWaiverPercent: 20,
  secondAwardCreditCap: 13,
  /**
   * Course fee reduction the first time a course is retaken or repeated. It
   * replaces the regular awards, which never apply to retakes or repeats.
   */
  firstRetakeReductionPercent: 50,
  /** Minimum credits UIU requires for the sibling/spouse waiver. */
  waiverMinimumCredits: { undergraduate: 9, graduate: 6 },
  installmentRates: [0.4, 0.3, 0.3] as [number, number, number],
  /** Charged for late registration and for each missed installment deadline. */
  lateFine: 500,

  /**
   * First batch that needs GPA 3.00 to *start* receiving a spouse waiver.
   * UIU has not published it, so it stays null. Set it only from a dated UIU
   * notice or written confirmation.
   */
  spouseInitialGpaFromBatch: null as number | null,

  /**
   * From the Fall 2026 calendar notes: batch 252 onwards pays Tk. 20,000 at
   * registration and the milestones apply to the remainder. For earlier
   * batches the milestones are 40%, 70% and 100% of the whole bill.
   */
  registrationRules: [
    { cohortFrom: 0, cohortTo: 251, registrationPayment: 0 },
    { cohortFrom: 252, cohortTo: 999, registrationPayment: 20000 },
  ] as RegistrationRule[],

  /** Kept up to date by scripts/update-calendar.mjs. */
  trimesters: trimesters as Trimester[],

  sources: [
    { name: "Tuition fees and waivers", url: `${UIU}/admission/tuition-fees-payment-policies/tuition-fees-waiver/` },
    {
      name: "Scholarship and waiver policy",
      url: `${UIU}/admission/tuition-fees-payment-policies/scholarship-tuition-fee-and-other-fees-waiver-policy/`,
    },
    { name: "Retake and repeat fee notice", url: `${UIU}/notice/notice-regarding-waiver-of-course-fee-of-retake-repeat-courses/` },
    { name: "Admission procedure", url: `${UIU}/admission/admission-procedure/` },
    { name: "Academic calendar", url: `${UIU}/academics/calendar/` },
    { name: "UIU contacts", url: `${UIU}/important-contact/` },
  ],
};

export function findRegistrationRule(
  batch: number,
  rules: RegistrationRule[] = policy.registrationRules,
): RegistrationRule | null {
  return rules.find((r) => batch >= r.cohortFrom && batch <= r.cohortTo) ?? null;
}

/** The trimester still being paid for on `today` (ISO date), if one is configured. */
export function currentTrimester(today: string): Trimester | null {
  return policy.trimesters.find((t) => today <= t.deadlines[2]) ?? null;
}
