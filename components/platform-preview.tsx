'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import {
  Activity, ArrowDownUp, ArrowLeft, ArrowRight, Bell, BookOpen, CalendarDays,
  Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, CircleHelp,
  ClipboardCheck, Clock3, Download, ExternalLink, FileText, Filter, Flag,
  GraduationCap, Link2, LockKeyhole, LogOut, MoreHorizontal, Plus, Search,
  Settings2, ShieldCheck, Sparkles, Users, Video, X,
} from 'lucide-react'
import InteractionDialog, { type DialogSpec } from '@/components/interaction-dialog'
import AdminWorkspaceScreen, { AdminWorkspaceProvider } from '@/components/admin-workspace-screen'
import { demoPersonas, type DemoPersona } from '@/components/demo-personas'
import { additionalAdminModules } from '@/components/additional-admin-modules'

const additionalAdminModuleIds = new Set(Object.keys(additionalAdminModules))

type Role = 'Estudiante' | 'Docente' | 'Administrador'
type Screen = { id: string; name: string; route: string; roles: Role[]; group: string }

const screens: Screen[] = [
  { id: 'P-01', name: 'Inicio de sesión', route: '/iniciar-sesion', roles: ['Estudiante','Docente','Administrador'], group: 'Acceso y cuenta' },
  { id: 'P-02', name: 'Recuperar contraseña', route: '/recuperar', roles: ['Estudiante','Docente','Administrador'], group: 'Acceso y cuenta' },
  { id: 'P-03', name: 'Nueva contraseña', route: '/restablecer/:token', roles: ['Estudiante','Docente','Administrador'], group: 'Acceso y cuenta' },
  { id: 'P-04', name: 'Mi perfil', route: '/perfil', roles: ['Estudiante','Docente','Administrador'], group: 'Acceso y cuenta' },
  { id: 'P-05', name: 'Notificaciones', route: '/notificaciones', roles: ['Estudiante','Docente','Administrador'], group: 'Acceso y cuenta' },
  { id: 'P-06', name: 'Ayuda y privacidad', route: '/ayuda', roles: ['Estudiante','Docente','Administrador'], group: 'Acceso y cuenta' },
  { id: 'P-07', name: 'Inicio del estudiante', route: '/estudiante', roles: ['Estudiante'], group: 'Estudiante' },
  { id: 'P-08', name: 'Clases de hoy', route: '/estudiante/clases', roles: ['Estudiante'], group: 'Estudiante' },
  { id: 'P-09', name: 'Verificación de presencia', route: '/estudiante/sesiones/:id/verificacion', roles: ['Estudiante'], group: 'Estudiante' },
  { id: 'P-10', name: 'Mi asistencia', route: '/estudiante/asistencia', roles: ['Estudiante'], group: 'Estudiante' },
  { id: 'P-11', name: 'Muro de dudas', route: '/estudiante/cursos/:id/dudas', roles: ['Estudiante'], group: 'Estudiante' },
  { id: 'P-12', name: 'Herramientas recomendadas', route: '/estudiante/cursos/:id/herramientas', roles: ['Estudiante'], group: 'Estudiante' },
  { id: 'P-13', name: 'Entregas (semáforo)', route: '/estudiante/cursos/:id/entregas', roles: ['Estudiante'], group: 'Estudiante' },
  { id: 'P-14', name: 'Inicio del docente', route: '/docente', roles: ['Docente'], group: 'Docente' },
  { id: 'P-15', name: 'Enlaces de mis cursos', route: '/docente/cursos/:id/enlaces', roles: ['Docente'], group: 'Docente' },
  { id: 'P-16', name: 'Asistencia de la sesión', route: '/docente/sesiones/:id/asistencia', roles: ['Docente'], group: 'Docente' },
  { id: 'P-17', name: 'Banco de preguntas', route: '/docente/cursos/:id/preguntas', roles: ['Docente'], group: 'Docente' },
  { id: 'P-18', name: 'Reporte de asistencia', route: '/docente/cursos/:id/reporte', roles: ['Docente'], group: 'Docente' },
  { id: 'P-19', name: 'Muro de dudas (docente)', route: '/docente/cursos/:id/dudas', roles: ['Docente'], group: 'Docente' },
  { id: 'P-20', name: 'Herramientas (docente)', route: '/docente/cursos/:id/herramientas', roles: ['Docente'], group: 'Docente' },
  { id: 'P-21', name: 'Tareas y semáforo', route: '/docente/cursos/:id/tareas', roles: ['Docente'], group: 'Docente' },
  { id: 'P-22', name: 'Inicio del administrador', route: '/admin', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-23', name: 'Usuarios', route: '/admin/usuarios', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-24', name: 'Cursos y horarios', route: '/admin/cursos', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-25', name: 'Matrículas', route: '/admin/cursos/:id/matriculas', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-26', name: 'Parámetros', route: '/admin/parametros', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-27', name: 'Auditoría', route: '/admin/auditoria', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-28', name: 'Reclamaciones de datos', route: '/admin/reclamaciones', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-29', name: 'Catálogo académico', route: '/admin/catalogo', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-30', name: 'Grupos', route: '/admin/grupos', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-31', name: 'Perfiles administrativos', route: '/admin/perfiles', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-32', name: 'Docente: mis grupos', route: '/docente/grupos', roles: ['Docente'], group: 'Flujos complementarios' },
  { id: 'P-33', name: 'Mi calendario', route: '/calendario', roles: ['Estudiante','Docente'], group: 'Flujos complementarios' },
  { id: 'P-34', name: 'Abrir en el navegador', route: '/abrir-navegador', roles: ['Estudiante'], group: 'Flujos complementarios' },
  { id: 'P-35', name: 'Guía para instalar la aplicación', route: '/instalar', roles: ['Estudiante','Docente'], group: 'Flujos complementarios' },
  { id: 'P-36', name: 'Privacidad y fotografía', route: '/perfil/privacidad', roles: ['Estudiante'], group: 'Flujos complementarios' },
  { id: 'P-37', name: 'Espacios académicos', route: '/admin/espacios', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-38', name: 'Facultades', route: '/admin/facultades', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-39', name: 'Programas académicos', route: '/admin/programas', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-40', name: 'Periodos académicos', route: '/admin/periodos', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-41', name: 'Asignación de docentes', route: '/admin/asignaciones', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-42', name: 'Sesiones de clase', route: '/admin/sesiones', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-43', name: 'Correcciones de asistencia', route: '/admin/correcciones-asistencia', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-44', name: 'Evaluaciones', route: '/admin/evaluaciones', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-45', name: 'Banco de preguntas', route: '/admin/preguntas', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-46', name: 'Recursos de aprendizaje', route: '/admin/recursos', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-47', name: 'Tareas y actividades', route: '/admin/actividades', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-48', name: 'Entregas estudiantiles', route: '/admin/entregas', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-49', name: 'Dudas y respuestas', route: '/admin/dudas', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-50', name: 'Avisos institucionales', route: '/admin/avisos', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-51', name: 'Reglas de notificación', route: '/admin/reglas-notificacion', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-52', name: 'Sedes universitarias', route: '/admin/sedes', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-53', name: 'Solicitudes de beca', route: '/admin/becas', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-54', name: 'Convenios institucionales', route: '/admin/convenios', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-55', name: 'Eventos académicos', route: '/admin/eventos', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-56', name: 'Solicitudes de certificado', route: '/admin/certificados', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-57', name: 'Tutorías académicas', route: '/admin/tutorias', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-58', name: 'Atención de bienestar', route: '/admin/bienestar', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-59', name: 'Prácticas profesionales', route: '/admin/practicas', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-60', name: 'Homologaciones', route: '/admin/homologaciones', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-61', name: 'Retiro de asignaturas', route: '/admin/retiros', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-62', name: 'Encuestas de curso', route: '/admin/encuestas', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-63', name: 'Equipos institucionales', route: '/admin/equipos', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-64', name: 'Solicitudes de soporte', route: '/admin/soporte', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-65', name: 'Resultados de aprendizaje', route: '/admin/resultados-aprendizaje', roles: ['Administrador'], group: 'Administración' },
  { id: 'P-66', name: 'Reconocimientos académicos', route: '/admin/reconocimientos', roles: ['Administrador'], group: 'Administración' },
]

const iconFor = (group: string) => group === 'Estudiante' ? BookOpen : group === 'Docente' ? GraduationCap : group === 'Administración' ? Settings2 : ShieldCheck

