const { validationResult } = require('express-validator');

const formatExpressValidatorErrors = (errors) =>
  errors.array().map((err) => ({
    field: err.path || err.param,
    message: err.msg
  }));

const validateExpress = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: 'Validation error',
      errors: formatExpressValidatorErrors(errors)
    });
  }
  return next();
};

const zodValidator = (schema, source) => (req, res, next) => {
  const data = req[source];
  const result = schema.safeParse(data);
  if (!result.success) {
    return res.status(400).json({
      message: 'Validation error',
      errors: result.error.flatten()
    });
  }
  req[source] = result.data;
  return next();
};

const validateBody = (schema) => zodValidator(schema, 'body');
const validateQuery = (schema) => zodValidator(schema, 'query');
const validateParams = (schema) => zodValidator(schema, 'params');

module.exports = {
  validateExpress,
  validateBody,
  validateQuery,
  validateParams
};
