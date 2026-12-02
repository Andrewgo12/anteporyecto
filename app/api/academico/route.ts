import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { isAppRole } from '@/lib/auth/roles'
import { pool } from '@/lib/db'

type AppUser = { id: string; role: 'estudiante' | 'docente' | 'administrativo' | 'admin' }

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const dataViews = new Set([
  'P-07', 'P-08', 'P-09', 'P-10', 'P-11', 'P-13', 'P-14', 'P-15', 'P-34',
  'P-16', 'P-18', 'P-19', 'P-21', 'P-22', 'P-25', 'P-26', 'P-29',
  'P-31', 'P-32', 'P-33',
])

async function authenticatedUser(): Promise<
  { user: AppUser } | { response: Response }
> {
  if (!process.env.DATABASE_URL) {
    return { response: Response.json({ error: 'PostgreSQL no está configurado.' }, { status: 503 }) }
  }

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return { response: Response.json({ error: 'Inicia sesión para consultar estos datos.' }, { status: 401 }) }
  }
  if (!isAppRole(session.user.role)) {
    return { response: Response.json({ error: 'El rol de la cuenta no es válido.' }, { status: 403 }) }
  }

  return { user: { id: session.user.id, role: session.user.role } }
}

function courseVisibility(role: AppUser['role']) {
  if (role === 'admin') return '$1::text IS NOT NULL'
  if (role === 'administrativo') return 'public.can_manage_program($1, c.programa)'
  if (role === 'docente') return "public.course_staff_can(c.id, $1, 'manage_academic', NULL)"
  return `EXISTS (
    SELECT 1 FROM public.inscripcion i
    WHERE i.curso_id = c.id AND i.estudiante_id = $1 AND i.estado = 'activa'
  )`
}