export default function PlatformPreview({ userName }: { userName: string }) {
  const router = useRouter()
  const [role, setRole] = useState<Role>('Estudiante')
  const [persona, setPersona] = useState<DemoPersona>(demoPersonas[0])
  const [activeId, setActiveId] = useState('P-07')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<DialogSpec | null>(null)
  const [notificationsRead, setNotificationsRead] = useState(false)
  const [tab, setTab] = useState('Todas')
  const [showAll, setShowAll] = useState(false)
  const [week, setWeek] = useState(0)
  const visibleScreens = useMemo(() => screens.filter((screen) => (showAll || screen.roles.includes(role)) && `${screen.id} ${screen.name}`.toLowerCase().includes(search.toLowerCase())), [role, search, showAll])
  const current = screens.find((screen) => screen.id === activeId) ?? screens[6]
  const selectRole = (next: Role) => { setRole(next); setShowAll(false); const first = screens.find((item) => item.roles.includes(next) && item.group !== 'Acceso y cuenta'); if (first) setActiveId(first.id) }
  const selectPersona = (next: DemoPersona) => { setPersona(next); setRole(next.role); setShowAll(false); setActiveId(next.screenId); setNotice('') }
  const choose = (id: string) => { setActiveId(id); setShowAll(false); setNotice('') }
  const action = (message: string) => {
    const normalized = message.toLowerCase()
    const dialogByAction: Array<[RegExp, DialogSpec]> = [
      [/formulario para publicar enlace/, { title: 'Publicar enlace de clase', description: 'Comparte con tu grupo un acceso claro y actualizado a la sesión virtual.', fields: [{ label: 'Nombre de la clase', placeholder: 'Fundamentos de programación' }, { label: 'Enlace de la sesión', placeholder: 'https://...' }, { label: 'Fecha de la clase', type: 'date' }, { label: 'Nota para el grupo', type: 'textarea', placeholder: 'Agrega una indicación opcional' }] }],
      [/formulario para crear una tarea/, { title: 'Crear una tarea', description: 'Define la actividad y deja visible la fecha límite para tus estudiantes.', fields: [{ label: 'Nombre de la actividad', placeholder: 'Taller 05 · Arreglos' }, { label: 'Curso', placeholder: 'Fundamentos de programación' }, { label: 'Fecha y hora límite', type: 'datetime-local' }, { label: 'Instrucciones', type: 'textarea', placeholder: 'Describe qué deben entregar' }] }],
      [/^recomendar herramienta/, { title: 'Recomendar una herramienta', description: 'Añade un recurso útil al espacio de aprendizaje del curso.', fields: [{ label: 'Nombre del recurso', placeholder: 'Nombre de la herramienta' }, { label: 'Dirección web', placeholder: 'https://...' }, { label: '¿Para qué sirve?', type: 'textarea', placeholder: 'Describe brevemente el recurso' }] }],
      [/^nueva pregunta agregada/, { title: 'Agregar pregunta al banco', description: 'Prepara una pregunta para la verificación de asistencia.', fields: [{ label: 'Enunciado', type: 'textarea', placeholder: 'Escribe la pregunta' }, { label: 'Respuesta correcta', placeholder: 'Escribe la respuesta' }, { label: 'Opciones de respuesta', type: 'textarea', placeholder: 'Una opción por línea' }] }],
      [/edición de perfil/, { title: 'Editar perfil', description: 'Actualiza la información de la cuenta de demostración.', fields: [{ label: 'Nombres', placeholder: 'Kevin Andrés' }, { label: 'Apellidos', placeholder: 'González Dinas' }, { label: 'Correo institucional', type: 'email', placeholder: 'nombre@uniajc.edu.co' }, { label: 'Programa académico', placeholder: 'Ingeniería de Sistemas' }] }],
      [/^crear grupo/, { title: 'Crear grupo académico', description: 'Organiza una nueva clase dentro del periodo académico actual.', fields: [{ label: 'Nombre del grupo', placeholder: '843B' }, { label: 'Curso', placeholder: 'Selecciona o escribe una materia' }, { label: 'Docente responsable', placeholder: 'Nombre del docente' }, { label: 'Jornada y horario', placeholder: 'Mañana · Lunes y miércoles' }] }],
    ]
    const matchingDialog = dialogByAction.find(([pattern]) => pattern.test(normalized))
    if (matchingDialog) { setDialog(matchingDialog[1]); return }
    setNotice(message)
    window.setTimeout(() => setNotice(''), 2800)
  }
  const markNotificationsRead = () => {
    setNotificationsRead(true)
    setNotice('Notificaciones marcadas como leídas')
    window.setTimeout(() => setNotice(''), 2800)
  }
  const groups = [...new Set(visibleScreens.map((screen) => screen.group))]
  const accountInitials = userName.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toLocaleUpperCase('es')

  async function handleSignOut() {
    await authClient.signOut()
    router.replace('/iniciar-sesion')
    router.refresh()
  }

  return (
    <AdminWorkspaceProvider>
    <div className="platform-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Video size={19} strokeWidth={2.3} /></div><div><strong>aula<span>+</span></strong><small>UNIAJC · Sede Norte</small></div></div>
        <div className="role-caption">VISTA DEL PROTOTIPO</div>
        <div className="role-switch" role="group" aria-label="Seleccionar rol">
          {(['Estudiante','Docente','Administrador'] as Role[]).map((item) => <button key={item} className={role === item && !showAll ? 'role-option selected' : 'role-option'} onClick={() => selectRole(item)}>{item === 'Estudiante' ? 'Est.' : item === 'Administrador' ? 'Admin' : item}</button>)}
        </div>
        <button className={showAll ? 'all-views active' : 'all-views'} onClick={() => setShowAll((value) => !value)}><LayersIcon />Todas las vistas <span>{screens.length}</span></button>
        <label className="screen-search"><Search size={15} /><input aria-label="Buscar vista" placeholder="Buscar pantalla..." value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label>
        <nav className="screen-nav" aria-label="Navegación del prototipo">
          {groups.map((group) => { const GroupIcon = iconFor(group); return <section className="nav-group" key={group}><div className="nav-heading"><GroupIcon size={14} />{group}<span>{visibleScreens.filter((item) => item.group === group).length}</span></div>{visibleScreens.filter((item) => item.group === group).map((item) => <button key={item.id} onClick={() => choose(item.id)} className={activeId === item.id ? 'screen-link active' : 'screen-link'}><span className="screen-code">{item.id}</span><span>{item.name}</span></button>)}</section> })}
          {visibleScreens.length === 0 && <p className="empty-search">No se encontraron pantallas.</p>}
        </nav>
        <div className="sidebar-footer"><div className="avatar avatar-small">{accountInitials}</div><div><strong>{userName}</strong><small>Cuenta autenticada · {persona.role} de prueba</small></div><button aria-label="Cerrar sesión" onClick={() => void handleSignOut()}><LogOut size={16} /></button></div>
      </aside>

      <main className="workspace">
        <header className="topbar"><div className="breadcrumbs"><span>Prototipo</span><ChevronRight size={14} /><span>{current.group}</span><ChevronRight size={14} /><strong>{current.name}</strong></div><div className="top-actions"><span className="preview-badge"><span /> Vista preliminar</span><button className="icon-button" aria-label="Ayuda" onClick={() => choose('P-06')}><CircleHelp size={18} /></button><button className="icon-button notification-trigger" aria-label="Abrir centro de notificaciones" onClick={() => setDialog({ kind: 'notifications' })}><Bell size={18} />{!notificationsRead && <i />}</button><div className="avatar">{persona.initials}</div></div></header>
        <div className="screen-stage">
          <div className="page-intro"><div><div className="eyebrow">{current.id} <span>•</span> {current.route}</div><h1>{screenTitle(current.id, current.name, persona.name.split(' ')[0])}</h1><p>{screenSubtitle(current.id, current.name)}</p></div><button className="outline-button" onClick={() => action(`Ruta de referencia: ${current.route}`)}><ExternalLink size={15} /> Ver especificación</button></div>
          <PrototypeScreen id={current.id} role={role} tab={tab} setTab={setTab} week={week} setWeek={setWeek} action={action} notificationsRead={notificationsRead} onMarkNotificationsRead={markNotificationsRead} onSelectPersona={selectPersona} />
        </div>
        <footer className="stage-footer"><span><ShieldCheck size={14} /> Datos de ejemplo · No representa información real</span><span>Anteproyecto de grado · UNIAJC <span className="footer-sep">/</span> 2026</span></footer>
        {notice && <div className="toast" role="status"><Check size={16} />{notice}<button aria-label="Cerrar aviso" onClick={() => setNotice('')}><X size={14} /></button></div>}
        {dialog && <InteractionDialog spec={dialog} notificationsRead={notificationsRead} onClose={() => setDialog(null)} onSave={(message) => { setDialog(null); setNotice(message); window.setTimeout(() => setNotice(''), 2800) }} onMarkNotificationsRead={() => { setDialog(null); markNotificationsRead() }} />}
      </main>
    </div>
    </AdminWorkspaceProvider>
  )
}

