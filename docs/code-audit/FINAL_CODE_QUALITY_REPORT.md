# Final code quality report

Date: 2026-10-20. Written for the FinStock developers and the project lead.

## Assessment

FinStock's business core is in good shape: inventory and money are calculated on the server inside database transactions, retries cannot double a sale or a stock movement, concurrent sales of the last unit are handled correctly, offline sales are signed and checked, and access is enforced per route and per business. Lint is clean on both sides, there are no known vulnerable dependencies, and 530 server and 88 client tests pass.

The main weaknesses are scale and maintainability rather than correctness: two screens download their whole history, the stylesheets depend on load order, a few screens are very large, and there is no CI. One real bug was found and fixed (the AI wording guard, B-03).

This report does not claim the system is free of defects. It covers what was checked and how.

## Findings by severity

No CRITICAL findings.

HIGH
- B-01 / D-03 / F-04: Sales Reports downloaded every sale (36 MB at 30,000 sales; Vercel response limit 4.5 MB). Mostly FIXED: opens on Last 30 days and reads one period (2.0 MB, figures unchanged). Still OPEN for "All Time", "Last Year" and long custom ranges.
- B-03: the inventory AI wording guard never matched (backspace characters instead of word boundaries). FIXED, with a test that fails on the old code.

MEDIUM
- B-02 / F-05: Stock Management downloads every movement. OPEN (the dashboard part, F-06, FIXED).
- B-04 / D-02 (database): cash adjustment request-id index. FIXED in code; Atlas migration pending.
- B-05 / D-01 (database): SKU unique across businesses. FIXED in code; Atlas migration pending.
- D-02 (duplicates): browser and server pricing copies. Guarded by a parity test (2,007 carts).
- D-01 (duplicates): module layout copied three times. OPEN.
- F-01: screens not loaded on demand. Tried and REVERTED (changed the look of screens).
- F-02: stylesheets depend on load order; about 32% unused class names. OPEN.
- F-03: oversized landing and login images. FIXED.
- F-07: very large screen components. OPEN.
- No linter on the server and `.mjs` files not linted. FIXED. No CI. OPEN.

LOW and INFORMATIONAL items are listed in each report with their status.

## Answers to the audit brief

1. **Codebase health**: CODEBASE_AUDIT.md.
2. **Duplicate code inventory**: DUPLICATE_CODE_REPORT.md (3.7% exact duplication; layout shell is the largest).
3. **Unused code inventory**: UNUSED_CODE_REPORT.md (removed 14 groups; kept deployment files; CSS and legacy collections still to review).
4. **Dependency cleanup**: DEPENDENCY_AUDIT.md (0 vulnerabilities; Tailwind tooling and server axios removed; majors deferred).
5. **Performance bottlenecks**: BACKEND_OPTIMIZATION.md B-01/B-02 (36 MB / 19 MB responses), FRONTEND_OPTIMIZATION.md (1.8 MB script, 1.3 MB stylesheet, images reduced by 1 MB).
6. **Architecture recommendations**: server-built report for "All Time", server paging, one module layout, screen-scoped CSS, Gemini code out of the route file.
7. **Risk-ranked plan**: REFACTORING_PLAN.md.
8. **Test coverage gaps**: report figure comparison for Sales Reports; screenshot regression for UI changes (now scripted for this audit, not yet in the repository); keyboard accessibility; real-device offline and printing; React profiling.
9. **Production readiness blockers**: the two Atlas index migrations. B-01 is reduced to the long periods of Sales Reports ("All Time", "Last Year"), which will reach Vercel's response limit as history grows; the default view no longer does.
10. **Safe implementation order**: REFACTORING_PLAN.md steps 0 to 9.

## Before deployment

- Commit the current changes (they are not committed yet) and deploy both Vercel projects.
- Run the two migrations on Atlas after a backup.
- On the live site: sign in after the laptop sleeps (lands on the dashboard), open the landing and login pages on a phone (smaller images), check Inventory Insights wording, and record a cash adjustment twice quickly (second is recognised as the same).
