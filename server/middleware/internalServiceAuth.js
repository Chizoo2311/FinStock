/**
 * Internal Service Token Middleware
 * Validates tokens for communication between internal services
 */

const validateInternalServiceToken = (req, res, next) => {
  const token = req.headers['authorization']?.replace('Bearer ', '') || 
                req.headers['x-internal-token'];
  
  if (!token) {
    return res.status(401).json({ 
      message: 'Internal service token required' 
    });
  }

  const expectedToken = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expectedToken) {
    console.error('INTERNAL_SERVICE_TOKEN not configured');
    return res.status(500).json({ 
      message: 'Service configuration error' 
    });
  }

  // Constant-time comparison to prevent timing attacks
  const tokenBuffer = Buffer.from(token);
  const expectedBuffer = Buffer.from(expectedToken);
  
  if (tokenBuffer.length !== expectedBuffer.length) {
    return res.status(403).json({ 
      message: 'Invalid internal service token' 
    });
  }

  const crypto = require('crypto');
  if (!crypto.timingSafeEqual(tokenBuffer, expectedBuffer)) {
    console.warn('Invalid internal service token attempt', {
      ip: req.ip,
      path: req.originalUrl,
      method: req.method
    });
    return res.status(403).json({ 
      message: 'Invalid internal service token' 
    });
  }

  // Token is valid
  req.internalService = {
    authenticated: true,
    timestamp: Date.now()
  };
  
  next();
};

module.exports = {
  validateInternalServiceToken
};
