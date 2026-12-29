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
    getRange(fila, col, nf, nc) {
      const filas = this.filas;
      return { setValues(vals) {
        if (vals.length !== (nf || 1) || vals.some((v) => v.length !== (nc || 1))) throw new Error('size mismatch');
        vals.forEach((v, i) => v.forEach((x, j) => { filas[fila - 1 + i][col - 1 + j] = x; }));
      } };
    },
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

// ---------- compras (contract C1) ----------

const compra = (extra = {}) => ({
  fecha: '2025-03-03', prenda: 'Pantalón', linea: 'nino',
  tallas: [{ talla: '14', cantidad: 3 }, { talla: '13', cantidad: 5 }, { talla: '12', cantidad: 4 }],
  precio_unitario: 10, ...extra,
});
const guardarCompra = (llamar, datos) => llamar({ pin: '1234', accion: 'guardar', tipo: 'compras', datos });
// Sheet rows are created inside the vm context; compare them as plain JSON.
const plano = (x) => JSON.parse(JSON.stringify(x));
const COLS_COMPRAS = ['id', 'grupo', 'fecha', 'prenda', 'linea', 'talla', 'cantidad', 'costo_unitario', 'total', 'creado'];

test('a single-size purchase stores costo_unitario = total / cantidad', () => {
  const { llamar } = crearEntorno();
  const r = guardarCompra(llamar, compra({ tallas: [{ talla: 'M', cantidad: 10 }], precio_unitario: undefined, total: 200 }));
  assert.equal(r.ok, true);
  assert.equal(r.registros.length, 1);
  assert.equal(r.registros[0].costo_unitario, 20);
  assert.equal(r.registros[0].total, 200);
});

test('multi-size purchase with precio_unitario: one row per talla sharing a grupo', () => {
  const { llamar, hojas } = crearEntorno();
  const r = guardarCompra(llamar, compra());
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r).sort(), ['grupo', 'ok', 'registros']);
  assert.equal(typeof r.grupo, 'string');
  assert.ok(r.grupo.length > 0);
  assert.deepEqual(r.registros.map((x) => [x.talla, x.cantidad, x.costo_unitario, x.total]),
    [['14', 3, 10, 30], ['13', 5, 10, 50], ['12', 4, 10, 40]]);
  for (const x of r.registros) {
    assert.equal(x.grupo, r.grupo);
    assert.equal(x.fecha, '2025-03-03');
    assert.equal(x.prenda, 'Pantalón');
    assert.equal(x.linea, 'nino');
    assert.equal(typeof x.id, 'string');
    assert.equal(typeof x.creado, 'string');
  }
  assert.equal(new Set(r.registros.map((x) => x.id)).size, 3);
  assert.notEqual(r.registros[0].id, r.grupo);
  assert.deepEqual(plano(hojas.Compras.filas[0]), COLS_COMPRAS);
  assert.equal(hojas.Compras.filas.length, 4);
  const l = llamar({ pin: '1234', accion: 'listar' }).datos.compras;
  assert.deepEqual(l, r.registros);
});

test('multi-size purchase with total: costo_unitario = round2(total / Σcantidad)', () => {
  const { llamar } = crearEntorno();
  const exacto = guardarCompra(llamar, compra({ precio_unitario: undefined, total: 120 }));
  assert.deepEqual(exacto.registros.map((x) => [x.costo_unitario, x.total]), [[10, 30], [10, 50], [10, 40]]);
  const redondeo = guardarCompra(llamar, compra({ precio_unitario: undefined, total: 100,
    tallas: [{ talla: 'S', cantidad: 1 }, { talla: 'M', cantidad: 2 }] }));
  assert.deepEqual(redondeo.registros.map((x) => [x.costo_unitario, x.total]), [[33.33, 33.33], [33.33, 66.66]]);
});

