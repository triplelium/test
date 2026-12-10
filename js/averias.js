/*
 * Pestaña Averías: registro de averías y sus soluciones para consultarlas en
 * futuras averías. Es independiente del estado de los motores.
 */
window.Averias = (function () {
  'use strict';

  const { el } = window.UI;
  const filtro = { q: '', zona: '', tipo: '', etiqueta: '', desde: '', hasta: '' };
  const seleccion = new Set();

  /* ------------------------------------------------------------ ayudas */

  function textoBusqueda(a) {
    return Util.norm([
      Util.fmt(a.fecha), a.zona, a.equipo, a.tipo, a.sintoma, a.causa, a.solucion,
      a.etiquetas.join(' '), a.enlaces.join(' '), a.creadoPor, a.modificadoPor,
    ].join(' \n '));
  }

  const ordenar = (lista) => lista.slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);

  /** Valores usados (sin repetir, sin distinguir mayúsculas ni acentos), de más a menos frecuente. */
  function usados(campo, extra) {
    const mapa = new Map();
    const sumar = (t, peso) => {
      if (!t) return;
      const k = Util.norm(t);
      if (!mapa.has(k)) mapa.set(k, { texto: t, n: 0 });
      mapa.get(k).n += peso;
    };
    (extra || []).forEach((t) => sumar(t, 0));
    for (const a of Store.averias()) {
      if (Array.isArray(a[campo])) a[campo].forEach((t) => sumar(t, 1)); else sumar(a[campo], 1);
    }
    return [...mapa.entries()].map(([k, v]) => ({ clave: k, texto: v.texto, n: v.n }))
      .sort((a, b) => b.n - a.n || a.texto.localeCompare(b.texto, 'es'));
  }
  const zonasConocidas = () => usados('zona', Store.mesas().map((m) => m.nombre));

  function textoEnlace(url) {
    try {
      const u = new URL(url);
      const ultimo = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
      return ultimo || u.hostname;
    } catch (_) {
      return url;
    }
  }

  /** Abre la búsqueda de SharePoint con un texto en una pestaña nueva. */
  function consultarSharePoint(texto) {
    const base = Store.ajustes().sharePointBusqueda;
    const q = String(texto || '').trim().replace(/\s+/g, ' ').slice(0, 200);
    if (!base) { UI.toast('Falta la dirección de búsqueda de SharePoint en Ajustes → General'); return; }
    if (!q) { UI.toast('Escribe primero qué quieres buscar'); return; }
    const w = window.open(base + encodeURIComponent(q), '_blank');
    if (w) w.opener = null;
    else UI.toast('El navegador ha bloqueado la ventana nueva: permite las ventanas emergentes para esta página');
  }

  /** Botón «Consultar en SharePoint» que usa el texto que devuelva textoFn. */
  function botonSharePoint(textoFn, clase) {
    return el('button', {
      type: 'button', class: 'btn ' + (clase || 'secundario'), text: '🔎 Consultar en SharePoint',
      title: 'Busca el mismo texto en SharePoint (pestaña nueva)',
      onclick: () => consultarSharePoint(textoFn()),
    });
  }

  /** Averías ya registradas parecidas a un texto (primero las de la misma zona/equipo). */
  function similares(texto, contexto) {
    const qs = [...new Set(Util.palabras(texto))];
    if (!qs.length) return [];
    const ctx = new Set(Util.palabras(contexto || ''));
    const coincide = (q, t) => q === t || (q.length >= 4 && t.length >= 4 && (t.startsWith(q) || q.startsWith(t)));
    const res = [];
    for (const a of Store.averias()) {
      const ps = [...new Set(Util.palabras([a.sintoma, a.causa, a.solucion, a.etiquetas.join(' '), a.equipo].join(' ')))];
      const comunes = qs.filter((q) => ps.some((t) => coincide(q, t))).length;
      if (!comunes) continue;
      const lugar = Util.palabras(a.zona + ' ' + a.equipo);
      const mismaZona = ctx.size > 0 && lugar.length > 0 && lugar.filter((w) => ctx.has(w)).length >= Math.min(2, lugar.length);
      res.push({ a, comunes, mismaZona, puntos: comunes + (mismaZona ? 1.5 : 0) });
    }
    return res.sort((x, y) => y.puntos - x.puntos || y.a.fecha.localeCompare(x.a.fecha)).slice(0, 5);
  }

  /** Pinta en una caja las averías parecidas a un texto. */
  function pintarSimilares(caja, texto, contexto, excluirId) {
    const res = similares(texto, contexto).filter((r) => r.a.id !== excluirId);
    if (!res.length) { caja.hidden = true; UI.llenar(caja); return; }
    caja.hidden = false;
    UI.llenar(caja,
      el('p', { class: 'similares-titulo', text: 'Averías parecidas ya registradas (pueden darte la solución):' }),
      el('ul', {}, res.map(({ a, mismaZona }) => el('li', {},
        el('div', { class: 'similar-cab' },
          el('strong', { text: Util.fmt(a.fecha) }), ' · ',
          el('span', { text: a.zona }),
          a.equipo ? ' · ' + a.equipo : '',
          ' · ', el('span', { class: 'chip-tipo', text: a.tipo }),
          mismaZona ? el('span', { class: 'chip misma-zona', text: 'mismo sitio' }) : null),
        el('p', { class: 'texto', text: a.sintoma }),
        a.causa ? el('p', { class: 'texto muted', text: 'Causa: ' + a.causa }) : null,
        a.solucion ? el('p', { class: 'texto solucion', text: 'Solución: ' + a.solucion }) : null))));
  }

  /* ------------------------------------------------------- vista lista */

  function render(cont) {
    const zonas = zonasConocidas();
    const etiquetas = usados('etiquetas');
    const tipos = Store.ajustes().tiposAveria.concat(usados('tipo').map((t) => t.texto)
      .filter((t) => !Store.ajustes().tiposAveria.includes(t)));
    if (filtro.zona && !zonas.some((z) => z.clave === filtro.zona)) filtro.zona = '';
    if (filtro.etiqueta && !etiquetas.some((t) => t.clave === filtro.etiqueta)) filtro.etiqueta = '';

    const lista = el('div', { class: 'lista-averias' });
    const contador = el('p', { class: 'muted contador', 'aria-live': 'polite' });
    const barraSel = el('div', { class: 'acciones sin-margen' });

    const btnSP = botonSharePoint(() => filtro.q);
    btnSP.disabled = !filtro.q.trim();

    const buscador = el('input', {
      type: 'search', id: 'buscadorAverias', placeholder: 'Buscar síntoma, causa, solución, equipo…',
      'aria-label': 'Buscar averías', value: filtro.q,
      oninput: (e) => { filtro.q = e.target.value; btnSP.disabled = !filtro.q.trim(); pintar(); },
      onkeydown: (e) => { if (e.key === 'Enter') e.preventDefault(); },
    });

    const sel = (clave, aria, primera, opciones) => el('select', {
      'aria-label': aria,
      onchange: (e) => { filtro[clave] = e.target.value; pintar(); },
    },
    el('option', { value: '', text: primera }),
    opciones.map((o) => el('option', { value: o.valor, text: o.texto, selected: filtro[clave] === o.valor })));

    const fecha = (clave, aria) => el('input', {
      type: 'date', value: filtro[clave], 'aria-label': aria, title: aria,
      onchange: (e) => { filtro[clave] = Util.esFechaISO(e.target.value) ? e.target.value : ''; pintar(); },
    });

    let res = [];
    function pintar() {
      const palabras = Util.norm(filtro.q).split(/\s+/).filter(Boolean);
      res = ordenar(Store.averias()).filter((a) => {
        if (filtro.zona && Util.norm(a.zona) !== filtro.zona) return false;
        if (filtro.tipo && a.tipo !== filtro.tipo) return false;
        if (filtro.etiqueta && !a.etiquetas.some((t) => Util.norm(t) === filtro.etiqueta)) return false;
        if (filtro.desde && a.fecha < filtro.desde) return false;
        if (filtro.hasta && a.fecha > filtro.hasta) return false;
        if (palabras.length) {
          const txt = textoBusqueda(a);
          if (!palabras.every((p) => txt.includes(p))) return false;
        }
        return true;
      });
      for (const id of [...seleccion]) if (!res.some((a) => a.id === id)) seleccion.delete(id);
      const total = Store.averias().length;
      contador.textContent = total === res.length ? Util.plural(total, 'avería', 'averías') : `${res.length} de ${total} averías`;
      const n = seleccion.size;
      UI.llenar(barraSel,
        el('label', { class: 'check' }, UI.casillaTodos(res.map((a) => a.id), seleccion, pintar), 'Seleccionar todas'),
        el('button', {
          type: 'button', class: 'btn secundario', disabled: !res.length,
          text: n ? `✉ Enviar seleccionadas (${n})` : `✉ Enviar por correo (${res.length})`,
          onclick: () => enviar(n ? res.filter((a) => seleccion.has(a.id)) : res),
        }));
      UI.llenar(lista, ...(res.length
        ? res.map(tarjeta)
        : [el('div', { class: 'vacio' },
          el('p', { text: total ? 'Ninguna avería del registro coincide con la búsqueda.' : 'Todavía no hay averías registradas.' }),
          filtro.q.trim() ? el('p', {}, 'Puedes buscarlo también en SharePoint: ', botonSharePoint(() => filtro.q, 'pequeno')) : null)]));
    }

    function tarjeta(a) {
      return el('article', { class: 'averia' + (seleccion.has(a.id) ? ' seleccionada' : '') },
        el('header', { class: 'averia-cab' },
          UI.casilla(a.id, seleccion, pintar, 'Seleccionar avería'),
          el('span', { class: 'fecha', text: Util.fmt(a.fecha) }),
          el('span', { class: 'zona', text: a.zona }),
          a.equipo ? el('span', { class: 'equipo', text: a.equipo }) : null,
          el('span', { class: 'chip-tipo', text: a.tipo })),
        campo('Síntoma', a.sintoma),
        campo('Causa', a.causa),
        campo('Solución aplicada', a.solucion, 'solucion'),
        a.etiquetas.length ? el('div', { class: 'chips' }, a.etiquetas.map((t) => el('button', {
          type: 'button', class: 'chip', text: t, title: 'Filtrar por esta etiqueta',
          onclick: () => { filtro.etiqueta = Util.norm(t); App.refrescar(); },
        }))) : null,
        a.enlaces.length ? el('ul', { class: 'enlaces' }, a.enlaces.map((u) => el('li', {},
          el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', title: u, text: textoEnlace(u) })))) : null,
        UI.firma(a),
        el('div', { class: 'acciones' },
          el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Editar', onclick: () => Auth.con(() => abrirFormulario(a.id)) }),
          UI.botonBorrar('Borrar', () => Auth.con(() => { Store.borrarAveria(a.id); UI.toast('Avería borrada'); }, { admin: true, motivo: 'Solo un administrador puede borrar averías.' }), { pequeno: true })));
    }

    function campo(nombre, valor, clase) {
      if (!valor) return null;
      return el('div', { class: 'campo' }, el('span', { class: 'campo-nombre', text: nombre }), el('p', { class: 'texto' + (clase ? ' ' + clase : ''), text: valor }));
    }

    pintar();
    UI.llenar(cont,
      el('div', { class: 'vista-cab' },
        el('h1', { text: 'Registro de averías' }),
        el('button', { type: 'button', class: 'btn', text: '+ Nueva avería', onclick: () => Auth.con(() => abrirFormulario(null)) })),
      el('p', { class: 'muted pista', text: 'Registro de averías y de cómo se solucionaron, para consultarlo cuando vuelvan a ocurrir. Es independiente del estado de los motores. ' +
        'El buscador busca primero en este registro; si no aparece, pulsa «Consultar en SharePoint».' }),
      el('section', { class: 'panel' },
        el('div', { class: 'barra-busqueda' }, buscador, btnSP),
        el('div', { class: 'filtros' },
          sel('zona', 'Filtrar por zona', 'Todas las zonas', zonas.filter((z) => z.n).map((z) => ({ valor: z.clave, texto: z.texto }))),
          sel('tipo', 'Filtrar por tipo', 'Todos los tipos', tipos.map((t) => ({ valor: t, texto: t }))),
          sel('etiqueta', 'Filtrar por etiqueta', 'Todas las etiquetas', etiquetas.map((t) => ({ valor: t.clave, texto: `${t.texto} (${t.n})` }))),
          el('span', { class: 'rango-fechas' }, fecha('desde', 'Desde'), '–', fecha('hasta', 'Hasta')),
          el('button', {
            type: 'button', class: 'btn ghost', text: 'Quitar filtros',
            onclick: () => { Object.assign(filtro, { q: '', zona: '', tipo: '', etiqueta: '', desde: '', hasta: '' }); App.refrescar(); },
          })),
        el('div', { class: 'panel-cab sin-margen' }, contador, barraSel)),
      lista,
    );
  }

  function enviar(lista) {
    Correo.abrir({
      asunto: lista.length === 1 ? `Avería: ${lista[0].zona}${lista[0].equipo ? ' · ' + lista[0].equipo : ''}` : `Registro de averías (${lista.length})`,
      bloques: [{
        titulo: 'Averías',
        columnas: ['Fecha', 'Zona', 'Equipo', 'Tipo', 'Síntoma', 'Causa', 'Solución'],
        filas: lista.map((a) => [Util.fmt(a.fecha), a.zona, a.equipo, a.tipo, a.sintoma, a.causa, a.solucion]),
      }],
    });
  }

  /* ---------------------------------------------------------- formulario */

  function abrirFormulario(id) {
    const a = id ? Store.averia(id) : null;
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const listaZonas = 'dl-zonas-' + Util.uid();
    const listaEquipos = 'dl-equipos-' + Util.uid();
    const tipos = Store.ajustes().tiposAveria.slice();
    if (a && !tipos.includes(a.tipo)) tipos.push(a.tipo);

    const f = {
      fecha: el('input', { type: 'date', value: a ? a.fecha : Util.hoyISO() }),
      zona: el('input', { type: 'text', list: listaZonas, maxlength: '120', value: a ? a.zona : '', placeholder: 'p. ej. Mesa 7 o Grupo hidráulico' }),
      equipo: el('input', { type: 'text', list: listaEquipos, maxlength: '120', value: a ? a.equipo : '', placeholder: 'p. ej. Motor 12, bomba, variador…' }),
      tipo: el('select', {}, tipos.map((t) => el('option', { value: t, text: t, selected: a ? a.tipo === t : false }))),
      sintoma: el('textarea', { rows: '2', value: a ? a.sintoma : '' }),
      causa: el('textarea', { rows: '2', value: a ? a.causa : '' }),
      solucion: el('textarea', { rows: '3', value: a ? a.solucion : '' }),
      etiquetas: el('input', { type: 'text', value: a ? a.etiquetas.join(', ') : '', placeholder: 'p. ej. rodamiento, encoder, turno noche' }),
    };
    const sugeridas = el('div', { class: 'chips' });
    const caja = el('div', { class: 'similares', 'aria-live': 'polite', hidden: true });

    function pintarEtiquetas() {
      const actuales = new Set(f.etiquetas.value.split(',').map((t) => Util.norm(t.trim())).filter(Boolean));
      UI.llenar(sugeridas, usados('etiquetas').filter((t) => !actuales.has(t.clave)).slice(0, 15).map((t) => el('button', {
        type: 'button', class: 'chip', text: '+ ' + t.texto,
        onclick: () => {
          const v = f.etiquetas.value.trim().replace(/,\s*$/, '');
          f.etiquetas.value = v ? v + ', ' + t.texto : t.texto;
          pintarEtiquetas();
        },
      })));
    }
    let t = null;
    const buscarParecidas = () => {
      clearTimeout(t);
      t = setTimeout(() => pintarSimilares(caja, f.sintoma.value + ' ' + f.causa.value, f.zona.value + ' ' + f.equipo.value, a && a.id), 200);
    };
    [f.sintoma, f.causa, f.zona, f.equipo].forEach((c) => c.addEventListener('input', buscarParecidas));
    f.etiquetas.addEventListener('input', pintarEtiquetas);

    const d = UI.dialogo({
      titulo: a ? 'Editar avería' : 'Nueva avería',
      ancho: 'ancho',
      form: true,
      cuerpo: [
        el('datalist', { id: listaZonas }, zonasConocidas().map((z) => el('option', { value: z.texto }))),
        el('datalist', { id: listaEquipos }, usados('equipo').map((z) => el('option', { value: z.texto }))),
        el('div', { class: 'rejilla-form' },
          el('label', {}, 'Fecha', f.fecha),
          el('label', {}, 'Zona *', f.zona),
          el('label', {}, 'Equipo', f.equipo),
          el('label', {}, 'Tipo', f.tipo)),
        el('label', {}, 'Síntoma', f.sintoma),
        caja,
        el('div', { class: 'acciones sin-margen' },
          el('span', { class: 'muted pequeno', text: 'Al escribir el síntoma se buscan averías parecidas en este registro. ¿No aparece?' }),
          botonSharePoint(() => [f.sintoma.value, f.equipo.value].filter((x) => x.trim()).join(' '), 'ghost pequeno')),
        el('label', {}, 'Causa', f.causa),
        el('label', {}, 'Solución aplicada', f.solucion),
        el('label', {}, 'Etiquetas (separadas por comas)', f.etiquetas),
        sugeridas,
        a ? UI.firma(a) : null,
        err,
      ],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: 'Guardar avería' })],
      alEnviar: () => {
        const etiquetas = [];
        for (const x of f.etiquetas.value.split(',').map((s) => s.trim()).filter(Boolean)) {
          if (!etiquetas.some((y) => Util.norm(y) === Util.norm(x))) etiquetas.push(x);
        }
        if (!Util.esFechaISO(f.fecha.value)) return UI.error(err, 'Indica una fecha válida.', f.fecha);
        if (!f.zona.value.trim()) return UI.error(err, 'Indica la zona de la avería.', f.zona);
        if (!f.sintoma.value.trim() && !f.solucion.value.trim()) return UI.error(err, 'Escribe al menos el síntoma o la solución.', f.sintoma);
        // Usa la forma ya escrita de una zona existente (evita «mesa 7» y «Mesa 7»).
        const zonaExistente = zonasConocidas().find((z) => z.clave === Util.norm(f.zona.value.trim()));
        d.close();
        Store.guardarAveria({
          id: a ? a.id : null,
          fecha: f.fecha.value,
          zona: zonaExistente ? zonaExistente.texto : f.zona.value.trim(),
          equipo: f.equipo.value.trim(),
          tipo: f.tipo.value,
          sintoma: f.sintoma.value.trim(),
          causa: f.causa.value.trim(),
          solucion: f.solucion.value.trim(),
          etiquetas,
          enlaces: a ? a.enlaces : [], // los enlaces antiguos se conservan
        });
        UI.toast(a ? 'Avería actualizada' : 'Avería registrada');
      },
    });
    pintarEtiquetas();
    (a ? f.sintoma : f.zona).focus();
  }

  /* ----------------------------------------------------------------- CSV */

  function exportarCSV() {
    UI.descargarCSV(`averias-${Util.hoyISO()}.csv`,
      ['Fecha', 'Zona', 'Equipo', 'Tipo', 'Síntoma', 'Causa', 'Solución aplicada', 'Etiquetas', 'Enlaces', 'Registrada por', 'Modificada por'],
      ordenar(Store.averias()).map((a) => [Util.fmt(a.fecha), a.zona, a.equipo, a.tipo, a.sintoma, a.causa, a.solucion,
        a.etiquetas.join(', '), a.enlaces.join(' | '), a.creadoPor, a.modificadoPor]));
  }

  return {
    consultarSharePoint, botonSharePoint, render, abrirFormulario, exportarCSV, similares, pintarSimilares, usados };
})();
