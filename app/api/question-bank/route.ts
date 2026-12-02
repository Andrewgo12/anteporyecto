import { randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { pool } from '@/lib/db'
import { isAppRole } from '@/lib/auth/roles'

type Rol = 'estudiante' | 'docente' | 'administrativo' | 'admin'

async function getAuthor() {
  if (!process.env.DATABASE_URL) {
    return { response: Response.json({ error: 'Configura DATABASE_URL para consultar PostgreSQL.' }, { status: 503 }) }
  }

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { response: Response.json({ error: 'Inicia sesión para continuar.' }, { status: 401 }) }
  if (!isAppRole(session.user.role)) return { response: Response.json({ error: 'El rol de la cuenta no es válido.' }, { status: 403 }) }
  if (!['docente', 'administrativo', 'admin'].includes(session.user.role)) {
    return { response: Response.json({ error: 'Este módulo requiere permisos docentes o administrativos.' }, { status: 403 }) }
  }
  return { author: { id: session.user.id, role: session.user.role as Rol } }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function questionError(error: unknown) {
  if (!isRecord(error) || typeof error.code !== 'string') throw error
  const messages: Record<string, { status: number; message: string }> = {
    '23505': { status: 409, message: 'Ya existe otra versión para esta pregunta.' },
    '23514': { status: 400, message: 'La pregunta no cumple las reglas académicas de PostgreSQL.' },
    '42501': { status: 403, message: 'No tienes permiso para administrar preguntas en ese curso.' },
    'P0002': { status: 404, message: 'La pregunta no existe o ya no está disponible.' },
    '23503': { status: 400, message: 'El curso o la versión anterior no existen.' },
    '23502': { status: 400, message: 'Completa todos los campos obligatorios.' },
    '22P02': { status: 400, message: 'Uno de los datos tiene un formato no válido.' },
  }
  const mapped = messages[error.code]
  if (!mapped) throw error
  return Response.json({ error: mapped.message }, { status: mapped.status })
}

export async function GET() {
  const authorResult = await getAuthor()
  if ('response' in authorResult) return authorResult.response
  const { author } = authorResult

  const accessFilter = author.role === 'admin'
    ? 'TRUE'
    : author.role === 'docente'
      ? "public.course_staff_can(c.id, $1, 'manage_questions', NULL)"
      : 'public.can_manage_program($1, c.programa)'
  const parameters = author.role === 'admin' ? [] : [author.id]
  const result = await pool.query<{
    id: string
    curso_id: string
    materia: string
    numero_grupo: string
    enunciado: string
    activa: boolean
    version: number
    cantidad_opciones: number
    opciones: { id: string; texto: string; correcta: boolean }[]
  }>(
    `SELECT q.id::text, c.id::text AS curso_id, c.materia, c.numero_grupo, q.enunciado, q.activa,
            q.version, jsonb_array_length(q.opciones)::int AS cantidad_opciones,
            q.opciones
     FROM public.pregunta_verificacion q
     JOIN public.curso c ON c.id = q.curso_id
     WHERE ${accessFilter}
     ORDER BY q.creado_en DESC
     LIMIT 250`,
    parameters,
  )
  const courses = await pool.query(
    `SELECT c.id::text, c.materia, c.numero_grupo, c.periodo
     FROM public.curso c WHERE ${accessFilter} AND c.estado = 'activo'
     ORDER BY c.periodo DESC, c.materia, c.numero_grupo LIMIT 250`,
    parameters,
  )

  return Response.json(
    { questions: result.rows, courses: courses.rows },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  let validOrigin = false
  try {
    validOrigin = Boolean(origin && host && new URL(origin).host === host)
  } catch {
    validOrigin = false
  }
  if (!validOrigin) {
    return Response.json({ error: 'Origen no permitido.' }, { status: 403 })
  }
  const authorResult = await getAuthor()
  if ('response' in authorResult) return authorResult.response
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 })
  }
  if (!isRecord(body)) {
    return Response.json({ error: 'Los datos enviados no son válidos.' }, { status: 400 })
  }
  if (body.accion === 'desactivar') {
    if (typeof body.preguntaId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.preguntaId)) {
      return Response.json({ error: 'El identificador de la pregunta no es válido.' }, { status: 400 })
    }
    const isAdmin = authorResult.author.role === 'admin'
    const filter = isAdmin
      ? 'TRUE'
      : authorResult.author.role === 'docente'
        ? "public.course_staff_can(c.id, $1, 'manage_questions', NULL)"
        : 'public.can_manage_program($1, c.programa)'
    const questionParameter = isAdmin ? '$1' : '$2'
    let updated = false
    try {
      const result = await pool.query(
        `UPDATE public.pregunta_verificacion q SET activa = false
         FROM public.curso c
         WHERE q.curso_id = c.id AND q.id = ${questionParameter}::uuid AND q.activa AND ${filter}
         RETURNING q.id`,
        isAdmin ? [body.preguntaId] : [authorResult.author.id, body.preguntaId],
      )
      updated = Boolean(result.rowCount)
    } catch (error) {
      return questionError(error)
    }
    if (!updated) return Response.json({ error: 'La pregunta no existe, ya está inactiva o está fuera de tu ámbito.' }, { status: 404 })
    return Response.json({ desactivada: true })
  }
  if (typeof body.cursoId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.cursoId) ||
      typeof body.enunciado !== 'string' || body.enunciado.trim().length < 1 ||
      body.enunciado.trim().length > 300 || !Array.isArray(body.opciones) ||
      body.opciones.length < 2 || body.opciones.length > 8) {
    return Response.json({ error: 'La pregunta requiere un curso, un enunciado y entre 2 y 8 opciones.' }, { status: 400 })
  }
  const opciones = body.opciones.map((option) => isRecord(option) && typeof option.texto === 'string'
    ? { id: randomUUID(), texto: option.texto.trim(), correcta: option.correcta === true }
    : null)
  if (opciones.some((option) => !option || option.texto.length < 1 || option.texto.length > 200) ||
      opciones.filter((option) => option?.correcta).length !== 1) {
    return Response.json({ error: 'Cada opción debe tener texto y debe existir exactamente una respuesta correcta.' }, { status: 400 })
  }
  const replacementId = body.reemplazaId === undefined ? null : body.reemplazaId
  if (replacementId !== null && (typeof replacementId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(replacementId))) {
    return Response.json({ error: 'El identificador de la versión anterior no es válido.' }, { status: 400 })
  }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (replacementId) {
      const previous = await client.query(
        `SELECT id FROM public.pregunta_verificacion
         WHERE id = $1::uuid AND curso_id = $2::uuid AND activa FOR UPDATE`,
        [replacementId, body.cursoId],
      )
      if (!previous.rowCount) throw Object.assign(new Error('Versión anterior no disponible'), { code: 'P0002' })
    }
    const result = await client.query<{ id: string }>(
      `INSERT INTO public.pregunta_verificacion
         (curso_id, enunciado, opciones, creado_por, reemplaza_id)
       VALUES ($1::uuid, $2, $3::jsonb, $4, $5::uuid) RETURNING id::text`,
      [body.cursoId, body.enunciado.trim(), JSON.stringify(opciones), authorResult.author.id, replacementId],
    )
    if (replacementId) {
      await client.query('UPDATE public.pregunta_verificacion SET activa = false WHERE id = $1::uuid', [replacementId])
    }
    await client.query('COMMIT')
    return Response.json({ id: result.rows[0].id }, { status: 201 })
  } catch (error) {
    await client.query('ROLLBACK')
    return questionError(error)
  } finally {
    client.release()
  }
}
