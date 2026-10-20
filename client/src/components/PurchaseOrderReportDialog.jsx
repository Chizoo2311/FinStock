import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, X } from 'lucide-react';
import { TableStateRow } from './SystemState';

// Same look as the Stock Health & Exceptions review window (Inventory Reports): rounded shell with the
// scroll area inside it, a status summary, a detail list and next actions.
export default function PurchaseOrderReportDialog({ order, onClose, formatCurrency }) {
  const navigate = useNavigate();
  useEffect(() => {
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      trigger?.focus?.();
    };
  }, [onClose]);

  const date = (value) => value ? new Date(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set';
  const quantity = (value) => value == null ? 'Not recorded' : Number(value).toLocaleString();
  const units = (value) => `${quantity(value)} unit${Number(value) === 1 ? '' : 's'}`;
  const days = Math.abs(Number(order.daysUntil));
  const badge = order.delayed
    ? { tone: 'out', label: `${days} day${days === 1 ? '' : 's'} overdue` }
    : order.outstanding && order.daysUntil != null
      ? { tone: 'low', label: order.daysUntil === 0 ? 'Due today' : `Due in ${days} day${days === 1 ? '' : 's'}` }
      : { tone: order.outstanding ? 'low' : 'ok', label: order.receivingStatus || 'Review' };
  const summary = order.progress == null
    ? 'Item quantities were not recorded for this order.'
    : order.remainingQty > 0
      ? `${units(order.receivedQty)} of ${units(order.orderedQty)} received; ${units(order.remainingQty)} still to receive.`
      : `All ${units(order.orderedQty)} received.`;
  const fields = [
    ['Supplier', order.supplier], ['Order date', date(order.orderDate)], ['Expected delivery', date(order.expectedDate)],
    ['Total amount', formatCurrency(order.total)], ['Receiving status', order.receivingStatus], ['Payment status', order.paymentStatus],
    ['Ordered units', order.progress == null ? 'Not recorded' : quantity(order.orderedQty)],
    ['Received units', order.progress == null ? 'Not recorded' : quantity(order.receivedQty)],
    ['Remaining units', quantity(order.remainingQty)]
  ];

  return (
    <div className="insight-modal-overlay" onClick={onClose}>
      <div className="insight-modal ir-product-modal ir-product-modal-shell ir-po-modal" role="dialog" aria-modal="true" aria-labelledby="po-report-title" onClick={(event) => event.stopPropagation()}>
        <div className="ir-product-modal-scroll">
          <div className="insight-modal-header">
            <div>
              <h3 id="po-report-title">{order.poNumber}</h3>
              <p>{order.supplier || 'Unknown supplier'} · Purchase order</p>
            </div>
            <button type="button" className="modal-close-btn5" title="Close" aria-label="Close purchase order details" onClick={onClose}><X size={18} /></button>
          </div>
          <div className="ir-product-action-summary">
            <span className={`ir-attention-badge ${badge.tone}`}>{badge.label}</span>
            <p>{summary}</p>
          </div>
          <div className="ir-product-detail-grid">
            {fields.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value ?? 'Not recorded'}</strong></div>)}
          </div>
          <h4 className="ir-po-items-title">Items awaiting receiving</h4>
          <div className="reports-table-wrapper ir-po-items"><table className="reports-table"><thead><tr><th>Product</th><th>Ordered</th><th>Received</th><th>Remaining</th></tr></thead><tbody>
            {(order.remainingItems || []).map((item, index) => <tr key={index}><td>{item.product}</td><td>{quantity(item.ordered)}</td><td>{quantity(item.received)}</td><td>{quantity(item.remaining)}</td></tr>)}
            {!order.remainingItems?.length && <TableStateRow colSpan={4} state="empty" title={order.progress == null ? 'Item quantities not recorded' : 'No remaining items'} message={order.progress == null ? 'This report has no item quantities for this order.' : 'All recorded item quantities have been received.'} />}
          </tbody></table></div>
          <p className="ir-po-snapshot">Snapshot from the loaded report. Refresh the report to see newer receiving or payment updates.</p>
          <div className="ir-product-next-actions">
            {order.id && <button type="button" className="forecast-btn" onClick={() => navigate(`/inventory/supply-procurement?purchaseOrder=${encodeURIComponent(order.id)}`)}><ClipboardList size={15} />Open purchase order</button>}
            <button type="button" className="forecast-btn ghost" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
