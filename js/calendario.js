/*
 * Selector de fecha o rango de fechas con calendario mensual.
 * El primer día que se pulsa es el inicio y el segundo, el final (se ordenan
 * solos). Mientras falta el final, el filtro usa solo el día de inicio.
 *
 * Calendario.crear({ desde, hasta, marcas: Set<'aaaa-mm-dd'>, alCambiar(desde, hasta) })
 * desde/hasta vacíos = sin filtro de fechas.
 */
window.Calendario = (function () {
  'use strict';

  const { el } = window.UI;
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const pad = (n) => String(n).padStart(2, '0');
  // Día de inicio que espera su final. Se guarda fuera de crear() porque al
  // cambiar el filtro la pantalla se repinta y el calendario se vuelve a crear.
  let inicioPendiente = '';

  function texto(desde, hasta) {
    if (!desde) return 'Sin filtro de fechas';
    if (desde === hasta) return desde === Util.hoyISO() ? `Hoy (${Util.fmt(desde)})` : Util.fmt(desde);
    return `Del ${Util.fmt(desde)} al ${Util.fmt(hasta)}`;
  }

  function crear(op) {
    const st = { desde: op.desde || '', hasta: op.hasta || '', pendiente: false };
    st.pendiente = !!st.desde && st.desde === st.hasta && inicioPendiente === st.desde;
    const ref = st.hasta || Util.hoyISO();
    let anio = +ref.slice(0, 4), mes = +ref.slice(5, 7) - 1;
    const raiz = el('div', { class: 'cal' });

    function poner(desde, hasta, pendiente) {
      if (desde && hasta && hasta < desde) [desde, hasta] = [hasta, desde];
      st.desde = desde; st.hasta = hasta; st.pendiente = !!pendiente;
      inicioPendiente = st.pendiente ? desde : '';
      if (hasta) { anio = +hasta.slice(0, 4); mes = +hasta.slice(5, 7) - 1; }
      pintar();
      op.alCambiar(st.desde, st.hasta);
    }

    function rapido(textoBtn, f) {
      return el('button', { type: 'button', class: 'btn ghost pequeno', text: textoBtn, onclick: f });
    }

    function pintar() {
      const hoy = Util.hoyISO();
      const primero = new Date(anio, mes, 1);
      const hueco = (primero.getDay() + 6) % 7; // lunes = 0
      const diasMes = new Date(anio, mes + 1, 0).getDate();
      const celdas = [];
      for (let i = 0; i < hueco; i++) celdas.push(el('span', { class: 'cal-vacio' }));
      for (let d = 1; d <= diasMes; d++) {
        const iso = `${anio}-${pad(mes + 1)}-${pad(d)}`;
        const enRango = st.desde && iso >= st.desde && iso <= st.hasta;
        const clases = ['cal-dia'];
        if (enRango) clases.push('en-rango');
        if (iso === st.desde || iso === st.hasta) clases.push('extremo');
        if (iso === hoy) clases.push('hoy');
        if (iso > hoy) clases.push('futuro');
        const marcado = op.marcas && op.marcas.has(iso);
        celdas.push(el('button', {
          type: 'button',
          class: clases.join(' '),
          'aria-pressed': enRango ? 'true' : 'false',
          'aria-label': Util.fmt(iso) + (marcado ? ', con cambios' : ''),
          title: marcado ? 'Hay cambios este día' : null,
          onclick: () => {
            if (st.pendiente && st.desde) poner(st.desde, iso, false);
            else poner(iso, iso, true);
          },
        }, String(d), marcado ? el('span', { class: 'cal-marca', 'aria-hidden': 'true' }) : null));
      }
      const inDesde = el('input', {
        type: 'date', value: st.desde, 'aria-label': 'Desde',
        onchange: (e) => { if (Util.esFechaISO(e.target.value)) poner(e.target.value, st.hasta && st.hasta >= e.target.value ? st.hasta : e.target.value); },
      });
      const inHasta = el('input', {
        type: 'date', value: st.hasta, 'aria-label': 'Hasta',
        onchange: (e) => { if (Util.esFechaISO(e.target.value)) poner(st.desde && st.desde <= e.target.value ? st.desde : e.target.value, e.target.value); },
      });
      const primeroMes = `${anio}-${pad(mes + 1)}-01`;
      const ultimoMes = `${anio}-${pad(mes + 1)}-${pad(diasMes)}`;

      UI.llenar(raiz,
        el('div', { class: 'cal-rapidos' },
          rapido('Hoy', () => poner(hoy, hoy)),
          rapido('Ayer', () => { const a = Util.sumarDias(hoy, -1); poner(a, a); }),
          rapido('Últimos 7 días', () => poner(Util.sumarDias(hoy, -6), hoy)),
          rapido('Últimos 30 días', () => poner(Util.sumarDias(hoy, -29), hoy)),
          rapido('Mes mostrado', () => poner(primeroMes, ultimoMes)),
          st.desde ? rapido('Quitar fechas', () => poner('', '')) : null),
        el('div', { class: 'cal-cuerpo' },
          el('div', { class: 'cal-mes' },
            el('div', { class: 'cal-nav' },
              el('button', { type: 'button', class: 'btn ghost icono', 'aria-label': 'Mes anterior', text: '‹', onclick: () => { mes--; if (mes < 0) { mes = 11; anio--; } pintar(); } }),
              el('strong', { text: `${MESES[mes]} ${anio}` }),
              el('button', { type: 'button', class: 'btn ghost icono', 'aria-label': 'Mes siguiente', text: '›', onclick: () => { mes++; if (mes > 11) { mes = 0; anio++; } pintar(); } })),
            el('div', { class: 'cal-rejilla' }, DIAS.map((d) => el('span', { class: 'cal-sem', text: d })), celdas)),
          el('div', { class: 'cal-campos' },
            el('label', {}, 'Desde', inDesde),
            el('label', {}, 'Hasta', inHasta),
            el('p', { class: 'muted pequeno', text: st.pendiente
              ? `Inicio: ${Util.fmt(st.desde)}. Ahora pulsa el día final (o deja solo este día).`
              : 'Pulsa el día de inicio y después el día final. El punto indica días con cambios.' }))));
    }

    pintar();
    return raiz;
  }

  return { crear, texto };
})();
