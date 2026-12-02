import { createHash } from 'node:crypto'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { isAppRole } from '@/lib/auth/roles'
import { pool } from '@/lib/db'

export type Rol = 'estudiante' | 'docente' | 'administrativo' | 'admin'
export type Campo = Record<string, unknown>
export type Actor = {
  id: string
  role: Rol
  token: string
  expiresAt: Date
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isRecord(value: unknown): value is Campo {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function text(value: unknown, min: number, max: number) {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
    ? value.trim()
    : null
}

export function uuid(value: unknown) {
  return typeof value === 'string' && uuidPattern.test(value) ? value : null
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (!origin || !host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

export function databaseError(error: unknown) {
  if (!isRecord(error) || typeof error.code !== 'string') throw error
  const errors: Record<string, { status: number; message: string }> = {
    '23505': { status: 409, message: 'El registro ya existe.' },
    '23503': { status: 400, message: 'La referencia seleccionada no existe o no está disponible.' },
    '23502': { status: 400, message: 'Completa todos los campos obligatorios.' },
    '23514': { status: 400, message: 'Los datos no cumplen las reglas académicas de PostgreSQL.' },
    '22P02': { status: 400, message: 'Uno de los datos tiene un formato no válido.' },
    '22007': { status: 400, message: 'La fecha tiene un formato no válido.' },
    '22008': { status: 400, message: 'La fecha está fuera del rango permitido.' },
    '42501': { status: 403, message: 'No tienes permiso para realizar esta acción.' },
    'P0002': { status: 404, message: 'No se encontró el registro solicitado.' },
    'P0001': { status: 409, message: 'La acción no está disponible para esta sesión.' },
  }
  const mapped = errors[error.code]
  if (!mapped) throw error
  return Response.json({ error: mapped.message }, { status: mapped.status })
}

export async function getActor(): Promise<{ actor: Actor } | { response: Response }> {
  if (!process.env.DATABASE_URL) {
    return { response: Response.json({ error: 'PostgreSQL no está configurado.' }, { status: 503 }) }
  }
  const authenticated = await auth.api.getSession({ headers: await headers() })
  if (!authenticated?.user) {
    return { response: Response.json({ error: 'Inicia sesión para continuar.' }, { status: 401 }) }
  }
  if (!isAppRole(authenticated.user.role)) {
    return { response: Response.json({ error: 'El rol de la cuenta no es válido.' }, { status: 403 }) }
  }
  return {
    actor: {
      id: authenticated.user.id,
      role: authenticated.user.role,
      token: authenticated.session.token,
      expiresAt: authenticated.session.expiresAt,
    },
  }
}

export async function registerDomainSession(actor: Actor) {
  const tokenHash = createHash('sha256').update(actor.token).digest('hex')
  const result = await pool.query<{ id: string; revocado_en: Date | null; expira_en: Date }>(
    `INSERT INTO public.sesion_autenticacion
       (usuario_id, hash_token_renovacion, expira_en, ultimo_uso_en)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (hash_token_renovacion)
     DO UPDATE SET ultimo_uso_en = now()
     RETURNING id::text, revocado_en, expira_en`,
    [actor.id, tokenHash, actor.expiresAt],
  )
  const session = result.rows[0]
  return !session || session.revocado_en || session.expira_en <= new Date() ? null : session.id
}

export function publicQuestion(snapshot: unknown) {
  if (!isRecord(snapshot) || !Array.isArray(snapshot.opciones)) return null
  return {
    enunciado: snapshot.enunciado,
    opciones: snapshot.opciones.flatMap((option) =>
      isRecord(option) && typeof option.id === 'string' && typeof option.texto === 'string'
        ? [{ id: option.id, texto: option.texto }]
        : [],
    ),
  }
}
