-- Version basica del objetivo 4: muro de dudas y semaforo de entregas.
-- No se crean herramientas, archivos de apoyo, fotografias ni notificaciones:
-- el documento los excluye o recorta del MVP vigente.

BEGIN;

CREATE TABLE IF NOT EXISTS public.duda (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE RESTRICT,
  sesion_id uuid REFERENCES public.sesion(id) ON DELETE SET NULL,
  autor_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  contenido varchar(1000) NOT NULL,
  estado varchar(15) NOT NULL DEFAULT 'sin_responder',
  creado_en timestamptz NOT NULL DEFAULT now(),
  busqueda tsvector GENERATED ALWAYS AS (
    to_tsvector('spanish'::regconfig, coalesce(contenido, ''))
  ) STORED,
  CONSTRAINT doubt_content_check CHECK (length(btrim(contenido)) BETWEEN 1 AND 1000),
  CONSTRAINT doubt_state_check CHECK (estado IN ('sin_responder', 'respondida'))
);

CREATE INDEX IF NOT EXISTS doubt_course_state_created_idx
  ON public.duda (curso_id, estado, creado_en DESC);
CREATE INDEX IF NOT EXISTS doubt_search_gin_idx
  ON public.duda USING gin (busqueda);

CREATE OR REPLACE FUNCTION public.validate_doubt()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.user_has_role(NEW.autor_id, 'estudiante')
     OR NOT EXISTS (
       SELECT 1 FROM public.inscripcion i
       WHERE i.curso_id = NEW.curso_id
         AND i.estudiante_id = NEW.autor_id
         AND i.estado = 'activa'
     ) THEN
    RAISE EXCEPTION 'Solo un estudiante matriculado puede publicar en el muro del curso'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.sesion_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sesion s
    WHERE s.id = NEW.sesion_id AND s.curso_id = NEW.curso_id
  ) THEN
    RAISE EXCEPTION 'La sesion indicada no pertenece al curso'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS doubt_validate_trg ON public.duda;
CREATE TRIGGER doubt_validate_trg
BEFORE INSERT OR UPDATE OF curso_id, sesion_id, autor_id, contenido ON public.duda
FOR EACH ROW EXECUTE FUNCTION public.validate_doubt();

CREATE TABLE IF NOT EXISTS public.respuesta_duda (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duda_id uuid NOT NULL UNIQUE REFERENCES public.duda(id) ON DELETE RESTRICT,
  docente_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  contenido varchar(2000) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT answer_content_check CHECK (length(btrim(contenido)) BETWEEN 1 AND 2000)
);

CREATE INDEX IF NOT EXISTS answer_teacher_created_idx
  ON public.respuesta_duda (docente_id, creado_en DESC);

CREATE OR REPLACE FUNCTION public.validate_doubt_answer()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.duda d
    WHERE d.id = NEW.duda_id
      AND public.course_staff_can(
        d.curso_id, NEW.docente_id, 'manage_academic', d.sesion_id
      )
  ) THEN
    RAISE EXCEPTION 'Solo el docente asignado puede responder la duda'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_doubt_answered()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.duda SET estado = 'respondida' WHERE id = NEW.duda_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS doubt_answer_validate_trg ON public.respuesta_duda;
CREATE TRIGGER doubt_answer_validate_trg
BEFORE INSERT ON public.respuesta_duda
FOR EACH ROW EXECUTE FUNCTION public.validate_doubt_answer();

DROP TRIGGER IF EXISTS doubt_answer_status_trg ON public.respuesta_duda;
CREATE TRIGGER doubt_answer_status_trg
AFTER INSERT ON public.respuesta_duda
FOR EACH ROW EXECUTE FUNCTION public.mark_doubt_answered();

CREATE TABLE IF NOT EXISTS public.tarea (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE RESTRICT,
  titulo varchar(120) NOT NULL,
  descripcion varchar(1000),
  fecha_limite timestamptz NOT NULL,
  creado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT task_title_check CHECK (length(btrim(titulo)) BETWEEN 1 AND 120),
  CONSTRAINT task_description_check
    CHECK (descripcion IS NULL OR length(descripcion) <= 1000)
);

