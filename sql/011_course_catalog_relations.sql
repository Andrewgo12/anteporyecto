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
