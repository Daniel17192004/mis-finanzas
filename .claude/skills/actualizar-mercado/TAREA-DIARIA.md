# Texto de la tarea programada "Actualizar mercado Olivo"

Horario: todos los días a las 17:43, hora de Ecuador (`CRON_TZ=America/Guayaquil 43 17 * * *`), en una sesión nueva cada vez.
Si se cambia de cuenta de Claude, crear la tarea de nuevo en claude.ai/code/routines con este texto:

---

Tarea diaria automática: actualizar los datos del mercado (Ecuador y mundo) de la app Olivo.

1. Trabaja en el repo GitHub olivoapp/olivoapp.github.io, rama main. Si no está en esta sesión, agrégalo con la herramienta add_repo (owner "olivoapp", repo "olivoapp.github.io", access "push"), clónalo como te indique y corre `npm install`.
2. Lee CLAUDE.md y sigue al pie de la letra la skill `.claude/skills/actualizar-mercado/SKILL.md`: busca en la web los datos más recientes y confirmados para cada campo de `MARKET` en `src/lib/market.ts` (tasas del BCE, inflación INEC, riesgo país, COSEDE, tasa de la Fed y su tendencia, inflación de EE.UU., Tesoro a 1 y 10 años, S&P 500: distancia al récord, rendimiento en el año y P/E). Nunca inventes cifras: cada número con su fuente en `sources`. Si un dato no se puede confirmar, deja el anterior.
3. Pon `asOf` con la fecha de hoy (zona America/Guayaquil) solo si confirmaste los datos hoy. Revisa también los productos del plan (`src/lib/investPlan.ts`), `INVEST_APPS` y `src/lib/bankRules.ts` solo si encuentras un cambio oficial.
4. Corre `npm run check`. Si una prueba falla porque cambió el mercado, ajusta la prueba para que siga probando la regla, no el número. Si no logras que pase, NO hagas push.
5. Si pasa, haz commit en main con un mensaje como "Mercado al AAAA-MM-DD" y push a origin main. Confirma que el deploy de GitHub Actions terminó bien.
6. Termina con un resumen corto en español: qué datos cambiaron y qué veredicto daría ahora el agente.

Reglas: no toques otros archivos; no crees PR; nunca uses datos personales del dueño ni de los usuarios; no agregues enlaces de afiliados; no agregues acciones sueltas ni prometas ganancias.
