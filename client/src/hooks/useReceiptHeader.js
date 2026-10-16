import { useEffect } from 'react';
import { settingsAPI } from '../services/api';
import { useCachedQuery } from './useCachedQuery';

const SAVED_KEY = 'finstock.receiptHeader';

const savedHeader = () => {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) || 'null') || {}; }
  catch { return {}; }
};

// Business details printed at the top of receipts (currently the TIN). Every staff member who prints
// a receipt can read them, including cashiers without Settings access. The last copy is kept on the
// device so a receipt printed offline still carries them.
export const useReceiptHeader = () => {
  const read = useCachedQuery('receipt-header', {}, settingsAPI.receiptHeader, { fallback: null });
  useEffect(() => {
    if (!read.data) return;
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(read.data)); } catch { /* Offline copy is optional. */ }
  }, [read.data]);
  return read.data || savedHeader();
};
