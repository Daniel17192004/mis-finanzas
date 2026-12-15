# Olivo: contexto para continuar el proyecto

Lee este archivo antes de tocar el código. Resume todo lo que se construyó y se decidió, para que cualquier sesión (de cualquier cuenta) pueda continuar.

## Si Daniel pide "todo sobre la app"

Cuando lo pida (por ejemplo, para seguir en otra cuenta de Claude), entrégale en un solo mensaje, listo para copiar y pegar en la nueva sesión:
1. El link del repo (https://github.com/olivoapp/olivoapp.github.io) y de la app (https://olivoapp.github.io).
2. Las instrucciones para la nueva sesión: "Clona olivoapp/olivoapp.github.io y lee CLAUDE.md antes de todo".
3. Un resumen actualizado de este archivo: qué hace la app, cómo está hecha, cuentas y servicios (Supabase, Google Cloud, GitHub), qué falta y las reglas de seguridad.
4. La tarea programada diaria "Actualizar mercado Olivo" vive en la cuenta de Claude que la creó (en claude.ai/code/routines): si cambia de cuenta, hay que crearla de nuevo con el texto de `.claude/skills/actualizar-mercado/TAREA-DIARIA.md` (todos los días, 17:43 hora de Ecuador, sesión nueva cada vez).
Nunca incluir contraseñas ni claves secretas: esas las guarda Daniel.

**Además, mándaselo por correo** a su Gmail personal con el conector de Gmail (asunto "Olivo: todo sobre la app"). Su correo **no se escribe aquí** porque este repo es público: si no lo sabes, pídeselo. Incluye también **Plan Vital**, otra app de Daniel hecha en Claude (no en este repo). Está en sus artifacts de claude.ai: "Plan Vital" (página web), "Plan Vital dinámico" (página web) y "Manual de procedimientos – Plan Vital" (documento); búscalos con las herramientas de artifacts (`list_artifacts` con "vital"), lee su contenido y adjúntalo o resúmelo en el mismo correo. Los artifacts solo se abren desde su cuenta: el correo es su respaldo si pierde la cuenta. **Plan Vital Pro** es la versión que está en su computadora (Windows), en la sesión de Claude Code "PLAN VITAL PRO". Esa sesión iba a subirla a un repo **privado** de GitHub `plan-vital` (44 archivos, sin reportes, inventarios ni el manual PDF). Si ya existe ese repo, inclúyelo en el correo (link y resumen); si no, recuérdale que falta subirlo.

## Sobre el dueño

- Daniel (GitHub: olivoapp; antes Daniel17192004), de Ecuador. Escribe en español, informal y muchas veces en mayúsculas. **Responde siempre en español**, simple y directo.
- No es programador: explícale los pasos en la app o en las webs (Supabase, GitHub) con lenguaje sencillo.
- Quiere que los cambios se publiquen solos: hacer commit y push a `main` está bien (GitHub Actions despliega). No crear PR salvo que lo pida.

## Qué es la app

**Olivo · Tu dinero en paz**: una app de finanzas personales (PWA) pensada sobre todo para iPhone, que también funciona en computadora.

- Publicada en https://olivoapp.github.io (repo `olivoapp/olivoapp.github.io`, rama `main`, workflow `.github/workflows/deploy.yml` hacia GitHub Pages).
- El link viejo (daniel17192004.github.io/mis-finanzas) ya no funciona.
- El service worker de Olivo (`vite.config.ts`, `navigateFallbackAllowlist`) solo responde en la raíz: así no tapa otras apps del mismo dominio, como TALENT ASSESS en `/mide-app/` (antes salían en blanco en los teléfonos con Olivo). No quitarlo.
- El nombre interno `mis-finanzas` (base de datos IndexedDB en `src/db/schema.ts` y `BACKUP_APP` en `src/db/backup.ts`) **no se cambia**: si se cambia, se pierden los datos guardados en el teléfono y los respaldos viejos dejan de importarse.
- Dólares con formato de Ecuador (`$1.234,56`). Los montos se guardan en **centavos** (enteros).

### Funciones

- **Gastos, ingresos y presupuesto:**
  - Presupuesto con la regla 70-20-10 (necesidades / gustos / deudas y ahorro), configurable.
  - Gastos fijos que se generan solos cada mes. Gastos variables.
  - Ingresos por mes: sueldo bruto, descuentos (IESS 9,45 %) e ingresos extra.
- **Deudas:** plan avalancha o bola de nieve, pagos y fondo de emergencia con meta.
- **Asesor gratuito** (sin IA de pago, basado en reglas):
  - `src/lib/advisor.ts` hace el diagnóstico, da un puntaje y los pasos ordenados.
  - `src/lib/advisorChat.ts` responde "¿me alcanza para…?" y otras preguntas rápidas.
  - **Chat libre** (Inicio → Tu asesor → Pregúntame, `src/components/AdvisorChat.tsx`, `src/lib/advisorBrain.ts` con pruebas): el usuario escribe (o dicta) lo que quiera, varias preguntas en un mismo mensaje. `reply()` busca los temas (sin tildes ni mayúsculas) y responde cada uno con sus datos: cómo voy, cuánto me queda al día, cuánto gasté en X (busca en el concepto, con sinónimos como comida, transporte, supermercado; también "el mes pasado"), ¿me alcanza para $X?, contra el mes pasado, deudas, deuda o ahorro, cuándo salgo, cuánto ahorrar, fondo de emergencia, metas, diferidos, invertir (veredicto del agente, `src/hooks/invest.ts`), cripto, estafas, sueldo, presupuesto, décimos y fondos de reserva, y cómo usar la app. Máximo 5 respuestas por mensaje; cada una puede traer un botón que abre la pantalla. Si no entiende, da ejemplos. La conversación queda solo en memoria. Para agregar un tema: un `INTENTS` con su regex y su respuesta en `respond()`, con prueba.
  - Hay un cuestionario de bienvenida (Onboarding).
- **Cuentas y sincronización con Supabase:**
  - Iniciar sesión con usuario y contraseña. Internamente el email es `usuario@usuarios.misfinanzas.app`.
  - Cada cuenta guarda un JSON con todos sus datos en la tabla `user_data`, protegida con RLS.
  - Funciona sin internet: IndexedDB con Dexie, y sincroniza cuando vuelve la conexión.
- **Bloqueo "tipo app del banco"** (`src/security/`):
  - Face ID mediante WebAuthn (passkey de plataforma). Solo se pide al tocar el botón.
  - Pide Face ID o contraseña al reabrir la app, después de 1 minuto en segundo plano y después de 5 minutos sin uso.
  - Pantalla de privacidad en el selector de apps.
- **Importar de Gmail** (solo en Ajustes → Importar de Gmail):
  - `src/lib/bankEmails.ts` (con pruebas): lee los correos y los convierte en movimientos. Entiende:
    - Banco Bolivariano (Avisos24): compras con tarjeta (comercio, lugar, fecha y hora, tarjeta) y transferencias recibidas (ingreso).
    - Banco Bolivariano "Cuenta Más" (ahorro programado): se propone como gasto fijo en Deudas y ahorro (monto y día de débito).
    - Banco Guayaquil: comprobantes de transferencia interna y a otros bancos (beneficiario, banco destino, comisión, comprobante, concepto).
    - Rol de pagos de RRHH: se propone como sueldo del período; el neto lo confirma el usuario (el monto viene en un PDF que no se lee).
  - `src/cloud/gmail.ts`: OAuth de Google (ventana emergente, ver abajo) (`response_type=token`, permiso `gmail.readonly`, dura 1 hora, guardado solo en el teléfono). `captureGmailRedirect()` en `main.tsx` guarda el permiso al volver y abre Ajustes con la importación. Lee la API de Gmail directo desde el navegador; no hay servidor.
  - `src/components/GmailImport.tsx`: lista para revisar (marcar, cambiar concepto y categoría) y agregar. La categoría se aprende de gastos anteriores con el mismo concepto.
  - Los gastos importados guardan `detail` (tipo, a quién, dónde, hora, banco y cuenta, comisión, comprobante) y `sourceId`. La tabla `importedEmails` (Dexie versión 2) recuerda los correos ya revisados para no repetirlos.
  - El id de cliente OAuth va en `CLIENT_ID` de `src/cloud/gmail.ts` (o la variable `VITE_GOOGLE_CLIENT_ID`). Es público. Mientras esté vacío, la app dice que falta configurarlo.
  - Formatos vistos en correos reales: Bolivariano (compra nueva y vieja, transferencia enviada/recibida, entre cuentas propias, retiro en cajero, débito de ahorro programado) y Banco Guayaquil (consumo con tarjeta y comprobantes). Las fechas ambiguas (día/mes o mes/día) se resuelven con la fecha del correo. Transferencias a cuentas propias (nombre parecido al titular) y retiros se proponen desmarcados.
  - Conexión por **ventana emergente** (la app no se recarga): la ventana de Google guarda el permiso y avisa con BroadcastChannel `olivo-gmail`. Si el navegador bloquea la ventana, o en la app instalada del iPhone (donde una ventana aparte se abre en Safari, con otra memoria), Google se abre en la misma ventana y vuelve a Olivo. Al volver así no se pide Face ID otra vez: marca `olivo-gmail-pass` de un solo uso, válida 10 minutos y solo si la dirección trae la respuesta de Google (`src/security/lock.ts`).
  - **Compras diferidas desde Gmail**: en cada compra con tarjeta hay "La diferí" (cuotas 3–24 e interés): se guarda como compra diferida (acción `installment` de `saveGmailImport`) y solo las cuotas cuentan como gasto. Si la compra coincide con un diferido ya registrado (`matchInstallment`: mismo valor ±1 % o $1 y primera cuota hasta 2 meses después), se propone desmarcada con un aviso, para no contarla dos veces.
  - Para agregar otro banco: pedir capturas de sus correos, escribir el lector en `bankEmails.ts` con pruebas (datos inventados, nunca los reales) y agregar el remitente en `gmailQuery()`.
- **Metas de ahorro** (Plan → Metas de ahorro, `src/components/Goals.tsx`, `src/lib/goals.ts`): nombre, monto, mes límite opcional; dice cuánto apartar al mes. Tabla `goals` (Dexie versión 3). Aportar crea un gasto "Ahorro: X" en Deudas y ahorro con `goalId`; borrar ese gasto baja lo ahorrado; retirar no crea gasto.
- **"Tu mes"** en Inicio (solo mes actual y con ingreso, `src/components/MonthPulse.tsx`, `src/lib/insights.ts`): cuánto puedes gastar al día, proyección al cierre a este ritmo, promedio diario, donde más gastas y próximos pagos fijos.
- **Buscador** en Gastos (sin tildes ni mayúsculas): concepto, comercio, lugar, banco.
- **Privacidad y términos**: `public/privacidad.html` (enlazada en Login y Ajustes). Sirve para la verificación de Google y para el App Store.
- **Borrar mi cuenta** (Ajustes → Tu cuenta): pide contraseña y escribir BORRAR. Usa la función `delete_my_account` de `supabase/delete_account.sql`, **que hay que ejecutar una vez en Supabase** (SQL Editor). Sin ella, la app avisa y no borra nada.
- **Compras diferidas** (Deudas → Compras diferidas, `src/components/Installments.tsx`, `src/lib/installments.ts`): la función diferencial, pensada para Ecuador (91,6 % de pagos con tarjeta son a crédito, mucha gente difiere hasta la comida). Registras la compra (valor, cuotas, con o sin intereses con método francés, primera cuota, día, tarjeta) y cada mes se crea sola la cuota como gasto fijo "X (cuota k/n)" con `installmentId` (tabla `installments`, Dexie versión 4; en `ensureMonth`). No inventa cuotas de meses anteriores a cuando se registró (`trackFrom`). Muestra los 12 meses comprometidos, % del sueldo en cuotas (hasta 10 % bien, 20 % cuidado, más peligro), libre de cuotas en, y el simulador "¿Me conviene diferir?". Borrar el diferido quita solo las cuotas con fecha después de hoy.
- **Conciliar con el banco** (Gastos → "Conciliar con el banco", subpantalla `gastos/conciliar`; también en Inicio → "Para ti"; `src/components/Reconcile.tsx`):
  - El usuario sube el **estado de cuenta en PDF** de su cuenta o tarjeta. Se lee **en el teléfono** con pdf.js (`src/lib/pdfText.ts`, versión `legacy` para iPhones viejos, cargada solo al usarla: grupo `pdfjs` en `vite.config.ts`). El PDF y su clave **no se guardan ni se suben**. Si el PDF tiene clave (muchas veces la cédula) la pide.
  - `src/lib/statement.ts` (con pruebas): lector genérico de líneas "fecha · descripción · montos". Con columna de saldo, el cambio de saldo dice si entró o salió; sin saldo (tarjeta), usa signo, "CR" y palabras (PAGO, ABONO, DEPÓSITO…). Lee saldo anterior y final y avisa si no suman (algo se leyó mal). `statementConcept` limpia la descripción.
  - `src/lib/reconcile.ts` (con pruebas): cuadra por monto exacto y fecha ±4 días; "Monto distinto" si es el mismo día (±2) con monto parecido (botón "Usar $X" corrige el gasto); el sueldo del mes (sin fecha, se toma el día 15) cuadra con un depósito ±25 días. Resultado: te faltó registrar (se agrega en un toque; ingresos y retiros de efectivo van desmarcados), monto distinto, está en Olivo y no en el banco (tocar para editar) y cuadran. En tarjetas, los pagos a la tarjeta no se comparan.
  - Se probó con PDFs inventados. Falta probarlo con estados de cuenta reales: si un banco se lee mal, pedir una captura del PDF (con datos tapados) y ajustar `statement.ts` con una prueba inventada parecida.
- **Gastos personales para el SRI** (Plan → Impuestos → "Gastos personales (SRI)", subpantalla `plan/sri`, `src/components/SriExpenses.tsx`):
  - Trae las **facturas electrónicas** (XML) del año: desde Gmail (`fetchInvoiceEmails` en `src/cloud/gmail.ts`: busca `filename:xml` y baja los adjuntos; los correos revisados se guardan en `importedEmails` con id `sri:<id>`) o subiendo los XML o el reporte TXT/CSV de "Comprobantes electrónicos recibidos" de SRI en línea. Todo se lee **en el teléfono**.
  - `src/lib/sriInvoice.ts` (con pruebas): `parseInvoiceXml` (con o sin `<autorizacion>`, ignora ambiente de pruebas y lo que no es factura), `parseSriReport` (columnas por encabezado; si no hay valor sin IVA usa el total y marca `approx`), `suggestRubro` (por palabras del proveedor y del detalle; si no sabe, queda "sin rubro"), `computeRebate` y `totalsByRubro`.
  - Las facturas a **consumidor final** (9999999999999) no cuentan. Los valores cuentan **sin IVA**. Al elegir rubro se puede aplicar a todas las del mismo RUC.
  - Tabla `invoices` (Dexie versión 5, en el respaldo y la sincronización). Cargas y discapacidad en `settings.sriCargas` y `settings.sriSpecial`.
  - Reglas en `SRI_YEARS`: 2026 con canasta básica de enero $821,80; tope 7, 9, 11, 14, 17 o 20 canastas según 0 a 5+ cargas (100 con discapacidad o enfermedad catastrófica); rebaja 18 %. **Cada enero** agregar el año nuevo con la canasta de enero (si falta, usa la última y avisa).
  - Al conectar Gmail desde aquí, si Google abre en la misma ventana, `connectGmail('plan/sri')` vuelve a esta pantalla (no a Ajustes).
  - Es un cálculo de ayuda: lo que vale es lo que tiene el SRI. Probado con facturas inventadas; falta probar con facturas reales.
- **Nombres con mayúscula**: `displayName` (`src/lib/account.ts`) muestra "Daniel" y "Maria" aunque el usuario o el nombre se escriban en minúscula (Inicio, pantalla de bloqueo, Ajustes, asesor).
- **Reglas de tarjetas en Ecuador** (`src/lib/bankRules.ts`): tope de consumo del BCE (16,77 % en 2026), plazos usuales, norma de tarjetas JPRFM-2026-048-T. **Revisar y actualizar** cada cierto tiempo.
- **Agente de inversión** (Plan → "Tu agente de inversión", `src/components/InvestAgent.tsx`, `src/lib/investAgent.ts` con pruebas): basado en reglas, sin IA de pago. Analiza al usuario (deudas caras, fondo de emergencia, cuotas, margen), Ecuador (tasas de pólizas vs inflación, riesgo país) y el mundo (Fed, inflación EE.UU., Tesoro, S&P 500). Da un veredicto: **primero** (ordena tu base), **espera** o **invierte** (con monto sugerido = 50 % del margen). Pestañas: Análisis, Aprende (orden correcto, opciones por riesgo, calculadora de interés compuesto), Apps (Investo/Fideval y MI FONDO/Fiducia invierten por ti en Ecuador; Interactive Brokers y Hapi para el mundo) y ¿Estafa? (lista de señales). Es educativo: **no** elige acciones sueltas ni promete ganancias, no se conecta a brokers ni invierte por el usuario (eso es regulado) y no usa enlaces de afiliados.
  - **Plan** (pestaña "Plan", `src/components/InvestPlan.tsx`, `src/lib/investPlan.ts` con pruebas): 3 preguntas (cuándo necesitas el dinero, qué harías si baja 20 %, experiencia) → perfil conservador, moderado o arriesgado (guardado en `settings.investProfile`). Reparte el monto del mes en póliza (bancos COSEDE), fondo en Ecuador (Investo, MI FONDO), letras del Tesoro (ETF SGOV) y bolsa mundial (ETF VT, VOO o VWRA) con porcentajes fijos por perfil. Plazo menor a 3 años: nada a la bolsa. Si la parte de afuera es poca, sugiere juntarla y mandarla cada N meses (unos $500). Consejos según el mercado (caída de la bolsa, Tesoro vs pólizas, tendencia de la Fed). No elige acciones sueltas (máximo 5 % si el usuario quiere probar). Si todavía no le toca invertir, muestra el plan con un ejemplo de $100.
  - Los datos del mercado están fijos en `MARKET` de `src/lib/market.ts` (con fuentes y fecha `asOf`). Si tienen más de 60 días, el agente deja de decir "invierte". Se actualizan **todos los días a las 17:43 (Ecuador)** con una tarea programada de Claude ("Actualizar mercado Olivo") que sigue la skill `.claude/skills/actualizar-mercado/SKILL.md`, corre `npm run check` y hace push a main solo si todo pasa. Si la tarea deja de correr, actualizarlos a mano con esa skill.
- **Avisos para ti** (Inicio, solo mes actual; `src/components/SmartAlerts.tsx`, `src/lib/smartAlerts.ts` con pruebas): pagos fijos próximos, cuotas altas o que bajan, metas, el veredicto del agente y alertas del mercado (riesgo país, caída de la bolsa, la Fed, datos viejos). Son avisos dentro de la app: notificaciones push reales necesitarían un servidor.
- **Ajustes:**
  - Cuenta (cambiar contraseña, pide la actual; cerrar sesión), seguridad, apariencia y volver a hacer el cuestionario.
  - Respaldo JSON y CSV.
  - Botón "Actualizar ahora" (`src/pwa/update.ts`). La app igual se actualiza sola al abrirse, al volver a primer plano y cada 30 min.
  - **Excel profesional** (`src/export/excel.ts`, exceljs cargado solo al exportar): 9 hojas con fórmulas.
- **Guía de instalación** (`src/components/InstallGuide.tsx`): pasos para Safari de iPhone, otros navegadores de iPhone, Android, Chrome/Edge en computadora (con botón "Instalar ahora"), Safari en Mac (Añadir al Dock) y Firefox.
- **Navegación tipo app del banco** (`src/components/nav.tsx`, `src/components/navContext.ts`): cada pestaña es un menú corto y cada parte abre su propia subpantalla con "← Atrás". La ruta va en la dirección: `#tab/sub` (por ejemplo `#plan/metas`). `useNav()` da `open(sub, tab?)`, `back()` y `goTo(tab)`. Al abrir se hace `pushState` (el botón atrás del navegador y el gesto funcionan) y al volver se recupera el lugar del scroll. Componentes: `SubPage`, `MenuGroup`, `MenuRow` (ícono, título, detalle, valor), `QuickAction`.
  - **Inicio**: círculo con la inicial (abre Ajustes), saldo disponible con "Puedes gastar $X al día", 4 accesos rápidos (Agregar gasto, Mis reportes, Mis metas, Invertir), alertas, "Avisos para ti" (2), "Para ti" (asesor, deudas, fondo, conciliar con el banco) y últimos 5 movimientos ("Hoy", "Ayer"). Subpantallas: `reportes` (Tu mes, regla, categorías, 6 meses, contra el mes anterior) y `asesor`.
  - **Gastos**: botón "Agregar" arriba, filas "Gastos fijos" (subpantalla `fijos`) y "Conciliar con el banco" (`conciliar`), filtros, buscador y lista.
  - **Deudas**: resumen, filas "Tu plan para salir" (`plan`, el simulador) y "Compras diferidas" (`diferidos`), y la lista de deudas.
  - **Plan**: neto del mes con el reparto, y menú: `ingresos`, `presupuesto`, `fondo`, `metas`, `invertir` (agente) y `sri` (gastos personales).
  - **Ajustes**: perfil, Cuenta (`cuenta`), Seguridad (`seguridad`), Importar de Gmail (hoja), Respaldo (`respaldo`), Apariencia (`apariencia`), cuestionario, Actualizar, Instalar la app y Privacidad.
  - Sin botón flotante "+": se agrega desde Inicio o Gastos (en computadora, "Registrar gasto" del menú lateral). Los avisos abren la pantalla exacta (`sub` en `smartAlerts.ts`).
- **Diseño compacto:**
  - En celular: barra de pestañas abajo.
  - En computadora (`lg`): menú lateral y contenido en 2 columnas.
- **Marca:** nombre "Olivo" y logo de una aceituna borgoña en forma de O (`src/components/icons.tsx` LogoMark y `public/favicon.svg`). Colores: verde oliva `#56652a`, borgoña `#7a1f2e`, negro `#151513`, blanco y crema `#f6f5f1`. Fuente Manrope.

## Tecnología

React 19, TypeScript, Vite 8 (rolldown), Tailwind 4, Dexie 4, Recharts 3, vite-plugin-pwa, Vitest, ESLint, @supabase/supabase-js, exceljs y pdfjs-dist.

```bash
npm install
npm run dev      # http://localhost:5173
npm run check    # tipos + lint + pruebas + build (debe pasar antes de cada push)
```

### Estructura

- `src/lib/`: lógica pura con pruebas (`*.test.ts`).
- `src/db/`: esquema Dexie, acciones y respaldo.
- `src/cloud/`: Supabase y sincronización.
- `src/security/`: bloqueo y Face ID.
- `src/pages/`: Inicio, Gastos, Deudas, Plan, Ajustes, Login, Onboarding.
- `src/components/`: interfaz.
- `src/export/`: Excel.

## Supabase

- Proyecto `kqiuezpsagqsnyldpabh`. La URL y la clave pública (publishable) están en `src/cloud/client.ts`; son públicas y está bien que estén en el repo.
- **Nunca** pedir ni usar la clave `service_role` o secret.
- El SQL de la tabla y las reglas RLS está en `supabase/schema.sql` (ya se ejecutó).
- En Authentication, "Confirm email" está **apagado** (las cuentas no necesitan correo real).
- Existen las cuentas `daniel` y `maria`. **No** borrarlas. Las contraseñas no se guardan aquí.
- Si la app se mueve a otro proyecto de Supabase:
  1. Ejecutar `supabase/schema.sql` en el nuevo proyecto.
  2. Apagar "Confirm email".
  3. Cambiar la URL y la clave publishable en `src/cloud/client.ts` (o en las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`).

## Reglas de seguridad

- Nunca guardar contraseñas del usuario en el repo, en archivos ni en memoria.
- Nunca poner el email ni datos personales del usuario en servicios externos.

## Pendiente

1. **Gmail: probar con correos reales.** Ya está configurado:
   - Proyecto de Google Cloud `olivo-517718` (Gmail API habilitada, consentimiento Externo en modo prueba, Daniel como usuario de prueba).
   - Cliente OAuth "Aplicación web" con origen `https://olivoapp.github.io` y redirección `https://olivoapp.github.io/`. Su id está en `src/cloud/gmail.ts`. El secreto del cliente no se usa ni se necesita.
   - Para probar en local habría que agregar `http://localhost:5173` y `http://localhost:5173/` en ese cliente.
   - Para que otra persona use Gmail, hay que agregarla como usuario de prueba en Google Auth Platform → Público.
   - `gmail.readonly` es un permiso restringido: sin verificar la app en Google, solo funciona para hasta 100 usuarios de prueba agregados a mano, y Google muestra un aviso de "app no verificada".
   - Probar con correos reales: los lectores se hicieron con capturas. Si algo sale mal leído, pedir captura y ajustar `bankEmails.ts`.
   - Ver si el débito mensual de la Cuenta Más manda su propio aviso; si es así, no debe duplicar el gasto fijo del ahorro.
2. Ejecutar `supabase/delete_account.sql` en Supabase (SQL Editor) para que funcione "Borrar mi cuenta".
3. Poner un correo de contacto/soporte en `public/privacidad.html` (Google y Apple lo piden).
4. Borrar en Supabase los usuarios de prueba `prueba-lock-*` si aún existen.
5. El README todavía describe la versión vieja ("Mis Finanzas", sin cuentas). Conviene actualizarlo.
