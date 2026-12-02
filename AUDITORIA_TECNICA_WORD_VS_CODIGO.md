
# Auditoría técnica: especificación vs. repositorio

**Fecha de revisión: 1 de diciembre de 2026  
**Fuentes: [anteproyecto Word](./Anteproyecto%2C%20Correcciones%20al%20d%C3%ADa%2020%20nov%202026%20%281%29.docx), [texto extraído del Word](./Anteproyecto_-Correcciones-al-d%C3%ADa-20-nov-2026-_1_.txt) y código actual del repositorio.  
**Alcance de la revisión: comparación estática de archivos y rutas existentes. No se conectó a una base de datos desplegada ni se ejecutaron pruebas funcionales en navegador; por tanto, “existe código” no equivale a “validado en producción”.

## Criterio de estado y alcance

- `[x] **[COMPLETADO Y FUNCIONAL]**`: solo si se verifica implementación íntegra, persistencia real, permisos, regla funcional y pruebas. **No se asigna esta etiqueta a un módulo completo en esta auditoría estática.**
- `[ ] **[INCOMPLETO / EN PROGRESO]**`: hay una parte visible o técnica, pero falta completar la regla, conectar el flujo de dominio o verificarlo.
- `[ ] **[POR COMPLETAR / NO INICIADO]**`: no se encontró implementación.
- `[ ] **[ERROR / REQUIERE REFACTOR]**`: la solución actual contradice el requisito, presenta semántica engañosa o necesita corregirse antes de considerarla válida.

**MVP que se audita: primera versión sin fotografías; centralización y cambio de enlaces; asistencia por ingreso y pregunta; autenticación, grupos, catálogo y matrícula según la tabla de alcance; muro de dudas y semáforo en versión básica; guía de configuración de Moodle para recursos. No se contabilizan como deuda del MVP las fotografías ni el repositorio de herramientas que el Word marca explícitamente como futuros/recortados. Las pantallas P-01 a P-36 del anexo J son diseño/rutas objetivo, no prueba de que deban estar todas terminadas para el piloto.

**Decisión posterior del usuario:** el proyecto se ejecuta con **PostgreSQL** y el SQL consolidado `sql/complete_platform.sql`; se deja sin efecto la instrucción inicial de MongoDB. El código utiliza PostgreSQL + Drizzle + `pg` (no Prisma). El checklist MongoDB de esta auditoría es un registro de la petición inicial, no una tarea vigente de migración.

### Actualización de implementación (1 de diciembre de 2026)

Esta actualización supersede las afirmaciones del corte inicial cuando se contradigan con el estado descrito aquí:

- Hay consultas de dominio protegidas por sesión y rol en `GET /api/academico`; las pantallas P-07–P-34 que usan esos datos leen PostgreSQL.
- Se añadieron acciones de PostgreSQL para registrar ingreso, iniciar/cerrar sesiones y verificaciones, responder intentos, gestionar asistencia, dudas, tareas, enlaces, matrículas y parámetros. El banco de preguntas permite crear, versionar y desactivar preguntas.
- Better Auth sincroniza sesiones de dominio con `sesion_autenticacion`, incluida la revocación al cerrar sesión; los cambios de estado de sesión agregan eventos inmutables.
- P-34 ahora consulta sesiones y enlaces vigentes, no un curso de ejemplo. P-26 usa parámetros guardados en PostgreSQL. P-27/P-30 no ofrecen botones de escritura que el endpoint rechace.
- Se eliminaron registros de ejemplo detectados en las carpetas auditadas. Los archivos revisados de vistas, componentes y API académica respetan el máximo de 300 líneas.
- `npx tsc --noEmit` y `npm run build` pasan. El build se ejecutó con valores temporales de compilación. Se verificó la autenticación local y conexión a `BDClassroom` con `DATABASE_URL` en `.env.local`, pero esa base no tiene tablas de usuario y el esquema/los flujos de la aplicación aún no se validaron. `pgpass.conf` existe solo como plantilla comentada.
- Persisten pendientes: CRUD relacional completo de usuarios/cursos y catálogo, algunos módulos administrativos aún almacenados como JSONB por usuario, pruebas E2E/RBAC con PostgreSQL real y validación de los requisitos visuales/accessibilidad del Word. No se declara completa la plataforma ni las 66 pantallas.

## 1. Resumen Ejecutivo de Auditoría (Word vs. Código Actual)

### Avance estimado

Estimación de avance **funcional del MVP**, no porcentaje de archivos ni de pantallas dibujadas. Ponderación orientativa: datos 30 %, backend/reglas 35 %, frontend/UX 35 %; se exige persistencia real y un flujo verificable para puntuar un requisito como completo.

| Área | Avance estimado | Evidencia y límite |
|---|---:|---|
| Base de datos | **5 %** | Existe conexión PostgreSQL y esquema Better Auth más una tabla JSONB genérica (`aula_admin_module_data`). No existen colecciones Mongo ni modelos de dominio del aula. |
| Backend / reglas | **8 %** | Hay endpoints de Better Auth y GET/PUT para persistencia genérica por usuario. No se encontraron rutas de dominio para cursos, enlaces, asistencia, dudas o tareas. |
| Visual / frontend | **27 %** | Prototipo visual navegable con variantes por rol y formularios/componentes; gran parte del contenido es estático y las acciones muestran avisos de demostración. Las rutas del sidebar no son páginas/rutas reales. |
| **Global ponderado** | **≈ 14 %** | Hay una base de prototipo y autenticación, pero ningún flujo esencial del piloto está demostrado de extremo a extremo. Margen de incertidumbre alto por no contar con entorno de BD ni pruebas ejecutadas. |

### Discrepancias críticas

1. **MongoDB vs. PostgreSQL: el mensaje pide MongoDB; el Word prescribe PostgreSQL/Prisma y el código contiene PostgreSQL/Drizzle. No hay MongoDB, Mongoose, driver Mongo, `ObjectId`, validadores `$jsonSchema` ni configuración Mongo.
2. **Prototipo presentado como plataforma: [app/vistas/espacio-plataforma.tsx](./app/vistas/espacio-plataforma.tsx) contiene muestras fijas de clases, horarios, preguntas, tareas y asistencia. Muchas acciones solo hacen `setNotice(...)`; el diálogo genérico avisa que no envía datos al servidor.
3. **Rutas objetivo parcialmente materializadas: el catálogo P-01–P-66 ya tiene rutas Next asociadas; las pantallas anidadas por rol se resuelven desde rutas dinámicas y el enrutador [app/vistas/enrutador-catalogo.tsx](./app/vistas/enrutador-catalogo.tsx) las valida contra el catálogo. Cada ruta abre su identificador de vista y aplica autorización en servidor. Esto crea rutas navegables, pero no equivale a completar las reglas de negocio ni la persistencia de cada pantalla.
4. **API de dominio ausente: solo se encuentran `/api/auth/[...all]` y `/api/admin-data`; no están los endpoints `/api/v1` descritos en el anexo L.
5. **Modelo incorrecto para el dominio: `adminModuleData.rows` persiste `string[][]` bajo una clave `moduleId + userId`. No representa entidades, relaciones, estados, historiales ni reglas del dominio. La tabla tampoco sustituye al esquema de 12 tablas del producto mínimo (16 con objetivo 4) indicado en las correcciones finales.
6. **Registro, verificación y cambios de enlace son simulados: no hay API de sesiones, temporizadores de servidor, preguntas aleatorias, idempotencia, historial de enlaces ni transacción de asistencia.
7. **Autorización/RBAC incompleta: el prototipo permite alternar Estudiante/Docente/Administrador en el cliente, independientemente del usuario autenticado; no se encontró enforcement de rol/ámbito por objeto en rutas de dominio.
8. **Política de contraseña contradictoria: el Word exige mínimo **15 caracteres**, rechazo de contraseñas comunes y controles contra fuerza bruta; [app/vistas/autenticacion/componentes-autenticacion/formulario-autenticacion.tsx](./app/vistas/autenticacion/componentes-autenticacion/formulario-autenticacion.tsx) solo usa `minLength={8}` en el navegador. No equivale a validación ni política del servidor.
9. **Administración incompleta con prototipos: usuarios y cursos consultan PostgreSQL; matrículas, reclamaciones, parámetros y módulos adicionales aún usan datos genéricos o configuración de muestra. Guardar formularios genéricos no ejecuta las reglas ni operaciones institucionales reales.
10. **Brecha de seguridad/privacidad del MVP: no se hallaron retención/borrado del piloto, auditoría inmutable, limitación de intentos, alertas, copias restaurables, documentación OpenAPI ni pruebas de autorización. No afirmar cumplimiento legal/OWASP con la evidencia actual.
11. **Diseño visual no fiel al alcance móvil: la interfaz está cuidada y tiene CSS responsive, pero usa Arial y puntos de quiebre 1100/820/600/520 en lugar de la decisión Inter, mobile-first desde 360 px y breakpoints 768/1280 del Word. No se verificó WCAG 2.2 AA.
12. **Extras fuera del MVP: P-37 a P-66 agregan áreas administrativas no descritas por la especificación del piloto. Son prototipo sobrante, no progreso de requisitos; evitar que desplacen enlaces/asistencia.

## 2. Checklist Maestro de Datos (PostgreSQL)

> Las listas de entidades/campos de esta sección se conservaron del corte inicial MongoDB y sirven como control funcional; no son nombres SQL autoritativos. Para PostgreSQL, la fuente del esquema vigente es [sql/complete_platform.sql](./sql/complete_platform.sql). Marcar una entidad como pendiente requiere contrastar primero sus tablas, constraints y triggers actuales.

### 2.1 Decisión, conexión y convenciones

- [ ] **[ERROR / REQUIERE REFACTOR]** Resolver por escrito la divergencia entre MongoDB solicitada aquí y PostgreSQL/Prisma descritos en anexos K, L y T. No convertir tablas mecánicamente sin revisar integridad y alcance.
- [ ] **[POR COMPLETAR / NO INICIADO]** Si se confirma MongoDB: definir `MONGODB_URI`, base por entorno, TLS, credenciales de mínimo privilegio, secretos del proveedor, health check, pool, timeout, cierre ordenado y estrategia de reconexión. En el repositorio solo aparece `DATABASE_URL` PostgreSQL en [lib/db/index.ts](./lib/db/index.ts); `.env.example` documenta actualmente la configuración PostgreSQL/Better Auth, no MongoDB.
- [ ] **[ERROR / REQUIERE REFACTOR]** Reemplazar o retirar [lib/db/index.ts](./lib/db/index.ts), [lib/db/schema.ts](./lib/db/schema.ts), `drizzle-orm`, `drizzle-orm/pg-core` y `pg` solo después de aprobar la migración. Hoy el repositorio ejecuta PostgreSQL, no MongoDB.
- [ ] **[POR COMPLETAR / NO INICIADO]** Acordar nombres de colecciones, `ObjectId`, `createdAt`/`updatedAt`, UTC, referencias vs. documentos embebidos, borrado lógico y límites de documentos. El Word usa UUID y relaciones; su traducción a `ObjectId` no está definida.
- [ ] **[POR COMPLETAR / NO INICIADO]** Crear migración/importación repetible y plan de rollback; la tabla JSONB actual no contiene datos estructurados equivalentes a las tablas del anexo K.
- [ ] **[POR COMPLETAR / NO INICIADO]** Crear seeds idempotentes para roles, motivos de emergencia y parámetros; no se encontraron seeds ni datos iniciales versionados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Añadir pruebas de conexión, pérdida de conexión, reconexión, indisponibilidad, transacción y aislamiento entre entornos.

### 2.2 Entidades funcionales del dominio (mapeadas al esquema PostgreSQL)

Los nombres ingleses que siguen vienen del checklist inicial; varias entidades ya existen como tablas PostgreSQL traducidas (por ejemplo, `user`, `perfil`, `curso`, `sesion`, `inscripcion`, `asistencia`, `pregunta_verificacion`, `intento_verificacion`, `duda` y `tarea`). El estado de la sección es una lista de requisitos a verificar, no una afirmación de que no existan tablas. Las entidades fotográficas y herramientas se mantienen identificadas para evitar implementarlas en el MVP: el Word las excluye o recorta expresamente.

#### Identidad y permisos

- [ ] **[POR COMPLETAR / NO INICIADO]** `roles` — campos Word: `id` (catálogo `smallint`), `nombre` único/requerido (`estudiante`, `docente`, `administrador`). Definir si se conserva un catálogo o enum controlado; todo usuario debe tener un rol único.
- [ ] **[INCOMPLETO / EN PROGRESO]** `users` — implementar modelo del dominio, no confundir con tabla Better Auth actual. Campos Word: `id`, `correo_institucional` único y normalizado a minúsculas, `hash_contrasena`, `rol_id`, `estado` (`por_activar|activo|inactivo|bloqueado`), `debe_cambiar_contrasena`, `intentos_fallidos`, `bloqueado_hasta`, `ultimo_acceso`, `creado_en`, `actualizado_en`. Auth actual tiene id/nombre/email/verificación, pero no rol ni estado del dominio.
- [ ] **[POR COMPLETAR / NO INICIADO]** `profiles` — `usuario_id`, `nombres`, `apellidos`, `codigo_estudiantil` (único solo si aplica), `programa_id`, `semestre` (1–12), `jornada` (`diurna|nocturna`), `notif_correo`, `notif_push`, `actualizado_en`. No almacenar teléfono: el Word lo retira por minimización.
- [ ] **[INCOMPLETO / EN PROGRESO]** `auth_sessions` — mapear sesiones Better Auth a requisitos de seguridad del Word: `id`, `usuario_id`, hash de token de renovación, dispositivo, `creado_en`, `expira_en` (7 días), `familia_id`, huella del dispositivo, `ultimo_uso_en`, `revocado_en`. Hoy Better Auth tiene su sesión SQL, pero no se verificó rotación de familia/reuso ni límite de dos sesiones.
- [ ] **[POR COMPLETAR / NO INICIADO]** `password_recoveries` — `id`, `usuario_id`, `hash_token`, `expira_en` (30 min), `tipo` (`recuperacion|activacion`), `usado_en`; token de un solo uso, no almacenar token plano.
- [ ] **[POR COMPLETAR / NO INICIADO]** `admin_scopes` — clave compuesta lógica `(usuario_id, programa_id)`; el administrativo institucional sin documentos ve todos los programas. Aplicar ámbito en cada consulta/operación.

#### Catálogo, grupos y sesiones

- [ ] **[POR COMPLETAR / NO INICIADO]** `faculties` — `id`, `nombre` único/requerido.
- [ ] **[POR COMPLETAR / NO INICIADO]** `programs` — `id`, `facultad_id`, `codigo` único, `nombre`, `activo`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `subjects` — `id`, `programa_id`, `codigo` único por programa, `nombre`, `semestre`, `activa`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `periods` — `id`, `codigo` único (p. ej. 2026-2), `inicio`, `fin`, `estado` (`planeado|vigente|cerrado`).
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses` (grupo)** — `id`, `materia_id`, `periodo_id`, `numero_grupo`, `jornada`, `plataforma` (`teams|zoom|meet`), `docente_id`, `estado` (`activo|archivado|cerrado`), `capacidad_max` (default 120), `origen_id`, `creado_por`, fechas. Unicidad lógica materia+periodo+número.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_schedules` — `id`, `curso_id`, `dia_semana` (1–7), `hora_inicio`, `hora_fin` (fin mayor, sin cruce de medianoche), `zona_horaria` (default `America/Bogota`).
- [ ] **[POR COMPLETAR / NO INICIADO]** `enrollments` — `curso_id`, `estudiante_id`, `estado` (`activa|retirada`), `origen` (`individual|lista|csv`), `matriculado_por`, `creado_en`; único curso+estudiante.
- [ ] **[POR COMPLETAR / NO INICIADO]** `sessions` (clase concreta)** — `id`, `curso_id`, `numero` (único por curso), `inicio_programado`, `fin_programado` UTC, `estado` (`programada|en_curso|finalizada|cancelada`), `verificacion_abierta_en`, `verificacion_cerrada_en`, `parametros_congelados`, `origen_cancelacion`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_teachers` — `id`, `curso_id`, `docente_id`, `rol_en_curso` (`titular|co_docente|monitor`), `vigente_desde`, `vigente_hasta`, `asignado_por`, `sesion_id` opcional. Aplicar RB-36 y autorización durante vigencia.

#### Enlaces y asistencia

- [ ] **[POR COMPLETAR / NO INICIADO]** `change_reasons` — `id`, `descripcion` única/requerida; seed de motivos permitidos.
- [ ] **[POR COMPLETAR / NO INICIADO]** `session_links` — `id`, `sesion_id`, `url` HTTPS/dominio permitido, `plataforma`, `vigente`, `es_emergencia`, `motivo_id` obligatorio si emergencia, `creado_por`, `creado_en`; conservar cada versión y autor/motivo.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_questions` — `id`, `curso_id`, `enunciado` (≤300), `activa`, `version`, `reemplaza_id`, `creado_por`, `creado_en`. Una pregunta usada no se sobrescribe.
- [ ] **[POR COMPLETAR / NO INICIADO]** `question_options` — `id`, `pregunta_id`, `texto` (≤200), `es_correcta`; validar exactamente una correcta y opciones suficientes.
- [ ] **[POR COMPLETAR / NO INICIADO]** `attendance` — `id`, `sesion_id`, `estudiante_id`, `ingreso_en`, `tarde`, `estado` (`pendiente|verificada|incompleta|ausente|confirmada_docente`), `verificada_en`, `confirmada_por`, `motivo_confirmacion` (≤200, requerido en cambio), fechas.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts` — `id`, `asistencia_id`, `pregunta_id`, `numero_intento` (1–2), `abierto_en`, `vence_en` (180 s), `opcion_id`, `respondido_en`, `resultado` (`correcto|incorrecto|vencido`), `pregunta_snapshot`, `sesion_auth_id`, `clave_idempotencia` única.
- [ ] **[POR COMPLETAR / NO INICIADO]** Integridad de asistencia** — un ingreso por estudiante/sesión; marcar ausencia al cierre; reintento con pregunta diferente; respuesta correcta nunca enviada al cliente; ninguna clave repetida duplica operaciones.
- [ ] **[POR COMPLETAR / NO INICIADO]** Tiempo y zona** — guardar instantes UTC; generar horarios interpretando `America/Bogota`; calcular todas las ventanas en servidor; no confiar en reloj del navegador.

#### Gestión académica, notificaciones y auditoría

- [ ] **[POR COMPLETAR / NO INICIADO]** `questions` (dudas)** — `id`, `curso_id`, `sesion_id` opcional, `autor_id`, `contenido` (≤1000), `estado` (`sin_responder|respondida`), `creado_en`; seudónimo/nombre ocultable según RB-38.
- [ ] **[POR COMPLETAR / NO INICIADO]** `answers` — `id`, `duda_id`, `docente_id`, `contenido` (≤2000), `creado_en`; respuesta pone la duda en `respondida`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `support_materials` — `id`, `respuesta_id` opcional, `curso_id`, `tipo` (`enlace|archivo`), `titulo` (≤120), `url_o_clave`, `creado_en`; el material adjunto es recortable en la primera versión.
- [ ] **[POR COMPLETAR / NO INICIADO]** `tasks` — `id`, `curso_id`, `titulo` (≤120), `descripcion` opcional (≤1000), `fecha_limite` UTC, `creado_por`, fechas.
- [ ] **[POR COMPLETAR / NO INICIADO]** `task_students` — `tarea_id`, `estudiante_id`, `entregada`, `entregada_en`; clave única tarea+estudiante. Semáforo calculado desde fecha límite, no guardar color como fuente de verdad.
- **Alcance excluido (`recommended_tools`): RF-12 y las pantallas de herramientas se atienden con Moodle según el Word; no construir el repositorio en el MVP.
- [ ] **[POR COMPLETAR / NO INICIADO]** `notifications` — `id`, `usuario_id`, `tipo`, `titulo` (≤100), `cuerpo` (≤300), `referencia`, `leida`, `creado_en`; datos de push genéricos, no exponer curso/enlace.
- [ ] **[POR COMPLETAR / NO INICIADO]** `push_subscriptions` — `id`, `usuario_id`, `endpoint` único, `clave_p256dh`, `clave_auth`, `creado_en`, `ultimo_exito_en`; máximo 5 por usuario.
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs` — `id` creciente, `usuario_id` seudonimizable, `accion`, `entidad`, `entidad_id`, `datos_antes`, `datos_despues` sin secretos, IP truncada, `curso_id`, `hash_previo`, `hash_actual`, `creado_en`. Solo inserción; preservar cadena por curso y retención/archivo 24 meses.
- [ ] **[POR COMPLETAR / NO INICIADO]** `system_parameters` — `clave` única, `valor`, `descripcion`, `actualizado_por`, `actualizado_en`; validar cada parámetro contra rango/tipo permitido y auditar cambios.
- **Alcance futuro (`photo_consents` y `photos`): el modelo extendido los menciona, pero el piloto excluye fotografías/biometría y las correcciones mueven RF-07/RF-18 a futuro. No crear ni recogerlos en v1.

