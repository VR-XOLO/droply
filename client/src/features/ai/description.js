import { LIMITS } from '@droply/shared';
import { z } from 'zod';
import { openText, sealText } from '@/features/transfer/crypto';
import { cleanPaths, splitPath } from '@/features/transfer/paths';

/** What the sender approved and receivers see. `names` replaces some file names. */
const descriptionSchema = z.object({
  title: z.string().max(LIMITS.aiTitleLength),
  summary: z.string().max(LIMITS.aiSummaryLength),
  tags: z.array(z.string().min(1).max(LIMITS.aiTagLength)).max(LIMITS.aiMaxTags),
  names: z
    .array(
      z.object({
        fileId: z.int().nonnegative(),
        // Room for the original extension. A name is never a path.
        name: z
          .string()
          .min(1)
          .max(255)
          .regex(/^[^/]+$/),
      }),
    )
    .max(LIMITS.aiMaxFiles),
});

export const EMPTY_DESCRIPTION = Object.freeze({ title: '', summary: '', tags: [], names: [] });

export function isEmptyDescription({ title, summary, tags, names }) {
  return !title && !summary && tags.length === 0 && names.length === 0;
}

export function sealDescription(linkKey, description) {
  return sealText(linkKey, JSON.stringify(descriptionSchema.parse(description)));
}

export async function openDescription(linkKey, data) {
  return descriptionSchema.parse(JSON.parse(await openText(linkKey, data)));
}

/** Give files the names the sender approved. They stay in their folders and safe to save. */
export function applyNames(files, description) {
  const names = new Map(description?.names.map(({ fileId, name }) => [fileId, name]));
  if (names.size === 0) return files;
  return cleanPaths(
    files.map((file) =>
      names.has(file.id)
        ? { ...file, path: splitPath(file.path).folder + names.get(file.id) }
        : file,
    ),
  );
}
