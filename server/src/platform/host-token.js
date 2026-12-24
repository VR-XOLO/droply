import { ERROR_CODES, hostTokenSchema } from '@droply/shared';
import { AppError } from './errors.js';

/** Read the sender's token from the Authorization header, or throw a 401. */
export function readHostToken(req) {
  const [, token] = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '') ?? [];
  if (!hostTokenSchema.safeParse(token).success) {
    throw new AppError(401, ERROR_CODES.hostTokenInvalid, 'A valid host token is required.');
  }
  return token;
}
