-- Asistencia y preguntas de verificacion del MVP.

BEGIN;

CREATE TABLE IF NOT EXISTS public.pregunta_verificacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE RESTRICT,
  enunciado varchar(300) NOT NULL,
  opciones jsonb NOT NULL,
  activa boolean NOT NULL DEFAULT true,
  version smallint NOT NULL DEFAULT 1,
  reemplaza_id uuid REFERENCES public.pregunta_verificacion(id) ON DELETE RESTRICT,
  creado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT question_text_check CHECK (btrim(enunciado) <> ''),
  CONSTRAINT question_options_array_check
    CHECK (jsonb_typeof(opciones) = 'array' AND jsonb_array_length(opciones) >= 2),
  CONSTRAINT question_version_check CHECK (version > 0),
  CONSTRAINT question_replacement_unique UNIQUE (reemplaza_id)
);

CREATE INDEX IF NOT EXISTS question_course_active_idx
  ON public.pregunta_verificacion (curso_id, activa);

CREATE OR REPLACE FUNCTION public.validate_question_options()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_option jsonb;
  v_option_id text;
  v_ids text[] := ARRAY[]::text[];
  v_correct_count integer := 0;
  v_previous record;
BEGIN
  IF TG_OP = 'UPDATE' AND EXISTS (
    SELECT 1 FROM public.intento_verificacion i WHERE i.pregunta_id = OLD.id
  ) THEN
    IF NOT (OLD.activa AND NOT NEW.activa
      AND (to_jsonb(OLD) - 'activa') = (to_jsonb(NEW) - 'activa')) THEN
      RAISE EXCEPTION 'Una pregunta usada no se edita; cree una nueva version'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;

  FOR v_option IN SELECT value FROM jsonb_array_elements(NEW.opciones)
  LOOP
    IF jsonb_typeof(v_option) <> 'object'
       OR jsonb_typeof(v_option->'id') <> 'string'
       OR nullif(btrim(v_option->>'id'), '') IS NULL
       OR jsonb_typeof(v_option->'texto') <> 'string'
       OR length(btrim(v_option->>'texto')) NOT BETWEEN 1 AND 200
       OR jsonb_typeof(v_option->'correcta') <> 'boolean' THEN
      RAISE EXCEPTION 'Cada opcion requiere id, texto de 1 a 200 caracteres y correcta booleana'
        USING ERRCODE = 'check_violation';
    END IF;

    v_option_id := v_option->>'id';
    IF v_option_id = ANY(v_ids) THEN
      RAISE EXCEPTION 'Los identificadores de opciones deben ser unicos'
        USING ERRCODE = 'unique_violation';
    END IF;
    v_ids := array_append(v_ids, v_option_id);
    IF (v_option->>'correcta')::boolean THEN
      v_correct_count := v_correct_count + 1;
    END IF;
  END LOOP;

  IF v_correct_count <> 1 THEN
    RAISE EXCEPTION 'Cada pregunta debe tener exactamente una opcion correcta'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT public.course_staff_can(
       NEW.curso_id, NEW.creado_por, 'manage_questions', NULL
     ) THEN
    RAISE EXCEPTION 'Solo el docente asignado puede administrar preguntas del curso'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.reemplaza_id IS NULL THEN
    NEW.version := 1;
  ELSE
    SELECT curso_id, version INTO v_previous
    FROM public.pregunta_verificacion WHERE id = NEW.reemplaza_id;
    IF NOT FOUND OR v_previous.curso_id <> NEW.curso_id THEN
      RAISE EXCEPTION 'La version anterior debe pertenecer al mismo curso'
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.version := v_previous.version + 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS question_validate_trg ON public.pregunta_verificacion;
CREATE TRIGGER question_validate_trg
BEFORE INSERT OR UPDATE ON public.pregunta_verificacion
FOR EACH ROW EXECUTE FUNCTION public.validate_question_options();

