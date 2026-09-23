const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const containsRegex = (value) => new RegExp(escapeRegex(String(value || '').trim()), 'i');

const exactRegex = (value) => new RegExp(`^${escapeRegex(String(value || '').trim())}$`, 'i');

module.exports = {
  escapeRegex,
  containsRegex,
  exactRegex
};