function LayersIcon() { return <div className="layers-icon"><span /><span /><span /></div> }

function screenTitle(id: string, name: string, personaName = 'Kevin') {
  if (id === 'P-07') return `¡Hola, ${personaName}!`
  if (id === 'P-14') return `¡Buen día, ${personaName}!`
  const titles: Record<string,string> = { 'P-08':'Clases de hoy','P-09':'Verifica tu presencia','P-10':'Mi asistencia','P-11':'Muro de dudas','P-12':'Herramientas recomendadas','P-13':'Entregas de tus cursos','P-14':'¡Buen día, Javier!','P-15':'Enlaces de mis cursos','P-16':'Asistencia de la sesión','P-17':'Banco de preguntas','P-18':'Reporte de asistencia','P-19':'Dudas de tus estudiantes','P-20':'Herramientas del curso','P-21':'Tareas y semáforo','P-22':'Panel de administración','P-23':'Usuarios','P-24':'Cursos y horarios','P-25':'Matrículas del curso','P-26':'Parámetros del sistema','P-27':'Registro de auditoría','P-28':'Reclamaciones de datos','P-29':'Catálogo académico','P-30':'Grupos académicos','P-31':'Perfiles administrativos','P-32':'Mis grupos','P-33':'Mi calendario','P-36':'Privacidad y fotografía','P-37':'Espacios académicos','P-38':'Facultades','P-39':'Programas académicos','P-40':'Periodos académicos','P-41':'Asignación de docentes','P-42':'Sesiones de clase','P-43':'Correcciones de asistencia','P-44':'Evaluaciones','P-45':'Banco de preguntas','P-46':'Recursos de aprendizaje','P-47':'Tareas y actividades','P-48':'Entregas estudiantiles','P-49':'Dudas y respuestas','P-50':'Avisos institucionales','P-51':'Reglas de notificación' }
  return titles[id] ?? name
}
function screenSubtitle(id: string, name: string) {
  const captions: Record<string,string> = { 'P-07':'Aquí tienes lo importante para empezar tu jornada.','P-08':'Tus clases y enlaces para hoy, en un solo lugar.','P-09':'Confirma tu asistencia en pocos pasos, sin salir de clase.','P-10':'Consulta el registro de tus sesiones y novedades.','P-11':'Pregunta, comparte y encuentra respuestas de tu curso.','P-13':'Organiza tus próximas entregas y prioriza lo urgente.','P-14':'Un resumen de tus cursos y pendientes de hoy.','P-16':'Gestiona la asistencia de tu grupo en tiempo real.','P-06':'Resuelve dudas sobre tus cursos, tu cuenta y tus datos personales.','P-22':'Vista general de la actividad académica.','P-33':'Consulta las clases programadas para tus grupos.','P-34':'Continúa tus clases aunque tengas inconvenientes con la aplicación.','P-35':'Sigue los pasos según el dispositivo que utilizas.','P-36':'Tú decides sobre el uso de tu fotografía.' }
  return captions[id] ?? `Gestiona ${name.toLowerCase()} de forma sencilla y segura.`
}

function PrototypeScreen({ id, role, tab, setTab, week, setWeek, action, notificationsRead, onMarkNotificationsRead, onSelectPersona }: { id:string; role:Role; tab:string; setTab:(value:string)=>void; week:number; setWeek:(value:number)=>void; action:(message:string)=>void; notificationsRead:boolean; onMarkNotificationsRead:()=>void; onSelectPersona:(persona:DemoPersona)=>void }) {
  if (['P-01','P-02','P-03'].includes(id)) return <AuthScreen id={id} action={action} onSelectPersona={onSelectPersona} />
  if (id === 'P-09') return <AttendanceCheck action={action} />
  if (id === 'P-33') return <CalendarScreen week={week} setWeek={setWeek} action={action} />
  if (id === 'P-07' || id === 'P-14' || id === 'P-22') return <Dashboard id={id} action={action} />
  if (id === 'P-11' || id === 'P-19') return <QuestionsScreen role={role} action={action} />
  if (id === 'P-13' || id === 'P-21') return <AssignmentsScreen role={role} action={action} />
  if (id === 'P-16' || id === 'P-10' || id === 'P-18') return <AttendanceScreen id={id} action={action} />
  if (id === 'P-08' || id === 'P-15' || id === 'P-32') return <ClassesScreen id={id} action={action} />
  if (id === 'P-04' || id === 'P-36') return <ProfileScreen id={id} action={action} />
  if (id === 'P-05') return <NotificationsScreen notificationsRead={notificationsRead} onMarkRead={onMarkNotificationsRead} />
  if (id === 'P-12' || id === 'P-17' || id === 'P-20') return <ResourcesScreen id={id} action={action} />
  if ((id.startsWith('P-2') && id !== 'P-21') || additionalAdminModuleIds.has(id)) return <AdminWorkspaceScreen id={id} />
  return <UtilityScreen id={id} action={action} />
}

