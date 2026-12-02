import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { pool } from '@/lib/db'
import { publicQuestion, registerDomainSession, text, uuid, type Actor, type Campo } from './validaciones'

async function registrarEvento(
  client: PoolClient,
  sessionId: string,
  actorId: string,
  type: string,
  data: Record<string, unknown> = {},
) {
  await client.query(
    `INSERT INTO public.sesion_evento (sesion_id, numero_evento, actor_id, tipo, datos)
     SELECT $1::uuid, coalesce(max(numero_evento), 0) + 1, $2, $3, $4::jsonb
     FROM public.sesion_evento WHERE sesion_id = $1::uuid`,
    [sessionId, actorId, type, JSON.stringify(data)],
  )
}

async function enTransaccion<T>(operation: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await operation(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

async function transicionarSesion(sessionId: string, actor: Actor) {
  return enTransaccion(async (client) => {
    const result = await client.query(
      `UPDATE public.sesion s SET estado = 'en_curso'
       FROM public.curso c
       WHERE s.id = $1::uuid AND c.id = s.curso_id AND s.estado = 'programada'
         AND now() >= s.inicio_programado - interval '10 minutes'
         AND now() < s.fin_programado
         AND public.course_staff_can(c.id, $2, 'manage_academic', s.id)
       RETURNING s.id`,
      [sessionId, actor.id],
    )
    if (!result.rowCount) return Response.json({ error: 'La sesión aún no está en su ventana de inicio o está fuera de tu ámbito.' }, { status: 409 })
    await registrarEvento(client, sessionId, actor.id, 'sesion_iniciada')
    return Response.json({ iniciada: true })
  })
}

async function actualizarVerificacion(sessionId: string, actor: Actor, abrir: boolean) {
  return enTransaccion(async (client) => {
    if (abrir) {
      const result = await client.query<{ abierta_en: Date }>(
        'SELECT public.open_session_verification($1::uuid, $2) AS abierta_en',
        [sessionId, actor.id],
      )
      await registrarEvento(client, sessionId, actor.id, 'verificacion_abierta', { abiertaEn: result.rows[0]?.abierta_en })
      return Response.json({ verificacion: result.rows[0] })
    }
    await client.query('SELECT public.close_session_verification($1::uuid, $2)', [sessionId, actor.id])
    await registrarEvento(client, sessionId, actor.id, 'verificacion_cerrada')
    return Response.json({ cerrada: true })
  })
}

async function cerrarSesion(sessionId: string, actor: Actor) {
  return enTransaccion(async (client) => {
    const allowed = await client.query(
      `SELECT 1 FROM public.sesion s
       JOIN public.curso c ON c.id = s.curso_id
       WHERE s.id = $1::uuid
         AND public.course_staff_can(c.id, $2, 'manage_academic', s.id)`,
      [sessionId, actor.id],
    )
    if (!allowed.rowCount) return Response.json({ error: 'La sesión está fuera de tu ámbito.' }, { status: 403 })
    await client.query('SELECT public.close_session_attendance($1::uuid)', [sessionId])
    await registrarEvento(client, sessionId, actor.id, 'sesion_cerrada')
    return Response.json({ cerrada: true })
  })
}

export async function accionDeAsistencia(body: Campo, actor: Actor): Promise<Response | null> {
  if (body.accion === 'iniciar-sesion') {
    const sessionId = uuid(body.sesionId)
    if (!sessionId || !['docente', 'administrativo', 'admin'].includes(actor.role)) {
      return Response.json({ error: 'No tienes permiso para iniciar esta sesión.' }, { status: 403 })
    }
    return transicionarSesion(sessionId, actor)
  }

  if (body.accion === 'registrar-ingreso') {
    const sessionId = uuid(body.sesionId)
    if (!sessionId || actor.role !== 'estudiante') {
      return Response.json({ error: 'Solo un estudiante puede registrar su ingreso.' }, { status: 403 })
    }
    const result = await pool.query<{ asistencia_id: string | null }>(
      'SELECT public.register_attendance_entry($1::uuid, $2) AS asistencia_id',
      [sessionId, actor.id],
    )
    if (!result.rows[0]?.asistencia_id) {
      return Response.json({ error: 'La sesión está fuera de la ventana de ingreso.' }, { status: 409 })
    }
    return Response.json({ asistenciaId: result.rows[0].asistencia_id })
  }

  if (body.accion === 'abrir-verificacion') {
    const sessionId = uuid(body.sesionId)
    if (!sessionId || !['docente', 'administrativo', 'admin'].includes(actor.role)) {
      return Response.json({ error: 'No tienes permiso para abrir esta verificación.' }, { status: 403 })
    }
    return actualizarVerificacion(sessionId, actor, true)
  }

  if (body.accion === 'cerrar-verificacion') {
    const sessionId = uuid(body.sesionId)
    if (!sessionId || !['docente', 'administrativo', 'admin'].includes(actor.role)) {
      return Response.json({ error: 'No tienes permiso para cerrar esta verificación.' }, { status: 403 })
    }
    return actualizarVerificacion(sessionId, actor, false)
  }

  if (body.accion === 'cerrar-sesion') {
    const sessionId = uuid(body.sesionId)
    if (!sessionId || !['docente', 'administrativo', 'admin'].includes(actor.role)) {
      return Response.json({ error: 'No tienes permiso para cerrar esta sesión.' }, { status: 403 })
    }
    return cerrarSesion(sessionId, actor)
  }

  if (body.accion === 'iniciar-intento') {
    const sessionId = uuid(body.sesionId)
    if (!sessionId || actor.role !== 'estudiante') {
      return Response.json({ error: 'Solo un estudiante puede iniciar la verificación.' }, { status: 403 })
    }
    const authSessionId = await registerDomainSession(actor)
    if (!authSessionId) return Response.json({ error: 'La sesión autenticada expiró; vuelve a iniciar sesión.' }, { status: 401 })
    return iniciarIntento(sessionId, authSessionId, actor.id)
  }

  if (body.accion === 'responder-intento') {
    const attemptId = uuid(body.intentoId)
    const optionId = text(body.opcionId, 1, 80)
    if (!attemptId || !optionId || actor.role !== 'estudiante') {
      return Response.json({ error: 'El intento o la opción no son válidos.' }, { status: 400 })
    }
    const authSessionId = await registerDomainSession(actor)
    if (!authSessionId) return Response.json({ error: 'La sesión autenticada expiró; vuelve a iniciar sesión.' }, { status: 401 })
    const result = await pool.query<{ resultado: string; numero_intento: number }>(
      `UPDATE public.intento_verificacion i
       SET opcion_id = $2
       FROM public.asistencia a
       WHERE i.id = $1::uuid AND i.sesion_auth_id = $3::uuid
         AND a.id = i.asistencia_id AND a.estudiante_id = $4
       RETURNING i.resultado, i.numero_intento`,
      [attemptId, optionId, authSessionId, actor.id],
    )
    if (!result.rows[0]) return Response.json({ error: 'No se encontró un intento vigente para tu cuenta.' }, { status: 404 })
    return Response.json({ resultado: result.rows[0].resultado, numeroIntento: result.rows[0].numero_intento })
  }

  return null
}

async function iniciarIntento(sessionId: string, authSessionId: string, actorId: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const attendance = await client.query<{ asistencia_id: string | null }>(
      'SELECT public.register_attendance_entry($1::uuid, $2) AS asistencia_id',
      [sessionId, actorId],
    )
    const attendanceId = attendance.rows[0]?.asistencia_id
    if (!attendanceId) throw Object.assign(new Error('Fuera de la ventana'), { code: 'P0001' })
    await client.query('SELECT id FROM public.asistencia WHERE id = $1::uuid FOR UPDATE', [attendanceId])

    const pending = await client.query<{ id: string; pregunta_snapshot: unknown; vence_en: Date; sesion_auth_id: string }>(
      `SELECT i.id::text, i.pregunta_snapshot, i.vence_en, i.sesion_auth_id::text
       FROM public.intento_verificacion i
       WHERE i.asistencia_id = $1 AND i.resultado IS NULL
       ORDER BY i.numero_intento DESC LIMIT 1`,
      [attendanceId],
    )
    if (pending.rows[0]) {
      if (pending.rows[0].sesion_auth_id !== authSessionId) {
        throw Object.assign(new Error('Otra sesión inició la verificación.'), { code: '42501' })
      }
      await client.query('COMMIT')
      return Response.json({
        intentoId: pending.rows[0].id,
        venceEn: pending.rows[0].vence_en,
        pregunta: publicQuestion(pending.rows[0].pregunta_snapshot),
      })
    }

    const next = await client.query<{ numero: number; resultado: string | null }>(
      `SELECT coalesce(max(numero_intento), 0)::int + 1 AS numero,
              (array_agg(resultado ORDER BY numero_intento DESC))[1] AS resultado
       FROM public.intento_verificacion WHERE asistencia_id = $1`,
      [attendanceId],
    )
    const attemptNumber = next.rows[0]?.numero ?? 1
    const rules = await client.query<{ retry_limit: number }>(
      `SELECT coalesce(
         nullif(s.parametros_congelados->>'reintentos_verificacion', '')::int,
         public.get_parameter_integer('reintentos_verificacion', 1)
       ) AS retry_limit
       FROM public.sesion s WHERE s.id = $1::uuid`,
      [sessionId],
    )
    if (attemptNumber > (rules.rows[0]?.retry_limit ?? 1) + 1 ||
        (attemptNumber > 1 && !['incorrecto', 'vencido'].includes(next.rows[0]?.resultado ?? ''))) {
      throw Object.assign(new Error('No hay más intentos disponibles.'), { code: '23514' })
    }
    const question = await client.query<{ id: string }>(
      `SELECT q.id::text
       FROM public.pregunta_verificacion q
       JOIN public.sesion s ON s.curso_id = q.curso_id
       WHERE s.id = $1 AND q.activa
         AND NOT EXISTS (
           SELECT 1 FROM public.intento_verificacion previo
           WHERE previo.asistencia_id = $2::uuid AND previo.pregunta_id = q.id
         )
       ORDER BY random() LIMIT 1`,
      [sessionId, attendanceId],
    )
    if (!question.rows[0]) throw Object.assign(new Error('No hay una pregunta disponible.'), { code: '23514' })
    const attempt = await client.query<{ id: string; pregunta_snapshot: unknown; vence_en: Date }>(
      `INSERT INTO public.intento_verificacion
         (asistencia_id, pregunta_id, numero_intento, sesion_auth_id, clave_idempotencia)
       VALUES ($1, $2::uuid, $3, $4::uuid, $5::uuid)
       RETURNING id::text, pregunta_snapshot, vence_en`,
      [attendanceId, question.rows[0].id, attemptNumber, authSessionId, randomUUID()],
    )
    await client.query('COMMIT')
    return Response.json({
      intentoId: attempt.rows[0].id,
      venceEn: attempt.rows[0].vence_en,
      pregunta: publicQuestion(attempt.rows[0].pregunta_snapshot),
    })
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
