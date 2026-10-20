// Peso amounts as shown across the system: ₱1,234.50 (two decimals, Philippine digit grouping).
// The dashboard keeps whole pesos on purpose for its compact cards; receipts print "PHP" where noted.
export const formatPeso = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
