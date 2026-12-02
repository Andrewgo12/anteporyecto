import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db, pool } from '@/lib/db'
import { adminModuleData } from '@/lib/db/schema'
import { canAccessAdminModule, isAppRole } from '@/lib/auth/roles'

const moduleIdPattern = /^P-(2[3-9]|3[01]|3[7-9]|4[0-9]|5[0-9]|6[0-6])$/
const maxRowsPerModule = 250
const maxColumnsPerRow = 20
const maxCellLength = 1_000

type ModuleRows = Record<string, string[][]>

async function getUser() {
  if (!process.env.DATABASE_URL) {
    return {
      response: Response.json(
        { error: 'Configura DATABASE_URL para conectar PostgreSQL.' },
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
  if (session.user.role !== 'admin' && session.user.role !== 'administrativo') {
    return { response: Response.json({ error: 'No autorizado' }, { status: 403 }) }
  }

  return {
    user: {
      id: session.user.id,
      role: session.user.role,
    },
  }
}

function isModuleRows(value: unknown): value is ModuleRows {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const entries = Object.entries(value)
  return entries.length <= 60 && entries.every(([moduleId, rows]) =>
    moduleIdPattern.test(moduleId) &&
    Array.isArray(rows) &&
    rows.length <= maxRowsPerModule &&
    rows.every((row) => Array.isArray(row) && row.length <= maxColumnsPerRow &&
      row.every((cell) => typeof cell === 'string' && cell.length <= maxCellLength)),
  )
}

export async function GET() {
  const authResult = await getUser()
  if ('response' in authResult) return authResult.response

  const [records, users, courses, auditEvents, groups] = await Promise.all([
    db
    .select({ moduleId: adminModuleData.moduleId, rows: adminModuleData.rows })
    .from(adminModuleData)
    .where(eq(adminModuleData.userId, authResult.user.id)),
    pool.query<{
      name: string
      email: string
      role: string
      estado: string
      ultimo_acceso: Date | null
    }>(
      `SELECT u.name, u.email, u.role::text, u.estado, u.ultimo_acceso
       FROM public."user" u
       WHERE $2 = 'admin'
          OR EXISTS (
            SELECT 1
            FROM public.perfil p
            JOIN public.ambito_administrativo a ON a.programa_id = p.programa_id
            WHERE p.usuario_id = u.id AND a.usuario_id = $1
          )
       ORDER BY u."createdAt" DESC
       LIMIT 250`,
      [authResult.user.id, authResult.user.role],
    ),
    pool.query<{
      materia: string
      programa: string
      numero_grupo: string
      horario: string | null
      docente: string
    }>(
      `SELECT c.materia, c.programa, c.numero_grupo, u.name AS docente,
              string_agg(
                CASE h.dia_semana
                  WHEN 1 THEN 'Lunes' WHEN 2 THEN 'Martes'
                  WHEN 3 THEN 'Miércoles' WHEN 4 THEN 'Jueves'
                  WHEN 5 THEN 'Viernes' WHEN 6 THEN 'Sábado'
                  WHEN 7 THEN 'Domingo'
                END || ' ' || to_char(h.hora_inicio, 'HH24:MI')
                  || '–' || to_char(h.hora_fin, 'HH24:MI'),
                ', ' ORDER BY h.dia_semana, h.hora_inicio
              ) AS horario
       FROM public.curso c
       JOIN public."user" u ON u.id = c.docente_id
       LEFT JOIN public.horario_curso h ON h.curso_id = c.id
       WHERE $2 = 'admin'
          OR EXISTS (
            SELECT 1
            FROM public.programa p
            JOIN public.ambito_administrativo a ON a.programa_id = p.id
            WHERE a.usuario_id = $1 AND lower(p.nombre) = lower(c.programa)
          )
       GROUP BY c.id, u.name
       ORDER BY c.periodo DESC, c.materia, c.numero_grupo
       LIMIT 250`,
      [authResult.user.id, authResult.user.role],
    ),
    pool.query<{
      creado_en: Date
      usuario: string | null
      accion: string
      entidad: string
      entidad_id: string
    }>(
      `SELECT a.creado_en, u.name AS usuario, a.accion, a.entidad, a.entidad_id
       FROM public.auditoria a
       LEFT JOIN public."user" u ON u.id = a.usuario_id
       ORDER BY a.creado_en DESC, a.id DESC
       LIMIT 250`,
    ),
    pool.query<{
      numero_grupo: string
      materia: string
      docente: string
      jornada: string
      estudiantes: number
    }>(
      `SELECT c.numero_grupo, c.materia, u.name AS docente, c.jornada,
              count(i.estudiante_id) FILTER (WHERE i.estado = 'activa')::int AS estudiantes
       FROM public.curso c
       JOIN public."user" u ON u.id = c.docente_id
       LEFT JOIN public.inscripcion i ON i.curso_id = c.id
       WHERE public.can_manage_program($1, c.programa)
       GROUP BY c.id, u.name
       ORDER BY c.periodo DESC, c.numero_grupo
       LIMIT 250`,
      [authResult.user.id],
    ),
  ])

  const permittedRecords = records.filter(({ moduleId }) =>
    moduleId !== 'P-23' &&
    moduleId !== 'P-24' &&
    moduleId !== 'P-27' &&
    moduleId !== 'P-30' &&
    canAccessAdminModule(authResult.user.role, moduleId),
  )
  const statusLabels: Record<string, string> = {
    por_activar: 'Por activar',
    activo: 'Activo',
    inactivo: 'Inactivo',
    bloqueado: 'Bloqueado',
  }
  const roleLabels: Record<string, string> = {
    estudiante: 'Estudiante',
    docente: 'Docente',
    administrativo: 'Administrativo',
    admin: 'Administrador',
  }
  const liveRows = {
    'P-23': users.rows.map((row) => [
      row.name,
      row.email,
      roleLabels[row.role] ?? row.role,
      statusLabels[row.estado] ?? row.estado,
      row.ultimo_acceso?.toLocaleString('es-CO') ?? 'Sin registro',
    ]),
    'P-24': courses.rows.map((row) => [
      row.materia,
      row.programa,
      row.numero_grupo,
      row.horario ?? 'Sin horario registrado',
      row.docente,
    ]),
    'P-27': auditEvents.rows.map((row) => [
      row.creado_en.toLocaleString('es-CO'),
      row.usuario ?? 'Sistema',
      row.accion,
      `${row.entidad} · ${row.entidad_id}`,
      'Registrado',
    ]),
    'P-30': groups.rows.map((row) => [
      row.numero_grupo,
      row.materia,
      row.docente,
      row.jornada === 'diurna' ? 'Diurna' : 'Nocturna',
      String(row.estudiantes),
    ]),
  }

  return Response.json(
    {
      ...Object.fromEntries(permittedRecords.map(({ moduleId, rows }) => [moduleId, rows])),
      ...liveRows,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}

export async function PUT(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  try {
    if (!origin || !host || new URL(origin).host !== host) {
      return Response.json({ error: 'Origen no permitido' }, { status: 403 })
    }
  } catch {
    return Response.json({ error: 'Origen no permitido' }, { status: 403 })
  }

  const authResult = await getUser()
  if ('response' in authResult) return authResult.response

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Formato de solicitud inválido' }, { status: 400 })
  }

  const modules = body && typeof body === 'object' && !Array.isArray(body)
    ? (body as { modules?: unknown }).modules
    : undefined
  if (!isModuleRows(modules)) {
    return Response.json({ error: 'Los registros enviados no son válidos' }, { status: 400 })
  }
  if (Object.keys(modules).some((moduleId) =>
    ['P-23', 'P-24', 'P-27', 'P-30'].includes(moduleId),
  )) {
    return Response.json(
      { error: 'Los usuarios, cursos, auditoría y grupos se consultan desde sus tablas relacionales.' },
      { status: 403 },
    )
  }
  if (Object.keys(modules).some((moduleId) =>
    !canAccessAdminModule(authResult.user.role, moduleId),
  )) {
    return Response.json({ error: 'No tienes permiso para modificar ese módulo' }, { status: 403 })
  }

  await db.transaction(async (transaction) => {
    for (const [moduleId, rows] of Object.entries(modules)) {
      await transaction
        .insert(adminModuleData)
        .values({ moduleId, userId: authResult.user.id, rows, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: [adminModuleData.moduleId, adminModuleData.userId],
          set: { rows, updatedAt: new Date() },
        })
    }
  })

  return Response.json(modules, { headers: { 'Cache-Control': 'private, no-store' } })
}