CREATE INDEX IF NOT EXISTS task_course_due_idx
  ON public.tarea (curso_id, fecha_limite);

CREATE OR REPLACE FUNCTION public.validate_task_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.course_staff_can(
       NEW.curso_id, NEW.creado_por, 'manage_academic', NULL
     ) THEN
    RAISE EXCEPTION 'Solo el docente asignado puede administrar tareas del curso'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.actualizado_en := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS task_owner_trg ON public.tarea;
CREATE TRIGGER task_owner_trg
BEFORE INSERT OR UPDATE ON public.tarea
FOR EACH ROW EXECUTE FUNCTION public.validate_task_owner();

CREATE TABLE IF NOT EXISTS public.tarea_estudiante (
  tarea_id uuid NOT NULL REFERENCES public.tarea(id) ON DELETE RESTRICT,
  estudiante_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  entregada boolean NOT NULL DEFAULT false,
  entregada_en timestamptz,
  PRIMARY KEY (tarea_id, estudiante_id),
  CONSTRAINT task_delivery_time_check CHECK (
    (entregada AND entregada_en IS NOT NULL)
    OR (NOT entregada AND entregada_en IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS task_student_delivery_idx
  ON public.tarea_estudiante (estudiante_id, entregada);

CREATE OR REPLACE FUNCTION public.validate_task_delivery()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_course_id uuid;
BEGIN
  SELECT curso_id INTO v_course_id FROM public.tarea WHERE id = NEW.tarea_id;
  IF NOT public.user_has_role(NEW.estudiante_id, 'estudiante')
     OR NOT EXISTS (
       SELECT 1 FROM public.inscripcion i
       WHERE i.curso_id = v_course_id
         AND i.estudiante_id = NEW.estudiante_id
         AND i.estado = 'activa'
     ) THEN
    RAISE EXCEPTION 'Solo un estudiante matriculado puede marcar esta entrega'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.entregada THEN
    IF TG_OP = 'INSERT' OR NOT OLD.entregada THEN
      NEW.entregada_en := clock_timestamp();
    END IF;
  ELSIF NOT NEW.entregada THEN
    NEW.entregada_en := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS task_delivery_validate_trg ON public.tarea_estudiante;
CREATE TRIGGER task_delivery_validate_trg
BEFORE INSERT OR UPDATE ON public.tarea_estudiante
FOR EACH ROW EXECUTE FUNCTION public.validate_task_delivery();

CREATE OR REPLACE VIEW public.semaforo_entregas AS
SELECT
  t.id AS tarea_id,
  t.curso_id,
  i.estudiante_id,
  CASE
    WHEN coalesce(te.entregada, false) THEN 'gris'
    WHEN t.fecha_limite <= now() OR t.fecha_limite - now() < interval '1 day' THEN 'rojo'
    WHEN t.fecha_limite - now() <= interval '3 days' THEN 'amarillo'
    ELSE 'verde'
  END AS color,
  CASE
    WHEN coalesce(te.entregada, false) THEN 'Entregada'
    WHEN t.fecha_limite <= now() OR t.fecha_limite - now() < interval '1 day' THEN 'Vence hoy o esta vencida'
    WHEN t.fecha_limite - now() <= interval '3 days' THEN 'Vence en 1 a 3 dias'
    ELSE 'Vence en mas de 3 dias'
  END AS estado_texto,
  t.fecha_limite,
  coalesce(te.entregada, false) AS entregada
FROM public.tarea t
JOIN public.inscripcion i
  ON i.curso_id = t.curso_id AND i.estado = 'activa'
LEFT JOIN public.tarea_estudiante te
  ON te.tarea_id = t.id AND te.estudiante_id = i.estudiante_id
WHERE i.estudiante_id = nullif(current_setting('app.actor_id', true), '');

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
  nullif(current_setting('app.actor_id', true), ''),
  c.programa
) OR c.docente_id = nullif(current_setting('app.actor_id', true), '')
GROUP BY t.id, t.curso_id;

COMMIT;
