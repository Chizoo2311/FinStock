const UNSAFE_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META']);

export const sanitizePrintableHtml = (html) => {
  const template = document.createElement('template');
  template.innerHTML = String(html || '');

  template.content.querySelectorAll('*').forEach((node) => {
    if (UNSAFE_TAGS.has(node.tagName)) {
      node.remove();
      return;
    }

    [...node.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = String(attribute.value || '').trim().toLowerCase();
      if (name.startsWith('on') || ((name === 'href' || name === 'src') && value.startsWith('javascript:'))) {
        node.removeAttribute(attribute.name);
      }
    });
  });

  return template.innerHTML;
};
