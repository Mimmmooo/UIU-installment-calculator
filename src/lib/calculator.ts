import { policy } from "./policy";

export interface FeeInput {
  /** All registered credits, including the two special categories below. */
  credits: number;
  feePerCredit: number;
  /** Credits of courses retaken or repeated for the first time. */
  firstRetakeCredits?: number;
  /** Other credits without regular awards: thesis, project, internship, later retakes. */
  nonWaivableCredits?: number;
  /** 0 when the student has no spouse waiver. */
  spousePercent: number;
  otherWaiverPercent?: number;
  scholarshipPercent?: number;
}

export interface FeeBreakdown {
  /** Credits that regular awards can apply to, and their full tuition. */
  regularCredits: number;
  regularTuition: number;
  spouseAmount: number;
  tuitionAfterSpouse: number;
  secondAwardCredits: number;
  /** Tuition the second award is calculated on, after the spouse waiver. */
  secondAwardBase: number;
  secondAwardPercent: number;
  secondAwardAmount: number;
  /** Full tuition of first-time retakes, and the reduction on it. */
  firstRetakeTuition: number;
  firstRetakeReduction: number;
  nonWaivableTuition: number;
  netTuition: number;
  trimesterFee: number;
  total: number;
  /** Total if UIU allows only the single best award, as its general policy says. */
  bestAwardOnlyTotal: number;
}

/** Nearest whole taka; the epsilon absorbs binary floating-point error at .5. */
const taka = (n: number) => Math.round(n + 1e-6);

/**
 * Splits the credits into three groups that never overlap:
 * - regular credits: spouse waiver first, then the larger of the other waiver
 *   and the scholarship, on what remains of at most 13 credits;
 * - first-time retakes and repeats: only their own 50% reduction;
 * - other non-waivable credits: full fee.
 *
 * Each amount is the change in a rounded running balance, so the displayed
 * lines always add up to the displayed total.
 */
export function calculateFees(input: FeeInput): FeeBreakdown {
  const { credits, feePerCredit, spousePercent, firstRetakeCredits = 0, nonWaivableCredits = 0 } = input;
  const secondAwardPercent = Math.max(input.otherWaiverPercent ?? 0, input.scholarshipPercent ?? 0);
  const { trimesterFee, secondAwardCreditCap, firstRetakeReductionPercent } = policy;

  const regularCredits = Math.max(0, credits - firstRetakeCredits - nonWaivableCredits);
  const regular = regularCredits * feePerCredit;
  const spouse = (regular * spousePercent) / 100;
  const secondAwardCredits = Math.min(regularCredits, secondAwardCreditCap);
  const cappedRegular = secondAwardCredits * feePerCredit;
  const secondAwardBase = cappedRegular * (1 - spousePercent / 100);
  const secondAward = (secondAwardBase * secondAwardPercent) / 100;
  const firstRetake = firstRetakeCredits * feePerCredit;
  const reduction = (firstRetake * firstRetakeReductionPercent) / 100;
  const nonWaivable = nonWaivableCredits * feePerCredit;

  let exact = 0;
  const add = (amount: number) => {
    const before = taka(exact);
    exact += amount;
    return Math.abs(taka(exact) - before);
  };
  const regularTuition = add(regular);
  const spouseAmount = add(-spouse);
  const secondAwardAmount = add(-secondAward);
  const firstRetakeTuition = add(firstRetake);
  const firstRetakeReduction = add(-reduction);
  const nonWaivableTuition = add(nonWaivable);
  const netTuition = taka(exact);

  const bestSingleAward = Math.max(spouse, (cappedRegular * secondAwardPercent) / 100);

  return {
    regularCredits,
    regularTuition,
    spouseAmount,
    tuitionAfterSpouse: regularTuition - spouseAmount,
    secondAwardCredits,
    secondAwardBase: taka(secondAwardBase),
    secondAwardPercent,
    secondAwardAmount,
    firstRetakeTuition,
    firstRetakeReduction,
    nonWaivableTuition,
    netTuition,
    trimesterFee,
    total: netTuition + trimesterFee,
    bestAwardOnlyTotal: taka(regular - bestSingleAward + firstRetake - reduction + nonWaivable) + trimesterFee,
  };
}

export type StageId = "registration" | "first" | "second" | "third";

export interface Stage {
  id: StageId;
  /** Size of this payment when every earlier one was exactly the minimum. */
  amount: number;
  /** Total that must be paid by this stage's deadline. */
  target: number;
  /** Still needed to reach the target, counting only money already paid. */
  stillNeeded: number;
  /** Still needed at this stage if the earlier targets are met first. */
  payAtThisStage: number;
}

export function calculateInstallments(total: number, registrationPayment: number, alreadyPaid = 0): Stage[] {
  const registration = Math.min(registrationPayment, total);
  const remaining = total - registration;
  const [firstRate, secondRate] = policy.installmentRates;
  const first = taka(remaining * firstRate);
  // On tiny balances rounding both parts up could exceed the remainder.
  const second = Math.min(taka(remaining * secondRate), remaining - first);

  const amounts: [StageId, number][] = [
    ["first", first],
    ["second", second],
    ["third", remaining - first - second],
  ];
  if (registrationPayment > 0) amounts.unshift(["registration", registration]);

  let target = 0;
  return amounts.map(([id, amount]) => {
    const previousTarget = target;
    target += amount;
    return {
      id,
      amount,
      target,
      stillNeeded: Math.max(0, target - alreadyPaid),
      payAtThisStage: Math.max(0, target - Math.max(previousTarget, alreadyPaid)),
    };
  });
}
