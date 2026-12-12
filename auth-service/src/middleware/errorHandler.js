const AppError = require('../utils/AppError');

exports.notFound = (_req, _res, next) => next(AppError.notFound('Route not found', 'ROUTE_NOT_FOUND'));

// Single place where every error becomes a JSON response.
// Unknown (programming) errors are logged but NEVER leaked to the client.
exports.errorHandler = (err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') err = AppError.badRequest('Malformed JSON body', 'MALFORMED_JSON');
  else if (err.code === 11000) err = AppError.conflict('Resource already exists', 'DUPLICATE');
  else if (err.expose && err.status < 500) err = new AppError(err.status, err.message, 'BAD_REQUEST'); // body-parser errors

  const status = err.isOperational ? err.status : 500;
  if (status >= 500) console.error(err);

  res.status(status).json({
    status: 'error',
    code: err.isOperational ? err.code : 'INTERNAL_ERROR',
    message: err.isOperational ? err.message : 'Something went wrong',
    ...(err.details && { details: err.details }),
  });
};
