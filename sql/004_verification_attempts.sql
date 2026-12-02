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
