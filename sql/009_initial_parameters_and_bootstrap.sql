-- Valores iniciales no disputados del Anexo K5/RB.
-- No se insertan usuarios ni contrasenas: el primer administrador se asigna
-- despues de crear su cuenta y verificar su correo institucional.

BEGIN;

CREATE OR REPLACE FUNCTION public.validate_parameter_row()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.validate_system_parameter(NEW.clave, NEW.valor) THEN
    RAISE EXCEPTION 'Parametro desconocido o valor fuera de rango: %', NEW.clave
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS parameter_validate_trg ON public.parametro_sistema;
CREATE TRIGGER parameter_validate_trg
BEFORE INSERT OR UPDATE OF clave, valor ON public.parametro_sistema
FOR EACH ROW EXECUTE FUNCTION public.validate_parameter_row();

INSERT INTO public.parametro_sistema (clave, valor, descripcion)
VALUES
  ('ventana_bloqueo_min', '30', 'Minutos previos al inicio para bloquear cambios ordinarios del enlace'),
  ('ventana_pregunta_seg', '180', 'Duracion de cada intento de verificacion en segundos'),
  ('reintentos_verificacion', '1', 'Reintentos permitidos despues del primer fallo'),
  ('minutos_tarde', '15', 'Minutos posteriores al inicio para marcar ingreso como tarde'),
  ('capacidad_max_grupo', '120', 'Capacidad maxima inicial de un grupo'),
  ('vigencia_activacion_dias', '7', 'Dias de vigencia del enlace de activacion'),
  ('intentos_login_max', '5', 'Intentos fallidos antes del bloqueo de la cuenta'),
  ('bloqueo_login_min', '15', 'Minutos que permanece bloqueada una cuenta'),
  ('resumen_dudas_hora', '07:00', 'Hora local del resumen diario de dudas al docente'),
  ('emergencia_max', '2', 'Cambios de emergencia maximos por docente en la ventana'),
  ('emergencia_ventana_min', '10', 'Ventana en minutos para limitar cambios de emergencia'),
  ('max_suscripciones_push', '5', 'Suscripciones push activas maximas por usuario'),
  ('max_sesiones_activas', '2', 'Sesiones de autenticacion activas por usuario'),
  ('reenvio_correo_min', '5', 'Minutos entre reenvios de activacion o recuperacion'),
  ('latido_socket_seg', '15', 'Intervalo de latido de conexiones en tiempo real'),
  ('preguntas_minimas', '3', 'Preguntas activas requeridas para abrir una verificacion'),
  ('retencion_auditoria_meses', '24', 'Meses de conservacion de auditoria en linea')
ON CONFLICT (clave) DO NOTHING;

-- Bootstrap manual, ejecutar una sola vez cuando exista la cuenta:
-- UPDATE public."user"
-- SET role = 'admin', estado = 'activo', debe_cambiar_contrasena = false
-- WHERE email = lower('correo-institucional-del-admin');
-- Verificar que la consulta afecte exactamente una fila. No guardar aqui
-- contrasenas, tokens ni credenciales de PostgreSQL.

COMMIT;
