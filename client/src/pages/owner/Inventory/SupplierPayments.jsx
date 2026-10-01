import { useState } from 'react';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { Banknote } from 'lucide-react';
import { procurementAPI } from '../../../services/api';
import { notify, confirmAction } from '../../../services/notify';
import SystemState, { InlineLoader, ProcessingButton } from '../../../components/SystemState';
import { useAsyncAction } from '../../../hooks/useAsyncAction';
import { createRequestKey, getErrorMessage } from '../../../utils/errorMessages';

const money = (value) => `PHP ${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function SupplierPayments({ order, onPaid }) {
  const storageKey = `finstock:supplier-payment:${order._id}`;
  const [pending, setPending] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(storageKey) || 'null'); }
    catch { return null; }
  });
  const { data, loading, error: loadError, reload: load } = useCachedQuery('supplier-payments', { orderId: order._id }, async () => {
    const result = await procurementAPI.getSupplierPayments(order._id);
    if (!Array.isArray(result?.payments) || !Number.isFinite(result.amountPaid) || !Number.isFinite(result.remainingBalance)) throw new Error('Payment history was incomplete. Retry.');
    return result;
  }, { fallback: null });
  const [notes, setNotes] = useState(() => pending?.notes || '');
  const { processing, error, run } = useAsyncAction();

  const pay = (event) => {
    event.preventDefault();
    run(async () => {
      const value = Number(order.total);
      if (data.legacyPartialPayment) throw new Error('Reconcile the historical partial payment before recording a full payment.');
      if (!pending) {
        const confirmed = await confirmAction({ title: `Record payment for ${order.poNumber}?`, text: `${money(value)} will be recorded as a Purchase Order cash out.`, confirmText: 'Record Payment', cancelText: 'Cancel' });
        if (!confirmed) return;
      }
      const payload = pending || { clientRequestId: createRequestKey('supplier-payment'), amount: value, notes };
      sessionStorage.setItem(storageKey, JSON.stringify(payload));
      setPending(payload);
      try {
        const result = await procurementAPI.paySupplier(order._id, payload);
        if (!result?.payment?._id) throw new Error('Payment result was incomplete. Retry to confirm the original payment.');
      }
      catch (failure) {
        if ([400, 403, 404, 409, 422].includes(failure.response?.status)) {
          sessionStorage.removeItem(storageKey);
          setPending(null);
          await load();
        }
        throw failure;
      }
      sessionStorage.removeItem(storageKey);
      setPending(null);
      setNotes('');
      notify.success('Supplier payment recorded.');
      onPaid?.();
      await load();
    }).catch(() => {});
  };

  return <section className="sv-detail-section">
    <h3 className="sv-detail-section-title"><Banknote size={16} /> Purchase Order Payment</h3>
    {loading && <InlineLoader label="Preparing payment history" />}
    {loadError && <SystemState state="error" compact message={loadError} actionLabel="Retry" onAction={load} />}
    {data && <>
      <div className="po-payment-summary sv-detail-record-grid">
        <div className="sv-detail-record-row"><span className="sv-detail-record-label">Payment Arrangement</span><strong className="sv-detail-record-value">{order.paymentArrangement || 'Pay Upon Receiving'}</strong></div>
        <div className="sv-detail-record-row"><span className="sv-detail-record-label">Payment Status</span><strong className="sv-detail-record-value">{data.paymentStatus}</strong></div>
        <div className="sv-detail-record-row"><span className="sv-detail-record-label">Paid</span><strong className="sv-detail-record-value">{money(data.amountPaid)}</strong></div>
        <div className="sv-detail-record-row"><span className="sv-detail-record-label">Remaining</span><strong className="sv-detail-record-value">{money(data.remainingBalance)}</strong></div>
      </div>
      {data.legacyPartialPayment && <SystemState state="error" compact title="Historical payment needs review" message="This order has an earlier partial payment. Reconcile its records before paying again." />}
      {data.payments.length ? <div className="po-payment-history">{data.payments.map((payment) => <article key={payment._id} className="po-payment-history-row">
        <div><strong>{money(payment.amount)}</strong><span>Purchase Order cash out</span></div>
        <div><span>{new Date(payment.createdAt).toLocaleString()}</span><span>{payment.recordedBy || 'Not recorded'}</span></div>
        {payment.notes ? <p>{payment.notes}</p> : null}
      </article>)}</div>
        : <SystemState state="empty" compact title="No supplier payments recorded" message={data.paymentStatus === 'Paid' ? 'This historical order is marked paid, but no payment history is available.' : 'The purchase order balance is unpaid.'} />}
      {data.canPay && !data.legacyPartialPayment && ((pending) || (!order.archived && order.status !== 'Cancelled' && data.remainingBalance > 0)) && <form onSubmit={pay} noValidate={Boolean(pending)}>
        <fieldset disabled={processing || loading || Boolean(loadError)} style={{ border: 0, padding: 0, display: 'grid', gap: 12, minWidth: 0 }}>
          <div className="po-payment-callout"><span>Full PO payment (Cash)</span><strong>{money(order.total)}</strong></div>
          <label className="po-payment-notes">Notes<textarea disabled={Boolean(pending)} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
          {error && <SystemState state="error" compact message={getErrorMessage(error, 'Payment was not confirmed. Retry with the same details.')} />}
          <ProcessingButton type="submit" className="sv-detail-edit-btn" processing={processing} processingLabel="Recording payment"><Banknote size={16} /> {pending ? 'Retry Payment Confirmation' : 'Record Payment'}</ProcessingButton>
        </fieldset>
      </form>}
    </>}
  </section>;
}
