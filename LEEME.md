# Mi Tienda — cuentas de ventas, compras y gastos

App para el celular (se instala como una app) donde se anotan **ventas**, **compras de mercadería** y
**gastos**, y se ve el **resumen** de hoy, la semana, el mes o todo.

Costo: **$0**. Solo necesitás una cuenta de Google y una de GitHub.

```
Celular (app instalada) ──► GitHub Pages (la app: pantallas) 
        │
        └──► Apps Script (tu Google) ──► Google Sheets (tu Drive: acá viven los datos)
```

| Carpeta | Qué es |
|---|---|
| `docs/` | La app (lo que se publica en GitHub Pages). |
| `backend/Code.gs` | El script que guarda los datos en la planilla. |
| `test/` | Pruebas automáticas (`npm test`). |

---

## Paso 1 — Crear la planilla y el script (Google)

1. Entrá a <https://sheets.new> y ponele un nombre, por ejemplo `Tienda - Cuentas`.
2. Menú **Extensiones → Apps Script**.
3. Borrá todo lo que aparece en el editor, pegá el contenido de `backend/Code.gs` y tocá **Guardar** (💾).
4. A la izquierda, **Configuración del proyecto** (⚙️):
   - En **Zona horaria**, elegí la de tu país.
   - Abajo, en **Propiedades del script → Agregar propiedad**:
     - Propiedad: `PIN`
     - Valor: el PIN que van a usar (recomendado: **6 números o más**, por ejemplo `482915`).
   - **Guardar**.

> Las hojas `Ventas`, `Compras` y `Gastos` se crean solas con el primer uso.

## Paso 2 — Publicar el script

1. Arriba a la derecha: **Implementar → Nueva implementación**.
2. En el engranaje de "Tipo", elegí **Aplicación web**.
3. Configurá:
   - **Ejecutar como:** Yo
   - **Quién tiene acceso:** Cualquier usuario
4. **Implementar**. Google pide permisos:
   - **Autorizar acceso** → elegí tu cuenta.
   - Si aparece "Google no verificó esta app": **Configuración avanzada → Ir a … (no seguro)** → **Permitir**.
     Es normal: la "app" es tu propio script.
5. Copiá la **URL de la aplicación web** (termina en `/exec`).

> "Cualquier usuario" significa que la dirección responde a cualquiera, pero **sin el PIN no lee ni
> escribe nada**. Después de 10 PIN incorrectos se bloquea 10 minutos.

## Paso 3 — Configurar la app

Abrí `docs/config.js` y cambiá:

```js
API_URL: 'PEGAR_AQUI_LA_URL_DEL_SCRIPT',   // ← pegá la URL del paso 2
NOMBRE: 'Mi Tienda',                       // ← nombre que aparece arriba
MONEDA: 'S/',                              // ← símbolo de tu moneda
METODOS_PAGO: ['Efectivo', 'Yape'],
```

Si querés que el ícono instalado diga otro nombre, cambiá también `name` y `short_name` en
`docs/manifest.json`.

## Paso 4 — Publicar la app (GitHub Pages)

1. Creá una cuenta en <https://github.com> (si no tenés).
2. **New repository** → nombre `tienda` → **Public** → **Create repository**.
3. Tocá **uploading an existing file** y arrastrá la carpeta **`docs`** completa (y si querés, el resto
   del proyecto). **Commit changes**.
4. En el repositorio: **Settings → Pages**:
   - **Source:** Deploy from a branch
   - **Branch:** `main` y carpeta **`/docs`** → **Save**.
5. En 1–2 minutos aparece la dirección: `https://TU-USUARIO.github.io/tienda/`.

> El repositorio es público: se ve el código y la URL del script, **no los datos** (esos están en tu
> planilla y piden PIN).

## Paso 5 — Instalarla en el celular

Mandale el link por WhatsApp. En su celular:

- **Android (Chrome):** abrir el link → menú **⋮** → **Instalar app** (o "Agregar a pantalla principal").
- **iPhone (Safari):** abrir el link → **Compartir** → **Agregar a inicio**.

Queda el ícono 🛍️. La primera vez pide el PIN; después lo recuerda.
Vos abrís **el mismo link** en tu celular o computadora y ves lo mismo.

---

## Cómo se usa

- **🛍️ Vendí:** qué vendió, a cuánto y (si sabe) cuánto le costó. La ganancia se calcula sola.
  En "Más datos" van talla, tipo de prenda, cómo le pagaron y la fecha.
- **📦 Compré:** prenda, talla, cantidad y total pagado. Muestra cuánto costó cada una
  (sirve para saber el costo cuando la venda).
- **🚌 Gasté:** pasaje, menú, etc., y el monto.
- **📊 Resumen:** Hoy / Semana / Mes / Todo.
- **📋 Historial:** todo lo anotado; **Borrar** si se equivocó.

### Cómo se calcula "Te queda"

```
Te queda = ganancia de las ventas − gastos
```

- Las **compras de mercadería no se restan** ahí (ya están dentro del costo de cada venta); se
  muestran aparte como "Mercadería comprada".
- Una venta **sin costo** cuenta en "Vendiste" pero **no en la ganancia** (aparece el aviso
  "ganancia sin calcular").

## Ver o respaldar los datos

Abrí la planilla desde tu Google Drive. **Archivo → Descargar → Microsoft Excel** para una copia.
No cambies los nombres de las hojas ni de las columnas.

## Cambiar algo después

- **Cambié `Code.gs`:** en Apps Script, **Implementar → Gestionar implementaciones → ✏️ → Versión:
  Nueva versión → Implementar**. La URL no cambia.
- **Cambié la app (`docs/`):** volvé a subir los archivos a GitHub. El celular toma la versión
  nueva al abrirla con internet (a veces hace falta cerrarla y abrirla una segunda vez).
- **Cambiar el PIN:** editá la propiedad `PIN` en Apps Script. En los celulares: Resumen →
  **Cerrar sesión** y entrar con el nuevo.

## Problemas comunes

| Mensaje | Qué hacer |
|---|---|
| "Falta configurar API_URL en config.js" | Paso 3. |
| "No se pudo conectar…" | Sin internet, o la URL está mal copiada (tiene que terminar en `/exec`). |
| "Falta configurar el PIN en el script" | Paso 1.4. |
| "PIN incorrecto" | Revisá el PIN en Propiedades del script. |
| "Demasiados intentos…" | Esperá 10 minutos. |

## Pruebas (para quien programa)

```
npm test
```

Requiere Node.js 22 o más nuevo. Prueba el script con servicios de Google simulados y los cálculos
del resumen.
