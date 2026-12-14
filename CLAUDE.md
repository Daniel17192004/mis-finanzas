# Olivo: contexto para continuar el proyecto

Lee este archivo antes de tocar el código. Resume todo lo que se construyó y se decidió, para que cualquier sesión (de cualquier cuenta) pueda continuar.

## Sobre el dueño

- Daniel (GitHub: olivoapp; antes Daniel17192004), de Ecuador. Escribe en español, informal y muchas veces en mayúsculas. **Responde siempre en español**, simple y directo.
- No es programador: explícale los pasos en la app o en las webs (Supabase, GitHub) con lenguaje sencillo.
- Quiere que los cambios se publiquen solos: hacer commit y push a `main` está bien (GitHub Actions despliega). No crear PR salvo que lo pida.

## Qué es la app

**Olivo · Tu dinero en paz**: una app de finanzas personales (PWA) pensada sobre todo para iPhone, que también funciona en computadora.

- Publicada en https://olivoapp.github.io (repo `olivoapp/olivoapp.github.io`, rama `main`, workflow `.github/workflows/deploy.yml` hacia GitHub Pages).
- El link viejo (daniel17192004.github.io/mis-finanzas) ya no funciona.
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
  - Hay un cuestionario de bienvenida (Onboarding).
- **Cuentas y sincronización con Supabase:**
  - Iniciar sesión con usuario y contraseña. Internamente el email es `usuario@usuarios.misfinanzas.app`.
  - Cada cuenta guarda un JSON con todos sus datos en la tabla `user_data`, protegida con RLS.
  - Funciona sin internet: IndexedDB con Dexie, y sincroniza cuando vuelve la conexión.
- **Bloqueo "tipo app del banco"** (`src/security/`):
  - Face ID mediante WebAuthn (passkey de plataforma). Solo se pide al tocar el botón.
  - Pide Face ID o contraseña al reabrir la app, después de 1 minuto en segundo plano y después de 5 minutos sin uso.
  - Pantalla de privacidad en el selector de apps.
- **Ajustes:**
  - Cuenta, seguridad, apariencia y volver a hacer el cuestionario.
  - Respaldo JSON y CSV.
  - **Excel profesional** (`src/export/excel.ts`, exceljs cargado solo al exportar): 9 hojas con fórmulas.
- **Guía de instalación** (`src/components/InstallGuide.tsx`): pasos para Safari de iPhone, otros navegadores de iPhone, Android, Chrome/Edge en computadora (con botón "Instalar ahora"), Safari en Mac (Añadir al Dock) y Firefox.
- **Diseño compacto:**
  - En celular: barra de pestañas abajo.
  - En computadora (`lg`): menú lateral y contenido en 2 columnas.
- **Marca:** nombre "Olivo" y logo de una aceituna borgoña en forma de O (`src/components/icons.tsx` LogoMark y `public/favicon.svg`). Colores: verde oliva `#56652a`, borgoña `#7a1f2e`, negro `#151513`, blanco y crema `#f6f5f1`. Fuente Manrope.

## Tecnología

React 19, TypeScript, Vite 8 (rolldown), Tailwind 4, Dexie 4, Recharts 3, vite-plugin-pwa, Vitest, ESLint, @supabase/supabase-js y exceljs.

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

1. **Leer gastos desde Gmail** (las notificaciones de consumo del banco):
   - Hacen falta 2 o 3 capturas de esos correos y los nombres de los bancos, para escribir los lectores.
   - Requiere un proyecto en Google Cloud con OAuth y el permiso `gmail.readonly`. Es un permiso restringido: sin verificar la app en Google, solo funciona para hasta 100 usuarios de prueba agregados a mano.
   - La idea: un mensaje en la app que pida conectar el Gmail donde llegan las notificaciones, leer los correos de consumo y proponer los gastos.
2. Borrar en Supabase los usuarios de prueba `prueba-lock-*` si aún existen.
3. El README todavía describe la versión vieja ("Mis Finanzas", sin cuentas). Conviene actualizarlo.
