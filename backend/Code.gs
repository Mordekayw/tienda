/**
 * Tienda — backend (Google Apps Script).
 * Stores sales, purchases and expenses in the sheets of this spreadsheet.
 * Setup: see LEEME.md (Script property "PIN" + deploy as web app).
 */

const COLUMNAS = {
  ventas: ['id', 'fecha', 'prenda', 'tipo', 'talla', 'costo', 'precio', 'ganancia', 'metodo_pago', 'creado'],
  compras: ['id', 'grupo', 'fecha', 'prenda', 'linea', 'talla', 'cantidad', 'costo_unitario', 'total', 'creado'],
  gastos: ['id', 'fecha', 'concepto', 'monto', 'metodo_pago', 'creado'],
};
const NOMBRE_HOJA = { ventas: 'Ventas', compras: 'Compras', gastos: 'Gastos' };
const MAX_TALLAS = 30;
const MAX_FALLOS = 10;
const BLOQUEO_SEGUNDOS = 600;

function doPost(e) {
  let respuesta;
  try {
    respuesta = procesar(JSON.parse(e.postData.contents));
  } catch (err) {
    respuesta = { ok: false, error: err.message || 'Error inesperado' };
  }
  return ContentService.createTextOutput(JSON.stringify(respuesta))
    .setMimeType(ContentService.MimeType.JSON);
}

function procesar(p) {
  verificarPin(p.pin);
  switch (p.accion) {
    case 'verificar': return { ok: true };
    case 'listar': return { ok: true, datos: listarTodo() };
    case 'guardar': return conBloqueo(function () {
      const tipo = validarTipo(p.tipo);
      if (tipo === 'compras') {
        const compra = guardarCompra(p.datos || {});
        return { ok: true, grupo: compra.grupo, registros: compra.registros };
      }
      return { ok: true, registro: guardar(tipo, p.datos || {}) };
    });
    case 'borrar': return conBloqueo(function () {
      borrar(validarTipo(p.tipo), String(p.id || ''));
      return { ok: true };
    });
    case 'editar': return conBloqueo(function () {
      const tipo = validarTipo(p.tipo);
      if (tipo === 'compras') {
        const compra = editarCompra(String(p.id || ''), p.datos || {});
        return { ok: true, grupo: compra.grupo, registros: compra.registros };
      }
      return { ok: true, registro: editar(tipo, String(p.id || ''), p.datos || {}) };
    });
    case 'renombrar': return conBloqueo(function () {
      return { ok: true, cambiados: renombrar(p.datos || {}) };
    });
    default: throw new Error('Acción inválida');
  }
}

function verificarPin(pin) {
  const correcto = PropertiesService.getScriptProperties().getProperty('PIN');
  if (!correcto) throw new Error('Falta configurar el PIN en el script');
  const cache = CacheService.getScriptCache();
  const fallos = Number(cache.get('fallos') || 0);
  if (fallos >= MAX_FALLOS) throw new Error('Demasiados intentos. Esperá 10 minutos.');
  if (String(pin || '') !== correcto) {
    cache.put('fallos', String(fallos + 1), BLOQUEO_SEGUNDOS);
    throw new Error('PIN incorrecto');
  }
}

// Serializes writes so a delete never removes a row shifted by another write.
function conBloqueo(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function validarTipo(tipo) {
  if (typeof tipo !== 'string' || !Object.prototype.hasOwnProperty.call(COLUMNAS, tipo)) throw new Error('Tipo inválido');
  return tipo;
}

// ---------- validation ----------

function texto(d, campo, requerido, max) {
  const crudo = d[campo];
  const v = typeof crudo === 'string' || typeof crudo === 'number'
    ? String(crudo).trim().slice(0, max || 60) : '';
  if (requerido && !v) throw new Error('Falta: ' + campo);
  return v;
}

function numero(d, campo, opciones) {
  const o = opciones || {};
  const crudo = typeof d[campo] === 'string' ? d[campo].trim() : d[campo];
  if (crudo == null || crudo === '') {
    if (o.opcional) return null;
    throw new Error(campo + ' ' + mensajeNumero(o));
  }
  const forma = typeof crudo === 'number' || (typeof crudo === 'string' && /^\d+(\.\d+)?$/.test(crudo));
  const n = forma ? Math.round(Number(crudo) * 100) / 100 : NaN;
  const valido = isFinite(n) && n <= 1e9 && (o.cero ? n >= 0 : n > 0) && (!o.entero || Number.isInteger(n));
  if (!valido) throw new Error(campo + ' ' + mensajeNumero(o));
  return n;
}

function mensajeNumero(o) {
  if (o.entero) return 'debe ser un número entero mayor que 0';
  return o.cero ? 'debe ser un número mayor o igual a 0' : 'debe ser un número mayor que 0';
}

function fecha(d) {
  const v = String(d.fecha || '');
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const f = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!f || +m[1] < 2000 || f.getUTCDate() !== +m[3] || f.getUTCMonth() !== +m[2] - 1) throw new Error('Fecha inválida');
  return v;
}

