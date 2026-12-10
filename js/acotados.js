/*
 * Pestaña Acotado: empieza vacía. Se crean uno o varios acotados por nombre
 * y en cada uno se añaden motores indicando su zona. Los motores se pueden
 * mover de un acotado a otro, enviar por correo o borrar.
 */
window.Acotados = (function () {
  'use strict';

  const { el } = window.UI;
  const filtro = { acotado: '', q: '' };
  const seleccion = new Set();

  const nombreMotor = (x) => (x.posicion ? 'Motor ' + x.posicion : 'Motor');

  /** Zonas para sugerir: las mesas y las ya usadas. */
  function zonasConocidas() {
    const mapa = new Map();
    Store.mesas().forEach((m) => mapa.set(Util.norm(m.nombre), m.nombre));
    Store.acotadoMotores().forEach((x) => { if (x.zona && !mapa.has(Util.norm(x.zona))) mapa.set(Util.norm(x.zona), x.zona); });
    return [...mapa.values()];
  }

  /** Orden: zona según el orden de las mesas (las demás, alfabéticas), luego nº de motor. */
  function ordenar(a, b) {
    const pos = (x) => {
      const i = Store.mesas().findIndex((m) => Util.norm(m.nombre) === Util.norm(x.zona));
      return i < 0 ? 1e6 : i;
    };
    return pos(a) - pos(b) || a.zona.localeCompare(b.zona, 'es', { numeric: true }) ||
      (a.posicion || 0) - (b.posicion || 0) || a.creado - b.creado;
  }

  /* --------------------------------------------------------------- vista */

  function render(cont) {
    if (filtro.acotado && !Store.acotado(filtro.acotado)) filtro.acotado = '';
    const acotados = Store.acotados().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
    const actual = Store.acotado(filtro.acotado);

    const destino = el('div', { class: 'tabla-wrap' });
    const barraSel = el('div', { class: 'acciones sin-margen' });
    const contador = el('p', { class: 'muted contador' });

    const tarjeta = (a) => {
      const n = (a ? Store.acotadoMotores(a.id) : Store.acotadoMotores()).length;
      const activo = (a ? a.id : '') === filtro.acotado;
      return el('button', {
        type: 'button', class: 'acotado-card' + (activo ? ' activo' : ''), 'aria-pressed': activo ? 'true' : 'false',
        onclick: () => { filtro.acotado = a ? a.id : ''; seleccion.clear(); App.refrescar(); },
      },
      el('span', { class: 'acotado-nombre', text: a ? a.nombre : 'Todos' }),
      el('span', { class: 'muted pequeno', text: Util.plural(n, 'motor', 'motores') }));
    };

    let filas = [];
    function pintar() {
      const palabras = Util.norm(filtro.q).split(/\s+/).filter(Boolean);
      const base = Store.acotadoMotores(filtro.acotado);
      filas = base.filter((x) => {
        if (!palabras.length) return true;
        const ac = Store.acotado(x.acotadoId);
        const t = Util.norm([nombreMotor(x), x.zona, x.identificacion, x.notas, ac ? ac.nombre : ''].join(' '));
        return palabras.every((p) => t.includes(p));
      }).sort((a, b) => (actual ? 0 : Store.acotado(a.acotadoId).nombre.localeCompare(Store.acotado(b.acotadoId).nombre, 'es', { numeric: true })) || ordenar(a, b));
      for (const id of [...seleccion]) if (!filas.some((x) => x.id === id)) seleccion.delete(id);
      contador.textContent = filas.length === base.length
        ? Util.plural(base.length, 'motor', 'motores')
        : `${filas.length} de ${Util.plural(base.length, 'motor', 'motores')}`;

      const sel = filas.filter((x) => seleccion.has(x.id));
      const otros = Store.acotados().filter((a) => sel.some((x) => x.acotadoId !== a.id));
      // La selección se vacía antes de guardar, porque guardar repinta la pantalla.
      const accionSel = (fn, texto) => Auth.con(() => { const ids = sel.map((x) => x.id); seleccion.clear(); fn(ids); UI.toast(texto); });
      UI.llenar(barraSel,
        el('button', {
          type: 'button', class: 'btn secundario', disabled: !filas.length,
          text: sel.length ? `✉ Enviar seleccionados (${sel.length})` : `✉ Enviar por correo (${filas.length})`,
          onclick: () => enviar(sel.length ? sel : filas),
        }),
        sel.length && otros.length ? el('select', {
          'aria-label': 'Mover a otro acotado', class: 'select-accion',
          onchange: (e) => {
            const id = e.target.value;
            e.target.value = '';
            if (!id) return;
            const a = Store.acotado(id);
            accionSel((ids) => Store.moverMotoresAcotado(ids, id), `Movidos a «${a.nombre}»`);
          },
        },
        el('option', { value: '', text: `Mover a… (${sel.length})` }),
        otros.map((a) => el('option', { value: a.id, text: a.nombre }))) : null,
        sel.length ? UI.botonBorrar(`Borrar (${sel.length})`, () => accionSel((ids) => Store.borrarMotoresAcotado(ids), 'Motores borrados')) : null);

      if (!filas.length) {
        UI.llenar(destino, el('p', { class: 'vacio', text: base.length ? 'Ningún motor coincide con la búsqueda.'
          : actual ? `«${actual.nombre}» está vacío. Pulsa «+ Añadir motor».` : 'No hay motores en ningún acotado. Pulsa «+ Añadir motor».' }));
        return;
      }
      UI.llenar(destino, el('table', { class: 'tabla tabla-acotado' },
        el('thead', {}, el('tr', {},
          el('th', { class: 'col-check' }, UI.casillaTodos(filas.map((x) => x.id), seleccion, pintar)),
          (actual ? [] : ['Acotado']).concat(['Zona', 'Motor', 'Identificación', 'Notas', 'Añadido', '']).map((t) => el('th', { text: t })))),
        el('tbody', {}, filas.map((x) => {
          const ac = Store.acotado(x.acotadoId);
          return el('tr', { class: seleccion.has(x.id) ? 'seleccionada' : '' },
            el('td', { class: 'col-check' }, UI.casilla(x.id, seleccion, pintar, 'Seleccionar ' + Store.textoMotorAcotado(x))),
            actual ? null : el('td', { text: ac ? ac.nombre : '—' }),
            el('td', { text: x.zona || '—' }),
            el('td', {}, el('strong', { text: nombreMotor(x) })),
            el('td', { text: x.identificacion || '—' }),
            el('td', { class: 'texto', text: x.notas || '' }),
            el('td', { class: 'muted pequeno', text: `${Util.fmtTs(x.creado)}${x.creadoPor ? ' · ' + x.creadoPor : ''}` }),
            el('td', {}, el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Editar', onclick: () => Auth.con(() => formMotor(x)) })));
        }))));
    }

    pintar();
    const btnNuevo = el('button', { type: 'button', class: 'btn grande', text: '+ Nuevo acotado', onclick: () => Auth.con(() => formAcotado(null)) });
    UI.llenar(cont,
      el('div', { class: 'vista-cab' }, el('h1', { text: 'Acotado' })),
      !acotados.length
        ? el('div', { class: 'panel vacio-grande' },
          el('p', { text: 'Todavía no hay ningún acotado.' }),
          el('p', { class: 'muted', text: 'Crea uno o varios acotados y añade en cada uno los motores, indicando su zona.' }),
          btnNuevo)
        : [
          el('div', { class: 'barra-principal' },
            el('button', {
              type: 'button', class: 'btn grande', text: actual ? `+ Añadir motor a «${actual.nombre}»` : '+ Añadir motor',
              onclick: () => Auth.con(() => formMotor(null)),
            }),
            el('button', { type: 'button', class: 'btn ghost', text: '+ Nuevo acotado', onclick: () => Auth.con(() => formAcotado(null)) })),
          el('div', { class: 'acotados-lista' }, [tarjeta(null)].concat(acotados.map(tarjeta))),
          actual ? el('div', { class: 'acotado-actual' },
            el('h2', { text: actual.nombre }),
            actual.notas ? el('p', { class: 'texto muted', text: actual.notas }) : null,
            el('div', { class: 'acciones sin-margen' },
              el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Renombrar / notas', onclick: () => Auth.con(() => formAcotado(actual)) }),
              UI.botonBorrar('Borrar acotado', () => Auth.con(() => {
                Store.borrarAcotado(actual.id);
                filtro.acotado = '';
                UI.toast('Acotado borrado');
              }), {
                pequeno: true,
                textoArmado: Store.acotadoMotores(actual.id).length
                  ? `¿Seguro? Se borran también sus ${Util.plural(Store.acotadoMotores(actual.id).length, 'motor', 'motores')}`
                  : '¿Seguro?',
              }))) : null,
          el('section', { class: 'panel' },
            el('div', { class: 'filtros' },
              el('input', {
                type: 'search', placeholder: 'Buscar zona, motor, nº de serie, notas…', 'aria-label': 'Buscar motores', value: filtro.q, class: 'buscar-corto',
                oninput: (e) => { filtro.q = e.target.value; pintar(); },
              })),
            el('div', { class: 'panel-cab sin-margen' }, contador, barraSel),
            destino),
          el('p', { class: 'muted pista', text: 'Pulsa un acotado para ver solo sus motores. Con las casillas puedes mover motores a otro acotado, enviarlos por correo o borrarlos.' }),
        ],
    );
  }

  /* -------------------------------------------------------------- correo */

  function enviar(lista) {
    const ids = new Set(lista.map((x) => x.acotadoId));
    const grupos = Store.acotados().filter((a) => ids.has(a.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
    Correo.abrir({
      asunto: grupos.length === 1 ? `${grupos[0].nombre}: ${Util.plural(lista.length, 'motor', 'motores')}` : `Acotados: ${Util.plural(lista.length, 'motor', 'motores')}`,
      bloques: grupos.map((a) => ({
        titulo: a.nombre,
        columnas: ['Zona', 'Motor', 'Identificación', 'Notas'],
        filas: lista.filter((x) => x.acotadoId === a.id).sort(ordenar).map((x) => [x.zona, nombreMotor(x), x.identificacion, x.notas]),
      })),
    });
  }

  /* --------------------------------------------------------- formularios */

  function formAcotado(a) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    let n = Store.acotados().length + 1;
    while (Store.acotados().some((x) => Util.norm(x.nombre) === Util.norm('Acotado ' + n))) n++;
    const nombre = el('input', { type: 'text', id: 'acoNombre', maxlength: '80', value: a ? a.nombre : 'Acotado ' + n });
    const notas = el('textarea', { rows: '2', value: a ? a.notas : '', placeholder: 'Opcional' });
    const d = UI.dialogo({
      titulo: a ? 'Editar acotado' : 'Nuevo acotado',
      form: true,
      cuerpo: [
        el('label', {}, 'Nombre *', nombre),
        el('label', {}, 'Notas', notas),
        a ? UI.firma(a) : null,
        err,
      ],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: a ? 'Guardar' : 'Crear acotado' })],
      alEnviar: () => {
        const t = nombre.value.trim();
        if (!t) return UI.error(err, 'Escribe un nombre para el acotado.', nombre);
        if (Store.acotados().some((x) => x !== a && Util.norm(x.nombre) === Util.norm(t))) return UI.error(err, `Ya hay un acotado llamado «${t}».`, nombre);
        d.close();
        const nuevo = Store.guardarAcotado({ id: a ? a.id : null, nombre: t, notas: notas.value.trim() });
        if (!a) filtro.acotado = nuevo.id;
        UI.toast(a ? 'Acotado guardado' : 'Acotado creado');
        App.refrescar();
      },
    });
    nombre.select();
  }

  function formMotor(x, previo) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const p = previo || {};
    const idZonas = 'dl-aco-zonas-' + Util.uid();
    const f = {
      acotado: el('select', { id: 'acoAcotado' }, Store.acotados().map((a) => el('option', { value: a.id, text: a.nombre }))),
      zona: el('input', { type: 'text', id: 'acoZona', list: idZonas, maxlength: '120', value: x ? x.zona : (p.zona || ''), placeholder: 'p. ej. Mesa 7' }),
      posicion: el('input', { type: 'number', id: 'acoPosicion', min: '1', step: '1', inputmode: 'numeric', value: x && x.posicion ? String(x.posicion) : '' }),
      identificacion: el('input', { type: 'text', id: 'acoIdent', maxlength: '120', value: x ? x.identificacion : '', placeholder: 'Nº de serie, marca, potencia… (opcional)' }),
      notas: el('textarea', { id: 'acoNotas', rows: '2', value: x ? x.notas : '' }),
    };
    f.acotado.value = x ? x.acotadoId : (p.acotadoId || filtro.acotado || Store.acotados()[0].id);

    function datos() {
      const posicion = f.posicion.value === '' ? null : Number(f.posicion.value);
      const zonaTxt = f.zona.value.trim();
      if (!zonaTxt) { UI.error(err, 'Indica la zona del motor.', f.zona); return null; }
      if (posicion !== null && (!Number.isInteger(posicion) || posicion < 1)) { UI.error(err, 'El número de motor debe ser un número entero mayor que 0.', f.posicion); return null; }
      // Usa la forma ya escrita de una zona existente (evita «mesa 7» y «Mesa 7»).
      const zona = zonasConocidas().find((z) => Util.norm(z) === Util.norm(zonaTxt)) || zonaTxt;
      return {
        id: x ? x.id : null, acotadoId: f.acotado.value, zona, posicion,
        identificacion: f.identificacion.value.trim(), notas: f.notas.value.trim(),
      };
    }

    const d = UI.dialogo({
      titulo: x ? 'Editar motor' : 'Añadir motor',
      form: true,
      cuerpo: [
        el('datalist', { id: idZonas }, zonasConocidas().map((z) => el('option', { value: z }))),
        el('div', { class: 'rejilla-form' },
          el('label', {}, 'Acotado', f.acotado),
          el('label', {}, 'Zona *', f.zona),
          el('label', {}, 'Motor nº', f.posicion)),
        el('label', {}, 'Identificación', f.identificacion),
        el('label', {}, 'Notas', f.notas),
        x ? UI.firma(x) : null,
        err,
      ],
      pie: [
        x ? UI.botonBorrar('Borrar', () => { d.close(); Store.borrarMotoresAcotado([x.id]); UI.toast('Motor borrado'); }, { clase: 'a-la-izquierda' }) : null,
        UI.botonCancelar(),
        x ? null : el('button', {
          type: 'button', class: 'btn ghost', text: 'Guardar y añadir otro',
          onclick: () => {
            const dd = datos();
            if (!dd) return;
            d.close();
            Store.guardarMotorAcotado(dd);
            UI.toast('Motor añadido');
            formMotor(null, { acotadoId: dd.acotadoId, zona: dd.zona });
          },
        }),
        el('button', { type: 'submit', class: 'btn', text: x ? 'Guardar' : 'Añadir' }),
      ],
      alEnviar: () => {
        const dd = datos();
        if (!dd) return;
        d.close();
        Store.guardarMotorAcotado(dd);
        UI.toast(x ? 'Motor actualizado' : 'Motor añadido');
      },
    });
    (f.zona.value ? f.posicion : f.zona).focus();
  }

  /* ---------------------------------------------------------- exportar */

  function exportarCSV() {
    UI.descargarCSV(`acotados-${Util.hoyISO()}.csv`,
      ['Acotado', 'Zona', 'Motor nº', 'Identificación', 'Notas', 'Añadido', 'Añadido por'],
      Store.acotadoMotores().map((x) => {
        const ac = Store.acotado(x.acotadoId);
        return [ac ? ac.nombre : '', x.zona, x.posicion || '', x.identificacion, x.notas, Util.fmtTs(x.creado), x.creadoPor];
      }));
  }

  return { render, exportarCSV };
})();
