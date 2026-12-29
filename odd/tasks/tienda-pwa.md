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
- S12 Multi-size purchase: "cuando mi madre compra por ejemplo pantalones, compra por ejemplo 3 pantalones talla 14, 5 talla 13, 4 talla 12 asi para que ella anote mas rapido debe haber algo que le permita". "en caso de pantalones es seriado osea de una talla tal a talla tal con un precio ya establecido en casacas puedes elegir la talla, y paga por unidad ... todo lo que es de niño es seriado (busos, conjuntos, etc) lo que es para adolecentes o adultos no"; "cantidades que te da el vendedor puede variar"; "el precio ya establecido por la serie"; "depende del producto pero pon los botones desde 6 a 16 o para digitar o aumentar tallas". Design: one form = producto + línea (Niño: size buttons 6..16; Adulto: S, M, L, XL) + "+ otra" to type any size; tap size adds 1, −/+ steppers; linked "Precio por prenda" ⇄ "Total pagado" (typing one computes the other); one costo_unitario per purchase.
- S13 Guidance: "le enseñe por asi decirlo por si se confunde pueda guiarse pero que no aparezca mucho texto solo colores resaltantes y parpadeantes etc". Next field to fill has a slow coral pulse (no fast flashing, off under reduced motion); completed step turns green with a check; Guardar lights up only when ready.
- S14 Numeric keyboard: "los numeros como costo etc, aparezca en el teclado solo numeros" — money: type=text inputmode=decimal; quantities: inputmode=numeric; sizes are buttons.
- S15 Stock: "quiere ver los productos que tiene y cuantas unidades". Productos tab: each product with units per size; states ok / poco (1–2) / agotado (0). Stock = bought − sold, counted only from purchases registered in the app ("Contar solo desde ahora").
- S16 Product history: "en historial pueda ver un historial de producto por asi decirlo osea por producto" — product detail: stock per size, its purchases and sales, invested, sold, profit.
- S17 Sale from list: "Sí, elegir de la lista + costo automático": pick product, then a size in stock (shows units left), type price; costo = weighted average costo_unitario of that product+size. Plus "Otro producto" (free text, manual optional cost, not counted in stock) for items bought before the app.
- S18 Look: "las letras y los colores y el color de fondo sea mas amigable y como muestras el inicio sea mejor"; chosen "Cálido: crema y coral" (Fondo #FFF8F0, Principal #F0705A, Ventas #2E9E6B, Compras #4A8FD9, Gastos #F2A23A); rounded font Nunito bundled locally (fallback ui-rounded/system). Inicio: greeting, Te queda hoy, 3 big actions, low-stock alerts, today's movements; nav: Inicio, Productos, Resumen, Historial.
- S19 Hero color: "el color de Te queda hoy cambialo por otro color mas agradable y confortante". Parent decision: calm sage/mint teal gradient (light #b8e6d6 → #6cc3ab → #3f9f8a) with dark teal text #0f3b33 (contrast ≥ 4.5:1), keeping the depth effects (rings, glass chips); applies to every hero (Inicio and Resumen).
- S20 Capital: "que haya un apartado para ver si recuperaste el capital que invertiste y cual es la ganancia total". All-time card "Tu capital" in Resumen: invertido = Σ compras total; volvió = Σ ventas precio (cash in); progress ring recuperado% = min(vendido/invertido,1); text state "Te falta S/ X para recuperar" or "¡Recuperaste tu capital!" (+ S/ extra above it); ganancia total = Σ ganancia de ventas − Σ gastos (with note when ventas sin costo exist); mercadería que te queda valued at cost (Σ stock × costo from inventario). Pure function `capital(datos)` in docs/logica.js → {invertido, vendido, recuperado, falta, extra, porcentaje (0..100, integer), gananciaVentas, gastos, gananciaTotal, sinCosto, stockValor}; invertido 0 → porcentaje 0, falta 0.
- S21 Resumen layout: "en el apartado de resumen reorganiza todo denuevo que sea mejor a la vista y no uses grafico de barras otro mas agradable porfa". Order: period segmented control → period hero (Te queda) → 2×2 KPI tiles (Vendido, Ganancia, Gastos, Prendas vendidas) → "Tu capital" (S20, all-time, labelled as such) → "Cómo van tus ventas" smooth area/line chart (SVG curve + gradient fill, tap a point shows its values; same series as S11a) → "Cómo te pagan" donut chart with legend → "Lo que más se vende" ranked list (1–5 with colored rank badges and soft progress pills) → "Mercadería comprada". No bar charts anywhere.
- S9 Profit rule: daily net = sum of sale profits − gastos; compras are not subtracted (inventory investment shown separately).
- S22 Error correction: "se que mi madre de equivocas en poner precio o nombre o talla etc, para no ser tan engorroso todo" → "realiza los 4 puntos":
  - S22a Undo: after saving a venta/compra/gasto the success popup shows "Deshacer" for ~10 s; tapping it deletes that record (compra: its grupo) and reopens the same form prefilled with what was typed so she can fix it. Popup stays until 10 s or tap (no 1.8 s auto-close while Deshacer is offered).
  - S22b Edit: ✏️ button on each record in Historial and in the product ficha opens the same form prefilled (venta: product/size/price/cost/payment/date; compra: product, línea, sizes+quantities, precio por prenda; gasto: concepto/monto/payment/date); saving replaces the record (C3). Stock, profit, capital recalc from data.
  - S22c Rename product: in the ficha "✏️ Cambiar nombre" renames the product in all its compras and ventas at once (C3 renombrar); confirmation shows old → new.
  - S22d Prevention: in Compra, existing products appear as tappable chips (typing only for a new one; tapping fills prenda and línea). Price warning: when a venta price is unusual for that product (L.precioInusual) the price field turns orange with "¿Seguro?" — never blocks saving. Selling below cost keeps the existing red loss state. No "¿Confirmás?" dialog before saving.

## Tasks

- T1 S2,S3,S5,S7,S9 — backend `backend/Code.gs` (save/list/delete, PIN, validation) + tests — inline — commit: 9ca65d1
- T2 S1,S4,S5,S6,S9 — PWA `docs/` (moved from app/ for GitHub Pages) (forms, summary, history, manifest, service worker, icons) + logic tests — inline — commit: fbbb504
- T3 S7,S8 — `LEEME.md` install/deploy guide — inline — commit: 6db027a
- T1b verifier fixes (validation, plain-text cells, write lock) — inline — commit: aa9ee46 (native review approved, review-5b05d66ecc253606)
- T5 S11 — charts, popups, animations in `docs/` — worker (context backstop) — commit: 685470d
- T6 S12,S15,S16,S17 — backend multi-size purchases + logica stock/history (contract C1/C2) + tests — worker A — commit: 83799a1
- T7 S12–S18 — UI: forms, Productos, ficha, Inicio, theme (uses contract C2) — worker B — commit: 67585be
- T8 S19–S21 — hero color, capital card + logic, Resumen redesign without bars — worker — commit: 621588d
- T9 S22 — backend editar/renombrar + logica precioInusual (C3/C4) + tests — worker A — commit: pending
- T10 S22 — UI undo, edit, rename, chips, price warning (uses C3/C4) — worker B — commit: pending
- T4 S10,S1-S6 — redesign `docs/` UI + Efectivo/Yape — inline — commit: ea400a5

## Contracts (T6/T7)

- C1 Backend. Compras sheet columns: id, grupo, fecha, prenda, linea, talla, cantidad, costo_unitario, total, creado. `guardar` tipo compras datos: {fecha, prenda, linea: 'nino'|'adulto', tallas: [{talla, cantidad}], precio_unitario?, total?} — tallas 1..30 items, talla text required ≤15 chars, unique (case-insensitive), cantidad integer ≥1; exactly one of precio_unitario/total required (>0); costo_unitario = precio_unitario or round2(total / Σcantidad); one row per talla sharing a new grupo uuid, row total = round2(costo_unitario × cantidad). Response {ok, grupo, registros: [rows]}. `borrar` tipo compras id=<grupo> deletes all rows of that grupo (error 'No se encontró el registro' if none). Ventas and gastos unchanged. All writes under the existing lock; rejected input writes nothing.
- C2 docs/logica.js (exported on Logica):
  - `claveProducto(nombre)` → trimmed, lowercase, inner spaces collapsed.
  - `ordenarTallas(tallas)` → new array: numeric ascending, then XS,S,M,L,XL,XXL, then the rest alphabetical.
  - `inventario(datos)` → products from compras, sorted by nombre: {clave, nombre, linea, stock, comprado, vendido, invertido, vendidoMonto, ganancia, tallas: [{talla, comprado, vendido, stock, costo, estado}]}; venta counts for product+talla when claveProducto(prenda) and talla (case-insensitive) match a purchase; estado 'agotado' (stock ≤ 0), 'poco' (1–2), 'ok'; costo = weighted average costo_unitario of that product+talla; nombre = last purchase's spelling; ventas of unknown products are ignored here.
  - `costoDe(datos, nombre, talla)` → weighted average cost or null.
  - `alertasStock(datos)` → [{clave, nombre, talla, stock, estado}] for estado poco/agotado, stock ascending.
  - `historial(datos)` → as before, but compras rows sharing grupo merge into one entry {tipo_registro:'compras', id: grupo, grupo, fecha, prenda, linea, tallas:[{talla, cantidad}] (ordenarTallas), cantidad: Σ, total: Σ, costo_unitario, creado}.
  - `historialProducto(datos, clave)` → historial entries (ventas and merged compras) of that product.
  - `resumen` unchanged.
- C3 Backend (add to Code.gs; PIN, lock, validation, plain-text cells as today; rejected input writes nothing):
  - `editar` tipo ventas|gastos, id=<row id>, datos as for guardar → validate with the same rules, overwrite that row in place keeping id and creado → {ok, registro}. Unknown id → 'No se encontró el registro'.
  - `editar` tipo compras, id=<grupo>, datos in C1 shape → validate like guardar compras; replace all rows of that grupo with the new rows (same grupo, original creado) → {ok, grupo, registros}. Unknown grupo → 'No se encontró el registro'.
  - `renombrar` datos {de, a}: `a` required text ≤60 (same texto rules); every Compras and Ventas row whose claveProducto(prenda) equals claveProducto(de) gets prenda = a → {ok, cambiados: <rows changed>}. None matched → 'No se encontró el producto'. Implement claveProducto equivalently in Code.gs (trim, lowercase, collapse spaces).
- C4 docs/logica.js: `precioInusual(datos, nombre, precio)` → true when the product (claveProducto) has ≥3 past ventas with precio and the new precio is > 2.5× or < 0.4× their median; false otherwise (also for empty/invalid precio).

## Log

- L1 (user, original): "tengo una pequeña tienda donde una ia me dio un resumen esto, pero quiero hacer algo simple un sistema web simplisimo para poder desplegar sin coste porque los datos seran pocos ayudame a analizar esto completamente: ... Para llevar las cuentas, tu idea es que en cada venta ella anote qué prenda vendió, cuánto le costó, a cuánto la vendió y cuánto ganó, con la opción de agregar el tipo de prenda y la talla. En las compras de mercadería se registraría la prenda, la talla, la cantidad y el total pagado, y en los gastos cosas como el pasaje o el menú. Todo se usaría solo los días que sale a vender (lunes, miércoles, viernes y/o sábado) y tendría que ser simple, porque a ella se le complica un poco."
- L2 decisions: internet "Sí, casi siempre"; who sees "Ella y yo"; cost "Lo escribe ella (simple)"; extras "metodi de pago opcional".
- L3 (user): "pero hay alguna manera de que sea todo web? osea descargar un instalador en su celular donde lla abrira y sera la pagina web donde el formulario tambien este ahi  y pueda ver el resumen de todo"
- L4 (user): "listo pero donde iran los datos y donde se desplegara todo"
- L5 (user): "pero en vez de google shets sea en web osea un html y el formulario tambien" → explained HTML cannot share data alone; user chose "Google Sheets escondido (recomendado)".
- L6 verify: S1-S9 pass, no blockers; medium/low defects fixed in aa9ee46.
- L7 (user): "el frontent mejorao que sea profecional , y que sea agradable el ux/ui"
- L8 (user): "que metodo de pago sea efectivo  yape solo esos 2 opcionales"
- L10 (user): requirements S12–S18 ("listo ahora tengo algunos requerimientos, cuando mi madre compra ... analiza todo"); decisions: sale from list + costo automático; "Contar solo desde ahora"; "Cálido: crema y coral"; seriado answers quoted in S12.
- L11 (user): "ejecutalo y pon datos temporales para ver como va quedando el sistema" — approved plan incl. "Otro producto".
- L12 (user): "los colores lo veo muy simple , mejora el efecto de los colores de los cuadros etc" → depth layer 770c2a6.
- L13 (user): "listo el color de Te queda hoy cambialo por otro color mas agradable y confortante, ademas de que haya un apartado para ver si recuperaste el capital que invertiste y cual es la ganancia total , en el apartado de resumen reorganiza todo denuevo que sea mejor a la vista y no uses grafico de barras otro mas agradable porfa"
- L14 (user): "lo de como van tus ventas cambiemos de grafico se ve feo ademas del color vendido en rojo no cuadra , opciones de grafico, ademas de que en productos los productos agotados se oculten y que solo aparezcan los que hay unidades , y que en inicio "se estan acabando" eliminalo"; chose "Calendario de colores" and Vendido "Azul suave" (ganancia verde). Done: 839558f (hide sold-out, remove alerts), calendar commit after it.
- L15 (user): "realiza los 4 puntos" (undo, edit, rename, prevention) after asking for a recommendation: "se que mi madre de equivocas en poner precio o nombre o talla etc, para no ser tan engorroso todo". Project now lives in proy_m/tienda (GitHub Mordekayw/tienda, Pages live at https://mordekayw.github.io/tienda/).
- L9 (user): "tambien apuedes aumentar graficos simples o algo que ayude visualmente o mas cosas ,ventanas emergentes, animaiones etc  que sea agradable"
