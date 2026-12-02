import { createHash } from 'node:crypto'
import { betterAuth } from 'better-auth'
import { pool } from '@/lib/db'

const secret = process.env.BETTER_AUTH_SECRET
if (!secret || secret.length < 32) {
  throw new Error('BETTER_AUTH_SECRET must contain at least 32 characters.')
}

const baseURL =
  process.env.BETTER_AUTH_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.V0_RUNTIME_URL ??
        (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : undefined))

if (!baseURL) {
  throw new Error('BETTER_AUTH_URL must be set outside local development.')
}

const developmentOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  process.env.V0_RUNTIME_URL,
  process.env.V0_DEV_APP_URL,
  process.env.V0_BUILD_URL,
  process.env.V0_SANDBOX_URL,
].filter((origin): origin is string => Boolean(origin))

const productionOrigins = [
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined,
].filter((origin): origin is string => Boolean(origin))

export const auth = betterAuth({
  database: pool,
  baseURL,
  secret,
  databaseHooks: {
    session: {
      create: {
        after: async (session) => {
          const tokenHash = createHash('sha256').update(session.token).digest('hex')
          await pool.query(
            `INSERT INTO public.sesion_autenticacion
               (usuario_id, hash_token_renovacion, expira_en, ultimo_uso_en)
             VALUES ($1, $2, $3, now())
             ON CONFLICT (hash_token_renovacion)
             DO UPDATE SET ultimo_uso_en = now()`,
            [session.userId, tokenHash, session.expiresAt],
          )
        },
      },
      update: {
        after: async (session) => {
          const tokenHash = createHash('sha256').update(session.token).digest('hex')
          await pool.query(
            `UPDATE public.sesion_autenticacion
             SET expira_en = $2, ultimo_uso_en = now()
             WHERE hash_token_renovacion = $1 AND revocado_en IS NULL`,
            [tokenHash, session.expiresAt],
          )
        },
      },
      delete: {
        after: async (session) => {
          const tokenHash = createHash('sha256').update(session.token).digest('hex')
          await pool.query(
            `UPDATE public.sesion_autenticacion
             SET revocado_en = coalesce(revocado_en, now()), ultimo_uso_en = now()
             WHERE hash_token_renovacion = $1`,
            [tokenHash],
          )
        },
      },
    },
  },
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: true,
        defaultValue: 'estudiante',
        input: false,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  trustedOrigins: [
    ...(process.env.NODE_ENV === 'development' ? developmentOrigins : []),
    ...(process.env.NODE_ENV === 'production' ? productionOrigins : []),
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  ...(process.env.NODE_ENV === 'development'
    ? {
        advanced: {
          defaultCookieAttributes: {
            sameSite: 'none' as const,
            secure: true,
          },
        },
      }
    : {}),
})
