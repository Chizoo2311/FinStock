const TECHNICAL_MESSAGE = /(stack|trace|mongodb|mongoose|sql|syntaxerror|token\s*=|password\s*=|econn|enotfound|internal server|server error|validation failed:|cast to objectid)/i;

const safeServerMessage = (value) => {
  if (typeof value !== 'string') return '';
  const message = value.replace(/\s+/g, ' ').trim();
  if (!message || message.length > 240 || TECHNICAL_MESSAGE.test(message)) return '';
  return message;
};

export const getErrorMessage = (error, fallback = 'FinStock could not complete this request. Try again.') => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You’re offline. Check your connection and try again.';
  }

  if (error?.code === 'ECONNABORTED') {
    return 'The request took too long. Check your connection and try again.';
  }

  const status = Number(error?.response?.status || 0);
  const responseData = error?.response?.data;
  const responseMessage = responseData?.message || responseData?.error;
  const validationDetails = responseData?.errors;
  const validationMessages = Array.isArray(validationDetails)
    ? validationDetails.map((entry) => entry?.message)
    : [
        ...(Array.isArray(validationDetails?.formErrors) ? validationDetails.formErrors : []),
        ...Object.values(validationDetails?.fieldErrors || {}).flat()
      ];
  const validationMessage = validationMessages.map(safeServerMessage).find(Boolean) || '';
  const serverMessage = /^validation error$/i.test(String(responseMessage || '').trim())
    ? validationMessage
    : safeServerMessage(responseMessage);

  if (status === 401) return 'Your session has expired. Log in again to continue.';
  if (status === 403) return 'You don’t have permission to perform this action.';
  if (status === 404) return serverMessage || 'This record is no longer available. Return to the list and refresh.';
  if (status === 409) return serverMessage || 'This record changed while you were working. Refresh it and try again.';
  if (status === 429) return serverMessage || 'Too many requests were made. Wait a moment, then try again.';
  if (status >= 500) return serverMessage || fallback;

  return serverMessage || fallback;
};

export const createRequestKey = (prefix = 'request') => {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `${prefix}-${uuid}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};

export const hasActiveFilters = (...values) => values.some((value) => {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'string') return Boolean(value.trim()) && !['all', 'all status', 'all categories'].includes(value.trim().toLowerCase());
  return value !== undefined && value !== null && value !== false;
});
