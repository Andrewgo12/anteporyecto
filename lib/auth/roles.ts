export const appRoles = [
  'estudiante',
  'docente',
  'administrativo',
  'admin',
] as const

export type AppRole = (typeof appRoles)[number]

export const roleHome: Record<AppRole, string> = {
  estudiante: '/estudiante',
  docente: '/docente',
  administrativo: '/administrativo',
  admin: '/admin',
}

export const roleLabel = {
  estudiante: 'Estudiante',
  docente: 'Docente',
  administrativo: 'Administrativo',
  admin: 'Administrador',
} as const satisfies Record<AppRole, string>

const adminModuleIds = new Set([
  ...Array.from({ length: 9 }, (_, index) => `P-${index + 23}`),
  ...Array.from({ length: 30 }, (_, index) => `P-${index + 37}`),
])

const globalAdminOnlyModuleIds = new Set([
  'P-26',
  'P-27',
  'P-28',
  'P-31',
  ...Array.from({ length: 30 }, (_, index) => `P-${index + 37}`),
])

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === 'string' && appRoles.some((role) => role === value)
}

export function canAccessAdminModule(role: AppRole, moduleId: string) {
  if (!adminModuleIds.has(moduleId)) return false
  if (role === 'admin') return true
  return role === 'administrativo' && !globalAdminOnlyModuleIds.has(moduleId)
}
