import { ApiError, databaseUnavailable, validationError } from '../utils/errors.js';

const DB_DOWN = /^Mongo(ose)?(ServerSelection|Network|NetworkTimeout|NotConnected|TopologyClosed|PoolCleared)\w*Error$/;

function toApiError(err) {
  if (err instanceof ApiError) return err;
  if (err.type === 'entity.parse.failed') {
    return new ApiError(400, 'INVALID_JSON', 'The request was not valid JSON.');
  }
  if (err.type === 'entity.too.large') {
    return new ApiError(413, 'PAYLOAD_TOO_LARGE', 'That request is too large.');
  }
  if (err.code === 11000 && err.keyPattern?.email) {
    const message = 'An account with this email already exists.';
    return new ApiError(409, 'EMAIL_TAKEN', message, { email: message });
  }
  if (DB_DOWN.test(err.name)) return databaseUnavailable();
  if (err.name === 'ValidationError' && err.errors) {
    // Schemas in validation/ should catch everything first; this is the safety net.
    return validationError(
      Object.fromEntries(Object.keys(err.errors).map((key) => [key, 'This value is not valid.'])),
    );
  }
  // Other 4xx errors raised by Express itself, such as a malformed URL.
  if (err.status >= 400 && err.status < 500) {
    return new ApiError(err.status, 'BAD_REQUEST', 'The request could not be understood.');
  }
  return null;
}

export const notFoundHandler = () => {
  throw new ApiError(404, 'NOT_FOUND', 'That address does not exist.');
};

// Express identifies error handlers by their four parameters.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  let apiError = toApiError(err);
  if (!apiError) {
    console.error(`Unexpected error in ${req.method} ${req.baseUrl}${req.path}`, err);
    apiError = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
  }
  const { status, code, message, fields } = apiError;
  res.status(status).json({ error: { code, message, ...(fields && { fields }) } });
}
