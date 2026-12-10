/*
 * Arranque, navegación, barra superior y avisos.
 */
(function () {
  'use strict';

  const { el, llenar } = window.UI;
  const $ = (id) => document.getElementById(id);

  /* ------------------------------------------------------------- avisos */

  function pintarAvisos() {
    const avisos = [];
    const cerrable = (clase, contenido, alCerrar) => el('div', { class: 'banner ' + clase, role: 'status' }, contenido,
      el('button', { type: 'button', class: 'btn ghost pequeno a-la-derecha', text: 'Cerrar', onclick: () => { alCerrar(); refrescar(); } }));
    if (Store.avisoCarga) avisos.push(el('div', { class: 'banner peligro', role: 'alert' }, Store.avisoCarga));
    if (Store.avisoMigracion) {
      avisos.push(cerrable('info', [Store.avisoMigracion, ' ', el('button', { type: 'button', class: 'btn pequeno', text: 'Descargar copia', onclick: descargarCopia })],
        () => Store.cerrarAvisoMigracion()));
    }
    if (Auth.aviso) avisos.push(cerrable('info', Auth.aviso, () => Auth.cerrarAviso()));
    if (!Store.guardadoOk) {
      avisos.push(el('div', { class: 'banner peligro', role: 'alert' },
        el('strong', { text: 'No se han podido guardar los cambios. ' }),
        Store.errorGuardado ? Store.errorGuardado + ' ' : '',
        'Los últimos cambios solo están en esta pestaña: descarga una copia de seguridad para no perderlos. ',
        el('button', { type: 'button', class: 'btn pequeno', text: 'Descargar copia', onclick: descargarCopia })));
    }
    if (Store.necesitaCopia()) {
      const u = Store.meta.ultimaCopia;
      const dias = Store.ajustes().diasAvisoCopia;
      avisos.push(el('div', { class: 'banner info', role: 'status' },
        u ? `Han pasado más de ${dias} días desde la última copia de seguridad (${Util.fmtTs(u)}). `
          : `Todavía no has hecho ninguna copia de seguridad y hay datos de hace más de ${dias} días. `,
        el('button', { type: 'button', class: 'btn pequeno', text: 'Descargar copia ahora', onclick: descargarCopia })));
    }
    llenar($('avisos'), ...avisos);
  }

  function descargarCopia() {
    UI.descargar(`copia-motores-${Util.hoyISO()}.json`, JSON.stringify(Store.exportar(), null, 2), 'application/json');
    Store.marcarCopia();
    UI.toast('Copia de seguridad descargada');
  }

  /* --------------------------------------------------------- navegación */

  const VISTAS = ['motores', 'averias', 'almacen', 'acotado', 'estadisticas', 'ajustes'];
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
    document.title = Store.ajustes().titulo;
    document.querySelectorAll('.pestanas a').forEach((a) => {
      if (a.dataset.vista === pestana) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const pendientes = Store.almacen().filter((x) => !x.recibido).length;
    const contAlm = document.querySelector('.pestanas a[data-vista="almacen"] .contador-pestana');
    if (contAlm) { contAlm.textContent = pendientes ? String(pendientes) : ''; contAlm.hidden = !pendientes; }
    // Acotado: motores que están mal y aún no se han mandado a reparar.
    const aReparar = Store.acotadoMotores().filter((x) => x.estado === 'mal').length;
    const contAco = document.querySelector('.pestanas a[data-vista="acotado"] .contador-pestana');
    if (contAco) {
      contAco.textContent = aReparar ? String(aReparar) : '';
      contAco.hidden = !aReparar;
      contAco.title = aReparar ? `${aReparar} mal, pendientes de mandar a reparar` : '';
    }
    llenar($('usuarioActual'), Auth.widget());
    UI.ocultarTip();
    // Si el foco está dentro de la vista, se pierde al repintar: se recuerda para recuperarlo.
    const foco = document.activeElement && cont.contains(document.activeElement) && document.activeElement.id ? document.activeElement.id : null;
    try {
      if (r.vista === 'mesa') Motores.renderMesa(cont, r.arg);
      else if (r.vista === 'averias') Averias.render(cont);
      else if (r.vista === 'almacen') Almacen.render(cont);
      else if (r.vista === 'acotado') Acotados.render(cont);
      else if (r.vista === 'estadisticas') Estadisticas.render(cont);
      else if (r.vista === 'ajustes') Ajustes.render(cont);
      else Motores.renderGeneral(cont);
      if (Motores.fichaAbierta) Motores.pintarFicha();
    } catch (e) {
      console.error(e);
      llenar(cont, el('div', { class: 'banner peligro', role: 'alert' }, 'Error al mostrar la pantalla: ' + e.message));
    }
    if (foco && $(foco)) $(foco).focus();
    pintarAvisos();
    if (mismaRuta) window.scrollTo(0, scroll);
    else window.scrollTo(0, 0);
    rutaAnterior = r.clave;
  }

  window.App = { refrescar, descargarCopia };

  /* ------------------------------------------------------------- inicio */

  Store.cargar();
  Auth.leerSesion();
  Store.onChange(refrescar);
  window.addEventListener('hashchange', refrescar);
  // Otra pestaña con la aplicación abierta ha guardado cambios.
  window.addEventListener('storage', (e) => {
    if (e.key === window.APP_CONFIG.storageKey) { Store.cargar(); Auth.leerSesion(); Ajustes.reiniciar(); refrescar(); }
  });
  refrescar();
})();
