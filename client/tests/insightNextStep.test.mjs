import test from 'node:test';
import assert from 'node:assert/strict';
import { insightNextStep, runInsightNextStep } from '../src/utils/insightNextStep.mjs';
test('restocking preserves recommended quantity and opens reviewable existing PO draft', () => {
 const product={productId:'p1',currentQty:0,reorderLevel:20,supplier:'Supplier A',sku:'SKU-1'};
 const insight={recommendation:'Restock this item',sku:'SKU-1'};
 const action=insightNextStep(insight,product,32);
 assert.equal(action.kind,'purchase');
 let target;
 runInsightNextStep((...args)=>{target=args;},action,product,insight);
 assert.equal(target[0],'/owner/inventory/supply-procurement');
 assert.equal(target[1].state.createPurchaseOrder.quantity,32);
 assert.equal(target[1].state.createPurchaseOrder.productId,'p1');
 assert.equal(target[1].state.createPurchaseOrder.supplierName,'Supplier A');
});
test('non-procurement recommendations use relevant stock actions',()=>{
 assert.equal(insightNextStep({recommendation:'Recount stock'}, {productId:'p'},20).kind,'adjust');
 assert.equal(insightNextStep({recommendation:'Monitor activity'}, {productId:'p',stock:100,reorderLevel:10},0).kind,'movement');
});

test('recommendation describes the forecast shortage and uses the PO quantity', () => {
 const action = insightNextStep({ forecastDemand: 16, forecastDays: 14 }, { productId: 'p1', stock: 0, reorderLevel: 100 }, 100);
 assert.match(action.message, /Restock 100 units over the next 14 days/);
 assert.match(action.message, /below forecast demand of 16 units/);
 assert.equal(action.quantity, 100);
 const zeroDemand = insightNextStep({ forecastDemand: 0, forecastDays: 7 }, { productId: 'p1', stock: 0, reorderLevel: 25 }, 25);
 assert.match(zeroDemand.message, /restore the target stock level/);
 assert.doesNotMatch(zeroDemand.message, /below forecast demand/);
});
