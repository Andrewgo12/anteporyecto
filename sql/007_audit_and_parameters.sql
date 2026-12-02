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
