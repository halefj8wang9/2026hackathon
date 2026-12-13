# MIRAI — offer design for foreign-worker hiring

**A two-sided compensation platform with a privacy-first pulse.** Mirai for
Employers designs better offers, shares them clearly, and reads anonymous
monthly workplace check-ins (Mirai Insights). Mirai for Workers checks offers,
plans savings and remittances, and compares payslips against the offer (Mirai
Protect) - in Japanese, English or Indonesian.

Static, zero-dependency, no build step. All data stays in `localStorage`.

![Mirai offer editor](assets/product-step1.png)

## Run

Serve this folder with any static server:

    node serve.mjs       # zero-dependency static server on :8317 (recommended)
    python -m http.server 8317   # also works on most systems

Then open http://127.0.0.1:8317 (opening `index.html` directly also works).
The UI defaults to English; Japanese / Bahasa Indonesia switch in the sidebar
or on the landing page. The worker-summary language is chosen independently in
Step 3 and on the worker page.

## Pages

- `index.html` — two-sided landing: interactive live preview (move the
  budget, watch real numbers), workflow, FAQ, plus balanced entry buttons
  **Mirai for Employers** and **Mirai for Workers**.
- `pages/worker.html` — standalone worker entry page (what the summary shows,
  language switch, sample offer).
- `pages/w/` — **Mirai for Workers app** (11 pages, own shell + storage):
  dashboard, my offers (manual entry + snapshot import), offer income
  simulator, criteria-based comparison, living-cost profiles, savings &
  remittance planner, priorities, question builder, compensation request
  builder, searchable glossary, settings.
- `pages/share.html?id=` — mobile-first worker view of one offer: company/
  job/location, base vs estimated overtime, full financial breakdown, income
  after listed expenses in both overtime scenarios, language switch, copy and
  A4 PDF. Views are immutable snapshots — later employer edits never change
  what was shared.
- `pages/dashboard.html` — employer overview: real totals from saved offers
  (no fake analytics), attention list from the rule-based health check,
  quick actions incl. JSON backup/restore.
- `pages/offers.html` — offer management: search, workplace and status
  filters (draft / ready / approved / shared / archived), favorites, sort;
  duplicate, compare-pick, share, archive, delete (with confirmation);
  CSV import (with preview, validation, duplicate detection, formula-injection
  defense) and CSV export of all or filtered offers; worker-request review.
- `pages/app.html` — the full-width three-step offer editor (Understand →
  Improve → Share) with autosave, sticky results, clickable steps, budget
  slider, optimizer cards (efficiency, salary-only benchmark delta,
  binding-constraint explanations, allocation bars), saved scenarios with a
  baseline-preserved comparison, compensation frontier, sensitivity analysis,
  offer health check with configurable advisory thresholds, Japanese
  employment details, and share/copy/A4 export workers can open.
  `?id=` edits an offer, `?tpl=` edits a template, `?from=` starts from one.
- `pages/compare.html` — internal-only comparison of the active
  organization's offers on common scales. Cross-company data never appears.
- `pages/templates.html` — reusable offer templates.
- `pages/insights.html` — Mirai Insights (see below).
- `pages/ianswer.html` — anonymous respondent view for Insights.
- `pages/share.html?id=` — mobile-first worker view of one offer: company/
  job/location, base vs estimated overtime, full financial breakdown, income
  after listed expenses in both overtime scenarios, language switch, copy and
  A4 PDF. Views are immutable snapshots — later employer edits never change
  what was shared.

## Calculation model (all in `calc.js`, deterministic)

- Deductions are **employer-entered payroll estimates**. Mirai never computes
  Japanese taxes or insurance.
- The with-overtime scenario uses entered deduction amounts; the no-overtime
  scenario uses the employer's separate no-overtime estimates when provided
  (the fallback reuses entered amounts and is labelled).
- Guaranteed base salary and non-guaranteed overtime are always separate.
- Salary increases leak through the marginal deduction rate; employer
  contributions (e.g. employer social insurance %) are an explicit input and
  shown as a separate cost component.
- Allowances can be **reimbursements** (capped at the recorded expense, never
  counted as income) or **cash allowances** (taxed at the marginal rate) —
  the difference is disclosed everywhere.
- Missing fields are never silently treated as zero: untouched fields are
  listed by name and remaining income is flagged as overstated.
- The optimizer enumerates the integer solution space (¥1,000 steps) under
  `cost ≤ budget` and each lever's cap, and returns genuinely distinct
  arrangements (maximum estimated worker benefit, salary-focused, balanced).
  The "maximum benefit" badge is withheld whenever ranking-deciding
  assumptions are missing (deduction estimates, employer contribution % or
  marginal rate). Manual adjustment is supported and over-budget states are
  clearly flagged.
- Retention calculator: required avoided departures =
  ceil(annual added compensation / replacement cost per worker), with an
  employer-entered replacement cost. Presented strictly as break-even math.
