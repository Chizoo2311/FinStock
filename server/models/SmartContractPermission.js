const mongoose = require('mongoose');

/**
 * Smart Contract Permissions Schema
 * Controls what functions can be called by specific roles
 */

const smartContractPermissionSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  contractAddress: {
    type: String,
    required: true,
    lowercase: true,
    match: /^0x[a-fA-F0-9]{40}$/
  },
  
  contractName: {
    type: String,
    required: true
  },
  
  // Function-level permissions
  functions: [{
    functionName: {
      type: String,
      required: true
    },
    
    // Which roles can call this function
    allowedRoles: {
      type: [String],
      enum: ['admin', 'owner', 'employee', 'readonly'],
      required: true
    },
    
    // Rate limiting for this function
    rateLimit: {
      maxCalls: Number,
      windowMs: Number // milliseconds
    },
    
    // Audit trail
    enabled: {
      type: Boolean,
      default: true
    },
    
    description: String
  }],
  
  // Contract-level settings
  isActive: {
    type: Boolean,
    default: true
  },
  
  requiresApproval: {
    type: Boolean,
    default: false
  },
  
  approvalThreshold: {
    type: Number,
    min: 1,
    max: 10
  },
  
  // Immutable functions (cannot be called at all)
  immutableFunctions: [String],
  
  // Transaction limits
  dailyTransactionLimit: Number,
  transactionValueLimit: Number,
  
  // Audit
  createdAt: {
    type: Date,
    default: () => new Date()
  },
  
  updatedAt: {
    type: Date,
    default: () => new Date()
  },
  
  updatedBy: mongoose.Schema.Types.ObjectId,
  
  lastValidated: Date
});

smartContractPermissionSchema.methods.canCallFunction = function(functionName, userRole) {
  if (!this.isActive) {
    return { allowed: false, reason: 'Contract is disabled' };
  }

  if ((this.immutableFunctions || []).includes(functionName)) {
    return { allowed: false, reason: 'Function is immutable' };
  }

  const func = this.functions.find(f => f.functionName === functionName);
  
  if (!func) {
    return { allowed: false, reason: 'Function not found in permissions' };
  }

  if (!func.enabled) {
    return { allowed: false, reason: 'Function is disabled' };
  }

  if (!func.allowedRoles.includes(userRole)) {
    return { allowed: false, reason: `Role '${userRole}' not allowed for this function` };
  }

  return { allowed: true };
};

smartContractPermissionSchema.methods.getFunctionPermissions = function(functionName) {
  return this.functions.find(f => f.functionName === functionName);
};

smartContractPermissionSchema.methods.setFunctionPermission = function(functionName, allowedRoles, description = '') {
  let func = this.functions.find(f => f.functionName === functionName);
  
  if (!func) {
    this.functions.push({
      functionName,
      allowedRoles,
      description,
      enabled: true
    });
  } else {
    func.allowedRoles = allowedRoles;
    func.description = description;
  }
  
  this.updatedAt = new Date();
  return this;
};

smartContractPermissionSchema.methods.disableFunction = function(functionName) {
  const func = this.functions.find(f => f.functionName === functionName);
  if (func) {
    func.enabled = false;
    this.updatedAt = new Date();
  }
  return this;
};

smartContractPermissionSchema.methods.makeImmutable = function(functionName) {
  if (!this.immutableFunctions.includes(functionName)) {
    this.immutableFunctions.push(functionName);
    this.updatedAt = new Date();
  }
  return this;
};

module.exports = mongoose.model('SmartContractPermission', smartContractPermissionSchema);
