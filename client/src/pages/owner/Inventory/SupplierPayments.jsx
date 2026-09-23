import { useCallback, useEffect, useState } from 'react';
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
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [amount, setAmount] = useState(() => pending?.amount ? String(pending.amount) : '');
  const [notes, setNotes] = useState(() => pending?.notes || '');
  const { processing, error, run } = useAsyncAction();
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await procurementAPI.getSupplierPayments(order._id);
      if (!Array.isArray(result?.payments) || !Number.isFinite(result.amountPaid) || !Number.isFinite(result.remainingBalance)) throw new Error('Payment history was incomplete. Retry.');
      setData(result);
    }
    catch (failure) { setLoadError(getErrorMessage(failure, 'Payment history could not be loaded. Retry.')); }
    finally { setLoading(false); }
  }, [order._id]);
  useEffect(() => { load(); }, [load]);

  const pay = (event) => {
    event.preventDefault();
    run(async () => {
      const value = Number(amount);
      if (!pending && (!Number.isFinite(value) || value <= 0 || value > data.remainingBalance)) throw new Error('Enter an amount within the remaining balance.');
      if (!pending) {
        const confirmed = await confirmAction({ title: `Record payment for ${order.poNumber}?`, text: `${money(value)} will be recorded as supplier Cash Out.`, confirmText: 'Record Payment', cancelText: 'Cancel' });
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
      setAmount('');
      setNotes('');
      notify.success(`Payment for ${order.poNumber} recorded in the cash ledger.`);
      onPaid?.();
      await load();
    }).catch(() => {});
  };

  return <section className="sv-detail-section">
    <h3 className="sv-detail-section-title"><Banknote size={16} /> Supplier Payments</h3>
    {loading && <InlineLoader label="Preparing payment history" />}
    {loadError && <SystemState state="error" compact message={loadError} actionLabel="Retry" onAction={load} />}
    {data && <>
      <p>{data.paymentStatus} | Paid: {money(data.amountPaid)} | Remaining: {money(data.remainingBalance)}</p>
      {data.payments.length ? <ul>{data.payments.map((payment) => <li key={payment._id}>{money(payment.amount)} | {new Date(payment.createdAt).toLocaleString()} | {payment.recordedBy}{payment.notes ? ` | ${payment.notes}` : ''}</li>)}</ul>
        : <SystemState state="empty" compact title="No supplier payments recorded" message="The purchase order balance is unpaid." />}
      {data.canPay && ((pending) || (!order.archived && order.status !== 'Cancelled' && data.remainingBalance > 0)) && <form onSubmit={pay} noValidate={Boolean(pending)}>
        <fieldset disabled={processing || loading || Boolean(loadError)} style={{ border: 0, padding: 0, display: 'grid', gap: 12, minWidth: 0 }}>
          <label>Cash payment (PHP)<input disabled={Boolean(pending)} type="number" min="0.01" step="0.01" max={data.remainingBalance} required value={amount} onChange={(event) => setAmount(event.target.value)} style={{ width: '100%', boxSizing: 'border-box' }} /></label>
          <label>Notes<textarea disabled={Boolean(pending)} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} style={{ width: '100%', boxSizing: 'border-box' }} /></label>
          {error && <SystemState state="error" compact message={getErrorMessage(error, 'Payment was not confirmed. Retry with the same details.')} />}
          <ProcessingButton type="submit" className="sv-detail-edit-btn" processing={processing} processingLabel="Recording payment"><Banknote size={16} /> {pending ? 'Retry Payment Confirmation' : 'Record Cash Payment'}</ProcessingButton>
        </fieldset>
      </form>}
    </>}
  </section>;
}
