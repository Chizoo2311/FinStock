import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesForecastSku } from '../src/utils/forecastSku.mjs';
test('same-name products receive only sales from their own SKU', () => {
 const movements = [{name:'RUSTIC TILES',code:'4H026',quantity:12},{name:'RUSTIC TILES',code:'4H008',quantity:6}];
 const total = sku => movements.filter(m=>matchesForecastSku(sku,m.code)).reduce((n,m)=>n+m.quantity,0);
 assert.equal(total('4H026'),12);
 assert.equal(total('4H008'),6);
 assert.equal(total('4H313'),0);
});
test('normalizes SKU casing/whitespace and rejects missing identifiers', () => {
 assert.equal(matchesForecastSku(' 4h026 ', '4H026'),true);
 assert.equal(matchesForecastSku('', ''),false);
 assert.equal(matchesForecastSku('4H026', undefined),false);
 assert.equal(matchesForecastSku(undefined, '4H026'),false);
});
