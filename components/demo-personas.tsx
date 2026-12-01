'use client'

export type DemoPersona = {
  name: string
  email: string
  role: 'Estudiante' | 'Docente' | 'Administrador'
  initials: string
  program: string
  screenId: string
}

export const demoPersonas: DemoPersona[] = [
  {
    name: 'Kevin Andrés González',
    email: 'kevin.gonzalez@estudiantes.uniajc.edu.co',
    role: 'Estudiante',
    initials: 'KG',
    program: 'Ingeniería de Sistemas · 8.º semestre',
    screenId: 'P-07',
  },
  {
    name: 'Laura Gómez',
    email: 'laura.gomez@estudiantes.uniajc.edu.co',
    role: 'Estudiante',
    initials: 'LG',
    program: 'Ingeniería de Sistemas · 6.º semestre',
    screenId: 'P-07',
  },
  {
    name: 'Javier Pérez',
    email: 'javier.perez@uniajc.edu.co',
    role: 'Docente',
    initials: 'JP',
    program: 'Ingeniería de Sistemas · Facultad de Ingeniería',
    screenId: 'P-14',
  },
  {
    name: 'Sofía Ramírez',
    email: 'sofia.ramirez@uniajc.edu.co',
    role: 'Administrador',
    initials: 'SR',
    program: 'Sede Norte · Administración institucional',
    screenId: 'P-22',
  },
]
