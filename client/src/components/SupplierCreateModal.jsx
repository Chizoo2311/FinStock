import { useState } from 'react';
import SupplierFormModal from './SupplierFormModal';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { supplierAPI } from '../services/api';
import { getErrorMessage } from '../utils/errorMessages';
import { notify } from '../services/notify';

const SUPPLIER_FIELD_LIMITS = { companyName: 64, contactPerson: 64, phone: 10, email: 254, address: 200, notes: 500, leadTimeDays: 3, customCategory: 64 };
const OTHER_CATEGORY_OPTION = 'Other';

export default function SupplierCreateModal({ category, availableCategories, onCreated, onClose }) {
  const action = useAsyncAction();
  const [formData, setFormData] = useState({ companyName: '', contactPerson: '', phone: '', email: '', address: '', notes: '', leadTimeDays: '', categories: category ? [category] : [], customCategory: '' });
  // Errors show as a toast (top right); the form stays open with what was typed.
  const setError = (message) => { if (message) notify.error(message); };
  const [hiddenCategories, setHiddenCategories] = useState([]);
  const defaultCategoryOptions = availableCategories;
  const categoryOptions = [...new Set([...availableCategories, ...formData.categories])]
    .filter((entry) => entry !== OTHER_CATEGORY_OPTION && !hiddenCategories.includes(entry));
  const handleInputChange = (event) => {
    const { name, value } = event.target;
    let nextValue = value;
    if (name === 'leadTimeDays') nextValue = value.replace(/\D/g, '');
    if (name === 'contactPerson') nextValue = value.replace(/[^A-Za-z\s]/g, '');
    if (name === 'phone') {
      const digits = value.replace(/\D/g, '');
      const local = digits.startsWith('63') ? digits.slice(2) : digits;
      nextValue = local.startsWith('0') ? local.slice(1) : local;
    }
    setFormData((previous) => ({ ...previous, [name]: nextValue.slice(0, SUPPLIER_FIELD_LIMITS[name]) }));
  };
  const handleCategoryChange = (value) => setFormData((previous) => ({
    ...previous, categories: previous.categories.includes(value)
      ? previous.categories.filter((entry) => entry !== value) : [...previous.categories, value],
    customCategory: value === OTHER_CATEGORY_OPTION ? '' : previous.customCategory
  }));
  const handleAddCustomCategory = () => {
    const value = formData.customCategory.trim();
    if (!value) return;
    const existing = categoryOptions.find((entry) => entry.toLowerCase() === value.toLowerCase()) || value;
    setFormData((previous) => ({ ...previous, customCategory: '', categories: [...new Set([...previous.categories.filter((entry) => entry !== OTHER_CATEGORY_OPTION), existing])] }));
    setHiddenCategories((previous) => previous.filter((entry) => entry !== existing));
  };
  const handleDeleteCustomCategory = (value) => {
    setHiddenCategories((previous) => [...previous, value]);
    setFormData((previous) => ({ ...previous, categories: previous.categories.filter((entry) => entry !== value) }));
  };
  const handleSubmit = async (event) => {
    event.preventDefault();
    const categories = formData.categories.filter((entry) => entry !== OTHER_CATEGORY_OPTION);
    if (!formData.companyName.trim() || !formData.contactPerson.trim()) {
      setError('Company name and contact person are required.');
      return;
    }
    const leadTimeDays = formData.leadTimeDays === '' ? null : Number(formData.leadTimeDays);
    if (leadTimeDays !== null && (leadTimeDays < 1 || leadTimeDays > 365)) {
      setError('Lead time must be from 1 to 365 days, or left blank.');
      return;
    }
    if (!categories.length || (formData.categories.includes(OTHER_CATEGORY_OPTION) && formData.customCategory.trim())) {
      setError('Select at least one supplied category and add any custom category before saving.');
      return;
    }
    try {
      await action.run(async () => {
        setError('');
        const supplier = await supplierAPI.create({
          company: formData.companyName.trim(), contactPerson: formData.contactPerson.trim(),
          phone: `+63${formData.phone}`, email: formData.email.trim(), address: formData.address.trim(),
          notes: formData.notes.trim(), leadTimeDays, status: 'Active', categories
        });
        if (!supplier?._id || !supplier?.company) {
          setError('The supplier response was incomplete. Check the supplier list before trying again.');
          return;
        }
        onCreated(supplier);
      });
    } catch (failure) {
      setError(getErrorMessage(failure, 'Could not add the supplier. Your details are kept; please try again.'));
    }
  };
  return <SupplierFormModal {...{
    formData, setFormData, handleInputChange, handleCategoryChange, handleAddCustomCategory,
    handleDeleteCustomCategory, handleSubmit, categoryOptions, defaultCategoryOptions,
    categoryPickerOptions: [...categoryOptions, OTHER_CATEGORY_OPTION], OTHER_CATEGORY_OPTION,
    SUPPLIER_FIELD_LIMITS, handleCloseModal: onClose, processing: action.processing, nativeDialog: true
  }} />;
}
