# Tienda PWA — cuentas de ventas, compras y gastos

Installable web app (PWA) on GitHub Pages for a small clothing seller; data stored in a hidden
Google Sheet via an Apps Script web app. Free to deploy, very simple for the seller.

## Specs

- S1 Ventas: "en cada venta ella anote qué prenda vendió, cuánto le costó, a cuánto la vendió y cuánto ganó, con la opción de agregar el tipo de prenda y la talla". Ganancia is computed (precio − costo), never typed; costo is optional ("Lo escribe ella (simple)"); a sale without costo is shown as "ganancia sin calcular", not counted as profit.
- S2 Compras: "En las compras de mercadería se registraría la prenda, la talla, la cantidad y el total pagado". Cost per unit = total ÷ cantidad is shown as reference.
- S3 Gastos: "en los gastos cosas como el pasaje o el menú".
- S4 Simplicity: "Todo se usaría solo los días que sale a vender (lunes, miércoles, viernes y/o sábado) y tendría que ser simple, porque a ella se le complica un poco." Date defaults to today; no weekday restriction.
- S5 Payment method: "metodi de pago opcional" (ventas and gastos); "que metodo de pago sea efectivo  yape solo esos 2 opcionales".
- S6 Installable web: "descargar un instalador en su celular donde lla abrira y sera la pagina web donde el formulario tambien este ahi  y pueda ver el resumen de todo". PWA, summary for hoy/semana/mes/todo plus history with delete.
- S7 Data: "Google Sheets escondido (recomendado)" — both users only use the web app; the sheet is storage/backup. "Ella y yo" see the data; protected by a PIN.
- S8 Free deploy: "un sistema web simplisimo para poder desplegar sin coste porque los datos seran pocos". App on GitHub Pages, backend Apps Script.
- S10 Professional UI: "el frontent mejorao que sea profecional , y que sea agradable el ux/ui".
- S11 Visuals: "tambien apuedes aumentar graficos simples o algo que ayude visualmente o mas cosas ,ventanas emergentes, animaiones etc  que sea agradable". Parent design decisions (no chart library, plain SVG/CSS, no network):
  - S11a Resumen: bar chart "Ventas por día" for the selected period (hoy and semana: the 7 days Mon–Sun of the current week; mes: each day of the month; todo: last 12 months by month). Bars = total vendido, with ganancia shown as an inner/overlay bar; tapping a bar shows its values.
  - S11b Resumen: "Lo que más se vende" — top 5 prendas by number of sales in the period, horizontal bars with count and total.
  - S11c Resumen: "Cómo te pagan" — Efectivo vs Yape vs Sin indicar split bar with amounts for ventas in the period.
  - S11d Popups: after saving, an animated success popup (check mark) that states what was saved and, for a sale with cost, the ganancia; auto-closes ~1.8s or on tap. Delete keeps the existing confirm dialog, animated.
  - S11e Animations: hero amount counts up when it changes; bars grow in; view changes fade/slide; form slides up; list items fade in; buttons press feedback. All disabled under prefers-reduced-motion.
  - Pure aggregation lives in docs/logica.js with node tests; empty states when the period has no data.
- S9 Profit rule: daily net = sum of sale profits − gastos; compras are not subtracted (inventory investment shown separately).

## Tasks

- T1 S2,S3,S5,S7,S9 — backend `backend/Code.gs` (save/list/delete, PIN, validation) + tests — inline — commit: 9ca65d1
- T2 S1,S4,S5,S6,S9 — PWA `docs/` (moved from app/ for GitHub Pages) (forms, summary, history, manifest, service worker, icons) + logic tests — inline — commit: fbbb504
- T3 S7,S8 — `LEEME.md` install/deploy guide — inline — commit: 6db027a
- T1b verifier fixes (validation, plain-text cells, write lock) — inline — commit: aa9ee46 (native review approved, review-5b05d66ecc253606)
- T5 S11 — charts, popups, animations in `docs/` — worker (context backstop) — commit: 685470d
- T4 S10,S1-S6 — redesign `docs/` UI + Efectivo/Yape — inline — commit: ea400a5

## Log

- L1 (user, original): "tengo una pequeña tienda donde una ia me dio un resumen esto, pero quiero hacer algo simple un sistema web simplisimo para poder desplegar sin coste porque los datos seran pocos ayudame a analizar esto completamente: ... Para llevar las cuentas, tu idea es que en cada venta ella anote qué prenda vendió, cuánto le costó, a cuánto la vendió y cuánto ganó, con la opción de agregar el tipo de prenda y la talla. En las compras de mercadería se registraría la prenda, la talla, la cantidad y el total pagado, y en los gastos cosas como el pasaje o el menú. Todo se usaría solo los días que sale a vender (lunes, miércoles, viernes y/o sábado) y tendría que ser simple, porque a ella se le complica un poco."
- L2 decisions: internet "Sí, casi siempre"; who sees "Ella y yo"; cost "Lo escribe ella (simple)"; extras "metodi de pago opcional".
- L3 (user): "pero hay alguna manera de que sea todo web? osea descargar un instalador en su celular donde lla abrira y sera la pagina web donde el formulario tambien este ahi  y pueda ver el resumen de todo"
- L4 (user): "listo pero donde iran los datos y donde se desplegara todo"
- L5 (user): "pero en vez de google shets sea en web osea un html y el formulario tambien" → explained HTML cannot share data alone; user chose "Google Sheets escondido (recomendado)".
- L6 verify: S1-S9 pass, no blockers; medium/low defects fixed in aa9ee46.
- L7 (user): "el frontent mejorao que sea profecional , y que sea agradable el ux/ui"
- L8 (user): "que metodo de pago sea efectivo  yape solo esos 2 opcionales"
- L9 (user): "tambien apuedes aumentar graficos simples o algo que ayude visualmente o mas cosas ,ventanas emergentes, animaiones etc  que sea agradable"