function Dashboard({ id, action }: {id:string; action:(message:string)=>void}) {
  const admin = id === 'P-22', teacher = id === 'P-14'
  return <>
    <div className="welcome-line"><div className="welcome-date"><CalendarDays size={15} /> Jueves, 8 de octubre de 2026 <span>·</span> Jornada mañana</div><button className="text-button" onClick={() => action('Mostrando calendario de la semana')}><CalendarDays size={15} /> Ver calendario</button></div>
    <div className="stat-grid">{(admin ? [['Grupos activos','24','+3 este periodo','blue'],['Estudiantes','846','En 24 grupos','purple'],['Sesiones hoy','18','4 en curso','mint'],['Disponibilidad','99,8%','Últimos 30 días','amber']] : teacher ? [['Mis cursos','4','2 clases esta semana','blue'],['Dudas pendientes','8','3 nuevas hoy','amber'],['Tareas por vencer','3','Próximos 7 días','rose'],['Asistencia reciente','92%','Promedio del periodo','mint']] : [['Clases hoy','3','Próxima a las 10:00 a. m.','blue'],['Asistencia','92%','Este periodo','mint'],['Entregas próximas','2','Una para mañana','amber'],['Dudas respondidas','4','En esta semana','purple']]).map(([label,value,desc,color]) => <div className="stat-card" key={label}><div className={`stat-icon ${color}`}>{label.includes('Clases')||label.includes('Sesiones') ? <CalendarDays size={17}/> : label.includes('Dudas') ? <BookOpen size={17}/> : label.includes('Disponibilidad') ? <Activity size={17}/> : label.includes('Estudiantes') ? <Users size={17}/> : label.includes('Asistencia') ? <ClipboardCheck size={17}/> : <Clock3 size={17}/>}</div><span>{label}</span><strong>{value}</strong><small>{desc}</small></div>)}</div>
    <div className="dashboard-columns"><section className="panel next-class"><div className="panel-heading"><div><span className="section-kicker">{admin ? 'ACTIVIDAD ACADÉMICA' : 'TU SIGUIENTE CLASE'}</span><h2>{admin ? 'Panorama de hoy' : teacher ? 'Próxima clase' : 'Fundamentos de programación'}</h2></div><button className="more-button" aria-label="Más opciones"><MoreHorizontal size={19}/></button></div><div className="class-detail"><div className="subject-icon"><BookOpen size={20}/></div><div className="class-copy"><strong>{admin ? 'Sesiones activas' : teacher ? 'Ingeniería de software' : 'Fundamentos de programación'}</strong><span>{admin ? '4 clases en curso en sede norte' : 'Grupo 841A · Aula virtual en Teams'}</span></div><span className="time-pill"><span/> {admin ? 'EN VIVO' : '10:00 a. m.'}</span></div><div className="class-meta"><span><Clock3 size={14}/>{admin ? 'Actualizado hace 2 min' : 'Hoy · 10:00 – 11:30 a. m.'}</span><span><Users size={14}/>{admin ? '4 docentes conectados' : '32 estudiantes'}</span></div>{!admin && <div className="join-link"><div className="link-icon"><Link2 size={17}/></div><div><small>ENLACE VIGENTE</small><strong>teams.microsoft.com / reunión-841a</strong></div><button aria-label="Copiar enlace" onClick={() => action('Enlace copiado al portapapeles')}><Link2 size={16}/></button><button className="join-button" onClick={() => action('Abriendo la clase virtual')}>Ingresar <ArrowRight size={15}/></button></div>}</section>
    <section className="panel today-panel"><div className="panel-heading"><div><span className="section-kicker">{admin ? 'ESTADO DEL SISTEMA' : 'AGENDA DE HOY'}</span><h2>{admin ? 'Estado general' : 'Tu jornada'}</h2></div><span className="live-tag"><i/> Al día</span></div>{admin ? <div className="system-list"><div><span className="system-dot green"/><span>Servicio de plataforma</span><strong>Operativo</strong></div><div><span className="system-dot green"/><span>Disponibilidad mensual</span><strong>99,8%</strong></div><div><span className="system-dot amber"/><span>Reclamaciones abiertas</span><strong>2 pendientes</strong></div></div> : <div className="agenda-list"><AgendaItem time="8:00" title="Matemáticas discretas" place="Meet · Grupo 841A" status="Finalizada" tone="muted"/><AgendaItem time="10:00" title="Fundamentos de programación" place="Teams · Grupo 841A" status="En 20 min" tone="blue"/><AgendaItem time="2:00" title="Bases de datos" place="Zoom · Grupo 831B" status="Próxima" tone="amber"/></div>}</section></div>
    <div className="bottom-panels"><section className="panel mini-panel"><div className="panel-heading"><div><span className="section-kicker">{admin ? 'GESTIÓN' : 'PARA HOY'}</span><h2>{admin ? 'Accesos rápidos' : teacher ? 'Pendientes del curso' : 'Lo que sigue'}</h2></div><button className="text-button" onClick={() => action('Abriendo el detalle')}>Ver todo <ArrowRight size={14}/></button></div><div className="quick-list">{(admin ? [['+','Crear grupo','Nuevo grupo académico'],['U','Gestionar usuarios','Revisar cuentas activas'],['A','Ver auditoría','Últimos movimientos']] : teacher ? [['?','Responder dudas','3 preguntas nuevas'],['↗','Revisar entregas','2 vencen esta semana'],['✓','Tomar asistencia','Clase de las 10:00 a. m.']] : [['✓','Confirmar asistencia','Fundamentos de programación'],['↗','Entrega de programación','Vence mañana, 11:59 p. m.'],['?','Revisar respuestas','Muro de dudas del curso']]).map(([icon,title,desc])=><button key={title} className="quick-row" onClick={() => action(`${title}: acción de demostración`)}><span className="quick-dot">{icon}</span><span><strong>{title}</strong><small>{desc}</small></span><ChevronRight size={16}/></button>)}</div></section><section className="panel tip-panel"><div className="tip-top"><div className="tip-icon"><Sparkles size={16}/></div><span>UN CONSEJO</span></div><h2>{admin ? 'Tu gestión, más simple' : 'Todo en un solo lugar'}</h2><p>{admin ? 'Organiza los grupos del nuevo periodo desde el módulo de Grupos.' : 'Encuentra enlaces, tareas y avisos de tus cursos sin cambiar de plataforma.'}</p><button className="tip-link" onClick={() => action('Abriendo guía rápida')}>Explorar guía <ArrowRight size={14}/></button></section></div>
  </>
}
function AgendaItem({time,title,place,status,tone}:{time:string;title:string;place:string;status:string;tone:string}) { return <div className="agenda-item"><span className="agenda-time">{time}<small>{time === '2:00' ? 'p. m.' : 'a. m.'}</small></span><span className="agenda-track"/><div className="agenda-copy"><strong>{title}</strong><small>{place}</small></div><span className={`status-pill ${tone}`}>{status}</span></div> }

