import { LIMITS } from '@droply/shared';
import { splitExtension, splitPath } from '@/features/transfer/paths';

const TEXT_EXTENSIONS = new Set(
  (
    'txt md markdown rst log csv tsv json jsonl xml yaml yml toml ini cfg conf properties ' +
    'html htm css scss js jsx mjs cjs ts tsx vue svelte py rb php java kt swift go rs c h cpp hpp ' +
    'cs sh bash zsh ps1 bat sql graphql tf pem key crt srt vtt tex'
  ).split(' '),
);
const BINARY_TYPES = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const extensionOf = (name) => splitExtension(name).extension.slice(1).toLowerCase();

export function isTextFile({ path }) {
  const { name } = splitPath(path);
  return name.startsWith('.env') || TEXT_EXTENSIONS.has(extensionOf(name));
}

/** The type to give Gemini, or null if it cannot read this file. */
function aiTypeOf({ path, file }) {
  if (file.size === 0 || file.size > LIMITS.aiMaxBytes) return null;
  if (isTextFile({ path })) return 'text/plain';
  return BINARY_TYPES[extensionOf(path)] ?? null;
}

/** The files Gemini can read, as [{ id, path, name, file, type }]. */
export function readableByAi(files) {
  return files
    .map(({ id, path, file }) => ({
      id,
      path,
      name: splitPath(path).name,
      file,
      type: aiTypeOf({ path, file }),
    }))
    .filter(({ type }) => type);
}

export function fitsInOneRequest(files) {
  const total = files.reduce((sum, { file }) => sum + file.size, 0);
  return files.length <= LIMITS.aiMaxFiles && total <= LIMITS.aiMaxBytes;
}
