import { policy } from "./policy";

export interface FeeInput {
  credits: number;
  feePerCredit: number;
  /** 0 when the student has no spouse waiver. */
  spousePercent: number;
  otherWaiverPercent?: number;
  scholarshipPercent?: number;
}

export interface FeeBreakdown {
  baseTuition: number;
  spouseAmount: number;
  tuitionAfterSpouse: number;
  secondAwardCredits: number;
  /** Tuition the second award is calculated on, after the spouse waiver. */
  secondAwardBase: number;
  secondAwardPercent: number;
  secondAwardAmount: number;
  netTuition: number;
  trimesterFee: number;
  total: number;
  /** Total if UIU allows only the single best award, as its general policy says. */
  bestAwardOnlyTotal: number;
}

/** Nearest whole taka; the epsilon absorbs binary floating-point error at .5. */
const taka = (n: number) => Math.round(n + 1e-6);

/**
 * Spouse waiver first, on all credits. Then the larger of the other waiver and
 * the scholarship, on what remains of at most 13 credits.
 *
 * Running balances are rounded and the discounts are the differences between
 * them, so the displayed lines always add up to the displayed total.
 */
export function calculateFees(input: FeeInput): FeeBreakdown {
  const { credits, feePerCredit, spousePercent } = input;
  const secondAwardPercent = Math.max(input.otherWaiverPercent ?? 0, input.scholarshipPercent ?? 0);
  const { trimesterFee, secondAwardCreditCap } = policy;

  const base = credits * feePerCredit;
  const afterSpouse = base * (1 - spousePercent / 100);
  const secondAwardCredits = Math.min(credits, secondAwardCreditCap);
  const cappedBase = secondAwardCredits * feePerCredit;
  const secondAwardBase = cappedBase * (1 - spousePercent / 100);
  const net = Math.max(0, afterSpouse - (secondAwardBase * secondAwardPercent) / 100);

  const baseTuition = taka(base);
  const tuitionAfterSpouse = taka(afterSpouse);
  const netTuition = taka(net);
  const bestSingleAward = Math.max((base * spousePercent) / 100, (cappedBase * secondAwardPercent) / 100);

  return {
    baseTuition,
    spouseAmount: baseTuition - tuitionAfterSpouse,
    tuitionAfterSpouse,
    secondAwardCredits,
    secondAwardBase: taka(secondAwardBase),
    secondAwardPercent,
    secondAwardAmount: tuitionAfterSpouse - netTuition,
    netTuition,
    trimesterFee,
    total: netTuition + trimesterFee,
    bestAwardOnlyTotal: taka(base - bestSingleAward) + trimesterFee,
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
