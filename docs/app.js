(function () {
  const C = window.CONFIG;
  const L = window.Logica;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const dinero = (n) => L.dinero(n, C.MONEDA);
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
  const redondear = (n) => Math.round(n * 100) / 100;

  let datos = { ventas: [], compras: [], gastos: [] };
  let cargado = false;
  let errorCarga = null;
  let pin = localStorage.getItem('tienda_pin') || '';
  let periodo = 'hoy';
  let filtro = 'todo';
  let vistaActual = 'inicio';
  let fichaClave = '';
  let ultimoNeto = {}; // last amount shown in each hero, so the next one counts from it

  // ---------- icons (Lucide paths; constant markup only, never user data) ----------

  const ICONOS = {
    bolsa: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    caja: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    recibo: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
    inicio: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    grafico: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    lista: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    prenda: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
    buscar: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    mas: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    menos: '<path d="M5 12h14"/>',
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
    const resaltada = vista === 'ficha' ? 'productos' : vista; // a product sheet belongs to Productos
    $$('#app .vista').forEach((v) => { v.hidden = v.id !== 'vista-' + vista; });
    $$('.nav button').forEach((b) => {
      if (b.dataset.ir === resaltada) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    document.body.classList.toggle('en-form', vista === 'form');
    window.scrollTo(0, 0);
    pintar();
  }

  function pintar() {
    $('#fecha-hoy').textContent = L.fechaLarga(L.hoyISO());
    if (vistaActual === 'inicio') pintarInicio();
    if (vistaActual === 'productos') pintarProductos();
    if (vistaActual === 'ficha') pintarFicha();
    if (vistaActual === 'resumen') pintarResumen();
    if (vistaActual === 'historial') pintarHistorial();
  }

  function abrirFicha(clave) {
    fichaClave = clave;
    ir('ficha');
  }

  // ---------- shared pieces ----------

  const ETIQUETA_PERIODO = { hoy: 'Te queda hoy', semana: 'Te queda esta semana', mes: 'Te queda este mes', todo: 'Te queda en total' };
  const LINEA = { nino: 'Niño', adulto: 'Adulto' };

  const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "14×3 · 13×5 · 12×4" (sizes already come sorted from Logica).
  const resumenTallas = (tallas) => tallas.map((t) => t.talla + '×' + t.cantidad).join(' · ');

  // Logica sorts the size labels; this keeps the {talla, cantidad} objects attached.
  function ordenarPorTalla(items) {
    return L.ordenarTallas(items.map((x) => x.talla)).map((t) => items.find((x) => x.talla === t));
  }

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
      const detalle = x.tallas && x.tallas.length
        ? resumenTallas(x.tallas)
        : plural(x.cantidad, 'unidad', 'unidades') + talla;
      return {
        icono: 'caja', titulo: x.prenda, detalle: detalle,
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

  // Size chips colored by estado (ok / poco / agotado); the visual part is hidden from screen readers.
  function chipsTallas(tallas, grande) {
    return el('div', { className: 'tallas-chips' + (grande ? ' tallas-chips-grande' : '') }, tallas.map((t) => {
      const n = Math.max(0, t.stock);
      const aviso = t.estado === 'agotado' ? ', agotada' : t.estado === 'poco' ? ', quedan pocas' : '';
      const visual = el('span', {}, [el('b', { textContent: t.talla }), ' ', el('span', { className: 'cant', textContent: String(n) })]);
      visual.setAttribute('aria-hidden', 'true');
      return el('span', { className: 'talla-chip talla-' + t.estado }, [
        el('span', { className: 'sr', textContent: 'Talla ' + t.talla + ': ' + plural(n, 'unidad', 'unidades') + aviso }),
        visual,
      ]);
    }));
  }

  // ---------- views ----------

  function saludo() {
    const h = new Date().getHours();
    return h < 12 ? '¡Buenos días!' : h < 19 ? '¡Buenas tardes!' : '¡Buenas noches!';
  }

  function pintarInicio() {
    const hoy = L.hoyISO();
    $('#saludo-texto').textContent = saludo();
    $('#hero-hoy').replaceChildren(hero(L.resumen(datos, 'hoy', hoy), 'hoy', 'inicio'));
    pintarAlertas();
    const destino = $('#lista-hoy');
    const pendiente = estadoCarga();
    if (pendiente) return destino.replaceWith(conId(pendiente, 'lista-hoy'));
    const items = L.historial(datos).filter((x) => x.fecha === hoy);
    destino.replaceWith(conId(items.length
      ? el('ul', { className: 'movs' }, items.map((x, i) => movimiento(x, false, i)))
      : estado('lista', 'Todavía no anotaste nada hoy', 'Tocá “Venta” para anotar la primera.'), 'lista-hoy'));
  }

  function conId(nodo, id) { nodo.id = id; return nodo; }

  // Low-stock alerts (poco / agotado); tapping one opens that product's sheet.
  function pintarAlertas() {
    const destino = $('#alertas');
    const alertas = cargado ? L.alertasStock(datos) : [];
    destino.hidden = !alertas.length;
    if (!alertas.length) return destino.replaceChildren();
    const MAX = 5;
    const items = alertas.slice(0, MAX).map((a) => {
      const b = el('button', { type: 'button', className: 'alerta alerta-' + a.estado }, [
        icono('alerta'),
        el('span', { className: 'alerta-texto' }, [
          el('strong', { textContent: a.nombre }),
          el('small', { textContent: 'Talla ' + a.talla + ' · ' + (a.stock <= 0 ? 'agotada' : 'quedan ' + a.stock) }),
        ]),
      ]);
      b.addEventListener('click', () => abrirFicha(a.clave));
      return el('li', {}, [b]);
    });
    let mas = null;
    if (alertas.length > MAX) {
      mas = el('button', { type: 'button', className: 'btn-link', textContent: 'Ver todos los productos' });
      mas.addEventListener('click', () => ir('productos'));
    }
    destino.replaceChildren(el('h2', { className: 'seccion-titulo', textContent: 'Se está acabando' }),
      el('ul', { className: 'alertas' }, items), mas);
  }

  function pintarProductos() {
    const destino = $('#lista-productos');
    const pendiente = estadoCarga();
    if (pendiente) return destino.replaceChildren(pendiente);
    const todos = L.inventario(datos);
    if (!todos.length) {
      const b = el('button', { type: 'button', className: 'btn btn-primario', textContent: 'Anotar una compra' });
      b.addEventListener('click', () => abrirFormulario('compras'));
      return destino.replaceChildren(estado('prenda', 'Todavía no tenés productos',
        'Anotá una compra y acá vas a ver cuántas unidades te quedan de cada talla.', b));
    }
    const q = L.claveProducto($('#buscar-producto').value);
    const lista = todos.filter((p) => !q || p.clave.indexOf(q) !== -1);
    if (!lista.length) return destino.replaceChildren(estado('buscar', 'No encontré ese producto', 'Probá con otro nombre.'));
    destino.replaceChildren(el('ul', { className: 'productos' }, lista.map((p, i) => {
      const b = el('button', { type: 'button', className: 'producto' }, [
        el('span', { className: 'producto-cab' }, [
          el('strong', { textContent: p.nombre }),
          el('span', { textContent: p.stock <= 0 ? 'Agotado' : plural(p.stock, 'unidad', 'unidades') }),
        ]),
        chipsTallas(p.tallas),
      ]);
      b.addEventListener('click', () => abrirFicha(p.clave));
      const li = el('li', {}, [b]);
      li.style.setProperty('--i', String(Math.min(i, 8)));
      return li;
    })));
  }

  // Product sheet (S16): stock per size, invested / sold / profit and every movement.
  function pintarFicha() {
    const destino = $('#ficha-contenido');
    const pendiente = estadoCarga();
    if (pendiente) return destino.replaceChildren(pendiente);
    const p = L.inventario(datos).find((x) => x.clave === fichaClave);
    if (!p) {
      $('#ficha-titulo').textContent = 'Producto';
      return destino.replaceChildren(estado('prenda', 'No encontré este producto', 'Volvé a Productos y elegí otro.'));
    }
    $('#ficha-titulo').textContent = p.nombre;
    const cifra = (t, v, clase) => el('div', { className: 'ficha-cifra ' + clase }, [el('span', { textContent: t }), el('strong', { textContent: v })]);
    const movs = L.historialProducto(datos, fichaClave);
    destino.replaceChildren(
      el('p', { className: 'ficha-sub', textContent: (LINEA[p.linea] ? LINEA[p.linea] + ' · ' : '') +
        (p.stock <= 0 ? 'Agotado' : plural(p.stock, 'unidad', 'unidades') + ' en total') }),
      chipsTallas(p.tallas, true),
      el('div', { className: 'ficha-cifras' }, [
        cifra('Invertido', dinero(p.invertido), 'compra'),
        cifra('Vendido', dinero(p.vendidoMonto), 'venta'),
        cifra('Ganancia', dinero(p.ganancia), p.ganancia < 0 ? 'perdida' : 'venta'),
      ]),
      el('h2', { className: 'seccion-titulo', textContent: 'Movimientos' }),
      movs.length
        ? el('ul', { className: 'movs' }, movs.map((x, i) => movimiento(x, false, i)))
        : estado('lista', 'Sin movimientos', 'Todavía no hay compras ni ventas de este producto.'));
  }

  function pintarResumen() {
    const hoy = L.hoyISO();
    const r = L.resumen(datos, periodo, hoy);
    $('#hero-periodo').replaceChildren(hero(r, periodo, 'resumen'));
    const pendiente = estadoCarga();
    if (pendiente) {
      $('#kpis').replaceChildren(pendiente);
      ['#capital', '#graficos', '#detalle-periodo'].forEach((s) => $(s).replaceChildren());
      return;
    }
    $('#kpis').replaceChildren(
      kpi('kpi-venta', 'bolsa', 'Vendido', dinero(r.vendido)),
      kpi('kpi-ganancia' + (r.ganancia < 0 ? ' perdida' : ''), 'grafico', 'Ganancia', dinero(r.ganancia)),
      kpi('kpi-gasto', 'recibo', 'Gastos', dinero(r.gastos)),
      kpi('kpi-prendas', 'prenda', 'Prendas vendidas', String(r.ventas)));
    pintarCapital();
    pintarGraficos();
    const fila = (t, v) => el('div', { className: 'fila' }, [el('span', { textContent: t }), el('strong', { textContent: v })]);
    $('#detalle-periodo').replaceChildren(el('div', { className: 'tarjeta' }, [
      el('p', { className: 'tarjeta-titulo', textContent: 'Mercadería comprada' }),
      fila('Prendas', String(r.prendasCompradas)),
      fila('Invertido', dinero(r.compras)),
    ]));
  }

  function kpi(clase, iconoNombre, titulo, valor) {
    return el('div', { className: 'kpi ' + clase }, [
      el('span', { className: 'kpi-icono' }, [icono(iconoNombre)]),
      el('span', { className: 'kpi-titulo', textContent: titulo }),
      el('strong', { className: 'kpi-valor', textContent: valor }),
    ]);
  }

  // ---------- SVG helper (createElementNS only; text goes through textContent) ----------

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs, clase) {
    const e = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach((k) => e.setAttribute(k, String(attrs[k])));
    if (clase) e.setAttribute('class', clase);
    return e;
  }

  // ---------- Tu capital (S20) ----------

  function pintarCapital() {
    const c = L.capital(datos);
    const recuperado = c.invertido > 0 && c.falta === 0;
    const anillo = svgEl('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, 'anillo');
    anillo.append(svgEl('circle', { cx: 60, cy: 60, r: 48 }, 'anillo-pista'));
    if (c.porcentaje > 0) { // 0% draws nothing (a round cap would leave a dot)
      anillo.append(svgEl('circle', { cx: 60, cy: 60, r: 48, pathLength: 100, 'stroke-dasharray': c.porcentaje + ' ' + (100 - c.porcentaje) },
        'anillo-avance' + (recuperado ? ' anillo-ok' : '')));
    }
    const centro = el('div', { className: 'anillo-centro' }, [
      el('strong', { textContent: c.porcentaje + '%' }), el('span', { textContent: 'recuperado' })]);
    let titulo;
    let detalle;
    if (c.invertido <= 0) {
      titulo = 'Todavía no anotaste compras';
      detalle = 'Cuando anotes una compra, acá ves cuánto te falta para recuperarla.';
    } else if (recuperado) {
      titulo = '¡Recuperaste tu capital!';
      detalle = c.extra > 0 ? '+ ' + dinero(c.extra) + ' por encima de lo que invertiste' : 'Justo lo que invertiste volvió a tu bolsillo.';
    } else {
      titulo = 'Te falta ' + dinero(c.falta) + ' para recuperar';
      detalle = 'Ya volvieron ' + dinero(c.recuperado) + ' de ' + dinero(c.invertido) + '.';
    }
    const fila = (t, v, clase) => el('div', { className: 'fila' + (clase ? ' ' + clase : '') },
      [el('span', { textContent: t }), el('strong', { textContent: v })]);
    const total = fila('Ganancia total', dinero(c.gananciaTotal), 'fila-total');
    total.lastChild.classList.add(c.gananciaTotal < 0 ? 'negativo' : 'positivo');
    const nota = c.sinCosto > 0 ? el('p', { className: 'capital-nota' }, [icono('alerta'), el('span', {
      textContent: c.sinCosto + (c.sinCosto === 1 ? ' venta no tiene costo' : ' ventas no tienen costo') + ': su ganancia no se cuenta.' })]) : null;
    $('#capital').replaceChildren(el('div', { className: 'tarjeta tarjeta-capital' }, [
      el('div', { className: 'capital-cab' }, [
        el('p', { className: 'tarjeta-titulo', textContent: 'Tu capital' }),
        el('span', { className: 'capital-etiqueta', textContent: 'De todo el tiempo' })]),
      el('div', { className: 'capital-cuerpo' }, [
        el('div', { className: 'anillo-caja' }, [anillo, centro]),
        el('div', { className: 'capital-texto' }, [
          el('strong', { className: recuperado ? 'capital-ok' : '', textContent: titulo }),
          el('span', { textContent: detalle })])]),
      el('div', { className: 'capital-filas' }, [
        fila('Invertido en mercadería', dinero(c.invertido)),
        fila('Volvió por tus ventas', dinero(c.vendido)),
        fila('Mercadería que te queda (a costo)', dinero(c.stockValor))]),
      el('div', { className: 'capital-filas' }, [
        fila('Ganancia de las ventas', dinero(c.gananciaVentas)),
        fila('Gastos (pasaje, menú…)', '−' + dinero(c.gastos)),
        total]),
      nota,
    ]));
  }

  // ---------- charts (S21): smooth area chart, donut, ranked list; no bars ----------

  function tarjetaGrafico(titulo, hijos) {
    return el('div', { className: 'tarjeta tarjeta-grafico' },
      [el('p', { className: 'tarjeta-titulo', textContent: titulo })].concat(hijos));
  }

  function vacioGrafico() {
    return el('p', { className: 'vacio-grafico' }, [icono('grafico'), el('span', { textContent: 'Sin ventas en este período' })]);
  }

  // Catmull-Rom through the points as cubic Béziers; control heights stay inside [ymin, ymax] so the curve never dips below the axis.
  function curvaSuave(pts, ymin, ymax) {
    const lim = (v) => Math.min(ymax, Math.max(ymin, v));
    const f = (n) => n.toFixed(1);
    let d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      d += ' C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(lim(p1[1] + (p2[1] - p0[1]) / 6)) + ' ' +
        f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(lim(p2[1] - (p3[1] - p1[1]) / 6)) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
    }
    return d;
  }

  const SUBTITULO_VENTAS = { hoy: 'Por día de esta semana', semana: 'Por día de esta semana', mes: 'Por día del mes', todo: 'Por mes, últimos 12 meses' };

  function graficoVentas(serie, p) {
    const titulo = 'Cómo van tus ventas';
    const cantidad = serie.reduce((t, x) => t + x.cantidad, 0);
    if (!cantidad) return tarjetaGrafico(titulo, [vacioGrafico()]);
    const W = 320;
    const H = 190;
    const margenX = 16;
    const arriba = 16;
    const base = H - 30;
    const n = serie.length;
    const max = Math.max.apply(null, serie.map((x) => x.vendido)) || 1;
    const total = serie.reduce((t, x) => t + x.vendido, 0);
    const mejor = serie.reduce((a, x) => (x.vendido > a.vendido ? x : a), serie[0]);
    const paso = (W - 2 * margenX) / (n - 1);
    const px = (i) => margenX + i * paso;
    const py = (v) => base - Math.max(0, v) / max * (base - arriba);
    const ptsVendido = serie.map((x, i) => [px(i), py(x.vendido)]);
    const ptsGanancia = serie.map((x, i) => [px(i), py(x.ganancia)]);
    // She sells only on some days: join the days with sales instead of dropping to 0 in between.
    const activos = serie.map((x, i) => i).filter((i) => serie[i].cantidad);
    const primero = activos[0];
    const ultimo = activos[activos.length - 1];
    const lineaVendido = curvaSuave(activos.map((i) => ptsVendido[i]), arriba, base);

    const grafico = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'xMidYMid meet' }, 'lg');
    grafico.setAttribute('role', 'group');
    grafico.setAttribute('aria-label', titulo + '. ' + SUBTITULO_VENTAS[p]);
    const degradado = svgEl('linearGradient', { id: 'lg-degradado', x1: 0, y1: 0, x2: 0, y2: 1 });
    degradado.append(svgEl('stop', { offset: '0%' }, 'lg-parada-a'), svgEl('stop', { offset: '100%' }, 'lg-parada-b'));
    const defs = svgEl('defs');
    defs.append(degradado);
    grafico.append(defs);
    [arriba, (arriba + base) / 2].forEach((y) => grafico.append(svgEl('line', { x1: margenX, x2: W - margenX, y1: y, y2: y }, 'lg-guia')));
    grafico.append(svgEl('line', { x1: margenX, x2: W - margenX, y1: base, y2: base }, 'lg-eje'));
    grafico.append(
      svgEl('path', { d: lineaVendido + ' L' + px(ultimo).toFixed(1) + ' ' + base + ' L' + px(primero).toFixed(1) + ' ' + base + ' Z', fill: 'url(#lg-degradado)' }, 'lg-area'),
      svgEl('path', { d: curvaSuave(activos.map((i) => ptsGanancia[i]), arriba, base), pathLength: 1 }, 'lg-ganancia'),
      svgEl('path', { d: lineaVendido, pathLength: 1 }, 'lg-linea'));
    serie.forEach((x, i) => {
      if (p === 'mes' && i !== 0 && (i + 1) % 5 !== 0) return; // month view: label 1, 5, 10, 15…
      const t = svgEl('text', { x: px(i), y: H - 9, 'text-anchor': 'middle' }, 'lg-etiqueta');
      t.textContent = x.etiqueta;
      grafico.append(t);
    });
    const guia = svgEl('line', { y1: arriba, y2: base, visibility: 'hidden' }, 'lg-seleccion');
    grafico.append(guia);

    const pista = 'Tocá un punto para ver los montos.';
    const detalle = el('div', { className: 'grafico-detalle', textContent: pista });
    detalle.setAttribute('aria-live', 'polite');
    const texto = (x) => x.titulo + ': ' + (x.cantidad
      ? 'vendido ' + dinero(x.vendido) + ', ganancia ' + dinero(x.ganancia) + ' (' + plural(x.cantidad, 'venta', 'ventas') + ')'
      : 'sin ventas');
    const denso = n > 12;
    const puntos = serie.map((x, i) => {
      const grupo = svgEl('g', {}, 'lg-punto');
      if (x.cantidad) grupo.append(svgEl('circle', { cx: ptsVendido[i][0], cy: ptsVendido[i][1], r: denso ? 3 : 4.5 }, 'lg-dot'));
      // 44px touch target around each point; a tap anywhere on the chart also picks the nearest point
      const toque = svgEl('circle', { cx: ptsVendido[i][0], cy: ptsVendido[i][1], r: 22, role: 'button', 'aria-pressed': 'false', 'aria-label': texto(x) }, 'lg-toque');
      if (x.cantidad) toque.setAttribute('tabindex', '0');
      toque.addEventListener('keydown', (ev) => {
        if (ev.code === 'Enter' || ev.code === 'Space') { ev.preventDefault(); elegir(i); }
      });
      grupo.append(toque);
      grafico.append(grupo);
      return grupo;
    });

    function elegir(i) {
      puntos.forEach((g, k) => {
        g.classList.toggle('sel', k === i);
        g.lastChild.setAttribute('aria-pressed', String(k === i));
      });
      guia.setAttribute('x1', px(i));
      guia.setAttribute('x2', px(i));
      guia.setAttribute('visibility', 'visible');
      const x = serie[i];
      detalle.replaceChildren(el('strong', { textContent: x.titulo }), el('span', { textContent: x.cantidad
        ? 'Vendido ' + dinero(x.vendido) + ' · Ganancia ' + dinero(x.ganancia) + ' · ' + plural(x.cantidad, 'venta', 'ventas')
        : 'Sin ventas' }));
    }
    const indiceDe = (ev) => {
      const r = grafico.getBoundingClientRect();
      const vx = (ev.clientX - r.left) / r.width * W;
      return Math.max(0, Math.min(n - 1, Math.round((vx - margenX) / paso)));
    };
    grafico.addEventListener('click', (ev) => elegir(indiceDe(ev)));
    grafico.addEventListener('pointermove', (ev) => { if (ev.buttons) elegir(indiceDe(ev)); });

    return tarjetaGrafico(titulo, [
      el('p', { className: 'grafico-sub', textContent: SUBTITULO_VENTAS[p] }),
      el('p', { className: 'sr', textContent: titulo + '. Total vendido ' + dinero(total) + ' en ' +
        plural(cantidad, 'venta', 'ventas') + '. Mayor venta: ' + mejor.titulo + ', ' + dinero(mejor.vendido) + '.' }),
      el('div', { className: 'leyenda' }, [
        el('span', { className: 'leyenda-item' }, [el('i', { className: 'punto punto-vendido' }), 'Vendido']),
        el('span', { className: 'leyenda-item' }, [el('i', { className: 'punto punto-ganancia' }), 'Ganancia']),
        el('span', { className: 'leyenda-max', textContent: 'Máx. ' + dinero(max) }),
      ]),
      grafico, detalle,
    ]);
  }

  const CLASE_PAGO = { Efectivo: 'pago-efectivo', Yape: 'pago-yape' };

  // "Cómo te pagan": donut with the total in the center and a legend.
  function graficoPago(pago) {
    const titulo = 'Cómo te pagan';
    const total = pago.reduce((t, x) => t + x.monto, 0);
    if (!pago.some((x) => x.cantidad)) return tarjetaGrafico(titulo, [vacioGrafico()]);
    const clase = (x) => CLASE_PAGO[x.metodo] || 'pago-sin';
    const pct = (x) => (total ? x.monto / total * 100 : 0);
    const visibles = pago.filter((x) => x.monto > 0);
    const hueco = visibles.length > 1 ? 1.2 : 0;
    const dona = svgEl('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, 'dona');
    const mascara = svgEl('mask', { id: 'dona-mascara' });
    mascara.append(svgEl('circle', { cx: 60, cy: 60, r: 44, pathLength: 100 }, 'dona-barrido'));
    dona.append(mascara, svgEl('circle', { cx: 60, cy: 60, r: 44 }, 'dona-pista'));
    const segmentos = svgEl('g', { mask: 'url(#dona-mascara)' });
    let acumulado = 0;
    visibles.forEach((x) => {
      const largo = Math.max(0.5, pct(x) - hueco);
      segmentos.append(svgEl('circle', { cx: 60, cy: 60, r: 44, pathLength: 100,
        'stroke-dasharray': largo + ' ' + (100 - largo), 'stroke-dashoffset': -(acumulado + hueco / 2) }, 'dona-seg ' + clase(x)));
      acumulado += pct(x);
    });
    dona.append(segmentos);
    const centro = el('div', { className: 'dona-centro' }, [el('span', { textContent: 'Total' }), el('strong', { textContent: dinero(total) })]);
    const filas = pago.map((x) => el('li', { className: 'pago-fila' }, [
      el('i', { className: 'punto ' + clase(x) }),
      el('span', { className: 'pago-nombre' }, [el('strong', { textContent: x.metodo }),
        el('small', { textContent: plural(x.cantidad, 'venta', 'ventas') + (total ? ' · ' + Math.round(pct(x)) + '%' : '') })]),
      el('strong', { className: 'pago-monto', textContent: dinero(x.monto) }),
    ]));
    return tarjetaGrafico(titulo, [
      el('div', { className: 'dona-caja' }, [dona, centro]),
      el('ul', { className: 'pago-lista' }, filas),
    ]);
  }

  // "Lo que más se vende": ranked 1–5, colored rank badges, soft progress pills.
  function graficoTop(top) {
    const titulo = 'Lo que más se vende';
    if (!top.length) return tarjetaGrafico(titulo, [vacioGrafico()]);
    const max = top[0].cantidad;
    const filas = top.map((x, i) => {
      const barra = el('span', { className: 'pista-barra' });
      barra.style.width = (x.cantidad / max * 100) + '%';
      barra.style.setProperty('--d', i * 80 + 'ms');
      return el('li', { className: 'top-fila rango-' + Math.min(i + 1, 4) }, [
        el('span', { className: 'top-rango', textContent: String(i + 1) }),
        el('div', { className: 'top-cuerpo' }, [
          el('div', { className: 'top-texto' }, [
            el('strong', { textContent: x.prenda }),
            el('span', { textContent: plural(x.cantidad, 'venta', 'ventas') + ' · ' + dinero(x.total) }),
          ]),
          el('span', { className: 'pista' }, [barra]),
        ]),
      ]);
    });
    return tarjetaGrafico(titulo, [el('ol', { className: 'top' }, filas)]);
  }

  function pintarGraficos() {
    const hoy = L.hoyISO();
    $('#graficos').replaceChildren(
      graficoVentas(L.serieVentas(datos, periodo, hoy), periodo),
      graficoPago(L.pagoVentas(datos, periodo, hoy, C.METODOS_PAGO)),
      graficoTop(L.topPrendas(datos, periodo, hoy)));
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
    const aviso = x.tipo_registro === 'compras' && x.tallas && x.tallas.length > 1 ? ' Se borran todas las tallas de la compra.' : '';
    const si = await confirmar('¿Borrar ' + NOMBRE_TIPO[x.tipo_registro] + '?',
      d.titulo + ' · ' + d.monto + ' · ' + L.etiquetaFecha(x.fecha, L.hoyISO()) + '.' + aviso + ' No se puede deshacer.');
    if (!si) return;
    try {
      await api({ accion: 'borrar', tipo: x.tipo_registro, id: x.id }); // for compras, id is the whole grupo
      datos[x.tipo_registro] = datos[x.tipo_registro].filter((y) =>
        (x.tipo_registro === 'compras' ? (y.grupo || y.id) : y.id) !== x.id);
      pintar();
      avisar('Borrado');
    } catch (e) {
      avisar(e.message, true);
    }
  }

  // ---------- forms: guided steps ----------

  const TALLAS_LINEA = {
    nino: ['6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16'],
    adulto: ['S', 'M', 'L', 'XL'],
  };
  const TALLAS = ['XS', 'S', 'M', 'L', 'XL'];

  // "12,5" and "12.5" both mean 12.5; anything else is NaN.
  function numero(texto) {
    const s = String(texto == null ? '' : texto).trim().replace(',', '.');
    return /^(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  }

  // Money / quantities: plain text field with a numeric keyboard (S14), junk characters dropped as she types.
  function inputNumerico(id, decimal, ayuda) {
    const i = el('input', { className: 'input', type: 'text', placeholder: ayuda || '0', autocomplete: 'off' });
    if (id) i.id = id;
    i.setAttribute('inputmode', decimal ? 'decimal' : 'numeric');
    i.setAttribute('pattern', decimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*');
    i.addEventListener('input', () => {
      const limpio = i.value.replace(decimal ? /[^0-9.,]/g : /\D/g, '');
      if (limpio !== i.value) i.value = limpio;
    });
    return i;
  }

  function inputTexto(id, ayuda, max) {
    const i = el('input', { id: id, className: 'input', type: 'text', maxLength: max || 60, placeholder: ayuda || '', autocomplete: 'off' });
    i.setAttribute('autocapitalize', 'sentences');
    return i;
  }

  const conMoneda = (input) => el('div', { className: 'con-prefijo' }, [el('span', { textContent: C.MONEDA }), input]);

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

  // Atajos that fill a text field (size XL, "Pasaje"...).
  function atajos(valores, input) {
    return grupoOpciones(valores, input, (v) => {
      input.value = v;
      input.removeAttribute('aria-invalid');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  let contadorPaso = 0;
  // One labelled step of a form. `hecho` marks it complete (green + check); optional steps have no `hecho`.
  function paso(etiqueta, hijos, o) {
    o = o || {};
    const id = 'paso-' + (++contadorPaso);
    const cabecera = el(o.para ? 'label' : 'p', { className: 'paso-etiqueta', id: id }, [
      etiqueta,
      o.opcional ? el('small', { textContent: '(' + o.opcional + ')' }) : null,
      el('span', { className: 'paso-check' }, [icono('ok')]),
    ]);
    if (o.para) cabecera.htmlFor = o.para;
    const caja = el('div', { className: 'paso' }, [cabecera].concat(hijos));
    if (!o.para) {
      caja.setAttribute('role', 'group');
      caja.setAttribute('aria-labelledby', id);
    }
    return { caja: caja, hecho: o.hecho };
  }

  // Guidance (S13): the first unfinished step pulses, finished ones turn green, Guardar lights up when ready.
  function guia(pasos, boton, extra) {
    return () => {
      const lista = pasos();
      const hechos = lista.map((p) => p.hecho());
      const pendiente = hechos.indexOf(false);
      lista.forEach((p, i) => {
        p.caja.classList.toggle('paso-hecho', hechos[i]);
        p.caja.classList.toggle('paso-siguiente', i === pendiente);
      });
      const listo = pendiente === -1 && (!extra || extra());
      boton.disabled = !listo;
      boton.classList.toggle('lista', listo);
    };
  }

  function calculoFilas(nodo, filas) {
    nodo.replaceChildren.apply(nodo, filas.map((f) => el('div', { className: 'calculo-fila' + (f.clase ? ' ' + f.clase : '') },
      [el('span', { textContent: f.texto })].concat(f.valor ? [el('strong', { textContent: f.valor })] : []))));
  }

  // Common frame: title, content, sticky Guardar. `guardar` does the API call; a failure keeps what she typed.
  function montar(titulo, textoBoton, contenido, guardar) {
    const form = $('#form-registro');
    $('#form-titulo').textContent = titulo;
    const boton = el('button', { type: 'submit', className: 'btn btn-primario btn-bloque btn-guardar', textContent: textoBoton });
    boton.disabled = true;
    form.replaceChildren.apply(form, contenido.concat([el('div', { className: 'form-pie' }, [boton])]));
    form.oninput = null;
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (boton.disabled) return;
      boton.disabled = true;
      boton.textContent = 'Guardando…';
      try {
        await guardar();
      } catch (e) {
        avisar(e.message + ' No se guardó.', true);
        boton.textContent = textoBoton;
        if (form.oninput) form.oninput();
      }
    };
    return { form: form, boton: boton };
  }

  const campoFecha = () => el('input', { id: 'campo-fecha', className: 'input', type: 'date', value: L.hoyISO() });
  function detallesFecha(extra) {
    const f = campoFecha();
    const mas = el('details', { className: 'mas' }, [el('summary', { textContent: 'Más detalles' })]);
    (extra || []).forEach((x) => mas.append(x));
    mas.append(el('div', { className: 'campo' }, [el('label', { htmlFor: 'campo-fecha', textContent: 'Fecha' }), f]));
    return { mas: mas, fecha: f };
  }

  function abrirFormulario(tipo) {
    if (tipo === 'compras') formCompra();
    else if (tipo === 'ventas') formVenta();
    else formGasto();
    ir('form');
    const primero = $('#form-registro').querySelector('input:not([type=hidden]):not([type=date]), .producto-chip:not(:disabled)');
    if (primero) primero.focus();
  }

  // ---------- form: compra (S12 / S13) ----------

  function formCompra() {
    const est = { linea: '', tallas: [], editado: 'precio' }; // editado: which of precio/total she typed last
    const productos = L.inventario(datos);

    const prenda = inputTexto('c-prenda', 'Ej: Pantalón');
    prenda.setAttribute('list', 'sugerencias-prenda');
    const sugerencias = el('datalist', { id: 'sugerencias-prenda' },
      productos.map((p) => el('option', { value: p.nombre })));
    const pPrenda = paso('¿Qué compraste?', [prenda, sugerencias],
      { para: 'c-prenda', hecho: () => prenda.value.trim() !== '' });

    // línea
    const botonesLinea = [['nino', 'Niño', '6 a 16'], ['adulto', 'Adulto', 'S M L XL']].map((l) => {
      const b = el('button', { type: 'button', className: 'linea-btn' }, [
        el('strong', { textContent: l[1] }), el('small', { textContent: l[2] })]);
      b.dataset.v = l[0];
      b.addEventListener('click', () => { elegirLinea(l[0]); actualizar(); });
      return b;
    });
    const pLinea = paso('¿Para quién es?', [el('div', { className: 'lineas' }, botonesLinea)], { hecho: () => est.linea !== '' });

    // tallas
    const caja = el('div', { className: 'tallas' });
    const nota = el('p', { className: 'nota-vacia', textContent: 'Elegí Niño o Adulto para ver las tallas, o tocá “otra”.' });
    const lista = el('ul', { className: 'tallas-lista' });
    const total = el('p', { className: 'tallas-total' });
    total.setAttribute('aria-live', 'polite');
    let botonesBase = [];

    const buscarTalla = (t) => est.tallas.find((x) => x.talla.toLowerCase() === t.toLowerCase());
    const unidades = () => est.tallas.reduce((s, x) => s + Math.max(0, x.cantidad), 0);

    const otraBoton = el('button', { type: 'button', className: 'talla-base talla-otra' }, [icono('mas'), 'otra']);
    otraBoton.setAttribute('aria-expanded', 'false');
    const otraInput = inputTexto('c-otra-talla', 'Ej: 18, XXL', 15);
    otraInput.setAttribute('aria-label', 'Escribí la otra talla');
    otraInput.setAttribute('autocapitalize', 'characters');
    const otraAgregar = el('button', { type: 'button', className: 'btn btn-secundario', textContent: 'Agregar' });
    const otraFila = el('div', { className: 'otra-fila', hidden: true }, [otraInput, otraAgregar]);

    function foco(talla, op) {
      const b = Array.from(lista.querySelectorAll('button')).find((x) => x.dataset.t === talla && x.dataset.op === op);
      if (b) b.focus();
    }

    function sumar(talla, n) {
      let x = buscarTalla(talla);
      if (!x) {
        if (est.tallas.length >= 30) return avisar('Máximo 30 tallas por compra', true);
        x = { talla: talla, cantidad: 0 };
        est.tallas.push(x);
      }
      x.cantidad += n;
      if (x.cantidad <= 0) est.tallas.splice(est.tallas.indexOf(x), 1);
      pintarLista();
      actualizar();
      if (x.cantidad > 0) foco(x.talla, n > 0 ? 'mas' : 'menos');
    }

    function pintarLista() {
      est.tallas = ordenarPorTalla(est.tallas);
      lista.replaceChildren.apply(lista, est.tallas.map((x) => {
        const menos = el('button', { type: 'button', className: 'stepper' }, [icono('menos')]);
        const mas = el('button', { type: 'button', className: 'stepper stepper-mas' }, [icono('mas')]);
        menos.setAttribute('aria-label', 'Quitar una de la talla ' + x.talla);
        mas.setAttribute('aria-label', 'Agregar una de la talla ' + x.talla);
        menos.dataset.t = mas.dataset.t = x.talla;
        menos.dataset.op = 'menos';
        mas.dataset.op = 'mas';
        menos.addEventListener('click', () => sumar(x.talla, -1));
        mas.addEventListener('click', () => sumar(x.talla, 1));
        const cantidad = inputNumerico('', false, '0');
        cantidad.value = String(x.cantidad);
        cantidad.setAttribute('aria-label', 'Cantidad de la talla ' + x.talla);
        cantidad.addEventListener('input', () => { x.cantidad = parseInt(cantidad.value, 10) || 0; actualizar(); });
        cantidad.addEventListener('change', () => {
          if (x.cantidad <= 0) { est.tallas.splice(est.tallas.indexOf(x), 1); pintarLista(); }
          else cantidad.value = String(x.cantidad);
          actualizar();
        });
        return el('li', { className: 'talla-fila' }, [el('strong', { textContent: 'Talla ' + x.talla }), menos, cantidad, mas]);
      }));
    }

    function pintarBase() {
      botonesBase = (TALLAS_LINEA[est.linea] || []).map((t) => {
        const insignia = el('span', { className: 'insignia', hidden: true });
        const b = el('button', { type: 'button', className: 'talla-base' }, [t, insignia]);
        b.dataset.t = t;
        b.addEventListener('click', () => sumar(t, 1));
        return b;
      });
      caja.replaceChildren.apply(caja, botonesBase.concat([otraBoton]));
      nota.hidden = est.linea !== '';
    }

    function elegirLinea(v) {
      if (est.linea === v) return;
      est.linea = v;
      pintarBase();
    }

    function agregarOtra() {
      const t = otraInput.value.trim();
      if (!t) return otraInput.focus();
      sumar(t.toUpperCase(), 1);
      otraInput.value = '';
      otraInput.focus();
    }
    otraBoton.addEventListener('click', () => {
      otraFila.hidden = !otraFila.hidden;
      otraBoton.setAttribute('aria-expanded', String(!otraFila.hidden));
      if (!otraFila.hidden) otraInput.focus();
    });
    otraAgregar.addEventListener('click', agregarOtra);
    otraInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); agregarOtra(); } });

    const pTallas = paso('¿Qué tallas y cuántas?', [caja, nota, otraFila, lista, total], { hecho: () => unidades() > 0 });

    // precio por prenda ⇄ total pagado
    const precio = inputNumerico('c-precio', true, '0.00');
    const pagado = inputNumerico('c-total', true, '0.00');
    precio.addEventListener('input', () => { est.editado = 'precio'; });
    pagado.addEventListener('input', () => { est.editado = 'total'; });
    const columna = (txt, id, input) => el('div', {}, [el('label', { htmlFor: id, textContent: txt }), conMoneda(input)]);
    const pPrecio = paso('¿Cuánto pagaste?', [
      el('div', { className: 'paso-doble' }, [columna('Precio por prenda', 'c-precio', precio), columna('Total pagado', 'c-total', pagado)]),
      el('p', { className: 'nota-vacia', textContent: 'Escribí uno y el otro se calcula solo.' }),
    ], { hecho: () => numero(est.editado === 'precio' ? precio.value : pagado.value) > 0 });

    const calculo = el('div', { className: 'calculo' });
    calculo.setAttribute('aria-live', 'polite');
    const det = detallesFecha();

    const fmt = (n) => String(redondear(n));
    function actualizar() {
      botonesLinea.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === est.linea)));
      botonesBase.forEach((b) => {
        const x = buscarTalla(b.dataset.t);
        const n = x ? x.cantidad : 0;
        b.classList.toggle('activa', n > 0);
        b.lastChild.hidden = n <= 0;
        b.lastChild.textContent = String(n);
        b.setAttribute('aria-label', 'Talla ' + b.dataset.t + (n > 0 ? ', ' + n + ' agregadas' : '') + '. Tocá para sumar una');
      });
      const u = unidades();
      total.textContent = u > 0 ? 'Total: ' + plural(u, 'prenda', 'prendas') : 'Tocá una talla para sumar una prenda.';
      if (est.editado === 'precio') {
        const p = numero(precio.value);
        pagado.value = p > 0 && u > 0 ? fmt(p * u) : '';
      } else {
        const t = numero(pagado.value);
        precio.value = t > 0 && u > 0 ? fmt(t / u) : '';
      }
      const p = numero(precio.value);
      const t = numero(pagado.value);
      calculoFilas(calculo, u > 0 && t > 0
        ? [{ texto: plural(u, 'prenda', 'prendas') + ' · ' + dinero(p) + ' c/u', valor: dinero(t), clase: 'listo' }]
        : [{ texto: 'Te calculo el total y cuánto costó cada una' }]);
      refrescarGuia();
    }

    const marco = montar('Nueva compra', 'Guardar compra',
      [pPrenda.caja, pLinea.caja, pTallas.caja, pPrecio.caja, calculo, det.mas],
      async () => {
        const items = est.tallas.filter((x) => x.cantidad > 0).map((x) => ({ talla: x.talla, cantidad: x.cantidad }));
        const d = { fecha: det.fecha.value || L.hoyISO(), prenda: prenda.value.trim(), linea: est.linea, tallas: items };
        if (est.editado === 'precio') d.precio_unitario = numero(precio.value);
        else d.total = numero(pagado.value);
        const r = await api({ accion: 'guardar', tipo: 'compras', datos: d });
        const filas = r.registros || [];
        filas.forEach((x) => datos.compras.push(x));
        const suma = filas.reduce((s, x) => s + (Number(x.total) || 0), 0);
        ir('inicio');
        exito('Compra guardada', [
          { texto: d.prenda + ' · ' + plural(unidades(), 'prenda', 'prendas') + ' · ' + dinero(suma) },
          { texto: resumenTallas(items) },
        ]);
      });
    const refrescarGuia = guia(() => [pPrenda, pLinea, pTallas, pPrecio], marco.boton);

    // a known product brings its línea along
    prenda.addEventListener('input', () => {
      const p = est.linea === '' && productos.find((x) => x.clave === L.claveProducto(prenda.value));
      if (p && TALLAS_LINEA[p.linea]) elegirLinea(p.linea);
    });
    pintarBase();
    marco.form.oninput = actualizar;
    actualizar();
  }

  // ---------- form: venta (S17) ----------

  function formVenta() {
    const inventario = L.inventario(datos);
    const productos = inventario.filter((p) => p.stock > 0).concat(inventario.filter((p) => p.stock <= 0));
    const est = { prod: null, talla: '', otro: inventario.length === 0, metodo: '' };

    // 1. product: chips from the inventory (agotados disabled) + "Otro producto"
    const chips = el('div', { className: 'producto-chips' });
    const nota = el('p', { className: 'nota-vacia', textContent: 'Todavía no hay compras anotadas: escribí la prenda a mano.', hidden: inventario.length > 0 });
    const pProducto = paso('¿Qué vendiste?', [chips, nota], { hecho: () => est.otro || est.prod !== null });

    // 2a. size (list products): buttons show the units left
    const tallasCaja = el('div', { className: 'talla-btns' });
    const pTalla = paso('¿Qué talla?', [tallasCaja], { hecho: () => est.talla !== '' });

    // 2b. "Otro producto": free text, optional size and cost
    const prendaLibre = inputTexto('v-prenda', 'Ej: Polo, Jean, Vestido');
    prendaLibre.setAttribute('list', 'sugerencias-venta');
    const sugerencias = el('datalist', { id: 'sugerencias-venta' }, prendasConocidas().map((p) => el('option', { value: p })));
    const pPrendaLibre = paso('¿Qué prenda es?', [prendaLibre, sugerencias], { para: 'v-prenda', hecho: () => prendaLibre.value.trim() !== '' });
    const tallaLibre = inputTexto('v-talla', 'Ej: M, 38', 15);
    const pTallaLibre = paso('Talla', [tallaLibre, atajos(TALLAS, tallaLibre)], { para: 'v-talla', opcional: 'opcional' });
    const costoLibre = inputNumerico('v-costo', true, '0.00');
    const pCostoLibre = paso('¿Cuánto te costó?', [conMoneda(costoLibre)], { para: 'v-costo', opcional: 'si sabés' });
    const libres = [pPrendaLibre, pTallaLibre, pCostoLibre];

    // 3. price
    const precio = inputNumerico('v-precio', true, '0.00');
    const pPrecio = paso('¿A cuánto la vendiste?', [conMoneda(precio)], { para: 'v-precio', hecho: () => numero(precio.value) > 0 });

    // optional: how she was paid, more details
    const pPago = paso('¿Cómo te pagaron?', [grupoOpciones(C.METODOS_PAGO, null, (v) => { est.metodo = v; })], { opcional: 'opcional' });
    const tipoLibre = inputTexto('v-tipo', 'Ej: Polo, Jean, Vestido');
    const campoTipo = el('div', { className: 'campo' }, [el('label', { htmlFor: 'v-tipo', textContent: 'Tipo de prenda' }), tipoLibre]);
    const det = detallesFecha([campoTipo]);

    const calculo = el('div', { className: 'calculo' });
    calculo.setAttribute('aria-live', 'polite');

    const costoLista = () => (est.prod && est.talla ? L.costoDe(datos, est.prod.nombre, est.talla) : null);
    const textoCosto = () => costoLibre.value.trim();
    const costoLibreValido = () => textoCosto() === '' || numero(textoCosto()) >= 0;

    function pintarChips() {
      const otro = el('button', { type: 'button', className: 'producto-chip producto-otro' }, [
        el('strong', { textContent: 'Otro producto' }), el('small', { textContent: 'Escribirlo a mano' })]);
      otro.setAttribute('aria-pressed', String(est.otro));
      otro.addEventListener('click', () => { est.otro = true; est.prod = null; est.talla = ''; actualizar(); });
      chips.replaceChildren.apply(chips, productos.map((p) => {
        const b = el('button', { type: 'button', className: 'producto-chip' }, [
          el('strong', { textContent: p.nombre }),
          el('small', { textContent: p.stock > 0 ? plural(p.stock, 'unidad', 'unidades') : 'Agotado' })]);
        b.disabled = p.stock <= 0;
        b.setAttribute('aria-pressed', String(est.prod === p));
        b.addEventListener('click', () => { est.prod = p; est.otro = false; est.talla = ''; actualizar(); });
        return b;
      }).concat([otro]));
    }

    function pintarTallas() {
      tallasCaja.replaceChildren.apply(tallasCaja, (est.prod ? est.prod.tallas : []).map((t) => {
        const b = el('button', { type: 'button', className: 'talla-btn' }, [
          el('strong', { textContent: t.talla }),
          el('small', { textContent: t.stock > 0 ? 'quedan ' + t.stock : 'agotada' })]);
        b.disabled = t.stock <= 0;
        b.setAttribute('aria-pressed', String(est.talla === t.talla));
        b.addEventListener('click', () => { est.talla = t.talla; actualizar(); });
        return b;
      }));
    }

    function actualizar() {
      pintarChips();
      pintarTallas();
      pTalla.caja.hidden = est.otro || !est.prod;
      libres.forEach((p) => { p.caja.hidden = !est.otro; });
      campoTipo.hidden = !est.otro;
      pPrecio.caja.hidden = !est.otro && !est.talla;

      const p = numero(precio.value);
      const costo = est.otro ? (textoCosto() === '' ? null : numero(textoCosto())) : costoLista();
      const filas = [];
      if (!est.otro && est.talla) {
        filas.push(costo == null ? { texto: 'Sin costo registrado' } : { texto: 'Te costó', valor: dinero(costo) });
      }
      if (isFinite(p) && costo != null && isFinite(costo)) {
        const g = p - costo;
        filas.push({ texto: 'Ganancia', valor: dinero(g), clase: g < 0 ? 'perdida' : 'listo' });
      }
      if (!filas.length) filas.push({ texto: est.otro ? 'La ganancia se calcula sola si anotás el costo' : 'La ganancia se calcula sola' });
      calculoFilas(calculo, filas);
      calculo.hidden = pPrecio.caja.hidden;
      costoLibre.setAttribute('aria-invalid', String(!costoLibreValido()));
      refrescarGuia();
    }

    const marco = montar('Nueva venta', 'Guardar venta',
      [pProducto.caja, pTalla.caja].concat(libres.map((p) => p.caja), [pPrecio.caja, pPago.caja, calculo, det.mas]),
      async () => {
        const d = { fecha: det.fecha.value || L.hoyISO(), precio: numero(precio.value), metodo_pago: est.metodo };
        if (est.otro) {
          d.prenda = prendaLibre.value.trim();
          d.talla = tallaLibre.value.trim();
          d.tipo = tipoLibre.value.trim();
          if (textoCosto() !== '') d.costo = numero(textoCosto());
        } else {
          d.prenda = est.prod.nombre;
          d.talla = est.talla;
          const costo = costoLista();
          if (costo != null) d.costo = costo;
        }
        const r = await api({ accion: 'guardar', tipo: 'ventas', datos: d });
        datos.ventas.push(r.registro);
        ir('inicio');
        exito('Venta guardada', lineasGuardado('ventas', r.registro));
      });
    const refrescarGuia = guia(() => [pProducto].concat(est.otro ? [pPrendaLibre] : [pTalla], [pPrecio]),
      marco.boton, () => !est.otro || costoLibreValido());
    marco.form.oninput = actualizar;
    actualizar();
  }

  // ---------- form: gasto ----------

  function formGasto() {
    const concepto = inputTexto('g-concepto', 'Ej: Pasaje');
    const pConcepto = paso('¿En qué gastaste?', [concepto, atajos(['Pasaje', 'Menú'], concepto)],
      { para: 'g-concepto', hecho: () => concepto.value.trim() !== '' });
    const monto = inputNumerico('g-monto', true, '0.00');
    const pMonto = paso('¿Cuánto?', [conMoneda(monto)], { para: 'g-monto', hecho: () => numero(monto.value) > 0 });
    let metodo = '';
    const pPago = paso('¿Cómo pagaste?', [grupoOpciones(C.METODOS_PAGO, null, (v) => { metodo = v; })], { opcional: 'opcional' });
    const det = detallesFecha();

    const marco = montar('Nuevo gasto', 'Guardar gasto', [pConcepto.caja, pMonto.caja, pPago.caja, det.mas], async () => {
      const d = { fecha: det.fecha.value || L.hoyISO(), concepto: concepto.value.trim(), monto: numero(monto.value), metodo_pago: metodo };
      const r = await api({ accion: 'guardar', tipo: 'gastos', datos: d });
      datos.gastos.push(r.registro);
      ir('inicio');
      exito('Gasto guardado', lineasGuardado('gastos', r.registro));
    });
    const refrescarGuia = guia(() => [pConcepto, pMonto], marco.boton);
    marco.form.oninput = refrescarGuia;
    refrescarGuia();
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
  $('#buscar-producto').addEventListener('input', pintarProductos);
  $('#actualizar').addEventListener('click', cargar);
  $('#salir').addEventListener('click', salir);
  $('#exito').addEventListener('click', cerrarExito);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cerrarExito(); });

  if (pin) entrar(); else salir();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