test('each purchase gets its own grupo and linea adulto is accepted', () => {
  const { llamar } = crearEntorno();
  const a = guardarCompra(llamar, compra({ linea: 'adulto', tallas: [{ talla: 'S', cantidad: 1 }] }));
  const b = guardarCompra(llamar, compra({ linea: 'adulto', tallas: [{ talla: 'S', cantidad: 1 }] }));
  assert.equal(a.ok, true);
  assert.equal(a.registros[0].linea, 'adulto');
  assert.notEqual(a.grupo, b.grupo);
});

test('purchase boundaries: 30 tallas, 15-char talla, numeric talla and cantidad accepted', () => {
  const { llamar } = crearEntorno();
  const treinta = Array.from({ length: 30 }, (_, i) => ({ talla: 'T' + i, cantidad: 1 }));
  assert.equal(guardarCompra(llamar, compra({ tallas: treinta })).registros.length, 30);
  const larga = 'x'.repeat(15);
  assert.equal(guardarCompra(llamar, compra({ tallas: [{ talla: larga, cantidad: 1 }] })).registros[0].talla, larga);
  const num = guardarCompra(llamar, compra({ tallas: [{ talla: 14, cantidad: '2' }] }));
  assert.deepEqual([num.registros[0].talla, num.registros[0].cantidad], ['14', 2]);
});

test('invalid purchases are rejected with a message and write nothing', () => {
  const una = [{ talla: 'M', cantidad: 1 }];
  const casos = [
    [compra({ fecha: '03/03/2025' }), 'Fecha inválida'],
    [compra({ prenda: '  ' }), 'Falta: prenda'],
    [compra({ linea: 'otra' }), 'Línea inválida'],
    [compra({ linea: undefined }), 'Línea inválida'],
    [compra({ tallas: undefined }), 'Falta: tallas'],
    [compra({ tallas: [] }), 'Falta: tallas'],
    [compra({ tallas: 'M' }), 'Falta: tallas'],
    [compra({ tallas: Array.from({ length: 31 }, (_, i) => ({ talla: 'T' + i, cantidad: 1 })) }), 'Máximo 30 tallas'],
    [compra({ tallas: [null] }), 'Falta: talla'],
    [compra({ tallas: [{ talla: '  ', cantidad: 1 }] }), 'Falta: talla'],
    [compra({ tallas: [{ talla: 'x'.repeat(16), cantidad: 1 }] }), 'talla debe tener hasta 15 caracteres'],
    [compra({ tallas: [{ talla: 'M', cantidad: 1 }, { talla: ' m ', cantidad: 2 }] }), 'Talla repetida: m'],
    [compra({ tallas: [{ talla: 'M', cantidad: 0 }] }), 'cantidad debe ser un número entero mayor que 0'],
    [compra({ tallas: [{ talla: 'M', cantidad: 1.5 }] }), 'cantidad debe ser un número entero mayor que 0'],
    [compra({ tallas: [{ talla: 'M' }] }), 'cantidad debe ser un número entero mayor que 0'],
    [compra({ tallas: [{ talla: 'M', cantidad: 1 }, { talla: 'L', cantidad: -2 }] }), 'cantidad debe ser un número entero mayor que 0'],
    [compra({ tallas: una, precio_unitario: undefined }), 'Falta: precio_unitario o total'],
    [compra({ tallas: una, precio_unitario: ' ' }), 'Falta: precio_unitario o total'],
    [compra({ tallas: una, total: 50 }), 'Indicá solo uno: precio_unitario o total'],
    [compra({ tallas: una, precio_unitario: 0 }), 'precio_unitario debe ser un número mayor que 0'],
    [compra({ tallas: una, precio_unitario: 'abc' }), 'precio_unitario debe ser un número mayor que 0'],
    [compra({ tallas: una, precio_unitario: undefined, total: 0 }), 'total debe ser un número mayor que 0'],
    [compra({ tallas: una, precio_unitario: undefined, total: -5 }), 'total debe ser un número mayor que 0'],
  ];
  for (const [datos, error] of casos) {
    const { llamar, hojas } = crearEntorno();
    llamar({ pin: '1234', accion: 'listar' }); // creates the sheets
    assert.deepEqual(guardarCompra(llamar, datos), { ok: false, error }, error);
    assert.deepEqual(plano(hojas.Compras.filas), [COLS_COMPRAS], error);
  }
});

test('purchase text is stored as plain text', () => {
  const { llamar, hojas } = crearEntorno();
  guardarCompra(llamar, compra({ prenda: '=HYPERLINK("x")', tallas: [{ talla: '2-4', cantidad: 2 }] }));
  const fila = hojas.Compras.filas[1];
  assert.equal(fila[3], '\'=HYPERLINK("x")');
  assert.equal(fila[4], "'nino");
  assert.equal(fila[5], "'2-4");
  assert.equal(fila[6], 2);
});

test('deleting a purchase by grupo removes all its rows and only those', () => {
  const { llamar, hojas } = crearEntorno();
  const a = guardarCompra(llamar, compra());
  const b = guardarCompra(llamar, compra({ prenda: 'Casaca', tallas: [{ talla: 'M', cantidad: 2 }] }));
  const c = guardarCompra(llamar, compra({ prenda: 'Buzo' }));
  assert.equal(hojas.Compras.filas.length, 1 + 3 + 1 + 3);
  assert.deepEqual(llamar({ pin: '1234', accion: 'borrar', tipo: 'compras', id: a.grupo }), { ok: true });
  const quedan = llamar({ pin: '1234', accion: 'listar' }).datos.compras;
  assert.deepEqual(quedan.map((x) => x.grupo), [b.grupo, c.grupo, c.grupo, c.grupo]);
  assert.deepEqual(quedan.map((x) => x.prenda), ['Casaca', 'Buzo', 'Buzo', 'Buzo']);
});

test('deleting an unknown purchase grupo fails and changes nothing', () => {
  const { llamar, hojas } = crearEntorno();
  const a = guardarCompra(llamar, compra());
  for (const id of ['nope', '', a.registros[0].id]) {
    assert.deepEqual(llamar({ pin: '1234', accion: 'borrar', tipo: 'compras', id }),
      { ok: false, error: 'No se encontró el registro' });
  }
  assert.equal(hojas.Compras.filas.length, 4);
});

test('wrong PIN does not save or delete purchases', () => {
  const { llamar, hojas } = crearEntorno();
  const a = guardarCompra(llamar, compra());
  assert.deepEqual(llamar({ pin: '0', accion: 'guardar', tipo: 'compras', datos: compra() }), { ok: false, error: 'PIN incorrecto' });
  assert.deepEqual(llamar({ pin: '0', accion: 'borrar', tipo: 'compras', id: a.grupo }), { ok: false, error: 'PIN incorrecto' });
  assert.equal(hojas.Compras.filas.length, 4);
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

// ---------- S22 / C3: editar y renombrar ----------

const filasDe = (hojas, nombre) => plano(hojas[nombre].filas);

test('editar venta overwrites the row in place, keeps id and creado, recomputes ganancia', () => {
  const { llamar, hojas } = crearEntorno();
  const a = llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ costo: 20 }) }).registro;
  llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ prenda: 'Otra' }) });
  const r = llamar({ pin: '1234', accion: 'editar', tipo: 'ventas', id: a.id,
    datos: venta({ precio: 40, costo: 25, talla: 'L', metodo_pago: 'Yape' }) });
  assert.equal(r.ok, true);
  assert.deepEqual([r.registro.id, r.registro.creado, r.registro.precio, r.registro.ganancia], [a.id, a.creado, 40, 15]);
  const ventas = llamar({ pin: '1234', accion: 'listar' }).datos.ventas;
  assert.equal(ventas.length, 2);
  assert.deepEqual([ventas[0].id, ventas[0].talla, ventas[0].metodo_pago, ventas[0].ganancia], [a.id, 'L', 'Yape', 15]);
  assert.equal(ventas[1].prenda, 'Otra');
  assert.equal(hojas.Ventas.filas.length, 3);
});

