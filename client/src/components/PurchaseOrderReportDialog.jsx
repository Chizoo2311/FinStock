import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { TableStateRow } from './SystemState';

export default function PurchaseOrderReportDialog({ order, onClose, formatCurrency }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      trigger?.focus();
    };
  }, []);
  const date = (value) => value ? new Date(value).toLocaleDateString('en-PH') : 'Not set';
  const quantity = (value) => value == null ? 'Not recorded' : value.toLocaleString();
  const fields = [
    ['Supplier', order.supplier], ['Order date', date(order.orderDate)],
    ['Expected delivery', date(order.expectedDate)], ['Total amount', formatCurrency(order.total)],
    ['Receiving status', order.receivingStatus], ['Payment status', order.paymentStatus],
    ['Ordered units', order.progress == null ? 'Not recorded' : quantity(order.orderedQty)],
    ['Received units', order.progress == null ? 'Not recorded' : quantity(order.receivedQty)],
    ['Remaining units', quantity(order.remainingQty)]
  ];
  return (
    <dialog ref={dialogRef} className="ir-po-report-dialog" aria-labelledby="po-report-title" onCancel={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="ir-po-report-dialog-content">
        <header><div><h3 id="po-report-title">{order.poNumber}</h3><p>Purchase order report details</p></div><button type="button" aria-label="Close purchase order details" onClick={onClose}><X size={20} /></button></header>
        <p>Snapshot from the loaded report. Refresh the report to check for newer receiving or payment updates.</p>
        <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? 'Not recorded'}</dd></div>)}</dl>
        <h4>Items awaiting receiving</h4>
        <div className="reports-table-wrapper"><table className="reports-table"><thead><tr><th>Product</th><th>Ordered</th><th>Received</th><th>Remaining</th></tr></thead><tbody>
          {(order.remainingItems || []).map((item, index) => <tr key={index}><td>{item.product}</td><td>{quantity(item.ordered)}</td><td>{quantity(item.received)}</td><td>{quantity(item.remaining)}</td></tr>)}
          {!order.remainingItems?.length && <TableStateRow colSpan={4} state="empty" title={order.progress == null ? 'Item quantities not recorded' : 'No remaining items'} message={order.progress == null ? 'This report has no item quantities for this order.' : 'All recorded item quantities have been received.'} />}
        </tbody></table></div>
        <footer><button type="button" onClick={onClose}>Close</button></footer>
      </div>
    </dialog>
  );
}
