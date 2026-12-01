import type { DialogSpec } from '@/components/interaction-dialog'

export type AdditionalAdminModule = {
  title: string
  description: string
  columns: string[]
  rows: string[][]
  actionLabel: string
  fields: NonNullable<DialogSpec['fields']>
}

export const additionalAdminModules: Record<string, AdditionalAdminModule> = {
  'P-37': {
    title: 'Espacios académicos', description: 'Administra aulas, laboratorios y espacios disponibles para las clases.',
    columns: ['Espacio', 'Sede', 'Capacidad', 'Tipo', 'Estado'], actionLabel: 'Crear espacio',
    rows: [['Aula 204', 'Sede Norte', '32', 'Aula', 'Activo'], ['Laboratorio 3', 'Sede Norte', '28', 'Laboratorio', 'Activo'], ['Auditorio A', 'Sede Centro', '120', 'Auditorio', 'Activo']],
    fields: [{ label: 'Espacio', placeholder: 'Ej. Aula 205' }, { label: 'Sede', placeholder: 'Sede Norte' }, { label: 'Capacidad', placeholder: '32' }, { label: 'Tipo', type: 'select', options: ['Aula', 'Laboratorio', 'Auditorio'] }, { label: 'Estado', type: 'select', options: ['Activo', 'Mantenimiento', 'Inactivo'] }],
  },
  'P-38': {
    title: 'Facultades', description: 'Mantén actualizadas las unidades académicas y sus responsables.',
    columns: ['Facultad', 'Código', 'Decano(a)', 'Correo', 'Estado'], actionLabel: 'Crear facultad',
    rows: [['Ingeniería', 'FING', 'Marta Ríos', 'marta.rios@uniajc.edu.co', 'Activo'], ['Ciencias Sociales', 'FCS', 'Diego Mora', 'diego.mora@uniajc.edu.co', 'Activo'], ['Ciencias Empresariales', 'FCE', 'Laura Gil', 'laura.gil@uniajc.edu.co', 'Activo']],
    fields: [{ label: 'Facultad', placeholder: 'Nombre de la facultad' }, { label: 'Código', placeholder: 'FING' }, { label: 'Decano(a)', placeholder: 'Nombre completo' }, { label: 'Correo', type: 'email', placeholder: 'nombre@uniajc.edu.co' }, { label: 'Estado', type: 'select', options: ['Activo', 'Inactivo'] }],
  },
  'P-39': {
    title: 'Programas académicos', description: 'Gestiona los programas, niveles y coordinaciones vigentes.',
    columns: ['Programa', 'Facultad', 'Nivel', 'Coordinador(a)', 'Estado'], actionLabel: 'Crear programa',
    rows: [['Ingeniería de Sistemas', 'Ingeniería', 'Pregrado', 'Paula Mora', 'Activo'], ['Tecnología en Sistemas', 'Ingeniería', 'Tecnología', 'Carlos Ríos', 'Activo'], ['Diseño Gráfico', 'Ciencias Sociales', 'Pregrado', 'Ana Pardo', 'Activo']],
    fields: [{ label: 'Programa', placeholder: 'Nombre del programa' }, { label: 'Facultad', placeholder: 'Facultad responsable' }, { label: 'Nivel', type: 'select', options: ['Pregrado', 'Tecnología', 'Especialización'] }, { label: 'Coordinador(a)', placeholder: 'Nombre completo' }, { label: 'Estado', type: 'select', options: ['Activo', 'En creación', 'Inactivo'] }],
  },
  'P-40': {
    title: 'Periodos académicos', description: 'Configura calendarios de matrícula y fechas de inicio y cierre.',
    columns: ['Periodo', 'Inicio', 'Fin', 'Matrícula hasta', 'Estado'], actionLabel: 'Crear periodo',
    rows: [['2026-2', '2026-07-20', '2026-11-28', '2026-07-18', 'Activo'], ['2027-1', '2027-01-25', '2027-06-05', '2027-01-22', 'Programado'], ['2026-1', '2026-02-02', '2026-06-13', '2026-01-30', 'Cerrado']],
    fields: [{ label: 'Periodo', placeholder: '2027-1' }, { label: 'Inicio', type: 'date' }, { label: 'Fin', type: 'date' }, { label: 'Matrícula hasta', type: 'date' }, { label: 'Estado', type: 'select', options: ['Programado', 'Activo', 'Cerrado'] }],
  },
  'P-41': {
    title: 'Asignación de docentes', description: 'Vincula docentes a grupos y controla la carga académica asignada.',
    columns: ['Docente', 'Curso', 'Grupo', 'Horas semanales', 'Estado'], actionLabel: 'Asignar docente',
    rows: [['Javier Pérez', 'Fundamentos de programación', '841A', '4', 'Activa'], ['Mónica Salazar', 'Bases de datos', '831B', '3', 'Activa'], ['Carlos Ríos', 'Matemáticas discretas', '843B', '4', 'Activa']],
    fields: [{ label: 'Docente', placeholder: 'Nombre completo' }, { label: 'Curso', placeholder: 'Asignatura' }, { label: 'Grupo', placeholder: '841A' }, { label: 'Horas semanales', placeholder: '4' }, { label: 'Estado', type: 'select', options: ['Activa', 'Pendiente', 'Finalizada'] }],
  },
  'P-42': {
    title: 'Sesiones de clase', description: 'Programa sesiones virtuales o presenciales asociadas a cada grupo.',
    columns: ['Sesión', 'Grupo', 'Fecha y hora', 'Modalidad', 'Estado'], actionLabel: 'Programar sesión',
    rows: [['Introducción a arreglos', '841A', '2026-10-12 10:00', 'Virtual', 'Programada'], ['Modelo relacional', '831B', '2026-10-13 14:00', 'Presencial', 'Programada'], ['Repaso de lógica', '843B', '2026-10-08 08:00', 'Virtual', 'Finalizada']],
    fields: [{ label: 'Sesión', placeholder: 'Tema de la sesión' }, { label: 'Grupo', placeholder: '841A' }, { label: 'Fecha y hora', type: 'datetime-local' }, { label: 'Modalidad', type: 'select', options: ['Virtual', 'Presencial', 'Híbrida'] }, { label: 'Estado', type: 'select', options: ['Programada', 'Finalizada', 'Cancelada'] }],
  },
  'P-43': {
    title: 'Correcciones de asistencia', description: 'Revisa solicitudes de ajuste y conserva el motivo de cada cambio.',
    columns: ['Radicado', 'Estudiante', 'Sesión', 'Motivo', 'Estado'], actionLabel: 'Registrar solicitud',
    rows: [['AS-1042', 'Laura Gómez', 'Fundamentos · 8 oct', 'Falla de conexión', 'En revisión'], ['AS-1038', 'Mateo Rojas', 'Bases de datos · 7 oct', 'Error de registro', 'Pendiente'], ['AS-1029', 'Camila Díaz', 'Matemáticas · 5 oct', 'Llegada tardía', 'Aprobada']],
    fields: [{ label: 'Radicado', placeholder: 'AS-1043' }, { label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Sesión', placeholder: 'Curso y fecha' }, { label: 'Motivo', placeholder: 'Motivo de la solicitud' }, { label: 'Estado', type: 'select', options: ['Pendiente', 'En revisión', 'Aprobada', 'Rechazada'] }],
  },
  'P-44': {
    title: 'Evaluaciones', description: 'Organiza evaluaciones, fechas y ponderaciones por curso.',
    columns: ['Evaluación', 'Curso', 'Fecha límite', 'Ponderación', 'Estado'], actionLabel: 'Crear evaluación',
    rows: [['Parcial 1', 'Fundamentos de programación', '2026-10-20', '25%', 'Programada'], ['Taller SQL', 'Bases de datos', '2026-10-16', '15%', 'Publicada'], ['Proyecto de interfaz', 'Diseño de interfaces', '2026-10-28', '30%', 'Borrador']],
    fields: [{ label: 'Evaluación', placeholder: 'Nombre de la evaluación' }, { label: 'Curso', placeholder: 'Asignatura' }, { label: 'Fecha límite', type: 'date' }, { label: 'Ponderación', placeholder: '25%' }, { label: 'Estado', type: 'select', options: ['Borrador', 'Programada', 'Publicada', 'Cerrada'] }],
  },
  'P-45': {
    title: 'Banco de preguntas', description: 'Administra preguntas verificadas y su categoría académica.',
    columns: ['Enunciado', 'Curso', 'Categoría', 'Tipo', 'Estado'], actionLabel: 'Crear pregunta',
    rows: [['¿Qué estructura almacena pares clave-valor?', 'Fundamentos', 'Estructuras', 'Selección múltiple', 'Activa'], ['¿Qué instrucción consulta una tabla?', 'Bases de datos', 'SQL', 'Respuesta corta', 'Activa'], ['¿Qué principio mejora la legibilidad?', 'Ingeniería de software', 'Calidad', 'Selección múltiple', 'Revisión']],
    fields: [{ label: 'Enunciado', type: 'textarea', placeholder: 'Escribe la pregunta' }, { label: 'Curso', placeholder: 'Asignatura' }, { label: 'Categoría', placeholder: 'Tema' }, { label: 'Tipo', type: 'select', options: ['Selección múltiple', 'Respuesta corta', 'Verdadero o falso'] }, { label: 'Estado', type: 'select', options: ['Activa', 'Revisión', 'Archivada'] }],
  },
  'P-46': {
    title: 'Recursos de aprendizaje', description: 'Publica y clasifica enlaces, lecturas y materiales de apoyo.',
    columns: ['Recurso', 'Curso', 'Tipo', 'Responsable', 'Estado'], actionLabel: 'Añadir recurso',
    rows: [['Guía de Git', 'Ingeniería de software', 'Lectura', 'Javier Pérez', 'Publicado'], ['SQL Playground', 'Bases de datos', 'Herramienta', 'Mónica Salazar', 'Publicado'], ['Figma Education', 'Diseño de interfaces', 'Enlace', 'Paula Mora', 'Borrador']],
    fields: [{ label: 'Recurso', placeholder: 'Nombre del recurso' }, { label: 'Curso', placeholder: 'Asignatura' }, { label: 'Tipo', type: 'select', options: ['Lectura', 'Herramienta', 'Enlace', 'Video'] }, { label: 'Responsable', placeholder: 'Nombre del docente' }, { label: 'Estado', type: 'select', options: ['Borrador', 'Publicado', 'Archivado'] }],
  },
  'P-47': {
    title: 'Tareas y actividades', description: 'Gestiona instrucciones, fechas de entrega y visibilidad para el grupo.',
    columns: ['Actividad', 'Curso', 'Entrega', 'Responsable', 'Estado'], actionLabel: 'Crear actividad',
    rows: [['Taller 05 · Arreglos', 'Fundamentos', '2026-10-18', 'Javier Pérez', 'Abierta'], ['Diagrama entidad-relación', 'Bases de datos', '2026-10-21', 'Mónica Salazar', 'Borrador'], ['Prototipo navegable', 'Diseño de interfaces', '2026-10-24', 'Paula Mora', 'Abierta']],
    fields: [{ label: 'Actividad', placeholder: 'Nombre de la tarea' }, { label: 'Curso', placeholder: 'Asignatura' }, { label: 'Entrega', type: 'date' }, { label: 'Responsable', placeholder: 'Docente responsable' }, { label: 'Estado', type: 'select', options: ['Borrador', 'Abierta', 'Cerrada'] }],
  },
  'P-48': {
    title: 'Entregas estudiantiles', description: 'Consulta el estado de entregas y habilita revisiones o devoluciones.',
    columns: ['Estudiante', 'Actividad', 'Fecha de entrega', 'Calificación', 'Estado'], actionLabel: 'Registrar entrega',
    rows: [['Laura Gómez', 'Taller 04 · Bucles', '2026-10-07 18:24', '4.5', 'Entregada'], ['Mateo Rojas', 'Taller 04 · Bucles', '2026-10-08 08:10', '—', 'Por revisar'], ['Valentina Cruz', 'Taller 04 · Bucles', '—', '—', 'Pendiente']],
    fields: [{ label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Actividad', placeholder: 'Nombre de la tarea' }, { label: 'Fecha de entrega', type: 'datetime-local' }, { label: 'Calificación', placeholder: '0.0 a 5.0' }, { label: 'Estado', type: 'select', options: ['Pendiente', 'Entregada', 'Por revisar', 'Devuelta'] }],
  },
  'P-49': {
    title: 'Dudas y respuestas', description: 'Modera conversaciones académicas y asigna seguimiento a cada pregunta.',
    columns: ['Asunto', 'Curso', 'Estudiante', 'Responsable', 'Estado'], actionLabel: 'Registrar duda',
    rows: [['Diferencia entre lista y tupla', 'Fundamentos', 'Laura Gómez', 'Javier Pérez', 'Abierta'], ['Normalización en 3FN', 'Bases de datos', 'Samuel Torres', 'Mónica Salazar', 'Respondida'], ['Accesibilidad del prototipo', 'Diseño de interfaces', 'Camila Díaz', 'Paula Mora', 'En seguimiento']],
    fields: [{ label: 'Asunto', placeholder: 'Título de la duda' }, { label: 'Curso', placeholder: 'Asignatura' }, { label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Responsable', placeholder: 'Docente asignado' }, { label: 'Estado', type: 'select', options: ['Abierta', 'En seguimiento', 'Respondida', 'Cerrada'] }],
  },
  'P-50': {
    title: 'Avisos institucionales', description: 'Publica comunicaciones segmentadas por rol o programa académico.',
    columns: ['Aviso', 'Audiencia', 'Publicado', 'Vigencia', 'Estado'], actionLabel: 'Crear aviso',
    rows: [['Cierre de matrícula', 'Estudiantes', '2026-10-08', '2026-10-18', 'Publicado'], ['Mantenimiento de plataforma', 'Todos los roles', '2026-10-07', '2026-10-10', 'Programado'], ['Actualización docente', 'Docentes', '2026-10-05', '2026-10-20', 'Publicado']],
    fields: [{ label: 'Aviso', placeholder: 'Título del aviso' }, { label: 'Audiencia', type: 'select', options: ['Estudiantes', 'Docentes', 'Administradores', 'Todos los roles'] }, { label: 'Publicado', type: 'date' }, { label: 'Vigencia', type: 'date' }, { label: 'Estado', type: 'select', options: ['Borrador', 'Programado', 'Publicado', 'Vencido'] }],
  },
  'P-51': {
    title: 'Reglas de notificación', description: 'Configura eventos, canales y frecuencia de avisos de la plataforma.',
    columns: ['Evento', 'Audiencia', 'Canal', 'Frecuencia', 'Estado'], actionLabel: 'Crear regla',
    rows: [['Nueva duda en un curso', 'Docente responsable', 'Correo', 'Inmediata', 'Activa'], ['Entrega próxima', 'Estudiantes del grupo', 'En la plataforma', '24 horas antes', 'Activa'], ['Cambio de horario', 'Grupo afectado', 'Correo', 'Inmediata', 'Activa']],
    fields: [{ label: 'Evento', placeholder: 'Ej. Nueva duda en un curso' }, { label: 'Audiencia', placeholder: 'A quién notificar' }, { label: 'Canal', type: 'select', options: ['Correo', 'En la plataforma', 'Correo y plataforma'] }, { label: 'Frecuencia', placeholder: 'Inmediata' }, { label: 'Estado', type: 'select', options: ['Activa', 'Pausada'] }],
  },
  'P-52': {
    title: 'Sedes universitarias', description: 'Administra sedes, direcciones y disponibilidad institucional.',
    columns: ['Sede', 'Ciudad', 'Dirección', 'Responsable', 'Estado'], actionLabel: 'Crear sede',
    rows: [['Sede Norte', 'Cali', 'Av. 6 Norte · 28N-102', 'Marta Ríos', 'Activa'], ['Sede Centro', 'Cali', 'Calle 14 · 8-32', 'Diego Mora', 'Activa']],
    fields: [{ label: 'Sede', placeholder: 'Nombre de la sede' }, { label: 'Ciudad', placeholder: 'Ciudad' }, { label: 'Dirección', placeholder: 'Dirección completa' }, { label: 'Responsable', placeholder: 'Nombre completo' }, { label: 'Estado', type: 'select', options: ['Activa', 'En adecuación', 'Inactiva'] }],
  },
  'P-53': {
    title: 'Solicitudes de beca', description: 'Registra solicitudes de apoyo y controla su revisión académica.',
    columns: ['Radicado', 'Estudiante', 'Tipo de apoyo', 'Fecha', 'Estado'], actionLabel: 'Registrar solicitud',
    rows: [['BE-2026-021', 'Laura Gómez', 'Alimentación', '2026-10-06', 'En revisión'], ['BE-2026-018', 'Samuel Torres', 'Transporte', '2026-10-02', 'Pendiente']],
    fields: [{ label: 'Radicado', placeholder: 'BE-2026-022' }, { label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Tipo de apoyo', type: 'select', options: ['Alimentación', 'Transporte', 'Matrícula', 'Conectividad'] }, { label: 'Fecha', type: 'date' }, { label: 'Estado', type: 'select', options: ['Pendiente', 'En revisión', 'Aprobada', 'Rechazada'] }],
  },
  'P-54': {
    title: 'Convenios institucionales', description: 'Gestiona alianzas, vigencias y contactos de organizaciones asociadas.',
    columns: ['Convenio', 'Organización', 'Responsable', 'Vigencia', 'Estado'], actionLabel: 'Crear convenio',
    rows: [['Prácticas TI', 'Fundación Código Abierto', 'Paula Mora', '2027-06-30', 'Activo'], ['Movilidad académica', 'Red Universitaria del Valle', 'Carlos Ríos', '2027-12-31', 'En renovación']],
    fields: [{ label: 'Convenio', placeholder: 'Nombre del convenio' }, { label: 'Organización', placeholder: 'Entidad aliada' }, { label: 'Responsable', placeholder: 'Nombre de contacto' }, { label: 'Vigencia', type: 'date' }, { label: 'Estado', type: 'select', options: ['Activo', 'En renovación', 'Vencido'] }],
  },
  'P-55': {
    title: 'Eventos académicos', description: 'Publica jornadas, charlas y actividades del calendario institucional.',
    columns: ['Evento', 'Categoría', 'Fecha', 'Lugar', 'Estado'], actionLabel: 'Crear evento',
    rows: [['Semana de ingeniería', 'Académico', '2026-11-03', 'Auditorio A', 'Publicado'], ['Feria de proyectos', 'Institucional', '2026-11-18', 'Sede Norte', 'Borrador']],
    fields: [{ label: 'Evento', placeholder: 'Nombre de la actividad' }, { label: 'Categoría', type: 'select', options: ['Académico', 'Cultural', 'Institucional', 'Bienestar'] }, { label: 'Fecha', type: 'date' }, { label: 'Lugar', placeholder: 'Sede o enlace virtual' }, { label: 'Estado', type: 'select', options: ['Borrador', 'Publicado', 'Cancelado'] }],
  },
  'P-56': {
    title: 'Solicitudes de certificado', description: 'Da seguimiento a certificados académicos solicitados por estudiantes.',
    columns: ['Radicado', 'Solicitante', 'Certificado', 'Fecha solicitud', 'Estado'], actionLabel: 'Registrar solicitud',
    rows: [['CE-1048', 'Mateo Rojas', 'Notas', '2026-10-07', 'En trámite'], ['CE-1044', 'Camila Díaz', 'Estudio', '2026-10-04', 'Entregado']],
    fields: [{ label: 'Radicado', placeholder: 'CE-1049' }, { label: 'Solicitante', placeholder: 'Nombre completo' }, { label: 'Certificado', type: 'select', options: ['Notas', 'Estudio', 'Matrícula', 'Terminación'] }, { label: 'Fecha solicitud', type: 'date' }, { label: 'Estado', type: 'select', options: ['Recibido', 'En trámite', 'Entregado', 'Rechazado'] }],
  },
  'P-57': {
    title: 'Tutorías académicas', description: 'Organiza tutorías, asigna tutores y controla la asistencia.',
    columns: ['Tutoría', 'Curso', 'Tutor', 'Fecha y hora', 'Estado'], actionLabel: 'Programar tutoría',
    rows: [['Repaso de SQL', 'Bases de datos', 'Mónica Salazar', '2026-10-14 14:00', 'Programada'], ['Lógica básica', 'Fundamentos', 'Carlos Ríos', '2026-10-15 09:00', 'Programada']],
    fields: [{ label: 'Tutoría', placeholder: 'Tema' }, { label: 'Curso', placeholder: 'Asignatura' }, { label: 'Tutor', placeholder: 'Docente o monitor' }, { label: 'Fecha y hora', type: 'datetime-local' }, { label: 'Estado', type: 'select', options: ['Programada', 'Realizada', 'Cancelada'] }],
  },
  'P-58': {
    title: 'Atención de bienestar', description: 'Controla citas de acompañamiento y seguimiento institucional.',
    columns: ['Caso', 'Estudiante', 'Servicio', 'Profesional', 'Estado'], actionLabel: 'Crear atención',
    rows: [['BI-2026-031', 'Valentina Cruz', 'Orientación', 'María López', 'Programada'], ['BI-2026-027', 'Samuel Torres', 'Apoyo psicosocial', 'Daniela Ortiz', 'En seguimiento']],
    fields: [{ label: 'Caso', placeholder: 'BI-2026-032' }, { label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Servicio', type: 'select', options: ['Orientación', 'Apoyo psicosocial', 'Asesoría financiera', 'Inclusión'] }, { label: 'Profesional', placeholder: 'Responsable asignado' }, { label: 'Estado', type: 'select', options: ['Programada', 'En seguimiento', 'Cerrada'] }],
  },
  'P-59': {
    title: 'Prácticas profesionales', description: 'Vincula estudiantes con escenarios de práctica y supervisores.',
    columns: ['Estudiante', 'Programa', 'Organización', 'Supervisor', 'Estado'], actionLabel: 'Registrar práctica',
    rows: [['Laura Gómez', 'Ingeniería de Sistemas', 'Fundación Código Abierto', 'Paula Mora', 'En curso'], ['Andrés Valencia', 'Tecnología en Sistemas', 'Nexo Digital', 'Javier Pérez', 'Pendiente']],
    fields: [{ label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Programa', placeholder: 'Programa académico' }, { label: 'Organización', placeholder: 'Empresa o entidad' }, { label: 'Supervisor', placeholder: 'Nombre del supervisor' }, { label: 'Estado', type: 'select', options: ['Pendiente', 'En curso', 'Finalizada', 'Suspendida'] }],
  },
  'P-60': {
    title: 'Homologaciones', description: 'Registra estudios previos y resuelve solicitudes de equivalencia.',
    columns: ['Radicado', 'Estudiante', 'Curso origen', 'Curso destino', 'Estado'], actionLabel: 'Registrar homologación',
    rows: [['HO-2026-015', 'Camila Díaz', 'Programación I', 'Fundamentos de programación', 'En revisión'], ['HO-2026-011', 'Mateo Rojas', 'Matemática básica', 'Cálculo I', 'Aprobada']],
    fields: [{ label: 'Radicado', placeholder: 'HO-2026-016' }, { label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Curso origen', placeholder: 'Institución y asignatura' }, { label: 'Curso destino', placeholder: 'Asignatura UNIAJC' }, { label: 'Estado', type: 'select', options: ['Pendiente', 'En revisión', 'Aprobada', 'Rechazada'] }],
  },
  'P-61': {
    title: 'Retiro de asignaturas', description: 'Gestiona solicitudes de retiro dentro de las fechas establecidas.',
    columns: ['Radicado', 'Estudiante', 'Grupo', 'Fecha límite', 'Estado'], actionLabel: 'Registrar retiro',
    rows: [['RA-2026-009', 'Samuel Torres', '841A', '2026-10-20', 'Pendiente'], ['RA-2026-006', 'Valentina Cruz', '831B', '2026-10-18', 'Aprobada']],
    fields: [{ label: 'Radicado', placeholder: 'RA-2026-010' }, { label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Grupo', placeholder: 'Código de grupo' }, { label: 'Fecha límite', type: 'date' }, { label: 'Estado', type: 'select', options: ['Pendiente', 'En revisión', 'Aprobada', 'Rechazada'] }],
  },
  'P-62': {
    title: 'Encuestas de curso', description: 'Crea encuestas de experiencia y consulta su estado de publicación.',
    columns: ['Encuesta', 'Curso', 'Población', 'Cierre', 'Estado'], actionLabel: 'Crear encuesta',
    rows: [['Experiencia de clase', 'Fundamentos', 'Grupo 841A', '2026-11-01', 'Abierta'], ['Evaluación de recursos', 'Bases de datos', 'Grupo 831B', '2026-10-28', 'Borrador']],
    fields: [{ label: 'Encuesta', placeholder: 'Título de la encuesta' }, { label: 'Curso', placeholder: 'Asignatura' }, { label: 'Población', placeholder: 'Grupo o programa' }, { label: 'Cierre', type: 'date' }, { label: 'Estado', type: 'select', options: ['Borrador', 'Abierta', 'Cerrada'] }],
  },
  'P-63': {
    title: 'Equipos institucionales', description: 'Controla inventario tecnológico, responsables y mantenimiento.',
    columns: ['Activo', 'Sede', 'Responsable', 'Próximo mantenimiento', 'Estado'], actionLabel: 'Registrar equipo',
    rows: [['Portátil LAB-028', 'Sede Norte', 'Javier Pérez', '2026-12-01', 'Asignado'], ['Proyector AV-014', 'Sede Centro', 'Marta Ríos', '2026-11-12', 'Disponible']],
    fields: [{ label: 'Activo', placeholder: 'Nombre o código del equipo' }, { label: 'Sede', placeholder: 'Ubicación' }, { label: 'Responsable', placeholder: 'Persona asignada' }, { label: 'Próximo mantenimiento', type: 'date' }, { label: 'Estado', type: 'select', options: ['Disponible', 'Asignado', 'Mantenimiento', 'Retirado'] }],
  },
  'P-64': {
    title: 'Solicitudes de soporte', description: 'Asigna incidentes técnicos y documenta su resolución.',
    columns: ['Ticket', 'Solicitante', 'Categoría', 'Asignado a', 'Estado'], actionLabel: 'Crear ticket',
    rows: [['ST-2026-108', 'Mónica Salazar', 'Acceso a plataforma', 'Mesa de ayuda', 'Abierto'], ['ST-2026-103', 'Laura Gómez', 'Conectividad', 'Soporte TI', 'En progreso']],
    fields: [{ label: 'Ticket', placeholder: 'ST-2026-109' }, { label: 'Solicitante', placeholder: 'Nombre completo' }, { label: 'Categoría', type: 'select', options: ['Acceso a plataforma', 'Conectividad', 'Equipo', 'Otro'] }, { label: 'Asignado a', placeholder: 'Equipo responsable' }, { label: 'Estado', type: 'select', options: ['Abierto', 'En progreso', 'Resuelto', 'Cerrado'] }],
  },
  'P-65': {
    title: 'Resultados de aprendizaje', description: 'Relaciona competencias, cursos y evidencias de cumplimiento.',
    columns: ['Resultado', 'Programa', 'Curso asociado', 'Indicador', 'Estado'], actionLabel: 'Crear resultado',
    rows: [['RA-IS-01 · Resolver problemas', 'Ingeniería de Sistemas', 'Fundamentos', 'Nivel básico', 'Activo'], ['RA-IS-04 · Diseñar soluciones', 'Ingeniería de Sistemas', 'Ingeniería de software', 'Nivel intermedio', 'En revisión']],
    fields: [{ label: 'Resultado', placeholder: 'Competencia o resultado' }, { label: 'Programa', placeholder: 'Programa académico' }, { label: 'Curso asociado', placeholder: 'Asignatura' }, { label: 'Indicador', placeholder: 'Criterio observable' }, { label: 'Estado', type: 'select', options: ['Borrador', 'En revisión', 'Activo', 'Archivado'] }],
  },
  'P-66': {
    title: 'Reconocimientos académicos', description: 'Registra distinciones, méritos y reconocimientos por periodo.',
    columns: ['Estudiante', 'Reconocimiento', 'Programa', 'Periodo', 'Estado'], actionLabel: 'Registrar reconocimiento',
    rows: [['Laura Gómez', 'Mención de excelencia', 'Ingeniería de Sistemas', '2026-1', 'Aprobado'], ['Mateo Rojas', 'Participación en semillero', 'Ingeniería de Sistemas', '2026-1', 'En revisión']],
    fields: [{ label: 'Estudiante', placeholder: 'Nombre completo' }, { label: 'Reconocimiento', placeholder: 'Distinción o mérito' }, { label: 'Programa', placeholder: 'Programa académico' }, { label: 'Periodo', placeholder: '2026-2' }, { label: 'Estado', type: 'select', options: ['Pendiente', 'En revisión', 'Aprobado', 'Rechazado'] }],
  },
}

export const additionalAdminForms: Record<string, DialogSpec> = Object.fromEntries(
  Object.entries(additionalAdminModules).map(([id, module]) => [id, {
    title: module.actionLabel,
    description: module.description,
    successMessage: `${module.title}: registro guardado en tu cuenta`,
    submitLabel: module.actionLabel,
    fields: module.fields,
  }]),
)
