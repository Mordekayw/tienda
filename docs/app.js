(function () {
  const C = window.CONFIG;
  const L = window.Logica;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const dinero = (n) => L.dinero(n, C.MONEDA);

  let datos = { ventas: [], compras: [], gastos: [] };
  let cargado = false;
  let errorCarga = null;
  let pin = localStorage.getItem('tienda_pin') || '';
  let periodo = 'hoy';
  let filtro = 'todo';
  let vistaActual = 'inicio';
  let ultimoNeto = {}; // last amount shown in each hero, so the next one counts from it

  // ---------- icons (Lucide paths; constant markup only, never user data) ----------

  const ICONOS = {
    bolsa: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    caja: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    recibo: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
    inicio: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    grafico: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    lista: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    basura: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    atras: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    ok: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    alerta: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    actualizar: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    salir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    exito: '<circle class="exito-circulo" pathLength="1" cx="12" cy="12" r="10"/><path class="exito-check" pathLength="1" d="m7.5 12.5 3 3 6-6.5"/>',
    nube: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/><path d="m2 2 20 20"/>',
  };

  function icono(nombre) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ico');
    svg.innerHTML = ICONOS[nombre];
    return svg;
  }

  // Small DOM helper; user text always goes through textContent.
  function el(tag, props, hijos) {
    const e = document.createElement(tag);
    Object.assign(e, props || {});
    (hijos || []).forEach((h) => h != null && e.append(h));
    return e;
  }

  // ---------- API ----------

  async function api(peticion) {
    if (!C.API_URL || C.API_URL.indexOf('PEGAR') === 0) {
      throw new Error('Falta configurar API_URL en config.js');
    }
    let r;
    try {
      const res = await fetch(C.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ pin: pin }, peticion)),
      });
      r = await res.json();
    } catch (e) {
      throw new Error('No se pudo conectar. Revisá el internet e intentá de nuevo.');
    }
    if (!r.ok) {
      if (r.error === 'PIN incorrecto') salir();
      throw new Error(r.error);
    }
    return r;
  }

  async function cargar() {
    const boton = $('#actualizar');
    boton.classList.add('girando');
    try {
      datos = (await api({ accion: 'listar' })).datos;
      cargado = true;
      errorCarga = null;
    } catch (e) {
      errorCarga = e.message;
      if (cargado) avisar(e.message, true);
    } finally {
      boton.classList.remove('girando');
      pintar();
    }
  }

  // ---------- feedback ----------

  let temporizador;
  function avisar(texto, esError) {
    const a = $('#aviso');
    a.replaceChildren(icono(esError ? 'alerta' : 'ok'), el('span', { textContent: texto }));
    a.className = 'aviso' + (esError ? ' error' : '');
    a.hidden = false;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { a.hidden = true; }, esError ? 5000 : 2500);
  }

  let temporizadorExito;
  function cerrarExito() {
    clearTimeout(temporizadorExito);
    $('#exito').hidden = true;
  }

  // Animated "saved" popup; closes by itself after ~1.8s or on tap.
  function exito(titulo, lineas) {
    const caja = $('#exito');
    caja.replaceChildren(el('div', { className: 'exito-tarjeta' }, [
      el('div', { className: 'exito-icono' }, [icono('exito')]),
      el('h2', { textContent: titulo }),
    ].concat(lineas.map((l) => el('p', { className: l.clase || '', textContent: l.texto })))));
    caja.hidden = false;
    clearTimeout(temporizadorExito);
    temporizadorExito = setTimeout(cerrarExito, 1800);
  }

  function lineasGuardado(tipo, x) {
    if (tipo === 'ventas') {
      const l = [{ texto: x.prenda + ' · ' + dinero(x.precio) }];
      if (x.ganancia != null) l.push({ texto: 'Ganancia: ' + dinero(x.ganancia), clase: 'exito-ganancia' + (x.ganancia < 0 ? ' perdida' : '') });
      return l;
    }
    if (tipo === 'compras') {
      return [{ texto: x.prenda + ' · ' + plural(x.cantidad, 'unidad', 'unidades') + ' · ' + dinero(x.total) }];
    }
    return [{ texto: x.concepto + ' · ' + dinero(x.monto) }];
  }

  function confirmar(titulo, texto) {
    const d = $('#confirmar');
    $('#confirmar-titulo').textContent = titulo;
    $('#confirmar-texto').textContent = texto;
    d.returnValue = '';
    d.showModal();
    return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true }));
  }

  // ---------- navigation ----------

  function ir(vista) {
    vistaActual = vista;
    $$('#app .vista').forEach((v) => { v.hidden = v.id !== 'vista-' + vista; });
    $$('.nav button').forEach((b) => {
      if (b.dataset.ir === vista) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    document.body.classList.toggle('en-form', vista === 'form');
    window.scrollTo(0, 0);
    pintar();
  }

  function pintar() {
    $('#fecha-hoy').textContent = L.fechaLarga(L.hoyISO());
    if (vistaActual === 'inicio') pintarInicio();
    if (vistaActual === 'resumen') pintarResumen();
    if (vistaActual === 'historial') pintarHistorial();
  }

  // ---------- shared pieces ----------

  const ETIQUETA_PERIODO = { hoy: 'Te queda hoy', semana: 'Te queda esta semana', mes: 'Te queda este mes', todo: 'Te queda en total' };

  const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Counts the hero amount from the previous value to the new one (text is already final if motion is off).
  function contar(nodo, clave, hasta) {
    const desde = ultimoNeto[clave] == null ? 0 : ultimoNeto[clave];
    if (desde === hasta || sinMovimiento()) { ultimoNeto[clave] = hasta; return; }
    const t0 = performance.now();
    nodo.textContent = dinero(desde);
    const paso = (t) => {
      if (!nodo.isConnected) return; // view repainted: the next paint restarts from the last finished value
      const k = Math.min(1, (t - t0) / 700);
      nodo.textContent = dinero(desde + (hasta - desde) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(paso); else ultimoNeto[clave] = hasta;
    };
    requestAnimationFrame(paso);
  }

  function hero(r, p, clave) {
    const sinCosto = r.sinCosto > 0 ? el('p', { className: 'hero-nota' }, [icono('alerta'), el('span', {
      textContent: r.sinCosto + (r.sinCosto === 1 ? ' venta no tiene costo' : ' ventas no tienen costo') +
        ': su ganancia no se cuenta (ganancia sin calcular).',
    })]) : null;
    const cifra = (t, v) => el('div', {}, [el('span', { textContent: t }), el('strong', { textContent: v })]);
    const monto = el('strong', { className: 'hero-monto', textContent: cargado ? dinero(r.neto) : '—' });
    if (cargado) contar(monto, clave, r.neto);
    return el('div', { className: 'hero' }, [
      el('span', { className: 'hero-etiqueta', textContent: ETIQUETA_PERIODO[p] }),
      monto,
      el('div', { className: 'hero-cifras' }, [
        cifra('Vendido', dinero(r.vendido)),
        cifra('Ganancia', dinero(r.ganancia)),
        cifra('Gastos', dinero(r.gastos)),
      ]),
      sinCosto,
    ]);
  }

  function describir(x) {
    const talla = x.talla ? ' · Talla ' + x.talla : '';
    const pago = x.metodo_pago ? ' · ' + x.metodo_pago : '';
    if (x.tipo_registro === 'ventas') {
      return {
        icono: 'bolsa', titulo: x.prenda, detalle: (x.tipo ? x.tipo : 'Venta') + talla + pago,
        monto: '+' + dinero(x.precio),
        extra: x.ganancia == null ? 'Sin costo' : 'Ganó ' + dinero(x.ganancia),
      };
    }
    if (x.tipo_registro === 'compras') {
      return {
        icono: 'caja', titulo: x.prenda, detalle: x.cantidad + (x.cantidad === 1 ? ' unidad' : ' unidades') + talla,
        monto: dinero(x.total), extra: dinero(x.costo_unitario) + ' c/u',
      };
    }
    return { icono: 'recibo', titulo: x.concepto, detalle: 'Gasto' + pago, monto: '−' + dinero(x.monto), extra: '' };
  }

  const NOMBRE_TIPO = { ventas: 'la venta', compras: 'la compra', gastos: 'el gasto' };

  function movimiento(x, borrable, i) {
    const d = describir(x);
    const hijos = [
      el('span', { className: 'mov-icono' }, [icono(d.icono)]),
      el('div', { className: 'mov-texto' }, [el('strong', { textContent: d.titulo }), el('small', { textContent: d.detalle })]),
      el('div', { className: 'mov-monto' }, [el('strong', { textContent: d.monto }), d.extra ? el('small', { textContent: d.extra }) : null]),
    ];
    if (borrable) {
      const b = el('button', { type: 'button', className: 'mov-borrar' }, [icono('basura')]);
      b.setAttribute('aria-label', 'Borrar ' + NOMBRE_TIPO[x.tipo_registro] + ' ' + d.titulo);
      b.addEventListener('click', () => borrarRegistro(x, d));
      hijos.push(b);
    }
    const li = el('li', { className: 'mov mov-' + x.tipo_registro }, hijos);
    li.style.setProperty('--i', String(Math.min(i || 0, 8)));
    return li;
  }

  function estado(iconoNombre, titulo, texto, accion) {
    return el('div', { className: 'estado' }, [icono(iconoNombre), el('strong', { textContent: titulo }),
      el('span', { textContent: texto }), accion || null]);
  }

  function estadoCarga() {
    if (errorCarga && !cargado) {
      const b = el('button', { type: 'button', className: 'btn btn-secundario', textContent: 'Reintentar' });
      b.addEventListener('click', cargar);
      return estado('nube', 'No se pudieron cargar los datos', errorCarga, b);
    }
    if (!cargado) {
      const lista = el('ul', { className: 'movs' }, [0, 1, 2].map(() => el('li', { className: 'esqueleto' })));
      lista.setAttribute('aria-label', 'Cargando');
      return lista;
    }
    return null;
  }

  // ---------- views ----------

  function pintarInicio() {
    const hoy = L.hoyISO();
    $('#hero-hoy').replaceChildren(hero(L.resumen(datos, 'hoy', hoy), 'hoy', 'inicio'));
    const destino = $('#lista-hoy');
    const pendiente = estadoCarga();
    if (pendiente) return destino.replaceWith(conId(pendiente, 'lista-hoy'));
    const items = L.historial(datos).filter((x) => x.fecha === hoy);
    destino.replaceWith(conId(items.length
      ? el('ul', { className: 'movs' }, items.map((x, i) => movimiento(x, false, i)))
      : estado('lista', 'Todavía no anotaste nada hoy', 'Tocá “Venta” para anotar la primera.'), 'lista-hoy'));
  }

  function conId(nodo, id) { nodo.id = id; return nodo; }

  function pintarResumen() {
    const r = L.resumen(datos, periodo, L.hoyISO());
    $('#hero-periodo').replaceChildren(hero(r, periodo, 'resumen'));
    pintarGraficos();
    const fila = (t, v, clase) => el('div', { className: 'fila' + (clase ? ' ' + clase : '') },
      [el('span', { textContent: t }), el('strong', { textContent: v })]);
    const netoClase = r.neto < 0 ? 'negativo' : 'positivo';
    const total = fila('Te queda', dinero(r.neto), 'fila-total');
    total.lastChild.classList.add(netoClase);
    $('#detalle-periodo').replaceChildren(
      el('div', { className: 'tarjeta' }, [
        el('p', { className: 'tarjeta-titulo', textContent: 'Ventas' }),
        fila('Prendas vendidas', String(r.ventas)),
        fila('Total vendido', dinero(r.vendido)),
        fila('Ganancia de las ventas', dinero(r.ganancia)),
        fila('Gastos (pasaje, menú…)', '−' + dinero(r.gastos)),
        total,
      ]),
      el('div', { className: 'tarjeta' }, [
        el('p', { className: 'tarjeta-titulo', textContent: 'Mercadería comprada' }),
        fila('Prendas', String(r.prendasCompradas)),
        fila('Invertido', dinero(r.compras)),
      ]));
  }

  // ---------- charts (plain DOM/CSS; user text only via textContent) ----------

  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);

  function tarjetaGrafico(titulo, hijos) {
    return el('div', { className: 'tarjeta tarjeta-grafico' },
      [el('p', { className: 'tarjeta-titulo', textContent: titulo })].concat(hijos));
  }

  function vacioGrafico() {
    return el('p', { className: 'vacio-grafico' }, [icono('grafico'), el('span', { textContent: 'Sin ventas en este período' })]);
  }

  function graficoVentas(serie, p) {
    const titulo = p === 'todo' ? 'Ventas por mes' : 'Ventas por día';
    const cantidad = serie.reduce((t, x) => t + x.cantidad, 0);
    if (!cantidad) return tarjetaGrafico(titulo, [vacioGrafico()]);
    const max = Math.max.apply(null, serie.map((x) => x.vendido));
    const mejor = serie.reduce((a, x) => (x.vendido > a.vendido ? x : a), serie[0]);
    const total = serie.reduce((t, x) => t + x.vendido, 0);
    const pista = 'Tocá una barra para ver los montos.';
    const detalle = el('div', { className: 'grafico-detalle', textContent: pista });
    detalle.setAttribute('aria-live', 'polite');
    const texto = (x) => x.titulo + ': ' + (x.cantidad
      ? 'vendido ' + dinero(x.vendido) + ', ganancia ' + dinero(x.ganancia) + ' (' + plural(x.cantidad, 'venta', 'ventas') + ')'
      : 'sin ventas');
    const columnas = serie.map((x, i) => {
      const b = el('button', { type: 'button', className: 'col' });
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', texto(x));
      const barra = el('span', { className: 'col-barra' }, [el('span', { className: 'col-gan' })]);
      barra.style.height = (x.vendido ? Math.max(3, x.vendido / max * 100) : 0) + '%';
      barra.firstChild.style.height = (x.vendido && x.ganancia > 0 ? Math.min(100, x.ganancia / x.vendido * 100) : 0) + '%';
      barra.style.setProperty('--d', Math.min(i * 18, 400) + 'ms');
      const visible = p !== 'mes' || x.etiqueta === '1' || Number(x.etiqueta) % 5 === 0;
      b.append(el('span', { className: 'col-area' }, [barra]), el('span', { className: 'col-et', textContent: visible ? x.etiqueta : '' }));
      b.addEventListener('click', () => {
        const activa = b.getAttribute('aria-pressed') === 'true';
        columnas.forEach((o) => o.setAttribute('aria-pressed', 'false'));
        if (activa) return detalle.replaceChildren(pista);
        b.setAttribute('aria-pressed', 'true');
        detalle.replaceChildren(el('strong', { textContent: x.titulo }), el('span', { textContent: x.cantidad
          ? 'Vendido ' + dinero(x.vendido) + ' · Ganancia ' + dinero(x.ganancia) + ' · ' + plural(x.cantidad, 'venta', 'ventas')
          : 'Sin ventas' }));
      });
      return b;
    });
    const resumenSr = el('p', { className: 'sr', textContent: titulo + '. Total vendido ' + dinero(total) + ' en ' +
      plural(cantidad, 'venta', 'ventas') + '. Mayor venta: ' + mejor.titulo + ', ' + dinero(mejor.vendido) + '.' });
    const grafico = el('div', { className: 'grafico grafico-' + p }, columnas);
    grafico.setAttribute('role', 'group');
    grafico.setAttribute('aria-label', titulo);
    return tarjetaGrafico(titulo, [
      resumenSr,
      el('div', { className: 'leyenda' }, [
        el('span', { className: 'leyenda-item' }, [el('i', { className: 'punto punto-vendido' }), 'Vendido']),
        el('span', { className: 'leyenda-item' }, [el('i', { className: 'punto punto-ganancia' }), 'Ganancia']),
        el('span', { className: 'leyenda-max', textContent: 'Máx. ' + dinero(max) }),
      ]),
      grafico, detalle,
    ]);
  }

  function graficoTop(top) {
    const titulo = 'Lo que más se vende';
    if (!top.length) return tarjetaGrafico(titulo, [vacioGrafico()]);
    const max = top[0].cantidad;
    const filas = top.map((x, i) => {
      const barra = el('span', { className: 'pista-barra' });
      barra.style.width = (x.cantidad / max * 100) + '%';
      barra.style.setProperty('--d', i * 80 + 'ms');
      return el('li', { className: 'top-fila' }, [
        el('div', { className: 'top-texto' }, [
          el('strong', { textContent: x.prenda }),
          el('span', { textContent: plural(x.cantidad, 'venta', 'ventas') + ' · ' + dinero(x.total) }),
        ]),
        el('span', { className: 'pista' }, [barra]),
      ]);
    });
    return tarjetaGrafico(titulo, [el('ol', { className: 'top' }, filas)]);
  }

  const CLASE_PAGO = { Efectivo: 'pago-efectivo', Yape: 'pago-yape' };

  function graficoPago(pago) {
    const titulo = 'Cómo te pagan';
    const total = pago.reduce((t, x) => t + x.monto, 0);
    if (!pago.some((x) => x.cantidad)) return tarjetaGrafico(titulo, [vacioGrafico()]);
    const clase = (x) => CLASE_PAGO[x.metodo] || 'pago-sin';
    const barra = el('div', { className: 'pago-barra' }, pago.filter((x) => x.monto > 0).map((x) => {
      const seg = el('span', { className: 'pago-seg ' + clase(x) });
      seg.style.width = (x.monto / total * 100) + '%';
      return seg;
    }));
    barra.setAttribute('aria-hidden', 'true');
    const filas = pago.map((x) => el('li', { className: 'pago-fila' }, [
      el('i', { className: 'punto ' + clase(x) }),
      el('span', { className: 'pago-nombre' }, [el('strong', { textContent: x.metodo }),
        el('small', { textContent: plural(x.cantidad, 'venta', 'ventas') + (total ? ' · ' + Math.round(x.monto / total * 100) + '%' : '') })]),
      el('strong', { className: 'pago-monto', textContent: dinero(x.monto) }),
    ]));
    return tarjetaGrafico(titulo, [barra, el('ul', { className: 'pago-lista' }, filas)]);
  }

  function pintarGraficos() {
    const destino = $('#graficos');
    if (!cargado) return destino.replaceChildren();
    const hoy = L.hoyISO();
    destino.replaceChildren(
      graficoVentas(L.serieVentas(datos, periodo, hoy), periodo),
      graficoTop(L.topPrendas(datos, periodo, hoy)),
      graficoPago(L.pagoVentas(datos, periodo, hoy, C.METODOS_PAGO)));
  }

  const VACIO_FILTRO = { ventas: 'No hay ventas anotadas', compras: 'No hay compras anotadas', gastos: 'No hay gastos anotados' };

  function pintarHistorial() {
    const destino = $('#lista-historial');
    const pendiente = estadoCarga();
    if (pendiente) return destino.replaceChildren(pendiente);
    const hoy = L.hoyISO();
    const items = L.historial(datos).filter((x) => filtro === 'todo' || x.tipo_registro === filtro);
    if (!items.length) {
      if (filtro === 'todo') return destino.replaceChildren(estado('lista', 'Todavía no hay nada anotado', 'Lo que anotes va a aparecer acá.'));
      const b = el('button', { type: 'button', className: 'btn btn-secundario', textContent: 'Ver todo' });
      b.addEventListener('click', () => elegirFiltro('todo'));
      return destino.replaceChildren(estado('lista', VACIO_FILTRO[filtro], 'Probá con otro filtro.', b));
    }
    const nodos = [];
    let fecha = null;
    let lista = null;
    let n = 0;
    items.forEach((x) => {
      if (x.fecha !== fecha) {
        fecha = x.fecha;
        const delDia = items.filter((y) => y.fecha === fecha).length;
        nodos.push(el('h3', { className: 'grupo-fecha' }, [el('span', { textContent: L.etiquetaFecha(fecha, hoy) }),
          el('span', { textContent: delDia + (delDia === 1 ? ' movimiento' : ' movimientos') })]));
        lista = el('ul', { className: 'movs' });
        nodos.push(lista);
      }
      lista.append(movimiento(x, true, n++));
    });
    destino.replaceChildren.apply(destino, nodos);
  }

  function elegirFiltro(f) {
    filtro = f;
    $$('#filtros button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filtro === f)));
    pintarHistorial();
  }

  async function borrarRegistro(x, d) {
    const si = await confirmar('¿Borrar ' + NOMBRE_TIPO[x.tipo_registro] + '?',
      d.titulo + ' · ' + d.monto + ' · ' + L.etiquetaFecha(x.fecha, L.hoyISO()) + '. No se puede deshacer.');
    if (!si) return;
    try {
      await api({ accion: 'borrar', tipo: x.tipo_registro, id: x.id });
      datos[x.tipo_registro] = datos[x.tipo_registro].filter((y) => y.id !== x.id);
      pintar();
      avisar('Borrado');
    } catch (e) {
      avisar(e.message, true);
    }
  }

  // ---------- forms ----------

  const TALLAS = ['XS', 'S', 'M', 'L', 'XL'];

  const FORMULARIOS = {
    ventas: {
      titulo: 'Nueva venta', boton: 'Guardar venta', listo: 'Venta guardada',
      campos: [
        { id: 'prenda', etiqueta: '¿Qué vendiste?', tipo: 'texto', requerido: true, ayuda: 'Ej: Polo, Jean, Vestido', sugerir: true },
        { id: 'precio', etiqueta: '¿A cuánto la vendiste?', tipo: 'dinero', requerido: true },
        { id: 'costo', etiqueta: '¿Cuánto te costó?', opcional: 'si sabés', tipo: 'dinero' },
        { id: 'metodo_pago', etiqueta: '¿Cómo te pagaron?', opcional: 'opcional', tipo: 'opciones', valores: () => C.METODOS_PAGO },
      ],
      extra: [
        { id: 'talla', etiqueta: 'Talla', tipo: 'texto', ayuda: 'Ej: M, 38', atajos: TALLAS },
        { id: 'tipo', etiqueta: 'Tipo de prenda', tipo: 'texto', ayuda: 'Ej: Polo, Jean, Vestido' },
        { id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha' },
      ],
      calculo: (v) => {
        if (v.precio === '' || v.costo === '') {
          return { texto: v.precio === '' ? 'La ganancia se calcula sola' : 'Anotá el costo para calcular la ganancia' };
        }
        const g = v.precio - v.costo;
        return { texto: 'Ganancia', valor: dinero(g), clase: g < 0 ? 'perdida' : 'listo' };
      },
    },
    compras: {
      titulo: 'Nueva compra', boton: 'Guardar compra', listo: 'Compra guardada',
      campos: [
        { id: 'prenda', etiqueta: '¿Qué compraste?', tipo: 'texto', requerido: true, ayuda: 'Ej: Polo', sugerir: true },
        { id: 'talla', etiqueta: 'Talla', tipo: 'texto', ayuda: 'Ej: M, 38', atajos: TALLAS },
        { id: 'cantidad', etiqueta: '¿Cuántas?', tipo: 'entero', requerido: true },
        { id: 'total', etiqueta: '¿Cuánto pagaste en total?', tipo: 'dinero', requerido: true },
      ],
      extra: [{ id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha' }],
      calculo: (v) => (v.total !== '' && Number(v.cantidad) > 0
        ? { texto: 'Cada una te costó', valor: dinero(v.total / v.cantidad), clase: 'listo' }
        : { texto: 'Te calculo cuánto costó cada una' }),
    },
    gastos: {
      titulo: 'Nuevo gasto', boton: 'Guardar gasto', listo: 'Gasto guardado',
      campos: [
        { id: 'concepto', etiqueta: '¿En qué gastaste?', tipo: 'texto', requerido: true, ayuda: 'Ej: Pasaje', atajos: ['Pasaje', 'Menú'] },
        { id: 'monto', etiqueta: '¿Cuánto?', tipo: 'dinero', requerido: true },
        { id: 'metodo_pago', etiqueta: '¿Cómo pagaste?', opcional: 'opcional', tipo: 'opciones', valores: () => C.METODOS_PAGO },
      ],
      extra: [{ id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha' }],
      calculo: null,
    },
  };

  function prendasConocidas() {
    const nombres = new Set();
    datos.ventas.concat(datos.compras).forEach((x) => x.prenda && nombres.add(String(x.prenda)));
    return Array.from(nombres).sort();
  }

  function grupoOpciones(valores, input, alElegir) {
    const botones = valores.map((v) => {
      const b = el('button', { type: 'button', textContent: v });
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        const activo = b.getAttribute('aria-pressed') === 'true';
        botones.forEach((o) => o.setAttribute('aria-pressed', 'false'));
        if (!activo) b.setAttribute('aria-pressed', 'true');
        alElegir(activo ? '' : v);
      });
      return b;
    });
    if (input) {
      input.addEventListener('input', () => botones.forEach((o) =>
        o.setAttribute('aria-pressed', String(o.textContent === input.value))));
    }
    return el('div', { className: 'opciones' }, botones);
  }

  function crearCampo(c, form) {
    const idInput = 'campo-' + c.id;
    const etiqueta = el(c.tipo === 'opciones' ? 'p' : 'label', { className: c.tipo === 'opciones' ? 'campo-etiqueta' : '' },
      [c.etiqueta, c.opcional ? el('small', { textContent: ' (' + c.opcional + ')' }) : null]);
    if (c.tipo !== 'opciones') etiqueta.htmlFor = idInput;
    const caja = el('div', { className: 'campo' }, [etiqueta]);

    if (c.tipo === 'opciones') {
      const oculto = el('input', { type: 'hidden', name: c.id, value: '' });
      caja.append(oculto, grupoOpciones(c.valores(), null, (v) => { oculto.value = v; }));
      return caja;
    }

    const input = el('input', { id: idInput, name: c.id, className: 'input', placeholder: c.ayuda || '' });
    if (c.tipo === 'dinero') Object.assign(input, { type: 'number', inputMode: 'decimal', step: '0.01', min: '0', placeholder: '0.00' });
    if (c.tipo === 'entero') Object.assign(input, { type: 'number', inputMode: 'numeric', step: '1', min: '1', placeholder: '1' });
    if (c.tipo === 'fecha') Object.assign(input, { type: 'date', value: L.hoyISO() });
    if (c.tipo === 'texto') Object.assign(input, { type: 'text', maxLength: 60, autocapitalize: 'sentences', autocomplete: 'off' });
    if (c.requerido) input.setAttribute('aria-required', 'true');
    input.addEventListener('input', () => input.removeAttribute('aria-invalid'));

    caja.append(c.tipo === 'dinero'
      ? el('div', { className: 'con-prefijo' }, [el('span', { textContent: C.MONEDA }), input])
      : input);

    if (c.sugerir) {
      const lista = el('datalist', { id: 'sugerencias-' + c.id }, prendasConocidas().map((p) => el('option', { value: p })));
      input.setAttribute('list', lista.id);
      caja.append(lista);
    }
    if (c.atajos) {
      caja.append(grupoOpciones(c.atajos, input, (v) => {
        input.value = v;
        input.removeAttribute('aria-invalid');
        form.dispatchEvent(new Event('input'));
      }));
    }
    return caja;
  }

  function abrirFormulario(tipo) {
    const f = FORMULARIOS[tipo];
    const form = $('#form-registro');
    $('#form-titulo').textContent = f.titulo;

    const calculo = el('div', { className: 'calculo' });
    calculo.setAttribute('aria-live', 'polite');
    const boton = el('button', { type: 'submit', className: 'btn btn-primario btn-bloque', textContent: f.boton });
    const mas = el('details', { className: 'mas' }, [el('summary', { textContent: 'Más detalles' })]);
    f.extra.forEach((c) => mas.append(crearCampo(c, form)));

    form.replaceChildren.apply(form, f.campos.map((c) => crearCampo(c, form))
      .concat([mas, f.calculo ? calculo : null, el('div', { className: 'form-pie' }, [boton])]).filter(Boolean));

    const valores = () => Object.fromEntries(new FormData(form).entries());
    const actualizarCalculo = () => {
      if (!f.calculo) return;
      const r = f.calculo(valores());
      calculo.className = 'calculo' + (r.clase ? ' ' + r.clase : '');
      calculo.replaceChildren.apply(calculo, [el('span', { textContent: r.texto })]
        .concat(r.valor ? [el('strong', { textContent: r.valor })] : []));
    };
    actualizarCalculo();
    form.oninput = actualizarCalculo;

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const faltan = f.campos.filter((c) => c.requerido && !String(form.elements[c.id].value).trim());
      if (faltan.length) {
        faltan.forEach((c) => form.elements[c.id].setAttribute('aria-invalid', 'true'));
        form.elements[faltan[0].id].focus();
        return avisar('Completá: ' + faltan[0].etiqueta, true);
      }
      boton.disabled = true;
      boton.textContent = 'Guardando…';
      try {
        const r = await api({ accion: 'guardar', tipo: tipo, datos: valores() });
        datos[tipo].push(r.registro);
        ir('inicio');
        exito(f.listo, lineasGuardado(tipo, r.registro));
      } catch (e) {
        avisar(e.message + ' No se guardó.', true); // keeps what she typed
        boton.disabled = false;
        boton.textContent = f.boton;
      }
    };
    ir('form');
    form.querySelector('input:not([type=hidden])').focus();
  }

  // ---------- session ----------

  function salir() {
    pin = '';
    ultimoNeto = {};
    cerrarExito();
    localStorage.removeItem('tienda_pin');
    $('#app').hidden = true;
    $('#pantalla-pin').hidden = false;
    document.body.classList.remove('en-form');
  }

  function entrar() {
    $('#pantalla-pin').hidden = true;
    $('#app').hidden = false;
    ir('inicio');
    cargar();
  }

  $('#form-pin').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const boton = ev.target.querySelector('button');
    pin = $('#pin').value.trim();
    boton.disabled = true;
    boton.textContent = 'Entrando…';
    try {
      await api({ accion: 'verificar' });
      localStorage.setItem('tienda_pin', pin);
      $('#pin').value = '';
      entrar();
    } catch (e) {
      $('#pin').setAttribute('aria-invalid', 'true');
      avisar(e.message, true);
    } finally {
      boton.disabled = false;
      boton.textContent = 'Entrar';
    }
  });

  // ---------- wiring ----------

  document.title = C.NOMBRE;
  $$('[data-nombre]').forEach((n) => { n.textContent = C.NOMBRE; });
  $$('[data-icono]').forEach((n) => n.prepend(icono(n.dataset.icono)));
  $$('[data-form]').forEach((b) => b.addEventListener('click', () => abrirFormulario(b.dataset.form)));
  $$('[data-ir]').forEach((b) => b.addEventListener('click', () => {
    ir(b.dataset.ir);
    if (b.closest('.nav') && b.dataset.ir !== 'inicio') cargar(); // picks up records saved from the other phone
  }));
  $$('#pestanas button').forEach((b) => b.addEventListener('click', () => {
    periodo = b.dataset.periodo;
    $$('#pestanas button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    pintarResumen();
  }));
  $$('#filtros button').forEach((b) => b.addEventListener('click', () => elegirFiltro(b.dataset.filtro)));
  $('#actualizar').addEventListener('click', cargar);
  $('#salir').addEventListener('click', salir);
  $('#exito').addEventListener('click', cerrarExito);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cerrarExito(); });

  if (pin) entrar(); else salir();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
