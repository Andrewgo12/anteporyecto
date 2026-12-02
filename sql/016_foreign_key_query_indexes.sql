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
