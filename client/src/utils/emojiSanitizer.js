const EMOJI_PATTERN = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\u200D|\uFE0F)/gu;

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'date',
  'datetime-local',
  'file',
  'hidden',
  'image',
  'month',
  'number',
  'radio',
  'range',
  'reset',
  'submit',
  'time',
  'week'
]);

export const stripEmoji = (value) => {
  if (typeof value !== 'string' || !value) {
    return value;
  }

  return value.replace(EMOJI_PATTERN, '');
};

export const isSanitizableTextField = (element) => {
  if (!element) {
    return false;
  }

  if (element.tagName === 'TEXTAREA') {
    return true;
  }

  if (element.tagName !== 'INPUT') {
    return false;
  }

  const type = (element.getAttribute('type') || 'text').toLowerCase();
  return !NON_TEXT_INPUT_TYPES.has(type);
};

export const sanitizeFieldValue = (element) => {
  if (!isSanitizableTextField(element)) {
    return;
  }

  const sanitizedValue = stripEmoji(element.value);
  if (sanitizedValue === element.value) {
    return;
  }

  const { selectionStart, selectionEnd } = element;
  element.value = sanitizedValue;

  if (typeof selectionStart === 'number' && typeof selectionEnd === 'number') {
    const nextCaret = Math.min(selectionStart, sanitizedValue.length);
    element.setSelectionRange(nextCaret, nextCaret);
  }
};
