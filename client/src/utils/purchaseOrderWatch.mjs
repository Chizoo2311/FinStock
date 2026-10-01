export function buildPurchaseOrderWatch(orders, receipts, now = new Date()) {
  const dayKey = (value) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
  const dayDifference = (value) => Math.round((Date.parse(dayKey(now)) - Date.parse(dayKey(value))) / 86400000);
  const received = new Map();
  receipts.forEach((receipt) => (receipt.receivedItems || []).forEach((item) => {
    const key = `${receipt.poNumber}:${item.productId}`;
    received.set(key, (received.get(key) || 0) + Number(item.receivedQty || 0));
  }));
  return orders.filter((po) => !po.archived && po.status !== 'Cancelled' && (['Pending', 'Partial'].includes(po.status) || po.paymentStatus !== 'Paid')).map((po) => {
    const open = ['Pending', 'Partial'].includes(po.status);
    const ordered = (po.itemDetails || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const remaining = (po.itemDetails || []).reduce((sum, item) => sum + Math.max(0, Number(item.quantity || 0) - (po.status === 'Received' ? Number(item.quantity || 0) : received.get(`${po.poNumber}:${item.productId}`) || 0)), 0);
    const overdue = open && po.expectedDelivery ? Math.max(0, dayDifference(po.expectedDelivery)) : 0;
    return { ...po, open, ordered, remaining: ordered ? remaining : null, progress: ordered ? Math.round((ordered - remaining) / ordered * 100) : null, overdue,
      daysPending: po.createdAt ? Math.max(0, dayDifference(po.createdAt)) : null,
      daysUntil: po.expectedDelivery ? (-dayDifference(po.expectedDelivery) || 0) : null };
  }).sort((a, b) => b.overdue - a.overdue || Number(b.status === 'Partial') - Number(a.status === 'Partial') || Number(b.open) - Number(a.open) || (b.daysPending || 0) - (a.daysPending || 0));
}
