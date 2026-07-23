export const SEARCH_MAX_LENGTH = 64;

const SEARCH_DISALLOWED_CHARS_REGEX = /[^A-Za-z0-9\s]/g;

export const sanitizeSearchInput = (value) =>
  String(value || '')
    .replace(SEARCH_DISALLOWED_CHARS_REGEX, '')
    .slice(0, SEARCH_MAX_LENGTH);

export const normalizeSearchQuery = (value) => sanitizeSearchInput(value).trim();
