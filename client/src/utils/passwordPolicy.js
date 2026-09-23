export const passwordPolicyError = (value) => {
  if (new TextEncoder().encode(value).length > 72) return 'Password is too long. Use at most 72 UTF-8 bytes (some characters use more than one byte).';
  if (/^(password|qwerty|welcome|letmein|admin|finstock)[^a-z]*$/i.test(value)) return 'Choose a less common password.';
  if (value.length < 8 || !/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/[0-9]/.test(value) || !/[^A-Za-z0-9]/.test(value)) {
    return 'Use at least 8 characters with uppercase, lowercase, a number, and a symbol.';
  }
  return '';
};
