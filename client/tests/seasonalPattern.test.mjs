import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonalPatternLines, seasonalSummaryLine } from '../src/utils/seasonalPattern.mjs';

const season = (over) => ({ scope: 'Tiles', daysOfHistory: 130, level: 'payday', adjustsForecast: false,
  payday: { status: 'no-clear-pattern', daysNeeded: 90, monthsChecked: 4 },
  monthly: { status: 'not-enough-history', daysNeeded: 182 }, yearly: { status: 'not-enough-history', daysNeeded: 365 }, ...over });

test('too little history says how much is needed and how much there is', () => {
  const result = seasonalPatternLines(season({ daysOfHistory: 40, payday: { status: 'not-enough-history', daysNeeded: 90 } }));
  assert.deepEqual(result.lines, ['Not enough history yet. Seasonal patterns need 90 days of sales; this category has 40.']);
  assert.equal(result.adjustsForecast, false);
});

test('a proven payday pattern is described with its evidence and says the forecast uses it', () => {
  const result = seasonalPatternLines(season({ adjustsForecast: true,
    payday: { status: 'pattern', daysNeeded: 90, liftPercent: 25, monthsChecked: 4, consistentMonths: 4, adjustsForecast: true } }));
  assert.match(result.lines[0], /^Tiles usually sells about 25% more around paydays .* seen in 4 of 4 months\.$/);
  assert.equal(result.lines.at(-1), 'The forecast includes this pattern.');
});

test('yearly months are listed only when proven, otherwise the months so far are shown', () => {
  const proven = seasonalPatternLines(season({ daysOfHistory: 730, adjustsForecast: true,
    yearly: { status: 'pattern', highMonths: [{ month: 'March', percent: 40 }, { month: 'April', percent: 30 }], lowMonths: [] } }));
  assert.ok(proven.lines.includes('Tiles usually sells about 35% more in March and April, seen in at least 2 years.'));
  const shape = seasonalPatternLines(season({ daysOfHistory: 200,
    monthly: { status: 'shape', busiest: { month: 'July 2026' }, slowest: { month: 'February 2026' } } }));
  assert.ok(shape.lines.includes('Busiest month so far: July 2026; slowest: February 2026.'));
  assert.ok(shape.lines.includes('Yearly seasons need 12 months of sales; this category has about 6.'));
});

test('the summary line counts only categories whose pattern changes the forecast', () => {
  const store = season({ scope: 'store', payday: { status: 'pattern', liftPercent: 18, monthsChecked: 4, consistentMonths: 3 } });
  const items = [
    { seasonality: { store, category: season({ adjustsForecast: true }) } },
    { seasonality: { store, category: season({ scope: 'Doors' }) } }
  ];
  assert.equal(seasonalSummaryLine(items), 'Seasonal patterns: store-wide, sales are about 18% higher around paydays. The forecast includes a seasonal pattern for Tiles.');
  assert.equal(seasonalSummaryLine([]), '');
});

test('irregular sales are explained instead of reported as no pattern', () => {
  const result = seasonalPatternLines(season({ daysOfHistory: 233, payday: { status: 'no-clear-pattern', daysNeeded: 90, sellingDays: 56 } }));
  assert.equal(result.lines[0], 'No payday pattern can be judged yet: sales were recorded on only 56 of 233 days.');
});
