const { resolveArchiveNames } = require('../utils/archiveNames');
const mongoose = require('mongoose');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const { logAudit, safeAuditLog } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');
const { containsRegex } = require('../utils/querySafety');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTACT_PERSON_REGEX = /^[A-Za-z\s]+$/;
const PHONE_REGEX = /^\+639\d{9}$/;
const MAX_SUPPLIER_CATEGORY_LENGTH = 64;
const OTHER_SUPPLIER_CATEGORY_OPTION = 'Other';

const normalizeSupplierCategories = (categories) => {
  if (!Array.isArray(categories)) {
    return [];
  }

  const normalized = [];
  const seen = new Set();

  categories.forEach((category) => {
    const trimmedCategory = String(category || '').trim();
    const lookupKey = trimmedCategory.toLowerCase();

    if (
      !trimmedCategory
      || trimmedCategory === OTHER_SUPPLIER_CATEGORY_OPTION
      || trimmedCategory.length > MAX_SUPPLIER_CATEGORY_LENGTH
      || seen.has(lookupKey)
    ) {
      return;
    }

    seen.add(lookupKey);
    normalized.push(trimmedCategory);
  });

  return normalized;
};

const hasInvalidSupplierCategory = (categories) => (
  Array.isArray(categories)
  && categories.some((category) => String(category || '').trim().length > MAX_SUPPLIER_CATEGORY_LENGTH)
);

const findDuplicateSupplier = async ({ userId, email, phone, excludeId }) => {
  const orConditions = [];

  if (email) {
    orConditions.push({ email });
  }

  if (phone) {
    orConditions.push({ phone });
  }

  if (!orConditions.length) {
    return null;
  }

  const filter = {
    userId,
    archived: { $ne: true },
    $or: orConditions
  };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  return Supplier.findOne(filter).lean();
};

// Get all suppliers
const getAllSuppliers = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = { userId: req.user.effectiveUserId, archived: { $ne: true } };

    if (status && status !== 'all') {
      filter.status = status;
    }

    if (search) {
      const searchPattern = containsRegex(search);
      filter.$or = [
        { company: searchPattern },
        { contactPerson: searchPattern },
        { email: searchPattern }
      ];
    }

    const suppliers = await Supplier.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      suppliers,
      count: suppliers.length
    });
  } catch (error) {
    next(error);
  }
};

// Get archived suppliers
const getArchivedSuppliers = async (req, res, next) => {
  try {
    const suppliers = await Supplier.find({
      userId: req.user.effectiveUserId,
      archived: true,
      archiveDeletedAt: null
    })
      .sort({ archivedAt: -1, updatedAt: -1 })
      .lean();

    res.json({
      success: true,
      suppliers: await resolveArchiveNames(suppliers, req.user.effectiveUserId),
      count: suppliers.length
    });
  } catch (error) {
    next(error);
  }
};

// Get single supplier
const getSupplier = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }

    const supplier = await Supplier.findOne({
      _id: id,
      userId: req.user.effectiveUserId,
      archived: { $ne: true }
    });

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    res.json({
      success: true,
      supplier
    });
  } catch (error) {
    next(error);
  }
};

const LEAD_TIME_MESSAGE = 'Lead time must be a whole number of days from 1 to 365';
// Optional; null clears the value so the system falls back to receiving history.
const isValidLeadTime = value => value === undefined || value === null
  || (Number.isInteger(value) && value >= 1 && value <= 365);

