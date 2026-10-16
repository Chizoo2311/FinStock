// Plain-language lines for the seasonal patterns the server found (server/utils/seasonality.js).
// Every figure comes from the server; nothing here estimates anything.

const monthsOf = (days) => Math.floor(days / 30);
const joinMonths = (list) => (list.length <= 1 ? list[0]?.month || ''
  : `${list.slice(0, -1).map((m) => m.month).join(', ')} and ${list.at(-1).month}`);
const averagePercent = (list) => Math.round(list.reduce((sum, m) => sum + Math.abs(m.percent), 0) / list.length);

// The lines for one category (or the store). Returns { lines, adjustsForecast } or null when nothing was sent.
export const seasonalPatternLines = (season) => {
  if (!season || !Number.isFinite(season.daysOfHistory)) return null;
  const name = season.scope === 'store' ? 'The store' : season.scope;
  const { payday = {}, monthly = {}, yearly = {} } = season;
  const lines = [];

  if (payday.status === 'not-enough-history') {
    lines.push(`Not enough history yet. Seasonal patterns need ${payday.daysNeeded} days of sales; ${season.scope === 'store' ? 'the store' : 'this category'} has ${season.daysOfHistory}.`);
    return { lines, adjustsForecast: false };
  }
  if (payday.status === 'pattern') {
    lines.push(`${name} usually sells about ${Math.abs(payday.liftPercent)}% ${payday.liftPercent > 0 ? 'more' : 'less'} around paydays (15th to 17th and the end of the month), seen in ${payday.consistentMonths} of ${payday.monthsChecked} months.`);
  } else {
    lines.push(Number.isFinite(payday.sellingDays)
      ? `No payday pattern can be judged yet: sales were recorded on only ${payday.sellingDays} of ${season.daysOfHistory} days.`
      : `No clear payday pattern${payday.monthsChecked ? ` across ${payday.monthsChecked} months` : ''} yet.`);
  }

  if (yearly.status === 'pattern') {
    if (yearly.highMonths?.length) lines.push(`${name} usually sells about ${averagePercent(yearly.highMonths)}% more in ${joinMonths(yearly.highMonths)}, seen in at least 2 years.`);
    if (yearly.lowMonths?.length) lines.push(`${name} usually sells about ${averagePercent(yearly.lowMonths)}% less in ${joinMonths(yearly.lowMonths)}, seen in at least 2 years.`);
  } else if (monthly.status === 'shape') {
    lines.push(`Busiest month so far: ${monthly.busiest.month}; slowest: ${monthly.slowest.month}.`);
    if (yearly.status === 'not-enough-history') lines.push(`Yearly seasons need 12 months of sales; ${season.scope === 'store' ? 'the store' : 'this category'} has about ${monthsOf(season.daysOfHistory)}.`);
  } else if (monthly.status === 'not-enough-history') {
    lines.push(`Busiest and slowest months show after 6 months of sales; ${season.scope === 'store' ? 'the store' : 'this category'} has about ${monthsOf(season.daysOfHistory)}.`);
  }

  if (season.adjustsForecast) lines.push('The forecast includes this pattern.');
  return { lines, adjustsForecast: Boolean(season.adjustsForecast) };
};

// One sentence for the whole Sales Insights list: store-wide status plus how many categories adjust the forecast.
export const seasonalSummaryLine = (items) => {
  const store = items.find((item) => item.seasonality?.store)?.seasonality.store;
  if (!store) return '';
  const adjusted = [...new Set(items.filter((item) => item.seasonality?.category?.adjustsForecast).map((item) => item.seasonality.category.scope))];
  if (store.payday?.status === 'not-enough-history') {
    return `Seasonal patterns: not checked yet. They need ${store.payday.daysNeeded} days of sales; the store has ${store.daysOfHistory}.`;
  }
  const storePart = store.payday?.status === 'pattern'
    ? `store-wide, sales are about ${Math.abs(store.payday.liftPercent)}% ${store.payday.liftPercent > 0 ? 'higher' : 'lower'} around paydays`
    : 'no clear store-wide payday pattern yet';
  const categoryPart = adjusted.length
    ? ` The forecast includes a seasonal pattern for ${adjusted.length === 1 ? adjusted[0] : `${adjusted.length} categories (${adjusted.slice(0, 3).join(', ')}${adjusted.length > 3 ? ', and others' : ''})`}.`
    : ' No category pattern is strong enough to change the forecast.';
  return `Seasonal patterns: ${storePart}.${categoryPart}`;
};
