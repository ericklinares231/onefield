# Open questions

Questions waiting on an answer (from the pilot firm's IH, the owner or the
planning chat). Each says what the app does until it's answered and where to change
it. When one is answered, record the answer in `docs/decisions.md` and remove it
here. No real names.

## Clearance sample minimums by containment size (asked 2026-12-12)

- **Question for the IH:** what's the minimum number of final clearance samples by
  containment size, and where are the cut-offs?
- **Why it's open:** the planning chat's 2026-11-28 notes say under 1,500 SF 2,
  under 5,000 SF 3, 5,000 SF and up 4. The IH's own notes give 700 SF 2, 3,000 SF 3,
  7,000 SF 5 or more, which doesn't fit 4 at 7,000 SF. The IH asked where the app's
  numbers came from.
- **Partial answer (2026-12-12, relayed by the owner, message cut off):** "Yes
  minimum is 2 no matter what". Not yet clear whether 2 is the floor for every size
  (and bigger containments need more) or the only rule. Nothing changed yet; the
  app already never asks for fewer than 2.
- **What the app does until then:** under 1,500 SF 2, under 5,000 SF 3, 5,000 SF
  and up 4. It flags a shortfall for the reviewer (and the final-clearance skill
  stops the letter).
- **How to change it:**
  - Only the counts change: an admin saves new minimums on the firm's Minimums page
    (no code). For the skill, update the minimums line in the firm profile
    (`~/Documents/OneField-reports/firm-profile.md`) and in each report's
    `sheet.json`.
  - The cut-offs change, or a size band is added (for example 5 from 7,000 SF):
    a small code change. The bands are in `clearanceMinimum` in
    `lib/checks/minimums.ts` and the columns of `sample_minimums` (migration
    `20261129000017_sample_minimums.sql`), so it needs a new migration plus tests.
