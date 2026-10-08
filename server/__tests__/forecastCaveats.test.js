const caveats = require('../utils/forecastCaveats');
test('isolated peak requires verification and provisional ordering', () => {
 const result = caveats({recentDailySales:[0,0,0,0,0,0,400],recommendedUnits:25});
 expect(result.spikeDominated).toBe(true);
 expect(result.verificationAction).toContain('25 units are provisional');
 expect(result.riskCaveat).toContain('spike');
});
test('regular sales do not trigger a spike warning', () => {
 expect(caveats({recentDailySales:Array(14).fill(4)})).toMatchObject({spikeDominated:false,requiresVerification:false});
});
test('missing, short and zero history require checking evidence', () => {
 for(const history of [[],[1,2],Array(14).fill(0),[null]]) expect(caveats({recentDailySales:history}).requiresVerification).toBe(true);
});
