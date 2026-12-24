import { ERROR_CODES } from '@droply/shared';
import { logError } from './log.js';

/** An error that is safe to show to the client. */
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Validate input against a schema, or throw a 400 listing each problem. */
export function parseOrThrow(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const details = result.error.issues.map(({ path, message }) => ({
    field: path.join('.'),
    message,
  }));
  throw new AppError(400, ERROR_CODES.validation, 'Some fields are invalid.', details);
}

export function notFoundHandler() {
  throw new AppError(404, ERROR_CODES.notFound, 'This route does not exist.');
}

function toAppError(error) {
  if (error instanceof AppError) return error;
  // Errors from Express itself, such as malformed JSON or an oversized body.
  if (error?.expose && error.status >= 400 && error.status < 500) {
    return new AppError(error.status, ERROR_CODES.badRequest, 'The request could not be read.');
  }
  return null;
}

/** Turn any error into a status and a body that is safe to send. Logs unexpected ones. */
export function describeError(error) {
  let appError = toAppError(error);
  if (!appError) {
    logError('Unhandled error', error);
    appError = new AppError(500, ERROR_CODES.internal, 'Something went wrong on our side.');
  }
  const { status, code, message, details } = appError;
  return { status, body: { code, message, ...(details && { details }) } };
}

// Express recognises error handlers by their four parameters.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const { status, body } = describeError(error);
  res.status(status).json({ error: body });
}
