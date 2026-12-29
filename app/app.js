(function () {
  const C = window.CONFIG;
  const L = window.Logica;
  const $ = (s) => document.querySelector(s);
  const dinero = (n) => L.dinero(n, C.MONEDA);

  let datos = { ventas: [], compras: [], gastos: [] };
  let pin = localStorage.getItem('tienda_pin') || '';
  let periodo = 'hoy';
  let vistaActual = 'inicio';

  // Small DOM helper; user text always goes through textContent.
  function el(tag, props, hijos) {
    const e = document.createElement(tag);
    Object.assign(e, props || {});
    (hijos || []).forEach((h) => e.append(h));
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
    try {
      datos = (await api({ accion: 'listar' })).datos;
      pintar();
    } catch (e) {
      avisar(e.message, true);
    }
  }

  // ---------- feedback ----------

  let temporizador;
  function avisar(texto, esError) {
    const a = $('#aviso');
    a.textContent = texto;
    a.className = 'aviso' + (esError ? ' error' : '');
    a.hidden = false;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { a.hidden = true; }, esError ? 5000 : 2500);
  }

  // ---------- navigation ----------

  function ir(vista) {
    vistaActual = vista;
    document.querySelectorAll('#app .vista').forEach((v) => { v.hidden = v.id !== 'vista-' + vista; });
    document.querySelectorAll('.nav button').forEach((b) => b.classList.toggle('activa', b.dataset.ir === vista));
    window.scrollTo(0, 0);
    pintar();
  }

  function pintar() {
    if (vistaActual === 'inicio') pintarResumen($('#resumen-hoy'), 'hoy');
    if (vistaActual === 'resumen') pintarResumen($('#resumen-periodo'), periodo);
    if (vistaActual === 'historial') pintarHistorial();
  }

  // ---------- summary ----------

  function fila(etiqueta, valor, clase) {
    return el('div', { className: 'fila' + (clase ? ' ' + clase : '') },
      [el('span', { textContent: etiqueta }), el('strong', { textContent: valor })]);
  }

  function pintarResumen(destino, p) {
    const r = L.resumen(datos, p, L.hoyISO());
    const hijos = [
      fila('Vendiste (' + r.ventas + (r.ventas === 1 ? ' prenda' : ' prendas') + ')', dinero(r.vendido)),
      fila('Ganancia de las ventas', dinero(r.ganancia)),
      fila('Gastos (pasaje, menú…)', '− ' + dinero(r.gastos)),
      fila('Te queda', dinero(r.neto), 'total' + (r.neto < 0 ? ' negativo' : '')),
    ];
    if (r.sinCosto > 0) {
      hijos.push(el('div', { className: 'nota', textContent: '⚠️ ' + r.sinCosto +
        (r.sinCosto === 1 ? ' venta sin costo: su ganancia' : ' ventas sin costo: su ganancia') +
        ' no se cuenta (ganancia sin calcular).' }));
    }
    hijos.push(el('div', { className: 'aparte', textContent: '📦 Mercadería comprada: ' +
      r.prendasCompradas + ' prendas por ' + dinero(r.compras) }));
    destino.replaceChildren.apply(destino, hijos);
  }

  // ---------- history ----------

  const NOMBRE_TIPO = { ventas: 'esta venta', compras: 'esta compra', gastos: 'este gasto' };

  function describir(x) {
    const talla = x.talla ? ' ' + x.talla : '';
    if (x.tipo_registro === 'ventas') {
      return ['🛍️', x.prenda + talla, 'Vendida a ' + dinero(x.precio) +
        (x.ganancia == null ? ' · ganancia sin calcular' : ' · ganó ' + dinero(x.ganancia))];
    }
    if (x.tipo_registro === 'compras') {
      return ['📦', x.cantidad + ' × ' + x.prenda + talla, 'Pagó ' + dinero(x.total) +
        ' · cada una ' + dinero(x.costo_unitario)];
    }
    return ['🚌', x.concepto, 'Gastó ' + dinero(x.monto)];
  }

  function pintarHistorial() {
    const lista = $('#lista');
    const items = L.historial(datos);
    if (!items.length) {
      lista.replaceChildren(el('li', { className: 'vacio', textContent: 'Todavía no hay nada anotado.' }));
      return;
    }
    lista.replaceChildren.apply(lista, items.map((x) => {
      const d = describir(x);
      const pago = x.metodo_pago ? ' · ' + x.metodo_pago : '';
      const borrar = el('button', { className: 'borrar', textContent: 'Borrar', type: 'button' });
      borrar.addEventListener('click', () => borrarRegistro(x));
      return el('li', {}, [
        el('span', { textContent: d[0] }),
        el('div', { className: 'texto' }, [el('strong', { textContent: d[1] }),
          el('small', { textContent: d[2] + pago }), el('small', { textContent: x.fecha })]),
        borrar,
      ]);
    }));
  }

  async function borrarRegistro(x) {
    if (!confirm('¿Borrar ' + NOMBRE_TIPO[x.tipo_registro] + '?')) return;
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

  const FORMULARIOS = {
    ventas: {
      titulo: '🛍️ Vendí', boton: 'Guardar venta',
      campos: [
        { id: 'prenda', etiqueta: '¿Qué vendiste?', tipo: 'texto', requerido: true, ayuda: 'Ej: Polo', sugerir: true },
        { id: 'precio', etiqueta: '¿A cuánto la vendiste?', tipo: 'dinero', requerido: true },
        { id: 'costo', etiqueta: '¿Cuánto te costó? (si sabés)', tipo: 'dinero' },
      ],
      extra: [
        { id: 'talla', etiqueta: 'Talla', tipo: 'texto', ayuda: 'Ej: M' },
        { id: 'tipo', etiqueta: 'Tipo de prenda', tipo: 'texto', ayuda: 'Ej: Polo, Jean, Vestido' },
        { id: 'metodo_pago', etiqueta: '¿Cómo te pagaron?', tipo: 'metodo' },
        { id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha' },
      ],
      calculo: (v) => (v.precio !== '' && v.costo !== '' ? 'Ganancia: ' + dinero(v.precio - v.costo) : ''),
    },
    compras: {
      titulo: '📦 Compré mercadería', boton: 'Guardar compra',
      campos: [
        { id: 'prenda', etiqueta: '¿Qué compraste?', tipo: 'texto', requerido: true, ayuda: 'Ej: Polo', sugerir: true },
        { id: 'talla', etiqueta: 'Talla', tipo: 'texto', ayuda: 'Ej: M' },
        { id: 'cantidad', etiqueta: '¿Cuántas?', tipo: 'entero', requerido: true },
        { id: 'total', etiqueta: '¿Cuánto pagaste en total?', tipo: 'dinero', requerido: true },
      ],
      extra: [{ id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha' }],
      calculo: (v) => (v.total !== '' && Number(v.cantidad) > 0
        ? 'Cada una te costó: ' + dinero(v.total / v.cantidad) : ''),
    },
    gastos: {
      titulo: '🚌 Gasté', boton: 'Guardar gasto',
      campos: [
        { id: 'concepto', etiqueta: '¿En qué?', tipo: 'texto', requerido: true, ayuda: 'Ej: Pasaje', atajos: ['Pasaje', 'Menú'] },
        { id: 'monto', etiqueta: '¿Cuánto?', tipo: 'dinero', requerido: true },
      ],
      extra: [
        { id: 'metodo_pago', etiqueta: '¿Cómo pagaste?', tipo: 'metodo' },
        { id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha' },
      ],
      calculo: () => '',
    },
  };

  function prendasConocidas() {
    const nombres = new Set();
    datos.ventas.concat(datos.compras).forEach((x) => x.prenda && nombres.add(String(x.prenda)));
    return Array.from(nombres).sort();
  }

  function crearCampo(c) {
    const nodos = [el('label', { htmlFor: 'campo-' + c.id, textContent: c.etiqueta })];
    let input;
    if (c.tipo === 'metodo') {
      input = el('select', {}, [el('option', { value: '', textContent: '— (opcional)' })]
        .concat(C.METODOS_PAGO.map((m) => el('option', { value: m, textContent: m }))));
    } else {
      input = el('input', { placeholder: c.ayuda || '', required: !!c.requerido });
      if (c.tipo === 'dinero') Object.assign(input, { type: 'number', inputMode: 'decimal', step: '0.01', min: '0' });
      if (c.tipo === 'entero') Object.assign(input, { type: 'number', inputMode: 'numeric', step: '1', min: '1' });
      if (c.tipo === 'fecha') Object.assign(input, { type: 'date', value: L.hoyISO(), required: true });
      if (c.tipo === 'texto') Object.assign(input, { type: 'text', maxLength: 60, autocapitalize: 'sentences' });
    }
    input.id = 'campo-' + c.id;
    input.name = c.id;
    nodos.push(input);
    if (c.sugerir) {
      const lista = el('datalist', { id: 'sugerencias-' + c.id },
        prendasConocidas().map((p) => el('option', { value: p })));
      input.setAttribute('list', lista.id);
      nodos.push(lista);
    }
    if (c.atajos) {
      nodos.push(el('div', { className: 'chips' }, c.atajos.map((a) => {
        const b = el('button', { type: 'button', textContent: a });
        b.addEventListener('click', () => { input.value = a; });
        return b;
      })));
    }
    return nodos;
  }

  function abrirFormulario(tipo) {
    const f = FORMULARIOS[tipo];
    const form = $('#form-registro');
    $('#form-titulo').textContent = f.titulo;
    const calculo = el('div', { className: 'calculo' });
    const boton = el('button', { type: 'submit', className: 'btn-principal', textContent: f.boton });
    const nodos = [];
    f.campos.forEach((c) => nodos.push.apply(nodos, crearCampo(c)));
    const detalles = el('details', {}, [el('summary', { textContent: 'Más datos (opcional)' })]);
    f.extra.forEach((c) => crearCampo(c).forEach((n) => detalles.append(n)));
    form.replaceChildren.apply(form, nodos.concat([detalles, calculo, boton]));

    const valores = () => Object.fromEntries(new FormData(form).entries());
    form.oninput = () => { calculo.textContent = f.calculo(valores()); };
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      boton.disabled = true;
      boton.textContent = 'Guardando…';
      try {
        const r = await api({ accion: 'guardar', tipo: tipo, datos: valores() });
        datos[tipo].push(r.registro);
        avisar('✅ Guardado');
        ir('inicio');
      } catch (e) {
        avisar(e.message, true);
        boton.disabled = false;
        boton.textContent = f.boton;
      }
    };
    ir('form');
    form.querySelector('input').focus();
  }

  // ---------- session ----------

  function salir() {
    pin = '';
    localStorage.removeItem('tienda_pin');
    $('#app').hidden = true;
    $('#pantalla-pin').hidden = false;
  }

  function entrar() {
    $('#pantalla-pin').hidden = true;
    $('#app').hidden = false;
    ir('inicio');
    cargar();
  }

  $('#form-pin').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pin = $('#pin').value.trim();
    try {
      await api({ accion: 'verificar' });
      localStorage.setItem('tienda_pin', pin);
      $('#pin').value = '';
      entrar();
    } catch (e) {
      avisar(e.message, true);
    }
  });

  // ---------- wiring ----------

  document.title = C.NOMBRE;
  $('#titulo').textContent = C.NOMBRE;
  document.querySelectorAll('[data-form]').forEach((b) =>
    b.addEventListener('click', () => abrirFormulario(b.dataset.form)));
  document.querySelectorAll('[data-ir]').forEach((b) =>
    b.addEventListener('click', () => {
      ir(b.dataset.ir);
      if (b.dataset.ir !== 'inicio') cargar(); // picks up records saved from the other phone
    }));
  document.querySelectorAll('#pestanas button').forEach((b) =>
    b.addEventListener('click', () => {
      periodo = b.dataset.periodo;
      document.querySelectorAll('#pestanas button').forEach((x) => x.classList.toggle('activa', x === b));
      pintar();
    }));
  $('#salir').addEventListener('click', salir);

  if (pin) entrar(); else salir();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
