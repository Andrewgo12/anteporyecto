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