function construir(tipo, d) {
  if (tipo === 'ventas') {
    const costo = numero(d, 'costo', { opcional: true, cero: true });
    const precio = numero(d, 'precio');
    return {
      fecha: fecha(d), prenda: texto(d, 'prenda', true), tipo: texto(d, 'tipo'),
      talla: texto(d, 'talla', false, 15), costo: costo, precio: precio,
      ganancia: costo == null ? null : Math.round((precio - costo) * 100) / 100,
      metodo_pago: texto(d, 'metodo_pago', false, 30),
    };
  }
  return {
    fecha: fecha(d), concepto: texto(d, 'concepto', true), monto: numero(d, 'monto'),
    metodo_pago: texto(d, 'metodo_pago', false, 30),
  };
}

// One purchase = one row per talla, all sharing the same fecha, prenda, linea and costo_unitario.
function construirCompra(d) {
  const f = fecha(d);
  const prenda = texto(d, 'prenda', true);
  if (d.linea !== 'nino' && d.linea !== 'adulto') throw new Error('Línea inválida');
  if (!Array.isArray(d.tallas) || d.tallas.length < 1) throw new Error('Falta: tallas');
  if (d.tallas.length > MAX_TALLAS) throw new Error('Máximo ' + MAX_TALLAS + ' tallas');
  const vistas = {};
  const tallas = d.tallas.map(function (t) {
    const item = t && typeof t === 'object' ? t : {};
    const talla = texto(item, 'talla', true, 16);
    if (talla.length > 15) throw new Error('talla debe tener hasta 15 caracteres');
    const clave = talla.toLowerCase();
    if (vistas[clave]) throw new Error('Talla repetida: ' + talla);
    vistas[clave] = true;
    return { talla: talla, cantidad: numero(item, 'cantidad', { entero: true }) };
  });
  const unitario = numero(d, 'precio_unitario', { opcional: true });
  const total = numero(d, 'total', { opcional: true });
  if (unitario == null && total == null) throw new Error('Falta: precio_unitario o total');
  if (unitario != null && total != null) throw new Error('Indicá solo uno: precio_unitario o total');
  const piezas = tallas.reduce(function (suma, t) { return suma + t.cantidad; }, 0);
  const costo = unitario != null ? unitario : Math.round((total / piezas) * 100) / 100;
  return tallas.map(function (t) {
    return {
      fecha: f, prenda: prenda, linea: d.linea, talla: t.talla, cantidad: t.cantidad,
      costo_unitario: costo, total: Math.round(costo * t.cantidad * 100) / 100,
    };
  });
}

// A leading apostrophe makes Sheets keep text as typed: "=IMPORTXML(...)" is not run as a
// formula and a size like "2-4" is not turned into a date. Sheets hides the apostrophe.
function celda(v) {
  if (v == null) return '';
  return typeof v === 'string' && v !== '' ? "'" + v : v;
}

// ---------- storage ----------

function hoja(tipo) {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  let h = libro.getSheetByName(NOMBRE_HOJA[tipo]);
  if (!h) {
    h = libro.insertSheet(NOMBRE_HOJA[tipo]);
    h.appendRow(COLUMNAS[tipo]);
  }
  return h;
}

function escribir(tipo, registro) {
  hoja(tipo).appendRow(COLUMNAS[tipo].map(function (c) { return celda(registro[c]); }));
}

function guardar(tipo, datos) {
  const registro = construir(tipo, datos);
  registro.id = Utilities.getUuid();
  registro.creado = new Date().toISOString();
  escribir(tipo, registro);
  return registro;
}

// Validates everything first, so a rejected purchase writes nothing.
function guardarCompra(datos) {
  const filas = construirCompra(datos);
  const grupo = Utilities.getUuid();
  const creado = new Date().toISOString();
  const registros = filas.map(function (fila) {
    return Object.assign({ id: Utilities.getUuid(), grupo: grupo }, fila, { creado: creado });
  });
  registros.forEach(function (r) { escribir('compras', r); });
  return { grupo: grupo, registros: registros };
}

