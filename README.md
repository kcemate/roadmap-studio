# Roadmap Studio 1.8.0

A local-first app for turning strategic pillars, workstreams, and initiatives into an executive roadmap and a defensible financial story.

Open `index.html` in a browser. No server or account is required. Keep the adjacent `vendor/` folder: it contains the offline PowerPoint writer, which loads the first time you export. Use **Download** for a portable `.roadmap.json` project file; browser autosave is not a substitute for a backup.

## What's New in 1.8.0

- **Executive Summary & Health Intelligence.** Centered two-block hero (Identified Opportunity and Realized to Date) directly above the six-segment bar, with non-overlapping Goal/Stretch markers and an Executive Health & Economics strip (At Risk / Blocked exposure, confidence-weighted Expected, Net Benefit / Cost / ROI, and recurring Run-Rate).
- **In-Year Fiscal Phasing.** Shared fiscal-year proration across Savings, Avoidance, Realized, Cost, and Net Benefit appears on Projection, in PowerPoint (Health & Economics and Projection), and in copied executive briefs.
- **Boardroom PowerPoint Architecture.** Audience presets (**Board / C-Suite Brief**, **Executive SteerCo**, **Operating Review (Full)**) with Pyramid Principle ordering, a new **Portfolio Health, Economics & Risk** slide, **Scenario Comparison** slide, branded cover metadata and appendix dividers, structured Presenter Talking Points in speaker notes, transparent Bridge waterfall bases, baseline slip badges (`+Nd`), and filtered-baseline scoping.
- **Interactive Roadmap & Multi-View Present Mode.** Compact / Standard / Wide zoom presets, Expand/Collapse all, clickable status filter chips, a live drag/resize date HUD (`Esc` to cancel), a collapsible Unscheduled tray, and full-story **Present** mode across Executive Summary, Rollup, Projection, Pillar Contribution, and Roadmap in Light or Dark themes.
- **Faster Authoring & Round-Trip Updates.** Grouped Author vs. Executive Views navigation, 520 px sectioned detail drawer with Prev/Next navigation and `⌘Enter` save, **Upsert Paste** (RFC-4180 multiline TSV matching by ID or Pillar + Name, with full Undo), **Copy TSV** and **Copy brief** (Markdown), Review exception count badge with `← Back to Initiatives`, Scenario Compare "Changed only" filter, and multi-tab stale-storage warnings.
- **Data-Integrity & Reliability Fixes.** UTC-safe date/serial parsing, trillion (`T`) money parsing, leading-dot malformed percentage rejection, Cancelled/Excluded realized fill fixes across web/PPTX/register, remaining-segment drilldown reconciliation, WCAG AA contrast tokens, and UTF-8 build safety.

Earlier releases are summarized in [docs/releases.md](docs/releases.md).

## Views

**Structure** manages pillars and workstreams. **Initiatives** holds names, timing, approval, status, owners, financial type/value, realization, confidence, and inclusion in totals; **Paste rows** adds or updates initiatives copied from a spreadsheet (matching by ID or Pillar + Name with an upsert toggle, multiline quoted TSV support, and Undo). CSV or Excel file import is intentionally not supported. **Copy TSV** copies filtered rows with IDs for round-trip updates; **Copy brief** copies a senior-leadership Markdown summary. A sticky details trigger opens the 520 px sectioned detail drawer (Core & Timing, Financials & Realization, Governance & Decisions, Time-Phased Realization) with Prev/Next navigation and `⌘Enter` save.

**Executive Summary** centers Identified Opportunity and Realized hero blocks above the six-segment bar, paired with an Executive Health & Economics strip (risk exposure, confidence-weighted expected value, implementation cost / net benefit / ROI, and recurring run-rate). **Portfolio Rollup** shows when each pillar's Active and Proposed work runs by fiscal year, with an As-of line and hover tooltips. **Projection** shows planned Savings and Savings + Avoidance over time alongside an **In-Year Fiscal Phasing** table, confidence weighting, realized value, goal, baseline context, and clickable Top Drivers. **Pillar Contribution** compares pillar shares of Savings and of Savings + Avoidance with cross-highlighted drilldowns. **Roadmap** groups work by pillar or owner, supports drag-based timing with a live date/delta HUD (`Esc` to cancel), zoom presets (Compact / Standard / Wide), Expand/Collapse all, clickable status filter chips, and an Unscheduled tray. Bars use the Savings/Avoidance colour with a darker realized share; a pill beside each bar names its status, and an amber outline marks At Risk or Blocked work. The same marks appear in PNG, Present mode, and on slides. **Initiative Register** lists every initiative with exact dollars and prints to PDF.

