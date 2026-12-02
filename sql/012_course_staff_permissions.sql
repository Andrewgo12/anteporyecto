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
