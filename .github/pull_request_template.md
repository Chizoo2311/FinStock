## Impact audit

- [ ] I traced affected records, calculations, reports, permissions, notifications, and audit entries.
- [ ] I updated connected workflows, not only the visible screen.

## State contract

- [ ] Success identifies what changed.
- [ ] True-empty and filtered-empty states are distinct and actionable.
- [ ] Errors are safe, preserve useful content/input, and offer recovery.
- [ ] Initial and local processing are visible; duplicate actions are blocked.
- [ ] Offline, session, permission, stale-record, large-value, and responsive edge cases were considered.
- [ ] Retriable consequential writes are idempotent.
- [ ] Multi-record writes are atomic and have no partial-write fallback.

## Verification

- [ ] I updated `docs/FINSTOCK_STATE_QA_MATRIX.md`.
- [ ] Client lint/build passed where relevant.
- [ ] Relevant server tests passed.
- [ ] Manual scenarios run (list below) and untested scenarios are explicitly marked pending.

Manual scenarios / remaining risk:

