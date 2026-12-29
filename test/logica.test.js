const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../docs/logica.js');

const datos = {
  ventas: [
    { id: 'v1', fecha: '2025-03-03', prenda: 'Polo', precio: 35, costo: 20, ganancia: 15, creado: '2025-03-03T10:00:00Z' },
    { id: 'v2', fecha: '2025-03-03', prenda: 'Short', precio: 25, costo: null, ganancia: null, creado: '2025-03-03T11:00:00Z' },
    { id: 'v3', fecha: '2025-03-01', prenda: 'Casaca', precio: 80, costo: 50, ganancia: 30, creado: '2025-03-01T09:00:00Z' },
    { id: 'v4', fecha: '2025-02-28', prenda: 'Jean', precio: 60, costo: 40, ganancia: 20, creado: '2025-02-28T09:00:00Z' },
  ],
  compras: [
    { id: 'c1', fecha: '2025-03-03', prenda: 'Polo', cantidad: 10, total: 200, creado: '2025-03-03T08:00:00Z' },
  ],
  gastos: [
    { id: 'g1', fecha: '2025-03-03', concepto: 'Pasaje', monto: 4, creado: '2025-03-03T07:00:00Z' },
    { id: 'g2', fecha: '2025-03-01', concepto: 'Menú', monto: 10, creado: '2025-03-01T13:00:00Z' },
  ],
};
const HOY = '2025-03-03'; // a Monday

test('today: profit excludes sales without cost; net = profit − expenses; purchases apart', () => {
  assert.deepEqual(L.resumen(datos, 'hoy', HOY), {
    ventas: 2, vendido: 60, ganancia: 15, sinCosto: 1, gastos: 4, neto: 11, compras: 200, prendasCompradas: 10,
  });
});

test('week runs Monday to Sunday', () => {
  assert.deepEqual(L.rango('semana', '2025-03-05'), ['2025-03-03', '2025-03-09']);
  assert.deepEqual(L.rango('semana', '2025-03-09'), ['2025-03-03', '2025-03-09']);
  assert.equal(L.resumen(datos, 'semana', HOY).ventas, 2);
});

test('month and all-time ranges', () => {
  assert.deepEqual(L.rango('mes', '2025-02-10'), ['2025-02-01', '2025-02-28']);
  const mes = L.resumen(datos, 'mes', HOY);
  assert.equal(mes.ventas, 3);
  assert.equal(mes.neto, 15 + 30 - 14);
  const todo = L.resumen(datos, 'todo', HOY);
  assert.equal(todo.ventas, 4);
  assert.equal(todo.vendido, 200);
});

test('history merges all records, newest first, tagged with tipo', () => {
  const h = L.historial(datos);
  assert.equal(h.length, 7);
  assert.deepEqual(h.slice(0, 4).map((r) => r.id), ['v2', 'v1', 'c1', 'g1']);
  assert.equal(h[0].tipo_registro, 'ventas');
  assert.equal(h[6].id, 'v4');
});

test('hoyISO uses the local calendar date', () => {
  assert.equal(L.hoyISO(new Date(2025, 0, 5, 23, 30)), '2025-01-05');
});

test('date labels: Hoy, Ayer, short date, and year when different', () => {
  assert.equal(L.etiquetaFecha('2025-03-03', HOY), 'Hoy');
  assert.equal(L.etiquetaFecha('2025-03-02', HOY), 'Ayer');
  assert.equal(L.etiquetaFecha('2025-03-01', HOY), 'Sáb 1 mar');
  assert.equal(L.etiquetaFecha('2024-12-31', HOY), 'Mar 31 dic 2024');
  assert.equal(L.etiquetaFecha('2025-03-01', '2025-03-02'), 'Ayer');
  assert.equal(L.etiquetaFecha('2025-02-28', '2025-03-01'), 'Ayer');
});

test('long date for the header', () => {
  assert.equal(L.fechaLarga(HOY), 'Lunes 3 de marzo');
});

