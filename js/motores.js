/*
 * Pestaña Motores: vista general (con filtro por fechas), vista por mesa,
 * ficha de motor e incidencias (varias activas a la vez por motor).
 */
window.Motores = (function () {
  'use strict';

  const { el } = window.UI;
  // ver: 'activas' | 'resueltas' | 'todas'; dia: 'hoy', 'aaaa-mm-dd' o '' (todos los días).
  // Los dos solo se usan en la lista cuando no hay filtro de fechas arriba.
  const filtro = { mesa: '', cat: '', sub: '', clase: '', desde: '', hasta: '', ver: 'todas', dia: 'hoy' };
  const VER = [
    { valor: 'activas', texto: 'Activas' },
    { valor: 'resueltas', texto: 'Resueltas' },
    { valor: 'todas', texto: 'Todas' },
  ];
  const seleccion = new Set();
  let verCalendario = false;
  let ficha = null; // { mesaId, n, cuerpo, titulo }

  const CLASES = {
    nueva: { texto: 'Nueva', orden: 0 },
    resuelta: { texto: 'Resuelta', orden: 1 },
    modificada: { texto: 'Modificada', orden: 2 },
    anterior: { texto: 'Activa de antes', orden: 3 },
  };

  /** Día elegido en el filtro de la lista (aaaa-mm-dd) o '' si se ven todos los días. */
  const diaLista = () => (filtro.dia === 'hoy' ? Util.hoyISO() : filtro.dia);
  const textoDiaLista = () => (diaLista() === Util.hoyISO() ? `hoy (${Util.fmt(diaLista())})` : 'el ' + Util.fmt(diaLista()));
  const TITULO_VER = { activas: 'Incidencias activas', resueltas: 'Incidencias resueltas', todas: 'Incidencias' };

  /* ------------------------------------------------------------ ayudas */

  const hayRango = () => !!filtro.desde;
  const fechaEstado = () => (hayRango() ? filtro.hasta : '');

  /** Fechas (aaaa-mm-dd) con cambios de cada incidencia (altas, cierres, ediciones). */
  function cambiosPorIncidencia() {
    const mapa = new Map();
    for (const a of Store.actividad()) {
      if (a.ambito !== 'incidencia' || !a.ref) continue;
      if (!mapa.has(a.ref)) mapa.set(a.ref, new Set());
      mapa.get(a.ref).add(Util.isoDeTs(a.ts));
    }
    return mapa;
  }

  function diasConCambios() {
    const s = new Set();
    for (const x of Store.incidencias()) {
      if (x.fechaInicio) s.add(x.fechaInicio);
      if (x.fechaFin) s.add(x.fechaFin);
    }
    for (const a of Store.actividad()) if (a.ambito === 'incidencia') s.add(Util.isoDeTs(a.ts));
    return s;
  }

  /** Clases de una incidencia respecto al rango de fechas (vacío = fuera del rango). */
  function clasesEnRango(x, cambios, d = filtro.desde, h = filtro.hasta) {
    const c = [];
    if (x.fechaInicio >= d && x.fechaInicio <= h) c.push('nueva');
    if (x.fechaFin && x.fechaFin >= d && x.fechaFin <= h) c.push('resuelta');
    if (!c.length) {
      const fechas = cambios.get(x.id);
      if (fechas && [...fechas].some((f) => f >= d && f <= h)) c.push('modificada');
    }
    if (!c.length && x.fechaInicio < d && (!x.fechaFin || x.fechaFin >= d)) c.push('anterior');
    return c;
  }

  function leyenda() {
    const items = [];
    for (const c of Store.categorias()) {
      items.push(el('span', { class: 'leyenda-item' }, UI.colorear(el('span', { class: 'sq' }), c.color), c.nombre));
      for (const s of c.sub) {
        if (s.color) items.push(el('span', { class: 'leyenda-item sub' }, UI.colorear(el('span', { class: 'sq' }), s.color), s.nombre));
      }
    }
    return el('div', { class: 'leyenda', 'aria-label': 'Leyenda de colores' }, items);
  }

  function chipIncidencia(x) {
    return UI.insignia(Store.nombreIncidencia(x), Store.colorIncidencia(x));
  }

  /** Chips pequeños «Desconectado» / «Desacoplado» si el estado lo pide. */
  function chipsChecks(x) {
    if (!Store.pideChecks(x)) return null;
    return el('span', { class: 'chips-checks' },
      el('span', { class: 'chip-check' + (x.desconectado ? ' si' : ''), text: (x.desconectado ? '✓ ' : '✗ ') + 'Desconectado' }),
      el('span', { class: 'chip-check' + (x.desacoplado ? ' si' : ''), text: (x.desacoplado ? '✓ ' : '✗ ') + 'Desacoplado' }));
  }

  /** Contenido del tooltip de un motor: incidencias activas y resueltas recientes. */
  function tipMotor(mesa, n, iso) {
    const e = Store.estadoMotor(mesa.id, n, iso);
    const resueltas = e.todas.filter((x) => x.fechaFin && (!iso || x.fechaFin <= iso))
      .sort((a, b) => b.fechaFin.localeCompare(a.fechaFin));
    const linea = (x, activa) => el('li', {},
      UI.colorear(el('span', { class: 'tip-punto' }), Store.colorIncidencia(x)),
      el('span', {},
        el('strong', { text: Store.nombreIncidencia(x) }),
        x.descripcion ? ' — ' + x.descripcion : '',
        Store.textoChecks(x) ? el('span', { class: 'tip-checks', text: ' [' + Store.textoChecks(x) + ']' }) : null,
        el('span', { class: 'tip-fecha', text: activa
          ? ` (desde ${Util.fmt(x.fechaInicio)}, ${Util.plural(Util.dias(x.fechaInicio, iso), 'día', 'días')})`
          : ` (${Util.fmt(x.fechaInicio)} → ${Util.fmt(x.fechaFin)})` })));
    return el('div', { class: 'tip-motor' },
      el('div', { class: 'tip-titulo', text: `${mesa.nombre} · Motor ${n}` }),
      iso ? el('div', { class: 'tip-sub', text: 'Estado al ' + Util.fmt(iso) }) : null,
      e.activas.length
        ? [el('div', { class: 'tip-seccion activas', text: `ACTIVAS (${e.activas.length})` }),
          el('ul', {}, e.activas.map((x) => linea(x, true)))]
        : el('div', { class: 'tip-seccion ok', text: 'Sin incidencias activas · ' + Store.categoriaBase().nombre }),
      resueltas.length
        ? [el('div', { class: 'tip-seccion', text: `RESUELTAS (${resueltas.length > 3 ? 'últimas 3 de ' + resueltas.length : resueltas.length})` }),
          el('ul', { class: 'tip-resueltas' }, resueltas.slice(0, 3).map((x) => linea(x, false)))]
        : null);
  }

  function cuadroMotor(mesa, n, iso, cambiado, grande) {
    const e = Store.estadoMotor(mesa.id, n, iso);
    const b = el('button', {
      type: 'button',
      class: (grande ? 'motor' : 'sq-motor') + (cambiado ? ' cambiado' : ''),
      'aria-label': `Motor ${n}: ${e.nombre}` + (e.activas.length > 1 ? `, ${e.activas.length} incidencias activas` : ''),
      tip: () => tipMotor(mesa, n, iso),
      onclick: (ev) => { ev.stopPropagation(); abrirFicha(mesa.id, n); },
    },
    el('span', { class: 'motor-num', text: String(n) }),
    e.activas.length > 1 ? el('span', { class: 'motor-fallos', text: String(e.activas.length) }) : null);
    return UI.colorear(b, e.color);
  }

  /* ------------------------------------------------------ vista general */

  function renderGeneral(cont) {
    const iso = fechaEstado();
    const cambios = hayRango() ? cambiosPorIncidencia() : null;
    // Motores con cambios dentro del rango (para marcarlos).
    const cambiados = new Set();
    if (hayRango()) {
      for (const x of Store.incidencias()) {
        const c = clasesEnRango(x, cambios);
        if (c.length && c[0] !== 'anterior') cambiados.add(x.mesaId + '#' + x.motor);
      }
    }

    const btnFechas = el('button', {
      type: 'button',
      class: 'btn ' + (hayRango() ? '' : 'ghost'),
      'aria-expanded': verCalendario ? 'true' : 'false',
      text: '📅 ' + Calendario.texto(filtro.desde, filtro.hasta),
      onclick: () => { verCalendario = !verCalendario; App.refrescar(); },
    });

    UI.llenar(cont,
      el('div', { class: 'vista-cab' },
        el('h1', { text: 'Estado de los motores' }),
        el('div', { class: 'acciones sin-margen' }, btnFechas)),
      verCalendario ? el('section', { class: 'panel' },
        el('h2', { text: 'Filtrar por fechas' }),
        Calendario.crear({
          desde: filtro.desde, hasta: filtro.hasta, marcas: diasConCambios(),
          alCambiar: (d, h) => { filtro.desde = d; filtro.hasta = h; filtro.clase = ''; seleccion.clear(); App.refrescar(); },
        })) : null,
      hayRango() ? el('div', { class: 'banner info' },
        el('span', { text: `Estado de los motores al final del ${Util.fmt(filtro.hasta)}. ` +
          `Los motores con cambios ${filtro.desde === filtro.hasta ? 'ese día' : 'en esas fechas'} llevan un punto blanco.` }),
        el('button', { type: 'button', class: 'btn pequeno ghost', text: 'Ver el estado actual', onclick: () => { filtro.desde = filtro.hasta = ''; filtro.clase = ''; seleccion.clear(); App.refrescar(); } })) : null,
      leyenda(),
      el('div', { class: 'mesa-cards' }, Store.mesas().map((m) => tarjetaMesa(m, iso, cambiados)), tarjetaPresion(iso || Util.hoyISO())),
      seccionIncidencias(cambios || cambiosPorIncidencia()),
    );
  }

  function tarjetaMesa(mesa, iso, cambiados) {
    const cuenta = new Map();
    const tira = el('div', { class: 'tira' });
    for (const n of Store.numerosMotor(mesa)) {
      const e = Store.estadoMotor(mesa.id, n, iso);
      cuenta.set(e.categoriaId, (cuenta.get(e.categoriaId) || 0) + 1);
      tira.append(cuadroMotor(mesa, n, iso, cambiados.has(mesa.id + '#' + n), false));
    }
    const resumen = Store.categorias().slice(1).filter((c) => cuenta.get(c.id))
      .map((c) => el('span', { class: 'cuenta' }, UI.colorear(el('strong', { class: 'cuenta-num', text: String(cuenta.get(c.id)) }), c.color), ' ' + c.nombre.toLowerCase()));
    const ir = () => { location.hash = '#/mesa/' + encodeURIComponent(mesa.id); };
    return el('div', { class: 'mesa-card' },
      el('button', { type: 'button', class: 'mesa-card-cab', onclick: ir, title: 'Abrir la mesa' },
        el('h2', { text: mesa.nombre }),
        el('span', { class: 'muted', text: `${mesa.motores} motores ›` })),
      el('div', { class: 'cuentas' }, resumen.length ? resumen : el('span', { class: 'muted', text: 'Todos ' + Store.categoriaBase().nombre.toLowerCase() })),
      tira);
  }

  /* --------------------------------------------- presión de los motores */

  const LADOS = [['superior', 'Presión motor superior'], ['inferior', 'Presión motor inferior']];
  const fmtPresion = (v) => (v === null || v === undefined ? '—' : String(v).replace('.', ',') + ' ' + (window.APP_CONFIG.unidadPresion || 'bar'));

  /** Últimas lecturas de un lado hasta el día dado (la más reciente primero). */
  function historialPresion(lado, hasta, max) {
    return Store.presiones().filter((x) => x.fecha <= hasta && x[lado] !== null).slice(0, max);
  }

  /** Lista de los últimos 5 valores con la diferencia respecto al anterior. */
  function listaPresion(lado, hasta) {
    const h = historialPresion(lado, hasta, 6);
    if (!h.length) return el('p', { class: 'muted', text: 'Todavía no hay valores apuntados.' });
    return el('ul', { class: 'tip-presion' }, h.slice(0, 5).map((x, i) => {
      const ant = h[i + 1];
      const dif = ant ? Math.round((x[lado] - ant[lado]) * 100) / 100 : null;
      return el('li', {},
        el('span', { class: 'tip-fecha-p', text: Util.fmt(x.fecha) }),
        el('strong', { text: fmtPresion(x[lado]) }),
        dif === null ? null : el('span', { class: 'dif ' + (dif > 0 ? 'sube' : dif < 0 ? 'baja' : 'igual'),
          text: dif > 0 ? `▲ +${String(dif).replace('.', ',')}` : dif < 0 ? `▼ ${String(dif).replace('.', ',')}` : '= igual' }));
    }));
  }

  function tipPresion(lado, titulo, hasta) {
    return el('div', { class: 'tip-motor' },
      el('div', { class: 'tip-titulo', text: titulo }),
      el('div', { class: 'tip-sub', text: 'Últimos 5 valores apuntados' }),
      listaPresion(lado, hasta));
  }

  function tarjetaPresion(dia) {
    const hoy = Util.hoyISO();
    const x = Store.presionDia(dia);
    const filas = LADOS.map(([lado, titulo]) => {
      const v = x ? x[lado] : null;
      const ultimo = v === null ? historialPresion(lado, dia, 1)[0] : null;
      return el('div', { class: 'presion-fila' },
        el('span', { class: 'presion-nombre', text: titulo }),
        el('button', {
          type: 'button', class: 'presion-valor' + (v === null ? ' vacio' : ''), id: 'presion-' + lado,
          tip: () => tipPresion(lado, titulo, dia),
          'aria-label': `${titulo}: ${fmtPresion(v)}. Pulsa para apuntar o ver los últimos días`,
          onclick: () => Auth.con(() => formPresion(dia > hoy ? hoy : dia)),
        }, v === null ? 'Sin apuntar' : fmtPresion(v)),
        ultimo ? el('span', { class: 'muted pequeno', text: `último: ${fmtPresion(ultimo[lado])} (${Util.fmt(ultimo.fecha)})` }) : null);
    });
    return el('div', { class: 'mesa-card presion-card' },
      el('div', { class: 'mesa-card-cab' },
        el('h2', { text: 'Presión de los motores' }),
        el('span', { class: 'muted', text: dia === hoy ? 'Hoy' : Util.fmt(dia) })),
      filas,
      el('button', {
        type: 'button', class: 'btn pequeno' + (x ? ' ghost' : ''), id: 'btnPresion',
        text: x ? '✎ Corregir' : '+ Apuntar presión ' + (dia === hoy ? 'de hoy' : 'del ' + Util.fmt(dia)),
        onclick: () => Auth.con(() => formPresion(dia > hoy ? hoy : dia)),
      }));
  }

  function formPresion(dia) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const fecha = el('input', { type: 'date', id: 'presFecha', value: dia, max: Util.hoyISO() });
    const campos = {};
    const historial = el('div', { class: 'presion-historial' });
    for (const [lado] of LADOS) campos[lado] = el('input', { type: 'text', inputmode: 'decimal', id: 'pres-' + lado, autocomplete: 'off', placeholder: 'Ej.: 120' });
    function rellenar() {
      const x = Store.presionDia(fecha.value);
      for (const [lado] of LADOS) campos[lado].value = x && x[lado] !== null ? String(x[lado]).replace('.', ',') : '';
      UI.llenar(historial, LADOS.map(([lado, titulo]) => el('div', {},
        el('h3', { text: titulo }), listaPresion(lado, Util.esFechaISO(fecha.value) ? fecha.value : Util.hoyISO()))));
    }
    fecha.addEventListener('change', rellenar);
    const d = UI.dialogo({
      titulo: 'Presión de los motores',
      form: true,
      cuerpo: [
        el('label', {}, 'Día', fecha),
        el('div', { class: 'rejilla-form' }, LADOS.map(([lado, titulo]) => el('label', {}, `${titulo} (${(window.APP_CONFIG.unidadPresion || 'bar')})`, campos[lado]))),
        el('p', { class: 'muted pequeno', text: 'Si ya había valores ese día, se corrigen. Deja los dos vacíos para borrar la lectura del día.' }),
        err,
        historial,
      ],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: 'Guardar' })],
      alEnviar: () => {
        if (!Util.esFechaISO(fecha.value)) return UI.error(err, 'Indica un día válido.', fecha);
        if (fecha.value > Util.hoyISO()) return UI.error(err, 'El día no puede ser posterior a hoy.', fecha);
        for (const [lado, titulo] of LADOS) {
          const t = campos[lado].value.trim();
          if (t && Store.valorPresion(t) === null) return UI.error(err, `${titulo}: escribe un número (por ejemplo 120 o 120,5).`, campos[lado]);
        }
        d.close();
        const r = Store.guardarPresion(fecha.value, campos.superior.value, campos.inferior.value);
        UI.toast(r ? 'Presión guardada' : 'Lectura borrada');
      },
    });
    rellenar();
    campos.superior.focus();
  }

  function seccionIncidencias(cambios) {
    if (filtro.mesa && !Store.mesa(filtro.mesa)) filtro.mesa = '';
    if (filtro.cat && !Store.categoria(filtro.cat)) { filtro.cat = ''; filtro.sub = ''; }
    const cat = Store.categoria(filtro.cat);
    if (filtro.sub && !(cat && cat.sub.some((s) => s.id === filtro.sub))) filtro.sub = '';

    const destino = el('div', { class: 'tabla-wrap' });
    const barraSel = el('div', { class: 'acciones sin-margen' });

    const sel = (clave, aria, primera, opciones, alCambiar) => el('select', {
      'aria-label': aria,
      onchange: (e) => { filtro[clave] = e.target.value; if (alCambiar) alCambiar(); else pintar(); },
    },
    el('option', { value: '', text: primera }),
    opciones.map((o) => el('option', { value: o.valor, text: o.texto, selected: filtro[clave] === o.valor })));

    const filtroDia = hayRango() ? null : el('div', { class: 'filtro-dia' },
      el('label', { class: 'en-linea' }, 'Día ',
        el('input', {
          type: 'date', id: 'filtroDiaLista', value: diaLista(), max: Util.hoyISO(), 'aria-label': 'Día de los cambios',
          onchange: (e) => { const v = e.target.value; filtro.dia = !Util.esFechaISO(v) ? '' : v === Util.hoyISO() ? 'hoy' : v; seleccion.clear(); App.refrescar(); },
        })),
      el('button', { type: 'button', class: 'btn ghost pequeno' + (filtro.dia === 'hoy' ? ' activo' : ''), text: 'Hoy', onclick: () => { filtro.dia = 'hoy'; seleccion.clear(); App.refrescar(); } }),
      el('button', { type: 'button', class: 'btn ghost pequeno' + (!filtro.dia ? ' activo' : ''), text: 'Todos los días', title: 'Quita el filtro de día', onclick: () => { filtro.dia = ''; seleccion.clear(); App.refrescar(); } }));

    const filtros = el('div', { class: 'filtros' },
      filtroDia,
      hayRango() ? null : el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Mostrar' }, VER.map((v) => el('button', {
        type: 'button', class: 'segmento' + (filtro.ver === v.valor ? ' activo' : ''), 'aria-pressed': filtro.ver === v.valor ? 'true' : 'false',
        text: v.texto, onclick: () => { filtro.ver = v.valor; seleccion.clear(); App.refrescar(); },
      }))),
      sel('mesa', 'Filtrar por mesa', 'Todas las mesas', Store.mesas().map((m) => ({ valor: m.id, texto: m.nombre }))),
      sel('cat', 'Filtrar por estado', 'Todos los estados',
        Store.categorias().slice(1).map((c) => ({ valor: c.id, texto: c.nombre })), () => { filtro.sub = ''; App.refrescar(); }),
      cat && cat.sub.length ? sel('sub', 'Filtrar por subcategoría', 'Todas las subcategorías', cat.sub.map((s) => ({ valor: s.id, texto: s.nombre }))) : null,
      hayRango() ? sel('clase', 'Filtrar por tipo de cambio', 'Todos los cambios',
        Object.entries(CLASES).map(([k, v]) => ({ valor: k, texto: v.texto }))) : null);

    const pasaFiltro = (x) => (!filtro.mesa || x.mesaId === filtro.mesa) &&
      (!filtro.cat || x.categoriaId === filtro.cat) && (!filtro.sub || x.subId === filtro.sub);
    const ordenar = (a, b) => (a.clases.length ? CLASES[a.clases[0]].orden : 0) - (b.clases.length ? CLASES[b.clases[0]].orden : 0) ||
      Store.ordenGravedad(a.x, b.x);

    let filas = [];
    function calcular() {
      filas = [];
      for (const x of Store.incidencias()) {
        if (!Store.mesa(x.mesaId)) continue;
        let clases = [];
        if (hayRango()) {
          clases = clasesEnRango(x, cambios);
          if (!clases.length) continue;
          if (filtro.clase && !clases.includes(filtro.clase)) continue;
        } else {
          const dia = diaLista();
          if (dia) {
            // Solo las que cambiaron ese día; «activas»/«resueltas» según cómo acabaron ese día.
            clases = clasesEnRango(x, cambios, dia, dia).filter((c) => c !== 'anterior');
            if (!clases.length) continue;
            if (filtro.ver === 'activas' && !Store.activaEn(x, dia)) continue;
            if (filtro.ver === 'resueltas' && Store.activaEn(x, dia)) continue;
          } else if (filtro.ver === 'activas' && !Store.activa(x)) continue;
          else if (filtro.ver === 'resueltas' && Store.activa(x)) continue;
        }
        if (!pasaFiltro(x)) continue;
        filas.push({ x, clases });
      }
      // Sin fechas: primero las activas (por gravedad) y luego las resueltas, de la más reciente a la más antigua.
      filas.sort((a, b) => (hayRango() ? 0 : (a.x.fechaFin ? 1 : 0) - (b.x.fechaFin ? 1 : 0) || (b.x.fechaFin || '').localeCompare(a.x.fechaFin || '')) || ordenar(a, b));
      for (const id of [...seleccion]) if (!filas.some((f) => f.x.id === id)) seleccion.delete(id);
    }

    function pintar() {
      calcular();
      const ids = filas.map((f) => f.x.id);
      const n = seleccion.size;
      // Por defecto se envía solo lo del día (o del rango): las «activas de antes» solo
      // van si se seleccionan o con «Enviar todas».
      // Con fechas arriba, por defecto se envía solo lo del día o rango (sin las «activas de antes»).
      const hoy = hayRango() ? filas.filter((f) => f.clases.some((c) => c !== 'anterior')) : [];
      const textoDia = filtro.desde === filtro.hasta ? 'del día' : 'del rango';
      UI.llenar(barraSel,
        n ? el('button', {
          type: 'button', class: 'btn secundario',
          text: `✉ Enviar seleccionadas (${n})`,
          onclick: () => enviar(filas.filter((f) => seleccion.has(f.x.id))),
        }) : !hayRango() ? el('button', {
          type: 'button', class: 'btn secundario', disabled: !filas.length,
          title: 'Envía lo que se ve en la tabla (o marca las casillas para elegir)',
          text: `✉ Enviar por correo (${filas.length})`,
          onclick: () => enviar(filas),
        }) : el('button', {
          type: 'button', class: 'btn secundario', disabled: !hoy.length,
          title: hoy.length ? 'Incidencias nuevas, resueltas o modificadas ' + textoDia : 'No hay cambios ' + textoDia,
          text: `✉ Enviar las ${textoDia} (${hoy.length})`,
          onclick: () => enviar(hoy),
        }),
        n || !hayRango() ? null : el('button', {
          type: 'button', class: 'btn ghost', disabled: !filas.length,
          title: hayRango() ? 'Todas las de la tabla, también las activas de antes' : 'Todas las de la tabla',
          text: `Enviar todas (${filas.length})`,
          onclick: () => enviar(filas),
        }));
      if (!filas.length) {
        UI.llenar(destino, el('p', {
          class: 'vacio',
          text: hayRango() ? 'No hay incidencias con cambios en esas fechas que coincidan con el filtro.'
            : diaLista() ? `No hay incidencias ${filtro.ver === 'todas' ? '' : filtro.ver + ' '}con cambios ${textoDiaLista()}${filtro.mesa || filtro.cat ? ' que coincidan con el filtro' : ''}. Pulsa «Todos los días» para ver las demás.`
            : filtro.ver === 'resueltas' ? (filtro.mesa || filtro.cat ? 'Ninguna incidencia resuelta coincide con el filtro.' : 'Todavía no hay incidencias resueltas.')
              : filtro.mesa || filtro.cat ? 'Ninguna incidencia coincide con el filtro.'
                : filtro.ver === 'todas' ? 'Todavía no hay incidencias.'
                  : 'No hay incidencias activas: todos los motores están ' + Store.categoriaBase().nombre.toLowerCase() + '.',
        }));
        return;
      }
      const conCambio = hayRango() || !!diaLista();
      UI.llenar(destino, el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {},
          el('th', { class: 'col-check' }, UI.casillaTodos(ids, seleccion, pintar)),
          ['Mesa', 'Motor', 'Estado', 'Descripción', 'Desde', conCambio ? 'Cambio' : filtro.ver === 'activas' ? 'Días' : 'Días / resuelta', 'Por'].map((t) => el('th', { text: t })))),
        el('tbody', {}, filas.map(({ x, clases }) => {
          const mesa = Store.mesa(x.mesaId);
          return el('tr', {
            class: 'clic' + (seleccion.has(x.id) ? ' seleccionada' : '') + (!conCambio && x.fechaFin ? ' fila-resuelta' : ''),
            tabindex: '0',
            tip: () => tipMotor(mesa, x.motor, fechaEstado()),
            onclick: () => abrirFicha(x.mesaId, x.motor),
            onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); abrirFicha(x.mesaId, x.motor); } },
          },
          el('td', { class: 'col-check' }, UI.casilla(x.id, seleccion, pintar)),
          el('td', { text: mesa.nombre }),
          el('td', { class: 'num', text: String(x.motor) }),
          el('td', {}, chipIncidencia(x), chipsChecks(x)),
          el('td', { class: 'texto', text: x.descripcion || '—' }),
          el('td', { text: Util.fmt(x.fechaInicio) }),
          conCambio
            ? el('td', {}, clases.map((c) => el('span', { class: 'chip-clase ' + c, text: CLASES[c].texto + (c === 'resuelta' ? ' ' + Util.fmt(x.fechaFin) : '') })))
            : x.fechaFin
              ? el('td', {}, el('span', { class: 'chip-clase resuelta', text: 'Resuelta ' + Util.fmt(x.fechaFin) }),
                el('span', { class: 'muted pequeno bloque', text: Util.plural(Util.dias(x.fechaInicio, x.fechaFin), 'día', 'días') }))
              : el('td', { class: 'num', text: String(Util.dias(x.fechaInicio)) }),
          el('td', { class: 'muted', text: x.cerradoPor || x.modificadoPor || x.creadoPor || '—' }));
        }))));
    }

    function enviar(lista) {
      const rango = hayRango();
      Correo.abrir({
        asunto: rango ? `Motores: cambios ${Calendario.texto(filtro.desde, filtro.hasta).replace(/^Del/, 'del').replace(/^Hoy/, 'de hoy')}`
          : diaLista() ? `Motores: cambios ${diaLista() === Util.hoyISO() ? 'de hoy' : 'del'} ${Util.fmt(diaLista())}`
            : `Motores: ${TITULO_VER[filtro.ver].toLowerCase()} a ${Util.fmt(Util.hoyISO())}`,
        bloques: [bloqueIncidencias(rango ? 'Incidencias' : tituloLista(), lista.map((f) => ({ x: f.x, clases: f.clases })))],
      });
    }

    function tituloLista() {
      if (!diaLista()) return TITULO_VER[filtro.ver];
      const tipo = { todas: 'Incidencias', activas: 'Incidencias activas', resueltas: 'Incidencias resueltas' }[filtro.ver];
      return `${tipo} con cambios ${textoDiaLista()}`;
    }

    pintar();
    return el('section', { class: 'panel' },
      el('div', { class: 'panel-cab' },
        el('h2', { text: hayRango() ? `Incidencias con cambios · ${Calendario.texto(filtro.desde, filtro.hasta)}` : tituloLista() }),
        barraSel),
      filtros,
      destino);
  }

  /** Bloque de correo con una lista de incidencias. */
  function bloqueIncidencias(titulo, lista) {
    const conClase = lista.some((f) => f.clases && f.clases.length);
    // Ordenadas por mesa (en el orden de Ajustes → Mesas), luego por motor y gravedad.
    const posMesa = (id) => { const i = Store.mesas().findIndex((m) => m.id === id); return i < 0 ? 1e6 : i; };
    const ordenada = lista.slice().sort((a, b) => posMesa(a.x.mesaId) - posMesa(b.x.mesaId) || a.x.motor - b.x.motor || Store.ordenGravedad(a.x, b.x));
    return {
      titulo,
      columnas: ['Mesa', 'Motor', 'Estado', 'Descripción', 'Desde'].concat(conClase ? ['Cambio'] : ['Días']).concat(['Notas']),
      filas: ordenada.map(({ x, clases }) => {
        const mesa = Store.mesa(x.mesaId);
        // Debajo del estado: si está desconectado/desacoplado y la solución, para que se vean bien.
        const debajo = [];
        if (Store.pideChecks(x)) {
          debajo.push({ texto: 'Desconectado: ' + (x.desconectado ? 'SÍ' : 'no'), fuerte: x.desconectado });
          debajo.push({ texto: 'Desacoplado: ' + (x.desacoplado ? 'SÍ' : 'no'), fuerte: x.desacoplado });
        }
        if (x.notasReparacion) debajo.push({ texto: 'Solución: ' + x.notasReparacion, fuerte: true, color: '#2e7d32' });
        return [
          mesa ? mesa.nombre : x.mesaId,
          String(x.motor),
          { texto: Store.nombreIncidencia(x), color: Store.colorIncidencia(x), debajo },
          x.descripcion,
          Util.fmt(x.fechaInicio),
          conClase
            ? (clases || []).map((c) => CLASES[c].texto + (c === 'resuelta' ? ' ' + Util.fmt(x.fechaFin) : '')).join(', ')
            : (x.fechaFin ? 'Resuelta ' + Util.fmt(x.fechaFin) : String(Util.dias(x.fechaInicio))),
          x.notas,
        ];
      }),
    };
  }

  /* ---------------------------------------------------------- vista mesa */

  function renderMesa(cont, mesaId) {
    const mesa = Store.mesa(mesaId);
    const volver = el('a', { href: '#/motores', class: 'volver', text: '← Todas las mesas' });
    if (!mesa) {
      UI.llenar(cont, volver, el('p', { class: 'vacio', text: 'Esa mesa no existe. Puede que se haya cambiado en Ajustes.' }));
      return;
    }
    const iso = fechaEstado();
    const cuenta = new Map();
    const rejilla = el('div', { class: 'motor-grid' });
    const activas = [];
    for (const n of Store.numerosMotor(mesa)) {
      const e = Store.estadoMotor(mesa.id, n, iso);
      cuenta.set(e.categoriaId, (cuenta.get(e.categoriaId) || 0) + 1);
      e.activas.forEach((x) => activas.push({ x, clases: [] }));
      rejilla.append(cuadroMotor(mesa, n, iso, false, true));
    }
    UI.llenar(cont,
      volver,
      el('div', { class: 'vista-cab' },
        el('h1', { text: mesa.nombre }),
        el('button', {
          type: 'button', class: 'btn secundario', text: '✉ Enviar estado de la mesa', disabled: !activas.length,
          title: activas.length ? null : 'No hay incidencias activas en esta mesa',
          onclick: () => Correo.abrir({
            asunto: `${mesa.nombre}: estado de los motores a ${Util.fmt(iso || Util.hoyISO())}`,
            bloques: [bloqueIncidencias(`${mesa.nombre} · incidencias activas`, activas)],
          }),
        })),
      iso ? el('div', { class: 'banner info', text: `Estado al final del ${Util.fmt(iso)} (filtro de fechas activo en la vista general).` }) : null,
      el('p', { class: 'resumen' },
        `${mesa.motores} motores`,
        Store.categorias().filter((c) => cuenta.get(c.id)).map((c) => [' · ',
          el('span', { class: 'txt-estado' }, UI.colorear(el('span', { class: 'sq' }), c.color), ` ${cuenta.get(c.id)} ${c.nombre.toLowerCase()}`)])),
      leyenda(),
      el('p', { class: 'muted pista', text: 'Pasa el ratón por un motor para ver sus incidencias activas y resueltas; púlsalo para abrir su ficha. ' +
        'El número pequeño indica cuántas incidencias activas tiene a la vez.' }),
      rejilla,
    );
  }

  /* --------------------------------------------------------------- ficha */

  function abrirFicha(mesaId, n) {
    if (ficha) { ficha.dlg.close(); }
    const titulo = el('span');
    const cuerpo = el('div');
    const dlg = UI.dialogo({
      titulo: Store.nombreMotor(mesaId, n),
      ancho: 'ancho',
      cuerpo,
      alCerrar: () => { if (ficha && ficha.dlg === dlg) ficha = null; },
    });
    ficha = { mesaId, n, cuerpo, titulo, dlg };
    pintarFicha();
  }

  function pintarFicha() {
    if (!ficha) return;
    const { mesaId, n, cuerpo } = ficha;
    const mesa = Store.mesa(mesaId);
    if (!mesa) { UI.llenar(cuerpo, el('p', { class: 'vacio', text: 'Esta mesa ya no existe.' })); return; }
    const e = Store.estadoMotor(mesaId, n);
    const resueltas = e.todas.filter((x) => x.fechaFin).sort((a, b) => b.fechaFin.localeCompare(a.fechaFin) || b.cerrado - a.cerrado);

    const tarjetaActiva = (x) => el('li', { class: 'inc-activa', style: { borderLeftColor: Store.colorIncidencia(x) } },
      el('div', { class: 'hist-cab' },
        chipIncidencia(x),
        el('span', { text: `Desde ${Util.fmt(x.fechaInicio)} (${Util.plural(Util.dias(x.fechaInicio), 'día', 'días')})` })),
      x.descripcion ? el('p', { class: 'texto', text: x.descripcion }) : null,
      Store.pideChecks(x) ? el('div', { class: 'checks-motor' },
        ['desconectado', 'desacoplado'].map((k) => el('label', { class: 'check-linea' },
          el('input', {
            type: 'checkbox', checked: !!x[k],
            onchange: (ev) => {
              const marcado = ev.target.checked;
              ev.target.checked = !marcado; // se aplica solo si se identifica
              Auth.con(() => { Store.marcarChecks(x.id, { [k]: marcado }); UI.toast((k === 'desconectado' ? 'Desconectado' : 'Desacoplado') + (marcado ? ': sí' : ': no')); });
            },
          }),
          k === 'desconectado' ? ' Desconectado' : ' Desacoplado'))) : null,
      x.notas ? el('p', { class: 'texto muted', text: 'Notas: ' + x.notas }) : null,
      UI.firma(x),
      el('div', { class: 'acciones' },
        el('button', { type: 'button', class: 'btn pequeno', text: 'Editar', onclick: () => Auth.con(() => formIncidencia(x.mesaId, x.motor, x)) }),
        el('button', { type: 'button', class: 'btn pequeno ok', text: 'Marcar resuelta', onclick: () => Auth.con(() => formResolver(x)) }),
        botonProtegido('Borrar', 'Borra la incidencia por completo (no pasa a resueltas)', () => {
          Store.borrarIncidencia(x.id);
          UI.toast('Incidencia borrada');
        })));

    const tarjetaResuelta = (x) => el('li', {},
      el('div', { class: 'hist-cab' },
        chipIncidencia(x),
        el('span', { text: `${Util.fmt(x.fechaInicio)} → ${Util.fmt(x.fechaFin)}` }),
        el('span', { class: 'muted', text: Util.plural(Util.dias(x.fechaInicio, x.fechaFin), 'día', 'días') })),
      x.descripcion ? el('p', { class: 'texto', text: x.descripcion }) : null,
      Store.textoChecks(x) ? el('p', { class: 'muted', text: Store.textoChecks(x) }) : null,
      x.notas ? el('p', { class: 'texto muted', text: 'Notas: ' + x.notas }) : null,
      x.notasReparacion ? el('p', { class: 'texto muted', text: 'Reparación: ' + x.notasReparacion }) : null,
      UI.firma(x, x.cerrado ? `resuelta${x.cerradoPor ? ' por ' + x.cerradoPor : ''} el ${Util.fmtTsHora(x.cerrado)}` : null),
      el('div', { class: 'acciones' },
        el('button', { type: 'button', class: 'btn pequeno ghost', text: 'Reabrir', onclick: () => Auth.con(() => { Store.reabrirIncidencia(x.id); UI.toast('Incidencia reabierta'); }) }),
        botonProtegido('Borrar', null, () => { Store.borrarIncidencia(x.id); UI.toast('Incidencia borrada'); })));

    UI.llenar(cuerpo,
      el('div', { class: 'ficha-estado' },
        UI.insignia(e.nombre, e.color),
        el('span', { class: 'muted', text: `${Util.plural(e.activas.length, 'incidencia activa', 'incidencias activas')} · ${Util.plural(resueltas.length, 'resuelta', 'resueltas')}` })),
      !Store.motorEnMesa(mesa, n) ? el('p', { class: 'aviso', text: 'Este motor queda fuera del número de motores configurado para la mesa.' }) : null,
      el('div', { class: 'acciones' },
        el('button', { type: 'button', class: 'btn', text: '+ Añadir incidencia', onclick: () => Auth.con(() => formIncidencia(mesaId, n, null)) }),
        e.todas.length ? el('button', {
          type: 'button', class: 'btn secundario', text: '✉ Enviar ficha',
          onclick: () => Correo.abrir({
            asunto: `${Store.nombreMotor(mesaId, n)}: ${e.nombre}`,
            bloques: [
              e.activas.length ? bloqueIncidencias('Incidencias activas', e.activas.map((x) => ({ x }))) : null,
              resueltas.length ? bloqueIncidencias('Incidencias resueltas', resueltas.map((x) => ({ x }))) : null,
            ].filter(Boolean),
          }),
        }) : null),
      el('h3', { text: 'Incidencias activas' }),
      e.activas.length ? el('ul', { class: 'lista-hist' }, e.activas.map(tarjetaActiva)) : el('p', { class: 'muted', text: 'Sin incidencias activas.' }),
      el('h3', { text: 'Incidencias resueltas' }),
      resueltas.length ? el('ul', { class: 'lista-hist' }, resueltas.map(tarjetaResuelta)) : el('p', { class: 'muted', text: 'Sin incidencias anteriores.' }),
    );
  }

  /** Botón de borrar en dos pasos que exige un administrador. */
  function botonProtegido(texto, title, accion) {
    return UI.botonBorrar(texto, () => Auth.con(accion, { admin: true, motivo: 'Solo un administrador puede borrar incidencias.' }), { pequeno: true, title });
  }

  /* ------------------------------------------- formularios de incidencia */

  function formIncidencia(mesaId, n, x) {
    const cats = Store.categorias().slice(1);
    if (!cats.length) { UI.toast('No hay estados de incidencia: añádelos en Ajustes'); return; }
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const selCat = el('select', { id: 'incCat' }, cats.map((c) => el('option', { value: c.id, text: c.nombre })));
    if (x && !Store.categoria(x.categoriaId)) selCat.append(el('option', { value: x.categoriaId, text: '(estado eliminado)' }));
    selCat.value = x ? x.categoriaId : cats[0].id;
    const selSub = el('select', { id: 'incSub' });
    const wrapSub = el('label', {}, 'Subcategoría', selSub);
    const muestra = el('span', { class: 'muestra-color' });

    function rellenarSub(valor) {
      const c = Store.categoria(selCat.value);
      const subs = c ? c.sub : [];
      UI.llenar(selSub, el('option', { value: '', text: '— Sin subcategoría —' }), subs.map((s) => el('option', { value: s.id, text: s.nombre })));
      selSub.value = subs.some((s) => s.id === valor) ? valor : '';
      wrapSub.hidden = !subs.length;
      pintarMuestra();
    }
    const chkDescon = el('input', { type: 'checkbox', id: 'incDesconectado', checked: !!(x && x.desconectado) });
    const chkDesaco = el('input', { type: 'checkbox', id: 'incDesacoplado', checked: !!(x && x.desacoplado) });
    const wrapChecks = el('fieldset', { class: 'checks-motor' },
      el('legend', { text: 'Situación del motor' }),
      el('label', { class: 'check-linea' }, chkDescon, ' Desconectado'),
      el('label', { class: 'check-linea' }, chkDesaco, ' Desacoplado'));
    function pintarMuestra() {
      const tmp = { categoriaId: selCat.value, subId: selSub.value };
      UI.llenar(muestra, UI.insignia(Store.nombreIncidencia(tmp), Store.colorIncidencia(tmp)));
      wrapChecks.hidden = !Store.pideChecks(tmp);
    }
    selCat.addEventListener('change', () => rellenarSub(''));
    selSub.addEventListener('change', pintarMuestra);

    const desc = el('textarea', { id: 'incDesc', rows: '3', value: x ? x.descripcion : '' });
    const fecha = el('input', { type: 'date', id: 'incFecha', value: x ? x.fechaInicio : Util.hoyISO() });
    const notas = el('textarea', { id: 'incNotas', rows: '2', value: x ? x.notas : '' });
    const similares = el('div', { class: 'similares', 'aria-live': 'polite', hidden: true });
    let t = null;
    desc.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => Averias.pintarSimilares(similares, desc.value, Store.nombreMotor(mesaId, n)), 200);
    });

    const d = UI.dialogo({
      titulo: x ? 'Editar incidencia' : 'Añadir incidencia',
      form: true,
      cuerpo: [
        el('p', { class: 'muted', text: Store.nombreMotor(mesaId, n) }),
        el('div', { class: 'rejilla-form' }, el('label', {}, 'Estado', selCat), wrapSub),
        el('p', { class: 'muestra' }, 'Se verá así: ', muestra),
        wrapChecks,
        el('label', {}, 'Descripción del problema', desc),
        similares,
        el('div', { class: 'acciones sin-margen' },
          el('span', { class: 'muted pequeno', text: 'Se buscan averías parecidas en el registro. ¿No aparece?' }),
          Averias.botonSharePoint(() => desc.value, 'ghost pequeno')),
        el('label', {}, 'Fecha de inicio', fecha),
        el('label', {}, 'Notas', notas),
        err,
      ],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: 'Guardar' })],
      alEnviar: () => {
        const datos = {
          id: x ? x.id : null, mesaId, motor: n, categoriaId: selCat.value, subId: selSub.value,
          descripcion: desc.value.trim(), fechaInicio: fecha.value, notas: notas.value.trim(),
          desconectado: !wrapChecks.hidden && chkDescon.checked,
          desacoplado: !wrapChecks.hidden && chkDesaco.checked,
        };
        if (!datos.descripcion) return UI.error(err, 'Escribe una descripción del problema.', desc);
        if (!Util.esFechaISO(datos.fechaInicio)) return UI.error(err, 'Indica una fecha de inicio válida.', fecha);
        if (datos.fechaInicio > Util.hoyISO()) return UI.error(err, 'La fecha de inicio no puede ser posterior a hoy.', fecha);
        if (x && x.fechaFin && datos.fechaInicio > x.fechaFin) return UI.error(err, 'La fecha de inicio no puede ser posterior a la de resolución.', fecha);
        d.close();
        Store.guardarIncidencia(datos);
        UI.toast(x ? 'Incidencia actualizada' : 'Incidencia añadida');
      },
    });
    rellenarSub(x ? x.subId : '');
    desc.focus();
  }

  function formResolver(x) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const fecha = el('input', { type: 'date', value: Util.hoyISO() });
    const notas = el('textarea', { rows: '3' });
    const d = UI.dialogo({
      titulo: 'Marcar resuelta',
      form: true,
      cuerpo: [
        el('p', { class: 'muted texto', text: `${Store.nombreMotor(x.mesaId, x.motor)} — ${Store.nombreIncidencia(x)}: ${x.descripcion}` }),
        el('label', {}, 'Fecha de resolución', fecha),
        el('label', {}, 'Qué se hizo (opcional)', notas),
        el('p', { class: 'muted', text: 'La incidencia deja de estar activa y pasa a «resueltas». El motor toma el color de la siguiente incidencia activa, si la hay.' }),
        err,
      ],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn ok', text: 'Marcar resuelta' })],
      alEnviar: () => {
        if (!Util.esFechaISO(fecha.value)) return UI.error(err, 'Indica una fecha válida.', fecha);
        if (fecha.value < x.fechaInicio) return UI.error(err, `No puede ser anterior al inicio (${Util.fmt(x.fechaInicio)}).`, fecha);
        if (fecha.value > Util.hoyISO()) return UI.error(err, 'La fecha no puede ser posterior a hoy.', fecha);
        d.close();
        Store.resolverIncidencia(x.id, { fechaFin: fecha.value, notasReparacion: notas.value.trim() });
        UI.toast('Incidencia resuelta');
      },
    });
  }

  return {
    renderGeneral,
    renderMesa,
    abrirFicha,
    pintarFicha,
    tipMotor,
    bloqueIncidencias,
    get fichaAbierta() { return !!ficha; },
    get filtro() { return filtro; },
  };
})();
