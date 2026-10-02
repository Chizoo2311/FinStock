import { Children, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import './StyledSelect.css';

// Accept option children and the existing event-shaped change handlers.
export default function StyledSelect({ children, value, onChange, disabled, className = '', ...props }) {
  const id = useId();
  const trigger = useRef(null);
  const menu = useRef(null);
  const search = useRef({ text: '', time: 0 });
  const [popup, setPopup] = useState(null);
  const [active, setActive] = useState(0);
  const options = Children.toArray(children).filter(Boolean).map(child => ({
    value: String(child.props.value ?? child.props.children),
    label: child.props.children,
    disabled: child.props.disabled,
  }));
  const selected = options.findIndex(option => option.value === String(value));
  const expanded = Boolean(popup) && !disabled;

  useEffect(() => {
    if (!expanded) return;
    const dismiss = event => {
      if (!trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setPopup(null);
    };
    const close = event => { if (!menu.current?.contains(event.target)) setPopup(null); };
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [expanded]);

  useEffect(() => {
    if (expanded) menu.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, expanded]);

  const open = () => {
    const rect = trigger.current.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 200), window.innerWidth - 16);
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const upwards = below < 220 && above > below;
    setPopup({ position: 'fixed', left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)), width, maxHeight: Math.min(300, Math.max(60, upwards ? above : below)), ...(upwards ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }) });
    setActive(selected >= 0 && !options[selected].disabled ? selected : Math.max(0, options.findIndex(option => !option.disabled)));
  };
  const choose = index => {
    const option = options[index];
    if (!option || option.disabled || disabled) return;
    onChange?.({ target: { value: option.value, name: props.name }, currentTarget: { value: option.value, name: props.name } });
    setPopup(null);
    trigger.current?.focus();
  };

  return <>
    <button {...props} ref={trigger} type="button" role="combobox" className={`fs-select ${className}`} disabled={disabled}
      aria-expanded={expanded} aria-haspopup="listbox" aria-controls={expanded ? `${id}-list` : undefined}
      aria-activedescendant={expanded && options[active] ? `${id}-${active}` : undefined}
      onBlur={() => setPopup(null)} onClick={() => expanded ? setPopup(null) : open()}
      onKeyDown={event => {
        if (event.key === 'Escape' && expanded) { event.preventDefault(); event.stopPropagation(); setPopup(null); return; }
        if (event.key === 'Tab') { setPopup(null); return; }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          if (!expanded) { open(); return; }
          const available = options.map((option, index) => option.disabled ? -1 : index).filter(index => index >= 0);
          const position = available.indexOf(active);
          const next = event.key === 'Home' ? available[0] : event.key === 'End' ? available.at(-1) : available[(position + (event.key === 'ArrowDown' ? 1 : -1) + available.length) % available.length];
          if (next !== undefined) setActive(next);
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (expanded) choose(active); else open();
        } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          const now = Date.now();
          search.current = { text: (now - search.current.time < 700 ? search.current.text : '') + event.key.toLowerCase(), time: now };
          const next = options.findIndex(option => !option.disabled && String(option.label).toLowerCase().startsWith(search.current.text));
          if (!expanded) open();
          if (next >= 0) setActive(next);
        }
      }}><span className="fs-select-value">{options[selected]?.label ?? 'Select an option'}</span><ChevronDown size={16} className="fs-select-chevron" /></button>
    {expanded && createPortal(<div ref={menu} id={`${id}-list`} role="listbox" aria-label={props['aria-label'] || 'Options'} className="fs-select-menu" style={popup} onMouseDown={event => event.preventDefault()}>
      {options.length ? options.map((option, index) => <div key={`${option.value}-${index}`} id={`${id}-${index}`} role="option" aria-selected={selected === index} aria-disabled={option.disabled || undefined} data-index={index}
        className={`fs-select-option ${active === index ? 'is-active' : ''}`} onPointerMove={() => !option.disabled && setActive(index)} onClick={() => choose(index)}>
        <span>{option.label}</span>{selected === index && <Check size={16} />}
      </div>) : <div className="fs-select-empty">No options available</div>}
    </div>, document.body)}
  </>;
}
