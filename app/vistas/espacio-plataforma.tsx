'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import {
  ArrowRight, Bell, BookOpen, Check, ChevronRight, CircleHelp, Download,
  ExternalLink, GraduationCap, LogOut, Search, Settings2, ShieldCheck, Video, X,
} from 'lucide-react'
import AdminWorkspaceScreen, { AdminWorkspaceProvider } from '@/app/vistas/administrador/componentes-administrador/espacio-administrativo'
import CommandPalette from '@/app/componentes-generales/busqueda-rapida'
import { modulosAdministrativosAdicionales } from '@/app/vistas/administrador/componentes-administrador/modulos-administrativos-adicionales'
import { roleLabel, type AppRole } from '@/lib/auth/roles'
import QuestionBankScreen from '@/app/componentes-generales/banco-de-preguntas'
import AccountProfileScreen from '@/app/componentes-generales/perfil-de-cuenta'
import NotificationsScreen from '@/app/componentes-generales/bandeja-de-notificaciones'
import GuiaRecursosMoodle from '@/app/componentes-generales/guia-recursos-moodle'
import VistaDatosAcademicos from '@/app/vistas/componentes-generales/vista-datos-academicos'
import { pantallaInicialPorRol, puedeAccederAVista, vistasCatalogadas } from '@/app/vistas/catalogo-vistas'

type Role = (typeof roleLabel)[AppRole]
type Screen = { id: string; name: string; route: string; roles: Role[]; group: string }

const additionalAdminModuleIds = new Set(Object.keys(modulosAdministrativosAdicionales))
const liveDataViewIds = new Set([
  'P-07', 'P-08', 'P-09', 'P-10', 'P-11', 'P-13', 'P-14', 'P-15', 'P-16',
  'P-18', 'P-19', 'P-21', 'P-22', 'P-25', 'P-26', 'P-29', 'P-31', 'P-32', 'P-33', 'P-34',
])
const screens: Screen[] = vistasCatalogadas.map(({ id, nombre, ruta, roles, grupo }) => ({
  id,
  name: nombre,
  route: ruta,
  roles,
  group: grupo,
}))

const iconFor = (group: string) => group === 'Estudiante' ? BookOpen : group === 'Docente' ? GraduationCap : group === 'Administración' ? Settings2 : ShieldCheck

function initialsFor(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toLocaleUpperCase('es')
}

