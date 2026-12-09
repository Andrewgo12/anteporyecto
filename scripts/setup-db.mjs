import fs from 'node:fs/promises'
import pg from 'pg'

const { Client } = pg

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL no está configurado en .env.local.')
  process.exit(1)
}

const client = new Client({ connectionString: process.env.DATABASE_URL })

try {
  await client.connect()
  const sql = await fs.readFile(new URL('../sql/complete_platform.sql', import.meta.url), 'utf8')
  await client.query(sql)
  const result = await client.query(
    "SELECT tablename::text AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
  )
  console.log(`Esquema PostgreSQL instalado: ${result.rows.length} tablas públicas.`)
} catch (error) {
  const detail = error instanceof Error ? error.message : String(error)
  console.error(`No se pudo instalar el esquema PostgreSQL: ${detail}`)
  process.exitCode = 1
} finally {
  await client.end()
}
