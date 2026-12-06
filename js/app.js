/*
 * Arranque, navegación, utilidades de interfaz (UI), avisos y Ajustes.
 */
(function () {
  'use strict';

  const C = window.APP_CONFIG;
  const $ = (id) => document.getElementById(id);

  /* ------------------------------------------------------------------ UI */

  const PROPIEDADES = new Set(['value', 'checked', 'selected', 'disabled', 'hidden', 'required']);

  /** Crea un elemento. Los textos siempre se insertan como texto (nunca HTML). */
  function el(tag, props, ...hijos) {
    const e = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'dataset') Object.assign(e.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (PROPIEDADES.has(k)) e[k] = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const h of hijos.flat(Infinity)) {
      if (h == null || h === false) continue;
      e.append(h instanceof Node ? h : String(h));
    }
    return e;
  }

  /** Sustituye el contenido de un contenedor (admite listas y omite null/false). */
  function llenar(contenedor, ...hijos) {
    contenedor.replaceChildren(...hijos.flat(Infinity).filter((h) => h != null && h !== false)
      .map((h) => (h instanceof Node ? h : String(h))));
    return contenedor;
  }

  /**
   * Botón de borrado en dos pasos: la 1.ª pulsación pide «¿Seguro?»,
   * la 2.ª ejecuta. Si en 3 s no se confirma, vuelve a su estado.
   */
  function botonBorrar(texto, alConfirmar, opciones = {}) {
    const b = el('button', {
      type: 'button',
      class: 'btn peligro' + (opciones.pequeno ? ' pequeno' : '') + (opciones.clase ? ' ' + opciones.clase : ''),
      text: texto,
      title: opciones.title || null,
    });
    armar(b, texto, alConfirmar, opciones.textoArmado);
    return b;
  }

  function armar(boton, texto, alConfirmar, textoArmado = '¿Seguro?') {
    let t = null;
    const reset = () => {
      clearTimeout(t);
      delete boton.dataset.armado;
      boton.classList.remove('armado');
      boton.textContent = texto;
    };
    boton.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (boton.dataset.armado) {
        reset();
        alConfirmar();
      } else {
        boton.dataset.armado = '1';
        boton.classList.add('armado');
        boton.textContent = textoArmado;
        t = setTimeout(reset, 3000);
      }
    });
    return boton;
  }

  let tToast = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('visible');
    clearTimeout(tToast);
    tToast = setTimeout(() => t.classList.remove('visible'), 2500);
  }

  /** Muestra un error de formulario (texto vacío lo oculta) y enfoca el campo. */
  function error(idCaja, msg, idCampo) {
    const caja = $(idCaja);
    caja.textContent = msg;
    caja.hidden = !msg;
    if (msg && idCampo) $(idCampo).focus();
    return false;
  }

  function descargar(nombre, contenido, tipo) {
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    const a = el('a', { href: url, download: nombre });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /* Tooltip propio (aparece al instante, admite varias líneas). */
  const tip = $('tooltip');
  let tipObjetivo = null;
  function mostrarTip(t) {
    tipObjetivo = t;
    tip.textContent = t.dataset.tip;
    tip.hidden = false;
    const r = t.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    let top = r.top - tr.height - 8;
    if (top < 4) top = r.bottom + 8;
    const left = Math.max(4, Math.min(r.left + r.width / 2 - tr.width / 2, window.innerWidth - tr.width - 4));
    tip.style.top = top + 'px';
    tip.style.left = left + 'px';
  }
  function ocultarTip() { tipObjetivo = null; tip.hidden = true; }
  function sobre(e) {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t === tipObjetivo) return;
    if (t && !t.closest('dialog')) mostrarTip(t); else ocultarTip();
  }
  document.addEventListener('mouseover', sobre);
  document.addEventListener('focusin', sobre);
  document.addEventListener('focusout', ocultarTip);
  document.addEventListener('mouseleave', ocultarTip);
  window.addEventListener('scroll', ocultarTip, true);

  window.UI = { el, llenar, botonBorrar, armar, toast, error, descargar };

  /* ------------------------------------------------------------- avisos */

  function pintarAvisos() {
    const avisos = [];
    if (Store.avisoCarga) avisos.push(el('div', { class: 'banner peligro', role: 'alert' }, Store.avisoCarga));
    if (!Store.guardadoOk) {
      avisos.push(el('div', { class: 'banner peligro', role: 'alert' },
        el('strong', { text: 'No se han podido guardar los cambios. ' }),
        Store.errorGuardado ? Store.errorGuardado + ' ' : '',
        'Los últimos cambios solo están en esta pestaña: descarga una copia de seguridad para no perderlos. ',
        el('button', { type: 'button', class: 'btn pequeno', text: 'Descargar copia', onclick: descargarCopia })));
    }
    if (Store.necesitaCopia()) {
      const u = Store.meta.ultimaCopia;
      avisos.push(el('div', { class: 'banner info', role: 'status' },
        u ? `Han pasado más de ${C.diasAvisoCopia} días desde la última copia de seguridad (${Util.fmtTs(u)}). `
          : `Todavía no has hecho ninguna copia de seguridad y hay datos de hace más de ${C.diasAvisoCopia} días. `,
        el('button', { type: 'button', class: 'btn pequeno', text: 'Descargar copia ahora', onclick: descargarCopia })));
    }
    llenar($('avisos'), ...avisos);
  }

  function descargarCopia() {
    descargar(`copia-motores-${Util.hoyISO()}.json`, JSON.stringify(Store.exportar(), null, 2), 'application/json');
    Store.marcarCopia();
    toast('Copia de seguridad descargada');
  }

  /* ------------------------------------------------------------ ajustes */

  const aj = { borrador: null, avisos: null, confirmado: false, importacion: null };

  function renderAjustes(cont) {
    if (!aj.borrador) aj.borrador = Store.mesas().map((m) => ({ ...m }));
    llenar(cont,
      el('div', { class: 'vista-cab' }, el('h1', { text: 'Ajustes' })),
      seccionMesas(),
      seccionCopias(),
      seccionDatos(),
    );
  }

  function seccionMesas() {
    const cajaAvisos = el('div', { class: 'aviso', hidden: !aj.avisos });
    const cajaError = el('p', { class: 'form-error', hidden: true });
    const btnGuardar = el('button', { type: 'button', class: 'btn', text: aj.confirmado ? 'Guardar igualmente' : 'Guardar cambios' });
    if (aj.avisos) pintarAvisosMesas();

    function pintarAvisosMesas() {
      llenar(cajaAvisos,
        el('strong', { text: 'Atención: hay motores con datos que quedarían fuera.' }),
        el('ul', {}, aj.avisos.map((t) => el('li', { text: t }))),
        el('p', { text: 'Los datos no se borran: siguen guardados y vuelven a verse si recuperas la mesa o el número de motores. ' +
          'Las averías ya registradas se conservan. Pulsa «Guardar igualmente» para continuar.' }));
      cajaAvisos.hidden = false;
    }

    function cambio() {
      if (aj.avisos || aj.confirmado) {
        aj.avisos = null;
        aj.confirmado = false;
        cajaAvisos.hidden = true;
        btnGuardar.textContent = 'Guardar cambios';
      }
      cajaError.hidden = true;
    }

    const filas = aj.borrador.map((m, i) => el('tr', {},
      el('td', {}, el('input', {
        type: 'text', value: m.nombre, 'aria-label': `Nombre de la mesa ${i + 1}`, class: 'in-nombre',
        oninput: (e) => { m.nombre = e.target.value; cambio(); },
      })),
      el('td', {}, el('input', {
        type: 'number', min: '1', max: String(C.maxMotoresPorMesa), step: '1', value: String(m.motores),
        'aria-label': `Número de motores de la mesa ${i + 1}`, class: 'in-num',
        oninput: (e) => { m.motores = e.target.value === '' ? NaN : Number(e.target.value); cambio(); },
      })),
      el('td', {}, botonBorrar('Quitar', () => {
        aj.borrador.splice(i, 1);
        aj.avisos = null; aj.confirmado = false;
        App.refrescar();
      }, { pequeno: true }))));

    btnGuardar.addEventListener('click', () => {
      const b = aj.borrador;
      const nombres = new Set();
      for (const [i, m] of b.entries()) {
        const n = (m.nombre || '').trim();
        if (!n) return mostrarError(`La mesa ${i + 1} no tiene nombre.`);
        if (nombres.has(Util.norm(n))) return mostrarError(`El nombre «${n}» está repetido.`);
        nombres.add(Util.norm(n));
        if (!Number.isInteger(m.motores) || m.motores < 1 || m.motores > C.maxMotoresPorMesa) {
          return mostrarError(`«${n}»: el número de motores debe ser un entero entre 1 y ${C.maxMotoresPorMesa}.`);
        }
      }
      if (!b.length) return mostrarError('Tiene que haber al menos una mesa.');

      if (!aj.confirmado) {
        const avisos = [];
        for (const orig of Store.mesas()) {
          const nueva = b.find((m) => m.id === orig.id);
          if (!nueva) {
            if (Store.mesaTieneDatos(orig.id)) avisos.push(`«${orig.nombre}» se quita y tiene incidencias o averías registradas.`);
          } else if (nueva.motores < orig.motores) {
            const fuera = [];
            for (let n = nueva.motores + 1; n <= orig.motores; n++) if (Store.motorTieneDatos(orig.id, n)) fuera.push(n);
            if (fuera.length) {
              avisos.push(`«${orig.nombre}»: ${fuera.length === 1 ? 'el motor' : 'los motores'} ${fuera.join(', ')} ` +
                `${fuera.length === 1 ? 'tiene datos y quedaría' : 'tienen datos y quedarían'} fuera al bajar a ${nueva.motores}.`);
            }
          }
        }
        if (avisos.length) {
          aj.avisos = avisos;
          aj.confirmado = true;
          btnGuardar.textContent = 'Guardar igualmente';
          pintarAvisosMesas();
          return;
        }
      }
      const lista = b.map((m) => ({ id: m.id, nombre: m.nombre.trim(), motores: m.motores }));
      aj.borrador = null; aj.avisos = null; aj.confirmado = false;
      Store.setMesas(lista);
      toast('Mesas guardadas');
    });

    function mostrarError(msg) {
      cajaError.textContent = msg;
      cajaError.hidden = false;
    }

    const sinGuardar = JSON.stringify(aj.borrador) !== JSON.stringify(Store.mesas());

    return el('section', { class: 'panel' },
      el('h2', { text: 'Mesas' }),
      el('p', { class: 'muted', text: 'Cambia el nombre o el número de motores de cada mesa. Los cambios no se aplican hasta pulsar «Guardar cambios».' }),
      el('div', { class: 'tabla-wrap' }, el('table', { class: 'tabla tabla-mesas' },
        el('thead', {}, el('tr', {}, el('th', { text: 'Nombre' }), el('th', { text: 'Motores' }), el('th', {}))),
        el('tbody', {}, filas))),
      cajaAvisos,
      cajaError,
      sinGuardar ? el('p', { class: 'muted', text: 'Hay cambios sin guardar.' }) : null,
      el('div', { class: 'acciones' },
        btnGuardar,
        el('button', {
          type: 'button', class: 'btn ghost', text: '+ Añadir mesa',
          onclick: () => { aj.borrador.push({ id: 'mesa-' + Util.uid(), nombre: '', motores: 10 }); App.refrescar(); },
        }),
        el('button', {
          type: 'button', class: 'btn ghost', text: 'Descartar cambios',
          onclick: () => { aj.borrador = null; aj.avisos = null; aj.confirmado = false; App.refrescar(); },
        }),
        el('button', {
          type: 'button', class: 'btn ghost', text: 'Valores por defecto',
          title: 'Carga la lista de mesas de js/config.js (hay que guardar después)',
          onclick: () => { aj.borrador = C.mesas.map((m) => ({ ...m })); aj.avisos = null; aj.confirmado = false; App.refrescar(); },
        })));
  }

  function seccionCopias() {
    const u = Store.meta.ultimaCopia;
    const input = el('input', {
      type: 'file', accept: '.json,application/json', id: 'archivoCopia', class: 'oculto',
      onchange: async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        let datos = null;
        try {
          datos = JSON.parse(await f.text());
        } catch (err) {
          aj.importacion = { nombre: f.name, ok: false, errores: ['El archivo no es un JSON válido.'] };
          App.refrescar();
          return;
        }
        aj.importacion = Object.assign({ nombre: f.name, datos }, Store.resumen(datos));
        App.refrescar();
      },
    });

    let panelImport = null;
    const imp = aj.importacion;
    if (imp && imp.ok) {
      const btn = el('button', { type: 'button', class: 'btn peligro', text: 'Sustituir los datos actuales' });
      armar(btn, 'Sustituir los datos actuales', () => {
        const r = Store.importar(imp.datos);
        aj.importacion = null;
        aj.borrador = null;
        if (r.ok) toast('Datos restaurados desde la copia');
        else App.refrescar();
      }, '¿Seguro? Se perderán los datos actuales');
      panelImport = el('div', { class: 'aviso' },
        el('strong', { text: `Copia válida: ${imp.nombre}` }),
        el('ul', {},
          imp.exportado ? el('li', { text: 'Hecha el ' + Util.fmtTs(Date.parse(imp.exportado)) }) : null,
          el('li', { text: `${imp.mesas} mesas` }),
          el('li', { text: `${imp.abiertas} motores con incidencia abierta y ${imp.historial} incidencias en el historial` }),
          el('li', { text: `${imp.averias} averías` })),
        el('p', { text: 'Al restaurar se sustituyen TODOS los datos actuales de este navegador por los de la copia. ' +
          'Si no estás seguro, descarga antes una copia de los datos actuales.' }),
        el('div', { class: 'acciones' }, btn,
          el('button', { type: 'button', class: 'btn ghost', text: 'Cancelar', onclick: () => { aj.importacion = null; App.refrescar(); } })));
    } else if (imp) {
      panelImport = el('div', { class: 'aviso peligro', role: 'alert' },
        el('strong', { text: `No se puede restaurar «${imp.nombre}». No se ha cambiado nada.` }),
        el('ul', {}, imp.errores.map((t) => el('li', { text: t }))),
        el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Cerrar', onclick: () => { aj.importacion = null; App.refrescar(); } }));
    }

    return el('section', { class: 'panel' },
      el('h2', { text: 'Copia de seguridad' }),
      el('p', { text: u ? `Última copia descargada: ${Util.fmtTs(u)}.` : 'Todavía no se ha descargado ninguna copia.' }),
      el('p', { class: 'muted', text: 'Los datos solo están en este navegador. Descarga una copia periódicamente y guárdala en una carpeta de red o en SharePoint.' }),
      el('div', { class: 'acciones' },
        el('button', { type: 'button', class: 'btn', text: 'Descargar copia (.json)', onclick: descargarCopia }),
        el('button', { type: 'button', class: 'btn ghost', text: 'Restaurar desde copia (.json)…', onclick: () => input.click() }),
        el('button', {
          type: 'button', class: 'btn ghost', text: 'Exportar averías a CSV (Excel)',
          onclick: () => {
            if (!Store.averias().length) { toast('No hay averías que exportar'); return; }
            Averias.exportarCSV();
            toast('CSV de averías descargado');
          },
        }),
        input),
      panelImport);
  }

  function seccionDatos() {
    const abiertas = Store.mesas().reduce((s, m) => {
      for (let n = 1; n <= m.motores; n++) if (Store.motor(m.id, n).estado !== 'servicio') s++;
      return s;
    }, 0);
    let tam = '—';
    try {
      const raw = localStorage.getItem(C.storageKey);
      if (raw) tam = (raw.length / 1024).toFixed(1) + ' KB';
    } catch (_) { /* sin acceso */ }
    return el('section', { class: 'panel' },
      el('h2', { text: 'Datos guardados' }),
      el('ul', {},
        el('li', { text: `${Store.mesas().length} mesas y ${Store.mesas().reduce((s, m) => s + m.motores, 0)} motores` }),
        el('li', { text: `${abiertas} motores con incidencia abierta` }),
        el('li', { text: `${Store.averias().length} averías registradas` }),
        el('li', { text: `Tamaño en el navegador: ${tam}` })),
      el('p', { class: 'muted', text: 'Se guardan en el almacenamiento local de este navegador y este usuario de Windows. ' +
        'Otro navegador u otro PC no verá estos datos: usa la copia de seguridad para pasarlos.' }));
  }

  /* --------------------------------------------------------- navegación */

  const VISTAS = ['motores', 'averias', 'estadisticas', 'ajustes'];
  let rutaAnterior = '';

  function ruta() {
    const partes = location.hash.replace(/^#\/?/, '').split('/');
    let vista = partes[0] || 'motores';
    if (vista !== 'mesa' && !VISTAS.includes(vista)) vista = 'motores';
    return { vista, arg: partes[1] ? decodeURIComponent(partes[1]) : null, clave: location.hash };
  }

  function refrescar() {
    const r = ruta();
    const mismaRuta = r.clave === rutaAnterior;
    const scroll = window.scrollY;
    const cont = $('vista');
    const pestana = r.vista === 'mesa' ? 'motores' : r.vista;
    document.querySelectorAll('.pestanas a').forEach((a) => {
      if (a.dataset.vista === pestana) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    ocultarTip();
    try {
      if (r.vista === 'mesa') Motores.renderMesa(cont, r.arg);
      else if (r.vista === 'averias') Averias.render(cont);
      else if (r.vista === 'estadisticas') Averias.renderStats(cont);
      else if (r.vista === 'ajustes') renderAjustes(cont);
      else Motores.renderGeneral(cont);
      if (Motores.fichaAbierta) Motores.pintarFicha();
    } catch (e) {
      console.error(e);
      llenar(cont, el('div', { class: 'banner peligro', role: 'alert' }, 'Error al mostrar la pantalla: ' + e.message));
    }
    pintarAvisos();
    if (mismaRuta) window.scrollTo(0, scroll);
    else window.scrollTo(0, 0);
    rutaAnterior = r.clave;
  }

  window.App = { refrescar };

  /* ------------------------------------------------------------- inicio */

  // Botones «Cerrar»/«Cancelar» de los diálogos.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cerrar]');
    if (b) b.closest('dialog').close();
  });

  Store.cargar();
  Store.onChange(refrescar);
  Motores.iniciar();
  Averias.iniciar();
  window.addEventListener('hashchange', refrescar);
  // Otra pestaña con la aplicación abierta ha guardado cambios.
  window.addEventListener('storage', (e) => {
    if (e.key === C.storageKey) { Store.cargar(); refrescar(); }
  });
  refrescar();
})();
