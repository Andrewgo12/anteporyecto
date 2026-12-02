-- Catalogo reducido del MVP: los catalogos de facultad/programa/materia/periodo
-- se dejan como texto, tal como delimita el Anexo U4.

BEGIN;

CREATE OR REPLACE FUNCTION public.user_has_role(
  p_user_id text,
  p_role public.app_role
)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."user"
    WHERE id = p_user_id AND role = p_role AND estado = 'activo'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_program(
  p_user_id text,
  p_program_id text
)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    public.user_has_role(p_user_id, 'admin')
    OR (
      public.user_has_role(p_user_id, 'administrativo')
      AND EXISTS (
        SELECT 1
        FROM public.admin_scope s
        WHERE s.user_id = p_user_id
          AND lower(btrim(s.program_id)) = lower(btrim(p_program_id))
      )
    );
$$;

CREATE TABLE IF NOT EXISTS public.curso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  materia varchar(120) NOT NULL,
  programa varchar(120) NOT NULL,
  periodo varchar(10) NOT NULL,
  numero_grupo varchar(10) NOT NULL,
  jornada varchar(10) NOT NULL,
  plataforma varchar(10) NOT NULL,
  docente_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  estado varchar(10) NOT NULL DEFAULT 'activo',
  capacidad_max smallint NOT NULL DEFAULT 120,
  origen_id uuid REFERENCES public.curso(id) ON DELETE SET NULL,
  creado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT curso_unique_group UNIQUE (materia, periodo, numero_grupo),
  CONSTRAINT curso_jornada_check CHECK (jornada IN ('diurna', 'nocturna')),
  CONSTRAINT curso_platform_check CHECK (plataforma IN ('teams', 'zoom', 'meet')),
  CONSTRAINT curso_state_check CHECK (estado IN ('activo', 'archivado', 'cerrado')),
  CONSTRAINT curso_capacity_check CHECK (capacidad_max BETWEEN 1 AND 120),
  CONSTRAINT curso_text_fields_check CHECK (
    btrim(materia) <> '' AND btrim(programa) <> '' AND btrim(periodo) <> ''
  )
);

CREATE INDEX IF NOT EXISTS curso_program_period_idx
  ON public.curso (programa, periodo, estado);
CREATE INDEX IF NOT EXISTS curso_teacher_idx
  ON public.curso (docente_id, estado);

CREATE OR REPLACE FUNCTION public.validate_course_assignment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.user_has_role(NEW.docente_id, 'docente') THEN
    RAISE EXCEPTION 'El docente asignado debe tener una cuenta activa de docente'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NOT public.can_manage_program(NEW.creado_por, NEW.programa) THEN
    RAISE EXCEPTION 'El administrador no tiene permiso sobre el programa del curso'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.actualizado_en := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS curso_assignment_trg ON public.curso;
CREATE TRIGGER curso_assignment_trg
BEFORE INSERT OR UPDATE OF docente_id, programa, creado_por ON public.curso
FOR EACH ROW EXECUTE FUNCTION public.validate_course_assignment();

CREATE TABLE IF NOT EXISTS public.horario_curso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE CASCADE,
  dia_semana smallint NOT NULL,
  hora_inicio time NOT NULL,
  hora_fin time NOT NULL,
  zona_horaria varchar(40) NOT NULL DEFAULT 'America/Bogota',
  CONSTRAINT horario_weekday_check CHECK (dia_semana BETWEEN 1 AND 7),
  CONSTRAINT horario_duration_check CHECK (hora_fin > hora_inicio),
  CONSTRAINT horario_unique_start UNIQUE (curso_id, dia_semana, hora_inicio)
);

CREATE INDEX IF NOT EXISTS horario_course_day_idx
  ON public.horario_curso (curso_id, dia_semana, hora_inicio);

CREATE OR REPLACE FUNCTION public.prevent_course_schedule_overlap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM 1 FROM public.curso WHERE id = NEW.curso_id FOR UPDATE;
  IF EXISTS (
    SELECT 1
    FROM public.horario_curso h
    WHERE h.curso_id = NEW.curso_id
      AND h.dia_semana = NEW.dia_semana
      AND h.id <> COALESCE(NEW.id, gen_random_uuid())
      AND NEW.hora_inicio < h.hora_fin
      AND NEW.hora_fin > h.hora_inicio
  ) THEN
    RAISE EXCEPTION 'El horario se cruza con otro horario del mismo curso'
      USING ERRCODE = 'exclusion_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_schedule_overlap_trg ON public.horario_curso;
