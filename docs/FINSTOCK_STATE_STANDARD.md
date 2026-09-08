# FinStock state, recovery, and consistency standard

## Purpose

FinStock must remain understandable and trustworthy before, during, and after every operation. Loading, success, emptiness, failure, unusual input, and recovery are part of the feature contract—not decorative follow-up work.

This standard applies to pages, panels, tables, charts, dialogs, forms, background refreshes, API handlers, database writes, reports, permissions, notifications, and audit trails.

## Shared client building blocks

Use these implementations rather than introducing one-off state markup:

- `SystemState`: contained empty, error, and restricted states with an optional action.
- `LoadingSkeleton`: shape-preserving initial loading feedback.
- `InlineLoader`: compact feedback for local/background operations.
- `ProcessingButton`: a button with disabled and busy semantics.
- `TableStateRow`: loading, empty, or error feedback inside table structure.
- `PermissionDeniedState`: a clear denied-access state with safe navigation.
- `GlobalStatus`: offline, reconnecting, and reconnected feedback.
- `useAsyncAction`: consistent pending/error lifecycle and duplicate-action guard.
- `getErrorMessage`: safe user-facing HTTP/network/session error mapping.
- `createRequestKey`: stable keys for idempotent submissions.

## The six-state contract

### Success

- Confirm the action in the same workflow.
- Name the record or reference: product/SKU, transaction, PO, receiving, user, or setting section.
- Describe important downstream changes such as stock, movement history, report totals, or cash.
- Clear a form only after the server has committed the operation.

### Empty

- Never render a blank table, chart, or panel.
- Say whether the source has no records or the current filters have no matches.
- For a true empty state, offer the primary creation/import/workflow action when permitted.
- For a filtered empty state, provide a clear/reset action and preserve the underlying records.

### Error

- Explain what failed and give a direct recovery action.
- Do not expose stack traces, query details, hostnames, secrets, or raw database errors.
- Keep successfully loaded sections visible when another request fails and label them as potentially incomplete.
- Keep entered form data after recoverable failures.
- Authentication expiry must clear unusable credentials, preserve a safe return route, and ask the user to sign in again.

### Processing

- Use skeletons for first loads and contextual progress for local actions.
- Do not show zeros or empty charts until the response proves those values are real.
- Disable the initiating control synchronously; React state alone is not a duplicate-click lock.
- Keep dialog close/cancel actions disabled when interrupting would make the outcome ambiguous.
- Long operations must say what is happening.

### Edge cases

At minimum, consider:

- offline, reconnect, timeout, rate limit, and service failure;
- expired session and insufficient permission;
- duplicate submission, delayed response, stale or archived record;
- zero, negative, fractional, unusually large, and maximum-length values;
- concurrent inventory/cash changes and insufficient stock;
- partial multi-request page loads;
- long labels, large counts, narrow screens, modal overflow, and keyboard escape/focus behavior.

### Recovery

- A retry repeats the safe operation without duplicating records.
- A failed create/update keeps user-entered values.
- A stale-record conflict refreshes authoritative data before another attempt.
- A partial-load retry refreshes failed data without disguising the content already shown.
- Destructive actions identify what will be affected and require confirmation.

## Server and data rules

### Atomic business operations

Sales finalization, receiving, stock adjustments, cash operations, replacements, and any other multi-record mutation must commit as one transaction. If transaction support is unavailable, fail before committing and state that no business records were changed. A best-effort partial-write fallback is prohibited.

### Idempotency

Create/finalize endpoints that users or clients may retry accept a client request key. Persist the key with a scoped unique index. When the same key is delivered again, return the original completed result instead of applying stock, cash, or history changes twice.

### Authoritative validation

The server owns current stock, balances, totals, status transitions, and permissions. Re-read affected records in the transaction, reject archived/stale/insufficient records, use whole positive quantities where required, and prevent negative inventory.

### Traceability

Consequential mutations retain the actor, timestamp, business reference, reason, and linked records. Success messages and notifications should use the same stable references. Critical audit failure must be visible to operations rather than silently changing the meaning of a successful workflow.

## Impact audit

Before editing a workflow, trace its producers and consumers:

| Changed record or workflow | Areas to inspect |
| --- | --- |
| Product or stock | Catalog, stock management, inventory status, procurement, POS availability, reports, alerts, notifications, audit |
| Sale | POS, transactions, stock and movements, cash, sales reports, replacements, notifications, audit |
| Purchase order or receiving | Supplier status, product stock, movements, inventory reports, notifications, audit |
| Replacement | Original sale, issued/returned stock, cash difference, transactions, reports, notifications, audit |
| User or permission | Routes, menus, settings tabs, action visibility, ownership/audit, archived records |
| Company or branding | Sidebar, receipts, exported reports, cached logo, audit, notifications |

## Review and test protocol

For each affected feature:

1. Record Success, Empty, Error, Processing, Edge Case, and Recovery behavior in the QA matrix.
2. Exercise client validation and server validation independently.
3. Verify double-click/retry behavior for consequential writes.
4. Verify failure before commit leaves all linked records unchanged.
5. Verify the mobile/narrow layout and modal scrolling for changed UI.
6. Run client lint/build and relevant server tests.
7. Record manual scenarios that were not run as pending.

The living checklist is `docs/FINSTOCK_STATE_QA_MATRIX.md`.
