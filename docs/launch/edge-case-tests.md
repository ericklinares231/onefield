# What users will try: edge-case tests

Every new field screen is checked against this list before it's merged (rule in
CLAUDE.md). Unit-tested cases live in `tests/checks/what-users-try.test.ts`; the rest
need the Playwright suite (not built yet: tests need a way to sign in).

| Case | Expected | Covered by |
|---|---|---|
| Manometer typed with spaces, comma decimal, units, double minus, pasted "−", emoji, huge value | Read as typed, or a plain-words problem; never guessed | Unit tests |
| Manometer 0 | A reading that fails, not "no manometer" | Unit tests |
| Flows zero, negative, not a number; minutes zero, negative, part minutes | Refused | Unit tests |
| Air sample flow typed "12,0", "12 LPM", emoji, 9999; containment size "1.5k", "approx 200" | Plain-words problem, nothing guessed | Unit tests |
| Pump stopped after midnight, or in the same minute it started | Minutes not worked out; shown for the reviewer, never 0 L | Unit tests |
| Start pump tapped twice / phone reloaded mid-flow | Same sample id kept with the draft; saved once | Field save (id made on the phone) |
| Sample ID: two techs start samples on one job at once | The database numbers them one at a time | Database test |
| Fiber count typed "8,5", "8.3", "8 fibers", blank, emoji; fields 0, "99.5", 10000 | Plain-words problem; 0 fibers is a real count, blank is not | Unit tests |
| Save count tapped twice / reload mid-count / count saved twice by two people | Same count id kept with the draft; a second count needs a reason (database) | Field save + database test |
| Field blank not counted (or not taken) | No f/cc shown; a flag says what's missing; never assumed 0 | Unit tests |
| Today's work: nothing tapped; changed mid-day; two tabs saving different answers | Refused with plain words; each answer saved as new, newest used | Unit tests + database test |
| Minimum typed "2.5", "-1", "21", blank; a clearance changed to 0; no reason | Refused with plain words | Unit tests + database test |
| Visit started before the firm had minimums / no containment size | Flagged, never a guessed default | Unit tests |
| Worker SSN: a full SSN pasted, dashes, 3 or 5 digits, letters, non-Latin digits; a name with digits or one word | Refused with plain words that never repeat the digits; nothing sent | Unit tests |
| Same worker typed on another day (different spacing, case, accents) | Same worker found again | Unit tests + database test |
| Number of workers typed "4.5", "0", "201", "four", "1,000", blank; crew licensed not answered; a draft saved before the crew question | Refused in plain words; the restored draft asks the crew first; never defaulted | Unit tests + database test |
| Manometer -0.019, +0.010, "no manometer"; "Authorize work" sent anyway (old phone, two tabs) | Work can't be authorized: saved as work stopped with the reading in plain words; the server and the database refuse an authorization | Unit tests + database test |
| Fix and check again: no cause, no fix, no reading, a reading that still fails, a second re-check after work is authorized, a reading on a work area without containment | Refused in plain words, or saved as "still stopped"; every attempt kept | Unit tests + database test |
| Inspection saved before the checklist change (old "Decon unit … with signage" box) | Still shows its old bullet; the replaced boxes can't be used on new inspections | Unit tests + database test |
| A tech adds an 11th new worker on one job within 24 hours (typos, or guessing a last 4) | Refused in plain words, logged as a failed save; at the limit a typed worker that would match is refused too (a guess can't be checked); picking from the list still works; other techs unaffected | Unit tests + database test |
| Two new workers added at the same moment at 9 | Counted one at a time (the job's lock is taken before counting) | Not tested: needs two database connections at once |
| Worker draft left on the phone over a day; sign-out; check-out | Name and last 4 dropped; drafts cleared | Start-sample flow + sign-out |
| Server secret key missing or wrong | Nothing saved unencrypted; "setup isn't finished, tell your office" | Unit tests |
| Wrong typed minutes (Test job B's sheet: 80 for 11:10–12:36, which is 86) | Calculated as typed; the minutes-vs-times check flags it | Unit tests |
| Times without leading zero, am/pm, 24:00; visit across midnight; check-out before check-in; negative lunch | Refused | Unit tests |
| Phone clock a day ahead; garbled time; "happened earlier" before check-in | Refused with a plain-words problem | Unit tests |
| Today's scope quantities: "1,360", "820,5", "820 SF", 0, negative, 3 decimals, emoji, over 1,000,000 | Thousands commas read; anything that could mean two things refused in plain words; unit only from the buttons | Unit tests |
| Today's scope words (material, where, approved by): only spaces, 200 vs 201 characters, emoji, "Suite #210", "Ste. 210" | Spaces-only refused; kept as typed; suite numbers matched whole (Suite 1 never matches Suite 101) | Unit tests |
| Today's scope: same list row picked twice, a row from another job, a second scope for one work area, a scope change for an item on the list | Refused by the database or the save check | SQL test (visit_scope.sql) + save checks |
| Quick job line: lowercase state, a lone "ok", "820,5 SF", units written out, a suite in the scope, emoji, 900 characters | State read only when it can't be a word; unclear quantities not read and explained; suite not taken as the address; line cut at 500 | Unit tests |
| Visit details: visit across midnight, "to" before "from", lunch as long as the day, "45.5" lunch, mileage "1,200" / "42 mi" / -5 / 5000, expenses "$45.20" / "45.205" / emoji, blank mileage, address of only spaces | Read as typed or refused in plain words; blank is never "none" (the tech taps None) | Unit tests |
| Visit details: saved by someone other than the visit's tech, before check-out, edited over a newer version, edited with nothing changed | Refused ("reload the page" for the newer version); no change saves nothing new | SQL test (visit_details.sql) + save checks |
| Double-tap Save / Check in / Check out / Authorize / Save today's scope / Save scope change / Save visit details | Saves once (button locks while saving; ids made on the phone, so a retry is the same save) | Playwright (to build) |
| Same job in two tabs or two phones | Second check-in refused while one visit is open; two tabs on one phone share the unsaved draft, and a second scope for the same work area is refused ("reload the page") | Playwright (to build) |
| Sign-in link old, reused, on another device, after sign-out | Refused or signs in only the right person | Playwright (to build) |
| Tap before the screen loads; lock mid-step; airplane mode then retry; back button mid-step | Nothing lost (unsaved answers kept on the phone, same screen on return), nothing saved twice | Playwright (to build); checked by hand in a headless browser Nov 26 |
| 200-character names, suite numbers, pasted emoji and odd characters | Saved and shown as typed; escaped in reports | Playwright (to build) |
| Photos: iPhone HEIC, 10+ MB, screenshot, photo with location data, CMYK/Adobe JPEG, a cut-off file, a PDF renamed .jpg | iPhone sends JPEG for uploads; a real HEIC is refused in plain words (owner 2026-12-12: kept full size, so no re-drawing to convert). Full size up to 50 MB; location and every other hidden detail cut out on the phone and re-checked by the server; colour profile and Adobe colour flag kept; a screenshot has no time, so the tech types it with a reason; a cut-off or non-photo file is refused | Unit (photo-file.test.ts, what-users-try.test.ts) + SQL (visit_photos.sql); a real iPhone in the Test-firm run |
| Photos: Save tapped twice, signal lost mid-upload, phone locks, a different photo picked after a failed save, signed out with an unsaved photo | Saves once (photo id made on the phone; "already there" counts as uploaded); retry re-sends only the save once the file is up; the cleaned photo is kept on the phone and comes back; the unsaved file is deleted; sign-out waits until kept photos are deleted | Playwright (to build) |
| No signal (offline step A): check in, note, Start and Stop pump, check out with no signal; reload; sign out; signal back; an entry the server turns down (too old, visit closed) | Each waits on the phone in amber, never "Saved"; still there after a reload; sign-out blocked; sent by itself in the order tapped with the tap times, once; a turned-down one shows why and what was typed, and the rest still go | Playwright (no-signal.spec.mjs, field-day.spec.mjs) + unit (tests/db/outbox.test.ts) |
| No signal when opening the app (offline step B): reload the visit, open Start a sample, open a screen never opened with signal, signal back, check out, sign out | The visit and Start a sample open from the copy on the phone with "No signal: showing what was loaded at …"; taps wait; a screen never opened shows the "No signal" page; signal back: waiting taps sent, then the screen reloads fresh; only the open visit is kept; the copy is deleted at check-out and sign-out | Playwright (offline-screens.spec.mjs) |
| Morning setup with no signal (offline step B2): whole setup, failing reading, reload half-way, re-check, Authorize work, signal back; a briefing the server turns down; check out meanwhile | Goes step to step on the phone; a failing reading still stops work and can't be authorized; never "Saved" until sent; sent in order with the tap times; what builds on a turned-down entry is held, "Work isn't authorized" in red, the check-out waits until it's sorted out | Playwright (setup-no-signal.spec.mjs) + unit (tests/checks/setup-records.test.ts, tests/db/outbox.test.ts) |
| 10-20 techs of one firm check in and save in the same minute | Every save lands once, in order; no slow screen | Load test (to build) |
| The phone keyboard covers the box being typed in | The box scrolls into view above the keyboard; the Save button stays reachable | By hand on an iPhone and an Android phone |
| iPhone Larger Text on (Settings → Accessibility → Display & Text Size) | Text grows; nothing cut off or overlapping; buttons still tappable | By hand on an iPhone |
| Pinch to zoom | Never disabled (the page doesn't set maximum-scale or user-scalable=no) | Code check (app/layout.tsx viewport) |

