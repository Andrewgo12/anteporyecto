-- Eventos de sesion, calendario academico, auditoria de docentes y analitica.

BEGIN;

CREATE TABLE IF NOT EXISTS public.sesion_evento (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sesion_id uuid NOT NULL REFERENCES public.sesion(id) ON DELETE CASCADE,
  numero_evento bigint NOT NULL,
  actor_id text REFERENCES public."user"(id) ON DELETE SET NULL,
  tipo varchar(40) NOT NULL,
  datos jsonb NOT NULL DEFAULT '{}'::jsonb,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_event_number_check CHECK (numero_evento > 0),
  CONSTRAINT session_event_type_check CHECK (length(btrim(tipo)) > 0),
  CONSTRAINT session_event_number_uq UNIQUE (sesion_id, numero_evento)
);

CREATE INDEX IF NOT EXISTS session_event_expiry_idx
  ON public.sesion_evento (creado_en);

CREATE TABLE IF NOT EXISTS public.festivo_periodo (
  periodo_id uuid NOT NULL REFERENCES public.periodo(id) ON DELETE RESTRICT,
  fecha date NOT NULL,
  descripcion varchar(120) NOT NULL,
  creado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (periodo_id, fecha),
  CONSTRAINT holiday_description_check
    CHECK (length(btrim(descripcion)) BETWEEN 1 AND 120)
);

CREATE INDEX IF NOT EXISTS holiday_date_idx
  ON public.festivo_periodo (fecha, periodo_id);

CREATE OR REPLACE FUNCTION public.validate_period_holiday()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.periodo p
    WHERE p.id = NEW.periodo_id AND NEW.fecha BETWEEN p.inicio AND p.fin
  ) THEN
    RAISE EXCEPTION 'El festivo debe estar dentro de las fechas del periodo'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS period_holiday_validate_trg ON public.festivo_periodo;
CREATE TRIGGER period_holiday_validate_trg
BEFORE INSERT OR UPDATE ON public.festivo_periodo
FOR EACH ROW EXECUTE FUNCTION public.validate_period_holiday();

CREATE OR REPLACE FUNCTION public.audit_course_teacher_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_course_id uuid;
  v_actor text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    v_old := to_jsonb(OLD);
  END IF;
  IF TG_OP <> 'DELETE' THEN
    v_new := to_jsonb(NEW);
  END IF;
  IF TG_OP = 'DELETE' THEN
    v_course_id := OLD.curso_id;
    v_actor := coalesce(nullif(current_setting('app.actor_id', true), ''), OLD.asignado_por);
  ELSE
    v_course_id := NEW.curso_id;
    v_actor := coalesce(nullif(current_setting('app.actor_id', true), ''), NEW.asignado_por);
  END IF;
  PERFORM public.write_audit_event(
    v_actor, 'asignar_docente', 'curso_docente',
    CASE WHEN TG_OP = 'DELETE' THEN OLD.id::text ELSE NEW.id::text END,
    v_old, v_new, v_course_id
  );
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_teacher_audit_trg ON public.curso_docente;
CREATE TRIGGER course_teacher_audit_trg
AFTER INSERT OR UPDATE OR DELETE ON public.curso_docente
FOR EACH ROW EXECUTE FUNCTION public.audit_course_teacher_change();

DROP TRIGGER IF EXISTS doubt_answer_validate_trg ON public.respuesta_duda;
CREATE TRIGGER doubt_answer_validate_trg
BEFORE INSERT OR UPDATE ON public.respuesta_duda
FOR EACH ROW EXECUTE FUNCTION public.validate_doubt_answer();

CREATE OR REPLACE VIEW public.resumen_semaforo AS
SELECT
  t.id AS tarea_id,
  t.curso_id,
  count(*) FILTER (WHERE status.color = 'verde') AS verde,
  count(*) FILTER (WHERE status.color = 'amarillo') AS amarillo,
  count(*) FILTER (WHERE status.color = 'rojo') AS rojo,
  count(*) FILTER (WHERE status.color = 'gris') AS gris
FROM public.tarea t
JOIN public.curso c ON c.id = t.curso_id
JOIN public.inscripcion i ON i.curso_id = t.curso_id AND i.estado = 'activa'
LEFT JOIN public.tarea_estudiante te
  ON te.tarea_id = t.id AND te.estudiante_id = i.estudiante_id
