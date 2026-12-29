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
