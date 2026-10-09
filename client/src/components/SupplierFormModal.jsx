import { useEffect, useRef } from 'react';
import { Building2, User, Phone, Mail, MapPin, Tag, Check, X, Plus, FileText } from 'lucide-react';
import SystemState, { ProcessingButton } from './SystemState';
import '../pages/owner/CSS/Supplier.css';
import './SupplierCreateModal.css';

export default function SupplierFormModal({ formData, setFormData, handleInputChange, handleCategoryChange, handleAddCustomCategory, handleDeleteCustomCategory, handleCloseModal, handleSubmit, categoryOptions, categoryPickerOptions, defaultCategoryOptions, OTHER_CATEGORY_OPTION, SUPPLIER_FIELD_LIMITS, processing = false, error = '', nativeDialog = true }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    if (!nativeDialog) return;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [nativeDialog]);
  const Container = nativeDialog ? 'dialog' : 'div';
  return (
    <Container ref={dialogRef} className={nativeDialog ? 'supplier-management-page supplier-form-dialog' : 'um-modal-overlay'} aria-labelledby="supplier-form-title"
      role="dialog" aria-modal="true" onClick={() => { if (!nativeDialog && !processing) handleCloseModal(); }}
      onCancel={(event) => { event.preventDefault(); if (!processing) handleCloseModal(); }}>
          <div className="sa-modal supplier-form-modal add-supplier-modal" onClick={(e) => e.stopPropagation()}>
            {/* Header with icon */}
            <div className="sa-modal-header">
              <div className="sa-modal-header-left">
                <div className="sa-modal-icon">
                  <Building2 size={22} />
                </div>
                <div>
                  <h2 id="supplier-form-title" className="sa-modal-title">Add New Supplier</h2>
                  <p className="sa-modal-subtitle">Fill in the details to register a new supplier</p>
                </div>
              </div>
              <button 
                className="modal-close-btn5"
                onClick={handleCloseModal}
                aria-label="Close modal" type="button" disabled={processing}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="sa-modal-body">
              <div className="supplier-form-scroll">
              {error && <SystemState state="error" compact title="Supplier not saved" message={error} />}
              <fieldset disabled={processing} className="supplier-form-fields">
             <div className="sa-modal-columns">
              <div className="sa-modal-column">
              {/* Company Section */}
              <div className="sa-section">
                <div className="sa-section-label">
                  <Building2 size={14} />
                  <span>Company Information</span>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">
                    Company Name <span className="sa-required">*</span>
                  </label>
                  <div className="sa-input-wrap">
                    <Building2 size={16} className="sa-input-icon" />
                    <input
                      type="text"
                      name="companyName"
                      className="sa-form-input has-icon"
                      placeholder="Enter company name"
                      value={formData.companyName}
                      onChange={handleInputChange}
                      maxLength={SUPPLIER_FIELD_LIMITS.companyName}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Contact Section */}
              <div className="sa-section">
                <div className="sa-section-label">
                  <User size={14} />
                  <span>Contact Details</span>
                </div>
                <div className="sa-form-row">
                  <div className="sa-form-group">
                    <label className="sa-form-label">
                      Contact Person <span className="sa-required">*</span>
                    </label>
                    <div className="sa-input-wrap">
                      <User size={16} className="sa-input-icon" />
                      <input
                        type="text"
                        name="contactPerson"
                        className="sa-form-input has-icon"
                        placeholder="Enter contact name"
                        value={formData.contactPerson}
                        onChange={handleInputChange}
                        maxLength={SUPPLIER_FIELD_LIMITS.contactPerson}
                        required
                      />
                    </div>
                  </div>
                  <div className="sa-form-group">
                    <label className="sa-form-label">
                      Phone <span className="sa-required">*</span>
                    </label>
                    <div className="sa-input-wrap sa-phone-input-wrap">
                      <Phone size={16} className="sa-input-icon" />
                      <span className="sa-phone-prefix" aria-hidden="true">+63</span>
                      <input
                        type="tel"
                        name="phone"
                        className="sa-form-input has-icon sa-phone-input"
                        placeholder="9XXXXXXXXX"
                        value={formData.phone}
                        onChange={handleInputChange}
                        inputMode="numeric"
                        pattern="9[0-9]{9}"
                        maxLength={SUPPLIER_FIELD_LIMITS.phone}
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="sa-form-group">
                  <label className="sa-form-label">
                    Email <span className="sa-required">*</span>
                  </label>
                  <div className="sa-input-wrap">
                    <Mail size={16} className="sa-input-icon" />
                    <input
                      type="email"
                      name="email"
                      className="sa-form-input has-icon"
                      placeholder="email@company.com"
                      value={formData.email}
                      onChange={handleInputChange}
                      maxLength={SUPPLIER_FIELD_LIMITS.email}
                      required
                    />
                  </div>
                </div>

                <div className="sa-form-group">
                  <label className="sa-form-label">Address</label>
                  <div className="sa-input-wrap sa-address-wrap">
                    <MapPin size={16} className="sa-input-icon" />
                    <textarea
                      name="address"
                      className="sa-form-input has-icon sa-address-input"
                      placeholder="Enter full address"
                      rows={3}
                      value={formData.address}
                      onChange={handleInputChange}
                      maxLength={SUPPLIER_FIELD_LIMITS.address}
                    />
                  </div>
                </div>

                <div className="sa-form-group">
                  <label className="sa-form-label" htmlFor="supplier-lead-time">Lead time (days)</label>
                  <div className="sa-input-wrap">
                    <input
                      id="supplier-lead-time"
                      type="text"
                      inputMode="numeric"
                      name="leadTimeDays"
                      className="sa-form-input"
                      placeholder="e.g. 7 (optional)"
                      value={formData.leadTimeDays ?? ''}
                      onChange={handleInputChange}
                      maxLength={3}
                      aria-describedby="supplier-lead-time-hint"
                    />
                  </div>
                  <small id="supplier-lead-time-hint" className="sa-notes-count">Days from order to delivery (1–365). Used to time reorders; leave blank to use receiving history.</small>
                </div>
              </div>
              </div>

              <div className="sa-modal-column">
              {/* Categories Section */}
              <div className="sa-section">
                <div className="sa-section-label sa-section-label-split">
                  <span className="sa-section-label-main">
                    <Tag size={14} />
                    <span>Supplied Categories <span className="sa-required">*</span></span>
                  </span>
                  <span className="sa-category-count">
                    {formData.categories.length}/{categoryPickerOptions.length} selected
                  </span>
                </div>
                <p className="sa-section-hint">Select the product categories this supplier provides.</p>
                <div className="sa-categories-wrap">
                  <label className="sa-category-select-all">
                    <input
                      type="checkbox"
                      className="sa-checkbox"
                      checked={categoryOptions.every((c) => formData.categories.includes(c))}
                      onChange={() => {
                        const allChecked = categoryOptions.every((c) => formData.categories.includes(c));
                        setFormData((prev) => {
                          const preservedCategories = prev.categories.filter((category) => !categoryOptions.includes(category));
                          return {
                            ...prev,
                            categories: allChecked
                              ? preservedCategories
                              : Array.from(new Set([...categoryOptions, ...preservedCategories])),
                          };
                        });
                      }}
                    />
                    <span>Select All</span>
                  </label>
                  <div className="sa-categories-grid">
                    {categoryPickerOptions.map((category) => (
                      <label
                        key={category}
                        className={`sa-category-chip ${formData.categories.includes(category) ? 'selected' : ''} ${!defaultCategoryOptions.includes(category) && category !== OTHER_CATEGORY_OPTION ? 'custom' : ''}`}
                      >
                        <input 
                          type="checkbox" 
                          className="sa-checkbox-hidden"
                          checked={formData.categories.includes(category)}
                          onChange={() => handleCategoryChange(category)}
                        />
                        {formData.categories.includes(category) && <Check size={12} />}
                        <span>{category}</span>
                        {!defaultCategoryOptions.includes(category) && category !== OTHER_CATEGORY_OPTION && (
                          <button
                            type="button"
                            className="sa-category-delete"
                            aria-label={`Delete ${category} category`}
                            title={`Delete ${category}`}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              handleDeleteCustomCategory(category);
                            }}
                          >
                            <X size={12} />
                          </button>
                        )}
                      </label>
                    ))}
                  </div>
                  {formData.categories.includes(OTHER_CATEGORY_OPTION) && (
                    <div className="sa-other-category-field">
                      <label className="sa-other-category-label" htmlFor="create-supplier-other-category">
                        Specify other category
                      </label>
                      <div className="sa-other-category-row">
                        <input
                          id="create-supplier-other-category"
                          type="text"
                          name="customCategory"
                          className="sa-other-category-input"
                          placeholder="Enter supplied category"
                          value={formData.customCategory}
                          onChange={handleInputChange}
                          autoComplete="off"
                          spellCheck="false"
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              handleAddCustomCategory();
                            }
                          }}
                          maxLength={SUPPLIER_FIELD_LIMITS.customCategory}
                        />
                        <button
                          type="button"
                          className="sa-other-category-add"
                          onClick={handleAddCustomCategory}
                          disabled={!formData.customCategory.trim()}
                        >
                          <Plus size={15} />
                          Add
                        </button>
                      </div>
                      <span className="sa-other-category-hint">
                        {formData.customCategory.length}/{SUPPLIER_FIELD_LIMITS.customCategory}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Notes */}
              <div className="sa-section">
                <div className="sa-section-label">
                  <FileText size={14} />
                  <span>Additional Notes (Optional)</span>
                </div>
                <div className="sa-form-group sa-notes-field">
                  <textarea
                    name="notes"
                    className="sa-form-textarea supplier-notes-field owner-notes-field"
                    placeholder="Add any notes, payment terms, or other details..."
                    rows={3}
                    value={formData.notes}
                    onChange={handleInputChange}
                    maxLength={SUPPLIER_FIELD_LIMITS.notes}
                  />
                  <small className="sa-notes-count">{formData.notes.length}/{SUPPLIER_FIELD_LIMITS.notes}</small>
                </div>
              </div>
              </div>
             </div>

              </fieldset>
              </div>
              {/* Footer */}
              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-cancel" disabled={processing} onClick={handleCloseModal}>
                  Cancel
                </button>
                <ProcessingButton type="submit" className="sa-btn-submit" processing={processing} processingLabel="Adding supplier...">
                  <Plus size={16} />
                  Add Supplier
                </ProcessingButton>
              </div>
            </form>
          </div>

    </Container>
  );
}
