import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPurchaseOrderWatch } from '../src/utils/purchaseOrderWatch.mjs';
test('watch prioritizes overdue orders, sums partial receipts, and retains received unpaid orders', () => {
  const base = { createdAt:'2026-09-01', itemDetails:[{productId:'x',quantity:10}], paymentStatus:'Unpaid' };
  const orders = [
    {...base,poNumber:'paid',status:'Received',paymentStatus:'Paid'},
    {...base,poNumber:'cancelled',status:'Cancelled'},
    {...base,poNumber:'archived',status:'Pending',archived:true},
    {...base,poNumber:'unpaid',status:'Received'},
    {...base,poNumber:'future',status:'Pending',expectedDelivery:'2026-10-03'},
    {...base,poNumber:'late',status:'Partial',expectedDelivery:'2026-09-28'}
  ];
  const rows=buildPurchaseOrderWatch(orders,[{poNumber:'late',receivedItems:[{productId:'x',receivedQty:2}]},{poNumber:'late',receivedItems:[{productId:'x',receivedQty:3}]}],new Date('2026-09-30T08:00:00Z'));
  assert.equal(rows.length,3);
  assert.equal(rows[0].poNumber,'late');
  assert.equal(rows[0].overdue,2);
  assert.equal(rows[0].remaining,5);
  assert.equal(rows[0].progress,50);
  assert.equal(rows.find(row=>row.poNumber==='unpaid').remaining,0);
  assert.equal(rows.find(row=>row.poNumber==='future').daysUntil,3);
});
test('missing lines never pretend progress is zero and due today is not delayed',()=>{
  const rows=buildPurchaseOrderWatch([{poNumber:'a',status:'Pending',expectedDelivery:'2026-09-30'}],[],new Date('2026-09-30T08:00:00Z'));
  assert.equal(rows[0].progress,null);
  assert.equal(rows[0].overdue,0);
  assert.equal(rows[0].daysUntil,0);
});
