/*
 * Logs must never hold IP addresses, tokens or share ids. Log route patterns rather than
 * real URLs, and never whole error objects, which can carry the data that caused them.
 */

export function logError(message, error) {
  console.error(`${message}:`, error?.stack ?? String(error));
}

/** One line per request, such as "GET /shares/:shareId 200 12ms". */
export function requestLog(req, res, next) {
  const start = performance.now();
  res.on('finish', () => {
    const route = req.route?.path ?? '(no route)';
    if (route === '/health') return;
    const ms = Math.round(performance.now() - start);
    console.info(`${req.method} ${route} ${res.statusCode} ${ms}ms`);
  });
  next();
}
