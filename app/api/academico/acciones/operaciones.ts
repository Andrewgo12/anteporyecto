import { pool } from '@/lib/db'
import { text, uuid, type Actor, type Campo } from './validaciones'

export async function accionAcademica(body: Campo, actor: Actor): Promise<Response | null> {
  if (body.accion === 'crear-duda') {
    const courseId = uuid(body.cursoId)
    const content = text(body.contenido, 1, 1000)
    if (!courseId || !content || actor.role !== 'estudiante') {
      return Response.json({ error: 'El curso o la pregunta no son válidos.' }, { status: 400 })
    }
    const result = await pool.query<{ id: string }>(
      `INSERT INTO public.duda (curso_id, autor_id, contenido)
       VALUES ($1::uuid, $2, $3) RETURNING id::text`,
      [courseId, actor.id, content],
    )
    return Response.json({ id: result.rows[0].id }, { status: 201 })
  }

  if (body.accion === 'responder-duda') {
    const doubtId = uuid(body.dudaId)
    const content = text(body.contenido, 1, 2000)
    if (!doubtId || !content || !['docente', 'administrativo', 'admin'].includes(actor.role)) {
      return Response.json({ error: 'La duda o la respuesta no son válidas.' }, { status: 400 })
    }
    const result = await pool.query<{ id: string }>(
      `INSERT INTO public.respuesta_duda (duda_id, docente_id, contenido)
       VALUES ($1::uuid, $2, $3) RETURNING id::text`,
      [doubtId, actor.id, content],
    )
    return Response.json({ id: result.rows[0].id }, { status: 201 })
  }

  if (body.accion === 'crear-tarea') {
    const courseId = uuid(body.cursoId)
    const title = text(body.titulo, 1, 120)
    const description = text(body.descripcion, 0, 1000)
    const dueDate = typeof body.fechaLimite === 'string' && !Number.isNaN(Date.parse(body.fechaLimite))
      ? body.fechaLimite
      : null
    if (!courseId || !title || !dueDate || !['docente', 'administrativo', 'admin'].includes(actor.role)) {
      return Response.json({ error: 'Los datos de la tarea no son válidos.' }, { status: 400 })
    }
    const result = await pool.query<{ id: string }>(
      `INSERT INTO public.tarea (curso_id, titulo, descripcion, fecha_limite, creado_por)
       VALUES ($1::uuid, $2, $3, $4::timestamptz, $5) RETURNING id::text`,
      [courseId, title, description || null, dueDate, actor.id],
    )
    return Response.json({ id: result.rows[0].id }, { status: 201 })
  }

  if (body.accion === 'registrar-entrega') {
    const taskId = uuid(body.tareaId)
    if (!taskId || actor.role !== 'estudiante') {
      return Response.json({ error: 'Solo un estudiante puede registrar su entrega.' }, { status: 403 })
    }
    const result = await pool.query<{ tarea_id: string }>(
      `INSERT INTO public.tarea_estudiante (tarea_id, estudiante_id, entregada, entregada_en)
       VALUES ($1::uuid, $2, true, now())
       ON CONFLICT (tarea_id, estudiante_id)
       DO UPDATE SET entregada = true, entregada_en = now()
       RETURNING tarea_id::text`,
      [taskId, actor.id],
    )
    return Response.json({ tareaId: result.rows[0].tarea_id })
  }

  if (body.accion === 'matricular-estudiante') {
    const courseId = uuid(body.cursoId)
    const studentId = text(body.estudianteId, 1, 120)
    if (!courseId || !studentId || !['administrativo', 'admin'].includes(actor.role)) {
      return Response.json({ error: 'Solo el equipo administrativo puede matricular estudiantes.' }, { status: 403 })
    }
    const result = await pool.query(
      `INSERT INTO public.inscripcion
         (curso_id, estudiante_id, estado, origen, matriculado_por)
       SELECT c.id, $2, 'activa', 'individual', $3
       FROM public.curso c
       WHERE c.id = $1::uuid
         AND public.can_manage_program($3, c.programa)
         AND public.can_manage_student($3, $2)`,
      [courseId, studentId, actor.id],
    )
    if (!result.rowCount) return Response.json({ error: 'El curso o el estudiante están fuera de tu ámbito administrativo.' }, { status: 403 })
    return Response.json({ matriculado: true }, { status: 201 })
  }

  if (body.accion === 'confirmar-asistencia') {
    const attendanceId = uuid(body.asistenciaId)
    const reason = text(body.motivo, 1, 200)
    if (!attendanceId || !reason || actor.role !== 'docente') {
      return Response.json({ error: 'La asistencia o el motivo no son válidos.' }, { status: 400 })
    }
    const result = await pool.query(
      `UPDATE public.asistencia
       SET estado = 'confirmada_docente', confirmada_por = $2, motivo_confirmacion = $3
       WHERE id = $1::uuid AND estado IN ('incompleta', 'ausente')
       RETURNING id`,
      [attendanceId, actor.id, reason],
    )
    if (!result.rowCount) return Response.json({ error: 'La asistencia no está disponible para confirmación.' }, { status: 409 })
    return Response.json({ confirmada: true })
  }

  if (body.accion === 'publicar-enlace') {
    const sessionId = uuid(body.sesionId)
    const link = text(body.url, 1, 2000)
    const platform = text(body.plataforma, 1, 10)
    const emergency = body.emergencia === true
    const reason = emergency ? text(body.motivo, 1, 200) : null
    if (!sessionId || !link || !platform || (emergency && !reason) ||
        !['docente', 'administrativo', 'admin'].includes(actor.role)) {
      return Response.json({ error: 'Los datos del enlace no son válidos.' }, { status: 400 })
    }
    const result = await pool.query<{ id: string }>(
      `INSERT INTO public.enlace_sesion
         (sesion_id, url, plataforma, es_emergencia, motivo, creado_por)
       VALUES ($1::uuid, $2, $3, $4, $5, $6) RETURNING id::text`,
      [sessionId, link, platform, emergency, reason, actor.id],
    )
    return Response.json({ id: result.rows[0].id }, { status: 201 })
  }

  if (body.accion === 'actualizar-parametro') {
    const key = text(body.clave, 1, 40)
    const value = text(body.valor, 1, 100)
    if (!key || !value || actor.role !== 'admin') {
      return Response.json({ error: 'Solo el administrador global puede cambiar parámetros.' }, { status: 403 })
    }
    await pool.query('SELECT public.set_system_parameter($1, $2, $3)', [key, value, actor.id])
    return Response.json({ guardado: true })
  }
  return null
}
