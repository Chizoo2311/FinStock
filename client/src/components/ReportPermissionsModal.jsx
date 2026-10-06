import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3, Check, ShieldCheck, X } from 'lucide-react';
import { reports, reportSections } from '../utils/reportPermissions';
import './ReportPermissionsModal.css';

export default function ReportPermissionsModal({ report, permissions, onApply, onClose }) {
  const [selected, setSelected] = useState(() => reportSections(permissions, report));
  const dialog = useRef(null);
  const config = reports[report];
  const count = Object.values(selected).filter(Boolean).length;
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.focus();
    return () => previous?.focus();
  }, []);
  const setAll = value => setSelected(Object.fromEntries(Object.keys(config.sections).map(key => [key, value])));
  const handleKey = event => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
    if (event.key !== 'Tab') return;
    const controls = [...dialog.current.querySelectorAll('button, input')].filter(el => !el.disabled);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  return createPortal(<div className="report-access-overlay" onClick={onClose}>
    <section className="report-access-dialog" role="dialog" aria-modal="true" aria-labelledby="report-access-title" aria-describedby="report-access-description" tabIndex={-1} ref={dialog} onKeyDown={handleKey} onClick={event => event.stopPropagation()}>
      <header className="report-access-header"><div className="report-access-icon"><ShieldCheck size={25} /></div><div><span>STAFF ACCESS</span><h2 id="report-access-title">{config.label}</h2></div><button type="button" aria-label="Close report permissions" onClick={onClose}><X size={21} /></button></header>
      <p id="report-access-description">Choose what this staff member can view and use. Unselected sections stay hidden.</p>
      <div className="report-access-toolbar"><strong>{count} of {Object.keys(config.sections).length} selected</strong><div><button type="button" onClick={() => setAll(true)}>Select all</button><button type="button" onClick={() => setAll(false)}>Clear all</button></div></div>
      <div className="report-access-options">{Object.entries(config.sections).map(([key, [label, description, group]]) => <label key={key} className={`report-access-option ${selected[key] ? 'selected' : ''}`}>
        <input type="checkbox" checked={selected[key]} onChange={event => setSelected(current => ({ ...current, [key]: event.target.checked }))} />
        <span><small>{group}</small><strong>{label}</strong><span>{description}</span></span>{selected[key] && <Check size={16} aria-hidden="true" />}
      </label>)}</div>
      <footer><p><BarChart3 size={16} />{count ? 'Changes take effect after you save the staff account.' : 'No selections removes access to this report.'}</p><div><button type="button" onClick={onClose}>Cancel</button><button type="button" className="report-access-apply" onClick={() => onApply(selected)}>Apply permissions</button></div></footer>
    </section>
  </div>, document.body);
}
