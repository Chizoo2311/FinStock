import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

const options = ['Pay Upon Receiving', 'Pay Now'];

export default function PaymentArrangementSelect({ value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const items = useRef([]);
  const expanded = open && !disabled;

  useEffect(() => {
    if (!expanded) return;
    items.current[Math.max(0, options.indexOf(value))]?.focus();
    const dismiss = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [expanded, value]);

  return (
    <div className="po-reference-notes po-payment-picker" ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <span id="po-payment-label">Payment Arrangement</span>
      <button type="button" ref={trigger} className="po-payment-trigger"
        aria-labelledby="po-payment-label po-payment-value" aria-haspopup="menu"
        aria-expanded={expanded} aria-controls={expanded ? 'po-payment-options' : undefined}
        disabled={disabled} onClick={() => setOpen(!expanded)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}>
        <span id="po-payment-value">{value}</span><ChevronDown size={18} />
      </button>
      {expanded && <div id="po-payment-options" className="po-payment-options" role="menu" aria-labelledby="po-payment-label">
        {options.map((option, index) => <button key={option} type="button" role="menuitemradio"
          aria-checked={value === option} ref={(node) => { items.current[index] = node; }}
          onKeyDown={(event) => {
            let next;
            if (event.key === 'ArrowDown') next = (index + 1) % options.length;
            if (event.key === 'ArrowUp') next = (index + options.length - 1) % options.length;
            if (event.key === 'Home') next = 0;
            if (event.key === 'End') next = options.length - 1;
            if (next !== undefined) {
              event.preventDefault();
              items.current[next]?.focus();
            }
          }}
          onClick={() => { onChange(option); setOpen(false); trigger.current?.focus(); }}>
          <span>{option}</span>{value === option && <Check size={17} />}
        </button>)}
      </div>}
    </div>
  );
}