function ClassesScreen({id,action}:{id:string;action:(message:string)=>void}) {
 const teacher = id !== 'P-08', today = id === 'P-08'
 return <div className="panel data-panel"><div className="data-toolbar"><div className="segmented"><button className="selected">{today ? 'Hoy' : teacher ? 'Mis cursos' : 'Mis grupos'}</button><button onClick={() => action('Cambiando a vista semanal')}>{today ? 'Esta semana' : 'Archivados'}</button></div><div className="toolbar-actions"><label className="inline-search"><Search size={15}/><input placeholder="Buscar curso" /></label><button className="outline-button" onClick={() => action('Filtro aplicado')}><Filter size={15}/>Filtros</button>{teacher && <button className="primary-button" onClick={() => action('Formulario para publicar enlace')}><Plus size={16}/>Publicar enlace</button>}</div></div><div className="class-list">{[['10:00 a. m.','Fundamentos de programación','841A','Teams','Enlace vigente','blue'],['11:00 a. m.','Matemáticas discretas','841A','Google Meet','Finalizada','muted'],['2:00 p. m.','Bases de datos','831B','Zoom','Próxima clase','amber']].map(([time,title,group,platform,status,tone],i)=><article className="class-row-card" key={title}><div className={`class-date-icon ${i===0?'today':''}`}><span>OCT</span><strong>{8+i}</strong></div><div className="class-row-main"><div className="class-row-title"><strong>{title}</strong><span className={`status-pill ${tone}`}>{status}</span></div><p>{group} · Ingeniería de Sistemas</p><div className="class-row-meta"><span><Clock3 size={13}/>{time}</span><span><Video size={13}/>{platform}</span></div></div><button className="outline-button row-action" onClick={() => action(teacher ? 'Abriendo enlace y opciones del curso' : 'Abriendo enlace de la clase')}>{teacher ? 'Gestionar' : 'Ver clase'} <ArrowRight size={14}/></button></article>)}</div></div>
}
function AttendanceScreen({id,action}:{id:string;action:(message:string)=>void}) {
 const isTeacher = id === 'P-16', isReport = id === 'P-18'
 return <><div className="stat-grid compact-stats">{[['Presentes','28','green'],['Pendientes','3','amber'],['Ausentes','1','rose'],['Total del grupo','32','blue']].map(([l,n,c])=><div className="stat-card compact" key={l}><div className={`mini-status ${c}`}/><span>{l}</span><strong>{n}</strong></div>)}</div><section className="panel data-panel"><div className="data-toolbar"><div><span className="section-kicker">{isReport?'REPORTE DEL PERIODO':'SESIÓN EN CURSO'}</span><h2>{isReport?'Fundamentos de programación · Grupo 841A':'Fundamentos de programación · 8 de octubre'}</h2></div><div className="toolbar-actions"><button className="outline-button" onClick={() => action('Descargando reporte CSV')}><Download size={15}/>Exportar</button>{isTeacher && <button className="primary-button" onClick={() => action('Verificación de asistencia abierta')}><ClipboardCheck size={15}/>Abrir verificación</button>}</div></div><div className="table-wrap"><table><thead><tr><th>Estudiante</th><th>Hora de ingreso</th><th>Verificación</th><th>Estado</th>{isTeacher&&<th aria-label="Acciones"/>}</tr></thead><tbody>{[['Laura Gómez','9:58 a. m.','Pregunta correcta','Presente'],['Mateo Rojas','10:01 a. m.','Sin fotografía','Presente'],['Valentina Cruz','—','Pendiente de validar','Pendiente'],['Samuel Torres','—','No registró ingreso','Ausente']].map(([n,t,v,s])=><tr key={n}><td><div className="person-cell"><div className="avatar avatar-table">{n.split(' ').map(x=>x[0]).join('')}</div><strong>{n}</strong></div></td><td>{t}</td><td>{v}</td><td><span className={`status-pill ${s==='Presente'?'green':s==='Ausente'?'rose':'amber'}`}>{s}</span></td>{isTeacher&&<td><button className="more-button" aria-label={`Opciones para ${n}`}><MoreHorizontal size={17}/></button></td>}</tr>)}</tbody></table></div><div className="table-footer"><span>Mostrando 4 de 32 estudiantes</span><div><button aria-label="Página anterior"><ChevronLeft size={16}/></button><button className="page-number">1</button><button>2</button><button>3</button><button aria-label="Página siguiente"><ChevronRight size={16}/></button></div></div></section></>
}
function QuestionsScreen({role,action}:{role:Role;action:(message:string)=>void}) {
 const [filter,setFilter] = useState('Todas')
 const teacher = role === 'Docente'
 return <div className="questions-layout"><section className="panel questions-panel"><div className="data-toolbar"><div><span className="section-kicker">FUNDAMENTOS DE PROGRAMACIÓN · GRUPO 841A</span><h2>{teacher?'Conversación del curso':'Dudas recientes'}</h2></div><span className="count-badge">3 sin responder</span></div><div className="filter-tabs">{['Todas','Sin responder','Resueltas'].map(item=><button className={filter===item?'active':''} key={item} onClick={()=>{setFilter(item);action(`Filtro: ${item}`)}}>{item}</button>)}</div><div className="question-list">{[['MR','Mateo Rojas','¿Cómo se recorre una matriz bidimensional?','hace 12 min','Programación · Ciclos y matrices','3'],['VC','Valentina Cruz','¿Podrían compartir un ejemplo de función recursiva?','hace 1 h','Programación · Funciones','1'],['ST','Samuel Torres','¿La entrega incluye pseudocódigo?','ayer','Taller 04 · Entregas','0']].map(([initials,name,q,time,tag,replies],i)=><article className="question-card" key={q}><div className="avatar question-avatar">{initials}</div><div className="question-content"><div className="question-author"><strong>{name}</strong><span>{time}</span></div><p>{q}</p><div className="question-foot"><span className="topic-tag">{tag}</span><span>{replies} respuestas</span></div>{teacher && i===0 && <div className="reply-box"><input aria-label="Escribe una respuesta" placeholder="Escribe una respuesta para el curso..."/><button className="primary-button" onClick={() => action('Respuesta publicada en el muro')}><ArrowRight size={15}/>Responder</button></div>}</div><span className={`status-pill ${i===2?'green':'amber'}`}>{i===2?'Resuelta':'Abierta'}</span></article>)}</div>{!teacher&&<div className="composer"><div className="avatar">KG</div><input aria-label="Escribe tu pregunta" placeholder="¿Qué te gustaría preguntar al curso?"/><button className="primary-button" onClick={() => action('Tu duda quedó publicada')}><Plus size={16}/>Publicar duda</button></div>}</section><aside className="panel questions-aside"><div className="aside-icon"><BookOpen size={19}/></div><h2>Un espacio para aprender</h2><p>Comparte tus preguntas con el curso. Tu docente recibirá un resumen para acompañarte.</p><div className="aside-stat"><span>Temas recientes</span><strong>12</strong></div><div className="topic-chip-list"><span>Funciones</span><span>Variables</span><span>Entregas</span></div></aside></div>
}
function AssignmentsScreen({role,action}:{role:Role;action:(message:string)=>void}) {
 const teacher = role === 'Docente'
 const rows = [['Taller 04 · Ciclos','Fundamentos de programación','9 oct · 11:59 p. m.','red','Prioridad alta'],['Lectura: modelo relacional','Bases de datos','12 oct · 11:59 p. m.','amber','Próxima'],['Quiz de lógica','Matemáticas discretas','16 oct · 8:00 a. m.','green','A tiempo'],['Proyecto de curso','Ingeniería de software','22 oct · 11:59 p. m.','gray','Sin iniciar']]
 return <><div className="assignment-summary">{[['Vencen pronto','2','rose'],['En los próximos 7 días','3','amber'],['A tiempo','5','green']].map(([l,n,c])=><div className={`summary-tile ${c}`} key={l}><div><span>{l}</span><strong>{n}</strong></div><div className="summary-spark"/></div>)}</div><section className="panel data-panel"><div className="data-toolbar"><div className="segmented">{['Todas','Esta semana','Completadas'].map((item,i)=><button key={item} className={i===0?'selected':''} onClick={()=>action(`Mostrando: ${item}`)}>{item}</button>)}</div>{teacher&&<button className="primary-button" onClick={()=>action('Formulario para crear una tarea')}><Plus size={16}/>Nueva tarea</button>}</div><div className="assignment-list">{rows.map(([title,course,due,tone,status])=><article className="assignment-row" key={title}><div className={`assignment-marker ${tone}`}><FileText size={17}/></div><div className="assignment-name"><strong>{title}</strong><span>{course}</span></div><div className="assignment-due"><small>{teacher?'Fecha límite':'ENTREGA'}</small><strong>{due}</strong></div><div className={`traffic ${tone}`}><span/><span>{status}</span></div><button className="more-button" aria-label="Opciones de la tarea" onClick={()=>action('Opciones de la tarea')}><MoreHorizontal size={18}/></button></article>)}</div><p className="privacy-note"><ShieldCheck size={14}/> El resumen del docente muestra prioridades agregadas, no los nombres de los estudiantes.</p></section></>
}

function ProfileScreen({id,action}:{id:string;action:(message:string)=>void}) {
 const privacy=id==='P-36'
 return <div className="profile-grid"><section className="panel profile-panel"><div className="profile-hero"><div className="avatar profile-avatar">KG</div><div><h2>{privacy?'Tu privacidad':'Kevin Andrés González Dinas'}</h2><p>{privacy?'Controla tus preferencias de datos personales.':'Estudiante · Ingeniería de Sistemas'}</p></div>{!privacy&&<button className="outline-button" onClick={()=>action('Edición de perfil habilitada')}><Settings2 size={15}/>Editar perfil</button>}</div>{privacy?<><div className="privacy-callout"><ShieldCheck size={19}/><div><strong>Tu decisión no afecta tu asistencia</strong><p>La alternativa sin fotografía tiene los mismos pasos y el mismo estado para todos.</p></div></div><div className="setting-row"><div><strong>Autorizar uso de fotografía</strong><p>En la primera versión no se solicita fotografía ni se usa reconocimiento facial.</p></div><button className="toggle-switch" role="switch" aria-checked="false" aria-label="Autorizar uso de fotografía" onClick={()=>action('La autorización de fotografía está reservada para una ampliación futura')}><span/></button></div><div className="setting-row"><div><strong>Notificaciones de privacidad</strong><p>Recibe avisos sobre solicitudes o cambios en tus datos.</p></div><button className="toggle-switch on" role="switch" aria-checked="true" aria-label="Notificaciones de privacidad" onClick={(e)=>e.currentTarget.classList.toggle('on')}><span/></button></div><button className="outline-button" onClick={()=>action('Solicitud de consulta de datos registrada')}><FileText size={15}/>Solicitar consulta o eliminación de datos</button></>:<><div className="form-grid">{[['Nombres','Kevin Andrés'],['Apellidos','González Dinas'],['Correo institucional','kevin.gonzalez@estudiantes.uniajc.edu.co'],['Código estudiantil','2200417'],['Programa','Ingeniería de Sistemas'],['Semestre','Octavo'],['Jornada','Mañana']].map(([label,value])=><label className="form-field" key={label}>{label}<input defaultValue={value}/></label>)}</div><div className="setting-row"><div><strong>Preferencias de notificación</strong><p>Recibe novedades de tus clases y cursos.</p></div><button className="outline-button" onClick={()=>action('Preferencias de notificación actualizadas')}><Settings2 size={15}/>Configurar</button></div><div className="setting-row"><div><strong>Sesiones abiertas</strong><p>Este dispositivo · Último acceso hoy, 8:42 a. m.</p></div><button className="text-button" onClick={()=>action('Se cerraron otras sesiones')}>Cerrar otras sesiones</button></div><button className="primary-button" onClick={()=>action('Cambios guardados correctamente')}><Check size={16}/>Guardar cambios</button></>}</section><aside className="panel account-aside"><div className="aside-icon"><LockKeyhole size={18}/></div><span className="section-kicker">CUENTA SEGURA</span><h2>Tu información está protegida</h2><p>Usamos tus datos solo para apoyar la gestión de tus clases virtuales.</p><button className="text-button" onClick={()=>action('Abriendo política de privacidad')}>Leer política de privacidad <ArrowRight size={14}/></button></aside></div>
}
function NotificationsScreen({notificationsRead,onMarkRead}:{notificationsRead:boolean;onMarkRead:()=>void}) { return <section className="panel data-panel"><div className="data-toolbar"><div><span className="section-kicker">ÚLTIMOS 7 DÍAS</span><h2>{notificationsRead?'Todas las notificaciones leídas':'Tienes avisos pendientes'}</h2></div><button className="text-button" onClick={onMarkRead} disabled={notificationsRead}><CheckCheck size={15}/>{notificationsRead?'Todo leído':'Marcar todo como leído'}</button></div><div className="notification-list">{[['link','Enlace actualizado','El docente publicó un nuevo enlace para Fundamentos de programación.','Hoy, 9:14 a. m.','blue'],['due','Entrega próxima','El Taller 04 vence mañana a las 11:59 p. m.','Ayer, 4:30 p. m.','amber'],['question','Nueva respuesta','Javier Pérez respondió tu pregunta en el muro del curso.','7 oct, 2:10 p. m.','purple']].map(([kind,title,body,time,color])=><article className={notificationsRead?'notification-row read':'notification-row'} key={title}><div className={`notification-icon ${color}`}>{kind==='link'?<Link2 size={17}/>:kind==='due'?<Clock3 size={17}/>:<BookOpen size={17}/>}</div><div><strong>{title}</strong><p>{body}</p><small>{time}</small></div>{!notificationsRead&&<span className="unread-dot" aria-label="No leída"/>}</article>)}</div></section> }
function ResourcesScreen({id,action}:{id:string;action:(message:string)=>void}) { const question=id==='P-17', teacher=id==='P-20'; const title=question?'Pregunta aleatoria':teacher?'Recursos de clase':'Aprende con estas herramientas'; return <section className="panel data-panel"><div className="data-toolbar"><div><span className="section-kicker">{question?'ASISTENCIA · FUNDAMENTOS DE PROGRAMACIÓN':'FUNDAMENTOS DE PROGRAMACIÓN · GRUPO 841A'}</span><h2>{title}</h2></div><button className="primary-button" onClick={()=>action(question?'Nueva pregunta agregada':'Recomendar herramienta')}><Plus size={15}/>{question?'Agregar pregunta':'Recomendar recurso'}</button></div>{question?<div className="question-bank"><div className="question-bank-item"><span className="question-number">01</span><div><strong>¿Qué estructura permite repetir instrucciones mientras se cumpla una condición?</strong><small>Opción múltiple · Activa</small></div><button className="more-button"><MoreHorizontal size={18}/></button></div>{['Bucle while','Condicional if','Variable entera'].map((x,i)=><div className="answer-option" key={x}><span className={i===0?'radio checked':'radio'}/>{x}{i===0&&<span className="correct-label">Respuesta correcta</span>}</div>)}</div>:<div className="resource-grid">{[['PY','Programiz','Practica conceptos de programación con ejercicios interactivos.','programiz.com','blue'],['DB','SQLBolt','Tutorial interactivo para aprender consultas SQL.','sqlbolt.com','mint'],['MD','Visualgo','Visualiza algoritmos y estructuras de datos paso a paso.','visualgo.net','purple']].map(([mark,name,desc,site,color])=><article className="resource-card" key={name}><div className={`resource-logo ${color}`}>{mark}</div><h3>{name}</h3><p>{desc}</p><span className="resource-site"><ExternalLink size={13}/>{site}</span><button className="text-button" onClick={()=>action(`Abriendo ${name} en una nueva pestaña`)}>Abrir recurso <ArrowRight size={14}/></button></article>)}</div>}</section> }

