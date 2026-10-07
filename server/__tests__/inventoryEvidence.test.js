const evidence = require('../utils/inventoryEvidence');
test('new product with stock equal to reorder has insufficient evidence', () => {
 expect(evidence({currentStock:10,reorderLevel:10,productCreatedAt:new Date().toISOString(),recentDailySales:Array(14).fill(4),statisticalProbability:99}).demandLevel).toBe('Insufficient Data');
});
test('demand does not change with stock or risk and constant sales do not show 99 percent', () => {
 const base={recentDailySales:Array(14).fill(1),statisticalForecastDemand:7,statisticalProbability:99};
 expect(evidence({...base,currentStock:0})).toMatchObject({demandLevel:'Low',riskLevel:'High',probability:null});
 expect(evidence({...base,currentStock:10})).toMatchObject({demandLevel:'Low',riskLevel:'Low',probability:null});
});
test('zero or invalid history is not evidence of low demand', () => {
 for(const recentDailySales of [[],Array(14).fill(0),[1,null,2],Array(14).fill(-1)]) expect(evidence({recentDailySales}).riskLevel).toBe('Insufficient Data');
});
