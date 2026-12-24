/*
 * Checks a deployed Droply from the outside. It changes nothing.
 *   npm run check:deploy -- https://your-api.onrender.com https://your-site.vercel.app
 */
import { createHash } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { io } from 'socket.io-client';

const [api, site] = process.argv.slice(2).map((url) => URL.parse(url)?.origin);
if (!api || !site) {
  console.error('Usage: npm run check:deploy -- <API address> <site address>');
  process.exit(1);
}

// Reserved for documentation, so it can never be a real visitor.
const FAKE_IP = '203.0.113.7';
let failed = 0;

function report(name, passed, advice = '') {
  if (!passed) failed += 1;
  console.log(
    `${passed ? 'ok  ' : 'FAIL'}  ${name}${passed || !advice ? '' : `\n      ${advice}`}`,
  );
}

/** Always over IPv4, so that every service sees the same kind of address. */
function get(url, headers = {}) {
  const client = url.startsWith('https:') ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.get(url, { headers, family: 4, timeout: 100_000 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => (body += chunk));
      response.on('end', () =>
        resolve({ status: response.statusCode, headers: response.headers, body }),
      );
    });
    request.on('timeout', () => request.destroy(new Error('No answer in time')));
    request.on('error', reject);
  });
}

// The API labels each visitor's rate limit with a short hash of the address it saw.
const hashIp = (ip) =>
  Buffer.from(createHash('sha256').update(ip).digest('hex').slice(0, 12)).toString('base64');

/** Some networks switch between several public addresses, so ask a few times at once. */
async function findMyAddresses() {
  const traces = await Promise.all(
    Array.from({ length: 12 }, () => get('https://www.cloudflare.com/cdn-cgi/trace')),
  );
  return new Set(traces.map(({ body }) => /^ip=(.+)$/m.exec(body)?.[1]));
}

async function checkProxies() {
  const myAddresses = await findMyAddresses();
  const { headers } = await get(`${api}/api/stats`, { 'X-Forwarded-For': FAKE_IP });
  const seen = /pk=:([^:]+):/.exec(headers['ratelimit-policy'])?.[1];
  let advice = 'The API sees a proxy instead of you. Raise TRUSTED_PROXIES by 1 and try again.';
  if (seen === hashIp(FAKE_IP)) {
    advice = 'The API believed a made-up address. Lower TRUSTED_PROXIES by 1 and try again.';
  }
  report(
    'Rate limits use the real visitor address',
    [...myAddresses].map(hashIp).includes(seen),
    advice,
  );
}

function connectSocket(origin) {
  const socket = io(api, {
    transports: ['websocket'],
    extraHeaders: { Origin: origin },
    reconnection: false,
    timeout: 15_000,
  });
  return new Promise((resolve) => {
    socket.on('connect', () => resolve(true));
    socket.on('connect_error', () => resolve(false));
  }).finally(() => socket.close());
}

async function run() {
  console.log('Waking the API. This can take a minute.');
  const health = await get(`${api}/api/health`, { Origin: site });
  report('API is up and connected to the database', health.status === 200, health.body);
  report(
    'API accepts requests from the site',
    health.headers['access-control-allow-origin'] === site,
    `Set CLIENT_ORIGIN on Render to ${site}`,
  );
  report('API sends security headers', health.headers['x-content-type-options'] === 'nosniff');
  report('Live connections work from the site', await connectSocket(site));
  report(
    'Live connections are refused from elsewhere',
    !(await connectSocket('https://x.invalid')),
  );
  await checkProxies();

  const page = await get(`${site}/s/example`);
  report(
    'Share links open the site',
    page.status === 200 && page.body.includes('id="root"'),
    'If the site asks for a login, turn off Deployment Protection for production on Vercel.',
  );
  report('Site cannot be shown inside another site', page.headers['x-frame-options'] === 'DENY');
  report(
    'Site is built for this API',
    page.body.includes(`connect-src ${api} `),
    `Set VITE_API_URL on Vercel to ${api}, then deploy again.`,
  );
}

run()
  .catch((error) => report(`Could not finish: ${error.message}`, false))
  .finally(() => {
    console.log(failed ? `\n${failed} to fix` : '\nEverything looks right');
    process.exit(failed ? 1 : 0);
  });
