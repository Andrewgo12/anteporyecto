import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { pool } from '@/lib/db'
import { isAppRole } from '@/lib/auth/roles'

async function getCurrentUser() {
  if (!process.env.DATABASE_URL) {
    return {
      response: Response.json(
        { error: 'Configura DATABASE_URL para consultar PostgreSQL.' },
        { status: 503 },
      ),
    }
  }

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return { response: Response.json({ error: 'No autorizado' }, { status: 401 }) }
  }
  if (!isAppRole(session.user.role)) {
    return { response: Response.json({ error: 'Rol no válido' }, { status: 403 }) }
  }
  return { userId: session.user.id }
}

export async function GET() {
  const authResult = await getCurrentUser()
  if ('response' in authResult) return authResult.response

  const result = await pool.query<{
    id: string
    tipo: string
    titulo: string
    cuerpo: string
    leida: boolean
    creado_en: Date
  }>(
    `SELECT id::text, tipo, titulo, cuerpo, leida, creado_en
     FROM public.notificacion
     WHERE usuario_id = $1
     ORDER BY creado_en DESC
     LIMIT 100`,
    [authResult.userId],
  )

  return Response.json(
    { notifications: result.rows },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}

export async function PATCH(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  try {
    if (!origin || !host || new URL(origin).host !== host) {
      return Response.json({ error: 'Origen no permitido' }, { status: 403 })
    }
  } catch {
    return Response.json({ error: 'Origen no permitido' }, { status: 403 })
  }

  const authResult = await getCurrentUser()
  if ('response' in authResult) return authResult.response

  const result = await pool.query(
    `UPDATE public.notificacion
     SET leida = true
     WHERE usuario_id = $1 AND leida = false`,
    [authResult.userId],
  )

  return Response.json(
    { updated: result.rowCount ?? 0 },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