- Compensation frontier: for each budget level, the best salary-only outcome
  vs the best overall mix, side by side. Sensitivity analysis: outcomes at
  the entered deduction rate ±5 points, including whether the recommended
  arrangement itself changes. Search precision is explicit (¥100–¥5,000 steps).
- Negative remaining income is displayed exactly (deficits are real data),
  and the optimizer never exceeds the budget, per-lever maxima, or recorded
  eligible expenses.
- Validation rejects invalid, negative and unrealistically large inputs;
  income is floored at zero; zero income shows an empty state. Sharing/export
  is disabled while inputs are invalid.

## Demo data

Clearly fictional Japanese manufacturing demo set (5 offers incl. one
deliberately incomplete offer that the health check flags; 1 template),
seeded once on first run. **Try the demo** and **Reset demo data** only ever
replace `demo-*` entries — your own offers are preserved. Local-only: share
previews work on this device; there is no real link generation, and the app
says so.

## Tests

- `tests/calc.test.mjs` — 1,743 assertions: engine math, strict numeric
  parsing, gross reconciliation (allowances vs reimbursements), optimizer vs
  brute-force reference, sensitivity ranking, negative balances, store v3-v5
  migrations, sanitization, storage-failure handling, cross-organization
  enforcement, snapshot immutability, duplicate-import detection, worker
  expense deduplication, savings math, Insights aggregation rules and
  small-group hiding (`node tests/calc.test.mjs`)
- `tests/e2e.mjs` — 103 full-browser assertions across landing, employer
  and worker journeys, Insights and Protect, persistence, languages, mobile
  and shared-snapshot immutability (`node tests/e2e.mjs`, needs Chrome +
  the :8317 server, e.g. `node serve.mjs`)
- `tests/qa2.mjs` — full-page screenshot capture for visual QA

## Live demo

Hosted on GitHub Pages: https://halefj8wang9.github.io/2026hackathon/

## Layout

    index.html                two-sided landing (GitHub Pages entry)
    pages/                    employer app: app / dashboard / offers / compare /
                              templates / share / insights / ianswer
    pages/w/                  Mirai for Workers: 11 pages, own shell and namespace
    assets/styles.css         design system; responsive; @media print isolates the A4 document
    serve.mjs                 tiny zero-dependency static server (:8317)
    assets/js/
      calc.js                 deterministic calculation core (pure functions, UMD)
      health.js               rule-based offer health-check engine
      insights.js             aggregate-only pulse engine (counts, min-group hiding)
      csv.js                  CSV export/import with formula-injection defense
      snap.js                 versioned offer-snapshot whitelist format
      wcalc.js / wstore.js    worker-side math and namespace persistence
      wshell.js               worker app shell (header + tabs + lang)
      i18n.js                 all UI strings, identical key sets en/ja/id
      store.js / seed.js / summary.js / ui.js / shell.js
      landing.js landing-view, dashboard.js, offers.js, app.js, compare.js,
      templates.js, share.js, insights-page.js, insights-seed.js, ianswer.js
      wdash.js woffers.js woffer.js wcompare.js wcosts.js wsavings.js
      wpriorities.js wquestions.js wrequest.js wresources.js wsettings.js
      wprotect.js wseed.js wglossary.js   worker page controllers and demo data
    tests/                    unit, e2e and visual-QA suites

## Mirai Insights and Mirai Protect

- **Mirai Insights** (`pages/insights.html`): monthly anonymous workplace
  check-ins. Responses are stored as bare counts per choice - **no individual
  records exist anywhere in the application**. Results are hidden entirely
  until at least 5 respondents have answered (Mirai's small-group rule).
  Follow-up blocks compare consecutive rounds so a fix (e.g. a translated rent
  breakdown) can be evaluated. Respondent view: `pages/ianswer.html`.
- **Mirai Protect** (`pages/w/protect.html`): workers enter their payslip and
  Mirai flags differences beyond ±¥500 against the offer. Flags turn into
  respectful, payroll-ready questions in the worker's language; checks are
  saved locally as history. Nothing is uploaded.

## Data boundaries and interop

- **Organization scoping (employer side):** every offer, template and report
  carries an `orgId`. All employer pages read and write only the active
  organization; comparison is internal by construction. A hidden second
  organization exists in the demo data solely to prove the isolation.
- **Namespaces:** employers use `mirai.emp.db.v5`, workers use
  `mirai.worker.db.v1`. Files only cross sides when explicitly exported.
- **Offer snapshots:** `mirai-offer-snapshot v1` is a whitelist format -
  budgets, on-cost estimates, marginal rates, workforce sizes and scenario
  internals are stripped before a file ever leaves the employer side.
- **Worker requests:** compensation requests and question sheets travel as
  JSON / A4 files the worker explicitly exports. Employers review them
  without mutating any offer.

## Privacy and scope

No accounts, no network calls, no invented tax rates, no AI. Landing-page
statistics cite the NextGen Hackacase 2026 Case 01 simulated dataset and are
labelled as illustrative context.

**Browser-side separation is logical, not production-grade authorization.**
A hosted product must enforce these boundaries server-side. Mirai says so in
the app and here.
