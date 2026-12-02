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
