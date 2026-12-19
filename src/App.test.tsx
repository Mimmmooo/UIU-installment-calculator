import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { HISTORY_KEY } from "./lib/history";

const field = (name: RegExp | string) => screen.getByLabelText(name);
const group = (name: RegExp) => within(screen.getByRole("group", { name }));

async function fill(id = "0112520456", credits = "12") {
  const user = userEvent.setup();
  await user.type(field("Student ID"), id);
  await user.type(field("Registered credits"), credits);
  await user.type(field("Fee per credit (Tk.)"), "6500");
  return user;
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date("2026-12-19T06:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("App", () => {
  it("shows the plan for a batch 252 student, then marks it out of date and resets", async () => {
    render(<App />);
    const user = await fill();
    await user.click(group(/spouse/i).getByLabelText("No"));
    await user.click(group(/other/i).getByLabelText("No"));
    await user.click(screen.getByRole("button", { name: "Calculate" }));

    const stubs = screen.getAllByRole("heading", { level: 3 }).slice(0, 4).map((h) => h.closest("li")!.textContent!.replaceAll("\u00a0", " "));
    expect(stubs[0]).toContain("Tk. 20,000");
    expect(stubs[1]).toMatch(/22 Nov 2026.*Tk\. 25,800.*Tk\. 45,800.*has passed/);
    expect(stubs[3]).toMatch(/13 Jan 2027.*Tk\. 19,350.*Tk\. 84,500/);
    expect(stubs[3]).not.toContain("has passed");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Your payment plan" }));
    expect(localStorage.getItem(HISTORY_KEY)).toBe('["0112520456"]');
    expect(localStorage).toHaveLength(1);

    await user.type(field("Registered credits"), "3");
    expect(screen.getByRole("status").textContent).toContain("Calculate");
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.queryByText("Your payment plan")).toBeNull();
  });

  it("warns about unverified and stacked awards", async () => {
    render(<App />);
    const user = await fill("0112310456", "15");
    await user.click(group(/spouse/i).getByLabelText("Yes"));
    await user.click(group(/other/i).getByLabelText("Yes"));
    await user.type(field(/percentage/), "25");
    await user.click(screen.getByRole("button", { name: "Calculate" }));

    expect(screen.getByText("Batch rule not verified — confirm with UIU")).toBeTruthy();
    expect(screen.getByText(/would be Tk\. 82,875, not Tk\. 67,600/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Registration" })).toBeNull();
  });

  it("focuses the first invalid field and shows no result", async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Calculate" }));
    expect(document.activeElement).toBe(field("Student ID"));
    expect(screen.getAllByText("Choose Yes or No.")).toHaveLength(2);
    expect(screen.queryByText("Your payment plan")).toBeNull();
  });

  it("suggests earlier IDs by keyboard and clears them", async () => {
    localStorage.setItem(HISTORY_KEY, '["0112310456","0112520001"]');
    render(<App />);
    const user = userEvent.setup();
    await user.type(field("Student ID"), "252");
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{ArrowDown}{Enter}");
    expect((field("Student ID") as HTMLInputElement).value).toBe("0112520001");
    await user.click(screen.getByRole("button", { name: "Clear history" }));
    expect(localStorage.getItem(HISTORY_KEY)).toBeNull();
  });
});
