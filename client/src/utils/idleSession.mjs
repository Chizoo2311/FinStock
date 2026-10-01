// Edit these values in SECONDS. Timestamps are converted internally.
export const OWNER_IDLE_SECONDS = 300; // 5 minutes
export const EMPLOYEE_IDLE_SECONDS = 600; // 10 minutes
export const WARNING_SECONDS = 60;

export const idleLimit = role => (['owner', 'admin'].includes(String(role).toLowerCase())
  ? OWNER_IDLE_SECONDS : EMPLOYEE_IDLE_SECONDS) * 1000;
export function idleState(lastActivity, role, now = Date.now()) {
  const warningAt = lastActivity + idleLimit(role);
  const expiresAt = warningAt + WARNING_SECONDS * 1000;
  return { warning: now >= warningAt, expired: now >= expiresAt, seconds: Math.max(0, Math.ceil((expiresAt - now) / 1000)) };
}
