import { ERROR_CODES, LIMITS, suggestionsSchema } from '@droply/shared';
import { takeDailyAiRequest } from '../../../platform/daily-stats.js';
import { AppError } from '../../../platform/errors.js';

const NOTE_LENGTH = 200;

/** One line of plain text, at most `length` characters. */
function clean(text, length) {
  const line = text.replace(/[\p{Cc}\p{Bidi_Control}\s]+/gu, ' ').trim();
  return [...line].slice(0, length).join('').trim();
}

/** Gemini's answer may have been steered by a file, so keep only what fits our limits. */
function tidy(answer, fileCount) {
  const { title, summary, tags, names, findings } = suggestionsSchema.parse(answer);
  const isKnown = ({ index }) => index < fileCount;
  const tidyTags = tags.map((tag) => clean(tag.replace(/[#,]/g, ' '), LIMITS.aiTagLength));
  return {
    title: clean(title, LIMITS.aiTitleLength),
    summary: clean(summary, LIMITS.aiSummaryLength),
    tags: [...new Set(tidyTags)].filter(Boolean).slice(0, LIMITS.aiMaxTags),
    names: names
      .filter(isKnown)
      .map(({ index, name }) => ({ index, name: clean(name, LIMITS.aiNameLength) })),
    findings: findings
      .filter(isKnown)
      .slice(0, 20)
      .map(({ index, kind, note }) => ({ index, kind, note: clean(note, NOTE_LENGTH) })),
  };
}

/** `files` is [{ name, type, data }]. They exist only in memory, for as long as this runs. */
export async function analyzeFiles(files, { gemini, dailyLimit, signal }) {
  if (!(await takeDailyAiRequest(dailyLimit))) {
    throw new AppError(
      429,
      ERROR_CODES.aiLimitReached,
      'AI has reached its limit for today. Try again tomorrow.',
    );
  }
  try {
    return tidy(await gemini.describe(files, signal), files.length);
  } catch (error) {
    // Only the kind of error is logged, as its message could quote a file.
    if (!signal.aborted) {
      console.error(`Gemini request failed: ${error.name} ${error.status ?? ''}`.trim());
    }
    throw new AppError(502, ERROR_CODES.aiFailed, 'The AI could not describe these files.');
  }
}