test('editar gasto overwrites it in place', () => {
  const { llamar } = crearEntorno();
  const g = llamar({ pin: '1234', accion: 'guardar', tipo: 'gastos', datos: { fecha: '2025-03-03', concepto: 'Pasaje', monto: 4 } }).registro;
  const r = llamar({ pin: '1234', accion: 'editar', tipo: 'gastos', id: g.id, datos: { fecha: '2025-03-04', concepto: 'Menú', monto: 10 } });
  assert.deepEqual([r.ok, r.registro.id, r.registro.concepto], [true, g.id, 'Menú']);
  const gastos = llamar({ pin: '1234', accion: 'listar' }).datos.gastos;
  assert.deepEqual(gastos.map((x) => [x.id, x.fecha, x.monto]), [[g.id, '2025-03-04', 10]]);
});

test('editar with unknown id or invalid data fails and changes nothing', () => {
  const { llamar, hojas } = crearEntorno();
  const a = llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta() }).registro;
  const antes = filasDe(hojas, 'Ventas');
  assert.deepEqual(llamar({ pin: '1234', accion: 'editar', tipo: 'ventas', id: 'nope', datos: venta() }),
    { ok: false, error: 'No se encontró el registro' });
  assert.deepEqual(llamar({ pin: '1234', accion: 'editar', tipo: 'ventas', id: a.id, datos: venta({ precio: 0 }) }),
    { ok: false, error: 'precio debe ser un número mayor que 0' });
  assert.deepEqual(llamar({ pin: '1234', accion: 'editar', tipo: 'x', id: a.id, datos: venta() }),
    { ok: false, error: 'Tipo inválido' });
  assert.deepEqual(filasDe(hojas, 'Ventas'), antes);
});

test('editar compra replaces exactly the rows of its grupo, keeping grupo and creado', () => {
  const { llamar, hojas } = crearEntorno();
  const a = guardarCompra(llamar, compra());
  const b = guardarCompra(llamar, compra({ prenda: 'Casaca', tallas: [{ talla: 'M', cantidad: 2 }] }));
  const r = llamar({ pin: '1234', accion: 'editar', tipo: 'compras', id: a.grupo,
    datos: compra({ prenda: 'Pantalón buzo', tallas: [{ talla: '12', cantidad: 1 }, { talla: '13', cantidad: 2 }] }) });
  assert.equal(r.ok, true);
  assert.equal(r.grupo, a.grupo);
  assert.deepEqual(r.registros.map((x) => [x.grupo, x.talla, x.cantidad, x.creado]),
    [[a.grupo, '12', 1, a.registros[0].creado], [a.grupo, '13', 2, a.registros[0].creado]]);
  const compras = llamar({ pin: '1234', accion: 'listar' }).datos.compras;
  assert.deepEqual(compras.filter((x) => x.grupo === a.grupo).map((x) => [x.prenda, x.talla]), [['Pantalón buzo', '12'], ['Pantalón buzo', '13']]);
  assert.deepEqual(compras.filter((x) => x.grupo === b.grupo).map((x) => x.id), b.registros.map((x) => x.id));
  assert.equal(hojas.Compras.filas.length, 1 + 2 + 1);
});

test('editar compra with unknown grupo or invalid data fails and changes nothing', () => {
  const { llamar, hojas } = crearEntorno();
  const a = guardarCompra(llamar, compra());
  const antes = filasDe(hojas, 'Compras');
  assert.deepEqual(llamar({ pin: '1234', accion: 'editar', tipo: 'compras', id: 'nope', datos: compra() }),
    { ok: false, error: 'No se encontró el registro' });
  assert.deepEqual(llamar({ pin: '1234', accion: 'editar', tipo: 'compras', id: a.grupo, datos: compra({ tallas: [] }) }),
    { ok: false, error: 'Falta: tallas' });
  assert.deepEqual(filasDe(hojas, 'Compras'), antes);
});

