import Link from 'next/link'

export default function AccessDeniedPage() {
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="access-denied-title">
        <div className="auth-brand-mark" aria-hidden="true">a+</div>
        <p className="auth-eyebrow">ACCESO A LA PLATAFORMA</p>
        <h1 id="access-denied-title">No se pudo validar tu rol</h1>
        <p className="auth-description">
          Pide al administrador que revise el rol asignado a tu cuenta y vuelve a iniciar sesión.
        </p>
        <Link className="auth-submit access-denied-link" href="/iniciar-sesion">
          Volver al inicio de sesión
        </Link>
      </section>
    </main>
  )
}
