import { describe, expect, it } from "vitest";
import { parseDeadlines } from "./update-calendar.mjs";

const row = (date, day, event) => `<tr><td>${date}</td><td>${day}</td><td>${event}</td></tr>`;
const ROWS = [
  row("Nov 22, 2026", "Sun", "Last date of 1<sup>st</sup> Installment*"),
  row("Dec 15, 2026", "Tue", "Last&nbsp;date of 2nd Installment**"),
  row("Dec 25, 2027", "Fri", "Holiday: Christmas Day"),
  row("Jan 13, 2027", "Wed", "Last date of 3rd installment***"),
];
const NOTES = `<p>* Last date of 1st installment: A fine of Tk. 500/- will be imposed if 40% Tuition Fee and Trimester Fee is not paid.<br>
For 252 and onwards students:&nbsp; Students are required to pay Tk. 20,000/- at the time of registration, and 40% of the remaining fees.</p>
<p>A fine of Tk. 500/- will be imposed if 70% Tuition Fee and Trimester Fee is not paid.</p>
<p>A fine of Tk. 500/- will be imposed if 100% Tuition Fee and Trimester Fee is not paid.</p>`;
const page = (rows = ROWS, notes = NOTES) => `<table>${rows.join("\n")}</table>${notes}`;

describe("parseDeadlines", () => {
  it("reads the three dates", () => {
    expect(parseDeadlines(page())).toEqual(["2026-11-22", "2026-12-15", "2027-01-13"]);
  });

  it("refuses missing, repeated, mistyped or disordered dates", () => {
    expect(() => parseDeadlines(page(ROWS.slice(0, 3)))).toThrow("all three");
    expect(() => parseDeadlines(page([...ROWS, ROWS[0]]))).toThrow("two dates");
    expect(() => parseDeadlines(page([ROWS[0], ROWS[1], row("Jan 13, 2026", "Wed", "Last date of 3rd installment")]))).toThrow("weekday");
    expect(() => parseDeadlines(page([ROWS[0], ROWS[1], row("Jan 13, 2026", "Tue", "Last date of 3rd installment")]))).toThrow("order");
  });

  it("refuses a page whose fine rules changed", () => {
    expect(() => parseDeadlines(page(ROWS, NOTES.replace("20,000", "25,000")))).toThrow("rules on the page have changed");
  });
});
