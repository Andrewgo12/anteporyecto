-- Instalador SQL consolidado de la plataforma de clases virtuales.
-- Compatible con una base PostgreSQL vacia o con la base Better Auth/Drizzle descrita en el repositorio.
-- Ejecutar con un usuario propietario de la base y permisos para crear extensiones.
-- No crea la base de datos ni usuarios de acceso a PostgreSQL.
-- Revise y respalde cualquier base con datos antes de aplicar cambios.
-- Las fotografias y su consentimiento se excluyen deliberadamente del piloto.

-- ===== 001_auth_and_foundation.sql =====
-- Esquema PostgreSQL para la plataforma de clases virtuales.
-- Ejecutar este archivo primero sobre la base aulasBd.
-- Compatible con las tablas de Better Auth que ya usa la aplicacion.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.reject_immutable_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Este historial es inmutable; no se permiten eliminaciones'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DO $$
BEGIN
  CREATE TYPE public.app_role AS ENUM (
    'estudiante',
    'docente',
    'administrativo',
    'admin'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE TABLE IF NOT EXISTS public."user" (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role public.app_role NOT NULL DEFAULT 'estudiante',
  "emailVerified" boolean NOT NULL DEFAULT false,
  image text,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now(),
  estado text NOT NULL DEFAULT 'por_activar',
  debe_cambiar_contrasena boolean NOT NULL DEFAULT false,
  intentos_fallidos smallint NOT NULL DEFAULT 0,
  bloqueado_hasta timestamptz,
  ultimo_acceso timestamptz,
  CONSTRAINT user_estado_check
    CHECK (estado IN ('por_activar', 'activo', 'inactivo', 'bloqueado')),
  CONSTRAINT user_intentos_check CHECK (intentos_fallidos >= 0),
  CONSTRAINT user_email_lower_check CHECK (email = lower(email))
);

ALTER TABLE public."user"
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'por_activar',
  ADD COLUMN IF NOT EXISTS debe_cambiar_contrasena boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS intentos_fallidos smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bloqueado_hasta timestamptz,
  ADD COLUMN IF NOT EXISTS ultimo_acceso timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS user_email_lower_uq
  ON public."user" (lower(email));
CREATE INDEX IF NOT EXISTS user_role_state_idx
  ON public."user" (role, estado);

CREATE OR REPLACE FUNCTION public.normalize_user_email()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.email := lower(btrim(NEW.email));
  NEW."updatedAt" := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS user_normalize_email_trg ON public."user";
CREATE TRIGGER user_normalize_email_trg
BEFORE INSERT OR UPDATE OF email ON public."user"
FOR EACH ROW EXECUTE FUNCTION public.normalize_user_email();

CREATE TABLE IF NOT EXISTS public.account (
  id text PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamp,
  "refreshTokenExpiresAt" timestamp,
  scope text,
  password text,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS account_user_id_idx ON public.account ("userId");

CREATE TABLE IF NOT EXISTS public.session (
  id text PRIMARY KEY,
  "expiresAt" timestamp NOT NULL,
  token text NOT NULL UNIQUE,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS session_user_id_idx ON public.session ("userId");
CREATE INDEX IF NOT EXISTS session_expiry_idx ON public.session ("expiresAt");

CREATE TABLE IF NOT EXISTS public.verification (
  id text PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  "expiresAt" timestamp NOT NULL,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS verification_identifier_idx
  ON public.verification (identifier);
CREATE INDEX IF NOT EXISTS verification_expiry_idx
  ON public.verification ("expiresAt");

-- Sesion reforzada del dominio: el token de renovacion se almacena como hash.
CREATE TABLE IF NOT EXISTS public.sesion_autenticacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  hash_token_renovacion char(64) NOT NULL UNIQUE,
  dispositivo varchar(150),
  creado_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  familia_id uuid NOT NULL DEFAULT gen_random_uuid(),
  huella_dispositivo char(64),
  ultimo_uso_en timestamptz,
  revocado_en timestamptz,
  CONSTRAINT auth_session_hash_check
    CHECK (hash_token_renovacion ~ '^[0-9a-f]{64}$'),
  CONSTRAINT auth_session_fingerprint_check
    CHECK (huella_dispositivo IS NULL OR huella_dispositivo ~ '^[0-9a-f]{64}$'),
  CONSTRAINT auth_session_expiry_check CHECK (expira_en > creado_en)
);

CREATE INDEX IF NOT EXISTS auth_session_user_active_idx
  ON public.sesion_autenticacion (usuario_id, expira_en)
  WHERE revocado_en IS NULL;
CREATE INDEX IF NOT EXISTS auth_session_family_idx
  ON public.sesion_autenticacion (familia_id);

CREATE OR REPLACE FUNCTION public.enforce_auth_session_limit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_limit integer;
  v_active bigint;
BEGIN
  IF NEW.revocado_en IS NOT NULL THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.usuario_id, 0));
  v_limit := public.get_parameter_integer('max_sesiones_activas', 2);
  SELECT count(*) INTO v_active
  FROM public.sesion_autenticacion s
  WHERE s.usuario_id = NEW.usuario_id
    AND s.revocado_en IS NULL
    AND s.expira_en > now()
    AND s.id <> NEW.id;
  IF v_active >= v_limit THEN
    RAISE EXCEPTION 'El usuario ya tiene el maximo de sesiones activas'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS auth_session_limit_trg ON public.sesion_autenticacion;
CREATE TRIGGER auth_session_limit_trg
BEFORE INSERT OR UPDATE OF usuario_id, revocado_en, expira_en
ON public.sesion_autenticacion
FOR EACH ROW EXECUTE FUNCTION public.enforce_auth_session_limit();

CREATE TABLE IF NOT EXISTS public.recuperacion_contrasena (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  hash_token char(64) NOT NULL UNIQUE,
  expira_en timestamptz NOT NULL,
  tipo varchar(12) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  usado_en timestamptz,
  CONSTRAINT recovery_hash_check CHECK (hash_token ~ '^[0-9a-f]{64}$'),
  CONSTRAINT recovery_type_check CHECK (tipo IN ('recuperacion', 'activacion')),
  CONSTRAINT recovery_expiry_check CHECK (expira_en > creado_en)
);

CREATE INDEX IF NOT EXISTS recovery_user_expiry_idx
  ON public.recuperacion_contrasena (usuario_id, expira_en)
  WHERE usado_en IS NULL;

CREATE OR REPLACE FUNCTION public.set_recovery_expiry()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.usado_en IS NULL THEN
    NEW.creado_en := coalesce(NEW.creado_en, now());
    NEW.expira_en := NEW.creado_en + CASE
      WHEN NEW.tipo = 'activacion' THEN make_interval(days =>
        public.get_parameter_integer('vigencia_activacion_dias', 7))
      ELSE interval '30 minutes'
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS recovery_expiry_trg ON public.recuperacion_contrasena;
CREATE TRIGGER recovery_expiry_trg
BEFORE INSERT ON public.recuperacion_contrasena
FOR EACH ROW EXECUTE FUNCTION public.set_recovery_expiry();

CREATE OR REPLACE FUNCTION public.protect_recovery_token()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.usado_en IS NULL AND NEW.usado_en IS NOT NULL
     AND (to_jsonb(OLD) - 'usado_en') = (to_jsonb(NEW) - 'usado_en') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Un token de recuperacion solo puede marcarse como usado una vez'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS recovery_token_update_trg ON public.recuperacion_contrasena;
CREATE TRIGGER recovery_token_update_trg
BEFORE UPDATE ON public.recuperacion_contrasena
FOR EACH ROW EXECUTE FUNCTION public.protect_recovery_token();

DROP TRIGGER IF EXISTS recovery_token_delete_trg ON public.recuperacion_contrasena;
CREATE OR REPLACE FUNCTION public.delete_expired_recovery_token()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.expira_en <= clock_timestamp() THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'No se puede borrar un token de recuperacion vigente'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER recovery_token_delete_trg
BEFORE DELETE ON public.recuperacion_contrasena
FOR EACH ROW EXECUTE FUNCTION public.delete_expired_recovery_token();

CREATE TABLE IF NOT EXISTS public.parametro_sistema (
  clave varchar(40) PRIMARY KEY,
  valor varchar(100) NOT NULL,
  descripcion varchar(200) NOT NULL,
  actualizado_por text REFERENCES public."user"(id) ON DELETE SET NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.get_parameter_integer(
  p_key text,
  p_default integer
)
RETURNS integer
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_value text;
BEGIN
  SELECT valor INTO v_value
  FROM public.parametro_sistema
  WHERE clave = p_key;
  IF NOT FOUND OR v_value !~ '^[0-9]+$' THEN
    RETURN p_default;
  END IF;
  RETURN v_value::integer;
END;
$$;

-- Los programas se identifican con el mismo codigo textual guardado en curso
-- durante el MVP, que deliberadamente no crea todavia catalogos academicos.
CREATE TABLE IF NOT EXISTS public.admin_scope (
  user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  program_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, program_id),
  CONSTRAINT admin_scope_program_nonempty CHECK (btrim(program_id) <> '')
);

CREATE INDEX IF NOT EXISTS admin_scope_program_idx
  ON public.admin_scope (program_id, user_id);

CREATE OR REPLACE FUNCTION public.validate_admin_scope_role()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public."user" u
    WHERE u.id = NEW.user_id AND u.role = 'administrativo'
  ) THEN
    RAISE EXCEPTION 'El ambito por programa solo se asigna a usuarios administrativos'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admin_scope_role_trg ON public.admin_scope;
CREATE TRIGGER admin_scope_role_trg
BEFORE INSERT OR UPDATE ON public.admin_scope
FOR EACH ROW EXECUTE FUNCTION public.validate_admin_scope_role();

-- Compatibilidad temporal con la API de demostracion actualmente presente.
-- Debe retirarse cuando los modulos genericos sean sustituidos por tablas reales.
CREATE TABLE IF NOT EXISTS public.aula_admin_module_data (
  module_id text NOT NULL,
  user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (module_id, user_id),
  CONSTRAINT admin_module_rows_array_check CHECK (jsonb_typeof(rows) = 'array')
);

COMMIT;

-- ===== 002_courses_sessions_and_links.sql =====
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

-- ===== 003_attendance_and_verification.sql =====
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

-- ===== 004_verification_attempts.sql =====
-- Intentos idempotentes, controles de ventana y rutinas de cierre de asistencia.

BEGIN;

