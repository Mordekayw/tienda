const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const CODIGO = fs.readFileSync(path.join(__dirname, '..', 'backend', 'Code.gs'), 'utf8');

// In-memory stand-ins for the Apps Script services used by Code.gs.
function crearEntorno({ pin = '1234' } = {}) {
  const hojas = {};
  const cache = new Map();
  const crearHoja = () => ({
    filas: [],
    appendRow(fila) { this.filas.push(fila.slice()); },
    // Like Sheets: a leading apostrophe forces text and is not part of the value read back.
    getDataRange() {
      return { getValues: () => this.filas.map((f) =>
        f.map((v) => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v))) };
    },
    deleteRow(n) { this.filas.splice(n - 1, 1); },
  });
  const ctx = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (n) => hojas[n] || null,
        insertSheet: (n) => (hojas[n] = crearHoja()),
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (k) => (k === 'PIN' ? pin : null) }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => cache.set(k, String(v)),
      }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (texto) => ({ texto, setMimeType() { return this; } }),
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate: (d) => d.toISOString().slice(0, 10),
    },
    Session: { getScriptTimeZone: () => 'UTC' },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  };
  vm.createContext(ctx);
  vm.runInContext(CODIGO, ctx);
  const llamar = (peticion) =>
    JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(peticion) } }).texto);
  return { hojas, llamar };
}

const venta = (extra = {}) => ({ fecha: '2025-03-03', prenda: 'Polo', precio: 35, ...extra });

test('saves a sale, computes ganancia, and lists it back', () => {
  const { llamar } = crearEntorno();
  const r = llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas',
    datos: venta({ costo: 20, tipo: 'Polo', talla: 'M', metodo_pago: 'Efectivo' }) });
  assert.equal(r.ok, true);
  assert.equal(r.registro.ganancia, 15);
  const l = llamar({ pin: '1234', accion: 'listar' });
  assert.equal(l.ok, true);
  assert.equal(l.datos.ventas.length, 1);
  assert.equal(l.datos.ventas[0].prenda, 'Polo');
  assert.equal(l.datos.ventas[0].talla, 'M');
  assert.equal(l.datos.ventas[0].ganancia, 15);
  assert.equal(l.datos.ventas[0].metodo_pago, 'Efectivo');
  assert.deepEqual(l.datos.compras, []);
  assert.deepEqual(l.datos.gastos, []);
});

test('a sale without costo is saved with null ganancia', () => {
  const { llamar } = crearEntorno();
  const r = llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta() });
  assert.equal(r.ok, true);
  assert.equal(r.registro.costo, null);
  assert.equal(r.registro.ganancia, null);
  assert.equal(llamar({ pin: '1234', accion: 'listar' }).datos.ventas[0].ganancia, null);
});

test('a purchase stores costo_unitario = total / cantidad', () => {
  const { llamar } = crearEntorno();
  const r = llamar({ pin: '1234', accion: 'guardar', tipo: 'compras',
    datos: { fecha: '2025-03-03', prenda: 'Polo', talla: 'M', cantidad: 10, total: 200 } });
  assert.equal(r.ok, true);
  assert.equal(r.registro.costo_unitario, 20);
});

test('saves an expense', () => {
  const { llamar } = crearEntorno();
  const r = llamar({ pin: '1234', accion: 'guardar', tipo: 'gastos',
    datos: { fecha: '2025-03-03', concepto: 'Pasaje', monto: 3.5 } });
  assert.equal(r.ok, true);
  assert.equal(llamar({ pin: '1234', accion: 'listar' }).datos.gastos[0].monto, 3.5);
});

test('wrong PIN is rejected and writes nothing', () => {
  const { llamar, hojas } = crearEntorno();
  const r = llamar({ pin: '0000', accion: 'guardar', tipo: 'ventas', datos: venta() });
  assert.deepEqual(r, { ok: false, error: 'PIN incorrecto' });
  assert.equal(hojas.Ventas, undefined);
});

test('every action needs the PIN', () => {
  for (const pin of [undefined, null, '', 0, [], {}]) {
    for (const accion of ['listar', 'borrar', 'guardar', 'verificar', 'otra']) {
      const { llamar, hojas } = crearEntorno();
      assert.deepEqual(llamar({ pin, accion, tipo: 'ventas', id: 'x', datos: venta() }),
        { ok: false, error: 'PIN incorrecto' });
      assert.deepEqual(hojas, {});
    }
  }
});