function AdminScreen({id,tab,setTab,action}:{id:string;tab:string;setTab:(v:string)=>void;action:(message:string)=>void}) {
 const config:Record<string,{title:string;desc:string;columns:string[];rows:string[][]}>={
 'P-23':{title:'Usuarios registrados',desc:'Gestiona las cuentas y permisos institucionales.',columns:['Nombre','Correo institucional','Rol','Estado','Último acceso'],rows:[['Laura Gómez','laura.gomez@estudiantes.uniajc.edu.co','Estudiante','Activo','Hoy, 9:42 a. m.'],['Javier Pérez','javier.perez@uniajc.edu.co','Docente','Activo','Hoy, 8:10 a. m.'],['Mateo Rojas','mateo.rojas@estudiantes.uniajc.edu.co','Estudiante','Activo','Ayer, 4:26 p. m.'],['Sofía Ramírez','sofia.ramirez@uniajc.edu.co','Administrador','Activo','7 oct, 2:11 p. m.']]},
 'P-24':{title:'Cursos y horarios',desc:'Administra la oferta académica del periodo.',columns:['Curso','Programa','Grupo','Horario','Docente'],rows:[['Fundamentos de programación','Ing. de Sistemas','841A','Lun y jue · 10:00 a. m.','Javier Pérez'],['Bases de datos','Ing. de Sistemas','831B','Mar y vie · 2:00 p. m.','Mónica Salazar'],['Matemáticas discretas','Ing. de Sistemas','841A','Lun y mié · 8:00 a. m.','Carlos Ríos'],['Ingeniería de software','Ing. de Sistemas','802A','Mié · 6:00 p. m.','Javier Pérez']]},
 'P-25':{title:'Matrícula · Fundamentos de programación',desc:'Grupo 841A · Periodo 2026-2 · 32 estudiantes',columns:['Estudiante','Correo institucional','Código','Estado'],rows:[['Laura Gómez','laura.gomez@estudiantes.uniajc.edu.co','2200384','Matriculado'],['Mateo Rojas','mateo.rojas@estudiantes.uniajc.edu.co','2200417','Matriculado'],['Valentina Cruz','valentina.cruz@estudiantes.uniajc.edu.co','2200420','Matriculado'],['Samuel Torres','samuel.torres@estudiantes.uniajc.edu.co','2200442','Pendiente']]},
 'P-27':{title:'Actividad reciente',desc:'Registro de solo lectura para seguimiento y trazabilidad.',columns:['Fecha y hora','Usuario','Acción','Entidad','Resultado'],rows:[['Hoy, 9:14 a. m.','Javier Pérez','Actualizó enlace','Sesión · Grupo 841A','Exitoso'],['Hoy, 8:03 a. m.','Sofía Ramírez','Creó grupo','Grupo 843B','Exitoso'],['Ayer, 4:28 p. m.','Laura Gómez','Actualizó perfil','Cuenta de usuario','Exitoso'],['7 oct, 2:10 p. m.','Sistema','Generó resumen','Notificaciones','Exitoso']]},
 'P-28':{title:'Solicitudes de titulares',desc:'Atiende solicitudes de consulta o eliminación de datos personales.',columns:['Radicado','Solicitante','Solicitud','Fecha','Estado'],rows:[['RD-2026-014','Estudiante ·•••184','Consulta de datos','7 oct, 10:42 a. m.','En revisión'],['RD-2026-012','Estudiante ·•••092','Eliminación fotografía','5 oct, 3:10 p. m.','Pendiente'],['RD-2026-009','Estudiante ·•••337','Consulta de datos','2 oct, 11:25 a. m.','Resuelta']]},
 'P-29':{title:'Estructura académica',desc:'Organiza los catálogos institucionales y periodos.',columns:['Nombre','Tipo','Código','Estado'],rows:[['Facultad de Ingeniería','Facultad','FING','Activo'],['Ingeniería de Sistemas','Programa','IS-01','Activo'],['Fundamentos de programación','Materia · Semestre 1','SIS-101','Activo'],['Periodo académico 2026-2','Periodo','2026-2','Activo']]},
 'P-30':{title:'Grupos del periodo',desc:'Crea, organiza y archiva grupos académicos.',columns:['Grupo','Materia','Docente','Jornada','Estudiantes'],rows:[['841A','Fundamentos de programación','Javier Pérez','Mañana','32'],['831B','Bases de datos','Mónica Salazar','Tarde','28'],['802A','Ingeniería de software','Javier Pérez','Noche','30'],['843B','Matemáticas discretas','Carlos Ríos','Mañana','26']]},
 'P-31':{title:'Accesos administrativos',desc:'Define perfiles y su ámbito de gestión.',columns:['Nombre','Correo institucional','Ámbito','Estado'],rows:[['Sofía Ramírez','sofia.ramirez@uniajc.edu.co','Institucional','Activo'],['Andrés Valencia','andres.valencia@uniajc.edu.co','Facultad de Ingeniería','Activo'],['María López','maria.lopez@uniajc.edu.co','Programa · Sistemas','Activo']]}}
 const data=config[id];
 if(id==='P-26') return <section className="panel settings-panel"><div className="data-toolbar"><div><span className="section-kicker">CONFIGURACIÓN INSTITUCIONAL</span><h2>Parámetros del sistema</h2></div><button className="outline-button" onClick={()=>action('Historial de cambios abierto')}><Activity size={15}/>Historial de cambios</button></div><div className="parameter-list">{[['Ventana de verificación de asistencia','3 minutos','Tiempo disponible para responder la pregunta de verificación.'],['Bloqueo de enlace antes de clase','30 minutos','El enlace queda bloqueado antes del inicio de la sesión.'],['Retención de registros de asistencia','12 meses','Periodo de conservación según política institucional.'],['Notificación de dudas nuevas','Resumen diario','Frecuencia de avisos al docente responsable.']].map(([l,v,d])=><div className="parameter-row" key={l}><div><strong>{l}</strong><p>{d}</p></div><select defaultValue={v} aria-label={l}><option>{v}</option><option>Personalizado</option></select></div>)}</div><button className="primary-button" onClick={()=>action('Parámetros guardados con registro de auditoría')}><Check size={15}/>Guardar cambios</button></section>
 return <section className="panel data-panel"><div className="data-toolbar"><div><span className="section-kicker">{id==='P-23'?'ADMINISTRACIÓN · CUENTAS':id==='P-27'?'SEGURIDAD · TRAZABILIDAD':'GESTIÓN ACADÉMICA · 2026-2'}</span><h2>{data?.title??'Datos de la institución'}</h2><p className="toolbar-description">{data?.desc??'Administra la información de la plataforma.'}</p></div><button className="primary-button" onClick={()=>action(id==='P-23'?'Formulario para crear usuario':id==='P-30'?'Formulario para crear grupo':'Nuevo registro')}><Plus size={15}/>{id==='P-23'?'Crear usuario':id==='P-30'?'Crear grupo':'Nuevo'}</button></div><div className="data-toolbar secondary-toolbar"><label className="inline-search"><Search size={15}/><input placeholder="Buscar por nombre o código"/></label><div className="toolbar-actions"><button className="outline-button" onClick={()=>action('Filtros desplegados')}><Filter size={15}/>Filtros</button>{id==='P-25'&&<button className="outline-button" onClick={()=>action('Puedes pegar una lista o cargar un archivo CSV')}><Download size={15}/>Importar CSV</button>}</div></div><div className="table-wrap"><table><thead><tr>{data?.columns.map(col=><th key={col}>{col}{col==='Nombre'&&<ArrowDownUp size={12}/>}</th>)}</tr></thead><tbody>{data?.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{j===0&&id!=='P-27'&&id!=='P-29'?<div className="person-cell"><div className="avatar avatar-table">{cell.split(' ').slice(0,2).map(x=>x[0]).join('')}</div><strong>{cell}</strong></div>:j===row.length-1&&['Activo','Matriculado','Exitoso','Resuelta'].includes(cell)?<span className="status-pill green">{cell}</span>:j===row.length-1&&['Pendiente','En revisión'].includes(cell)?<span className="status-pill amber">{cell}</span>:cell}</td>)}</tr>)}</tbody></table></div><div className="table-footer"><span>Mostrando {data?.rows.length??0} registros · Página 1 de 8</span><div><button aria-label="Página anterior"><ChevronLeft size={16}/></button><button className="page-number">1</button><button>2</button><button>3</button><button aria-label="Página siguiente"><ChevronRight size={16}/></button></div></div></section>
}

