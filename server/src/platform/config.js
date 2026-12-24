import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const originSchema = z.url({ protocol: /^https?$/ }).refine((value) => {
  return URL.canParse(value) && new URL(value).origin === value;
}, 'must be an origin such as https://example.com, with no path or trailing slash');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  // How many proxies in front of the API add to X-Forwarded-For. Too high lets visitors
  // fake their address, too low makes them share one rate limit.
  TRUSTED_PROXIES: z.coerce.number().int().min(0).max(10).default(0),
  MONGODB_URI: z
    .string({ error: 'is required' })
    .regex(/^mongodb(\+srv)?:\/\//, {
      error: 'must start with mongodb:// or mongodb+srv://',
      abort: true,
    })
    .regex(/^[^<>]*$/, {
      error: 'still has a <placeholder>, replace it with your real value',
      abort: true,
    })
    // Without a name, MongoDB silently uses a database called "test".
    .regex(/^[^:]+:\/\/[^/]+\/[^/?]+/, 'must include a database name, such as /droply'),
  CLIENT_ORIGIN: z
    .string({ error: 'is required' })
    .transform((value) => value.split(',').map((origin) => origin.trim()))
    .pipe(z.array(originSchema)),
});

export class ConfigError extends Error {}

/** Load server/.env if present. Variables already set in the environment win. */
export function loadEnvFile() {
  try {
    process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export function readConfig(env = process.env) {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `  ${issue.path[0]}: ${issue.message}`);
    throw new ConfigError(
      `Invalid environment settings:\n${lines.join('\n')}\nSee server/.env.example.`,
    );
  }
  const { NODE_ENV, PORT, TRUSTED_PROXIES, MONGODB_URI, CLIENT_ORIGIN } = result.data;
  return Object.freeze({
    isProduction: NODE_ENV === 'production',
    port: PORT,
    trustedProxies: TRUSTED_PROXIES,
    mongoUri: MONGODB_URI,
    clientOrigins: CLIENT_ORIGIN,
  });
}