**Review**, opened from Initiatives (showing the live exception count badge and switching to **← Back to Initiatives** when open), contains exceptions, Since last review, scenario comparison (with a **Changed only** filter), and local recovery. Every report view shows its reporting ("as of") date.

## Financial Definitions

| Concept | Definition |
| --- | --- |
| Identified value | Included lifetime Savings plus Avoidance, Active and Proposed, unweighted. Undated work stays in the total. This is the one basis for every goal comparison. |
| Included | "Excluded from portfolio totals" removes both planned and realized dollars. Cancelled status removes the plan but keeps recorded actuals in realized totals. |
| Statuses | Not Started, On Track, At Risk, Blocked, On Hold, Complete: in totals. Cancelled: no identified opportunity or planned projection; only recorded actual dollars count as realized, starting at their as-of date. Percentage estimates and scheduled phases do not count after cancellation. At Risk and Blocked are flagged as risks; Blocked and On Hold appear in Review under "Needs a decision". |
| Financial initiative | An included initiative with planned value or recorded realization. Initiative counts on financial views use this definition. |
| Undated | No start, no end (unless a milestone), or an end before the start. Undated work cannot be projected or placed on a timeline. |
| Goal | A positive dollar amount. Blank or zero means "No goal set". Gap = goal − identified value. |
| Annual recurring input | Converted to full dated duration using calendar-year proration. Requires complete dates. |
| One-time value | Full entered benefit, not an annual run-rate. |
| Planned recognition | Linear across the range, full value at completion, or full value upfront. Milestones recognize on their date. |
| Realized | Recorded actual dollars through the reporting date; without actuals, dated cumulative phases, otherwise the realized percentage. Never confidence-weighted and never added to identified value. |
| Realized beyond plan | Actuals above an initiative's planned value are reported separately. Bars that show each planned dollar once cap realized value at plan; the Realized total includes every recorded dollar. |
| Expected / weighted | Planned value multiplied by confidence. Only the Projection view and slide apply weighting, and they say so. |
| Net benefit | Lifetime planned value minus optional total implementation cost. Gross headlines are not silently netted. |
| Excluded work | Visible on the roadmap but excluded from financial totals; a credited initiative and reason explain why. |

**Formats.** Summaries, charts, and slides show money to three significant figures with the unit promoted after rounding ($999.5K shows as $1M). Inputs, the register, and slide notes show exact dollars, keeping cents. Goal amounts appear as entered ($1.75B, or $1,500,001 when not exactly compact). Percentages show at most one decimal. Date ranges use an en dash.

**Percentages.** Stored percentages are percentage points: numeric `1` means 1%. When typing, `0.5%` means half a percent and the shorthand `0.5` means 50%; the app confirms that reading in a notice. Stored numbers are never reinterpreted. Fractional legacy files must declare `percentageUnit: "fraction"`.

## Scenarios And Recovery

Switching scenarios saves outgoing changes to its working draft. New initiatives remain in a shared portfolio catalog; deletion markers keep deleted initiatives, pillars, and workstreams from returning through another scenario. **Working plan** is the first scenario option. Deleting the active scenario returns to the working plan. A baseline is a frozen comparison plan used by Projection and Since last review.

Undo/redo covers plan data: structure, initiatives, goals, dates, toggles, scenarios, baseline, deletions, and brand settings. View preferences (filters, density, column widths, sort, layouts, Review panel, grouping) are not undo steps. Deletion Undo preserves newer unrelated edits.

Autosave validates the project with the same rules used to open files; a change that could not be reopened is not saved over the last good copy, and a warning explains why. If another browser tab updates local storage, a stale-tab warning banner alerts you before overwriting newer work. Replacement imports and new projects keep up to five local recovery copies within a 2 MB budget; a project too large for a copy is reported. Browser storage holds about 5 MB per site: larger projects open and work, and the warning asks you to download them.

Project formats v1, v2, and v3 load; downloads use v3. Files saved by 1.6.7 open unchanged (a saved 1.6.7 file is part of the test suite). Unsupported, oversized, malformed, or inconsistent files are rejected and the current project is left untouched.

