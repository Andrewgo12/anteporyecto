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
