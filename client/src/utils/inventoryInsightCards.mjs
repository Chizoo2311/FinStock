// Plain-language interpretation of the server's inventory decision for the product dialog.
// Every figure comes from the decision fields; nothing is recalculated beyond rounding.
const finite = (value) => value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value) : null;
const round1 = (value) => Math.round(value * 10) / 10;
const count = (value) => Number(value).toLocaleString('en-PH', { maximumFractionDigits: 1 });
const units = (value) => `${count(value)} ${Number(value) === 1 ? 'unit' : 'units'}`;
const days = (value) => `${count(Math.round(value))} ${Math.round(value) === 1 ? 'day' : 'days'}`;

export function inventoryInsightCards(insight) {
  const stock = finite(insight.currentStock);
  const usual = finite(insight.dailyDemand);
  const recent = finite(insight.recentDailyDemand);
  const cover = finite(insight.daysOfCover);
  const coverUsual = finite(insight.daysOfCoverUsual);
  const lead = finite(insight.leadTimeDays);
  const reorder = finite(insight.reorderLevel);
  const due = finite(insight.supply?.dueUnits) || 0;
  if (stock === null) return null;
  if (usual === null) {
    if (!insight.actionCode || insight.actionCode === 'REVIEW_DATA') return null;
    return [
      ['Not enough sales history', 'There are too few recent sales to estimate how fast it sells. The action is based on the stock level and the reorder point.'],
      stock <= 0
        ? ['Out of stock', `There is none left to sell.${due > 0 ? ` ${units(due)} are already on order.` : ' Nothing is on order yet.'}`]
        : ['At the reorder point', `The ${units(stock)} in stock are at or below the reorder point of ${count(reorder ?? 0)}.${due > 0 ? ` ${units(due)} are already on order.` : ''}`]
    ];
  }

  let pace;
  if (usual < 0.05) {
    pace = ['Very slow seller', `It sells very slowly, about ${units(round1(usual * 30))} a month. Stock bought now would sit on the shelf for a long time.`];
  } else if (insight.recentSurge && recent !== null && (insight.reasonCodes || []).includes('SALES_SPIKE')) {
    pace = ['One big sales day', `It usually sells about ${units(round1(usual))} a day, but one large sale pushed the last 7 days to ${count(round1(recent))} a day. If that was a one-time bulk order, expect it to go back to the usual pace.`];
  } else if (insight.recentSurge && recent !== null) {
    pace = ['Selling faster than usual', `It usually sells about ${units(round1(usual))} a day, but the last 7 days averaged ${count(round1(recent))} a day. That is about ${count(round1(recent / usual))} times the normal pace, so stock is going down much quicker than usual.`];
  } else if (recent !== null && recent < usual * 0.5 && usual - recent >= 1) {
    pace = ['Selling slower lately', `It usually sells about ${units(round1(usual))} a day, but the last 7 days averaged only ${count(round1(recent))} a day. Stock will last longer than usual if this continues.`];
  } else {
    pace = ['Selling at its usual pace', `It sells about ${units(round1(usual))} a day, or around ${count(Math.round(usual * 7))} a week, and the last 7 days were close to that pace.`];
  }

  let supply;
  if (stock <= 0) {
    supply = ['Out of stock', `There is none left to sell, so each day without it is a missed sale.${due > 0 ? ` ${units(due)} are already on order.` : ' Nothing is on order yet.'}`];
  } else if (cover === null) {
    supply = ['Stock is not at risk', `The ${units(stock)} in stock are not expected to run out at the current pace.`];
  } else {
    const usualNote = insight.recentSurge && coverUsual !== null && Math.round(coverUsual) !== Math.round(cover) ? ` at the recent pace, or about ${days(coverUsual)} at the usual pace` : '';
    const first = cover > 365 ? `The ${units(stock)} in stock will last more than a year.` : `The ${units(stock)} in stock will last about ${days(cover)}${usualNote}.`;
    let second;
    if (cover > 90) second = 'That is more than 3 months of sales, so money is tied up in stock that moves slowly.';
    else if (lead !== null && cover < lead) second = `That is shorter than the ${days(lead)} the supplier needs to deliver, so an order placed today would arrive after the shelf is empty.`;
    else if (lead !== null && cover < lead + 7) second = `The supplier needs about ${days(lead)} to deliver, which leaves only about ${days(cover - lead)} of buffer.`;
    else if (lead !== null) second = `The supplier needs about ${days(lead)} to deliver, so there is still time before an order is needed.`;
    else if (reorder !== null && stock <= reorder) second = `It is at or below the reorder point of ${count(reorder)}, and the supplier delivery time is not known yet, so order early to be safe.`;
    else second = `It is above the reorder point of ${count(reorder ?? 0)}, but the supplier delivery time is not known yet, so the timing is less certain.`;
    supply = [cover < 7 ? 'Stock is running low' : cover > 90 ? 'More stock than needed' : 'Stock is enough for now', `${first} ${second}`];
  }
  return [pace, supply];
}
