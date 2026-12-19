import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculateFees, calculateInstallments } from "./calculator";
import { parseNumber, validateForm, type FormValues } from "./form";
import { todayInDhaka } from "./format";
import { clearHistory, HISTORY_KEY, loadHistory, saveToHistory } from "./history";
import { currentTrimester, findRegistrationRule } from "./policy";
import { parseBatch } from "./studentId";

describe("calculateFees", () => {
  it("Test A: no awards", () => {
    const f = calculateFees({ credits: 12, feePerCredit: 6500, spousePercent: 0 });
    expect(f).toMatchObject({ baseTuition: 78000, spouseAmount: 0, secondAwardAmount: 0, total: 84500 });
  });

  it("Test B: scholarship capped at 13 credits", () => {
    const f = calculateFees({ credits: 15, feePerCredit: 6500, spousePercent: 0, scholarshipPercent: 25 });
    expect(f).toMatchObject({ secondAwardCredits: 13, secondAwardBase: 84500, secondAwardAmount: 21125 });
  });

  it("Test C: the trimester fee is never discounted", () => {
    for (const credits of [1, 1.5, 13, 20])
      for (const pct of [0, 33.3, 100]) {
        const f = calculateFees({ credits, feePerCredit: 5555.5, spousePercent: 20, scholarshipPercent: pct });
        expect(f.trimesterFee).toBe(6500);
        expect(f.total - f.netTuition).toBe(6500);
        expect(f.netTuition).toBeGreaterThanOrEqual(0);
      }
  });

  it("Test D: spouse waiver on all 15 credits, larger second award on 13", () => {
    const f = calculateFees({
      credits: 15,
      feePerCredit: 6500,
      spousePercent: 20,
      otherWaiverPercent: 15,
      scholarshipPercent: 25,
    });
    expect(f).toMatchObject({
      baseTuition: 97500,
      spouseAmount: 19500,
      tuitionAfterSpouse: 78000,
      secondAwardBase: 67600,
      secondAwardPercent: 25,
      secondAwardAmount: 16900,
      netTuition: 61100,
      total: 67600,
    });
    // Best single award is the 25% scholarship: 97,500 - 21,125 + 6,500.
    expect(f.bestAwardOnlyTotal).toBe(82875);
  });

  it("keeps displayed lines adding up when amounts are fractional", () => {
    const f = calculateFees({ credits: 13.5, feePerCredit: 4333.33, spousePercent: 17.5, scholarshipPercent: 33.3 });
    expect(f.baseTuition - f.spouseAmount - f.secondAwardAmount).toBe(f.netTuition);
    for (const n of Object.values(f).slice(0, 3)) expect(Number.isInteger(n)).toBe(true);
  });
});

describe("calculateInstallments", () => {
  const column = (stages: ReturnType<typeof calculateInstallments>, key: "amount" | "target" | "stillNeeded" | "payAtThisStage") =>
    stages.map((s) => s[key]);

  it("Test A: Tk. 20,000 registration", () => {
    const s = calculateInstallments(84500, 20000);
    expect(column(s, "amount")).toEqual([20000, 25800, 19350, 19350]);
    expect(column(s, "target")).toEqual([20000, 45800, 65150, 84500]);
  });

  it("uses 40/70/100% of the whole bill without a registration payment", () => {
    const s = calculateInstallments(84500, 0);
    expect(s.map((x) => x.id)).toEqual(["first", "second", "third"]);
    expect(column(s, "target")).toEqual([33800, 59150, 84500]);
  });

  it("always reconciles to the total", () => {
    for (let total = 0; total < 3000; total++)
      for (const reg of [0, 1000]) {
        const s = calculateInstallments(total, reg);
        expect(column(s, "amount").reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.min(...column(s, "amount"))).toBeGreaterThanOrEqual(0);
      }
  });

  it("caps registration at the total", () => {
    expect(column(calculateInstallments(15000, 20000), "amount")).toEqual([15000, 0, 0, 0]);
  });

  it("counts money already paid once", () => {
    const s = calculateInstallments(84500, 20000, 50000);
    expect(column(s, "stillNeeded")).toEqual([0, 0, 15150, 34500]);
    expect(column(s, "payAtThisStage")).toEqual([0, 0, 15150, 19350]);
    expect(column(calculateInstallments(84500, 20000, 90000), "stillNeeded")).toEqual([0, 0, 0, 0]);
  });
});

describe("batch and policy lookup", () => {
  it("reads the batch from characters 4 to 6", () => {
    expect(parseBatch("01123104567")).toBe("231");
    expect(parseBatch(" 0112520001 ")).toBe("252");
    for (const bad of ["", "01123", "0112a10456", "011 231 045", "<b>123456"]) expect(parseBatch(bad)).toBeNull();
  });

  it("changes registration rule at batch 252", () => {
    expect(findRegistrationRule(251)?.registrationPayment).toBe(0);
    expect(findRegistrationRule(252)?.registrationPayment).toBe(20000);
    expect(findRegistrationRule(300, [])).toBeNull();
  });

  it("drops a trimester once its last deadline passes", () => {
    expect(currentTrimester("2027-01-13")?.id).toBe("fall-2026");
    expect(currentTrimester("2027-01-14")).toBeNull();
  });

  it("uses the Dhaka date", () => {
    expect(todayInDhaka(new Date("2026-12-15T17:59:00Z"))).toBe("2026-12-15");
    expect(todayInDhaka(new Date("2026-12-15T18:01:00Z"))).toBe("2026-12-16");
  });
});

describe("form validation", () => {
  const valid: FormValues = {
    studentId: "0112520456", credits: "12", feePerCredit: "6,500", spouse: "no", other: "no",
    otherPercent: "", alreadyPaid: "", trimesterId: "",
  };

  it("parses numbers strictly", () => {
    expect(parseNumber("6,500")).toBe(6500);
    expect(parseNumber("1,20,000")).toBe(120000);
    expect(parseNumber("12.5")).toBe(12.5);
    for (const bad of ["", "-5", "1e5", "6,5", "abc"]) expect(parseNumber(bad)).toBeNull();
  });

  it("ignores a percentage whose award is off", () => {
    expect(validateForm({ ...valid, otherPercent: "900" }).data?.otherPercent).toBe(0);
  });

  it("reports each invalid field", () => {
    const { errors, data } = validateForm({
      studentId: "12", credits: "0", feePerCredit: "-1", spouse: "", other: "yes",
      otherPercent: "101", alreadyPaid: "-3", trimesterId: "",
    });
    expect(data).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(["alreadyPaid", "credits", "feePerCredit", "otherPercent", "spouse", "studentId"]);
  });
});

describe("student ID history", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("keeps the latest 10 unique valid IDs", () => {
    for (let i = 0; i < 12; i++) saveToHistory(`01123104${i + 10}`);
    saveToHistory("0112310415");
    saveToHistory("nope");
    const history = loadHistory();
    expect(history).toHaveLength(10);
    expect(history[0]).toBe("0112310415");
    clearHistory();
    expect(loadHistory()).toEqual([]);
  });

  it("survives corrupt or tampered data", () => {
    localStorage.setItem(HISTORY_KEY, "{oops");
    expect(loadHistory()).toEqual([]);
    localStorage.setItem(HISTORY_KEY, '[1, "<script>", "0112310456"]');
    expect(loadHistory()).toEqual(["0112310456"]);
  });

  it("survives blocked storage", () => {
    const blocked = () => { throw new Error("blocked"); };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
    expect(saveToHistory("0112310456")).toEqual([]);
    expect(() => clearHistory()).not.toThrow();
  });
});