CREATE TRIGGER course_schedule_overlap_trg
BEFORE INSERT OR UPDATE ON public.horario_curso
FOR EACH ROW EXECUTE FUNCTION public.prevent_course_schedule_overlap();

CREATE TABLE IF NOT EXISTS public.inscripcion (
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE RESTRICT,
  estudiante_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  estado varchar(10) NOT NULL DEFAULT 'activa',
  origen varchar(10) NOT NULL DEFAULT 'individual',
  matriculado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (curso_id, estudiante_id),
  CONSTRAINT enrollment_state_check CHECK (estado IN ('activa', 'retirada')),
  CONSTRAINT enrollment_origin_check CHECK (origen IN ('individual', 'lista', 'csv'))
);

CREATE INDEX IF NOT EXISTS enrollment_student_state_idx
  ON public.inscripcion (estudiante_id, estado);

CREATE OR REPLACE FUNCTION public.validate_enrollment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_programa text;
  v_capacidad smallint;
  v_total bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public."user" u
    WHERE u.id = NEW.estudiante_id
      AND u.role = 'estudiante'
      AND u.estado IN ('activo', 'por_activar')
  ) THEN
    RAISE EXCEPTION 'La matricula requiere una cuenta activa de estudiante'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT programa, capacidad_max
    INTO v_programa, v_capacidad
    FROM public.curso
    WHERE id = NEW.curso_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El curso no existe' USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF NOT public.can_manage_program(NEW.matriculado_por, v_programa) THEN
    RAISE EXCEPTION 'El administrador no tiene permiso para matricular en este programa'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.estado = 'activa' THEN
    SELECT count(*) INTO v_total
    FROM public.inscripcion i
    WHERE i.curso_id = NEW.curso_id
      AND i.estado = 'activa'
      AND i.estudiante_id <> NEW.estudiante_id;
    IF v_total >= v_capacidad THEN
      RAISE EXCEPTION 'El curso alcanzo su capacidad maxima'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enrollment_validate_trg ON public.inscripcion;
CREATE TRIGGER enrollment_validate_trg
BEFORE INSERT OR UPDATE OF estado, matriculado_por ON public.inscripcion
FOR EACH ROW EXECUTE FUNCTION public.validate_enrollment();

CREATE TABLE IF NOT EXISTS public.sesion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE RESTRICT,
  numero smallint NOT NULL,
  inicio_programado timestamptz NOT NULL,
  fin_programado timestamptz NOT NULL,
  estado varchar(12) NOT NULL DEFAULT 'programada',
  verificacion_abierta_en timestamptz,
  verificacion_cerrada_en timestamptz,
  parametros_congelados jsonb NOT NULL DEFAULT '{}'::jsonb,
  origen_cancelacion varchar(20),
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_course_number_uq UNIQUE (curso_id, numero),
  CONSTRAINT session_number_check CHECK (numero > 0),
  CONSTRAINT session_time_check CHECK (fin_programado > inicio_programado),
  CONSTRAINT session_state_check
    CHECK (estado IN ('programada', 'en_curso', 'finalizada', 'cancelada')),
  CONSTRAINT session_cancel_check CHECK (
    (estado = 'cancelada' AND origen_cancelacion IN ('docente', 'festivo', 'institucional'))
    OR (estado <> 'cancelada' AND origen_cancelacion IS NULL)
  ),
  CONSTRAINT session_verification_times_check CHECK (
    verificacion_cerrada_en IS NULL
    OR (verificacion_abierta_en IS NOT NULL
        AND verificacion_cerrada_en >= verificacion_abierta_en)
  )
);

CREATE INDEX IF NOT EXISTS session_course_start_idx
  ON public.sesion (curso_id, inicio_programado);
CREATE INDEX IF NOT EXISTS session_active_start_idx
  ON public.sesion (inicio_programado)
  WHERE estado IN ('programada', 'en_curso');

