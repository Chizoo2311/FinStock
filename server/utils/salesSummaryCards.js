// Facts and plain-language cards for the Sales product summary.

const peso = (value) => `₱${Number(value).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const units = (n) => `${Number(n).toLocaleString('en-US')} ${Number(n) === 1 ? 'unit' : 'units'}`;

// Week-over-week direction; small changes count as steady. Each week's biggest
// day is left out so that one unusually large sale cannot set the direction.
function weeklyTrend(summary) {
  if (!summary || summary.observedDays < 14) return 'steady';
  const before = (Number(summary.prior7Units) || 0) - (Number(summary.prior7Peak) || 0);
  const last = (Number(summary.last7Units) || 0) - (Number(summary.last7Peak) || 0);
  if (Math.abs(last - before) < 2) return 'steady';
  if (last >= before * 1.1) return 'rising';
  if (last <= before * 0.9) return 'falling';
  return 'steady';
}

function salesFacts(item, horizon) {
  const summary = item.historySummary || {};
  const daily = Array.isArray(item.trend) ? item.trend : [];
  const nextWeeksExpected = [];
  for (let start = 0; start + 7 <= daily.length && nextWeeksExpected.length < 2; start += 7) {
    nextWeeksExpected.push(Math.round(daily.slice(start, start + 7).reduce((sum, value) => sum + (Number(value) || 0), 0)));
  }
  const revenue = item.expectedRevenue === null || item.expectedRevenue === undefined || !Number.isFinite(Number(item.expectedRevenue))
    ? null : Math.round(Number(item.expectedRevenue) * 100) / 100;
  return {
    trend: weeklyTrend(summary),
    weekBeforeUnits: summary.observedDays >= 14 ? Number(summary.prior7Units) || 0 : null,
    lastWeekUnits: Number(summary.last7Units) || 0,
    // Set when one day made up at least half of last week's units.
    lastWeekBiggestDay: summary.last7Units > 0 && summary.last7Peak / summary.last7Units >= 0.5 ? summary.last7Peak : null,
    nextWeeksExpected,
    // True when the estimate was moved toward a faster recent pace.
    followsRecentRise: summary.forecastBasis === 'recent-rise',
    lastWeekPeak: summary.last7Peak > 0 && summary.last7PeakDay ? { day: summary.last7PeakDay, units: summary.last7Peak } : null,
    // Best and slowest weekday over the last 8 weeks, from the figures that shape the daily estimate.
    dayStats: summary.weekdayStats || null,
    expectedUnits: Number(item.expectedTotal) || 0,
    expectedRevenuePHP: revenue,
    forecastDays: horizon,
    inStock: Number.isFinite(Number(item.currentStock)) && item.currentStock !== null ? Number(item.currentStock) : null
  };
}

function calculatedCards(facts) {
  const next = !facts.nextWeeksExpected.length ? ''
    : facts.nextWeeksExpected.length === 1 || facts.nextWeeksExpected[0] === facts.nextWeeksExpected[1]
      ? `, and about ${facts.nextWeeksExpected[0]} ${facts.nextWeeksExpected.length === 1 ? 'are expected next week' : 'a week are expected next'}`
      : `, and ${facts.nextWeeksExpected.join(' then ')} are expected in the next two weeks`;
  const weekly = facts.weekBeforeUnits === null
    ? `Last week sold ${units(facts.lastWeekUnits)}${next}.`
    : facts.weekBeforeUnits === facts.lastWeekUnits
      ? `Weekly sales stayed at ${units(facts.lastWeekUnits)}${next}.`
      : `Weekly sales went from ${facts.weekBeforeUnits} to ${units(facts.lastWeekUnits)}${next}.`;
  // The size of that day is stated in the next card.
  const oneDay = facts.lastWeekBiggestDay ? ' Most of last week came from one big sales day.' : '';
  const stats = facts.dayStats;
  const bestDay = !stats ? 'There are not enough days of sales yet to tell which day sells best.'
    : stats.tooFewSellingDays ? `It sold on only ${stats.sellingDays} of the last ${stats.daysChecked} days, so there is no regular best day yet.`
      : stats.busiestAverage === stats.quietestAverage ? `Every day of the week usually sells about ${units(stats.busiestAverage)}.`
        : `${stats.busiestDay} is usually the best day, with about ${units(stats.busiestAverage)}. ${stats.quietestDay} is usually the slowest, with about ${stats.quietestAverage}.`;
  const lastPeak = facts.lastWeekPeak ? ` Last week's biggest day was ${facts.lastWeekPeak.day}, with ${units(facts.lastWeekPeak.units)}.` : '';
  const revenue = facts.expectedRevenuePHP === null ? '' : ` and ${peso(facts.expectedRevenuePHP)}`;
  const stock = facts.inStock === null ? 'Check that enough stock is on the shelf.'
    : facts.inStock >= facts.expectedUnits ? `The ${units(facts.inStock)} in stock are enough to cover it.`
      : `Only ${units(facts.inStock)} are in stock, so restock before it runs out.`;
  return [
    { title: `Demand is ${facts.trend}`, text: `${weekly}${oneDay}` },
    { title: 'Best selling day', text: `${bestDay}${lastPeak}` },
    { title: 'What this means', text: `Expect about ${units(facts.expectedUnits)}${revenue} in the next ${facts.forecastDays} days. ${stock}` }
  ];
}

// The figures in all three cards are calculated. Gemini contributes only the action sentence
// (the first sentence of its number-checked recommendation), so the dialog matches the table.
function resolveCards(actionSentence, facts) {
  const cards = calculatedCards(facts);
  const action = typeof actionSentence === 'string' ? (actionSentence.trim().match(/^.*?[.!?](?=\s|$)/) || [''])[0] : '';
  if (!action || action.length > 220) return { cards, source: 'calculated' };
  cards[2] = { title: cards[2].title, text: `${cards[2].text.match(/^.*?\.(?=\s|$)/)[0]} ${action}` };
  return { cards, source: 'gemini' };
}

// A selling action worked out from the figures alone, used when the AI wording is not available so the
// Recommended Action column is never empty. It talks about selling (display, price, promotion); how much
// to order stays in Inventory Insights. It is labelled 'calculated', never as AI advice.
function calculatedSalesAction(facts, demandLevel) {
  const days = facts.forecastDays;
  const expected = facts.expectedUnits;
  const stock = facts.inStock;
  if (expected <= 0) {
    return `No sales are expected in the next ${days} days. Check whether it is displayed where customers can see it, or consider a discount to move the stock.`;
  }
  if (stock !== null && stock < expected) {
    return `Sales may be held back by stock: only ${units(stock)} in stock against about ${units(expected)} expected in the next ${days} days. Check Inventory Insights for the order to place.`;
  }
  const covered = stock === null ? '' : ` The ${units(stock)} in stock cover the next ${days} days.`;
  if (stock !== null && stock >= expected * 4 && String(demandLevel).toLowerCase() === 'low') {
    return `This item sells slowly: about ${units(expected)} expected in the next ${days} days against ${units(stock)} in stock. Hold off on reordering and consider a promotion or a bundle with a related item.`;
  }
  if (facts.trend === 'rising') {
    return `Demand is rising. Keep it well displayed and easy for staff to find, and keep the price as it is.${covered}`;
  }
  if (facts.trend === 'falling') {
    return `Sales are slowing down. Consider a small promotion or a bundle with a related item to keep it moving.${covered}`;
  }
  return `Sales are steady. Keep the current price and display.${covered}`;
}

module.exports = { weeklyTrend, salesFacts, calculatedCards, resolveCards, calculatedSalesAction };
