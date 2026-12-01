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
}

export const additionalAdminForms: Record<string, DialogSpec> = Object.fromEntries(
  Object.entries(additionalAdminModules).map(([id, module]) => [id, {
    title: module.actionLabel,
    description: module.description,
    successMessage: `${module.title}: registro guardado en esta sesión de demostración`,
    submitLabel: module.actionLabel,
    fields: module.fields,
  }]),
)
