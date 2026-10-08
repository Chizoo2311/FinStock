// Forecast history must not merge different SKUs that share a display name.
export function matchesForecastSku(sku, movementCode) {
  const normalize = value => String(value ?? '').trim().toLowerCase();
  const expected = normalize(sku);
  return Boolean(expected) && expected === normalize(movementCode);
}