test('after 10 wrong PINs even the right PIN is blocked', () => {
  const { llamar } = crearEntorno();
  for (let i = 0; i < 10; i++) llamar({ pin: 'x', accion: 'verificar' });
  const r = llamar({ pin: '1234', accion: 'verificar' });
  assert.deepEqual(r, { ok: false, error: 'Demasiados intentos. Esperá 10 minutos.' });
});

test('invalid sales are rejected and nothing is written', () => {
  const casos = [
    [venta({ prenda: '  ' }), 'Falta: prenda'],
    [venta({ precio: 0 }), 'precio debe ser un número mayor que 0'],
    [venta({ precio: 'abc' }), 'precio debe ser un número mayor que 0'],
    [venta({ costo: -1 }), 'costo debe ser un número mayor o igual a 0'],
    [venta({ fecha: '03/03/2025' }), 'Fecha inválida'],
    [venta({ fecha: '0099-01-01' }), 'Fecha inválida'],
    [venta({ precio: 0.001 }), 'precio debe ser un número mayor que 0'],
    [venta({ precio: 1e308 }), 'precio debe ser un número mayor que 0'],
    [venta({ precio: '0x10' }), 'precio debe ser un número mayor que 0'],
    [venta({ precio: true }), 'precio debe ser un número mayor que 0'],
    [venta({ prenda: { a: 1 } }), 'Falta: prenda'],
  ];
  for (const [datos, error] of casos) {
    const { llamar } = crearEntorno();
    llamar({ pin: '1234', accion: 'listar' }); // creates the sheets
    assert.deepEqual(llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos }),
      { ok: false, error });
    assert.equal(llamar({ pin: '1234', accion: 'listar' }).datos.ventas.length, 0);
  }
});

test('purchase cantidad must be a whole number of at least 1', () => {
  const { llamar } = crearEntorno();
  const r = llamar({ pin: '1234', accion: 'guardar', tipo: 'compras',
    datos: { fecha: '2025-03-03', prenda: 'Polo', talla: 'M', cantidad: 1.5, total: 10 } });
  assert.deepEqual(r, { ok: false, error: 'cantidad debe ser un número entero mayor que 0' });
});

test('a blank costo counts as no cost', () => {
  const { llamar } = crearEntorno();
  const r = llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ costo: ' ' }) });
  assert.equal(r.registro.ganancia, null);
});

test('unknown tipo and accion are rejected', () => {
  const { llamar, hojas } = crearEntorno();
  assert.deepEqual(llamar({ pin: '1234', accion: 'guardar', tipo: ['compras'], datos: {} }),
    { ok: false, error: 'Tipo inválido' });
  assert.equal(hojas.Compras, undefined);
  assert.deepEqual(llamar({ pin: '1234', accion: 'guardar', tipo: 'x', datos: {} }),
    { ok: false, error: 'Tipo inválido' });
  assert.deepEqual(llamar({ pin: '1234', accion: 'otra' }),
    { ok: false, error: 'Acción inválida' });
});

test('text starting with = is stored as plain text, not a formula', () => {
  const { llamar, hojas } = crearEntorno();
  llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ prenda: '=HYPERLINK("x")' }) });
  assert.equal(hojas.Ventas.filas[1][2], '\'=HYPERLINK("x")');
});

test('all text is stored as plain text so Sheets does not turn "2-4" into a date', () => {
  const { llamar, hojas } = crearEntorno();
  llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ talla: '2-4' }) });
  assert.equal(hojas.Ventas.filas[1][4], "'2-4");
  assert.equal(hojas.Ventas.filas[1][6], 35);
});

test('deletes a record by id', () => {
  const { llamar } = crearEntorno();
  const a = llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ prenda: 'A' }) });
  llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ prenda: 'B' }) });
  assert.deepEqual(llamar({ pin: '1234', accion: 'borrar', tipo: 'ventas', id: a.registro.id }), { ok: true });
  const ventas = llamar({ pin: '1234', accion: 'listar' }).datos.ventas;
  assert.deepEqual(ventas.map((v) => v.prenda), ['B']);
  assert.deepEqual(llamar({ pin: '1234', accion: 'borrar', tipo: 'ventas', id: 'nope' }),
    { ok: false, error: 'No se encontró el registro' });
});

test('dates stored by Sheets as Date objects are listed as yyyy-mm-dd', () => {
  const { llamar, hojas } = crearEntorno();
  llamar({ pin: '1234', accion: 'guardar', tipo: 'gastos', datos: { fecha: '2025-03-03', concepto: 'Menú', monto: 10 } });
  hojas.Gastos.filas[1][1] = new Date('2025-03-03T00:00:00Z');
  assert.equal(llamar({ pin: '1234', accion: 'listar' }).datos.gastos[0].fecha, '2025-03-03');
});
