/*
 * Menú 1 – Motores: vista general, vista por mesa y ficha de motor.
 * Usa UI (definido en app.js) solo dentro de funciones, en tiempo de ejecución.
 */
window.Motores = (function () {
  'use strict';

  const C = window.APP_CONFIG;
  const etiqueta = (estado) => C.estados[estado] ? C.estados[estado].label : estado;
  const filtro = { mesa: '', estado: '' };
  let ficha = null; // { mesaId, n } mientras la ficha está abierta

  /* ------------------------------------------------------------ ayudas */

  function contar(mesa) {
    const c = { servicio: 0, incidencia: 0, fuera: 0 };
    for (let n = 1; n <= mesa.motores; n++) c[Store.motor(mesa.id, n).estado]++;
    return c;
  }

  function tipMotor(mesa, n) {
    const m = Store.motor(mesa.id, n);
    const st = Store.statsMotor(mesa.id, n);
    const lineas = [`${mesa.nombre} · Motor ${n}`, etiqueta(m.estado)];
    if (m.estado !== 'servicio' && m.descripcion) lineas.push(m.descripcion);
    lineas.push(`Averías: ${st.averias} · Incidencias: ${st.incidencias}`);
    if (st.paradaMin) lineas.push(`Parada acumulada: ${Util.fmtMin(st.paradaMin)}`);
    if (st.ultima) lineas.push(`Última avería: ${Util.fmt(st.ultima)}`);
    return lineas.join('\n');
  }

  function badge(estado, texto) {
    return UI.el('span', { class: 'badge st-' + estado, text: texto || etiqueta(estado) });
  }

  function leyenda() {
    const { el } = UI;
    return el('div', { class: 'leyenda', 'aria-label': 'Leyenda de colores' },
      ['servicio', 'incidencia', 'fuera'].map((e) =>
        el('span', { class: 'leyenda-item' }, el('span', { class: 'sq st-' + e }), etiqueta(e))));
  }

  /* ------------------------------------------------------ vista general */

  function renderGeneral(cont) {
    const { el } = UI;
    UI.llenar(cont,
      el('div', { class: 'vista-cab' }, el('h1', { text: 'Estado de los motores' }), leyenda()),
      el('div', { class: 'mesa-cards' }, Store.mesas().map(tarjetaMesa)),
      seccionNoServicio(),
    );
  }

  function tarjetaMesa(mesa) {
    const { el } = UI;
    const c = contar(mesa);
    const tira = el('div', { class: 'tira' });
    for (let n = 1; n <= mesa.motores; n++) {
      tira.append(el('span', {
        class: 'sq st-' + Store.motor(mesa.id, n).estado,
        dataset: { tip: tipMotor(mesa, n) },
      }));
    }
    return el('button', {
      type: 'button',
      class: 'mesa-card',
      'aria-label': `${mesa.nombre}: ${mesa.motores} motores, ${c.fuera} fuera de servicio, ${c.incidencia} con incidencia`,
      onclick: () => { location.hash = '#/mesa/' + encodeURIComponent(mesa.id); },
    },
    el('div', { class: 'mesa-card-cab' },
      el('h2', { text: mesa.nombre }),
      el('span', { class: 'muted', text: `${mesa.motores} motores` })),
    el('div', { class: 'cuentas' },
      el('span', { class: 'cuenta st-fuera' + (c.fuera ? '' : ' cero') },
        el('strong', { text: String(c.fuera) }), ' fuera de servicio'),
      el('span', { class: 'cuenta st-incidencia' + (c.incidencia ? '' : ' cero') },
        el('strong', { text: String(c.incidencia) }), ' con incidencia')),
    tira);
  }

  function seccionNoServicio() {
    const { el } = UI;
    if (filtro.mesa && !Store.mesa(filtro.mesa)) filtro.mesa = '';
    const destino = el('div', { class: 'tabla-wrap' });

    const selMesa = el('select', {
      'aria-label': 'Filtrar por mesa',
      onchange: (e) => { filtro.mesa = e.target.value; pintar(); },
    },
    el('option', { value: '', text: 'Todas las mesas' }),
    Store.mesas().map((m) => el('option', { value: m.id, text: m.nombre, selected: filtro.mesa === m.id })));

    const selEstado = el('select', {
      'aria-label': 'Filtrar por estado',
      onchange: (e) => { filtro.estado = e.target.value; pintar(); },
    },
    el('option', { value: '', text: 'Todos los estados' }),
    el('option', { value: 'fuera', text: etiqueta('fuera'), selected: filtro.estado === 'fuera' }),
    el('option', { value: 'incidencia', text: etiqueta('incidencia'), selected: filtro.estado === 'incidencia' }));

    function pintar() {
      const filas = [];
      for (const mesa of Store.mesas()) {
        if (filtro.mesa && mesa.id !== filtro.mesa) continue;
        for (let n = 1; n <= mesa.motores; n++) {
          const m = Store.motor(mesa.id, n);
          if (m.estado === 'servicio') continue;
          if (filtro.estado && m.estado !== filtro.estado) continue;
          filas.push({ mesa, n, m });
        }
      }
      // Primero fuera de servicio, luego por antigüedad.
      filas.sort((a, b) =>
        (a.m.estado === 'fuera' ? 0 : 1) - (b.m.estado === 'fuera' ? 0 : 1) ||
        (a.m.fechaInicio || '9').localeCompare(b.m.fechaInicio || '9'));

      if (!filas.length) {
        UI.llenar(destino, el('p', {
          class: 'vacio',
          text: filtro.mesa || filtro.estado ? 'Ningún motor coincide con el filtro.' : 'Todos los motores están en servicio.',
        }));
        return;
      }
      UI.llenar(destino, el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {},
          ['Mesa', 'Motor', 'Estado', 'Problema', 'Desde', 'Días'].map((t) => el('th', { text: t })))),
        el('tbody', {}, filas.map(({ mesa, n, m }) => {
          const dias = Util.dias(m.fechaInicio);
          return el('tr', {
            class: 'clic',
            tabindex: '0',
            dataset: { tip: tipMotor(mesa, n) },
            onclick: () => abrirFicha(mesa.id, n),
            onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirFicha(mesa.id, n); } },
          },
          el('td', { text: mesa.nombre }),
          el('td', { class: 'num', text: String(n) }),
          el('td', {}, badge(m.estado)),
          el('td', { class: 'texto', text: m.descripcion || '—' }),
          el('td', { text: Util.fmt(m.fechaInicio) }),
          el('td', { class: 'num', text: dias == null ? '—' : String(dias) }));
        }))));
    }
    pintar();

    return el('section', { class: 'panel' },
      el('div', { class: 'panel-cab' },
        el('h2', { text: 'Motores que no están en servicio' }),
        el('div', { class: 'filtros' }, selMesa, selEstado)),
      destino);
  }

  /* ---------------------------------------------------------- vista mesa */

  function renderMesa(cont, mesaId) {
    const { el } = UI;
    const mesa = Store.mesa(mesaId);
    const volver = el('a', { href: '#/motores', class: 'volver', text: '← Todas las mesas' });
    if (!mesa) {
      UI.llenar(cont, volver, el('p', { class: 'vacio', text: 'Esa mesa no existe. Puede que se haya cambiado en Ajustes.' }));
      return;
    }
    const c = contar(mesa);
    const rejilla = el('div', { class: 'motor-grid' });
    for (let n = 1; n <= mesa.motores; n++) {
      const m = Store.motor(mesa.id, n);
      const st = Store.statsMotor(mesa.id, n);
      const fallos = st.averias + st.incidencias;
      rejilla.append(el('button', {
        type: 'button',
        class: 'motor st-' + m.estado,
        dataset: { tip: tipMotor(mesa, n) },
        'aria-label': `Motor ${n}: ${etiqueta(m.estado)}`,
        onclick: () => abrirFicha(mesa.id, n),
      },
      el('span', { class: 'motor-num', text: String(n) }),
      fallos ? el('span', { class: 'motor-fallos', text: String(fallos), title: '' }) : null));
    }
    UI.llenar(cont,
      volver,
      el('div', { class: 'vista-cab' },
        el('h1', { text: mesa.nombre }),
        leyenda()),
      el('p', { class: 'resumen' },
        `${mesa.motores} motores · `,
        el('span', { class: 'txt-servicio', text: `${c.servicio} en servicio` }), ' · ',
        el('span', { class: 'txt-incidencia', text: `${c.incidencia} con incidencia` }), ' · ',
        el('span', { class: 'txt-fuera', text: `${c.fuera} fuera de servicio` })),
      el('p', { class: 'muted pista', text: 'Pulsa un motor para ver su ficha. El número pequeño indica cuántas averías e incidencias acumula.' }),
      rejilla,
    );
  }

  /* --------------------------------------------------------------- ficha */

  function abrirFicha(mesaId, n) {
    ficha = { mesaId, n };
    pintarFicha();
    const dlg = document.getElementById('dlgFicha');
    if (!dlg.open) dlg.showModal();
  }

  function cerrarFicha() { ficha = null; }

  function pintarFicha() {
    if (!ficha) return;
    const { el } = UI;
    const { mesaId, n } = ficha;
    const mesa = Store.mesa(mesaId);
    const cuerpo = document.getElementById('fichaCuerpo');
    document.getElementById('fichaTitulo').textContent = `${mesa ? mesa.nombre : mesaId} · Motor ${n}`;
    if (!mesa) {
      UI.llenar(cuerpo, el('p', { class: 'vacio', text: 'Esta mesa ya no existe.' }));
      return;
    }
    const m = Store.motor(mesaId, n);
    const st = Store.statsMotor(mesaId, n);

    const acciones = el('div', { class: 'acciones' });
    if (m.estado === 'servicio') {
      acciones.append(el('button', { type: 'button', class: 'btn', text: 'Añadir incidencia', onclick: () => abrirFormIncidencia(false) }));
    } else {
      acciones.append(
        el('button', { type: 'button', class: 'btn', text: 'Editar', onclick: () => abrirFormIncidencia(true) }),
        el('button', { type: 'button', class: 'btn ok', text: 'Marcar reparado', onclick: abrirFormReparar }),
        UI.botonBorrar('Borrar', () => {
          Store.borrarIncidencia(mesaId, n);
          UI.toast('Incidencia borrada');
        }, { title: 'Borra la incidencia actual sin pasarla al historial' }),
      );
    }
    acciones.append(el('button', {
      type: 'button',
      class: 'btn secundario',
      text: 'Registrar avería',
      onclick: () => Averias.abrirFormulario(null, { mesaId, motor: String(n) }),
    }));

    const actual = m.estado === 'servicio'
      ? el('p', { class: 'muted', text: 'Sin incidencias abiertas.' })
      : el('dl', { class: 'datos' },
        el('dt', { text: 'Descripción del problema' }), el('dd', { class: 'texto', text: m.descripcion || '—' }),
        el('dt', { text: 'Fecha de inicio' }),
        el('dd', { text: Util.fmt(m.fechaInicio) + (Util.dias(m.fechaInicio) != null ? ` (hace ${Util.dias(m.fechaInicio)} días)` : '') }),
        el('dt', { text: 'Notas' }), el('dd', { class: 'texto', text: m.notas || '—' }));

    // Historial de incidencias, más recientes primero (se mantiene el índice real para borrar).
    const hist = m.historial.map((h, i) => ({ h, i }))
      .sort((a, b) => (b.h.fechaFin || '').localeCompare(a.h.fechaFin || ''));
    const listaHist = hist.length
      ? el('ul', { class: 'lista-hist' }, hist.map(({ h, i }) => {
        const dur = Util.dias(h.fechaInicio, h.fechaFin);
        return el('li', {},
          el('div', { class: 'hist-cab' },
            badge(h.estado),
            el('span', { text: `${Util.fmt(h.fechaInicio)} → ${Util.fmt(h.fechaFin)}` }),
            dur != null ? el('span', { class: 'muted', text: `${dur} días` }) : null,
            UI.botonBorrar('Borrar', () => { Store.borrarHistorial(mesaId, n, i); UI.toast('Entrada del historial borrada'); }, { pequeno: true })),
          h.descripcion ? el('p', { class: 'texto', text: h.descripcion }) : null,
          h.notas ? el('p', { class: 'texto muted', text: 'Notas: ' + h.notas }) : null,
          h.notasReparacion ? el('p', { class: 'texto muted', text: 'Reparación: ' + h.notasReparacion }) : null);
      }))
      : el('p', { class: 'muted', text: 'Sin incidencias anteriores.' });

    const avs = Store.averiasDeMotor(mesaId, n).slice()
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
    const listaAv = avs.length
      ? el('ul', { class: 'lista-hist' }, avs.map((a) => el('li', {},
        el('div', { class: 'hist-cab' },
          el('strong', { text: Util.fmt(a.fecha) }),
          el('span', { class: 'chip-tipo', text: a.tipo }),
          a.paradaMin != null ? el('span', { class: 'muted', text: 'Parada: ' + Util.fmtMin(a.paradaMin) }) : null,
          el('button', { type: 'button', class: 'btn pequeno ghost', text: 'Editar', onclick: () => Averias.abrirFormulario(a.id) })),
        a.sintoma ? el('p', { class: 'texto', text: 'Síntoma: ' + a.sintoma }) : null,
        a.causa ? el('p', { class: 'texto muted', text: 'Causa: ' + a.causa }) : null,
        a.solucion ? el('p', { class: 'texto muted', text: 'Solución: ' + a.solucion }) : null)))
      : el('p', { class: 'muted', text: 'Sin averías registradas para este motor.' });

    UI.llenar(cuerpo,
      el('div', { class: 'ficha-estado' },
        badge(m.estado),
        el('span', {
          class: 'muted',
          text: `Averías: ${st.averias} · Incidencias: ${st.incidencias} · Parada acumulada: ${Util.fmtMin(st.paradaMin)}`,
        })),
      n > mesa.motores ? el('p', { class: 'aviso', text: 'Este motor queda fuera del número de motores configurado para la mesa.' }) : null,
      actual,
      acciones,
      el('h3', { text: 'Historial de incidencias' }),
      listaHist,
      el('h3', { text: 'Averías registradas' }),
      listaAv,
    );
  }

  /* ------------------------------------------- formularios de incidencia */

  function abrirFormIncidencia(editar) {
    const { mesaId, n } = ficha;
    const m = Store.motor(mesaId, n);
    const $ = (id) => document.getElementById(id);
    $('incTitulo').textContent = editar ? 'Editar incidencia' : 'Añadir incidencia';
    $('incMotor').textContent = `${Store.mesa(mesaId).nombre} · Motor ${n}`;
    $('incEstado').value = editar ? m.estado : 'incidencia';
    $('incDescripcion').value = editar ? m.descripcion : '';
    $('incFecha').value = editar && m.fechaInicio ? m.fechaInicio : Util.hoyISO();
    $('incNotas').value = editar ? m.notas : '';
    UI.error('incError', '');
    $('dlgIncidencia').showModal();
    $('incDescripcion').focus();
  }

  function guardarFormIncidencia(e) {
    e.preventDefault();
    const $ = (id) => document.getElementById(id);
    const datos = {
      estado: $('incEstado').value,
      descripcion: $('incDescripcion').value.trim(),
      fechaInicio: $('incFecha').value,
      notas: $('incNotas').value.trim(),
    };
    if (!datos.descripcion) return UI.error('incError', 'Escribe una descripción del problema.', 'incDescripcion');
    if (!Util.esFechaISO(datos.fechaInicio)) return UI.error('incError', 'Indica una fecha de inicio válida.', 'incFecha');
    if (datos.fechaInicio > Util.hoyISO()) return UI.error('incError', 'La fecha de inicio no puede ser posterior a hoy.', 'incFecha');
    $('dlgIncidencia').close();
    Store.guardarIncidencia(ficha.mesaId, ficha.n, datos);
    UI.toast('Incidencia guardada');
  }

  function abrirFormReparar() {
    const { mesaId, n } = ficha;
    const $ = (id) => document.getElementById(id);
    const m = Store.motor(mesaId, n);
    $('repMotor').textContent = `${Store.mesa(mesaId).nombre} · Motor ${n} — ${m.descripcion}`;
    $('repFecha').value = Util.hoyISO();
    $('repNotas').value = '';
    UI.error('repError', '');
    $('dlgReparar').showModal();
    $('repFecha').focus();
  }

  function guardarFormReparar(e) {
    e.preventDefault();
    const $ = (id) => document.getElementById(id);
    const m = Store.motor(ficha.mesaId, ficha.n);
    const fechaFin = $('repFecha').value;
    if (!Util.esFechaISO(fechaFin)) return UI.error('repError', 'Indica una fecha de reparación válida.', 'repFecha');
    if (m.fechaInicio && fechaFin < m.fechaInicio) {
      return UI.error('repError', `La fecha de reparación no puede ser anterior al inicio (${Util.fmt(m.fechaInicio)}).`, 'repFecha');
    }
    $('dlgReparar').close();
    Store.reparar(ficha.mesaId, ficha.n, { fechaFin, notasReparacion: $('repNotas').value.trim() });
    UI.toast('Motor marcado como reparado');
  }

  function iniciar() {
    document.getElementById('formIncidencia').addEventListener('submit', guardarFormIncidencia);
    document.getElementById('formReparar').addEventListener('submit', guardarFormReparar);
    document.getElementById('dlgFicha').addEventListener('close', cerrarFicha);
  }

  return {
    iniciar,
    renderGeneral,
    renderMesa,
    abrirFicha,
    pintarFicha,
    tipMotor,
    get fichaAbierta() { return !!ficha; },
  };
})();