export async function GET(request: Request) {
  const authResult = await authenticatedUser()
  if ('response' in authResult) return authResult.response

  const { user } = authResult
  const url = new URL(request.url)
  const viewId = url.searchParams.get('vista') ?? ''
  if (!dataViews.has(viewId)) {
    return Response.json({ error: 'La vista solicitada no consulta datos académicos.' }, { status: 400 })
  }

  const courseId = url.searchParams.get('cursoId')
  if (courseId && !uuidPattern.test(courseId)) {
    return Response.json({ error: 'El identificador del curso no es válido.' }, { status: 400 })
  }
  const visibleCourse = courseVisibility(user.role)
  const courseList = ['P-08', 'P-09', 'P-10', 'P-11', 'P-13', 'P-15', 'P-16', 'P-18', 'P-19', 'P-21', 'P-25', 'P-32', 'P-33', 'P-34']
    .includes(viewId)
    ? await pool.query(
      `SELECT c.id::text, c.materia, c.numero_grupo, c.periodo
       FROM public.curso c
       WHERE ${visibleCourse} AND c.estado = 'activo'
       ORDER BY c.periodo DESC, c.materia, c.numero_grupo LIMIT 250`,
      [user.id],
    )
    : null
  const cursos = courseList?.rows ?? []

  if (viewId === 'P-07' || viewId === 'P-14' || viewId === 'P-22') {
    const result = await pool.query(
      `SELECT
        (SELECT count(*)::int FROM public.curso c WHERE ${visibleCourse} AND c.estado = 'activo') AS cursos,
        (SELECT count(*)::int
         FROM public.sesion s JOIN public.curso c ON c.id = s.curso_id
         WHERE ${visibleCourse}
           AND (s.inicio_programado AT TIME ZONE 'America/Bogota')::date =
               (now() AT TIME ZONE 'America/Bogota')::date
           AND s.estado <> 'cancelada') AS sesiones_hoy,
        (SELECT count(*)::int FROM public.duda d JOIN public.curso c ON c.id = d.curso_id
         WHERE ${visibleCourse} AND d.estado = 'sin_responder') AS dudas_pendientes,
        (SELECT count(*)::int FROM public.tarea t JOIN public.curso c ON c.id = t.curso_id
         WHERE ${visibleCourse} AND t.fecha_limite >= now()) AS tareas_abiertas`,
      [user.id],
    )
    return Response.json({ resumen: result.rows[0] }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  if (['P-08', 'P-09', 'P-15', 'P-32', 'P-33', 'P-34'].includes(viewId)) {
    const onlyJoinableSessions = viewId === 'P-34'
      ? "AND s.fin_programado >= now() AND s.estado IN ('programada', 'en_curso') AND l.url IS NOT NULL"
      : ''
    const result = await pool.query(
      `SELECT s.id::text AS sesion_id, c.id::text AS curso_id, c.materia,
              c.programa, c.numero_grupo, c.plataforma, s.numero,
              s.inicio_programado, s.fin_programado, s.estado,
              s.verificacion_abierta_en, s.verificacion_cerrada_en,
              l.url AS enlace_vigente,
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
       FROM public.sesion s
       JOIN public.curso c ON c.id = s.curso_id
       LEFT JOIN public.enlace_sesion l ON l.sesion_id = s.id AND l.vigente
       LEFT JOIN public.horario_curso h ON h.curso_id = c.id
       WHERE ${visibleCourse}
         AND ($2::uuid IS NULL OR c.id = $2::uuid)
         AND s.inicio_programado >= now() - interval '30 days'
         ${onlyJoinableSessions}
       GROUP BY s.id, c.id, l.url
       ORDER BY s.inicio_programado
       LIMIT 250`,
      [user.id, courseId],
    )
    return Response.json({ registros: result.rows, cursos }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  if (['P-10', 'P-16', 'P-18'].includes(viewId)) {
    const studentFilter = user.role === 'estudiante' ? 'AND a.estudiante_id = $1' : ''
    const result = await pool.query(
      `SELECT a.id::text, s.id::text AS sesion_id, u.name AS estudiante,
              c.materia, c.numero_grupo, s.inicio_programado, a.ingreso_en,
              a.tarde, a.estado, s.verificacion_abierta_en
       FROM public.asistencia a
       JOIN public.sesion s ON s.id = a.sesion_id
       JOIN public.curso c ON c.id = s.curso_id
       JOIN public."user" u ON u.id = a.estudiante_id
       WHERE ${visibleCourse} ${studentFilter}
         AND ($2::uuid IS NULL OR c.id = $2::uuid)
       ORDER BY s.inicio_programado DESC, u.name
       LIMIT 250`,
      [user.id, courseId],
    )
    const sessions = viewId === 'P-16'
      ? await pool.query(
        `SELECT s.id::text AS sesion_id, c.id::text AS curso_id, c.materia,
                c.numero_grupo, s.numero, s.inicio_programado, s.fin_programado,
                s.estado, s.verificacion_abierta_en, s.verificacion_cerrada_en
         FROM public.sesion s JOIN public.curso c ON c.id = s.curso_id
         WHERE ${visibleCourse} AND s.estado IN ('programada', 'en_curso')
           AND s.fin_programado >= now()
           AND s.inicio_programado <= now() + interval '30 minutes'
           AND ($2::uuid IS NULL OR c.id = $2::uuid)
         ORDER BY s.inicio_programado DESC LIMIT 100`,
        [user.id, courseId],
      )
      : null
    return Response.json(
      { registros: result.rows, cursos, sesiones: sessions?.rows ?? [] },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  }

  if (viewId === 'P-11' || viewId === 'P-19') {
    const studentFilter = user.role === 'estudiante' ? 'AND d.autor_id = $1' : ''
    const result = await pool.query(
      `SELECT d.id::text, d.contenido, d.estado, d.creado_en,
              c.materia, c.numero_grupo, u.name AS autor,
              r.contenido AS respuesta, docente.name AS docente
       FROM public.duda d
       JOIN public.curso c ON c.id = d.curso_id
       JOIN public."user" u ON u.id = d.autor_id
       LEFT JOIN public.respuesta_duda r ON r.duda_id = d.id
       LEFT JOIN public."user" docente ON docente.id = r.docente_id
       WHERE ${visibleCourse} ${studentFilter}
         AND ($2::uuid IS NULL OR c.id = $2::uuid)
       ORDER BY d.creado_en DESC
       LIMIT 250`,
      [user.id, courseId],
    )
    return Response.json({ registros: result.rows, cursos }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  if (viewId === 'P-13' || viewId === 'P-21') {
    const result = await pool.query(
      `SELECT t.id::text, t.titulo, t.descripcion, t.fecha_limite,
              c.materia, c.numero_grupo,
              coalesce(te.entregada, false) AS entregada,
              te.entregada_en,
              (SELECT count(*)::int FROM public.tarea_estudiante entregas
               WHERE entregas.tarea_id = t.id AND entregas.entregada) AS entregas
       FROM public.tarea t
       JOIN public.curso c ON c.id = t.curso_id
       LEFT JOIN public.tarea_estudiante te
         ON te.tarea_id = t.id AND te.estudiante_id = $1
       WHERE ${visibleCourse}
         AND ($2::uuid IS NULL OR c.id = $2::uuid)
       ORDER BY t.fecha_limite
       LIMIT 250`,
      [user.id, courseId],
    )
    return Response.json({ registros: result.rows, cursos }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  if (viewId === 'P-25') {
    const students = courseId && ['administrativo', 'admin'].includes(user.role)
      ? await pool.query(
        `SELECT u.id, u.name, u.email, p.codigo_estudiantil
         FROM public."user" u LEFT JOIN public.perfil p ON p.usuario_id = u.id
         WHERE u.role = 'estudiante' AND u.estado = 'activo'
           AND ($3 = 'admin' OR public.can_manage_student($2, u.id))
           AND EXISTS (
             SELECT 1 FROM public.curso curso
             WHERE curso.id = $1::uuid
               AND ($3 = 'admin' OR public.can_manage_program($2, curso.programa))
           )
         ORDER BY u.name LIMIT 250`,
        [courseId, user.id, user.role],
      )
      : { rows: [] }
    if (!courseId) {
      return Response.json(
        { cursos, estudiantes: students.rows, registros: [] },
        { headers: { 'Cache-Control': 'private, no-store' } },
      )
    }
    const result = await pool.query(
      `SELECT u.name AS estudiante, u.email, i.estado, i.creado_en
       FROM public.inscripcion i
       JOIN public.curso c ON c.id = i.curso_id
       JOIN public."user" u ON u.id = i.estudiante_id
       WHERE c.id = $2::uuid AND ${visibleCourse}
       ORDER BY u.name LIMIT 250`,
      [user.id, courseId],
    )
    return Response.json(
      { cursos, estudiantes: students.rows, registros: result.rows },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  }

  if (viewId === 'P-26') {
    if (user.role !== 'admin') return Response.json({ error: 'Solo el administrador global puede consultar parámetros.' }, { status: 403 })
    const result = await pool.query(
      `SELECT clave, valor, descripcion, actualizado_en
       FROM public.parametro_sistema ORDER BY clave`,
    )
    return Response.json({ registros: result.rows }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  if (viewId === 'P-29') {
    const result = await pool.query(
      `SELECT 'Facultad' AS tipo, f.id::text, f.nombre, f.activa AS activo
       FROM public.facultad f
       WHERE $2 = 'admin' OR EXISTS (
         SELECT 1 FROM public.programa p
         WHERE p.facultad_id = f.id AND public.can_manage_program($1, p.nombre)
       )
       UNION ALL
       SELECT 'Programa', p.id::text, p.nombre, p.activo
       FROM public.programa p
       WHERE $2 = 'admin' OR public.can_manage_program($1, p.nombre)
       UNION ALL
       SELECT 'Materia', m.id::text, m.nombre, m.activa
       FROM public.materia m JOIN public.programa p ON p.id = m.programa_id
       WHERE $2 = 'admin' OR public.can_manage_program($1, p.nombre)
       UNION ALL
       SELECT 'Periodo', pe.id::text, pe.codigo, pe.estado = 'vigente'
       FROM public.periodo pe
       ORDER BY tipo, nombre LIMIT 250`,
      [user.id, user.role],
    )
    return Response.json({ registros: result.rows }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  if (viewId === 'P-31') {
    if (user.role !== 'admin') return Response.json({ error: 'Solo el administrador global puede consultar alcances.' }, { status: 403 })
    const result = await pool.query(
      `SELECT u.name, u.email, p.nombre AS programa, a.creado_en
       FROM public.ambito_administrativo a
       JOIN public."user" u ON u.id = a.usuario_id
       JOIN public.programa p ON p.id = a.programa_id
       ORDER BY u.name, p.nombre LIMIT 250`,
    )
    return Response.json({ registros: result.rows }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  return Response.json({ error: 'No hay consulta implementada para esta vista.' }, { status: 501 })
}
