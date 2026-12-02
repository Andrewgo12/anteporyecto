import type { DialogSpec } from '@/app/componentes-generales/dialogo-interaccion'

export type VistaAdministrativa = {
  title: string
  description: string
  columns: string[]
  actionLabel?: string
  rowActionLabel?: string
}

export const vistasAdministrativas: Record<string, VistaAdministrativa> = {
  'P-23': {
    title: 'Directorio institucional de usuarios',
    description: 'Consulta las cuentas y roles almacenados en PostgreSQL.',
    columns: ['Nombre', 'Correo institucional', 'Rol', 'Estado', 'Último acceso'],
  },
  'P-24': {
    title: 'Oferta institucional de cursos y horarios',
    description: 'Consulta cursos, grupos, horarios y docentes desde PostgreSQL.',
    columns: ['Curso', 'Programa', 'Grupo', 'Horario', 'Docente'],
  },
  'P-25': {
    title: 'Matrículas de estudiantes por curso',
    description: 'Consulta las inscripciones activas y retiradas por grupo académico.',
    columns: ['Estudiante', 'Correo institucional', 'Código', 'Estado'],
    actionLabel: 'Matricular estudiante',
  },
  'P-27': {
    title: 'Bitácora de auditoría del sistema',
    description: 'Registro de solo lectura para seguimiento y trazabilidad.',
    columns: ['Fecha y hora', 'Usuario', 'Acción', 'Entidad', 'Resultado'],
  },
  'P-28': {
    title: 'Solicitudes de privacidad de titulares',
    description: 'Atiende solicitudes de consulta o eliminación de datos personales.',
    columns: ['Radicado', 'Solicitante', 'Solicitud', 'Fecha', 'Estado'],
    rowActionLabel: 'Revisar',
  },
  'P-29': {
    title: 'Catálogos de la estructura académica',
    description: 'Organiza facultades, programas, cursos y periodos.',
    columns: ['Nombre', 'Tipo', 'Código', 'Estado'],
    actionLabel: 'Nuevo elemento',
  },
  'P-30': {
    title: 'Administración de grupos académicos',
    description: 'Crea, organiza y archiva grupos del periodo actual.',
    columns: ['Grupo', 'Materia', 'Docente', 'Jornada', 'Estudiantes'],
    actionLabel: 'Crear grupo',
  },
  'P-31': {
    title: 'Perfiles administrativos y alcances',
    description: 'Define perfiles institucionales y su ámbito de gestión.',
    columns: ['Nombre', 'Correo institucional', 'Ámbito', 'Estado'],
    actionLabel: 'Asignar perfil',
  },
}

export const formulariosAdministrativos: Record<string, DialogSpec> = {
  'P-23': {
    title: 'Crear usuario',
    description: 'Registra una cuenta institucional con el rol adecuado.',
    successMessage: 'Usuario agregado a tu cuenta',
    submitLabel: 'Crear usuario',
    fields: [
      { label: 'Nombre completo', placeholder: 'Nombre y apellidos' },
      { label: 'Correo institucional', type: 'email', placeholder: 'nombre@uniajc.edu.co' },
      { label: 'Rol', type: 'select', options: ['Estudiante', 'Docente', 'Administrador'] },
      { label: 'Estado', type: 'select', options: ['Activo', 'Pendiente', 'Inactivo'] },
    ],
  },
  'P-24': {
    title: 'Crear curso',
    description: 'Completa los datos básicos para ofrecer una nueva clase.',
    successMessage: 'Curso agregado a tu cuenta',
    submitLabel: 'Crear curso',
    fields: [
      { label: 'Nombre del curso', placeholder: 'Nombre de la asignatura' },
      { label: 'Programa académico', placeholder: 'Ingeniería de Sistemas' },
      { label: 'Grupo', placeholder: 'Ej. 841A' },
      { label: 'Horario', placeholder: 'Lunes y miércoles · 10:00 a. m.' },
      { label: 'Docente responsable', placeholder: 'Nombre del docente' },
    ],
  },
  'P-25': {
    title: 'Matricular estudiante',
    description: 'Asocia un estudiante al grupo seleccionado.',
    successMessage: 'Matrícula agregada a tu cuenta',
    submitLabel: 'Matricular estudiante',
    fields: [
      { label: 'Nombre completo', placeholder: 'Nombre y apellidos' },
      { label: 'Correo institucional', type: 'email', placeholder: 'estudiante@estudiantes.uniajc.edu.co' },
      { label: 'Código estudiantil', placeholder: 'Ej. 2200417' },
      { label: 'Estado de matrícula', type: 'select', options: ['Matriculado', 'Pendiente'] },
    ],
  },
  'P-29': {
    title: 'Añadir al catálogo académico',
    description: 'Registra un elemento de la estructura académica.',
    successMessage: 'Elemento agregado a tu cuenta',
    submitLabel: 'Añadir elemento',
    fields: [
      { label: 'Nombre', placeholder: 'Nombre del elemento' },
      { label: 'Tipo', type: 'select', options: ['Facultad', 'Programa', 'Materia', 'Periodo'] },
      { label: 'Código', placeholder: 'Código institucional' },
      { label: 'Estado', type: 'select', options: ['Activo', 'Borrador'] },
    ],
  },
  'P-30': {
    title: 'Crear grupo académico',
    description: 'Organiza una clase dentro del periodo académico actual.',
    successMessage: 'Grupo agregado a tu cuenta',
    submitLabel: 'Crear grupo',
    fields: [
      { label: 'Nombre del grupo', placeholder: 'Ej. 843B' },
      { label: 'Curso', placeholder: 'Selecciona o escribe una materia' },
      { label: 'Docente responsable', placeholder: 'Nombre del docente' },
      { label: 'Jornada y horario', placeholder: 'Mañana · Lunes y miércoles' },
      { label: 'Estudiantes activos', placeholder: 'Ej. 28' },
    ],
  },
  'P-31': {
    title: 'Asignar perfil administrativo',
    description: 'Define el alcance de acceso para una cuenta autorizada.',
    successMessage: 'Perfil agregado a tu cuenta',
    submitLabel: 'Asignar perfil',
    fields: [
      { label: 'Nombre completo', placeholder: 'Nombre y apellidos' },
      { label: 'Correo institucional', type: 'email', placeholder: 'nombre@uniajc.edu.co' },
      { label: 'Ámbito', type: 'select', options: ['Institucional', 'Facultad de Ingeniería', 'Programa académico'] },
      { label: 'Estado', type: 'select', options: ['Activo', 'Pendiente', 'Inactivo'] },
    ],
  },
}
