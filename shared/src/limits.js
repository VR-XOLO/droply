const MB = 1024 * 1024;

export const LIMITS = Object.freeze({
  maxReceivers: 5,
  maxFiles: 2000,
  shareTtlMs: 24 * 60 * 60 * 1000,
  hostGraceMs: 30 * 1000,
  connectTimeoutMs: 20 * 1000,
  memoryWarningBytes: 500 * MB,
  // Whole encrypted frame, including header and auth tag.
  maxFrameBytes: 64 * 1024,
  maxSdpLength: 64 * 1024,
  maxCandidateLength: 2048,

  aiMaxFiles: 5,
  // All files of one request together. Google caps a whole request at 20 MB once encoded.
  aiMaxBytes: 10 * MB,
  aiTitleLength: 80,
  aiSummaryLength: 800,
  aiNameLength: 120,
  aiMaxTags: 6,
  aiTagLength: 30,
  // The encrypted and encoded description.
  aiMaxResultLength: 12_000,
});
