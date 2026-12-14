---
name: actualizar-mercado
description: Actualiza los datos del mercado (Ecuador y mundo) que usa el agente de inversión de Olivo en src/lib/market.ts. Úsala cuando el dueño pida "actualizar el mercado", cuando los datos tengan más de 30 días o antes de publicar una versión.
---

# Actualizar los datos del mercado de Olivo

El agente de inversión (`src/lib/investAgent.ts`) y los avisos de Inicio (`src/lib/smartAlerts.ts`)
leen `MARKET` en `src/lib/market.ts`. Si `asOf` tiene más de 60 días, la app deja de decir "invierte".

## Pasos

1. Busca en la web (modo extended) el dato **más reciente y confirmado** de cada campo. Fuentes preferidas:
   - `ecuador.passiveRatePct`: tasa pasiva referencial del Banco Central del Ecuador (contenido.bce.fin.ec, tasas de interés).
   - `ecuador.shortDepositPct` / `longDepositPct`: tasas de depósitos a plazo por plazo (30–60 días y 361 días o más) del BCE.
   - `ecuador.inflationPct`: inflación anual del INEC (ecuadorencifras.gob.ec).
   - `ecuador.countryRisk` y `countryRiskPrev`: riesgo país (EMBI) del BCE; `Prev` es el dato de unas semanas antes, para la tendencia.
   - `ecuador.depositInsuranceUsd`: cobertura de COSEDE para bancos (cosede.gob.ec).
   - `world.fedRatePct` (tope del rango) y `fedTrend` ('sube' | 'baja' | 'estable'): última decisión de la Reserva Federal.
   - `world.usInflationPct`: IPC anual de EE.UU. (BLS).
   - `world.treasury1yPct` / `treasury10yPct`: curva del Tesoro de EE.UU.
   - `world.sp500FromHighPct` (negativo, % bajo el récord), `sp500YtdPct`, `sp500ForwardPe`.
2. Si dos fuentes no coinciden, usa la oficial. Si no hay dato confirmado, deja el anterior y dilo.
3. Cambia `asOf` a la fecha de hoy y actualiza `sources` con los enlaces usados.
4. Revisa los productos del plan de inversión en `src/lib/investPlan.ts` (función `buckets`): que los ETF (SGOV, VT, VOO, VWRA) sigan existiendo y sus costos sean los correctos. Revisa también `INVEST_APPS` (apps que aceptan residentes de Ecuador) y `src/lib/bankRules.ts`
   (tasa máxima de consumo del BCE y normas de tarjetas).
5. Corre `npm run check`. Las pruebas usan `MARKET` real: si alguna falla porque cambió el mercado
   (por ejemplo, la inflación ya supera a las pólizas), ajusta la prueba para que siga probando la regla, no el número.
6. Commit y push a `main`. Cuéntale al dueño, en español simple, qué cambió y qué dice ahora el agente.

## Reglas

- Nunca inventar cifras. Cada número debe tener una fuente en `sources`.
- El agente es educativo: no recomendar productos o acciones concretas, ni prometer ganancias.
- Olivo no recibe comisiones: no agregar enlaces de afiliados.
