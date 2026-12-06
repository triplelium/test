/*
 * Menú 2 – Averías: registro, búsqueda, averías parecidas, estadísticas y CSV.
 */
window.Averias = (function () {
  'use strict';

  const C = window.APP_CONFIG;
  const OTRA = '__otra__';
  const filtro = { q: '', zona: '', tipo: '', etiqueta: '' };
  const filtroStats = { zona: '', periodo: '' };
  let editandoId = null;

  /* ------------------------------------------------------------ ayudas */

  const zonaClave = (a) => (a.mesaId ? 'm:' + a.mesaId : 'o:' + Util.norm(a.zonaOtra));

  function textoBusqueda(a) {
    return Util.norm([
      Util.fmt(a.fecha), Store.zonaNombre(a), a.motor, a.tipo, a.sintoma, a.causa, a.solucion,
      a.paradaMin != null ? a.paradaMin + ' min' : '', a.etiquetas.join(' '), a.enlaces.join(' '),
    ].join(' \n '));
  }

  function ordenar(lista) {
    return lista.slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
  }

  /** Opciones de zona presentes: mesas configuradas + otras zonas usadas. */
  function opcionesZona() {
    const ops = Store.mesas().map((m) => ({ valor: 'm:' + m.id, texto: m.nombre }));
    const vistos = new Set(ops.map((o) => o.valor));
    for (const a of ordenar(Store.averias())) {
      const k = zonaClave(a);
      if (vistos.has(k)) continue;
      vistos.add(k);
      ops.push({ valor: k, texto: a.mesaId ? Store.zonaNombre(a) + ' (mesa eliminada)' : 'Otra: ' + a.zonaOtra });
    }
    return ops;
  }

  function etiquetasUsadas() {
    const mapa = new Map();
    for (const a of Store.averias()) {
      for (const t of a.etiquetas) {
        const k = Util.norm(t);
        if (!mapa.has(k)) mapa.set(k, { texto: t, n: 0 });
        mapa.get(k).n++;
      }
    }
    return [...mapa.entries()].map(([k, v]) => ({ clave: k, texto: v.texto, n: v.n }))
      .sort((a, b) => b.n - a.n || a.texto.localeCompare(b.texto, 'es'));
  }

  function textoEnlace(url) {
    try {
      const u = new URL(url);
      const ultimo = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
      return ultimo || u.hostname;
    } catch (_) {
      return url;
    }
  }

  /** Texto de ayuda al pasar el ratón por el motor/equipo de una avería. */
  function tipEquipo(a) {
    const mesa = a.mesaId ? Store.mesa(a.mesaId) : null;
    const n = Util.motorNum(a.motor);
    if (mesa && n && n <= mesa.motores) return Motores.tipMotor(mesa, n);
    const k = zonaClave(a) + '|' + Util.norm(a.motor);
    const avs = Store.averias().filter((x) => zonaClave(x) + '|' + Util.norm(x.motor) === k);
    const parada = avs.reduce((s, x) => s + (x.paradaMin || 0), 0);
    return `${Store.zonaNombre(a)} · ${a.motor || 'sin equipo indicado'}\nAverías: ${avs.length}` +
      (parada ? `\nParada acumulada: ${Util.fmtMin(parada)}` : '');
  }

  /* ------------------------------------------------------- vista lista */

  function render(cont) {
    const { el } = UI;
    const zonas = opcionesZona();
    const etiquetas = etiquetasUsadas();
    if (filtro.zona && !zonas.some((z) => z.valor === filtro.zona)) filtro.zona = '';
    if (filtro.etiqueta && !etiquetas.some((t) => t.clave === filtro.etiqueta)) filtro.etiqueta = '';

    const lista = el('div', { class: 'lista-averias' });
    const contador = el('p', { class: 'muted contador', 'aria-live': 'polite' });

    const btnSP = el('button', {
      type: 'button',
      class: 'btn secundario',
      text: 'Buscar en SharePoint',
      title: 'Abre la búsqueda de SharePoint en una pestaña nueva con el texto del buscador',
      disabled: !filtro.q.trim(),
      onclick: () => {
        const q = filtro.q.trim();
        if (q) window.open(C.sharePointBusqueda + encodeURIComponent(q), '_blank', 'noopener');
      },
    });

    const buscador = el('input', {
      type: 'search',
      id: 'buscadorAverias',
      placeholder: 'Buscar en todas las averías…',
      'aria-label': 'Buscar averías',
      value: filtro.q,
      oninput: (e) => {
        filtro.q = e.target.value;
        btnSP.disabled = !filtro.q.trim();
        pintar();
      },
      onkeydown: (e) => { if (e.key === 'Enter') e.preventDefault(); },
    });

    const sel = (clave, etiquetaAria, primera, opciones) => el('select', {
      'aria-label': etiquetaAria,
      onchange: (e) => { filtro[clave] = e.target.value; pintar(); },
    },
    el('option', { value: '', text: primera }),
    opciones.map((o) => el('option', { value: o.valor, text: o.texto, selected: filtro[clave] === o.valor })));

    const selZona = sel('zona', 'Filtrar por zona', 'Todas las zonas', zonas);
    const selTipo = sel('tipo', 'Filtrar por tipo', 'Todos los tipos', C.tiposAveria.map((t) => ({ valor: t, texto: t })));
    const selEtq = sel('etiqueta', 'Filtrar por etiqueta', 'Todas las etiquetas',
      etiquetas.map((t) => ({ valor: t.clave, texto: `${t.texto} (${t.n})` })));

    function pintar() {
      const palabras = Util.norm(filtro.q).split(/\s+/).filter(Boolean);
      const res = ordenar(Store.averias()).filter((a) => {
        if (filtro.zona && zonaClave(a) !== filtro.zona) return false;
        if (filtro.tipo && a.tipo !== filtro.tipo) return false;
        if (filtro.etiqueta && !a.etiquetas.some((t) => Util.norm(t) === filtro.etiqueta)) return false;
        if (palabras.length) {
          const txt = textoBusqueda(a);
          if (!palabras.every((p) => txt.includes(p))) return false;
        }
        return true;
      });
      const total = Store.averias().length;
      contador.textContent = total === res.length
        ? `${total} ${total === 1 ? 'avería' : 'averías'}`
        : `${res.length} de ${total} averías`;
      UI.llenar(lista, ...(res.length
        ? res.map(tarjeta)
        : [el('p', { class: 'vacio', text: total ? 'Ninguna avería coincide con la búsqueda.' : 'Todavía no hay averías registradas.' })]));
    }

    function tarjeta(a) {
      return el('article', { class: 'averia' },
        el('header', { class: 'averia-cab' },
          el('span', { class: 'fecha', text: Util.fmt(a.fecha) }),
          el('span', { class: 'zona', text: Store.zonaNombre(a) }),
          a.motor ? el('span', { class: 'equipo', tabindex: '0', dataset: { tip: tipEquipo(a) }, text: 'Motor/equipo: ' + a.motor }) : null,
          el('span', { class: 'chip-tipo', text: a.tipo }),
          a.paradaMin != null ? el('span', { class: 'parada', text: 'Parada: ' + Util.fmtMin(a.paradaMin) }) : null),
        campo('Síntoma', a.sintoma),
        campo('Causa', a.causa),
        campo('Solución aplicada', a.solucion),
        a.etiquetas.length ? el('div', { class: 'chips' }, a.etiquetas.map((t) => el('button', {
          type: 'button',
          class: 'chip',
          text: t,
          title: 'Filtrar por esta etiqueta',
          onclick: () => { filtro.etiqueta = Util.norm(t); App.refrescar(); },
        }))) : null,
        a.enlaces.length ? el('ul', { class: 'enlaces' }, a.enlaces.map((u) => el('li', {},
          el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', title: u, text: textoEnlace(u) })))) : null,
        el('div', { class: 'acciones' },
          el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Editar', onclick: () => abrirFormulario(a.id) }),
          UI.botonBorrar('Borrar', () => { Store.borrarAveria(a.id); UI.toast('Avería borrada'); }, { pequeno: true })));
    }

    function campo(nombre, valor) {
      if (!valor) return null;
      return el('div', { class: 'campo' }, el('span', { class: 'campo-nombre', text: nombre }), el('p', { class: 'texto', text: valor }));
    }

    pintar();
    UI.llenar(cont,
      el('div', { class: 'vista-cab' },
        el('h1', { text: 'Registro de averías' }),
        el('button', { type: 'button', class: 'btn', text: '+ Nueva avería', onclick: () => abrirFormulario(null) })),
      el('section', { class: 'panel' },
        el('div', { class: 'barra-busqueda' }, buscador, btnSP),
        el('div', { class: 'filtros' }, selZona, selTipo, selEtq,
          el('button', {
            type: 'button',
            class: 'btn ghost',
            text: 'Quitar filtros',
            onclick: () => { Object.assign(filtro, { q: '', zona: '', tipo: '', etiqueta: '' }); App.refrescar(); },
          })),
        contador),
      lista,
    );
  }

  /* ---------------------------------------------------------- formulario */

  const $ = (id) => document.getElementById(id);

  function rellenarZonas(valor) {
    const { el } = UI;
    UI.llenar($('avZona'),
      el('option', { value: '', text: 'Elige mesa o zona…' }),
      Store.mesas().map((m) => el('option', { value: m.id, text: m.nombre })),
      el('option', { value: OTRA, text: 'Otra zona' }),
    );
    // Avería antigua de una mesa que ya no existe: mantenerla seleccionable.
    if (valor && valor !== OTRA && !Store.mesa(valor)) {
      const a = Store.averia(editandoId);
      $('avZona').insertBefore(el('option', { value: valor, text: (a ? Store.zonaNombre(a) : valor) + ' (mesa eliminada)' }), $('avZona').lastChild);
    }
    $('avZona').value = valor || '';
  }

  function actualizarZona() {
    const otra = $('avZona').value === OTRA;
    $('avZonaOtraWrap').hidden = !otra;
    $('avZonaOtra').required = otra;
    // Sugerencias de número de motor según la mesa.
    const mesa = Store.mesa($('avZona').value);
    const dl = $('avMotoresLista');
    UI.llenar(dl);
    if (mesa) for (let n = 1; n <= mesa.motores; n++) dl.append(UI.el('option', { value: String(n) }));
    pintarSimilares();
  }

  function pintarEtiquetasSugeridas() {
    const { el } = UI;
    const actuales = new Set($('avEtiquetas').value.split(',').map((t) => Util.norm(t.trim())).filter(Boolean));
    const sugeridas = etiquetasUsadas().filter((t) => !actuales.has(t.clave)).slice(0, 15);
    UI.llenar($('avEtiquetasSugeridas'), ...sugeridas.map((t) => el('button', {
      type: 'button',
      class: 'chip',
      text: '+ ' + t.texto,
      onclick: () => {
        const v = $('avEtiquetas').value.trim().replace(/,\s*$/, '');
        $('avEtiquetas').value = v ? v + ', ' + t.texto : t.texto;
        pintarEtiquetasSugeridas();
      },
    })));
  }

  /** Averías ya registradas parecidas al síntoma que se está escribiendo. */
  function similares(texto, mesaId, zonaOtra) {
    const qs = [...new Set(Util.palabras(texto))];
    if (!qs.length) return [];
    const coincide = (q, t) => q === t || (q.length >= 4 && t.length >= 4 && (t.startsWith(q) || q.startsWith(t)));
    const res = [];
    for (const a of Store.averias()) {
      const ps = [...new Set(Util.palabras([a.sintoma, a.causa, a.solucion, a.etiquetas.join(' ')].join(' ')))];
      const comunes = qs.filter((q) => ps.some((t) => coincide(q, t))).length;
      if (!comunes) continue;
      const mismaZona = mesaId && mesaId !== OTRA
        ? a.mesaId === mesaId
        : mesaId === OTRA && !!zonaOtra && !a.mesaId && Util.norm(a.zonaOtra) === Util.norm(zonaOtra);
      res.push({ a, comunes, mismaZona, puntos: comunes + (mismaZona ? 1.5 : 0) });
    }
    return res.sort((x, y) => y.puntos - x.puntos || y.a.fecha.localeCompare(x.a.fecha)).slice(0, 5);
  }

  let temporizadorSimilares = null;
  function pintarSimilares() {
    clearTimeout(temporizadorSimilares);
    temporizadorSimilares = setTimeout(() => {
      const caja = $('avSimilares');
      if (editandoId) { caja.hidden = true; return; }
      const res = similares($('avSintoma').value, $('avZona').value, $('avZonaOtra').value);
      if (!res.length) { caja.hidden = true; UI.llenar(caja); return; }
      const { el } = UI;
      caja.hidden = false;
      UI.llenar(caja,
        el('p', { class: 'similares-titulo', text: 'Averías parecidas ya registradas:' }),
        el('ul', {}, res.map(({ a, mismaZona }) => el('li', {},
          el('div', { class: 'similar-cab' },
            el('strong', { text: Util.fmt(a.fecha) }), ' · ',
            el('span', { text: Store.zonaNombre(a) }),
            a.motor ? ' · ' + (/^\d+$/.test(a.motor) ? 'Motor ' + a.motor : a.motor) : '',
            ' · ', el('span', { class: 'chip-tipo', text: a.tipo }),
            mismaZona ? el('span', { class: 'chip misma-zona', text: 'misma zona' }) : null),
          el('p', { class: 'texto', text: a.sintoma }),
          a.causa ? el('p', { class: 'texto muted', text: 'Causa: ' + a.causa }) : null,
          a.solucion ? el('p', { class: 'texto muted', text: 'Solución: ' + a.solucion }) : null))),
      );
    }, 150);
  }

  /**
   * Abre el formulario de avería.
   * @param {string|null} id  avería a editar, o null para una nueva
   * @param {{mesaId?:string, motor?:string}} [previo]  valores iniciales de una nueva
   */
  function abrirFormulario(id, previo) {
    const a = id ? Store.averia(id) : null;
    editandoId = a ? a.id : null;
    $('avTitulo').textContent = a ? 'Editar avería' : 'Nueva avería';
    $('avFecha').value = a ? a.fecha : Util.hoyISO();
    rellenarZonas(a ? (a.mesaId || OTRA) : (previo && previo.mesaId) || '');
    $('avZonaOtra').value = a ? a.zonaOtra : '';
    $('avMotor').value = a ? a.motor : (previo && previo.motor) || '';
    UI.llenar($('avTipo'), ...C.tiposAveria.map((t) => UI.el('option', { value: t, text: t })));
    if (a && !C.tiposAveria.includes(a.tipo)) $('avTipo').append(UI.el('option', { value: a.tipo, text: a.tipo }));
    $('avTipo').value = a ? a.tipo : C.tiposAveria[0];
    $('avSintoma').value = a ? a.sintoma : '';
    $('avCausa').value = a ? a.causa : '';
    $('avSolucion').value = a ? a.solucion : '';
    $('avParada').value = a && a.paradaMin != null ? String(a.paradaMin) : '';
    $('avEtiquetas').value = a ? a.etiquetas.join(', ') : '';
    $('avEnlaces').value = a ? a.enlaces.join('\n') : '';
    $('avSimilares').hidden = true;
    UI.error('avError', '');
    actualizarZona();
    pintarEtiquetasSugeridas();
    $('dlgAveria').showModal();
    (previo && previo.mesaId ? $('avSintoma') : $('avZona')).focus();
  }

  function guardarFormulario(e) {
    e.preventDefault();
    const zona = $('avZona').value;
    const paradaTxt = $('avParada').value.trim().replace(',', '.');
    const enlaces = $('avEnlaces').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const etiquetas = [];
    for (const t of $('avEtiquetas').value.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!etiquetas.some((x) => Util.norm(x) === Util.norm(t))) etiquetas.push(t);
    }

    if (!Util.esFechaISO($('avFecha').value)) return UI.error('avError', 'Indica una fecha válida.', 'avFecha');
    if (!zona) return UI.error('avError', 'Elige la mesa o zona de la avería.', 'avZona');
    if (zona === OTRA && !$('avZonaOtra').value.trim()) return UI.error('avError', 'Escribe el nombre de la zona.', 'avZonaOtra');
    let paradaMin = null;
    if (paradaTxt) {
      paradaMin = Number(paradaTxt);
      if (!isFinite(paradaMin) || paradaMin < 0) return UI.error('avError', 'El tiempo de parada debe ser un número de minutos (0 o más).', 'avParada');
    }
    const malo = enlaces.findIndex((u) => !Util.esEnlace(u));
    if (malo >= 0) {
      return UI.error('avError', `El enlace de la línea ${malo + 1} no es válido: debe empezar por https:// y no tener espacios.`, 'avEnlaces');
    }

    const editando = editandoId;
    const res = Store.guardarAveria({
      id: editando,
      fecha: $('avFecha').value,
      mesaId: zona === OTRA ? '' : zona,
      zonaOtra: zona === OTRA ? $('avZonaOtra').value.trim() : '',
      motor: $('avMotor').value.trim(),
      tipo: $('avTipo').value,
      sintoma: $('avSintoma').value.trim(),
      causa: $('avCausa').value.trim(),
      solucion: $('avSolucion').value.trim(),
      paradaMin,
      etiquetas,
      enlaces,
    });
    $('dlgAveria').close();
    UI.toast(editando ? 'Avería actualizada' : 'Avería registrada');
    editandoId = null;
    return res;
  }

  /* -------------------------------------------------------- estadísticas */

  function filasStats(desde) {
    const mapa = new Map();
    const fila = (k, base) => {
      if (!mapa.has(k)) mapa.set(k, Object.assign({ averias: 0, incidencias: 0, parada: 0, ultima: '', tipos: {} }, base));
      return mapa.get(k);
    };
    for (const a of Store.averias()) {
      if (desde && a.fecha < desde) continue;
      const mesa = a.mesaId ? Store.mesa(a.mesaId) : null;
      const n = Util.motorNum(a.motor);
      let r;
      if (mesa && n && n <= mesa.motores) {
        r = fila(mesa.id + '#' + n, { mesa, n, zona: mesa.nombre, zonaClave: 'm:' + mesa.id, equipo: 'Motor ' + n, orden: n });
      } else {
        const zk = zonaClave(a);
        r = fila(zk + '|' + Util.norm(a.motor), { zona: Store.zonaNombre(a), zonaClave: zk, equipo: a.motor || '(sin indicar)', orden: 1e9 });
      }
      r.averias++;
      r.parada += a.paradaMin || 0;
      if (a.fecha > r.ultima) r.ultima = a.fecha;
      r.tipos[a.tipo] = (r.tipos[a.tipo] || 0) + 1;
    }
    for (const mesa of Store.mesas()) {
      for (let n = 1; n <= mesa.motores; n++) {
        const m = Store.motor(mesa.id, n);
        const fechas = m.historial.map((h) => h.fechaInicio);
        if (m.estado !== 'servicio') fechas.push(m.fechaInicio);
        const cuenta = fechas.filter((f) => !desde || !f || f >= desde).length;
        if (cuenta) fila(mesa.id + '#' + n, { mesa, n, zona: mesa.nombre, zonaClave: 'm:' + mesa.id, equipo: 'Motor ' + n, orden: n }).incidencias += cuenta;
      }
    }
    return [...mapa.values()];
  }

  function renderStats(cont) {
    const { el } = UI;
    const zonas = opcionesZona();
    if (filtroStats.zona && !zonas.some((z) => z.valor === filtroStats.zona)) filtroStats.zona = '';
    const periodos = [
      { valor: '', texto: 'Todo el historial' },
      { valor: '30', texto: 'Últimos 30 días' },
      { valor: '90', texto: 'Últimos 90 días' },
      { valor: '365', texto: 'Último año' },
    ];
    const desde = filtroStats.periodo ? Util.sumarDiasISO(-Number(filtroStats.periodo)) : '';

    let filas = filasStats(desde);
    if (filtroStats.zona) filas = filas.filter((r) => r.zonaClave === filtroStats.zona);
    filas.sort((a, b) => b.averias - a.averias || b.incidencias - a.incidencias || b.parada - a.parada ||
      a.zona.localeCompare(b.zona, 'es') || a.orden - b.orden);

    const totalAv = filas.reduce((s, r) => s + r.averias, 0);
    const totalParada = filas.reduce((s, r) => s + r.parada, 0);
    const porTipo = {};
    for (const r of filas) for (const [t, c] of Object.entries(r.tipos)) porTipo[t] = (porTipo[t] || 0) + c;
    const maxAv = Math.max(1, ...filas.map((r) => r.averias));

    const sel = (clave, aria, opciones) => el('select', {
      'aria-label': aria,
      onchange: (e) => { filtroStats[clave] = e.target.value; App.refrescar(); },
    }, opciones.map((o) => el('option', { value: o.valor, text: o.texto, selected: filtroStats[clave] === o.valor })));

    const tipoFrecuente = (r) => {
      const e = Object.entries(r.tipos).sort((a, b) => b[1] - a[1]);
      return e.length ? `${e[0][0]} (${e[0][1]})` : '—';
    };
    const tip = (r) => {
      const lineas = [`${r.zona} · ${r.equipo}`, `Averías: ${r.averias} · Incidencias: ${r.incidencias}`];
      if (r.parada) lineas.push(`Parada acumulada: ${Util.fmtMin(r.parada)}`);
      for (const [t, c] of Object.entries(r.tipos).sort((a, b) => b[1] - a[1])) lineas.push(`  ${t}: ${c}`);
      if (r.ultima) lineas.push(`Última avería: ${Util.fmt(r.ultima)}`);
      return lineas.join('\n');
    };

    UI.llenar(cont,
      el('div', { class: 'vista-cab' },
        el('h1', { text: 'Estadísticas de averías por motor' }),
        el('div', { class: 'filtros' },
          sel('zona', 'Filtrar por zona', [{ valor: '', texto: 'Todas las zonas' }].concat(zonas)),
          sel('periodo', 'Periodo', periodos))),
      el('div', { class: 'kpis' },
        el('div', { class: 'kpi' }, el('span', { class: 'kpi-valor', text: String(totalAv) }), el('span', { class: 'kpi-txt', text: 'averías' })),
        el('div', { class: 'kpi' }, el('span', { class: 'kpi-valor', text: Util.fmtMin(totalParada) }), el('span', { class: 'kpi-txt', text: 'de parada' })),
        el('div', { class: 'kpi' }, el('span', { class: 'kpi-valor', text: String(filas.length) }), el('span', { class: 'kpi-txt', text: 'motores/equipos afectados' }))),
      Object.keys(porTipo).length
        ? el('div', { class: 'chips por-tipo' }, Object.entries(porTipo).sort((a, b) => b[1] - a[1])
          .map(([t, c]) => el('span', { class: 'chip-tipo', text: `${t}: ${c}` })))
        : null,
      el('section', { class: 'panel' },
        filas.length
          ? el('div', { class: 'tabla-wrap' }, el('table', { class: 'tabla' },
            el('thead', {}, el('tr', {},
              ['Zona', 'Motor / equipo', 'Averías', 'Incidencias', 'Parada total', 'Última avería', 'Tipo más frecuente']
                .map((t) => el('th', { text: t })))),
            el('tbody', {}, filas.map((r) => el('tr', {
              class: r.mesa ? 'clic' : '',
              tabindex: r.mesa ? '0' : null,
              dataset: { tip: tip(r) },
              onclick: r.mesa ? () => Motores.abrirFicha(r.mesa.id, r.n) : null,
              onkeydown: r.mesa ? (e) => { if (e.key === 'Enter') Motores.abrirFicha(r.mesa.id, r.n); } : null,
            },
            el('td', { text: r.zona }),
            el('td', { text: r.equipo }),
            el('td', { class: 'num' },
              el('span', { class: 'barra-celda' },
                el('span', { class: 'barra-dato', style: `width:${Math.round((r.averias / maxAv) * 100)}%` }),
                el('span', { text: String(r.averias) }))),
            el('td', { class: 'num', text: String(r.incidencias) }),
            el('td', { class: 'num', text: r.parada ? Util.fmtMin(r.parada) : '—' }),
            el('td', { text: Util.fmt(r.ultima) }),
            el('td', { text: tipoFrecuente(r) }))))))
          : el('p', { class: 'vacio', text: 'No hay averías ni incidencias en el periodo elegido.' })),
      el('p', { class: 'muted pista', text: 'Pasa el ratón por una fila para ver el desglose por tipo. Pulsa un motor para abrir su ficha. Las incidencias son las del menú Motores (abiertas y del historial).' }),
    );
  }

  /* ----------------------------------------------------------------- CSV */

  function exportarCSV() {
    const celda = (v, esTexto = true) => {
      let s = v == null ? '' : String(v);
      // Evita que Excel interprete el texto como fórmula.
      if (esTexto && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const cab = ['Fecha', 'Zona', 'Motor/equipo', 'Tipo', 'Síntoma', 'Causa', 'Solución aplicada', 'Parada (min)', 'Etiquetas', 'Enlaces'];
    const filas = ordenar(Store.averias()).map((a) => [
      celda(Util.fmt(a.fecha), false),
      celda(Store.zonaNombre(a)),
      celda(a.motor),
      celda(a.tipo),
      celda(a.sintoma),
      celda(a.causa),
      celda(a.solucion),
      a.paradaMin == null ? '' : String(a.paradaMin).replace('.', ','),
      celda(a.etiquetas.join(', ')),
      celda(a.enlaces.join(' | ')),
    ].join(';'));
    const csv = '﻿' + [cab.map((c) => celda(c)).join(';')].concat(filas).join('\r\n') + '\r\n';
    UI.descargar(`averias-${Util.hoyISO()}.csv`, csv, 'text/csv;charset=utf-8');
    return csv;
  }

  function iniciar() {
    $('formAveria').addEventListener('submit', guardarFormulario);
    $('avZona').addEventListener('change', actualizarZona);
    $('avZonaOtra').addEventListener('input', pintarSimilares);
    $('avSintoma').addEventListener('input', pintarSimilares);
    $('avEtiquetas').addEventListener('input', pintarEtiquetasSugeridas);
    $('dlgAveria').addEventListener('close', () => { editandoId = null; });
  }

  return { iniciar, render, renderStats, abrirFormulario, exportarCSV, similares };
})();
