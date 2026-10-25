const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  // Business Information
  businessName: {
    type: String,
    trim: true
  },
  businessType: {
    type: String,
    trim: true
  },
  businessAddress: {
    type: String,
    trim: true
  },
  contactNumber: {
    type: String,
    trim: true
  },
  businessEmail: {
    type: String,
    unique: true,
    lowercase: true,
    trim: true
  },

  // Business Owner Information
  fullName: {
    type: String,
    trim: true
  },
  ownerContactNumber: {
    type: String,
    trim: true
  },
  ownerEmailAddress: {
    type: String,
    unique: true,
    lowercase: true,
    trim: true
  },

  // Account Information
  password: {
    type: String,
    required: true,
    minlength: 6,
    select: false
  },
  passwordHistory: {
    type: [{
      hash: { type: String, required: true },
      changedAt: { type: Date, default: Date.now }
    }],
    default: [],
    select: false
  },
  sessionVersion: { type: Number, default: 0 },
  loginSessionVersion: { type: Number, default: 0 },
  role: {
    type: String,
    enum: ['owner', 'admin', 'employee', 'staff'],
    default: 'admin'
  },

  customRoleName: {
    type: String,
    trim: true,
    default: ''
  },

  accountType: {
    type: String,
    enum: ['owner', 'staff'],
    default: 'owner'
  },

  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  permissions: {
    type: Object,
    default: {}
  },

  // Additional fields
  isActive: {
    type: Boolean,
    default: true
  },
  archiveDeletedAt: { type: Date, default: null },
  archived: {
    type: Boolean,
    default: false
  },
  archivedAt: {
    type: Date,
    default: null
  },
  archivedBy: {
    type: String,
    trim: true,
    default: ''
  },
  emailVerified: {
    type: Boolean,
    default: false
  },
  emailVerifiedAt: {
    type: Date,
    default: null
  },
  // Set by Add User: the emailed temporary password only lets the person choose their own password, until it expires.
  mustChangePassword: { type: Boolean, default: false },
  temporaryPasswordExpiresAt: { type: Date, default: null },
  createdAt: {
    type: Date,
    default: Date.now
  },
  lastLogin: {
    type: Date
  },
  lastActive: {
    type: Date
  }
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();

  try {
    if (Buffer.byteLength(this.password, 'utf8') > 72) {
      throw new Error('Password must be at most 72 UTF-8 bytes');
    }
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
