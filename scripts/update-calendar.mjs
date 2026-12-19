// Reads installment deadlines from UIU's published trimester calendars into
// src/lib/trimesters.json. It stops with an error, changing nothing, if a page
// looks different from what the calculator's rules assume.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const DATA_FILE = new URL("../src/lib/trimesters.json", import.meta.url);
const CALENDAR = "https://www.uiu.ac.bd/academics/calendar";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Phrases behind registrationRules, installmentRates and lateFine in policy.ts. */
const EXPECTED_RULES = [
  /fine of Tk\. 500\/- will be imposed if 40% Tuition Fee and Trimester Fee/i,
  /will be imposed if 70% Tuition Fee and Trimester Fee/i,
  /will be imposed if 100% Tuition Fee and Trimester Fee/i,
  /For 252 and onwards students: Students are required to pay Tk\. 20,000\/- at the time of registration, and 40% of the remaining/i,
];

const toText = (html) =>
  html
    .replace(/<[^>]+>/g, (tag) => (/^<\/?(td|th|p|div|li|br)\b/i.test(tag) ? " " : ""))
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/\s+/g, " ");

/** Returns the three deadlines as ISO dates, or throws if anything is unexpected. */
export function parseDeadlines(html) {
  const found = {};
  for (const row of html.split(/<\/tr>/i)) {
    const text = toText(row.slice(row.toLowerCase().lastIndexOf("<tr")));
    const stage = text.match(/Last date of (1st|2nd|3rd) installment/i)?.[1].toLowerCase();
    const date = text.match(/^\s*([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4}) ([A-Za-z]{3})/);
    if (!stage || !date) continue;
    if (found[stage]) throw new Error(`two dates for the ${stage} installment`);

    const month = MONTHS.indexOf(date[1].toLowerCase());
    const day = new Date(Date.UTC(Number(date[3]), month, Number(date[2])));
    // Catches typing mistakes on the page, such as a wrong year.
    if (month < 0 || WEEKDAYS[day.getUTCDay()] !== date[4].toLowerCase())
      throw new Error(`date and weekday disagree for the ${stage} installment: ${date[0].trim()}`);
    found[stage] = day.toISOString().slice(0, 10);
  }

  const deadlines = [found["1st"], found["2nd"], found["3rd"]];
  if (deadlines.some((d) => !d)) throw new Error("could not find all three installment dates");
  if (!(deadlines[0] < deadlines[1] && deadlines[1] < deadlines[2])) throw new Error("installment dates are out of order");

  const page = toText(html);
  const missing = EXPECTED_RULES.filter((rule) => !rule.test(page));
  if (missing.length > 0)
    throw new Error(`the fine rules on the page have changed; review src/lib/policy.ts. Not found: ${missing.join(", ")}`);
  return deadlines;
}

async function fetchPage(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; calendar-updater)" },
    signal: AbortSignal.timeout(60_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

async function readTrimester(season, year) {
  const id = `${season}-${year}`;
  const urlFor = (level) => `${CALENDAR}/${id}-trimester-${level}-programs/`;
  const sourceUrl = urlFor("undergraduate");
  const [undergraduate, graduate] = await Promise.all([fetchPage(sourceUrl), fetchPage(urlFor("graduate"))]);
  if (undergraduate === null) return null;
  try {
    const deadlines = parseDeadlines(undergraduate);
    // The app shows one set of dates to everyone.
    if (graduate !== null && parseDeadlines(graduate).join() !== deadlines.join())
      throw new Error("undergraduate and graduate dates differ");
    return { id, name: `${season[0].toUpperCase()}${season.slice(1)} ${year}`, deadlines, sourceUrl };
  } catch (error) {
    throw new Error(`${sourceUrl}: ${error.message}`);
  }
}

async function main() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  const year = Number(today.slice(0, 4));
  // A Fall trimester's last installment falls in the next calendar year.
  const candidates = [["fall", year - 1]];
  for (const y of [year, year + 1]) for (const season of ["spring", "summer", "fall"]) candidates.push([season, y]);

  const published = (await Promise.all(candidates.map(([season, y]) => readTrimester(season, y)))).filter(Boolean);
  if (published.length === 0) throw new Error("no calendar found; UIU may have changed its page addresses");

  const current = published
    .filter((t) => t.deadlines[2] >= today)
    .sort((a, b) => a.deadlines[2].localeCompare(b.deadlines[2]));
  if (current.length === 0) return console.log("UIU has not published the next calendar yet. Nothing changed.");

  const next = `${JSON.stringify(current, null, 2)}\n`;
  if (next === (await readFile(DATA_FILE, "utf8"))) return console.log("Already up to date.");
  await writeFile(DATA_FILE, next);
  console.log(`Updated: ${current.map((t) => `${t.name} (${t.deadlines.join(", ")})`).join("; ")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`Calendar not updated: ${error.message}`);
    process.exitCode = 1;
  });
}