CREATE TABLE IF NOT EXISTS public.asistencia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sesion_id uuid NOT NULL REFERENCES public.sesion(id) ON DELETE RESTRICT,
  estudiante_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  ingreso_en timestamptz,
  tarde boolean NOT NULL DEFAULT false,
  estado varchar(20) NOT NULL DEFAULT 'pendiente',
  verificada_en timestamptz,
  confirmada_por text REFERENCES public."user"(id) ON DELETE RESTRICT,
  motivo_confirmacion varchar(200),
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attendance_session_student_uq UNIQUE (sesion_id, estudiante_id),
  CONSTRAINT attendance_state_check
    CHECK (estado IN ('pendiente', 'verificada', 'incompleta', 'ausente', 'confirmada_docente')),
  CONSTRAINT attendance_reason_check CHECK (
    (estado = 'confirmada_docente'
      AND confirmada_por IS NOT NULL
      AND nullif(btrim(motivo_confirmacion), '') IS NOT NULL)
    OR (estado <> 'confirmada_docente'
      AND confirmada_por IS NULL
      AND motivo_confirmacion IS NULL)
  ),
  CONSTRAINT attendance_verified_time_check
    CHECK (estado <> 'verificada' OR verificada_en IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS attendance_session_state_idx
  ON public.asistencia (sesion_id, estado);
CREATE INDEX IF NOT EXISTS attendance_student_history_idx
  ON public.asistencia (estudiante_id, creado_en DESC);

CREATE OR REPLACE FUNCTION public.validate_attendance()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_course_id uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_late_minutes integer;
BEGIN
  SELECT curso_id, inicio_programado, fin_programado
    INTO v_course_id, v_start, v_end
    FROM public.sesion WHERE id = NEW.sesion_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La sesion no existe' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.estado = 'confirmada_docente' THEN
      RAISE EXCEPTION 'La confirmacion docente debe realizarse sobre una asistencia existente'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NOT public.user_has_role(NEW.estudiante_id, 'estudiante') THEN
      RAISE EXCEPTION 'La asistencia solo puede pertenecer a un estudiante activo'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.inscripcion i
      WHERE i.curso_id = v_course_id
        AND i.estudiante_id = NEW.estudiante_id
        AND i.estado = 'activa'
    ) THEN
      RAISE EXCEPTION 'El estudiante no esta matriculado activamente en el curso'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.estado = 'pendiente' AND NEW.ingreso_en IS NULL THEN
      RAISE EXCEPTION 'Una asistencia pendiente requiere registrar el ingreso'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.estado = 'ausente' AND NEW.ingreso_en IS NOT NULL THEN
      RAISE EXCEPTION 'Una asistencia ausente no puede tener ingreso'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.estado = 'ausente' AND NOT EXISTS (
      SELECT 1 FROM public.sesion s
      WHERE s.id = NEW.sesion_id
        AND s.estado = 'finalizada'
        AND now() >= s.fin_programado
    ) THEN
      RAISE EXCEPTION 'La ausencia solo se registra al cerrar la sesion'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.estado = 'pendiente' THEN
      NEW.ingreso_en := clock_timestamp();
      IF NEW.ingreso_en < v_start - interval '10 minutes' OR NEW.ingreso_en > v_end THEN
        RAISE EXCEPTION 'El ingreso no esta dentro de la ventana de asistencia'
          USING ERRCODE = 'check_violation';
      END IF;
      v_late_minutes := public.get_parameter_integer('minutos_tarde', 15);
      NEW.tarde := NEW.ingreso_en > v_start + make_interval(mins => v_late_minutes);
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.sesion_id <> OLD.sesion_id OR NEW.estudiante_id <> OLD.estudiante_id THEN
    RAISE EXCEPTION 'No se puede reasignar una asistencia a otra persona o sesion'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.ingreso_en IS DISTINCT FROM OLD.ingreso_en
     OR NEW.tarde IS DISTINCT FROM OLD.tarde
     OR (NEW.verificada_en IS DISTINCT FROM OLD.verificada_en
         AND NEW.estado <> 'verificada') THEN
    RAISE EXCEPTION 'Los datos de ingreso y puntualidad no se pueden editar manualmente'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    IF NEW.estado = 'confirmada_docente' THEN
      IF OLD.estado NOT IN ('incompleta', 'ausente')
         OR NOT public.user_has_role(NEW.confirmada_por, 'docente')
         OR NOT EXISTS (
           SELECT 1
           FROM public.sesion s
           WHERE s.id = NEW.sesion_id
             AND public.course_staff_can(
               s.curso_id,
               NEW.confirmada_por,
               'confirm_attendance',
               NEW.sesion_id
             )
         ) THEN
        RAISE EXCEPTION 'Solo el docente del curso puede confirmar una asistencia incompleta o ausente'
          USING ERRCODE = 'insufficient_privilege';
      END IF;
    ELSIF NOT (OLD.estado = 'pendiente' AND NEW.estado IN ('verificada', 'incompleta')) THEN
      RAISE EXCEPTION 'Transicion de estado de asistencia no permitida'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.estado = 'verificada' AND NOT EXISTS (
    SELECT 1 FROM public.intento_verificacion i
    WHERE i.asistencia_id = NEW.id AND i.resultado = 'correcto'
  ) THEN
    RAISE EXCEPTION 'La asistencia solo se verifica mediante una respuesta correcta'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.estado = 'incompleta'
     AND OLD.estado = 'pendiente'
     AND NOT EXISTS (
       SELECT 1 FROM public.sesion s
       WHERE s.id = NEW.sesion_id AND s.verificacion_cerrada_en IS NOT NULL
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.intento_verificacion i
       WHERE i.asistencia_id = NEW.id
         AND i.numero_intento = 2
         AND i.resultado IN ('incorrecto', 'vencido')
     ) THEN
    RAISE EXCEPTION 'La asistencia queda incompleta al cerrar la verificacion o agotar reintentos'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS attendance_validate_trg ON public.asistencia;
CREATE TRIGGER attendance_validate_trg
BEFORE INSERT OR UPDATE ON public.asistencia
FOR EACH ROW EXECUTE FUNCTION public.validate_attendance();

COMMIT;
