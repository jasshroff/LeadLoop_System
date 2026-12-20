import mongoose from 'mongoose';
import { leadNotFound, notFound, validationError } from '../utils/errors.js';

export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields = {};
  let formMessage;
  for (const issue of result.error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) fields[key] ??= 'This field is not allowed.';
    } else if (issue.path.length === 0) {
      formMessage ??= issue.code === 'custom' ? issue.message : 'Send the details as a JSON object.';
    } else {
      fields[issue.path.join('.')] ??= issue.message;
    }
  }
  throw validationError(fields, formMessage);
}

/** Puts the parsed body on req.validated; controllers never read req.body directly. */
export const validateBody = (schema) => (req, _res, next) => {
  req.validated = parse(schema, req.body);
  next();
};

/** Separate from validateBody because req.query is read-only in Express 5. */
export const validateQuery = (schema) => (req, _res, next) => {
  req.validated = parse(schema, req.query);
  next();
};

/** For IDs other than leads, which have their own message. */
export function validateId(_req, _res, next, id) {
  next(mongoose.isObjectIdOrHexString(id) ? undefined : notFound());
}

export function validateLeadId(_req, _res, next, id) {
  next(mongoose.isObjectIdOrHexString(id) ? undefined : leadNotFound());
}
