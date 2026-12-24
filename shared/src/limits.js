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
});
