/**
 * Tienda — backend (Google Apps Script).
 * Stores sales, purchases and expenses in the sheets of this spreadsheet.
 * Setup: see LEEME.md (Script property "PIN" + deploy as web app).
 */

const COLUMNAS = {
  ventas: ['id', 'fecha', 'prenda', 'tipo', 'talla', 'costo', 'precio', 'ganancia', 'metodo_pago', 'creado'],
  compras: ['id', 'fecha', 'prenda', 'talla', 'cantidad', 'total', 'costo_unitario', 'creado'],
  gastos: ['id', 'fecha', 'concepto', 'monto', 'metodo_pago', 'creado'],
};
const NOMBRE_HOJA = { ventas: 'Ventas', compras: 'Compras', gastos: 'Gastos' };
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
      return { ok: true, registro: guardar(validarTipo(p.tipo), p.datos || {}) };
    });
    case 'borrar': return conBloqueo(function () {
      borrar(validarTipo(p.tipo), String(p.id || ''));
      return { ok: true };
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
  if (tipo === 'compras') {
    const cantidad = numero(d, 'cantidad', { entero: true });
    const total = numero(d, 'total');
    return {
      fecha: fecha(d), prenda: texto(d, 'prenda', true), talla: texto(d, 'talla', false, 15),
      cantidad: cantidad, total: total, costo_unitario: Math.round((total / cantidad) * 100) / 100,
    };
  }
  return {
    fecha: fecha(d), concepto: texto(d, 'concepto', true), monto: numero(d, 'monto'),
    metodo_pago: texto(d, 'metodo_pago', false, 30),
  };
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

function guardar(tipo, datos) {
  const registro = construir(tipo, datos);
  registro.id = Utilities.getUuid();
  registro.creado = new Date().toISOString();
  hoja(tipo).appendRow(COLUMNAS[tipo].map(function (c) { return celda(registro[c]); }));
  return registro;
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

function borrar(tipo, id) {
  const h = hoja(tipo);
  const filas = h.getDataRange().getValues();
  for (let i = 1; i < filas.length; i++) {
    if (String(filas[i][0]) === id) {
      h.deleteRow(i + 1);
      return;
    }
  }
  throw new Error('No se encontró el registro');
}
