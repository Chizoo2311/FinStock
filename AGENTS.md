# FinStock engineering requirements

These instructions apply to every change in this repository.

## Impact first

Before implementation, identify every affected module, calculation, record, report, permission, notification, audit entry, and downstream workflow. Update and verify the connected areas, not only the requested screen.

For inventory or financial mutations, explicitly trace the full write path. Examples include product stock, stock movements, sales, purchase orders, receiving, cash balances, replacements, reports, notifications, and audit logs.

## Required UI states

Every user-facing asynchronous feature must deliberately support:

- Success: confirm what changed and identify the affected record when possible.
- Empty: distinguish no records yet from no filter/search matches and offer a useful next action.
- Error: use safe language, keep valid existing content or input, and provide retry/recovery where applicable.
- Processing: show a contextual loader, disable duplicate actions, and never present placeholder values as real data.
- Edge cases: handle offline use, expired sessions, permissions, stale records, duplicate clicks, partial responses, large values, and constrained layouts.
- Recovery: preserve user work after recoverable failures and make the next action explicit.

Use the shared implementations in `client/src/components/SystemState.jsx`, `client/src/hooks/useAsyncAction.js`, and `client/src/utils/errorMessages.js` before creating module-specific variants.

## Mutation integrity

- Multi-record business operations must be atomic. Use a database transaction; do not fall back to partial writes when transactions are unavailable.
- Retriable create/finalize operations must accept an idempotency key and return the original result on duplicate delivery.
- Validate quantities, money, record status, permissions, and current server state at the write boundary.
- Inventory and financial side effects must be calculated on the server. Never trust client-supplied current balances or stock.
- A reported success must mean all required records and critical side effects committed. A reported failure must state whether anything changed.
- Preserve traceable references and audit details for consequential actions.

## Definition of done

Do not consider a feature complete until its Success, Empty, Error, Processing, Edge Case, and Recovery paths are accounted for. Update `docs/FINSTOCK_STATE_QA_MATRIX.md` when a feature or workflow changes, and run the relevant lint, build, and server tests. Record any manual scenarios that remain untested instead of implying they passed.

The detailed standard is in `docs/FINSTOCK_STATE_STANDARD.md`.
