export default function DatabaseSetupNotice() {
  return (
    <main className="auth-page">
      <section className="auth-card database-setup-card" aria-labelledby="database-setup-title">
        <div className="auth-brand-mark" aria-hidden="true">a+</div>
        <p className="auth-eyebrow">CONFIGURACIÓN DE LA PLATAFORMA</p>
        <h1 id="database-setup-title">Falta conectar PostgreSQL</h1>
        <p className="auth-description">
          El inicio de sesión necesita la base de datos. El error «no existe el rol kevin»
          corresponde al usuario de conexión de PostgreSQL, no al rol académico de tu cuenta.
        </p>
        <ol className="database-setup-steps">
          <li>Copia <code>.env.example</code> como <code>.env.local</code> en la raíz del proyecto.</li>
          <li>Configura el usuario, contraseña, host y base que usas en pgAdmin.</li>
          <li>Detén y vuelve a iniciar el servidor con <code>npm run dev</code>.</li>
        </ol>
        <code className="database-url-example">
          DATABASE_URL=postgresql://postgres:TU_CONTRASEÑA@127.0.0.1:5432/aulasBd
        </code>
        <p className="auth-security-note">
          No compartas ni subas <code>.env.local</code> al repositorio.
        </p>
      </section>
    </main>
  )
}