#### 2.2.1 Checklist campo por campo del núcleo MVP (U4)

El Word reduce la primera entrega a 12 tablas/colecciones; en este corte el rol vive en `users`, los datos académicos de materia/programa/periodo son texto (sin catálogos), el motivo de emergencia es texto y las opciones quedan embebidas en la pregunta. Estas tareas no significan que esos campos existan hoy: son el control de implementación verificable, campo por campo.

**`users` / `usuario`
- [ ] **[POR COMPLETAR / NO INICIADO]** `users._id`: identificador estable y validación de formato.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.correo_institucional`: obligatorio, minúsculas, formato válido y único; dominio UNIAJC para altas institucionales.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.hash_contrasena`: Argon2id con sal; nunca serializar/devolver.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.rol`: obligatorio y restringido a estudiante/docente/administrador; no aceptar valor enviado por cliente sin autorización.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.estado`: enum `por_activar|activo|inactivo|bloqueado` y transiciones controladas.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.debe_cambiar_contrasena`: boolean; true en cuentas creadas por administración.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.intentos_fallidos`: contador numérico inicial 0; regla vigente por pareja email+IP se contrasta con RB-43.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.bloqueado_hasta`: fecha UTC nullable; no bloquear la cuenta globalmente contra accesos desde otras IP.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.ultimo_acceso`: fecha UTC del último login exitoso.
- [ ] **[POR COMPLETAR / NO INICIADO]** `users.createdAt`/`users.updatedAt`: fechas UTC mantenidas en cada escritura.

**`auth_sessions` / `sesion_autenticacion`
- [ ] **[POR COMPLETAR / NO INICIADO]** `auth_sessions._id`: identificador de sesión autenticada.
- [ ] **[POR COMPLETAR / NO INICIADO]** `auth_sessions.userId`: referencia a usuario existente, obligatoria.
- [ ] **[POR COMPLETAR / NO INICIADO]** `auth_sessions.refreshTokenHash`: hash, nunca token de renovación en texto plano.
- [ ] **[POR COMPLETAR / NO INICIADO]** `auth_sessions.device`: navegador/SO con límite de longitud.
- [ ] **[POR COMPLETAR / NO INICIADO]** `auth_sessions.createdAt`/`expiresAt`: instantes UTC; vencimiento refresh a 7 días.
- [ ] **[POR COMPLETAR / NO INICIADO]** `auth_sessions.familyId`: identificador obligatorio para rotación y revocación por reuso.
- [ ] **[POR COMPLETAR / NO INICIADO]** `auth_sessions.deviceFingerprint`: hash de huella, no datos crudos innecesarios.
- [ ] **[POR COMPLETAR / NO INICIADO]** `auth_sessions.lastUsedAt`/`revokedAt`: última renovación y revocación nullable.

**`password_recoveries` / `recuperacion_contrasena`
- [ ] **[POR COMPLETAR / NO INICIADO]** `password_recoveries._id`: id de recuperación/activación.
- [ ] **[POR COMPLETAR / NO INICIADO]** `password_recoveries.userId`: referencia obligatoria a usuario.
- [ ] **[POR COMPLETAR / NO INICIADO]** `password_recoveries.tokenHash`: guardar hash de token de un solo uso, no token plano.
- [ ] **[POR COMPLETAR / NO INICIADO]** `password_recoveries.expiresAt`: UTC; 30 min recuperación y 7 días activación según tipo de operación.
- [ ] **[POR COMPLETAR / NO INICIADO]** `password_recoveries.type`: enum `recuperacion|activacion`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `password_recoveries.usedAt`: nullable; impedir segundo uso y registrar consumo.

**`courses` / `curso`
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses._id`: identificador estable.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.materia`, `programa`, `periodo`: texto obligatorio en MVP U4, sin crear catálogos prematuramente.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.numeroGrupo`: obligatorio; único junto con materia+periodo.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.jornada`: enum `diurna|nocturna`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.plataforma`: enum `teams|zoom|meet`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.teacherId`: referencia a usuario con rol docente vigente.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.estado`: enum `activo|archivado|cerrado`; archived queda solo lectura.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.capacidadMax`: entero positivo, default 120 y límite controlado al matricular.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.originId`: referencia nullable al grupo duplicado.
- [ ] **[POR COMPLETAR / NO INICIADO]** `courses.createdBy`/timestamps: registrar administrador creador y fechas UTC.

**`course_schedules` / `horario_curso`
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_schedules._id` y `courseId`: identidad y relación obligatoria al curso.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_schedules.weekday`: entero 1–7.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_schedules.startTime`/`endTime`: hora local; fin > inicio y prohibir cruce de medianoche.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_schedules.timeZone`: obligatorio/default `America/Bogota`; usar al generar sesiones, convertir instantes a UTC.

**`enrollments` / `inscripcion`
- [ ] **[POR COMPLETAR / NO INICIADO]** `enrollments.courseId` y `studentId`: referencias obligatorias; combinación única.
- [ ] **[POR COMPLETAR / NO INICIADO]** `enrollments.estado`: enum `activa|retirada`; retirada conserva historial.
- [ ] **[POR COMPLETAR / NO INICIADO]** `enrollments.origen`: enum `individual|lista|csv`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `enrollments.enrolledBy`: referencia al administrador que matriculó.
- [ ] **[POR COMPLETAR / NO INICIADO]** `enrollments.createdAt`: UTC.

**`sessions` / `sesion`
- [ ] **[POR COMPLETAR / NO INICIADO]** `sessions._id` y `courseId`: identificador y referencia obligatoria.
- [ ] **[POR COMPLETAR / NO INICIADO]** `sessions.number`: secuencial por curso y único en el curso.
- [ ] **[POR COMPLETAR / NO INICIADO]** `sessions.scheduledStart`/`scheduledEnd`: instantes UTC obligatorios; inicio < fin.
- [ ] **[POR COMPLETAR / NO INICIADO]** `sessions.estado`: enum `programada|en_curso|finalizada|cancelada`, validar transiciones.
- [ ] **[POR COMPLETAR / NO INICIADO]** `sessions.verificationOpenedAt`/`verificationClosedAt`: instantes UTC nullable y coherentes.
- [ ] **[POR COMPLETAR / NO INICIADO]** `sessions.frozenParameters`: snapshot de parámetros para no cambiar reglas de una sesión abierta.
- [ ] **[POR COMPLETAR / NO INICIADO]** `sessions.cancellationOrigin`: nullable enum `docente|festivo|institucional`, obligatorio si está cancelada.

**`session_links` / `enlace_sesion`
- [ ] **[POR COMPLETAR / NO INICIADO]** `session_links._id` y `sessionId`: identidad y sesión referenciada.
- [ ] **[POR COMPLETAR / NO INICIADO]** `session_links.url`: HTTPS, host permitido, validación servidor; nunca aceptar scheme/host arbitrario.
- [ ] **[POR COMPLETAR / NO INICIADO]** `session_links.plataforma`: enum que corresponde al dominio de URL.
- [ ] **[POR COMPLETAR / NO INICIADO]** `session_links.vigente`: boolean con garantía de un solo vigente por sesión, también bajo concurrencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** `session_links.esEmergencia`: boolean default false.
- [ ] **[POR COMPLETAR / NO INICIADO]** `session_links.motivo`: obligatorio al ser emergencia; catálogo textual corto del MVP.
- [ ] **[POR COMPLETAR / NO INICIADO]** `session_links.createdBy`/`createdAt`: usuario y fecha UTC inmutables.

**`verification_questions` / `pregunta_verificacion`
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_questions._id` y `courseId`: id/ref obligatoria al curso.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_questions.enunciado`: obligatorio, máximo 300 caracteres.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_questions.opciones`: array embebido en MVP; cada opción texto ≤200 y exactamente una correcta.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_questions.activa`: boolean para selección del banco.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_questions.version`/`replacesId`: versionar; no editar pregunta ya usada.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_questions.createdBy`/`createdAt`: docente autorizado y fecha UTC.

**`attendance` / `asistencia`
- [ ] **[POR COMPLETAR / NO INICIADO]** `attendance._id`, `sessionId`, `studentId`: ids/referencias válidas; sesión+estudiante único.
- [ ] **[POR COMPLETAR / NO INICIADO]** `attendance.ingresoEn`: instante de servidor UTC; conservar primera hora ante doble submit.
- [ ] **[POR COMPLETAR / NO INICIADO]** `attendance.tarde`: boolean calculado por regla/servidor, default false.
- [ ] **[POR COMPLETAR / NO INICIADO]** `attendance.estado`: enum de cinco estados y transiciones de RB-10.
- [ ] **[POR COMPLETAR / NO INICIADO]** `attendance.verificadaEn`: nullable UTC asignado tras respuesta correcta.
- [ ] **[POR COMPLETAR / NO INICIADO]** `attendance.confirmadaPor`/`motivoConfirmacion`: solo docente autorizado; motivo 1–200 chars requerido en confirmación.
- [ ] **[POR COMPLETAR / NO INICIADO]** `attendance.createdAt`/`updatedAt`: UTC y actualizaciones compatibles con auditoría.

**`verification_attempts` / `intento_verificacion`
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts._id`, `attendanceId`, `questionId`: id y referencias obligatorias.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts.number`: entero 1–2; segundo intento solo tras fallar/vencer el primero.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts.openedAt`/`expiresAt`: UTC, expiración exactamente 180 s después.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts.optionId`/`respondedAt`: nullable si no responde; opción debe pertenecer a la pregunta congelada.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts.resultado`: enum `correcto|incorrecto|vencido`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts.questionSnapshot`: copia inmutable del enunciado/opciones/clave/version en ese momento; no devolver clave al cliente.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts.authSessionId`: referencia obligatoria a la sesión que inició el intento.
- [ ] **[POR COMPLETAR / NO INICIADO]** `verification_attempts.idempotencyKey`: UUID único por acción; devolver respuesta previa ante reintento.

**`audit_logs` / `auditoria`
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs._id`: secuencia monotónica; no asumir que secuencia sola prueba integridad.
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs.userId`: referencia nullable solo para evento del sistema; seudonimizar según retención.
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs.action`, `entity`, `entityId`: obligatorios y acotados; registrar operación/objeto exactos.
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs.before`/`after`: snapshots mínimos, excluir contraseña, token, respuesta secreta y PII no necesaria.
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs.ip`: truncada, fuera de hash y con retención máxima 90 días.
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs.courseId`: ámbito de la cadena por curso cuando aplique.
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs.previousHash`/`currentHash`: SHA-256 encadenado con clave secreta; solo append y verificación diaria.
- [ ] **[POR COMPLETAR / NO INICIADO]** `audit_logs.createdAt`: UTC; preservar 24 meses antes de archivar según regla.

#### 2.2.2 Campos del dominio ampliado descrito en K3 (sujeto a alcance)

Estos campos pertenecen al modelo extendido de 33 tablas del Word. Antes de construirlos, confirmar si se conservan en el piloto reducido U4; excluirlos del camino crítico mientras la decisión de alcance no los apruebe.

**Perfil del usuario (`profiles` / `perfil`)**
- [ ] **[POR COMPLETAR / NO INICIADO]** `profiles.userId`: referencia única al usuario.
- [ ] **[POR COMPLETAR / NO INICIADO]** `profiles.nombres`/`apellidos`: requeridos, máximo 80 caracteres cada uno.
- [ ] **[POR COMPLETAR / NO INICIADO]** `profiles.codigoEstudiantil`: único cuando aplica a estudiante; no exigir a docente/admin.
- [ ] **[POR COMPLETAR / NO INICIADO]** `profiles.programaId`: referencia opcional/principal válida.
- [ ] **[POR COMPLETAR / NO INICIADO]** `profiles.semestre`: entero 1–12.
- [ ] **[POR COMPLETAR / NO INICIADO]** `profiles.jornada`: enum `diurna|nocturna`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `profiles.notifCorreo`/`notifPush`: boolean preferencias; verificar consentimiento/permisos por canal.
- **Minimización: excluir `telefono` del modelo MVP; el propio Word señala que no tiene uso funcional.

**Catálogos y ámbito administrativo (`faculties`, `programs`, `subjects`, `periods`, `admin_scopes`)**
- [ ] **[POR COMPLETAR / NO INICIADO]** `faculties._id`/`nombre`: id y nombre requerido único, ≤120.
- [ ] **[POR COMPLETAR / NO INICIADO]** `programs.facultyId`: referencia requerida a facultad.
- [ ] **[POR COMPLETAR / NO INICIADO]** `programs.codigo`: requerido único, ≤20.
- [ ] **[POR COMPLETAR / NO INICIADO]** `programs.nombre`: requerido, ≤120.
- [ ] **[POR COMPLETAR / NO INICIADO]** `programs.activo`: boolean; desactivar sin romper referencias.
- [ ] **[POR COMPLETAR / NO INICIADO]** `subjects.programId`: referencia requerida a programa.
- [ ] **[POR COMPLETAR / NO INICIADO]** `subjects.codigo`: único por programa, ≤20.
- [ ] **[POR COMPLETAR / NO INICIADO]** `subjects.nombre`: requerido, ≤120.
- [ ] **[POR COMPLETAR / NO INICIADO]** `subjects.semestre`: entero de plan de estudios con rango acordado.
- [ ] **[POR COMPLETAR / NO INICIADO]** `subjects.activa`: boolean; con grupos existentes solo desactivar.
- [ ] **[POR COMPLETAR / NO INICIADO]** `periods.codigo`: único, ≤10; patrón de periodo institucional como `2026-2`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `periods.inicio`/`fin`: fechas requeridas; inicio no posterior al fin.
- [ ] **[POR COMPLETAR / NO INICIADO]** `periods.estado`: enum `planeado|vigente|cerrado`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `admin_scopes.userId`/`programId`: par único de usuario admin y programa, validar rol.
- [ ] **[POR COMPLETAR / NO INICIADO]** Admin institucional sin filas de scope accede a todos los programas; admin de programa queda limitado en toda consulta y mutación.

**Co-docencia, razones y auditoría extendida**
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_teachers._id`: identificador de asignación vigente.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_teachers.courseId`/`teacherId`: referencias requeridas; docente con rol correcto.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_teachers.role`: enum `titular|co_docente|monitor` y único por curso+docente.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_teachers.validFrom`/`validUntil`: vigencia UTC; permiso fuera de vigencia rechazado.
- [ ] **[POR COMPLETAR / NO INICIADO]** `course_teachers.assignedBy`: actor autorizado; delegación de sesión lleva `sessionId` opcional y solo titular puede asignar.
- [ ] **[POR COMPLETAR / NO INICIADO]** `change_reasons._id`/`description`: id y descripción única/requerida ≤80; solo catálogo aprobado en emergencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** `system_parameters.key`: clave única ≤40 y lista allowlist.
- [ ] **[POR COMPLETAR / NO INICIADO]** `system_parameters.value`: string ≤100; parsear por tipo/rango de cada clave antes de usar.
- [ ] **[POR COMPLETAR / NO INICIADO]** `system_parameters.description`: requerida ≤200.
- [ ] **[POR COMPLETAR / NO INICIADO]** `system_parameters.updatedBy`/`updatedAt`: actor y fecha; auditar valores anteriores/nuevos sin secretos.

**Dudas, respuestas, apoyo, tareas y suscripciones**
- [ ] **[POR COMPLETAR / NO INICIADO]** `questions.courseId`/`sessionId`: curso requerido y sesión opcional perteneciente al mismo curso.
- [ ] **[POR COMPLETAR / NO INICIADO]** `questions.authorId`: referencia a estudiante matriculado; mostrar identidad según regla de seudónimo.
- [ ] **[POR COMPLETAR / NO INICIADO]** `questions.content`: texto requerido 1–1000; sanitizar salida/markup.
- [ ] **[POR COMPLETAR / NO INICIADO]** `questions.estado`: enum `sin_responder|respondida`, transición al crear respuesta.
- [ ] **[POR COMPLETAR / NO INICIADO]** `questions.createdAt`: fecha UTC indexada para feed y resumen diario.
- [ ] **[POR COMPLETAR / NO INICIADO]** `answers.questionId`/`teacherId`: referencia y rol/docencia autorizados.
- [ ] **[POR COMPLETAR / NO INICIADO]** `answers.content`: requerido 1–2000; validación y escape en render.
- [ ] **[POR COMPLETAR / NO INICIADO]** `answers.createdAt`: UTC, conservar historial de respuestas o regla explícita si se edita.
- [ ] **[POR COMPLETAR / NO INICIADO]** `support_materials.answerId` opcional y `courseId` requerido; comprobar que respuesta/material/course coincidan.
- [ ] **[POR COMPLETAR / NO INICIADO]** `support_materials.type`: enum `enlace|archivo`; si archivos se recortan, no habilitar tipo archivo.
- [ ] **[POR COMPLETAR / NO INICIADO]** `support_materials.title`: requerido ≤120; `urlOrKey` validada por tipo, nunca ruta arbitraria.
- [ ] **[POR COMPLETAR / NO INICIADO]** `tasks.courseId`/`createdBy`: referencias al curso/docente autorizados.
- [ ] **[POR COMPLETAR / NO INICIADO]** `tasks.title`: requerido ≤120; `description` opcional ≤1000.
- [ ] **[POR COMPLETAR / NO INICIADO]** `tasks.dueAt`: instante UTC requerido; valor pasado sigue confirmación UX del Word.
- [ ] **[POR COMPLETAR / NO INICIADO]** `tasks.createdAt`/`updatedAt`: persistir cambios y poder auditar edición/eliminación.
- [ ] **[POR COMPLETAR / NO INICIADO]** `task_students.taskId`/`studentId`: referencias y combinación única.
- [ ] **[POR COMPLETAR / NO INICIADO]** `task_students.delivered`: boolean default false.
- [ ] **[POR COMPLETAR / NO INICIADO]** `task_students.deliveredAt`: nullable; al desmarcar limpiar timestamp y recalcular estado.
- [ ] **[POR COMPLETAR / NO INICIADO]** `notifications.userId`/`type`: dueño y tipo allowlist; consultar solo propias.
- [ ] **[POR COMPLETAR / NO INICIADO]** `notifications.title`/`body`: requeridos ≤100/≤300; sin PII innecesaria en push.
- [ ] **[POR COMPLETAR / NO INICIADO]** `notifications.reference`: ruta interna permitida ≤100; impedir URL externa ejecutable.
- [ ] **[POR COMPLETAR / NO INICIADO]** `notifications.read`/`createdAt`: boolean default false y fecha UTC con índice usuario+leída+fecha.
- [ ] **[POR COMPLETAR / NO INICIADO]** `push_subscriptions.userId`/`endpoint`: dueño requerido y endpoint único; validar proveedor/origen.
- [ ] **[POR COMPLETAR / NO INICIADO]** `push_subscriptions.p256dh`/`auth`: claves requeridas; no devolverlas en respuesta de API.
- [ ] **[POR COMPLETAR / NO INICIADO]** `push_subscriptions.createdAt`/`lastSuccessAt`: fechas UTC; borrar endpoint al recibir 404/410.
- [ ] **[POR COMPLETAR / NO INICIADO]** Imponer máximo 5 subscriptions por usuario con reemplazo atómico de la más antigua.

### 2.3 Validación, índices, lecturas y mantenimiento

- [ ] **[POR COMPLETAR / NO INICIADO]** Implementar validadores Mongoose y validación `$jsonSchema` en Mongo para campos obligatorios, tipos, rangos, enums, longitudes y estructura; complementar, no reemplazar, la validación de API.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único en `users.correo_institucional` normalizado a minúsculas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único parcial en `profiles.codigo_estudiantil` solo para perfiles de estudiante con código presente.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único en cada catálogo respetando su scope (programa+materia+código; facultad+programa según modelo).
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único compuesto `courses(materia, periodo, numeroGrupo)`.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único compuesto `enrollments(courseId, studentId)`.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único compuesto `sessions(courseId, number)` y ordenado `courseId+scheduledStart`.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único compuesto `attendance(sessionId, studentId)`; probar doble inserción concurrente.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único de `verification_attempts.idempotencyKey`; impedir repetir clave con payload diferente.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice único parcial por sesión donde `session_links.vigente=true` para garantizar un solo enlace activo.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice `attendance(sessionId, estado)` para lista de sesión.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice `enrollments(studentId, estado)` para calendario/mis cursos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice `questions(courseId, estado, createdAt)` para muro y resumen.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice `tasks(courseId, dueAt)` para tareas activas y vencimientos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice `notifications(userId, read, createdAt)` para bandeja.
- [ ] **[POR COMPLETAR / NO INICIADO]** Índice `audit_logs(entity, createdAt)` y particionado temporal según retención.
- [ ] **[POR COMPLETAR / NO INICIADO]** Definir índice de texto del muro en español y consultas paginadas; no cargar el conjunto completo de registros para filtrar en cliente.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pipeline/agregado de porcentaje de asistencia calcula en consulta, excluyendo sesiones canceladas/no lectivas; validar resultado contra casos RB-46.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pipeline de estado de semáforo usa fecha límite y entrega marcada, sin persistir color como fuente de verdad.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pipeline de panel docente agrega por curso próximos encuentros/dudas pendientes/tareas próximas y asistencia, sin nombres no permitidos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Query reporte CSV filtra por curso+rango, pagina/stream, solo columnas autorizadas y neutraliza fórmulas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Query de muro obtiene total/filtrado/orden paginado, full-text seguro y conteos de respondidas sin escanear toda la colección.
- [ ] **[POR COMPLETAR / NO INICIADO]** Query calendario combina sesiones de todas las matrículas/docencias dentro del rango, ordena por instante UTC y presenta zona Bogotá.
- [ ] **[POR COMPLETAR / NO INICIADO]** Definir estrategia Mongo equivalente a relaciones FK: referencias e integridad en servicios, transacciones multi-documento donde se cambian enlace vigente + auditoría/estado, requisitos de replica set y política de reintento.
- [ ] **[POR COMPLETAR / NO INICIADO]** Paginación de API con tamaño máximo 50 y estrategia de cursor estable para listas grandes; el Word usa `pagina`/`tamano` como convención.
- [ ] **[POR COMPLETAR / NO INICIADO]** Jobs idempotentes: resumen diario de dudas 07:00 Bogotá, cierre de verificaciones cada minuto, limpieza tokens, expiración de activaciones, cierre de periodos, backups y archivo/borrado por política. No crear job fotográfico en MVP.
- [ ] **[POR COMPLETAR / NO INICIADO]** Backup diario con RPO ≤24 h, restauración probada en ≤4 h; las cifras y prueba constan como RNF-16.
- [ ] **[POR COMPLETAR / NO INICIADO]** Ejecutar prueba de índices/planes, volumen y concurrencia de 50 y 500 usuarios; 2.000 usuarios es escenario informativo, no criterio del piloto.

## 3. Checklist Maestro de Backend, APIs y Reglas de Negocio

### 3.1 Estado actual de API y arquitectura

- [ ] **[INCOMPLETO / EN PROGRESO]** [app/api/auth/[...all]/route.ts](./app/api/auth/%5B...all%5D/route.ts) delega GET/POST a Better Auth; probar expiración, revocación, activación y recuperación antes de darla por terminada.
- [ ] **[INCOMPLETO / EN PROGRESO]** [app/api/admin-data/route.ts](./app/api/admin-data/route.ts) implementa GET/PUT autenticado por usuario para módulos de filas genéricas. Tiene límites de tamaño y control de origen en PUT; no es API académica ni cumple el catálogo `/api/v1`.
- [ ] **[ERROR / REQUIERE REFACTOR]** El esquema de carpetas actual es Next.js App Router; el Word plantea Vite/React Router + Express + Prisma. Confirmar si se conserva Next y se adapta el diseño de capas o si se migra; no mantener dos arquitecturas implícitas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Implementar errores uniformes `{codigo,mensaje,detalles?}` y respuestas HTTP: 400 validación, 401 sin sesión, 403 permiso, 404 no existe, 409 conflicto y 429 límite.
- [ ] **[POR COMPLETAR / NO INICIADO]** Validar body/params/query con esquemas estrictos y descartar campos no declarados; nunca aceptar ids, roles ni ámbito solo desde UI.
- [ ] **[POR COMPLETAR / NO INICIADO]** Agregar autorización por rol **y** pertenencia a curso/sesión/ámbito en cada lectura y escritura; probar identificadores ajenos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Documentar API OpenAPI y habilitar `/api/docs`, si se conserva el requisito del anexo L.
- [ ] **[POR COMPLETAR / NO INICIADO]** Agregar limitación de peticiones, CORS allowlist, CSP, HSTS, `frame-ancestors 'none'`, logs estructurados sin secretos, monitor `/salud`, alertas y manejo central de excepciones.

#### Contrato de respuestas HTTP (criterio por documentar y probar)

Los códigos siguientes son una convención de auditoría propuesta para que cada ruta tenga resultados inequívocos; el Word enumera roles, operaciones y errores, pero no asigna status success individuales a todos los endpoints. Aprobarlos en OpenAPI y aplicar uniformemente antes de llamar funcional a una ruta.

- [ ] **[POR COMPLETAR / NO INICIADO]** `GET` colección: `200` con lista/paginación incluso vacía; parámetros inválidos `400`; usuario sin autenticar `401`; sin permiso `403` o `404` según política anti-enumeración.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET` recurso: `200` encontrado; `404` inexistente/no visible; no convertir errores de BD en `200` vacío.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST` creación de usuario, grupo, duda, pregunta, tarea, suscripción: `201` creado; payload inválido `400`; duplicado `409`.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST` ingreso/asistencia idempotente: primer resultado `201` (o `200` si se devuelve estado ya existente, según contrato acordado); repetición devuelve mismo recurso, nunca `500/409` por retry legítimo.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST` trabajo masivo CSV: `202` aceptado con id de trabajo; resultado consultable, error total del archivo `400`; nunca simular finalización con `200` antes de procesar.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST` login: `200` autenticado, `401` genérico para credenciales inválidas, `429` limitación; no revelar cuenta inexistente/bloqueada.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST` refresh/logout/recuperación: respuestas uniformes; refresh inválido/revocado `401`; logout exitoso `204`; recuperación sin enumeración.
- [ ] **[POR COMPLETAR / NO INICIADO]** `PUT/PATCH` actualización: `200` con representación actualizada o `204` sin cuerpo, definido por ruta; entrada inválida `400`; regla/versión conflictiva `409`.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cambio enlace ordinario dentro de bloqueo: `409` + código de negocio E-03; enlace inválido `400` + E-04; ninguna versión vigente se modifica.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cambio emergencia confirmado: `201` nueva versión y evento; motivo/URL invalidos `400`; límite excedido `429` + E-19.
- [ ] **[POR COMPLETAR / NO INICIADO]** Respuesta de pregunta correcta `200` estado verificada; timeout/no intento `409`/código acordado con E-06/E-07; límite de solicitudes `429`; nunca incluir respuesta correcta.
- [ ] **[POR COMPLETAR / NO INICIADO]** `DELETE` lógico/desactivación: `200` con estado o `204`; permiso denegado `403`; conservar historial en vez de borrar entidades referenciadas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Error no esperado: `500` cuerpo genérico con identificador de correlación; no filtrar stack, URI de Mongo, payload sensible ni secreto.
- [ ] **[POR COMPLETAR / NO INICIADO]** Toda respuesta JSON: UTF-8, fechas ISO 8601 UTC, error `{codigo,mensaje,detalles?}` sin HTML ni campos privados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pruebas API validan código **y** cuerpo **y** no-mutación para cada rechazo; cubrir cada permiso/rol y objeto ajeno.

### 3.2 Endpoints exigidos por L4 y estado

**Estado común de las rutas siguientes: `[ ] **[POR COMPLETAR / NO INICIADO]**` — no se encontró implementación de dominio. Cada grupo se desglosa para trazabilidad; los roles son E estudiante, D docente, A administrador.

#### Auth, perfil y calendario

- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/auth/login` público; credenciales genéricas, tokens y límites.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/auth/refresh` público con cookie de renovación, rotación y revocación de familia.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/auth/logout` E/D/A; revocar sesión actual.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/auth/olvide-contrasena` público; correo con enlace único de 30 min.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/auth/restablecer-contrasena` público; invalidar tokens/sesiones anteriores.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/auth/cambiar-contrasena` E/D/A; verificar contraseña actual y política.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/auth/activar` token de activación de un solo uso, vence a 7 días y requiere contraseña inicial.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/perfil` y `PATCH /api/v1/perfil` E/D/A; campos permitidos propios.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/perfil/mis-datos` acceso del titular a sus datos.
- [ ] **[POR COMPLETAR / NO INICIADO]** `PATCH /api/v1/perfil/notificaciones` preferencias de correo/push.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/perfil/sesiones` y `DELETE /api/v1/perfil/sesiones/:id`; no permitir revocar sesiones ajenas.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/calendario` E/D; cursos inscritos/impartidos, rango de fechas y UTC/Bogotá.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/docente/panel` D; resumen de todos sus grupos.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/cursos`, `GET /api/v1/cursos/:id`, `GET /api/v1/cursos/:id/sesiones` E/D; aplicar relación de usuario.