function CalendarScreen({week,setWeek,action}:{week:number;setWeek:(n:number)=>void;action:(m:string)=>void}) { const days=['Lun 5','Mar 6','Mié 7','Jue 8','Vie 9']; return <section className="panel calendar-panel"><div className="calendar-toolbar"><div className="segmented"><button className="selected">Semana</button><button onClick={()=>action('Vista mensual seleccionada')}>Mes</button></div><div className="calendar-center"><button className="icon-button" aria-label="Semana anterior" onClick={()=>setWeek(week-1)}><ChevronLeft size={17}/></button><strong>{week===0?'5 – 9 de octubre de 2026':week<0?'28 sep – 2 oct de 2026':'12 – 16 de octubre de 2026'}</strong><button className="icon-button" aria-label="Semana siguiente" onClick={()=>setWeek(week+1)}><ChevronRight size={17}/></button></div><button className="outline-button" onClick={()=>setWeek(0)}>Hoy</button></div><div className="calendar-grid"><div className="calendar-time-spacer"/>{days.map((d,i)=><div className={i===3?'day-heading current':'day-heading'} key={d}>{d.split(' ')[0]}<strong>{Number(d.split(' ')[1])+week*7}</strong></div>)}{['8 a. m.','9 a. m.','10 a. m.','11 a. m.','12 p. m.','1 p. m.','2 p. m.','3 p. m.'].map((time,row)=><div className="calendar-row" key={time}><span className="calendar-time">{time}</span>{days.map((day,col)=><div className="calendar-cell" key={day+time}>{(row===2&&col===0||row===4&&col===2||row===6&&col===3)&&<button className={`calendar-event event-${(col+row)%3}`} onClick={()=>action('Abriendo detalle de la clase')}>{row===2?'Fundamentos de programación':row===4?'Matemáticas discretas':'Bases de datos'}<small>{row===2?'10:00 · Teams':row===4?'12:00 · Meet':'2:00 · Zoom'}</small></button>}</div>)}</div>)}</div></section> }
function AttendanceCheck({action}:{action:(m:string)=>void}) { const [step,setStep]=useState(1); return <div className="check-layout"><section className="panel check-card"><div className="check-course"><div className="subject-icon"><BookOpen size={20}/></div><div><strong>Fundamentos de programación</strong><span>Grupo 841A · Javier Pérez</span></div><span className="time-pill"><span/> ABIERTA</span></div><div className="progress-steps">{['Ingreso','Verificación','Confirmación'].map((x,i)=><div className={i+1<=step?'step done':'step'} key={x}><span>{i+1<step?<Check size={13}/>:i+1}</span><small>{x}</small></div>)}</div>{step===1?<div className="check-body"><div className="check-illustration"><ClipboardCheck size={32}/></div><span className="section-kicker">PASO 1 DE 3</span><h2>Registra tu ingreso</h2><p>Confirma que estás en la clase. No necesitas salir de la videollamada.</p><div className="check-info"><Clock3 size={15}/>La verificación estará disponible por 3 minutos.</div><button className="primary-button wide-button" onClick={()=>setStep(2)}>Registrar ingreso <ArrowRight size={16}/></button></div>:step===2?<div className="check-body"><div className="check-illustration"><Sparkles size={30}/></div><span className="section-kicker">PASO 2 DE 3</span><h2>Una pregunta rápida</h2><p>¿Qué estructura permite repetir instrucciones mientras se cumple una condición?</p><div className="choice-list">{['Bucle while','Condicional if','Variable entera'].map((option,i)=><button key={option} onClick={(e)=>{e.currentTarget.classList.add('chosen');setTimeout(()=>setStep(3),350)}}><span className="radio"/>{option}</button>)}</div><div className="check-info"><ShieldCheck size={15}/>La fotografía es opcional y no cambia tu estado.</div></div>:<div className="check-body success-body"><div className="success-check"><Check size={28}/></div><span className="section-kicker">PASO 3 DE 3</span><h2>¡Asistencia registrada!</h2><p>Tu presencia quedó confirmada para esta sesión.</p><div className="attendance-status"><span>Estado de asistencia</span><strong><span/> Presente</strong></div><button className="primary-button wide-button" onClick={()=>action('Puedes volver a la clase')}>Volver a mi clase <ExternalLink size={15}/></button></div>}</section><aside className="panel check-aside"><div className="aside-icon"><ShieldCheck size={18}/></div><h2>Privacidad primero</h2><p>Esta verificación solo confirma tu participación. No se graban imágenes ni se usa reconocimiento facial.</p><button className="text-button" onClick={()=>action('Abriendo información de privacidad')}>Conoce cómo protegemos tus datos <ArrowRight size={14}/></button></aside></div> }

