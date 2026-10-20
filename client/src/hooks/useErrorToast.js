import { useEffect } from 'react';
import { notify } from '../services/notify';
import { getErrorMessage } from '../utils/errorMessages';

// Action errors (save, payment, export, archive...) are shown once as a toast at the top right instead of
// a box inside the page or dialog. The form stays as it was so the person can fix it and try again.
// `error` may be a message or an error object; an empty value shows nothing.
export const useErrorToast = (error, fallback = 'The action could not be completed. Please try again.') => {
  useEffect(() => {
    if (!error) return;
    notify.error(typeof error === 'string' ? error : getErrorMessage(error, fallback));
  }, [error, fallback]);
};
