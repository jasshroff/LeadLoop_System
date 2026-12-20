export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const validationError = (fields, message = 'Please check the highlighted fields.') =>
  new ApiError(400, 'VALIDATION_ERROR', message, fields);

export const unauthorized = (message = 'Please sign in to continue.') =>
  new ApiError(401, 'UNAUTHORIZED', message);

export const notFound = () => new ApiError(404, 'NOT_FOUND', 'That could not be found.');

/** Used for missing, malformed and foreign-owned IDs alike, so none can be told apart. */
export const leadNotFound = () => new ApiError(404, 'NOT_FOUND', 'That lead could not be found.');

export const databaseUnavailable = () =>
  new ApiError(503, 'SERVICE_UNAVAILABLE', 'LeadLoop is temporarily unavailable. Please try again shortly.');