test('renombrar renames the product in compras and ventas, ignoring case and spaces', () => {
  const { llamar } = crearEntorno();
  guardarCompra(llamar, compra({ prenda: 'Pantalon  jean', tallas: [{ talla: '12', cantidad: 1 }, { talla: '14', cantidad: 1 }] }));
  guardarCompra(llamar, compra({ prenda: 'Casaca', tallas: [{ talla: 'M', cantidad: 1 }] }));
  llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ prenda: 'PANTALON JEAN', talla: '12' }) });
  llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta({ prenda: 'Casaca' }) });
  const r = llamar({ pin: '1234', accion: 'renombrar', datos: { de: ' pantalon jean ', a: 'Pantalón jean' } });
  assert.deepEqual(r, { ok: true, cambiados: 3 });
  const d = llamar({ pin: '1234', accion: 'listar' }).datos;
  assert.deepEqual(d.compras.map((x) => x.prenda), ['Pantalón jean', 'Pantalón jean', 'Casaca']);
  assert.deepEqual(d.ventas.map((x) => x.prenda), ['Pantalón jean', 'Casaca']);
});

test('renombrar errors change nothing', () => {
  const { llamar, hojas } = crearEntorno();
  guardarCompra(llamar, compra({ prenda: 'Casaca' }));
  const antes = filasDe(hojas, 'Compras');
  assert.deepEqual(llamar({ pin: '1234', accion: 'renombrar', datos: { de: 'Nada', a: 'X' } }),
    { ok: false, error: 'No se encontró el producto' });
  assert.deepEqual(llamar({ pin: '1234', accion: 'renombrar', datos: { de: 'Casaca', a: '  ' } }),
    { ok: false, error: 'Falta: a' });
  assert.deepEqual(llamar({ pin: '1234', accion: 'renombrar' }), { ok: false, error: 'Falta: a' });
  assert.deepEqual(filasDe(hojas, 'Compras'), antes);
});

test('renamed text is stored as plain text', () => {
  const { llamar, hojas } = crearEntorno();
  guardarCompra(llamar, compra({ prenda: 'Casaca' }));
  llamar({ pin: '1234', accion: 'renombrar', datos: { de: 'Casaca', a: '=HYPERLINK("x")' } });
  assert.ok(hojas.Compras.filas.slice(1).every((f) => f[3] === '\'=HYPERLINK("x")'));
});

test('wrong PIN cannot edit or rename', () => {
  const { llamar, hojas } = crearEntorno();
  const a = llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta() }).registro;
  const antes = filasDe(hojas, 'Ventas');
  assert.deepEqual(llamar({ pin: '0', accion: 'editar', tipo: 'ventas', id: a.id, datos: venta({ precio: 99 }) }), { ok: false, error: 'PIN incorrecto' });
  assert.deepEqual(llamar({ pin: '0', accion: 'renombrar', datos: { de: 'Polo', a: 'X' } }), { ok: false, error: 'PIN incorrecto' });
  assert.deepEqual(filasDe(hojas, 'Ventas'), antes);
});

test('editar compra: a failing write keeps the original rows (new rows are written before old ones are removed)', () => {
  const { llamar, hojas } = crearEntorno();
  const g = guardarCompra(llamar, compra());
  const antes = filasDe(hojas, 'Compras');
  const orig = hojas.Compras.appendRow;
  let n = 0;
  hojas.Compras.appendRow = function (f) { if (++n === 2) throw new Error('quota'); return orig.call(this, f); };
  const r = llamar({ pin: '1234', accion: 'editar', tipo: 'compras', id: g.grupo,
    datos: compra({ tallas: [{ talla: '1', cantidad: 1 }, { talla: '2', cantidad: 1 }, { talla: '3', cantidad: 1 }] }) });
  assert.deepEqual(r, { ok: false, error: 'quota' });
  assert.deepEqual(filasDe(hojas, 'Compras'), antes); // old rows intact, no half-written new rows left
});