test('money format', () => {
  assert.equal(L.dinero(1234.5, 'S/'), 'S/ 1234.50');
  assert.equal(L.dinero(-3, 'S/'), '-S/ 3.00');
});

// ---------- S11: chart aggregation ----------

const datosGraf = {
  ventas: [
    { id: 'a', fecha: '2025-03-03', prenda: 'Polo', precio: 35, ganancia: 15, metodo_pago: 'Efectivo' },
    { id: 'b', fecha: '2025-03-03', prenda: ' polo ', precio: 25, ganancia: null, metodo_pago: 'Yape' },
    { id: 'c', fecha: '2025-03-05', prenda: 'Casaca', precio: 80, ganancia: 30, metodo_pago: '' },
    { id: 'd', fecha: '2025-03-20', prenda: 'Jean', precio: 60, ganancia: 20, metodo_pago: 'Yape' },
    { id: 'e', fecha: '2025-02-28', prenda: 'Jean', precio: 50, ganancia: 10 },
    { id: 'f', fecha: '2024-04-10', prenda: 'Short', precio: 20, ganancia: 5, metodo_pago: 'Otro' },
    { id: 'g', fecha: '2024-03-31', prenda: 'Short', precio: 99, ganancia: 9 },
  ],
};

test('series hoy/semana: the 7 days Monday to Sunday with vendido, ganancia and count', () => {
  for (const periodo of ['hoy', 'semana']) {
    const s = L.serieVentas(datosGraf, periodo, '2025-03-05');
    assert.equal(s.length, 7);
    assert.deepEqual(s.map((p) => p.clave),
      ['2025-03-03', '2025-03-04', '2025-03-05', '2025-03-06', '2025-03-07', '2025-03-08', '2025-03-09']);
    assert.deepEqual(s.map((p) => p.etiqueta), ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
    assert.deepEqual([s[0].vendido, s[0].ganancia, s[0].cantidad], [60, 15, 2]);
    assert.deepEqual([s[1].vendido, s[1].ganancia, s[1].cantidad], [0, 0, 0]);
    assert.deepEqual([s[2].vendido, s[2].ganancia, s[2].cantidad], [80, 30, 1]);
    assert.equal(s[0].titulo, 'Lunes 3 de marzo');
  }
});

test('series mes: one point per day of the month', () => {
  const s = L.serieVentas(datosGraf, 'mes', '2025-03-05');
  assert.equal(s.length, 31);
  assert.equal(s[0].clave, '2025-03-01');
  assert.equal(s[0].etiqueta, '1');
  assert.equal(s[30].etiqueta, '31');
  assert.equal(s[19].vendido, 60);
  assert.equal(L.serieVentas(datosGraf, 'mes', '2025-02-10').length, 28);
});

test('series todo: last 12 months ending in the current month, grouped by month', () => {
  const s = L.serieVentas(datosGraf, 'todo', '2025-03-05');
  assert.equal(s.length, 12);
  assert.equal(s[0].clave, '2024-04');
  assert.equal(s[11].clave, '2025-03');
  assert.deepEqual(s.map((p) => p.etiqueta).slice(0, 2), ['abr', 'may']);
  assert.equal(s[0].vendido, 20); // 2024-03-31 falls outside the window
  assert.equal(s[10].clave, '2025-02');
  assert.equal(s[10].vendido, 50);
  assert.deepEqual([s[11].vendido, s[11].ganancia, s[11].cantidad], [200, 65, 4]);
  assert.equal(s[11].titulo, 'marzo 2025');
  assert.equal(L.serieVentas({}, 'todo', '2025-01-15')[0].clave, '2024-02');
});

test('series with no sales: all zeros', () => {
  const s = L.serieVentas({ ventas: [] }, 'semana', HOY);
  assert.equal(s.length, 7);
  assert.ok(s.every((p) => p.vendido === 0 && p.ganancia === 0 && p.cantidad === 0));
});

test('top prendas: by number of sales, ties by total, names merged ignoring case/spaces, max 5', () => {
  const top = L.topPrendas(datosGraf, 'mes', '2025-03-05');
  assert.deepEqual(top, [
    { prenda: 'Polo', cantidad: 2, total: 60 },
    { prenda: 'Casaca', cantidad: 1, total: 80 },
    { prenda: 'Jean', cantidad: 1, total: 60 },
  ]);
  const muchas = { ventas: ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((p, i) => ({ fecha: HOY, prenda: p, precio: i + 1 })) };
  assert.equal(L.topPrendas(muchas, 'hoy', HOY).length, 5);
  assert.deepEqual(L.topPrendas({ ventas: [] }, 'todo', HOY), []);
});

test('payment split: Efectivo, Yape and Sin indicar for the period, amounts and counts', () => {
  const p = L.pagoVentas(datosGraf, 'mes', '2025-03-05', ['Efectivo', 'Yape']);
  assert.deepEqual(p, [
    { metodo: 'Efectivo', cantidad: 1, monto: 35 },
    { metodo: 'Yape', cantidad: 2, monto: 85 },
    { metodo: 'Sin indicar', cantidad: 1, monto: 80 },
  ]);
  const todo = L.pagoVentas(datosGraf, 'todo', '2025-03-05', ['Efectivo', 'Yape']);
  assert.deepEqual(todo[2], { metodo: 'Sin indicar', cantidad: 4, monto: 80 + 50 + 20 + 99 });
  assert.deepEqual(L.pagoVentas({}, 'hoy', HOY, ['Efectivo', 'Yape']).map((x) => x.monto), [0, 0, 0]);
});

// ---------- S12/S15/S16/S17: stock and product history (contract C2) ----------

const fila = (grupo, fecha, prenda, linea, talla, cantidad, costo, creado) => ({
  id: grupo + talla, grupo, fecha, prenda, linea, talla, cantidad,
  costo_unitario: costo, total: Math.round(costo * cantidad * 100) / 100, creado,
});
const stock = {
  compras: [
    fila('g1', '2025-03-01', 'Pantalón', 'nino', '14', 3, 10, '2025-03-01T08:00:00Z'),
    fila('g1', '2025-03-01', 'Pantalón', 'nino', '12', 4, 10, '2025-03-01T08:00:00Z'),
    fila('g1', '2025-03-01', 'Pantalón', 'nino', '13', 5, 10, '2025-03-01T08:00:00Z'),
    fila('g2', '2025-03-05', 'pantalón', 'nino', '14', 1, 20, '2025-03-05T08:00:00Z'),
    fila('g3', '2025-03-02', 'Casaca', 'adulto', 'M', 2, 50, '2025-03-02T08:00:00Z'),
  ],
  ventas: [
    { id: 's1', fecha: '2025-03-06', prenda: 'PANTALÓN', talla: '14', precio: 30, costo: 12.5, ganancia: 17.5, creado: '2025-03-06T10:00:00Z' },
    { id: 's2', fecha: '2025-03-06', prenda: 'pantalón', talla: '14', precio: 28, costo: null, ganancia: null, creado: '2025-03-06T11:00:00Z' },
    { id: 's3', fecha: '2025-03-06', prenda: 'Pantalón', talla: '13', precio: 25, costo: 10, ganancia: 15, creado: '2025-03-06T12:00:00Z' },
    { id: 's4', fecha: '2025-03-07', prenda: 'Casaca', talla: 'm', precio: 90, costo: 50, ganancia: 40, creado: '2025-03-07T10:00:00Z' },
    { id: 's5', fecha: '2025-03-07', prenda: 'Casaca', talla: 'M', precio: 90, costo: 50, ganancia: 40, creado: '2025-03-07T11:00:00Z' },
    { id: 's6', fecha: '2025-03-07', prenda: 'Pantalón', talla: '16', precio: 40, costo: null, ganancia: null, creado: '2025-03-07T12:00:00Z' },
    { id: 's7', fecha: '2025-03-07', prenda: 'Bufanda', talla: '', precio: 15, costo: null, ganancia: null, creado: '2025-03-07T13:00:00Z' },
  ],
  gastos: [{ id: 'x1', fecha: '2025-03-07', concepto: 'Pasaje', monto: 4, creado: '2025-03-07T07:00:00Z' }],
};

test('claveProducto: trimmed, lowercase, inner spaces collapsed', () => {
  assert.equal(L.claveProducto('  Pantalón   Jean  '), 'pantalón jean');
  assert.equal(L.claveProducto('POLO'), 'polo');
  assert.equal(L.claveProducto(undefined), '');
});

test('ordenarTallas: numbers ascending, then XS..XXL, then the rest alphabetical; new array', () => {
  const entrada = ['XL', 'Única', '14', 'M', '6', 'azul', 'XS', '12', 'XXL', 'S', 'L', '8'];
  const salida = L.ordenarTallas(entrada);
  assert.deepEqual(salida, ['6', '8', '12', '14', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'azul', 'Única']);
  assert.notEqual(salida, entrada);
  assert.equal(entrada[0], 'XL');
  const objetos = L.ordenarTallas([{ talla: 'M', cantidad: 1 }, { talla: '10', cantidad: 2 }, { talla: '9', cantidad: 3 }]);
  assert.deepEqual(objetos.map((t) => t.talla), ['9', '10', 'M']);
  assert.deepEqual(L.ordenarTallas([]), []);
});

test('inventario: per product and talla, stock = bought − sold, sorted by nombre', () => {
  const inv = L.inventario(stock);
  assert.deepEqual(inv.map((p) => p.clave), ['casaca', 'pantalón']);
  const pant = inv[1];
  assert.equal(pant.nombre, 'pantalón'); // spelling of the last purchase
  assert.equal(pant.linea, 'nino');
  assert.deepEqual(pant.tallas.map((t) => t.talla), ['12', '13', '14']);
  assert.deepEqual(pant.tallas.map((t) => [t.comprado, t.vendido, t.stock, t.estado]),
    [[4, 0, 4, 'ok'], [5, 1, 4, 'ok'], [4, 2, 2, 'poco']]);
  assert.deepEqual([pant.comprado, pant.vendido, pant.stock], [13, 3, 10]);
  assert.equal(pant.invertido, 140);
  assert.equal(pant.vendidoMonto, 30 + 28 + 25);
  assert.equal(pant.ganancia, 17.5 + 15);
});

test('inventario: weighted average costo per talla; agotado when stock is 0 or less', () => {
  const inv = L.inventario(stock);
  const t14 = inv[1].tallas.find((t) => t.talla === '14');
  assert.equal(t14.costo, 12.5); // (3×10 + 1×20) / 4
  const casaca = inv[0];
  assert.deepEqual(casaca.tallas.map((t) => [t.talla, t.comprado, t.vendido, t.stock, t.estado, t.costo]),
    [['M', 2, 2, 0, 'agotado', 50]]);
  assert.deepEqual([casaca.invertido, casaca.vendidoMonto, casaca.ganancia], [100, 180, 80]);
  const demas = L.inventario({ compras: [fila('g', '2025-01-01', 'A', 'adulto', 'S', 1, 5, 'c')],
    ventas: [{ fecha: '2025-01-02', prenda: 'A', talla: 'S', precio: 9 }, { fecha: '2025-01-02', prenda: 'A', talla: 's', precio: 9 }] });
  assert.deepEqual([demas[0].tallas[0].stock, demas[0].tallas[0].estado], [-1, 'agotado']);
  assert.equal(L.inventario({ compras: [fila('g', '2025-01-01', 'B', 'adulto', 'S', 3, 5, 'c')] })[0].tallas[0].estado, 'ok');
  assert.equal(L.inventario({ compras: [fila('g', '2025-01-01', 'B', 'adulto', 'S', 1, 5, 'c')] })[0].tallas[0].estado, 'poco');
});

test('inventario: sales of unknown products or tallas are ignored; empty data gives []', () => {
  const inv = L.inventario(stock);
  assert.equal(inv.length, 2); // Bufanda is not a product
  assert.ok(!inv[1].tallas.some((t) => t.talla === '16'));
  assert.equal(inv[1].vendido, 3); // s6 (talla 16) not counted
  assert.deepEqual(L.inventario({}), []);
  assert.deepEqual(L.inventario({ compras: [], ventas: [{ prenda: 'X', precio: 1 }] }), []);
});

test('inventario: nombre and linea come from the last purchase', () => {
  const inv = L.inventario({ compras: [
    fila('a', '2025-03-05', 'Polo Azul', 'adulto', 'M', 1, 5, '2025-03-05T10:00:00Z'),
    fila('b', '2025-03-01', 'polo  azul', 'nino', 'M', 1, 5, '2025-03-01T10:00:00Z'),
  ] });
  assert.equal(inv.length, 1);
  assert.equal(inv[0].nombre, 'Polo Azul');
  assert.equal(inv[0].linea, 'adulto');
  assert.equal(inv[0].clave, 'polo azul');
});

test('costoDe: weighted average cost of product+talla, or null', () => {
  assert.equal(L.costoDe(stock, 'Pantalón', '14'), 12.5);
  assert.equal(L.costoDe(stock, ' PANTALÓN ', '13'), 10);
  assert.equal(L.costoDe(stock, 'casaca', 'm'), 50);
  assert.equal(L.costoDe(stock, 'Pantalón', '16'), null);
  assert.equal(L.costoDe(stock, 'Bufanda', '14'), null);
  assert.equal(L.costoDe({}, 'Pantalón', '14'), null);
  const raro = { compras: [fila('a', '2025-01-01', 'P', 'nino', '8', 1, 10, 'c'), fila('b', '2025-01-02', 'P', 'nino', '8', 2, 11, 'd')] };
  assert.equal(L.costoDe(raro, 'P', '8'), 10.67); // (10 + 22) / 3 rounded to 2 decimals
});

test('disponibles: only products and sizes with units left', () => {
  const todos = L.inventario(stock);
  const d = L.disponibles(stock);
  assert.ok(todos.some((p) => p.stock <= 0)); // fixture has a sold-out product
  assert.ok(d.every((p) => p.stock > 0 && p.tallas.length && p.tallas.every((t) => t.stock > 0)));
  assert.deepEqual(d.map((p) => p.clave), todos.filter((p) => p.stock > 0).map((p) => p.clave));
  assert.equal(d.some((p) => p.clave === 'casaca'), false);
  assert.deepEqual(L.disponibles({}), []);
});

test('historial: purchase rows sharing a grupo merge into one entry', () => {
  const h = L.historial(stock);
  assert.equal(h.length, 3 + 7 + 1); // g1, g2, g3 + 7 ventas + 1 gasto
  const g1 = h.find((r) => r.id === 'g1');
  assert.equal(g1.tipo_registro, 'compras');
  assert.equal(g1.grupo, 'g1');
  assert.deepEqual([g1.fecha, g1.prenda, g1.linea, g1.cantidad, g1.total, g1.costo_unitario, g1.creado],
    ['2025-03-01', 'Pantalón', 'nino', 12, 120, 10, '2025-03-01T08:00:00Z']);
  assert.deepEqual(g1.tallas, [{ talla: '12', cantidad: 4 }, { talla: '13', cantidad: 5 }, { talla: '14', cantidad: 3 }]);
  assert.ok(!h.some((r) => r.tipo_registro === 'compras' && r.id !== r.grupo));
  assert.deepEqual(h.map((r) => r.id).slice(0, 3), ['s7', 's6', 's5']);
});

test('historial: purchases without grupo stay as single entries', () => {
  const h = L.historial({ compras: [{ id: 'c1', fecha: '2025-03-03', prenda: 'Polo', cantidad: 10, total: 200, creado: 'z' }] });
  assert.equal(h.length, 1);
  assert.equal(h[0].id, 'c1');
  assert.equal(h[0].tipo_registro, 'compras');
});

test('historialProducto: ventas and merged compras of that product, newest first', () => {
  const h = L.historialProducto(stock, 'pantalón');
  assert.deepEqual(h.map((r) => r.id), ['s6', 's3', 's2', 's1', 'g2', 'g1']);
  assert.deepEqual(h.map((r) => r.tipo_registro), ['ventas', 'ventas', 'ventas', 'ventas', 'compras', 'compras']);
  assert.deepEqual(L.historialProducto(stock, 'casaca').map((r) => r.id), ['s5', 's4', 'g3']);
  assert.deepEqual(L.historialProducto(stock, 'nada'), []);
});

test('resumen counts per-talla purchase rows the same as before', () => {
  const r = L.resumen(stock, 'mes', '2025-03-10');
  assert.equal(r.compras, 30 + 40 + 50 + 20 + 100);
  assert.equal(r.prendasCompradas, 3 + 4 + 5 + 1 + 2);
});


// ---------- S20: capital (all-time) ----------

const compraCap = (total, cantidad, costo, talla, prenda) => ({
  id: 'c' + total + talla, grupo: 'g' + total, fecha: '2025-03-01', prenda: prenda || 'Polo', linea: 'adulto', talla: talla || 'M',
  cantidad: cantidad, costo_unitario: costo, total: total, creado: '2025-03-01T08:00:00Z',
});

test('capital: partially recovered — falta, porcentaje, ganancia total and stock valued at cost', () => {
  const c = L.capital({
    compras: [compraCap(100, 10, 10, 'M')],
    ventas: [
      { prenda: 'Polo', talla: 'M', precio: 30, ganancia: 20 },
      { prenda: 'Polo', talla: 'M', precio: 25, ganancia: 15 },
    ],
    gastos: [{ monto: 4 }, { monto: 1.5 }],
  });
  assert.deepEqual(c, {
    invertido: 100, vendido: 55, recuperado: 55, falta: 45, extra: 0, porcentaje: 55,
    gananciaVentas: 35, gastos: 5.5, gananciaTotal: 29.5, sinCosto: 0, stockValor: 80,
  });
});

test('capital: invertido 0 gives porcentaje 0 and falta 0 even with sales', () => {
  const c = L.capital({ compras: [], ventas: [{ prenda: 'X', precio: 40, ganancia: null }], gastos: [{ monto: 3 }] });
  assert.deepEqual(c, {
    invertido: 0, vendido: 40, recuperado: 0, falta: 0, extra: 0, porcentaje: 0,
    gananciaVentas: 0, gastos: 3, gananciaTotal: -3, sinCosto: 1, stockValor: 0,
  });
  const vacio = L.capital({});
  assert.deepEqual([vacio.invertido, vacio.vendido, vacio.porcentaje, vacio.falta, vacio.extra, vacio.gananciaTotal, vacio.stockValor],
    [0, 0, 0, 0, 0, 0, 0]);
});

test('capital: recovered exactly is 100% with nothing missing and no extra', () => {
  const c = L.capital({ compras: [compraCap(100, 5, 20, 'M')], ventas: [{ prenda: 'Polo', precio: 60, ganancia: 40 }, { prenda: 'Polo', precio: 40, ganancia: 20 }] });
  assert.deepEqual([c.invertido, c.vendido, c.recuperado, c.falta, c.extra, c.porcentaje], [100, 100, 100, 0, 0, 100]);
});

test('capital: above the capital caps porcentaje at 100 and reports the extra', () => {
  const c = L.capital({ compras: [compraCap(100, 10, 10, 'M')], ventas: [{ prenda: 'Polo', talla: 'M', precio: 130, ganancia: 60 }] });
  assert.deepEqual([c.vendido, c.recuperado, c.falta, c.extra, c.porcentaje], [130, 100, 0, 30, 100]);
});

test('capital: porcentaje is an integer and never shows 100 before the capital is back', () => {
  const casi = L.capital({ compras: [compraCap(1000, 10, 100, 'M')], ventas: [{ prenda: 'Polo', precio: 999, ganancia: null }] });
  assert.deepEqual([casi.falta, casi.porcentaje], [1, 99]);
  const tercio = L.capital({ compras: [compraCap(30, 3, 10, 'M')], ventas: [{ prenda: 'Polo', precio: 10, ganancia: 0 }] });
  assert.equal(tercio.porcentaje, 33);
});

test('capital: sales without costo count as vendido but not as ganancia; they are counted in sinCosto', () => {
  const c = L.capital({
    compras: [compraCap(200, 10, 20, 'M')],
    ventas: [
      { prenda: 'Polo', talla: 'M', precio: 50, ganancia: 30 },
      { prenda: 'Bufanda', talla: '', precio: 15, ganancia: null },
      { prenda: 'Polo', talla: 'M', precio: 10, ganancia: undefined },
    ],
    gastos: [{ monto: 10 }],
  });
  assert.deepEqual([c.vendido, c.gananciaVentas, c.sinCosto, c.gananciaTotal, c.falta], [75, 30, 2, 20, 125]);
});

test('capital: stockValor sums stock × costo of each size, ignores negative stock and unknown sales', () => {
  const c = L.capital(stock); // fixture from the stock tests
  // pantalón: 12→4×10, 13→4×10, 14→2×12.5; casaca M agotada → 0
  assert.equal(c.stockValor, 40 + 40 + 25);
  assert.equal(c.invertido, 30 + 40 + 50 + 20 + 100);
  assert.equal(c.vendido, 30 + 28 + 25 + 90 + 90 + 40 + 15);
  assert.equal(c.gastos, 4);
});

// ---------- S22d / C4: unusual price ----------

test('precioInusual: true only beyond 2.5x or below 0.4x the median of at least 3 past sales', () => {
  const d = { ventas: [35, 30, 40, 35].map((precio) => ({ prenda: 'Polo Básico', precio })) };
  assert.equal(L.precioInusual(d, ' polo  básico ', 350), true);
  assert.equal(L.precioInusual(d, 'Polo Básico', 3.5), true);
  assert.equal(L.precioInusual(d, 'Polo Básico', 35), false);
  assert.equal(L.precioInusual(d, 'Polo Básico', 87.5), false); // exactly 2.5x the median (35)
  assert.equal(L.precioInusual(d, 'Polo Básico', 14), false);   // exactly 0.4x
  assert.equal(L.precioInusual(d, 'Polo Básico', ''), false);
  assert.equal(L.precioInusual(d, 'Polo Básico', 'abc'), false);
  assert.equal(L.precioInusual(d, 'Otro', 1000), false);
  const pocas = { ventas: [{ prenda: 'Jean', precio: 60 }, { prenda: 'Jean', precio: 60 }] };
  assert.equal(L.precioInusual(pocas, 'Jean', 600), false);
  assert.equal(L.precioInusual({}, 'Jean', 600), false);
});

test('precioInusual boundaries and invalid input', () => {
  const d = (p) => ({ ventas: p.map((x) => ({ prenda: 'Polo', precio: x })) });
  const q = (p, x) => L.precioInusual(d(p), 'Polo', x);
  assert.deepEqual([q([10, 10, 10], 25), q([10, 10, 10], 25.01), q([10, 10, 10], 4), q([10, 10, 10], 3.99)], [false, true, false, true]);
  assert.equal(q([10, 10], 100), false);
  assert.deepEqual([q([10, 20, 30, 40], 63), q([10, 20, 30, 40], 62)], [true, false]);
  assert.deepEqual(['', null, undefined, 0, -5, 'abc', NaN].map((p) => q([10, 10, 10], p)), Array(7).fill(false));
});
