# Mis Finanzas

App de finanzas personales para iPhone: presupuesto con la regla 70-20-10, gastos, plan para salir de deudas (avalancha o bola de nieve) y fondo de emergencia.

- **Privada:** sin cuentas, sin servidores. Todo se guarda en tu teléfono (IndexedDB).
- **Funciona sin internet:** es una PWA que se instala en la pantalla de inicio.
- **En dólares, formato de Ecuador:** `$1.234,56`.

---

## 1. Cómo correrla en tu computadora

Necesitas **Node.js 22** (o 20.19+). Descárgalo de <https://nodejs.org>.

```bash
npm install        # instala las dependencias (solo la primera vez)
npm run dev        # abre la app en http://localhost:5173
```

Otros comandos:

| Comando | Qué hace |
|---|---|
| `npm test` | Corre las pruebas unitarias (Vitest) |
| `npm run lint` | Revisa el código con ESLint |
| `npm run typecheck` | Revisa los tipos de TypeScript |
| `npm run build` | Genera la versión final en `dist/` |
| `npm run preview` | Sirve la versión final en http://localhost:4173 |
| `npm run check` | Todo lo anterior de una vez |

### Probarla en tu iPhone desde la computadora (misma red Wi-Fi)

```bash
npm run build
npx vite preview --host
```

Abre en Safari la dirección `http://192.168.x.x:4173` que aparece en la terminal. **Ojo:** así sirve para mirar, pero el modo sin internet solo funciona cuando la app está publicada con `https://` (paso 3).

---

## 2. Cómo instalarla en el iPhone

1. Publícala (paso 3) y abre la dirección `https://…` en **Safari**. Tiene que ser Safari, no Chrome.
2. Toca el botón **Compartir** (el cuadrado con la flecha hacia arriba).
3. Baja y toca **Agregar a pantalla de inicio**.
4. Ponle nombre (por defecto, "Finanzas") y toca **Agregar**.

Listo: se abre a pantalla completa como una app y funciona sin internet.

> **Importante sobre tus datos**
> - Los datos viven **dentro de la app instalada** en ese iPhone. Si la abres desde Safari normal, verás otra copia distinta (vacía).
> - Si borras la app de la pantalla de inicio, o borras los datos de Safari, **se pierden**.
> - Haz un respaldo de vez en cuando: **Plan → Respaldo → Descargar respaldo (JSON)** y guárdalo en iCloud Drive. Para recuperarlo: **Restaurar desde respaldo**.

---

## 3. Cómo publicarla gratis

### Opción A: Netlify Drop (la más fácil, sin cuentas de GitHub)

1. En tu computadora: `npm install` y luego `npm run build`.
2. Entra a <https://app.netlify.com/drop> (crea una cuenta gratis).
3. Arrastra la carpeta **`dist`** a la página.
4. Te da una dirección tipo `https://nombre-raro.netlify.app`. Puedes cambiarle el nombre en *Site configuration → Change site name*.

Para actualizar la app, repite el `npm run build` y arrastra `dist` otra vez en la sección *Deploys* de tu sitio.

### Opción B: Vercel o Netlify conectados a GitHub (se actualiza sola)

1. Sube esta carpeta a un repositorio en GitHub.
2. **Vercel:** <https://vercel.com/new> → importa el repositorio → **Deploy**. Detecta Vite solo; ya incluye `vercel.json`.
   **Netlify:** <https://app.netlify.com/start> → elige el repositorio → **Deploy**. Ya incluye `netlify.toml`.
3. Cada vez que subas cambios a GitHub, se publica la versión nueva sola.

Cuando publicas una versión nueva, la app del iPhone se actualiza sola la próxima vez que la abras con internet. Tus datos no se tocan.

---

## 4. Cómo se usa

| Pestaña | Para qué |
|---|---|
| **Inicio** | Neto, gastado, disponible y % gastado. Alertas, tu regla 70-20-10, dona por categoría, barras de 6 meses, deuda total y fecha de libertad. Con ‹ › navegas meses y comparas contra el anterior. |
| **Gastos** | Lista del mes con filtros por categoría. Toca un gasto para editarlo o borrarlo. Abajo, tus **gastos fijos**: se registran solos cada mes. |
| **Deudas** | Tus deudas, pagos, meses para terminar e interés total. Simulador "¿y si pago $X extra?" con avalancha contra bola de nieve y cuál atacar primero. |
| **Plan** | Sueldo, descuentos (IESS) e ingresos extra. Regla editable. Fondo de emergencia. Respaldo y CSV. Modo claro/oscuro. |
| **Botón +** | Registrar un gasto en segundos: monto, concepto (o toca una sugerencia), categoría y **Guardar**. |

### Reglas de cálculo

- **Neto** = sueldo bruto − descuentos + ingresos extra del mes.
- **Regla 70-20-10** sobre el neto. Las barras se ponen **rojas** si te pasas en necesidades o gustos. En **deudas y ahorro** pasarte es bueno: se pone verde y te felicita.
- **Alertas:** aviso amarillo desde el 80 % de una categoría, rojo si te pasas o si gastas más de lo que ganas.
- **Deudas:** interés mensual = tasa anual ÷ 12, sobre el saldo. Cada mes se suma el interés y se resta el pago. Si la cuota no cubre el interés, la app te avisa que esa deuda nunca se termina.
- **Avalancha:** el extra va primero a la tasa más alta (pagas menos interés). **Bola de nieve:** primero al saldo más chico (te motiva). En los dos, cuando terminas una deuda su cuota pasa a la siguiente. La app recomienda la avalancha si ahorra $10 o más (o te libera antes); si no, la bola de nieve.
- **Registrar un pago** baja el saldo y crea el gasto en "Deudas y ahorro". Borrar el pago lo revierte. Cuando te llegue el estado de cuenta, ajusta el saldo con **Editar** (el banco suma intereses).
- **Fondo de emergencia:** meta = meses (3 por defecto) × gasto esencial mensual. El gasto esencial es el promedio de tus necesidades de los últimos 3 meses, y nunca menos que tus gastos fijos de necesidad.
- **Gastos fijos:** al empezar cada mes se copian como gastos de ese mes. Si editas la copia de un mes, los demás meses no cambian. Si editas el gasto fijo, cambian los meses siguientes.
- Todos los montos se guardan en **centavos** (enteros) para evitar errores de redondeo.

---

## 5. Estructura del código

```
src/
├─ lib/          Lógica financiera pura + pruebas (money, income, budget, debts,
│                emergency, summary, months, validation, csv)
├─ db/           Dexie (IndexedDB): esquema, datos iniciales, gastos fijos,
│                operaciones, respaldo + pruebas con IndexedDB simulado
├─ hooks/        Consultas en vivo a la base de datos y tema
├─ components/   Interfaz reutilizable (hoja inferior, formularios, gráficos…)
├─ pages/        Inicio, Gastos, Deudas, Plan
└─ App.tsx       Navegación inferior, botón +, arranque
```

Stack: React 19 + TypeScript + Vite + Tailwind CSS 4 + Dexie + Recharts + vite-plugin-pwa. Pruebas: Vitest.