## Exports

**PowerPoint.** Choose **Full deck** or **Current view**. **Options** (next to the scope) configure audience presets (**Board / C-Suite Brief**, **Executive SteerCo**, **Operating Review (Full)**), Pillar Contribution ordering (Structure or Largest value first), Initiatives filter application (scoping both live items and baseline), register appendix, Since last review, brand accent colour, font, embedded local logo, and cover/footer metadata (subtitle, presenter, organization, confidentiality footer, and optional removal of the tool watermark). Options are remembered per project. A filtered deck states its filter on every slide and does not compare the subset with the portfolio goal.

The full deck follows Pyramid Principle ordering: cover (with executive KPI strip); one-page Executive Summary (two centered blocks above the six-segment bar, scale, and key); **Portfolio Health, Economics & Risk** (RAG breakdown, economics/ROI, in-year FY phasing, governance checks); **Decisions needed** (severity-ranked with status pills, pillars, and next steps); **Since last review** (with realized delta and status changes); Bridge to goal (editable native waterfall); Portfolio Rollup; Projection (native chart stopping realized at As-of, with Top Drivers and FY phasing); Pillar Contribution; **Scenario comparison** (when scenarios exist); Pillar/Owner roadmap pages with status pills, owner sublines, value column, realized fill, and baseline slip badges (`+Nd`); and a branded Appendix divider + optional Register appendix. Notes separate **Presenter Talking Points** from exact **Audit & Reference Details**.

**PNG** draws the roadmap from current data on any tab, scaled to stay within image limits. **Present** steps full screen through Executive Summary, Portfolio Rollup, Projection, Pillar Contribution, and Roadmap (`←`/`→` or the floating switcher) in Light or Dark themes. **Print / PDF** on the register uses landscape pages. File names follow `<project> — <view> — <as-of date>`.

## Privacy

No backend, analytics, project upload, external runtime script, or CDN. Content Security Policy blocks application network connections, objects, forms, and remote frames. Imports, scenarios, baselines, and preferences are validated before replacement. Exports are generated locally.

This does not protect against browser extensions, a compromised device, or sharing downloaded files. Hosting receives ordinary application-asset requests, not entered project data.

## Source And Build

Edit `src/app.html` (core app), `src/finance.js` (shared financial definitions, statuses, and formatting), `src/model.js` (validation, persistence safety, recovery), `src/workspace.js` and `src/workspace.css` (review, drilldown, bulk editing, paste rows), `src/register.js` and `src/register.css` (Initiative Register), or `src/exports.js` (PNG, PowerPoint, presentation). Do not manually edit generated `index.html`.

```sh
python3 tasks/build.py
python3 tasks/build.py --check
```

Users opening a release do not need a build tool.

## Verification

```sh
python3 -m pip install -r requirements-dev.txt
python3 -m playwright install chromium webkit firefox
npm install --prefix tasks/test-artifacts/tools --no-save axe-core@4.10.3
python3 tasks/verify_all.py
```

The gate runs the feature suite, core and audit regressions in Chromium, WebKit, and Firefox, consistency and feature contracts, workspace tests, axe accessibility scans, export and presentation-design checks, register checks, and release/rollback validation. The axe bundle is a test-only dependency, never part of the shipped app. Set `AXE_PATH` to use another local installation.

Test output (results JSON, downloaded decks, renders) is written to `tasks/test-artifacts/`, which is ignored by git; CI uploads it as a build artifact. The gate fails if running it changes any tracked file. Failures return nonzero. PowerPoint checks include dense fixtures, geometric bounds, chart parts, and package content types; visual renders are reviewed before release. Native PowerPoint repair-dialog behavior requires verification in Microsoft PowerPoint, not only XML inspection.

## Releases

See [release and rollback instructions](docs/releases.md). Packages contain only app assets, the vendored PowerPoint writer/license, version metadata, and checksums. Project data and test artifacts are excluded.

**Publishing today:** GitHub Pages for this repository is configured to serve the `main` branch directly (legacy branch source), so every merge to `main` publishes the whole repository, including `src/` and `tasks/`. The gated `.github/workflows/pages.yml` workflow is not the deployment path until the repository owner switches the Pages source to **GitHub Actions**. That switch is the recommended fix: the workflow then publishes only the verified package, and only when run manually.
