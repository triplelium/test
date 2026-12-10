/*
 * Pestaña Acotado: grupos con nombre (Acotado 1, Acotado 2…) donde se meten
 * motores indicando para qué mesa es cada uno. Los motores se pueden mover
 * entre acotados, borrar, marcar como mal (a reparar), mandar a reparar o
 * marcar como bien (para planta).
 */
window.Acotados = (function () {
  'use strict';

  const { el } = window.UI;
  const filtro = { acotado: '', estado: '', mesa: '', q: '' };
  const seleccion = new Set();

  const chipEstado = (id) => {
    const e = Store.estadoAcotado(id);
    return UI.insignia(e.nombre, e.color);
  };

  function nombreMotor(x) {
    return x.posicion ? 'Motor ' + x.posicion : 'Motor';
  }
  function nombreMesa(x) {
    const m = Store.mesa(x.mesaId);
    return m ? m.nombre : '(mesa eliminada)';
  }

  function cuentaEstados(lista) {
    const c = new Map();
    for (const x of lista) c.set(x.estado, (c.get(x.estado) || 0) + 1);
    return c;
  }

  /* --------------------------------------------------------------- vista */

  function render(cont) {
    if (filtro.acotado && !Store.acotado(filtro.acotado)) filtro.acotado = '';
    if (filtro.mesa && !Store.mesa(filtro.mesa)) filtro.mesa = '';
    const acotados = Store.acotados().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
    const actual = Store.acotado(filtro.acotado);

    const destino = el('div', { class: 'tabla-wrap' });
    const barraSel = el('div', { class: 'acciones sin-margen' });
    const contador = el('p', { class: 'muted contador' });

    // Tarjetas de acotados (sirven de filtro).
    const tarjeta = (a) => {
      const lista = a ? Store.acotadoMotores(a.id) : Store.acotadoMotores();
      const c = cuentaEstados(lista);
      const activo = (a ? a.id : '') === filtro.acotado;
      return el('button', {
        type: 'button', class: 'acotado-card' + (activo ? ' activo' : ''), 'aria-pressed': activo ? 'true' : 'false',
        onclick: () => { filtro.acotado = a ? a.id : ''; seleccion.clear(); App.refrescar(); },
      },
      el('span', { class: 'acotado-nombre', text: a ? a.nombre : 'Todos' }),
      el('span', { class: 'muted pequeno', text: Util.plural(lista.length, 'motor', 'motores') }),
      el('span', { class: 'acotado-cuentas' }, Store.ESTADOS_ACOTADO.filter((e) => c.get(e.id)).map((e) =>
        UI.colorear(el('span', { class: 'acotado-num', title: e.nombre, text: String(c.get(e.id)) }), e.color))));
    };

    let filas = [];
    function pintar() {
      const palabras = Util.norm(filtro.q).split(/\s+/).filter(Boolean);
      const base = Store.acotadoMotores(filtro.acotado);
      filas = base.filter((x) => {
        if (filtro.estado && x.estado !== filtro.estado) return false;
        if (filtro.mesa && x.mesaId !== filtro.mesa) return false;
        if (palabras.length) {
          const ac = Store.acotado(x.acotadoId);
          const t = Util.norm([nombreMotor(x), x.identificacion, nombreMesa(x), x.notas, ac ? ac.nombre : '', Store.estadoAcotado(x.estado).nombre].join(' '));
          if (!palabras.every((p) => t.includes(p))) return false;
        }
        return true;
      }).sort((a, b) => {
        const oa = Store.ESTADOS_ACOTADO.findIndex((e) => e.id === a.estado);
        const ob = Store.ESTADOS_ACOTADO.findIndex((e) => e.id === b.estado);
        const ma = Store.mesas().findIndex((m) => m.id === a.mesaId);
        const mb = Store.mesas().findIndex((m) => m.id === b.mesaId);
        return oa - ob || ma - mb || (a.posicion || 0) - (b.posicion || 0) || a.creado - b.creado;
      });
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
        sel.length ? el('button', {
          type: 'button', class: 'btn', text: `🔧 Mandar a reparar (${sel.length})`,
          title: 'Los marca como «Enviado a reparar» y prepara el correo',
          onclick: () => Auth.con(() => {
            const lista = sel.slice();
            seleccion.clear();
            Store.cambiarEstadoMotoresAcotado(lista.map((x) => x.id), 'reparacion');
            UI.toast('Marcados como enviados a reparar');
            enviar(lista, true);
          }),
        }) : null,
        sel.length ? el('button', {
          type: 'button', class: 'btn ok', text: `✓ Bien · para planta (${sel.length})`,
          onclick: () => accionSel((ids) => Store.cambiarEstadoMotoresAcotado(ids, 'bien'), 'Marcados como bien, para planta'),
        }) : null,
        sel.length ? el('button', {
          type: 'button', class: 'btn ghost', text: `✗ Mal · a reparar (${sel.length})`,
          onclick: () => accionSel((ids) => Store.cambiarEstadoMotoresAcotado(ids, 'mal'), 'Marcados como mal, a reparar'),
        }) : null,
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
        UI.llenar(destino, el('p', { class: 'vacio', text: !Store.acotados().length
          ? 'Todavía no hay acotados. Pulsa «+ Nuevo acotado» para crear el primero.'
          : base.length ? 'Ningún motor coincide con el filtro.'
            : actual ? `«${actual.nombre}» está vacío. Pulsa «+ Añadir motor».` : 'No hay motores en ningún acotado. Pulsa «+ Añadir motor».' }));
        return;
      }
      UI.llenar(destino, el('table', { class: 'tabla tabla-acotado' },
        el('thead', {}, el('tr', {},
          el('th', { class: 'col-check' }, UI.casillaTodos(filas.map((x) => x.id), seleccion, pintar)),
          ['Motor', 'Para mesa'].concat(actual ? [] : ['Acotado']).concat(['Estado', 'Notas', '']).map((t) => el('th', { text: t })))),
        el('tbody', {}, filas.map((x) => {
          const ac = Store.acotado(x.acotadoId);
          return el('tr', { class: seleccion.has(x.id) ? 'seleccionada' : '' },
            el('td', { class: 'col-check' }, UI.casilla(x.id, seleccion, pintar, 'Seleccionar ' + Store.textoMotorAcotado(x))),
            el('td', {},
              el('strong', { text: nombreMotor(x) }),
              x.identificacion ? el('span', { class: 'muted bloque', text: x.identificacion }) : null),
            el('td', { text: nombreMesa(x) }),
            actual ? null : el('td', { text: ac ? ac.nombre : '—' }),
            el('td', {},
              el('select', {
                class: 'select-estado', 'aria-label': 'Estado de ' + Store.textoMotorAcotado(x),
                style: { borderLeftColor: Store.estadoAcotado(x.estado).color },
                onchange: (e) => {
                  const nuevo = e.target.value;
                  e.target.value = x.estado; // solo cambia si se identifica
                  Auth.con(() => { Store.cambiarEstadoMotoresAcotado([x.id], nuevo); UI.toast(Store.estadoAcotado(nuevo).nombre); });
                },
              }, Store.ESTADOS_ACOTADO.map((e) => el('option', { value: e.id, text: e.nombre, selected: e.id === x.estado }))),
              x.fechaEstado ? el('span', { class: 'muted pequeno bloque', text: `desde ${Util.fmt(x.fechaEstado)}${x.estadoPor ? ' · ' + x.estadoPor : ''}` }) : null),
            el('td', { class: 'texto', text: x.notas || '' }),
            el('td', {}, el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Editar', onclick: () => Auth.con(() => formMotor(x)) })));
        }))));
    }

    const segEstados = (() => {
      const c = cuentaEstados(Store.acotadoMotores(filtro.acotado));
      return el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Filtrar por estado' },
        [{ id: '', nombre: 'Todos' }].concat(Store.ESTADOS_ACOTADO).map((e) => el('button', {
          type: 'button', class: 'segmento' + (filtro.estado === e.id ? ' activo' : ''), 'aria-pressed': filtro.estado === e.id ? 'true' : 'false',
          text: e.id ? `${e.nombre} (${c.get(e.id) || 0})` : 'Todos',
          onclick: () => { filtro.estado = e.id; App.refrescar(); },
        })));
    })();

    pintar();
    UI.llenar(cont,
      el('div', { class: 'vista-cab' },
        el('h1', { text: 'Acotado' }),
        el('div', { class: 'acciones sin-margen' },
          el('button', { type: 'button', class: 'btn ghost', text: '+ Nuevo acotado', onclick: () => Auth.con(() => formAcotado(null)) }),
          el('button', {
            type: 'button', class: 'btn', text: '+ Añadir motor',
            onclick: () => Auth.con(() => (Store.acotados().length ? formMotor(null) : formAcotado(null, true))),
          }))),
      el('p', { class: 'muted pista', text: 'Crea acotados por nombre y mete en ellos los motores indicando para qué mesa es cada uno. ' +
        'Marca los que están mal para mandarlos a reparar y los que vienen bien para planta. Con las casillas puedes mover, mandar a reparar, enviar por correo o borrar varios a la vez.' }),
      el('div', { class: 'acotados-lista' }, acotados.length ? [tarjeta(null)].concat(acotados.map(tarjeta)) : null),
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
      acotados.length ? el('section', { class: 'panel' },
        el('div', { class: 'filtros' },
          segEstados,
          el('select', {
            'aria-label': 'Filtrar por mesa',
            onchange: (e) => { filtro.mesa = e.target.value; pintar(); },
          },
          el('option', { value: '', text: 'Todas las mesas' }),
          Store.mesas().map((m) => el('option', { value: m.id, text: m.nombre, selected: filtro.mesa === m.id }))),
          el('input', {
            type: 'search', placeholder: 'Buscar motor, nº de serie, notas…', 'aria-label': 'Buscar motores', value: filtro.q, class: 'buscar-corto',
            oninput: (e) => { filtro.q = e.target.value; pintar(); },
          })),
        el('div', { class: 'panel-cab sin-margen' }, contador, barraSel),
        destino) : el('p', { class: 'vacio', text: 'Todavía no hay acotados. Pulsa «+ Nuevo acotado» para crear el primero.' }),
    );
  }

  /* -------------------------------------------------------------- correo */

  function enviar(lista, reparar) {
    const variosAcotados = new Set(lista.map((x) => x.acotadoId)).size > 1;
    const unAcotado = !variosAcotados && lista.length ? Store.acotado(lista[0].acotadoId) : null;
    Correo.abrir({
      asunto: reparar
        ? `Motores para reparar (${lista.length})${unAcotado ? ' · ' + unAcotado.nombre : ''}`
        : `${unAcotado ? unAcotado.nombre : 'Acotados'}: ${Util.plural(lista.length, 'motor', 'motores')}`,
      bloques: [{
        titulo: reparar ? 'Motores para reparar' : 'Motores',
        columnas: ['Acotado', 'Motor', 'Identificación', 'Para mesa', 'Estado', 'Notas'],
        filas: lista.map((x) => {
          const ac = Store.acotado(x.acotadoId);
          const e = Store.estadoAcotado(x.estado);
          return [ac ? ac.nombre : '', nombreMotor(x), x.identificacion, nombreMesa(x), { texto: e.nombre, color: e.color }, x.notas];
        }),
      }],
    });
  }

  /* --------------------------------------------------------- formularios */

  function formAcotado(a, despuesMotor) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const sugerido = 'Acotado ' + (Store.acotados().length + 1);
    const nombre = el('input', { type: 'text', maxlength: '80', value: a ? a.nombre : sugerido });
    const notas = el('textarea', { rows: '2', value: a ? a.notas : '', placeholder: 'Opcional: dónde está, para qué es…' });
    const d = UI.dialogo({
      titulo: a ? 'Editar acotado' : 'Nuevo acotado',
      form: true,
      cuerpo: [
        despuesMotor ? el('p', { class: 'muted', text: 'Primero crea un acotado donde meter los motores.' }) : null,
        el('label', {}, 'Nombre *', nombre),
        el('label', {}, 'Notas', notas),
        a ? UI.firma(a) : null,
        err,
      ],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: a ? 'Guardar' : 'Crear acotado' })],
      alEnviar: () => {
        const n = nombre.value.trim();
        if (!n) return UI.error(err, 'Escribe un nombre para el acotado.', nombre);
        if (Store.acotados().some((x) => x !== a && Util.norm(x.nombre) === Util.norm(n))) return UI.error(err, `Ya hay un acotado llamado «${n}».`, nombre);
        d.close();
        const nuevo = Store.guardarAcotado({ id: a ? a.id : null, nombre: n, notas: notas.value.trim() });
        if (!a) filtro.acotado = nuevo.id;
        UI.toast(a ? 'Acotado guardado' : 'Acotado creado');
        App.refrescar();
        if (despuesMotor) formMotor(null);
      },
    });
    nombre.select();
  }

  function formMotor(x, previo) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const p = previo || {};
    const f = {
      acotado: el('select', { id: 'acoAcotado' }, Store.acotados().map((a) => el('option', { value: a.id, text: a.nombre }))),
      mesa: el('select', { id: 'acoMesa' },
        el('option', { value: '', text: '— Elige la mesa —' }),
        Store.mesas().map((m) => el('option', { value: m.id, text: m.nombre }))),
      posicion: el('input', { type: 'number', id: 'acoPosicion', min: '1', step: '1', inputmode: 'numeric', value: x && x.posicion ? String(x.posicion) : '', placeholder: 'Opcional' }),
      identificacion: el('input', { type: 'text', id: 'acoIdent', maxlength: '120', value: x ? x.identificacion : '', placeholder: 'Nº de serie, marca, potencia… (opcional)' }),
      estado: el('select', { id: 'acoEstado' }, Store.ESTADOS_ACOTADO.map((e) => el('option', { value: e.id, text: e.nombre }))),
      notas: el('textarea', { id: 'acoNotas', rows: '2', value: x ? x.notas : '' }),
    };
    f.acotado.value = x ? x.acotadoId : (p.acotadoId || filtro.acotado || Store.acotados()[0].id);
    if (x && x.mesaId && !Store.mesa(x.mesaId)) f.mesa.append(el('option', { value: x.mesaId, text: '(mesa eliminada)' }));
    f.mesa.value = x ? x.mesaId : (p.mesaId || filtro.mesa || '');
    f.estado.value = x ? x.estado : (p.estado || 'revisar');

    function datos() {
      const posicion = f.posicion.value === '' ? null : Number(f.posicion.value);
      if (!f.mesa.value) { UI.error(err, 'Indica para qué mesa es el motor.', f.mesa); return null; }
      if (posicion !== null && (!Number.isInteger(posicion) || posicion < 1)) { UI.error(err, 'El número de motor debe ser un número entero mayor que 0.', f.posicion); return null; }
      return {
        id: x ? x.id : null, acotadoId: f.acotado.value, mesaId: f.mesa.value, posicion,
        identificacion: f.identificacion.value.trim(), estado: f.estado.value, notas: f.notas.value.trim(),
      };
    }

    const d = UI.dialogo({
      titulo: x ? 'Editar motor del acotado' : 'Añadir motor al acotado',
      form: true,
      cuerpo: [
        el('div', { class: 'rejilla-form' },
          el('label', {}, 'Acotado', f.acotado),
          el('label', {}, 'Para la mesa *', f.mesa),
          el('label', {}, 'Motor nº (posición en la mesa)', f.posicion),
          el('label', {}, 'Estado', f.estado)),
        el('label', {}, 'Identificación', f.identificacion),
        el('label', {}, 'Notas', f.notas),
        x ? UI.firma(x) : null,
        err,
      ],
      pie: [
        x ? UI.botonBorrar('Borrar', () => { d.close(); Store.borrarMotoresAcotado([x.id]); UI.toast('Motor borrado del acotado'); }, { clase: 'a-la-izquierda' }) : null,
        UI.botonCancelar(),
        x ? null : el('button', {
          type: 'button', class: 'btn ghost', text: 'Guardar y añadir otro',
          onclick: () => {
            const dd = datos();
            if (!dd) return;
            d.close();
            Store.guardarMotorAcotado(dd);
            UI.toast('Motor añadido');
            formMotor(null, { acotadoId: dd.acotadoId, mesaId: dd.mesaId, estado: dd.estado });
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
    (f.mesa.value ? f.posicion : f.mesa).focus();
  }

  /* ---------------------------------------------------------- exportar */

  function exportarCSV() {
    UI.descargarCSV(`acotados-${Util.hoyISO()}.csv`,
      ['Acotado', 'Motor nº', 'Identificación', 'Para mesa', 'Estado', 'Desde', 'Cambiado por', 'Notas', 'Añadido', 'Añadido por'],
      Store.acotadoMotores().map((x) => {
        const ac = Store.acotado(x.acotadoId);
        return [ac ? ac.nombre : '', x.posicion || '', x.identificacion, nombreMesa(x), Store.estadoAcotado(x.estado).nombre,
          x.fechaEstado ? Util.fmt(x.fechaEstado) : '', x.estadoPor, x.notas, Util.fmtTs(x.creado), x.creadoPor];
      }));
  }

  return { render, exportarCSV };
})();
