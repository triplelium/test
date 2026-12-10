/*
 * Pestaña Estadísticas: incidencias por mesa, estado y motor; averías por
 * tipo, zona y etiqueta; todo filtrable por periodo.
 */
window.Estadisticas = (function () {
  'use strict';

  const { el } = window.UI;
  const filtro = { periodo: '90', desde: '', hasta: '' };
  const PERIODOS = [
    { valor: '30', texto: 'Últimos 30 días' },
    { valor: '90', texto: 'Últimos 90 días' },
    { valor: '365', texto: 'Último año' },
    { valor: 'todo', texto: 'Todo el historial' },
    { valor: 'otro', texto: 'Fechas a medida…' },
  ];

  function rango() {
    const hoy = Util.hoyISO();
    if (filtro.periodo === 'todo') return { desde: '', hasta: hoy };
    if (filtro.periodo === 'otro') return { desde: filtro.desde, hasta: filtro.hasta || hoy };
    return { desde: Util.sumarDias(hoy, -(Number(filtro.periodo) - 1)), hasta: hoy };
  }

  const enRango = (iso, r) => !!iso && (!r.desde || iso >= r.desde) && iso <= r.hasta;

  function barra(valor, max, color) {
    return el('span', { class: 'barra-celda' },
      el('span', { class: 'barra-dato', style: { width: Math.max(2, Math.round((valor / Math.max(1, max)) * 100)) + '%', background: color || 'var(--acento)' } }),
      el('span', { class: 'barra-num', text: String(valor) }));
  }

  function tabla(columnas, filas) {
    return el('div', { class: 'tabla-wrap' }, el('table', { class: 'tabla' },
      el('thead', {}, el('tr', {}, columnas.map((c) => el('th', { text: c })))),
      el('tbody', {}, filas)));
  }

  const contar = (lista, clave) => {
    const m = new Map();
    for (const x of lista) { const k = clave(x); if (k != null) m.set(k, (m.get(k) || 0) + 1); }
    return m;
  };

  function render(cont) {
    const r = rango();
    const incs = Store.incidencias().filter((x) => Store.mesa(x.mesaId));
    const nuevas = incs.filter((x) => enRango(x.fechaInicio, r));
    const resueltas = incs.filter((x) => enRango(x.fechaFin, r));
    const activas = incs.filter(Store.activa);
    const avs = Store.averias().filter((a) => enRango(a.fecha, r));
    const pendientes = Store.almacen().filter((x) => !x.recibido);

    // Por mesa
    const porMesaNuevas = contar(nuevas, (x) => x.mesaId);
    const porMesaActivas = contar(activas, (x) => x.mesaId);
    const maxMesa = Math.max(1, ...porMesaNuevas.values());

    // Por estado y subcategoría
    const porEstado = contar(nuevas, (x) => x.categoriaId + '|' + x.subId);
    const filasEstado = [...porEstado.entries()].map(([k, n]) => {
      const [categoriaId, subId] = k.split('|');
      const muestra = { categoriaId, subId };
      return { muestra, n, grav: Store.gravedad(categoriaId) };
    }).sort((a, b) => b.n - a.n || b.grav - a.grav);
    const maxEstado = Math.max(1, ...filasEstado.map((f) => f.n));

    // Motores que más fallan
    const porMotor = new Map();
    for (const x of nuevas) {
      const k = x.mesaId + '#' + x.motor;
      if (!porMotor.has(k)) porMotor.set(k, { mesaId: x.mesaId, n: x.motor, total: 0, ultima: '', subs: new Map() });
      const f = porMotor.get(k);
      f.total++;
      if (x.fechaInicio > f.ultima) f.ultima = x.fechaInicio;
      const nombre = Store.nombreIncidencia(x);
      f.subs.set(nombre, (f.subs.get(nombre) || 0) + 1);
    }
    const ranking = [...porMotor.values()].sort((a, b) => b.total - a.total || b.ultima.localeCompare(a.ultima)).slice(0, 15);
    const maxMotor = Math.max(1, ...ranking.map((f) => f.total));

    // Averías
    const porTipo = [...contar(avs, (a) => a.tipo).entries()].sort((a, b) => b[1] - a[1]);
    const porZona = [...contar(avs, (a) => a.zona || '(sin zona)').entries()].sort((a, b) => b[1] - a[1]);
    const etiquetas = new Map();
    for (const a of avs) for (const t of a.etiquetas) {
      const k = Util.norm(t);
      if (!etiquetas.has(k)) etiquetas.set(k, { texto: t, n: 0 });
      etiquetas.get(k).n++;
    }
    const topEtq = [...etiquetas.values()].sort((a, b) => b.n - a.n).slice(0, 12);

    const kpi = (valor, texto, extra) => el('div', { class: 'kpi' }, el('span', { class: 'kpi-valor', text: String(valor) }), el('span', { class: 'kpi-txt', text: texto }), extra || null);
    const textoPeriodo = r.desde ? `${Util.fmt(r.desde)} – ${Util.fmt(r.hasta)}` : 'todo el historial';

    const selPeriodo = el('select', {
      'aria-label': 'Periodo',
      onchange: (e) => {
        filtro.periodo = e.target.value;
        if (filtro.periodo === 'otro' && !filtro.desde) { filtro.desde = Util.sumarDias(null, -29); filtro.hasta = Util.hoyISO(); }
        App.refrescar();
      },
    }, PERIODOS.map((p) => el('option', { value: p.valor, text: p.texto, selected: filtro.periodo === p.valor })));
    const fechas = filtro.periodo === 'otro' ? el('span', { class: 'rango-fechas' },
      el('input', { type: 'date', value: filtro.desde, 'aria-label': 'Desde', onchange: (e) => { filtro.desde = e.target.value; App.refrescar(); } }), '–',
      el('input', { type: 'date', value: filtro.hasta, 'aria-label': 'Hasta', onchange: (e) => { filtro.hasta = e.target.value; App.refrescar(); } })) : null;

    function enviar() {
      Correo.abrir({
        asunto: `Resumen de motores y averías (${textoPeriodo})`,
        intro: `Hola:\n\nResumen del periodo ${textoPeriodo}: ${nuevas.length} incidencias nuevas, ${resueltas.length} resueltas, ` +
          `${activas.length} activas ahora y ${avs.length} averías registradas.`,
        bloques: [
          { titulo: 'Incidencias por mesa', columnas: ['Mesa', 'Nuevas en el periodo', 'Activas ahora'],
            filas: Store.mesas().map((m) => [m.nombre, String(porMesaNuevas.get(m.id) || 0), String(porMesaActivas.get(m.id) || 0)]) },
          { titulo: 'Incidencias nuevas por estado', columnas: ['Estado', 'Nº'],
            filas: filasEstado.map((f) => [{ texto: Store.nombreIncidencia(f.muestra), color: Store.colorIncidencia(f.muestra) }, String(f.n)]) },
          { titulo: 'Motores con más incidencias', columnas: ['Motor', 'Incidencias', 'Última'],
            filas: ranking.map((f) => [Store.nombreMotor(f.mesaId, f.n), String(f.total), Util.fmt(f.ultima)]) },
          { titulo: 'Averías por tipo', columnas: ['Tipo', 'Nº'], filas: porTipo.map(([t, n]) => [t, String(n)]) },
        ].filter((b) => b.filas.length),
      });
    }

    UI.llenar(cont,
      el('div', { class: 'vista-cab' },
        el('h1', { text: 'Estadísticas' }),
        el('div', { class: 'filtros' }, selPeriodo, fechas,
          el('button', { type: 'button', class: 'btn secundario', text: '✉ Enviar resumen', onclick: enviar }))),
      el('p', { class: 'muted pista', text: 'Periodo: ' + textoPeriodo + '. «Activas ahora» no depende del periodo.' }),
      el('div', { class: 'kpis' },
        kpi(activas.length, 'incidencias activas ahora'),
        kpi(nuevas.length, 'incidencias nuevas'),
        kpi(resueltas.length, 'incidencias resueltas'),
        kpi(porMotor.size, 'motores afectados'),
        kpi(avs.length, 'averías registradas'),
        kpi(pendientes.length, 'líneas de material pendientes')),
      el('div', { class: 'stats-rejilla' },
        el('section', { class: 'panel' },
          el('h2', { text: 'Incidencias por mesa' }),
          tabla(['Mesa', 'Nuevas', 'Activas ahora'], Store.mesas().map((m) => el('tr', {
            class: 'clic', tabindex: '0', onclick: () => { location.hash = '#/mesa/' + encodeURIComponent(m.id); },
          },
          el('td', { text: m.nombre }),
          el('td', { class: 'num' }, barra(porMesaNuevas.get(m.id) || 0, maxMesa)),
          el('td', { class: 'num', text: String(porMesaActivas.get(m.id) || 0) }))))),
        el('section', { class: 'panel' },
          el('h2', { text: 'Incidencias nuevas por estado' }),
          filasEstado.length
            ? tabla(['Estado', 'Nº'], filasEstado.map((f) => el('tr', {},
              el('td', {}, UI.insignia(Store.nombreIncidencia(f.muestra), Store.colorIncidencia(f.muestra))),
              el('td', { class: 'num' }, barra(f.n, maxEstado, Store.colorIncidencia(f.muestra))))))
            : el('p', { class: 'vacio', text: 'No hay incidencias nuevas en el periodo.' }))),
      el('section', { class: 'panel' },
        el('h2', { text: 'Motores con más incidencias' }),
        ranking.length
          ? tabla(['Mesa', 'Motor', 'Incidencias', 'Activas ahora', 'Última', 'Detalle'], ranking.map((f) => {
            const mesa = Store.mesa(f.mesaId);
            return el('tr', {
              class: 'clic', tabindex: '0',
              tip: () => Motores.tipMotor(mesa, f.n),
              onclick: () => Motores.abrirFicha(f.mesaId, f.n),
              onkeydown: (e) => { if (e.key === 'Enter') Motores.abrirFicha(f.mesaId, f.n); },
            },
            el('td', { text: mesa.nombre }),
            el('td', { class: 'num', text: String(f.n) }),
            el('td', { class: 'num' }, barra(f.total, maxMotor)),
            el('td', { class: 'num', text: String(Store.estadoMotor(f.mesaId, f.n).activas.length) }),
            el('td', { text: Util.fmt(f.ultima) }),
            el('td', { class: 'muted', text: [...f.subs.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} (${n})`).join(', ') }));
          }))
          : el('p', { class: 'vacio', text: 'No hay incidencias nuevas en el periodo.' })),
      el('div', { class: 'stats-rejilla' },
        el('section', { class: 'panel' },
          el('h2', { text: 'Averías por tipo' }),
          porTipo.length
            ? tabla(['Tipo', 'Nº'], porTipo.map(([t, n]) => el('tr', {}, el('td', { text: t }), el('td', { class: 'num' }, barra(n, porTipo[0][1])))))
            : el('p', { class: 'vacio', text: 'No hay averías en el periodo.' })),
        el('section', { class: 'panel' },
          el('h2', { text: 'Averías por zona' }),
          porZona.length
            ? tabla(['Zona', 'Nº'], porZona.slice(0, 15).map(([t, n]) => el('tr', {}, el('td', { text: t }), el('td', { class: 'num' }, barra(n, porZona[0][1])))))
            : el('p', { class: 'vacio', text: 'No hay averías en el periodo.' })),
        el('section', { class: 'panel' },
          el('h2', { text: 'Etiquetas más usadas' }),
          topEtq.length
            ? el('div', { class: 'chips' }, topEtq.map((t) => el('span', { class: 'chip-tipo', text: `${t.texto}: ${t.n}` })))
            : el('p', { class: 'vacio', text: 'Sin etiquetas en el periodo.' }))),
    );
  }

  return { render };
})();
