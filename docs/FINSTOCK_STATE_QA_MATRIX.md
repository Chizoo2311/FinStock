## Inventory Status Results Border (2026-10-05)

- Scope: results panel border only. Replaced stacked outer/inner 2px borders with one 1px outer border; pagination stays in the same frame. No calculations, records, permissions, notifications, audit or workflow changes.
- Success/Empty/Error/Processing/Recovery unchanged. Edge: desktop/mobile frame and pagination styling retained. Browser visual check remains pending.

## Inventory Status Spotlight Removal (2026-10-05)

- Removed Live Inventory Watch spotlight cards, their Open alert/Create PO shortcuts, and exclusively used helpers/state. Stock status calculations, summary cards, filters, exports, product details and URL-based highlighting remain. No records, permissions, notifications, audit logs or mutation paths changed.
- Success/Empty/Error/Processing/Recovery: existing inventory load, retry and empty-state flows retained. Edge: existing stock list and mobile card views retain incoming SKU highlighting.
- Manual checks pending: desktop/mobile layout, notification deep links, filter and empty/error recovery.

## Insight Product Information Card Height (2026-10-05)

- Scope: Inventory and Sales insight Product Information cards use content height instead of stretching to the forecast chart. No calculation, data, permission, notification, audit or write-path changes.
- Success/Empty/Error/Processing/Recovery: existing behavior retained; CSS-only change. Edge: top alignment and automatic height support wrapped values and stacked mobile panels.
- Manual visual checks pending: desktop blank-space reduction, long supplier names and mobile stacking.

## Sales Forecast Chart Space (2026-10-05)

- Scope: Sales insight forecast panel CSS only; chart expands into the height available beside Product Information, with a 210px minimum when stacked. No data, calculations, writes, permissions, notifications or audit changes.
- Success/Empty/Error/Processing/Recovery: existing forecast behavior retained. Edge: flex sizing accommodates wrapped text and narrow layouts.
- Manual browser checks pending: desktop panel alignment, chart resizing, mobile stacking and long product details.

## Sales Insight Movement Button Removal (2026-10-05)

- Removed View Stock Movement navigation button from Sales insight details; Adjust Stock remains available for adjustment recommendations. No calculations, records, permissions, notifications, audit logs or write paths changed.
- Success/Empty/Error/Processing/Recovery: existing forecast states retained; no new asynchronous operation.
- Edge: recommendation text remains available without the movement shortcut. Browser visual verification remains untested.

## Sales Insight Details Layout (2026-10-05)

- Scope: Sales report insight detail presentation and chart-only helpers. Forecast calculations, records, permissions, notifications, audit entries and server write paths are unchanged.
- Success: four forecast metrics first; highlighted AI Insight Summary beside Recommended Next Step; stock projection beside Product Information. Removed Demand Evolution and Recent Sales History. Purchase CTA hidden to match Inventory; other contextual navigation retained.
- Empty: existing forecast empty state and missing product metadata labels retained.
- Error and Recovery: existing forecast failure/retry handling retained; this layout adds no requests or mutations.
- Processing: existing insight generation loader and duplicate-action guard retained.
- Edge cases: paired panels stack below 700px; metric grid becomes two columns; long values wrap; modal retains scrolling and close behavior.
- Validation: SalesReport ESLint and 6 client report tests passed. Build and relevant server checks recorded in task completion.
- Manual scenarios not tested: browser visual alignment, narrow viewport and large values, 7/14/30-day horizons, empty/error/offline/expired-session generation, and contextual navigation.

## Inventory Insight Purchase Button Removal (2026-10-05)

- Removed purchase-order CTA from inventory insight details; other action types remain. Guidance now refers to Supply & Procurement without promising prefilled fields. Next-step bullets use 14px darker text and 1.7 line height. No changes to purchase creation, records, calculations, permissions or audits. Existing async states retained. Inventory lint/build checked; manual visual and conditional-action checks pending.

## Inventory AI Summary Size Adjustment (2026-10-05)

- Reduced heading/body to 18px/15px, padding to 18px, line height to 1.65 and bullet gaps to 9px; darker contrast retained. Inventory summary modal CSS only; calculations, actions and all async states unchanged. Production build checked; manual browser readability check pending. No server test impact.

## Inventory AI Summary Readability (2026-10-05)

- Inventory insight summary only: heading increased to 20px, body to 16px with 1.8 line height, darker text/markers, 22px padding and spaced bullets. Existing paired/stacked layout and scrollable modal retained. No data, calculations, actions, permissions, notifications or audit changes; all existing async states unchanged. Production build checked; manual desktop/mobile and zoom readability checks pending. Server tests not applicable to CSS-only change.

## Inventory Insight Paired Rows (2026-10-05)

- Layout: after product header, the five stock/cost metrics come first; AI Summary and Recommended Next Step share the second row; Demand vs. Stock Forecast and Product Information share the third. A single summary avoids duplication. Explicit child grid-placement resets prevent legacy modal CSS from creating gaps; paired rows stack below 700px. Data/calculations/actions and success/empty/error/processing/recovery unchanged. Inventory lint passed and production build checked; manual browser layout checks pending. No server impact.

## Inventory Insight Focused Section Order (2026-10-05)

- Supersedes compact modal experiment: restored original detail content, then removed only Demand Risk Trend, Recent Sales History and Stock Movement sections. After product identity, Recommended Next Step and highlighted AI Summary now precede metrics and the product-information/stock-projection pair. DOM reading order matches visual order; scoped flex layout overrides legacy grid placement. Forecast input history, calculations, next-step navigation, permissions and all business writes remain unchanged; Sales insights unaffected.
- Existing generation loading/empty/error/retry and modal close/scroll behavior retained. Support panels stack on narrow screens. Inventory lint and build checked; manual desktop/mobile layout, keyboard and action navigation remain pending. Server tests not applicable to display-only change.

## Compact Insight Global Layout Override Fix (2026-10-05)

- Fixed collision with insight-modal-layout.css global grid placement and important width/background rules. Inventory compact dialog now explicitly uses a vertical flex layout and scoped important width/highlight styles; DOM order keeps identity, AI summary, metrics and action together. Other insight dialogs unchanged. Existing data, actions and all async states retained; no server impact. Production build checked; manual browser verification remains pending.

## Compact Inventory Insight Details (2026-10-05)

- Impact: inventory insight dialog now shows product identity, highlighted AI Insight Summary, four essential cards (on hand with reorder point, forecast demand, suggested reorder, estimated cost), and next action. Removed duplicated product metadata, history/risk/projection charts and movement table from this dialog. Forecast generation/history inputs and existing next-step handoff remain; no writes, permissions, notifications or audits change. Sales insight modal and shared summary component unchanged.
- States: existing generation loading/error/empty/retry remain. Missing product link disables action with catalog guidance; zero quantities remain visible. Supplier/price/incoming-order review guidance retained. Dialog remains scrollable with Escape/close and responsive cards. Manual browser checks pending for desktop/mobile, long values, close behavior, unavailable product and purchase/adjust/review navigation.
- Verification: Inventory lint passed; client build checked. Presentation-only change; server calculations unchanged.

## Sales Summary Replacement Filter Layout (2026-10-05)

- Impact: restored a contained flex filter row for the consolidated summary, independent of the removed tab wrapper. Type, Status and Reset align horizontally; explanatory text occupies a separate full-width line. Small screens stack labeled controls. No filtering logic, calculations, records, permissions, notifications or audits change.
- Existing success/empty/error/loading/recovery paths and keyboard dropdown handling retained. Manual desktop/mobile dropdown and reset checks pending. Sales lint and client build checked; server tests not applicable to CSS-only change.

## Consolidated Sales Summary and Procurement Cards (2026-10-05)

- Impact: Sales Reports tabs replaced by one summary: net sales/completed transactions/average net sale/items/discounts cards, net sales trend, category sales, recent transactions, replacement overview and reasons, cash overview and separate collapsible product highlights. Detailed replacement/cash records remain collapsible with existing review dialogs. Period/custom-range control and CSV export now sit in Summary; global header actions cleared. Legacy tab query parameters no longer hide sections; trend grouping remains. CSV adds core summary figures before transaction rows.
- Data: reused completed-sale performance math, category/product allocations, deduplicated replacement cases and server cash summary. Current cash balance stays labeled separately from period movement. Each section gates its required sources; stale-source warning and retries remain. Replacement polling continues while summary is visible; background refresh preserves loaded content. No business records, permissions, inventory/cash writes, notifications or audits changed.
- States: successful reads show cards and charts; empty trends/categories and record tables offer period/workflow guidance. Initial loading uses skeletons; unavailable sections show recovery controls instead of fabricated zero totals; CSV disables when Sales is unavailable/stale. Custom-date validation and detail dialogs retained. Cards stack, tables scroll and long metrics remain readable. Manual browser checks pending for responsive appearance, custom date apply/cancel, partial/offline/session failures, stale polling, export, chart tooltips and record dialogs.
- Inventory follow-up: procurement metrics now use four separate bordered cards with responsive two/one-column layout; data and states unchanged.
- Verification: 11 client performance/replacement/report-source tests and 18 server report-range/route-permission tests passed. Inventory/Sales lint and production build checked; existing SweetAlert mixed-import and bundle-size warnings remain.

## Restore Inventory Summary Period Selector (2026-10-05)

- Correction: restored period selection beside Export summary inside Inventory Summary only. Page header remains without filter/export actions; Sales Reports untouched. Preset/custom dates again scope the existing report request and CSV period label. Current inventory snapshots retain existing semantics; no records, permissions, notifications, audits or write paths change.
- States: custom inputs persist in parent state; invalid/incomplete date ranges disable Apply. Controls remain available during loading and initial error for recovery; shared error/retry and empty states retained. Empty activity guidance again offers another period. Manual browser checks pending for custom dates, period switches, error/retry, export and mobile wrapping.
- Verification: Inventory ESLint passed; production build checked. Existing report range tests cover the reused server endpoint; no server changes.

## Inventory-Only Period Filter Removal (2026-10-05)

- Impact: removed Inventory Reports period/custom-date controls and fixed its query and summary CSV scope to All Time. Sales Reports and shared period selector are untouched. Empty-state guidance now describes recorded activity instead of suggesting an unavailable date filter. Records, server calculations, permissions, notifications and audits remain unchanged.
- Success/empty/error/processing/recovery: report content, shared empty states, loading and retry retained. Manual browser review remains pending. Inventory lint and client build checked; server behavior unchanged and existing all-time report tests cover the selected scope.

## Inventory Summary Controls and Highlight Panels (2026-10-05)

- Impact: Most stock out and Highest inventory value now have separate bordered panels. Removed AT A GLANCE text. Existing report period selector and custom date controls moved immediately left of Export summary; page-header forecast export icon removed. Summary CSV remains. Report queries, calculations, records, permissions, notifications and audit/write paths unchanged.
- States/recovery: date controls remain available during loading or initial failure; custom dates and applied dates stay in parent state. Existing loading, empty, error/retry and loaded states retained. Controls wrap on narrow screens; highlights retain aligned grid tracks. Manual browser checks pending for panel separation, selector dropdown, custom-date apply, retry, export and narrow layouts.
- Verification: Inventory lint and production build checked; server tests not applicable to this presentation-only change.

## Inventory Highlights Alignment and Health Tooltip (2026-10-05)

- Impact: Product Highlights columns share heading/description/list grid tracks; list rows share minimum height and button padding is removed. Inventory Health now reuses useOutsidePieTooltip, matching Replacement & Exchange Reasons: viewport-constrained external tooltip, unobscured center total, status label and formatted count. Zero-value slices are omitted while the text legend retains all statuses. No records, calculations, permissions, notifications, audits or server writes change.
- States: loaded/empty health ring and legend retained; existing processing/error/retry unaffected. Tooltip uses the shared portal to escape panel clipping. Manual browser checks pending for hover near viewport edges, single/zero-status data, narrow screens and long product names. Relevant Inventory lint/build run for this change; server tests not applicable to presentation-only changes.

## Inventory Chart Spacing and Movement Trend (2026-10-05)

- Impact: category/health chart heights and bottom padding reduced; panel minimum height explicitly cleared. Movement trend restores smooth green/orange/blue lines, circular legend, and peak daily volume (maximum daily sum of in, out and absolute adjustments). Only dates with recorded activity are plotted; period totals remain below the chart. Report records, permissions, mutations, notifications and audits are unchanged.
- States: existing loading/error/retry retained; no activity uses shared empty state; single activity date shows dots. Health counts and category data remain unchanged. Manual visual checks for desktop/mobile, sparse dates, long labels, empty charts and tooltips remain pending.
- Verification: Inventory ESLint passed. Client build checked in this task; server tests not rerun for presentation-only changes.

## Inventory Summary Card Fit and Final Order (2026-10-05)

- Impact: presentation order is overview cards, category/health charts, stock movement, attention products, procurement, product highlights. Cards now use independent styles instead of report panel styles, aligned header space, compact spacing and container-relative value sizes. Currency stays on one line, with local horizontal overflow for extreme values rather than broken digits. No calculations, records, permissions, notifications, audit entries or downstream writes change.
- Success/empty/error/processing/recovery: existing report states, retry, export and review actions retained. Responsive card grids and empty chart/table messages remain. Manual desktop/mobile visual checks, long amounts and browser zoom remain pending.
- Verification: Inventory ESLint, client production build and diff whitespace check passed. Existing SweetAlert mixed-import and bundle-size warnings remain. Server tests not rerun for this presentation-only follow-up.

## Inventory Summary Priority and Reference Layout (2026-10-05)

- Impact: summary presentation now follows overview cards, attention products, category/health charts, procurement, movement and collapsed highlights. Five cards include units in stock from existing category quantity totals. Category bars use current quantities sorted descending; health doughnut uses existing product status counts with a text legend. Records, permissions, notifications, audit entries, server calculations, review actions and write paths are unchanged.
- Success/empty/processing/error/recovery: existing loaded report, product/period empty states, skeleton, cached-data error feedback and retry retained. Empty health uses a neutral ring and zero total; categories direct users to Product Catalog when empty.
- Edge cases: categories scroll horizontally, status counts and percentages remain readable outside the chart, cards and panels stack on narrow screens, and attention products retain out-of-stock-first sorting. Manual browser checks remain pending for reference fidelity, responsive layouts, tooltips, keyboard scrolling, empty data and existing report retry paths.
- Verification: Inventory ESLint passed. Server behavior unchanged; the preceding 11 report tests cover reused quantity and period sources. Production build result recorded in the task response.

## Inventory Summary Consolidation (2026-10-05)

- Impact/success: Inventory Reports now opens one summary instead of five tabs. Current stock/value cards, stock health, category value, attention products, period movements and procurement reuse existing report data. Product highlights are collapsed; product/PO review dialogs and Smart Insights remain. Summary CSV replaces tab exports. Legacy tab query parameters no longer select separate views. Records, server calculations, permissions, notifications, audits and inventory/cash write paths are unchanged.
- Empty: shared states distinguish no active products, healthy stock, no period movements, no stock value and no outstanding orders. Messages direct users to Product Catalog or another period. Processing: report skeleton and forecast controls retained; loaded zero counts represent returned data.
- Error/recovery: safe report errors and retry retained, including stale-data feedback for cached content. Missing procurement is labeled unavailable. Existing offline/session/permission handling remains.
- Edge cases: large values wrap, tables scroll, grids stack on narrow screens, attention rows expand five at a time, and remaining categories aggregate. Current snapshots and period activity are labeled separately. PO metrics use orders created in the selected period and current delivery status. Quantity fallback preserves explicit zero stock.
- Verification: Inventory directory ESLint, client production build and all 11 server reportInitialRanges tests passed. Existing SweetAlert mixed-import and large-chunk build warnings remain. Manual browser checks pending: desktop/mobile layout, keyboard interaction, review dialogs, CSV download, period changes, empty/partial responses, offline/session errors and retry.

## Replacement Reasons Doughnut Chart (2026-10-02)

- Impact/success: Sales Report reasons now use a doughnut, matching text legend, counts and tooltips. Existing case-type grouping, filtering and per-case reason deduplication remain; multi-reason cases contribute to multiple slices. Read-only display: records, inventory/cash, exports, permissions, notifications, audits and downstream writes are unchanged.
- Empty: shared SystemState directs users to change the period/reset filters without claiming the source has no records. Processing: existing report skeleton retained. Error/recovery: existing incomplete/unavailable-source states and retry retained; no new requests or mutations.
- Edge cases: long labels wrap, counts are formatted, text legend exposes values, and layout stacks below 640px. Existing offline/session/permission handling retained. Manual browser checks for narrow layouts, tooltips, single/many reasons, empty filters, offline/session errors and retry remain pending.
- Verification: client lint/build passed with existing SweetAlert mixed-import and bundle-size warnings; 6 client replacement/report-source tests and 22 server replacement-workflow/report-range tests passed. Diff whitespace check passed.

## Compact Inventory And Sales Reports (2026-09-25)

- Impact: shared report-only stylesheet reduces KPI/panel padding, typography, row spacing and chart heights across Inventory Summary, Stock Status, Stock Movement, Procurement, Inventory Value and Sales report tabs. Consistent gaps and responsive grids align sections. Summary category/health panels use a 3:2 desktop split; health ring now shows total with adjacent count/percentage bars using existing aggregates. KPI feature cards use neutral surfaces with colored icons.
- Existing data queries, filters, exports, report calculations, permissions, records, notifications and audits retained. Success/empty/error/retry/processing/recovery paths preserved; long values wrap, tables retain their horizontal scroll wrappers and small screens stack charts. Manual visual checks remain for each tab, desktop/mobile, long values, charts/tooltips, empty/failed responses and exports. No server tests required for presentation-only changes.

## Receiving Report Modal Size (2026-09-25)

- Summary spacing follow-up: PO number, supplier, received date and receiver values now align left beside a fixed-width label instead of opposite edges. Mobile stacks each label/value pair; long values can wrap. CSS only, existing states/data/print workflow retained. Manual desktop/mobile visual check pending.
- Verification: client lint/build passed with existing SweetAlert mixed-import and bundle-size warnings.
- Receiving Report now allows 1000px width with 16px viewport margins and viewport-constrained height, overriding the inherited 560px maximum. Existing internal scrolling and print action retained. Presentation only: success/empty/error/processing/recovery, receiving records, stock, payments, permissions, notifications and audits unchanged. Manual desktop/mobile, long-list and print checks pending; server tests not applicable.

## Product Catalog Pagination Frame (2026-09-25)

- Shared module follow-up: normalized the shared st-pagination footer in index.css so module-level global CSS cannot restore floating margins, outer borders or shadows. Applies to Product Catalog, Inventory Status, Stock Management, Suppliers/PO/Receiving, Transactions, Item Replacements, User Management, Settings Activity and Archive. Inventory Status now encloses desktop/mobile results and footer in one frame; other audited modules already contain their footer. Inventory/Sales report See More footers and notification/replacement numbered pagination already sit inside their result panels and retain their styling. Controls wrap on constrained widths; existing counts, expansion, filtering, empty/loading/error/retry and permissions remain unchanged. No business records, calculations, reports, notifications or audit writes change. Manual browser checks remain for each module at desktop/mobile, filtered/empty results, See More/Show All and dropdown overflow; server tests not applicable to this presentation-only change.
- Verification: client lint/build passed with existing SweetAlert mixed-import and bundle-size warnings.
- Impact: product results and See More/Show All footer now share one bordered container. Removed the separate desktop table outline inside it; footer sizing includes padding and has matching bottom corners. Row actions/dropdowns retain overflow visibility. No changes to filtering, visible counts, pagination actions, records, calculations, permissions, reports, notifications or audits.
- Success/empty/error/processing/recovery: existing product/query states and handlers retained. Empty results still omit pagination; background refresh/error feedback remains outside the results panel. Manual checks pending for desktop/mobile, row dropdowns and See More/Show All after filtering. Server tests not applicable to this presentation-only change.

## Sign Out Resting Appearance (2026-09-25)

- Verification: client lint/build passed with existing SweetAlert mixed-import and bundle-size warnings. No server tests required for this CSS-only change.
- Shared account menu: removed the persistent pink Sign Out background; it now inherits the neutral white action background and highlights on hover/keyboard focus. Red text/icon retained. Sign-out confirmation, processing/duplicate-action guard, success redirect, expired-session handling and retryable errors remain unchanged; empty state not applicable. No permissions, records or audit behavior changes. Manual browser hover/focus and disabled-state checks pending.

## Dashboard Panel Repositioning (2026-09-25)

- Balanced layout follow-up: lower panels now share a flat two-column grid: Operational Status beside Inventory Health, then Top Products beside Recent Activity. Activity has internal scrolling for long histories. Sales chart grows into the available card height while summary labels align at the top. Desktop 50/25/25 first-row proportions and 2x2 operations groups retained; lower panels stack on narrow screens. Existing success, loading, empty, error/retry, permissions and recovery behavior retained; no data/calculation/write changes. Browser visual checks at desktop/mobile, chart resizing, long activity and restricted roles remain pending.
- Operational Status follow-up: fixed two-column grid on desktop/tablet keeps the four groups in a 2x2 arrangement at normal zoom instead of relying on the previous 230px auto-fit threshold. Mobile (720px and below) uses one column; a single permitted group fills the row. Count/label spacing reduced with wrapping retained for long labels/large values. Data, navigation, permissions and all async states remain unchanged. Manual checks pending at 100% zoom, narrow desktop widths and mobile.
- Verification: client lint/build passed with existing SweetAlert mixed-import and bundle-size warnings. No server tests rerun for this presentation-only change.
- Impact: desktop first row now uses Sales Overview / Needs Attention / Quick Actions in a 2:1:1 ratio (50/25/25 of available space after gaps). Inventory Health moves to their previous location above Top Products. Smaller screens stack panels; permission-hidden panels redistribute available space.
- Success/empty/error/processing/recovery: original chart data, query/loading/error/retry and empty states, action routes and permission checks retained. No records, calculations, reports, notifications or audit writes changed. Manual checks pending for desktop/mobile widths, long action labels, charts/tooltips and restricted-role layouts.

## Fullscreen Create Purchase Order (2026-09-25)

- Background scroll follow-up: the page scroll lock now covers Create PO, receiving, supplier/PO details, receiving reports and supplier add/edit. Both document and body overflow are locked while any modal is open, with previous inline settings restored on close/unmount. Create PO content retains internal scrolling and contains overscroll. Success/empty/error/processing/recovery and all business writes remain unchanged. Manual checks pending: wheel/touch scrolling at modal boundaries, both PO steps, close restoring page scrolling, route unmount and nested confirmation dialogs.
- Impact: Create PO now fills the viewport like Item Replacements, with a scrollable form and separate action footer. Mobile header places Close beside the title and progress below; review actions wrap to fit narrow screens. Supplier/PO details and receiving dialogs retain their dimensions. Dialog labeling and busy semantics added.
- Success/empty/error/processing/recovery: existing submission confirmation, success feedback, supplier/product empty states, validation, error handling, draft retention and saving/close guards retained. No changes to numbers, calculations, records, payment/cash, stock, receiving, reports, permissions, notifications or audit writes.
- Verification: client lint/build and diff whitespace check passed; existing SweetAlert mixed-import and bundle-size warnings remain. Browser checks of both steps, mobile/desktop bounds, long lists, dropdowns, confirmation layering and saving/error recovery remain pending. No server tests rerun for this presentation-only change.

## Short Purchase Order Numbers (2026-09-25)

- Impact: new purchase orders use PO-YYYY-NNNN (1000-9999) instead of UUID suffixes. Allocation checks all existing/archived orders across owners to respect the global unique index. Concurrent collisions still retry the whole creation transaction; annual capacity exhaustion returns a 409 with no new order. Existing identifiers are preserved, including historical receiving/payment/audit references.
- Write path: server allocation -> transactional PO, optional full supplier payment/cash and audit -> notification. Receiving, stock movements, supplier payments, cash reports, search and notifications consume the stored number; IDs, calculations, permissions and report totals are unchanged.
- Success: new PO and downstream references share the short number. Empty/processing: existing UI states retained. Error/recovery: allocation/database failures retain the create form; existing request-key replay and transaction rollback remain. Edge cases: occupied numbers, wraparound, global/archived uniqueness and exhausted four-digit space covered by unit tests. Live browser/offline/session scenarios and simultaneous PO-number collision retry remain manual checks.
- Verification: 7 number/notification unit tests and all 40 functional integration tests passed against a disposable local replica-set database, including PO replay, receiving/payment, stock/cash/audit rollback and short-format assertion. Client lint/build passed with existing SweetAlert mixed-import and bundle-size warnings. No historical data migration performed.

## Notification Bell Panel Fit (2026-09-25)

- Timestamp clipping follow-up: notification articles now include padding in their 100% width using border-box; the timestamp column sizes to its content instead of 48px, and the list reserves a scrollbar gutter. This addresses clipped AM/PM, Yesterday and older date labels. Presentation only: success, empty, error/retry, processing and recovery behavior retained; no records, calculations, reports, permissions, audit entries or server writes change. Client lint/build passed (existing SweetAlert mixed-import and bundle-size warnings). Browser checks for timestamps with long text, scrolling, desktop/mobile and zoom remain pending; server tests not applicable to this CSS-only correction.

- Impact: notification bell dropdown presentation only. The panel now anchors within the viewport from the bell edge, uses border-box sizing, keeps the trigger from shrinking in header grids, and has narrower mobile fallbacks so the list, actions and timestamps do not get clipped on constrained widths. Notification polling, unread counts, mark-read behavior, records, permissions, audit entries and server notification writes are unchanged.
- Success/empty/error/processing/recovery: existing `NotificationBell` and shared `SystemState` states are retained. Loaded notifications remain visible during background refresh errors, retry stays available, loading/empty states are unchanged, and mobile layout preserves actions without duplicate clicks or placeholder data. Client lint/build passed with existing SweetAlert mixed-import and chunk-size warnings; manual checks pending for dashboard/module headers at desktop, tablet, 390px and very narrow widths.

## Fullscreen Replacement Workflow (2026-09-24)

- Validation alert follow-up: missing required replacement details, item selection and invalid proof files now use a dismissible SweetAlert above the fullscreen workflow instead of inserting a layout-consuming banner. The draft/step and validation guards remain unchanged. Network/server failures keep their existing inline retry actions; empty/loading/policy states remain. No API, records, stock, money, permissions or audits changed. Client lint/build passed with existing warnings; mocked desktop/mobile checks passed for missing-item and missing-reason alerts, OK dismissal and absence of inline validation banners. Live submission and proof-file alerts remain manual checks; no server tests rerun for this UI change.
- Reminder cleanup: removed repeated heading/description panels in steps 2-5, always-visible instructional/reminder banners, sidebar guidance and the redundant different-product/Next hint. The stepper and footer Next remain, including the existing validation before advancing. Actual empty, processing, validation/error/retry states, quantity limits, policy status and financial details remain. Presentation only; no records, calculations, permissions or API writes changed. Client lint/build passed with existing warnings; mocked desktop/mobile browser checks confirm no default banners, an error on Next without an item, and successful navigation to details after selection. Live submission and later-step manual review remain untested; no server changes/tests for this cleanup.
- Transaction search follow-up: typing, deleting and clearing the search text automatically queries after 250ms and resets pagination. Existing server substring search supports single-character input. Enter, date/quick filters, pagination and Clear Filters cancel pending debounce work; stale responses cannot overwrite newer results or loading/error state. Unmount clears timers and invalidates in-flight results. Existing loading, empty, safe error/retry, eligibility and permission handling retained. Read-only change; no stock, financial, replacement, audit or notification writes change. Client lint/build passed with existing warnings; mocked desktop/mobile browser checks passed for one/two-character queries, narrower matches, deleting and clearing without Enter, and page reset. No server changes or server tests rerun; live network race/error recovery remains untested.
- Impact: New Replacement presentation across its five steps only. Full-viewport dialog, compact title/stepper/filter header and larger transaction/detail workspace. Existing details-only dialog sizing stays unchanged. Mobile keeps transaction selection before details, with scrollable transaction rows and accessible footer controls. Redundant subtitles are hidden; eligibility period remains visible. No replacement eligibility, product quantities, money, records, reports, permissions, notifications or audits changed.
- Success/empty/error/processing/recovery: existing workflow components and handlers retained, including eligibility guards, retries, selected transaction, busy controls and submit behavior. Client lint/build passed with existing bundle warnings. Mocked Playwright checks passed at 1440x900 and 390x844 for full-viewport bounds, transaction section visibility, footer access and dismissal; screenshots inspected. Live replacement submission and later-step visual checks remain untested; server tests not rerun for CSS-only changes.

## Product Wizard Supplier Modal And Validation (2026-09-24)

- Saved category source follow-up: Procurement workspace now loads the same saved ProductCategory records as Add Product and merges them into Add/Edit Supplier supplied-category options, even before any supplier uses them. Case-insensitive deduplication avoids duplicate built-in choices. Catalog categories are available for selection without the supplier-only category deletion action. Existing partial-load error/retry retains prior successful data and reports unavailable product categories. No category/supplier is assigned automatically by this read; supplier saves retain the existing API, permissions, audits and validation. Client lint/build and mocked browser checks passed at 1440px/390px, including a catalog-only category in both creation entry points and its saved supplier payload. No server code changed or server tests rerun for this read-source update. Live edit-modal and failed-category-read recovery remain manual checks.
- Follow-up: the original Add New Supplier form is now a shared view used by Procurement and the product wizard, preserving its company/contact fields, supplied-category picker, Select All/Other controls, notes and styling. The wizard preselects the current product category. Supplier selection matches active suppliers' categories case-insensitively with trimmed names; changing product category removes incompatible draft links. A newly created supplier is linked only when its selected categories match. Supplier selection is optional: Next and product save allow an empty supplier list. Existing API permissions, owner scope, supplier records/audits and product write behavior remain unchanged. No inventory, financial, report or notification calculation changes.
- Follow-up states: no eligible suppliers differs from no search results; shared modal errors retain entries and processing locks remain; category changes preserve other product fields. Browser checks passed at desktop/mobile sizes for filtering, optional supplier step, stale selections after category change, and shared Procurement form submission including its existing confirmation. Seven supplier/product route tests passed, including an empty supplier list. Final client lint/build passed with existing warnings; centered modal bounds checked at 1440px/390px and screenshots inspected. Live database writes and permission/session recovery remain manual checks.
- Impact: removed Add Supplier from the selection dropdown; the unassigned-supplier action opens a focused dialog over the product wizard. Existing supplier API creates the Supplier and audit/activity records with supplyProcurement permission and owner scope; successful creation updates local options and links supplier ID/contact/cost to the product draft. Product, stock and reports change only on the existing product save path. Supplier creation itself changes no stock or cash.
- Product validation: create/update image schema accepts the advertised 5MB image including base64 expansion. Product payload excludes UI/database-only variant and supplier IDs and normalizes blank supplier costs before strict validation. Existing product stock, notification, audit and SKU checks remain unchanged.
- Success/empty: new supplier is named in confirmation and selected without closing/resetting the product wizard. Empty dropdown distinguishes no active suppliers from no matches; the existing unassigned action opens the dialog.
- Processing: shared useAsyncAction and ProcessingButton prevent duplicate supplier submissions; inputs/close/cancel are disabled while saving. Native modal dialog traps focus, makes the product wizard inert and supports Escape when idle.
- Error/recovery: required supplier fields follow existing API limits; safe inline errors preserve entered supplier/product details after validation, network, session or permission failure. Cancel returns to the same wizard step. Product API field errors now appear inside the wizard. Existing server supplier email/phone uniqueness protects duplicate creation; partial responses are not linked as a successful supplier.
- Verification: full client lint/build passed (existing bundle-size/SweetAlert import warnings); 12 focused category/product-image/supplier-route tests passed. Mocked Playwright checks passed at 1440px and 390px for supplier creation/cancel/error/retry, dropdown action removal, draft retention, linked supplier payload, and inline product validation error followed by successful retry. Screenshots inspected at both sizes with no dialog overflow. Live authenticated database writes and offline/session recovery remain manual checks.

## Category Image Upload And Removal (2026-09-24)

- Button styling follow-up: Remove Image fits its icon/text and aligns left instead of stretching across the form. Hover uses a light-red fill with red text/border; keyboard focus stays visible. Presentation only; existing success, empty, error, processing, recovery, permissions, records and audit behavior are unchanged. Client lint/build passed with existing bundle warnings; no server changes or server test rerun. Live-browser visual verification remains pending.
- Impact/write path: Product Catalog category form -> existing permission-protected POST/PUT category routes -> ProductCategory -> existing audit/activity hooks -> category selection and preview. API image size now matches the form's 5MB upload limit, including base64 expansion. Empty images persist as empty; response placeholders remain compatible. No stock, money, reports, product records, or notification changes.
- Success/empty: existing named category confirmation retained; Remove Image clears the preview and file input, restores the upload prompt, and permits same-file reselection. Both server/base64 and client/UTF-8 defaults appear as no custom image when editing.
- Processing: shared async-action guard and ProcessingButton cover confirmation/save; form controls and dismissal are disabled during save. Image reading shows progress and blocks save; removal aborts a pending read.
- Error/recovery: failed reads preserve the previous image and allow reselection; API errors use the shared safe validation/network/session messages and retain form values for correction/retry. Existing category name no longer counts as its own duplicate during editing. Server uniqueness and permission checks remain.
- Verification: all 6 focused route/controller regression tests passed using mocked persistence, covering no-image creation, exact 5MB upload, oversized rejection, image removal writes, business scope, and denied permissions. Full client lint and production build passed; existing SweetAlert mixed-import and bundle-size warnings remain. Live database/browser checks, delayed file-read interactions, offline/session recovery, and narrow modal layouts remain manual checks.

## Gemini Abort Recovery (2026-09-24)

- Verification results: focused insight tests 18 passed; full server suite 206 passed, 65 opt-in skipped (15-second test timeout); server syntax and diff checks passed. No client files changed for this fix, so client lint/build were not rerun.
- Impact: shared Inventory/Sales insight request policy only. No stock/cash records, permissions, audits or forecast calculations changed. Primary gets up to 60 seconds instead of 40; timeout/model fallback uses the remaining shared budget. Vercel total stays capped at 120 seconds. Only configured Gemini 3.5 Flash/Lite models receive minimal thinking for existing computed-data narratives.
- Success/empty: successful AI narratives and all local product rows retained. Processing: existing loader/generation gate and bounded requests. Error/recovery: abort logs identify timeout with elapsed/request budget rather than undefined status; retries and clearly labeled local fallback remain. Logs omit provider message/prompt contents.
- Edge verification: mocked tests cover slow 50-second success, shared deadline, abort without HTTP status, custom/missing models, missing key/denied credentials and 120-product preservation. Live provider availability/latency and deployment are not verified; this change cannot guarantee Gemini responds.

## PO Full Cash Payment Integration (2026-09-24)

- Impact: existing Create PO review adds Payment Arrangement; existing Receiving/Receive Remaining adds optional full-payment checkbox; PO Details retains Record Payment. No new module or fulfillment statuses. Transactions projects PO commitments separately from actual supplier payments, linked to exact PO details including archived read-only records. Existing cash summary/chart/ledger/reconciliation includes SupplierPayment directly, never as a new CashAdjustment or sales revenue.
- Write path: Pay Now creates PO + SupplierPayment + payment metadata + audits atomically. Receiving optionally adds the same payment service to its existing Product/StockMovement/Receiving/PO/audit transaction. Later payment does not touch stock. Notifications remain post-commit. Payment requires business scope and Payments & Cash permission, current opening, sufficient cash and unreconciled drawer. Unique full-payment-per-PO index and request keys guard duplicate charges; opening revision serializes payment/reconciliation.
- Success: full cash payment marks Paid independently of fulfillment and names its PO in payment history/ledger. Unpaid creation and unchecked receiving do not move cash. Empty: no payment history is distinct from historical paid records without payment history. Existing report/list empty states remain.
- Error: validation, permission, cash and transaction failures roll back required writes; no partial-write fallback. Processing: existing loaders and submit locks remain; PO Details uses shared useAsyncAction/ProcessingButton. Recovery: stable request keys and preserved input support uncertain-outcome retry; standalone payment key survives same-tab reload. Existing errorMessages/SystemState recovery remains.
- Edge: full-only amounts, concurrent delivery, already-paid receiving, archived/cancelled guards, historical partial balance review, missing supplier IDs, long records and constrained layouts. Mobile Create PO product/summary stacking and header wrapping prevent control obstruction without changing steps. Archived links do not expose receiving/payment actions.
- Historical inspection (read-only): 16 application POs, zero positive amountPaid, zero partial balances, zero SupplierPayment records. No application-data migration or fabricated historical cash movements. Missing fields derive safe payment status. Legacy payment-linked adjustments are deduplicated from payment Cash Out and excluded from manual adjustment history.
- Verification: 40 real local replica-set integration tests passed in a uniquely named disposable database. Full server rerun: 203 passed, 65 opt-in skipped, using 15-second timeout; first run had one unrelated insight-generation 5-second timeout. Client lint/build passed with existing bundle-size/SweetAlert import warnings. Mocked-API browser checks at 1440px/390px cover payment retry/reload, controls, Transactions/Cash Ledger links and report recovery.
- Release checks pending: live-account end-to-end acceptance, real offline/session-expiry recovery, external notification delivery, deployment index verification and high-volume load testing. Browser mocks do not establish production integration clearance.

## Procurement and Transactions mobile layout (2026-09-17)

- Impact: scoped mobile CSS for procurement header, tabs and Transactions table heading. Title occupies its own row; export, primary action, notifications and profile have separate grid cells. Tabs wrap with readable full labels; transaction heading/count align left and controls occupy the next row.
- Success/empty/error/processing/recovery: existing shared states, data, disabled/loading actions, form preservation and retry behavior retained. No mutations, stock/cash calculations, permissions, notifications, audit, records or reports changed.
- Manual checks pending: 320/375/540/767px widths, zoom, each procurement tab, permission-hidden actions, notification/profile menus, Transactions empty/filtered/loading/error states, keyboard navigation and desktop regression.
- Automated verification: client lint/build and all 21 server suites (142 tests) passed. Existing SweetAlert mixed-import and bundle-size build warnings remain.

## Inventory Health tooltip layering (2026-09-17)

- Follow-up: removed the reserved top lane. Tooltip follows pointer movement beside the hovered side of the ring with an 8px gap; near viewport edges it uses the nearest vertical side. Fixed tooltip dimensions keep its positioning predictable, and movement animation is disabled. Manual hover across each slice, narrow-screen/zoom and viewport-edge checks pending; data and async state behavior unchanged.

- Impact: inventory chart presentation only. Tooltip sits above the donut's center total; title and count use explicit line spacing and a grid gap. Counts, calculations, permissions, records, reports, notifications and audit behavior remain unchanged.
- Success/empty/error/processing/recovery: existing dashboard and inventory states retained; tooltip still renders only with active chart payload. No asynchronous behavior added.
- Manual checks pending: hover each nonzero stock segment, move pointer away, check large counts and mobile/zoom layouts; confirm center text cannot paint over the tooltip.
- Automated verification: client lint/build and all 21 server suites (142 tests) passed; existing SweetAlert mixed-import and bundle-size build warnings remain.

## Recent Activity below products and quick actions (2026-09-17)

- Impact: dashboard layout only. Recent Activity now spans the right-side area below Top Products by Quantity and Quick Actions; Operational Status remains on the left. Cards use content height instead of stretching to the tallest column. Activity entries use a vertical list with separators.
- Success/empty/error/processing/recovery: existing live activity records, module/time metadata, View System Activity permission check, empty/error states, retry handler and dashboard loading behavior retained. No changes to API calls, calculations, records, reports, notifications or audit writes.
- Edge cases: right-side cards wrap based on available width; the full layout stacks on narrow screens. Missing permission-filtered cards leave remaining cards usable; activity headers wrap and long activity titles retain wrapping.
- Manual checks pending: desktop/tablet/mobile, zoom, sidebar collapse, restricted permissions, activity empty/error/retry and navigation to System Activity.
- Automated verification: client lint/build and all 21 server suites (142 tests) passed. Existing SweetAlert mixed-import and bundle-size build warnings remain.

## Operational Status responsive panels (2026-09-17)

- Impact: dashboard Operational Status CSS only. Purchase-order, receiving, replacement and inventory counts, source loading, permissions, routes, records, calculations, reports, notifications and audit behavior are unchanged.
- Success/empty/error/processing/recovery: retains existing dashboard data and shared state handling; this presentation change adds no asynchronous operation.
- Edge cases: panels adapt to their available width with a 230px preferred minimum, then stack in narrower cards; consistent padding, separated panels, flexible count columns, wrapping labels and non-shrinking link arrows prevent the four-column crowding. Keyboard focus is visible and permission-filtered groups fill available space.
- Manual verification pending: authenticated dashboard at desktop/tablet/mobile and 200% zoom, expanded/collapsed sidebar, large counts, restricted group visibility, loading/error/retry and keyboard navigation.
- Automated verification: client lint and production build passed; all 21 server suites / 142 tests passed. Build retains existing SweetAlert mixed-import and bundle-size warnings.

## Login and forgot-password expiry text (2026-09-17)

- Impact: removed the remaining "This code will expire in" text from forgot-password verification. Login already omits this text. Code expiry state, server validation, resend cooldowns, emails, permissions, records, notifications and audit behavior are unchanged; no inventory/financial workflow is affected.
- Success/empty/processing: existing verification/reset confirmation, blank-code validation and busy/disabled controls retained.
- Error/edge/recovery: expired codes remain blocked with an actionable request-new-code message; resend controls and input preservation remain unchanged. Offline/session and duplicate-request handling retain existing behavior.
- Manual verification pending: login and forgot-password at desktop/mobile widths, expiry while open, resend, offline retry and successful verification/reset.
- Automated verification: client ESLint and production build passed; 3 authentication/password-reset server suites (28 tests) passed. Existing SweetAlert mixed-import and bundle-size build warnings remain.

## POS receipt modal auto-close after print (2026-09-12)

- Impact: after the POS receipt print dialog opens and the browser returns from the print flow, the Payment Successful modal now closes automatically. Receipt preparation failures still keep the modal open so the cashier can retry.
- Success/error/recovery: successful online and pending offline receipts keep the same printable content and print-frame flow; failed print preparation reports a retryable error and preserves the receipt modal.
- No mutation changes: sales, offline save/sync, stock, cash, reports, notifications and audit records are unchanged; this is display-flow only after receipt creation.
- Verification: client lint/build and server tests rerun. Manual browser checks remain pending for print complete, print cancel, blocked print dialog, fullscreen restore and thermal-printer output.

## Shared animated module loading state (2026-09-17)

- Initial module fetches now use one shared animated FinStock loading state instead of blank-looking skeleton rows. The design uses a continuously rotating blue/gold emblem, staggered moving dots, the FinStock wordmark, and the existing brand palette.
- The full-module loader is centered directly in the available content region without its own border, card surface, or rounded container. Its emblem, wordmark, dots, and copy use a reduced scale on desktop and constrained layouts; compact embedded loading remains smaller still.
- Shared success, empty, error, restricted, and processing states follow the same borderless presentation. Their icon, message, recovery actions, and compact/table variants are centered inside the surrounding module area instead of creating a second nested card.
- Table-row and inline empty states now explicitly neutralize feature-level row backgrounds, borders, shadows, and left alignment. The surrounding table or module remains the only container, including filtered-empty states with recovery actions such as Clear filters.
- Visible loading copy remains contextual to each destination (for example dashboard, products, inventory status, purchase orders, transactions, reports, settings, and cash records). Legacy labels beginning with “Loading” are presented as “Preparing” plus the relevant module name rather than a generic “Loading...” message.
- Compact embedded fetches use a smaller loader, while button-level processing continues to use the existing inline spinner so users retain the surrounding form or record context. All variants expose `role="status"`, polite live announcements, and `aria-busy`; reduced-motion preferences slow the animations.
- Success, empty, error, permissions, retry/recovery, records, calculations, notifications, audit entries, and all server mutation paths are unchanged. Manual checks remain pending for each module’s first load, slow/offline recovery, compact settings panels, mobile/tablet/desktop, and 200% zoom.

## Payments and cash table width consistency (2026-09-17)

- Cash ledger, Completed Cash Sales, and Cash Adjustments tables now fill their available card width on wide screens instead of shrinking to their column content. Empty states therefore span the full table card without a blank strip on the right.
- Existing minimum table widths and horizontal scroll containers remain in place for tablet, mobile, constrained layouts, and large financial values. Populated rows, pagination, export, filters, empty-state actions, and financial calculations are unchanged.
- This is presentation-only: no cash balance, opening cash, sale, adjustment, reconciliation, report, permission, notification, or audit mutation path changed.
- Automated verification: client lint, production build, and diff whitespace checks run for this change. Manual checks remain pending for all three tabs with empty/populated data, horizontal scroll, narrow layouts, and 200% zoom.

## POS receipt device reference visibility (2026-09-11)

- Impact: POS receipt now shows the device `clientRequestId` only while a cash sale is still saved locally with `pendingSync: true`. Online completed sales and already-synced offline receipts show the normal official receipt reference without the device recovery ID.
- Success/error/recovery: completed online sales keep their receipt, payment summary and print flow. Pending offline sales still expose the device reference on-screen so staff can recover or review the local sale before server confirmation.
- No mutation changes: sale creation, offline save, sync, stock reservation, cash, reports, notifications and audit paths continue unchanged; this is display-only.
- Verification: client lint/build and server tests rerun. Manual checks remain pending for online sale receipt, pending offline receipt, synced offline receipt, print preview and physical printer output.

## Shared owner action menu overflow (2026-09-11)

- Impact: applied the same fixed portal action-menu behavior to User Management staff rows, Supply & Procurement supplier rows, and Supply & Procurement purchase-order rows. Quick Actions now anchors to the clicked ellipsis, can extend past scrollable table containers, and no longer creates an internal table scrollbar.
- Success/empty/error/processing: user edit/status/archive, supplier view/edit/status/archive, and purchase-order view/receive/cancel/archive actions keep their existing confirmation, guarded mutation and recovery paths. Empty/loading/error table states are unchanged.
- Edge cases/recovery: menus use their actual rendered height for placement, open above the clicked trigger when needed, stay within the viewport, and reposition during table/page scroll instead of disappearing immediately.
- Verification: client lint/build and server tests rerun. Manual browser checks remain pending for User Management lower rows, supplier lower rows, PO lower rows, narrow viewport, 200% zoom, outside-click close, and scrolling while a menu is open.

# FinStock state and recovery QA matrix

This is a living feature inventory. Update the affected rows in every change.

## Product catalog action menu overflow (2026-09-11)

- Impact: product row/card action menus now render as a fixed portal overlay outside the scrollable table/card containers, so opening Quick Actions no longer increases the table height or creates an extra internal scrollbar. The menu still closes on outside click, page scroll, resize, and after View/Edit/Archive actions.
- Success/empty/error/processing: product loading, empty states, filters, save/archive confirmation and guarded mutations continue through the existing catalog paths. This is presentation-only and does not change product, stock, supplier, report, notification or audit writes.
- Edge cases/recovery: the menu is clamped inside the viewport using its actual rendered size, opens directly above the clicked trigger when there is not enough room below, and repositions during table/page scroll instead of closing immediately.
- Verification: client lint/build and server tests rerun. Manual browser checks remain pending for desktop table lower rows, mobile cards, narrow viewport, 200% zoom, keyboard focus, outside-click close and scrolling while the menu is open.

## Supplier create phone validation (2026-09-11)

- Impact: supplier create/update route validation now accepts the same Philippine mobile format the Supply & Procurement form submits (`+639XXXXXXXXX`). Client supplier-create error handling also surfaces the first field-level validation message when the API returns a Zod validation error.
- Success/error/recovery: valid supplier submissions no longer fail route validation because of the `+` prefix; invalid phone formats still return a clear validation message and preserve the filled supplier form for correction.
- No mutation side effects changed: supplier duplicate checks, supplier save, audit logging, purchase orders, receiving, product supplier associations and reports continue through the existing controller/model paths.
- Verification: supplier route validation regression added for accepted `+639...` format and rejected `09...` format; client lint/build and server tests rerun. Manual supplier add/edit in browser remains pending.

## POS clear-order and receipt print fullscreen behavior (2026-09-11)

- Impact: Clear Order now targets the active fullscreen POS container, so its confirmation appears above the full-view POS instead of behind it. Receipt printing now prepares a hidden in-page print frame instead of opening and immediately closing a popup window; the receipt modal stays open after printing and attempts to restore POS fullscreen if the browser exited it for print.
- Success/empty: clearing a populated cart still requires confirmation and then resets cart, discount, customer/payment fields and sale retry state; empty carts do not show Clear Order. Receipt success modal keeps its print action and shows a preparing state while the browser print dialog is being opened.
- Error/recovery: canceling Clear Order preserves the full order. Print preparation failure keeps the receipt open and shows a retryable error. Browser print dialogs are modal browser UI, so the app behind them cannot be clicked until the dialog is closed. If browser policy blocks fullscreen restore after print, users are told to click Full View again.
- Processing/edge cases: duplicate receipt print clicks are disabled during print preparation. No inventory or financial mutation path changed; sales, stock, cash, reports, notifications and audit records continue through the existing checkout/sync flow.
- Verification: client lint/build and all 17 server suites (97 tests) passed; diff whitespace check passed. Manual scenarios pending: fullscreen clear-order confirmation, print from fullscreen across target browsers, fullscreen restore after cancel/complete print dialog, repeated print, close receipt after print and physical printer output.

- Follow-up print alignment: POS receipt print CSS now mirrors the Transactions receipt width, body padding, typography, row grid, divider and total styling to avoid side clipping on 58mm printers. The device request reference remains available in the on-screen POS receipt for pending/offline recovery but is hidden from the printed customer receipt. No sale, stock, cash, report, notification or audit calculations changed. Automated checks passed again; manual thermal-printer output comparison remains pending.

## Item replacement receipt print alignment (2026-09-11)

- Impact: replacement receipt print CSS now uses a narrower 46mm centered printable body on 58mm paper, compact receipt typography, max-content price columns and wrapping for transaction numbers, item names and settlement labels. The settlement row stacks its long value on print so "Additional Amount Paid by Customer" cannot push outside the paper edge.
- Follow-up: removed the separate "Settlement" label from the customer replacement receipt. The settlement result now appears as its own left-aligned section heading, matching "Original Item(s)" and "Replacement Item(s)", with the amount on the row below.
- Follow-up list layout: the Item Replacements results table now spans the full panel width instead of sizing to content, with fixed proportional columns so the Actions column reaches the right side and long values wrap inside their cells.
- No mutation changes: replacement completion, stock release, cash settlement, replacement reports, transactions, notifications and audit details still use the existing persisted replacement record.
- Verification: client lint/build and server tests rerun; manual thermal-printer output comparison remains pending for long transaction numbers, long item names, paid/refund/equal settlements and different driver margins.

## POS discount action placement (2026-09-11)

- Impact: moved the existing Add/Edit discount button from the fixed checkout summary into the scrollable cart list, directly after all selected products. One product puts it second; ten products put it eleventh. Removed its old footer margin and prevented flex shrinking. Totals and payment action retain their footer placement.
- Success/empty: applied discount label and amount still update; the action is absent for an empty cart and users without discount permission. Error/recovery: the same discount dialog preserves draft validation and edit/remove actions. Processing: existing sale confirmation/save guards remain unchanged. Edge cases: ordering follows add/remove operations automatically and the action scrolls with long carts; offline discounted-sale restrictions remain enforced.
- No financial mutation changes: discounts, subtotal, VAT, total, server validation, stock, cash, reports, notifications and audit continue through the existing calculation and checkout paths.
- Verification: client lint/build and all 17 server suites (97 tests) passed; diff whitespace check passed. Build retains existing mixed-import/chunk-size warnings. Manual scenarios pending: 0/1/10 products, add/remove/reorder, applied discount edit/remove, restricted user, offline checkout, keyboard access and narrow/fullscreen scrolling.

## Compact POS cart items (2026-09-11)

- Final arrangement: name at the upper left and Remove at the upper right; second row uses SKU, centered quantity selector and right-aligned line total. Removed the unit-price display next to SKU. Equal flexible outer columns keep quantity centered, names reserve space for Remove, and large totals can wrap. This is presentation-only: quantities, total calculations and all downstream writes remain unchanged.
- Final verification: client lint/build and all 17 server suites / 97 tests passed; diff whitespace check passed. Manual browser checks remain pending for the revised arrangement, long names/SKUs, large totals, narrow/fullscreen views, quantity validation and keyboard access. Existing success/empty/error/processing/recovery behavior remains intact.

- Follow-up: normal cart items now use two rows: product name/line total, then SKU/unit price/quantity controls. Removed routine stock guidance, including the maximum-reached status text; quantity limits still constrain input and disable increment/decrement appropriately. Actual validation feedback expands the row only when needed, retaining its live region and accessible description references. Long names/SKUs truncate visually with full text in title attributes.
- Follow-up verification: lint/build passed and all 97 server tests passed. Manual two-row layout, narrow screens, long values and quantity-warning checks remain pending. This presentation change adds no async operation or mutation; existing success, empty, processing and recovery behavior continues unchanged.

- Impact: cart presentation only. Removed cart thumbnails, placed SKU/unit price together, reduced padding/gaps and removed minimum card height. Quantity controls and concise stock guidance share a wrapping row; line totals remain in the layout at narrow widths and long names/amounts can wrap.
- Success/empty: adding, updating and removing items retain the existing cart totals and empty-cart action. Error/recovery: quantity corrections and stock-limit feedback remain beside the same accessible controls; entered quantity drafts retain existing recovery behavior. Processing: checkout confirmation and save guards remain intact. Edge cases: offline stock, maximum/minimum quantities and warning/error styling are preserved.
- No write-path changes: sale pricing, inventory, movements, cash, receipts, reports, permissions, notifications and audit records continue through the existing checkout/sync flow.
- Automated verification: client lint/build and 17 server suites (97 tests) passed. Existing build warnings concern mixed SweetAlert imports and chunk size.
- Manual checks pending: populated/empty cart, long names/SKUs, large totals, quantity errors, offline checkout, mobile/fullscreen and 200% zoom layout.

## POS checkout confirmation and offline banner (2026-09-11)

- Impact: GlobalStatus now follows router navigation and hides on POS only; POS device/offline/sync feedback remains available. Checkout uses the shared confirmation dialog before creating a request key or saving a sale.
- Write path reviewed: confirmation -> existing local IndexedDB sale/stock reservation -> sync (or direct discounted checkout) -> authorized sales endpoint -> atomic product stock, sale, stock movements, cash reconciliation and audit writes -> cache invalidation and notifications. Transactions, reports and replacement references continue to consume the same sale records; calculations and permissions are unchanged.
- Success: explicit confirmation shows item count, total, cash received and change; saving retains the existing receipt and pending-sync/completed-sale reference.
- Empty: empty carts cannot proceed to payment. Error/recovery: invalid customer/payment inputs retain validation; cancellation saves nothing and preserves the payment form; failed writes preserve the order and original retry key.
- Processing: synchronous submission lock covers both confirmation and save; Complete Sale is disabled while awaiting confirmation, then shows Saving sale during the existing write operation.
- Edge cases: shared dialog defaults focus to cancellation and supports Escape; confirmation targets the fullscreen element when present and appears above the payment dialog. Existing offline authorization, stale stock, partial response, session/permission and idempotency checks remain on the save/sync paths.
- Automated verification: client lint and production build passed; client offline tests passed (9); server tests passed (17 suites, 97 tests). Build retains SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: offline route navigation between POS and other screens; cancel/Escape then confirm checkout; rapid duplicate clicks; offline and discounted sales; session expiry/stale stock during confirmation; fullscreen, keyboard focus return, mobile, large currency values and 200% zoom. Live database side effects were not manually exercised.

POS compact status: the notice is hidden when online with no pending sales, session error or sync error. Offline/pending states show a short status and pending count/amount; sync diagnostics and pending receipt recovery are collapsed. Background polling does not display an empty syncing banner. Successful sync clears the notice. Catalog-empty/error states continue using the product panel. Browser checks for reconnect, narrow layout and expanded receipt recovery remain manual.

Offline sync diagnostic update: HTTP 503 transaction-configuration errors retain pending receipts/request IDs and display a safe actionable server message. Automated queue regression covers this recovery path. Administrator service setup and actual delivery of the cashier's existing queue require local runtime/browser verification; do not infer sync success from Wi-Fi or a connected database health response.

2026-09-10 runtime follow-up: local replica-set setup completed; primary readiness and a read-only transaction passed. Both reported pending sales reached the database with their original request IDs (PHP 312.48 and PHP 480.48). Browser pending-status/receipt presentation and physical printer checks remain manual.

Test notation: **S** = client lint/production build, **A** = automated server test suite, **M** = manual scenario. “M pending” is intentional and must not be represented as a passed interaction test.

| Module / feature | Success | Empty | Error | Processing | Edge case | Recovery | Implemented | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Global shell / connectivity | Reconnected banner | N/A | Offline banner | Reconnect status | Network loss during work | Retry/automatic refresh path | Yes | S; M pending |
| Authentication / session | Welcome identifies user after MFA | N/A | Safe credential, MFA, session, and reset errors | Login/verification/resend disabled or locked while busy | Mandatory MFA for every role, pending challenge, refresh/direct URL, expired OTP/session, resend abuse | Repeat primary login after an expired challenge; sign in and restore safe owner route; five-minute OTP resend cooldown | Yes | S + A; M pending |
| Route permissions | Allowed page renders | N/A | Clear access-required state | Route check | Direct URL without permission | Back or available-page action | Yes | S; M pending |
| Dashboard | Loaded live metrics | Contextual sales, inventory-health, and receiving states | Failed sources identified | Skeleton, no fake zeros | Partial endpoint failure | Retry dashboard data; links to source modules | Yes | S; M pending |
| Product catalog | Product action confirmation | No products vs no matches; contextual wizard states | Contained load/mutation message | Table skeleton, guarded save | Archived/stale record, long data | Retry/clear filters/add product; preserve form | Yes | S; M pending |
| Stock management | Product and movement identified | No movements vs no matches; searchable picker state | Safe atomic failure message | Skeleton and guarded adjustment | Duplicate click, stale stock, negative stock | Stable request key; clear filters/record stock/refresh conflict | Yes | S + A; M pending |
| Inventory status | Accurate stock summaries | Full no-inventory/no-match panel plus compact mobile state | Partial/full source warning | Skeleton | Sales source unavailable | Clear filters or open Product Catalog | Yes | S; M pending |
| Suppliers | Supplier action confirmation | No suppliers vs no search matches | Existing recoverable errors | Existing guarded actions | Archived supplier; aligned add/edit forms at constrained widths | Clear search/add supplier/restore/retry | Yes | S; M pending |
| Purchase orders | PO number and impact confirmed | No POs vs filters; supplier/product picker guidance | Safe create/load errors | Guarded submit | Duplicate submission, archived supplier | Clear filters/create PO/manage supplier or products | Yes | S + A; M pending |
| Receiving | Receiving/PO/stock impact confirmed | No receipts vs search; fully received state | No-change transaction failure | Guarded submit | Over-receipt, stale PO, duplicate click | Clear search/view POs; atomic/idempotent retry | Yes | S + A; M pending |
| Inventory reports / insights | Report data shown after load | Full-section ungenerated insight state; contextual table/chart states | Retryable report error | Skeleton; full-section insight generation state | Partial source data, extreme values, constrained layouts, consistent scrollable tables | Clear report filters/regenerate/change range | Yes | S; M pending |
| Point of sale / offline cash | Durable local receipt with pending status; server-confirmed receipt after sync; separate pending cash total | Empty cart, unprepared catalog, no products vs no matches, no device sales | Cart preserved on storage failure; queued paid sales retained on sync error; known expired session blocks payments | Synchronous checkout guard, device lock, sync busy state | Signed 24-hour prices, no offline discounts, stale stock, response loss, multi-tab clicks, storage failure, delayed/cross-day sync, constrained panel | Same request ID retries, Sync now, receipt reopening, owner conflict review; production app shell cache | Yes | S + A; M pending; see OFFLINE_POS.md |
| Transactions | Transaction list/detail with N/A for an unnamed customer and the recording account as cashier | No transactions vs no matches; missing line items | Full/partial safe error | Skeleton | Missing linked record or legacy cashier audit | Retry/clear filters | Yes | S + A; M pending |
| Item replacements | Replacement reference/status; original transaction excludes payment method and identifies customer/cashier | No requests vs no matches; no transaction lines; no replaceable quantity | Safe inline workflow/list errors retain data | Shared processing control and synchronous duplicate guard | Typed quantity min/max, fully replaced/reserved lines, scrollable constrained tables, original sale/status/stock conflicts | Stable request key accepted by client/server; retry/change transaction/new replacement/clear filters | Yes | S + A; M pending |
| Payments and cash | Existing balance/action confirmations; synced offline sales use original business date | Ledger, cash-sale, adjustment, chart, and reconciliation states | Safe retryable load/action errors | Shared skeleton and existing busy states | Count difference, invalid amount, late offline sales flag finalized counts for review while preserving original count | Sync device sales before counting; review updated ledger for late arrivals; clear filters/add adjustment/retry | Yes | S + A; late-sync M pending |
| Sales reports / insights | Loaded/exported report | Full-section ungenerated insight state; contextual tables/charts/details | Retryable report error | Skeleton; full-section insight generation state | No completed sales, custom ranges, constrained layouts, consistent scrollable tables | Reset insight filter/regenerate/change range | Yes | S; M pending |
| Notifications page | Action confirmation | No history vs no filter matches; detail selection prompt | Safe full/partial error | Shared processing state | Background refresh failure | Retry/clear filters | Yes | S + A; M pending |
| Notification bell | Unread state updates | Compact contextual no-notifications state | Compact shared load failure | Compact shared processing state | Polling/focus refresh failure | Retry | Yes | S; M pending |
| User management | User identified on save | No users vs no matches with contextual action | Load/save errors retain form | Guarded save and table state | Duplicate submit, permissions, archived user | Retry/clear/add/restore | Yes | S; M pending |
| Company settings / branding | Settings saved confirmation | Valid blank optional fields | Load retry and retained failed edits | Skeleton and guarded save | Invalid logo/contact/email, MFA failure, wide and constrained layouts | Retry; cancel restores server state | Yes | S + A; M pending |
| Account and security settings | Existing profile/password confirmation | N/A | Existing field/action errors | Existing guarded actions | Password policy, wrong current password | Correct fields and retry | Baseline reviewed | S; M pending |
| Settings activity / archive | Existing restore/detail feedback | No activity/nothing archived vs filtered matches | Contained module errors | Shared module loading states | Restricted restore permissions, aligned archive cards and responsive filters | Filter reset/restore retry | Yes | S; M pending |
| Audit log | Activity details shown | No entries vs no matches | Safe retryable load error | Skeleton | Large history/filter combinations | Retry/reset filters | Yes | S; M pending |

## Current verification record

- Client ESLint: passed with no errors or warnings.
- Client production build: passed.
- Server automated tests: 20 suites / 137 tests passed, including global MFA enforcement and pending-route denial, replacement request-key schema/uniqueness, POS retry recovery and safe failure messaging, stock quantity, adjustment direction, transaction-unavailable safety checks, unnamed-customer normalization, cashier account attribution, and walk-in analytics preservation.
- Manual browser scenarios: pending. Prioritize replacement/POS duplicate submission and response-loss recovery, receiving rollback, stock conflict, session expiry, offline reconnect, permission denial, and narrow-screen modal/table behavior.

## Login autofill field-border verification (2026-09-15)

- Email and password pill borders are now painted above the browser autofill layer, preventing saved credentials from erasing the top-center portion of either field.
- Empty, manually entered, browser-autofilled, password-hidden/visible, focused, validation-error, MFA, and submission behavior remain unchanged. No authentication request, session, permission, record, notification, or audit path changed.
- Manual scenarios pending: compare empty and saved-credential autofill in Chrome, Edge, Firefox, and Safari; verify keyboard focus, password visibility, mobile, constrained width, and 200% zoom.

## Forgot-password OTP entry consistency verification (2026-09-16)

- Forgot Password is now a progressive card flow: email entry, OTP verification, password creation, then an in-card success state. Password fields never render before the backend verifies the code, and successful recovery returns to normal login rather than signing the user in.
- The verification stage reuses the shared six-box MFA input, masks the destination email, preserves numeric/paste/keyboard behavior, and displays server-derived five-minute expiry plus a separate 60-second resend cooldown. Session-scoped timing metadata preserves the original server expiry across refresh without storing the OTP.
- Successful OTP verification records `verifiedAt` and issues a short-lived, HttpOnly `password_reset_challenge` cookie bound to the email and reset-record ID. Reset rejects missing, invalid, expired, unverified, or consumed proof; password and proof consumption commit in one database transaction.
- Successful resend invalidates the prior reset record, clears entered digits, and restarts both server-issued timestamps. The server also enforces the 60-second resend boundary; failed resend preserves entered code and password work where applicable.
- Email delivery failure now removes the unusable reset record, returns a safe 502 error, and renders Try Again/Change email recovery without SMTP details. The UI transitions to verification only after confirmed mail delivery.
- Forgot-password delivery, verification, resend, and completion feedback stays inside the recovery card instead of duplicating state in global toast popups that can obscure the form.
- Password requirements, mismatch feedback, duplicate-click locks, offline/server error recovery, show/hide controls, and responsive layout remain available. Password-reset success creates a traceable authentication audit entry without recording codes or passwords.
- Schema compatibility: the optional `verifiedAt` field requires no data migration. Inventory, sales, purchasing, cash, reports, roles, and permissions are unaffected; normal login and MFA use their existing endpoints and records.
- Automated verification: focused password-reset controller coverage added for timing, delivery failure, proof issuance, bypass rejection, and transactional completion. Client lint, production build, focused tests, and full server suite results are recorded with this change.
- Manual scenarios pending: live email delivery, incorrect/expired OTP, refresh during verification and password creation, resend at 60 seconds, change email, offline recovery, transaction-unavailable response, new-password login followed by MFA, mobile/tablet/desktop, constrained height, and 200% zoom.

## Global MFA-on-every-login verification (2026-09-15)

- Valid primary credentials now always enter the existing email OTP login challenge for every active, email-verified owner, staff, and custom-role account. Roles and module permissions are evaluated only after authentication and do not control the MFA decision.
- The password step invalidates any existing token presented by that browser, clears the normal access cookie, and issues only a short-lived HttpOnly `mfa_challenge` cookie. Login OTP resend and verification require that password-backed challenge; the normal seven-day access token is created only after a valid OTP and records the password/email-OTP authentication methods.
- First-time or legacy staff with `emailVerified: false` continue through the existing email-verification setup. They receive no application token, and their next login enters the mandatory login MFA challenge. Existing verified staff reuse the same email OTP infrastructure without database migration or duplicate enrollment records.
- Refresh during MFA safely returns to primary login because pending UI state is not persisted and the pending cookie is not accepted by protected API middleware. An expired pending challenge returns the user to the credential form with a recovery message. Direct protected API access remains unavailable without the normal post-MFA token.
- Logout blacklists the normal token and clears both normal and pending-MFA cookies. Starting another login creates another mandatory challenge. Client storage is cleared when credentials enter the MFA-pending state and by the existing logout paths.
- OTP validity remains server-authoritative at five minutes. Resend stays rate-limited, unlocks after five minutes, requires the pending challenge, clears entered digits only after success, preserves them after failure, and now has a synchronous duplicate-click lock.
- OTP values are never written to security/application logs, including email-delivery failure handling. Authentication audit login success remains recorded only after OTP verification; no passwords, codes, or tokens are added to audit details.
- No user, role, permission, OTP, or session schema migration was required. Inventory, sales, purchasing, cash, reports, notifications, and their audit/write paths were not changed.
- Automated verification: client ESLint and production build passed; focused MFA coverage contains 2 suites / 23 tests; full server suite passed (20 suites / 137 tests). The build retains the existing SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: browser-level owner/staff/custom-role login, first and second new-staff login, refresh/back/direct URL during MFA, logout/back/re-login, role and permission changes, password reset then login, disable/re-enable, two independent browser sessions, mail/database/network failure, rate limit, narrow layouts, and 200% zoom.

## Login OTP resend timing verification (2026-09-15)

- Login and email-verification OTPs remain server-authoritative and valid for five minutes (`OTP_EXPIRATION_SECONDS = 300`).
- The separate visible code-expiry countdown was removed. Expired codes are still disabled and show the existing recovery message instructing the user to request a new code.
- Resend Code now unlocks after five minutes instead of 45 seconds, with the remaining time shown beside the disabled action; a successful resend clears the entered code and restarts the five-minute timer, while a failed resend preserves the code and permits retry.
- No authentication records, email delivery, permissions, audit behavior, or server expiry rules changed.
- Manual scenarios pending: verify initial `05:00`, background-tab timing, expiry/recovery, failed and successful resend, keyboard focus, mobile, constrained height, and 200% zoom.

## Supplier form modal layout verification (2026-09-11)

- Edit Supplier now shares Add Supplier's wider two-column desktop layout, responsive single-column fallback, multiline address field, category selection count and guidance, and optional-notes character counter.
- Supplier Information now uses a wider bounded desktop dialog, retains its responsive viewport sizing and header X dismissal, and removes the redundant footer Close action.
- Supplier detail, Add Supplier, and Save Changes primary actions use the same primary-blue pill treatment with normal-weight text; the detail action remains compact and the form actions retain their larger submit sizing.
- Supplier row actions now render above the horizontal table scroller and choose an available viewport direction, preventing the menu header and actions from being clipped while preserving constrained-width table scrolling.
- Supplier initials and the All Suppliers count use fixed equal dimensions and circular presentation across desktop and constrained table layouts.
- Existing edit prefilling, validation, category management, cancellation, submission, and amber edit treatment remain unchanged. No supplier API, record, report, permission, notification, audit, inventory, or financial write path changed.
- Automated verification: client ESLint and production build passed; all 17 server suites / 97 tests passed. The build retains the existing SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: compare Add and Edit at desktop, tablet, mobile, and 200% zoom; verify long supplier/address/note values, many custom categories, keyboard navigation, validation failures with retained input, cancel/close, and successful saves.

## User credential email link verification (2026-09-10)

- New staff account credential emails now fall back to the Vercel login URL when `SYSTEM_LOGIN_URL` is not configured.
- If `SYSTEM_LOGIN_URL` is configured in Vercel, that environment value still controls the email link and must be set to the active production login route.
- Automated verification: server controller syntax check passed. Manual scenario pending: create a staff account in localhost and Vercel after SMTP credentials are corrected, then verify the email "Login here" link opens the Vercel `/login` page.

## Sales insight timeout recovery verification (2026-09-10)

- Sales insight generation now gives Gemini a shorter bounded window before returning the existing local forecast fallback, keeping the response inside the client request window.
- The client uses a longer timeout for insight generation than ordinary API calls, and Sales Report chart wrappers now keep stable minimum dimensions during responsive layout changes.
- Sales insight table columns now use the same bounded, compact scroll contract as Inventory Reports so wide screens do not spread the prioritization columns apart unnecessarily.
- Inventory and Sales insight generation now skip directly to local forecast fallback when `GEMINI_API_KEY` is missing and use a shorter default Gemini wait on Vercel before falling back.
- Automated verification: server route syntax check, client production build, forced missing-key fallback smoke test, and forced Gemini-timeout fallback smoke test passed. Manual scenario pending: generate Sales and Inventory Insights on Vercel with normal network and no completed sales; confirm fallback insight data or a clear empty/error state appears without a browser timeout.

## Empty-state design verification (2026-09-08)

- Shared full, compact, table-row, and inline empty-state treatments implemented across all routed owner modules.
- Client ESLint and production build passed. The build retains existing chunk-size and SweetAlert mixed-import warnings.
- Server automated tests passed: 15 suites / 73 tests. No API, calculation, record, permission, notification, audit, or business write path changed in this presentation-only update.
- Manual scenarios pending: verify first-use and filtered states in every module; desktop/mobile Inventory Status; narrow POS cart; notification bell and page; purchase-order and receiving modals; report tables/charts; keyboard focus on recovery actions; long translated-style copy; and 200% zoom/constrained layouts.

## Report insights layout verification (2026-09-08)

- Inventory and Sales ungenerated and processing insight states now span the complete card body while keeping the header and controls available.
- The ungenerated-state information divider now reaches both card edges without widening the centered supporting copy.
- Client lint and production build passed.
- Server automated tests passed: 15 suites / 73 tests. No API, calculation, record, report data, permission, notification, audit, or business write path changed in this layout-only update.
- Manual scenarios pending: verify both insight cards before generation and while generating at desktop, tablet, mobile, and 200% zoom widths.

## POS customer and cashier attribution verification (2026-09-09)

- New POS sales persist `N/A` when Customer Name is blank and preserve anonymous/walk-in cash analytics classification.
- New sale records use the authenticated account's current full name for Cashier. Legacy sales with an empty cashier recover the account name from their atomic sale-create audit when that audit is available.
- Item Replacements no longer displays Payment Method in transaction details, selected-transaction summaries, review, or saved-request details.
- Compact Item Replacements quantity labels consistently use the `Qty: 5` format across transaction, approval, and fulfillment views.
- Client ESLint and production build passed. The build retains the existing chunk-size and SweetAlert mixed-import warnings.
- Server automated tests passed: 16 suites / 78 tests.
- Manual scenarios pending: complete a POS sale with and without a customer name under owner and staff accounts; reopen both new and legacy transactions in Item Replacements; verify a legacy record without a matching create audit remains explicitly `Not recorded`; and check the revised fact grids at desktop, mobile, and 200% zoom widths.

## Item replacement selection and quantity verification (2026-09-09)

- Available affected items can be selected or cleared from either the checkbox or non-control area of the row. Fully replaced or actively reserved quantities stay unavailable and now explain why.
- Replacement quantity uses the POS-style segmented minus/input/plus control. It accepts typed whole numbers, clamps values to the authoritative available quantity, and keeps required/minimum/maximum feedback beside the affected line.
- Empty, loading, validation, request, offline/session, and recovery messages render inside the replacement dialog. The Set Reason and Resolution validation no longer depends on a toast behind the modal.
- Footer Cancel/Back and Next controls share dimensions across wizard steps, and the Set Reason and Resolution pill keeps a single-line label with a constrained-layout fallback.
- Replacement create retries reuse a per-attempt request key; the server returns the original replacement for duplicate delivery, protected by an owner-scoped unique index. Stock, movements, cash settlement, reports, notifications, and audit semantics are otherwise unchanged.
- Automated verification: client lint/build and server replacement/full suites. Manual scenarios pending: select/unselect mixed-availability lines; type blank, zero, above-maximum, and large quantities; retry after offline/session/stale failures; double-click every Next/Submit entry point; and check desktop, tablet, mobile, 200% zoom, long product names, and keyboard navigation.

## Replacement and POS completion regression verification (2026-09-09)

- Original-transaction and affected-item tables now keep bounded horizontal and vertical scroll regions instead of clipping rows. The affected-item table remains reachable when every line is unavailable.
- Replacement Review & Submit sections no longer shrink their bodies out of view, and the duplicate center Cancel action was removed. Quantity and catalog controls override the owner-wide pill theme where it previously broke their internal layout; select arrows use an inset hit area.
- Replacement creation now accepts the same request key that the client sends, closing the strict-schema rejection while retaining owner-scoped idempotency and atomic request/audit creation.
- POS Complete Payment uses a smaller bounded dialog with independently scrolling details and order items, plus deliberate space between the content and footer actions.
- Retryable POS completion responses are automatically reconciled once with the same request key. If confirmation still fails, the cart remains intact and a safe inline recovery state replaces the vague Server error toast; stock, movement, sale, discount audit, and notification behavior remain on the existing atomic server path.
- Automated verification: client ESLint and production build passed; all 16 server suites / 82 tests passed. The build retains the existing SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: verify replacement tables and review content at desktop, tablet, mobile, and 200% zoom; submit same/exchange/shortage requests; simulate timeout/5xx before and after POS commit; retry with the same key; and verify one sale, one stock deduction, one movement set, one audit trail, and one receipt.

## Settings workspace layout verification (2026-09-09)

- Every Settings tab now uses one balanced shared page inset instead of stacking page, tab, and body padding. Cards remain content-height rather than stretching into unused vertical space, while longer Account & Security content keeps normal page scrolling.
- Archive filters and results now share identical outer edges and box sizing. The filter row uses a stable desktop grid, a two-row tablet layout, and a single-column mobile layout so the search, module filter, and Clear action remain aligned without horizontal clipping.
- Loading, restricted, empty, and populated Archive states retain the same full-width card boundary. This was a presentation-only change; settings data, permissions, restore mutations, notifications, and audit behavior were not changed.
- Automated verification: client ESLint and production build passed; all 16 server suites / 82 tests passed. The build retains the existing SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: inspect all five Settings tabs at desktop, tablet, mobile, collapsed/expanded sidebar, 200% zoom, empty Archive, filtered Archive, long record names, and a populated Archive table with horizontal scrolling.

## Forgot-password responsive layout verification (2026-09-09)

- The initial email-only form remains vertically centered on desktop, including short CSS viewports caused by browser zoom.
- The short-height, top-aligned overflow layout is enabled only after OTP delivery succeeds and the taller code/password form is shown. Failed OTP requests keep the initial centered layout and preserve the entered email.
- Manual scenarios pending: inspect the initial, sending, failed-send, OTP-sent, resend, validation-error, and successful-reset states at desktop, short-height, 200% zoom, tablet, and mobile sizes.

## Report table visual consistency verification (2026-09-09)

- Inventory Reports and Sales Reports now share the Stock Management table rhythm: uppercase spaced headers, 14px by 20px header padding, 16px by 20px body padding, left-aligned content, clear row dividers, and centered action controls.
- Every report-table wrapper retains its full card width and horizontal scrolling for constrained layouts. Existing loading, empty, error, pagination, filters, report calculations, and detail actions are unchanged.
- Manual scenarios pending: inspect every Inventory and Sales report tab with populated, empty, long-value, large-record-count, tablet, mobile, and 200% zoom states.






## Payments & Cash table and form fixes — 2026-09-17

- Impact: cash ledger presentation, filters, adjustment/opening/reconciliation dialogs and submission guards. Server cash records, accounting, permissions, audit and notifications retain their existing behavior; ledger and exports continue to use server-calculated balances.
- Success: form inputs retain DOM identity and focus while typing; cash submissions use the shared synchronous duplicate-action guard; successful writes retain existing record confirmation and refresh.
- Empty: existing true-empty/filtered-empty states retained; missing daily opening cash is explicitly labeled rather than represented as a zero balance.
- Error/recovery: shared safe error messages; failed adjustment retains inputs and its request key for retry; refresh failure remains visible separately from successful save.
- Processing: submission disables review/back/cancel/close controls; duplicate invocation cannot create another concurrent request.
- Edge cases: blank opening amount rejected, adjustment precision limited to cents, quick amounts capped at the allowed maximum, currency columns aligned, icon controls given explicit dimensions, and modal color variables supplied locally.
- Automated: full client ESLint, production build, and 20 cash accounting/route/opening-controller tests passed. Build reports existing bundle-size and mixed SweetAlert import warnings.
- Manual verification pending: authenticated browser typing/focus, narrow-screen table/modal layout, success/error/offline retry, double click, and production data with missing historical opening records.

### Cash shortcuts and reason picker follow-up
- Impact: presentation and selection only; cash amounts/reason values, API payloads, accounting, audit, and notifications retain existing semantics.
- Quick amounts use a responsive grid and non-wrapping labels; full labels move to another row when space is constrained.
- Reason picker reuses the Payments & Cash filters’ pc-select-field native select: same pill border, spacing, typography, chevron and focus style. Placeholder is disabled; Other still requires remarks and changing direction resets the reason. Native keyboard selection retained.
- Existing success, empty, processing, error and retry behavior retained. Manual desktop/mobile visual and keyboard checks pending.

- Supersedes native Reason select: custom inventory-style popup with pill trigger, rounded yellow selected option and checkmark; selection closes popup. Arrow/Home/End navigation, Escape, outside click and focus-leave dismissal implemented. Same reason values and validation retained. Browser visual/keyboard verification remains pending.

- Amount/Reason alignment: both use the same form-field label metrics, 20px label row, 8px gap, 40px control height and 8px rectangular corners. Reason no longer inherits the filter pill label spacing. Custom menu and cash behavior unchanged; browser visual check pending.

- Root cause of persistent pill shape: index.css button:not(.category-card) sets border-radius:999px !important. Scoped Reason trigger override now uses higher specificity and !important; Amount inner input also overrides global pill radius/min-height inside its rectangular wrapper. Manual computed-style verification pending.

- Reason popup now renders through a body portal above the modal, positioned against its trigger and clamped/flipped to available viewport space. Opening/focusing it does not extend modal scroll content. Outside click, keyboard, resize/scroll positioning and selection retained. Manual browser verification pending.

- Cash amount inputs: scoped #root override defeats dashboard !important inner-input pill border/focus styling in adjustment, opening and reconciliation dialogs. A single rectangular wrapper retains the visible focus ring; browser visual check pending.

## Dashboard quick-action deep links (2026-09-17)

- Impact: Dashboard shortcuts now carry their action through module loading and open the exact destination workflow: Stock Adjustment opens the adjustment modal, Create Purchase Order opens the PO form, Receive Order opens the receiving form, and New Replacement opens the replacement workflow. New Sale continues to open the actionable Point of Sale screen.
- Needs Attention and Operational Status now preserve the selected context: inventory stock-state tabs, purchase-order status tabs or an exact overdue PO, receiving history, replacement status tabs, today's stock movements, and the applicable opening-cash or reconciliation modal. View System Activity now opens Settings directly on its System Activity tab.
- Processing: destination modules wait for their initial workspace request to finish before opening a data-dependent modal; the existing contextual module loader remains visible during that request.
- Success/recovery: the navigation action is consumed once and removed from browser history state after the modal opens, preventing an already-completed shortcut from unexpectedly reopening after refresh or Back navigation. Closing a modal leaves the user on the relevant module tab.
- Empty/edge cases: forms still open when their selectable record list is empty and use their existing empty guidance; Receive Order lets the user choose an eligible Pending or Partial PO. Existing module permissions continue to control whether each Dashboard action is offered.
- Error: existing module load errors and Retry actions remain authoritative; valid loaded content is preserved where partial loading is supported.
- Manual QA: click every Dashboard Quick Action with its permitted role; verify the exact modal/screen opens once, close it, refresh, and confirm it stays closed. Verify Receive Order with no eligible PO and with Pending/Partial POs. Verify direct sidebar navigation does not open a modal.
## Owner module header action sizing (2026-09-18)

- Applicable module-header export actions now match the 42px notification control, use a transparent background and no border at rest, and retain an accessible hover/focus target.
- Header primary actions in Product Catalog, Supply & Procurement, Item Replacements, and Payments & Cash are centered at the account control's 48px height and share the 206px width established by New Replacement. Existing mobile full-width behavior remains unchanged.
- Primary header actions now follow the supplied FinStock treatment: navy gradient pill, circular contextual icon, vertical separator, centered label, bright-blue hover, dark pressed feedback, and a muted but readable disabled state. Labels retain explicit accessible text while decorative plus signs and icons are hidden from assistive technology.
- Export logic, records, permissions, notifications, and module mutations are unchanged. Manual QA remains pending at desktop, tablet, mobile, long translated labels, keyboard focus, and 200% zoom.



## Offline POS for accounts with POS access
- Impact: app-level offline preparation and reconnect/poll/focus sync now run on authenticated non-POS pages for owners/admins and any role with pointOfSale permission. POS retains its interactive sync UI. Queue remains per cashier and existing signed catalogs, server authorization, idempotency, sale/stock/cash/report/audit paths remain authoritative.
- Success: completed offline cash sales remain durable and automatically sync while the app is open and the cashier session is valid. Empty queues are harmless; catalogs prepare before visiting POS and refresh near expiry.
- Error/recovery: failed requests retain the queue; session expiry requires sign-in, business conflicts remain available for review on POS. No background error discards records.
- Processing/edge: local busy guard plus existing device locks prevent concurrent uploads; users without POS permission are excluded, account switches stop follow-up preparation, logout/unmount removes timers. Cash-only/no-discount and catalog authorization window remain in force. First online login/device preparation is required; closed-browser sync is not promised.
- Manual checks pending: staff login then offline POS, reconnect while on another page, expired session, denied access, multiple tabs, reload and interrupted network. Automated permission and offline/reconnect regression tests added.

- Staff JWT compatibility: both supported staff role names (employee/staff) resolve effectiveUserId to ownerId. Previously a staff token could use the cashier ID as business scope and fail offline catalog authorization/product lookup. Actor ID remains the cashier. Middleware regression coverage includes both roles. This affects authenticated business scoping; all server tests required.
- Verification: 27 client offline tests, full client lint/build, and 21 server suites (144 tests) passed. Existing build size/mixed-import warnings remain. Real staff-device reconnection and production sync are not yet verified.

## Login resend cooldown
- Login OTP panel resend cooldown is 60 seconds, including after successful resend. Forgot Password uses a server-authoritative 60-second cooldown and remains consistent. Five-minute code expiry is unchanged. Existing busy/duplicate guards, errors, input preservation and expired-code recovery retained. No sale or account-permission mutations changed. Manual timer/resend checks pending.

## Technical QA and security assessment — 2026-09-17 (report only)

- Full findings, reproduction steps, write-path impact review, 33-area testing inventory and expanded website security checklist: [technical QA report](FINSTOCK_TECHNICAL_QA_REPORT_2026-09-17.md).
- No application fixes or production data changes. Existing user edits retained. Assessment identified 20 findings (10 High, 10 Medium): 16 isolated real-code reproductions with mocked persistence/network, three source-confirmed defects, and one grouped dependency-audit finding. Reproducing a defect is not an application pass.
- Automated baseline: client lint/build passed; 21 server suites / 144 tests and 27 offline client tests passed. Security/performance demonstration tests do not establish real security/load coverage. Build retains large-chunk and mixed SweetAlert import warnings.
- Success/error/recovery integrity remains open: nontransactional sale fallback can retain a sale after movement failure and report success on retry (DATA-07); settings can partially persist (DATA-06); opening cash and next-day receiving retry behavior require remediation (DATA-05/03).
- Edge/permission checks remain open: stale JWT privileges/sessions, sensitive user/audit serialization, unguarded insights, cross-business offline catalog sharing, stock-edit bypass and mismatched page/API permissions. Report dependencies and pagination can hide valid or older records.
- Success, Empty, Error, Processing, Edge Case and Recovery manual acceptance scenarios are documented in the report and remain pending across modules. Real browser/mobile/keyboard/print checks, replica-set rollback/concurrency, deployed hosting/security, load/stress, backup restoration and UAT were not run. No production security or financial-integrity clearance is implied.


## Shared page caching (2026-09-19)

- Impact: Dashboard, Product Catalog product lists, Inventory Status products/replacement history, Notification Bell and Notifications now use a shared TanStack Query cache. Keys include account/permission scope, resource, and filters. Memory-only retention is five minutes after the last observer leaves; business reads stay fresh for 30 seconds, notifications for 20 seconds. A full reload still fetches authoritative data. Category/supplier wizard choices and other module screens retain their existing loading behavior.
- Refresh: a fresh revisit reuses results; a stale revisit retains cached content while refreshing. Active visible queries poll every 60 seconds, and stale queries refresh on focus/reconnect. Shared product reads deduplicate across Catalog, Inventory Status and Dashboard. Axios remains the only retry layer. Manual retries share an existing in-flight read.
- Write-path impact: existing client API methods -> shared Axios mutation response/error interceptor -> cache invalidation -> active reads refresh; inactive reads become stale. Sale completion/offline sync affects sale, product stock, movement history, cash, replacements, reports, notifications and audit. Receiving affects PO status, receiving records, stock/movements, reports, notifications and audit. Stock, cash, replacement, product, supplier, settings, archive and permission writes conservatively invalidate all business queries. Notification-only writes invalidate notification views. Existing uncached reports/POS still read the server directly; stock/balance validation, server transactions, idempotency, and audit writes are unchanged. Lost mutation responses, server errors and conflicts also invalidate because the outcome may need an authoritative re-read.
- Success: existing record success messages remain; committed product responses patch the current list without replacing unrelated cached records, followed by authoritative list refresh. Cross-tab storage events invalidate corresponding reads. Remote users' changes are detected on the next visible poll/focus/revisit, not in real time.
- Empty: confirmed empty collections are cached as successful data, not mistaken for an uninitialized page. Existing no-record/filter empty states remain. Dashboard missing-source KPIs and operational counts say Unavailable instead of displaying a fabricated zero; an unsuccessful alert check does not claim all caught up.
- Error: recoverable background failures preserve loaded data, show shared error feedback and provide Retry. Independent Dashboard sources preserve successful sections. Permission/session failures hide the affected cached data. The notification bell now also reports refresh failure when it already contains records.
- Processing: first loads retain existing skeletons/SystemState; background loads show InlineLoader without blanking cached content. A cancelled pre-write request cannot replace a newer result. Cache behavior does not introduce new writes or bypass duplicate-mutation controls.
- Edge/recovery: no persistent financial cache; login/logout/session expiry clear memory, keys isolate accounts/permissions and query filters, account changes from another tab remount the app scope. Offline cached views remain visible with GlobalStatus; paused reads resume on reconnect. Browser storage failures do not prevent same-tab invalidation. Product forms and filters remain mounted during refetch; existing numeric calculations and responsive layouts are retained.
- Automated coverage: query-cache tests cover fresh/empty revisits, concurrent deduplication, stale refresh/error retention, full mutation invalidation, notification-only invalidation, delayed-response races, account/filter/permission isolation, cross-tab changes, session clearing, permission masking, and offline/reconnect behavior.
- Manual scenarios pending: deployed Vercel timings; repeat route navigation with Network panel; changes from a second signed-in device; real login/logout/account switch and permission revocation; offline first visit/cached revisit; partial API failure; concurrent sale/receiving while viewing stock; desktop/mobile/keyboard layout. No production performance improvement has been measured yet.

### Inventory Status alert and reorder follow-up

- Impact: Inventory Status and Product Catalog stock labels now use each product's saved reorder level directly instead of forcing a 26-unit minimum. This affects low-stock/out-of-stock counts, alert cards, export reorder values, table/mobile display, detail modal markers and Product Catalog status labels. Product stock, purchase orders, notifications, audit logs and server write paths are unchanged.
- Success: up to six urgent Inventory Status alerts are visible. Open alert toggles that product's highlight for review, Clear selected removes all alert highlights, and Create PO clears the selected product highlight before navigating to purchase-order creation.
- Empty/error/processing: existing empty states, cached refresh loaders, retry messaging and preserved table content remain unchanged.
- Edge/recovery: zero or blank reorder levels are treated as zero rather than replaced with 26; account/cache refresh still re-reads server product data. Alert selection is a local visual aid and resets on reload/navigation.
- Manual checks pending: add/edit products with reorder levels below 26, equal to stock and above stock; verify Inventory Status stats, alert cards, table/mobile rows, export CSV, Product Catalog labels, Open alert highlight toggling, Clear selected and Create PO navigation.

### Generate Insights: Vercel initial request and timeout repair

- Impact: shared `/api/insights/generate` request behavior affects Inventory and Sales Reports, their AI summaries, product narratives and derived exports. Existing server forecast calculations and product merging remain in place. This endpoint reads products and returns a report; it does not mutate stock, sales, purchase orders, cash, notifications or audit records. Existing route/session permissions are unchanged.
- Success: Vercel now makes one initial Gemini request even with zero retries. Local execution permits an initial request plus two retries for transient provider errors. Partial AI item responses retain all input products through existing merging.
- Empty: existing no-insights and no-filter-matches UI remains. An empty fallback response is covered automatically.
- Error/recovery: provider rejection, missing key or timeout returns the labeled local forecast fallback. A subsequent Generate action can try again. Existing transport-error UI remains; preserving a previous report on transport failure is a pre-existing gap (the inventory handler clears forecastData), not verified or changed here.
- Processing: existing contextual generating indicator and disabled button remain. Vercel Gemini timeout defaults to 20 seconds and is capped at 20 seconds even if configured higher, leaving nominal headroom in the configured 30-second function. Database/network time can still exhaust the overall budget. Synchronous duplicate-click locking remains a pre-existing UI gap.
- Edge cases: invalid/nonpositive/nonfinite timeout settings fall back to defaults. Automated tests cover Vercel initial requests for both report types, 120-product retention with partial AI output, quota fallback without retries, bounded timeout, local retry recovery and missing-key/empty fallback.
- Verification: 9 focused server regression tests passed using mocked Gemini responses and fake timers; no real provider requests or production data were used.
- Manual checks pending: redeploy to Vercel with GEMINI_API_KEY configured; confirm live model availability and latency for 120 products; check runtime logs for provider errors; offline/reconnect, session expiry/permissions, repeated clicks, narrow layouts, real report export and recovery after a transport failure. Large-catalog AI batching/selection is not part of this repair; full-catalog narration may still time out and use the labeled fallback.
- Client verification: lint and production build passed; build reported bundle-size and mixed SweetAlert2 import warnings.

### Vercel build dependency installation

- Impact: deployment installation only. The failed deployment for commit 532ac2e ended with `vite: command not found` (exit 127). Vite is a client dev dependency; the client install now explicitly includes dev dependencies so production npm settings cannot omit build tooling. Server runtime installation remains production-only.
- Success/error/recovery: a clean install must provide Vite before running the existing build command; installation/build failures remain deployment failures and can be retried after correction. No runtime UI, calculations, records, permissions, notifications or audit writes change; empty/processing and UI edge states are not affected.
- Verification: pending explicit include-dev install dry-run and client production build. Live redeployment remains untested.
- Verification result: explicit include-dev install dry-run and client production build passed. Earlier client lint and 9 insight regression tests also passed; only deployment configuration changed in this follow-up. Existing bundle-size and mixed-import build warnings remain. Live redeployment is still pending.

### Two-minute Gemini request budget

- Supersedes the earlier 20-second cap: Gemini defaults to 120000ms (Vercel cap 120000ms), the shared API function allows 150 seconds, and the browser insights request defaults to 160000ms. Applies to Inventory and Sales insights; all API routes share the increased function ceiling. Calculations, database records, permissions, notifications and audit writes are unchanged.
- Success/processing: slow AI responses can complete within two minutes while existing generating UI and disabled controls remain active. Existing empty states remain. Errors still use labeled local fallback for provider failures/timeouts; 503 errors are not fixed by a longer timeout. Existing transport-error recovery gaps documented above remain.
- Deployment: update any existing GEMINI_REQUEST_TIMEOUT_MS override to 120000 and VITE_INSIGHTS_TIMEOUT_MS override to 160000, then rebuild/redeploy. Requires a Vercel configuration supporting a 150-second function (Fluid compute supports this). Local .env and cloud secrets are not modified.
- Verification pending: focused regression tests, client lint/build. Live two-minute provider response, deployment duration support, offline/session failure during waiting and narrow-layout/manual recovery remain untested.
- Verification result: 10 focused server tests, client lint, production build and diff whitespace checks passed. Build retains existing bundle-size and mixed-import warnings. Tests use fake timers and mocked Gemini; live deployment was not performed.

### Gemini model availability and bounded retry recovery

- Impact: shared Inventory/Sales insight generation, narratives, summary and exports. Forecast math and full-product merge are unchanged. No stock, sales, purchase, cash, notification, permission or audit records are mutated by this change.
- Defaults: GEMINI_MODEL=gemini-3.5-flash and GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite; environment overrides remain supported. Direct synthetic structured-JSON requests using the local key returned HTTP 200 for both defaults. Model listing alone was insufficient: 2.5 models were listed but generation returned 404; 3.8 returned 503. Production key/model availability may differ.
- Success/recovery: one initial primary request, one primary retry, then one fallback-model attempt on transient 429/500/502/503/504 errors. A 404 or malformed JSON switches to the fallback earlier. Permanent errors such as 403 stop immediately. All attempts and delays share one deadline (120 seconds default, capped on Vercel), with remaining time also passed to the SDK to abort timed-out network requests. A request consuming the full deadline leaves no time for model failover.
- Error: final failures retain the explicitly labeled local forecast and all input products. Retry warnings record only model, attempt and status. Existing generating controls, no-records/no-matches states and report presentation remain unchanged. Transport-error previous-report retention and synchronous duplicate-click protection remain pre-existing gaps documented above.
- Verification: 13 regression tests passed, including 120-product retention, fallback recovery, permanent failures, configured-model 404 recovery and a shared deadline after a slow failed attempt. Client lint/build passed; existing bundle-size and mixed-import warnings remain. Live Vercel redeployment, production-key smoke test, browser offline/session/duplicate-click/narrow-layout scenarios remain pending.
- Full-route live verification: inventory insight handler with 120 synthetic products and local API key returned source=gemini, 120 merged products, elapsed 87762ms. No database user context, real inventory, or customer data was supplied. This validates the actual prompt/schema/SDK path locally; it does not establish production deployment success.

### Bounded AI workload and timeout failover

- Production evidence: deployment dddcbd4 was Ready but the 08:51 September 20 inventory request logged an SDK request abort on gemini-3.5-flash. Previously a single request could consume the whole AI budget without model failover.
- Impact: shared Inventory/Sales insights and exported narratives. All products retain server forecasts and recommendations. AI input now contains only compact fields for the 12 products with highest inventory risk or predicted sales, plus whole-catalog aggregate counts. The visible summary explicitly describes the limited AI narrative coverage. Record writes, stock, cash, notifications, permissions and audit records remain unaffected.
- Success/processing/recovery: each AI attempt is capped at 40 seconds within the existing shared 120-second deadline; timeout/SDK abort now switches to the fallback model. Slow first attempts cannot consume the entire budget. Existing loading controls remain. Permanent errors and exhausted retries retain the labeled local forecast. Existing empty/no-matches UI remains. Existing transport-error retention and duplicate-click gaps remain as previously documented.
- Verification: 15 server regression tests passed, including compact payload size, 120 output rows, remaining-budget enforcement and SDK abort failover. Live synthetic route test and client lint/build results recorded below. Production redeployment and actual production account request remain pending; offline/session expiry, empty UI and constrained-layout manual checks were not run.
- Verification result: client lint/build passed with existing bundle-size/mixed-import warnings. Actual compact-prompt route test with 120 synthetic products recovered from a primary HTTP 503 and returned source=gemini, 120 products, in 45088ms using the local API key. This is not a production-account test.

### Dashboard card layout rearrangement

- Impact: dashboard card placement and responsive CSS only. Sales Overview and Inventory Health share a two-column row, with a permitted single card spanning the row. Beside Operational Status, Needs Attention occupies its own full-width row like Recent Activity; Quick Actions follows, then Top Products by Quantity, then Recent Activity.
- Success/empty/error/processing/recovery: existing values, charts, navigation actions, permission/source checks, empty messages, partial-load errors, retry controls and cached loading behavior are retained by moving existing JSX sections. No API, calculations, inventory/financial writes, notifications or audit behavior changed.
- Edge cases: secondary cards stack in one column; existing narrow-screen breakpoint stacks the primary charts and Operational Status. Permission-hidden cards retain conditional rendering. Manual desktop/mobile layout, long labels, chart tooltip positioning and keyboard navigation remain pending.
- Verification pending: client lint and production build. No server behavior changed, so no server tests apply to this layout-only change.
- Verification result: client lint, production build and diff whitespace checks passed. Existing bundle-size/mixed-import warnings remain. Browser visual checks were not run.

### Dashboard layout clarification

- Needs Attention and Quick Actions now share the top row in the right-hand column; Top Products spans the next row, followed by Recent Activity. Sales Overview and Inventory Health retain their two-card row. The grid stacks the paired cards when the available width cannot fit two 260px cards; Needs Attention spans the row when permissions hide Quick Actions.
- Only JSX grouping and CSS placement changed. Existing success, empty, error, loading, retry, source/permission and navigation paths remain intact; no server or record workflows changed. No server tests apply. Manual browser desktop/mobile and restricted-permission checks remain pending.
- Verification: client lint and production build passed (including final container-responsive CSS). Existing bundle-size and mixed-import warnings remain. Browser visual verification is pending.

### Inventory insights first-click readiness

- Impact: inventory report read readiness and insight generation UI only. The insights panel previously remained actionable while its source report was loading; an empty initial array could be submitted and rendered as the never-generated state. No stock/financial mutations, server calculations, notifications or audit writes changed.
- Processing/success: initialize report loading state immediately, show shared LoadingSkeleton in the insight panel, disable Generate until report loading completes, and guard the handler. Shared useAsyncAction synchronously prevents duplicate requests from either Generate button. Valid results replace the report normally.
- Empty/error/recovery: skip requests with no available products and explain add/reload recovery; reject empty/malformed response items with retry feedback. Initial report failures show Retry report instead of offering generation. Preserve previous valid insights on generation failure. A first failed generation shows an error state rather than the never-generated message.
- Edge cases: slow/offline report loads, failed report reads, duplicate clicks, empty products and empty provider responses are guarded. Existing getErrorMessage handles network/session errors. Manual throttled first-load, offline/reconnect, session expiry, failure with existing insights and desktop/mobile browser checks remain pending. No server behavior changed; server tests are not applicable.
- Verification: client lint, production build and diff whitespace checks passed. Existing build warnings remain. The reported first-click sequence has not yet been reproduced or verified in a browser; the source-readiness race was identified by code inspection.

### Insights generation anti-spam

- Impact: Inventory and Sales Generate Insights UI, shared API authentication and request admission. An InsightGate record per authenticated user stores an atomic lease and completion cooldown. The built-in MongoDB _id uniqueness enforces exclusion across Vercel instances; no Redis or new environment variable is needed. No stock, sales, cash, purchase, notification or audit records are mutated.
- Server: authenticate before acquiring a shared Inventory/Sales lease. Concurrent or cooldown requests receive 429 and Retry-After: 30. Storage failure fails closed with 503 before Gemini runs. The active lease expires after 180 seconds (above Vercel's 150-second function ceiling), allowing recovery after a crashed instance. Successful/fallback/error completion awaits a token-conditional update to a 30-second cooldown; a stale holder cannot release a newer lease. There is no report cache in this change.
- UI: shared useInsightAction builds on useAsyncAction for synchronous duplicate-click protection and a 30-second countdown after completion. Both reports disable Generate and empty-state Generate actions during cooldown; Inventory's error Retry also waits. Existing report results, loading/error/empty states and source-readiness checks remain. Switching tabs/reloading can reset the local countdown, but server admission still rejects early requests.
- Recovery/edge: failed generations also cool down; an expired session is rejected before acquiring a lease. Abrupt disconnect/crash may keep the server lease until expiry. Existing sales error handling still clears its previous report; not changed here. Manual multi-tab/device requests, deployed Vercel concurrency, database disconnect, session expiry and narrow layouts remain pending. Mocked server tests do not replace a real MongoDB concurrency test.
- Verification: 19 focused server tests passed, covering acquisition, release token, cooldown, duplicate conflict, unauthenticated requests, fail-closed storage and existing generation behavior. Client lint/build results recorded below.
- Client verification: lint and production build passed; existing bundle-size and mixed-import warnings remain. No live deployment or real multi-instance concurrency test was performed.

### Landing feature card arrows
- Removed the decorative circular arrows from the four System Features cards and their unused CSS. Cards are noninteractive articles; login links and their arrows remain. No async states, permissions, calculations, records or server workflows change. Manual responsive visual inspection remains pending; no server tests apply.
- Verification: client lint and production build passed; existing bundle-size and mixed-import warnings remain.

### Landing page nested scrollbar

- Impact: landing-root overflow only (also applies to public pages reusing that shell). Replace overflow-x:hidden with clip and keep vertical overflow visible so the shell does not become an implicit vertical scroll container; the document owns vertical scrolling and sticky header positioning.
- Decorative horizontal overflow stays clipped. No record, server, permissions, asynchronous loading/error/empty/recovery behavior changed. Manual wheel/touch/keyboard, sticky header, reveal animations and narrow-screen visual checks remain pending. No server tests apply.
- Verification: client lint and production build passed; existing bundle-size and mixed-import warnings remain. The scrollbar fix has not yet been visually verified in a browser.


### Authentication hardening (2026-09-21)

- Impact: registration/invites, login and pending MFA, email verification, password reset/change, settings edit OTP, staff creation/email/status changes, shared account-menu logout, protected-route identity/permissions and authentication audit. No stock, cash, sales, purchasing, receiving or report calculations change. Existing unrelated workspace changes are preserved.
- Passwords: bcrypt remains at cost 10; password-setting routes enforce 8+ characters, character classes, a basic common-password blocklist and the 72 UTF-8-byte bcrypt boundary. This is a small local common-password list, not a comprehensive breached-password database. UI registration/reset/settings match the policy. Staff setup email contains instructions to use Forgot Password, never the password; account audit snapshots omit password hashes.
- OTPs: cryptographic randomness for login, verification, recovery and settings. Database-atomic reservation allows at most five comparisons per code; atomic consumption prevents parallel reuse. Account-scoped MongoDB throttles supplement existing per-process IP limits across restarts/instances. Limiter storage failures return 503 without admitting attempts. Exhausted verification/settings codes can be replaced, subject to rate limits.
- Sessions: logout persists a SHA-256 token digest in MongoDB before confirming success, without a memory fallback. Password change/reset and staff mutations increment sessionVersion; authentication checks live account state, version, verified email and current permissions. Legacy tokens without a version require fresh login after deployment. Inactive/archived/deleted users are rejected; pending MFA versions are checked on resend/completion.
- Email identity: login/recovery use ownerEmailAddress, not the separately editable business contact email. Changing one's account email requires the current password, clears verification and revokes sessions in the same update. Admin staff-email changes also clear verification. Registration no longer grants an access token before verification; the UI routes to login.
- Atomicity/retry: registration claims its invitation and creates the user/audit in one transaction, using the invitation as a persisted request key with fingerprint/result. Reset uses its signed reset ID as request key; one transaction consumes proof, updates password/version and records its audit. Identical retries return success without repeating writes; different-password reuse fails. There is no partial-write fallback. Unknown reset commit results instruct retry with the same authorization/password.

| State | Behavior / recovery |
| --- | --- |
| Success | Registration confirms creation then routes to login; reset confirms completion; password change requests fresh login; logout redirects only after revocation or an already-invalid session. Staff creation distinguishes email-delivery failure from account creation success. |
| Empty | Missing credentials/codes/invites receive validation or a recovery action. Missing/inactive recovery accounts receive a generic response. No lists or placeholder data are introduced. |
| Error | Incorrect/expired/exhausted codes explain requesting a new code. Failed reset transactions report no password change, separately handling unknown commits. Logout network/server/CSRF failure preserves the page and allows retry. Form inputs remain after recoverable failures. |
| Processing | Shared logout uses useAsyncAction for synchronous duplicate protection, disabled control and contextual text. Registration adds a synchronous submission guard. Existing reset processing controls remain. |
| Edge | Parallel OTP guesses/reset delivery, Unicode byte limits, replay, deleted/archived accounts, changed email, stale MFA, persistent throttling, revocation storage failure and audit rollback are tested automatically. |
| Recovery | Request a fresh code after expiry/exhaustion; repeat the same reset authorization/password after uncertainty; sign in after session revocation; retry logout when connectivity returns. |

- Integration tests opt in through RUN_AUTH_DB_TESTS=1 and use localhost MongoDB with a random finstock_auth_test_* database. Cleanup verifies the generated database name. They do not read .env or connect to the application database.
- Manual scenarios pending: browser/email end-to-end registration and staff setup, offline/online logout, CSRF-failure UI, duplicate clicks, multiple tabs/deployed instances, expired-session navigation, and narrow/mobile layouts. Production MongoDB topology/indexes and SMTP delivery remain unverified. Transactions are required; no deployment was performed.

- Verification results: full server suite passed (24 suites, 178 tests, including 15 opt-in real MongoDB integration tests). After final registration retry normalization and legacy-reset guards, the 15 integration tests passed again; the password-reset unit suite also passed. Client lint passed. Production build passed with existing bundle-size and mixed-import warnings; final build after unused-import cleanup is recorded below. git diff --check passed. Manual scenarios above remain untested.
- Final production build after cleanup passed; only the existing bundle-size and mixed-import warnings remain.

### Cash ledger newest-first presentation

- Impact: cash summary cashLedger response, Payments & Cash table/pagination and CSV export. Rows are sorted newest timestamp first only after chronological running-balance computation and filtering. Stable existing tie order is reversed for equal timestamps. Opening cash and daily movement balance calculations are unchanged; no sales, adjustments, settlements, opening records, cash balances, notifications or audits are written.
- Existing success, empty/filter-empty, error, processing and recovery states remain. Newest records appear on the first page after refresh. Regression verifies newest-first movement order and every running balance. Manual pagination/filter/export comparison, late-entered opening cash, equal timestamps and mobile layout remain pending.
- Verification: 16 cash/opening regression tests, client lint and production build passed. Existing build warnings remain; browser/export manual checks and deployment were not performed.

### Authorization and API hardening (2026-09-21)

- Impact: staff management routes/create/update, module permission middleware and tenant identity, staff-list serialization, insights authorization/validation/gate ordering, invitation-token query validation, procurement delete IDs, notification filters and production startup. Staff UI sends employee roles, including custom job titles. Rejected requests stop before controllers, database mutations, mail, audits, notifications or AI calls. No inventory/cash/sales calculations or stored business records are migrated.
- Success: owners retain staff management; permitted staff retain module access; staff responses exclude password hashes/session versions. Empty: empty lists and empty insights input remain supported. Error: invalid inputs return 400 and unauthorized access 403 before side effects. Processing: existing user-management/insights loaders and duplicate-action controls remain; invalid/unauthorized insights do not acquire a cooldown lease. Edge: legacy staff admin/owner roles cannot bypass owner/module guards; live database account type and owner ID determine staff identity; permissions require actual booleans. Recovery: correct input/permissions and retry; production startup reports missing security configuration without secrets.
- Production now requires CLIENT_ORIGIN as an HTTPS origin (no credentials/path/query), ENFORCE_HTTPS=true and ENABLE_HSTS=true. Deployment must provide a valid certificate and a trusted reverse proxy that sets the HTTPS forwarded protocol; these checks do not install TLS. Local development remains supported.
- Scope clarification: requests without consumed body/query inputs (such as read-all notifications) do not need artificial body schemas. Tenant isolation does not itself enforce a cashier-only transaction editing policy within one business; such per-creator restrictions require a separately defined business policy and were not introduced here.
- Verification: full server suite passed 184 tests (25 suites); 15 isolated real MongoDB authentication integration tests passed separately. Client lint and production build passed; existing bundle-size/mixed-import warnings remain. Added role-creation regression cases are recorded after their targeted run. git diff --check passed.
- Manual scenarios pending: browser owner/staff workflows, custom role display, input recovery/offline/expired-session flows, inventory/sales forecast UI with large catalogs, notification filters, mobile layout, deployed HTTPS/CORS/HSTS and proxy behavior. No deployment performed.
- Final targeted authorization run: all 15 tests passed, including both new staff-creation role rejection cases.

### Injection and MongoDB code-side hardening (2026-09-21)

- Impact: product, supplier, sales and replacement search filters; product/supplier route validation; user password field selection; POS/transaction/replacement print windows. No inventory, cash, sales, purchase, receiving, notification or audit records are written by this hardening. Existing business calculations and record ownership scopes are unchanged.
- Injection protection: shared query helpers now escape user search text before building case-insensitive MongoDB regex filters, including products, suppliers, sales, replacement transaction lookup and replacement product lookup. Status/category exact matching uses escaped exact regex. App-code scans no longer find raw `$regex: search`, template-built `$regex` from request data or exposed `z.any()` request fields.
- Validation: product and supplier request schemas now trim and bound list filters, strings, images, variants, suppliers, categories, quantities and money values. Previously loose product `variants`, `suppliers`, `productImages` and supplier `categories` are structured and capped. Existing controller-side normalization still calculates inventory/business effects on the server.
- Sensitive fields: `User.password` is `select: false` by default. Login/change-password paths explicitly opt in with `+password`; ordinary profile, staff list and account-status reads remain hash-free by default. Jest unit-test auth bypass remains limited to lightweight fixture tokens without `sessionVersion`; production-mode integration tests continue to hit live MongoDB account checks.
- XSS/HTML display: receipt and replacement report print windows sanitize captured HTML before writing to the popup, removing script-like tags, inline event handlers and `javascript:` URLs. React rendering and server request sanitization remain in place. This does not replace a full browser penetration test of every user-generated display surface.
- Success/empty/error/processing/recovery: successful searches and print actions preserve existing UI behavior; empty search results remain normal list empty/filter states; invalid payloads return 400 before controller work; existing loaders/disabled duplicate controls remain; users can correct rejected fields and retry. No partial business writes are introduced because rejected requests stop before mutations.
- Edge cases: long search strings and oversized nested arrays are rejected or bounded. Search metacharacters are treated as literal text. Very large data URLs are capped. Manual checks remain pending for product create/edit forms with variants/suppliers/images, supplier category workflows, receipt/report printing with unusual characters, offline POS receipt reprint, expired sessions and narrow layouts.
- Deployment-only MongoDB checklist items still require Atlas or hosting access: Atlas authentication, least-privilege DB user roles, network allowlist/private networking, backups/PITR, and confirming production uses a separate database from development. The repo can require env-based `MONGODB_URI`, but it cannot prove those Atlas settings.
- Verification: full server suite passed (25 suites, 186 tests; 15 opt-in DB tests skipped), opt-in isolated MongoDB auth integration passed (15 tests), client lint passed, client production build passed with existing bundle-size/mixed-import warnings, dangerous-pattern scan found no app-code raw search regex or `z.any()` request fields, and git diff whitespace check passed with CRLF warnings only.

### Secrets, JWT and frontend dependency hardening (2026-09-21)

- Impact: production environment validation, login token contents, live authentication hydration, logout/session revocation persistence and dependency lockfiles. No inventory, cash, sales, purchase, receiving, notification or audit business calculations changed. Rejected startup/auth requests stop before protected route work.
- Secrets: current working files keep real env files out of source, but Git history contains a prior `server/.env` commit. Treat every secret that ever appeared there as exposed and rotate MongoDB credentials, JWT secret, SMTP/API/AI/OAuth/cloud keys in Atlas, Vercel and backend hosting. Repo code cannot rotate deployed secrets or verify Vercel environment values without hosting access.
- JWT/session: production startup now rejects short or placeholder JWT_SECRET values. Newly issued login JWTs carry only session identifiers and auth/session metadata; role, permissions, names and email are hydrated from the live database on authenticated requests. This keeps sensitive/profile data out of fresh tokens while preserving server-side authorization checks, account status checks and sessionVersion revocation.
- Dependencies/frontend: server and client dependencies were updated through npm audit remediation; full audits including dev dependencies report zero vulnerabilities. Vite production source maps remain off by default. No React `dangerouslySetInnerHTML` usage was found in the current app scan; printable HTML paths were already sanitized in the earlier injection hardening.
- Success/error/processing/recovery: valid production config starts normally; weak JWT configuration fails fast without printing secrets. Existing login/protected-route success paths remain. Expired, revoked, modified or deactivated accounts are rejected from the database-backed auth middleware. If a user has an old token with stale claims, sign in again to receive a minimal refreshed token.
- Edge cases: deployment must remove `NODE_TLS_REJECT_UNAUTHORIZED=0`; npm warned that the current shell disables TLS certificate verification. Git history cleanup is optional after rotation, but rotation is mandatory because history cannot be made secret again. `server/node_modules` is tracked in this repository, so dependency remediation also changes tracked package files under that folder; package manifests and lockfiles remain the authoritative dependency records.
- Verification: server audit and client audit passed with 0 vulnerabilities including dev dependencies. Focused auth/JWT tests passed (3 suites, 35 tests). Full server suite passed (25 suites, 190 tests; 15 skipped). Opt-in MongoDB auth security integration passed (15 tests). Client lint and production build passed; existing SweetAlert mixed-import and bundle-size warnings remain.

### Account, business-logic, IDOR and CSV export hardening (2026-09-21)

- Impact: sales transaction reads/email receipt access, newly created sale records, and client-side CSV exports across Inventory, Sales, Payments/Cash, Transactions, Product Catalog, Stock Management, Supply & Procurement, Reports and Returns. No product price, stock, cash balance, purchase order, receiving, replacement or report calculation logic changed. Existing tenant-level owner/report views remain available.
- Account/business logic: new sales now persist `processedByUserId` alongside the display cashier name. Owner/admin users and staff with `salesReports` retain tenant-wide sales visibility. Staff with ordinary transaction/POS access are scoped to sales they processed when listing sales, reading a sale by id, emailing a receipt, or reconciling duplicate checkout request IDs. This reduces the “cashier accesses another cashier’s transaction” risk without trusting frontend buttons or cashier display names.
- IDOR: product, user, procurement, cash, replacement and sales id lookups remain tenant-scoped. The sales read filter now adds actor scope for non-report staff. A reused checkout request id from another cashier returns a conflict without exposing the other transaction.
- File/export security: added a shared CSV encoder that quotes every cell and prefixes cells starting with `=`, `+`, `-`, `@`, tab or carriage return with an apostrophe. This protects exported CSV files from spreadsheet formula execution when opened in Excel-like tools. No upload/import endpoint or executable upload storage was introduced.
- Success/empty/error/processing/recovery: export buttons still download the same visible rows and preserve existing empty warnings. Sales report/owner views still show tenant-wide data. Cashier transaction screens may no longer show historical rows that lack `processedByUserId`; sign in as owner/report staff to review tenant-wide history, or backfill `processedByUserId` from audit logs if strict cashier history is required. Existing loaders, retry states and duplicate checkout recovery remain.
- Verification: focused sales RBAC tests passed (7 tests), full server suite passed (25 suites, 193 tests; 15 skipped), client lint passed, and client production build passed. Existing Mongoose mock-timer test warnings and existing SweetAlert/bundle-size build warnings remain. Manual browser checks for each CSV export and deployed cashier/owner transaction visibility remain pending.

### Git tracking and audit redaction (2026-09-21)

- Impact: repository publication, shared audit persistence, suspicious-activity console output, and audit-view details. Business quantities, financial calculations, permissions, notifications and transaction behavior are unchanged.
- Success: dependency files and cookies.txt are removed from the Git index only; local copies remain. Root ignore rules cover environment variants, private-key files and service-account filename patterns. Example environment templates remain allowed.
- Success: audit details and suspicious console metadata redact nested credential keys, JSON-encoded credentials, common database connection strings, bearer tokens and token query parameters before persistence/output. This is defense in depth, not a guarantee for arbitrary unlabeled secrets in free text; callers must avoid passing credentials.
- Empty/processing: existing audit UI states remain applicable; no new asynchronous UI. Error: unserializable details use a safe placeholder; audit persistence failure logs a generic warning. Edge cases: nested arrays, dates, cycles and JSON strings covered. Recovery: no caller-owned object mutation; existing business references and audit save/session semantics retained.
- Verification: server suite passed (26 suites, 196 tests; 15 skipped). Git index contains zero server/node_modules or server/cookies.txt paths; both local paths still exist. Ignore matching verified for production/local environment files and dependency/cookie paths.
- Pending operational work: rotate credentials potentially exposed in historical server/.env and invalidate exposed sessions from cookies.txt; update deployment secrets through provider accounts. Historical commits still contain these paths. History rewrite/push and provider configuration were not performed. Historical persisted logs were not scrubbed. Production log review remains manual.
- Client validation: lint and production build passed; existing SweetAlert mixed-import and bundle-size warnings remain. Diff whitespace check passed.

### Security QA evidence and mandatory sale transactions (2026-09-21)

- Impact: checkout/offline sync sale persistence, product stock, stock movements, cash reconciliation, sale/discount audit entries, and post-commit reports/notifications. recordSale now always uses a transaction; processSale refuses a missing session regardless of environment flags. Unsupported databases cannot trigger compensating writes. Each retry probes transaction support again for recovery.
- Success: sale and critical audit writes commit together. Empty: existing empty-cart validation remains. Error: unsupported transactions return 503 with a no-sale-recorded recovery message. Processing: existing POS duplicate protection and idempotency remain. Edge/recovery: queued offline sales must be retried after replica-set support is restored; manual browser/offline recovery and real-database rollback testing remain pending.
- Replaced securityTable.test.js simulated passing results with Supertest requests using production CSRF middleware and the real settings route. Verified missing proof, attacker-generated matching proof, mismatched proof, valid server-issued proof and anonymous access. These are middleware tests, not full deployed-browser CSRF certification.
- Remaining category coverage: two-tenant API testing across every resource, browser XSS, malicious injection payload coverage, production rate limits, upload/import inventory, live headers/HTTPS, Atlas controls, secret rotation, and monitoring alert delivery are pending. The opt-in authentication database suite is not part of default verification. No blanket security-pass claim is made.
- Validation: client lint/build passed (existing bundle warnings). Initial full server run: 24 suites passed, 2 failed (CSRF HTTP test environment and AI timer timeout), 1 skipped. After correcting the CSRF test environment, targeted rerun of CSRF, sale transactions and AI generation passed: 3 suites, 28 tests, with 30-second Jest timeout. Full suite was not rerun after correction. Diff whitespace check passed.

### POS category filter placement (2026-09-21)

- Impact: POS product filtering presentation only. Category filtering now renders as a Product Catalog-style dropdown in the same toolbar after the Name A-Z sort control. Search, sort, category filtering, empty-state clear filters, product availability, cart contents, checkout, discounts, offline queue, inventory, cash, sales, notifications and audit writes are unchanged.
- Success/empty/error/processing/recovery: existing product loading, product-load error retry, no-match clear filters, no-products Product Catalog action, and cart recovery states remain. Edge cases pending manual browser checks for many categories, narrow widths, horizontal scroll, fullscreen POS, keyboard focus and 200% zoom.

### Report insights empty-state controls (2026-09-22)

- Impact: Sales and Inventory Reports remove the duplicate Generate Insights button from their empty states. Guidance points to the existing button beside Horizon. Generation handlers, permissions, cooldowns, loading guards, results, error recovery, and business records are unchanged.
- Empty state keeps an explicit next action through the Horizon toolbar; existing success/error/processing/edge/recovery paths remain intact.
- Manual checks pending: both empty states show no duplicate button; toolbar generation and keyboard navigation remain usable at desktop and mobile widths.

### POS online checkout routing (2026-09-22)

- Impact: Online cash sales now use the server completion endpoint, just like discounted sales; local sale creation is limited to the browser offline state. Server pricing, stock reservations, sale/stock movement/audit transaction, reconciliation, report cache invalidation and notifications keep their existing write path. Stable request keys and retry behavior remain.
- Success: Online success follows a server-confirmed sale; only locally saved sales show the offline notice. Processing: existing duplicate-submit guards remain. Error/recovery: failed online requests preserve the order and request key rather than silently reporting offline success. Offline discounts remain blocked.
- Edge: Existing pending device sales must sync before online checkout; the sync action stays visible while online only when pending sales exist. Offline sales remain preserved. Empty cart and product-empty behavior are unchanged.
- Manual checks pending: online cash checkout without offline notice, airplane-mode checkout/reconnect, pending-queue recovery, timeout after commit, expired session, cross-tab checkout and inventory/report totals after sync.

### Sales Report table width (2026-09-22)

- Impact: Shared Sales Report tables, including Recent Transactions, fill their wrapper on wide screens and retain the 900px minimum width and local horizontal scrolling on narrow screens. No changes to calculations, records, permissions, exports, notifications, audit logs, or detail actions.
- Existing success, empty, error, processing and recovery behavior is preserved by this CSS-only change.
- Manual checks pending: desktop full-width rows/header, narrow-screen horizontal scrolling, large amounts, empty rows, See More/Show Less, and transaction details.

### Transaction KPI card alignment (2026-09-22)

- Impact: Transaction History KPI cards only. Cards use content-driven height with border-box sizing, sharing the grid row height without percentage heights that inflate the cards and overlap the table spacing. Two-line label space keeps Total Transactions, Avg. Sale Total and Completion Rate aligned with Today's Collected Total. Transaction calculations, filters, exports, receipt detail, reports, permissions, notifications and audit records are unchanged.
- Manual checks pending: desktop/tablet/mobile widths, long translated labels, large values, 200% zoom and constrained sidebar layouts.

### New Replacement button spacing (2026-09-23)

- Impact: Item Replacements header button presentation only. Removed the redundant plus; restored the shared vertical icon divider to match other header actions. A 20px icon-label gap and 10px horizontal padding leave room on both sides of the divider within the existing button width. Click handler, permissions, forms, calculations, records, reports, notifications and audit behavior are unchanged.
- Success/empty/error/processing/edge/recovery: existing replacement workflow states retained. Desktop/mobile button fit checked separately; no mutation tests required for this presentation-only change.
- Verification: Playwright confirmed icon/label separation and no button overflow at 1440px and 390px viewport widths. Client lint passed; production build checked separately.

### Functional handoff remediation (2026-09-22)

- Impact: purchase-order supplier pricing, reference generation and state transitions; receiving replay and archived guards; catalog stock editing; business-scoped offline catalogs; supplier obligations/payment history; cash opening, supplier Cash Out, reconciliation, and ledger navigation; Settings/User branding consistency; dependent report/inventory read permissions; report partial-source loading and replacement pagination; notification delivery/retry; retired return API status and QA evidence classification.
- Full mutation paths: PO snapshot -> receiving -> Product stock -> StockMovement -> PO fulfillment -> audit -> notifications/reports. SupplierPayment -> PO amountPaid -> linked CashAdjustment -> cash ledger/chart/summary -> reconciliation -> audit/notification. Opening -> CashOpeningBalance + legacy CashBalance + audit. Settings -> User company fields + Settings + audit. Each changed multi-record commit uses a transaction and fails closed when transactions are unavailable.
- Success: payment confirmation names the PO, history shows paid/remaining balance, and cash ledger links back to that PO. Opening/reconciliation/receiving replay returns the original record. Successful report sources remain usable.
- Empty: no supplier payments is distinct from paid balance; existing shared report empty states appear only for loaded sources. Missing catalog scope requires online preparation instead of another business's cached data.
- Error: transaction failures roll back required records; fields remain for correction/retry. Partial report failures name unavailable sources, suppress sections without initial data, and label retained values as potentially stale. Cash-period failure is explicit.
- Processing: shared async-action lock and ProcessingButton guard supplier payment; history uses InlineLoader. Existing opening/reconciliation guards retain stable request keys; loading report sources do not show placeholder totals.
- Edge cases: duplicate receiving/opening/reconciliation/payment delivery; past-date replay; archived/received/partially received POs; cross-business catalog/payment access; revoked read versus mutation permission; supplier overpayment; malformed replacement pages; narrow payment forms; missing storage; notification failures and exhausted retries.
- Recovery: supplier payment payload/key persists in same-tab session storage before delivery and survives reload; uncertain outcomes retry the same payload. Paid offline sale queues are preserved even when an old unscoped catalog is discarded. Reports retry failed sources. Notification failures have observable persisted, bounded retries and deduplicated recipients.
- Verification: real local replica-set tests and HTTP permission tests added; desktop/mobile Playwright tests use mocked API responses; lint/build and focused client/server suites run. See `docs/FINSTOCK_FUNCTIONAL_QA_HANDOFF_STATUS.md` for all 22 findings, evidence and outstanding release checks. No production-data or external-service clearance is implied.
- Final verification (2026-09-23): default server 188 passed; separate real-database functional 28 passed and authentication 15 passed; offline 28 passed, cache 11 passed, report pagination 3 passed. Client lint/build passed. Desktop/mobile payment retry and partial-report browser checks passed with mocked APIs. Development uses the existing Vite API proxy on the alternate preview port; actual health read confirmed the database is connected. Existing bundle-size/mixed-import build warnings remain.

### Settings activity table width (2026-09-23)

- Report supporting-note alignment: Inventory/Sales insight empty-state supporting rows use the full padded content width and align left. Loading, success, empty, error, retry, permissions, records, calculations and exports are unchanged. Narrow layouts keep the shared wrapping behavior; live visual verification pending.

- Impact: System Activity table presentation only. The activity history table now overrides the shared Settings `max-content` table rule so its header/body fill the panel on wide screens while retaining local horizontal scrolling on narrower widths. Filters, details modal, activity records, permissions, audit writes, calculations, reports and notifications are unchanged.
- Success/empty/error/processing/recovery: existing activity load, empty filtered/unfiltered states, retry, skeleton loading and detail viewing remain unchanged.
- Verification: client lint and production build passed; dev server responded at `http://127.0.0.1:5174`. Existing SweetAlert mixed-import and bundle-size build warnings remain.

### Settings archive header controls (2026-09-23)

- Delegated user administration: userManagement permission now authorizes staff user APIs regardless of display role. All user list/create/update/status/archive/restore paths resolve the authenticated business owner; mutation queries exclude owner accounts and other businesses. Existing audit actor, notifications, session revocation, loading/empty/retry/restore states remain. Settings Archive still requires its navigation permission and userManagement for user operations. Route allow/deny and controller-scope regression tests added; live staff-account browser verification pending.
- Verification: focused authorization/scope tests 29 passed; full default server suite 202 passed, 53 opt-in tests skipped. No client code changed; live account verification remains pending.

- Search overlap correction: constrain the input (including padding) to its wrapper and override the shared search flex basis; preserve a 12px gap before All Modules. Long placeholders truncate inside the input. No state or data-flow changes. Live browser verification remains pending.

- Spacing revision: Archive search is grouped immediately before All Modules and Clear on the right, wrapping beneath the heading on tablets and above filters on phones. Restore cells reserve 24px right padding and a larger action column. Activity columns reserve more room for affected records and less for action labels. Presentation only; no mutations, calculations, reports, permissions, notifications or audit behavior changed. Existing success/empty/error/processing/recovery states remain in place. Desktop/mobile visual checks and live restore interaction remain untested for this revision.

- Impact: Archive tab presentation only. The archived-record count, search field, module filter and Clear action now share a responsive header row, with the search field between the count and module filter and the count styled as a pill to match Activity history. The archive table now fills the panel width while retaining local horizontal scrolling on narrower screens. Restore actions, archive loading/filtering, permissions, records and audit writes are unchanged.
- Success/empty/error/processing/recovery: existing archive search, module filtering, clear filters, empty filtered/unfiltered states, retry, skeleton loading and restore controls remain unchanged.
- Verification: client lint and production build passed; existing SweetAlert mixed-import and bundle-size build warnings remain.

### Workspace page caching (2026-09-24)

- Impact: Transactions, replacements, stock movements, procurement/suppliers/receiving, supplier payment history, inventory/sales reports, cash/payments/reconciliation, users, settings/profile/activity/archive, catalog choices and shared company branding now reuse account-scoped React Query reads. Dashboard, catalog, inventory status and notifications retain their existing cache. POS reuses its business-scoped IndexedDB catalog before online preparation, preserving queued-sale deductions.
- Mutation paths are unchanged: stock, sale, receiving, supplier payment, cash, replacement and user/settings writes still use their existing APIs and server validation/atomicity/idempotency. The existing API interceptor invalidates connected read caches, including reports, notifications and audit history; notification-only writes do not refresh unrelated financial data. No financial calculation or authorization rule moved into the cache.
- Success/empty: navigation reuses confirmed data, including confirmed empty lists. Successful changes still show the existing record-specific confirmations; committed writes refresh affected reads. Search, date range, record ID and account/permission scope stay in cache keys.
- Processing: first uncached reads retain contextual loaders; background reads retain visible data and show the shared compact refresh indicator. Query deduplication replaces duplicate mount/focus polling. Cache remains memory-only with the existing 30-second freshness and five-minute unused retention; full browser reloads obtain fresh reads.
- Error/recovery: recoverable refresh failures retain previous data and expose Retry; missing sources remain unavailable instead of masquerading as successful zeros. Offline queries report reconnection recovery. 401/403 responses hide protected cached data; logout/account changes clear or isolate cache, and cancelled old-session requests cannot repopulate it. Report retries target failed sources.
- Draft safety: company and branding hydration pauses while editing/saving; profile name drafts remain independent of refreshed profile data. Product/supplier forms, replacement steps and POS carts/paid queues are not cached as server reads. POS auth failures hide cached products without deleting queued sales.
- Verification: `pageCacheBrowser.cjs` passed at 1440px and 390px for 15 cached page/tab routes, slow background refresh, retained data after errors, retry, mutation invalidation, permission failure, unsaved profile draft and prepared POS catalog reuse. Mocked product/supplier wizard, replacement layout and supplier-payment/partial-report recovery browser suites also passed at both widths. Cache and offline POS unit tests passed; client lint and production build checked separately.
- Remaining release checks: actual Vercel deployment/network latency, live multi-account permission revocation, long-idle cache eviction and production multi-tab mutation propagation have not been manually exercised. Browser suites mock HTTP and do not establish live database or deployment performance. Existing build bundle-size/mixed-import warnings remain.
- Final verification: client lint/build and diff whitespace checks passed; cache 12/12, offline POS 28/28, focused server authorization/scope/cash/stock tests 36/36 passed. The final desktop/mobile browser rerun also verifies retained Inventory Report and Cash Reconciliation totals after refresh failures. Server tests log missing test SMTP configuration; external email delivery was not tested.

### Staff modal styling consistency (2026-09-25)

- Impact: extend the existing Add User modal presentation to Edit User; explicitly scope permission-grid padding/borders and body scrolling so Supplier/Product Catalog stylesheet order cannot restore legacy nested boxes. Account creation/update, permissions, validation, records, notifications and audit writes are unchanged; all existing success/empty/error/processing/recovery behavior retained.
- Verification: mocked browser checks at 1440px/390px opened both Add and Edit, reordered Supplier/Product Catalog styles, and confirmed stable single-column permissions and viewport bounds. Screenshots captured. Client lint/build passed; no server behavior changed. Live deployment and real account mutations not tested.
- Inventory Status duplicate refresh label removed as requested; shared Refreshing data and initial loading/error/retry remain unchanged.

### Dashboard refresh indicator (2026-09-24)

- Removed the duplicate inline "Refreshing dashboard..." indicator; shared "Refreshing data" remains. Initial loading, cached content, success/empty/error states, retry, polling and permissions are unchanged. No records, calculations, notifications, audit writes or server behavior changed.
- Verification: client lint/build and cache tests run for this presentation-only change. Live deployed appearance remains unverified; no server test changes needed.

### Inventory Status permission dependency and error toast (2026-09-24)

- Cause/impact: Inventory Status fetched the full sales list for its existing replacement-history view, but that endpoint requires transactions/salesReports. A dedicated inventoryStatus-authorized, owner-scoped GET now projects only replacement-history fields. Full sales access and all sale/inventory mutations remain restricted; no stock, financial calculation, audit write or notification mutation changed.
- Success/empty: inventory-only staff can load products and the existing replacement-history shape; confirmed empty history remains distinct from unavailable history. The new history query has its own account-scoped cache key and existing business-write invalidation.
- Error/processing/recovery: load failures use one persistent error toast with Retry, rather than the large page banner. Retry deduplicates in-flight reads; success or leaving the page dismisses the toast. Existing stock remains visible after a recoverable history error; denied data is hidden and missing history is marked unavailable, not zero. Initial loading retains the existing loader; no-data recovery retains a compact retry control.
- Verification: client lint/build passed; 15 focused server permission tests passed, including business scope/projection and denial of full sales/mutation access for inventory-only staff. Mocked browser tests passed at 1440px/390px for staff navigation without full-sales requests, error toast, retained stock and successful retry. Existing bundle warnings and test SMTP notice remain.
- Not manually verified: production staff sessions and deployed backend/frontend versions. Both must be deployed together; this change retains the existing history data source and does not migrate historical replacement records.

### Staff Settings tab isolation (2026-09-25)

- Impact: the shared logo hook no longer requests protected business settings for staff without company/branding access. Settings keeps tab navigation mounted and confines business-settings loading/errors to Company Information and Branding. An inaccessible requested tab resolves to an allowed tab before rendering. Account & Security stays available; existing legacy settings grants and backend authorization are unchanged.
- Success/empty: only granted tabs plus Account & Security appear; existing profile, activity and archive empty states remain. No inventory, financial, notification, audit or save operations changed.
- Error/processing/recovery: company failure cannot block account access. Business tabs retain shared skeleton/error/retry states and stale-data warnings; existing form drafts and mutation duplicate-action guards remain. Offline/session handling uses existing query/API behavior.
- Verified: client lint/build passed (existing bundle warnings); 9 server settings/functional permission tests passed. Mocked Playwright checks confirmed account-only staff makes zero settings requests, denied company URLs fall back to Account & Security, and company 403 errors do not block account navigation. Screenshots captured at 1440px and 390px.
- Remaining: live staff session/deployment, offline/reconnect, successful retry and account mutation scenarios were not manually tested. Mobile screenshot reveals existing reserved sidebar space compressing Settings at 390px; responsive layout needs separate follow-up.

### Leader UI references: primary actions, loader, reports (2026-09-26)

- Impact: seven owner header actions (product, supplier, PO, receiving, replacement, cash, user), shared initial loader, Inventory Reports tables and Inventory/Sales Generated Insights table surfaces. Presentation only; existing permissions, API writes, stock/cash calculations, records, notifications and audit paths are unchanged.
- Success/empty/error/recovery: existing record confirmations, true-empty versus filtered-empty states, preserved data/drafts and retry actions remain in their existing components.
- Processing: blue loader ring now rotates with the yellow orbit while the existing request-driven LoadingSkeleton is mounted. No timer or invented completion percentage controls readiness. Shared reduced-motion duration includes the ring. Existing submission guards remain.
- Edge cases: primary buttons retain native disabled behavior and now have a visible keyboard focus outline; outlined (void) styling is available through owner-header-primary--void and pressed state. Insights use one square-edged table surface with horizontal overflow, preserving access to trailing columns. Inventory data and product labels are left-aligned; shared empty/error states remain centered.
- Validation: lint, build, server tests and existing mocked desktop/mobile cache/recovery browser suite launched; results recorded below when complete.
- Pending manual checks: exact reference comparison, keyboard/disabled/void states, reduced-motion preference, populated insights with long recommendations, narrow horizontal scrolling, live offline/session recovery and real business mutations.
- Final validation: client lint and production build passed (existing chunk-size and mixed-import warnings); git diff --check passed. Full server run: 215 passed, 65 skipped, 7 failed in insightsGeneration under concurrent load. Isolated insightsGeneration rerun passed all 18 tests; no server changes made. Initial browser attempt timed out loading the page; rerun passed 15 cached routes plus stale refresh/retry/invalidation/permission/draft/POS scenarios at both 1440px and 390px. These regression checks do not establish exact visual-reference fidelity; manual scenarios above remain pending.

### Add User primary button sizing follow-up (2026-09-26)

- Impact: Add User was missing from the shared desktop primary-action sizing selector, rendering at 151px instead of 206px and crowding its label against the divider. Added only this header action to the existing 206px by 48px rule; mobile retains its full-width layout.
- Success/empty/error/processing/recovery: existing user creation dialog, confirmations, empty-state action, validation, pending guards, retained drafts and retry behavior unchanged. No permissions, records, notifications, audit entries or mutation handlers changed.
- Verified: mocked browser at 1440px and 390px checked navy default, hover, disabled and outlined states plus Add User modal opening; desktop width measured 206px. Desktop screenshot inspected. Initial QA harness failures were corrected (hover was still active during outline check; modal selector used the wrong class). Client lint/build and 14 server permission/scope tests passed; existing build warnings remain.
- Pending: live account creation, offline/session recovery and deployment verification; no real accounts created.
# Navigation request reduction (2026-09-28)

- Impact: shared business-read retention, account profile, notification reads, and background offline POS synchronization. Inventory/sales calculations, write endpoints, permissions, audit records, and report formulas are unchanged.
- Cached business reads remain in memory for 30 minutes after leaving a page; stale reads still refresh in the background. Account/session clearing and mutation invalidation remain enabled. Empty results remain valid cached results; 401/403 responses continue to hide protected query data.
- Profile requests share the account-scoped cache for 60 seconds. Notifications also remain fresh for 60 seconds; read/archive actions still invalidate them immediately.
- Background POS sync no longer restarts when navigating between non-POS owner pages. With no pending sales and a valid catalog, it skips unnecessary health requests. Pending sales and catalog renewal retain the existing health validation, locking, retry, and reconciliation path. Offline data is preserved on failure.
- Automated validation: cache tests, offline POS tests, sales route RBAC tests, frontend build, and targeted lint. Live authenticated navigation timing, catalog renewal, reconnect with pending sales, and cross-tab account changes remain manual verification tasks; no production latency improvement is claimed yet.

## Sidebar toggle icon (2026-09-28)

Dashboard, Inventory, Sales, Settings, and User Management now use the same hamburger icon. Existing accessible labels, expanded state, click behavior, persistence, and mobile navigation are unchanged. This is a visual-only change; no asynchronous workflow or server behavior changed. Build verification performed; visual browser review remains pending.

## Standalone API entry (2026-09-28)
server/app.js exports an Express handler for a separate Vercel project rooted at server. Routes, permissions and business mutations remain unchanged. Concurrent initialization shares one connection promise; a failed initialization returns safe non-cacheable 503 JSON and permits a subsequent retry. Mocked entry test passed. Production health, login cookies through frontend rewrite, OTP delivery and reconnect still require deployment verification. Existing combined deployment remains in place until frontend cutover.


## Shared loading spinner correction (2026-09-29)

- Impact: shared LoadingSkeleton in Dashboard, inventory/catalog/stock/procurement, sales/transactions/replacements/cash/reports, Settings/activity/archive and Audit Log. Presentation only; no calculations, records, permissions, notifications, audit writes or downstream mutations change.
- Processing: requests expose pending state without measurable completion. Use a constant blue indeterminate ring; remove yellow orbit, yellow logo accent and decorative pulsing dots. Existing request state controls mounting; no simulated percentage or completion timer. Contextual labels and accessible status/busy semantics remain.
- Success/empty/error/recovery: callers retain their existing transitions to loaded content, true-empty/filtered-empty results, safe errors and retry controls. Existing data and drafts are unaffected.
- Edge cases: compact/mobile sizing retained; reduced-motion preference stops the shared ring animation while the status label remains visible. Offline/session/permission handling, duplicate-action guards, stale data and partial-response handling remain owned by existing callers.
- Validation: client lint and production build passed (existing bundle-size and mixed-import warnings); all 8 server functional route permission tests passed; scoped diff whitespace check passed. Manual desktop/mobile visual review, slow request success/failure/retry, offline/session expiry and reduced-motion browser checks remain untested.

## Trust this device for 30 days (2026-09-29)

- Impact/write path: login OTP panel → verify-login-otp → bounded OTP attempt reservation → database transaction consuming the OTP, updating last login, creating one TrustedDevice and recording TrustDevice audit → HTTP-only cookie and authenticated session. Subsequent password logins check the account-scoped token hash, fixed expiry and sessionVersion before skipping OTP. No inventory, cash, report calculations, business records or notification payloads change. Existing API mutation notifications/cache invalidation remain in place; audit views now identify the affected browser.
- Success: opt-in is initially unchecked and available during login verification. Successful verification confirms 30-day trust. Settings → Account & Security lists the user's trusted browsers with expiry/current-browser identification and allows removal; removal is scoped to the signed-in user and transactionally audited. Removal affects future logins, not an already issued session. Logout preserves trust; password change/reset, sign-in email change and existing sessionVersion invalidation make previous trust unusable.
- Empty: no active trusted devices shows an explanation and directs the user to opt in during their next login. There is no search/filter state for this list.
- Processing: shared useAsyncAction prevents duplicate verification/removal submissions; pending controls and contextual loaders disable conflicting actions. Verification disables OTP editing/resend/trust changes; resend disables submission. Trust is granted only after successful password challenge and OTP verification, never from a client flag alone.
- Error/recovery: wrong/expired/exhausted codes cannot grant trust. Recoverable failures retain OTP and checkbox choice; retries reuse the request key, token and original expiry without creating another device or reviving removed trust. The device list retains valid content after refresh/removal failure and offers refresh/retry; malformed responses are rejected. Auth/permission failures hide protected device data and use existing session recovery. Unknown commit/network outcomes explicitly say they could not be confirmed. Transaction support is mandatory; no partial-write fallback exists. Failed guesses remain counted even when later transaction writes roll back.
- Edge/security: fixed 30-day server expiry does not slide on login, even before TTL cleanup. Missing/cleared/tampered/cross-account cookies, expired/revoked trust and inactive/archived/unverified accounts do not bypass verification. Credentials are HTTP-only, SameSite=Lax, Secure in production and limited to /api/auth; only hashes are stored in the device collection and credentials are excluded from list/audit responses. Staff can manage their own devices without owner-only permissions. Browser/platform labels are generic; no fingerprint tracking is used. Compact mobile layout wraps device details and actions.
- Automated validation: 86 server tests passed across seven suites, including 26 new tests on a uniquely named disposable local MongoDB replica-set database. Covered actual transaction rollback, concurrent idempotency, expiry/revocation, password change/reset, account state, staff access, list isolation, removal retry, cookie flags and existing MFA/authorization/settings behavior. The disposable database was cleaned up. Client lint and production build passed; existing chunk-size/mixed-import warnings remain.
- Browser validation: mocked HTTP checks passed at 1440px and 390px for unchecked default, trust payload, processing guards, retained input and stable retry key, list refresh failure/recovery, removal failure/retry, success and empty states. Mobile screenshots inspected. This does not establish live SMTP delivery or production cookie/proxy behavior.
- Remaining manual release checks: deployed HTTPS login/logout/relogin with real OTP delivery, browser restart/cookie clearing, offline/reconnect, real session expiration, cross-tab revocation and a real 30-day passage. Server expiry was tested with expired database records; no waiting-period claim is made. Deploy frontend and backend together; no new environment variable is required.

## Initial history views and Inventory Reports alignment (2026-09-30)

- Impact: Stock Management, Transactions, Item Replacements and its transaction picker, Payments & Cash, Sales Reports, and Inventory Reports. History screens now open with All Dates/All Time instead of Today/Last 7 Days. Clear Filters returns to the same unrestricted date default. Intentional dashboard links and user-selected filters remain supported. Catalog, inventory status, procurement lists, users, notifications, audit and archive filters were reviewed and already start without search/status restrictions. Daily dashboard metrics and the current cash drawer remain daily calculations.
- Report reads: added an explicit Inventory report period selector and an all-time server range; cash read routes accept the all-dates preset. Removed the inventory report's silent 200-movement cap so selected-period totals use all returned movements. Its all-time trend plots recorded dates instead of allocating empty daily buckets over the entire history. Procurement spending groups/sorts by full calendar date to keep different years separate. Sales all-time range begins at the earliest loaded record; forecast horizons remain explicit and independent. No stock, cash, sale, procurement or replacement writes, permissions, notifications or audit mutations changed.
- Success/empty: historical records display on initial opening without Clear Filters. Empty states remain reserved for completed empty reads or explicitly filtered views; Clear Filters restores available records. Stock history read failure now shows error/retry even when product/supplier reads succeeded. Transactions retains available purchase/exchange records when sales alone is unavailable.
- Processing/error/recovery: existing shared loading, stale-data retention, safe errors, retry, query account scoping and form preservation remain. The stock view does not display a true-empty history while its history source is unavailable. Existing duplicate-action and server mutation guards remain unchanged.
- Alignment: every Inventory Reports header/data cell has a matching text/number/action class across summary, stock status, stock movement, procurement, valuation and generated insights tables. Text and nested recommendations align left; quantities/money/percentages align right with tabular digits; action controls align center. Shared empty/error rows remain centered. Mobile tables retain horizontal scrolling.
- Verified: client lint and production build passed (existing mixed-import and bundle-size warnings). 32 server tests passed for all-time report reads, separate year buckets, cash ranges/accounting, route validation, permissions and replacement policy. Mocked browser checks passed at 1440px/390px using 2024 historical rows for initial views, loading without premature empty state, explicit Today filtering/Clear Filters, stock read failure/retry, all report tabs and generated insight alignment. Desktop screenshot inspected.
- Remaining: production dataset performance for all-time reports, live offline/session recovery, very large histories and real mutations were not manually tested. Cached-navigation regression passed for 15 routes at both widths, including stale refresh/retry/invalidation, permissions, drafts and POS reuse. The harness now waits for the expected row and allows initial navigation to settle; earlier timing failures under concurrent build load were resolved. No production data was modified.

## Live Inventory Watch PO, embedded creation and concise toasts (2026-09-30)

- Impact: Live Inventory Watch → Supply & Procurement creation, supplier/product reads, purchase/receiving tabs, Item Replacements creation/status tabs, POS, supplier payments, cash adjustments and account creation confirmations. Single-item and batch PO entry now share supplier resolution and draft initialization. One active associated supplier pre-fills automatically; multiple suppliers require an explicit choice. Product, suggested quantity and supplier cost remain editable. Missing associations retain the product and explain the catalog recovery step; unavailable products produce a refresh message. Supplier IDs may be populated objects or strings.
- Write path: PO draft → existing procurement API → server validation/idempotency → transactional PO and any payment/cash records; receiving retains transactional stock, movement, PO status and cash effects. Replacement submission/approval/completion retain their existing server eligibility, stock, financial, audit and notification paths. POS and cash/payment writes are unchanged. These changes only prepare editable inputs, embed the UI and shorten success messages; server authority, permissions, reports, persistent notifications and audit details remain unchanged.
- Success: creation still confirms only after API success. PO, receiving, replacement, POS, supplier payment and cash adjustment toasts identify the action without long reference numbers or transaction breakdowns. Offline sales explicitly say sync is pending. Details remain in records and receipts.
- Processing/empty: product and supplier reads must complete before prefill, including empty results. Existing contextual loaders and duplicate-submit guards remain. Replacement search retains its loading/empty/error states. Full-page creation is an accessible region within the module, preserving navigation, heading and tabs; details/confirmation dialogs remain modal.
- Error/recovery: failed PO submission retains edited quantities, costs and dates and reuses its idempotency key on retry. Replacement validation retains selected transaction and inputs. Switching procurement/status tabs hides the current draft without unmounting it; returning restores it. Navigating to another module retains the application's existing navigation behavior and does not promise persistent drafts across reloads.
- Edge cases: quantity bounds and positive-cost validation remain; ambiguous or inactive supplier associations are not silently chosen. Offline, expired-session and permission failures retain existing shared API/error handling. Narrow tables scroll within their containers; creation no longer covers the main navigation or locks body scrolling.
- Verification: client lint/build passed, with existing bundle-size/mixed-import warnings. All 40 server tests passed across supplier validation, functional permissions, replacement workflow/policy, sales RBAC and pricing. Mocked Edge checks at 1440px and 390px cover Live Watch prefill, edits, tab preservation, failure/retry with a stable request key, concise success toast, embedded replacement layout, transaction selection, validation and draft tab restoration. Mobile screenshots inspected.
- Remaining manual checks: live database writes, deployed offline/session expiry, multi-supplier and missing/archived product scenarios, navigation away from a draft, and a full replacement approval/fulfillment cycle. Browser writes were mocked; no production records changed.

## Purchase Order payment labels and detail layout (2026-09-30)

- Impact/write path: SupplierPayment records created during Pay Now, receiving-time full payment, or PO detail payment still write through the existing server transaction: PO amountPaid/paymentStatus, SupplierPayment, cash position calculation, audit and notification. Cash Ledger and Transactions now display PO-related supplier payments as Purchase Order while preserving `cashOut` amounts, source links, running balance, reconciliation totals and the internal supplier-payment source type for routing.
- Success/empty/processing/error/recovery: payment success and retry behavior remain unchanged; duplicate-submit and idempotency keys are retained. The PO detail payment section now uses the same record-grid/card styling as the rest of the modal, with structured arrangement, status, paid, remaining and payment history rows instead of raw paragraph text. Empty and legacy partial-payment states still use shared SystemState messaging.
- Edge cases: historical payment-linked cash adjustments also display as Purchase Order if surfaced through the ledger fallback. Drawer calculations, payment permission checks, insufficient-cash failures, archived/cancelled restrictions and receiving stock side effects remain server-authoritative and unchanged.
- Verification: client lint and production build passed, with existing SweetAlert mixed-import and bundle-size warnings. Server functional integrity passed 40 real MongoDB transaction tests, including Pay Now, receiving-time payment, idempotency, rollback, drawer cash and the new Purchase Order label assertions; functional route permissions passed 8 tests in the earlier focused run. Mocked browser checks passed at 1440px and 390px for payment retry/idempotency, standardized Transactions labels, Cash Ledger PO source navigation and the structured PO payment section. Live cash drawer reconciliation and production visual review remain manual checks.

## Notifications navigation and password reuse restriction (2026-09-30)

- Impact: Notifications page top navigation and authentication password-change/reset flows. The Notifications page now shows a clear arrow + Dashboard button with visible focus styling and mobile sizing, using the existing dashboard route; notification reads, mark-read/archive/delete actions, filters, counts, permissions and sync behavior are unchanged.
- Write path: password changes and verified password resets now compare the proposed password against the current password hash plus the five most recent previous password hashes. Successful changes push only the previous bcrypt hash into `passwordHistory`, keep the field excluded from normal user queries, update the active password, increment `sessionVersion`, and preserve existing token/trusted-device invalidation behavior. Rejected reuse returns a validation message and does not consume reset proof or change the account.
- Success/empty/error/processing/recovery: Settings already displays server validation failures through its toast. Forgot Password now keeps the reset form and shows the server reuse message instead of treating that validation response as an expired authorization. Existing strength checks, duplicate submission guards, OTP proof, reset retry behavior, audit logging and session clearing remain in place.
- Edge cases: accounts without history still cannot reuse the current password. The bounded history is server-side only and stores hashes, not plaintext. Real transaction tests verified reuse blocking across change-password and reset-password, including reset proof preservation after a rejected reused password.
- Verification: client lint/build passed, with existing SweetAlert mixed-import and bundle-size warnings. Password reset flow tests passed 5 tests. Trusted-device real transaction suite passed 26 tests, confirming password change/reset still invalidate trusted sessions. New real auth DB password-history test passed. Mocked browser default-view suite passed at 1440px and 390px, including Notifications. Full auth DB suite still has an unrelated existing business-contact-email expectation mismatch under current login behavior; the new password-history test passes in isolation.

## Toast-only transient feedback cleanup (2026-09-30)

- Impact: Login and Product Catalog transient alerts. Login validation/session/auth failures now rely on the existing top-right toast feedback instead of a duplicate inline alert area. The removed trust-device helper text does not affect the checkbox value, verification payload, trusted-device cookie, Settings device list, or server trust lifecycle. Product archive failures now show the existing toast without also opening the page-level product error banner.
- Cross-module review: inline states were retained where they are not duplicates or where they preserve user work/recovery context, including Forgot Password reset guidance, registration form validation, OTP-panel contextual messages, POS offline/sync and tendering states, product wizard save errors, supplier/stock success banners without toast equivalents, Settings save feedback, modal field errors, and shared SystemState page/table errors.
- Write path: no inventory, cash, purchase order, sales, account, trusted-device, notification, audit, permission, report or calculation write path changed. All server mutations remain unchanged.
- Success/empty/error/processing/recovery: success and error toasts still confirm transient outcomes. Persistent page, modal and offline recovery states remain available where users need a retry action, retained draft/input, or source-specific explanation.


## Receiving report, same-password validation and inventory action details (2026-09-30)

- Impact/write path: receiving report display, Settings password-change validation, and Inventory Reports Summary product detail action. Receiving writes, stock movement creation, PO status updates, cash/payment effects, notifications, audits and permissions are unchanged. Inventory report reads now include outstanding open-PO quantity per product, reduced by existing receiving records, and use a bumped report cache key so stale report payloads do not omit the new fields.
- Receiving report: each report now labels Receiving Date and Receiving Status, shows the selected receipt sequence, and includes a PO-level receiving history timeline. Each receipt lists quantity ordered, previously received, quantity received in that transaction, receiver, date/time and remaining quantity so partial receipts are traceable until fully received.
- Password change: Settings now blocks identical current/new passwords before submission. The server also rejects the same-current password with `New password must be different from your current password.` before applying the recent-password-history rule. Rejected attempts do not update the password, password history, sessionVersion, cookies, audit records or trusted-device invalidation state.
- Products Requiring Attention: View Details now explains why the product requires action, shows current stock, stock status, reorder level, suggested reorder quantity, outstanding PO quantity, recent movement, unit cost, inventory value and supplier. It offers Create Purchase Order using the existing prefill route state and Adjust Stock using the existing stock-adjustment quick action.
- Success/empty/error/processing/recovery: report and receiving modals keep existing loaded/empty/error states and print behavior. Password failures stay as validation feedback/toasts without clearing valid form entries. Existing duplicate-submit guards and server-side mutation validation remain unchanged.
- Verification: client lint and production build passed with existing SweetAlert mixed-import and chunk-size warnings. Report range tests passed 3 tests, including outstanding PO quantity after a partial receipt. Targeted real auth DB test passed for same-current password rejection. Full auth DB suite still has the previously documented unrelated business-contact-email expectation mismatch; the new password validation test passes in isolation.

## Expanded Stock Status report (2026-09-30)
- Impact: inventory report API and Stock Status UI, category aggregation, replacement activity counts, filtered CSV export, existing product detail/PO and stock navigation. Read-only report; product stock, receiving, cash, permissions, notifications and audit writes remain on existing authoritative workflows.
- Success: current-stock summary, mutually exclusive stock distribution, category counts with product drill-down, low/out product details, critical items (<50% reorder level or zero), pending PO quantities, category rankings, and filtered CSV.
- Replacement activity: unique current catalog products linked to replacement requests in the selected report period, including pending/rejected activity; overlaps stock status and is excluded from the donut. Repeated requests do not inflate product counts. Historical products absent from the current catalog do not inflate category totals.
- Empty: shared SystemState distinguishes empty catalog from filter mismatch; reset/catalog actions. Empty attention and critical selections explained.
- Processing/error/recovery: existing cached report loader/error/retry and session handling retained; filters are local and preserve loaded data. CSV disabled for no rows; no new asynchronous mutation.
- Edge cases: default filters show all; labeled keyboard controls, count alignment with tabular digits, horizontal table scrolling, responsive grids, incremental product/category lists. Existing PO quantities account for partial receipts.
- Validation: client lint passed. Build and report regression tests recorded after execution below. Manual browser checks (mobile layout, keyboard navigation, download contents, drill-down and existing PO navigation) remain pending.
- Final automated verification: client lint and production build passed (existing SweetAlert mixed-import and bundle-size warnings only); server reportInitialRanges regression suite passed all 4 tests, including unique replacement-product/category reconciliation and outstanding PO quantities after partial receipt.

## Stock Status visual cleanup (2026-09-30)
- UI-only impact: compact filter controls, rectangular critical-item cards, aligned custom chart legend with counts/percentages and donut total, smaller panel spacing, separate heading count badge, readable drill-down separators and spaced back action.
- Stock calculations, filters, export and existing async success/empty/error/processing/recovery behaviors retained. Scoped CSS overrides global pill styling; controls wrap on smaller viewports and keyboard focus remains visible.
- Manual browser/mobile visual review pending. Automated lint/build results recorded below.
- Reference-layout refinement: reuse shared compact report cards/tables; five icon KPI cards, donut total plus aligned legend, explicit Apply Filters, All/Low/Out/Critical attention tabs, five-row product list with SKU/status badge/last movement, and two ranked category tables. Critical criteria and pending PO detail retained; exports use applied filters. Replacement activity remains separate from mutually exclusive donut slices to avoid double-counting products.
- Validation after reference refinement: client lint/build and all 4 report regression tests passed; existing build warnings only. Browser visual comparison and mobile interactions remain unverified.

## Stock Movement traceability and reporting periods (2026-09-30)
- Impact/write-path trace: receiving and manual stock adjustments save resulting stock and actor; POS saves resulting stock/reference; replacement completion saves resulting stock/REP reference, while older sales-based replacement handlers saved placeholder zero. This change reads those records; it does not change inventory, sales, receiving, cash, notifications or audit mutations.
- Success: one filtered movement collection feeds quantities, counts, chart, active products, rankings and log. Category/supplier/product-keyword/type filters are applied immediately. Preset/custom dates use business-day boundaries, including the complete final day. CSV contains the same filtered log.
- Details: timestamp, product/SKU, direction-aware quantity, previous/resulting balances, source/reason/notes, reference and processor. Ambiguous legacy replacement balances and unknown adjustment direction remain unavailable rather than invented. PO, sales and uniquely resolved replacement references link to existing source-detail routes; existing destination authorization applies.
- Rankings: stock-out ranking excludes administrative adjustments from operational totals; displays in/out/net/current/total. Low activity means 1-3 matching records, not 1-3 units. No/low movement includes actual latest activity through period end, including activity before the selected start. Unknown dates/days remain not recorded. On-hand values are current snapshots.
- Empty/error/processing/recovery: shared table empty states and cached-report loader/error/retry retained; invalid custom ranges rejected with HTTP 400; filters and input preserved. Export disabled without rows. No new mutation or duplicate-write risk.
- Edge cases: adjustment increases/decreases, unknown historical balances, full end-day boundary, historical inactive products, no activity, multi-year sparse trend dates, scoped source lookup, and ambiguous short replacement codes. Trend uses business date keys and peak is combined daily volume. Tables scroll horizontally on narrow layouts; styles reuse compact Inventory/Sales reports.
- Manual checks pending: browser/mobile layout, source route navigation with permissions/archived records, custom date controls, filtered CSV download, offline/session recovery. Automated validation recorded below.
- Automated verification: client lint and production build passed (existing SweetAlert mixed-import and chunk-size warnings); all 9 report server regression tests passed, including custom business-day boundaries, increase/decrease balance derivation, invalid dates, prior-period inactivity, and scoped PO links. git diff --check passed.

## Recent Movement Log spacing (2026-09-30)
- Presentation only: fixed column widths, 12px/14px cell padding, separate date/time lines, spaced SKU/reason metadata, matching right alignment for quantities and balances, horizontal scrolling on constrained screens. Existing data/filter/export/state behavior retained. Manual browser review pending.

- Validation: client lint and build passed; existing build warnings only. No server behavior changed.

## Movement log header and column correction (2026-09-30)
- Removed legacy five-column movement-table styling from the ten-column Recent Movement Log. Dedicated colgroup distributes space consistently; product and stock columns no longer inherit oversized percentage widths. Matching header/body alignment and intentional header wrapping; full details preserved with horizontal scrolling on narrow screens.
- Presentation only; existing loading, empty, error, filter and export behaviors unchanged. Manual browser verification pending.
- Movement View modal: grouped before/movement/after balance cards, readable two-column transaction fields, separate current inventory section, notes block and footer actions. Long references/emails wrap, modal body scrolls independently, narrow layouts stack fields, Escape closes dialog. Existing read-only data/source navigation preserved.
- Validation: client lint/build and diff whitespace check passed; existing build warnings only. Browser visual verification of the revised table/modal remains pending.

## Procurement Purchase Order Analysis (2026-09-30)
- Impact: report controller, procurement tab, receiving aggregation, filter-aware cache, CSV, existing PO deep links. Read path traced through PurchaseOrder (status/payment/amount), Receiving (per-product receipts), and existing PO detail route including archived records. No inventory, receiving, supplier payment, cash, notification or audit mutations introduced.
- Success: search/supplier/receiving/payment filters and selected creation-date period drive every procurement KPI, spend chart, supplier performance and PO report. Current receiving/payment status is explicitly labeled. Cancelled orders excluded from committed spend, included in total/status distribution when selected.
- PO detail rows expose expected/order date, amount, receiving/payment state, received units/progress, remaining units/items with expandable names, CSV and open-record action. Quantities sum receipts across partial deliveries and cap at ordered units per line; fully received legacy POs can use the recorded Received status when receipt quantities are absent. Unknown legacy ordered quantities show Not recorded.
- Delayed/outstanding and upcoming seven-day receipts use business calendar dates, excluding cancelled/received orders. Supplier lead time uses actualReceivedDate rather than administrative updatedAt; supplier list and charts derive from filtered orders.
- Empty: shared TableStateRow explains no matching POs; reset/period controls recover. Processing/error: existing cached report loader/error/retry/session handling retained; draft filters persist, applied filters enter cache key. CSV disabled for no orders. Read-only repeated actions have no business side effects.
- Edge/recovery: partial receipts, cancelled spend, filter combinations, no expected date, old receipt history, long PO references, horizontal table scroll and responsive panels. Existing destination permission checks apply when opening PO records.
- Manual checks pending: browser/mobile visual layout, expanded remaining items, CSV contents, PO detail navigation (including archived records), offline/session handling.
- Automated verification: client lint/build and diff whitespace checks passed (existing build warnings only); all 10 server report tests passed, including multi-receipt progress, combined procurement filters, consistent supplier spend/counts and cancelled-order exclusions.

## Live Purchase Order Watch (2026-09-30)
- Impact: Supply & Procurement Purchase Orders tab, existing receiving launcher, existing SupplierPayments flow, purchaseOrders/receivings cached reads. Positioned between KPI cards and full PO table; independent of list filters.
- Read/write trace: watch only reads current PO and per-item receipt quantities. Receive action uses existing server-authoritative receiving transaction; payment action opens existing permission-aware, confirmed, idempotent supplier-payment form. No new inventory, cash, audit or notification writes.
- Success: delayed-first priority, then partial/open orders and received-unpaid balances; per-PO dates/status/payment/amount/progress/remaining/day indicators. View opens exact PO; Receive preselects its outstanding lines; Process Payment opens that order's existing payment panel. Successful actions refresh shared data.
- Live refresh: PO and receiving reads refresh every 30 seconds while Purchase Orders tab is active and on window focus, with cached-query deduplication and offline/error handling; this is polling, not push delivery.
- Empty: shared SystemState confirms no orders need attention. Loading/error/retry/session behavior inherited from workspace reads; progress does not invent values for missing legacy lines. Background refresh has a contextual indicator. Excludes archived/cancelled and received-paid orders; partially received quantities are summed and capped, due-today is not overdue.
- Recovery/layout: existing mutations retain validation, retry keys and drafts. Show More and View All support long lists; View All clears table filters and scrolls to it. Table scrolls on narrow screens and long references wrap. Manual browser/mobile, payment permission, concurrent receiving/payment and source-modal scenarios remain pending.
- Validation: client lint/build passed (existing bundle warnings only); both watch unit tests and all 10 server report regression tests passed. Browser interaction checks remain pending.

## Generated insights display limit (2026-09-30)
- Inventory and Sales insight tables now start at 10 rows, retaining existing priority ordering before slicing. See More reveals the next 10 and disappears at the end; displayed/matching-total counts are shown.
- Changing the priority/demand filter or successfully generating a new result resets the limit to 10. Empty/error/processing/retry paths and generated data/summary counts remain unchanged; this is local presentation state only, with no server writes or calculation changes.
- Manual browser checks pending: 0/10/11/27 results, See More to exhaustion, filter reset, regeneration and detail actions.
- Validation: client lint/build and diff whitespace checks passed, with existing build warnings only. No server behavior changed; browser interaction checks remain pending.

## Per-product insight modal enhancement (2026-09-30)
- Inventory and Sales existing generated insight modals widened to 1180px with responsive two-column analysis/chart layout; retained priority/risk/forecast/history calculations and charts. Removed individual report export and bottom Close; plain upper-right X. Whole-report exports retained.
- Inventory adds clearly labeled 30-day-equivalent average of recorded POS sales over the observed report window, suggested order value (existing quantity x unit cost), concise data-derived AI Insight Summary, and latest seven product movement records from the selected report period. Missing history/balances are explicit; no synthetic transactions added.
- Shared contextual action selects stock correction, replenishment or product movement review. PO uses existing draft handoff with recommended quantity and product ID, validates supplier association, and loads current associated unit costs; user reviews before existing server-authoritative submission. Stock adjustment preselects product; movement review filters to its SKU. No new mutation endpoint or changed forecast formula.
- States/recovery: existing insight generation loading/error/empty flows remain; movement empty state uses shared TableStateRow. Missing supplier/multiple suppliers use existing PO choice flow. Existing permission checks, atomic receiving/stock/payment mutations, retry/idempotency safeguards retained. Narrow screens stack fields and scroll long tables.
- Pending manual checks: desktop/mobile visual match, chart resizing, X close, action routing with permissions/stale products, multiple supplier choice and PO review; no browser visual verification claimed.
- Validation: client lint/build passed with existing build warnings; both contextual-action tests and all 10 server report regressions passed. Final whitespace checks passed. Manual browser/PO routing checks remain pending.

## Sales Performance & Trend enhancement (2026-09-30)
- Impact: existing Sales Reports Performance tab, completed-sale aggregation, equivalent prior-period comparison, date series, transaction pagination and shared compact report styling. Read-only; sales/POS, cash, inventory, replacements, notifications and audit write paths unchanged.
- Retains existing navigation/design and transaction details. Replaces category/replacement KPIs with Net Sales, completed Transactions, Average Transaction Value, Items Sold (unit quantities) and Discounts. Percentages use equivalent previous calendar-day duration; missing/zero prior baselines are explicitly labeled instead of fabricated growth. Corrected previous-range off-by-one day count.
- Daily/weekly/monthly interval controls drive Net Sales, Transaction Count and Average Transaction Value charts from the same completed records. Summary exposes gross, discounts, net before VAT, VAT, recorded final totals (including applicable charges), transactions, units and average. Peaks use daily totals and include zero-sales calendar days; averages include every selected day.
- Transactions preserve existing columns/detail actions, use the completed records behind the charts, start at 10 and expand in batches of 10. Limit resets on period/custom-date change. Other report tabs retain their transaction scope.
- States: existing source loading/error/retry/offline/session handling retained; empty transaction table explains no data, zero metrics represent a successfully loaded empty period. No additional mutation or duplicate submission path. Long ranges use optional weekly/monthly chart aggregation; responsive grids/table overflow retained.
- Pending manual scenarios: desktop/mobile visual checks, date/interval controls, prior-period labels, transaction See More and detail modal, no-history and offline recovery.
- Validation: both performance calculation tests, client lint/build and whitespace checks passed; existing build warnings only. No server endpoint changed. Browser/manual scenarios remain pending.


### Review 23 — Sales Reports replacement and exchange cases
- Impact: read-only Sales Reports projection of Item Replacements plus legacy embedded sales; source permissions and existing replacement/stock/cash/audit write paths remain unchanged. No duplicate report dataset or migration is needed.
- Success: modern cases are identified independently of populated original sales; historical fallback uses case date and is suppressed when a modern source exists. Mixed cases containing exchange lines count as Exchange. Unique original sales are counted separately from case count.
- Filters: selected reporting period, type, and status drive case KPIs, breakdowns, activity, reasons, and records. Rate is filtered cases / completed sales in the same period (N/A without completed sales). Multiple recorded reasons may contribute to multiple reason groups.
- Processing/error/recovery: existing shared report loading and source-specific error/retry states retained; paginated source loader rejects incomplete pages; cached data retained with refresh error notice. Polling every 30 seconds while the tab is active and focus refresh update existing case data.
- Empty: no matches explain period/type/status selection; reset restores type/status and historical records remain available through the period selector.
- Edge cases: absent populated sale, historical case date, cross-period duplicate source, same-value different-product exchange, and mixed resolution cases covered by client regressions. First 10 records displayed; wide table scrolls horizontally. Pending item details explicitly marked Planned; recorded signed price difference shown without recomputing financial writes.
- Automated: client lint passed; six replacement projection/pagination tests passed; 21 server replacement workflow/report range tests passed.
- Manual still required: verify live historical data totals against Item Replacements, exchange settlement examples, narrow-screen layout, expired sessions/permissions, offline retry, and polling after a case status update. No browser verification claimed.


### Idle session warning — owner and employee accounts
- Impact: global authenticated browser UI, login initialization, cross-tab activity, and existing auth logout endpoint. No inventory, sales, PO, cash, or report calculations change. Existing logout revokes the token, clears cookies, updates lastActive, and writes its existing Logout audit entry.
- Owner/legacy admin: warning after 5 minutes; staff/employee: after 10 minutes. A further 60 seconds allows Continue Session or End Session. Activity only before the warning renews the deadline; Continue explicitly renews it afterward. No navigation or polling resets the timer.
- Success: Continue closes the dialog without unmounting the current form; successful logout removes auth identity and redirects to login. Only auth keys are removed, not offline transaction queues or other stored work.
- Empty: no guard without an authenticated identity. Processing: logout button disabled with in-flight duplicate protection via useAsyncAction.
- Error/recovery: failed/offline logout retains a blocking dialog and shared SystemState error, manual retry and reconnect retry. Does not claim server revocation succeeded while offline. Cookie remains server-valid until logout succeeds; this is a browser inactivity feature, not a new server idle-token policy.
- Edge cases: persisted absolute deadline survives navigation/reload and sleeping/background tabs; same-origin tabs share activity and explicit continuation. Native modal traps focus and blocks underlying UI; Escape does not dismiss it. A failed logout cannot be continued back into the app.
- Automated: lint/build passed (existing Vite bundle/import warnings); 3 timer boundary/sleep/reset tests passed. Auth database integration suite attempted but 17 tests skipped because RUN_AUTH_DB_TESTS opt-in is unset.
- Manual untested: full 5/10 minute waits, two-tab interaction, keyboard focus, offline logout/reconnect, pending POS writes at expiry, and device sleep/wake. Unsaved form changes can be lost on logout; warning explicitly states this.

- Idle timer configuration revision: owner, employee, and warning durations now use seconds in client/src/utils/idleSession.mjs. Both countdown and logout locking share WARNING_SECONDS; existing defaults and state/recovery behavior are unchanged. Browser timing checks remain manual.

### Shared horizontal action button � Purchase Orders and Product Catalog
- Impact: PO table and catalog desktop/mobile action triggers use the same ActionMenuButton component and catalog styling. Existing menu handlers, status visibility, receiving, cancellation, archive confirmations, permissions, records, calculations, reports, notifications and audit paths are retained; no mutation code changed.
- Success/processing/error/recovery: existing action workflows and feedback retained. Opening the menu remains synchronous. Empty lists continue to show their existing states without row actions.
- Edge cases: record-specific accessible labels, expanded state, visible keyboard focus and consistent 42px targets. Existing outside-click, positioning and menu dismissal remain intact; offline/session handling stays in the existing workflows.
- Manual pending: desktop/mobile visual comparison, keyboard activation, narrow-screen menu placement, status-dependent PO actions and offline/error recovery.
- Validation: client lint and production build passed (existing bundle size/mixed import warnings); all four server purchase-order-number tests passed. Manual browser scenarios above remain untested.

### Live Purchase Order Watch action menu correction
- The screenshot refers to Live Purchase Order Watch, whose inline View PO / Receive Items / Process Payment controls now use the same shared horizontal ActionMenuButton as Product Catalog. Watch menu IDs are distinct from the All Purchase Orders table to prevent duplicate portals for the same order.
- Existing view, receiving, and payment handlers and status visibility are preserved. No records, calculations, permission rules, reports, notifications, or audit writes changed. Menu closes before opening the selected workflow; existing success, processing, error and recovery states remain in those workflows. Existing empty watch state is retained.
- Watch button CSS excludes the shared trigger so catalog dimensions and appearance are preserved. Existing portal positioning and outside-click dismissal are reused.
- Validation: client lint/build passed with existing build warnings; four server PO-number tests passed. Manual desktop/mobile screenshot comparison, outside-click dismissal, receiving/payment navigation, offline recovery and expired-session scenarios remain untested.

### Live PO Watch header layout
- Impact: table header CSS only. Headers wrap at word boundaries; Actions has a reserved minimum width, stays on one line and is centered above the shared three-dot control. Horizontal scrolling remains available on narrow screens, and long record values retain their existing wrapping.
- Success, empty, error, processing and recovery behaviors remain unchanged; no data, permissions, calculations or server write paths changed. Server tests are not applicable to this CSS-only adjustment.
- Manual pending: desktop and narrow-screen visual confirmation with long supplier names and all ten columns.

### Supply & Procurement tab persistence on refresh
- Impact: Supplier Management, Purchase Orders and Receiving selection now comes from a validated tab URL parameter. Switching tabs preserves other query parameters and route state, and uses replacement navigation. Missing/invalid tabs fall back to Suppliers; refresh retains a valid selected tab.
- Dashboard shortcuts consume their navigation state and write the intended tab in the same navigation. Product/notification PO shortcuts still select Purchase Orders. Purchase-tab polling follows the URL-selected tab.
- No business mutation, report, permission, notification or audit write path changed. Existing success, empty, error, processing, offline/session and retry states remain intact. This preserves tab selection only; unsaved form contents are not persisted across refresh.
- Validation: purchase-order watch calculation tests passed (2). Browser refresh of all three tabs, dashboard/notification shortcuts, invalid query values and narrow/offline layouts remain manual pending.
- Final client lint and build passed (existing build warnings only). Server tests not applicable: navigation-only change; no server code changed.

### Shared tab persistence across the application
- Impact: shared useUrlTab hook for Stock Management, Inventory Status, Inventory Reports, Supply & Procurement, Sales Reports, Payments & Cash, Item Replacements, Settings and Notifications. Nested sales trend, procurement attention, DailySalesDashboard and notification dropdown tabs use separate query parameter names to avoid collisions.
- Success: selected tab is encoded in the URL and restored by refresh/direct links. Other query parameters and router state are preserved. Tab changes replace the current history entry; route back/forward reads the URL again. New base URLs without a tab retain their default landing view.
- Edge cases: allowed tab values are validated. Unknown values safely display the default. Settings retains permission-based fallback and permission-gated reads. Dashboard commands consume their state and write their destination tab in one navigation. Existing notification record links retain their IDs and select a default destination only when no tab was specified.
- Empty/error/processing/recovery: existing shared empty, loading, retry, offline and expired-session UI remains in each selected view. Refresh restores selection only, not unsaved form fields; replacement draft URLs reopen a fresh draft form. Tab switching causes no inventory, payment, sale, notification mutation or audit write. Existing record workflows and server permission boundaries are unchanged.
- Automated coverage: mocked browser tab-click/refresh checks across all nine main tabbed pages, query parameter preservation, invalid tab fallback, draft route, and nested chart/notification tabs in client/tests/tabPersistenceBrowser.cjs. Final execution results recorded below.
- Manual pending: restricted employee Settings tabs, mobile layouts, real dashboard/notification links, browser back/forward, offline/expired-session recovery and draft reload with real data. DailySalesDashboard and procurement attention sub-tabs have not been visually exercised. No server tests apply to this client navigation-only change.
- Final validation: client lint and production build passed (existing mixed-import and bundle-size warnings only). Browser regression passed all nine main page refresh cases, retained unrelated query parameters, invalid-tab fallback, replacement draft route, and independent nested chart/notification tab persistence; no browser page errors.

### Dashboard KPI card styling aligned with Stock Management
- Impact: dashboard KPI CSS only. Matches stock cards with 18px corners, 16px/18px padding, white background, border/shadow, 44px circular icon on the right, uppercase 12px labels, 25px values, and 13px supporting text. Responsive grid reserves readable widths and stacks on narrow screens; visible keyboard focus retained.
- Existing KPI calculations, permissions, routes, notifications, and all business write paths are unchanged. Success/empty/processing/error/recovery: existing loading skeleton, real zero values after load, unavailable labels, retry feedback, captions and trends are retained.
- Edge/recovery: long values can wrap and captions remain visible; asynchronous data and session/offline handling unchanged. Visual checks use mocked data, not production totals. Large currency values, unavailable-source layout and restricted employee accounts remain manual pending.
- Validation: lint passed; mocked browser checks passed at 1440px and 390px (all five cards, right-hand round icons, 18px radius, no card overflow). Screenshots inspected; final desktop grid retains all five cards in one row. No server tests apply to CSS-only styling.

### Dashboard card readability correction
- The initial two-column card squeezed values beside icons. Revised to three aligned rows: label/icon header, full-width value, full-width supporting text. Reduced header letter spacing and icon size, with responsive value typography. Currency no longer breaks mid-number; extreme values truncate visually with full text retained in DOM and title.
- Calculations, permissions, routes and asynchronous states remain unchanged. No server mutation changes; server tests not applicable.
- Browser verified at 1440px and 390px using an inventory value of PHP 15,014,465: all values fit without truncation, desktop value baselines align, and no browser errors. Desktop screenshot visually inspected. Extreme values beyond this fixture and restricted accounts remain manual pending.

### Sidebar toggle beside the brand
- Impact: Dashboard, Inventory, Sales, User Management and Settings layout shells share the revised sidebar header styling. Desktop collapse control now sits to the right of the logo and two-line company name in one flex row. The page header shows the reopen control only while the sidebar is collapsed. Mobile retains its header opener and brand-row close control, now with accessible labels.
- No records, calculations, permissions, notification or audit writes change. Existing sidebar preference persistence, navigation and page success/empty/error/processing/recovery states are retained. No async feature introduced.
- Edge cases: fixed-size toggle and logo plus non-wrapping brand text; existing mobile breakpoint and overlay dismissal retained. Stored-collapse reload, keyboard focus after collapse and print layout remain manual pending. Server tests not applicable to layout-only changes.
- Validation: lint/build passed (existing build warnings). Browser verified same-row logo/toggle alignment and collapse/reopen across all five layout shells; mobile drawer open/close passed. Brand header screenshot inspected.

### Plain sidebar brand toggle
- Removed the sidebar brand toggle border, background and hover shadow/movement. Retains the keyboard focus-visible outline, click target and existing collapse/reopen behavior across all shells.
- CSS-only: existing success/empty/error/processing/recovery, mobile layout, permissions and business writes unchanged. Server tests not applicable.
- Validation: lint/build passed (existing build warnings); browser computed-style checks confirmed zero border, transparent background, no shadow and unchanged hover. Keyboard-only and mobile manual rechecks pending.

### Scroll-up page header reveal
- Impact: shared ScrollRevealHeader used by Dashboard, Inventory, Sales, User Management, Settings and Notifications. No business records, calculations, permissions, notification mutations or audit writes change.
- Header initially scrolls away in normal document flow. Beyond its original height, upward scrolling reveals it at the viewport top; downward scrolling hides it. An 8px direction threshold avoids jitter. Returning to the top restores the normal header.
- A measured spacer preserves layout position, and ResizeObserver tracks header/content size so header actions and sidebar width changes remain aligned. Floating header remains below sidebar/modals. Hidden header and its dropdowns do not accept pointer events. Reduced-motion and print styles included; route changes reset observers and state.
- Success/empty/error/processing/recovery: existing page states, loaders, header actions, retry controls and offline/session behavior retained. No new async data flow or mutation. Initial page controls remain available at the top; upward scroll reveals them farther down.
- Automated browser regression: client/tests/scrollRevealHeaderBrowser.cjs checks natural initial scroll, down/up/down visibility, return-to-top restoration, and viewport width alignment on all six layout shells at desktop/mobile sizes, using mocked reads and extra test-only page height for empty lists.
- Manual pending: touch momentum on actual devices, reduced-motion/printing, active dropdowns while scrolling, keyboard-only navigation and modal interaction, real long lists and restricted accounts.
- Final validation: all 12 desktop/mobile layout scroll scenarios passed with no page errors. Final lint/build passed (existing bundle and mixed-import warnings). Server tests not applicable: client layout behavior only.

### Inline Create PO scroll recovery (2026-10-01)
- Reproduced on a 390px viewport: document height 1639px but wheel scrolling over the 1162px Create PO content left window.scrollY at zero. The content had overscroll-behavior: contain despite having no inner scroll range; body was not locked.
- Removed scroll containment only for the inline Create PO content. Page scrolling can resume at inner scroll boundaries on both steps; true overlay dialogs retain their existing background scroll locking. Form values, validation, duplicate submission protection, server PO/inventory/payment records, notifications and audit writes are unchanged.
- Success/empty/error/processing/recovery: all existing create states preserved; user can reach form controls by scrolling. No async feature added. Regression uses actual wheel input over the form at desktop/mobile widths rather than programmatic scrolling.
- Manual pending: touch momentum on physical devices, long product lists and review-step scrolling, nested supplier/confirmation dialogs. Server tests not applicable to this CSS-only fix.
- Validation: lint/build passed (existing build warnings); desktop 1440px and mobile 390px wheel-down/up regressions passed with no page errors.

### Receiving history column spacing
- Impact: Supply & Procurement Receiving tab table layout only. The Items Received column now has scoped fixed table sizing so Notes and Report stay near the item chips instead of floating far right on wide screens. Item chips still wrap within their cell and horizontal scrolling remains available on narrow screens.
- No receiving creation, purchase order status, stock movement, payment, notification, audit, permission, export or report logic changed. Existing loading, empty, search, error, retry and report modal states remain unchanged.
- Manual pending: physical mobile touch scrolling and production data with very long product names/notes. Server tests not applicable to a CSS-only table spacing change.
- Validation: client lint and production build passed (existing Vite mixed-import and bundle-size warnings). Mocked browser measurement at 1590px confirmed Items Received width is 487px, Notes starts immediately after it, chip-to-Notes gap is 12px, and no page errors occurred.

### Inventory Reports filter bar redesign
- Impact: Inventory Reports Stock Status, Stock Movement and Procurement filter bars now use Product Catalog-style search and dropdown controls with Reset only. Stock Status and Procurement filters apply immediately without an Apply Filters button; Stock Movement retains immediate filtering and adds the Products count header only on that tab.
- No inventory, stock movement, purchase order, receiving, supplier payment, notification, audit, export calculation or permission write path changed. Existing loading, empty, error, retry, offline/session, table pagination and export states remain unchanged.
- Manual pending: physical mobile touch dropdown scrolling and visual review with production-length supplier/category names.
- Validation: client lint and production build passed with existing Vite mixed-import and bundle-size warnings. Mocked browser regression passed for Stock Status, Stock Movement and Procurement: no Apply Filters button, dropdown selection updates labels, and Stock Movement shows the Products count header.

### Inventory Reports pill controls and alignment (2026-10-01)
- Scope: Stock Status, Stock Movement, and Procurement filter layouts. Search, dropdowns, selected menu options, and Reset use pill shapes; aligned grid columns wrap into two columns then one on smaller screens. Products heading remains exclusive to Stock Movement.
- CSS-only: calculations, records, permissions, notifications, audit logs and server write paths are unaffected. Existing success, empty, error, processing and retry states are preserved.
- Validation: client lint and production build passed (existing Vite bundle/import warnings); mocked browser filter selection checks passed across all three tabs without page errors. Server tests not applicable to CSS-only change.
- Manual remaining: physical mobile layout/touch, long supplier labels, and production-data visual review.

### Inventory Reports filter CSS conflict correction (2026-10-01)
- Root cause confirmed in browser: CompactReports.css forced 7px corners and 34/36px sizes, overriding report pill styling. Excluded filter-bar descendants from compact content rules and removed obsolete six-column/last-button overrides. Search height now matches 44px dropdowns and Reset; movement results occupy a separate row.
- Scope is presentation in Stock Status, Stock Movement and Procurement; existing success/empty/error/processing/recovery handling, calculations, records, permissions, notifications and audit paths are unchanged.
- Passed mocked browser checks: all three tabs have 999px control radii, equal 44px heights and matching row positions at 1500px; filter controls stay within viewport at 1100px; automatic filtering still works. Screenshot inspected for Stock Movement. Client lint/build passed with existing Vite warnings. Server tests N/A.
- Known constrained-layout limitation: at 390px with sidebar expanded, the existing page shell leaves insufficient report width; mobile-shell behavior and physical touch remain unverified and require separate follow-up.

### Inventory Reports dropdown consistency and toolbar cleanup (2026-10-01)
- Reused report dropdown renderer for Report period; selection still refreshes report query and clears applied custom dates. Custom date validation and Apply dates workflow remain intact. Menus close on outside pointer or Escape.
- Removed individual option borders, aligned menu left edge with trigger, restored normal font weight and amber selected-option highlight. Movement count is a compact label beside Products rather than a full-width bar; filters occupy one dedicated aligned row with responsive wrapping.
- Read-only reporting scope: no mutations, permission, notification, audit, or calculation changes. Existing loading/content preservation, empty, error, retry and custom-date recovery paths remain in place.
- Validation: lint/build passed with existing Vite warnings; mocked browser verifies filter selection, 44px aligned pill controls across three tabs and viewport bounds at 1100px. Physical mobile/expanded sidebar and real-data custom-date recovery remain manual checks.

### Procurement reference layout redesign (2026-10-01)
- Scope: read-only Inventory Reports Procurement tab. Six KPI cards (spend, total, pending, partial, received, delayed), paired spend/status charts, payment/supplier charts, PO report, delayed/upcoming tables and ranked supplier performance. Existing automatic filters, CSV export, owner-scoped PO navigation, custom report periods and real server totals are retained. Reference-only growth percentages are not fabricated.
- Table presentation shows received/remaining percentages from server progress; quantity detail remains in tooltips and CSV. Status colors distinguish partial receipts; dates omit time. Supplier list supports See More.
- Success: filter results update consistently. Empty: existing table states plus explicit empty spend/supplier charts. Processing/Error/Recovery: existing cached-query loading, retained content, retry and session handling unchanged. No financial/inventory mutations, notification or audit changes. Long values wrap and wide tables scroll locally; responsive cards/charts stack.
- Validation: mocked browser filter checks, six-card/four-chart assertions and screenshot inspection completed. Relevant server reportInitialRanges suite passed all 10 tests, including procurement filter/progress/spend consistency. Client lint/build checked; existing Vite bundle warnings remain.
- Manual remaining: real production-sized supplier labels, physical mobile/expanded-sidebar shell, export download and PO navigation end-to-end. Prior-period growth requires source data before it can be displayed.

### Procurement large-value presentation refinement (2026-10-01)
- Compact million/billion currency formatting in spend KPI and chart scales prevents broken digits and clipped axis labels; full amounts remain in titles, chart tooltips and exports. Short month/day ticks avoid crowded dates.
- Supplier spend now uses aligned name/track/value rows with proportional bars and full-value titles. Cards and donut legends have tighter spacing and responsive layouts. No server calculations, records, permissions, notifications or audit writes changed.
- Existing loading, error/retry, empty and filter recovery states retained. Large-value browser fixture (100,026,413) verified single-line KPI without overflow, supplier rows, and working filters; screenshot inspected. Client lint/build passed with existing Vite warnings. Server logic unchanged; relevant report suite passed in preceding change.
- Remaining manual: physical mobile, real-data mixed currencies (if supported), and long supplier titles on touch devices.

### Shared dashboard and inventory summary card styling (2026-10-01)
- Added shared summary-metric-card treatment and stylesheet for Dashboard, Stock Management, Inventory Status, supplier/PO summaries and Inventory Reports summary/status/movement/procurement/value tabs. Product Catalog has no overview KPI row; its product-detail panels remain detail views.
- Rounded white surfaces, subtle shadows, uppercase muted labels, large values, descriptive subtitles and circular right-side icons follow the supplied reference. Responsive minimum-width grids wrap extra cards instead of squeezing amounts. Existing status colors and click handlers retained.
- Presentation only: no calculations, writes, permissions, notifications, exports or audit effects. Existing success/content, loading, error/retry, empty and recovery flows retained. Focus outlines preserved; long values can wrap rather than overflow.
- Validation: client lint/build and mocked Procurement large-value/browser filter regression checks. Manual remaining: production data visual review across all modules, physical mobile, extreme currency values and keyboard card navigation.

### Content-sized summary cards (2026-10-01)
- Dashboard/inventory shared summary cards: removed forced 146px minimum height; reduced padding to 16px, icons to 32px, values to 20-24px, captions to 12px, and grid gap to 14px. Minimum grid column width is now 220px. Rows still stretch consistently to their longest content.
- CSS-only; existing calculations, actions, permissions, records and all async success/empty/error/processing/recovery paths unchanged. No server tests required. Client lint/build and existing mocked large-value browser checks used. Manual remaining: production labels on every module and physical mobile.

### Five-card Inventory Reports rows (2026-10-01)
- Summary, Stock Status and Stock Movement KPI grids use five equal columns from 1100px viewport width, with 12px gaps. Smaller screens retain responsive wrapping. Other modules are unchanged.
- CSS-only: no calculations, records, permissions, notifications, audit or asynchronous state behavior changed. Existing success, empty, processing, error and recovery paths retained.
- Validation: client lint/build; mocked browser checks assert five cards share one row without viewport overflow at 1500px on each affected tab. Physical mobile and extreme production labels remain manual. Server tests N/A.

### Stock distribution/category panel alignment (2026-10-01)
- Stock Status overview panels stretch to equal height. Category footer shows visible/total categories and a right-aligned See More pill (increments by five). Eye actions use the existing category product drill-down and reset its visible limit.
- Read-only presentation/navigation; no inventory writes, calculations, permissions, notifications or audit changes. Existing count actions and asynchronous states/recovery retained; small screens still stack panels.
- Client lint/build passed; browser regression checks cover report filters and five-card rows. Additional mocked browser checks measure equal panel heights and click the category eye action. Production category counts and physical mobile remain manual.

### Compact stock overview spacing (2026-10-01)
- Reduced category table cell padding and count/action button heights to keep the paired distribution/category panels compact. Category rows scroll locally above 240px after See More, preserving equal panel heights without expanding the distribution card with empty space.
- View action unchanged per user clarification. CSS-only: no record, calculation, permission, audit or async success/empty/error/processing/recovery changes.
- Validation: client lint/build and mocked equal-height/category-action browser regression. Physical touch targets and production long category names remain manual checks. Server tests N/A.

### Recent Movement Log processor full names (2026-10-01)
- Report read path now resolves legacy movement emails to full names using an owner-scoped batched User lookup. Saved performer names take precedence; missing/deleted users display Name unavailable instead of email. Original email remains in the separate metadata field. Report cache version bumped.
- Same resolved name flows to movement log, search, CSV, details and product movement history. No historical records or inventory/financial write paths changed; permissions remain owner scoped and notifications/audit unchanged.
- Success: names resolved; empty: no extra lookup for no relevant movements; processing/error/retry: existing report query behavior; edge/recovery: deleted users retain honest fallback and saved historical names are preserved.
- Validation: 11 reportInitialRanges server tests passed, including name resolution, saved-name precedence, missing-user fallback and owner filter assertion. Client lint/build not applicable (no client edits). Manual remaining: production legacy accounts and report refresh after server reload.

### Product insight modal revision across Inventory and Sales Reports (2026-10-01)
- Widened shared modal to 1440px (viewport bounded), reduced chart spacing, and placed existing risk/demand and recent-sales charts side by side on desktop. Recommendation/action precede summary and product details. Inventory top section retains stock risk, forecast demand and reorder quantity; five metrics show stock, reorder point, monthly sales, cost and order value. No product picture or per-product Generate Report/bottom Close buttons; plain top-right X retained. Sales shares layout and now includes available supplier/stock/reorder/cost information.
- Action path traced: shared helper -> navigation state -> Supply & Procurement prefill effect -> live product/supplier association lookup -> editable product, quantity, supplier and unit price -> existing reviewed submit API. No automatic submission or business-write changes. Adjustment and movement recommendations retain their existing contextual workflows. Invalid/nonfinite quantity and missing product IDs cannot launch invalid PO actions.
- Success: contextual action opens existing workflow. Empty/missing data: retained chart empty states, missing metadata labels, disabled unresolved product action. Error/processing/recovery: existing generation cooldown, retry and source-query states retained; forecast action is read-only until the user submits the destination form. Supplier ambiguity remains reviewable in the existing PO form. No permission, audit or notification write changes.
- Validation: client lint/build; two insight action tests; mocked browser checks passed for BOTH Inventory and Sales generated-insight View actions, wide dialog, two chart cards, no product image/Generate Report/footer Close, and correct product/quantity/supplier PO navigation state. Inventory screenshot inspected. Unit cost lookup inspected in existing PO prefill code.
- Manual remaining: real-account final PO creation, physical mobile, ambiguous/inactive supplier selection and full production forecast time series. Existing charts retain their source metrics; no synthetic daily demand/stock series was invented to mimic the reference image.

### Generated insight reference grid correction (2026-10-01)
- Replaced nested vertical story/chart arrangement with explicit reference rows: recommendation + demand/stock projection; product information + risk/demand chart + sales history; movement log + AI summary. Shared by Inventory/Sales, without product image; mobile stacks. Removed duplicate empty sales plot when no recent data.
- Added a shared display-only demand/stock projection using total forecast divided evenly across the horizon, clearly labelled as assuming even demand/no incoming stock. Existing forecast totals and PO suggestions are unchanged; chart does not write inventory or financial data. Existing empty/error/recovery and contextual PO review workflows preserved.
- Validation: client lint/build passed; mocked Inventory and Sales modal/PO-handoff browser checks passed; Inventory screenshot inspected. Existing generation source data remains authoritative. Manual remaining: real-data mobile, final PO submission, and detailed per-day forecast validation (not claimed; chart is an explicitly labelled projection).

### Insight product details, recommendation copy and sales bars (2026-10-01)
- Inventory Product Information now includes SKU, category, current stock/unit, reorder point/unit, unit cost and supplier. Sales adds category alongside its existing stock/reorder/cost/supplier metadata.
- Recent Sales History uses blue bars in both generated-insight modals, preserving historical source data, tooltip and no-history state. No changes to risk charts or underlying report calculations.
- Shared next-step wording uses generated quantity, horizon, demand and current stock: concise restock instruction plus factual reason. Zero forecast demand describes restoring target stock rather than claiming a forecast shortage. PO action uses that same recommended quantity; non-procurement action routing retained.
- Validation: client lint/build passed (existing Vite warnings), Inventory and Sales mocked dialog/PO-handoff checks passed, and three action tests passed including nonzero/zero forecast wording. Manual remaining: production histories with many bars and physical mobile. Server tests N/A; no backend mutation, permission, audit or notification changes. Existing success, empty, processing, error and recovery paths retained.

### Bullet AI insight summary with sparkle icon (2026-10-01)
- Shared InsightSummary component gives Inventory and Sales generated product insights a blue/purple four-point sparkle heading and compact factual bullets. Inventory covers stock/reorder/forecast coverage, recorded monthly sales, risk and recommended order quantity/value/supplier; Sales retains sales-specific demand, revenue and confidence rather than relabelling confidence as stockout risk.
- Missing sales history is explicitly labelled, unknown suppliers omitted, and non-procurement actions keep their relevant guidance. No invented consistency or urgency assertions. No mutation, calculation source, permission, audit or notification changes; existing asynchronous states and recovery retained.
- Validation: client lint/build and mocked Inventory/Sales modal and PO action browser checks. Manual remaining: production long supplier names and visual review at mobile sizes. Server tests N/A (presentation only).

### Compact insight modal, swapped panels and background scroll lock (2026-10-01)
- Summary now occupies the upper-left recommendation position; Recommended Next Step moves to the lower summary position and includes a pink warning-icon tile. Both report modals now cap width at 1180px and height at 90dvh.
- Shared lifecycle hook locks the actual modal ancestor scroll containers (including body/root) and restores prior inline overflow values on close/unmount. Modal overscroll is contained so wheel/touch boundary scrolling does not propagate to the report page.
- UI-only: no calculations, records, permissions, audit or notification changes. Existing loading/empty/error/action handling remains; scroll restoration is the recovery path on close/navigation.
- Validation: client lint/build passed; mocked Inventory and Sales browser checks confirm width cap, warning icon, hidden ancestor overflow, stable background scroll positions after wheel events, and working PO navigation. Physical touch/trackpad and concurrent nested modals remain manual checks.

### Insight movement table readability (2026-10-01)
- Movement log uses a 780px minimum table width with local horizontal scroll, nonbreaking headers/numeric cells, and separate date/time lines. Raw 24-character database references display first/last six characters with an ellipsis; full original reference remains in title/accessibility label and source data. Other reference formats remain intact with visual ellipsis only when needed.
- UI-only, no identity/record mutation, calculation, permission, notification or audit changes. Existing modal scroll containment and empty/loading/error/recovery handling retained.
- Validation: client lint/build and mocked compact Inventory insight/scroll-lock/PO-handoff browser check. Manual remaining: physical touch access to long reference and production long performer names. Server tests N/A.

### Sales generated insight balanced layout (2026-10-01)
- Sales-only modal now uses paired columns: summary/projection, equal-width demand/history charts, then compact two-column product details beside recommendation. Removes the oversized full-width recommendation and tall detail column stretching the charts. Chart inner shadows/backgrounds removed; small screens retain stacking.
- CSS-only; report numbers, actions, records, permissions, notification/audit paths and asynchronous success/empty/error/processing/recovery behavior unchanged. Existing scroll lock preserved.
- Validation: client lint/build; Sales mocked browser checks passed for modal width, icon, background scroll containment and PO handoff. Scrolled modal screenshot inspected. Physical mobile and production long text remain manual checks; server tests N/A.

### Sales insight forecast width (2026-10-01)
- Sales modal summary/forecast row now spans 3/7 of ten grid tracks (30/70); other paired rows keep equal widths and mobile stacking remains. CSS-only: no business records or async state changes. Client lint/build and Sales modal/scroll/PO browser regression checked. Physical mobile remains manual; server tests N/A.

### Sales next-step guidance expansion (2026-10-01)
- Added concise contextual bullets beneath the Sales recommendation: forecast/current-stock comparison and action-specific review guidance for purchase, adjustment or movement. Missing stock is labelled for verification; no invented stock count. Existing action and draft handoff unchanged.
- UI text only; all success/empty/error/processing/recovery paths, calculations, records and permissions unchanged. Client lint/build and Sales modal/PO-handoff browser regression checked. Manual remaining: long translated text and physical mobile. Server tests N/A.

### Sales insight panels swapped to equal widths (2026-10-01)
- Recommended Next Step now sits beside the forecast in the upper content row; AI Insight Summary sits beside Product Information below. Both rows use equal five-of-ten column spans (50/50); mobile stacking retained.
- CSS-only: no data, actions, permissions or async state changes. Validation: client lint/build and Sales modal/scroll-lock/PO handoff browser regression. Physical mobile remains manual; server tests N/A.

### Dashboard/Sales sidebar transition consistency (2026-10-01)
- Chart-heavy Dashboard and Sales Reports now have explicit expanded desktop content width instead of an auto-to-100% width transition. Collapsed width follows existing shared sidebar timing. Responsive chart resize updates are throttled via 50ms ResponsiveContainer debounce to reduce repeated chart redraws during the animation.
- Layout/read-only: no data, permissions, notifications, audit or async state changes. Mobile CSS unaffected; sidebar persistence and open/close handlers retained.
- Validation: client lint/build passed; mocked browser toggles on Dashboard/Sales verify content width changes by sidebar width, stays within viewport, and restores initial geometry on reopen without page errors. Manual remaining: perceived smoothness/frame timing on production data and lower-end devices; no FPS claim made. Server tests N/A.

### Inventory insight matches Sales 50/50 layout (2026-10-01)
- Inventory recommendation/forecast now occupy equal-width upper columns; product information/AI summary share the lower row, with paired charts between them and movement history full-width below. Expanded next-step bullets explain forecast/stock/reorder context and action-specific review steps. Small screens stack.
- UI-only: calculation inputs and PO/adjustment/movement actions unchanged; no record, permission, notification or audit changes. Existing async and scroll-recovery paths retained.
- Validation: client lint/build and mocked Inventory compact modal/scroll containment/PO handoff checks. Physical mobile/long production labels remain manual; server tests N/A.

### Inventory report donut tooltip positioning (2026-10-01)
- Shared outside-ring tooltip positioning applied to Summary, Stock Status, Procurement status/payment and Inventory Value pie charts, following Dashboard behavior. Tooltips can escape chart bounds and fall back above/below the ring near viewport edges; center counts remain separate.
- Display only, no data/calculations/permissions/audit effects. Existing empty/loading/error/recovery behavior unchanged. Client lint/build and stock-panel browser regressions passed. Physical touch and long category-label tooltip sizing remain manual checks; server tests N/A.

### Keep report pie tooltips inside their cards (2026-10-01)
- Outside-ring tooltip placement now checks its enclosing section boundaries, preferring right/left then top/bottom free space inside that card instead of the viewport. Shared across Inventory Reports pie charts; count and source data unchanged.
- CSS/positioning only: all async states, records, permissions, audit and notification behavior unchanged. Client lint/build and mocked hover checks cover center non-overlap and card containment. Physical mobile and long tooltip content remain manual; server tests N/A.

### Pie tooltip follows hovered side (2026-10-01)
- Inventory Reports tooltip placement now prioritizes the pointer side and follows its vertical position like Dashboard. At a card edge it tries above/below near the pointer before the opposite side, preserving card bounds and avoiding center count bounds.
- Read-only UI change; all asynchronous states, source values, permissions and records unchanged. Client lint/build and mocked tooltip card-boundary/center-overlap checks used. Manual remaining: physical touch and unusually long tooltip text. Server tests N/A.

### Allow pie tooltip outside card (2026-10-01)
- Per updated user preference, tooltip follows hovered slice outside the card and is constrained only by viewport bounds. Pie-card overflow is visible and hovered cards receive stacking priority; center avoidance remains.
- Display-only; no data/permission/write or async-state changes. Client lint/build and mocked tooltip center-overlap regression checked. Manual remaining: physical mobile and unusually long labels. Supersedes prior card-boundary requirement; server tests N/A.

### Pie tooltips above sidebar (2026-10-01)
- Inventory report pie tooltips now render into document.body via Recharts portal, with fixed viewport coordinates and z-index 2000 above sidebar/header. Pointer events remain disabled; outside-ring positioning retained. This avoids ancestor clipping and stacking contexts.
- Presentation only; no records, calculations, permissions or async-state changes. Client lint/build and mocked portal positioning/center overlap checks used. Physical mobile/scroll-while-hovering remains manual; server tests N/A.

### Sales Performance Trend panel spacing (2026-10-01)
- Scope: Performance & Trend chart, summary, peak, and transaction panel layout only. Removed inherited minimum panel height and grid stretching; chart plot height remains 240px. No calculation, record, permission, notification, audit, or downstream mutation changes.
- Verified: mocked browser at 1440/768/390px; chart, summary, and peak cards fit content with normal bottom padding. Existing success, empty, processing, error, and recovery rendering retained.
- Manual pending: live-data visual review; offline/expired-session/retry paths were not rerun for this CSS-only change. Server tests not applicable.


### Performance chart and summary alignment (2026-10-01)
- Paired Performance Trend cards stretch equally; chart plots fill remaining card height with a 240px minimum. Mobile stacked charts remain compact. Scope is presentation only; calculations, records, permissions, notifications, audit and downstream workflows unchanged.
- Browser verification with mocked data passed at 1440px and 768px (equal card tops/heights and expanded chart), and 390px (240px stacked chart). Existing success/empty/error/processing/recovery handling retained. Live-data, offline and expired-session scenarios not rerun. Server tests not applicable.


### Sales Product & Category paired panels (2026-10-01)
- Top Products by Net Revenue and Revenue by Category now share an equal-width desktop row; stack below 850px. Presentation only; no changes to calculations, records, permissions, notifications, audit or downstream workflows. Existing success/empty/error/processing/recovery content and filter actions retained.
- Mocked browser checks passed at 1440/1100px (same row, equal widths) and 390px (stacked). Live-data visual review and offline/session/retry scenarios not rerun; server tests not applicable.


### Paired revenue panel readability (2026-10-01)
- Replaced cramped product chart labels with ranked horizontal bar rows and visible exact revenue; bars relative to top product, category percentages unchanged. Compact matching headers, right-aligned Top filter, and consistent row styles. No business calculations or write paths changed; existing empty/error/loading/recovery handling retained. Manual live-data and offline/session checks pending.


### Replacement record table readability (2026-10-01)
- Sales Reports only: explicit column widths with horizontal scrolling, sticky View action, shorter item headings, separate item/quantity rows. Business data, calculations, permissions, mutation paths, notifications and audit unchanged. Existing empty/loading/error/recovery states retained. Manual pending: populated long-item rows, horizontal scrolling/action click, mobile, offline and session recovery. Server tests not applicable.


### Unified Transactions live view (2026-10-01)
- Impact: read-only MongoDB transactions view and GET /api/transactions replace the Transactions page's three-source fetch. Sources remain sales, purchaseorders, supplierpayments, completed replacements and exchange settlements. No stock/cash mutations or write paths changed; no new notifications/audit business entries. Existing owner/staff sales and exchange visibility retained; view credentials in Atlas/Compass must be scoped separately. Supplier payments have an explicit label and negative amount; PO commitments remain separate from sales revenue.
- Success: 277 rows in configured LOCAL database view; real controller read verified owner scope. Empty pre-existing transactions collection preserved as transactions_empty_backup_1790838648679. Atlas deployment not executed; updated server provisions the view on connection and retries on endpoint read.
- Empty/error/processing/recovery: one validated feed; shared loading, filtered-empty, empty-history and retry states retained. Database errors never return empty success; concurrent deletion returns 409. Existing content remains via query cache; reconnect and mutation invalidation refetch. API is GET-only and source changes appear on next query.
- Tests: 7 view/scope tests including real isolated MongoDB source update/delete, refunds, completed-only exchange, read-only rejection and idempotency; 5 API tests cover 401/403, tenant scope, empty, setup failure/retry, stale source and receipt payload. Full server suite: 243 passed, 96 skipped (3 gated Mongo tests separately passed). Browser mocked unified feed, sale detail, deep link, empty/error/retry passed. Manual pending: Atlas credentials/setup, real-user offline/expired-session recovery and very large histories. Read timeout is 20 seconds; all rows currently loaded to preserve global metrics/export/filter behavior.


### Account security active sessions (2026-10-01)
- Impact: login issuance, authenticated requests, own-account session list/revocation, User.loginSessionVersion, ActiveSession TTL records, RevokedToken and Auth audit entries. Trusted-device authorization remains independent. No inventory, sales, PO or cash side effects; no notification changes. Pending transactions-view changes retained; push held at user request.
- Tracking: new logins register hashed token identity before cookie issuance; existing authenticated sessions register on next request. Device/IP come from request metadata, activity updates at most once per minute per token; location is explicitly Unknown (no geolocation lookup). Expired, logged-out and password-reset sessions are excluded. No raw tokens/digests exposed in list API.
- Sign-out: own-session deletion + token revocation + audit are one DB transaction. All-session revocation increments a separate login revision, deletes prior session records and audits atomically; includes untracked older tokens and leaves trusted devices intact. Retry is idempotent. Current-session success clears cookie and navigates to login. Failed confirmation retains UI with refresh/retry.
- UI: Active Sessions below Account & Security, above existing Trusted Devices. Current badge, device details, IP, activity, individual and all-session actions with confirmation. Shared success/empty/error/loading states and duplicate-click guard. Previous session list retained on recoverable refresh errors; 401/403 clears sensitive display. Mobile wraps long device strings.
- Verification: lint/build passed; full server unit suite 243 passed (gated integration suites skipped), six real isolated-DB session tests passed including owner scope, current/other session revocation, all-session invalidation, trust retention, expired credentials and audit-failure rollback. Desktop browser session listing/error recovery/confirmation/removal/logout passed. Manual pending: deployed proxy IP accuracy, geolocation intentionally unavailable, full offline/session-expiry UI run and production deployment.

- Follow-up: Active Sessions browser checks passed at both 1440px and 390px, including current-session marker, retained list on failure, retry, confirmed remote sign-out, and all-session redirect. Trusted-device integration test access tokens now include expiry like real issued tokens.


### Owner-only permanent purchase order deletion (2026-10-01)
- Scope: separate DELETE /procurement/purchase-orders/:id/permanent; existing Archive unchanged. Requires owner account, exact PO number, updatedAt confirmation and reason. Deletes unreceived PO and reconciled-to-PO same-day payments only when cash day is open. Receiving/stock history, historical payments, closed/missing cash day, linked legacy cash adjustments or inconsistent payments block with Nothing was deleted. These cases remain available for Archive and accounting review; no stock reversal is attempted.
- Transaction: serialize via PO revision and cash-opening revision; delete supplier payments/PO, preserve DeletedPurchaseOrder snapshot+result for idempotent retry, resolve source notifications, write audit. Audit failure rolls back all writes. Source view removes deleted rows automatically; shared client invalidation refreshes reports/cash. Inventory report Redis key includes latest deletion receipt so stale pre-delete reports are not reused.
- UI: owner-only Delete permanently action; PO confirmation then reason/paid amount disclosure. Shared async guard, loader, retained reason/errors on failure and success notification. No real source PO was deleted during implementation. Local isolated DB tests passed for unpaid/paid deletion, repeats, receipt blocks, stale/scope checks, historical/closed cash blocks and audit rollback. Desktop mocked UI passed for wrong PO confirmation, blocked deletion preserving input and retry success. Manual pending: production deletion and concurrent receipt/payment race, mobile review.

- Follow-up verification: mocked deletion UI passed at 1440px and 390px after closing action menu before confirmation; full server suite 243 passed/108 skipped, with six gated deletion integration tests run separately and passed. Lint/build checked after final UI fix.


### Superseding PO deletion with history visibility only (2026-10-01)
- User selected option 1: hide exactly PO-2026-6EB41E8DBFB54F0EBA1AB9379D9B457D and PO-2026-A8E1EF6DE98D43D3B462FDF49AA4A156 from Transactions and Cash Ledger. Removed the unpushed permanent-deletion implementation above; no original records deleted. Exact references are configured in server/utils/historyVisibility.js, not a general long-ID filter.
- Transactions live view filters only matching PO/payment rows. Cash response filters completed ledger output, preserving all calculations and running balances; exports share visible rows. Ledger discloses hidden history when applicable. Source POs/payments, stock, cash balance, reports, permissions and existing audit history unchanged; no mutation or deletion endpoint added.
- Existing async success/loading/empty/error/retry behavior retained. Unit checks cover exact scope, no source mutations and unchanged cash accounting. Local view updated; selected references were not present locally (277 rows unchanged). Atlas not accessed/deployed; source effects must remain unchanged after deployment. Previous permanent-delete QA entry records a superseded implementation, not available functionality.


### Notification badge number alignment (2026-10-01)
- Shared NotificationBell badge now uses explicit flex centering and border-box sizing so single/double-digit and 99+ counts stay centered vertically and horizontally. Presentation only; notification counts, fetching, permissions, audit and async success/empty/error/loading/recovery behavior unchanged. Server tests not applicable. Live browser visual check pending.


### Receive Items future date/time restriction (2026-10-01)
- Impact: Receive Items date picker/submission and createReceiving server boundary. Existing today-only lower bound retained; max date today and explicit date/time <= now enforced. Browser sends ISO timestamp with timezone; server uses business date for lower bound. Guard precedes transaction and prevents invalid PO receiving, product stock, stock movement, supplier payment, notification and audit side effects. Existing idempotent receipt replay precedes new-date validation.
- Existing success, empty, loading and recovery preserved; invalid submission retains form and shows contextual error. Five server tests passed: future date, future same-day time, valid current time, Philippine midnight crossing UTC date, and past-day rejection. Lint/build checked. Manual pending: live date picker and deployed client/server clock differences; no real receiving created.


### Inventory Status modal condition label (2026-10-01)
- Removed the condition badge (New/Replaced/Damaged) beside the stock status in the shared product details modal for all stock statuses. Presentation only; condition data, exports, stock calculations, permissions, audit and async states unchanged. Manual visual check pending; server tests not applicable.


### Vercel Transactions read availability (2026-10-01)
- Public production API route responds 401 without credentials, confirming route reachability; authenticated production logs unavailable. Found that every GET depended on view creation/collMod and failed on conflicting namespace or restricted Atlas DDL permissions. Removed that dependency: GET executes identical live-view pipeline directly against source collections with tenant filters on every branch and existing staff visibility. Existing transactions namespace untouched; source records/accounting unchanged; exact hidden-reference exclusions preserved.
- Regression covers blocked DDL permissions, tenant scoping, empty/error/retry, receipt payload and stale source handling. Actual authenticated Vercel verification remains pending deployment. Existing UI processing/recovery states retained.

- Validation: client lint/build passed (existing bundle warnings); full server suite 251 passed / 102 gated skipped; isolated MongoDB view integration 7 passed; read-only local controller probe returned 8 rows successfully. Authenticated production verification remains pending.

### Transaction supplier and recorder layout (2026-10-01)
- Supplier/customer and recorder now use the existing date-time vertical layout; PO and supplier-payment recorder appears below supplier with muted styling. Presentation only: calculations, source records, exports, permissions, notifications and audit entries unchanged. Existing loading, empty, failure/retry, offline/session states retained; missing recorder remains Not recorded. Manual desktop/mobile visual verification pending; server tests not applicable (no server changes).

### Sales performance interval control (2026-10-01)
- Compact 40px pill select with aligned label, inset chevron and keyboard-only focus indicator. Native selection/keyboard behavior retained; Daily/Weekly/Monthly calculations and all async/recovery states unchanged. No database, permission, report data, notification or audit changes; no server tests applicable. Manual browser verification pending.

### Catalog-style report filters (2026-10-01)
- Chart interval and replacement Type/Status now use Product Catalog dropdown classes, selected checkmark and custom menu. Outside-click, blur and Escape dismiss; keyboard Tab/Enter selection retained with trigger focus restored. Existing setters, reset, report calculations and async/recovery states unchanged; no server mutation or permission impact. Supersedes native interval styling above. Manual visual/keyboard checks pending.

### Performance Trend KPI alignment (2026-10-01)
- All five metrics use shared report KPI markup instead of legacy stat cards: consistent white cards, visible icons, aligned header/value/comparison rows, responsive five/three/two columns. Financial values/calculations and async states unchanged. No source mutation, permissions or downstream changes; server tests not applicable. Manual browser verification pending.
- Final validation for supplier layout, catalog-style filters and performance KPI cards: client lint and production build passed; existing bundle-size/SweetAlert import warnings remain. Manual browser checks remain pending.


### Receiving date/time range (2026-10-02)
- Accept PO creation timestamp through now, including previous days. Calendar minimum follows selected PO; submission and transactional server checks enforce exact time. Minute-only entry must be at or after creation. Missing creation timestamps block receiving.
- Impact traced: receiving, stock movements, PO completion date, date-based reports, optional payment, notifications and audit. Existing atomic stock/payment writes, permissions and idempotent replay retained; selected business timestamp flows to receipt, movement and notification.
- Success: existing receipt/PO confirmation. Empty: existing no-PO/no-match states. Error/recovery: preserve inputs, explain range errors before writes. Processing: existing duplicate guard/busy state. Edges: past days, earlier same-day time, future time and missing/stale PO; authoritative server validation retained. Shared offline/session/permission handling unchanged.
- Validation: 9 receiving tests passed; 40 integration tests environment-gated/skipped. Manual calendar/time selection, midnight rollover, narrow layout, offline/session and backdated report/payment scenarios pending.
- Client lint and production build passed; existing bundle-size and SweetAlert import warnings remain.
- Follow-up validation: enabled isolated local MongoDB replica-set tests; all 50 receiving/unit and functional integration tests passed, including backdated receipt/movement timestamps, rejection before stock writes and idempotent replay. Headless Edge with mocked API passed calendar minimum, allowed prior-day selection and pre-creation rejection at 1440px and 390px. Real-session UI submission, midnight rollover and offline/session manual checks remain pending.

### Automatic receiver and final cash payment (2026-10-02)

- Impact: authenticated full name feeds receipts, stock movements, audit, notifications and receiving reports/exports. Cumulative completion updates PO Received/Paid, supplier payment/audit, cash ledger and transaction reports atomically. Sales/replacements are unchanged.
- Success: read-only full name; completion automatically checks payment; confirmation previews cash amount; success identifies PO and receiver/payment. Server checks completion and skips already paid orders; duplicate receipt keys reuse the result.
- Empty: unavailable name offers profile retry and Settings guidance; no remaining quantities retains existing empty state.
- Error/recovery: profile retry preserves input. Missing payment permission, opening cash, insufficient funds or reconciled drawer rolls back all receiving writes. Existing stale refresh, request-key retry and retained form remain.
- Processing: contextual profile placeholder; existing save lock/cancel disabling retained; automatic full-payment checkbox cannot be unchecked.
- Edges: checked rows with partial quantities do not imply completion; prior receipts count; authenticated names preserve punctuation/Unicode; missing names are rejected. Offline/session handling retained.
- Manual scenarios pending: narrow layouts, offline/session expiry, profile retry, Select All with partial/prior deliveries and browser cash-failure recovery.
- Automated verification: client lint and production build passed (existing chunk-size/mixed-import warnings); 52 server integration/date tests passed against local MongoDB transactions with 30-second timeout. Initial concurrent checks hit two 5-second setup timeouts; rerun passed. Browser/manual checks above remain pending.

- Receiving copy cleanup (2026-10-02): removed visible allowed-date range and automatic-payment helper paragraphs at user request. Date validation, automatic payment, confirmation and all six workflow states remain unchanged. Visual browser check pending.

### Product Catalog details condition badge removal (2026-10-02)
- Impact: removed Returned/New/other condition badge between stock status and category. Presentation only; no write path, calculations, records, reports, permissions, notifications, audit or downstream workflow changes.
- Success: details show stock status and category. Empty/error/processing/recovery: existing behavior retained; no new async operation. Edges: all condition values hidden; category fallback and responsive layout retained. Offline/session/stale-record handling unchanged.
- Manual browser checks for condition variants and narrow layouts pending. Server tests not applicable to this presentation-only change.
- Validation: client lint and production build passed; existing SweetAlert mixed-import and bundle-size warnings remain. Manual browser verification pending.

### Receiving quantity and payment dropdown styling (2026-10-02)
- Impact: receiving quantity input presentation and Create PO Payment Arrangement selector only. Existing quantity handlers, payment values, validation and save paths retained; no changes to calculations, inventory/cash records, reports, permissions, notifications or audit.
- Success: selected payment label/checkmark shown; quantity uses one outer stepper border. Empty: two fixed payment choices; existing no-PO/no-items states retained. Error/recovery: existing form values and retry paths retained. Processing: payment selector disabled during save. No new asynchronous operation.
- Edges: keyboard arrows/Home/End, Enter/Space selection, Escape with focus return, outside click and focus exit supported; receiving focus indicator moves to outer control. Existing quantity limits, offline/session/stale-record handling retained.
- Validation: client lint/build and all 9 receiving date validation server tests passed; existing build chunk-size and SweetAlert mixed-import warnings remain. Manual browser checks for desktop/mobile layout, menu clipping, keyboard/focus behavior and disabled states pending.

## Settings Archive delete and actor names (2026-10-02)

- Impact: Settings archive UI, archived product/user/supplier/PO reads, restore predicates, actor labels, settings authorization, API cache invalidation, and transactional audit. Delete stamps `archiveDeletedAt`; retained archived records preserve sales, stock movements, receiving, replacements, supplier payments, cash/report references, and existing notifications. It does not adjust stock/cash or send a new notification. Archived staff remain unable to authenticate. No existing workspace edits were discarded.
- Success: trash icon immediately right of Restore; confirmation names the record and explains that restoration is unavailable while historical references remain. Remove row only after commit; named success toast.
- Empty: existing no-record/no-filter-match states and clear-filter action remain; initial read errors do not claim the archive is empty.
- Error/recovery: safe shared error messages and refresh/retry controls; preserve records and filters; offline requests are blocked; refresh stale 404/409 responses. Unknown transaction commit status explicitly asks for refresh or safe retry.
- Processing: shared synchronous `useAsyncAction` lock, contextual inline loader, and both actions disabled during confirmation/request.
- Edge cases: server requires settings/archive access plus the record's module permission; business-scoped archived records only; invalid types/IDs rejected; duplicate delete returns success without another audit; deleted records cannot be restored. Existing table scroll and compact action group handle narrow layouts. Legacy email/ID actor labels resolve to full names only within the business; unresolved legacy identities show `Unknown user` rather than email.
- Verification: client lint and production build passed. Archive unit tests passed (7). Real local disposable replica-set tests passed (2): history/stock retention, duplicate deletion, restore rejection, and audit-failure rollback. Full server run: 35 suites passed, 6 skipped, 1 failed; 260 tests passed, 107 skipped, 2 failed in unrelated `insightsGeneration.test.js` (fallback timeout and fallback-model expectation). Build emitted bundle-size/mixed-import warnings.
- Manual scenarios pending: browser mouse/keyboard confirmation, narrow-screen appearance, offline/reconnect, expired session, live permission revocation, concurrent restore/delete, and partial-response UI.

### Archive action sizing (2026-10-02)
- Impact: archive table column allocation and status/Restore/Delete pill sizing only. No mutation, calculation, record, report, permission, notification, audit or downstream workflow changes.
- Success: content-sized pills and a 32px icon-only Delete beside Restore. Empty/error/processing/recovery: existing shared states, disabled actions, confirmation, retry and retained records unchanged.
- Edges: action column widened and buttons prevented from shrinking; existing horizontal scrolling retained for narrow screens. Offline, expired session, stale records and duplicate-action behavior unchanged.
- Manual browser checks pending: desktop/mobile visibility, long record/actor labels, zoom, keyboard focus and disabled appearance.
- Validation: client lint and production build passed; all 7 archive deletion server tests passed. Existing bundle-size and SweetAlert mixed-import warnings remain. Manual browser scenarios above remain pending.

### User Management Last Active accuracy (2026-10-02)
- Impact traced: login/MFA writes lastLogin; authenticated request middleware throttles lastActive writes to once per minute; logout records activity; user API returns both. User Management now selects the newest valid timestamp and formats it at render time. Active Sessions and idle timeout are separate workflows. No server write, stock/cash, permission, report, notification or audit changes.
- Success: newest recorded activity shown, exact local date/time available on hover. Relative age ticks every 15 seconds; existing query polling/focus/reconnect refresh retained. Column tooltip explains server activity semantics and approximate refresh interval.
- Empty: no history displays Never; existing no-users/no-matches states retained. Error/recovery: cached rows continue aging during failed refresh; shared safe error and Retry retained. Processing: shared inline refresh loader preserves rows.
- Edges: newer login beats older logout/activity; invalid dates cannot suppress valid login; substantial future clock skew shows Time unavailable. Existing offline/session/permission cache handling retained. Background requests still count as server activity; this is not human presence or an online indicator.
- Manual checks pending: two simultaneous user sessions, idle/logout/relogin, offline recovery, expired permissions/session, narrow layout and tooltip accessibility.
- Validation: client lint/build passed; 3 activity timestamp regression tests and 25 server authorization/MFA guard tests passed. Existing build chunk-size and SweetAlert mixed-import warnings remain. Browser/manual checks above are pending.

### Cash report terminology and chart readability (2026-10-02)
- Impact: Sales Report cash chart legend/tooltips, KPI labels, reconciliation labels, adjustment table and detail modal now use Cash In / Cash Out. These mean manual adjustments; Cash Sales stays separate. Read path reviewed: cash summary/accounting and adjustment records feed reports; operational adjustments retain add/remove types, actor/reference, audit and notifications. No write, balance calculation, inventory, permission or API changes.
- Success: consistent movement names and explicit chart description; more date-label spacing, wider currency axis and wrapping legend with reserved space.
- Empty: existing shared SystemState/TableStateRow identify no activity in the selected range and direct users to another period or Payments & Cash. Error/recovery: existing unavailable-source retry and stale-data warnings retained. Processing: existing loading skeleton and source gating retained; no new async action.
- Edges: legend entries stay intact when wrapping; currency axis allows more room for large amounts. Offline, expired session, permissions and partial-load handling remain in existing shared read flow. No mutation or duplicate-click behavior changed.
- Review follow-ups: report daily activity is built from sales/adjustments, while server net movement also includes replacement settlements and supplier payments. A full reconciliation presentation change needs those categories and matching daily data. Manual adjustment creation also uses separate record/audit/notification writes; transaction hardening is a separate backend change. Neither issue is represented as fixed by this terminology update.
- Verification: 22 server tests passed across cash accounting, cash route permissions/validation and opening cash. Client lint/build results recorded below.
- Manual checks pending: browser tooltip/detail labels, narrow-screen legend/date/currency layout, very large values, offline/reconnect, expired session, stale/partial response and empty-range retry.
- Validation complete: client lint and production build passed; existing bundle-size and SweetAlert mixed-import warnings remain. Manual browser checks listed above remain pending.

### Replacement reason donut (2026-10-03)
- Impact: replacement API and legacy sale read sources feed filtered report records, then the reason summary and donut/legend. Combines case types and known reason aliases, deduplicating each normalized reason within a case; custom reasons remain visible. Center counts distinct report cases; legend percentages use cases as denominator. Multiple reasons can exceed 100%, with a contextual explanation. Detail records retain original reasons. No write path, inventory/cash mutation, export, permission, notification or audit changes.
- Success: screenshot-style donut, centered case total, compact count/percentage legend. Empty: existing shared filtered-empty state and guidance retained. Processing: existing report skeleton/source gating retained. Error/recovery: existing source failure/retry and cached-data behavior retained; no new asynchronous operation.
- Edges: aliases across types, multiple reasons, missing reasons and custom text covered by unit tests; long labels wrap and layout stacks on narrow screens. Offline, expired session, permissions and partial responses use existing report handling.
- Manual checks pending: browser screenshot comparison, narrow/zoom layout, large totals, hover, offline/reconnect and source retry.
- Validation: client lint and production build passed; 8 client reason/source regression tests and 19 server replacement workflow/policy tests passed. Existing SweetAlert mixed-import and bundle-size build warnings remain. Manual browser checks above remain pending.

### Replacement detail layout and inventory-style donut (2026-10-03)
- Impact reviewed before implementation: replacement API/legacy sales feed the filtered records, selected read-only detail and reason aggregation. Affected presentation includes item quantities/prices, assessment/eligibility and audit history display. No mutations, inventory/cash calculations, permissions, notifications, audit writes, exports or downstream workflow changes.
- Success: record/transaction identifiers remain in a fixed header; desktop item and assessment columns reduce vertical scrolling. Scroll stays inside the bordered modal. Reasons reuse Inventory Reports' outside-tooltip hook, compact ring sizing and center typography; existing case totals and percentages retained.
- Empty: shared report and issued-item empty states retained. Error/recovery: existing source retries, cached data and safe messages retained; no new requests. Processing: existing source gating/skeletons retained, so loading is not presented as zero cases.
- Edges: body scroll is locked while details are open; Escape closes, keyboard focus stays in the dialog and returns to the opener. Interior scrollbar preserves rounded borders; responsive columns and wrapping support narrow screens/long values. Offline, expired session, permission, stale data and partial-load paths continue through existing report reads. Read-only opening has no duplicate-write risk.
- Validation: client lint passed; 19 replacement server tests and 2 reason aggregation client tests passed. Production build result recorded below.
- Manual browser scenarios pending: screenshot comparison at desktop/mobile/zoom, long item labels and large currency values, long audit history, pointer tooltip position near viewport edges, keyboard focus, offline/session recovery and partial-response retry. These have not been represented as tested.
- Production build passed; existing SweetAlert mixed-import and chunk-size warnings remain. Manual browser checks above remain pending.

### Category revenue consistency and compact product ranking (2026-10-03)
- Impact: sales/catalog read sources feed category totals and product ranking; changes only slice displayed results and adjust presentation. Category percentages still use all category revenue; sorting applies before the ranking limit. No mutations, financial/stock calculation changes, exports, permissions, notifications, audit writes or downstream workflow changes.
- Success: category rows reuse product rank badges and Top 5/Top 10/All controls. Ranking starts at 10, See More adds 10, Show Less restores 10, and period/sort changes reset the limit. Visible/total count confirms the result. Rows and SKU spacing are compact.
- Empty: existing shared SystemState/TableStateRow and period guidance retained; no ranking footer for zero rows. Processing/error/recovery: existing report source gating, skeletons, cached content and retry retained; these controls perform no asynchronous writes.
- Edges: fewer than 10 and exact multiples hide unnecessary See More; dropdowns dismiss on focus exit/Escape; long product/SKU labels wrap, large numeric values stay together, narrow tables scroll, card headers wrap on small screens. Existing offline/session/permission/stale/partial-response handling retained.
- Manual checks pending: desktop/mobile screenshot comparison, keyboard dropdown behavior, 0/1/10/11/20+ products, period/sort reset, category limits and unchanged percentages, long labels/large values, offline/session recovery and source retry.
- Validation: client lint and production build passed; 18 server tests passed for report initial ranges and sales route permissions. Existing SweetAlert mixed-import and bundle-size warnings remain. Manual browser scenarios above remain pending.

### Performance & Trend reference styling (2026-10-03)
- Impact reviewed: filtered completed sales feed trend buckets, net/average totals, peak days and transaction details. Presentation and local search/order only; existing financial calculations, exports, permissions, stock/cash writes, notifications and audit remain unchanged.
- Success: removed standalone interval/date note; individual chart interval selectors group the header-filtered period. Net/average use shaded curves and point markers for short series; transaction counts use bars. Two-column summary, highlighted net, bold totals, section/peak icons and compact searchable transactions follow supplied reference.
- Empty: shared chart states distinguish all-time no-sales from filtered periods; table distinguishes search misses and gives recovery guidance. Search clear preserves date filter. Processing/error/recovery: existing report skeleton, unavailable-source gating, cached data warning and retry retained; controls are synchronous local reads.
- Edges: dense chart series omit persistent dots, currency ticks use compact notation, exact values remain in tooltips. Responsive cards stack, long values wrap, table scroll remains; search/order resets pagination. Existing offline/session/permission/partial-response handling retained.
- Manual checks pending: screenshot comparison, desktop/mobile/zoom, chart tooltip/dropdown keyboard operation, empty and search-miss scenarios, large all-time series, offline/session/partial response retry. No manual browser verification claimed.
- Validation: client lint and production build passed; 2 client performance calculation tests and 18 server report-range/RBAC tests passed. Existing SweetAlert mixed-import and bundle-size warnings remain. Manual browser scenarios listed above remain pending.


### Shared styled dropdowns (2026-10-03)
- Impact reviewed: replaced all 14 native select instances in Replacement Workspace (quick dates, reason, resolution, exchange product, return handling), Payments (ledger/adjustment filters), Audit Log (four filters), Product Catalog (dynamic specifications), and Sales Report (interval/order). Existing values and change handlers remain the source of form/filter updates; replacement reason still determines resolution and exchange selection still clamps quantity to catalog stock. No API, stock/cash calculation, persistence, reports aggregation, permission, notification or audit-write changes.
- Success: shared rounded popup, selected checkmark and immediately updated trigger; existing form confirmation remains authoritative. Empty: explicit no-options message and existing placeholder options; existing filtered-page empty states remain. Error/recovery: selection stays controlled by existing form state, and existing SystemState/useAsyncAction/error message handling remains unchanged. Processing: shared disabled support; existing page loading/submission gates retained; no new asynchronous operations.
- Edges: Arrow keys/Home/End, Enter/Space, Escape, Tab and typeahead supported; focus remains on trigger for modal focus traps. Portal avoids modal clipping, opens above when necessary, scrolls long lists and wraps long option labels. Outside click, blur, viewport resize and surrounding scroll dismiss menu. Disabled choices cannot fire handlers. Offline/session/permission/stale/partial-response paths remain owned by existing workflows; changing selections does not submit records.
- Validation: client lint passed; 42 server tests passed across replacement workflow/policy, cash route validation, report ranges and sales RBAC. Production build result recorded below.
- Manual checks pending: desktop/mobile visual comparison, keyboard and screen-reader operation in every modal, long catalog options, narrow viewport/zoom, touch scrolling, empty catalog, offline/session expiry and failed-submission value retention. No manual browser verification claimed.
- Production build passed; existing SweetAlert mixed-import and large-chunk warnings remain. Manual browser checks listed above remain pending.


### Dropdown alignment with Transactions All Time (2026-10-03)
- Impact: shared StyledSelect presentation on Replacement, Payments, Audit Log, Product Catalog and Sales Report. Existing selection handlers, calculations, records, reports, permissions, notifications, audit and downstream write paths are unchanged.
- Success: oblong trigger/selected rows, Transactions-style open highlight, checkmark, spacing and shadow; arrow rotates up only while expanded and returns down on dismissal. Empty/error/processing/recovery: existing no-options display, controlled values, disabled controls and page request handling retained.
- Edges: modal overrides explicitly accounted for, thin scrollbar for long lists, wrapping option labels, viewport-aware portal and keyboard/outside dismissal retained; reduced-motion preference disables arrow animation. Offline/session/stale/partial-data behavior unchanged.
- Validation results recorded below. Manual real-data cross-page and assistive-technology checks remain pending.
- Validation: lint and production build passed (existing SweetAlert mixed-import and bundle-size warnings); 19 replacement server tests passed. Mocked-data Edge browser checks passed at 1440px and 390px for computed pill shape, expanded/collapsed arrow, pointer selection, Escape, and keyboard selection. Screenshots reviewed at both widths. Real-data cross-page and screen-reader checks remain pending.

### Performance chart density and hover correction (2026-10-03)
- Impact: report display only. Existing header-filtered daily/weekly/monthly series retain completed-sale revenue and counts, with average calculated as bucket revenue/count. Summary, peak days, transaction records, exports, permissions, writes, notifications and audits unchanged.
- Success: Net Sales summary background appears only on pointer hover. Default chart grouping is Daily up to 14 days, Weekly up to 70, Monthly beyond 70; the dropdown shows the actual grouping and manual selections remain available. This prevents All Time daily points collapsing into thin spikes/bars. Shaded lines retain outlined markers; dense manually selected series scroll horizontally instead of compressing.
- Empty/error/processing/recovery: existing shared empty states, source gating, loading and retry remain; grouping is synchronous and preserves data. Keyboard-focusable horizontal region supports narrow layouts. Offline/session/permission/partial response handling unchanged.
- Manual scenarios pending: browser screenshot comparison, pointer enter/leave, long-range dropdown selection and keyboard/touch scrolling, mobile/zoom, offline/retry. Reference curve values are not fabricated; shapes follow actual sales.
- Validation: client lint/build passed; 3 client performance tests and 18 server report-range/permission tests passed. Existing SweetAlert mixed-import and large-bundle build warnings remain. Browser visual and interaction checks remain pending.

### Summary card spacing and consistent hover (2026-10-03)
- Impact reviewed: CSS-only Sales Performance Summary presentation. Header-filtered calculations, charts, record/detail reads, exports, permissions, notifications, audit and business writes unchanged.
- Success: every summary row shares pointer hover feedback, including final total; none is highlighted at rest. Summary card sizes to its content instead of stretching to the adjacent chart, with tighter padding/header spacing.
- Empty/error/processing/recovery: existing shared report states and retries unchanged; no asynchronous feature added. Edge cases: hover limited to hover-capable devices to avoid sticky touch highlights; existing narrow-screen stacking and large-value wrapping retained.
- Manual checks pending: desktop card height, each row pointer enter/leave, touch behavior, mobile/zoom and long amounts. No browser verification claimed.

### Summary matched height and larger type (2026-10-03)
- User refinement supersedes content-height card: summary stretches to the Average Transaction Value Trend card height on desktop. Body type increased to 13px, final total to 15px; row padding increased and five financial rows share available height. All-row hover retained.
- Impact: presentation only; calculations/records/exports/permissions/notifications/audit unchanged. Existing success/empty/error/processing/recovery handling unchanged. Narrow layout stacks naturally and long values wrap. Manual desktop/mobile/zoom and pointer checks remain pending.
- Validation: client lint/build and 18 server report-range/RBAC tests passed. Existing SweetAlert mixed-import and bundle-size warnings remain. Manual visual checks remain pending.

### Performance charts fit their cards without scrolling (2026-10-03)
- Impact: chart container sizing only across Net Sales, Transaction Count and Average Transaction Value. Removed the per-point minimum width and horizontal scroll region; ResponsiveContainer uses card width for every interval. Removed obsolete scroll instructions and unnecessary keyboard tab stop. Full series, grouping, tooltips, calculations, summary, records, exports, permissions, notifications and audit unchanged.
- Success: chart fits its card without horizontal scrolling. Empty/error/processing/recovery: existing shared report handling retained; no new asynchronous behavior. Edges: narrow cards retain zero minimum width; explicit Daily over long ranges remains denser, with all data retained and existing automatic grouping available by default.
- Manual checks pending: all three charts at desktop/mobile widths, long-range Daily/Weekly/Monthly selections, resize/zoom and tooltip placement.
- Validation: client lint/build and 18 server report-range/RBAC tests passed. Existing SweetAlert mixed-import and bundle-size warnings remain. Manual browser checks remain pending.

### Replacement status tabs content-width background (2026-10-03)
- Impact reviewed: replacement list status-tab CSS only, including optional New request draft tab. Status filtering, loading, records, exports, replacement/stock/cash mutations, permissions, notifications and audit unchanged.
- Success: light-blue pill fits its tab labels instead of spanning the page. Existing icons/active styling retained. Empty/error/processing/recovery handling unchanged; no asynchronous behavior added.
- Edges: max-width and horizontal overflow retained for narrow screens; buttons do not shrink and optional draft tab remains reachable. Manual desktop/mobile, keyboard tab focus and draft-tab checks pending.
- Validation: client lint/build and 19 server replacement workflow/policy tests passed. Existing SweetAlert mixed-import and bundle-size warnings remain. Manual browser checks remain pending.

### Purchase activity opens within Transactions (2026-10-03)
- Impact traced: owner-scoped transactions projection returns PO and supplier-payment references, supplier, signed amount, order payment status and actor. Client previously navigated both View and transaction deep links to Procurement. Both now select the existing authorized snapshot in the Transactions modal; no new API or permission dependency.
- Success: dedicated purchase/order-payment summary shows reference, supplier, timestamp, order payment status, recorded by and transaction ID. Order total is distinguished from amount paid; Print Summary avoids representing a PO as a sales receipt. Sales/exchange receipt bodies and signed table/export amounts retained. No PO, receiving, stock, cash, notification, audit or business-write changes.
- Empty: unavailable actor/supplier fields say Not recorded; no invented line-item/balance data. Processing/error/recovery: existing shared list skeleton, error/retry and cached-history behavior retained; opening is synchronous with no new requests or duplicate-write risk.
- Edges: dialog has accessible name, focus containment/restoration, Escape close and body scroll lock. Existing modal scrolling retained. Offline/session/permission/partial responses remain in authorized history read flow. Detail is the loaded history snapshot, refreshed through existing list refresh.
- Manual checks pending: PO/payment View and deep links, retained filters after close, print/popup failure, keyboard and mobile layout, long IDs/supplier names, offline/stale refresh and expired session. Full PO line-item/receiving management remains in Procurement; this modal shows transaction-level information available in history.
- Validation: client lint/build passed; 10 transaction endpoint/view server tests passed. Three live MongoDB tests skipped because TEST_TRANSACTIONS_MONGO_URI is not configured. Existing build warnings remain; browser/print scenarios above remain untested.

### Animated insight generation loading (2026-10-03)
- Impact: Inventory and Sales Generate Insights processing presentation uses a shared InsightLoader built on SystemState. Request payloads, generation endpoint, permission/gate checks, calculations, reports/results, notifications, audit and business records are unchanged; no inventory or financial mutation introduced.
- Success/empty: existing result dashboards and no-data/filter states resume after generation. Processing: animated lightbulb/ring and indeterminate bar, contextual copy, existing synchronous useAsyncAction guard and cooldown retained. No simulated percentage, completion stage or data values.
- Error/recovery: existing safe errors and retry/cooldown flow retained; loader follows request state rather than a timer. Existing result retention/reset behavior unchanged.
- Edges: shared status/busy semantics, decorative animation hidden from assistive technology, reduced-motion fallback and fluid narrow-screen width. Offline/session/permission/partial-response behavior remains in existing request flow.
- Manual checks pending: slow Vercel response, success/error/retry, offline/session expiry, duplicate clicks, mobile/zoom, screen reader and reduced-motion browser checks.
- Validation: client lint and production build passed; 22 insight generation/gate server tests passed. Existing SweetAlert mixed-import, bundle-size and Mongoose mock-timer warnings remain. Browser and live Vercel scenarios above are untested.

### Product insight sizing and forecast readability (2026-10-03)
- Impact: shared Inventory/Sales insight presentation and stock projection only. Forecast totals, risk, reorder quantity, order value and contextual PO draft handoff retain existing calculations. No record writes, permissions, notifications, audit entries or downstream mutation changes.
- Success: smaller contextual action; larger summary heading/body; matching risk/forecast/reorder typography and card sizing; transparent metric row and cells. Chart uses clearer ticks, headroom above reorder line, bottom padding for zero stock, distinct demand/stock markers and formatted tooltips.
- Empty/error/processing/recovery: existing shared report/insight states and retry paths preserved; this change adds no asynchronous operation. Existing unresolved-product action disable remains.
- Edge cases: existing narrow-screen stacking retained; values wrap; chart axes abbreviate large quantities, tooltip retains precision, coincident zero series use distinct markers. Offline/session/permission and stale-record handling remain in existing source and destination workflows.
- Manual pending: desktop/mobile visual inspection with live data, zero/overlapping series, long values and keyboard PO navigation. Automated validation recorded below after execution.
- Automated validation: client lint and production build passed; all 3 insight action/PO-handoff tests and 22 server insight generation/gate tests passed; git diff whitespace check passed. Existing bundle-size, SweetAlert mixed-import and Mongoose mock-timer warnings remain. Browser visual scenarios above remain untested.

### Product insight metric border correction (2026-10-03)
- Restored individual rounded borders for On hand, Reorder point, Average Monthly Sales, Unit Cost and Suggested Order Value; row/cell backgrounds remain transparent. Shared Inventory/Sales CSS only; no calculations, records, PO handoff, permissions, notification or audit changes.
- Success/empty/error/processing/recovery behaviors unchanged. Existing responsive wrapping/stacking retained. Manual browser visual inspection remains pending. Server tests not applicable to this CSS-only correction; prior insight checks remain recorded above.
- Validation: client lint and production build passed (existing mixed-import and bundle-size warnings). Browser visual verification remains pending.

### Inventory Value See More alignment (2026-10-03)
- Impact: right-align the existing footer buttons in Capital Concentration and Highest-Value Products only. CSS-only; existing ten-row reveal, sort order, value calculations and other report footers preserved. No record writes, permission, notification, audit or downstream mutation changes.
- Success: button reveals the next rows and disappears at the end as before. Empty/error/processing/recovery: existing shared report states unchanged; reveal uses already-loaded rows. Edge cases: existing mobile table scrolling and button keyboard access retained. Manual desktop/mobile visual checks pending. Server tests not applicable to this alignment-only change.
- Validation: client lint, production build and diff whitespace check passed. Build retains existing mixed-import/bundle-size warnings. Browser visual checks remain pending.

### Procurement report typography and attention-panel layout — 2026-10-03
- Impact: Inventory & Reports Procurement tab only: KPIs, chart legends, controls, PO/supplier tables, delayed/outstanding and upcoming receipt panels. Presentation only; calculations, exports, records, permissions, notifications, audit and write paths unchanged.
- Success: loaded records use larger text; attention panels span the available width and compact tables wrap. Mobile compact rows show labeled fields without a forced table minimum width.
- Empty/error/processing/recovery: existing shared table empty states, loaders, error handling, retries, filters and See More behavior retained.
- Edges: wrapping supports long supplier/reference/status values; main detailed tables retain horizontal overflow on narrow screens. No fixed-height internal scroll in attention panels. Offline, session and stale-data behavior unchanged.
- Manual browser checks pending: desktop/mobile appearance, zoom, long values, screen-reader table navigation, loading/empty/error and retry scenarios.
- Automated validation: client lint and production build passed; 15 server tests passed (reportInitialRanges and purchaseOrderNumber). Existing SweetAlert mixed-import and bundle-size build warnings remain.

## Procurement Report Cards, Charts And View Details (2026-10-03)

- Impact/success: six KPI cards share one row on wide screens; spend trend uses the full width and receiving status, payment status and supplier spend share a compact row below. Removed forced chart minimum heights. All PO View icons (list, delayed and outstanding) open an in-report details dialog with the PO reference, supplier, dates, total, statuses, quantities and remaining items, preserving report filters and scroll instead of navigating to Supply and Procurement.
- Read path: existing permission-checked inventory report -> server orderReports aggregation -> local read-only dialog. No additional request or write; stock, receiving, cash, payments, calculations, exports, permissions, notifications and audit records are unchanged. Dialog explicitly identifies its data as a loaded report snapshot.
- Empty: existing shared report/table states retained; dialog distinguishes missing quantities from no remaining items. Error/recovery: existing safe report errors/retry and loaded content retained, closing details preserves filters. Processing: existing report loading retained; View does not launch asynchronous work. Edge cases: native dialog provides modal focus containment, Escape and focus restoration; responsive cards/charts, scrollable dialog/table, wrapping long labels and large values; existing offline, session and permission handling retained.
- Pending manual checks: desktop/mobile layout, all three PO View tables, keyboard/backdrop close and focus restoration, stale snapshots, missing quantities, long values, offline/session/error retry. Automated verification recorded after execution below.
- Verification: client lint and production build passed; all 11 server reportInitialRanges tests passed; diff whitespace check passed. Existing SweetAlert mixed-import and bundle-size build warnings remain. Browser/manual scenarios above have not been run.

### Procurement summary card alignment (2026-10-03)
- Impact/success: CSS-only grid alignment makes receiving status, payment status and supplier spend cards fill the same row height. Existing responsive two-column and single-column layouts retained without fixed heights.
- Calculations, report data/exports, records, permissions, notifications, audit and downstream write paths unchanged. Empty/error/processing/recovery use existing shared report states; no asynchronous behavior added.
- Edge cases: natural content height accommodates different legend counts, supplier counts and wrapped labels. Manual desktop/mobile, zoom and empty-state visual checks pending. Server tests not applicable to this CSS-only correction.
- Validation: client lint, production build and diff whitespace check passed. Existing SweetAlert mixed-import and bundle-size warnings remain. Browser visual checks remain untested.

### Procurement donut center label size (2026-10-03)
- Impact/success: reduce Purchase Orders center labels from 14px to 11px in both procurement status donuts. Count size and other report labels retained. CSS only; no calculations, records, exports, permissions, notifications, audit or downstream writes affected.
- Empty/error/processing/recovery retain existing shared report states. Existing responsive layout retained; manual desktop/mobile, zoom and large-count visual checks pending. Server tests not applicable to this presentation-only change.
- Validation: client lint, production build and diff whitespace check passed. Existing mixed-import and bundle-size build warnings remain; browser visual verification pending.

## Recent Movement Log Export Icon (2026-10-03)

- Impact/success: movement CSV export is now an icon-only button at the right edge of the title/description header. Export filename, filtered rows, columns and historical-balance handling are retained. No calculations, records, permissions, notifications, audits or downstream writes change.
- Empty: export remains disabled without matching rows. Error/processing/recovery: existing report loading, error and retry behavior retained; export remains a synchronous local download. Edge cases: fixed-size icon target, wrapping description, accessible label, tooltip and existing keyboard focus styling retained.
- Verification: client lint and build passed, with existing SweetAlert mixed-import and bundle-size warnings. Server tests not applicable to this presentation-only change. Manual desktop/mobile visual checks, keyboard interaction, CSV download and offline/session recovery remain untested.

### Shared record View icons (2026-10-03)
- Impact/success: Inventory Status, Stock Management, Product Catalog, procurement/receiving, Inventory Reports, Transactions, replacements, Sales Reports, Payments, Settings activity and Audit Log share the Inventory Status eye (16px, stroke 2) and icon-only button appearance (32px, white, black, 8px corners). Text/menu actions keep their labels and layout. Password visibility and POS fullscreen controls retain their distinct purpose.
- Read paths and handlers, records, calculations, reports/exports, permissions, notifications, audit entries and downstream workflows are unchanged; no inventory/financial writes added.
- Empty/error/processing/recovery: existing shared page/dialog states and retry handling retained. Disabled View controls remain disabled and visibly dimmed; focus indicators added. No asynchronous operation added.
- Edge/manual checks pending: desktop/mobile visual comparison, menu and text action layout, keyboard focus, disabled records, all dialogs/navigation, offline/session and stale-record recovery. These browser scenarios have not been run. Server tests not applicable to this presentation-only change.
- Validation: client lint passed; production build result recorded below.
- Validation result: production build and diff whitespace check passed. Existing SweetAlert mixed-import and bundle-size warnings remain; browser/manual scenarios above remain pending.

### Inventory product details rounded border (2026-10-03)
- Impact/success: product details use a rounded outer shell and inner scroll area so the native scrollbar cannot cover the right corners. Stock movement and PO dialogs retain their existing layouts. Read-only presentation; calculations, records, reports/exports, permissions, notifications, audit and downstream writes unaffected.
- Empty/error/processing/recovery: existing report states, loaded details, close and action handlers retained; no asynchronous operation added.
- Edge cases: inner scrolling retains access to all rows and actions on short/narrow screens; scroll chaining contained. Manual Windows scrollbar, mobile, zoom, long values and action/close checks remain untested. Server tests not applicable to this layout-only change.
- Validation: client lint and production build passed; diff whitespace check passed. Existing SweetAlert mixed-import and bundle-size build warnings remain. Browser visual checks pending.

### Cross-module dialog right-edge layout (2026-10-03)
- Impact: shared dialog/overlay sizing for catalog, stock management, inventory status, procurement/suppliers, inventory and sales reports, transactions, POS, payments, replacements, users, settings, audit details and native session dialogs. Module-specific dialog widths remain intact. Catalog, stock, supplier and transaction entrance animations now have distinct names to prevent cross-module transform collisions.
- Write-path assessment: presentation-only CSS and stylesheet import; no API handlers, quantities, money, records, report calculations/exports, permissions, notifications, audit entries or downstream mutations changed.
- Success/empty/error/processing/recovery: existing record confirmations, shared SystemState messages, contextual busy controls, retries and preserved inputs remain under their existing handlers. Dialog bodies can scroll instead of clipping overflowing content; no async lifecycle added or replaced.
- Edge verification: automated browser geometry fixtures for 18 modal families plus native idle dialog at 320, 390, 768, 1024 and 1440 CSS pixels passed, including long unbroken references, full-width padded inputs and animation midpoint/end. These fixtures exercise loaded module CSS, not every real form or live-data workflow.
- Validation: client lint and production build passed (existing mixed SweetAlert import and chunk-size warnings). Server Jest: 36 suites / 262 tests passed; 6 suites / 107 tests skipped.
- Broader browser limitations: functionalBrowser.cjs stopped at line 75 (expected two payment delivery keys, observed one); replacementLayoutBrowser.cjs stopped at line 72 (replacement workspace still visible after All Replacements). Neither run passed in full; these assertions concern existing workflow behavior outside this CSS change.
- Pending manual checks: real-data dialogs in every module; offline/session-expiry/permission/stale-record recovery; mobile virtual keyboard, POS fullscreen, browser zoom, dropdown interactions, keyboard focus and close/cancel behavior. No manual passes claimed.

### Inventory Reports header and Notifications layout (2026-10-03)
- Removed Report period label; moved presets and custom-date controls beside header export. Shared StyledSelect supports keyboard selection and viewport-positioned menus. Header wraps at narrow widths. Notifications uses shrinkable grid tracks instead of clipping cards.
- Impact: presentation of report filters and Notifications only. Date state, range validation, report calculations/exports, permissions, records, notifications data and audit writes unchanged.
- Success: selected period/applied dates visible. Empty/error/processing/recovery: existing shared states/retries retained; date controls remain usable during report errors; invalid custom dates disable Apply and preserve inputs.
- Browser: inventoryHeaderLayoutBrowser.cjs passed at 1440 and 390px for header placement, preset selection, custom date application, document width and notification filter-card bounds. Report endpoint intentionally mocked unavailable; populated reports and real-device checks remain pending.
- Earlier broad route smoke did not verify every page rendered successfully: inventory report mock omitted required arrays. Do not count that smoke as full module verification. Independent modal geometry fixtures passed.
- Client lint passed; production build passed before final wrapping CSS, final rebuild underway. Server suite previously passed 262 tests / 36 suites, with 107 tests / 6 suites skipped; no server changes since.
- Final production rebuild passed; existing SweetAlert mixed-import and bundle-size warnings remain.

### Inventory Summary reference layout and movement totals - 2026-10-07
- Impact: InventorySummary presentation only; summary metrics, movement graph, stock exceptions, procurement and product rankings use existing report data. Movement totals now precede the chart beneath its heading. Category/health charts remain available in an expandable breakdown. No database mutations, audit/notification changes or permission changes; existing read/export/detail handlers retained.
- Success: real loaded values, SKU column, colored icons and ranking bars. No fabricated comparison percentages; on-time delivery rate is explicitly unavailable because the report does not supply it. Net movement explicitly means stock in minus stock out.
- Empty: shared inventory/table/movement/ranking empty states retained. Error/processing/recovery: parent SystemState errors, retained stale data, retry and loading skeleton retained; no new requests or actions introduced.
- Edge cases: per-section permission gates retained; responsive metric grids, scrollable tables and wrapping amounts. Large ranking arrays use reduce instead of argument spreading. Offline/session handling remains in the existing report read path.
- Pending manual checks: reference comparison at desktop/mobile/zoom, populated and empty reports, restricted staff, offline/session expiry, retry, long values and details/export interactions. No browser/manual passes claimed.
- Automated validation: pending execution below.

### Sales Summary reference layout - 2026-10-07
- Impact/read path: existing sales, products and replacement queries -> report aggregation -> summary, category ranking, requested-unit counts and product highlights. Presentation only; sales/net/VAT/discount accounting, inventory, cash, replacement writes, reports exports, notifications and audit records unchanged. Fixed grouped section permission expressions so enabled replacement and cash sections actually render.
- Success: five icon cards with genuine prior-period comparisons, yellow performance graph with totals above it, blue category chart and top-five ranking, replacement/exchange cards and first five records visible, ranked product bars and permission-aware factual insights. Cash/recent transactions remain available below the reference sections; reasons and filters remain available.
- Empty: shared table/chart/product states and no-baseline comparison text retained. Error/processing/recovery: existing per-source unavailable messages, stale-content warning, retry, loading skeletons and disabled export retained. Insights omit unavailable sources.
- Edge cases: permissions gate each metric/section, requested quantities are explicitly labeled (including pending cases), filters reset the record expansion, tables scroll and cards wrap on small screens, large values wrap. No fabricated replacement comparison percentages.
- Pending manual checks: desktop/mobile/zoom comparison, long labels and amounts, filters/day-week-month/record expansion, dialogs/export, restricted staff, partial source failures, offline and expired-session recovery. Browser visual checks have not been run.
- Validation: production build passed with existing SweetAlert import and bundle-size warnings; 19 server report/route-permission tests passed. Final lint/build and existing client report tests recorded below.
- Final validation for both summary updates: client lint and production build passed; 9 client sales-performance/replacement/report-source tests and 19 server report/route-permission tests passed. Scoped diff whitespace check passed. Existing SweetAlert mixed-import and bundle-size warnings remain. Manual/browser scenarios above remain pending.

### Sales report currency encoding correction - 2026-10-07
- Impact: one shared SalesReport formatter used by summary metrics, graph axes/tooltips, category/product rankings, transaction/cash tables and details. Replaced corrupted literal peso text with Intl PHP currency formatting and exactly two decimal places. Fixed three corrupted text separators. No financial calculations, source records, permissions, mutations, exports or audit changes.
- Success: peso amounts render as PHP currency; average net sale rounds only for display. All Time comparison helper explicitly explains that no comparison period exists.
- Empty/error/processing/recovery: existing report source handling, skeletons, safe errors/retries and empty states retained. Edge: zero amounts and fractional amounts use the same formatter; responsive layout retained.
- Manual browser refresh, chart tooltip and dialog visual checks pending. Automated validation recorded below.
- Validation: client lint/build passed (existing SweetAlert/chunk warnings); 3 sales-performance tests, 11 server report tests and 4 checks against the actual report formatter passed (net total, average, zero and cash amount). Browser visual verification remains pending.
- Sales category chart scrollbar correction (2026-10-07): removed forced 600px chart minimum width and internal overflow scrolling; ResponsiveContainer now fits the card. CSS only; data, permissions, records and existing success/empty/error/loading/recovery handlers unchanged. Manual desktop/mobile, many-category and tooltip visual checks pending.
- Replacement/exchange records disclosure (2026-10-07): removed default open attribute per user preference; starts collapsed and expands through its native summary control. Data, filters, permissions and shared report states unchanged. Manual click/keyboard verification pending.
- Report header controls (2026-10-07): Inventory/Sales period and export controls now render in their parent header action slots beside notifications via a shared portal component. Existing callbacks, permissions, date validation and export disabled state retained; inventory error/loading still exposes date controls. Portal cleanup removes actions on navigation, responsive header wraps controls. No calculations, business writes, records or audit changes. Manual desktop/mobile, navigation cleanup, date/custom-date and export checks pending.
- Summary card geometry (2026-10-07): Sales and Inventory overview cards use dashboard-style 18px corners, 16px padding and top-right icons with labels above values. Existing colors, typography, text, amounts and comparisons retained as requested. CSS-only presentation; existing empty/error/loading/retry and permission paths unchanged. Narrow cards reserve icon space and wrap labels/values. Manual visual checks pending. Removed unused useEffect import from the earlier header relocation.
- Final verification for header relocation, collapsed replacement records, category scroll removal and card geometry: client lint/build and scoped whitespace checks passed. Existing SweetAlert mixed-import and bundle-size warnings remain. Server tests not rerun for these presentation-only changes; no server code changed. Browser/manual scenarios remain pending.


### Five-minute generated insight navigation retention - 2026-10-07
- Impact: Sales and Inventory generated-result state and horizon, shared memory-only QueryClient scope. Forecast calculations, generation API, export snapshot, permissions and PO draft/stock write paths are unchanged. No business mutations or audit/notification changes.
- Success: generated results survive client-side navigation for five minutes from successful generation; revisiting does not extend expiry. Restores the generated horizon. Browser reload creates a fresh cache; login/logout and scope changes isolate snapshots.
- Empty/expiry: original Generate Insights empty state returns when the snapshot expires; a snapshot-backed product dialog is hidden. Processing and duplicate generation controls stay with useInsightAction.
- Error/recovery: failed Sales refresh retains a valid previous result until its original expiry, matching Inventory; existing errors and retry controls remain. Explicit no-data responses clear the Sales snapshot.
- Edge: cache is separate from business-read invalidations so PO navigation/mutations cannot erase the generated snapshot; it is historical generated advice, not live stock. Purchase-order validation still uses current server records. Late responses after account/permission changes are ignored.
- Validation pending: lint/build, existing cache and related insight server tests, browser navigation/expiry/reload scenarios. Manual real-data PO completion, offline/session expiry and concurrent account switching remain pending.

- Five-minute snapshot validation: lint/build passed; 13 existing cache tests and 22 related server tests passed. Mocked browser checks at 1440px/390px passed for both reports: navigation retains data, revisit does not extend TTL, expiry clears data, reload clears data.

### Create PO product list expansion - 2026-10-07
- Impact: supplier product picker display only. Filter/search/sort run over all linked products before slicing to ten. See More reveals ten more. Filter/supplier/sort changes reset the visible range; selected products and entered quantities persist independently. Select all visible affects only displayed rows. Review, totals, PO submission, receiving, financial records and audit paths use the full selected-products collection unchanged.
- Success: visible/total/selected counts identify current state; final page hides See More. Empty/error/loading/recovery use existing supplier/product shared states and retry behavior. Edge: hidden matches remain searchable, selections survive filtering, selected quantities remain in review, reopening a new draft resets to ten. No extra fetch or writes for See More.
- Validation in progress: lint/build, relevant server tests and mocked browser search/selection/paging checks. Manual live-data/mobile supplier changes remain pending.


## Live Inventory Watch restoration (2026-10-07)

- Restored Inventory Status spotlight cards from the version before their removal. Uses current products query and existing stock/reorder calculations; displays up to six urgent products. Open alert highlights the matching stock record; Create PO opens the existing supplier/product draft flow. No stock, financial records, reports, notifications or audit writes occur from these shortcuts. Existing route permissions and server purchase validation remain in force.
- Success: current low/out-of-stock cards and active count. Empty: spotlight hidden when no urgent products; existing inventory empty states remain. Processing: shared page loading skeleton. Error/recovery: existing load error and retry preserve readable data. Edge: existing responsive styles and SKU deep links retained.
- Validation: InventoryStatus ESLint and production build passed (existing bundle/import warnings). Supplier route validation and PO number Jest suites passed: 6 tests. Manual live-data, mobile and PO handoff checks remain untested.


## Report forecast note alignment (2026-10-07)

- Sales and Inventory Reports: supporting forecast explanation now starts 12px from the panel edge, independent of the centered empty-state body padding. Text wraps within the same panel on narrow screens.
- Presentation only: no data, calculations, permissions, mutations, notifications, audit or downstream workflow changes. Success, Empty, Error, Processing and Recovery behavior unchanged.
- Validation: production build passed; manual desktop/mobile visual checks remain untested. No server logic changed.


## Distinct insight summary and next steps (2026-10-07)

- Shared Sales/Inventory product dialog: summary retains the recommendation; next steps provide checks and follow-through for purchase, count correction, or activity review. Sales review focuses on units sold/returns; inventory review focuses on receipts/adjustments and physical stock. Insufficient history asks for more evidence. No implied replenishment for non-purchase actions. CSV/HTML exports use the same steps.
- No calculations, records, permissions, action routing, notifications or audit changes. Existing Success/Empty/Error/Processing/Recovery behavior preserved. Edge: missing history uses conditional guidance, long text wraps in existing responsive dialog.
- Validation: targeted ESLint and 3 existing action tests passed; production build passed with existing bundle/import warnings. Manual dialog/export layout checks remain untested.


## Long transaction references and receiving print (2026-10-07)

- Presentation only: full transaction IDs wrap within a bounded column. Receiving references wrap; printing isolates the receiving report, removes modal height/scroll limits and hides controls. No IDs, data, calculations, permissions, writes, audit or notifications changed.
- Existing Success/Empty/Error/Processing/Recovery behavior retained. Edge: long IDs and multi-page receipts use wrapping and printable flow. CSS production build passed; PO detail ID also wraps in its receipt row. Manual print-preview and desktop/mobile checks remain untested.


## Receiving modal and transaction reference follow-up (2026-10-07)

- Removed Receiving Report print control and its dedicated print overrides. Prevented summary/items/history from flex-shrinking inside the scrollable report body, resolving clipped summary content. PO transaction ID row uses two equal columns with a 16px gap and full-value wrapping. No record, calculation, permission, notification, audit or mutation changes.
- Success/Empty/Error/Processing/Recovery unchanged. Edge: long references and long receiving histories retain natural content height. Targeted ESLint and production build passed (existing bundle/import warnings); manual browser layout checks untested.


## Replacement receipt typography (2026-10-07)

- Regular weight for replacement receipt details in preview and its thermal print document; headings and settlement total remain emphasized. Removed artificial print text stroke. No amounts, records, permissions, actions, notifications or audit changes. Existing success/empty/error/processing/recovery unchanged. Long-text wrapping retained. Manual preview/printer checks untested.
- Validation: targeted ESLint and production build passed (existing bundle/import warnings). Presentation-only change; server behavior unchanged.


## Replacement Report close alignment (2026-10-07)

- Scoped close button dimensions/padding and SVG sizing to the report header; prevents inherited button padding from shifting the X. Close handler and accessible label unchanged. Presentation only: no records, calculations, permissions, notifications or audit impact. All asynchronous states unchanged; constrained layout retains fixed-size close target. Manual visual check pending.
- Validation: production build passed with existing bundle/import warnings. CSS-only change; no applicable JS lint or server test changes.


## Purchase watch receiving badge (2026-10-07)

- Scoped badge sizing includes padding and allows Partially Received to wrap at the space within its cell. Other status colors and values unchanged. CSS-only: no records, calculations, permissions, notifications, audits or workflows affected. Existing async states unchanged. Manual desktop/mobile visual check pending.
- Validation: production build passed with existing bundle/import warnings, including the Replacement Report close-button change. CSS-only; no applicable server tests.


## Compact partial receiving status (2026-10-07)

- Watch displays Partial on one line with Partially Received in title/accessible label. Retains shared 30px badge height, colors and status calculation. Supersedes two-line styling. UI-only; records, permissions, async states, notifications and audits unchanged. Manual visual check pending.


## Gemini product analysis sections (2026-10-07)

- Sales/Inventory generation requests three analysis cards and three distinct next steps from Gemini; shared product dialog and CSV/HTML exports consume those sections. Existing top-12 priority scope retained; other products or invalid/missing AI sections explicitly show Calculated labels. Existing numerical calculations, action routing, permissions, records, notifications and audit unchanged. Input history and uncertainty guide analysis; unknown causes must not be invented.
- Success: complete generated sections shown. Empty/partial: validated per product with calculated fallback. Error/recovery: existing retry and snapshot retention retained. Processing: existing generation loader/gate retained. Edge: bounded strings, incomplete arrays, missing history and per-product provenance handled. No additional external calls beyond authorized Generate Insights workflow.
- Validation: targeted ESLint, production build and 21 mocked Gemini generation tests passed, including both report types, preserved computed quantities and incomplete-analysis fallback. Live Gemini output quality, credentials/quota, browser display and exports require manual verification.


## Gemini demand and stockout interpretation (2026-10-07)

- Both reports send actual chart series, stockout probability and history to Gemini. Validated demandAnalysis/stockoutAnalysis appear beside chart/risk and in exports; prompt connects them to summary/actions. Computed graph and percentage remain authoritative. Missing AI fields retain calculated guidance; no invented AI attribution. Same priority-product scope and async/recovery behavior. No records, permissions, notifications or audit mutations. Live Gemini and browser review pending.
- Validation: targeted ESLint, production build and 21 mocked generation tests passed. Live Gemini response quality remains unverified.


## Inventory watch table layout (2026-10-07)

- Replaced spotlight cards with purchase-watch-style table, first five urgent products and Show more increments of five. Same stock calculations, highlight and PO draft handoff; no record/financial writes, permissions, notifications or audit changes.
- Success: current stock/status and count. Empty: existing watch visibility and page empty state retained. Processing/error/recovery: shared product query and retry unchanged. Edge: all urgent records remain accessible; long names wrap, narrow screens scroll table, existing selections persist. Manual browser and PO handoff checks pending.
- Validation: targeted ESLint and production build passed with existing bundle/import warnings. Presentation-only update; server write paths unchanged.


## Inventory watch proportions (2026-10-07)

- Combined product/SKU into a two-line cell, compact 30px outlined actions, 26px single-line badges, and rebalanced column widths. Scoped overrides prevent global primary-button sizing. Data/actions/permissions and all async states unchanged; no business mutations. Manual visual check pending.
- Validation: targeted ESLint and production build passed (existing bundle/import warnings); live browser visual verification remains pending.


## Inventory watch header/action correction (2026-10-07)

- Removed global primary-button class from inline Create PO; uses dedicated compact style. Explicit colgroup and matched header/cell padding prevent uneven column spacing; headers remain single-line. All handlers, data, permissions and asynchronous states unchanged. No mutation changes. Validation pending.


## Expandable report recommendations (2026-10-07)

- Sales and Inventory Recommended Action cells show a two-line preview for overflowing text with See more/See less. Full inventory recommendation retained instead of first-sentence extraction. Each row expands independently; changed text resets expansion; keyboard buttons expose aria-expanded and aria-controls. Short text needs no toggle; ResizeObserver checks actual line overflow as columns resize. Toggle text is gray. Existing report loading/empty/error/recovery and permissions unchanged. No calculations, records, notifications or audit writes. Validation pending; manual browser checks outstanding.

- Toggle placement: gray See more sits at the end of the second preview line with reserved text space; See less follows expanded text. Manual narrow-column verification pending.
- Validation: targeted lint and production build passed; visual browser verification remains pending.


## Recommendation overflow detection (2026-10-07)

- Toggle eligibility measures unclamped text at the full column width, independent of reserved button space. Text fitting two lines has no control; longer text expands/collapses. ResizeObserver recalculates on width changes and resets expansion when text fits. Both reports share this UI; no business data or async workflow changes. Validation pending.
- Validation: targeted ESLint and production build passed with existing bundle/import warnings. Manual short/two-line/long-text and resize browser checks remain pending.


## Separate inventory demand and risk evidence (2026-10-07)

- Status/Key Metric headers unchanged. Demand uses sales velocity bands (<2, 2-<5, >=5 units/day), never stockout probability. Seven valid daily observations and positive recorded sales required; matched catalog creation date excludes new products. All-zero history is conservatively insufficient because availability/missing observations are not known. Risk uses coverage and variability; constant histories no longer expose synthetic 1/99 percentages. Gemini receives classifications and evidence limits, and cannot override them. Table/dialog/CSV use risk labels and insufficient-data guidance.
- Existing permission/generation loading/retry/fallback retained; no inventory/financial writes or audit changes. This is an operational evidence gate, not a validated predictive model. Live-data and browser checks pending.
- Validation: targeted lint/build passed, 24 server tests and 3 product-insight tests passed. Live Gemini and browser behavior remain unverified. Inventory chart suppresses forecasts explicitly marked insufficient evidence.


## Sales forecast metric honesty (2026-10-07)

- Headers preserved. Expected identifies horizon total, Range explicitly units/day (not confidence interval), Confidence shows Not validated instead of sales-volume-derived percentage. Insufficient history/new products suppress Expected/Range/chart; Gemini receives confidence limitations. Dialog/export confidence matches table. No financial/stock writes, permissions, notifications or audit changes; existing async recovery retained. Live browser checks pending.
- Validation: targeted lint/build and 24 server tests passed. Browser and live Gemini verification pending; confidence is intentionally not presented as a validated percentage.


## Recommendation display simplification (2026-10-07)

- Removed See more/See less from both report tables; compact preview retained. Shared detail section renamed Recommended Action and now displays full recommendation above supporting action steps. CSV/HTML exports use matching heading and full text. Removed unused expandable component. No calculation, permissions, records, notifications or audit changes; all asynchronous states unchanged. Manual modal/export layout check pending.
- Validation: targeted lint and build passed with existing bundle/import warnings. Browser layout verification remains pending.


## Full recommendation-only detail panel (2026-10-07)

- Both report dialogs show full Recommended Action text only; removed numbered next steps and corresponding CSV rows. Desktop grid allows recommendation content to grow instead of fixed 224px clipping. Existing fit-to-screen and mobile scrolling retained. No calculations, permissions, records, notifications or async workflow changes. Manual browser/export layout verification pending.
- Validation: targeted lint and production build passed (existing warnings). Browser visual check remains pending.


## Align product details with forecast (2026-10-07)

- Shared Sales/Inventory dialog bottom row uses the same desktop grid tracks as the forecast row: Recommended Action under summary; Product & Replenishment Details begins under Demand Forecast and spans the risk column. Print uses matching alignment; mobile stacking unchanged. CSS only; no data, calculations, permissions, actions or async-state changes. Manual visual verification pending.
- Validation: production build passed with existing bundle/import warnings; no JS/server logic changed.


## Recommendation panel content height (2026-10-07)

- Recommended Action aligns to the top and uses content height instead of stretching to adjacent product details in both report dialogs/exports. Long text continues to wrap naturally; mobile layout retained. CSS only; data, calculations, permissions, actions and asynchronous states unchanged. Manual visual check pending.
- Validation: production build passed with existing bundle/import warnings. CSS-only change; no applicable server tests.


## Sales insights desktop table fit (2026-10-07)

- Removed forced 1060px minimum for desktop viewports >=1100px; fixed percentage columns fit their wrapper with long text wrapping. Small-screen horizontal scrolling retained. No data, calculations, permissions, notifications or workflows changed; existing async states unaffected. Manual 100-percent zoom visual check pending.
- Validation: production build passed with existing bundle/import warnings. CSS-only change; manual desktop/mobile inspection pending.


## Insight pagination separator (2026-10-07)

- Added scoped top border to Inventory and Sales insight pagination footers. Existing See More, counts and all success/empty/error/loading/recovery behaviors unchanged. CSS only; no record, calculation, permission or audit changes. Manual visual check pending.


## Insight Action column width (2026-10-07)

- Both reports reserve 76px for the final Action column and prevent header word breaking. Keeps view controls accessible after desktop table fitting. CSS only; all business logic, permissions and async states unchanged. Manual visual check pending.
- Validation: production build passed (existing warnings), including shared pagination separator. Manual visual verification pending.


## Spike-aware Gemini interpretation (2026-10-08)

- Sales/Inventory prompt reviews sales concentration, observed days and availability gaps without inventing bulk-order causes or discarding spikes. Requires limitations across demand analysis, summary, recommendation and stockout interpretation; provisional order quantities may be reviewed before purchase. Corrected method description to Holt smoothing/average-demand approximation. No forecast formula, records, permissions, notifications, audit or mutation changes. Existing generation/fallback/loading/retry behavior retained. Mock prompt tests added; live Gemini quality and forecast validation remain outstanding.
- Validation: server syntax and 23 mocked generation tests passed. No frontend code changed; live Gemini response quality not verified.


## Explicit forecast evidence safeguards (2026-10-08)

- Both report responses flag a single day contributing >=50% of units across >=7 observations as concentration, not a proven bulk sale/outlier. Missing/short/zero histories require verification. Recommendations prioritize verification and mark positive suggested quantities provisional. Summary shows a separate data-check notice; risk explicitly discloses unvalidated accuracy and spike sensitivity; CSV/HTML retain caveats. Existing numeric forecasts/PO draft quantities, permissions and write paths unchanged. Generated AI text remains distinct from deterministic data check. Existing loading/retry/fallback retained. Live Gemini and browser layout checks pending.
- Validation: targeted ESLint/build and 26 mocked/server tests passed with existing warnings. Summary action card also uses verification guidance when evidence is weak. Manual live output/layout review pending.


## Forecast chart and review-mode consistency (2026-10-08)

- Fixed chart container at 250px to prevent collapse when top panels align to start. Sales stockout calculation now uses the same horizon total as sales forecast, while inventory retains its mean-demand total. Weak/spike evidence suppresses risk rating and routes the dialog action to stock movement review instead of prefilled purchasing. One summary evidence notice retained; risk and summary decision copy shortened. Numeric forecast retained as provisional for inspection, not recalibrated. Existing product permissions/offline guard and exports retained; no stock/financial writes changed. Manual browser, live Gemini and backtesting pending.
- Validation: targeted lint/build and 27 server tests passed with existing warnings. Risk regression verifies the supplied sales forecast total drives the risk calculation. Visual/live-response checks remain pending.


## Withhold spike-driven purchasing forecast (2026-10-08)

- Spike-dominated responses clear expected/range/forecast revenue and recommended quantities; table shows Needs review/Unavailable. Historical chart remains visible without forecast points. Generated narratives that could repeat withheld numbers replaced with explicit calculated review guidance. Dialog/CSV/HTML show unavailable quantities and history only; stock movement review action retained. No stock/financial write or permissions changes. Existing retries/cache intact; regenerate existing snapshots. Manual browser and live Gemini checks pending.
- Validation: targeted ESLint/build and 25 generation tests passed, including both report types with 400-unit spike and withheld purchase quantities. Live/browser checks remain pending.


## SKU-only inventory forecast history (2026-10-08)

- Inventory generation aggregates POS sale movements only when product SKU matches movement code (trimmed, case-insensitive). Removed product-name fallback; missing SKU cannot borrow another product history. Corrected history feeds demand/risk/Gemini/order suggestions and exports; no stock/financial writes, permissions, notifications or audit changes. Existing insufficient-data, generation, error/retry states retained. Same-name/different-SKU regression tests added. Regenerate old insight snapshots to use corrected history. Manual live-data checks pending.
- Validation: targeted ESLint, 2 SKU regression tests and production build passed (existing warnings). No server write changes; manual live product comparison pending.


## Insight eligibility coverage (2026-10-08)
- Sales and Inventory generated tables, counts and recommendation summaries exclude unsupported forecasts; regular reports and stock alerts are unchanged.
- Excluded products remain reviewable with SKU and reason. All-excluded is an empty eligibility state, distinct from filter misses. No-data, invalid/short history, and spike-review cases are excluded.
- Gemini priority input excludes unsupported products; retained response records preserve existing snapshot compatibility. No inventory, financial, notification, audit or permission writes.
- Existing processing lock, retries, retained results on errors, and session/permission handling are preserved. Exclusion list scrolls for large catalogs and wraps long names.
- Manual browser, offline/session recovery and live Gemini scenarios: not tested for this change. History-window expansion is outside this change.
- Verification: targeted client lint, client production build, eligibility regression test, and 30 server insight/caveat tests passed. Existing bundle-size/import and Mongoose test-timer warnings remain.


## Supplier form viewport recovery (2026-10-08)
- Add/Edit supplier use a constrained flex form with one scrollable field region and a non-shrinking footer/header. Errors remain in the scroll region; inputs, processing locks, validation and save handlers unchanged. No business mutations or permissions changed.
- Empty categories, validation recovery, processing and success behavior preserved. Short/mobile viewports can scroll fields while retaining Cancel/Save. Manual live browser scenarios remain untested.

- Backdrop correction: Add Supplier now uses the existing native dialog/top-layer path by default, so ancestor transforms/scroll containers cannot clip the viewport backdrop. Body scroll locks while open and restores on close; Escape retains the processing guard and native focus containment. Live visual verification remains untested.


## Large-cart POS completion (2026-10-08)
- One transaction-scoped bulk stock/status write replaces sequential per-product saves. Shared stock status function preserves Product save rules. Sale, movements and audits remain atomic; cash reporting continues to derive from committed sale records. Notifications remain awaited after commit. Idempotency/recovery unchanged.
- Checkout and offline-sync timeout is 160 seconds, matching existing API duration budget; contextual processing and retained cart/retry paths remain. Insufficient stock aborts before sale/movements; no standalone fallback.
- Added 120-line batch and partial-match abort regressions. Vercel production reproduction, actual timeout logs, concurrent live cashiers and offline recovery are not manually tested.
- Verification: 18 relevant server tests passed, including 120 distinct product lines and aborted stock-match failure; targeted API lint and client production build passed. Live Vercel cause remains unconfirmed without request logs.

## All-history forecast follow-up
- See FORECAST_HISTORY_QA.md for the complete data-flow, eligibility, supply, state and verification matrix. Final cleanup rechecked before push; live Vercel/Gemini/browser scenarios remain untested.


## Inventory Action Mix summary (2026-10-08)
- Expanded summary to two data-based sentences: eligible count, priority counts, replenishment/zero-order action, exclusion count and unvalidated-estimate limitation. Uses existing results; no calculation, permission, loading, error or mutation changes. Browser visual check untested.


## Inventory detail simplification (2026-10-08)
- Removed inventory-only demand/history chart; retained shared forecast calculations for risk and recommendations. Desktop layout uses two columns and content-height rows. Sales chart/details unchanged.
- Inventory detail rows/export details retain SKU/category, stock/reorder, order quantity, cost/value and nonzero pending POs. No mutation, permissions, processing, error/recovery or eligibility changes. Browser responsive/visual scenarios untested.

- Correction: inventory historical bars are retained for the last 7 completed days. Only forecast points, future axis dates, forecast legend and boundary line are removed from the inventory chart. Sales chart and underlying calculations remain unchanged; three-column top layout restored.


## Insight coverage layout (2026-10-08)
- Shared Sales/Inventory eligibility section now has compact count badges, keyboard-native expand/collapse control and a bounded scroll list with separate product/SKU/reason. Responsive stacking, long-text wrapping and focus styling included. Empty/no-products messaging retained. No data, permission or mutation changes. Live visual check untested.


## Sales summary/details parity (2026-10-08)
- Sales Action Focus has two data-based sentences covering eligibility, demand counts, horizon total, evidence exclusions and unvalidated accuracy. Sales detail rows now match compact inventory fields, including pending orders only when nonzero; chart remains unchanged. Shared detail exports use the same compact rows. No calculations, mutations, permissions or async-state changes. Browser visual check remains untested.

- Sales insight table: removed per-row Next N days sublabel and units/day suffix in Range; values, headers and descriptive range tooltip retained. Display-only; no async or business behavior changes.


## Provisional spike eligibility (2026-10-09)
- Both reports allow concentrated sales when at least 7 completed observation days and 3 distinct selling days in the last 30 days exist. Spike remains in calculation and warning; no fabricated data or implied validation. One/two selling days and missing history remain excluded.
- Eligible spikes receive provisional forecast/order labeling and verification-first recommendation; numerical forecast/risk remain unvalidated. Existing async states, permissions and write validation unchanged. Memory snapshot version invalidates prior eligibility. Manual live/browser tests untested.


## Risk circle and summary display (2026-10-09)
- Inventory risk circle displays existing calculated percentage rather than High/Moderate/Low; missing/withheld risk remains N/A. Removed yellow evidence banner from shared insight summary; evidence calculations, exported warnings and provisional recommendations remain. No mutation/permission/state logic changed. Live browser check untested.

- Chart clarity: replaced H/D technical caption with plain-language bar/line explanation; inventory history card aligns to content height instead of stretching to adjacent panels. No calculation changes. Browser visual verification untested.

- History card alignment correction: inventory chart stretches with the AI Summary row; chart canvas grows into available height instead of leaving blank space. Mobile retains fixed chart height. Visual verification pending.

- Demand Forecast readability (2026-10-09): enlarged analysis paragraph, legend, chart axes, tooltip, and caption; spacing uses available card area. Both Sales and Inventory chart text remains readable without changing calculations or async behavior. Browser visual check pending.


## Sales evidence labels (2026-10-09)
- Confidence column displays observable sales-history support: Limited evidence, Moderate evidence, Strong sales history, or Insufficient data. At least 60 observed days and 15 selling days in the last 30 are Strong; 30/8 are Moderate; concentrated spikes remain Limited. Hover explanation states accuracy has not been measured. No accuracy percentages or backtesting claims.
- Snapshot version invalidates prior labels. Eligibility, demand/stock calculations, Gemini output, permissions and mutations unchanged. Missing data remains excluded. Manual browser verification untested.


## Sales daily range interpretation (2026-10-09)
- Replaced min/max of flat daily forecast with weighted daily mean plus/minus one observed standard deviation, rounded outward to whole units and floored at zero. A truly constant series renders one value. Tooltip identifies this as historical daily variation, not validated confidence or guaranteed bounds. Forecast totals, chart, risk, recommendations and writes unchanged. Browser visual check untested.


## Report-specific recommendations (2026-10-09)
- Removed shared hardcoded spike verification prefix. Sales fallback/provisional guidance centers on completed-sales pattern and sales target; Inventory guidance uses on-hand stock, reorder point, due PO units and computed order quantity. Gemini narrative remains when complete except concentrated sales where evidence-safe typed guidance takes precedence.
- Same SKU may have a shared numeric demand estimate but report-specific action. Existing eligibility, risk, orders, permissions, processing and error/recovery unaffected; no business writes. Snapshot version invalidates old repetitive text. Live Gemini/browser verification untested.

- Spike recommendation source (2026-10-09): valid Gemini recommendation is retained when it names the concentrated demand, calls for verification, fits Sales/Inventory purpose and does not contradict computed order quantity. Calculated report-specific fallback applies to missing/invalid AI content. Recommendation source is included in response; cache version invalidates stale generated text. Gemini quota cannot be inferred from table wording. Live provider/account verification untested.

## Gemini-only generated recommendations (2026-10-09)
- Eligible Sales and Inventory Recommended Action text comes only from the matching Gemini response, including concentrated but eligible sales spikes. Priority items retain full narratives; additional eligible SKUs are sent as compact action inputs in the same request. Server-calculated forecasts, quantities, risk, and stock/PO writes remain unchanged.
- Missing, malformed, contradictory-order-quantity, quota, timeout, or incomplete Gemini recommendations show "AI recommendation unavailable. Generate insights again to retry." in table, detail, and CSV instead of a calculated action. Excluded products keep an evidence-review instruction and are not treated as generated recommendations. Snapshot key changed to avoid cached old text.
- Processing and duplicate generation remain under the existing insight gate; no inventory or financial mutations occur. Manual browser check and live Gemini quota/response check remain untested.

## Evidence-shaped sales daily forecast (2026-10-09)
- Sales chart daily points now follow the recent per-SKU direction only with seven completed days, sales on at least four days, selling activity in both early and late portions, and no dominant peak. The capped change shapes the line while preserving the existing all-history weighted seven-day total, stockout calculation, order quantity, risk and inventory/sales numerical parity. Flat remains the honest result for steady, sparse or spike-dominated history.
- Gemini receives the server-computed daily points and is instructed not to claim validated growth or seasonality. The chart caption explains the conditional shape. Snapshot version invalidates earlier flat charts. There are no inventory/financial mutations, permission changes, notifications or audit writes. Existing loading, empty, error, retry and export behavior remain; manual browser and live Gemini verification untested.

- Flat-line follow-up (2026-10-09): a daily-shape explanation is now returned per SKU and shown below the Sales chart. A dominant peak or fewer than four recent selling days keeps daily expected demand level; this is deliberate uncertainty handling, not a browser plotting fault. Recent trend only shapes points when evidence supports it. Forecast total, risk, orders, permissions, exports and writes are unchanged. Browser check with the four reported local SKUs remains untested.

## Local FLOOR DRAIN forecast demo (2026-10-09)
- Development-only FINSTOCK_LOCAL_INSIGHT_DEMO=floor-drain substitutes a labeled synthetic 30-day completed-sales history for Sales insight SKU 379-2F. The last seven days are 12, 18, 24, 30, 36, 42, 48 units, sufficient to exercise the per-SKU upward shape. The demo is disabled when NODE_ENV=production or VERCEL is set, and leaves other SKUs and Inventory insights untouched.
- The substitution is read-only and occurs after loading the real owner-scoped inputs. No Sale, Product stock, StockMovement, PO, cash, report, notification or audit records are written. The Sales dashboard, row, detail dialog and CSV label the scenario LOCAL DEMO; its detail purchase action is disabled. Original real sales remain available as soon as the local flag is removed and insights regenerated. Live localhost browser visual verification remains untested.

- Daily forecast tooltip clarity (2026-10-09): the Sales chart now shows rounded whole-unit daily estimates (or "Less than 1 unit") with an estimate label. The underlying per-day fractional expected values and seven-day total remain unchanged, so rounding the display cannot alter stockout risk or ordering. Historical sales tooltip remains actual whole units. Client formatter test added; manual browser hover remains untested.

- Zero-demand chart labeling (2026-10-09): a computed zero seven-day total already yields seven zero daily points; the tooltip now says "0 units (estimate)" instead of "About 0". Missing/insufficient evidence still displays unavailable rather than a false zero, and small positive expected demand still displays "Less than 1 unit" rather than asserting no sale. Forecast math, order/risk calculations, reports, permissions and mutations unchanged. Manual browser check untested.

## Inventory insights decision engine - Phase 1 (2026-10-09)
- Impact: Supplier (model, validation, create/update, audit log of the full supplier), loadDemandInputs, new server/utils/inventoryDecision.js, routes/insights.js (inventory type only), Inventory & Reports table/KPIs and the product insight dialog badge. Sales report calculations, sharedForecast and saved-snapshot fields are unchanged; no stock, StockMovement, sale, PO, cash or notification writes.
- Supplier lead time is optional (whole days 1-365, null clears), validated by zod and the controller. Source order: supplier value, then median of 3+ received POs for that SKU/supplier, then unknown (supply.leadTimeSource says which). Forms: Add (SupplierFormModal / SupplierCreateModal) and the inline edit form in Supply & Procurement; blank means unknown and is sent as null.
- Server now returns per inventory item actionCode, priority (Critical/Warning/Stable/Overstock/Review), daysOfCover, stockoutDate, dailyDemand, leadTimeDays, orderQuantity (net of due POs), orderValue, reasonCodes, plus a top-level actionMix. suggestedReorderQty/recommendedUnits for inventory equal orderQuantity so counts, totals and Gemini quantity checks share one number. Legacy riskLevel/urgencyLabel are derived from the decision. Items are sorted most-urgent first.
- Client-side getInsightPriority logic removed: the client only maps the server priority to a badge; snapshots without a priority display as Review. "Opportunity" is now "Overstock / Slow-moving"; "Top Opportunity" KPI is "Most Urgent". The Suggested Reorder total no longer falls back to forecast demand when the order quantity is 0.
- Unknown lead time: reorder level is the trigger and reason code LEAD_TIME_UNKNOWN is returned. Open POs with no or past expected date are not counted as arriving (PO_DATE_UNCERTAIN).
- Deferred: removing the unused Holt/buffer helpers (forecasting.js is still exercised by tests and the Sales fallback path), the "Set supplier lead time" UI hint, Action Mix panel and dialog wording (Phases 2-3). Gemini still writes text from the previous prompt.
- Tests: server/__tests__/inventoryDecision.test.js, loadDemandInputs.test.js (lead time sources), supplierRouteValidation.test.js (lead time bounds). Untested manually: add/edit supplier with and without lead time, clearing a saved lead time, Inventory insights table with mixed priorities, filter chips, dialog badge, old saved snapshot display.
- Recent-pace check (2026-10-09): the decision engine compares the usual weighted daily rate with the last-7-day rate. If the recent rate is at least 2x usual and at least 1 unit/day higher, timing (days of cover, stockout date, action) uses the faster rate, reason RECENT_SURGE is returned with recentDailyDemand and daysOfCoverUsual, and order size still uses the usual rate so one bulk day does not inflate purchases. Spike-dominated products with enough history are no longer forced to Review; SALES_SPIKE is a reason code only. Tests added (FLOOR DRAIN case). Untested manually: UI display of both paces (Phase 3).

## Inventory insights Phases 2-3: Gemini explains, simpler UI (2026-10-09)
- Impact: routes/insights.js (inventory with authenticated server data only; Sales and the unauthenticated legacy path are unchanged), new server/utils/inventoryExplanation.js, Inventory & Reports (summary, Action Mix, table, filters), new InventoryInsightDialog (Sales keeps ProductInsightDialog), InsightSummary (now used). No stock, sale, PO, cash, notification or audit writes. The insight request still passes the existing per-owner gate and releases it on success and on error.
- Gemini now makes one call for up to 25 eligible products (the rest use calculated text) with a structured schema: productId, actionCode (enum), reason, recommendation, watchOut, plus a catalog summary. The prompt is about 25 lines. The response is accepted per product only if actionCode equals the server's and every number in reason/recommendation/watchOut is one of that product's server figures (stock, days of cover, usual/recent pace, order quantity and value, lead time, due units, stockout date parts, biggest recent day). Otherwise that product shows server-written plain wording labelled Calculated. A failed or timed-out call, a missing API key, or an invalid summary falls back the same way (summary labelled Calculated); the action, priority and numbers always come from the server. narrative, nextSteps and analysisSummary are no longer requested for inventory.
- UI states: loading (existing InsightLoader), empty (no products yet / no filter match with "Show all products"), error (existing retry; Gemini failure is not an error - calculated wording is shown), stale snapshots without actionCode show a notice to regenerate. The Action Mix has no minimum bar width, so an action with 0 products shows no bar and is disabled; clicking an action filters the table and clicking again clears it. Dialog: verdict (coloured by situation, green when nothing to do), Why (reason, stock, days it lasts, usual vs last-7-day pace, last 7 days chart), Watch out (only when present), order quantity and value (only when ordering), More details collapsed, export (printable page / CSV), primary button purchase order when ordering else stock movement with a matching icon. No "accuracy not validated" text, ring percentage or Forecast Period header in this dialog.
- Tests: server/__tests__/inventoryExplanation.test.js (number check, wrong action, invented number, Gemini down, no key, single call and prompt size, plain wording and surge), insightsGeneration.test.js updated for the new inventory response, client/tests/inventoryInsightView.test.mjs.
- Not done / untested manually: live Gemini output quality and the exact words; browser rendering of the new table, Action Mix, dialog, mobile layout and printable export; keyboard focus order in the new dialog; permission-restricted users (button hidden when purchase/stock permission is missing); stale-snapshot notice. Phase 4 (backtest) and Phase 5 (reorder report) not started. Holt/buffer helpers still present for the Sales fallback.

## Inventory insights: earlier table and dialog restored (2026-10-09)
- At the owner's request, Inventory & Reports again shows the earlier insight layout: Risk Distribution and Action Mix panels, priority filter pills, the Product / Category / Status / Key Metric / Recommended Action / Priority / Action table, and ProductInsightDialog. Priority buckets are Critical, Warning, Review, Overstock / Slow-moving and Stable, read from the server decision; items without a server priority show Review.
- Not in use by this page now: InventoryInsightDialog, inventoryInsightView.mjs, the InsightSummary panel, the stale-snapshot notice and the ia-* styles (files kept). The server decision engine, plain-language explanations, supplier lead time and the corrected Suggested Reorder total are unchanged. Read-only; no stock, sale, PO, cash, notification or audit writes.
- Known with this layout: the Action Mix bar keeps a minimum width per bucket, so buckets with 0 products still show a sliver; with the new server response the dialog's summary cards use calculated wording because analysisSummary is no longer requested for inventory.
- Checks: ESLint on the page and client build pass. Untested manually: browser rendering of the restored table, panels and dialog against a freshly generated server response.

## Generated insight retention extended to 30 minutes (2026-10-09)
- Impact: `INSIGHT_TTL` in client/src/hooks/useInsightSnapshot.js changed from 5 to 30 minutes. It applies to both Sales and Inventory generated results and the product dialog opened from them. Generation API, forecast calculations, exports, permissions and PO/stock write paths are unchanged. No business mutations, audit or notification changes.
- Behavior: results stay for 30 minutes from successful generation; revisiting the page does not extend the time. A browser refresh, logout or account/scope change still clears them, because the snapshot is memory-only. After expiry the Generate Insights empty state returns. Error, processing and duplicate-click handling are unchanged.
- Edge: the snapshot is generated advice, not live stock, and can now be up to 30 minutes old; purchase-order validation still reads current server records. The idle-session timeout (owner warning at 5 minutes, staff at 10) is unchanged and still ends the session, and the snapshot with it, if the user is inactive.
- Checks: client lint and build. client/tests/insightSnapshotBrowser.cjs updated to advance 30 minutes but not run. Untested manually: results still visible after 5+ minutes of active use, expiry at 30 minutes, refresh clearing results.

## Plain-language insight wording (2026-10-09)
- Impact: wording only, for Sales and Inventory insights. Sales Action Focus and Inventory Action Mix paragraphs (client text built from the generated counts), the Sales Gemini prompt in server/routes/insights.js (new WRITING STYLE section for summary, recommendation, AI Insight Summary cards, next steps, demand and stockout analysis), fixed server texts (spike, needs-review, fallback summary, forecastCaveats) and fixed ProductInsightDialog texts (calculated summary cards, Stockout Risk caveat and note, chart notes). Calculations, quantities, thresholds, eligibility, validation of Gemini output, exports' data, permissions, PO/stock write paths, audit and notifications are unchanged.
- Behavior: texts use short everyday sentences and avoid terms such as unvalidated, provisional, evidence and replenishment. Uncertainty is still stated ("estimate, not guaranteed sales"). All numbers still come from the generated data; the excluded-products sentence is omitted when nothing was excluded, and singular/plural is handled. The Stockout Risk note now rounds days of cover to whole days ("less than a day" below 1).
- States: loading, empty, error, retry and Gemini-unavailable fallbacks are unchanged apart from simpler wording. Snapshots generated before this change keep their old Gemini text until insights are generated again.
- Checks: 43 related server tests (insightsGeneration, forecastCaveats, forecastRiskBasis, inventoryExplanation, forecastEvidenceLabel), 8 client insight tests, ESLint on the three changed client files and the client build pass. Untested manually: live Gemini output with the new style rules (wording quality, whether banned terms still appear), browser rendering of the new paragraphs and dialog texts for Sales and Inventory, mobile layout, HTML/CSV export text.

## Sales insight confidence shown as a measured percentage (2026-10-09)
- Impact: Sales insights table Confidence column only. New `backtestConfidence` in server/utils/demandHistory.js, called from loadDemandInputs.js for eligible products; routes/insights.js returns `confidencePercent` and `confidencePeriods` on sales items. The evidence labels (Strong sales history, Limited evidence, ...) and the "Sales history" caption are no longer shown in the table; `confidenceLabel`/`confidenceReason` are still returned for the Gemini prompt and CSV. Forecast totals, range, demand level, recommended units, inventory insights, write paths, audit and notifications are unchanged.
- How it is measured: the same weighted-average estimate is replayed on up to 4 earlier periods of the selected length (7/14/30 days) using only sales before each period, then compared with what actually sold. Score per period = 1 - |estimate - actual| / larger of the two; the percentage is the average, limited to 1-99. It describes how close the method was on this product's past sales, not a guarantee.
- States: products without enough history for one past period (about the selected period plus 7 days), spike-withheld products and snapshots generated before this change show "Not enough data" with a tooltip. Read-only calculation from server sales records; nothing is stored.
- Edge: with a 30-day period most products get only 1 or 2 test periods, so the percentage is rough; the tooltip states how many periods were used.
- Checks: demandHistory, loadDemandInputs and insightsGeneration server tests (42) pass, including a new backtest test; ESLint on SalesReport.jsx and client build pass. Untested manually: the column in the browser with real data, tooltip text, mobile layout.

## Sales product dialog: Forecast Confidence replaces Stockout Risk (2026-10-09)
- Impact: ProductInsightDialog when opened from Sales insights only; the Inventory dialog keeps Stockout Risk. The panel shows the backtested confidence ring, a High/Moderate/Low label (75% and 50% cut-offs), how many past periods were tested, the last tested period (estimated vs sold) and expected revenue for the period. Server: `backtestConfidence` also returns `lastPeriod`; routes/insights.js returns `confidenceLastPeriod`. Sales CSV export rows now list Forecast Confidence, Confidence Basis and Expected Sales instead of the stockout rows; the HTML export follows the dialog. Calculations of demand, stock, orders, write paths, audit and notifications are unchanged.
- States: no confidence (short history, spike-withheld forecast, or a snapshot generated before this change) shows a grey ring with N/A and "Not enough data yet" / "No estimate to test"; missing price falls back to expected units; no estimate shows "No sales estimate is shown for this product yet."
- Note: Gemini still returns stockoutAnalysis for sales items; it is no longer displayed in the Sales dialog.
- Checks: demandHistory and insightsGeneration server tests (39), productInsight client tests, ESLint on the dialog and client build pass. Untested manually: the panel in the browser (desktop, 1100px and mobile layouts), ring colors, HTML and CSV export output, Inventory dialog unchanged.

## Product insight dialog: Recommended Action moved into the summary (2026-10-09)
- Impact: ProductInsightDialog for both Sales and Inventory. The third summary card ("Recommended Decision" and its calculated/needs-review variants) now shows the Recommended Action text, and the separate Recommended Action panel is removed; Product & Replenishment Details spans the full width. CSV export no longer repeats the Recommended Action row because the summary rows include it. No server, calculation, permission or write-path changes; the footer action button is unchanged.
- States: without a recommendation the card shows "AI recommendation unavailable. Generate insights again to retry."; needs-review products show the server's check-first action in the card.
- Checks: ESLint on the dialog and client build pass. Untested manually: card and full-width details layout on desktop, 1100px and mobile, long recommendation text, HTML/CSV export.

## Product insight dialog: Product & Replenishment Details removed (2026-10-09)
- Impact: ProductInsightDialog for both Sales and Inventory. The Product & Replenishment Details panel (SKU, category, current stock, reorder point, recommended/provisional order, unit cost, estimated order value, outstanding PO units) is no longer shown in the dialog or the HTML export. The same rows are still written to the CSV export. SKU, category and supplier remain in the dialog header; the footer action button still shows the order quantity for purchase actions. No server, calculation, permission or write-path changes.
- Checks: ESLint on the dialog and client build pass. Untested manually: dialog height and scaling without the bottom row on desktop, 1100px and mobile; HTML/CSV export.
- Follow-up (2026-10-09): at the owner's request the Product & Replenishment Details panel is shown again for Sales and Inventory, now spanning the full dialog width (the separate Recommended Action panel stays removed). The entry above no longer applies to the dialog or HTML export. ESLint and client build pass; browser layout untested.

## Inventory insights: Review bucket removed, Slow-moving label (2026-10-09)
- Impact: Inventory & Reports insight panels only (Risk Distribution rows, Action Mix legend/bar, priority filter pills, priority badge, dialog badge). The Review bucket and filter are no longer listed, and "Overstock / Slow-moving" is labelled "Slow-moving". Server decisions, action codes, counts for other buckets, orders and write paths are unchanged.
- Edge: products without enough sales history are already excluded from the insight list, so Review had no members with current server responses. A snapshot generated by an older server (no priority) still shows a Review badge and appears only under All.
- Checks: ESLint on the page and client build pass. Untested manually: panels, pills and badge in the browser with a fresh response.
- Follow-up (2026-10-09): the Status (demand level) column is removed from the Inventory insights table; demand level stays in Sales Reports. Remaining columns: Product, Category, Key Metric, Recommended Action, Priority, Action, with widths rebalanced and the empty-state row spanning six columns. Display only; no data, server or export changes. ESLint and client build pass; browser layout (desktop and narrow widths) untested.

## Inventory insights table layout and one-sentence recommendations (2026-10-09)
- Impact: Inventory insights table styles (Inventoryreports.css) and server/utils/inventoryExplanation.js (Gemini prompt and calculated fallback text). A second, more specific set of column-width rules still assumed seven columns after the Status column was removed, which squeezed Recommended Action and widened Priority; widths are now Product 24%, Category 13%, Key Metric 19%, Recommended Action 30%, Priority 9%, Action last. Recommended Action text is left-aligned and may wrap to three lines.
- Recommendation wording: one complete sentence that states the action and the reason with the stock on hand and days it lasts (for example "No need to order yet because the 510 units in stock will last about 90 days."). The same applies to calculated text used when Gemini is unavailable or its answer fails the number/action checks. Decisions, quantities, validation of Gemini output and write paths are unchanged.
- Checks: inventoryExplanation and insightsGeneration server tests (38) and client build pass. Untested manually: column widths in the browser at desktop and narrow widths, live Gemini sentences after regenerating.
- Follow-up (2026-10-09): inventory Recommended Action is now two short sentences (what to do, then why with the stock and days figures), for both Gemini and calculated text. The server also rejects a Gemini recommendation with fewer than 10 words or without any figure and uses the calculated text for that product instead. The table cell may wrap to four lines. inventoryExplanation and insightsGeneration tests (38) and client build pass; live Gemini output and browser layout untested.

## Inventory product dialog: Demand Forecast chart removed (2026-10-09)
- Impact: ProductInsightDialog opened from Inventory insights only. The Demand Forecast / Historical Sales chart panel is no longer shown; the top row is two columns (Insight Summary, Stockout Risk) and one column below 900px. The Sales dialog keeps its chart. The HTML export follows the dialog; the inventory CSV export still contains the daily history and forecast rows. No server or calculation changes.
- Checks: ESLint on the dialog and client build pass. Untested manually: inventory dialog layout and scaling at desktop, 900-1100px and mobile widths; Sales dialog unchanged; HTML export.
- Correction (2026-10-09): the chart panel is restored in the Inventory dialog; the entry above no longer applies. Only the forecast part is removed for Inventory: the panel is titled Historical Sales and shows the bars for the last 7 completed days, without the Forecasted Demand line, legend entry or forecast marker. The Sales dialog still shows the forecast line. ESLint, productInsight tests and client build pass; browser check of both dialogs pending.

## Inventory insights: "forecast" wording removed (2026-10-09)
- Impact: wording only, Inventory side. Action Mix paragraph ("included in the inventory insights", "suggestions based on your sales records"), empty states ("No eligible products", "Choose how many days to plan for...", "Product insights vs. the reports below"), Inventory dialog header ("Planning Period"), and the Inventory CSV export (Planning period label, no Demand Forecast Analysis row, daily rows list Historical Sales only). Sales wording is unchanged. Not changed: the "7/14/30 Day Horizon" selector labels and internal names.
- Checks: ESLint on both files and client build pass. Untested manually: texts in the browser and the inventory CSV export.

## Sales Recommended Action: two sentences (2026-10-09)
- Impact: Sales Gemini prompt in server/routes/insights.js (recommendations for priority items and actionRecommendations are two short sentences: what to do, then why with that product's numbers) and the Sales insights table cell, which may now wrap to four lines instead of two. Quantities, validation of order quantities in Gemini text and write paths are unchanged. Unlike Inventory, Sales has no calculated two-sentence fallback: an invalid or missing Gemini recommendation still shows "AI recommendation unavailable".
- Checks: insightsGeneration server tests and client build pass. Untested manually: live Gemini output and row height in the browser.

## Sales insights overview redesign (2026-10-09)
- Impact: Sales Reports insight overview only (Inventory unchanged). KPI cards are now Products Forecast, Expected Units for the period with a "likely X to Y" range, Expected Revenue for the period and Top Product by expected units. Demand Distribution uses one bar color, the label "Medium Demand" and a footnote with the daily-unit bands. "Action Focus" is replaced by "Forecast Summary": total units and revenue, a summary paragraph, Rising/Steady/Falling product counts and a source line. The action-mix bar and legend are removed. No changes to forecasts, table rows, exports or write paths.
- Data: all figures come from the generated items. Revenue = sum of expected units x price. The range is the total plus/minus one standard deviation from each product's recorded daily variance (not a guarantee; hidden when below 1 unit). Rising/Falling use the server trend direction from the last 7 days. Server: the Gemini summary prompt now receives expected units, revenue, top three products and trend counts, and `aiSummary` is returned only when every number in it matches those totals; otherwise the calculated paragraph is shown and the source line reads "Calculated from your sales forecast".
- States: loading, error, empty and cooldown states are unchanged. Snapshots generated before this change have no aiSummary and show the calculated paragraph.
- Checks: insightsGeneration server tests (31), ESLint on SalesReport.jsx and client build pass. Untested manually: card and panel layout on desktop and mobile, live Gemini summary, long product names in the Top Product card.
- Follow-up, Sales insights table (2026-10-09): the Status column is titled Demand; the Range column is replaced by Trend (Rising / Steady / Falling from the server's last-7-day direction, "Unavailable" for withheld forecasts); the Expected column is titled with the period and shows units, a per-product "likely X to Y" range (one standard deviation from recorded daily variance, hidden below 1 unit) and expected revenue ("Price not set" when the product has no price). Display only; rangeLow/rangeHigh are still returned and exported. ESLint and client build pass; browser layout and narrow widths untested.

## Sales product dialog: three fact-based summary cards (2026-10-09)
- Impact: Sales ProductInsightDialog summary, Sales table Trend column and Forecast Summary trend counts. New server/utils/salesSummaryCards.js; demandHistory.js adds `prior7Units` and `weekdayPattern` to historySummary; routes/insights.js returns `salesTrend`, `insightCards` and `insightCardsSource` on eligible sales items and adds a sales-only card section to the Gemini prompt. Inventory is unchanged. No write paths, audit or notification changes.
- Cards (existing card layout kept): 1) "Demand is rising/steady/falling" comparing last week with the week before and the next one or two forecast weeks; 2) "<Day>s lead the week" only when one weekday averaged at least 1.5x the others (and at least 1 unit more) over the last 4 weeks and sold on its last two occurrences, otherwise "No standout day"; 3) "What this means" with expected units, revenue and one action. The forecast itself does not model weekdays, so no per-day forecast is stated.
- Integrity: Gemini wording is used only when all three cards are present and every number is one of the calculated facts; otherwise calculated cards are shown and the heading/source line say "Calculated". The source line reads "Written by AI from the forecast. The numbers are calculated, not written by AI." for Gemini cards. Products outside the 12 Gemini priority items always use calculated cards.
- Trend definition changed: Rising/Falling now mean last week's units differ from the week before by at least 10% and 2 units (needs 14 observed days); previously the 7-day shape was used. Older snapshots fall back to the previous field.
- States: withheld (spike) and needs-review products keep the earlier cards with the Recommended Action card; snapshots generated before this change also keep the earlier cards. For Sales products with the new cards, the third card is "What this means" rather than Recommended Action; the recommendation remains in the table.
- Checks: demandHistory (new facts/cards test), loadDemandInputs and insightsGeneration server tests (43), ESLint on the dialog and SalesReport.jsx, client build pass. Untested manually: live Gemini cards, dialog layout with the source line, HTML/CSV export text.
- Gemini availability check (2026-10-09): a read-only reproduction of Sales generation against the real catalog showed the primary model returning HTTP 503 (provider overloaded) on two attempts while the fallback model succeeded; this is not a quota error (429). When all attempts fail the page shows "AI recommendation unavailable" with calculated numbers, and Generate Insights can be retried. A second reproduction returned Gemini recommendations, summary and cards for all six eligible products in about 44 seconds. The literal example sentence was removed from the Sales recommendation rules because the fallback model copied it for every product; action rules by stock and trend replace it.
- Trend and AI summary corrections (2026-10-09): on the real catalog five of six products were labelled Rising because one very large sales day fell in the last week (for example 130 of 130 units on one day). Trend now leaves out each week's biggest day before comparing last week with the week before (still 10% and 2 units); the same data now gives one Rising and five Steady. historySummary gains `last7Peak` and `prior7Peak`; the first summary card adds a note when one day made up at least half of last week's units. The Forecast Summary paragraph is now rejected (calculated paragraph shown) when Gemini spells counts as words or states rising/steady/falling counts that differ from the calculated totals, after a generated paragraph said "one rising, five steady" while the counts were 5 and 1. demandHistory and insightsGeneration tests (40) pass. Note: when FINSTOCK_LOCAL_INSIGHT_DEMO is enabled, FLOOR DRAIN uses synthetic sales for the forecast and trend while its confidence is still tested on real sales.
- Sales recommendation variety (2026-10-09): the fallback Gemini model copied the rule phrases from the prompt ("Hold orders and find ways to move it", "Keep the usual stock") for several products. The rules are now written as situations (a-e) that must not be copied, each recommendation must name the product, no two products may share a first sentence, and "1 unit" grammar is stated. A read-only run on the real catalog with the fallback model returned six different first sentences. insightsGeneration tests (31) pass. Not enforced in code: identical sentences are not rejected by the server.

## Sales product dialog: Stock Check and Forecast Details (2026-10-09)
- Impact: Sales ProductInsightDialog bottom row only; the Inventory dialog keeps Product & Replenishment Details. Stock Check states how many of the forecast days the stock on hand covers and links to Inventory Insights (shown only with the inventoryReports permission or owner access; hidden in exports). Forecast Details shows eight tiles: expected units, likely range, expected revenue, selling price, average per day, busiest day, units sold in the last 14 (or 7) days and trend. Server: weekdayPattern gains `average`. Sales CSV export adds the Stock Check sentence and these figures. No calculation, permission model or write-path changes.
- States: no estimate (spike-withheld or needs review) shows "No estimate yet" / "Not available" tiles and a stock sentence without coverage; missing price shows "Not set"; no standout weekday shows "No standout day"; out of stock and unknown stock have their own sentences. Snapshots generated before this change lack trend, weekday and two-week figures and fall back to the older fields.
- Not done: the link opens the Inventory Reports page, not the specific product, and ordering advice is not repeated in the Sales dialog.
- Checks: ESLint on the dialog, client build and demandHistory tests pass. Untested manually: bottom-row layout on desktop, 900-1100px and mobile, link navigation, permission-restricted users, HTML/CSV export.
- Follow-up (2026-10-09): the source line under the Sales summary cards ("Written by AI from the forecast..." / "Calculated from the forecast.") is removed at the owner's request. The panel heading still reads "AI Insight Summary" or "Calculated Insight Summary". ESLint and client build pass.
- Day-of-week card figures (2026-10-09): "No standout day" now always carries figures. historySummary gains `weekdayStats` (last 28 days: selling days, busiest and quietest weekday averages). With sales on fewer than 8 of those days the card says so instead of quoting averages built from one or two sales. A weekday is named as leading only when both of its last two occurrences beat 1.5x the other days' average and the highest other-day average, after a single 161-unit day had made one weekday "lead". Checked read-only against the real catalog; demandHistory and insightsGeneration tests (40) pass. Live Gemini wording for this card untested.
- Follow-up (2026-10-09): removed the "Open Inventory Insights" button from the Sales Stock Check, and the footer "View Stock Movement" / "Review Stock Movement" button from the product dialog for both Sales and Inventory. The footer still shows "Create Purchase Order (N units)" or "Adjust Stock" when that is the suggested step; Close and Export Report are unchanged. ESLint and client build pass; browser check pending.

## Inventory product dialog: Why This Action and Stock Details (2026-10-09)
- Impact: Inventory ProductInsightDialog bottom row; Product & Replenishment Details is no longer shown in either dialog (its rows remain in the CSV export). Why This Action shows the server's reason for the decision and, when present, its watch-out note; these were returned by the server but not displayed before. Stock Details shows eight tiles: in stock, stock lasts, runs out on, sells per day, reorder point, supplier delivery time, already on order (outstanding PO units) and suggested order with value. Inventory CSV export adds the reason, watch-out and these figures. Display only; decisions, quantities, permissions and write paths are unchanged.
- States: missing figures show "Not available", "Not enough data", "Not set", "No date expected", "A long time" or "None needed"; out of stock has its own values; snapshots without a server reason show a calculated stock sentence.
- Checks: ESLint on the dialog and client build pass. Untested manually: layout on desktop, 900-1100px and mobile, long reason or watch-out text, HTML/CSV export.

## Inventory product dialog: interpretive summary cards (2026-10-09)
- Impact: Inventory ProductInsightDialog summary cards 1 and 2 (card 3 stays Recommended Action). New client/src/utils/inventoryInsightCards.mjs builds them from the server decision fields: card 1 explains the selling pace (usual, faster than usual with the multiple, slower lately, or very slow seller); card 2 explains how long stock lasts and what that means against the supplier delivery time or reorder point (arrives too late, thin buffer, enough time, over 3 months of stock, out of stock). The heading reads "Insight Summary" instead of "Calculated Insight Summary" in both dialogs ("AI Insight Summary" is unchanged when Gemini wrote the cards). No server, decision or write-path changes.
- Why: the previous cards could contradict the action, for example "enough for the expected sales" at the usual pace beside "will last about 5.5 days" at the recent surge pace; the new cards state both paces.
- States: snapshots without decision fields, and needs-review products, keep the earlier generic cards.
- Checks: client/tests/inventoryInsightCards.test.mjs (3), ESLint and client build pass. Untested manually: card text length in the dialog at desktop and mobile widths, export text.

## Inventory: days of stock left replaces risk wording (2026-10-09)
- Impact: Inventory insights table and Inventory ProductInsightDialog. Table: the Key Metric column is titled Stock and shows how long the stock lasts ("Lasts about N days", "Lasts a long time", "Lasts over a year", "Lasts less than a day", "Out of stock") from the server's days of cover, with "N in stock · reorder at N" beneath; the risk wording that repeated Priority is removed. Dialog: the Stockout Risk panel is replaced by Days of Stock Left when the item has a server decision: days in the ring (0, <1, N, 90+), ring fill and color by action, a status line (Order now / Order soon / Wait for the delivery / Enough stock for now / More stock than needed), the expected run-out date with the usual-pace figure during a recent surge, and a supplier delivery note with units already on order. Inventory CSV export lists these instead of the stockout rows. The Sales dialog is unchanged. Display only; no server or decision changes.
- Why: the old panel combined a 7-day stockout percentage at the usual pace (for example 2%), a label derived from Priority (Moderate) and a days figure at the usual pace (29 days) while the recommendation used the recent pace (5.5 days).
- States: items without a server decision (older snapshots, needs review) keep the earlier Stockout Risk panel; the table shows "Not available" for them.
- Checks: ESLint on both files and client build pass. Untested manually: panel and column in the browser, ring colors per action, long notes, mobile layout, exports.

## Inventory insights review (2026-10-09)
- Method: read-only generation against the real catalog (12 products, 6 eligible) plus a read of the page, dialog and server path.
- Fixed (wording/display only): days of cover are given to Gemini and shown as whole days (was "5.5 days", "39.1 days"); cover beyond a year is stated as "more than a year" instead of "11395.2 days" and a run-out date in 2057; the dialog shows "More than a year away" and "not expected to run out in the next 3 months" for long cover; the Gemini prompt forbids causes not in the facts after it wrote "storage is full"; the pace card says "One big sales day" instead of "N times the normal pace" when the surge comes from a single dominant day. inventoryExplanation and insightsGeneration tests (38), inventoryInsightCards tests (3), ESLint and client build pass.
- Open, decision needed (not changed): 1) An out-of-stock product with thin sales history (stock 0, reorder point 20, server action ORDER_NOW, order 20) is listed under excluded products, so Critical shows 0 and Suggested Reorder shows 0. 2) ORDER_SOON can be returned with an order quantity of 0, because timing uses the recent pace and quantity uses the usual pace (206 in stock, Warning, "None needed").
- Open, minor: the server's catalog summary sentence is generated but not displayed on the page; KPI/panel titles still say "Critical Risks" and "Risk Distribution"; no supplier in the catalog has a delivery time for the eligible products, so every product falls back to reorder-point timing; one Gemini attempt returned HTTP 429 during this check.

## Inventory decision corrections after review (2026-10-09)
- Impact: server/utils/inventoryDecision.js (the single source of inventory actions), inventoryExplanation.js, the inventory branch of routes/insights.js, client insightEligibility.mjs, inventoryInsightCards.mjs, ProductInsightDialog and the Inventory insights page. Read-only advice: no stock, purchase order, cash, audit or notification records are written by generation. Downstream: the dialog's Create Purchase Order button passes the suggested quantity to the PO draft, which is still validated when the order is created.
- 1) Products with a clear action are listed even with thin sales history: out of stock with a reorder point (ORDER_NOW, order up to the reorder point) and, new, stock at or below the reorder point (ORDER_SOON, or WAIT_FOR_PO when a due PO lifts it above). They count in Critical/Warning, Suggested Reorder and the action mix, use calculated wording (not sent to Gemini), and their cards say the action is based on stock level and reorder point. Other thin-history products stay excluded.
- 2) An order action never comes with a zero quantity: ORDER_NOW/ORDER_SOON with stock on hand and nothing to order becomes WAIT_FOR_PO when a PO is due, otherwise HOLD (reason NO_ORDER_NEEDED), keeping the surge watch-out.
- 3) Timing pace ignores one dominant day: when one day made up at least half of the last 7 days' units, the pace is the average of the other six days. `paceDemand` is returned; `recentDailyDemand` remains the raw 7-day average.
- Real-catalog result (7-day): Mariwasa3 (0 stock, reorder 20) now Critical with 20 units suggested; FLOOR DRAIN changed from Warning with no order to Stable, about 12 days of stock, with a watch-out; Mariwasa4 and Mariwasa2 changed from Stable to Slow-moving because their single large sale no longer shortens the cover.
- Also: KPI "Critical Risks" is "Need Urgent Action"; panel "Risk Distribution" is "Priority Breakdown"; the catalog summary count includes the newly listed products. Not changed: the server summary sentence is still not shown on the page; Gemini retry behaviour on HTTP 429.
- Checks: inventoryDecision (3 new tests), inventoryExplanation, insightsGeneration server tests (51); insightEligibility and inventoryInsightCards client tests; ESLint and client build; read-only generation on the real catalog. Untested manually: the page and dialog in the browser for a thin-history product, PO draft from its button, mobile layout.

## Sales insights review (2026-10-09)
- Method: read-only 14-day generation against the real catalog (6 eligible products) plus a read of the page, dialog and server path.
- Fixed: 1) Summary cards in the Sales dialog are now calculated from the figures; Gemini contributes only the action sentence in "What this means" (the first sentence of its number-checked recommendation), so the dialog and the table give the same advice. Before, Gemini wrote "too few to tell" for a product that sold on 13 of 28 days and "the ₱13230 amount". The Gemini card instructions and per-product card facts were removed from the prompt. 2) Day-of-week figures use the typical (median) day instead of an average that one large sale skewed (a "43.5 units" Thursday from one 161-unit day). 3) Sales recommendations are told to give selling actions only, not purchasing instructions or quantities; ordering stays in Inventory Insights. 4) The Sales dialog no longer shows Create Purchase Order / Adjust Stock: its quantity came from a different formula than the Inventory decision. The Inventory dialog keeps the button. 5) Rows within a demand level are ordered by expected units (they were ordered by a field that is always empty for Sales). 6) "Moderate" is "Medium" in the filter pills and dialog badge, matching the Demand column and distribution bars. 7) "1 unit" grammar in the table and tiles. 8) The Forecast Summary check ignores digits in product names regardless of letter case; a valid paragraph was being rejected because of "3000MM". 9) Weekly forecast wording ("about 49 a week for the next two weeks").
- Checks: demandHistory, insightsGeneration, inventoryDecision, inventoryExplanation server tests (60), ESLint on the dialog and SalesReport.jsx, client build, read-only generation on the real catalog.
- Open, not changed: the forecast is a weighted average of all history, so it reacts slowly to a sudden change (98 units expected over 14 days after a 262-unit week); confidence stays low (24-57%) for these products because their sales come in single large days; analysisSummary, nextSteps and stockoutAnalysis are still requested from Gemini for Sales but no longer shown, which costs response time; LOCAL DEMO data for FLOOR DRAIN when the demo flag is set. Untested manually: browser rendering of the table order, pills, dialog cards and footer.

## Forecast follows a sustained rise; local demo turned off (2026-10-09)
- Impact: server/utils/demandHistory.js (shared by Sales and Inventory inputs), inventoryEvidence.js (demand level), salesSummaryCards.js, and server/.env. Affects Sales expected units, revenue, likely range centre, daily forecast points, demand level, confidence backtest (it replays the same method) and summary cards. Inventory decisions (action, priority, order quantity, days of cover) still use the long-run average with their own recent-pace rule and are unchanged; the legacy inventory forecastDemand/probability fields follow the new estimate. Read-only advice; no stock, PO, cash, audit or notification writes.
- Rule: when the product sold on at least 4 of the last 7 days (after leaving out one day that made up half or more of the week) and that pace is at least 1.5x the weighted average and 1 unit a day higher, the daily estimate moves from the average toward the recent pace by 0.75 x (selling days / days counted). Otherwise the weighted all-history average is used as before. historySummary gains `forecastDailyDemand`, `forecastBasis` ('average' or 'recent-rise') and `recentPace`; the first summary card says when the estimate leans toward recent sales. No adjustment is made for a recent fall, because zero-sale days may be stockouts.
- Real-catalog result (7-day): FLOOR DRAIN expected units changed from 49 to 92 (the six other days of last week sold 101); the five other products are unchanged because their rise came from a single day.
- Local demo: FINSTOCK_LOCAL_INSIGHT_DEMO is commented out in server/.env, so FLOOR DRAIN no longer mixes synthetic sales (chart, cards, details) with confidence measured on recorded sales. The demo code and its tests remain.
- Checks: full server suite, 326 passed and 107 skipped, including a new sustained-rise test; read-only 7-day generation on the real catalog. Untested manually: the Sales page and dialog in the browser after regenerating; no backtest comparison of old versus new accuracy was run.

## Inventory insights: "horizon" renamed to order coverage (2026-10-09)
- Impact: wording only on the Inventory insights page and Inventory product dialog. The dropdown options read "Stock up for 7 / 14 / 30 days" with a tooltip explaining that the value sets how many days of sales a suggested order covers after delivery and does not change the priority. Priority Breakdown shows the product count instead of the horizon. The dialog header reads "Suggested Order Covers: N days of sales, after the delivery arrives" instead of a planning period with dates; the Inventory CSV export uses the same wording. The value sent to the server, order quantities and decisions are unchanged. The Sales dropdown and dialog keep "Horizon" / "Forecast Period".
- Checks: ESLint on both files and client build pass. Untested manually: dropdown width with the longer labels on desktop and mobile, dialog header layout.

## Report summary controls and insight panel height (2026-10-09)
- Impact: Sales Reports and Inventory Reports layout only. The period selector (All Time, custom dates) and Export summary button are rendered on the right side of the Sales Summary / Inventory Summary heading again instead of the page header slot beside notifications; while the inventory report is loading or failed, the period selector appears on the right above the content. The two pages no longer use the header-action portal; other pages that use the header slot are unchanged. Insight overview panels (Demand Distribution, Forecast Summary, Priority Breakdown, Action Mix) are as tall as their content instead of stretching to the neighbouring panel, and the panel sub-heading is left-aligned. Existing callbacks, permissions, date validation and export disabled states are reused unchanged.
- Checks: ESLint on the five touched files and client build pass. Untested manually: heading layout on desktop and mobile widths, custom date inputs wrapping, export from the new position, panel heights on both pages.

## Create Purchase Order: date field order (2026-10-09)
- Impact: Create Purchase Order review step, Order Information only. PO Date (read-only, today's date) is shown first and Expected Delivery Date second; the dropdown arrow and the "(Auto-generated based on today's date)" note on PO Date are removed because the field cannot be changed. The values sent, date validation and the PO write path are unchanged.
- Checks: ESLint on the page and client build pass. Untested manually: field layout on desktop and mobile widths.

## Purchase order unit cost falls back to the product cost (2026-10-09)
- Impact: purchase order creation (server/controllers/procurementController.js, new server/utils/purchaseUnitCost.js) and the unit cost shown on the Create Purchase Order form. Financial write path traced: the line unit cost feeds the PO line items and PO total stored on the purchase order; receiving, stock, supplier payments and reports read the stored PO values and are not changed. The cost is still read from the Product Catalog on the server; a cost typed in the browser is still not trusted.
- Problem: a product linked to a supplier without a cost on that link (Mariwasa3: product cost 200, supplier link has no cost) was rejected with "Add a valid Product Catalog cost" while the form showed 200 and a 6,000 total, because the form fell back to the product cost and the server did not.
- Rule now, same on server and form: use the supplier link's cost when it is a positive number; otherwise use the product's catalog cost; if neither is positive the order is still rejected with the same message. No existing purchase orders are modified.
- States: success and error messages, duplicate-submit protection, idempotency key, expected-delivery validation and totals limit are unchanged.
- Checks: server/__tests__/purchaseUnitCost.test.js (3), receivingDateValidation and purchaseOrderNumber tests pass; controller loads; client build passes. Untested manually: creating the Mariwasa3 purchase order end to end in the browser, receiving it, and a product whose supplier link has its own cost.
- Follow-up, Inventory dialog delivery note (2026-10-09): when a product has an open purchase order, the note under Days of Stock Left now reads "N units are already on order, expected on <date>." using the earliest upcoming expected delivery date on its open POs (new read-only `supply.nextExpectedDate` from loadDemandInputs), or "with no delivery date set" when none has one. The "Supplier delivery time is not set" reminder is shown only when nothing is on order. Decisions and quantities are unchanged; the supplier delivery time still comes only from the supplier record or the median of three received orders. loadDemandInputs and insightsGeneration tests (34), ESLint and client build pass; browser check with a pending PO is pending.

## Sales insight overview: demand colors, fuller summary, figures on the right (2026-10-09)
- Impact: Sales Reports insight overview (and the panel heading layout on Inventory Reports). Demand Distribution bars use the same colors as the Demand pills in the table (High green, Medium amber, Low red) instead of one blue. In both pages' overview panels the figure (for example "7 products", "28 units", "7 Day Horizon", "132 units · ₱61,944.00") sits on the right of the panel title line. The Gemini Forecast Summary is asked for three or four sentences: total units and revenue, the leading product with its units and share of all expected units, rising/steady/falling and high/medium/low counts, and one selling focus; the server gives it `topProductSharePercent` and still rejects a paragraph with any number that is not in the totals. No calculation or write-path changes.
- Checks: insightsGeneration server tests (31), ESLint on SalesReport.jsx, client build, and a read-only generation on the real catalog that returned a four-sentence summary. Untested manually: bar colors and heading layout in the browser, long figures on narrow screens.
- Follow-up (2026-10-09): the source line under the Sales Forecast Summary ("Written by AI from your sales forecast" / "Calculated from your sales forecast") is removed at the owner's request. The paragraph is still Gemini's only when its numbers pass the server check; otherwise the calculated paragraph is shown, now without a label saying which. ESLint and client build pass.

## Daily forecast points follow the weekday pattern (2026-10-09)
- Impact: server/utils/demandHistory.js only; affects the daily forecast points drawn in the Sales product dialog chart and the note under it. The period total, revenue, range, demand level, trend, confidence and all Inventory decisions are unchanged: the same total is only divided differently across days.
- Computation: daily average x number of days gives the period total. Each forecast day then gets a share of that total equal to the usual weight of its weekday over the last 8 weeks (that weekday's average divided by the overall daily average), multiplied by the existing recent-direction slope, and the shares are rescaled so the days add up exactly to the total. Days above 4x the average are capped when measuring weekdays, and each weekday weight is pulled toward 1 because eight occurrences are a small sample.
- No invented variation: the weekday shape is applied only with at least 28 days of history and sales on at least 16 of the last 56 days; otherwise the line stays level and the note under the chart says why. Real catalog (7-day): FLOOR DRAIN changed from 13.1 every day to 10, 14, 7, 5, 18, 14, 23 (total 92); the five slower products stay level.
- Checks: full server suite at the first threshold (330 passed, 107 skipped) and demandHistory, insightsGeneration, loadDemandInputs, localInsightDemo after tightening (47 passed), including a new weekday-shape test; read-only generation on the real catalog. Untested manually: the chart and tooltip in the browser.

## Demand bands changed at the owner's request (2026-10-09)
- Impact: demand level for Sales and Inventory insight items (server/utils/inventoryEvidence.js), the legacy unit thresholds and Gemini prompt wording in routes/insights.js, and the Sales page footnote, Demand pills, Demand Distribution, filter pills and Forecast Summary counts. New bands by estimated units sold per day: High 10 or more, Medium 5 to under 10 (shown as "5 to 9"), Low under 5 (shown as "0 to 4"); they were 5 or more, 2 to under 5, and under 2. The Sales page now follows the server's demand level directly and uses the unit thresholds only for snapshots without one. Forecast units, revenue, trend, confidence and Inventory decisions are unchanged.
- Real catalog (7-day): FLOOR DRAIN (13.1 a day) stays High; Mariwasa4 (3.3 a day) changes from Medium to Low; the other four stay Low.
- Checks: full server suite (330 passed, 107 skipped), ESLint on SalesReport.jsx, client build, read-only generation on the real catalog. Untested manually: the page in the browser after regenerating.
- Follow-up (2026-10-09): the footnote under Demand Distribution listing the demand bands is removed at the owner's request; the bands themselves (High 10 or more a day, Medium 5 to under 10, Low under 5) are unchanged. ESLint and client build pass.

## Sales dialog: "Best selling day" card (2026-10-09)
- Impact: second summary card and the matching Forecast Details tile in the Sales product dialog; server/utils/demandHistory.js and salesSummaryCards.js. The card is titled "Best selling day" and names the weekday that usually sells most and the one that sells least, taken from the same capped 8-week weekday figures that shape the daily forecast line, so the card, the tile and the chart name the same day. It then states last week's single biggest day and its units. With sales on fewer than 16 of the last 56 days it says there is no regular best day yet (and the chart line is level for the same reason). historySummary gains `last7PeakDay`; `weekdayStats` now uses the 8-week figures.
- Why: the previous card was titled "No standout day" while its text named a best day, and it used a 4-week median that could name a different day than the chart's peak.
- Checks: demandHistory, insightsGeneration and loadDemandInputs server tests (45), ESLint on the dialog, client build, read-only generation on the real catalog (FLOOR DRAIN: Thursday best, Monday slowest, matching the chart). Untested manually: card and tile in the browser.

## Product insight dialog readability (2026-10-09)
- Impact: ProductInsightDialog for Sales and Inventory, and the first Sales summary card text. The dialog used to shrink the whole layout until its full height fit the screen, which reduced 13px text to about 11px on a 911px-high window. It now shrinks to fit the width, shrinks by at most 6% for height, and scrolls inside the overlay when it is still taller than the screen; body text in the cards, notes and tiles is one size larger on desktop. The first Sales card is two short sentences ("Weekly sales went from 9 to 262 units, and about 92 are expected next week. Most of last week came from one big sales day."); the size of that day is stated once, in the Best selling day card.
- States: mobile layout (under 900px) is unchanged; print/export layout is unchanged.
- Checks: demandHistory and insightsGeneration server tests (42), ESLint on the dialog, client build, read-only generation on the real catalog. Untested manually: dialog scrolling, centring and text size on desktop and laptop heights, both dialog types; focus stays in the dialog while scrolling.

## Create Purchase Order: preselected products listed first (2026-10-09)
- Impact: Create Purchase Order product list in Supply & Procurement, display order only. When a draft is opened from an Inventory insight ("Create Purchase Order (N units)"), Inventory Watch or a notification, the handoff already selects the product with its suggested quantity and supplier; those products are now pinned to the top of the supplier's product list (the list is paged ten at a time and sorted by name, so a preselected product could be off the first page). The chosen sort still applies within the pinned group and within the rest; other products remain below for adding. Pins are cleared when the form is reset and move to the next draft when several supplier drafts were prepared. Selection, quantities, totals, validation and the PO write path are unchanged.
- Checks: client build and ESLint on the page. Untested manually: opening a draft from the Inventory dialog and confirming the product is selected and first, a supplier with more than ten products, search and category filters with a pinned product, multi-supplier drafts.

## Suggested order: stock-up days add on top of the reorder point (2026-10-09)
- Impact: order quantity in server/utils/inventoryDecision.js, which feeds the Inventory table and dialog (Suggested order, Create Purchase Order quantity), Suggested Reorder total and the action mix. Priority, days of cover and timing are unchanged. Read-only advice; the quantity carried into a purchase order draft is still editable there and validated when the order is created.
- Problem: the target was the larger of the reorder point and usual sales x (delivery days + stock-up days), so for slower products the reorder point always won and 7, 14 and 30 days gave the same order (Mariwasa: 1 in stock, reorder point 29, 0.8 a day, always 28).
- Rule now: target = larger of (reorder point, usual sales x delivery days) + usual sales x stock-up days; order = target - stock - units due on order, never negative. Mariwasa now gives 34, 40 and 52 for 7, 14 and 30 days. Products with too little sales history still order up to the reorder point only. When the reorder point was not binding the quantity is the same as before.
- Wording checks added for Gemini inventory text: "now" in an Order soon recommendation, and "1 units" / "1 days", are rejected in favour of the calculated sentence.
- Documents updated: docs/FinStock-Insights-Explained.html and .pdf section 3.4, and the online doc.
- Checks: full server suite (331 passed, 107 skipped) including a new stock-up test; read-only 14-day generation on the real catalog (Mariwasa: 40 units, "Order 40 units soon. The 1 unit in stock will last about 1 day."). Untested manually: the page and the PO draft quantity in the browser.

## Inventory product dialog: demand forecast line restored (2026-10-10)
- Impact: Inventory ProductInsightDialog chart and Inventory CSV export only. At the owner's request the chart again shows the forecast line beside the recorded-sales bars, titled Demand Forecast, for products with enough sales history; products listed only because of their stock level still show recorded sales alone. The line uses the same daily estimate as Sales Insights (period total split by the usual weight of each weekday over the last 8 weeks, level when the product sold on fewer than 16 of the last 56 days), for the number of days chosen in "Stock up for". The CSV export lists the forecast column again when the line is shown. No server change; Inventory decisions are unchanged.
- Note: the line follows the shared sales estimate (which leans toward a sustained recent rise), while the Inventory cards and days of stock use the decision engine's usual and recent pace, so the per-day figures in the cards and on the line can differ for a product whose sales recently rose.
- Checks: ESLint on the dialog, productInsight client tests, client build, read-only check of the daily estimates on the real catalog (one product shaped by weekday, five level). Untested manually: the chart in the browser for 7, 14 and 30 days.
- Follow-up, dialog top row (2026-10-10): in both the Sales and Inventory product dialogs on desktop, the chart now grows to fill its panel (minimum 250px) instead of leaving empty space under a fixed-height chart, and the ring block (Forecast Confidence / Days of Stock Left) is centred vertically in its panel. Layout only; mobile and export layouts are unchanged. Client build passes; browser check pending, including that the chart resizes correctly when the panel height changes.

- Dashboard layout (2026-10-10): on desktop (1100px and wider) the dashboard body is drawn at 90% scale; the header and sidebar are unchanged. Top Products by Quantity rows now share one set of columns (bars start and end at the same place) and fill the card height beside Recent Activity; with three or fewer products the rows stay at the top. The Inventory Health tooltip position accounts for the scale. From 1101px to 1279px Sales Overview takes the full row above Needs Attention and Quick Actions; from 521px to 720px KPI tiles are two per row. Layout only: no data, calculation or permission change; Success, Empty, Error and Processing states are unchanged. Client lint and build pass. Untested manually: every width in a browser (360, 600, 768, 1024, 1200, 1366, 1536, 1920), the donut tooltip position at 100% zoom, and the collapsed-sidebar layout.
- Follow-up, dashboard on touch tablets (2026-10-10): on touch devices up to 1100px wide (drawer sidebar) the Dashboard and Sales Reports pages left a blank strip 260px wide on the right, because the desktop width rule that reserves room for the fixed sidebar still applied; they now take the full width. KPI tiles wrap with the last row stretched, so five tiles no longer leave an empty slot (this replaces the two-per-row rule for 521px to 720px noted above). Layout only. Client build passes. Untested manually: Dashboard and Sales Reports in touch emulation at 768, 960 and 1100px, and KPI rows at 360 to 1920px.
- Follow-up, Product Catalog toolbar on tablets (2026-10-10): at 1024px and narrower the search box kept its 260px desktop limit and sat alone on a row. It now shares the row with the Category and Stock Status filters and grows to fill it; on narrow screens the filters wrap below and the search box takes the full width. Layout only; search and filter behaviour unchanged. Client build passes. Untested manually: the toolbar at 360, 600, 768, 960 and 1024px, and the open filter menus at those widths.
- Follow-up, tablet layout of inventory pages (2026-10-10): from 641px to 1200px the toolbars of Stock Movements, Inventory Status and Purchase Orders keep search and filters on one row with the search field filling the remaining width (they were stacked, one control per row); 640px and narrower is unchanged. Receiving History keeps to the card width: Items Received no longer stretches to its longest row, item tags wrap, and Notes is 190px wide and left-aligned instead of 88px. Inventory Summary: the Inventory by Category chart fills its panel when the Inventory Health panel is taller, and the two Product Highlights lists use the same row height. Layout only; search, filter, table data and exports are unchanged. Client lint and build pass. Untested manually: each page at 600, 768, 960, 1100 and 1280px, open filter menus at those widths, a category chart with many categories (horizontal scroll), and Product Highlights with fewer than five rows.
- Follow-up, tablet layout of Sales, Users and Settings pages (2026-10-10): Transactions (1200px and narrower) has its title on the left and search with filters on one row; Item Replacements shows its three summary cards side by side from 641px and keeps search with filters on one row; Payments & Cash (768px to 1100px) lays the filter form out as dates and type on one row and search with its buttons on the next; User Management shows summary cards two per row from 641px and four from 900px and keeps search with filters on one row; Activity history (641px to 1200px) keeps search, filters and Clear on one row. From 820px to 1100px the header action buttons of Item Replacements, Payments & Cash and User Management stay on the title row. Layout only; search, filter, export and permission behaviour unchanged. Client build passes. Untested manually: every page listed at 360, 600, 768, 820, 960, 1100 and 1280px in touch and mouse modes, long page titles in the single-row header, and the open filter menus.
- Follow-up, tablet review in a browser (2026-10-10): summary card rows are balanced for three, four and five cards at any container width (4 becomes 2 + 2, 5 becomes 3 + 2 with wider cards) on Dashboard, Stock Management, Inventory Status, Transactions, Supply & Procurement and Inventory Reports; Payments & Cash drawer cards go 3 + 2 on tablets; Item Replacements cards keep equal height. Header on tablets: the account chip sits at the right edge (it was left-aligned inside a wider column), pages with a primary action hide the description line and use a smaller title from 768px to 999px so the title is no longer cut short, and the single-row header of Item Replacements, Payments & Cash and User Management sizes the account column to the chip. Activity history puts search on its own row below 900px. Checked: headless Edge with touch emulation and mocked API data at 768x1024, 820x1180 and 1024x768 across 12 owner routes; no page had horizontal overflow, and screenshots at 820px were reviewed for every route (selected routes at 768px and 1024px). Untested manually: real data, the Purchase Orders and Receiving tabs, Inventory Summary charts and Product Highlights, phone widths (below 641px), mouse-driven widths with the fixed sidebar (768px to 1100px), and open menus and dialogs.
- Follow-up, 768px with a mouse and the sidebar collapsed (2026-10-10): this mode was not covered by the earlier tablet review, which used touch emulation. Fixed: Product Catalog header (the export icon sat in a 206px column and covered the page title); Stock Movements toolbar (a phone rule stacked it in a column at 641px to 768px, so the search field's 220px basis became its height and the filters overflowed); Receiving History (fixed columns left under 100px for Items Received, so its heading ran into Notes; the table is now at least 1080px wide inside its scroll area with narrower date and notes columns); Transactions summary cards (two per row from 641px to 999px instead of one); Stock in, Stock out and Adjustment buttons share one row from 641px to 1100px. Checked: headless Edge without touch, sidebar collapsed, 768x642, mocked API data, all 12 owner routes plus the Purchase Orders and Receiving tabs; no horizontal page overflow and the five fixes were confirmed in screenshots. Untested manually: real data, phone widths, the expanded sidebar between 768px and 1100px with a mouse (content is about 500px to 840px wide there), and open menus and dialogs. Known and left as is: below 820px the header buttons of Item Replacements and Payments & Cash sit on a second row.
- Follow-up, Slow-moving pill (2026-10-10): the Priority pill for Slow-moving in Inventory Insights uses a light blue tint with dark blue text, like the Critical, Warning and Stable pills, instead of solid blue with white text. The Priority Breakdown bar and legend keep the solid blue. Colour only. Client build passes; browser check pending.
- Inventory module review (2026-10-10), server write paths for Product Catalog, Stock Management and Supply & Procurement. Changes: (1) adding a product with initial stock now also writes a Stock In movement with reason Opening stock, with the product and audit entry in one transaction (503 with 'The product was not added' when transactions are unavailable); (2) renaming a category updates the category name on its products and in supplier category lists in the same transaction, and the catalog reloads its products; (3) a category that products still use cannot be removed (409 with the product count; nothing is removed); (4) editing a supplier updates the name, contact and phone copies kept on products in the same transaction; purchase orders keep the name they were issued with; (5) cost and selling price must be greater than 0 on product create and update (server) and in the Add Product wizard (client); (6) hard-delete endpoints that no screen used were removed because they left records out of step: DELETE /products/:id, DELETE /suppliers/:id and DELETE /stock-movements/:id (archive remains the supported path; a movement can no longer be deleted without reversing stock); (7) stock movement text fields have length limits and the date filters reject invalid dates; the unused movement stats endpoint no longer throws; (8) Inventory Insights no longer count archived purchase orders as incoming stock, matching Inventory Reports. Server tests: 342 passed, 107 skipped (the skipped integration suites need a transaction-capable test database). Client lint and build pass. Untested manually: every change above against the live database (no test records were written): add product with stock then check Stock Movement History, rename a category that has products, try removing a category in use, rename a supplier linked to products, save a product with cost or price 0, and editing an existing product whose price is 0 (it must now be given a price). Open decisions, not changed: Low Stock is stock at or below max(reorder level, 26) on the server, Dashboard and reports but stock at or below the reorder level in Product Catalog and Inventory Status, so the same product can show different statuses; a Stock Out with reason Damage marks the whole remaining product as Damaged; selling price below cost is accepted.
- Inventory decisions applied (2026-10-10): (1) one Low Stock rule everywhere - stock at or below the product's reorder level, or 26 when no reorder level is set - in server status, the low-stock endpoint, Inventory Reports, Dashboard, Product Catalog and Inventory Status; product status is recalculated on read so values stored under the old rule are not shown; (2) a Stock Out with reason Damage no longer marks the remaining stock as Damaged (products already marked keep that label until changed); (3) the Add Product wizard warns when selling price is below cost and needs Next pressed a second time to keep the values. Untested manually: Low Stock counts on Dashboard, Product Catalog and Inventory Status for a product with reorder level under 26 and for one with reorder level 0; a Damage stock out; the below-cost warning.
- Sales module review (2026-10-10), server write paths for Point of Sale, Item Replacements and Payments & Cash. Changes: (1) VAT is always the system rate; a rate sent by the browser is ignored; (2) a product without a selling price cannot be sold (409, 'No sale was recorded'), and the POS refuses to add it to the cart; (3) repeated lines for one product are added together before the stock check, and an invalid product id is ignored instead of causing a server error; (4) limits on sale input: 200 lines, 99,999 units per line, customer name 120 and notes 500 characters, delivery fee up to 1,000,000, and an invalid delivery date is rejected; (5) a manual cash-out cannot exceed the cash in today's drawer (409, 'Nothing was recorded'), and amounts are kept to centavos; (6) completing an exchange that refunds cash requires opening cash and enough drawer cash, checked before any stock is moved (409, 'Nothing was changed'). Reviewed and left as is: sale recording (one transaction for stock, sale, movements and audit, with idempotency key), replacement completion (one transaction, safe to repeat), purchase order payment. Server tests: 347 passed, 107 skipped. Client build passes. Untested manually (no test records were written to the live database): a normal cash sale end to end, a sale of a zero-price product, a cash-out larger than the drawer, an exchange refund with no opening cash and with too little drawer cash, and an offline sale sync. Not reviewed in this pass: Sales Reports calculations, Transactions page client code, receipt email.
- Sales follow-up and Dashboard, User Management and Settings review (2026-10-10). Sales Reports: the daily chart used the UTC date, which is a day behind until 8 AM in the Philippines, so sales after 8 AM today were left out of the chart and early-morning sales were grouped under the previous day; it now uses the calendar date of the business clock (also fixes the custom range default and the latest selectable date). Receipt email: product names, customer details and notes are escaped. Debug logging of product data in the catalog was removed. Dashboard: Inventory Value is now stock at cost, matching Inventory Reports (it used the selling price); the 'Opening cash has not been set' alert now reads the field Payments & Cash actually returns (it could never appear before); the receiving discrepancy alert, and the matching filter in Supply & Procurement, count a receipt only while its order still has items outstanding. User Management: a user can no longer change their own permissions, status or archive their own account (403); changing a staff email checks for another account using it (409) and updates both sign-in email fields so the old address stops working; contact number length is validated on update. Settings: an update writes only the known sections (company, branding, tax and currency, receipt), so other fields in the request are ignored; each section needs its own permission (a branding-only user cannot change company information); the logo must be a PNG, JPG or SVG data image of 5MB or less. Server tests: 352 passed, 107 skipped. Client lint and build pass; a headless load of 12 owner routes at 1440px raised no page errors. Untested manually (no test records were written to the live database): the Sales Reports daily chart with today's sales, the opening-cash alert before opening cash is set, editing a staff email, a staff user trying to edit their own account, saving company information and a logo. Noted and left as is: Dashboard sales figures are transaction totals including VAT and delivery, while Sales Reports Net Sales excludes VAT; the Dashboard has no cash reconciliation signal from Payments & Cash, so that alert does not appear. Not reviewed: login, OTP and password flows in authController, notifications, and the client pages of Transactions, Item Replacements and Payments & Cash beyond loading them without errors.