CREATE OR REPLACE FUNCTION public.is_allowed_meeting_url(
  p_url text,
  p_platform text
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_host text;
BEGIN
  v_host := lower(substring(p_url FROM '^https://([^/:?#]+)'));
  IF v_host IS NULL THEN
    RETURN false;
  END IF;

  RETURN CASE p_platform
    WHEN 'teams' THEN v_host IN ('teams.microsoft.com', 'teams.live.com')
    WHEN 'zoom' THEN v_host IN ('zoom.us', 'zoom.com')
                   OR v_host LIKE '%.zoom.us'
    WHEN 'meet' THEN v_host = 'meet.google.com'
    ELSE false
  END;
END;
$$;

CREATE TABLE IF NOT EXISTS public.enlace_sesion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sesion_id uuid NOT NULL REFERENCES public.sesion(id) ON DELETE RESTRICT,
  url text NOT NULL,
  plataforma varchar(10) NOT NULL,
  vigente boolean NOT NULL DEFAULT true,
  es_emergencia boolean NOT NULL DEFAULT false,
  motivo text,
  creado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT link_platform_check CHECK (plataforma IN ('teams', 'zoom', 'meet')),
  CONSTRAINT link_emergency_reason_check
    CHECK (NOT es_emergencia OR nullif(btrim(motivo), '') IS NOT NULL),
  CONSTRAINT link_https_check CHECK (public.is_allowed_meeting_url(url, plataforma))
);

CREATE UNIQUE INDEX IF NOT EXISTS link_one_current_per_session_uq
  ON public.enlace_sesion (sesion_id) WHERE vigente;
CREATE INDEX IF NOT EXISTS link_history_idx
  ON public.enlace_sesion (sesion_id, creado_en DESC);

CREATE OR REPLACE FUNCTION public.rotate_current_link()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_course_id uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_state text;
  v_emergency_count bigint;
  v_lock_minutes integer;
  v_emergency_limit integer;
  v_emergency_window integer;
BEGIN
  IF NOT public.course_staff_can(
       (SELECT curso_id FROM public.sesion WHERE id = NEW.sesion_id),
       NEW.creado_por,
       'emergency_link',
       NEW.sesion_id,
       NEW.es_emergencia
     ) THEN
    RAISE EXCEPTION 'Solo el docente asignado puede crear un registro de enlace'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.vigente THEN
    SELECT s.curso_id, s.inicio_programado, s.fin_programado, s.estado
      INTO v_course_id, v_start, v_end, v_state
      FROM public.sesion s WHERE s.id = NEW.sesion_id;

    v_lock_minutes := public.get_parameter_integer('ventana_bloqueo_min', 30);
    IF NEW.es_emergencia THEN
      IF now() < v_start - make_interval(mins => v_lock_minutes)
         OR now() > v_end
         OR v_state IN ('finalizada', 'cancelada') THEN
        RAISE EXCEPTION 'El cambio de emergencia solo se permite durante la ventana de bloqueo o la sesion'
          USING ERRCODE = 'check_violation';
      END IF;

      PERFORM pg_advisory_xact_lock(hashtextextended(NEW.creado_por, 0));
      v_emergency_limit := public.get_parameter_integer('emergencia_max', 2);
      v_emergency_window := public.get_parameter_integer('emergencia_ventana_min', 10);
      SELECT count(*) INTO v_emergency_count
      FROM public.enlace_sesion l
      WHERE l.creado_por = NEW.creado_por
        AND l.es_emergencia
        AND l.creado_en > now() - make_interval(mins => v_emergency_window);
      IF v_emergency_count >= v_emergency_limit THEN
        RAISE EXCEPTION 'Se alcanzo el limite de cambios de emergencia por docente'
          USING ERRCODE = 'check_violation';
      END IF;
    ELSIF now() >= v_start - make_interval(mins => v_lock_minutes)
       OR v_state IN ('finalizada', 'cancelada') THEN
      RAISE EXCEPTION 'El enlace no se puede editar dentro de la ventana de bloqueo'
        USING ERRCODE = 'check_violation';
    END IF;

    UPDATE public.enlace_sesion
    SET vigente = false
    WHERE sesion_id = NEW.sesion_id AND vigente;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_link_history()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.vigente AND NOT NEW.vigente
     AND (to_jsonb(OLD) - 'vigente') = (to_jsonb(NEW) - 'vigente') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'El historial de enlaces es inmutable; solo puede retirarse su vigencia'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS link_rotate_trg ON public.enlace_sesion;
CREATE TRIGGER link_rotate_trg
BEFORE INSERT ON public.enlace_sesion
FOR EACH ROW EXECUTE FUNCTION public.rotate_current_link();

DROP TRIGGER IF EXISTS link_history_update_trg ON public.enlace_sesion;
CREATE TRIGGER link_history_update_trg
BEFORE UPDATE ON public.enlace_sesion
FOR EACH ROW EXECUTE FUNCTION public.protect_link_history();

DROP TRIGGER IF EXISTS link_history_delete_trg ON public.enlace_sesion;
CREATE TRIGGER link_history_delete_trg
BEFORE DELETE ON public.enlace_sesion
FOR EACH ROW EXECUTE FUNCTION public.reject_immutable_delete();

COMMIT;
