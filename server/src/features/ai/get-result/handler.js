import { ERROR_CODES } from '@droply/shared';
import { AppError } from '../../../platform/errors.js';
import { findOpenShare, Share } from '../../shares/share.model.js';

export async function getResult(shareId) {
  await findOpenShare(shareId);
  const share = await Share.findOne({ shareId }).select('aiResult').lean();
  if (!share?.aiResult) {
    throw new AppError(404, ERROR_CODES.notFound, 'This share has no description.');
  }
  return { data: share.aiResult };
}
