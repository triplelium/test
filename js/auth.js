/*
 * Usuarios y claves de acceso.
 *
 * IMPORTANTE: sin servidor no hay seguridad real. La clave sirve para que cada
 * cambio quede firmado con el nombre de quien lo hace y para evitar cambios
 * por descuido, no para impedir el acceso a alguien con conocimientos.
 *
 * La sesión se guarda solo en esta pestaña (sessionStorage) y se cierra tras
 * unos minutos sin actividad (Ajustes → General).
 *
 * Todo esto se puede desactivar en Ajustes → Usuarios y claves: entonces no se
 * pide nada, cualquiera puede cambiarlo todo y los cambios no llevan nombre.
 * Los usuarios guardados se conservan para cuando se vuelva a activar.
 */
window.Auth = (function () {
  'use strict';

  const K_SESION = 'laminacion-sesion';
  const K_ULTIMO = 'laminacion-ultimo-usuario';
  const MIN_CLAVE = 4;
  let sesion = null; // { id, ultimo }
  let aviso = null;  // mensaje tras cierre automático

  function leerSesion() {
    try { sesion = JSON.parse(sessionStorage.getItem(K_SESION) || 'null'); } catch (_) { sesion = null; }
    comprobar(false);
  }
  function escribirSesion() {
    try {
      if (sesion) sessionStorage.setItem(K_SESION, JSON.stringify(sesion));
      else sessionStorage.removeItem(K_SESION);
    } catch (_) { /* sin almacenamiento de sesión: dura hasta recargar */ }
    Store.autor = actual() ? actual().nombre : '';
  }

  function caducada() {
    if (!sesion) return false;
    return Date.now() - sesion.ultimo > Store.ajustes().minutosSesion * 60000;
  }

  /** Cierra la sesión si ha caducado o el usuario ya no existe. */
  function comprobar(refrescar) {
    if (sesion && (caducada() || !Store.usuario(sesion.id))) {
      if (caducada()) aviso = 'La sesión se ha cerrado por inactividad.';
      sesion = null;
      escribirSesion();
      if (refrescar && window.App) App.refrescar();
      return false;
    }
    Store.autor = actual() ? actual().nombre : '';
    return !!sesion;
  }

  /** ¿Está activado el sistema de usuarios y claves? */
  const activo = () => !!Store.ajustes().usuarios;
  // Usuario ficticio que se usa con el sistema de usuarios desactivado.
  const LIBRE = Object.freeze({ id: '', nombre: '', admin: true });

  function actual() { return activo() && sesion ? Store.usuario(sesion.id) : null; }

  function entrar(u) {
    sesion = { id: u.id, ultimo: Date.now() };
    aviso = null;
    try { localStorage.setItem(K_ULTIMO, u.id); } catch (_) { /* nada */ }
    escribirSesion();
  }

  function salir() {
    sesion = null;
    escribirSesion();
    if (window.App) App.refrescar();
    UI.toast('Sesión cerrada');
  }

  // La actividad del usuario mantiene la sesión abierta.
  let tActividad = 0;
  function actividad() {
    if (!sesion || Date.now() - tActividad < 5000) return;
    tActividad = Date.now();
    if (!comprobar(true)) return;
    sesion.ultimo = Date.now();
    escribirSesion();
  }
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, actividad, true));
  setInterval(() => comprobar(true), 30000);

  /* ------------------------------------------------------------- diálogos */

  const { el } = window.UI;

  function campoClave(etiqueta, id, autocompletar) {
    return el('label', {}, etiqueta,
      el('input', { type: 'password', id, autocomplete: autocompletar || 'current-password', maxlength: '64' }));
  }

  /** Pide identificarse. Resuelve con el usuario o null si se cancela. */
  function dialogoEntrar(admin, motivo) {
    return new Promise((resolver) => {
      let resultado = null;
      const lista = Store.usuarios().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      let ultimo = null;
      try { ultimo = localStorage.getItem(K_ULTIMO); } catch (_) { /* nada */ }
      const sel = el('select', { id: 'loginUsuario' },
        lista.map((u) => el('option', { value: u.id, text: u.nombre + (u.admin ? ' (administrador)' : ''), selected: u.id === ultimo })));
      const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
      const d = UI.dialogo({
        titulo: admin ? 'Acceso de administrador' : 'Identifícate',
        form: true,
        cuerpo: [
          el('p', { class: 'muted', text: admin
            ? (motivo || 'Esta parte solo la pueden usar los administradores.') +
              (actual() && !actual().admin ? ` Has entrado como «${actual().nombre}», que no es administrador.` : '')
            : 'Para hacer cambios tienes que identificarte. Lo que cambies quedará firmado con tu nombre.' }),
          el('label', {}, 'Usuario', sel),
          campoClave('Clave', 'loginClave'),
          err,
          el('button', { type: 'button', class: 'enlace', text: 'He olvidado la clave', onclick: () => { d.close(); dialogoRecuperar(); } }),
        ],
        pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: 'Entrar' })],
        alEnviar: () => {
          const u = Store.usuario(sel.value);
          const k = document.getElementById('loginClave').value;
          if (!u || !Store.comprobarClave(u.id, k)) return UI.error(err, 'Clave incorrecta.', 'loginClave');
          if (admin && !u.admin) return UI.error(err, `«${u.nombre}» no es administrador.`, 'loginUsuario');
          entrar(u);
          resultado = u;
          d.close();
          UI.toast('Hola, ' + u.nombre);
        },
        alCerrar: () => { resolver(resultado); if (resultado && window.App) App.refrescar(); },
      });
      if (sel.value) document.getElementById('loginClave').focus();
    });
  }

  function validarClaves(err, k1, k2, campo) {
    if (k1.length < MIN_CLAVE) return UI.error(err, `La clave debe tener al menos ${MIN_CLAVE} caracteres.`, campo);
    if (k1 !== k2) return UI.error(err, 'Las dos claves no coinciden.', campo);
    return true;
  }

  function nombreLibre(nombre, excepto) {
    return !Store.usuarios().some((u) => u.id !== excepto && Util.norm(u.nombre) === Util.norm(nombre));
  }

  /** Primera vez: crear el administrador y mostrar el código de recuperación. */
  function dialogoPrimerAdmin() {
    return new Promise((resolver) => {
      let resultado = null;
      const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
      const d = UI.dialogo({
        titulo: 'Crear el primer usuario',
        form: true,
        cuerpo: [
          el('p', { text: 'Todavía no hay usuarios. Crea el tuyo: será administrador y podrá dar de alta al resto en Ajustes.' }),
          el('p', { class: 'muted', text: 'La clave sirve para firmar los cambios con tu nombre y evitar cambios por descuido. ' +
            'No es seguridad real: no uses la misma clave que en otros sitios.' }),
          el('label', {}, 'Tu nombre', el('input', { type: 'text', id: 'paNombre', maxlength: '60', autocomplete: 'name' })),
          campoClave('Clave', 'paClave', 'new-password'),
          campoClave('Repite la clave', 'paClave2', 'new-password'),
          err,
        ],
        pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: 'Crear usuario' })],
        alEnviar: () => {
          const nombre = document.getElementById('paNombre').value.trim();
          const k1 = document.getElementById('paClave').value;
          if (!nombre) return UI.error(err, 'Escribe tu nombre.', 'paNombre');
          if (!validarClaves(err, k1, document.getElementById('paClave2').value, 'paClave')) return;
          Store.autor = nombre;
          resultado = Store.anadirUsuario({ nombre, clave: k1, admin: true });
          entrar(resultado);
          d.close();
        },
        alCerrar: () => {
          if (resultado) mostrarCodigoRecuperacion(true).then(() => resolver(resultado));
          else resolver(null);
        },
      });
    });
  }

  function generarCodigo() {
    const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const n = new Uint32Array(12);
    (window.crypto || window.msCrypto).getRandomValues(n);
    const c = Array.from(n, (x) => letras[x % letras.length]).join('');
    return c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8, 12);
  }

  /** Genera y muestra un código de recuperación nuevo (sustituye al anterior). */
  function mostrarCodigoRecuperacion(primeraVez) {
    return new Promise((resolver) => {
      const codigo = generarCodigo();
      Store.setRecuperacion(codigo);
      Store.registrar('ajustes', 'edición', 'Código de recuperación generado', '');
      UI.dialogo({
        titulo: 'Código de recuperación',
        cuerpo: [
          el('p', { text: (primeraVez ? 'Usuario creado. ' : '') +
            'Apunta este código y guárdalo en un sitio seguro. Si un día ningún administrador recuerda su clave, ' +
            'con él se puede poner una clave nueva. Solo se muestra ahora.' }),
          el('p', { class: 'codigo', text: codigo }),
        ],
        pie: [el('button', { type: 'button', class: 'btn', 'data-cerrar': '', text: 'Lo he apuntado' })],
        alCerrar: () => resolver(),
      });
    });
  }

  function dialogoRecuperar() {
    const admins = Store.usuarios().filter((u) => u.admin);
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const sel = el('select', { id: 'recUsuario' }, admins.map((u) => el('option', { value: u.id, text: u.nombre })));
    const d = UI.dialogo({
      titulo: 'He olvidado la clave',
      form: true,
      cuerpo: [
        el('p', { text: 'Si no eres administrador, pide a un administrador que te ponga una clave nueva en Ajustes → Usuarios.' }),
        el('p', { class: 'muted', text: 'Un administrador puede cambiar su propia clave con el código de recuperación que se mostró al crear el primer usuario.' }),
        Store.hayRecuperacion && admins.length
          ? [
            el('label', {}, 'Administrador', sel),
            el('label', {}, 'Código de recuperación', el('input', { type: 'text', id: 'recCodigo', maxlength: '20', autocomplete: 'off', placeholder: 'XXXX-XXXX-XXXX' })),
            campoClave('Clave nueva', 'recClave', 'new-password'),
            campoClave('Repite la clave nueva', 'recClave2', 'new-password'),
          ]
          : el('p', { class: 'aviso', text: 'No hay código de recuperación guardado.' }),
        err,
      ],
      pie: [UI.botonCancelar('Cerrar'), Store.hayRecuperacion && admins.length ? el('button', { type: 'submit', class: 'btn', text: 'Cambiar clave' }) : null],
      alEnviar: () => {
        if (!Store.comprobarRecuperacion(document.getElementById('recCodigo').value)) return UI.error(err, 'El código de recuperación no es correcto.', 'recCodigo');
        const k1 = document.getElementById('recClave').value;
        if (!validarClaves(err, k1, document.getElementById('recClave2').value, 'recClave')) return;
        const u = Store.usuario(sel.value);
        Store.autor = u.nombre;
        Store.cambiarClave(u.id, k1);
        entrar(u);
        d.close();
        UI.toast('Clave cambiada. Hola, ' + u.nombre);
        if (window.App) App.refrescar();
      },
    });
  }

  /* ---------------------------------------------------------------- API */

  /**
   * Exige un usuario identificado (y administrador si se pide).
   * Resuelve con el usuario, o con null si se cancela.
   */
  async function exigir(opciones = {}) {
    if (!activo()) { Store.autor = ''; return LIBRE; }
    comprobar(false);
    const u = actual();
    if (u && (!opciones.admin || u.admin)) {
      sesion.ultimo = Date.now();
      escribirSesion();
      return u;
    }
    if (!Store.usuarios().length) return dialogoPrimerAdmin();
    return dialogoEntrar(!!opciones.admin, opciones.motivo);
  }

  /** Ejecuta fn(usuario) tras identificarse. */
  function con(fn, opciones) {
    return exigir(opciones).then((u) => (u ? fn(u) : null));
  }

  /** Bloque de la barra superior con el usuario actual. */
  function widget() {
    if (!activo()) return null;
    comprobar(false);
    const u = actual();
    if (!u) {
      return el('button', { type: 'button', class: 'btn ghost pequeno usuario', text: 'Identificarse', onclick: () => exigir() });
    }
    return el('span', { class: 'usuario' },
      el('span', { class: 'usuario-nombre', title: 'Sesión iniciada', text: '● ' + u.nombre }),
      el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Salir', onclick: salir }));
  }

  return {
    leerSesion, actual, exigir, con, salir, widget, entrar, activo,
    validarClaves, nombreLibre, mostrarCodigoRecuperacion, MIN_CLAVE,
    get aviso() { return aviso; },
    cerrarAviso() { aviso = null; },
  };
})();
