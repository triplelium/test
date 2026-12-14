/*
 * Pestaña Ajustes (solo administradores): usuarios y claves, estados y
 * subcategorías con sus colores, mesas, listas, correo, opciones generales,
 * copias de seguridad, exportaciones y registro de actividad.
 */
window.Ajustes = (function () {
  'use strict';

  const { el } = window.UI;
  const C = window.APP_CONFIG;
  const aj = { cat: null, mesas: null, avisosMesas: null, confirmado: false, importacion: null, actQ: '', actN: 100 };

  const copia = (v) => JSON.parse(JSON.stringify(v));
  const panel = (titulo, ...hijos) => el('section', { class: 'panel', id: 'aj-' + Util.slug(titulo) }, el('h2', { text: titulo }), hijos);
  const nota = (t) => el('p', { class: 'muted', text: t });

  function render(cont) {
    const u = Auth.actual();
    if (Auth.activo() && (!u || !u.admin)) {
      UI.llenar(cont,
        el('div', { class: 'vista-cab' }, el('h1', { text: 'Ajustes' })),
        el('section', { class: 'panel bloqueado' },
          el('p', { text: Store.usuarios().length
            ? 'Los ajustes solo los puede cambiar un administrador.'
            : 'Todavía no hay usuarios. Crea el primero: será el administrador.' }),
          el('button', { type: 'button', class: 'btn', text: Store.usuarios().length ? 'Entrar como administrador' : 'Crear el primer usuario', onclick: () => Auth.exigir({ admin: true }) }),
          u ? nota(`Has entrado como «${u.nombre}», que no es administrador.`) : null),
        seccionDatos());
      return;
    }
    const indice = ['Usuarios y claves', 'Estados de los motores', 'Mesas', 'Listas', 'Correo', 'General', 'Copia de seguridad', 'Registro de actividad']
      .map((t) => el('a', { href: '#/ajustes', text: t, onclick: (e) => { e.preventDefault(); const s = document.getElementById('aj-' + Util.slug(t)); if (s) s.scrollIntoView({ behavior: 'smooth' }); } }));
    UI.llenar(cont,
      el('div', { class: 'vista-cab' }, el('h1', { text: 'Ajustes' })),
      el('nav', { class: 'indice-ajustes', 'aria-label': 'Secciones de ajustes' }, indice),
      Auth.activo() ? seccionUsuarios(u) : seccionUsuariosApagado(),
      seccionEstados(),
      seccionMesas(),
      seccionListas(),
      seccionCorreo(),
      seccionGeneral(),
      seccionCopias(),
      seccionActividad(),
      seccionDatos(),
    );
  }

  /* ----------------------------------------------------------- usuarios */

  /** Con el sistema de usuarios desactivado: solo el botón para activarlo. */
  function seccionUsuariosApagado() {
    const n = Store.usuarios().length;
    return panel('Usuarios y claves',
      nota('Desactivado: no se pide usuario ni clave para hacer cambios, Ajustes está abierto y los cambios no llevan el nombre de quien los hace. ' +
        'Si más adelante la usan varias personas, actívalo: cada cambio quedará firmado y solo los administradores podrán borrar y cambiar los Ajustes.'),
      n ? nota(`Hay ${Util.plural(n, 'usuario guardado', 'usuarios guardados')} de antes; se conservan y vuelven a servir al activarlo.`) : null,
      el('div', { class: 'acciones' }, el('button', {
        type: 'button', class: 'btn secundario', text: 'Activar usuarios y claves',
        onclick: async () => {
          Store.setAjustes({ usuarios: true }, 'Usuarios y claves activados');
          // Hace falta un administrador para seguir en Ajustes: se crea o se pide ahora.
          const u = await Auth.exigir({ admin: true, motivo: 'Para activar los usuarios entra como administrador.' });
          if (!u) { Store.setAjustes({ usuarios: false }, 'Activación de usuarios cancelada'); UI.toast('No se han activado los usuarios'); return; }
          UI.toast('Usuarios y claves activados');
          App.refrescar();
        },
      })));
  }

  function seccionUsuarios(yo) {
    const lista = Store.usuarios().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const admins = lista.filter((x) => x.admin).length;
    return panel('Usuarios y claves',
      el('div', { class: 'acciones sin-margen' }, el('button', {
        type: 'button', class: 'btn ghost pequeno', text: 'Desactivar usuarios y claves',
        title: 'Deja de pedir usuario y clave; los usuarios se conservan',
        onclick: () => { Store.setAjustes({ usuarios: false }, 'Usuarios y claves desactivados'); Auth.salir(); UI.toast('Usuarios y claves desactivados'); },
      })),
      nota('Cada cambio queda firmado con el nombre del usuario que lo hace. Todos los usuarios pueden añadir, editar y resolver incidencias y añadir averías; solo los administradores pueden borrarlas y cambiar los Ajustes. ' +
        'Sin servidor no hay seguridad real: la clave evita cambios por descuido y deja constancia de quién los hizo.'),
      el('div', { class: 'tabla-wrap' }, el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {}, ['Nombre', 'Administrador', 'Alta', ''].map((t) => el('th', { text: t })))),
        el('tbody', {}, lista.map((x) => el('tr', {},
          el('td', {}, el('strong', { text: x.nombre }), x.id === yo.id ? el('span', { class: 'muted', text: ' (tú)' }) : null),
          el('td', {}, el('input', {
            type: 'checkbox', checked: x.admin, 'aria-label': 'Administrador',
            disabled: x.admin && admins <= 1,
            title: x.admin && admins <= 1 ? 'Tiene que haber al menos un administrador' : null,
            onchange: (e) => { Store.actualizarUsuario(x.id, { admin: e.target.checked }); UI.toast('Usuario actualizado'); },
          })),
          el('td', { text: Util.fmtTs(x.creado) }),
          el('td', {}, el('div', { class: 'acciones sin-margen' },
            el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Cambiar nombre', onclick: () => dlgNombre(x) }),
            el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Cambiar clave', onclick: () => dlgClave(x) }),
            x.id === yo.id || (x.admin && admins <= 1) ? null
              : UI.botonBorrar('Quitar', () => { Store.borrarUsuario(x.id); UI.toast('Usuario quitado'); }, { pequeno: true })))))))),
      el('div', { class: 'acciones' },
        el('button', { type: 'button', class: 'btn', text: '+ Añadir usuario', onclick: dlgNuevoUsuario }),
        el('button', {
          type: 'button', class: 'btn ghost', text: 'Nuevo código de recuperación',
          title: 'Genera un código nuevo; el anterior deja de valer',
          onclick: () => Auth.mostrarCodigoRecuperacion(false),
        })),
      nota('Las firmas de los cambios ya hechos guardan el nombre que tenía el usuario en ese momento.'));
  }

  function dlgNuevoUsuario() {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const nombre = el('input', { type: 'text', maxlength: '60' });
    const k1 = el('input', { type: 'password', autocomplete: 'new-password', maxlength: '64' });
    const k2 = el('input', { type: 'password', autocomplete: 'new-password', maxlength: '64' });
    const admin = el('input', { type: 'checkbox' });
    const d = UI.dialogo({
      titulo: 'Añadir usuario', form: true,
      cuerpo: [el('label', {}, 'Nombre', nombre), el('label', {}, 'Clave', k1), el('label', {}, 'Repite la clave', k2),
        el('label', { class: 'check' }, admin, 'Administrador (puede entrar en Ajustes)'), err],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: 'Añadir' })],
      alEnviar: () => {
        const n = nombre.value.trim();
        if (!n) return UI.error(err, 'Escribe el nombre.', nombre);
        if (!Auth.nombreLibre(n)) return UI.error(err, 'Ya hay un usuario con ese nombre.', nombre);
        if (!Auth.validarClaves(err, k1.value, k2.value, k1)) return;
        d.close();
        Store.anadirUsuario({ nombre: n, clave: k1.value, admin: admin.checked });
        UI.toast('Usuario añadido');
      },
    });
  }

  function dlgNombre(x) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const nombre = el('input', { type: 'text', maxlength: '60', value: x.nombre });
    const d = UI.dialogo({
      titulo: 'Cambiar nombre', form: true,
      cuerpo: [el('label', {}, 'Nombre', nombre), err],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: 'Guardar' })],
      alEnviar: () => {
        const n = nombre.value.trim();
        if (!n) return UI.error(err, 'Escribe el nombre.', nombre);
        if (!Auth.nombreLibre(n, x.id)) return UI.error(err, 'Ya hay un usuario con ese nombre.', nombre);
        d.close();
        Store.actualizarUsuario(x.id, { nombre: n });
        if (Auth.actual() && Auth.actual().id === x.id) Store.autor = n;
        UI.toast('Nombre cambiado');
      },
    });
  }

  function dlgClave(x) {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const k1 = el('input', { type: 'password', autocomplete: 'new-password', maxlength: '64' });
    const k2 = el('input', { type: 'password', autocomplete: 'new-password', maxlength: '64' });
    const d = UI.dialogo({
      titulo: 'Cambiar clave de ' + x.nombre, form: true,
      cuerpo: [el('label', {}, 'Clave nueva', k1), el('label', {}, 'Repite la clave nueva', k2), err],
      pie: [UI.botonCancelar(), el('button', { type: 'submit', class: 'btn', text: 'Cambiar clave' })],
      alEnviar: () => {
        if (!Auth.validarClaves(err, k1.value, k2.value, k1)) return;
        d.close();
        Store.cambiarClave(x.id, k1.value);
        UI.toast('Clave cambiada');
      },
    });
  }

  /* ------------------------------------------------------------ estados */

  function seccionEstados() {
    if (!aj.cat) aj.cat = copia(Store.categorias());
    const b = aj.cat;
    const cambiado = JSON.stringify(b) !== JSON.stringify(Store.categorias());
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const re = () => App.refrescar();

    const filaColor = (obj, opcional) => {
      const inColor = el('input', {
        type: 'color', value: obj.color || '#888888', 'aria-label': 'Color', disabled: opcional && !obj.color,
        oninput: (e) => { obj.color = e.target.value; pintarMuestra(); },
        onchange: re,
      });
      const muestra = el('span', { class: 'muestra-color' });
      function pintarMuestra() { UI.llenar(muestra, UI.insignia('Aa 12', obj.color || '#888888')); }
      pintarMuestra();
      if (!opcional) return el('span', { class: 'color-campo' }, inColor, muestra);
      return el('span', { class: 'color-campo' },
        el('label', { class: 'check pequeno' },
          el('input', {
            type: 'checkbox', checked: !!obj.color,
            onchange: (e) => { obj.color = e.target.checked ? (inColor.value || '#888888') : ''; re(); },
          }), 'Color propio'),
        obj.color ? [inColor, muestra] : el('span', { class: 'muted pequeno', text: 'usa el del estado' }));
    };

    const bloques = b.map((c, i) => {
      const base = i === 0;
      const usos = Store.usosCategoria(c.id);
      return el('div', { class: 'estado-bloque' },
        el('div', { class: 'estado-fila' },
          el('input', { type: 'text', value: c.nombre, maxlength: '60', 'aria-label': 'Nombre del estado', class: 'in-nombre', oninput: (e) => { c.nombre = e.target.value; } }),
          filaColor(c, false),
          base ? el('span', { class: 'muted pequeno', text: 'Estado normal (sin incidencias). No se puede quitar.' })
            : el('span', { class: 'acciones sin-margen' },
              el('button', { type: 'button', class: 'btn ghost icono', title: 'Menos grave', 'aria-label': 'Subir (menos grave)', text: '↑', disabled: i <= 1, onclick: () => { [b[i - 1], b[i]] = [b[i], b[i - 1]]; re(); } }),
              el('button', { type: 'button', class: 'btn ghost icono', title: 'Más grave', 'aria-label': 'Bajar (más grave)', text: '↓', disabled: i === b.length - 1, onclick: () => { [b[i + 1], b[i]] = [b[i], b[i + 1]]; re(); } }),
              usos && Store.categoria(c.id)
                ? el('span', { class: 'muted pequeno', title: 'Para quitarlo, cambia antes de estado esas incidencias', text: `${Util.plural(usos, 'incidencia', 'incidencias')}: no se puede quitar` })
                : UI.botonBorrar('Quitar', () => { b.splice(i, 1); re(); }, { pequeno: true }))),
        base ? null : el('label', { class: 'check-linea pequeno' },
          el('input', { type: 'checkbox', checked: !!c.checks, onchange: (e) => { c.checks = e.target.checked; re(); } }),
          ' Pedir si el motor está desconectado / desacoplado'),
        base ? null : el('div', { class: 'subcats' },
          el('span', { class: 'campo-nombre', text: 'Subcategorías' }),
          c.sub.length ? el('ul', {}, c.sub.map((s, j) => {
            const usosSub = Store.categoria(c.id) && Store.subcategoria(c.id, s.id) ? Store.usosCategoria(c.id, s.id) : 0;
            return el('li', { class: 'estado-fila' },
              el('input', { type: 'text', value: s.nombre, maxlength: '60', 'aria-label': 'Nombre de la subcategoría', class: 'in-nombre', oninput: (e) => { s.nombre = e.target.value; } }),
              filaColor(s, true),
              UI.botonBorrar('Quitar', () => { c.sub.splice(j, 1); re(); }, {
                pequeno: true,
                textoArmado: usosSub ? `¿Seguro? ${Util.plural(usosSub, 'incidencia queda', 'incidencias quedan')} sin subcategoría` : '¿Seguro?',
              }));
          })) : el('p', { class: 'muted pequeno', text: 'Sin subcategorías.' }),
          el('button', { type: 'button', class: 'btn ghost pequeno', text: '+ Subcategoría', onclick: () => { c.sub.push({ id: 'sub-' + Util.uid(), nombre: '', color: '' }); re(); } })));
    });

    return panel('Estados de los motores',
      nota('Ordenados de menos a más grave: un motor con varias incidencias activas toma el color de la más grave. ' +
        'Cada subcategoría puede tener su propio color o usar el de su estado. El texto de los cuadros se pone en blanco o negro según el color, para que se lea bien.'),
      bloques,
      err,
      cambiado ? el('p', { class: 'aviso pequeno', text: 'Hay cambios sin guardar.' }) : null,
      el('div', { class: 'acciones' },
        el('button', {
          type: 'button', class: 'btn', text: 'Guardar estados', disabled: !cambiado,
          onclick: () => {
            const nombres = new Set();
            for (const c of b) {
              if (!c.nombre.trim()) return UI.error(err, 'Hay un estado sin nombre.');
              if (nombres.has(Util.norm(c.nombre))) return UI.error(err, `El estado «${c.nombre.trim()}» está repetido.`);
              nombres.add(Util.norm(c.nombre));
              const subs = new Set();
              for (const s of c.sub) {
                if (!s.nombre.trim()) return UI.error(err, `Hay una subcategoría sin nombre en «${c.nombre.trim()}».`);
                if (subs.has(Util.norm(s.nombre))) return UI.error(err, `La subcategoría «${s.nombre.trim()}» está repetida en «${c.nombre.trim()}».`);
                subs.add(Util.norm(s.nombre));
              }
            }
            // Subcategorías quitadas que estaban en uso: las incidencias se quedan sin subcategoría.
            for (const c of Store.categorias()) {
              const nueva = b.find((x) => x.id === c.id);
              for (const s of c.sub) if (!nueva || !nueva.sub.some((y) => y.id === s.id)) Store.quitarSubDeIncidencias(c.id, s.id);
            }
            const lista = b.map((c) => ({ id: c.id, nombre: c.nombre.trim(), color: c.color, checks: !!c.checks, sub: c.sub.map((s) => ({ id: s.id, nombre: s.nombre.trim(), color: s.color })) }));
            aj.cat = null;
            Store.setCategorias(lista);
            UI.toast('Estados guardados');
          },
        }),
        el('button', { type: 'button', class: 'btn ghost', text: '+ Añadir estado', onclick: () => { b.push({ id: 'cat-' + Util.uid(), nombre: '', color: '#6a1b9a', checks: false, sub: [] }); re(); } }),
        el('button', { type: 'button', class: 'btn ghost', text: 'Descartar cambios', disabled: !cambiado, onclick: () => { aj.cat = null; re(); } }),
        el('button', {
          type: 'button', class: 'btn ghost', text: 'Valores por defecto', title: 'Carga los estados de js/config.js (hay que guardar después)',
          onclick: () => {
            const def = copia(C.categorias);
            // Conserva los estados en uso que no estén en los valores por defecto.
            for (const c of Store.categorias()) if (!def.some((d) => d.id === c.id) && Store.usosCategoria(c.id)) def.push(copia(c));
            aj.cat = def;
            re();
          },
        })));
  }

  /* -------------------------------------------------------------- mesas */

  function seccionMesas() {
    if (!aj.mesas) aj.mesas = Store.mesas().map((m) => ({ ...m }));
    const cajaAvisos = el('div', { class: 'aviso', hidden: !aj.avisosMesas });
    const cajaError = el('p', { class: 'form-error', hidden: true });
    const btnGuardar = el('button', { type: 'button', class: 'btn', text: aj.confirmado ? 'Guardar igualmente' : 'Guardar mesas' });
    if (aj.avisosMesas) pintarAvisos();

    function pintarAvisos() {
      UI.llenar(cajaAvisos,
        el('strong', { text: 'Atención: hay motores con incidencias que quedarían fuera.' }),
        el('ul', {}, aj.avisosMesas.map((t) => el('li', { text: t }))),
        el('p', { text: 'Los datos no se borran: siguen guardados y vuelven a verse si recuperas la mesa o el número de motores. Pulsa «Guardar igualmente» para continuar.' }));
      cajaAvisos.hidden = false;
    }
    function cambio() {
      if (aj.avisosMesas || aj.confirmado) {
        aj.avisosMesas = null; aj.confirmado = false; cajaAvisos.hidden = true; btnGuardar.textContent = 'Guardar mesas';
      }
      cajaError.hidden = true;
    }

    // Mueve una mesa a otra posición (la fila movida queda resaltada y con el foco).
    function mover(desde, hasta) {
      if (hasta < 0 || hasta >= aj.mesas.length || hasta === desde) return;
      const [m] = aj.mesas.splice(desde, 1);
      aj.mesas.splice(hasta, 0, m);
      aj.mesaMovida = m.id;
      cambio();
      App.refrescar();
    }
    function insertarDebajo(i) {
      const nueva = { id: 'mesa-' + Util.uid(), nombre: '', motores: 10, inicio: 1 };
      aj.mesas.splice(i + 1, 0, nueva);
      aj.mesaMovida = nueva.id;
      cambio();
      App.refrescar();
      const inp = document.getElementById('mesa-nombre-' + nueva.id);
      if (inp) inp.focus();
    }
    const textoRango = (m) => (Number.isInteger(m.motores) && m.motores > 0
      ? ` del ${Store.primerMotor(m)} al ${Store.ultimoMotor(m)}` : '');
    function rango(m) { const s = document.getElementById('mesa-rango-' + m.id); if (s) s.textContent = textoRango(m); }
    const movida = aj.mesaMovida;
    aj.mesaMovida = null;

    const filas = aj.mesas.map((m, i) => el('tr', { class: m.id === movida ? 'fila-movida' : '' },
      el('td', {}, el('input', { type: 'text', id: 'mesa-nombre-' + m.id, placeholder: 'Nombre de la mesa', value: m.nombre, 'aria-label': `Nombre de la mesa ${i + 1}`, class: 'in-nombre', oninput: (e) => { m.nombre = e.target.value; cambio(); } })),
      el('td', {}, el('input', {
        type: 'number', min: '1', max: String(C.maxMotoresPorMesa), step: '1', value: String(m.motores),
        'aria-label': `Número de motores de la mesa ${i + 1}`, class: 'in-num',
        oninput: (e) => { m.motores = e.target.value === '' ? NaN : Number(e.target.value); cambio(); rango(m); },
        id: 'mesa-num-' + m.id,
      })),
      el('td', {}, el('select', {
        id: 'mesa-inicio-' + m.id, class: 'in-inicio', 'aria-label': `Primer motor de la mesa ${i + 1}`,
        onchange: (e) => { m.inicio = Number(e.target.value); cambio(); rango(m); },
      }, [0, 1].map((v) => el('option', { value: String(v), text: String(v), selected: (m.inicio === 0 ? 0 : 1) === v }))),
      el('span', { class: 'muted pequeno', id: 'mesa-rango-' + m.id, text: textoRango(m) })),
      el('td', {}, el('span', { class: 'acciones sin-margen' },
        el('button', { type: 'button', id: 'mesa-sub-' + m.id, class: 'btn ghost pequeno', title: 'Subir una posición', text: '↑ Subir', disabled: i === 0, onclick: () => mover(i, i - 1) }),
        el('button', { type: 'button', id: 'mesa-baj-' + m.id, class: 'btn ghost pequeno', title: 'Bajar una posición', text: '↓ Bajar', disabled: i === aj.mesas.length - 1, onclick: () => mover(i, i + 1) }),
        el('button', { type: 'button', class: 'btn ghost pequeno', title: 'Añade una mesa nueva justo debajo de esta', text: '+ Mesa debajo', onclick: () => insertarDebajo(i) }),
        UI.botonBorrar('Quitar', () => { aj.mesas.splice(i, 1); aj.avisosMesas = null; aj.confirmado = false; App.refrescar(); }, { pequeno: true })))));

    btnGuardar.addEventListener('click', () => {
      const b = aj.mesas;
      const nombres = new Set();
      for (const [i, m] of b.entries()) {
        const n = (m.nombre || '').trim();
        if (!n) return error(`La mesa ${i + 1} no tiene nombre.`);
        if (nombres.has(Util.norm(n))) return error(`El nombre «${n}» está repetido.`);
        nombres.add(Util.norm(n));
        if (!Number.isInteger(m.motores) || m.motores < 1 || m.motores > C.maxMotoresPorMesa) {
          return error(`«${n}»: el número de motores debe ser un entero entre 1 y ${C.maxMotoresPorMesa}.`);
        }
      }
      if (!b.length) return error('Tiene que haber al menos una mesa.');
      if (!aj.confirmado) {
        const avisos = [];
        for (const orig of Store.mesas()) {
          const nueva = b.find((m) => m.id === orig.id);
          if (!nueva) {
            if (Store.mesaTieneDatos(orig.id)) avisos.push(`«${orig.nombre}» se quita y tiene incidencias registradas.`);
          } else {
            const fuera = Store.numerosMotor(orig).filter((n) => !Store.motorEnMesa(nueva, n) && Store.motorTieneDatos(orig.id, n));
            if (fuera.length) {
              avisos.push(`«${orig.nombre}»: ${fuera.length === 1 ? 'el motor' : 'los motores'} ${fuera.join(', ')} ` +
                `${fuera.length === 1 ? 'tiene incidencias y quedaría' : 'tienen incidencias y quedarían'} fuera ` +
                `con los motores ${Store.primerMotor(nueva)} a ${Store.ultimoMotor(nueva)}.`);
            }
          }
        }
        if (avisos.length) {
          aj.avisosMesas = avisos; aj.confirmado = true; btnGuardar.textContent = 'Guardar igualmente'; pintarAvisos();
          return;
        }
      }
      const lista = b.map((m) => ({ id: m.id, nombre: m.nombre.trim(), motores: m.motores, inicio: m.inicio === 0 ? 0 : 1 }));
      aj.mesas = null; aj.avisosMesas = null; aj.confirmado = false;
      Store.setMesas(lista);
      UI.toast('Mesas guardadas');
    });
    function error(msg) { cajaError.textContent = msg; cajaError.hidden = false; }

    const sinGuardar = JSON.stringify(aj.mesas) !== JSON.stringify(Store.mesas());
    return panel('Mesas',
      nota('Nombre, número de motores, número del primer motor (0 o 1) y orden en que aparecen en la pantalla principal. Para cambiar el orden usa «Subir» / «Bajar»; ' +
        'con «+ Mesa debajo» añades una mesa nueva entre dos sin mover las demás. Los cambios no se aplican hasta pulsar «Guardar mesas».'),
      el('div', { class: 'tabla-wrap' }, el('table', { class: 'tabla tabla-mesas' },
        el('thead', {}, el('tr', {}, el('th', { text: 'Nombre' }), el('th', { text: 'Motores' }), el('th', { text: 'Empieza en' }), el('th', { text: 'Orden' }))),
        el('tbody', {}, filas))),
      cajaAvisos, cajaError,
      sinGuardar ? el('p', { class: 'aviso pequeno', text: 'Hay cambios sin guardar.' }) : null,
      el('div', { class: 'acciones' },
        btnGuardar,
        el('button', { type: 'button', class: 'btn ghost', text: '+ Añadir mesa al final', onclick: () => insertarDebajo(aj.mesas.length - 1) }),
        el('button', { type: 'button', class: 'btn ghost', text: 'Descartar cambios', onclick: () => { aj.mesas = null; aj.avisosMesas = null; aj.confirmado = false; App.refrescar(); } }),
        el('button', { type: 'button', class: 'btn ghost', text: 'Valores por defecto', title: 'Carga la lista de mesas de js/config.js (hay que guardar después)', onclick: () => { aj.mesas = C.mesas.map((m) => ({ ...m })); aj.avisosMesas = null; aj.confirmado = false; App.refrescar(); } })));
  }

  /* -------------------------------------------------------------- listas */

  function seccionListas() {
    const aLineas = (v) => {
      const out = [];
      for (const t of v.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) if (!out.some((x) => Util.norm(x) === Util.norm(t))) out.push(t);
      return out;
    };
    const tipos = el('textarea', { rows: '7', value: Store.ajustes().tiposAveria.join('\n'), 'aria-label': 'Tipos de avería, uno por línea' });
    const unidades = el('textarea', { rows: '7', value: Store.ajustes().unidades.join('\n'), 'aria-label': 'Unidades del almacén, una por línea' });
    return panel('Listas',
      el('div', { class: 'rejilla-form' },
        el('label', {}, 'Tipos de avería (uno por línea)', tipos),
        el('label', {}, 'Unidades sugeridas en el Almacén (una por línea)', unidades)),
      nota('Las averías ya registradas conservan su tipo aunque lo quites de la lista.'),
      el('div', { class: 'acciones' }, el('button', {
        type: 'button', class: 'btn', text: 'Guardar listas',
        onclick: () => {
          const t = aLineas(tipos.value);
          if (!t.length) { UI.toast('Tiene que haber al menos un tipo de avería'); return; }
          Store.setUnidades(aLineas(unidades.value));
          Store.setTiposAveria(t);
          UI.toast('Listas guardadas');
        },
      })));
  }

  /* -------------------------------------------------------------- correo */

  function seccionCorreo() {
    const dest = copia(Store.ajustes().destinatarios);
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const cuerpo = el('tbody');
    function pintar() {
      UI.llenar(cuerpo, dest.map((d, i) => el('tr', {},
        el('td', {}, el('input', { type: 'text', value: d.nombre, 'aria-label': 'Nombre', maxlength: '60', oninput: (e) => { d.nombre = e.target.value; } })),
        el('td', {}, el('input', { type: 'email', value: d.email, 'aria-label': 'Correo', placeholder: 'nombre@empresa.com', oninput: (e) => { d.email = e.target.value; } })),
        el('td', {}, el('input', { type: 'radio', name: 'dest-pred', checked: d.predeterminado, 'aria-label': 'Predeterminado', onchange: () => { dest.forEach((x) => { x.predeterminado = x === d; }); } })),
        el('td', {}, el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Quitar', onclick: () => { dest.splice(i, 1); pintar(); } })))));
    }
    pintar();
    const firma = el('textarea', { rows: '3', value: Store.ajustes().firma, placeholder: 'Si lo dejas vacío: «Un saludo,» y tu nombre de usuario' });
    const modo = el('select', {},
      el('option', { value: 'web', text: 'Outlook web (navegador)' }),
      el('option', { value: 'escritorio', text: 'Aplicación de correo del equipo (Outlook de escritorio)' }));
    modo.value = Store.ajustes().correoModo;
    const web = el('input', { type: 'url', value: Store.ajustes().correoWeb, placeholder: C.correoWeb });
    return panel('Correo',
      nota('Destinatarios que aparecen al preparar un correo. El predeterminado sale el primero.'),
      el('div', { class: 'tabla-wrap' }, el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {}, ['Nombre', 'Correo', 'Predeterminado', ''].map((t) => el('th', { text: t })))), cuerpo)),
      el('div', { class: 'acciones' }, el('button', { type: 'button', class: 'btn ghost pequeno', text: '+ Añadir destinatario', onclick: () => { dest.push({ id: Util.uid(), nombre: '', email: '', predeterminado: !dest.length }); pintar(); } })),
      el('label', {}, 'Despedida y firma', firma),
      el('label', {}, 'Abrir los correos en', modo),
      el('label', {}, 'Dirección de Outlook web para correo nuevo', web),
      nota('Normalmente no hace falta cambiarla. Si tu empresa usa otra dirección (por ejemplo outlook.office.com), cámbiala aquí.'),
      err,
      el('div', { class: 'acciones' }, el('button', {
        type: 'button', class: 'btn', text: 'Guardar correo',
        onclick: () => {
          const lista = dest.map((d) => ({ id: d.id, nombre: d.nombre.trim(), email: d.email.trim(), predeterminado: !!d.predeterminado }))
            .filter((d) => d.nombre || d.email);
          const malo = lista.find((d) => d.email && !Util.esEmail(d.email));
          if (malo) return UI.error(err, `El correo «${malo.email}» no es válido.`);
          if (lista.some((d) => !d.nombre)) return UI.error(err, 'Pon un nombre a cada destinatario.');
          if (lista.length && !lista.some((d) => d.predeterminado)) lista[0].predeterminado = true;
          const url = web.value.trim() || C.correoWeb;
          if (!/^https:\/\/\S+$/i.test(url)) return UI.error(err, 'La dirección de Outlook web debe empezar por https://', web);
          err.hidden = true;
          Store.setAjustes({ destinatarios: lista, firma: firma.value, correoModo: modo.value, correoWeb: url }, 'Ajustes de correo cambiados');
          UI.toast('Ajustes de correo guardados');
        },
      })));
  }

  /* ------------------------------------------------------------- general */

  function seccionGeneral() {
    const a = Store.ajustes();
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const titulo = el('input', { type: 'text', value: a.titulo, maxlength: '60' });
    const minutos = el('input', { type: 'number', min: '1', max: '720', step: '1', value: String(a.minutosSesion) });
    const dias = el('input', { type: 'number', min: '1', max: '365', step: '1', value: String(a.diasAvisoCopia) });
    const sp = el('input', { type: 'url', value: a.sharePointBusqueda, placeholder: 'https://…/search.aspx?q=' });
    return panel('General',
      el('div', { class: 'rejilla-form' },
        el('label', {}, 'Título de la aplicación (pestaña del navegador)', titulo),
        Auth.activo() ? el('label', {}, 'Cerrar la sesión tras (minutos sin actividad)', minutos) : null,
        el('label', {}, 'Avisar de copia de seguridad cada (días)', dias),
        el('label', {}, 'Búsqueda de SharePoint (se añade el texto buscado)', sp)),
      err,
      el('div', { class: 'acciones' }, el('button', {
        type: 'button', class: 'btn', text: 'Guardar',
        onclick: () => {
          const m = Number(minutos.value), d = Number(dias.value);
          if (!titulo.value.trim()) return UI.error(err, 'Escribe un título.', titulo);
          if (!Number.isInteger(m) || m < 1 || m > 720) return UI.error(err, 'Los minutos de sesión deben estar entre 1 y 720.', minutos);
          if (!Number.isInteger(d) || d < 1 || d > 365) return UI.error(err, 'Los días deben estar entre 1 y 365.', dias);
          if (sp.value.trim() && !Util.esEnlace(sp.value)) return UI.error(err, 'La dirección de SharePoint debe empezar por https://', sp);
          err.hidden = true;
          Store.setAjustes({ titulo: titulo.value.trim(), minutosSesion: m, diasAvisoCopia: d, sharePointBusqueda: sp.value.trim() });
          UI.toast('Ajustes guardados');
        },
      })));
  }

  /* -------------------------------------------------------------- copias */

  function seccionCopias() {
    const u = Store.meta.ultimaCopia;
    const input = el('input', {
      type: 'file', accept: '.json,application/json', class: 'oculto',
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
      UI.armar(btn, 'Sustituir los datos actuales', () => {
        const r = Store.importar(imp.datos);
        aj.importacion = null; aj.mesas = null; aj.cat = null;
        Auth.leerSesion();
        if (r.ok) UI.toast('Datos restaurados desde la copia');
        App.refrescar();
      }, '¿Seguro? Se perderán los datos actuales');
      panelImport = el('div', { class: 'aviso' },
        el('strong', { text: `Copia válida: ${imp.nombre}` }),
        el('ul', {},
          imp.exportado ? el('li', { text: 'Hecha el ' + Util.fmtTs(Date.parse(imp.exportado)) }) : null,
          imp.migrado ? el('li', { text: 'Es de la versión anterior: se convertirá al formato nuevo.' }) : null,
          el('li', { text: `${imp.mesas} mesas` }),
          el('li', { text: `${imp.activas} incidencias activas y ${imp.resueltas} resueltas` }),
          el('li', { text: `${imp.averias} averías` }),
          el('li', { text: `${imp.almacen} líneas de almacén` }),
          el('li', { text: `${imp.acotados} acotados con ${imp.acotadoMotores} motores` }),
          el('li', { text: `${imp.usuarios} usuarios` + (imp.usuarios ? ' (con sus claves)' : ' — tendrás que crear el primero otra vez') })),
        el('p', { text: 'Al restaurar se sustituyen TODOS los datos actuales de este navegador, usuarios incluidos. Si no estás seguro, descarga antes una copia de los datos actuales.' }),
        el('div', { class: 'acciones' }, btn,
          el('button', { type: 'button', class: 'btn ghost', text: 'Cancelar', onclick: () => { aj.importacion = null; App.refrescar(); } })));
    } else if (imp) {
      panelImport = el('div', { class: 'aviso peligro', role: 'alert' },
        el('strong', { text: `No se puede restaurar «${imp.nombre}». No se ha cambiado nada.` }),
        el('ul', {}, imp.errores.map((t) => el('li', { text: t }))),
        el('button', { type: 'button', class: 'btn ghost pequeno', text: 'Cerrar', onclick: () => { aj.importacion = null; App.refrescar(); } }));
    }

    const csv = (texto, vacio, f) => el('button', { type: 'button', class: 'btn ghost', text: texto, onclick: () => { if (vacio()) { UI.toast('No hay datos que exportar'); return; } f(); UI.toast('Archivo descargado'); } });

    return panel('Copia de seguridad',
      el('p', { text: u ? `Última copia descargada: ${Util.fmtTs(u)}.` : 'Todavía no se ha descargado ninguna copia.' }),
      nota('Los datos solo están en este navegador. Descarga una copia periódicamente y guárdala en una carpeta de red o en SharePoint. ' +
        'También sirve para pasar los datos a otro PC o navegador. Las copias de la versión anterior se pueden restaurar.'),
      el('div', { class: 'acciones' },
        el('button', { type: 'button', class: 'btn', text: 'Descargar copia (.json)', onclick: App.descargarCopia }),
        el('button', { type: 'button', class: 'btn ghost', text: 'Restaurar desde copia (.json)…', onclick: () => input.click() }),
        input),
      panelImport,
      el('h3', { text: 'Exportar a Excel (CSV)' }),
      el('div', { class: 'acciones' },
        csv('Averías', () => !Store.averias().length, Averias.exportarCSV),
        csv('Incidencias de motores', () => !Store.incidencias().length, exportarIncidencias),
        csv('Almacén', () => !Store.almacen().length, Almacen.exportarCSV),
        csv('Acotados', () => !Store.acotadoMotores().length, Acotados.exportarCSV)));
  }

  function exportarIncidencias() {
    const lista = Store.incidencias().slice().sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
    UI.descargarCSV(`incidencias-${Util.hoyISO()}.csv`,
      ['Mesa', 'Motor', 'Estado', 'Subcategoría', 'Descripción', 'Inicio', 'Fin', 'Activa', 'Desconectado', 'Desacoplado', 'Notas', 'Reparación', 'Creada por', 'Modificada por', 'Resuelta por'],
      lista.map((x) => {
        const m = Store.mesa(x.mesaId), c = Store.categoria(x.categoriaId), s = Store.subcategoria(x.categoriaId, x.subId);
        return [m ? m.nombre : x.mesaId, x.motor, c ? c.nombre : x.categoriaId, s ? s.nombre : '', x.descripcion,
          Util.fmt(x.fechaInicio), x.fechaFin ? Util.fmt(x.fechaFin) : '', x.fechaFin ? 'No' : 'Sí',
          Store.pideChecks(x) ? (x.desconectado ? 'Sí' : 'No') : '', Store.pideChecks(x) ? (x.desacoplado ? 'Sí' : 'No') : '', x.notas, x.notasReparacion,
          x.creadoPor, x.modificadoPor, x.cerradoPor];
      }));
  }

  /* ----------------------------------------------------------- actividad */

  const AMBITOS = { incidencia: 'Motores', averia: 'Averías', almacen: 'Almacén', acotado: 'Acotado', presion: 'Presiones', ajustes: 'Ajustes', correo: 'Correo' };

  function seccionActividad() {
    const destino = el('div', { class: 'tabla-wrap' });
    const mas = el('div', { class: 'acciones' });
    function pintar() {
      const palabras = Util.norm(aj.actQ).split(/\s+/).filter(Boolean);
      const todas = Store.actividad().slice().reverse().filter((a) => {
        if (!palabras.length) return true;
        const t = Util.norm([Util.fmtTsHora(a.ts), a.usuario, AMBITOS[a.ambito] || a.ambito, a.accion, a.texto].join(' '));
        return palabras.every((p) => t.includes(p));
      });
      const lista = todas.slice(0, aj.actN);
      UI.llenar(destino, lista.length ? el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {}, ['Fecha', 'Usuario', 'Dónde', 'Qué', 'Detalle'].map((t) => el('th', { text: t })))),
        el('tbody', {}, lista.map((a) => el('tr', {},
          el('td', { class: 'nowrap', text: Util.fmtTsHora(a.ts) }),
          el('td', { text: a.usuario || '—' }),
          el('td', { text: AMBITOS[a.ambito] || a.ambito }),
          el('td', { text: a.accion }),
          el('td', { class: 'texto', text: a.texto })))))
        : el('p', { class: 'vacio', text: 'No hay actividad que coincida.' }));
      UI.llenar(mas, todas.length > lista.length
        ? el('button', { type: 'button', class: 'btn ghost pequeno', text: `Ver más (${todas.length - lista.length} restantes)`, onclick: () => { aj.actN += 200; pintar(); } })
        : null);
    }
    pintar();
    return panel('Registro de actividad',
      nota('Quién hizo cada cambio y cuándo (se guardan los últimos 5000).'),
      el('div', { class: 'filtros' },
        el('input', { type: 'search', class: 'buscar-corto', placeholder: 'Buscar por usuario, fecha (dd/mm/aaaa), texto…', 'aria-label': 'Buscar en la actividad', value: aj.actQ, oninput: (e) => { aj.actQ = e.target.value; aj.actN = 100; pintar(); } }),
        el('button', {
          type: 'button', class: 'btn ghost', text: 'Exportar a CSV',
          onclick: () => UI.descargarCSV(`actividad-${Util.hoyISO()}.csv`, ['Fecha', 'Usuario', 'Dónde', 'Qué', 'Detalle'],
            Store.actividad().slice().reverse().map((a) => [Util.fmtTsHora(a.ts), a.usuario, AMBITOS[a.ambito] || a.ambito, a.accion, a.texto])),
        })),
      destino, mas);
  }

  /* --------------------------------------------------------------- datos */

  function seccionDatos() {
    let tam = '—';
    try {
      const raw = localStorage.getItem(C.storageKey);
      if (raw) tam = (raw.length / 1024).toFixed(1) + ' KB';
    } catch (_) { /* sin acceso */ }
    const motores = Store.mesas().reduce((s, m) => s + m.motores, 0);
    return el('section', { class: 'panel' },
      el('h2', { text: 'Datos guardados' }),
      el('ul', {},
        el('li', { text: `${Store.mesas().length} mesas y ${motores} motores` }),
        el('li', { text: `${Store.incidencias().filter(Store.activa).length} incidencias activas y ${Store.incidencias().filter((x) => !Store.activa(x)).length} resueltas` }),
        el('li', { text: Util.plural(Store.averias().length, 'avería registrada', 'averías registradas') }),
        el('li', { text: `${Store.almacen().length} líneas de almacén (${Store.almacen().filter((x) => !x.recibido).length} pendientes)` }),
        el('li', { text: `${Store.acotados().length} acotados con ${Store.acotadoMotores().length} motores` }),
        el('li', { text: Util.plural(Store.usuarios().length, 'usuario', 'usuarios') }),
        el('li', { text: `Tamaño en el navegador: ${tam}` })),
      nota('Se guardan en el almacenamiento local de este navegador y este usuario de Windows. ' +
        'Otro navegador u otro PC no verá estos datos: usa la copia de seguridad para pasarlos.'));
  }

  /** Descarta borradores (al restaurar datos, por ejemplo). */
  function reiniciar() { aj.cat = null; aj.mesas = null; aj.avisosMesas = null; aj.confirmado = false; }

  return { render, reiniciar };
})();
