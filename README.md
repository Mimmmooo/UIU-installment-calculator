# UIU Installment Calculator

A web app that estimates a UIU trimester fee and the amount to pay by each installment deadline to avoid the Tk. 500 fine. It has no login, backend or tracking. Everything runs in the browser, and only student IDs are saved, in `localStorage`.

It is unofficial and not connected to UIU.

## Run it

Needs Node.js 24.

```sh
npm install
npm run dev      # local development
npm test         # unit and interface tests
npm run build    # type-check and build to dist/
```

## Deploy

The app is served as static files by Cloudflare Workers, using `wrangler.jsonc`. Connect this repository under Workers & Pages in the Cloudflare dashboard:

| Setting | Value |
|---|---|
| Worker name | `uiu-installment-calculator` (the same as `name` in `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

Each push to `main` then publishes a new version.

## Installment dates

The dates are in `src/lib/trimesters.json`. The "Update calendar" workflow reads UIU's calendar every Sunday and Wednesday and opens a pull request when the dates change. Check the dates and merge it to publish them.

It needs one repository setting: Settings > Actions > General > Workflow permissions > "Allow GitHub Actions to create and approve pull requests".

If a page is incomplete, has inconsistent dates or describes different fine rules, the workflow fails and changes nothing. Check the calendar, then edit the file by hand. You can also run `npm run update-calendar` locally.

## Fees and rules

Everything else is in `src/lib/policy.ts`: fees, waiver rates and batch rules. Compare it with the pages listed in `sources` each trimester, then update `lastVerifiedAt`.

Still to confirm with UIU:

- **Spouse waiver with another award.** The app takes the spouse waiver first, then the other award. UIU's published policy allows only the best one. When a student selects both, the app shows both totals.
- **GPA 3.00 to start a spouse waiver.** The first batch it applies to is unknown, so `spouseInitialGpaFromBatch` is `null` and the app shows a warning.
- **The 13-credit limit** on the second award, and which award types it covers.
- **Batch from the student ID.** Check the 4th to 6th digits against real IDs from several programs.