#### Enlaces, clases y asistencia

- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/sesiones/hoy` E/D y `GET /api/v1/sesiones/:id` E/D.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/sesiones/:id/enlace` E/D; solo enlace vigente y cursos autorizados.
- [ ] **[POR COMPLETAR / NO INICIADO]** `PUT /api/v1/sesiones/:id/enlace` D; URL HTTPS de Teams/Zoom/Meet; 409 si está dentro de 30 min.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/sesiones/:id/enlace/emergencia` D; motivo obligatorio, inmediato, auditado y límite 2/10 min.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/sesiones/:id/enlace/historial` D/A lectura autorizada; conservar autor, hora, motivo y emergencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/motivos-cambio` D.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/sesiones/:id/ingreso` E; ventana desde 10 min antes hasta fin, hora de servidor, tardanza tras 15 min, idempotencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/sesiones/:id/verificacion/abrir` y `/cerrar` D; estado transaccional, banco mínimo/modo básico según RB-27.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/sesiones/:id/verificacion/mipregunta` E; pregunta y opciones aleatorias, vencimiento de 180 s; nunca enviar respuesta correcta.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/sesiones/:id/verificacion/respuesta` E; validar hora del servidor, intento actual, idempotencia y transición.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/sesiones/:id/asistencia` D/A autorizado, estado uniforme para todos.
- [ ] **[POR COMPLETAR / NO INICIADO]** `PATCH /api/v1/asistencia/:id/confirmar` D; solo incompleta/ausente, motivo ≤200 requerido, auditoría.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/asistencia/confirmar-lote` D; transacción, ids ordenados y autorización por estudiante.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/mi-asistencia` E; solo datos propios.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/cursos/:id/asistencia/reporte` D/A; rango, paginación y CSV sin datos extra.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/cursos/:id/preguntas`, `POST /api/v1/cursos/:id/preguntas`, `PATCH /api/v1/preguntas/:id`, `DELETE /api/v1/preguntas/:id` D; versionar las ya utilizadas.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/sesiones/:id/eventos` E/D; recuperar secuencia perdida tras reconexión.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/salud` público; estado apto para monitor, sin revelar secretos.

#### Dudas, semáforo y notificaciones

- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/cursos/:id/dudas` E/D/A; filtros, orden, paginación, anonimato del autor según preferencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/cursos/:id/dudas` E; contenido no vacío de máximo 1000 caracteres y matrícula comprobada.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/dudas/:id` E/D/A; autorización de curso.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/dudas/:id/respuesta` D; transición a respondida y notificación.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/dudas/:id/material` D; archivo/enlace, límites/tipos seguros si se incluye en el MVP.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/cursos/:id/tareas` E/D.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/cursos/:id/tareas`, `PATCH /api/v1/tareas/:id`, `DELETE /api/v1/tareas/:id` D; validar curso, fecha y reglas de edición.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/tareas/:id/entregada` y `DELETE /api/v1/tareas/:id/entregada` E; propio e idempotente.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/cursos/:id/semaforo` E/D; estudiante ve propio; docente solo conteos por color, nunca nombres ni calificaciones.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/notificaciones`, `PATCH /api/v1/notificaciones/:id/leida`, `POST /api/v1/notificaciones/leer-todas` E/D/A.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/push/suscripcion`, `DELETE /api/v1/push/suscripcion` E/D/A; tope 5, validar proveedor y límite de 10/h.
- **Alcance excluido: rutas CRUD `/api/v1/cursos/:id/herramientas` y `/api/v1/herramientas/:id`; atender recursos con configuración de Moodle.
- **Alcance futuro, no implementar en v1: rutas `/perfil/consentimiento-fotografia`, `/sesiones/:id/fotografia/*`, `/sesiones/:id/revision`, `/fotografias/:id/url`, `/admin/reclamaciones/fotografias/:id` y `/admin/fotografias/:id`.

#### Administración

- [ ] **[POR COMPLETAR / NO INICIADO]** `GET/POST /api/v1/admin/usuarios`, `GET/PATCH /api/v1/admin/usuarios/:id` A; búsqueda paginada, rol, estado, baja lógica y ámbito.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/admin/usuarios/importar` A; CSV con preview, validación por fila y resultado de rechazos.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/admin/usuarios/:id/restablecercontrasena` A; temporal y cambio obligado en primer acceso.
- [ ] **[POR COMPLETAR / NO INICIADO]** Catálogo: `GET/POST /api/v1/admin/catalogo/facultades`; `GET/POST /api/v1/admin/catalogo/programas`; `GET/POST /api/v1/admin/catalogo/materias`; `GET/POST /api/v1/admin/catalogo/periodos`; `PATCH /api/v1/admin/catalogo/:tipo/:id`. A; unicidad y desactivación si hay dependencias.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET/POST /api/v1/admin/cursos`, `PATCH /api/v1/admin/cursos/:id` A; filtro y scope institucional/programa.
- [ ] **[POR COMPLETAR / NO INICIADO]** `PUT /api/v1/admin/cursos/:id/horario` y `POST /api/v1/admin/cursos/:id/generar-sesiones` A; UTC, Bogotá, festivos y choques.
- [ ] **[POR COMPLETAR / NO INICIADO]** `POST /api/v1/admin/cursos/:id/archivar` y `POST /api/v1/admin/cursos/duplicar` A; no copiar estudiantes ni asistencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET/POST /api/v1/admin/cursos/:id/inscripciones`, `POST /api/v1/admin/cursos/:id/inscripciones/importar`, `DELETE /api/v1/admin/cursos/:id/inscripciones/:estudianteId`, `POST /api/v1/admin/cursos/:id/inscripciones/:estudianteId/mover` A.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/admin/perfiles`, `PUT /api/v1/admin/perfiles/:id/ambito` solo administrador institucional.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/admin/parametros`, `PATCH /api/v1/admin/parametros/:clave` A; validación de rangos y auditoría.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/admin/auditoria` A lectura solamente; filtros por usuario/entidad/acción/fecha.
- [ ] **[POR COMPLETAR / NO INICIADO]** `GET /api/v1/admin/indicadores` A; agregado sin nombres.
- **Alcance excluido: no priorizar `GET/POST /api/v1/cursos/:id/herramientas` ni `PATCH/DELETE /api/v1/herramientas/:id` frente a los módulos core.

### 3.3 Reglas de negocio que deben tener pruebas unitarias/integración

- [ ] **[POR COMPLETAR / NO INICIADO]** RB-01: correo institucional normalizado único identifica la cuenta; un único rol por usuario.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-02: estudiante solo consulta cursos matriculados; docente solo consulta cursos que dicta.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-03: una sola versión de enlace vigente por sesión; conservar versiones anteriores, fecha, autor y motivo.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-04: bloquear edición ordinaria del enlace dentro de los 30 min previos a la sesión.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-05: cambio de emergencia en un paso, motivo de catálogo, sin aprobación, inmediato, auditado y avisado; límite 2 cambios/10 min según RB-35.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-06: aceptar solo URL HTTPS de dominios permitidos de Teams, Zoom o Google Meet.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-07: registrar ingreso solo desde 10 min antes del inicio hasta el fin; usar hora servidor y marcar tarde después de 15 min.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-08: docente abre verificación; pregunta aleatoria del banco del curso y opciones en orden aleatorio; ventana de 180 s.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-09: fallo, vencimiento o desconexión permite un segundo intento con pregunta distinta mientras siga abierta; escalonar reintentos; tras 2 fallos queda incompleta.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-10: estados `pendiente`, `verificada`, `incompleta`, `ausente`, `confirmada_docente`; confirmar solo desde incompleta/ausente, con motivo.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-11: docente ve el mismo estado/formato para todos; no distinguir por etiqueta, columna o color.
- **Alcance futuro: RB-12 consentimiento/fotografía, no aplica al piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-13: permitir retirar autorización de datos en cualquier momento y eliminar/anonimizar datos del titular del piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-14: al cierre eliminar/anonimizar datos del piloto, excepto auditoría seudonimizada conservada 24 meses.
- **Alcance futuro: RB-15 peso/metadata/firma de foto, no aplica al piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-16: cada duda pertenece a curso y opcionalmente sesión; visible al curso; pasa a respondida cuando docente contesta.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-17: notificar cada duda nueva al docente y enviar resumen diario 07:00 Bogotá de dudas sin responder.
- [ ] **[INCOMPLETO / EN PROGRESO]** RB-18: verde >3 días; amarillo 1–3 días; rojo <1 día o vencida; gris “Entregada”; siempre texto además del color. La UI simulada no acredita cálculo ni datos reales.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-19: docente solo ve conteo por color, nunca nombres ni calificaciones.
- [ ] **[ERROR / REQUIERE REFACTOR]** RB-20: password ≥15, admite 64+, sin reglas de composición/caducidad, bloquea comunes y exige cambio inicial para cuentas administrativas; formularios actuales permiten 8.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-21: reportar resultados del piloto agregados y sin nombres.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-22: persistir fechas UTC y mostrarlas en `America/Bogota`; convertir horarios de curso a instantes UTC y calcular ventanas en servidor.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-23: solo administrador crea grupos/docentes/estudiantes; grupo pertenece a materia+programa+periodo+docente y se identifica por materia+periodo+número.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-24: matrícula solo con correo institucional UNIAJC; vincular cuenta existente o crear `por_activar` con correo de activación; estudiante puede tener varios grupos; capacidad predeterminada 120.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-25: aplicar ámbito de programa; archivar grupos como solo lectura y duplicar al nuevo periodo sin estudiantes ni asistencias.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-26: máximo 2 sesiones de autenticación abiertas; abrir tercera cierra la más antigua; fijar intento a sesión/huella de dispositivo y rechazar la otra sesión con E-16.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-27: banco mínimo 3 preguntas; con menos, modo básico ingreso+“Estoy presente”, avisar al docente y marcar confianza menor en reporte.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-28: detectar navegador embebido, solicitar Chrome/Safari y permitir copiar URL; si no es posible, el docente confirma asistencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-29: preguntas usadas son inmutables; editar crea versión; cada intento conserva snapshot de enunciado, opciones, respuesta correcta y versión.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-30: calcular todos los tiempos exclusivamente en servidor; cliente recibe hora, expiración UTC, segundos restantes y banderas; recalcular al volver a primer plano.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-31: interpretar horario en `America/Bogota`, convertir sesiones a UTC, no cruzar medianoche y generar sesión cancelada con origen festivo en festivos cargados.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-32: acciones críticas aceptan idempotency key; reintento devuelve el mismo resultado; unicidad + escritura condicionada impiden duplicados.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-33: preparar en Redis los dos intentos por estudiante al abrir verificación, con TTL ventana+1 min; jitter 0–5 s/backoff; escrituras simples de una fila fuera de cola.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-34: actualizar caché de enlace/clases al cambiar dato; TTL con jitter ±10 % y candado Redis corto al reconstruir caché.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-35: máximo 2 emergencias por docente/10 min; agrupar avisos 5 s; auditar cada versión e indicar reemplazadas; al exceder, ofrecer apoyo administrativo.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-36: curso admite titular/co-docente/monitor vigentes; aplicar permisos diferenciales de monitor; permitir delegación de una sesión y auditar asignaciones.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-37: máximo 5 suscripciones push; validar sesión/proveedor, limitar registro 10/h, reemplazar antigua y borrar endpoints 404/410; push genérico sin PII.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-38: muro muestra nombre+inicial; estudiante puede ocultar su nombre al grupo, pero docente y auditoría conservan identidad real.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-39: latido socket 15 s, eventos consecutivos, recuperar estado/eventos de 5 min, polling cada 20 s sin conexión y no atar sesión a IP.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-40: encadenar SHA-256 por curso con clave secreta; verificación diaria, alertar ruptura, particionar auditoría mensual y archivar >24 meses.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-41: cada login crea familia de refresh tokens; reuso de token rotado revoca familia y avisa; cambio/reset de contraseña revoca sesiones.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-42: access token solo en memoria; refresh en cookie HttpOnly/Secure/SameSite=Strict same-site; renovación requiere cabecera propia.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-43: contar intentos por email+IP; 5 fallos bloquean esa pareja 15 min; desde tercero Turnstile; no bloquear cuenta globalmente; reenviar correo cada 5 min/email y 5/h/IP con respuesta anti-enumeración uniforme.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-44: congelar parámetros vigentes en la sesión/verificación abierta; cambios posteriores solo afectan sesiones nuevas.
- **Alcance futuro: RB-45 revisión/compartición de fotografía, no aplica al piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-46: calcular el porcentaje en cada consulta como asistencias válidas/sesiones realizadas; excluir sesiones canceladas y no lectivas de ambos valores.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-47: imponer unicidad sesión+estudiante e inserción condicionada; bloquear fila para confirmaciones manuales; confirmar en lote en una sola operación con ids ordenados.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-48: validar CSV UTF-8, cabecera exacta, columnas, dominio institucional, ≤5 MB y ≤2000 filas; previsualizar errores por fila y exigir confirmación; procesar bloques de 200 en background; neutralizar fórmulas exportadas que comiencen =,+,-,@.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-49: esquemas estrictos y DTO allowlist; autorización por pertenencia al curso/objeto; limitar endpoints de verificación a 10 solicitudes/minuto/usuario e IP con 429; cabeceras seguras y CORS restringido.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-50: seleccionar preguntas y ordenar opciones con generador criptográfico de Node.js, nunca `Math.random`.
- **Alcance futuro: RB-51 carga opcional de foto con cancelación/timeout y limpieza de huérfanos; RB-52 retiro de consentimiento y eliminación de fotos en ≤24 h. No implementar en piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-53: cachear solo estáticos versionados; consultar siempre por red enlaces/sesiones/verificación/tareas; actualizar cliente según versión mínima y mostrar guías de push para iOS/Android.
- [ ] **[INCOMPLETO / EN PROGRESO]** RB-54: botones ≥48×48, contraste ≥4.5:1, etiquetas accesibles, verificación sin scroll horizontal, listas >50 paginadas/virtualizadas, búsqueda full-text y deshabilitar botones tras primer clic; CSS responsive existe, pero falta demostrar los criterios.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-55: administrador de programa puede gestionar matrículas de su programa incluso en grupos transversales sin acceso a otros programas; solo administrador institucional crea grupos transversales; auditar el conjunto de programas antes/después de cambiar ámbito.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-56: logs JSON, ruta `/salud`, monitor externo cada 5 min, Sentry y alertas por p95>2 s/errores 5xx repetidos.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-57: Redis `noeviction`, expiración para todas las claves de caché, limpieza por antigüedad/número de jobs completados, retener fallidos 3 días y alertar sobre memoria >70 %.
- [ ] **[ERROR / REQUIERE REFACTOR]** RB-58: diseñar migraciones expand/contract sin bloqueos largos ni despliegues en franjas de clase; la regla Word usa PostgreSQL (`CREATE INDEX CONCURRENTLY`), por lo que primero debe resolverse la discrepancia PostgreSQL/Prisma vs. MongoDB solicitada.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-59: backup diario cifrado fuera del proveedor principal, restauración probada antes del piloto, RPO≤24 h y RTO≤4 h.
- [ ] **[POR COMPLETAR / NO INICIADO]** RB-60: no usar ubicación ni red como factor de asistencia; basar la verificación en cuenta personal, ventana de clase y pregunta.
- [ ] **[POR COMPLETAR / NO INICIADO]** Probar transición de cada estado descrita en O1 y los casos límite O7: doble clic, desconexión, reloj desfasado, nadie responde, choque de horarios, sesión finalizada, fallo de correo/BD/socket, CSV parcialmente inválido y docente inactivo.

### 3.4 Trazabilidad de requerimientos funcionales RF-01 a RF-26

- [ ] **[INCOMPLETO / EN PROGRESO]** RF-01: registrar/iniciar sesión con roles estudiante, docente y administrador; existe autenticación genérica, no está demostrado el alta institucional ni autorización completa por rol.
- [ ] **[INCOMPLETO / EN PROGRESO]** RF-02: crear grupos por materia, programa y periodo, asignar docente y definir horario; las vistas administrativas son de prototipo, sin persistencia de dominio.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-03: publicar y consultar en un solo lugar el enlace vigente por curso y jornada.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-04: impedir cambios ordinarios del docente dentro de los 30 minutos previos a la sesión.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-05: permitir cambio de emergencia en un paso, sin aprobación, con motivo seleccionado.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-06: registrar el ingreso del estudiante a sesión con hora.
- **Alcance futuro: RF-07/RF-07b fotografía facultativa, fuera de versión 1.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-08: pregunta aleatoria de selección única, ventana de 3 minutos y un reintento por pérdida de conexión.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-09: lista docente de asistentes por sesión con estado del registro de cada estudiante.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-10: eliminar datos de registro en plazo definido tras el piloto o al retirar autorización.
- [ ] **[INCOMPLETO / EN PROGRESO]** RF-11: publicar dudas generales por clase y responder con material docente; la UI de muestra no implementa el muro básico persistente.
- **Alcance excluido: RF-12 repositorio de herramientas; se atiende mediante Moodle y no aplica al piloto.
- [ ] **[INCOMPLETO / EN PROGRESO]** RF-13: semáforo de tareas verde/amarillo/rojo y gris para entregas marcadas; existen pantallas de muestra, no reglas/datos reales.
- **Alcance excluido: RF-14 conteo docente de estudiantes por color, recorte de prioridad baja.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-15: WebSocket avisa inmediatamente a estudiantes conectados cuando cambia enlace; push web RF-15b es posterior.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-16: auditoría append-only de cada cambio con enlace anterior/nuevo, usuario, fecha, hora y motivo.
- **Alcance excluido: RF-17 avisar cada duda al docente y enviar resumen diario; marcado “No (recorte)” en la trazabilidad MVP del Word.
- **Alcance futuro: RF-18/RF-18b compresión de foto <150 KB, fuera de versión 1.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-19: confirmación docente de asistencia incompleta por falla técnica, registrando el cambio.
- [ ] **[INCOMPLETO / EN PROGRESO]** RF-20: administrar usuarios, catálogos y matrículas uno a uno/lista/CSV con ámbito institucional/programa; CRUD existente es genérico por usuario, sin dominio de matrículas/catálogos.
- [ ] **[INCOMPLETO / EN PROGRESO]** RF-21: consultar/editar perfil y cambiar/recuperar contraseña; autenticación cubre parte del acceso, no se verificó perfil completo.
- **Alcance excluido: RF-22 bandeja de notificaciones con elección de medio, recorte MVP.
- [ ] **[POR COMPLETAR / NO INICIADO]** RF-23: reporte docente de asistencia por curso y exportación CSV; el botón de demostración no produce reporte conectado.
- **Alcance excluido: RF-24 consulta UI de auditoría y ajuste de parámetros; recorte de prioridad baja.
- [ ] **[INCOMPLETO / EN PROGRESO]** RF-25: calendario unificado para estudiante/docente y resumen de grupos docente; solo hay horario de muestra, no agregado de datos reales.
- **Alcance excluido: RF-26 archivar grupos al cerrar periodo y duplicarlos al periodo nuevo sin estudiantes, recorte MVP.

### 3.5 Trazabilidad de requerimientos no funcionales RNF-01 a RNF-18

- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-01: datos personales accesibles solo con autenticación y transmitidos cifrados.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-02: cumplimiento Ley 1581 de 2012 y autorización del piloto (Anexo C10); versión 1 sin fotos.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-03: registro de asistencia consume ≤2 min de tiempo de cátedra del grupo por sesión; reportar aparte tiempo individual.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-04: evitar caídas que impidan registrar asistencia durante sesiones piloto.
- [ ] **[INCOMPLETO / EN PROGRESO]** RNF-05: navegadores actuales en computador/celular y registro en una pantalla utilizable junto a videoconferencia; CSS responsive no demuestra compatibilidad del flujo.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-06: API REST documentada y portable; no se encontró API de dominio/OpenAPI.
- [ ] **[INCOMPLETO / EN PROGRESO]** RNF-07: estado de semáforo indicado también con texto, no solo color; falta validación del flujo real/accesible.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-08: auditoría append-only con fecha/usuario para cambios de enlace y asistencia, no editable ni borrable.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-09: p95<2 s con 50 usuarios y 500 usuarios concurrentes registrando asistencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-10: disponibilidad ≥99 % durante franjas de sesiones piloto.
- [ ] **[INCOMPLETO / EN PROGRESO]** RNF-11: mismo flujo, pasos, tiempo e interfaz para todo estudiante, sin depender de cámara/autorización; aún no se ha implementado/probado el flujo.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-12: admitir grupos de hasta 120 y escalar agregando instancias; 2000 conectados es escenario informativo, no criterio de aprobación.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-13: recuperar estado <2 s tras cambio de red/retorno a primer plano sin reiniciar formulario.
- [ ] **[INCOMPLETO / EN PROGRESO]** RNF-14: Lighthouse accesibilidad≥90, WCAG 2.2 AA y targets táctiles ≥48×48 px; hay estilos de foco/reduced-motion, sin medición Lighthouse/axe.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-15: primera pantalla útil de muro con 200 dudas <1.5 s en móvil medio simulado.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-16: RPO≤24 h y RTO≤4 h, con restauración documentada/probada.
- [ ] **[INCOMPLETO / EN PROGRESO]** RNF-17: cabeceras de seguridad, CORS restringido, entrada validada y autorización por objeto; existen medidas parciales de plataforma, sin verificación integral ni endpoints de dominio.
- [ ] **[POR COMPLETAR / NO INICIADO]** RNF-18: detectar toda ruptura de cadena de hashes de auditoría en <24 h.

### 3.6 Notificaciones, integraciones y trabajos programados

- [ ] **[POR COMPLETAR / NO INICIADO]** WebSocket/Socket.IO: `enlace:cambiado`, `verificacion:abierta/cerrada`, `asistencia:actualizada`, `duda:nueva`, `notificacion:nueva`; filtrar suscripción por curso.
- [ ] **[POR COMPLETAR / NO INICIADO]** Sondeo de respaldo cada 20 s durante clase, recuperación de eventos ≤5 min y reconexión menor de 2 s.
- [ ] **[POR COMPLETAR / NO INICIADO]** Correo transaccional para activación/recuperación y dudas; reintentos en cola, no fallar la bandeja local si proveedor cae.
- [ ] **[POR COMPLETAR / NO INICIADO]** Push opt-in, mensajes genéricos y bandeja como canal principal; push es complementario y push web se difiere en RF-15b.
- [ ] **[POR COMPLETAR / NO INICIADO]** Job de resumen diario de dudas 07:00 Bogotá.
- [ ] **[POR COMPLETAR / NO INICIADO]** Job de cierre de verificación cada minuto y marcado de ausencia al final de sesión.
- [ ] **[POR COMPLETAR / NO INICIADO]** Jobs diarios para limpiar tokens vencidos, revisar periodo/activaciones, respaldar, validar hash de auditoría y archivar según retención.
- **Alcance futuro: no configurar almacenamiento S3/URLs firmadas para fotos; archivos de apoyo solo si el alcance final lo aprueba.

## 4. Checklist Maestro de la Parte Visual (Frontend, UI/UX y Flujos)

### 4.1 Estructura, navegación y rol

- [ ] **[INCOMPLETO / EN PROGRESO]** [app/vistas/espacio-plataforma.tsx](./app/vistas/espacio-plataforma.tsx) dibuja sidebar, breadcrumbs, búsqueda, roles y selector de 66 pantallas, pero son tabs de prototipo dentro de los espacios por rol; crear rutas de dominio y navegación protegida.
- [ ] **[ERROR / REQUIERE REFACTOR]** Quitar el selector de rol libre de la app de usuario final; el rol debe venir de la sesión verificada, no de `useState`.
- [ ] **[POR COMPLETAR / NO INICIADO]** Construir rutas autenticadas por rol y redirecciones reales: estudiante, docente y administrador con ámbito.
- [ ] **[INCOMPLETO / EN PROGRESO]** Hay páginas reales de acceso en [app/iniciar-sesion/page.tsx](./app/iniciar-sesion/page.tsx) y [app/crear-cuenta/page.tsx](./app/crear-cuenta/page.tsx); las otras pantallas son simuladas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Navegación móvil de secciones por rol y escritorio; verificar teclado, foco, retorno y botón atrás.
- [ ] **[POR COMPLETAR / NO INICIADO]** Añadir manifiesto PWA, service worker y estados offline/actualización solo si se mantiene la decisión PWA del Word; no se encontraron archivos de manifest/service worker.

### 4.2 Pantallas del anexo J: verificación una a una

Los nombres/rutas siguientes son la especificación del Word. El prototipo tiene códigos y etiquetas parecidos, no páginas conectadas. P-12/P-20 son recorte Moodle y P-36 es función fotográfica futura.

- [ ] **[INCOMPLETO / EN PROGRESO]** P-01 `/iniciar-sesion`: formulario real presente; falta contraseña 15+, correo institucional/política, control contra fuerza bruta, validación backend y pruebas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-02 `/recuperar`: ruta y envío real de enlace de un uso de 30 min.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-03 `/restablecer/:token`: ruta, token, expiración, validación y revocación de sesiones.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-04 `/perfil`: muestra nombre/correo de la sesión autenticada; falta conectar campos académicos permitidos, edición, preferencias y sesiones propias.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-05 `/notificaciones`: consulta la bandeja y permite marcar notificaciones propias como leídas; falta probar persistencia con PostgreSQL configurado, estados de fallo y contador.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-06 `/ayuda`: existe vista de ayuda prototipo; falta política institucional y contenido aprobado visible.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-07 `/estudiante`: dashboard de cifras y clase fija; obtener calendario/enlaces/semáforo reales.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-08 `/estudiante/clases`: clases fijas; falta búsqueda, filtros, zona horaria, enlaces y estados reales.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-09 `/estudiante/sesiones/:id/verificacion`: existe un componente en español dentro de `app/vistas/estudiante/componentes-estudiante`; es explícitamente una vista previa y no registra asistencia. Falta API, ventanas de 3 min, reintento e idempotencia.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-10 `/estudiante/asistencia`: tabla estática; conectar historial propio, paginación y estados.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-11 `/estudiante/cursos/:id/dudas`: preguntas estáticas; persistir duda, estado, filtro, privacidad de identidad y respuestas.
- **Alcance excluido, P-12 `/estudiante/cursos/:id/herramientas`: no construir repositorio; sustituir por guía/enlace a Moodle según decisión del Word.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-13 `/estudiante/cursos/:id/entregas`: tareas fijas; conectar entregas y calcular semáforo según umbrales, siempre con texto.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-14 `/docente`: muestra estado vacío explícito en `app/vistas/docente/componentes-docente`; falta consultar grupos, sesiones y pendientes reales.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-15 `/docente/cursos/:id/enlaces`: crear formulario prototipo; conectar publicación, bloqueo, emergencia e historial.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-16 `/docente/sesiones/:id/asistencia`: tabla estática; abrir/cerrar, lista en tiempo real y confirmar con motivo.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-17 `/docente/cursos/:id/preguntas`: formulario de demostración; banco real, ≥3 preguntas y versionado.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-18 `/docente/cursos/:id/reporte`: botón CSV simulado; filtros de curso/fecha, datos autorizados y exportación real.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-19 `/docente/cursos/:id/dudas`: datos fijos; responder, estado, aviso y listado conectado.
- **Alcance excluido, P-20 `/docente/cursos/:id/herramientas`: atender con Moodle/guía, no CRUD de recursos.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-21 `/docente/cursos/:id/tareas`: listas y formulario simulados; CRUD real, fecha límite, notificación y agregados sin nombres.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-22 `/admin`: tarjetas con cifras fijas; indicadores agregados reales, no números de muestra.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-23 `/admin/usuarios`: consulta directorio desde PostgreSQL; falta CRUD de dominio, filtros/rol/estado, alta, baja y carga CSV.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-24 `/admin/cursos`: consulta cursos/grupos/horarios desde PostgreSQL; falta CRUD de dominio, validación, generación de sesiones y scope.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-25 `/admin/cursos/:id/matriculas`: alta genérica y “importar” códigos de muestra; flujo correo institucional, CSV, invitación, errores por fila y capacidad.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-26 `/admin/parametros`: selectores locales; persistencia, límites permitidos y auditoría.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-27 `/admin/auditoria`: datos estáticos; fuente inmutable, filtros y solo lectura.
- [ ] **[ERROR / REQUIERE REFACTOR]** P-28 `/admin/reclamaciones`: datos de ejemplo hacen referencia a eliminación de fotografías, contrario a v1; retirar contenido fotográfico o definir canal real de reclamaciones no fotográficas.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-29 `/admin/catalogo`: tabla genérica; separar facultad/programa/materia/periodo, campos y dependencias.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-30 `/admin/grupos`: filas genéricas; crear, archivar, duplicar y gestionar docente/horario con reglas.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-31 `/admin/perfiles`: UI genérica; perfiles administrativos institucionales/programa y autorización.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-32 `/docente/grupos`: datos fijos; grupos impartidos reales.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-33 `/calendario`: calendario de muestra; calendario unificado real de cursos del usuario.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-34 `/abrir-navegador`: mensaje prototipo; detección de navegador embebido, copiar URL y alternativa de confirmación.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-35 `/instalar`: guía ilustrativa; PWA real antes de instruir instalación.
- **Alcance futuro, P-36 `/perfil/privacidad`: no solicitar autorización de fotografía en v1; mostrar aviso de privacidad aprobado y derechos de titulares donde corresponda.
- **Fuera del alcance del Word, P-37 a P-66: módulos extra de administración no están en las pantallas del anexo J del piloto; no confundir prototipo genérico con requisito ni priorizarlos.

### 4.3 Componentes, formularios y estados

- [ ] **[INCOMPLETO / EN PROGRESO]** [app/componentes-generales/tabla-de-datos.tsx](./app/componentes-generales/tabla-de-datos.tsx) ya dibuja búsqueda, orden, filtro, paginación de 4 filas y exportación CSV en cliente; falta paginación de servidor, persistencia real y prueba de exportación segura.
- [ ] **[INCOMPLETO / EN PROGRESO]** [app/componentes-generales/dialogo-interaccion.tsx](./app/componentes-generales/dialogo-interaccion.tsx) ofrece campos text/email/date/select/textarea; añadir esquema por formulario, errores por campo, labels/IDs estables, `min/max`, límites de texto y estados de envío.
- [ ] **[ERROR / REQUIERE REFACTOR]** El formulario genérico da avisos de “guardado” aunque varias acciones no persisten en un modelo de dominio; distinguir explícitamente éxito real, borrador local y acción simulada.
- [ ] **[POR COMPLETAR / NO INICIADO]** Desactivar doble submit en todos los diálogos; ahora el submit no tiene estado `pending` propio.
- [ ] **[POR COMPLETAR / NO INICIADO]** Añadir confirmación accesible antes de eliminar y transiciones que no destruyan historial; no usar `window.confirm` como confirmación final de producto.
- [ ] **[INCOMPLETO / EN PROGRESO]** Hay toast/empty state en componentes comunes; crear estados loading/error/offline con reintento para cada vista de datos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Formularios de autenticación: error genérico, 15+ chars, reglas del servidor, captcha a partir del tercer intento, bloqueo/rate limit y estados de activación/recuperación.
- [ ] **[POR COMPLETAR / NO INICIADO]** Formulario docente de enlace: plataforma permitida, HTTPS, feedback de tiempo restante, motivo emergencia y confirmación de enlace actualizado.
- [ ] **[POR COMPLETAR / NO INICIADO]** Asistencia: cuenta atrás derivada del servidor, teclado, legibilidad en celular, reintento progresivo y errores E-05/E-06/E-07/E-16/E-18.
- [ ] **[POR COMPLETAR / NO INICIADO]** Duda: máximo 1000 caracteres con contador, curso/sesión, anonimato opcional; respuesta/material y error de longitud/archivo.
- [ ] **[POR COMPLETAR / NO INICIADO]** Tarea: título, descripción, fecha/hora local convertida, marcar/desmarcar entrega y texto de estado redundante al color.
- [ ] **[POR COMPLETAR / NO INICIADO]** Administración: selector de relaciones reales, importar CSV con preview y cabeceras, resumen de filas aceptadas/rechazadas y confirmación de operación.

### 4.4 Interacciones y campos verificables de las pantallas MVP

Cada punto debe verificarse en pantalla real, conectado a datos de prueba y con teclado/touch; una tarjeta de prototipo o toast no demuestra que la acción se ejecutó.

**P-01/P-02/P-03: autenticación**
- [ ] **[POR COMPLETAR / NO INICIADO]** P-01: input correo institucional requerido, normalizado, con error de formato asociado al campo.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-01: input password enmascarado y botón mostrar/ocultar accesible; hoy la validación cliente mínima permite 8, no política ≥15.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-01: submit bloqueado durante petición; Enter y teclado móvil funcionan; evitar doble envío.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-01: error genérico de credenciales para no revelar si la cuenta existe.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-01: feedback de rate limit/captcha desde el tercer fallo y duración de bloqueo sin filtrar información de cuenta.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-02: solicitar recuperación con respuesta uniforme aunque el correo no exista y mensaje de correo enviado sin enumeración.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-03: password nueva+confirmación, regla >=15/no común, enlace usado/vencido visible, invalidar sesiones tras éxito.
- **Alcance fuera de UX del piloto: no mostrar ni pedir consentimientos/fotos en login ni verificar identidad por fotografía.

**P-07/P-08/P-09/P-10: estudiante, enlace y asistencia**
- [ ] **[POR COMPLETAR / NO INICIADO]** P-08: lista “clases de hoy” con curso, jornada, hora local, plataforma, estado de sesión y enlace vigente o texto exacto “Enlace aún no publicado”.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-08: CTA “Entrar a la clase” abre el enlace autorizado en pestaña nueva y conserva la pantalla de verificación.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09: estado inicial/ingresando/pendiente con hora del servidor; fuera de franja muestra E-05 y no registra asistencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09: mostrar pregunta y opciones, sin respuesta correcta, dentro de una pantalla móvil sin scroll horizontal.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09: cuenta regresiva usa vencimiento enviado por servidor y sobrevive a volver a primer plano.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09: bloquear controles al enviar; reintento solo uno, con pregunta diferente y no antes de vencer/fallar intento 1.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09: pantalla resultado distingue únicamente verificada/incompleta con texto común, sin elemento fotográfico ni marca de consentimiento.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09: navegador embebido ofrece botón copiar enlace y abrir Chrome/Safari; salida de contingencia informa contactar al docente.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-10: historial propio con fechas, curso, estado y paginación; impedir solicitar/ver ids de otro estudiante.

**P-15/P-16/P-17/P-18: docente, enlace y asistencia**
- [ ] **[POR COMPLETAR / NO INICIADO]** P-15: selector de sesión/curso autorizado, campo URL y selector de Teams/Zoom/Meet; comprobar URL HTTPS y host en servidor.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-15: antes de guardar mostrar hora del servidor y aviso de bloqueo de 30 min; edición ordinaria no disponible dentro de ventana.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-15: acción de emergencia pide motivo de catálogo y nuevo enlace; un solo submit confirma, audita y notifica.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-15: historial inmutable muestra anterior/nuevo, actor, fecha y motivo; enlace actual claramente identificado.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-16: CTA abrir/cerrar verificación tiene estados disabled/loading y confirmación visual de cambio de estado.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-16: tabla/lista muestra nombre permitido, ingreso/hora y estado, todos con el mismo estilo y sin insignia diferencial por método.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-16: confirmación manual solo aparece en incompleta/ausente y exige motivo requerido ≤200 caracteres.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-16: acción individual y confirmar-lote muestran selección, cantidad, resultado parcial y no duplican con doble clic.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-17: crear pregunta valida enunciado ≤300, al menos 2 opciones, opción correcta única, longitud ≤200 y curso docente.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-17: al modificar pregunta usada, UI crea versión nueva y advierte que intentos previos conservan snapshot.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-17: si banco activo <3, explicar modo básico, advertir al docente y hacer evidente menor confianza en reporte.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-18: selector de curso+rango fecha; CSV lleva cabecera aunque no existan sesiones y neutraliza fórmulas exportadas.

**P-11/P-13/P-19/P-21: muro de dudas y tareas**
- [ ] **[POR COMPLETAR / NO INICIADO]** P-11/P-19: encabezado indica curso/sesión y acceso al enlace de clase autorizado.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-11/P-19: botón “Publicar duda”, campo requerido ≤1000 con contador, asociación opcional a sesión y filtro todas/sin responder/respondidas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-11: preferencia de nombre oculto afecta vista de compañeros, no identidad que ve docente/auditoría.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-19: respuesta docente ≤2000; respuesta cambia estado a respondida y queda visible al curso.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-19: material de apoyo solo si el alcance admite archivos; validar tipo/tamaño, título ≤120, y evitar URL insegura.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-21: formulario tarea con título requerido ≤120, descripción ≤1000 opcional y fecha/hora local convertida a UTC.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-13: cada tarea presenta fecha límite, tiempo restante, color+texto y acción marcar/desmarcar entregada.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-13/P-21: estado gris corresponde a “Entregada”; no persistir color como fuente de verdad ni divulgar nombres en agregados docentes.
- **Alcance fuera del MVP: páginas P-12/P-20 no deben presentar CRUD de herramientas como funcionalidad requerida; remitir a Moodle.

**P-23/P-24/P-25/P-29/P-30: administración**
- [ ] **[POR COMPLETAR / NO INICIADO]** P-23: campos de usuario correo institucional, rol, estado y ámbito; alta/desactivación mantiene auditoría/historial.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-23: búsqueda texto/filtros rol-estado con paginación de servidor, tamaño máximo 50 y estado vacío.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-24/P-30: crear grupo seleccionando programa/materia/periodo/número/docente/jornada/plataforma; rechazar combinación duplicada.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-24/P-30: horario valida día 1–7, hora fin>inicio, zona Bogotá y cruce docente con advertencia antes de guardar.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-25: matrícula individual/lista/CSV normaliza correo y muestra preview antes de aplicar; no escribir filas hasta confirmar.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-25: CSV valida UTF-8, cabecera exacta, columnas, dominio UNIAJC, límite 5 MB/2000 filas, duplicados y capacidad 120.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-25: informe por fila separa vinculada, creada/por activar, duplicada, fuera de dominio, grupo lleno y error de validación.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-25: importación confirmada corre en bloques de 200 en background y muestra progreso/reintento/resultado final.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-29: catálogo separa facultad/programa/materia/periodo; código duplicado se rechaza; materia con grupos solo se desactiva.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-30: al archivar conservar reportes/solo lectura; duplicar docente+horario/enlaces/preguntas/tareas sin fechas, no alumnos/asistencia/dudas.
- **Alcance excluido: P-26/P-27 son interfaz de parámetros/auditoría de prioridad baja; no autorizar cambios directos de UI en el MVP sin permiso explícito.

**Elementos comunes para cada vista de datos**
- [ ] **[POR COMPLETAR / NO INICIADO]** Cada consulta muestra loading/skeleton y no presenta datos viejos como si fueran respuesta vigente.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cada fallo presenta mensaje entendible, no datos técnicos sensibles, acción de reintento y conserva formulario no enviado.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cada lista tiene estado vacío distinto de “error” y “sin resultados para filtro”.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cada escritura tiene pending/success/error; solo indicar éxito tras respuesta persistida del servidor.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cada confirmación destructiva requiere diálogo accesible con acción explícita; cancelación no muta datos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Teclado: foco visible, orden lógico, Escape/cierre de diálogos y foco devuelto al control de origen.
- [ ] **[POR COMPLETAR / NO INICIADO]** Interacciones táctiles tienen área objetivo ≥48×48; controles no se comunican solo mediante color o icono.

**Estado por pantalla con datos dinámicos (validar los tres escenarios, no como una sola prueba visual)**
- [ ] **[POR COMPLETAR / NO INICIADO]** P-07 estudiante: loader con resumen/clases aún no recibidos.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-07 estudiante: empty state cuando no tiene clases/matrículas vigentes.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-07 estudiante: error de API conserva navegación y permite reintentar sin mostrar cifras de ejemplo.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-08 clases: skeleton mientras consulta sesiones de hoy.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-08 clases: empty state distinto para día sin clase y curso sin enlace.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-08 clases: error de red ofrece reintento y no marca enlace vencido como vigente.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09 verificación: estado cargando sesión/pregunta deshabilita submit.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09 verificación: estado sin sesión/ya cerrada/inscripción inválida da salida explicada, no pantalla blanca.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-09 verificación: error recuperable conserva intento y contador del servidor; error irrecuperable indica soporte/docente.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-10 asistencia: skeleton durante lectura de historial.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-10 asistencia: empty state si aún no hay asistencias.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-10 asistencia: error no muestra lista cacheada como actualizada; permitir reintentar.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-11 muro estudiante: loader mantiene curso/filtro y previene doble publicación.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-11 muro estudiante: empty de “sin dudas” difiere de “filtro sin coincidencias”.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-11 muro estudiante: error al publicar mantiene borrador; error al listar permite retry.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-13 entregas: skeleton de tareas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-13 entregas: empty si curso no tiene tareas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-13 entregas: error al marcar/desmarcar restaura estado real y no deja badge falso.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-14 docente: loading de cursos/resumen de pendientes.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-14 docente: empty cuando no hay cursos asignados/pendientes.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-14 docente: error parcial indica qué módulo falló y permite volver a cargar.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-15 enlaces: loading de sesión/enlace/historial y evitar cambios mientras guarda.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-15 enlaces: empty de enlace aún no publicado; no confundirlo con error/permiso denegado.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-15 enlaces: error de validación conserva URL; error servidor conserva versión vigente y muestra retry seguro.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-16 asistencia: loader de lista/verificación en tiempo real.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-16 asistencia: empty si no hay matrícula; distinguir “nadie ha ingresado” de fallo de consulta.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-16 asistencia: desconexión muestra timestamp del último estado y recupera con retry/polling.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-17 preguntas: loading del banco y bloqueo de acciones duplicadas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-17 preguntas: empty con instrucción de crear preguntas; explicar banco insuficiente para abrir.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-17 preguntas: error al guardar conserva formulario y no reemplaza versión usada.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-18 reporte: loader durante consulta/generación CSV.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-18 reporte: rango sin sesiones genera estado vacío y archivo con cabeceras, conforme CU-17.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-18 reporte: error de generación identifica fallo, sin descargar archivo truncado como éxito.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-19 muro docente: loader de preguntas y respuestas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-19 muro docente: empty para curso sin dudas y filtro sin coincidencias.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-19 muro docente: error al responder/material conserva borrador y no cambia estado prematuramente.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-21 tareas: loader durante CRUD/consulta.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-21 tareas: empty para curso sin tareas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-21 tareas: error al eliminar/guardar mantiene valor real y ofrece reintento seguro.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-22 administración: loader de indicadores agregado.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-22 administración: empty con datos iniciales pendientes; no inventar conteos.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-22 administración: error de indicador no oculta falla ni muestra mock como dato real.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-23 usuarios: loading de búsqueda y mutaciones.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-23 usuarios: empty general y “sin resultados para filtros” con acciones distintas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-23 usuarios: error CSV/CRUD conserva preview, no aplica filas sin confirmación y permite corrección.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-24 cursos: loader de catálogo/horarios.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-24 cursos: empty si no hay grupos en periodo.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-24 cursos: error al crear/regenerar sesiones muestra validación por campo/choque docente.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-25 matrículas: estado de importación en proceso/progreso.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-25 matrículas: empty de grupo sin estudiantes distinto de carga aún no iniciada.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-25 matrículas: error de archivo/filas presenta informe descargable y no ejecuta parcialmente antes de aprobar.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-29 catálogo: loader de datos asociados.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-29 catálogo: empty de catálogo sin registros con CTA permitido por ámbito.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-29 catálogo: error duplicado/dependencia identifica el registro y propone desactivar si aplica.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-30 grupos: loading de grupos/periodo/horarios.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-30 grupos: empty de periodo sin grupos.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-30 grupos: error al archivar/duplicar no deja filas parcialmente duplicadas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-32 docente grupos: loading mientras recupera asignaciones vigentes.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-32 docente grupos: empty si no tiene cursos; ofrecer soporte si asignación faltante.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-32 docente grupos: error de permisos no muestra cursos de otros docentes.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-33 calendario: skeleton al cargar rango de fechas.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-33 calendario: empty si no hay sesiones para periodo/rango seleccionado.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-33 calendario: error conserva fecha/rango elegido y permite recargar.

### 4.5 Diseño visual y accesibilidad

- [ ] **[INCOMPLETO / EN PROGRESO]** [app/globals.css](./app/globals.css) usa azul, grises, badges y responsive; revisar fidelidad a Anexo F/J con capturas y aprobación de referencia.
- [ ] **[ERROR / REQUIERE REFACTOR]** Cambiar Arial a Inter (o justificar sustitución) y tamaño base 16 px conforme al diseño Word; el CSS actual declara Arial y `body` 14 px.
- [ ] **[INCOMPLETO / EN PROGRESO]** El CSS incluye media queries ≤1100/820/600/520; validar desde 360 px y breakpoints objetivo 768/1280, landscape y zoom 200 %.
- [ ] **[POR COMPLETAR / NO INICIADO]** En móvil, navegación inferior por rol; en escritorio, lateral; evitar depender del listado de pantallas de prototipo.
- [ ] **[INCOMPLETO / EN PROGRESO]** Foco visible y algunos labels/ARIA existen; ejecutar contraste 4.5:1, WCAG 2.2 AA, teclado, lector de pantalla, axe/Lighthouse y targets táctiles.
- [ ] **[POR COMPLETAR / NO INICIADO]** Mostrar fecha/hora es-CO y `America/Bogota`; eliminar fechas hardcodeadas y asegurar que la vista no dependa de colores sin texto.
- [ ] **[POR COMPLETAR / NO INICIADO]** Verificar diagrama de una pantalla en verificación móvil y junto a videollamada; ausencia de scroll horizontal.
- [ ] **[INCOMPLETO / EN PROGRESO]** `prefers-reduced-motion` existe en CSS; comprobar animaciones/toasts y contraste en preferencias de movimiento.

### 4.6 Hallazgos adicionales del prototipo y límites de lo persistido

- [ ] **[INCOMPLETO / EN PROGRESO]** `vistasCatalogadas` en [app/vistas/catalogo-vistas.ts](./app/vistas/catalogo-vistas.ts) cataloga 66 pantallas, pero los campos `ruta` son referencias del prototipo; no crean rutas Next ni implementan guardias de navegación.
- [ ] **[ERROR / REQUIERE REFACTOR]** El selector local de rol altera las vistas sin cambiar el rol de la sesión autenticada. El rol elegido en cliente no puede usarse como autorización ni como identidad.
- [ ] **[INCOMPLETO / EN PROGRESO]** `AuthScreen` para P-01/P-02/P-03 dice explícitamente que es demostración; acciones “Probar ingreso”, “Enviar enlace” y “Guardar contraseña” solo llaman `action(...)` y no autentican/recuperan/cambian credenciales.
- [ ] **[INCOMPLETO / EN PROGRESO]** En la misma `AuthScreen`, perfiles ficticios de `demo-personas` permiten recorrer dashboards, no verifican identidad ni deben aparecer en entorno productivo.
- [ ] **[ERROR / REQUIERE REFACTOR]** Clases, asistencia, dudas, tareas, calendario, notificaciones, métricas y textos mostrados por `PrototypeScreen`/sus subcomponentes son arreglos estáticos y acciones `setNotice`; no prueban conectividad con los futuros servicios académicos.
- [ ] **[INCOMPLETO / EN PROGRESO]** `AdminWorkspaceProvider` recupera y guarda módulos mediante SWR y `/api/admin-data`; la persistencia real es una tabla genérica JSONB por usuario, no CRUD de usuarios/cursos/matrículas/auditoría ni integridad de dominio.
- [ ] **[ERROR / REQUIERE REFACTOR]** `AdminWorkspaceScreen` muestra mensajes “Datos privados guardados en Neon” y “registro guardado en tu cuenta”, aunque agrega/modifica/elimina matrices de texto privadas del usuario autenticado; no presentar esto como persistencia institucional o cumplimiento de roles académicos.
- [ ] **[INCOMPLETO / EN PROGRESO]** La tabla administrativa tiene búsqueda, filtro, orden, paginación local, edición/borrado y exportación CSV; validar por separado importación real, aislamiento entre usuarios, límites, fórmulas y datos provenientes de API de dominio.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-25 “Importar matrículas” solo acepta códigos pegados y da éxito de demostración; implementar flujo Word de email/lista/CSV, vista previa, validación por fila, confirmación, alta de cuenta/activación y errores descargables.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-28 “Reclamaciones” actualiza un diálogo de demostración; no existe radicación, plazo legal, adjunto de respuesta ni registro de atención.
- [ ] **[ERROR / REQUIERE REFACTOR]** P-26 muestra opciones de parámetros estáticas en estado React; Guardar e Historial solo notifican éxito de demostración, y las opciones de retención 6/12/24 meses no prueban los valores definidos en el Word.
- [ ] **[POR COMPLETAR / NO INICIADO]** P-27 auditoría se alimenta con filas ficticias y operaciones genéricas editables/borrables en la tabla de módulos; implementar registro de solo adición, consulta autorizada y verificación de hash.
- [ ] **[INCOMPLETO / EN PROGRESO]** P-23 a P-31 contienen datos semilla de muestra; agregar bandera/fixtures exclusivos de desarrollo y prohibir que aparezcan como cuentas, cursos o auditoría reales.
- **Alcance:** P-37 a P-66 son 30 pantallas administrativas adicionales en [app/vistas/administrador/componentes-administrador/modulos-administrativos-adicionales.ts](./app/vistas/administrador/componentes-administrador/modulos-administrativos-adicionales.ts). Se retiraron las filas de muestra; siguen fuera del MVP del Word y sus formularios genéricos no representan procesos institucionales implementados. En particular becas, bienestar, prácticas, reconocimientos y equipos requieren definición antes de activar su uso.
- **Fuera del MVP, no deuda de implementación:** foto/consentimiento, integraciones API con Teams/Zoom/Meet, SSO, sincronización académica, app nativa, analítica institucional, calificación/entregas de archivos y ampliaciones Q2. Mantenerlas fuera de navegación/registro de datos reales hasta decisión formal.

## 5. Checklist de Calidad, Seguridad, Pruebas y Despliegue

### Errores, seguridad y privacidad

- [ ] **[INCOMPLETO / EN PROGRESO]** Errores y fallos de carga deben mostrarse con acción de reintento; el API admin muestra error de persistencia, pero no hay cobertura del resto de pantallas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Protección NoSQL: si Mongo se aprueba, aceptar solo campos permitidos, evitar operadores arbitrarios (`$`), validar tipos, regex/consultas y ObjectId; no tomar filtros de query directamente.
- [ ] **[POR COMPLETAR / NO INICIADO]** Enforce RBAC por endpoint y objeto, anti-IDOR, scope de programa, CSRF/origin y rate limiting; no considerar el rol del cliente seguro.
- [ ] **[INCOMPLETO / EN PROGRESO]** [next.config.mjs](./next.config.mjs) define `nosniff`, HSTS, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN` y `Permissions-Policy`; falta verificar CSP, `frame-ancestors 'none'`, CORS y cookies SameSite Strict.
- [ ] **[POR COMPLETAR / NO INICIADO]** Secretos solo en configuración del proveedor, nunca logs/repositorio; mantener `.env.example` sin credenciales reales y documentar variables, rotación y separación local/test/producción.
- [ ] **[ERROR / REQUIERE REFACTOR]** Verificar si el registro público de Better Auth concuerda con “cuentas creadas por administración” y dominio institucional del Word; hoy se presenta alta libre y no se ve enforcement de dominio.
- [ ] **[POR COMPLETAR / NO INICIADO]** Implementar eliminación/anonimización al cierre del piloto, minimización de datos, exportación del titular, retención de IP por 90 días, auditoría seudonimizada y plazos/canal aprobados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Publicar aviso de privacidad aprobado, consentimiento del piloto y procedimiento de incidentes antes de tratar datos reales.
- [ ] **[POR COMPLETAR / NO INICIADO]** Logs estructurados sin contraseñas, tokens ni texto de dudas; Sentry/monitor con redacción y `/salud`.
- [ ] **[POR COMPLETAR / NO INICIADO]** Revisar dependencias y vulnerabilidades, establecer actualización mensual, seguridad de despliegue y restauración probada.

#### Anexo M: controles de seguridad y privacidad verificados requisito por requisito

**M1: amenazas**
- [ ] **[ERROR / REQUIERE REFACTOR]** Credenciales adivinadas/robadas: política 15+, rechazo de comunes, Argon2id y limitación por usuario/IP; la UI usa `minLength={8}` y alta pública y no se encontró política server-side equivalente.
- [ ] **[INCOMPLETO / EN PROGRESO]** Robo/reutilización de sesión: Better Auth guarda sesión en PostgreSQL con duración de 7 días; no se encontró access JWT de 15 min, refresh rotado/hash, revocación por familia ni lista de sesiones en UI.
- [ ] **[ERROR / REQUIERE REFACTOR]** Escalada de privilegios: selector de rol en frontend no es control; `/api/admin-data` filtra por userId propio, pero no hay permisos de dominio/curso porque faltan endpoints.
- [ ] **[INCOMPLETO / EN PROGRESO]** Inyección SQL: consultas observadas usan Drizzle query-builder, no interpolación SQL en los fragmentos revisados; falta escaneo del repositorio completo y pruebas de entradas hostiles.
- [ ] **[INCOMPLETO / EN PROGRESO]** XSS: React escapa texto renderizado por defecto; no se encontró limpieza de dudas/respuestas porque esos flujos no existen; CSP no está configurada en `next.config.mjs`.
- [ ] **[INCOMPLETO / EN PROGRESO]** CSRF: `PUT /api/admin-data` compara Origin/Host, pero no se verificó protección de cada acción, tokens CSRF, same-site en producción ni comportamiento detrás de proxy.
- [ ] **[POR COMPLETAR / NO INICIADO]** Enlace malicioso: validar allowlist HTTPS Teams/Zoom/Meet en servidor y prevenir `javascript:`, redirecciones engañosas y dominios visualmente parecidos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Manipulación de auditoría: la tabla actual `adminModuleData` es mutable por upsert; no existe registro append-only ni privilegios/triggers/hash.
- [ ] **[POR COMPLETAR / NO INICIADO]** Abuso de API/verificación: límites por user+IP y segundo intento no están implementados en rutas de negocio; agregar claves/rate-limits y comprobar E-18/429.
- [ ] **[POR COMPLETAR / NO INICIADO]** Suplantación por compartir credenciales: mostrar limitación y aviso personal según RB-26; no afirmar que pregunta breve prueba identidad física.
- [ ] **[POR COMPLETAR / NO INICIADO]** Fuga por logs: configurar redacción de password, cookies/tokens, email, IP y texto de dudas; en el repo no se encontró logger estructurado.
- [ ] **[POR COMPLETAR / NO INICIADO]** Dependencias vulnerables: ejecutar revisión de vulnerabilidades en CI y actualizar en sprint/mensual; no hay workflow ni reporte de revisión localizado.
- [ ] **[INCOMPLETO / EN PROGRESO]** Configuración segura: `next.config.mjs` incluye HSTS/nosniff/referrer/permissions, pero falta CSP, `frame-ancestors`, `X-Frame-Options DENY` y política de cookies productiva estricta.
- [ ] **[POR COMPLETAR / NO INICIADO]** Caída del servicio: monitor externo cada 5 min, reinicio de contenedor y fallback de llamado verbal; no se encontraron monitor/containers ni runbook.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pérdida de datos: copia cifrada externa y restauración documentada antes del piloto; no se localizaron backups/infraestructura.
- **Alcance futuro M1:** fotografías privadas/URLs firmadas/limpieza de metadatos no se implementan ni prueban en la versión 1.

**M2: autenticación y sesiones**
- [ ] **[ERROR / REQUIERE REFACTOR]** Restringir creación de cuentas a administración o acordar flujo; hoy `crear-cuenta` llama signup público y no se encontró allowlist del dominio institucional.
- [ ] **[POR COMPLETAR / NO INICIADO]** Forzar cambio de contraseña en primer login para cuenta creada por admin.
- [ ] **[POR COMPLETAR / NO INICIADO]** Implementar recuperación de un solo uso, token almacenado como hash, vencimiento 30 min y errores anti-enumeración.
- [ ] **[INCOMPLETO / EN PROGRESO]** Revocar sesión actual al salir; la UI de auth no presenta botón de cerrar sesión ni se verificó revoke.
- [ ] **[POR COMPLETAR / NO INICIADO]** Revocar todas las sesiones ante cambio/restablecimiento de contraseña.
- [ ] **[POR COMPLETAR / NO INICIADO]** Detectar reuso de refresh rotado y revocar familia completa.
- [ ] **[ERROR / REQUIERE REFACTOR]** Configurar access token solo memoria y refresh HttpOnly/Secure/SameSite Strict; Better Auth tiene sesión SQL de 7 días, y el código solo modifica SameSite=None en desarrollo.
- [ ] **[POR COMPLETAR / NO INICIADO]** Configurar `Cache-Control: no-store` para todas las pantallas/respuestas con datos personales, no solo GET/PUT de datos admin.
- [ ] **[POR COMPLETAR / NO INICIADO]** Definir fallback Microsoft 365 OIDC solo si DTIC aprueba; decisión no puede tratarse como ya implementada.

**M3/M4: inventario y derechos de titulares**
- [ ] **[POR COMPLETAR / NO INICIADO]** Inventariar correo/nombres/apellidos: finalidad de cuenta/avisos, accesos por rol y supresión/anonimización hasta 30 días tras piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** Inventariar código estudiantil/programa/semestre/jornada y limitar lectura al titular, docente del curso y administrador autorizado.
- [ ] **[POR COMPLETAR / NO INICIADO]** Inventariar hora/estado de asistencia y respuestas de verificación; reportes agregados y sin nombres.
- [ ] **[POR COMPLETAR / NO INICIADO]** Inventariar dudas/respuestas, accesibles solo al curso, con regla de autor oculto y retención definida.
- [ ] **[POR COMPLETAR / NO INICIADO]** Retener IP/dispositivo solo para seguridad/auditoría, acceso administrativo, borrado IP a 90 días.
- **Alcance futuro:** teléfono opcional e imagen no deben recogerse en MVP; documento propone retirar teléfono por minimización y reserva fotografía.
- [ ] **[POR COMPLETAR / NO INICIADO]** Mostrar aviso C10 antes de registro, junto con finalidad, datos tratados, responsable, derechos y canales.
- [ ] **[POR COMPLETAR / NO INICIADO]** Publicar política y contacto de datos en Ayuda; obtener validación jurídica UNIAJC sobre roles responsable/encargado y política institucional.
- [ ] **[POR COMPLETAR / NO INICIADO]** Atender solicitudes de conocer/actualizar/rectificar/suprimir/retirar; conservar constancia de solicitud y respuesta.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cumplir y registrar plazos de consulta 10 días hábiles y reclamo 15 días hábiles.
- [ ] **[POR COMPLETAR / NO INICIADO]** Informar derecho de queja ante SIC en el aviso de privacidad.
- [ ] **[POR COMPLETAR / NO INICIADO]** Seudonimizar actor de auditoría al borrar/anomimizar cuenta y borrar IP a 90 días sin romper la cadena hash.
- [ ] **[POR COMPLETAR / NO INICIADO]** Confirmar con UNIAJC si requiere su política, responsable designado o registro de bases de datos; gate previo a datos reales.

**M5/M6/M7/M8: continuidad e incidentes**
- [ ] **[POR COMPLETAR / NO INICIADO]** Backup DB diario, cifrado, externo e independiente, retención 7 días y protección de secretos; aclarar alcance de respaldo aparte para otros documentos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cumplir RPO≤24 h y RTO≤4 h; evaluar PITR si el proveedor lo ofrece.
- [ ] **[POR COMPLETAR / NO INICIADO]** Restauración en entorno test antes y después del piloto; guardar duración, evidencia y validación de registros.
- [ ] **[POR COMPLETAR / NO INICIADO]** Auditoría hash verificada diariamente, particiones mensuales y archivo frío después de 24 meses.
- [ ] **[POR COMPLETAR / NO INICIADO]** Logs estructurados sin datos sensibles, retención de 90 días y control de acceso.
- [ ] **[POR COMPLETAR / NO INICIADO]** Monitor de disponibilidad cada 5 min durante horarios de sesión con aviso a autores cuando falla.
- [ ] **[POR COMPLETAR / NO INICIADO]** Repositorio privado, ramas protegidas, revisión cruzada y secreto fuera del repo.
- [ ] **[POR COMPLETAR / NO INICIADO]** Incidente paso 1: definir alertas/fuentes de detección (monitor, usuario, revisión de logs) y responsable de guardia.
- [ ] **[POR COMPLETAR / NO INICIADO]** Incidente paso 2: revocar tokens, desactivar cuenta/ruta comprometida y declarar mantenimiento si aplica.
- [ ] **[POR COMPLETAR / NO INICIADO]** Incidente paso 3: identificar datos afectados, sujetos y ventana temporal usando auditoría.
- [ ] **[POR COMPLETAR / NO INICIADO]** Incidente paso 4: avisar docente asesor y UNIAJC en 24 h; acordar plazos legales para titulares/SIC con la institución.
- [ ] **[POR COMPLETAR / NO INICIADO]** Incidente paso 5: corregir causa, ejecutar pruebas y desplegar con aprobación.
- [ ] **[POR COMPLETAR / NO INICIADO]** Incidente paso 6: registrar cierre/lecciones y actualizar plan de respuesta.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: hash de contraseña, política login y bloqueo probados mediante CP-01.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: RBAC por rol/curso y reporte sin login probados mediante CP-02/CP-10.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: dominios permitidos y rechazo de hosts ajenos probados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: eliminación/anonimización y retiro de un participante probados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: auditoría no permite UPDATE/DELETE y CP-15 lo prueba.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: HTTPS y cabeceras medidas, no solo declaradas en config.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: npm audit/revisión de dependencias sin vulnerabilidades altas abiertas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: backup/restauración probados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Gate M7: aviso C10 aprobado y publicado antes de recoger datos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Push contiene solo texto genérico; detalles consultados por API autenticada.
- [ ] **[POR COMPLETAR / NO INICIADO]** Muro no expone código estudiantil y anonimato opcional no oculta identidad al docente/auditoría.
- [ ] **[POR COMPLETAR / NO INICIADO]** Ejecutar detección de reuso de token y revocación de sesiones tras cambiar password.

### Pruebas que exige el Word

- [ ] **[POR COMPLETAR / NO INICIADO]** Pruebas unitarias RB-01 a RB-60 y estados; cobertura ≥70 % de servicios (criterio Anexo N).
- [ ] **[POR COMPLETAR / NO INICIADO]** Integración de cada ruta del Anexo L con DB, roles, errores y datos aislados; no existe script `test` en `package.json` ni archivos de pruebas localizados.
- [ ] **[POR COMPLETAR / NO INICIADO]** E2E Playwright CU-06 a CU-15 y flujos completos por rol en Chrome/móvil; 0 fallos bloqueantes.
- [ ] **[POR COMPLETAR / NO INICIADO]** Casos G1: ≥90 % aprobados; pruebas de carga k6 para 50 y 500 usuarios, p95 <2 s y <1 % errores 5xx.
- [ ] **[POR COMPLETAR / NO INICIADO]** Rendimiento/availability: disponibilidad ≥99 % en franjas, monitor cada 5 min; guardar evidencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** Seguridad: casos CP-23–CP-27, autorización ajena rechazada, tokens, CSV, límites; sin vulnerabilidades altas abiertas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Usabilidad SUS ≥70; piloto voluntario y aprobación ética/institucional antes de producción/datos reales.
- [ ] **[POR COMPLETAR / NO INICIADO]** Accesibilidad: WCAG 2.2 AA y Lighthouse ≥90, contraste/teclado/labels.
- [ ] **[POR COMPLETAR / NO INICIADO]** Compatibilidad: dos últimas versiones de Chrome/Edge/Firefox/Safari, Android 10+, iOS 15+, ancho 360 px.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pruebas reconexión/cambio de red/suspensión de móvil, recuperación <2 s, no perder formulario ni duplicar escuchas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Restauración de respaldo ≤4 h, pérdida ≤24 h.

#### Anexo G1: casos de prueba de aceptación CP-01 a CP-32

Para cada prueba registrar precondiciones, datos sintéticos, pasos, resultado esperado/obtenido, prioridad, estado, defecto (si aplica) y evidencia. Entrada: MVP desplegado en test; salida: ≥90 % aprobadas y cero defectos críticos abiertos. Repetir casos afectados y flujos críticos tras cada corrección.

- [ ] **[POR COMPLETAR / NO INICIADO]** CP-01: credenciales válidas aceptadas e inválidas rechazadas genéricamente.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-02: estudiante intenta función docente; acceso denegado en API, no solo oculto en UI.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-03: docente publica enlace y estudiantes del mismo curso reciben versión vigente.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-04: edición normal dentro de 30 min es rechazada con aviso.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-05: emergencia en un paso aplica URL, motivo, actor/fecha, auditoría y aviso conectado.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-06: ingreso guarda hora del servidor.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-07: ingreso+pregunta se completan sin pasos extra y no piden cámara, imagen ni otros datos.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-08: respuesta correcta dentro de ventana marca asistencia verificada.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-09: respuesta fuera del límite marca incompleta tras reintento permitido.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-10: consulta reporte sin autenticar es rechazada.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-11: publicar duda y responder con material la deja visible al curso y respondida.
- **Alcance excluido:** CP-12 herramienta en repositorio, recorte Moodle; no implementar/testear como requisito de piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-13: tareas con fechas distintas muestran semáforo conforme a umbrales.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-14: resumen docente muestra conteos por color sin nombres/calificaciones.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-15: editar/borrar auditoría de enlace falla y documento permanece idéntico.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-16: revisión de UI/API confirma que v1 no solicita, recibe ni persiste imágenes.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-17: dos estudiantes con mismo estado aparecen indistinguibles en la lista docente.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-18: docente confirma asistencia incompleta; registro incluye actor y hora.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-19: duda nueva notifica docente y queda incluida en resumen diario según alcance final aprobado.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-20: admin crea grupo/asigna docente/matricula lista; cuentas existentes se vinculan y nuevas reciben activación.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-21: correo fuera de dominio/duplicado o scope ajeno se rechaza por fila sin mutar grupo ajeno.
- **Alcance MVP:** CP-22 duplicación de grupos es recorte de prioridad 3 en N11; dejar identificado como pendiente futuro y no bloquear MVP salvo cambio aprobado.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-23: misma cuenta en dos dispositivos: solo sesión iniciadora verifica; la otra recibe E-16 y bloquea controles.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-24: reuso de refresh rotado revoca familia; cambio de password revoca todas las sesiones.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-25: sesión estudiante consulta curso ajeno y envía `rol/activo` no permitidos; responder 403/404 y no modificar datos.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-26: CSV exportado neutraliza `=,+,-,@`; archivo sin cabecera o con filas vacías se rechaza sin mutación.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-27: 30 respuestas/min y 5 reenvíos de activación reciben límites 429/1 cada 5 min, conforme RB-43/RB-49.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-28: tercer cambio emergencia en 10 min rechazado/avisos agrupados; co-docente vigente sí puede y docente ajeno no.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-29: editar pregunta usada crea versión; intento anterior retiene snapshot y ventana abierta no cambia al cambiar parámetros.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-30: navegador embebido en Android/iOS ofrece navegador del sistema; docente puede confirmar sin perder intento.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-31: perder conexión 10 s durante cambio de enlace y segundo plano 2 min; reconexión restaura estado y tiempo servidor.
- [ ] **[POR COMPLETAR / NO INICIADO]** CP-32: sesión cancelada excluida del porcentaje; doble ingreso devuelve mismo resultado sin crear duplicado.

#### Indicadores del piloto O6/O3 a calcular individualmente

- [ ] **[POR COMPLETAR / NO INICIADO]** Medir tiempo de cátedra por sesión = verificación cerrada − abierta; contrastar contra línea base cronometrada y meta ≤2 min.
- [ ] **[POR COMPLETAR / NO INICIADO]** Medir mediana de tiempo individual = verificada en − primer intento abierto.
- [ ] **[POR COMPLETAR / NO INICIADO]** Calcular verificadas+confirmadas sobre estudiantes matriculados y publicar resultado agregado sin nombres.
- [ ] **[POR COMPLETAR / NO INICIADO]** Medir proporción de emergencias sobre cambios totales de enlace.
- [ ] **[POR COMPLETAR / NO INICIADO]** Medir dudas respondidas dentro de 24 horas hábiles / dudas publicadas; objetivo O3 ≥80 %.
- [ ] **[POR COMPLETAR / NO INICIADO]** Capturar p95/error 5xx desde k6/logs y reportar para 50/500 concurrentes por separado.
- [ ] **[POR COMPLETAR / NO INICIADO]** Calcular disponibilidad como health checks exitosos/totales del monitor por franjas de sesión.
- [ ] **[POR COMPLETAR / NO INICIADO]** Reportar SUS promedio y dispersión sin datos identificables; umbral ≥70/100.

### Casos de rechazo, mensajes y escenarios límite uno a uno

**Catálogo O5 de mensajes para revisar en UI y API**
- [ ] **[POR COMPLETAR / NO INICIADO]** E-01: credenciales inválidas muestran texto genérico “Correo o contraseña incorrectos.” sin enumerar cuentas.
- [ ] **[ERROR / REQUIERE REFACTOR]** E-02: el documento indica “Tu cuenta está bloqueada...” por 15 min, pero RB-43 reemplaza el bloqueo global por límite email+IP; armonizar mensaje y regla para no contradecirse ni filtrar estado de cuenta.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-03: edición de enlace en ventana bloqueada informa los 30 min y ofrece cambio de emergencia, no un botón de edición normal.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-04: enlace no permitido muestra requisito HTTPS Teams/Zoom/Meet; mantener valor escrito sin ejecutarlo.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-05: ingreso fuera de franja informa que la clase no está disponible/ya terminó y no registra asistencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-06: expiración del primer intento avisa nuevo intento y conserva estado de sesión; el segundo no se duplica.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-07: sin intentos deja asistencia incompleta e indica que el docente puede confirmar.
- **Alcance futuro: E-08 archivo fotográfico grande; no mostrar ni ejecutar en v1.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-09: confirmación manual sin motivo señala el campo y no escribe el cambio.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-10: correo de dominio incorrecto indica usar dominio institucional sin registrar/importar la fila.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-11: matrícula repetida informa duplicado y deja las demás filas válidas procesables tras confirmar.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-12: grupo lleno informa capacidad y no supera el límite bajo concurrencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-13: acceso fuera del ámbito niega operación y no revela existencia ni datos del recurso ajeno.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-14: password corta/común marca política sin filtrar si password candidata está en lista pública.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-15: error de servidor muestra acción de reintento y correlation id seguro, nunca stack trace/consulta.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-16: otra sesión/dispositivo muestra aviso, revoca/deshabilita acción duplicada y registra el intento.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-17: navegador embebido ofrece abrir Chrome/Safari y alternativa al docente; mantener flujo no discriminatorio.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-18: exceso de peticiones devuelve HTTP 429 con espera y estado accesible; no reintentar en bucle.
- [ ] **[POR COMPLETAR / NO INICIADO]** E-19: tercer cambio emergencia dentro de ventana devuelve límite 2/10 min y opción de apoyo administrativo.

**Casos O7 de recuperación/regresión**
- [ ] **[POR COMPLETAR / NO INICIADO]** Doble clic “Entrar a la clase”: conservar primer `ingreso_en`; sin segunda fila ni cambio de hora.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pérdida de red durante pregunta: intento sigue con vencimiento servidor; regreso antes de expiry permite responder, después habilita solo intento 2.
- [ ] **[POR COMPLETAR / NO INICIADO]** Reloj cliente adelantado/atrasado: usar hora API; no aceptar respuesta con reloj local.
- [ ] **[POR COMPLETAR / NO INICIADO]** Docente abre verificación sin respuestas: lista permanece pendiente; cierre manual o automático aplica transiciones definidas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Estudiante matriculado en dos grupos simultáneos: mostrar ambas clases y advertencia de cruce, no sobrescribir calendario.
- [ ] **[POR COMPLETAR / NO INICIADO]** Docente intenta editar enlace en sesión finalizada/cancelada: rechazar y conservar historial.
- **Alcance futuro: retirada de consentimiento fotográfico durante verificación, sin efecto en asistencia, no ejecutar en v1.
- **Alcance futuro: caída de almacenamiento de fotografías, continuar sin foto, no ejecutar en v1.
- [ ] **[POR COMPLETAR / NO INICIADO]** Falla email: encolar/reintentar aviso; bandeja interna y operación principal siguen funcionando.
- [ ] **[POR COMPLETAR / NO INICIADO]** Reinicio de servidor durante verificación: recuperar intento y vencimiento persistidos sin reiniciar ventana.
- [ ] **[POR COMPLETAR / NO INICIADO]** CSV con filas inválidas: preview, errores por fila y confirmación; cabecera faltante rechaza archivo completo sin escrituras.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pico simultáneo de reintentos: intento 2 ya preparado y jitter 0–5 s; comprobar límites de colas/Redis.
- [ ] **[POR COMPLETAR / NO INICIADO]** Estudiante con sesión abierta en otro dispositivo: solo sesión ligada completa verificación; otra recibe E-16 y deja controles desactivados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Navegador interno WhatsApp/Teams: ofrecer abrir/copy-link; docente conserva confirmación manual como contingencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** Tercer cambio emergencia en 10 min: rechazar E-19, auditar solo cambios aceptados y agrupar aviso correcto.
- [ ] **[POR COMPLETAR / NO INICIADO]** Titular docente inactivo: bloquear cierre/desactivación mientras grupos activos no tengan reasignación válida.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cambio de red/suspensión: recuperar snapshot y eventos perdidos, polling temporal sin listeners duplicados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Edición de pregunta ya usada: crear versión nueva; conservar snapshot original en intentos previos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cancelación de sesión: excluirla del numerador y denominador de porcentaje de asistencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cambio de horario con datos existentes: modificar solo sesiones futuras sin datos; no cambiar pasadas ni asistencias.
- [ ] **[POR COMPLETAR / NO INICIADO]** Pruebas API de cada rechazo: verificar status, cuerpo `{codigo,mensaje,detalles?}`, ausencia de filtración sensible y no mutación en datastore.

### Casos de uso I4: aceptación individual CU-01 a CU-29

- [ ] **[INCOMPLETO / EN PROGRESO]** CU-01 iniciar sesión: acceso válido aterriza en inicio del rol correcto; inválido da mensaje genérico; cinco fallos aplican límite temporal acordado con RB-43.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-02 recuperar contraseña: correo envía enlace único de 30 min; vencido/usado ofrece solicitar otro; respuesta no revela cuenta.
- [ ] **[INCOMPLETO / EN PROGRESO]** CU-03 perfil: editar solo campos propios; contraseña actual incorrecta rechaza cambio; preferencias se guardan realmente.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-04 administración de usuarios: crear manual/CSV, asignar rol/ámbito, activar/desactivar y devolver errores CSV por fila.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-05 editar grupo/horario: persistir cambio, regenerar solo sesiones futuras vacías y mostrar choque docente antes de confirmar.
- [ ] **[INCOMPLETO / EN PROGRESO]** CU-06 consultar enlace: curso autorizado muestra enlace vigente y hora; sin enlace muestra estado vacío “Enlace aún no publicado”.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-07 publicar/editar enlace: rol docente y pertenencia verificados; validar plataforma/dominio y dejar versión anterior recuperable en historial.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-08 emergencia: un paso con motivo y enlace válido; aplicar inmediatamente, avisar estudiantes y auditar; inválido no cambia enlace.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-09 ingreso: guardar primera hora y abrir videoconferencia; fuera de horario permite entrar si corresponde pero no registra asistencia.
- **Alcance futuro: CU-10 decidir fotografía y CU-11 retirar autorización de fotografía; no implementar durante piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-12 verificar presencia: aviso, respuesta aleatoria, constancia; expiración/error permite solo un reintento; luego estado incompleta.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-13 abrir/cerrar verificación: docente inicia/cierra; lista en tiempo real; cierre automático según vencimiento; pendientes transicionan correctamente.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-14 banco de preguntas: CRUD y versionado; validación una correcta y banco mínimo; sin banco suficiente bloquear o activar modo según RB-27 vigente.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-15 confirmar asistencia: solo incompleta/ausente, motivo obligatorio y auditoría con actor/fecha.
- **Alcance futuro: CU-16 revisión/compartición fotográfica, fuera de versión 1.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-17 reporte CSV: curso+rango, datos autorizados y archivo con cabeceras aun sin sesiones.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-18 publicar duda: contenido válido, curso del usuario, sesión opcional; error en vacío/longitud sin insertar.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-19 responder duda: solo docente autorizado, material seguro dentro de límites, estado respondida y notificación.
- **Alcance excluido: CU-20 herramientas recomendadas; se atiende mediante configuración de Moodle, sin CRUD en MVP.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-21 tareas: crear/editar/eliminar con reglas de fecha; fecha pasada pide confirmación; conservar/cancelar claramente.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-22 semáforo: mostrar color+texto, marcar/desmarcar entrega y recalcular desde fecha límite.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-23 resumen docente semáforo: conteos por color sin nombres/calificaciones; vacío explícito si no hay tareas.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-24 notificaciones: bandeja, leído/no leído y preferencia; sin permiso push continúa por correo/medio predeterminado.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-25 auditoría/parámetros: consulta de solo lectura y cambios solo permitidos/rango válido con evento auditable.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-26 catálogo: CRUD por entidad y ámbito; códigos duplicados rechazados; materia referenciada solo se desactiva.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-27 crear grupo: validar programa/materia/periodo/número, horario, plataforma y docente; denegar fuera de ámbito; advertir choques.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-28 matrícula por correo/lista/CSV: validar dominio/repetidos/cupo; crear cuenta pendiente y activar por correo; informar filas rechazadas.
- [ ] **[POR COMPLETAR / NO INICIADO]** CU-29 archivar/duplicar: preservar grupo/reportes, copiar campos autorizados a nuevo periodo y no copiar matrícula/asistencia; exigir reemplazar docente inactivo.

### Infraestructura / entrega

- [ ] **[POR COMPLETAR / NO INICIADO]** Decidir hosting y arquitectura coherente (Word menciona Render/Vercel, PostgreSQL, Redis, worker y Docker); validar que el plan sirve para datos institucionales.
- [ ] **[POR COMPLETAR / NO INICIADO]** Añadir CI para lint, pruebas, build y despliegue; no se encontraron workflows, contenedores ni configuración de pruebas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Despliegues local/test/piloto con datos sintéticos en no producción, migraciones seguras, smoke test y rollback.
- [ ] **[POR COMPLETAR / NO INICIADO]** Preparar manual por rol, API, guía de despliegue, seeds/catálogo inicial y acta de transferencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** No iniciar piloto real hasta cumplir puntos de decisión del Word: aprobaciones, concepto ético, impacto de datos, seguridad y escenario de carga.

### Anexos N, P, Q, R, S y T: gestión, trazabilidad, mantenimiento, manuales y operación

#### Anexo N: gestión, pruebas, análisis y entrega

**N1/N2: roles, ceremonias y criterios de terminado**
- [ ] **[POR COMPLETAR / NO INICIADO]** Registrar quién prioriza backlog y valida historias con docente/usuarios; reflejar responsables en tablero/repositorio.
- [ ] **[POR COMPLETAR / NO INICIADO]** Registrar quién facilita ceremonias y retira bloqueos; distinguir responsabilidad de aprobación institucional.
- [ ] **[POR COMPLETAR / NO INICIADO]** Planificar sprint de 2 semanas, reunión de planificación de 1 hora, sincronización dos veces por semana de 15 min, demo de 1 hora y retro de 30 min.
- [ ] **[POR COMPLETAR / NO INICIADO]** Conservar dos acciones de mejora acordadas en cada retrospectiva y revisar su cierre en sprint posterior.
- [ ] **[POR COMPLETAR / NO INICIADO]** Crear historias Ready solo con criterios de aceptación, estimación y dependencias resueltas.
- [ ] **[POR COMPLETAR / NO INICIADO]** Marcar historia Done solo tras revisión del otro autor, pruebas automáticas aprobadas, aceptación, despliegue a test y documentación actualizada.
- [ ] **[POR COMPLETAR / NO INICIADO]** Marcar sprint Done solo si se demuestra incremento sin error bloqueante al docente.

**N3/N4: repositorio y calendario**
- [ ] **[INCOMPLETO / EN PROGRESO]** Configurar ramas `main`, `develop` y rama por historia; no se encontró workflow/branch protection en el inventario revisado.
- [ ] **[POR COMPLETAR / NO INICIADO]** Exigir Pull Request y revisión cruzada para integrar; proteger rama principal y requerir CI verde.
- [ ] **[POR COMPLETAR / NO INICIADO]** CI por PR ejecuta lint, unitarias, integración y build; despliegue de `main` al cierre de sprint.
- [ ] **[POR COMPLETAR / NO INICIADO]** Normalizar mensajes de cambios (función/corrección/documentación + descripción) y enlazarlos a HU/error.
- [ ] **[INCOMPLETO / EN PROGRESO]** Verificar que secretos no se almacenen en Git; agregar escaneo de secretos a PR/CI y rotación si se detecta exposición.
- [ ] **[POR COMPLETAR / NO INICIADO]** Semanas 1–2: validar requerimientos, línea base H y actas de grupo focal antes de aceptar supuestos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Semanas 3–4: aprobar arquitectura/modelo, prototipos y CI antes de ampliar desarrollo funcional.
- [ ] **[POR COMPLETAR / NO INICIADO]** Semanas 5–6: cerrar autenticación, perfil, catálogo, grupos, matrícula y calendario.
- [ ] **[POR COMPLETAR / NO INICIADO]** Semanas 7–8: publicar/bloquear/cambiar enlaces, mantener historial y enviar avisos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Semanas 9–10: ingreso, verificación, banco, lista y reporte de asistencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** Semanas 11–13: versión básica de dudas y semáforo; herramientas excluidas conforme a N11.
- [ ] **[POR COMPLETAR / NO INICIADO]** Semanas 14–15: integración, pruebas funcionales/carga y piloto, con gates de seguridad previos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Semana 16: correcciones, documentación y sustentación; no iniciar piloto real si gates de M7 no pasan.

**N5/N6: criterios exactos de QA y compatibilidad**
- [ ] **[POR COMPLETAR / NO INICIADO]** Unit tests RB-01–RB-60, incluidas sesiones canceladas en porcentajes; Jest/Vitest; ≥70 % cobertura de servicios y cero fallos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Tests de integración de todos los endpoints L con BD, roles y respuestas de éxito/rechazo; criterio: casos completos, no solo status 200.
- [ ] **[POR COMPLETAR / NO INICIADO]** Playwright CU-06–CU-15 en Chrome y celular simulado; todos los flujos principales aprobados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Aceptación G1 con usuarios: mínimo 90 % de casos aprobados, registrar fallos y desviaciones.
- [ ] **[POR COMPLETAR / NO INICIADO]** k6 con 50 y 500 concurrentes y ejecución informativa de 1.000; p95 <2,0 s y errores 5xx <1 %.
- [ ] **[POR COMPLETAR / NO INICIADO]** Seguridad M7 con revisión manual y auditoría de dependencias; todos los controles completos y ninguna vulnerabilidad alta abierta.
- [ ] **[POR COMPLETAR / NO INICIADO]** Usabilidad G2 con SUS promedio ≥70/100 y conservar resultados desidentificados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Accesibilidad con Lighthouse ≥90 y contraste/teclado/labels AA verificados con axe y revisión manual; registrar excepciones.
- [ ] **[POR COMPLETAR / NO INICIADO]** Perfil de memoria/red: sin listeners duplicados al navegar y reconexión de tiempo real <2 s (RNF-13).
- [ ] **[POR COMPLETAR / NO INICIADO]** Ejecutar CP-23–CP-27 para sesiones, tokens, IDOR, CSV y límites; cada caso debe demostrar rechazo/neutralización.
- [ ] **[POR COMPLETAR / NO INICIADO]** Restaurar backup en entorno de prueba en <4 h y verificar integridad/volumen de registros, no solo existencia de archivo.
- [ ] **[POR COMPLETAR / NO INICIADO]** Compatibilidad: dos últimas versiones estables Chrome/Edge/Firefox desktop y Android; dos últimas Safari macOS/iOS.
- [ ] **[POR COMPLETAR / NO INICIADO]** Verificar Android 10+, iOS 15+ y ancho mínimo 360 px; añadir navegador interno de Teams/WhatsApp como caso degradado, no como soporte pleno.

**N7/N8: análisis y contingencia del piloto**
- [ ] **[POR COMPLETAR / NO INICIADO]** Línea base H: duración del llamado por sesión; media, mediana, desviación, mínimo/máximo e IC 95 %.
- [ ] **[POR COMPLETAR / NO INICIADO]** Piloto: medir tiempo de cátedra por sesión e individual por mediana; comparar por curso con Mann–Whitney orientativo, diferencia de medianas e IC.
- [ ] **[POR COMPLETAR / NO INICIADO]** Interpretar p<0,05 con cautela por sesiones dependientes dentro del mismo curso; no imputar faltantes ni generalizar muestra por conveniencia/una sede/periodo.
- [ ] **[POR COMPLETAR / NO INICIADO]** SUS: almacenar puntaje por participante de forma desidentificada, promedio, desviación e IC 95 %, sin comparación no justificada con otros productos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Reportar rendimiento, 5xx y disponibilidad desde k6/monitor; uso: emergencias, dudas en 24 h hábiles y estados de asistencia.
- [ ] **[POR COMPLETAR / NO INICIADO]** Publicar resultados agregados sin nombres; mantener comentarios abiertos agrupados por tema y sin identificadores.
- [ ] **[POR COMPLETAR / NO INICIADO]** Caída al iniciar clase: docente vuelve a lista verbal, autores restablecen servicio y registran incidente.
- [ ] **[POR COMPLETAR / NO INICIADO]** Estudiante que no completa verificación: docente confirma presencia (CU-15), con motivo auditable.
- [ ] **[POR COMPLETAR / NO INICIADO]** Falla de videoconferencia: usar cambio emergencia con enlace validado y aviso a grupo.
- [ ] **[POR COMPLETAR / NO INICIADO]** Caída de base: restaurar copia y comprobar registros de sesión; practicar antes del piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** Retiro de participante: eliminar/anonimizar y confirmar por escrito, conciliando con obligación de conservar auditoría seudonimizada.
- [ ] **[POR COMPLETAR / NO INICIADO]** Retraso de sprint: aplicar N11 sin recortar enlaces, asistencia, equidad, seguridad ni pruebas de carga/piloto.

**N9/N10/N11: soporte, entrega, propiedad y recortes**
- [ ] **[POR COMPLETAR / NO INICIADO]** Inducción de 20 minutos a cada grupo, guía de una página y video breve; registrar asistencia/comprensión.
- [ ] **[POR COMPLETAR / NO INICIADO]** Habilitar mensajería/correo de soporte durante sesiones con primera respuesta ≤30 min y responsable de turno.
- [ ] **[POR COMPLETAR / NO INICIADO]** Avisar calendario de pruebas/recolección a docentes y realizar reunión de cierre con resultados agregados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Entregar código, manual por rol, manual de despliegue, documentación API, informe de pruebas/piloto y guía de capacitación.
- [ ] **[POR COMPLETAR / NO INICIADO]** Acordar por escrito con UNIAJC alojamiento/continuidad después de sustentación y responsables de operación.
- [ ] **[POR COMPLETAR / NO INICIADO]** Al concluir piloto, borrar/anonimizar datos dentro del plazo M3; DTIC/docente verifica y deja acta aunque los autores ya no estén vinculados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Acordar con UNIAJC titularidad patrimonial/licencia; derechos morales de autores no sustituyen autorización institucional.
- [ ] **[POR COMPLETAR / NO INICIADO]** Generar inventario/SBOM de librerías, licencias y avisos; permitir redistribución académica solo con aprobación institucional.
- [ ] **[ERROR / REQUIERE REFACTOR]** Resolver prioridad de RF-23: Tabla 4 la incluye en MVP pero N11 la ubica sexta en lista de recortes si el tiempo no alcanza; acordar criterio objetivo antes de prometer CSV.
- **Orden N11 a reflejar:** 1) RF-24 auditoría/parámetros, 2) RF-14 resumen semáforo por color, 3) RF-26 duplicación de grupos, 4) RF-25 panel docente/calendario simplificado, 5) RF-22 preferencias de notificación, 6) RF-23 CSV. No recortar objetivos 2/3 (enlaces/asistencia), seguridad/equidad; herramientas RF-12 se omiten y muro básico RF-11 + semáforo RF-13 son compromiso base del objetivo 4.

#### Anexo P: decisiones y trazabilidad verificable

- [ ] **[ERROR / REQUIERE REFACTOR]** P1: aprobar decisión de pila por escrito. Word justifica PostgreSQL relacional frente a documentos; petición de auditoría exige MongoDB; Next/Drizzle actual tampoco coincide con Express/Prisma proyectados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Documentar por decisión: necesidad, alternativa descartada, efecto en reglas/seguridad/costo y aprobación responsable.
- **P1: decisiones documentales que no deben confundirse con código ya implementado:** PWA/React; Express+TypeScript+Zod; PostgreSQL; almacenamiento de objetos para foto futura; Socket.IO/push; Redis/colas; API sin estado/balanceador; JWT 15 min + refresh rotado; Argon2id y 15+; auditoría append-only; scope admin; matrícula correo; software abierto/CI.
- [ ] **[POR COMPLETAR / NO INICIADO]** P2: enlazar cada módulo con problema observado, justificación, usuario y criterio medible; no asumir que la justificación es evidencia de implementación.
- [ ] **[POR COMPLETAR / NO INICIADO]** P3/OE1: trazar RF-01/02/20/21/24–26, HU-13–20, CU-01–05/26–29, pantallas P-01–06/P-22–33, entidades y CP-01/02/20–22.
- [ ] **[POR COMPLETAR / NO INICIADO]** P3/OE2: trazar RF-03/04/05/15/16, HU-01–03, CU-06–08, pantallas P-07/08/14/15, sesión/enlace/motivo/auditoría y CP-03–05/15.
- [ ] **[POR COMPLETAR / NO INICIADO]** P3/OE3: trazar RF-06–10/18/19/23, RNF-01–04/09–11, HU-04–08, CU-09–17, pantallas P-09/10/16–18, entidades asistencia/intentos/preguntas/opciones y CP-06–10/16–18.
- [ ] **[POR COMPLETAR / NO INICIADO]** P3/OE4: trazar RF-11–14/17, HU-09–12, CU-18–23, pantallas P-11–13/19–21, dudas/respuestas/materiales/herramientas/tareas/estado y CP-11–14/19; marcar explícitamente herramientas como recorte.
- [ ] **[POR COMPLETAR / NO INICIADO]** P3/OE5: trazar RF-22, RNF de calidad, HU-14/16, CU-24/25, P-05/06/26–28, notificación/suscripción/auditoría/parámetro y G1/G2/G3.
- [ ] **[POR COMPLETAR / NO INICIADO]** Detectar filas huérfanas en ambos sentidos: requisito sin historia/test/ pantalla y endpoint/campo sin requerimiento o regla.
- [ ] **[INCOMPLETO / EN PROGRESO]** P4: mantener como parámetros editables, versionados y auditados los 30 min de bloqueo, 3 min de pregunta, 1 reintento, ingreso 10 min antes, tardanza 15 min, límite foto 150 KB futura, URL firmada 5 min futura, retención foto 30 días futura, login 5/15, tokens 15 min/7 días, capacidad 120 y colores del semáforo (>3 d / 1–3 d / <1 d). El panel actual no guarda configuración de servidor.
- [ ] **[POR COMPLETAR / NO INICIADO]** P5: historia cita RF/RB; prueba cita requisito/regla; PR cita HU/error; sprint revisa cobertura de prioridad alta.
- [ ] **[POR COMPLETAR / NO INICIADO]** Cambios RB actualizan modelo, pruebas unitarias y parámetros si aplica; versión MVP documenta 12 tablas core y 16 con objetivo 4 frente al modelo completo de 33.

#### Anexo Q: versiones, ampliaciones, mantenimiento y retiro

- [ ] **[POR COMPLETAR / NO INICIADO]** Q1 v1.0: fijar componentes del prototipo y límites recortados; requisito no equivale a todo el prototipo visual P-01–P-66.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q1 v1.1: registrar ajustes postpiloto sujetos a autorización UNIAJC.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q1 v1.2: mantener SSO/más programas/sedes/sincronización como futuro condicionado.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q1 v2.0: mantener APIs de videoconferencia, analítica y app nativa como futuro, no requisito piloto.
- **Q2 fuera de MVP, requiere gate institucional/legal/costo:** APIs Teams/Zoom/Meet; SSO; sincronización matrícula; analítica de varios periodos; nativa solo con evidencia de insuficiencia PWA; calificaciones/feedback; grabaciones/resúmenes; idiomas/accesibilidad ampliada; cambio proveedor.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q3: correctivo solo con prueba que reproduzca fallo; preventivo mensual de dependencias/certificados; adaptativo por navegador/Node LTS/plataformas; evolutivo por historia/RB/prueba en sprint.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q3: copias diarias, restauración de prueba, depuración de vencidos y cierre de periodos; lista M7/rotación de secretos antes de despliegues grandes y trimestral.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q4: SemVer; rutas API `/api/v1`; convivencia/deprecación explícita de versiones.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q4: migraciones numeradas probadas en test con copia previa, nunca edición manual en producción; Word menciona Prisma, pendiente reconciliar con ORM elegido.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q4: notas de versión visibles para estudiante/docente/admin; cambios de parámetros auditados sin modificar código.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q5: validar uso en los tres grupos/todas las sesiones y metas Tabla 6; instrumentar grupos activos, pico concurrente, p95 y almacenamiento.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q5: escalar al superar 70 % de capacidad L6 y dejar evidencia de medición; no autoescalar sin límites/costos aprobados.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q6: documentar ausencia de APIs Meet/Teams/Zoom, cámara/biometría, ubicación, métricas de aprendizaje/deserción, evaluación/calificación y sync académico.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q6: confirmar piloto limitado a 3 grupos de sede norte/1 periodo; reportar cifras de capacidad como estimaciones hasta prueba de carga.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q7: ampliación requiere problema documentado, responsable/permisos, revisión M, equidad RB-11/12, accesibilidad RNF-07, prueba de aceptación e indicador.
- [ ] **[POR COMPLETAR / NO INICIADO]** Q8: plan de retiro avisa usuarios, exporta reportes CSV autorizados, elimina/anonimiza datos M, entrega documentación/código y desmonta servicios; conservar acta.
- **Decisión de retención antes del piloto:** backups diarios conservan 7 días (M5) y datos del piloto se eliminan/anonimizan hasta 30 días después de evaluación (M3/N10). Precisar borrado lógico/físico, copias históricas y fecha máxima en que una persona retirada deja de estar en backups.

#### Anexo R: dinámica actual, cambio esperado y supuestos

- [ ] **[POR COMPLETAR / NO INICIADO]** R1: validar con estudiantes el uso actual de WhatsApp/correo/Teams, búsqueda de enlaces, lista verbal y canales de dudas/entregas.
- [ ] **[POR COMPLETAR / NO INICIADO]** R1: validar con docentes creación/reutilización de enlaces, cambios, lista, respuesta a dudas y fechas.
- [ ] **[POR COMPLETAR / NO INICIADO]** R1: confirmar con UNIAJC el proceso administrativo; el Word lo identifica como supuesto no consultado.
- [ ] **[POR COMPLETAR / NO INICIADO]** R2: contrastar el flujo antes/durante/después de clase con observación y grupo focal; no presentar el estado actual como hecho hasta validar.
- [ ] **[POR COMPLETAR / NO INICIADO]** R3: medir 100 % de cursos piloto con enlace, cambio emergency <2 s, tiempo cátedra objetivo ≤2 min, verificación/reportes, dudas en ≤24 h hábiles y equidad CP-07/17 + C1/C2.
- [ ] **[POR COMPLETAR / NO INICIADO]** R4: sustituir estimación de lista verbal (4–15 min) por línea base H; medir canales reales de enlace en C6.
- [ ] **[POR COMPLETAR / NO INICIADO]** R4: confirmar que sesiones siguen en Teams/Zoom/Meet y que plataforma no las reemplaza ni integra por API en v1.
- [ ] **[POR COMPLETAR / NO INICIADO]** R4: validar matrícula por lista/correo con área administrativa; no afirmar sincronización con el sistema académico.
- [ ] **[POR COMPLETAR / NO INICIADO]** R4: obtener compromiso docente de uso en todas las sesiones y enlazar soporte N9 antes de seleccionar grupos piloto.

#### Anexo S: manuales breves por rol y correspondencia UI

- [ ] **[POR COMPLETAR / NO INICIADO]** Entregar guía estudiante de una página y video; reflejar activación de 7 días, password 15+, aviso/consentimiento, retiro y recuperación según política final.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía estudiante: clases de hoy/calendario, enlace vigente/aviso, entrar y registrar hora, pregunta 3 min, segundo intento y confirmación docente.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía estudiante: dudas, herramientas (solo si cambia recorte), semáforo y ayuda con canales/permisos.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía estudiante: explicar bloqueo y reset conforme a la regla final; hoy O1/E-02 y RB-43 no son equivalentes.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía docente: grupos/horarios, mínimo 3 preguntas, publicar enlace >30 min antes y cambio de emergencia con motivo.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía docente: abrir/cerrar verificación, lista en tiempo real, confirmación manual solo incompleta/ausente y motivo obligatorio.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía docente: responder dudas, usar semáforo básico y descargar reporte solo si RF-23 no se recorta.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía docente: falla de plataforma → llamado verbal e incidente; falta de pregunta → modo básico/confianza reducida RB-27.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía admin: revisar catálogo/periodo, alta docente, grupos con programa/materia/periodo/docente/jornada/plataforma/horario.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía admin: matrícula individual/lista/CSV, preview, filas rechazadas y reimportación; todo acotado al ámbito.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía admin: retirar/reasignar matrícula/docente, atender derechos dentro de plazo y consultar auditoría.
- [ ] **[POR COMPLETAR / NO INICIADO]** Guía admin: archivar/duplicar sin alumnos/asistencia/dudas y crear cuentas pendientes con enlace activación de 7 días.
- [ ] **[POR COMPLETAR / NO INICIADO]** Probar pasos, textos, capturas y rutas del manual contra app final con perfil real; ahora los enlaces son identificadores del prototipo, no rutas servidas.

#### Anexo T: despliegue y operación

- [ ] **[POR COMPLETAR / NO INICIADO]** T1: separar local, pruebas y producción piloto; local/test solo datos ficticios; producción con aprobación y monitoreo.
- [ ] **[POR COMPLETAR / NO INICIADO]** T1: automatizar despliegue desde `develop` a test y desde `main` tras aprobación/cierre de sprint; workflow no encontrado.
- [ ] **[POR COMPLETAR / NO INICIADO]** T2: documentar variables en `.env.example` solo con nombres/valores ficticios y validar obligatorias al arranque: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `REFRESH_SECRET`.
- **T2 futuras/no MVP:** `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_KEY`, `STORAGE_SECRET`, `SIGNED_URL_TTL`; no configurar ni pedir datos fotográficos antes de aprobación.
- [ ] **[POR COMPLETAR / NO INICIADO]** T2: gestionar `MAIL_HOST`, `MAIL_USER`, `MAIL_PASS` y `VAPID_PUBLIC`/`VAPID_PRIVATE` en secret manager; verificar rotación y correo rebotado.
- [ ] **[POR COMPLETAR / NO INICIADO]** T2: restringir `ALLOWED_ORIGINS` y `ALLOWED_EMAIL_DOMAIN`; validar `APP_TIMEZONE=America/Bogota`.
- [ ] **[POR COMPLETAR / NO INICIADO]** T2: proteger `TURNSTILE_SECRET`, `SENTRY_DSN` y `AUDIT_HMAC_KEY`; omitir sus valores de logs y artefactos.
- [ ] **[ERROR / REQUIERE REFACTOR]** Resolver las variables PostgreSQL/Redis/JWT del Word frente al stack real (PostgreSQL/Drizzle/Better Auth) y petición Mongo; mantener `.env.example` alineado con el stack que se apruebe.
- [ ] **[POR COMPLETAR / NO INICIADO]** T3: merge PR revisado → CI estilo/tests/build → imagen inmutable → despliegue API/worker/UI.
- [ ] **[POR COMPLETAR / NO INICIADO]** T3: migración expand/contract con copia previa fuera de hora de clase; ejecutar smoke login/enlace/ingreso sintético sin contaminar datos piloto.
- [ ] **[POR COMPLETAR / NO INICIADO]** T3: release notes, aviso a docentes, aviso cliente de actualización y recarga obligatoria solo si API exige versión mínima.
- [ ] **[POR COMPLETAR / NO INICIADO]** T3: rollback de imagen y procedimiento probado de rollback/recuperación de migración, con integridad verificada.
- [ ] **[POR COMPLETAR / NO INICIADO]** T4: antes/durante cada franja, revisar monitor y errores; 15 min antes, preparar servicio/cache.
- [ ] **[POR COMPLETAR / NO INICIADO]** T4: cada mañana revisar backup; a diario correo/cola; restauración antes/después del piloto; dependencias mensuales.
- [ ] **[POR COMPLETAR / NO INICIADO]** T5: nadie inicia sesión → comprobar servidor/BD, reiniciar o revertir versión.
- [ ] **[POR COMPLETAR / NO INICIADO]** T5: eventos tiempo real no llegan → revisar caché/socket, restablecer y comprobar enlace al recargar.
- **Fuera de MVP:** diagnóstico/corrección de upload de fotografía se omite; no exponer una función que no está autorizada.
- [ ] **[POR COMPLETAR / NO INICIADO]** T5: latencia >2 s → CPU/conexiones/slow queries, escala/índice solo con evidencia; acceso indebido → ejecutar M6.
- [ ] **[POR COMPLETAR / NO INICIADO]** T6: transferir código/migraciones/fixtures/load scripts/API docs, inventario de cuentas/servicios y responsables, onboarding del primer admin/catálogo y rotación final de claves.
- [ ] **[POR COMPLETAR / NO INICIADO]** T7: decidir si UNIAJC permite infraestructura objetivo; entregar Compose de API/worker/DB/proxy/Redis y `.env.example` solo tras resolver stack.
- [ ] **[POR COMPLETAR / NO INICIADO]** T7: dimensionar 2 vCPU/4 GB/20 GB y S3-compatible como punto de partida; validar carga/costo/cuotas antes de producción.
- [ ] **[POR COMPLETAR / NO INICIADO]** T7: despliegue documentado ejecuta migraciones, crea primer perfil admin y comprueba `/salud`; sin comprobación no se declara operativo.

#### Contradicciones editoriales que bloquean aceptación final

- [ ] **[ERROR / REQUIERE REFACTOR]** Autenticación: O1/E-02/M1 describen bloqueo fijo 5 intentos/15 min; M2/RB-43 prescribe límite por email+IP, Turnstile desde el tercer intento y reenvío de correo cada 5 min. Acordar comportamiento, UX, tests CP-01 y texto de ayuda en una regla fuente.
- [ ] **[ERROR / REQUIERE REFACTOR]** Reporte CSV: RF-23 aparece como MVP en tabla de requisitos, pero N11 lo pone sexto en recortes. Definir fecha/criterio de decisión y evitar prometerlo en manual/pantalla antes.
- [ ] **[INCOMPLETO / EN PROGRESO]** Retirada/eliminación vs. auditoría/backups: armonizar los 30 días de datos, 7 días de backup, IP 90 días y auditoría seudonimizada 24 meses; acordar borrado de copias y plazo demostrable para el titular.
- [ ] **[ERROR / REQUIERE REFACTOR]** Pila del Word (PostgreSQL/Prisma/Express/Redis/worker) vs. solicitud de MongoDB y código (PostgreSQL/Drizzle/Next/Better Auth): cerrar ADR antes de seguir modelos, variables, migraciones y despliegue.

## 6. Plan de Acción Priorizado (Qué hacer primero)

### Prioridad 1 — Bloqueantes/Core MongoDB

1. **Cerrar decisión de arquitectura y alcance.** Documento: crear `docs/decision-arquitectura.md` (o ADR equivalente) indicando MongoDB como cambio frente a K, forma de conservar reglas relacionales y arquitectura Next actual vs. Vite/Express del anexo L. Confirmar MVP de 12 tablas core y 16 con objetivo 4; excluir fotos/herramientas y extras P-37+.
2. **Crear base Mongo segura.** Crear `lib/db/mongodb.ts` (cliente singleton y conexión), `lib/db/collections/` para modelos/schemas y `lib/db/validators/`; definir `.env.example` con `MONGODB_URI`, entorno y secretos ficticios/documentados. Retirar conexión PostgreSQL solo al migrar y probar.
3. **Implementar primero identidad/ámbito/catálogo.** Modelos: usuario, perfil, sesión/recuperación, facultad/programa/materia/periodo, grupo, horario, inscripción y ámbito. Índices únicos y seeds idempotentes. Mantener el proveedor auth y su colección coherentes.
4. **Implementar acceso y RBAC en servidor.** Crear/ajustar `lib/auth.ts`, middleware/helpers de autorización y endpoint de sesión. Reglas: rol único, alta institucional controlada, password ≥15, rate limit/captcha, refresh revocable, scope y acceso de curso. Quitar el selector de rol abierto del producto final.
5. **Conectar administración mínima real.** Crear endpoints/servicios de usuarios, catálogo, grupos, horarios, matrícula individual/lista/CSV. Priorizar exactamente F-ADM-01..09 y 12..15 que sean necesarios al piloto; no invertir en P-37..66.

### Prioridad 2 — Funcionalidad principal

6. **Enlaces (objetivo 2).** Crear `app/api/v1/sesiones/[id]/enlace/route.ts` y servicio de versiones/emergencia; validar dominio HTTPS, ventana 30 min, límites 2/10 min, auditoría y notificación; crear pruebas RB-03..06, RB-35 y casos E-03/E-04/E-19.
7. **Asistencia (objetivo 3).** Crear servicios/routes de ingreso, abrir/cerrar verificación, pregunta, respuesta, lista, confirmación y reporte. Persistir intentos/estados, usar hora del servidor, idempotencia y snapshot; excluir fotografía. Añadir pruebas para dobles clics, timeout, retry, navegador embebido y sesiones ajenas.
8. **Eventos/reconexión.** Crear módulo Socket.IO/servicio en tiempo real y fallback polling; notificar cambios de enlace y asistencia sin datos sensibles. Medir <2 s de recuperación y aviso de emergencia.
9. **Gestión básica del objetivo 4.** Crear entidades/rutas/UI para dudas/respuestas y tarea/marcado; calcular semáforo server/client con reglas consistentes. Preparar guía Moodle para recursos, no construir biblioteca.
10. **Notificaciones y auditoría.** Persistir bandeja, registro inmutable/hash y notificaciones de dudas/enlaces; agregar jobs de 07:00, cierre de verificación y retención.

### Prioridad 3 — Pulido visual UI/UX

11. **Sustituir datos de muestra por servicios reales.** Modificar [app/vistas/espacio-plataforma.tsx](./app/vistas/espacio-plataforma.tsx), [app/vistas/administrador/componentes-administrador/espacio-administrativo.tsx](./app/vistas/administrador/componentes-administrador/espacio-administrativo.tsx) y componentes de asistencia/dudas/tareas. P-12/P-20 ahora presentan la guía de Moodle sin un catálogo de herramientas ficticio; los paneles de asistencia, dudas y tareas aún requieren API de dominio. Mantener mocks únicamente en fixtures de test.
12. **Crear rutas de dominio reales.** Completar rutas bajo `app/estudiante/*`, `app/docente/*` y `app/admin/*` en vez de seleccionar `P-xx` en una sola vista. Las páginas base por rol ya existen; validar permisos en servidor y redirects.
13. **Completar estados y formularios.** `components/` reutilizables para inputs/validación/toast/confirmación; skeleton, vacío, error/reintento, offline; validación por campo y bloqueo de doble envío.
14. **Ajustar fidelidad responsive/accesible.** Revisar [app/globals.css](./app/globals.css): Inter, 16 px, móvil 360 px, breakpoints 768/1280, menú inferior móvil, contraste, teclado, semántica, reducida animación y WCAG AA.

### Prioridad 4 — QA y cierre

15. **Automatizar validación.** Añadir scripts `lint`, `typecheck`, `test`, `test:e2e`, `build`; unit/integration/E2E de reglas, roles y estados. Ahora `package.json` solo declara `dev`, `build`, `start`.
16. **Seguridad y datos.** Revisar payloads/NoSQL, CORS/CSP, CSRF, cookies, rate limits, privacidad y scopes; no usar datos reales hasta aprobación de UNIAJC/DTIC y concepto ético.
17. **Prueba de carga/operación.** k6 con 50/500, p95<2 s, error 5xx<1 %, 99 % disponibilidad; restauración, backups, logs, alarmas y smoke tests.
18. **Piloto/cierre.** Ejecutar únicamente tras gates institucionales. Registrar G1, G2, G3, G4; medir línea base y resultados agregados; entregar manuales, despliegue, API, pruebas y evidencia.

### Archivos actuales que requieren atención prioritaria

| Archivo | Acción |
|---|---|
| [package.json](./package.json) | Resolver stack; añadir scripts de calidad/test y dependencias únicamente tras aprobar MongoDB/API. |
| [lib/db/index.ts](./lib/db/index.ts) | Sustituir PostgreSQL por conexión Mongo si se confirma; definir lifecycle de conexión. |
| [lib/db/schema.ts](./lib/db/schema.ts) | Reemplazar tablas PostgreSQL y JSONB genérica por modelos de dominio/índices; tabla actual no es el modelo del anteproyecto. |
| [lib/auth.ts](./lib/auth.ts), [lib/auth-client.ts](./lib/auth-client.ts), [app/vistas/autenticacion/componentes-autenticacion/formulario-autenticacion.tsx](./app/vistas/autenticacion/componentes-autenticacion/formulario-autenticacion.tsx) | Alinear creación institucional, password ≥15, sesiones, recuperación/activación, roles y políticas. |
| [app/api/admin-data/route.ts](./app/api/admin-data/route.ts) | Sustituir API genérica por endpoints de dominio con autorización por recurso. |
| [app/vistas/espacio-plataforma.tsx](./app/vistas/espacio-plataforma.tsx) | Convertir prototipo en rutas y módulos conectados; retirar selector libre de rol y valores ficticios. |
| [app/vistas/administrador/componentes-administrador/espacio-administrativo.tsx](./app/vistas/administrador/componentes-administrador/espacio-administrativo.tsx), [app/componentes-generales/tabla-de-datos.tsx](./app/componentes-generales/tabla-de-datos.tsx) | Cambiar CRUD visual genérico por operaciones reales, validación, paginación servidor y estados. |
| [app/componentes-generales/dialogo-interaccion.tsx](./app/componentes-generales/dialogo-interaccion.tsx) | Integrar validación/pending/error del servidor; evitar mensajes que afirmen persistencia falsa. |
| [app/vistas/administrador/componentes-administrador/modulos-administrativos-adicionales.ts](./app/vistas/administrador/componentes-administrador/modulos-administrativos-adicionales.ts) | Mantener P-37–P-66 fuera del flujo MVP o retirar esos extras cuando se depure el catálogo. |
| [app/globals.css](./app/globals.css), [app/layout.tsx](./app/layout.tsx), [next.config.mjs](./next.config.mjs) | Ajustar UI a diseño accesible, PWA si aplica y cabeceras/csp. |
| Nuevo: `tests/`, `e2e/`, `.github/workflows/`, `Dockerfile`/compose | Implementar pruebas, CI y entrega/operación del entorno acordado. |

---

**Conclusión: el repositorio es una base visual funcional como **prototipo de demostración** y tiene autenticación con persistencia PostgreSQL parcial. No es todavía la plataforma funcional descrita en el Word ni una implementación MongoDB. El camino de menor riesgo es acordar arquitectura primero, construir los modelos y permisos del MVP, implementar enlaces y asistencia antes de ampliar administración o pulir pantallas secundarias.
