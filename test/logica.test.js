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
