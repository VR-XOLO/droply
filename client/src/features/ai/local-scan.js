import { isTextFile } from '@/features/ai/file-kinds';
import { splitPath } from '@/features/transfer/paths';

const READ_BYTES = 512 * 1024;

const SECRET_FILE =
  /^(\.env(?!\.(example|sample|template))|id_(rsa|dsa|ecdsa|ed25519)$)|\.(p12|pfx|kdbx|jks|keystore)$/i;

function passesLuhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return sum % 10 === 0;
}

// Every repeat has an upper limit, so a strange file cannot make a pattern slow.
const RULES = [
  { label: 'a private key', patterns: [/-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----/] },
  {
    label: 'an access key',
    patterns: [
      /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
      /\bAIza[\w-]{35}/,
      /\bgh[pousr]_\w{36}/,
      /\bxox[abprs]-[\w-]{10}/,
      /\b[sr]k_live_\w{16}/,
      /\bsk-[\w-]{20}/,
    ],
  },
  {
    label: 'a password',
    patterns: [
      // DB_PASSWORD=value
      /^(?:export )?[A-Z0-9_]{0,60}(?:PASSWORD|SECRET|TOKEN|API_?KEY)[A-Z0-9_]{0,60} ?= ?["']?[^\s"'<$]{4}/m,
      // password: "value"
      /(?:password|passwd|secret|api_?key|token)["']? {0,3}[:=] {0,3}(["'])[^"'\s<]{6,200}\1/i,
      // Password: value1, as in a note
      /\bpass(?:word|code) {0,3}(?:is|[:=]) {0,3}(?=\S{0,60}\d)[^\s"'<]{4}/i,
      // protocol://name:value@host
      /\b[a-z][a-z0-9+]{1,20}:\/\/[^\s:/@]{1,100}:[^\s@/<]{1,200}@/i,
    ],
  },
  {
    label: 'a card number',
    patterns: [/(?<!\d)[3-6](?:[ -]?\d){12,18}(?![ -]?\d)/g],
    confirm: (match) => passesLuhn(match.replace(/\D/g, '')),
  },
  {
    label: 'an ID number',
    patterns: [
      /(?<![\d-])(?!000|666|9)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\d-])/, // US Social Security
      /\b[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]\b/, // Indian PAN
      /(?<!\d[ -]?)[2-9]\d{3}([ -])\d{4}\1\d{4}(?![ -]?\d)/, // Indian Aadhaar
    ],
  },
];

function matches({ patterns, confirm }, text) {
  if (!confirm) return patterns.some((pattern) => pattern.test(text));
  return patterns.some((pattern) => [...text.matchAll(pattern)].some(([match]) => confirm(match)));
}

/**
 * Look for things people rarely mean to share. Runs only in this browser and reads the start
 * of text files, so it can miss things. Returns labels such as "a password".
 */
export async function scanFile({ path, file }) {
  if (SECRET_FILE.test(splitPath(path).name)) return ['stored passwords or keys'];
  const labels = [];
  if (isTextFile({ path })) {
    const text = await file.slice(0, READ_BYTES).text();
    for (const rule of RULES) if (matches(rule, text)) labels.push(rule.label);
  }
  return labels;
}
