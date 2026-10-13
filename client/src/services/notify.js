import Swal from 'sweetalert2';
import { toast } from 'react-toastify';

const toastDefaults = {
  position: 'top-right',
  autoClose: 2800,
  hideProgressBar: false,
  closeOnClick: true,
  pauseOnHover: true,
  draggable: true,
  theme: 'colored'
};

// The library closes a message when its progress bar animation ends. That animation can stall (a print
// dialog opening, a touch that starts a drag, the pointer resting on the message), which left a message on
// screen for good. A plain timer closes any timed message that is still open well after it should have gone.
const show = (type, message, options = {}) => {
  const merged = { ...toastDefaults, ...options };
  const id = toast[type](message, merged);
  if (typeof merged.autoClose === 'number' && merged.autoClose > 0) {
    setTimeout(() => toast.dismiss(id), merged.autoClose * 2 + 3000);
  }
  return id;
};

export const notify = {
  dismiss: (id) => toast.dismiss(id),
  success: (message, options) => show('success', message, options),
  error: (message, options) => show('error', message, options),
  info: (message, options) => show('info', message, options),
  warning: (message, options) => show('warning', message, options)
};

export const confirmAction = async ({
  title = 'Are you sure?',
  text = '',
  confirmText = 'Yes',
  cancelText = 'Cancel',
  icon = 'warning',
  target = 'body',
  customClass = {}
} = {}) => {
  const result = await Swal.fire({
    title,
    text,
    icon,
    target,
    customClass,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    focusCancel: true
  });

  return result.isConfirmed;
};

export const promptInput = async ({
  title = 'Enter value',
  inputLabel = '',
  inputPlaceholder = '',
  inputValue = '',
  confirmText = 'Submit',
  cancelText = 'Cancel'
} = {}) => {
  const result = await Swal.fire({
    title,
    input: 'text',
    inputLabel,
    inputPlaceholder,
    inputValue,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true
  });

  if (!result.isConfirmed) return null;
  return String(result.value ?? '').trim();
};