// Create supplier
const createSupplier = async (req, res, next) => {
  try {
    const {
      company,
      contactPerson,
      phone,
      email,
      address,
      categories,
      notes,
      leadTimeDays,
      status
    } = req.body;

    if (!company || !company.trim()) {
      return res.status(400).json({ message: 'Company name is required' });
    }
    if (!contactPerson || !contactPerson.trim()) {
      return res.status(400).json({ message: 'Contact person is required' });
    }
    if (!phone || !phone.trim()) {
      return res.status(400).json({ message: 'Phone is required' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ message: 'Email is required' });
    }
    if (company.trim().length > 64) {
      return res.status(400).json({ message: 'Company name must be 64 characters or less' });
    }
    if (contactPerson.trim().length > 64) {
      return res.status(400).json({ message: 'Contact person must be 64 characters or less' });
    }
    if (!CONTACT_PERSON_REGEX.test(contactPerson.trim())) {
      return res.status(400).json({ message: 'Contact person must contain letters and spaces only' });
    }
    if (!PHONE_REGEX.test(phone.trim())) {
      return res.status(400).json({ message: 'Phone number must be a valid Philippine mobile number in +639XXXXXXXXX format' });
    }
    if (address?.trim()?.length > 200) {
      return res.status(400).json({ message: 'Address must be 200 characters or less' });
    }
    if (notes?.trim()?.length > 500) {
      return res.status(400).json({ message: 'Additional notes must be 500 characters or less' });
    }
    if (hasInvalidSupplierCategory(categories)) {
      return res.status(400).json({ message: 'Supplied categories must be 64 characters or less' });
    }
    if (!isValidLeadTime(leadTimeDays)) {
      return res.status(400).json({ message: LEAD_TIME_MESSAGE });
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    const duplicateSupplier = await findDuplicateSupplier({
      userId: req.user.effectiveUserId,
      email: normalizedEmail,
      phone: normalizedPhone
    });

    if (duplicateSupplier?.email === normalizedEmail) {
      return res.status(409).json({ message: 'Supplier email already exists' });
    }

    if (duplicateSupplier?.phone === normalizedPhone) {
      return res.status(409).json({ message: 'Supplier phone already exists' });
    }

    const newSupplier = new Supplier({
      company: company.trim(),
      contactPerson: contactPerson.trim(),
      phone: normalizedPhone,
      email: normalizedEmail,
      address: address?.trim() || '',
      categories: normalizeSupplierCategories(categories),
      notes: notes?.trim() || '',
      leadTimeDays: leadTimeDays ?? null,
      status: status === 'Inactive' ? 'Inactive' : 'Active',
      userId: req.user.effectiveUserId
    });

    const savedSupplier = await newSupplier.save();
    await safeAuditLog({
      req,
      entity: 'Supplier',
      action: 'Create',
      details: { supplier: savedSupplier }
    });
    logSuspicious(req, 'sensitive_action', 'supplier_create', {
      entityId: savedSupplier._id?.toString?.() || null,
      company: savedSupplier.company
    });

    res.status(201).json({
      success: true,
      message: 'Supplier created successfully',
      supplier: savedSupplier
    });
  } catch (error) {
    next(error);
  }
};

// Update supplier
const updateSupplier = async (req, res, next) => {
  let session;
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }

    const supplier = await Supplier.findOne({
      _id: id,
      userId: req.user.effectiveUserId,
      archived: { $ne: true }
    });

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }
    const previousCompany = supplier.company;

    const {
      company,
      contactPerson,
      phone,
      email,
      address,
      categories,
      notes,
      leadTimeDays,
      status
    } = req.body;

    if (company !== undefined) {
      const trimmedCompany = company.trim();
      if (!trimmedCompany) {
        return res.status(400).json({ message: 'Company name is required' });
      }
      if (trimmedCompany.length > 64) {
        return res.status(400).json({ message: 'Company name must be 64 characters or less' });
      }
    }

    if (contactPerson !== undefined) {
      const trimmedContactPerson = contactPerson.trim();
      if (!trimmedContactPerson) {
        return res.status(400).json({ message: 'Contact person is required' });
      }
      if (trimmedContactPerson.length > 64) {
        return res.status(400).json({ message: 'Contact person must be 64 characters or less' });
      }
      if (!CONTACT_PERSON_REGEX.test(trimmedContactPerson)) {
        return res.status(400).json({ message: 'Contact person must contain letters and spaces only' });
      }
    }

    if (phone !== undefined) {
      const trimmedPhone = phone.trim();
      if (!trimmedPhone) {
        return res.status(400).json({ message: 'Phone is required' });
      }
      if (!PHONE_REGEX.test(trimmedPhone)) {
        return res.status(400).json({ message: 'Phone number must be a valid Philippine mobile number in +639XXXXXXXXX format' });
      }
    }

    if (email !== undefined) {
      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        return res.status(400).json({ message: 'Email is required' });
      }
      if (trimmedEmail.length > 254 || !EMAIL_REGEX.test(trimmedEmail)) {
        return res.status(400).json({ message: 'Please enter a valid email address' });
      }
    }

    if (address !== undefined && address.trim().length > 200) {
      return res.status(400).json({ message: 'Address must be 200 characters or less' });
    }

    if (notes !== undefined && notes.trim().length > 500) {
      return res.status(400).json({ message: 'Additional notes must be 500 characters or less' });
    }

    if (hasInvalidSupplierCategory(categories)) {
      return res.status(400).json({ message: 'Supplied categories must be 64 characters or less' });
    }

    if (!isValidLeadTime(leadTimeDays)) {
      return res.status(400).json({ message: LEAD_TIME_MESSAGE });
    }

    const normalizedEmail = email !== undefined ? email.trim().toLowerCase() : supplier.email;
    const normalizedPhone = phone !== undefined ? phone.trim() : supplier.phone;
    const duplicateSupplier = await findDuplicateSupplier({
      userId: req.user.effectiveUserId,
      email: normalizedEmail,
      phone: normalizedPhone,
      excludeId: supplier._id
    });

    if (duplicateSupplier?.email === normalizedEmail) {
      return res.status(409).json({ message: 'Supplier email already exists' });
    }

    if (duplicateSupplier?.phone === normalizedPhone) {
      return res.status(409).json({ message: 'Supplier phone already exists' });
    }

    if (company !== undefined) supplier.company = company.trim();
    if (contactPerson !== undefined) supplier.contactPerson = contactPerson.trim();
    if (phone !== undefined) supplier.phone = normalizedPhone;
    if (email !== undefined) supplier.email = normalizedEmail;
    if (address !== undefined) supplier.address = address.trim();
    if (categories !== undefined) supplier.categories = normalizeSupplierCategories(categories);
    if (notes !== undefined) supplier.notes = notes.trim();
    if (leadTimeDays !== undefined) supplier.leadTimeDays = leadTimeDays;
    if (status !== undefined) supplier.status = status === 'Inactive' ? 'Inactive' : 'Active';

    // Products keep a copy of the supplier's name and contact details, so an edit must reach them in the same commit.
    // Purchase orders keep the name they were issued with.
    let updatedSupplier;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      updatedSupplier = await supplier.save({ session });
      const userId = req.user.effectiveUserId;
      await Product.updateMany(
        { userId, 'suppliers.supplierId': supplier._id },
        { $set: { 'suppliers.$[link].name': supplier.company, 'suppliers.$[link].contact': supplier.contactPerson || '', 'suppliers.$[link].phone': supplier.phone || '' } },
        { session, arrayFilters: [{ 'link.supplierId': supplier._id }] }
      );
      if (previousCompany !== supplier.company) {
        await Product.updateMany(
          { userId, suppliers: { $elemMatch: { supplierId: null, name: previousCompany } } },
          { $set: { 'suppliers.$[link].name': supplier.company } },
          { session, arrayFilters: [{ 'link.supplierId': null, 'link.name': previousCompany }] }
        );
        await Product.updateMany({ userId, supplierName: previousCompany }, { $set: { supplierName: supplier.company } }, { session });
      }
      await logAudit({
        req,
        session,
        entity: 'Supplier',
        action: 'Update',
        details: { supplier: updatedSupplier, previousCompany }
      });
    });
    logSuspicious(req, 'sensitive_action', 'supplier_update', {
      entityId: updatedSupplier._id?.toString?.() || null,
      company: updatedSupplier.company
    });

    res.json({
      success: true,
      message: 'Supplier updated successfully',
      supplier: updatedSupplier
    });
  } catch (error) {
    if (/Transaction numbers are only allowed|replica set/i.test(error?.message || '')) {
      return res.status(503).json({ message: 'Safe transaction processing is unavailable. The supplier was not changed. Try again later.' });
    }
    next(error);
  } finally {
    if (session) await session.endSession();
  }
};

