const { randomInt } = require('crypto');
const PurchaseOrder = require('../models/PurchaseOrder');

const generatePoNumber = async () => {
  const prefix = `PO-${new Date().getFullYear()}-`;
  // Include archived orders and all owners because poNumber is globally unique.
  const used = new Set(await PurchaseOrder.distinct('poNumber', {
    poNumber: { $regex: `^${prefix}[0-9]{4}$` }
  }));
  const start = randomInt(9000);
  for (let offset = 0; offset < 9000; offset += 1) {
    const candidate = `${prefix}${1000 + ((start + offset) % 9000)}`;
    if (!used.has(candidate)) return candidate;
  }
  const error = new Error('All four-digit purchase order numbers for this year have been used. No purchase order was created. Contact your administrator.');
  error.statusCode = 409;
  throw error;
};

module.exports = { generatePoNumber };