test('editar rejects odd ids and writes nothing', () => {
  const { llamar, hojas } = crearEntorno();
  llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta() });
  guardarCompra(llamar, compra());
  hojas.Compras.filas.push(['legacy', '', '2025-03-01', 'Viejo', 'nino', '8', 1, 5, 5, 'x']);
  const antes = [filasDe(hojas, 'Ventas'), filasDe(hojas, 'Compras')];
  for (const id of ['', 0, null, [], {}, 12, 'legacy']) {
    for (const tipo of ['ventas', 'compras']) {
      const r = llamar({ pin: '1234', accion: 'editar', tipo, id, datos: tipo === 'ventas' ? venta({ precio: 9 }) : compra({ prenda: 'X' }) });
      assert.deepEqual(r, { ok: false, error: 'No se encontró el registro' });
    }
  }
  assert.deepEqual([filasDe(hojas, 'Ventas'), filasDe(hojas, 'Compras')], antes);
});

test('editar compra keeps other groups intact, preserves a Date creado, ignores id/grupo/creado overrides', () => {
  const { llamar, hojas } = crearEntorno();
  const g = [0, 1, 2].map((i) => guardarCompra(llamar, compra({ prenda: 'P' + i })));
  const d = new Date('2025-03-03T10:00:00Z');
  hojas.Compras.filas.slice(1).forEach((f) => { if (f[1] === "'" + g[0].grupo) f[9] = d; }); // raw cells keep the text apostrophe
  llamar({ pin: '1234', accion: 'editar', tipo: 'compras', id: g[0].grupo,
    datos: compra({ prenda: '=2+2', grupo: 'evil', id: 'evil', creado: 'evil', tallas: [{ talla: '6', cantidad: 1 }, { talla: '7', cantidad: 1 }, { talla: '8', cantidad: 1 }] }) });
  llamar({ pin: '1234', accion: 'editar', tipo: 'compras', id: g[1].grupo, datos: compra({ prenda: 'P1b', tallas: [{ talla: '9', cantidad: 1 }] }) });
  const c = llamar({ pin: '1234', accion: 'listar' }).datos.compras;
  assert.deepEqual(g.map((x) => c.filter((r) => r.grupo === x.grupo).length), [3, 1, 3]);
  assert.equal(new Set(c.map((r) => r.id)).size, c.length);
  assert.ok(c.filter((r) => r.grupo === g[0].grupo).every((r) => r.creado === d.toISOString() && r.prenda === '=2+2' && r.id !== 'evil'));
});

test('undo (borrar) after edit removes the edited record; second undo and edit-after-delete fail cleanly', () => {
  const { llamar, hojas } = crearEntorno();
  const a = llamar({ pin: '1234', accion: 'guardar', tipo: 'ventas', datos: venta() }).registro;
  const g = guardarCompra(llamar, compra());
  llamar({ pin: '1234', accion: 'editar', tipo: 'ventas', id: a.id, datos: venta({ precio: 50 }) });
  llamar({ pin: '1234', accion: 'editar', tipo: 'compras', id: g.grupo, datos: compra({ prenda: 'Q' }) });
  assert.equal(llamar({ pin: '1234', accion: 'borrar', tipo: 'ventas', id: a.id }).ok, true);
  assert.equal(llamar({ pin: '1234', accion: 'borrar', tipo: 'compras', id: g.grupo }).ok, true);
  assert.equal(llamar({ pin: '1234', accion: 'borrar', tipo: 'ventas', id: a.id }).error, 'No se encontró el registro');
  assert.equal(llamar({ pin: '1234', accion: 'editar', tipo: 'compras', id: g.grupo, datos: compra() }).error, 'No se encontró el registro');
  assert.deepEqual([hojas.Ventas.filas.length, hojas.Compras.filas.length], [1, 1]);
});