function listarTodo() {
  const zona = Session.getScriptTimeZone();
  const datos = {};
  Object.keys(COLUMNAS).forEach(function (tipo) {
    const filas = hoja(tipo).getDataRange().getValues().slice(1);
    datos[tipo] = filas.filter(function (f) { return f[0]; }).map(function (f) {
      const r = {};
      COLUMNAS[tipo].forEach(function (c, i) {
        let v = f[i];
        if (Object.prototype.toString.call(v) === '[object Date]') v = c === 'fecha' ? Utilities.formatDate(v, zona, 'yyyy-MM-dd') : v.toISOString();
        r[c] = v === '' || v == null ? null : v;
      });
      return r;
    });
  });
  return datos;
}

// Same product key as docs/logica.js claveProducto: trimmed, lowercase, inner spaces collapsed.
function claveProducto(nombre) {
  return String(nombre == null ? '' : nombre).trim().toLowerCase().replace(/\s+/g, ' ');
}

function comoTexto(v) {
  return Object.prototype.toString.call(v) === '[object Date]' ? v.toISOString() : v;
}

// Validates first, then overwrites the row in place keeping its id and creado.
function editar(tipo, id, datos) {
  const registro = construir(tipo, datos);
  const h = hoja(tipo);
  const filas = h.getDataRange().getValues();
  const cols = COLUMNAS[tipo];
  for (let i = 1; i < filas.length; i++) {
    if (!id || String(filas[i][0]) !== id) continue;
    registro.id = id;
    registro.creado = comoTexto(filas[i][cols.indexOf('creado')]);
    h.getRange(i + 1, 1, 1, cols.length).setValues([cols.map(function (c) { return celda(registro[c]); })]);
    return registro;
  }
  throw new Error('No se encontró el registro');
}

// Validates first, then replaces all rows of the purchase, keeping grupo and creado.
// New rows are written before the old ones are removed, so a failed write never loses the purchase.
function editarCompra(grupo, datos) {
  const nuevas = construirCompra(datos);
  const h = hoja('compras');
  const filas = h.getDataRange().getValues();
  const col = COLUMNAS.compras.indexOf('grupo');
  const indices = [];
  for (let i = 1; i < filas.length; i++) if (grupo && String(filas[i][col]) === grupo) indices.push(i);
  if (!indices.length) throw new Error('No se encontró el registro');
  const creado = comoTexto(filas[indices[0]][COLUMNAS.compras.indexOf('creado')]);
  const registros = nuevas.map(function (fila) {
    return Object.assign({ id: Utilities.getUuid(), grupo: grupo }, fila, { creado: creado });
  });
  let escritas = 0;
  try {
    registros.forEach(function (r) { escribir('compras', r); escritas++; });
  } catch (err) {
    // roll back the new rows already appended (they are the last ones), keep the originals
    const ultima = filas.length + escritas;
    for (let k = 0; k < escritas; k++) h.deleteRow(ultima - k);
    throw err;
  }
  for (let k = indices.length - 1; k >= 0; k--) h.deleteRow(indices[k] + 1);
  return { grupo: grupo, registros: registros };
}

// Renames a product in every Compras and Ventas row; returns how many rows changed.
function renombrar(d) {
  const nuevo = texto(d, 'a', true);
  const clave = claveProducto(d.de);
  let cambiados = 0;
  ['compras', 'ventas'].forEach(function (tipo) {
    const h = hoja(tipo);
    const filas = h.getDataRange().getValues();
    const col = COLUMNAS[tipo].indexOf('prenda');
    for (let i = 1; i < filas.length; i++) {
      if (!clave || claveProducto(filas[i][col]) !== clave) continue;
      h.getRange(i + 1, col + 1, 1, 1).setValues([[celda(nuevo)]]);
      cambiados++;
    }
  });
  if (!cambiados) throw new Error('No se encontró el producto');
  return cambiados;
}

// Compras are deleted by grupo (all rows of the purchase); other types by id.
function borrar(tipo, id) {
  const h = hoja(tipo);
  const filas = h.getDataRange().getValues();
  const col = tipo === 'compras' ? COLUMNAS.compras.indexOf('grupo') : 0;
  let encontrado = false;
  if (id) {
    for (let i = filas.length - 1; i >= 1; i--) {
      if (String(filas[i][col]) !== id) continue;
      h.deleteRow(i + 1);
      encontrado = true;
      if (tipo !== 'compras') return;
    }
  }
  if (!encontrado) throw new Error('No se encontró el registro');
}
