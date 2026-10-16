const { productQuality } = require('../utils/productQuality');

test('a product is flagged only with at least 2 cases and 10 units sold', () => {
  expect(productQuality({ unitsSold: 40, replacements: [{ units: 1, reason: 'Damaged' }] }).replacementFlag).toBe('too-few');
  expect(productQuality({ unitsSold: 4, replacements: [{ units: 1 }, { units: 1 }] }).replacementFlag).toBe('too-few');
  expect(productQuality({ unitsSold: 0 }).flag).toBe('none');
});

test('5% or more is often, 10% or more is high, and the worst of the two signals is the flag', () => {
  expect(productQuality({ unitsSold: 40, replacements: [{ units: 1 }, { units: 1 }] })).toMatchObject({ replacementRate: 5, replacementFlag: 'often', flag: 'often' });
  expect(productQuality({ unitsSold: 40, replacements: [{ units: 1 }] , damage: [{ units: 3 }, { units: 2 }] }))
    .toMatchObject({ damagedUnits: 5, damageRate: 11.1, damageFlag: 'high', replacementFlag: 'too-few', flag: 'high' });
  expect(productQuality({ unitsSold: 100, replacements: [{ units: 1 }, { units: 1 }] })).toMatchObject({ replacementRate: 2, flag: 'none' });
});

test('the most common reasons are listed by units', () => {
  const quality = productQuality({ unitsSold: 50, replacements: [{ units: 1, reason: 'Wrong size' }, { units: 3, reason: 'Damaged' }, { units: 1, reason: '' }] });
  expect(quality.topReasons).toEqual([{ reason: 'Damaged', units: 3 }, { reason: 'Wrong size', units: 1 }]);
});
