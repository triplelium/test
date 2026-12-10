/*
 * Pestaña Almacén: material necesario, con marca de recibido y envío por
 * correo de las líneas seleccionadas.
 */
window.Almacen = (function () {
  'use strict';

  const { el } = window.UI;
  const filtro = { estado: 'pendiente', q: '' };
  const seleccion = new Set();

  const ESTADOS = [
    { valor: 'pendiente', texto: 'Pendientes de recibir' },
    { valor: 'recibido', texto: 'Recibidos' },
    { valor: '', texto: 'Todo' },
  ];

  const cantidadTexto = (x) => `${String(x.cantidad).replace('.', ',')} ${x.unidad || 'ud'}`;

  function render(cont) {
    const destino = el('div', { class: 'tabla-wrap' });
    const barraSel = el('div', { class: 'acciones sin-margen' });
    const contador = el('p', { class: 'muted contador' });

    let filas = [];
    function pintar() {
      const palabras = Util.norm(filtro.q).split(/\s+/).filter(Boolean);
      filas = Store.almacen().filter((x) => {
        if (filtro.estado === 'pendiente' && x.recibido) return false;
        if (filtro.estado === 'recibido' && !x.recibido) return false;
        if (palabras.length) {
          const t = Util.norm([x.nombre, x.referencia, x.destino, x.notas, x.creadoPor].join(' '));
          if (!palabras.every((p) => t.includes(p))) return false;
        }
        return true;
      }).sort((a, b) => (a.recibido ? 1 : 0) - (b.recibido ? 1 : 0) || (b.urgente ? 1 : 0) - (a.urgente ? 1 : 0) ||
        (a.recibido ? b.fechaRecibido.localeCompare(a.fechaRecibido) : 0) || b.creado - a.creado);
      for (const id of [...seleccion]) if (!filas.some((x) => x.id === id)) seleccion.delete(id);

      const total = Store.almacen().length;
      const pendientes = Store.almacen().filter((x) => !x.recibido).length;
      contador.textContent = `${Util.plural(filas.length, 'línea', 'líneas')} · ${pendientes} pendientes de ${total} en total`;

      const sel = filas.filter((x) => seleccion.has(x.id));
      const selPend = sel.filter((x) => !x.recibido);
      const selRec = sel.filter((x) => x.recibido);
      UI.llenar(barraSel,
        el('button', {
          type: 'button', class: 'btn secundario', disabled: !sel.length,
          text: `✉ Enviar seleccionadas (${sel.length})`,
          title: sel.length ? null : 'Marca las casillas de las líneas que quieras enviar',
          onclick: () => enviar(sel),
        }),
        selPend.length ? el('button', {
          type: 'button', class: 'btn ok', text: `✓ Marcar recibidas (${selPend.length})`,
          onclick: () => Auth.con(() => { seleccion.clear(); Store.marcarRecibido(selPend.map((x) => x.id), true); UI.toast('Marcadas como recibidas'); }),
        }) : null,
        selRec.length ? el('button', {
          type: 'button', class: 'btn ghost', text: `Volver a pendientes (${selRec.length})`,
          onclick: () => Auth.con(() => { seleccion.clear(); Store.marcarRecibido(selRec.map((x) => x.id), false); UI.toast('Vuelven a estar pendientes'); }),
        }) : null,
        sel.length ? UI.botonBorrar(`Borrar (${sel.length})`, () => Auth.con(() => {
          seleccion.clear(); Store.borrarMaterial(sel.map((x) => x.id)); UI.toast('Líneas borradas');
        })) : null);

      if (!filas.length) {
        UI.llenar(destino, el('p', { class: 'vacio', text: total
          ? (filtro.estado === 'pendiente' ? 'No hay material pendiente de recibir.' : 'Ninguna línea coincide con el filtro.')
          : 'Todavía no hay material. Pulsa «+ Añadir material».' }));
        return;
      }
      UI.llenar(destino, el('table', { class: 'tabla tabla-almacen' },
        el('thead', {}, el('tr', {},
          el('th', { class: 'col-check' }, UI.casillaTodos(filas.map((x) => x.id), seleccion, pintar)),
          ['Recibido', 'Material', 'Cantidad', 'Referencia', 'Para', 'Pedido', ''].map((t) => el('th', { text: t })))),
        el('tbody', {}, filas.map((x) => el('tr', { class: (x.recibido ? 'recibido' : '') + (seleccion.has(x.id) ? ' seleccionada' : '') },
          el('td', { class: 'col-check' }, UI.casilla(x.id, seleccion, pintar, 'Seleccionar ' + x.nombre)),
          el('td', {},
            el('button', {
              type: 'button',
              class: 'check-recibido' + (x.recibido ? ' si' : ''),
              'aria-pressed': x.recibido ? 'true' : 'false',
              'aria-label': x.recibido ? 'Recibido. Pulsa para volver a pendiente' : 'Pendiente. Pulsa para marcar recibido',
              text: x.recibido ? '✓' : '',
              onclick: () => Auth.con(() => { Store.marcarRecibido([x.id], !x.recibido); UI.toast(x.recibido ? 'Vuelve a estar pendiente' : 'Marcado como recibido'); }),
            }),
            x.recibido ? el('span', { class: 'muted pequeno bloque', text: `${Util.fmt(x.fechaRecibido)}${x.recibidoPor ? ' · ' + x.recibidoPor : ''}` }) : null),
          el('td', { class: 'texto' },
            x.urgente ? el('span', { class: 'chip-urgente', text: 'URGENTE' }) : null,
            el('strong', { text: x.nombre }),
            x.notas ? el('span', { class: 'muted bloque', text: x.notas }) : null),
          el('td', { class: 'num', text: cantidadTexto(x) }),
          el('td', { text: x.referencia || '—' }),
          el('td', { text: x.destino || '—' }),
          el('td', { class: 'muted pequeno', text: `${Util.fmtTs(x.creado)}${x.creadoPor ? ' · ' + x.creadoPor : ''}` }),
          el('td', {}, el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Editar', onclick: () => Auth.con(() => formulario(x)) })))))));
    }

    pintar();
    UI.llenar(cont,
      el('div', { class: 'vista-cab' }, el('h1', { text: 'Almacén · material necesario' })),
      el('div', { class: 'barra-principal' },
        el('button', { type: 'button', class: 'btn grande', text: '+ Añadir material', onclick: () => Auth.con(() => formulario(null)) })),
      el('section', { class: 'panel' },
        el('div', { class: 'filtros' },
          el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Mostrar' }, ESTADOS.map((e) => el('button', {
            type: 'button', class: 'segmento' + (filtro.estado === e.valor ? ' activo' : ''), 'aria-pressed': filtro.estado === e.valor ? 'true' : 'false',
            text: e.texto, onclick: () => { filtro.estado = e.valor; App.refrescar(); },
          }))),
          el('input', {
            type: 'search', placeholder: 'Buscar material, referencia…', 'aria-label': 'Buscar material', value: filtro.q, class: 'buscar-corto',
            oninput: (e) => { filtro.q = e.target.value; pintar(); },
          })),
        el('div', { class: 'panel-cab sin-margen' }, contador, barraSel),
        destino),
      el('p', { class: 'muted pista', text: 'Marca las casillas de la izquierda para enviar líneas por correo o marcarlas como recibidas de una vez. ' +
        'El cuadro «Recibido» cambia una sola línea.' }),
    );
  }

  function enviar(lista) {
    const pendientes = lista.filter((x) => !x.recibido);
    Correo.abrir({
      asunto: `Petición de material (${Util.plural(lista.length, 'línea', 'líneas')})`,
      intro: undefined,
      bloques: [{
        titulo: pendientes.length === lista.length ? 'Material necesario' : 'Material',
        columnas: ['Material', 'Cantidad', 'Referencia', 'Para', 'Notas'].concat(pendientes.length === lista.length ? [] : ['Estado']),
        filas: lista.map((x) => [
          (x.urgente ? 'URGENTE · ' : '') + x.nombre, cantidadTexto(x), x.referencia, x.destino, x.notas,
        ].concat(pendientes.length === lista.length ? [] : [x.recibido ? 'Recibido ' + Util.fmt(x.fechaRecibido) : 'Pendiente'])),
      }],
    });
  }

  function formulario(x) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const idUnidades = 'dl-unid-' + Util.uid();
    const idDestinos = 'dl-dest-' + Util.uid();
    const destinos = new Map();
    Store.mesas().forEach((m) => destinos.set(Util.norm(m.nombre), m.nombre));
    Store.almacen().forEach((y) => { if (y.destino) destinos.set(Util.norm(y.destino), y.destino); });
    const f = {
      nombre: el('input', { type: 'text', maxlength: '160', value: x ? x.nombre : '', placeholder: 'p. ej. Rodamiento 6310 2RS' }),
      cantidad: el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: x ? String(x.cantidad) : '1' }),
      unidad: el('input', { type: 'text', list: idUnidades, maxlength: '20', value: x ? x.unidad : 'ud' }),
      referencia: el('input', { type: 'text', maxlength: '120', value: x ? x.referencia : '', placeholder: 'Código de almacén, SAP o fabricante' }),
      destino: el('input', { type: 'text', list: idDestinos, maxlength: '120', value: x ? x.destino : '', placeholder: 'p. ej. Mesa 7 · Motor 3' }),
      notas: el('textarea', { rows: '2', value: x ? x.notas : '' }),
      urgente: el('input', { type: 'checkbox', checked: x ? x.urgente : false }),
    };
    const d = UI.dialogo({
      titulo: x ? 'Editar material' : 'Añadir material',
      form: true,
      cuerpo: [
        el('datalist', { id: idUnidades }, Store.ajustes().unidades.map((u) => el('option', { value: u }))),
        el('datalist', { id: idDestinos }, [...destinos.values()].map((t) => el('option', { value: t }))),
        el('label', {}, 'Material *', f.nombre),
        el('div', { class: 'rejilla-form' },
          el('label', {}, 'Cantidad *', f.cantidad),
          el('label', {}, 'Unidad', f.unidad),
          el('label', {}, 'Referencia', f.referencia),
          el('label', {}, 'Para (mesa, motor, uso…)', f.destino)),
        el('label', {}, 'Notas', f.notas),
        el('label', { class: 'check' }, f.urgente, 'Urgente'),
        x ? UI.firma(x, x.recibido ? `recibido${x.recibidoPor ? ' por ' + x.recibidoPor : ''} el ${Util.fmt(x.fechaRecibido)}` : null) : null,
        err,
      ],
      pie: [
        x ? UI.botonBorrar('Borrar', () => { d.close(); Store.borrarMaterial([x.id]); UI.toast('Línea borrada'); }, { clase: 'a-la-izquierda' }) : null,
        UI.botonCancelar(),
        el('button', { type: 'submit', class: 'btn', text: x ? 'Guardar' : 'Añadir' }),
      ],
      alEnviar: () => {
        const cantidad = Number(String(f.cantidad.value).replace(',', '.'));
        if (!f.nombre.value.trim()) return UI.error(err, 'Escribe qué material hace falta.', f.nombre);
        if (f.cantidad.value === '' || !isFinite(cantidad) || cantidad <= 0) return UI.error(err, 'La cantidad debe ser un número mayor que 0.', f.cantidad);
        d.close();
        Store.guardarMaterial({
          id: x ? x.id : null, nombre: f.nombre.value.trim(), cantidad, unidad: f.unidad.value.trim(),
          referencia: f.referencia.value.trim(), destino: f.destino.value.trim(), notas: f.notas.value.trim(), urgente: f.urgente.checked,
        });
        UI.toast(x ? 'Material actualizado' : 'Material añadido');
      },
    });
  }

  function exportarCSV() {
    UI.descargarCSV(`almacen-${Util.hoyISO()}.csv`,
      ['Material', 'Cantidad', 'Unidad', 'Referencia', 'Para', 'Notas', 'Urgente', 'Pedido', 'Pedido por', 'Recibido', 'Recibido por'],
      Store.almacen().map((x) => [x.nombre, x.cantidad, x.unidad, x.referencia, x.destino, x.notas, x.urgente ? 'Sí' : 'No',
        Util.fmtTs(x.creado), x.creadoPor, x.recibido ? Util.fmt(x.fechaRecibido) : '', x.recibidoPor]));
  }

  return { render, exportarCSV };
})();
