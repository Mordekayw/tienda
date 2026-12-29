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


  const sumaGan = (lista) => redondear(lista.reduce((t, x) => t + (Number(x.ganancia) || 0), 0));
  const sumaPrecio = (lista) => redondear(lista.reduce((t, x) => t + (Number(x.precio) || 0), 0));

  function ventasDelPeriodo(datos, periodo, hoy) {
    const r = rango(periodo, hoy);
    return (datos.ventas || []).filter((x) => !r || (x.fecha >= r[0] && x.fecha <= r[1]));
  }

  // Bars for 'Ventas por día': hoy/semana = Mon–Sun of this week, mes = each day,
  // todo = last 12 months (by month). Each point: vendido, ganancia (only sales with costo), cantidad.
  function serieVentas(datos, periodo, hoy) {
    const ventas = datos.ventas || [];
    const puntos = [];
    if (periodo === 'todo') {
      const d = aFecha(hoy);
      for (let i = 11; i >= 0; i--) {
        const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
        puntos.push({ clave: iso(m).slice(0, 7), etiqueta: MESES[m.getUTCMonth()].slice(0, 3),
          titulo: MESES[m.getUTCMonth()] + ' ' + m.getUTCFullYear() });
      }
    } else {
      const [desde, hasta] = rango(periodo === 'mes' ? 'mes' : 'semana', hoy);
      for (let d = aFecha(desde); iso(d) <= hasta; d.setUTCDate(d.getUTCDate() + 1)) {
        const f = iso(d);
        puntos.push({ clave: f, etiqueta: periodo === 'mes' ? String(d.getUTCDate()) : DIAS[d.getUTCDay()].slice(0, 3),
          titulo: fechaLarga(f) });
      }
    }
    const largo = periodo === 'todo' ? 7 : 10;
    return puntos.map((p) => {
      const lista = ventas.filter((x) => String(x.fecha).slice(0, largo) === p.clave);
      return Object.assign(p, { vendido: sumaPrecio(lista), ganancia: sumaGan(lista), cantidad: lista.length });
    });
  }

  // 'Lo que más se vende': top prendas by number of sales (ties: higher total), names merged ignoring case/spaces.
  function topPrendas(datos, periodo, hoy, max) {
    const grupos = new Map();
    ventasDelPeriodo(datos, periodo, hoy).forEach((x) => {
      const nombre = String(x.prenda || '').trim();
      if (!nombre) return;
      const clave = nombre.toLowerCase();
      const g = grupos.get(clave) || { prenda: nombre, cantidad: 0, total: 0 };
      g.cantidad += 1;
      g.total = redondear(g.total + (Number(x.precio) || 0));
      grupos.set(clave, g);
    });
    return Array.from(grupos.values())
      .sort((a, b) => b.cantidad - a.cantidad || b.total - a.total || a.prenda.localeCompare(b.prenda))
      .slice(0, max || 5);
  }

  // 'Cómo te pagan': one entry per method plus 'Sin indicar' (empty or unknown), always all present.
  function pagoVentas(datos, periodo, hoy, metodos) {
    const lista = (metodos || ['Efectivo', 'Yape']).concat(['Sin indicar']);
    const filas = lista.map((m) => ({ metodo: m, cantidad: 0, monto: 0 }));
    ventasDelPeriodo(datos, periodo, hoy).forEach((x) => {
      const f = filas.find((y) => y.metodo === x.metodo_pago) || filas[filas.length - 1];
      f.cantidad += 1;
      f.monto = redondear(f.monto + (Number(x.precio) || 0));
    });
    return filas;
  }

  const Logica = { hoyISO, rango, resumen, historial, dinero, etiquetaFecha, fechaLarga, serieVentas, topPrendas, pagoVentas };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logica;
  else global.Logica = Logica;
})(this);
