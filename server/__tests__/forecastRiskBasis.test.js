const {calculateInventoryRisk} = require('../utils/forecasting');
test('risk uses the same supplied sales horizon total as the plotted forecast', () => {
 const history=[0,0,0,0,0,0,400];
 const risk=calculateInventoryRisk(history,294,7,1512);
 expect(risk.forecastDemand).toBe(1512);
 expect(risk.probability).toBeGreaterThan(90);
 expect(calculateInventoryRisk(history,294,7).forecastDemand).toBe(400);
});
