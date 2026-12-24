import { analyzeFiles, CLIENT_ERRORS, DroplyError } from '@/lib/api';

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => reject(new DroplyError(CLIENT_ERRORS.fileUnreadable));
    reader.readAsDataURL(file);
  });
}

/** Sends these files to our server, which passes them to Gemini. Only call it after consent. */
export async function suggest({ shareId, hostToken }, files, signal) {
  const body = await Promise.all(
    files.map(async ({ name, type, file }) => ({ name, type, data: await toBase64(file) })),
  );
  return analyzeFiles(shareId, hostToken, body, signal);
}
