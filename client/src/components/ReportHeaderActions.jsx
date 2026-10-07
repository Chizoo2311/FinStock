import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './ReportHeaderActions.css';

export default function ReportHeaderActions({ setHeaderActions, children }) {
  const [target, setTarget] = useState(null);
  useEffect(() => {
    if (!setHeaderActions) return;
    setHeaderActions(<div className="report-header-actions" ref={setTarget} />);
    return () => setHeaderActions(null);
  }, [setHeaderActions]);
  if (!setHeaderActions) return children;
  return target ? createPortal(children, target) : null;
}
