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