// Update supplier status
const updateSupplierStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }

    const supplier = await Supplier.findOne({
      _id: id,
      userId: req.user.effectiveUserId,
      archived: { $ne: true }
    });

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    if (status) {
      supplier.status = status === 'Inactive' ? 'Inactive' : 'Active';
    } else {
      supplier.status = supplier.status === 'Active' ? 'Inactive' : 'Active';
    }

    const updatedSupplier = await supplier.save();
    await safeAuditLog({
      req,
      entity: 'Supplier',
      action: 'StatusUpdate',
      details: { supplier: updatedSupplier }
    });
    logSuspicious(req, 'sensitive_action', 'supplier_status_update', {
      entityId: updatedSupplier._id?.toString?.() || null,
      company: updatedSupplier.company,
      status: updatedSupplier.status
    });

    res.json({
      success: true,
      message: 'Supplier status updated successfully',
      supplier: updatedSupplier
    });
  } catch (error) {
    next(error);
  }
};

// Archive supplier
const archiveSupplier = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }

    const supplier = await Supplier.findOneAndUpdate(
      {
        _id: id,
        userId: req.user.effectiveUserId,
        archived: { $ne: true }
      },
      {
        archived: true,
        archivedAt: new Date(),
        archivedBy: req.user?.fullName || req.user?.email || req.user?.id || 'Unknown user'
      },
      { new: true }
    );

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    await safeAuditLog({
      req,
      entity: 'Supplier',
      action: 'Archive',
      details: { supplier }
    });
    logSuspicious(req, 'sensitive_action', 'supplier_archive', {
      entityId: supplier._id?.toString?.() || null,
      company: supplier.company
    });

    res.json({
      success: true,
      message: 'Supplier archived successfully',
      supplier
    });
  } catch (error) {
    next(error);
  }
};

// Restore archived supplier
const restoreSupplier = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }

    const supplier = await Supplier.findOneAndUpdate(
      {
        _id: id,
        userId: req.user.effectiveUserId,
        archived: true,
        archiveDeletedAt: null
      },
      {
        archived: false,
        archivedAt: null,
        archivedBy: ''
      },
      { new: true }
    );

    if (!supplier) {
      return res.status(404).json({ message: 'Archived supplier not found' });
    }

    await safeAuditLog({
      req,
      entity: 'Supplier',
      action: 'Restore',
      details: { supplier }
    });
    logSuspicious(req, 'sensitive_action', 'supplier_restore', {
      entityId: supplier._id?.toString?.() || null,
      company: supplier.company
    });

    res.json({
      success: true,
      message: 'Supplier restored successfully',
      supplier
    });
  } catch (error) {
    next(error);
  }
};


module.exports = {
  getAllSuppliers,
  getArchivedSuppliers,
  getSupplier,
  createSupplier,
  updateSupplier,
  updateSupplierStatus,
  archiveSupplier,
  restoreSupplier,
};
