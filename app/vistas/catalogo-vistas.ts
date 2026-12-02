import { canAccessAdminModule, type AppRole } from '@/lib/auth/roles'

export type RolVisible = 'Estudiante' | 'Docente' | 'Administrativo' | 'Administrador'

export type VistaCatalogada = {
  id: string
  nombre: string
  ruta: string
  roles: RolVisible[]
  grupo: string
}

export const vistasCatalogadas: VistaCatalogada[] = [
  { id: 'P-01', nombre: 'Acceso al campus por correo institucional', ruta: '/iniciar-sesion', roles: ['Estudiante', 'Docente', 'Administrador'], grupo: 'Acceso y cuenta' },
  { id: 'P-02', nombre: 'Recuperación de acceso por correo', ruta: '/recuperar', roles: ['Estudiante', 'Docente', 'Administrador'], grupo: 'Acceso y cuenta' },
  { id: 'P-03', nombre: 'Restablecimiento de contraseña', ruta: '/restablecer/:token', roles: ['Estudiante', 'Docente', 'Administrador'], grupo: 'Acceso y cuenta' },
  { id: 'P-04', nombre: 'Datos de cuenta y perfil académico', ruta: '/perfil', roles: ['Estudiante', 'Docente', 'Administrador'], grupo: 'Acceso y cuenta' },
  { id: 'P-05', nombre: 'Bandeja personal de notificaciones', ruta: '/notificaciones', roles: ['Estudiante', 'Docente', 'Administrador'], grupo: 'Acceso y cuenta' },
  { id: 'P-06', nombre: 'Centro de ayuda y privacidad', ruta: '/ayuda', roles: ['Estudiante', 'Docente', 'Administrador'], grupo: 'Acceso y cuenta' },
  { id: 'P-07', nombre: 'Panel de jornada del estudiante', ruta: '/estudiante', roles: ['Estudiante'], grupo: 'Estudiante' },
  { id: 'P-08', nombre: 'Agenda de clases del estudiante', ruta: '/estudiante/clases', roles: ['Estudiante'], grupo: 'Estudiante' },
  { id: 'P-09', nombre: 'Confirmación de asistencia del estudiante', ruta: '/estudiante/sesiones/:id/verificacion', roles: ['Estudiante'], grupo: 'Estudiante' },
  { id: 'P-10', nombre: 'Historial personal de asistencia', ruta: '/estudiante/asistencia', roles: ['Estudiante'], grupo: 'Estudiante' },
  { id: 'P-11', nombre: 'Consultas académicas del estudiante', ruta: '/estudiante/cursos/:id/dudas', roles: ['Estudiante'], grupo: 'Estudiante' },
  { id: 'P-12', nombre: 'Recursos recomendados por curso', ruta: '/estudiante/cursos/:id/herramientas', roles: ['Estudiante'], grupo: 'Estudiante' },
  { id: 'P-13', nombre: 'Seguimiento de entregas del estudiante', ruta: '/estudiante/cursos/:id/entregas', roles: ['Estudiante'], grupo: 'Estudiante' },
  { id: 'P-14', nombre: 'Panel de seguimiento docente', ruta: '/docente', roles: ['Docente'], grupo: 'Docente' },
  { id: 'P-15', nombre: 'Enlaces de sesión de mis cursos', ruta: '/docente/cursos/:id/enlaces', roles: ['Docente'], grupo: 'Docente' },
  { id: 'P-16', nombre: 'Control de asistencia por sesión', ruta: '/docente/sesiones/:id/asistencia', roles: ['Docente'], grupo: 'Docente' },
  { id: 'P-17', nombre: 'Preguntas para validar asistencia', ruta: '/docente/cursos/:id/preguntas', roles: ['Docente'], grupo: 'Docente' },
  { id: 'P-18', nombre: 'Informe de asistencia por curso', ruta: '/docente/cursos/:id/reporte', roles: ['Docente'], grupo: 'Docente' },
  { id: 'P-19', nombre: 'Gestión de consultas de estudiantes', ruta: '/docente/cursos/:id/dudas', roles: ['Docente'], grupo: 'Docente' },
  { id: 'P-20', nombre: 'Materiales de apoyo de mis cursos', ruta: '/docente/cursos/:id/herramientas', roles: ['Docente'], grupo: 'Docente' },
  { id: 'P-21', nombre: 'Actividades y entregas de mis grupos', ruta: '/docente/cursos/:id/tareas', roles: ['Docente'], grupo: 'Docente' },
  { id: 'P-22', nombre: 'Resumen de gestión académica', ruta: '/admin', roles: ['Administrativo', 'Administrador'], grupo: 'Administración' },
  { id: 'P-23', nombre: 'Directorio institucional de usuarios', ruta: '/admin/usuarios', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-24', nombre: 'Oferta institucional de cursos y horarios', ruta: '/admin/cursos', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-25', nombre: 'Matrículas de estudiantes por curso', ruta: '/admin/cursos/:id/matriculas', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-26', nombre: 'Parámetros globales de la plataforma', ruta: '/admin/parametros', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-27', nombre: 'Bitácora de auditoría del sistema', ruta: '/admin/auditoria', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-28', nombre: 'Solicitudes de privacidad de titulares', ruta: '/admin/reclamaciones', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-29', nombre: 'Catálogos de la estructura académica', ruta: '/admin/catalogo', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-30', nombre: 'Administración de grupos académicos', ruta: '/admin/grupos', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-31', nombre: 'Perfiles administrativos y alcances', ruta: '/admin/perfiles', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-32', nombre: 'Grupos académicos asignados al docente', ruta: '/docente/grupos', roles: ['Docente'], grupo: 'Flujos complementarios' },
  { id: 'P-33', nombre: 'Agenda semanal de clases', ruta: '/calendario', roles: ['Estudiante', 'Docente'], grupo: 'Flujos complementarios' },
  { id: 'P-34', nombre: 'Acceso a videoclase desde navegador', ruta: '/abrir-navegador', roles: ['Estudiante'], grupo: 'Flujos complementarios' },
  { id: 'P-35', nombre: 'Guía de instalación de la aplicación', ruta: '/instalar', roles: ['Estudiante', 'Docente'], grupo: 'Flujos complementarios' },
  { id: 'P-36', nombre: 'Preferencias de privacidad de la cuenta', ruta: '/perfil/privacidad', roles: ['Estudiante'], grupo: 'Flujos complementarios' },
  { id: 'P-37', nombre: 'Inventario de espacios académicos', ruta: '/admin/espacios', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-38', nombre: 'Directorio de facultades', ruta: '/admin/facultades', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-39', nombre: 'Oferta de programas académicos', ruta: '/admin/programas', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-40', nombre: 'Calendario de periodos académicos', ruta: '/admin/periodos', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-41', nombre: 'Asignaciones docentes por curso', ruta: '/admin/asignaciones', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-42', nombre: 'Programación de sesiones de clase', ruta: '/admin/sesiones', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-43', nombre: 'Solicitudes de corrección de asistencia', ruta: '/admin/correcciones-asistencia', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-44', nombre: 'Programación de evaluaciones', ruta: '/admin/evaluaciones', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-45', nombre: 'Banco institucional de preguntas', ruta: '/admin/preguntas', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-46', nombre: 'Repositorio de materiales de aprendizaje', ruta: '/admin/recursos', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-47', nombre: 'Gestión de tareas y actividades', ruta: '/admin/actividades', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-48', nombre: 'Seguimiento de entregas estudiantiles', ruta: '/admin/entregas', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-49', nombre: 'Moderación de preguntas y respuestas', ruta: '/admin/dudas', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-50', nombre: 'Comunicados institucionales', ruta: '/admin/avisos', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-51', nombre: 'Reglas de envío de notificaciones', ruta: '/admin/reglas-notificacion', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-52', nombre: 'Directorio de sedes universitarias', ruta: '/admin/sedes', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-53', nombre: 'Solicitudes de apoyo económico', ruta: '/admin/becas', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-54', nombre: 'Registro de convenios institucionales', ruta: '/admin/convenios', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-55', nombre: 'Agenda de eventos académicos', ruta: '/admin/eventos', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-56', nombre: 'Trámite de certificados académicos', ruta: '/admin/certificados', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-57', nombre: 'Programación de tutorías académicas', ruta: '/admin/tutorias', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-58', nombre: 'Atención de casos de bienestar', ruta: '/admin/bienestar', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-59', nombre: 'Seguimiento de prácticas profesionales', ruta: '/admin/practicas', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-60', nombre: 'Validación de solicitudes de homologación', ruta: '/admin/homologaciones', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-61', nombre: 'Trámite de retiro de asignaturas', ruta: '/admin/retiros', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-62', nombre: 'Encuestas de evaluación de cursos', ruta: '/admin/encuestas', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-63', nombre: 'Control de equipos institucionales', ruta: '/admin/equipos', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-64', nombre: 'Mesa de solicitudes de soporte', ruta: '/admin/soporte', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-65', nombre: 'Seguimiento de resultados de aprendizaje', ruta: '/admin/resultados-aprendizaje', roles: ['Administrador'], grupo: 'Administración' },
  { id: 'P-66', nombre: 'Registro de reconocimientos académicos', ruta: '/admin/reconocimientos', roles: ['Administrador'], grupo: 'Administración' },
]

export const pantallaInicialPorRol: Record<AppRole, string> = {
  estudiante: 'P-07',
  docente: 'P-14',
  administrativo: 'P-22',
  admin: 'P-22',
}

const rolPorNombre: Record<RolVisible, AppRole> = {
  Estudiante: 'estudiante',
  Docente: 'docente',
  Administrativo: 'administrativo',
  Administrador: 'admin',
}

export function puedeAccederAVista(id: string, rol: RolVisible) {
  const vista = vistasCatalogadas.find((item) => item.id === id)
  if (!vista) return false
  if (['P-01', 'P-02', 'P-03'].includes(vista.id)) return false
  if (rol === 'Administrador') return true
  if (vista.grupo === 'Acceso y cuenta') return true
  if (vista.id === 'P-22') return rol === 'Administrativo'
  if (vista.roles.includes(rol)) return true
  return canAccessAdminModule(rolPorNombre[rol], vista.id)
}
