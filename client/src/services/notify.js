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

export const notify = {
  dismiss: (id) => toast.dismiss(id),
  success: (message, options = {}) => toast.success(message, { ...toastDefaults, ...options }),
  error: (message, options = {}) => toast.error(message, { ...toastDefaults, ...options }),
  info: (message, options = {}) => toast.info(message, { ...toastDefaults, ...options }),
  warning: (message, options = {}) => toast.warning(message, { ...toastDefaults, ...options })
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
