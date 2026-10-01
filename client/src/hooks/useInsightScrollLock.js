import { useEffect } from 'react';

export default function useInsightScrollLock(open) {
  useEffect(() => {
    if (!open) return;
    const overlay = document.querySelector('.insight-modal-showcase')?.parentElement;
    const saved = [];
    for (let element = overlay?.parentElement; element; element = element.parentElement) {
      saved.push([element, element.style.getPropertyValue('overflow'), element.style.getPropertyPriority('overflow')]);
      element.style.setProperty('overflow', 'hidden', 'important');
    }
    return () => saved.forEach(([element, value, priority]) => {
      if (value) element.style.setProperty('overflow', value, priority);
      else element.style.removeProperty('overflow');
    });
  }, [open]);
}
