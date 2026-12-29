// Pure calculations for the app (also loaded by the Node tests).
(function (global) {
  const redondear = (n) => Math.round(n * 100) / 100;
  const dos = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getUTCFullYear() + '-' + dos(d.getUTCMonth() + 1) + '-' + dos(d.getUTCDate());
  const aFecha = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));

  function hoyISO(ahora) {
    const d = ahora || new Date();
    return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
  }

  // [desde, hasta] inclusive, or null for all time. Weeks start on Monday.
  function rango(periodo, hoy) {
    const d = aFecha(hoy);
    if (periodo === 'hoy') return [hoy, hoy];
    if (periodo === 'semana') {
      const lunes = new Date(d);
      lunes.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      const domingo = new Date(lunes);
      domingo.setUTCDate(lunes.getUTCDate() + 6);
      return [iso(lunes), iso(domingo)];
    }
    if (periodo === 'mes') {
      const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
      return [hoy.slice(0, 8) + '01', iso(fin)];
    }
    return null;
  }

  function resumen(datos, periodo, hoy) {
    const r = rango(periodo, hoy);
    const dentro = (x) => !r || (x.fecha >= r[0] && x.fecha <= r[1]);
    const suma = (lista, campo) => redondear(lista.reduce((t, x) => t + (Number(x[campo]) || 0), 0));
    const ventas = (datos.ventas || []).filter(dentro);
    const compras = (datos.compras || []).filter(dentro);
    const gastos = (datos.gastos || []).filter(dentro);
    const ganancia = suma(ventas, 'ganancia');
    const totalGastos = suma(gastos, 'monto');
    return {
      ventas: ventas.length,
      vendido: suma(ventas, 'precio'),
      ganancia: ganancia,
      sinCosto: ventas.filter((v) => v.ganancia == null).length,
      gastos: totalGastos,
      neto: redondear(ganancia - totalGastos),
      compras: suma(compras, 'total'),
      prendasCompradas: suma(compras, 'cantidad'),
    };
  }

  function historial(datos) {
    const todos = [];
    ['ventas', 'compras', 'gastos'].forEach((tipo) => {
      (datos[tipo] || []).forEach((x) => todos.push(Object.assign({ tipo_registro: tipo }, x)));
    });
    return todos.sort((a, b) =>
      a.fecha === b.fecha ? String(b.creado).localeCompare(String(a.creado)) : b.fecha.localeCompare(a.fecha));
  }

  function dinero(n, moneda) {
    const v = Number(n) || 0;
    return (v < 0 ? '-' : '') + moneda + ' ' + Math.abs(v).toFixed(2);
  }

  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
    'septiembre', 'octubre', 'noviembre', 'diciembre'];

  // "Hoy", "Ayer", "Sáb 1 mar" or "Mar 31 dic 2024" when the year differs.
  function etiquetaFecha(fecha, hoy) {
    if (fecha === hoy) return 'Hoy';
    const ayer = aFecha(hoy);
    ayer.setUTCDate(ayer.getUTCDate() - 1);
    if (fecha === iso(ayer)) return 'Ayer';
    const d = aFecha(fecha);
    return DIAS[d.getUTCDay()].slice(0, 3) + ' ' + d.getUTCDate() + ' ' + MESES[d.getUTCMonth()].slice(0, 3) +
      (fecha.slice(0, 4) === hoy.slice(0, 4) ? '' : ' ' + d.getUTCFullYear());
  }

  function fechaLarga(fecha) {
    const d = aFecha(fecha);
    return DIAS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()];
  }

  const Logica = { hoyISO, rango, resumen, historial, dinero, etiquetaFecha, fechaLarga };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logica;
  else global.Logica = Logica;
})(this);
