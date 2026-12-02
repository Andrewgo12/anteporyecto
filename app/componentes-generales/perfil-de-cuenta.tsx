'use client'

import { LockKeyhole, ShieldCheck } from 'lucide-react'

export default function AccountProfileScreen({
  isPrivacy,
  name,
  email,
  role,
}: {
  isPrivacy: boolean
  name: string
  email: string
  role: string
}) {
  if (isPrivacy) {
    return (
      <div className="profile-grid">
        <section className="panel profile-panel">
          <div className="privacy-callout">
            <ShieldCheck size={19} />
            <div>
              <strong>Privacidad de la cuenta</strong>
              <p>En este piloto no se recopila ni almacena fotografía ni se usa reconocimiento facial.</p>
            </div>
          </div>
        </section>
        <aside className="panel account-aside">
          <div className="aside-icon"><LockKeyhole size={18} /></div>
          <span className="section-kicker">CUENTA Y DATOS</span>
          <h2>Información de tu cuenta</h2>
          <p>El acceso se controla mediante tu sesión institucional y el rol asignado en PostgreSQL.</p>
        </aside>
      </div>
    )
  }

  return (
    <div className="profile-grid">
      <section className="panel profile-panel">
        <div className="profile-hero">
          <div className="avatar profile-avatar" aria-hidden="true">
            {name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toLocaleUpperCase('es')}
          </div>
          <div>
            <h2>{name}</h2>
            <p>{role}</p>
          </div>
        </div>
        <div className="form-grid">
          <label className="form-field">Nombre registrado<input value={name} readOnly /></label>
          <label className="form-field">Correo institucional<input value={email} readOnly /></label>
          <label className="form-field">Rol de la cuenta<input value={role} readOnly /></label>
        </div>
        <p className="persistence-status" role="status">
          Estos datos provienen de la cuenta autenticada en PostgreSQL.
        </p>
      </section>
      <aside className="panel account-aside">
        <div className="aside-icon"><LockKeyhole size={18} /></div>
        <span className="section-kicker">CUENTA SEGURA</span>
        <h2>Acceso según tu rol</h2>
        <p>Las vistas disponibles dependen del rol asignado a esta cuenta institucional.</p>
      </aside>
    </div>
  )
}
