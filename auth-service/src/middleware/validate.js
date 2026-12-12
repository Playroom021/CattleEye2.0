const AppError = require('../utils/AppError');

// validate(schema) -> parses req.body with zod. Unknown fields are rejected (schemas are .strict()),
// and the cleaned/typed result replaces req.body.
module.exports = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new AppError(400, 'Validation failed', 'VALIDATION_ERROR', details));
  }
  req.body = result.data;
  next();
};