export default function PlatformPreview({
  userName,
  userEmail,
  appRole,
  initialScreenId,
}: {
  userName: string
  userEmail: string
  appRole: AppRole
  initialScreenId?: string
}) {
  const router = useRouter()
  const role = roleLabel[appRole]
  const homeScreen = pantallaInicialPorRol[appRole]
  const persona = {
    name: userName,
    role,
    initials: initialsFor(userName),
  }
  const [activeId, setActiveId] = useState(initialScreenId ?? homeScreen)
  const [search, setSearch] = useState('')
  const [commandOpen, setCommandOpen] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen(true)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])
  const commandOptions = useMemo(() => screens
    .filter((screen) => puedeAccederAVista(screen.id, role))
    .map((screen) => ({ id: screen.id, label: screen.name, description: screen.route, category: screen.group })), [role])
  const visibleScreens = useMemo(
    () => screens.filter((screen) =>
      puedeAccederAVista(screen.id, role) &&
      `${screen.id} ${screen.name}`.toLowerCase().includes(search.toLowerCase()),
    ),
    [role, search],
  )
  const current = screens.find((screen) => screen.id === activeId) ??
    screens.find((screen) => screen.id === homeScreen) ?? screens[6]
  const choose = (id: string) => {
    const screen = screens.find((item) => item.id === id)
    if (!screen || !puedeAccederAVista(screen.id, role)) return
    setActiveId(id)
    setNotice('')
  }
  const action = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 2800)
  }
  const groups = [...new Set(visibleScreens.map((screen) => screen.group))]
  const accountInitials = persona.initials

  async function handleSignOut() {
    await authClient.signOut()
    router.replace('/iniciar-sesion')
    router.refresh()
  }

  return (
    <AdminWorkspaceProvider>
    <CommandPalette open={commandOpen} options={commandOptions} onClose={() => setCommandOpen(false)} onChoose={choose} />
    <div className="platform-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Video size={19} strokeWidth={2.3} /></div><div><strong>aula<span>+</span></strong><small>UNIAJC · Sede Norte</small></div></div>
        <div className="role-caption">ESPACIO DE {role.toLocaleUpperCase('es')}</div>
        <div className="screen-search"><Search size={15} /><input aria-label="Buscar vista" placeholder="Buscar pantalla..." value={search} onChange={(event) => setSearch(event.target.value)} /><button type="button" className="search-shortcut" aria-label="Abrir búsqueda rápida" onClick={() => setCommandOpen(true)}><kbd>⌘ K</kbd></button></div>
        <nav className="screen-nav" aria-label={`Navegación de ${role}`}>
          {groups.map((group) => { const GroupIcon = iconFor(group); return <section className="nav-group" key={group}><div className="nav-heading"><GroupIcon size={14} />{group}<span>{visibleScreens.filter((item) => item.group === group).length}</span></div>{visibleScreens.filter((item) => item.group === group).map((item) => <button key={item.id} onClick={() => choose(item.id)} className={activeId === item.id ? 'screen-link active' : 'screen-link'}><span className="screen-code">{item.id}</span><span>{item.name}</span></button>)}</section> })}
          {visibleScreens.length === 0 && <p className="empty-search">No se encontraron pantallas.</p>}
        </nav>
        <div className="sidebar-footer"><div className="avatar avatar-small">{accountInitials}</div><div><strong>{userName}</strong><small>Cuenta autenticada · {persona.role}</small></div><button aria-label="Cerrar sesión" onClick={() => void handleSignOut()}><LogOut size={16} /></button></div>
      </aside>

      <main className="workspace">
        <header className="topbar"><div className="breadcrumbs"><span>Aula+ Campus</span><ChevronRight size={14} /><span>{current.group}</span><ChevronRight size={14} /><strong>{current.name}</strong></div><div className="top-actions"><span className="preview-badge"><span /> Espacio de {role}</span><button className="icon-button" aria-label="Ayuda" onClick={() => choose('P-06')}><CircleHelp size={18} /></button><button className="icon-button notification-trigger" aria-label="Abrir centro de notificaciones" onClick={() => choose('P-05')}><Bell size={18} /></button><div className="avatar">{persona.initials}</div></div></header>
        <div className="screen-stage">
          <div className="page-intro"><div><div className="eyebrow">{current.id} <span>•</span> {current.route}</div><h1>{screenTitle(current.id, current.name, persona.name.split(' ')[0])}</h1><p>{screenSubtitle(current.id, current.name)}</p></div><button className="outline-button" onClick={() => action(`Ruta de referencia: ${current.route}`)}><ExternalLink size={15} /> Ver especificación</button></div>
          <PrototypeScreen id={current.id} role={role} userName={userName} userEmail={userEmail} action={action} />
        </div>
        <footer className="stage-footer"><span><ShieldCheck size={14} /> Los módulos conectados consultan PostgreSQL; otras vistas siguen en integración.</span><span>Anteproyecto de grado · UNIAJC</span></footer>
        {notice && <div className="toast" role="status"><Check size={16} />{notice}<button aria-label="Cerrar aviso" onClick={() => setNotice('')}><X size={14} /></button></div>}
      </main>
    </div>
    </AdminWorkspaceProvider>
  )
}

function screenTitle(id: string, name: string, personaName: string) {
  if (id === 'P-07') return `¡Hola, ${personaName}!`
  if (id === 'P-14') return `¡Buen día, ${personaName}!`
  return name
}
function screenSubtitle(id: string, name: string) {
  if (id === 'P-07') return 'Consulta la información académica de tu cuenta.'
  if (id === 'P-14') return 'Gestiona la actividad de los cursos que tienes asignados.'
  if (id === 'P-22') return 'Resumen de la actividad disponible para tu rol.'
  return `Consulta la información de ${name.toLowerCase()}.`
}

function PrototypeScreen({ id, role, userName, userEmail, action }: {id:string; role:Role; userName:string; userEmail:string; action:(message:string)=>void }) {
  if (liveDataViewIds.has(id)) return <VistaDatosAcademicos vistaId={id} />
  if (id === 'P-04' || id === 'P-36') {
    return (
      <AccountProfileScreen
        isPrivacy={id === 'P-36'}
        name={userName}
        email={userEmail}
        role={role}
      />
    )
  }
  if (id === 'P-05') return <NotificationsScreen />
  if (id === 'P-17' || id === 'P-45') return <QuestionBankScreen isInstitutional={id === 'P-45'} />
  if (id === 'P-12' || id === 'P-20') {
    return <GuiaRecursosMoodle esDocente={id === 'P-20'} direccionMoodle={process.env.NEXT_PUBLIC_MOODLE_URL} />
  }
  if (/^P-(2[3-9]|3[01])$/.test(id) || additionalAdminModuleIds.has(id)) return <AdminWorkspaceScreen id={id} />
  return <UtilityScreen id={id} action={action} />
}

function UtilityScreen({ id, action }: { id: string; action: (message: string) => void }) {
  const [device, setDevice] = useState<'iPhone' | 'Android' | 'Computador'>('iPhone')
  const install = id === 'P-35'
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