CROSS JOIN LATERAL (
  SELECT CASE
    WHEN coalesce(te.entregada, false) THEN 'gris'
    WHEN t.fecha_limite <= now() OR t.fecha_limite - now() < interval '1 day' THEN 'rojo'
    WHEN t.fecha_limite - now() <= interval '3 days' THEN 'amarillo'
    ELSE 'verde'
  END AS color
) status
WHERE public.can_manage_program(
        nullif(current_setting('app.actor_id', true), ''), c.programa
      )
   OR public.course_staff_can(
        c.id, nullif(current_setting('app.actor_id', true), ''),
        'manage_academic'
      )
GROUP BY t.id, t.curso_id;

CREATE OR REPLACE FUNCTION public.reject_session_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Los eventos de sesion son inmutables'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS session_event_update_guard_trg ON public.sesion_evento;
CREATE TRIGGER session_event_update_guard_trg
BEFORE UPDATE OR DELETE ON public.sesion_evento
FOR EACH ROW EXECUTE FUNCTION public.reject_session_event_mutation();

CREATE OR REPLACE VIEW public.vw_resumen_asistencia_sesion AS
SELECT
  s.id AS sesion_id,
  c.id AS curso_id,
  f.nombre AS facultad,
  p.nombre AS programa,
  m.codigo AS materia_codigo,
  m.nombre AS materia,
  pe.codigo AS periodo,
  s.numero AS numero_sesion,
  s.inicio_programado,
  s.fin_programado,
  s.estado AS estado_sesion,
  count(i.estudiante_id) AS matriculados,
  count(a.id) AS ingresos,
  count(a.id) FILTER (WHERE a.estado = 'verificada') AS verificadas,
  count(a.id) FILTER (WHERE a.estado = 'confirmada_docente') AS confirmadas,
  count(a.id) FILTER (WHERE a.estado = 'incompleta') AS incompletas,
  count(a.id) FILTER (WHERE a.estado = 'ausente') AS ausentes,
  round(
    100.0 * count(a.id) FILTER (
      WHERE a.estado IN ('verificada', 'confirmada_docente')
    ) / nullif(count(i.estudiante_id), 0),
    2
  ) AS porcentaje_verificado
FROM public.sesion s
JOIN public.curso c ON c.id = s.curso_id
JOIN public.programa p ON p.id = c.programa_id
JOIN public.facultad f ON f.id = p.facultad_id
JOIN public.materia m ON m.id = c.materia_id
JOIN public.periodo pe ON pe.id = c.periodo_id
LEFT JOIN public.inscripcion i
  ON i.curso_id = c.id AND i.estado = 'activa'
LEFT JOIN public.asistencia a
  ON a.sesion_id = s.id AND a.estudiante_id = i.estudiante_id
GROUP BY s.id, c.id, f.nombre, p.nombre, m.codigo, m.nombre, pe.codigo;

CREATE OR REPLACE VIEW public.vw_asistencia_estudiante_curso AS
SELECT
  c.id AS curso_id,
  i.estudiante_id,
  count(s.id) AS sesiones_realizadas,
  count(a.id) FILTER (
    WHERE a.estado IN ('verificada', 'confirmada_docente')
  ) AS asistencias_validas,
  round(
    100.0 * count(a.id) FILTER (
      WHERE a.estado IN ('verificada', 'confirmada_docente')
    ) / nullif(count(s.id), 0),
    2
  ) AS porcentaje_asistencia
FROM public.curso c
JOIN public.inscripcion i ON i.curso_id = c.id AND i.estado = 'activa'
JOIN public.sesion s
  ON s.curso_id = c.id
 AND s.estado = 'finalizada'
LEFT JOIN public.asistencia a
  ON a.sesion_id = s.id AND a.estudiante_id = i.estudiante_id
GROUP BY c.id, i.estudiante_id;

CREATE INDEX IF NOT EXISTS attendance_student_state_created_idx
  ON public.asistencia (estudiante_id, estado, creado_en DESC);
CREATE INDEX IF NOT EXISTS doubt_session_state_created_idx
  ON public.duda (sesion_id, estado, creado_en DESC)
  WHERE sesion_id IS NOT NULL;
DROP INDEX IF EXISTS public.task_course_due_idx;
CREATE INDEX IF NOT EXISTS task_course_due_cover_idx
  ON public.tarea (curso_id, fecha_limite, id);
CREATE INDEX IF NOT EXISTS enrollment_course_active_student_idx
  ON public.inscripcion (curso_id, estudiante_id)
  WHERE estado = 'activa';
CREATE INDEX IF NOT EXISTS session_state_start_course_idx
  ON public.sesion (estado, inicio_programado, curso_id);

COMMIT;