CREATE TABLE IF NOT EXISTS public.intento_verificacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asistencia_id uuid NOT NULL REFERENCES public.asistencia(id) ON DELETE RESTRICT,
  pregunta_id uuid NOT NULL REFERENCES public.pregunta_verificacion(id) ON DELETE RESTRICT,
  numero_intento smallint NOT NULL,
  abierto_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  opcion_id text,
  respondido_en timestamptz,
  resultado varchar(10),
  pregunta_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  sesion_auth_id uuid NOT NULL
    REFERENCES public.sesion_autenticacion(id) ON DELETE RESTRICT,
  clave_idempotencia uuid NOT NULL UNIQUE,
  CONSTRAINT attempt_number_check CHECK (numero_intento BETWEEN 1 AND 2),
  CONSTRAINT attempt_result_check
    CHECK (resultado IS NULL OR resultado IN ('correcto', 'incorrecto', 'vencido')),
  CONSTRAINT attempt_time_check CHECK (vence_en > abierto_en),
  CONSTRAINT attempt_snapshot_check
    CHECK (jsonb_typeof(pregunta_snapshot) = 'object'),
  CONSTRAINT attempt_per_attendance_uq UNIQUE (asistencia_id, numero_intento)
);

CREATE INDEX IF NOT EXISTS attempt_expiry_idx
  ON public.intento_verificacion (vence_en)
  WHERE resultado IS NULL;
CREATE INDEX IF NOT EXISTS attempt_question_idx
  ON public.intento_verificacion (pregunta_id, abierto_en);

CREATE OR REPLACE FUNCTION public.validate_verification_attempt()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_attendance public.asistencia%ROWTYPE;
  v_auth_user text;
  v_course_id uuid;
  v_window integer;
  v_option jsonb;
  v_session_state text;
  v_verification_closed timestamptz;
  v_is_submission boolean;
  v_session_params jsonb;
  v_retry_limit integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_is_submission := NEW.opcion_id IS DISTINCT FROM OLD.opcion_id
      OR NEW.respondido_en IS DISTINCT FROM OLD.respondido_en;
    IF OLD.resultado IS NOT NULL
       OR NEW.asistencia_id <> OLD.asistencia_id
       OR NEW.pregunta_id <> OLD.pregunta_id
       OR NEW.numero_intento <> OLD.numero_intento
       OR NEW.pregunta_snapshot <> OLD.pregunta_snapshot
       OR NEW.sesion_auth_id <> OLD.sesion_auth_id
       OR NEW.clave_idempotencia <> OLD.clave_idempotencia
       OR NEW.abierto_en <> OLD.abierto_en
       OR NEW.vence_en <> OLD.vence_en THEN
      RAISE EXCEPTION 'El intento es inmutable despues de responderse'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.opcion_id IS NOT DISTINCT FROM OLD.opcion_id
       AND NEW.respondido_en IS NOT DISTINCT FROM OLD.respondido_en THEN
      RAISE EXCEPTION 'La respuesta del intento no contiene cambios'
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.resultado := NULL;
    NEW.respondido_en := NULL;
  ELSE
    IF NEW.resultado IS NOT NULL OR NEW.respondido_en IS NOT NULL THEN
      RAISE EXCEPTION 'Un intento nuevo debe iniciar sin respuesta'
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT * INTO v_attendance
    FROM public.asistencia WHERE id = NEW.asistencia_id FOR UPDATE;
    IF NOT FOUND OR v_attendance.estado <> 'pendiente' THEN
      RAISE EXCEPTION 'El intento requiere una asistencia pendiente'
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT s.curso_id INTO v_course_id
    FROM public.sesion s WHERE s.id = v_attendance.sesion_id;
    SELECT s.estado, s.verificacion_cerrada_en, s.parametros_congelados
      INTO v_session_state, v_verification_closed, v_session_params
      FROM public.sesion s WHERE s.id = v_attendance.sesion_id;
    IF v_session_state <> 'en_curso' OR v_verification_closed IS NOT NULL
       OR NOT EXISTS (
         SELECT 1 FROM public.sesion s
         WHERE s.id = v_attendance.sesion_id
           AND s.verificacion_abierta_en IS NOT NULL
           AND clock_timestamp() >= s.verificacion_abierta_en
       ) THEN
      RAISE EXCEPTION 'La verificacion no esta abierta'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.pregunta_verificacion q
      WHERE q.id = NEW.pregunta_id AND q.curso_id = v_course_id AND q.activa
    ) THEN
      RAISE EXCEPTION 'La pregunta no pertenece al curso o no esta activa'
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT s.usuario_id INTO v_auth_user
    FROM public.sesion_autenticacion s
    WHERE s.id = NEW.sesion_auth_id
      AND s.revocado_en IS NULL
      AND s.expira_en > now();
    IF v_auth_user IS DISTINCT FROM v_attendance.estudiante_id THEN
      RAISE EXCEPTION 'La sesion autenticada no pertenece al estudiante'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NEW.numero_intento = 2 AND NOT EXISTS (
      SELECT 1 FROM public.intento_verificacion first_attempt
      WHERE first_attempt.asistencia_id = NEW.asistencia_id
        AND first_attempt.numero_intento = 1
        AND first_attempt.resultado IN ('incorrecto', 'vencido')
        AND first_attempt.pregunta_id <> NEW.pregunta_id
    ) THEN
      RAISE EXCEPTION 'El segundo intento requiere un primer fallo y otra pregunta'
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT coalesce(valor::integer, 180) INTO v_window
    FROM public.parametro_sistema
    WHERE clave = 'ventana_pregunta_seg';
    v_window := coalesce(
      nullif(v_session_params->>'ventana_pregunta_seg', '')::integer,
      v_window,
      180
    );
    v_retry_limit := coalesce(
      nullif(v_session_params->>'reintentos_verificacion', '')::integer,
      public.get_parameter_integer('reintentos_verificacion', 1)
    );
    IF NEW.numero_intento > v_retry_limit + 1 THEN
      RAISE EXCEPTION 'Se supero el numero de intentos permitido'
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.abierto_en := clock_timestamp();
    NEW.vence_en := NEW.abierto_en + make_interval(secs => v_window);
    SELECT jsonb_build_object(
      'id', q.id,
      'enunciado', q.enunciado,
      'opciones', q.opciones,
      'version', q.version
    ) INTO NEW.pregunta_snapshot
    FROM public.pregunta_verificacion q
    WHERE q.id = NEW.pregunta_id;
    v_is_submission := false;
  END IF;

  IF v_is_submission THEN
    IF clock_timestamp() >= NEW.vence_en THEN
      NEW.opcion_id := NULL;
      NEW.respondido_en := NULL;
      NEW.resultado := 'vencido';
    ELSE
      IF NEW.opcion_id IS NULL THEN
        RAISE EXCEPTION 'Debe indicar una opcion antes de que venza el intento'
          USING ERRCODE = 'check_violation';
      END IF;
      SELECT value INTO v_option
      FROM jsonb_array_elements(NEW.pregunta_snapshot->'opciones')
      WHERE value->>'id' = NEW.opcion_id;
      IF v_option IS NULL THEN
        RAISE EXCEPTION 'La opcion elegida no pertenece a la pregunta'
          USING ERRCODE = 'check_violation';
      END IF;
      NEW.respondido_en := clock_timestamp();
      NEW.resultado := CASE
        WHEN coalesce((v_option->>'correcta')::boolean, false) THEN 'correcto'
        ELSE 'incorrecto'
      END;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS attempt_validate_trg ON public.intento_verificacion;
CREATE TRIGGER attempt_validate_trg
BEFORE INSERT OR UPDATE ON public.intento_verificacion
FOR EACH ROW EXECUTE FUNCTION public.validate_verification_attempt();

CREATE OR REPLACE FUNCTION public.apply_verification_result()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.resultado = 'correcto' THEN
    UPDATE public.asistencia
    SET estado = 'verificada', verificada_en = NEW.respondido_en
    WHERE id = NEW.asistencia_id AND estado = 'pendiente';
  ELSIF NEW.resultado IN ('incorrecto', 'vencido') AND NEW.numero_intento = 2 THEN
    UPDATE public.asistencia
    SET estado = 'incompleta'
    WHERE id = NEW.asistencia_id AND estado = 'pendiente';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS attempt_result_attendance_trg ON public.intento_verificacion;
CREATE TRIGGER attempt_result_attendance_trg
AFTER UPDATE ON public.intento_verificacion
FOR EACH ROW
WHEN (OLD.resultado IS DISTINCT FROM NEW.resultado)
EXECUTE FUNCTION public.apply_verification_result();

CREATE OR REPLACE FUNCTION public.expire_verification_attempt(
  p_attempt_id uuid
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.intento_verificacion
  SET respondido_en = clock_timestamp()
  WHERE id = p_attempt_id
    AND resultado IS NULL
    AND vence_en <= clock_timestamp();
END;
$$;

COMMIT;

-- ===== 005_attendance_workflows.sql =====
-- Rutinas de entrada, apertura/cierre de verificacion y cierre de sesion.

BEGIN;

CREATE OR REPLACE FUNCTION public.register_attendance_entry(
  p_session_id uuid,
  p_student_id text
)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  v_session public.sesion%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_id uuid;
  v_course_id uuid;
BEGIN
  IF NOT public.user_has_role(p_student_id, 'estudiante') THEN
    RAISE EXCEPTION 'Se requiere una cuenta activa de estudiante'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_session
  FROM public.sesion WHERE id = p_session_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La sesion no existe' USING ERRCODE = 'no_data_found';
  END IF;
  v_course_id := v_session.curso_id;

  IF v_now < v_session.inicio_programado - interval '10 minutes'
     OR v_now > v_session.fin_programado
     OR v_session.estado IN ('finalizada', 'cancelada') THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.inscripcion i
    WHERE i.curso_id = v_course_id
      AND i.estudiante_id = p_student_id
      AND i.estado = 'activa'
  ) THEN
    RAISE EXCEPTION 'El estudiante no esta matriculado en el curso'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  INSERT INTO public.asistencia (sesion_id, estudiante_id, ingreso_en, tarde)
  VALUES (
    p_session_id,
    p_student_id,
    v_now,
    v_now > v_session.inicio_programado
      + make_interval(mins => public.get_parameter_integer('minutos_tarde', 15))
  )
  ON CONFLICT (sesion_id, estudiante_id) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT id INTO v_id
    FROM public.asistencia
    WHERE sesion_id = p_session_id AND estudiante_id = p_student_id;
  END IF;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.open_session_verification(
  p_session_id uuid,
  p_teacher_id text
)
RETURNS timestamptz
LANGUAGE plpgsql
AS $$
DECLARE
  v_course_id uuid;
  v_opened timestamptz;
  v_min_questions integer;
  v_count integer;
BEGIN
  SELECT s.curso_id INTO v_course_id
  FROM public.sesion s
  JOIN public.curso c ON c.id = s.curso_id
  WHERE s.id = p_session_id
    AND public.course_staff_can(
      s.curso_id, p_teacher_id, 'open_verification', p_session_id
    )
    AND s.estado = 'en_curso'
    AND s.verificacion_abierta_en IS NULL
    AND s.verificacion_cerrada_en IS NULL
  FOR UPDATE OF s;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La sesion no existe, no esta activa o no pertenece al docente'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_min_questions := public.get_parameter_integer('preguntas_minimas', 3);
  SELECT count(*) INTO v_count
  FROM public.pregunta_verificacion
  WHERE curso_id = v_course_id AND activa;
  IF v_count < v_min_questions THEN
    RAISE EXCEPTION 'Se requieren al menos % preguntas activas', v_min_questions
      USING ERRCODE = 'check_violation';
  END IF;

  v_opened := clock_timestamp();
  UPDATE public.sesion
  SET verificacion_abierta_en = v_opened,
      parametros_congelados = jsonb_build_object(
        'ventana_pregunta_seg', public.get_parameter_integer('ventana_pregunta_seg', 180),
        'reintentos_verificacion', public.get_parameter_integer('reintentos_verificacion', 1),
        'preguntas_minimas', v_min_questions
      )
  WHERE id = p_session_id;
  RETURN v_opened;