function AuthScreen({id,action,onSelectPersona}:{id:string;action:(m:string)=>void;onSelectPersona:(persona:DemoPersona)=>void}) { const login=id==='P-01', reset=id==='P-03'; return <div className="auth-layout"><section className="auth-card"><div className="auth-logo"><div className="brand-mark"><Video size={19}/></div><strong>aula<span>+</span></strong></div><span className="section-kicker">{login?'BIENVENIDO A TU CAMPUS VIRTUAL':reset?'SEGURIDAD DE TU CUENTA':'RECUPERACIÓN DE CUENTA'}</span><h2>{login?'Inicia sesión':reset?'Crea una nueva contraseña':'Recupera tu contraseña'}</h2><p>{login?'Ingresa con tu correo institucional para continuar.':reset?'Elige una contraseña segura para proteger tu cuenta.':'Te enviaremos un enlace de recuperación a tu correo institucional.'}</p><div className="auth-fields">{!login&&reset&&<label className="form-field">Nueva contraseña<input type="password" placeholder="Mínimo 10 caracteres"/></label>}<label className="form-field">Correo institucional<input type="email" placeholder="nombre@uniajc.edu.co" defaultValue={login?'kevin.gonzalez@estudiantes.uniajc.edu.co':''}/></label>{login&&!reset&&<label className="form-field">Contraseña<input type="password" placeholder="Ingresa tu contraseña" defaultValue=""/></label>}{reset&&<label className="form-field">Confirmar contraseña<input type="password" placeholder="Repite tu contraseña"/></label>}</div>{login&&<section className="demo-profile-picker" aria-labelledby="demo-profile-heading"><div className="demo-profile-heading"><div><span className="section-kicker">ACCESO DE DEMOSTRACIÓN</span><h3 id="demo-profile-heading">Prueba una vista por perfil</h3></div><span className="demo-profile-count">4 perfiles</span></div><div className="demo-profile-list">{demoPersonas.map((profile)=><button className="demo-profile-option" type="button" key={profile.email} onClick={()=>onSelectPersona(profile)}><span className="demo-profile-avatar">{profile.initials}</span><span className="demo-profile-copy"><strong>{profile.name}</strong><small>{profile.role} · {profile.program}</small><small>{profile.email}</small></span><span className="demo-profile-open">Abrir vista</span></button>)}</div><p className="demo-profile-disclaimer">Perfiles ficticios para recorrer el prototipo. No verifican contraseñas ni crean una sesión de usuario.</p></section>}<button className="primary-button wide-button" onClick={()=>action(login?'La autenticación no está conectada en este prototipo. Elige uno de los perfiles de prueba para recorrer las vistas.':reset?'Contraseña actualizada':'Enlace de recuperación enviado')}>{login?'Probar ingreso':reset?'Guardar contraseña':'Enviar enlace'} <ArrowRight size={16}/></button>{login&&<button className="auth-link" onClick={()=>action('Vista de recuperación disponible en P-02')}>¿Olvidaste tu contraseña?</button>}<div className="auth-secure"><LockKeyhole size={14}/>{login?'Inicio de sesión real no habilitado en esta vista':'Acceso seguro con correo institucional'}</div></section><aside className="auth-side"><div className="auth-decoration"><span className="decoration-circle circle-one"/><span className="decoration-circle circle-two"/><div className="floating-card"><div className="subject-icon"><CalendarDays size={20}/></div><div><strong>Tu jornada, organizada</strong><small>Clases · Enlaces · Asistencia</small></div><Check size={16}/></div></div><span className="section-kicker">UNIAJC · SEDE NORTE</span><h2>Todo lo que rodea tu clase virtual, en un solo lugar.</h2><p>Conecta con tus cursos, encuentra tus enlaces y mantente al día.</p></aside></div> }

function UtilityScreen({ id, action }: { id: string; action: (message: string) => void }) {
  const [device, setDevice] = useState<'iPhone' | 'Android' | 'Computador'>('iPhone')
  const install = id === 'P-35'
  const open = id === 'P-34'
  const help = id === 'P-06'
  const instructions = device === 'iPhone'
    ? ['Abre esta página en Safari.', 'Toca el botón Compartir.', 'Selecciona “Agregar a pantalla de inicio”.']
    : device === 'Android'
      ? ['Abre esta página en Chrome.', 'Toca el menú de tres puntos.', 'Selecciona “Instalar aplicación” o “Agregar a pantalla principal”.']
      : ['Abre aula+ en Chrome o Edge.', 'Selecciona el icono de instalación en la barra de direcciones.', 'Confirma con “Instalar”.']

  if (install) {
    return (
      <div className="utility-layout">
        <section className="panel utility-main">
          <div className="utility-art"><div className="utility-art-icon"><Download size={26} /></div></div>
          <span className="section-kicker">ACCESO RÁPIDO</span>
          <h2>Instala aula+ en tu dispositivo</h2>
          <p>Agrega la plataforma a tu pantalla de inicio para consultar tus clases y notificaciones con un acceso directo.</p>
          <div className="device-options" role="group" aria-label="Selecciona tu dispositivo">
            {(['iPhone', 'Android', 'Computador'] as const).map((option) => (
              <button key={option} type="button" className={device === option ? 'device-option selected' : 'device-option'} aria-pressed={device === option} onClick={() => setDevice(option)}>{option}</button>
            ))}
          </div>
        </section>
        <aside className="panel utility-steps">
          <span className="section-kicker">INSTALACIÓN · {device.toUpperCase()}</span>
          {instructions.map((item, index) => <div className="utility-step" key={item}><span>{index + 1}</span><div><strong>{item}</strong><small>Tu cuenta y tus datos siguen protegidos.</small></div><ChevronRight size={16} /></div>)}
          <div className="help-contact"><CircleHelp size={16} /><span>¿No aparece la opción?</span><button type="button" onClick={() => action('Consulta la guía de instalación con soporte académico')}>Ver ayuda</button></div>
        </aside>
      </div>
    )
  }

  if (open) {
    return (
      <div className="utility-layout">
        <section className="panel utility-main">
          <div className="utility-art"><div className="utility-art-icon"><ExternalLink size={26} /></div></div>
          <span className="section-kicker">CLASE VIRTUAL</span>
          <h2>Continúa tu clase en el navegador</h2>
          <p>Si la aplicación no funciona correctamente, vuelve a abrir el enlace de la sesión desde un navegador actualizado.</p>
          <div className="browser-session"><span className="session-status-dot" /><div><strong>Fundamentos de programación</strong><small>Grupo 841A · Enlace vigente para hoy</small></div><span className="time-pill">10:00 a. m.</span></div>
          <button className="primary-button" type="button" onClick={() => action('La sesión está lista para abrirse en el navegador')}>Continuar con la clase <ArrowRight size={15} /></button>
        </section>
        <aside className="panel utility-steps">
          <span className="section-kicker">ANTES DE CONTINUAR</span>
          {['Comprueba tu conexión a internet.', 'Permite el acceso al micrófono si la clase lo requiere.', 'Usa el mismo correo institucional de aula+.'].map((item, index) => <div className="utility-step" key={item}><span>{index + 1}</span><div><strong>{item}</strong><small>Esto ayuda a mantener tu sesión segura.</small></div><Check size={16} /></div>)}
          <div className="help-contact"><CircleHelp size={16} /><span>¿Necesitas ayuda?</span><button type="button" onClick={() => action('Contacto con soporte académico')}>Contactar soporte</button></div>
        </aside>
      </div>
    )
  }

  return (
    <div className="utility-layout">
      <section className="panel utility-main">
        <div className="utility-art"><div className="utility-art-icon"><CircleHelp size={26} /></div></div>
        <span className="section-kicker">CENTRO DE AYUDA</span>
        <h2>{help ? 'Resuelve tus dudas sobre aula+' : 'Estamos aquí para ayudarte'}</h2>
        <p>Encuentra orientación para tus cursos, asistencia, enlaces de clase y privacidad.</p>
        <button className="primary-button" type="button" onClick={() => action('Centro de ayuda abierto')}>Explorar preguntas frecuentes <ArrowRight size={15} /></button>
      </section>
      <aside className="panel utility-steps">
        <span className="section-kicker">PREGUNTAS FRECUENTES</span>
        {['¿Cómo cambio mi enlace de clase?', '¿Cómo registro mi asistencia?', '¿Cómo solicito una corrección de mis datos?'].map((item, index) => <details className="help-question" key={item}><summary><span>{item}</span><ChevronRight size={16} /></summary><p>{['Abre Enlaces de mis cursos, elige el grupo y actualiza el enlace vigente.', 'Ingresa a la sesión y completa la verificación durante el tiempo indicado.', 'Comunícate con el administrador desde el formulario de reclamaciones de datos.'][index]}</p></details>)}
        <div className="help-contact"><CircleHelp size={16} /><span>¿Necesitas más ayuda?</span><button type="button" onClick={() => action('Contacto con soporte académico')}>Contactar soporte</button></div>
      </aside>
    </div>
  )
}
