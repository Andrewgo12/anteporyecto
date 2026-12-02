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
