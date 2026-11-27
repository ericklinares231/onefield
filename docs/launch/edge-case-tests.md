# What users will try: edge-case tests

Every new field screen is checked against this list before it's merged (rule in
CLAUDE.md). Unit-tested cases live in `tests/checks/what-users-try.test.ts`; the rest
need the Playwright suite (not built yet: tests need a way to sign in).

| Case | Expected | Covered by |
|---|---|---|
| Manometer typed with spaces, comma decimal, units, double minus, pasted "−", emoji, huge value | Read as typed, or a plain-words problem; never guessed | Unit tests |
| Manometer 0 | A reading that fails, not "no manometer" | Unit tests |
| Flows zero, negative, not a number; minutes zero, negative, part minutes | Refused | Unit tests |
| Typo-sized minutes (2,844 for 284) | Calculated as typed; the minutes-vs-times check flags it | Unit tests |
| Times without leading zero, am/pm, 24:00; visit across midnight; check-out before check-in; negative lunch | Refused | Unit tests |
| Phone clock a day ahead; garbled time; "happened earlier" before check-in | Refused with a plain-words problem | Unit tests |
| Double-tap Save / Check in / Check out / Authorize | Saves once | Playwright (to build) |
| Same job in two tabs or two phones | Second check-in refused while one visit is open | Playwright (to build) |
| Sign-in link old, reused, on another device, after sign-out | Refused or signs in only the right person | Playwright (to build) |
| Tap before the screen loads; lock mid-step; airplane mode then retry; back button mid-step | Nothing lost, nothing saved twice | Playwright (to build) |
| 200-character names, suite numbers, pasted emoji and odd characters | Saved and shown as typed; escaped in reports | Playwright (to build) |
| Photos: iPhone HEIC, 10+ MB, screenshot, photo with location data | Converted to JPEG, size capped, location stripped | When photos are built |
