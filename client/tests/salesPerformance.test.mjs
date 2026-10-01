import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePerformance, performanceComparison } from '../src/utils/salesPerformance.mjs';
test('performance reconciles discounts, net sales, VAT, final totals and unit quantities',()=>{
 const result=summarizePerformance([{subtotal:100,discountAmount:10,taxableAmount:90,taxAmount:10.8,total:100.8,items:[{quantity:3},{quantity:2}]},{subtotal:200,discountAmount:20,taxableAmount:180,taxAmount:21.6,total:201.6,items:[{quantity:4}]}]);
 assert.equal(result.gross,300); assert.equal(result.discounts,30); assert.equal(result.net,270);
 assert.equal(result.transactions,2); assert.equal(result.items,9); assert.equal(result.average,135);
 assert.ok(Math.abs(result.final-302.4)<0.00001); assert.ok(Math.abs(result.vat-32.4)<0.00001);
});
test('zero and missing comparison baselines do not produce fabricated percentages',()=>{
 assert.equal(summarizePerformance([]).average,0);
 assert.equal(performanceComparison(100,0,false),'No previous-period data');
 assert.equal(performanceComparison(100,0,true),'No nonzero previous baseline');
 assert.equal(performanceComparison(120,100,true),'+20.0% vs previous period');
 assert.equal(performanceComparison(80,100,true),'-20.0% vs previous period');
});