END;
$$;

CREATE OR REPLACE FUNCTION public.close_session_verification(
  p_session_id uuid,
  p_teacher_id text
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.sesion s
  SET verificacion_cerrada_en = clock_timestamp()
  FROM public.curso c
  WHERE s.id = p_session_id
    AND c.id = s.curso_id
    AND public.course_staff_can(
      s.curso_id, p_teacher_id, 'open_verification', p_session_id
    )
    AND s.verificacion_abierta_en IS NOT NULL
    AND s.verificacion_cerrada_en IS NULL
    AND s.estado = 'en_curso';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La verificacion no esta abierta o el docente no tiene acceso'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.asistencia
  SET estado = 'incompleta'
  WHERE sesion_id = p_session_id AND estado = 'pendiente';
END;
$$;

CREATE OR REPLACE FUNCTION public.close_session_attendance(
  p_session_id uuid
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_session public.sesion%ROWTYPE;
BEGIN
  SELECT * INTO v_session
  FROM public.sesion WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND OR clock_timestamp() < v_session.fin_programado THEN
    RAISE EXCEPTION 'La sesion no existe o aun no llega su hora de cierre'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.sesion
  SET estado = 'finalizada',
      verificacion_cerrada_en = coalesce(verificacion_cerrada_en, clock_timestamp())
  WHERE id = p_session_id AND estado <> 'cancelada';

  UPDATE public.asistencia
  SET estado = 'incompleta'
  WHERE sesion_id = p_session_id AND estado = 'pendiente';

  INSERT INTO public.asistencia (sesion_id, estudiante_id, estado)
  SELECT p_session_id, i.estudiante_id, 'ausente'
  FROM public.inscripcion i
  WHERE i.curso_id = v_session.curso_id
    AND i.estado = 'activa'
  ON CONFLICT (sesion_id, estudiante_id) DO NOTHING;
END;
$$;

COMMIT;

-- ===== 006_academic_mvp.sql =====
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

-- ===== 007_audit_and_parameters.sql =====
-- Auditoria append-only, cadena de hashes, parametros y cambios de ambito.

BEGIN;

CREATE TABLE IF NOT EXISTS public.auditoria (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id text,
  accion varchar(40) NOT NULL,
  entidad varchar(40) NOT NULL,
  entidad_id varchar(40) NOT NULL,
  datos_antes jsonb,
  datos_despues jsonb,
  ip inet,
  curso_id uuid REFERENCES public.curso(id) ON DELETE RESTRICT,
  hash_previo char(64) NOT NULL DEFAULT repeat('0', 64),
  hash_actual char(64) NOT NULL DEFAULT repeat('0', 64),
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_entity_created_idx
  ON public.auditoria (entidad, creado_en DESC);
CREATE INDEX IF NOT EXISTS audit_course_created_idx
  ON public.auditoria (curso_id, creado_en DESC);

CREATE OR REPLACE FUNCTION public.chain_audit_hash()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_previous char(64);
  v_lock_key bigint;
  v_payload jsonb;
BEGIN
  v_lock_key := hashtextextended(coalesce(NEW.curso_id::text, 'global'), 0);
  PERFORM pg_advisory_xact_lock(v_lock_key);
  NEW.creado_en := clock_timestamp();
  IF NEW.ip IS NOT NULL THEN
    NEW.ip := set_masklen(NEW.ip, CASE family(NEW.ip) WHEN 4 THEN 24 ELSE 64 END);
  END IF;

  SELECT hash_actual INTO v_previous
  FROM public.auditoria
  WHERE curso_id IS NOT DISTINCT FROM NEW.curso_id
  ORDER BY creado_en DESC, id DESC
  LIMIT 1;

  NEW.hash_previo := coalesce(v_previous, repeat('0', 64));
  v_payload := jsonb_build_object(
    'id', NEW.id,
    'usuario_id', NEW.usuario_id,
    'accion', NEW.accion,
    'entidad', NEW.entidad,
    'entidad_id', NEW.entidad_id,
    'datos_antes', NEW.datos_antes,
    'datos_despues', NEW.datos_despues,
    'curso_id', NEW.curso_id,
    'creado_en', NEW.creado_en,
    'hash_previo', NEW.hash_previo
  );
  NEW.hash_actual := encode(digest(convert_to(v_payload::text, 'UTF8'), 'sha256'), 'hex');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.ip IS NOT NULL
     AND NEW.ip IS NULL
     AND OLD.creado_en <= now() - interval '90 days'
     AND (to_jsonb(OLD) - 'ip') = (to_jsonb(NEW) - 'ip') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'La auditoria es inmutable; solo permite borrar la IP tras 90 dias'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS audit_chain_trg ON public.auditoria;
CREATE TRIGGER audit_chain_trg
BEFORE INSERT ON public.auditoria
FOR EACH ROW EXECUTE FUNCTION public.chain_audit_hash();

DROP TRIGGER IF EXISTS audit_update_guard_trg ON public.auditoria;
CREATE TRIGGER audit_update_guard_trg
BEFORE UPDATE ON public.auditoria
FOR EACH ROW EXECUTE FUNCTION public.reject_audit_mutation();
DROP TRIGGER IF EXISTS audit_delete_guard_trg ON public.auditoria;
CREATE TRIGGER audit_delete_guard_trg
BEFORE DELETE ON public.auditoria
FOR EACH ROW EXECUTE FUNCTION public.reject_audit_mutation();
REVOKE UPDATE, DELETE ON public.auditoria FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.write_audit_event(
  p_user_id text,
  p_action text,
  p_entity text,
  p_entity_id text,
  p_before jsonb,
  p_after jsonb,
  p_course_id uuid DEFAULT NULL,
  p_ip inet DEFAULT NULL
)
RETURNS void
LANGUAGE sql
AS $$
  INSERT INTO public.auditoria (
    usuario_id, accion, entidad, entidad_id,
    datos_antes, datos_despues, curso_id, ip
  )
  VALUES (
    p_user_id, left(p_action, 40), left(p_entity, 40), left(p_entity_id, 40),
    p_before, p_after, p_course_id, p_ip
  );
$$;

CREATE OR REPLACE FUNCTION public.audit_link_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_course_id uuid;
BEGIN
  SELECT curso_id INTO v_course_id FROM public.sesion WHERE id = NEW.sesion_id;
  PERFORM public.write_audit_event(
    NEW.creado_por,
    CASE WHEN NEW.es_emergencia THEN 'enlace_emergencia' ELSE 'enlace_publicado' END,
    'enlace_sesion',
    NEW.id::text,
    NULL,
    jsonb_build_object(
      'sesion_id', NEW.sesion_id,
      'plataforma', NEW.plataforma,
      'vigente', NEW.vigente,
      'es_emergencia', NEW.es_emergencia,
      'motivo', NEW.motivo
    ),
    v_course_id
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_link_insert_trg ON public.enlace_sesion;
CREATE TRIGGER audit_link_insert_trg
AFTER INSERT ON public.enlace_sesion
FOR EACH ROW EXECUTE FUNCTION public.audit_link_insert();

CREATE OR REPLACE FUNCTION public.audit_attendance_confirmation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_course_id uuid;
BEGIN
  IF NEW.estado = 'confirmada_docente' AND OLD.estado IS DISTINCT FROM NEW.estado THEN
    SELECT curso_id INTO v_course_id FROM public.sesion WHERE id = NEW.sesion_id;
    PERFORM public.write_audit_event(
      NEW.confirmada_por,
      'confirmar_asistencia',
      'asistencia',
      NEW.id::text,
      jsonb_build_object('estado', OLD.estado),
      jsonb_build_object('estado', NEW.estado, 'motivo', NEW.motivo_confirmacion),
      v_course_id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_attendance_confirmation_trg ON public.asistencia;
CREATE TRIGGER audit_attendance_confirmation_trg
AFTER UPDATE ON public.asistencia
FOR EACH ROW EXECUTE FUNCTION public.audit_attendance_confirmation();

CREATE OR REPLACE FUNCTION public.audit_role_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_actor text;
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    v_actor := nullif(current_setting('app.actor_id', true), '');
    PERFORM public.write_audit_event(
      v_actor,
      'cambiar_rol',
      'usuario',
      NEW.id,
      jsonb_build_object('rol', OLD.role, 'estado', OLD.estado),
      jsonb_build_object('rol', NEW.role, 'estado', NEW.estado)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_role_change_trg ON public."user";
CREATE TRIGGER audit_role_change_trg
AFTER UPDATE OF role ON public."user"
FOR EACH ROW EXECUTE FUNCTION public.audit_role_change();

CREATE OR REPLACE FUNCTION public.audit_parameter_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_old := NULL;
    v_new := jsonb_build_object('clave', NEW.clave, 'valor', NEW.valor);
  ELSE
    v_old := jsonb_build_object('clave', OLD.clave, 'valor', OLD.valor);
    v_new := jsonb_build_object('clave', NEW.clave, 'valor', NEW.valor);
  END IF;
  PERFORM public.write_audit_event(
    NEW.actualizado_por,
    'cambiar_parametro',
    'parametro_sistema',
    NEW.clave,
    v_old,
    v_new
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_parameter_change_trg ON public.parametro_sistema;
CREATE TRIGGER audit_parameter_change_trg
AFTER INSERT OR UPDATE ON public.parametro_sistema
FOR EACH ROW EXECUTE FUNCTION public.audit_parameter_change();

CREATE OR REPLACE FUNCTION public.audit_admin_scope_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id text;
  v_program_id text;
  v_actor text;
  v_before jsonb;
  v_after jsonb;
BEGIN
  v_actor := nullif(current_setting('app.actor_id', true), '');
  IF TG_OP = 'DELETE' THEN
    v_user_id := OLD.user_id;
    v_program_id := OLD.program_id;
  ELSE
    v_user_id := NEW.user_id;
    v_program_id := NEW.program_id;
  END IF;

  SELECT coalesce(jsonb_agg(program_id ORDER BY program_id), '[]'::jsonb)
    INTO v_after
    FROM public.admin_scope WHERE user_id = v_user_id;
  v_before := v_after;
  IF TG_OP = 'INSERT' THEN
    SELECT coalesce(jsonb_agg(p.program_id ORDER BY p.program_id), '[]'::jsonb)
      INTO v_before
      FROM jsonb_array_elements_text(v_after) AS p(program_id)
      WHERE p.program_id <> v_program_id;
  ELSIF TG_OP = 'DELETE' THEN
    v_before := v_after || to_jsonb(v_program_id);
  ELSIF OLD.program_id <> NEW.program_id THEN
    v_before := (v_after - to_jsonb(NEW.program_id)) || to_jsonb(OLD.program_id);
  END IF;

  PERFORM public.write_audit_event(
    v_actor,
    'cambiar_ambito',
    'admin_scope',
    v_user_id,
    jsonb_build_object('programas', v_before),
    jsonb_build_object('programas', v_after)
  );
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_admin_scope_change_trg ON public.admin_scope;
CREATE TRIGGER audit_admin_scope_change_trg
AFTER INSERT OR UPDATE OR DELETE ON public.admin_scope
FOR EACH ROW EXECUTE FUNCTION public.audit_admin_scope_change();

CREATE OR REPLACE FUNCTION public.clear_scope_after_role_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role <> 'administrativo' THEN
    DELETE FROM public.admin_scope WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clear_scope_after_role_change_trg ON public."user";
CREATE TRIGGER clear_scope_after_role_change_trg
AFTER UPDATE OF role ON public."user"
FOR EACH ROW
WHEN (OLD.role IS DISTINCT FROM NEW.role)
EXECUTE FUNCTION public.clear_scope_after_role_change();

COMMIT;

-- ===== 008_parameter_controls_and_audit_maintenance.sql =====
-- Validacion, auditoria y cambios controlados de parametros del sistema.

BEGIN;

CREATE OR REPLACE FUNCTION public.validate_system_parameter(
  p_key text,
  p_value text
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_num integer;
BEGIN
  IF p_key = 'resumen_dudas_hora' THEN
    RETURN p_value ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$';
  END IF;
  IF p_value !~ '^[0-9]+$' THEN
    RETURN false;
  END IF;
  v_num := p_value::integer;
  RETURN CASE p_key
    WHEN 'ventana_bloqueo_min' THEN v_num BETWEEN 1 AND 180
    WHEN 'ventana_pregunta_seg' THEN v_num BETWEEN 30 AND 600
    WHEN 'reintentos_verificacion' THEN v_num BETWEEN 0 AND 1
    WHEN 'minutos_tarde' THEN v_num BETWEEN 0 AND 120
    WHEN 'capacidad_max_grupo' THEN v_num BETWEEN 1 AND 120
    WHEN 'emergencia_max' THEN v_num BETWEEN 1 AND 10
    WHEN 'emergencia_ventana_min' THEN v_num BETWEEN 1 AND 60
    WHEN 'max_sesiones_activas' THEN v_num BETWEEN 1 AND 5
    WHEN 'intentos_login_max' THEN v_num BETWEEN 1 AND 10
    WHEN 'bloqueo_login_min' THEN v_num BETWEEN 1 AND 60
    WHEN 'vigencia_activacion_dias' THEN v_num BETWEEN 1 AND 30
    WHEN 'max_suscripciones_push' THEN v_num BETWEEN 1 AND 20
    WHEN 'reenvio_correo_min' THEN v_num BETWEEN 1 AND 60
    WHEN 'latido_socket_seg' THEN v_num BETWEEN 5 AND 120
    WHEN 'preguntas_minimas' THEN v_num BETWEEN 3 AND 20
    WHEN 'retencion_auditoria_meses' THEN v_num BETWEEN 1 AND 120
    ELSE false
  END;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_system_parameter(
  p_key text,
  p_value text,
  p_actor_id text
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.user_has_role(p_actor_id, 'admin') THEN
    RAISE EXCEPTION 'Solo el admin global puede modificar parametros del sistema'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.validate_system_parameter(p_key, p_value) THEN
    RAISE EXCEPTION 'Parametro desconocido o valor fuera de rango'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.parametro_sistema (clave, valor, descripcion, actualizado_por)
  VALUES (p_key, p_value, p_key, p_actor_id)
  ON CONFLICT (clave) DO UPDATE
    SET valor = EXCLUDED.valor,
        actualizado_por = EXCLUDED.actualizado_por,
        actualizado_en = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_audit_chains()
RETURNS TABLE (curso_id uuid, auditoria_id bigint, problema text)
LANGUAGE sql
STABLE
AS $$
  WITH ordered AS (
    SELECT
      a.*,
      lag(a.hash_actual) OVER (
        PARTITION BY a.curso_id ORDER BY a.creado_en, a.id
      ) AS hash_anterior_esperado
    FROM public.auditoria a
  ),
  checked AS (
    SELECT
      o.curso_id,
      o.id AS auditoria_id,
      o.hash_previo,
      coalesce(o.hash_anterior_esperado, repeat('0', 64)) AS hash_anterior_esperado,
      o.hash_actual,
      encode(digest(convert_to(jsonb_build_object(
        'id', o.id,
        'usuario_id', o.usuario_id,
        'accion', o.accion,
        'entidad', o.entidad,
        'entidad_id', o.entidad_id,
        'datos_antes', o.datos_antes,
        'datos_despues', o.datos_despues,
        'curso_id', o.curso_id,
        'creado_en', o.creado_en,
        'hash_previo', o.hash_previo
      )::text, 'UTF8'), 'sha256'), 'hex') AS hash_calculado
    FROM ordered o
  )
  SELECT
    c.curso_id,
    c.auditoria_id,
    CASE
      WHEN c.hash_previo <> c.hash_anterior_esperado THEN 'hash_previo_invalido'
      ELSE 'hash_actual_invalido'
    END
  FROM checked c
  WHERE c.hash_previo <> c.hash_anterior_esperado
     OR c.hash_actual <> c.hash_calculado;
$$;

CREATE OR REPLACE FUNCTION public.redact_old_audit_ips()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.auditoria
  SET ip = NULL
  WHERE ip IS NOT NULL
    AND creado_en <= now() - interval '90 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

COMMIT;

-- ===== 009_initial_parameters_and_bootstrap.sql =====
-- Valores iniciales no disputados del Anexo K5/RB.
-- No se insertan usuarios ni contrasenas: el primer administrador se asigna
-- despues de crear su cuenta y verificar su correo institucional.

BEGIN;

CREATE OR REPLACE FUNCTION public.validate_parameter_row()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.validate_system_parameter(NEW.clave, NEW.valor) THEN
    RAISE EXCEPTION 'Parametro desconocido o valor fuera de rango: %', NEW.clave
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS parameter_validate_trg ON public.parametro_sistema;
CREATE TRIGGER parameter_validate_trg
BEFORE INSERT OR UPDATE OF clave, valor ON public.parametro_sistema
FOR EACH ROW EXECUTE FUNCTION public.validate_parameter_row();

INSERT INTO public.parametro_sistema (clave, valor, descripcion)
VALUES
  ('ventana_bloqueo_min', '30', 'Minutos previos al inicio para bloquear cambios ordinarios del enlace'),
  ('ventana_pregunta_seg', '180', 'Duracion de cada intento de verificacion en segundos'),
  ('reintentos_verificacion', '1', 'Reintentos permitidos despues del primer fallo'),
  ('minutos_tarde', '15', 'Minutos posteriores al inicio para marcar ingreso como tarde'),
  ('capacidad_max_grupo', '120', 'Capacidad maxima inicial de un grupo'),
  ('vigencia_activacion_dias', '7', 'Dias de vigencia del enlace de activacion'),
  ('intentos_login_max', '5', 'Intentos fallidos antes del bloqueo de la cuenta'),
  ('bloqueo_login_min', '15', 'Minutos que permanece bloqueada una cuenta'),
  ('resumen_dudas_hora', '07:00', 'Hora local del resumen diario de dudas al docente'),
  ('emergencia_max', '2', 'Cambios de emergencia maximos por docente en la ventana'),
  ('emergencia_ventana_min', '10', 'Ventana en minutos para limitar cambios de emergencia'),
  ('max_suscripciones_push', '5', 'Suscripciones push activas maximas por usuario'),
  ('max_sesiones_activas', '2', 'Sesiones de autenticacion activas por usuario'),
  ('reenvio_correo_min', '5', 'Minutos entre reenvios de activacion o recuperacion'),
  ('latido_socket_seg', '15', 'Intervalo de latido de conexiones en tiempo real'),
  ('preguntas_minimas', '3', 'Preguntas activas requeridas para abrir una verificacion'),
  ('retencion_auditoria_meses', '24', 'Meses de conservacion de auditoria en linea')
ON CONFLICT (clave) DO NOTHING;

-- Bootstrap manual, ejecutar una sola vez cuando exista la cuenta:
-- UPDATE public."user"
-- SET role = 'admin', estado = 'activo', debe_cambiar_contrasena = false
-- WHERE email = lower('correo-institucional-del-admin');
-- Verificar que la consulta afecte exactamente una fila. No guardar aqui
-- contrasenas, tokens ni credenciales de PostgreSQL.

COMMIT;

-- ===== 010_domain_catalogs_and_relations.sql =====
-- Catalogos normalizados, perfiles, ambitos y co-docencia del modelo completo.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS public.rol (
  nombre public.app_role PRIMARY KEY,
  descripcion varchar(120) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.rol (nombre, descripcion) VALUES
  ('estudiante', 'Consulta cursos, clases y registra su asistencia'),
  ('docente', 'Gestiona las sesiones y actividades de sus cursos'),
  ('administrativo', 'Administra los programas de su ambito'),
  ('admin', 'Administrador global con todos los permisos')
ON CONFLICT (nombre) DO UPDATE SET descripcion = EXCLUDED.descripcion;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.user'::regclass
      AND conname = 'user_role_catalog_fk'
  ) THEN
    ALTER TABLE public."user"
      ADD CONSTRAINT user_role_catalog_fk
      FOREIGN KEY (role) REFERENCES public.rol(nombre) ON UPDATE RESTRICT;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.facultad (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre varchar(120) NOT NULL UNIQUE,
  activa boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT faculty_name_check CHECK (length(btrim(nombre)) BETWEEN 1 AND 120)
);

CREATE TABLE IF NOT EXISTS public.programa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facultad_id uuid NOT NULL REFERENCES public.facultad(id) ON DELETE RESTRICT,
  codigo varchar(20) NOT NULL UNIQUE,
  nombre varchar(120) NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT program_name_check CHECK (length(btrim(nombre)) BETWEEN 1 AND 120),
  CONSTRAINT program_code_check CHECK (length(btrim(codigo)) BETWEEN 1 AND 20),
  CONSTRAINT programa_facultad_nombre_uq UNIQUE (facultad_id, nombre)
);

CREATE TABLE IF NOT EXISTS public.materia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programa_id uuid NOT NULL REFERENCES public.programa(id) ON DELETE RESTRICT,
  codigo varchar(20) NOT NULL,
  nombre varchar(120) NOT NULL,
  semestre smallint NOT NULL,
  activa boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subject_term_check CHECK (semestre BETWEEN 1 AND 12),
  CONSTRAINT subject_name_check CHECK (length(btrim(nombre)) BETWEEN 1 AND 120),
  CONSTRAINT materia_programa_codigo_uq UNIQUE (programa_id, codigo),
  CONSTRAINT materia_programa_nombre_uq UNIQUE (programa_id, nombre),
  CONSTRAINT materia_id_programa_uq UNIQUE (id, programa_id)
);

CREATE TABLE IF NOT EXISTS public.periodo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo varchar(10) NOT NULL UNIQUE,
  inicio date NOT NULL,
  fin date NOT NULL,
  estado varchar(10) NOT NULL DEFAULT 'planeado',
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT period_dates_check CHECK (fin >= inicio),
  CONSTRAINT period_state_check CHECK (estado IN ('planeado', 'vigente', 'cerrado')),
  CONSTRAINT period_code_check CHECK (length(btrim(codigo)) BETWEEN 1 AND 10)
);

CREATE INDEX IF NOT EXISTS program_faculty_active_idx
  ON public.programa (facultad_id, activo, nombre);
CREATE INDEX IF NOT EXISTS program_name_search_gin_idx
  ON public.programa USING gin (nombre gin_trgm_ops);
CREATE INDEX IF NOT EXISTS subject_program_term_idx
  ON public.materia (programa_id, semestre, activa);
CREATE INDEX IF NOT EXISTS subject_name_search_gin_idx
  ON public.materia USING gin (nombre gin_trgm_ops);
CREATE INDEX IF NOT EXISTS period_state_dates_idx
  ON public.periodo (estado, inicio, fin);

CREATE TABLE IF NOT EXISTS public.perfil (
  usuario_id text PRIMARY KEY
    REFERENCES public."user"(id) ON DELETE CASCADE,
  nombres varchar(80) NOT NULL,
  apellidos varchar(80) NOT NULL,
  codigo_estudiantil varchar(20),
  programa_id uuid REFERENCES public.programa(id) ON DELETE RESTRICT,
  semestre smallint,
  jornada varchar(10),
  notif_correo boolean NOT NULL DEFAULT true,
  notif_push boolean NOT NULL DEFAULT true,
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  busqueda tsvector GENERATED ALWAYS AS (
    to_tsvector('spanish'::regconfig, coalesce(nombres, '') || ' ' || coalesce(apellidos, ''))
  ) STORED,
  CONSTRAINT profile_name_check CHECK (
    length(btrim(nombres)) BETWEEN 1 AND 80
    AND length(btrim(apellidos)) BETWEEN 1 AND 80
  ),
  CONSTRAINT profile_term_check CHECK (semestre IS NULL OR semestre BETWEEN 1 AND 12),
  CONSTRAINT profile_shift_check CHECK (jornada IS NULL OR jornada IN ('diurna', 'nocturna'))
);

CREATE UNIQUE INDEX IF NOT EXISTS profile_student_code_uq
  ON public.perfil (codigo_estudiantil)
  WHERE codigo_estudiantil IS NOT NULL;
CREATE INDEX IF NOT EXISTS profile_program_idx
  ON public.perfil (programa_id, usuario_id);
CREATE INDEX IF NOT EXISTS profile_search_gin_idx
  ON public.perfil USING gin (busqueda);
CREATE INDEX IF NOT EXISTS user_email_trgm_idx
  ON public."user" USING gin (email gin_trgm_ops);

CREATE OR REPLACE FUNCTION public.validate_profile()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_role public.app_role;
BEGIN
  SELECT role INTO v_role FROM public."user" WHERE id = NEW.usuario_id;
  IF NEW.codigo_estudiantil IS NOT NULL AND v_role <> 'estudiante' THEN
    RAISE EXCEPTION 'El codigo estudiantil solo pertenece a perfiles de estudiante'
      USING ERRCODE = 'check_violation';
  END IF;
  IF v_role <> 'estudiante' AND (NEW.semestre IS NOT NULL OR NEW.jornada IS NOT NULL) THEN
    RAISE EXCEPTION 'Semestre y jornada academica solo aplican a estudiantes'
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profile_validate_trg ON public.perfil;
CREATE TRIGGER profile_validate_trg
BEFORE INSERT OR UPDATE ON public.perfil
FOR EACH ROW EXECUTE FUNCTION public.validate_profile();

CREATE TABLE IF NOT EXISTS public.ambito_administrativo (
  usuario_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  programa_id uuid NOT NULL REFERENCES public.programa(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, programa_id)
);

CREATE INDEX IF NOT EXISTS administrative_scope_program_idx
  ON public.ambito_administrativo (programa_id, usuario_id);

CREATE OR REPLACE FUNCTION public.validate_administrative_scope()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.user_has_role(NEW.usuario_id, 'administrativo') THEN
    RAISE EXCEPTION 'El ambito por programa solo se asigna a un administrativo activo'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS administrative_scope_validate_trg
  ON public.ambito_administrativo;
CREATE TRIGGER administrative_scope_validate_trg
BEFORE INSERT OR UPDATE ON public.ambito_administrativo
FOR EACH ROW EXECUTE FUNCTION public.validate_administrative_scope();

CREATE OR REPLACE FUNCTION public.clear_scope_after_role_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role <> 'administrativo' THEN
    DELETE FROM public.admin_scope WHERE user_id = NEW.id;
    DELETE FROM public.ambito_administrativo WHERE usuario_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_administrative_scope_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id text;
  v_program_id uuid;
  v_actor text;
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_user_id := OLD.usuario_id;
    v_program_id := OLD.programa_id;
    v_actor := coalesce(nullif(current_setting('app.actor_id', true), ''), OLD.usuario_id);
    v_before := to_jsonb(OLD);
  ELSE
    v_user_id := NEW.usuario_id;
    v_program_id := NEW.programa_id;
    v_actor := coalesce(nullif(current_setting('app.actor_id', true), ''), NEW.usuario_id);
    IF TG_OP = 'UPDATE' THEN v_before := to_jsonb(OLD); END IF;
    v_after := to_jsonb(NEW);
  END IF;
  PERFORM public.write_audit_event(
    v_actor, 'cambiar_ambito', 'ambito_administrativo',
    v_user_id || ':' || v_program_id::text,
    v_before, v_after
  );
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS administrative_scope_audit_trg
  ON public.ambito_administrativo;
CREATE TRIGGER administrative_scope_audit_trg
AFTER INSERT OR UPDATE OR DELETE ON public.ambito_administrativo
FOR EACH ROW EXECUTE FUNCTION public.audit_administrative_scope_change();

COMMIT;

-- ===== 011_course_catalog_relations.sql =====
-- Relaciones normalizadas de curso y ámbito administrativo.

BEGIN;

ALTER TABLE public.curso
  ADD COLUMN IF NOT EXISTS programa_id uuid,
  ADD COLUMN IF NOT EXISTS materia_id uuid,
  ADD COLUMN IF NOT EXISTS periodo_id uuid;

INSERT INTO public.facultad (nombre)
SELECT 'Pendiente de clasificar'
WHERE EXISTS (SELECT 1 FROM public.curso)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.programa (facultad_id, codigo, nombre)
SELECT
  f.id,
  'LEGACY-' || substr(md5(lower(btrim(c.programa))), 1, 12),
  min(btrim(c.programa))
FROM public.curso c
CROSS JOIN public.facultad f
WHERE f.nombre = 'Pendiente de clasificar'
GROUP BY f.id, lower(btrim(c.programa))
ON CONFLICT DO NOTHING;

INSERT INTO public.periodo (codigo, inicio, fin, estado)
SELECT DISTINCT
  btrim(c.periodo),
  CASE
    WHEN btrim(c.periodo) ~ '^[0-9]{4}-1$'
      THEN make_date(left(btrim(c.periodo), 4)::integer, 1, 1)
    WHEN btrim(c.periodo) ~ '^[0-9]{4}-2$'
      THEN make_date(left(btrim(c.periodo), 4)::integer, 7, 1)
    ELSE date_trunc('year', current_date::timestamp)::date
  END,
  CASE
    WHEN btrim(c.periodo) ~ '^[0-9]{4}-1$'
      THEN make_date(left(btrim(c.periodo), 4)::integer, 6, 30)
    WHEN btrim(c.periodo) ~ '^[0-9]{4}-2$'
      THEN make_date(left(btrim(c.periodo), 4)::integer, 12, 31)
    ELSE (date_trunc('year', current_date::timestamp) + interval '1 year - 1 day')::date
  END,
  'planeado'
FROM public.curso c
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO public.materia (programa_id, codigo, nombre, semestre)
SELECT
  p.id,
  'LEGACY-' || substr(md5(p.id::text || lower(btrim(c.materia))), 1, 12),
  min(btrim(c.materia)),
  1
FROM public.curso c
JOIN public.programa p ON lower(p.nombre) = lower(btrim(c.programa))
GROUP BY p.id, lower(btrim(c.materia))
ON CONFLICT DO NOTHING;

UPDATE public.curso c
SET programa_id = p.id,
    materia_id = m.id,
    periodo_id = pe.id
FROM public.programa p
JOIN public.materia m ON m.programa_id = p.id
JOIN public.periodo pe ON true
WHERE lower(p.nombre) = lower(btrim(c.programa))
  AND lower(m.nombre) = lower(btrim(c.materia))
  AND pe.codigo = btrim(c.periodo)
  AND (c.programa_id IS NULL OR c.materia_id IS NULL OR c.periodo_id IS NULL);

INSERT INTO public.ambito_administrativo (usuario_id, programa_id)
SELECT s.user_id, p.id
FROM public.admin_scope s
JOIN public.programa p
  ON lower(btrim(s.program_id)) IN (
    lower(btrim(p.nombre)),
    lower(btrim(p.codigo)),
    lower(p.id::text)
  )
WHERE (
  SELECT count(*)
  FROM public.programa candidate
  WHERE lower(btrim(s.program_id)) IN (
    lower(btrim(candidate.nombre)),
    lower(btrim(candidate.codigo)),
    lower(candidate.id::text)
  )
) = 1
ON CONFLICT (usuario_id, programa_id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.curso
    WHERE programa_id IS NULL OR materia_id IS NULL OR periodo_id IS NULL
  ) THEN
    RAISE EXCEPTION 'No se pudieron vincular todos los cursos con sus catalogos';
  END IF;

  ALTER TABLE public.curso
    ALTER COLUMN programa_id SET NOT NULL,
    ALTER COLUMN materia_id SET NOT NULL,
    ALTER COLUMN periodo_id SET NOT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.curso'::regclass AND conname = 'course_program_fk'
  ) THEN
    ALTER TABLE public.curso
      ADD CONSTRAINT course_program_fk
      FOREIGN KEY (programa_id) REFERENCES public.programa(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.curso'::regclass AND conname = 'course_subject_program_fk'
  ) THEN
    ALTER TABLE public.curso
      ADD CONSTRAINT course_subject_program_fk
      FOREIGN KEY (materia_id, programa_id)
      REFERENCES public.materia(id, programa_id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.curso'::regclass AND conname = 'course_period_fk'
  ) THEN
    ALTER TABLE public.curso
      ADD CONSTRAINT course_period_fk
      FOREIGN KEY (periodo_id) REFERENCES public.periodo(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.curso'::regclass AND conname = 'course_catalog_group_uq'
  ) THEN
    ALTER TABLE public.curso
      ADD CONSTRAINT course_catalog_group_uq
      UNIQUE (materia_id, periodo_id, numero_grupo);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS course_program_period_state_idx
  ON public.curso (programa_id, periodo_id, estado, jornada);
CREATE INDEX IF NOT EXISTS course_subject_period_idx
  ON public.curso (materia_id, periodo_id, numero_grupo);
CREATE INDEX IF NOT EXISTS course_creator_idx
  ON public.curso (creado_por, creado_en DESC);

CREATE OR REPLACE FUNCTION public.sync_course_catalog()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_program public.programa%ROWTYPE;
  v_subject public.materia%ROWTYPE;
  v_period public.periodo%ROWTYPE;
BEGIN
  IF NEW.programa_id IS NOT NULL THEN
    SELECT * INTO v_program FROM public.programa WHERE id = NEW.programa_id;
  ELSE
    SELECT * INTO v_program FROM public.programa
    WHERE lower(nombre) = lower(btrim(NEW.programa))
       OR lower(codigo) = lower(btrim(NEW.programa))
    ORDER BY nombre LIMIT 1;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El programa debe existir en el catalogo antes de crear el curso'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NEW.materia_id IS NOT NULL THEN
    SELECT * INTO v_subject FROM public.materia
    WHERE id = NEW.materia_id AND programa_id = v_program.id;
  ELSE
    SELECT * INTO v_subject FROM public.materia
    WHERE programa_id = v_program.id AND lower(nombre) = lower(btrim(NEW.materia))
    ORDER BY nombre LIMIT 1;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La materia debe existir dentro del programa seleccionado'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NEW.periodo_id IS NOT NULL THEN
    SELECT * INTO v_period FROM public.periodo WHERE id = NEW.periodo_id;
  ELSE
    SELECT * INTO v_period FROM public.periodo
    WHERE lower(codigo) = lower(btrim(NEW.periodo));
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El periodo debe existir en el catalogo antes de crear el curso'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  NEW.programa_id := v_program.id;
  NEW.materia_id := v_subject.id;
  NEW.periodo_id := v_period.id;
  NEW.programa := v_program.nombre;
  NEW.materia := v_subject.nombre;
  NEW.periodo := v_period.codigo;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS a_course_catalog_sync_trg ON public.curso;
CREATE TRIGGER a_course_catalog_sync_trg
BEFORE INSERT OR UPDATE OF
  programa, materia, periodo, programa_id, materia_id, periodo_id
ON public.curso
FOR EACH ROW EXECUTE FUNCTION public.sync_course_catalog();

CREATE OR REPLACE FUNCTION public.can_manage_program(
  p_user_id text,
  p_program_id text
)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT public.user_has_role(p_user_id, 'admin')
    OR (
      public.user_has_role(p_user_id, 'administrativo')
      AND (
        EXISTS (
          SELECT 1
          FROM public.ambito_administrativo a
          JOIN public.programa p ON p.id = a.programa_id
          WHERE a.usuario_id = p_user_id
            AND (
              p.id::text = p_program_id
              OR lower(p.nombre) = lower(btrim(p_program_id))
              OR lower(p.codigo) = lower(btrim(p_program_id))
            )
        )
        OR EXISTS (
          SELECT 1 FROM public.admin_scope s
          WHERE s.user_id = p_user_id
            AND lower(btrim(s.program_id)) = lower(btrim(p_program_id))
        )
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_student(
  p_admin_id text,
  p_student_id text
)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT public.user_has_role(p_admin_id, 'admin')
    OR (
      public.user_has_role(p_admin_id, 'administrativo')
      AND (
        EXISTS (
          SELECT 1
          FROM public.perfil pf
          JOIN public.ambito_administrativo a
            ON a.programa_id = pf.programa_id
          WHERE pf.usuario_id = p_student_id
            AND a.usuario_id = p_admin_id
        )
        OR EXISTS (
          SELECT 1
          FROM public.perfil pf
          JOIN public.programa p ON p.id = pf.programa_id
          JOIN public.admin_scope s ON s.user_id = p_admin_id
          WHERE pf.usuario_id = p_student_id
            AND lower(btrim(s.program_id)) IN (
              lower(btrim(p.nombre)),
              lower(btrim(p.codigo)),
              lower(p.id::text)
            )
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.validate_enrollment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_capacity smallint;
  v_total bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public."user" u
    WHERE u.id = NEW.estudiante_id
      AND u.role = 'estudiante'
      AND u.estado IN ('activo', 'por_activar')
  ) THEN
    RAISE EXCEPTION 'La matricula requiere una cuenta de estudiante activa o pendiente de activacion'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT capacidad_max INTO v_capacity
  FROM public.curso WHERE id = NEW.curso_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El curso no existe' USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF NOT public.can_manage_student(NEW.matriculado_por, NEW.estudiante_id) THEN
    RAISE EXCEPTION 'El administrador no tiene permiso sobre el programa principal del estudiante'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.estado = 'activa' THEN
    SELECT count(*) INTO v_total
    FROM public.inscripcion
    WHERE curso_id = NEW.curso_id
      AND estado = 'activa'
      AND estudiante_id <> NEW.estudiante_id;
    IF v_total >= v_capacity THEN
      RAISE EXCEPTION 'El curso alcanzo su capacidad maxima'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;

-- ===== 012_course_staff_permissions.sql =====
-- Co-docencia, suplencias y permisos por curso.

BEGIN;

CREATE TABLE IF NOT EXISTS public.curso_docente (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE RESTRICT,
  docente_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  rol_en_curso varchar(12) NOT NULL,
  vigente_desde timestamptz NOT NULL DEFAULT now(),
  vigente_hasta timestamptz,
  asignado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  sesion_id uuid REFERENCES public.sesion(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT course_teacher_role_check
    CHECK (rol_en_curso IN ('titular', 'co_docente', 'monitor')),
  CONSTRAINT course_teacher_dates_check
    CHECK (vigente_hasta IS NULL OR vigente_hasta > vigente_desde),
  CONSTRAINT course_teacher_delegation_check
    CHECK (sesion_id IS NULL OR rol_en_curso = 'co_docente')
);

CREATE UNIQUE INDEX IF NOT EXISTS course_teacher_active_person_uq
  ON public.curso_docente (curso_id, docente_id)
  WHERE vigente_hasta IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS course_teacher_one_titular_uq
  ON public.curso_docente (curso_id)
  WHERE rol_en_curso = 'titular' AND vigente_hasta IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS course_teacher_session_delegate_uq
  ON public.curso_docente (sesion_id)
  WHERE sesion_id IS NOT NULL AND vigente_hasta IS NULL;
CREATE INDEX IF NOT EXISTS course_teacher_user_active_idx
  ON public.curso_docente (docente_id, vigente_hasta, curso_id);
CREATE INDEX IF NOT EXISTS course_teacher_course_role_idx
  ON public.curso_docente (curso_id, rol_en_curso, vigente_hasta);

CREATE OR REPLACE FUNCTION public.validate_course_teacher()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_course public.curso%ROWTYPE;
BEGIN
  SELECT * INTO v_course FROM public.curso WHERE id = NEW.curso_id;
  IF NOT FOUND OR NOT public.user_has_role(NEW.docente_id, 'docente') THEN
    RAISE EXCEPTION 'La asignacion requiere un curso y un docente activo'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.sesion_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sesion s
    WHERE s.id = NEW.sesion_id AND s.curso_id = NEW.curso_id
  ) THEN
    RAISE EXCEPTION 'La delegacion debe pertenecer a una sesion del mismo curso'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.rol_en_curso = 'titular'
     AND NEW.vigente_hasta IS NULL
     AND NEW.docente_id <> v_course.docente_id THEN
    RAISE EXCEPTION 'El docente titular debe coincidir con el curso'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.asignado_por <> v_course.docente_id
     AND NOT public.can_manage_program(NEW.asignado_por, v_course.programa) THEN
    RAISE EXCEPTION 'Solo el administrador del programa o el titular puede asignar docentes'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.asignado_por = v_course.docente_id
     AND (NEW.rol_en_curso <> 'co_docente' OR NEW.sesion_id IS NULL) THEN
    RAISE EXCEPTION 'El titular solo puede delegar una sesion concreta'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_teacher_validate_trg ON public.curso_docente;
CREATE TRIGGER course_teacher_validate_trg
BEFORE INSERT OR UPDATE ON public.curso_docente
FOR EACH ROW EXECUTE FUNCTION public.validate_course_teacher();

CREATE OR REPLACE FUNCTION public.sync_course_titular()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.docente_id IS DISTINCT FROM NEW.docente_id THEN
    UPDATE public.curso_docente
    SET vigente_hasta = clock_timestamp()
    WHERE curso_id = OLD.id
      AND docente_id = OLD.docente_id
      AND rol_en_curso = 'titular'
      AND vigente_hasta IS NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.curso_docente
    WHERE curso_id = NEW.id
      AND docente_id = NEW.docente_id
      AND rol_en_curso = 'titular'
      AND vigente_hasta IS NULL
  ) THEN
    INSERT INTO public.curso_docente (
      curso_id, docente_id, rol_en_curso, asignado_por
    ) VALUES (NEW.id, NEW.docente_id, 'titular', NEW.creado_por);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_primary_teacher_sync_trg ON public.curso;
CREATE TRIGGER course_primary_teacher_sync_trg
AFTER INSERT OR UPDATE OF docente_id ON public.curso
FOR EACH ROW EXECUTE FUNCTION public.sync_course_titular();

INSERT INTO public.curso_docente (
  curso_id, docente_id, rol_en_curso, asignado_por
)
SELECT c.id, c.docente_id, 'titular', c.creado_por
FROM public.curso c
WHERE NOT EXISTS (
  SELECT 1 FROM public.curso_docente cd
  WHERE cd.curso_id = c.id
    AND cd.docente_id = c.docente_id
    AND cd.rol_en_curso = 'titular'
    AND cd.vigente_hasta IS NULL
);

CREATE OR REPLACE FUNCTION public.course_staff_can(
  p_course_id uuid,
  p_user_id text,
  p_permission text,
  p_session_id uuid DEFAULT NULL,
  p_is_emergency boolean DEFAULT false
)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.curso c
    WHERE c.id = p_course_id
      AND (
        public.user_has_role(p_user_id, 'admin')
        OR public.can_manage_program(p_user_id, c.programa)
        OR (
          public.user_has_role(p_user_id, 'docente')
          AND (
            c.docente_id = p_user_id
            OR EXISTS (
              SELECT 1
              FROM public.curso_docente cd
              WHERE cd.curso_id = c.id
                AND cd.docente_id = p_user_id
                AND cd.vigente_desde <= now()
                AND (cd.vigente_hasta IS NULL OR cd.vigente_hasta > now())
                AND (cd.sesion_id IS NULL OR cd.sesion_id = p_session_id)
                AND (
                  cd.rol_en_curso IN ('titular', 'co_docente')
                  OR (
                    cd.rol_en_curso = 'monitor'
                    AND p_permission IN (
                      'open_verification', 'confirm_attendance', 'read_attendance'
                    )
                  )
                  OR (
                    cd.rol_en_curso = 'monitor'
                    AND p_permission = 'emergency_link'
                    AND p_is_emergency
                  )
                )
            )
          )
        )
      )
  );
$$;

COMMIT;

-- ===== 013_academic_resources_notifications_and_indexes.sql =====
-- Recursos academicos, notificaciones, idempotencia e indices de consulta.

BEGIN;

CREATE TABLE IF NOT EXISTS public.motivo_cambio (
  id smallint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  descripcion varchar(80) NOT NULL UNIQUE,
  activo boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT link_reason_text_check
    CHECK (length(btrim(descripcion)) BETWEEN 1 AND 80)
);

INSERT INTO public.motivo_cambio (id, descripcion) VALUES
  (1, 'Caida de la plataforma'),
  (2, 'Falla de conexion del docente'),
  (3, 'Cambio de plataforma'),
  (4, 'Enlace equivocado'),
  (5, 'Otro imprevisto tecnico')
ON CONFLICT (id) DO UPDATE SET descripcion = EXCLUDED.descripcion;

SELECT setval(
  pg_get_serial_sequence('public.motivo_cambio', 'id'),
  greatest((SELECT max(id) FROM public.motivo_cambio), 1),
  true
);

ALTER TABLE public.enlace_sesion
  ADD COLUMN IF NOT EXISTS motivo_id smallint;

UPDATE public.enlace_sesion l
SET motivo_id = coalesce(
  (
    SELECT m.id FROM public.motivo_cambio m
    WHERE lower(m.descripcion) = lower(btrim(l.motivo))
    LIMIT 1
  ),
  5
)
WHERE l.es_emergencia AND l.motivo_id IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.enlace_sesion'::regclass
      AND conname = 'link_reason_catalog_fk'
  ) THEN
    ALTER TABLE public.enlace_sesion
      ADD CONSTRAINT link_reason_catalog_fk
      FOREIGN KEY (motivo_id) REFERENCES public.motivo_cambio(id)
      ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.enlace_sesion'::regclass
      AND conname = 'link_emergency_reason_id_check'
  ) THEN
    ALTER TABLE public.enlace_sesion
      ADD CONSTRAINT link_emergency_reason_id_check
      CHECK (NOT es_emergencia OR motivo_id IS NOT NULL);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS link_reason_idx
  ON public.enlace_sesion (motivo_id, creado_en DESC);

CREATE TABLE IF NOT EXISTS public.opcion_pregunta (
  id text NOT NULL,
  pregunta_id uuid NOT NULL
    REFERENCES public.pregunta_verificacion(id) ON DELETE CASCADE,
  texto varchar(200) NOT NULL,
  es_correcta boolean NOT NULL DEFAULT false,
  posicion smallint NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT question_option_text_check
    CHECK (length(btrim(texto)) BETWEEN 1 AND 200),
  CONSTRAINT question_option_position_check CHECK (posicion > 0),
  CONSTRAINT question_option_pk PRIMARY KEY (pregunta_id, id),
  CONSTRAINT question_option_position_uq
    UNIQUE (pregunta_id, posicion) DEFERRABLE INITIALLY DEFERRED
);

CREATE OR REPLACE FUNCTION public.sync_question_options()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.opcion_pregunta (
    id, pregunta_id, texto, es_correcta, posicion
  )
  SELECT
    item.value->>'id',
    NEW.id,
    item.value->>'texto',
    (item.value->>'correcta')::boolean,
    item.ordinality::smallint
  FROM jsonb_array_elements(NEW.opciones)
    WITH ORDINALITY AS item(value, ordinality)
  ON CONFLICT (pregunta_id, id) DO UPDATE
  SET texto = EXCLUDED.texto,
      es_correcta = EXCLUDED.es_correcta,
      posicion = EXCLUDED.posicion;

  DELETE FROM public.opcion_pregunta
  WHERE pregunta_id = NEW.id
    AND id NOT IN (
      SELECT item.value->>'id'
      FROM jsonb_array_elements(NEW.opciones) AS item(value)
    );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS question_options_sync_trg
  ON public.pregunta_verificacion;
CREATE TRIGGER question_options_sync_trg
AFTER INSERT OR UPDATE OF opciones ON public.pregunta_verificacion
FOR EACH ROW EXECUTE FUNCTION public.sync_question_options();

INSERT INTO public.opcion_pregunta (id, pregunta_id, texto, es_correcta, posicion)
SELECT item.value->>'id', q.id, item.value->>'texto',
       (item.value->>'correcta')::boolean, item.ordinality::smallint
FROM public.pregunta_verificacion q
CROSS JOIN LATERAL jsonb_array_elements(q.opciones)
  WITH ORDINALITY AS item(value, ordinality)
ON CONFLICT (pregunta_id, id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.intento_verificacion'::regclass
      AND conname = 'attempt_question_option_fk'
  ) THEN
    ALTER TABLE public.intento_verificacion
      ADD CONSTRAINT attempt_question_option_fk
      FOREIGN KEY (pregunta_id, opcion_id)
      REFERENCES public.opcion_pregunta (pregunta_id, id)
      ON DELETE RESTRICT;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS attempt_attendance_created_idx
  ON public.intento_verificacion (asistencia_id, abierto_en DESC);

CREATE TABLE IF NOT EXISTS public.material_apoyo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  respuesta_id uuid REFERENCES public.respuesta_duda(id) ON DELETE RESTRICT,
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE RESTRICT,
  sesion_id uuid REFERENCES public.sesion(id) ON DELETE RESTRICT,
  tipo varchar(10) NOT NULL,
  titulo varchar(120) NOT NULL,
  url_o_clave text NOT NULL,
  creado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_type_check CHECK (tipo IN ('enlace', 'archivo')),
  CONSTRAINT support_title_check CHECK (length(btrim(titulo)) BETWEEN 1 AND 120),
  CONSTRAINT support_target_check CHECK (length(btrim(url_o_clave)) > 0),
  CONSTRAINT support_link_https_check
    CHECK (tipo <> 'enlace' OR url_o_clave ~ '^https://')
);

CREATE INDEX IF NOT EXISTS support_course_created_idx
  ON public.material_apoyo (curso_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS support_answer_idx
  ON public.material_apoyo (respuesta_id)
  WHERE respuesta_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_support_material()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.sesion_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sesion s
    WHERE s.id = NEW.sesion_id AND s.curso_id = NEW.curso_id
  ) THEN
    RAISE EXCEPTION 'La sesion del material debe pertenecer al curso'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.respuesta_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.respuesta_duda r
    JOIN public.duda d ON d.id = r.duda_id
    WHERE r.id = NEW.respuesta_id AND d.curso_id = NEW.curso_id
  ) THEN
    RAISE EXCEPTION 'La respuesta del material debe pertenecer al curso'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NOT public.course_staff_can(
    NEW.curso_id, NEW.creado_por, 'manage_academic', NEW.sesion_id
  ) THEN
    RAISE EXCEPTION 'Solo el equipo docente vigente puede adjuntar material'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS support_material_validate_trg ON public.material_apoyo;
CREATE TRIGGER support_material_validate_trg
BEFORE INSERT OR UPDATE ON public.material_apoyo
FOR EACH ROW EXECUTE FUNCTION public.validate_support_material();

COMMIT;

-- ===== 014_notifications_operations_and_analytics.sql =====
-- Herramientas, notificaciones, trabajos y vistas analiticas.

BEGIN;

CREATE TABLE IF NOT EXISTS public.herramienta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_id uuid NOT NULL REFERENCES public.curso(id) ON DELETE RESTRICT,
  nombre varchar(80) NOT NULL,
  url text NOT NULL,
  descripcion varchar(300),
  creado_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tool_name_check CHECK (length(btrim(nombre)) BETWEEN 1 AND 80),
  CONSTRAINT tool_https_check CHECK (url ~ '^https://'),
  CONSTRAINT tool_description_check
    CHECK (descripcion IS NULL OR length(descripcion) <= 300)
);

CREATE INDEX IF NOT EXISTS tool_course_created_idx
  ON public.herramienta (curso_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS tool_name_search_gin_idx
  ON public.herramienta USING gin (nombre gin_trgm_ops);

CREATE OR REPLACE FUNCTION public.validate_tool_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.course_staff_can(
    NEW.curso_id, NEW.creado_por, 'manage_academic', NULL
  ) THEN
    RAISE EXCEPTION 'Solo el equipo docente vigente puede administrar herramientas'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.actualizado_en := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tool_owner_validate_trg ON public.herramienta;
CREATE TRIGGER tool_owner_validate_trg
BEFORE INSERT OR UPDATE ON public.herramienta
FOR EACH ROW EXECUTE FUNCTION public.validate_tool_owner();

CREATE TABLE IF NOT EXISTS public.notificacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  curso_id uuid REFERENCES public.curso(id) ON DELETE RESTRICT,
  sesion_id uuid REFERENCES public.sesion(id) ON DELETE RESTRICT,
  duda_id uuid REFERENCES public.duda(id) ON DELETE RESTRICT,
  tarea_id uuid REFERENCES public.tarea(id) ON DELETE RESTRICT,
  tipo varchar(30) NOT NULL,
  titulo varchar(100) NOT NULL,
  cuerpo varchar(300) NOT NULL,
  referencia varchar(100),
  leida boolean NOT NULL DEFAULT false,
  evento_id uuid,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_type_check CHECK (length(btrim(tipo)) > 0),
  CONSTRAINT notification_title_check CHECK (length(btrim(titulo)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_event_user_uq
  ON public.notificacion (usuario_id, evento_id)
  WHERE evento_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS notification_user_unread_created_idx
  ON public.notificacion (usuario_id, creado_en DESC)
  WHERE NOT leida;
CREATE INDEX IF NOT EXISTS notification_course_created_idx
  ON public.notificacion (curso_id, creado_en DESC)
  WHERE curso_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_notification_references()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_course_id uuid;
BEGIN
  IF NEW.sesion_id IS NOT NULL THEN
    SELECT curso_id INTO v_course_id
    FROM public.sesion WHERE id = NEW.sesion_id;
    IF NOT FOUND OR (NEW.curso_id IS NOT NULL AND NEW.curso_id <> v_course_id) THEN
      RAISE EXCEPTION 'La sesion de la notificacion no corresponde al curso indicado'
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.curso_id := v_course_id;
  END IF;
  IF NEW.duda_id IS NOT NULL THEN
    SELECT curso_id INTO v_course_id FROM public.duda WHERE id = NEW.duda_id;
    IF NOT FOUND OR (NEW.curso_id IS NOT NULL AND NEW.curso_id <> v_course_id) THEN
      RAISE EXCEPTION 'La duda de la notificacion no corresponde al curso indicado'
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.curso_id := v_course_id;
  END IF;
  IF NEW.tarea_id IS NOT NULL THEN
    SELECT curso_id INTO v_course_id FROM public.tarea WHERE id = NEW.tarea_id;
    IF NOT FOUND OR (NEW.curso_id IS NOT NULL AND NEW.curso_id <> v_course_id) THEN
      RAISE EXCEPTION 'La tarea de la notificacion no corresponde al curso indicado'
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.curso_id := v_course_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notification_reference_validate_trg ON public.notificacion;
CREATE TRIGGER notification_reference_validate_trg
BEFORE INSERT OR UPDATE ON public.notificacion
FOR EACH ROW EXECUTE FUNCTION public.validate_notification_references();

CREATE TABLE IF NOT EXISTS public.suscripcion_push (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  sesion_auth_id uuid REFERENCES public.sesion_autenticacion(id) ON DELETE SET NULL,
  endpoint text NOT NULL UNIQUE,
  clave_p256dh text NOT NULL,
  clave_auth text NOT NULL,
  proveedor varchar(12) NOT NULL,
  activa boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now(),
  ultimo_exito_en timestamptz,
  ultimo_error_en timestamptz,
  CONSTRAINT push_provider_check
    CHECK (proveedor IN ('apple', 'google', 'mozilla', 'otro')),
  CONSTRAINT push_endpoint_https_check CHECK (endpoint ~ '^https://'),
  CONSTRAINT push_keys_check
    CHECK (length(clave_p256dh) > 0 AND length(clave_auth) > 0)
);

CREATE INDEX IF NOT EXISTS push_user_active_created_idx
  ON public.suscripcion_push (usuario_id, creado_en DESC)
  WHERE activa;
CREATE INDEX IF NOT EXISTS push_session_idx
  ON public.suscripcion_push (sesion_auth_id)
  WHERE sesion_auth_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.enforce_push_subscription_limit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_limit integer;
  v_active bigint;
BEGIN
  IF NOT NEW.activa THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.usuario_id, 1));
  v_limit := public.get_parameter_integer('max_suscripciones_push', 5);
  SELECT count(*) INTO v_active
  FROM public.suscripcion_push s
  WHERE s.usuario_id = NEW.usuario_id
    AND s.activa
    AND s.id <> NEW.id;
  IF v_active >= v_limit THEN
    RAISE EXCEPTION 'El usuario ya alcanzo el maximo de suscripciones push'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS push_subscription_limit_trg ON public.suscripcion_push;
CREATE TRIGGER push_subscription_limit_trg
BEFORE INSERT OR UPDATE OF usuario_id, activa ON public.suscripcion_push
FOR EACH ROW EXECUTE FUNCTION public.enforce_push_subscription_limit();

CREATE TABLE IF NOT EXISTS public.idempotencia_operacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  clave uuid NOT NULL,
  accion varchar(80) NOT NULL,
  solicitud_hash char(64) NOT NULL,
  estado varchar(12) NOT NULL DEFAULT 'procesando',
  respuesta jsonb,
  creado_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  CONSTRAINT idempotency_action_check CHECK (length(btrim(accion)) > 0),
  CONSTRAINT idempotency_hash_check CHECK (solicitud_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT idempotency_state_check
    CHECK (estado IN ('procesando', 'completado', 'fallido')),
  CONSTRAINT idempotency_expiry_check CHECK (expira_en > creado_en),
  CONSTRAINT idempotency_user_key_uq UNIQUE (usuario_id, clave)
);

CREATE INDEX IF NOT EXISTS idempotency_expiry_idx
  ON public.idempotencia_operacion (expira_en);

CREATE TABLE IF NOT EXISTS public.importacion_csv (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitada_por text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  tipo varchar(20) NOT NULL,
  curso_id uuid REFERENCES public.curso(id) ON DELETE RESTRICT,
  nombre_archivo varchar(180) NOT NULL,
  sha256 char(64) NOT NULL,
  tamano_bytes integer NOT NULL,
  estado varchar(12) NOT NULL DEFAULT 'validando',
  filas_total integer NOT NULL DEFAULT 0,
  filas_procesadas integer NOT NULL DEFAULT 0,
  solicitado_en timestamptz NOT NULL DEFAULT now(),
  terminado_en timestamptz,
  expira_en timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  CONSTRAINT csv_import_type_check
    CHECK (tipo IN ('usuarios', 'matriculas')),
  CONSTRAINT csv_import_size_check CHECK (tamano_bytes BETWEEN 1 AND 5242880),
  CONSTRAINT csv_import_rows_check CHECK (filas_total BETWEEN 0 AND 2000),
  CONSTRAINT csv_import_processed_check
    CHECK (filas_procesadas BETWEEN 0 AND filas_total),
  CONSTRAINT csv_import_state_check
    CHECK (estado IN ('validando', 'confirmada', 'procesando', 'completada', 'rechazada')),
  CONSTRAINT csv_import_hash_check CHECK (sha256 ~ '^[0-9a-f]{64}$')
);

CREATE INDEX IF NOT EXISTS csv_import_actor_created_idx
  ON public.importacion_csv (solicitada_por, solicitado_en DESC);
CREATE INDEX IF NOT EXISTS csv_import_expiry_idx
  ON public.importacion_csv (expira_en);

CREATE TABLE IF NOT EXISTS public.importacion_csv_fila (
  importacion_id uuid NOT NULL REFERENCES public.importacion_csv(id) ON DELETE CASCADE,
  numero_fila integer NOT NULL,
  datos jsonb NOT NULL,
  estado varchar(10) NOT NULL,
  motivo_rechazo varchar(300),
  usuario_id text REFERENCES public."user"(id) ON DELETE SET NULL,
  curso_id uuid REFERENCES public.curso(id) ON DELETE SET NULL,
  procesada_en timestamptz,
  PRIMARY KEY (importacion_id, numero_fila),
  CONSTRAINT csv_row_number_check CHECK (numero_fila > 0),
  CONSTRAINT csv_row_state_check CHECK (estado IN ('pendiente', 'aceptada', 'rechazada'))
);

CREATE INDEX IF NOT EXISTS csv_row_state_idx
  ON public.importacion_csv_fila (importacion_id, estado, numero_fila);

COMMIT;

-- ===== 015_events_calendar_and_analytics.sql =====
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

-- ===== 016_foreign_key_query_indexes.sql =====
-- Indices para joins y comprobaciones de claves foraneas en tablas relacionadas.

BEGIN;

CREATE INDEX IF NOT EXISTS attendance_confirmed_by_idx
  ON public.asistencia (confirmada_por);
CREATE INDEX IF NOT EXISTS admin_module_user_idx
  ON public.aula_admin_module_data (user_id);
CREATE INDEX IF NOT EXISTS course_period_fk_idx
  ON public.curso (periodo_id);
CREATE INDEX IF NOT EXISTS course_subject_program_fk_idx
  ON public.curso (materia_id, programa_id);
CREATE INDEX IF NOT EXISTS course_origin_idx
  ON public.curso (origen_id);
CREATE INDEX IF NOT EXISTS course_teacher_assigner_idx
  ON public.curso_docente (asignado_por);
CREATE INDEX IF NOT EXISTS course_teacher_session_idx
  ON public.curso_docente (sesion_id);
CREATE INDEX IF NOT EXISTS doubt_author_idx
  ON public.duda (autor_id);
CREATE INDEX IF NOT EXISTS doubt_session_idx
  ON public.duda (sesion_id);
CREATE INDEX IF NOT EXISTS link_creator_idx
  ON public.enlace_sesion (creado_por);
CREATE INDEX IF NOT EXISTS holiday_creator_idx
  ON public.festivo_periodo (creado_por);
CREATE INDEX IF NOT EXISTS tool_creator_idx
  ON public.herramienta (creado_por);
CREATE INDEX IF NOT EXISTS csv_import_course_idx
  ON public.importacion_csv (curso_id);
CREATE INDEX IF NOT EXISTS csv_row_course_idx
  ON public.importacion_csv_fila (curso_id);
CREATE INDEX IF NOT EXISTS csv_row_user_idx
  ON public.importacion_csv_fila (usuario_id);
CREATE INDEX IF NOT EXISTS enrollment_creator_idx
  ON public.inscripcion (matriculado_por);
CREATE INDEX IF NOT EXISTS attempt_option_lookup_idx
  ON public.intento_verificacion (pregunta_id, opcion_id);
CREATE INDEX IF NOT EXISTS attempt_auth_session_idx
  ON public.intento_verificacion (sesion_auth_id);
CREATE INDEX IF NOT EXISTS support_creator_idx
  ON public.material_apoyo (creado_por);
DROP INDEX IF EXISTS public.support_answer_idx;
CREATE INDEX IF NOT EXISTS support_answer_idx
  ON public.material_apoyo (respuesta_id);
CREATE INDEX IF NOT EXISTS support_session_fk_idx
  ON public.material_apoyo (sesion_id);
CREATE INDEX IF NOT EXISTS notification_doubt_fk_idx
  ON public.notificacion (duda_id);
CREATE INDEX IF NOT EXISTS notification_session_fk_idx
  ON public.notificacion (sesion_id);
CREATE INDEX IF NOT EXISTS notification_task_fk_idx
  ON public.notificacion (tarea_id);
CREATE INDEX IF NOT EXISTS notification_user_created_idx
  ON public.notificacion (usuario_id, creado_en DESC);
DROP INDEX IF EXISTS public.notification_course_created_idx;
CREATE INDEX IF NOT EXISTS notification_course_created_idx
  ON public.notificacion (curso_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS parameter_updated_by_idx
  ON public.parametro_sistema (actualizado_por);
CREATE INDEX IF NOT EXISTS question_creator_idx
  ON public.pregunta_verificacion (creado_por);
DROP INDEX IF EXISTS public.recovery_user_expiry_idx;
CREATE INDEX IF NOT EXISTS recovery_user_expiry_idx
  ON public.recuperacion_contrasena (usuario_id, expira_en);
CREATE INDEX IF NOT EXISTS auth_session_user_fk_idx
  ON public.sesion_autenticacion (usuario_id);
CREATE INDEX IF NOT EXISTS session_event_actor_idx
  ON public.sesion_evento (actor_id);
DROP INDEX IF EXISTS public.push_session_idx;
CREATE INDEX IF NOT EXISTS push_session_idx
  ON public.suscripcion_push (sesion_auth_id);
CREATE INDEX IF NOT EXISTS push_user_fk_idx
  ON public.suscripcion_push (usuario_id);
CREATE INDEX IF NOT EXISTS task_creator_idx
  ON public.tarea (creado_por);

COMMIT;

