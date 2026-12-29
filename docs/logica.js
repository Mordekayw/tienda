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

  const claveProducto = (nombre) => String(nombre == null ? '' : nombre).trim().toLowerCase().replace(/\s+/g, ' ');

  const ORDEN_LETRAS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  // Numeric sizes ascending, then XS..XXL, then anything else alphabetical. Accepts strings or {talla} objects.
  function ordenarTallas(tallas) {
    const nombre = (t) => String(typeof t === 'string' ? t : t.talla).trim();
    const clasificar = (t) => {
      const n = nombre(t);
      if (/^\d+(\.\d+)?$/.test(n)) return [0, Number(n)];
      const i = ORDEN_LETRAS.indexOf(n.toUpperCase());
      return i >= 0 ? [1, i] : [2, 0];
    };
    return tallas.slice().sort((a, b) => {
      const ra = clasificar(a);
      const rb = clasificar(b);
      return ra[0] - rb[0] || ra[1] - rb[1] || (ra[0] === 2 ? nombre(a).localeCompare(nombre(b)) : 0);
    });
  }

  // Compras rows sharing a grupo become one entry; rows without grupo stay as they are.
  function unirCompras(filas) {
    const grupos = new Map();
    const salida = [];
    filas.forEach((x) => {
      if (!x.grupo) {
        salida.push(Object.assign({ tipo_registro: 'compras' }, x));
        return;
      }
      let g = grupos.get(x.grupo);
      if (!g) {
        g = { tipo_registro: 'compras', id: x.grupo, grupo: x.grupo, fecha: x.fecha, prenda: x.prenda, linea: x.linea,
          tallas: [], cantidad: 0, total: 0, costo_unitario: x.costo_unitario, creado: x.creado };
        grupos.set(x.grupo, g);
        salida.push(g);
      }
      g.tallas.push({ talla: x.talla, cantidad: Number(x.cantidad) || 0 });
      g.cantidad += Number(x.cantidad) || 0;
      g.total = redondear(g.total + (Number(x.total) || 0));
      if (String(x.creado) > String(g.creado)) g.creado = x.creado;
    });
    grupos.forEach((g) => { g.tallas = ordenarTallas(g.tallas); });
    return salida;
  }

  function historial(datos) {
    const todos = [];
    (datos.ventas || []).forEach((x) => todos.push(Object.assign({ tipo_registro: 'ventas' }, x)));
    unirCompras(datos.compras || []).forEach((x) => todos.push(x));
    (datos.gastos || []).forEach((x) => todos.push(Object.assign({ tipo_registro: 'gastos' }, x)));
    return todos.sort((a, b) =>
      a.fecha === b.fecha ? String(b.creado).localeCompare(String(a.creado)) : b.fecha.localeCompare(a.fecha));
  }

  function historialProducto(datos, clave) {
    const buscada = claveProducto(clave);
    return historial(datos).filter((x) => x.tipo_registro !== 'gastos' && claveProducto(x.prenda) === buscada);
  }

  const claveTalla = (t) => String(t == null ? '' : t).trim().toLowerCase();
  const estadoStock = (stock) => (stock <= 0 ? 'agotado' : stock <= 2 ? 'poco' : 'ok');

  // Stock per product and talla, from purchases registered in the app minus matching sales.
  function inventario(datos) {
    const compras = (datos.compras || []).map((x, i) => [x, i]).sort((a, b) =>
      String(a[0].fecha).localeCompare(String(b[0].fecha)) || String(a[0].creado).localeCompare(String(b[0].creado)) || a[1] - b[1]);
    const productos = new Map();
    compras.forEach(([x]) => {
      const clave = claveProducto(x.prenda);
      let p = productos.get(clave);
      if (!p) {
        p = { clave: clave, tallas: new Map(), invertido: 0, vendidoMonto: 0, ganancia: 0 };
        productos.set(clave, p);
      }
      p.nombre = String(x.prenda).trim(); // the last purchase wins
      p.linea = x.linea;
      p.invertido = redondear(p.invertido + (Number(x.total) || 0));
      const k = claveTalla(x.talla);
      let t = p.tallas.get(k);
      if (!t) {
        t = { talla: String(x.talla).trim(), comprado: 0, vendido: 0, costoTotal: 0 };
        p.tallas.set(k, t);
      }
      const cantidad = Number(x.cantidad) || 0;
      t.comprado += cantidad;
      t.costoTotal += (Number(x.costo_unitario) || 0) * cantidad;
    });
    (datos.ventas || []).forEach((v) => {
      const p = productos.get(claveProducto(v.prenda));
      const t = p && p.tallas.get(claveTalla(v.talla));
      if (!t) return;
      t.vendido += 1;
      p.vendidoMonto = redondear(p.vendidoMonto + (Number(v.precio) || 0));
      p.ganancia = redondear(p.ganancia + (Number(v.ganancia) || 0));
    });
    return Array.from(productos.values()).map((p) => {
      const tallas = ordenarTallas(Array.from(p.tallas.values())).map((t) => {
        const stock = t.comprado - t.vendido;
        return { talla: t.talla, comprado: t.comprado, vendido: t.vendido, stock: stock,
          costo: t.comprado > 0 ? redondear(t.costoTotal / t.comprado) : null, estado: estadoStock(stock) };
      });
      const suma = (campo) => tallas.reduce((total, t) => total + t[campo], 0);
      return { clave: p.clave, nombre: p.nombre, linea: p.linea, stock: suma('stock'), comprado: suma('comprado'),
        vendido: suma('vendido'), invertido: p.invertido, vendidoMonto: p.vendidoMonto, ganancia: p.ganancia, tallas: tallas };
    }).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  function costoDe(datos, nombre, talla) {
    const clave = claveProducto(nombre);
    const p = inventario(datos).find((x) => x.clave === clave);
    const t = p && p.tallas.find((x) => claveTalla(x.talla) === claveTalla(talla));
    return t ? t.costo : null;
  }

  // Products with units left, each showing only its sizes in stock.
  function disponibles(datos) {
    return inventario(datos).filter((p) => p.stock > 0)
      .map((p) => Object.assign({}, p, { tallas: p.tallas.filter((t) => t.stock > 0) }));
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

  // 'Tu capital' (all time): did the sales give back what the purchases cost, and what is the total profit.
  // porcentaje is an integer 0..100 that only reaches 100 once the capital is fully recovered.
  function capital(datos) {
    const suma = (lista, campo) => redondear((lista || []).reduce((t, x) => t + (Number(x[campo]) || 0), 0));
    const ventas = datos.ventas || [];
    const invertido = suma(datos.compras, 'total');
    const vendido = sumaPrecio(ventas);
    const falta = redondear(Math.max(invertido - vendido, 0));
    const gananciaVentas = sumaGan(ventas);
    const gastos = suma(datos.gastos, 'monto');
    let porcentaje = 0;
    if (invertido > 0) porcentaje = falta > 0 ? Math.min(99, Math.round(vendido / invertido * 100)) : 100;
    const stockValor = redondear(inventario(datos).reduce((total, p) => total + p.tallas.reduce(
      (t, x) => t + Math.max(x.stock, 0) * (x.costo || 0), 0), 0));
    return {
      invertido: invertido,
      vendido: vendido,
      recuperado: invertido > 0 ? Math.min(vendido, invertido) : 0,
      falta: invertido > 0 ? falta : 0,
      extra: invertido > 0 ? redondear(Math.max(vendido - invertido, 0)) : 0,
      porcentaje: porcentaje,
      gananciaVentas: gananciaVentas,
      gastos: gastos,
      gananciaTotal: redondear(gananciaVentas - gastos),
      sinCosto: ventas.filter((v) => v.ganancia == null).length,
      stockValor: stockValor,
    };
  }

  // S22d: warns (never blocks) when a sale price is far from what that product usually sells for.
  function precioInusual(datos, nombre, precio) {
    const p = Number(precio);
    if (precio === '' || precio == null || !(p > 0)) return false;
    const clave = claveProducto(nombre);
    const previos = (datos.ventas || []).filter((x) => claveProducto(x.prenda) === clave && Number(x.precio) > 0)
      .map((x) => Number(x.precio)).sort((a, b) => a - b);
    if (previos.length < 3) return false;
    const m = previos.length;
    const mediana = m % 2 ? previos[(m - 1) / 2] : (previos[m / 2 - 1] + previos[m / 2]) / 2;
    return p > 2.5 * mediana || p < 0.4 * mediana;
  }

  const Logica = { hoyISO, rango, resumen, claveProducto, ordenarTallas, inventario, costoDe, disponibles, historial, historialProducto, dinero, etiquetaFecha, fechaLarga, serieVentas, topPrendas, pagoVentas, capital, precioInusual };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logica;
  else global.Logica = Logica;
})(this);
