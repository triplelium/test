/*
 * Datos de la aplicación: utilidades (Util) y almacén de datos (Store).
 * Todo se guarda en localStorage como un único JSON.
 *
 * Versión 2 de los datos. Al abrir por primera vez esta versión se leen y
 * convierten los datos de la versión 1 (que se dejan intactos como respaldo).
 */
(function () {
  'use strict';

  const C = window.APP_CONFIG;
  const APP_ID = 'laminacion-motores';
  const VERSION = 2;
  const DIA_MS = 86400000;
  const MAX_ACTIVIDAD = 5000;

  /* ---------------------------------------------------------------- Util */

  const STOPWORDS = new Set((
    'de la el los las un una unos unas y o u e en con sin por para del al que se no es son esta este ' +
    'estan esto eso muy mas pero lo le les su sus como cuando hay ha han tras desde entre sobre ' +
    'hasta ya otra otro motor motores mesa ni si fue era tiene tenia hace'
  ).split(' '));

  const pad = (n) => String(n).padStart(2, '0');
  const isoDe = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

  /* SHA-256 (para no guardar las claves tal cual). Las constantes se calculan. */
  const SHA = (function () {
    const primos = [];
    for (let n = 2; primos.length < 64; n++) {
      let p = true;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; }
      if (p) primos.push(n);
    }
    const frac = (x) => ((x - Math.floor(x)) * 4294967296) >>> 0;
    return { K: primos.map((p) => frac(Math.cbrt(p))), H: primos.slice(0, 8).map((p) => frac(Math.sqrt(p))) };
  })();

  function sha256(texto) {
    const ror = (x, n) => (x >>> n) | (x << (32 - n));
    const bytes = new TextEncoder().encode(String(texto));
    const l = bytes.length;
    const total = ((l + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total);
    m.set(bytes);
    m[l] = 0x80;
    const dv = new DataView(m.buffer);
    const bits = l * 8;
    dv.setUint32(total - 8, Math.floor(bits / 4294967296));
    dv.setUint32(total - 4, bits >>> 0);
    const w = new Uint32Array(64);
    let H = SHA.H.slice();
    for (let i = 0; i < total; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4);
      for (let t = 16; t < 64; t++) {
        const x = w[t - 15], y = w[t - 2];
        w[t] = (w[t - 16] + (ror(x, 7) ^ ror(x, 18) ^ (x >>> 3)) + w[t - 7] + (ror(y, 17) ^ ror(y, 19) ^ (y >>> 10))) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + SHA.K[t] + w[t]) | 0;
        const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H = [H[0] + a, H[1] + b, H[2] + c, H[3] + d, H[4] + e, H[5] + f, H[6] + g, H[7] + h].map((v) => v | 0);
    }
    return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  const Util = {
    hoyISO() { return isoDe(new Date()); },
    isoDeTs(ts) { return ts ? isoDe(new Date(ts)) : ''; },
    esFechaISO(s) {
      if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
      const d = new Date(s + 'T00:00:00');
      return !isNaN(d) && d.getFullYear() === +s.slice(0, 4) && d.getMonth() + 1 === +s.slice(5, 7) && d.getDate() === +s.slice(8, 10);
    },
    /** 'aaaa-mm-dd' -> 'dd/mm/aaaa' */
    fmt(iso) {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
      return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
    },
    /** Marca de tiempo (ms) -> 'dd/mm/aaaa' */
    fmtTs(ts) { return ts ? Util.fmt(isoDe(new Date(ts))) : '—'; },
    /** Marca de tiempo (ms) -> 'dd/mm/aaaa hh:mm' */
    fmtTsHora(ts) {
      if (!ts) return '—';
      const d = new Date(ts);
      return Util.fmt(isoDe(d)) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    },
    /** Días completos entre dos fechas ISO (b por defecto hoy). */
    dias(isoA, isoB) {
      if (!Util.esFechaISO(isoA)) return null;
      const a = new Date(isoA + 'T00:00:00');
      const b = new Date((isoB && Util.esFechaISO(isoB) ? isoB : Util.hoyISO()) + 'T00:00:00');
      return Math.round((b - a) / DIA_MS);
    },
    /** Suma días a una fecha ISO (por defecto hoy). */
    sumarDias(iso, dias) {
      const d = iso && Util.esFechaISO(iso) ? new Date(iso + 'T00:00:00') : new Date();
      d.setDate(d.getDate() + dias);
      return isoDe(d);
    },
    /** Minúsculas y sin acentos, para buscar. */
    norm(s) {
      return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    },
    escapeHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },
    uid() {
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    },
    slug(s) {
      return Util.norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
    },
    /** Palabras clave (normalizadas, sin palabras vacías). */
    palabras(s) {
      return Util.norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w));
    },
    esEnlace(s) { return /^https?:\/\/\S+$/i.test(String(s || '').trim()); },
    esEmail(s) { return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(String(s || '').trim()); },
    esColor(s) { return /^#[0-9a-f]{6}$/i.test(String(s || '')); },
    /** Color de texto legible (negro o blanco) sobre un fondo dado. */
    contraste(hex) {
      if (!Util.esColor(hex)) return '#ffffff';
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
      const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      // Contraste con blanco frente a contraste con negro.
      return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#ffffff' : '#111111';
    },
    sha256,
    plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); },
  };

  /* --------------------------------------------------------------- Store */

  let state = null; // se inicializa al final del archivo
  let guardadoOk = true;
  let errorGuardado = null;
  let avisoCarga = null;
  let avisoMigracion = null;
  let indice = null; // incidencias por motor
  let autor = '';
  const oyentes = [];

  const esObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
  const clave = (mesaId, n) => mesaId + '#' + n;
  const copia = (v) => JSON.parse(JSON.stringify(v));

  function ajustesPorDefecto() {
    return {
      titulo: C.titulo,
      tiposAveria: C.tiposAveria.slice(),
      unidades: C.unidades.slice(),
      destinatarios: C.destinatarios.map((d) => ({ id: Util.uid(), nombre: d.nombre, email: d.email, predeterminado: !!d.predeterminado })),
      firma: '',
      usuarios: !!C.usuarios,
      minutosSesion: C.minutosSesion,
      diasAvisoCopia: C.diasAvisoCopia,
      sharePointBusqueda: C.sharePointBusqueda,
      correoWeb: C.correoWeb,
      correoModo: 'web',
    };
  }

  function vacio() {
    return {
      version: VERSION,
      ajustes: ajustesPorDefecto(),
      mesas: C.mesas.map((m) => ({ id: m.id, nombre: m.nombre, motores: m.motores, inicio: m.inicio === 0 ? 0 : 1 })),
      categorias: copia(C.categorias),
      incidencias: [],
      averias: [],
      almacen: [],
      acotados: [],
      acotadoMotores: [],
      presiones: [],
      usuarios: [],
      recuperacion: null,
      actividad: [],
      meta: { ultimaCopia: null, primerDato: null },
    };
  }

  /* --- conversión desde la versión 1 */

  function esV1(d) {
    return esObj(d) && esObj(d.motores) && !Array.isArray(d.incidencias);
  }

  function migrarV1(d) {
    const nuevo = vacio();
    if (Array.isArray(d.mesas) && d.mesas.length) {
      nuevo.mesas = d.mesas.filter(esObj).map((m) => ({ id: str(m.id), nombre: str(m.nombre), motores: m.motores }));
    }
    const nombreMesa = (id) => { const m = nuevo.mesas.find((x) => x.id === id); return m ? m.nombre : id; };
    const fecha = (v) => (Util.esFechaISO(v) ? v : '');
    for (const [k, m] of Object.entries(esObj(d.motores) ? d.motores : {})) {
      const mm = /^(.+)#(\d+)$/.exec(k);
      if (!mm || !esObj(m)) continue;
      const base = { mesaId: mm[1], motor: parseInt(mm[2], 10), subId: '', creadoPor: '(versión anterior)', modificadoPor: '', modificado: null, cerradoPor: '' };
      for (const h of Array.isArray(m.historial) ? m.historial : []) {
        if (!esObj(h)) continue;
        nuevo.incidencias.push(Object.assign({}, base, {
          id: Util.uid(),
          categoriaId: h.estado === 'fuera' ? 'fuera' : 'incidencia',
          descripcion: str(h.descripcion),
          fechaInicio: fecha(h.fechaInicio) || fecha(h.fechaFin) || Util.hoyISO(),
          fechaFin: fecha(h.fechaFin) || fecha(h.fechaInicio) || Util.hoyISO(),
          notas: str(h.notas),
          notasReparacion: str(h.notasReparacion),
          creado: Date.now(),
        }));
      }
      if (m.estado === 'incidencia' || m.estado === 'fuera') {
        nuevo.incidencias.push(Object.assign({}, base, {
          id: Util.uid(),
          categoriaId: m.estado,
          descripcion: str(m.descripcion),
          fechaInicio: fecha(m.fechaInicio) || Util.hoyISO(),
          fechaFin: '',
          notas: str(m.notas),
          notasReparacion: '',
          creado: Date.now(),
        }));
      }
    }
    for (const a of Array.isArray(d.averias) ? d.averias : []) {
      if (!esObj(a)) continue;
      const zona = a.mesaId ? (str(a.zonaNombre) || nombreMesa(a.mesaId)) : str(a.zonaOtra);
      const motor = str(a.motor).trim();
      nuevo.averias.push({
        id: str(a.id) || Util.uid(),
        fecha: fecha(a.fecha) || Util.hoyISO(),
        zona,
        equipo: /^\d+$/.test(motor) ? 'Motor ' + motor : motor,
        tipo: str(a.tipo) || 'Otra',
        sintoma: str(a.sintoma),
        causa: str(a.causa),
        solucion: str(a.solucion),
        etiquetas: Array.isArray(a.etiquetas) ? a.etiquetas.map(str) : [],
        enlaces: Array.isArray(a.enlaces) ? a.enlaces.map(str) : [],
        creado: typeof a.creado === 'number' ? a.creado : Date.now(),
        creadoPor: '(versión anterior)',
        modificado: typeof a.modificado === 'number' ? a.modificado : null,
        modificadoPor: '',
      });
    }
    if (esObj(d.meta)) nuevo.meta = { ultimaCopia: d.meta.ultimaCopia || null, primerDato: d.meta.primerDato || null };
    return nuevo;
  }

  /* --- validación y limpieza */

  /** Valida datos (copia exportada o estado guardado, v1 o v2). No modifica nada. */
  function validar(entrada) {
    const errores = [];
    const err = (m) => { if (errores.length < 12) errores.push(m); };
    let d = esObj(entrada) && entrada.app === APP_ID && 'datos' in entrada ? entrada.datos : entrada;
    if (!esObj(d)) {
      return { ok: false, errores: ['El archivo no tiene el formato de una copia de seguridad de esta aplicación.'] };
    }
    let migrado = false;
    if (esV1(d)) {
      if (!Array.isArray(d.averias)) err('Falta la lista de averías.');
      if (errores.length) return { ok: false, errores };
      d = migrarV1(d);
      migrado = true;
    }

    if (!Array.isArray(d.mesas) || !d.mesas.length) {
      err('Falta la lista de mesas.');
    } else {
      const ids = new Set();
      d.mesas.forEach((m, i) => {
        const n = `Mesa ${i + 1}`;
        if (!esObj(m)) { err(`${n}: formato no válido.`); return; }
        if (typeof m.id !== 'string' || !m.id) err(`${n}: falta el identificador.`);
        else if (ids.has(m.id)) err(`${n}: identificador repetido (${m.id}).`);
        else ids.add(m.id);
        if (typeof m.nombre !== 'string' || !m.nombre.trim()) err(`${n}: falta el nombre.`);
        if (!Number.isInteger(m.motores) || m.motores < 1 || m.motores > C.maxMotoresPorMesa) err(`${n}: número de motores no válido.`);
        if (m.inicio !== undefined && m.inicio !== 0 && m.inicio !== 1) err(`${n}: el primer motor tiene que ser 0 o 1.`);
      });
    }
    if (!Array.isArray(d.categorias) || !d.categorias.length) {
      err('Falta la lista de estados.');
    } else {
      d.categorias.forEach((c, i) => {
        if (!esObj(c) || typeof c.id !== 'string' || !c.id || typeof c.nombre !== 'string') err(`Estado ${i + 1}: formato no válido.`);
        else if (c.sub !== undefined && !Array.isArray(c.sub)) err(`Estado «${c.nombre}»: subcategorías no válidas.`);
      });
    }
    const lista = (campo, nombre, comprobar) => {
      if (d[campo] === undefined) return;
      if (!Array.isArray(d[campo])) { err(`La lista de ${nombre} no es válida.`); return; }
      d[campo].forEach((x, i) => {
        if (!esObj(x) || typeof x.id !== 'string' || !x.id) { err(`${nombre} ${i + 1}: formato no válido.`); return; }
        if (comprobar) comprobar(x, i);
      });
    };
    lista('incidencias', 'incidencias', (x, i) => {
      if (typeof x.mesaId !== 'string' || !Number.isInteger(x.motor) || x.motor < 0) err(`Incidencia ${i + 1}: motor no válido.`);
      if (!Util.esFechaISO(x.fechaInicio)) err(`Incidencia ${i + 1}: fecha de inicio no válida.`);
      if (x.fechaFin && !Util.esFechaISO(x.fechaFin)) err(`Incidencia ${i + 1}: fecha de fin no válida.`);
    });
    lista('presiones', 'presiones', (x, i) => { if (!Util.esFechaISO(x.fecha)) err(`Presión ${i + 1}: fecha no válida.`); });
    lista('averias', 'averías', (x, i) => { if (!Util.esFechaISO(x.fecha)) err(`Avería ${i + 1}: fecha no válida.`); });
    lista('almacen', 'material del almacén', (x, i) => { if (typeof x.nombre !== 'string') err(`Material ${i + 1}: falta el nombre.`); });
    lista('acotados', 'acotados', (x, i) => { if (typeof x.nombre !== 'string') err(`Acotado ${i + 1}: falta el nombre.`); });
    lista('acotadoMotores', 'motores de acotados', (x, i) => { if (typeof x.acotadoId !== 'string') err(`Motor de acotado ${i + 1}: falta el acotado.`); });
    lista('usuarios', 'usuarios', (x, i) => {
      if (typeof x.nombre !== 'string' || typeof x.hash !== 'string' || typeof x.sal !== 'string') err(`Usuario ${i + 1}: formato no válido.`);
    });
    return { ok: errores.length === 0, errores, datos: d, migrado };
  }

  /** Copia limpia de unos datos ya validados (solo campos conocidos, con valores por defecto). */
  function limpiar(d) {
    const fecha = (v) => (Util.esFechaISO(v) ? v : '');
    const ts = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : null);
    const arr = (v) => (Array.isArray(v) ? v.filter(esObj) : []);
    const textos = (v) => (Array.isArray(v) ? v.map(str).map((t) => t.trim()).filter(Boolean) : []);
    const def = ajustesPorDefecto();
    const aj = esObj(d.ajustes) ? d.ajustes : {};
    const num = (v, min, max, porDefecto) => (Number.isInteger(v) && v >= min && v <= max ? v : porDefecto);

    const categorias = d.categorias.filter(esObj).map((c) => ({
      id: str(c.id),
      nombre: str(c.nombre).trim() || str(c.id),
      color: Util.esColor(c.color) ? c.color.toLowerCase() : '#6b7280',
      // Casillas «Desconectado» y «Desacoplado» (por defecto en «Fuera de servicio»).
      checks: c.checks === undefined ? c.id === 'fuera' : !!c.checks,
      sub: arr(c.sub).map((s) => ({
        id: str(s.id) || Util.uid(),
        nombre: str(s.nombre).trim() || '(sin nombre)',
        color: Util.esColor(s.color) ? s.color.toLowerCase() : '',
      })),
    }));
    categorias[0].sub = []; // el estado normal no tiene subcategorías
    categorias[0].checks = false;

    const meta = esObj(d.meta) ? d.meta : {};
    const rec = esObj(d.recuperacion) && typeof d.recuperacion.hash === 'string' && typeof d.recuperacion.sal === 'string'
      ? { hash: d.recuperacion.hash, sal: d.recuperacion.sal } : null;

    return {
      version: VERSION,
      ajustes: {
        titulo: str(aj.titulo).trim() || def.titulo,
        tiposAveria: textos(aj.tiposAveria).length ? textos(aj.tiposAveria) : def.tiposAveria,
        unidades: Array.isArray(aj.unidades) ? textos(aj.unidades) : def.unidades,
        destinatarios: Array.isArray(aj.destinatarios)
          ? arr(aj.destinatarios).map((x) => ({ id: str(x.id) || Util.uid(), nombre: str(x.nombre).trim(), email: str(x.email).trim(), predeterminado: !!x.predeterminado }))
          : def.destinatarios,
        firma: str(aj.firma),
        usuarios: typeof aj.usuarios === 'boolean' ? aj.usuarios : def.usuarios,
        minutosSesion: num(aj.minutosSesion, 1, 720, def.minutosSesion),
        diasAvisoCopia: num(aj.diasAvisoCopia, 1, 365, def.diasAvisoCopia),
        sharePointBusqueda: typeof aj.sharePointBusqueda === 'string' ? aj.sharePointBusqueda.trim() : def.sharePointBusqueda,
        correoWeb: typeof aj.correoWeb === 'string' && /^https:\/\//i.test(aj.correoWeb.trim()) ? aj.correoWeb.trim() : def.correoWeb,
        correoModo: aj.correoModo === 'escritorio' ? 'escritorio' : 'web',
      },
      mesas: d.mesas.map((m) => ({ id: m.id, nombre: m.nombre.trim(), motores: m.motores, inicio: m.inicio === 0 ? 0 : 1 })),
      categorias,
      incidencias: arr(d.incidencias).map((x) => ({
        id: x.id,
        mesaId: x.mesaId,
        motor: x.motor,
        categoriaId: str(x.categoriaId),
        subId: str(x.subId),
        descripcion: str(x.descripcion),
        fechaInicio: fecha(x.fechaInicio),
        fechaFin: fecha(x.fechaFin),
        notas: str(x.notas),
        notasReparacion: str(x.notasReparacion),
        desconectado: !!x.desconectado,
        desacoplado: !!x.desacoplado,
        creado: ts(x.creado) || Date.now(),
        creadoPor: str(x.creadoPor),
        modificado: ts(x.modificado),
        modificadoPor: str(x.modificadoPor),
        cerrado: ts(x.cerrado),
        cerradoPor: str(x.cerradoPor),
      })),
      averias: arr(d.averias).map((a) => ({
        id: a.id,
        fecha: fecha(a.fecha) || Util.hoyISO(),
        zona: str(a.zona).trim(),
        equipo: str(a.equipo).trim(),
        tipo: str(a.tipo) || 'Otra',
        sintoma: str(a.sintoma),
        causa: str(a.causa),
        solucion: str(a.solucion),
        etiquetas: textos(a.etiquetas),
        enlaces: textos(a.enlaces).filter(Util.esEnlace),
        creado: ts(a.creado) || Date.now(),
        creadoPor: str(a.creadoPor),
        modificado: ts(a.modificado),
        modificadoPor: str(a.modificadoPor),
      })),
      almacen: arr(d.almacen).map((x) => ({
        id: x.id,
        nombre: str(x.nombre).trim(),
        cantidad: typeof x.cantidad === 'number' && isFinite(x.cantidad) && x.cantidad >= 0 ? x.cantidad : 1,
        unidad: str(x.unidad).trim(),
        referencia: str(x.referencia).trim(),
        destino: str(x.destino).trim(),
        notas: str(x.notas),
        urgente: !!x.urgente,
        recibido: !!x.recibido,
        fechaRecibido: x.recibido ? fecha(x.fechaRecibido) : '',
        recibidoPor: x.recibido ? str(x.recibidoPor) : '',
        creado: ts(x.creado) || Date.now(),
        creadoPor: str(x.creadoPor),
        modificado: ts(x.modificado),
        modificadoPor: str(x.modificadoPor),
      })),
      acotados: arr(d.acotados).map((a) => ({
        id: a.id,
        nombre: str(a.nombre).trim() || '(sin nombre)',
        notas: str(a.notas),
        creado: ts(a.creado) || Date.now(),
        creadoPor: str(a.creadoPor),
        modificado: ts(a.modificado),
        modificadoPor: str(a.modificadoPor),
      })),
      acotadoMotores: arr(d.acotadoMotores).filter((x) => arr(d.acotados).some((a) => a.id === x.acotadoId)).map((x) => ({
        id: x.id,
        acotadoId: x.acotadoId,
        zona: str(x.zona).trim(),
        posicion: Number.isInteger(x.posicion) && x.posicion >= 0 ? x.posicion : null,
        identificacion: str(x.identificacion).trim(),
        notas: str(x.notas),
        creado: ts(x.creado) || Date.now(),
        creadoPor: str(x.creadoPor),
        modificado: ts(x.modificado),
        modificadoPor: str(x.modificadoPor),
      })),
      presiones: arr(d.presiones).filter((x) => Util.esFechaISO(x.fecha)).map((x) => ({
        id: x.id,
        fecha: x.fecha,
        superior: valorPresion(x.superior),
        inferior: valorPresion(x.inferior),
        modificado: ts(x.modificado) || Date.now(),
        modificadoPor: str(x.modificadoPor),
      })),
      usuarios: arr(d.usuarios).map((u) => ({
        id: u.id, nombre: str(u.nombre).trim(), hash: u.hash, sal: u.sal, admin: !!u.admin, creado: ts(u.creado) || Date.now(),
      })),
      recuperacion: rec,
      actividad: arr(d.actividad).filter((x) => ts(x.ts)).slice(-MAX_ACTIVIDAD).map((x) => ({
        id: str(x.id) || Util.uid(),
        ts: x.ts,
        usuario: str(x.usuario),
        ambito: str(x.ambito),
        accion: str(x.accion),
        texto: str(x.texto),
        ref: str(x.ref),
      })),
      meta: { ultimaCopia: ts(meta.ultimaCopia), primerDato: ts(meta.primerDato) },
    };
  }

  /* --- presiones de los motores (una lectura por día) */

  /** Número con decimales o null si está vacío o no es válido. */
  function valorPresion(v) {
    const t = typeof v === 'string' ? v.trim().replace(',', '.') : v;
    if (t === '' || t === null || t === undefined) return null;
    const n = Number(t);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  }

  /** Lecturas ordenadas de la más reciente a la más antigua. */
  const presiones = () => state.presiones.slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
  const presionDia = (fecha) => state.presiones.find((x) => x.fecha === fecha) || null;

  /** Apunta (o corrige) la presión de un día. Si los dos valores van vacíos, borra la lectura. */
  function guardarPresion(fecha, superior, inferior) {
    const sup = valorPresion(superior);
    const inf = valorPresion(inferior);
    const texto = `${Util.fmt(fecha)}: superior ${sup ?? '—'}, inferior ${inf ?? '—'}`;
    let x = presionDia(fecha);
    if (sup === null && inf === null) {
      if (!x) return null;
      state.presiones = state.presiones.filter((p) => p !== x);
      registrar('presion', 'borrado', Util.fmt(fecha), x.id);
      guardar();
      return null;
    }
    if (x) {
      Object.assign(x, { superior: sup, inferior: inf, modificado: Date.now(), modificadoPor: autor });
      registrar('presion', 'edición', texto, x.id);
    } else {
      x = { id: Util.uid(), fecha, superior: sup, inferior: inf, modificado: Date.now(), modificadoPor: autor };
      state.presiones.push(x);
      registrar('presion', 'alta', texto, x.id);
    }
    guardar();
    return x;
  }

  /* --- cargar y guardar */

  function leer(k) { return localStorage.getItem(k); }

  function cargar() {
    avisoCarga = null;
    indice = null;
    let raw = null;
    let anterior = false;
    try {
      raw = leer(C.storageKey);
      if (!raw && C.storageKeyAnterior) {
        raw = leer(C.storageKeyAnterior);
        anterior = !!raw;
      }
    } catch (e) {
      avisoCarga = 'El navegador no permite acceder a su almacenamiento local, así que los datos no se guardarán. (' + e.message + ')';
      guardadoOk = false;
      state = vacio();
      return;
    }
    if (!raw) { state = vacio(); return; }
    try {
      const v = validar(JSON.parse(raw));
      if (!v.ok) throw new Error(v.errores.join(' '));
      state = limpiar(v.datos);
      if (anterior) {
        avisoMigracion = 'Se han convertido los datos de la versión anterior al nuevo formato. Los datos originales se conservan ' +
          'sin cambios en el navegador. Revisa que todo esté bien y descarga una copia de seguridad.';
        registrar('ajustes', 'conversión', 'Datos convertidos desde la versión anterior', '');
        guardar();
      }
    } catch (e) {
      const apartado = (anterior ? C.storageKeyAnterior : C.storageKey) + '-danado-' + Date.now();
      try { localStorage.setItem(apartado, raw); } catch (_) { /* sin espacio */ }
      avisoCarga = 'Los datos guardados estaban dañados y no se han podido leer. Se han apartado sin borrarlos ' +
        `(clave «${apartado}»). Puedes restaurar una copia de seguridad desde Ajustes.`;
      state = vacio();
    }
  }

  function tieneDatos() {
    return state.averias.length > 0 || state.incidencias.length > 0 || state.almacen.length > 0 || state.acotadoMotores.length > 0 || state.presiones.length > 0;
  }

  function guardar() {
    indice = null;
    if (!state.meta.primerDato && tieneDatos()) state.meta.primerDato = Date.now();
    try {
      localStorage.setItem(C.storageKey, JSON.stringify(state));
      guardadoOk = true;
      errorGuardado = null;
    } catch (e) {
      guardadoOk = false;
      errorGuardado = e && e.name === 'QuotaExceededError'
        ? 'El almacenamiento del navegador está lleno.'
        : (e && e.message) || 'Error desconocido.';
    }
    oyentes.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    return guardadoOk;
  }

  /* --- registro de actividad */

  function registrar(ambito, accion, texto, ref) {
    state.actividad.push({ id: Util.uid(), ts: Date.now(), usuario: autor, ambito, accion, texto, ref: ref || '' });
    if (state.actividad.length > MAX_ACTIVIDAD) state.actividad.splice(0, state.actividad.length - MAX_ACTIVIDAD);
  }

  /* --- ajustes generales */

  const ajustes = () => state.ajustes;
  function setAjustes(parcial, texto) {
    Object.assign(state.ajustes, parcial);
    registrar('ajustes', 'edición', texto || 'Ajustes generales cambiados', '');
    return guardar();
  }

  /* --- mesas */

  const mesas = () => state.mesas;
  const mesa = (id) => state.mesas.find((m) => m.id === id) || null;
  function setMesas(lista) {
    state.mesas = lista.map((m) => ({ id: m.id, nombre: m.nombre.trim(), motores: m.motores, inicio: m.inicio === 0 ? 0 : 1 }));
    registrar('ajustes', 'edición', 'Mesas cambiadas', '');
    return guardar();
  }
  /** Números de motor de una mesa: de «inicio» (0 o 1) a inicio + motores - 1. */
  const primerMotor = (m) => (m && m.inicio === 0 ? 0 : 1);
  const ultimoMotor = (m) => primerMotor(m) + m.motores - 1;
  function numerosMotor(m) { const r = []; for (let n = primerMotor(m); n <= ultimoMotor(m); n++) r.push(n); return r; }
  const motorEnMesa = (m, n) => n >= primerMotor(m) && n <= ultimoMotor(m);
  function mesaTieneDatos(mesaId) { return state.incidencias.some((x) => x.mesaId === mesaId); }
  function motorTieneDatos(mesaId, n) { return state.incidencias.some((x) => x.mesaId === mesaId && x.motor === n); }

  /* --- categorías de estado */

  const categorias = () => state.categorias;
  const categoriaBase = () => state.categorias[0];
  const categoria = (id) => state.categorias.find((c) => c.id === id) || null;
  const gravedad = (id) => { const i = state.categorias.findIndex((c) => c.id === id); return i < 0 ? 0.5 : i; };
  function subcategoria(catId, subId) {
    const c = categoria(catId);
    return c && subId ? c.sub.find((s) => s.id === subId) || null : null;
  }
  function setCategorias(lista) {
    state.categorias = lista;
    registrar('ajustes', 'edición', 'Estados y subcategorías cambiados', '');
    return guardar();
  }
  function usosCategoria(catId, subId) {
    return state.incidencias.filter((x) => x.categoriaId === catId && (!subId || x.subId === subId)).length;
  }

  /* --- incidencias */

  const incidencias = () => state.incidencias;
  const incidencia = (id) => state.incidencias.find((x) => x.id === id) || null;
  const activa = (x) => !x.fechaFin;
  /** ¿Estaba activa al final del día «iso»? */
  const activaEn = (x, iso) => x.fechaInicio <= iso && (!x.fechaFin || x.fechaFin > iso);

  function incidenciasDeMotor(mesaId, n) {
    if (!indice) {
      indice = new Map();
      for (const x of state.incidencias) {
        const k = clave(x.mesaId, x.motor);
        if (!indice.has(k)) indice.set(k, []);
        indice.get(k).push(x);
      }
    }
    return indice.get(clave(mesaId, n)) || [];
  }

  /** Color de una incidencia: el de su subcategoría o, si no tiene, el de su categoría. */
  function colorIncidencia(x) {
    const s = subcategoria(x.categoriaId, x.subId);
    if (s && s.color) return s.color;
    const c = categoria(x.categoriaId);
    return c ? c.color : '#6b7280';
  }

  function nombreIncidencia(x) {
    const c = categoria(x.categoriaId);
    const s = subcategoria(x.categoriaId, x.subId);
    return (c ? c.nombre : 'Estado eliminado') + (s ? ' · ' + s.nombre : x.subId ? ' · (subcategoría eliminada)' : '');
  }

  const ordenGravedad = (a, b) => gravedad(b.categoriaId) - gravedad(a.categoriaId) ||
    b.fechaInicio.localeCompare(a.fechaInicio) || b.creado - a.creado;

  /**
   * Estado de un motor (hoy o al final del día «iso»): incidencias activas
   * (de la más grave a la menos), categoría que manda y color.
   */
  function estadoMotor(mesaId, n, iso) {
    const todas = incidenciasDeMotor(mesaId, n);
    const activas = todas.filter((x) => (iso ? activaEn(x, iso) : activa(x))).sort(ordenGravedad);
    const base = categoriaBase();
    if (!activas.length) return { activas, categoriaId: base.id, nombre: base.nombre, color: base.color, todas };
    const p = activas[0];
    return { activas, categoriaId: p.categoriaId, nombre: nombreIncidencia(p), color: colorIncidencia(p), todas };
  }

  const nombreMotor = (mesaId, n) => { const m = mesa(mesaId); return (m ? m.nombre : mesaId) + ' · Motor ' + n; };

  function guardarIncidencia(datos) {
    const ahora = Date.now();
    let x = datos.id ? incidencia(datos.id) : null;
    const campos = {
      categoriaId: datos.categoriaId, subId: datos.subId || '', descripcion: datos.descripcion,
      fechaInicio: datos.fechaInicio, notas: datos.notas,
      desconectado: !!datos.desconectado, desacoplado: !!datos.desacoplado,
    };
    if (x) {
      Object.assign(x, campos, { modificado: ahora, modificadoPor: autor });
      registrar('incidencia', 'edición', `${nombreMotor(x.mesaId, x.motor)}: ${nombreIncidencia(x)} — ${x.descripcion}`, x.id);
    } else {
      x = Object.assign({
        id: Util.uid(), mesaId: datos.mesaId, motor: datos.motor, fechaFin: '', notasReparacion: '',
        creado: ahora, creadoPor: autor, modificado: null, modificadoPor: '', cerrado: null, cerradoPor: '',
      }, campos);
      state.incidencias.push(x);
      registrar('incidencia', 'alta', `${nombreMotor(x.mesaId, x.motor)}: ${nombreIncidencia(x)} — ${x.descripcion}`, x.id);
    }
    return guardar();
  }

  /** ¿El estado de esta incidencia pide las casillas desconectado/desacoplado? */
  function pideChecks(x) {
    const c = categoria(x.categoriaId);
    return !!(c && c.checks);
  }

  /** Texto «Desconectado: sí · Desacoplado: no» (vacío si el estado no lo pide). */
  function textoChecks(x) {
    if (!pideChecks(x)) return '';
    return `Desconectado: ${x.desconectado ? 'sí' : 'no'} · Desacoplado: ${x.desacoplado ? 'sí' : 'no'}`;
  }

  function marcarChecks(id, cambios) {
    const x = incidencia(id);
    if (!x) return true;
    Object.assign(x, cambios, { modificado: Date.now(), modificadoPor: autor });
    registrar('incidencia', 'edición', `${nombreMotor(x.mesaId, x.motor)}: ${textoChecks(x)}`, x.id);
    return guardar();
  }

  function resolverIncidencia(id, { fechaFin, notasReparacion }) {
    const x = incidencia(id);
    if (!x) return true;
    Object.assign(x, { fechaFin, notasReparacion, cerrado: Date.now(), cerradoPor: autor });
    registrar('incidencia', 'resuelta', `${nombreMotor(x.mesaId, x.motor)}: ${nombreIncidencia(x)} — ${x.descripcion}`, x.id);
    return guardar();
  }

  function reabrirIncidencia(id) {
    const x = incidencia(id);
    if (!x) return true;
    Object.assign(x, { fechaFin: '', cerrado: null, cerradoPor: '', modificado: Date.now(), modificadoPor: autor });
    registrar('incidencia', 'reabierta', `${nombreMotor(x.mesaId, x.motor)}: ${nombreIncidencia(x)} — ${x.descripcion}`, x.id);
    return guardar();
  }

  function borrarIncidencia(id) {
    const x = incidencia(id);
    if (!x) return true;
    state.incidencias = state.incidencias.filter((y) => y.id !== id);
    registrar('incidencia', 'borrada', `${nombreMotor(x.mesaId, x.motor)}: ${nombreIncidencia(x)} — ${x.descripcion}`, id);
    return guardar();
  }

  /** Quita una subcategoría de las incidencias que la usan (al borrarla en Ajustes). */
  function quitarSubDeIncidencias(catId, subId) {
    for (const x of state.incidencias) if (x.categoriaId === catId && x.subId === subId) x.subId = '';
  }

  /* --- averías */

  const averias = () => state.averias;
  const averia = (id) => state.averias.find((a) => a.id === id) || null;

  function guardarAveria(datos) {
    const ahora = Date.now();
    const campos = {
      fecha: datos.fecha, zona: datos.zona, equipo: datos.equipo, tipo: datos.tipo, sintoma: datos.sintoma,
      causa: datos.causa, solucion: datos.solucion, etiquetas: datos.etiquetas, enlaces: datos.enlaces,
    };
    let a = datos.id ? averia(datos.id) : null;
    const resumen = () => `${a.zona}${a.equipo ? ' · ' + a.equipo : ''}: ${a.sintoma || a.tipo}`;
    if (a) {
      Object.assign(a, campos, { modificado: ahora, modificadoPor: autor });
      registrar('averia', 'edición', resumen(), a.id);
    } else {
      a = Object.assign({ id: Util.uid(), creado: ahora, creadoPor: autor, modificado: null, modificadoPor: '' }, campos);
      state.averias.push(a);
      registrar('averia', 'alta', resumen(), a.id);
    }
    return { ok: guardar(), averia: a };
  }

  function borrarAveria(id) {
    const a = averia(id);
    if (!a) return true;
    state.averias = state.averias.filter((x) => x.id !== id);
    registrar('averia', 'borrada', `${a.zona}${a.equipo ? ' · ' + a.equipo : ''}: ${a.sintoma || a.tipo}`, id);
    return guardar();
  }

  function setTiposAveria(lista) {
    state.ajustes.tiposAveria = lista;
    registrar('ajustes', 'edición', 'Tipos de avería cambiados', '');
    return guardar();
  }

  /* --- almacén */

  const almacen = () => state.almacen;
  const material = (id) => state.almacen.find((x) => x.id === id) || null;
  const textoMaterial = (x) => `${x.cantidad} ${x.unidad || 'ud'} · ${x.nombre}${x.referencia ? ' (ref. ' + x.referencia + ')' : ''}`;

  function guardarMaterial(datos) {
    const ahora = Date.now();
    const campos = {
      nombre: datos.nombre, cantidad: datos.cantidad, unidad: datos.unidad, referencia: datos.referencia,
      destino: datos.destino, notas: datos.notas, urgente: !!datos.urgente,
    };
    let x = datos.id ? material(datos.id) : null;
    if (x) {
      Object.assign(x, campos, { modificado: ahora, modificadoPor: autor });
      registrar('almacen', 'edición', textoMaterial(x), x.id);
    } else {
      x = Object.assign({
        id: Util.uid(), recibido: false, fechaRecibido: '', recibidoPor: '',
        creado: ahora, creadoPor: autor, modificado: null, modificadoPor: '',
      }, campos);
      state.almacen.push(x);
      registrar('almacen', 'alta', textoMaterial(x), x.id);
    }
    return guardar();
  }

  function marcarRecibido(ids, recibido) {
    for (const id of ids) {
      const x = material(id);
      if (!x || x.recibido === recibido) continue;
      Object.assign(x, recibido
        ? { recibido: true, fechaRecibido: Util.hoyISO(), recibidoPor: autor }
        : { recibido: false, fechaRecibido: '', recibidoPor: '' });
      registrar('almacen', recibido ? 'recibido' : 'pendiente', textoMaterial(x), x.id);
    }
    return guardar();
  }

  function borrarMaterial(ids) {
    const set = new Set(ids);
    for (const x of state.almacen) if (set.has(x.id)) registrar('almacen', 'borrado', textoMaterial(x), x.id);
    state.almacen = state.almacen.filter((x) => !set.has(x.id));
    return guardar();
  }

  function setUnidades(lista) {
    state.ajustes.unidades = lista;
    return guardar();
  }

  /* --- acotados */

  const acotados = () => state.acotados;
  const acotado = (id) => state.acotados.find((a) => a.id === id) || null;
  const acotadoMotores = (acotadoId) => (acotadoId ? state.acotadoMotores.filter((x) => x.acotadoId === acotadoId) : state.acotadoMotores);
  const motorAcotado = (id) => state.acotadoMotores.find((x) => x.id === id) || null;

  /** «Mesa 7 · Motor 3 (nº serie)». */
  function textoMotorAcotado(x) {
    const nombre = (x.posicion ? 'Motor ' + x.posicion : 'Motor') + (x.identificacion ? ` (${x.identificacion})` : '');
    return (x.zona ? x.zona + ' · ' : '') + nombre;
  }

  function guardarAcotado({ id, nombre, notas }) {
    let a = id ? acotado(id) : null;
    if (a) {
      const antes = a.nombre;
      Object.assign(a, { nombre, notas, modificado: Date.now(), modificadoPor: autor });
      registrar('acotado', 'edición', antes === nombre ? nombre : `${antes} → ${nombre}`, a.id);
    } else {
      a = { id: Util.uid(), nombre, notas, creado: Date.now(), creadoPor: autor, modificado: null, modificadoPor: '' };
      state.acotados.push(a);
      registrar('acotado', 'alta', nombre, a.id);
    }
    guardar();
    return a;
  }

  /** Borra un acotado y los motores que tenga dentro. */
  function borrarAcotado(id) {
    const a = acotado(id);
    if (!a) return true;
    const n = acotadoMotores(id).length;
    registrar('acotado', 'borrado', a.nombre + (n ? ` (con ${n} motores)` : ''), a.id);
    state.acotadoMotores = state.acotadoMotores.filter((x) => x.acotadoId !== id);
    state.acotados = state.acotados.filter((x) => x.id !== id);
    return guardar();
  }

  function guardarMotorAcotado(datos) {
    const ahora = Date.now();
    const campos = {
      acotadoId: datos.acotadoId, zona: datos.zona, posicion: datos.posicion || null,
      identificacion: datos.identificacion, notas: datos.notas,
    };
    let x = datos.id ? motorAcotado(datos.id) : null;
    if (x) Object.assign(x, campos, { modificado: ahora, modificadoPor: autor });
    else {
      x = Object.assign({ id: Util.uid(), creado: ahora, creadoPor: autor, modificado: null, modificadoPor: '' }, campos);
      state.acotadoMotores.push(x);
    }
    const ac = acotado(x.acotadoId);
    registrar('acotado', datos.id ? 'edición' : 'alta', `${ac ? ac.nombre : ''}: ${textoMotorAcotado(x)}`, x.id);
    return guardar();
  }

  function moverMotoresAcotado(ids, acotadoId) {
    const destino = acotado(acotadoId);
    if (!destino) return true;
    for (const id of ids) {
      const x = motorAcotado(id);
      if (!x || x.acotadoId === acotadoId) continue;
      const origen = acotado(x.acotadoId);
      x.acotadoId = acotadoId;
      Object.assign(x, { modificado: Date.now(), modificadoPor: autor });
      registrar('acotado', 'movido', `${textoMotorAcotado(x)}: ${origen ? origen.nombre : ''} → ${destino.nombre}`, x.id);
    }
    return guardar();
  }

  function borrarMotoresAcotado(ids) {
    const set = new Set(ids);
    for (const x of state.acotadoMotores) {
      if (!set.has(x.id)) continue;
      const ac = acotado(x.acotadoId);
      registrar('acotado', 'borrado', `${ac ? ac.nombre : ''}: ${textoMotorAcotado(x)}`, x.id);
    }
    state.acotadoMotores = state.acotadoMotores.filter((x) => !set.has(x.id));
    return guardar();
  }

  /* --- usuarios */

  const usuarios = () => state.usuarios;
  const usuario = (id) => state.usuarios.find((u) => u.id === id) || null;

  function anadirUsuario({ nombre, clave: k, admin }) {
    const sal = Util.uid();
    const u = { id: Util.uid(), nombre: nombre.trim(), sal, hash: sha256(sal + ':' + k), admin: !!admin, creado: Date.now() };
    state.usuarios.push(u);
    registrar('ajustes', 'alta', `Usuario «${u.nombre}» añadido${u.admin ? ' (administrador)' : ''}`, u.id);
    guardar();
    return u;
  }

  function comprobarClave(id, k) {
    const u = usuario(id);
    return !!u && sha256(u.sal + ':' + k) === u.hash;
  }

  function cambiarClave(id, k) {
    const u = usuario(id);
    if (!u) return false;
    u.sal = Util.uid();
    u.hash = sha256(u.sal + ':' + k);
    registrar('ajustes', 'edición', `Clave de «${u.nombre}» cambiada`, u.id);
    return guardar();
  }

  function actualizarUsuario(id, cambios) {
    const u = usuario(id);
    if (!u) return false;
    if (cambios.nombre != null) u.nombre = cambios.nombre.trim();
    if (cambios.admin != null) u.admin = !!cambios.admin;
    registrar('ajustes', 'edición', `Usuario «${u.nombre}» modificado${u.admin ? ' (administrador)' : ''}`, u.id);
    return guardar();
  }

  function borrarUsuario(id) {
    const u = usuario(id);
    if (!u) return true;
    state.usuarios = state.usuarios.filter((x) => x.id !== id);
    registrar('ajustes', 'borrado', `Usuario «${u.nombre}» quitado`, id);
    return guardar();
  }

  function setRecuperacion(codigo) {
    const sal = Util.uid();
    state.recuperacion = { sal, hash: sha256(sal + ':' + Util.norm(codigo).replace(/[^a-z0-9]/g, '')) };
    return guardar();
  }

  function comprobarRecuperacion(codigo) {
    const r = state.recuperacion;
    return !!r && sha256(r.sal + ':' + Util.norm(codigo).replace(/[^a-z0-9]/g, '')) === r.hash;
  }

  /* --- copias de seguridad */

  function exportar() {
    return { app: APP_ID, version: VERSION, exportado: new Date().toISOString(), datos: state };
  }

  function resumen(entrada) {
    const v = validar(entrada);
    if (!v.ok) return v;
    const d = v.datos;
    const inc = Array.isArray(d.incidencias) ? d.incidencias : [];
    return {
      ok: true,
      errores: [],
      migrado: v.migrado,
      mesas: d.mesas.length,
      activas: inc.filter((x) => esObj(x) && !x.fechaFin).length,
      resueltas: inc.filter((x) => esObj(x) && x.fechaFin).length,
      averias: Array.isArray(d.averias) ? d.averias.length : 0,
      almacen: Array.isArray(d.almacen) ? d.almacen.length : 0,
      acotados: Array.isArray(d.acotados) ? d.acotados.length : 0,
      acotadoMotores: Array.isArray(d.acotadoMotores) ? d.acotadoMotores.length : 0,
      usuarios: Array.isArray(d.usuarios) ? d.usuarios.length : 0,
      exportado: esObj(entrada) && typeof entrada.exportado === 'string' ? entrada.exportado : null,
    };
  }

  function importar(entrada) {
    const v = validar(entrada);
    if (!v.ok) return v;
    state = limpiar(v.datos);
    avisoCarga = null;
    registrar('ajustes', 'restauración', 'Datos restaurados desde una copia de seguridad', '');
    return { ok: guardar(), errores: [] };
  }

  function marcarCopia() {
    state.meta.ultimaCopia = Date.now();
    return guardar();
  }

  function necesitaCopia() {
    if (!tieneDatos()) return false;
    const desde = state.meta.ultimaCopia || state.meta.primerDato;
    return !!desde && Date.now() - desde > state.ajustes.diasAvisoCopia * DIA_MS;
  }

  state = vacio();

  window.Util = Util;
  window.Store = {
    cargar,
    guardar,
    onChange: (f) => oyentes.push(f),
    get guardadoOk() { return guardadoOk; },
    get errorGuardado() { return errorGuardado; },
    get avisoCarga() { return avisoCarga; },
    get avisoMigracion() { return avisoMigracion; },
    cerrarAvisoMigracion() { avisoMigracion = null; },
    get meta() { return state.meta; },
    get autor() { return autor; },
    set autor(v) { autor = v || ''; },
    tieneDatos,
    ajustes, setAjustes, ajustesPorDefecto,
    mesas, mesa, setMesas, mesaTieneDatos, motorTieneDatos, nombreMotor, primerMotor, ultimoMotor, numerosMotor, motorEnMesa,
    presiones, presionDia, guardarPresion, valorPresion,
    categorias, categoriaBase, categoria, subcategoria, gravedad, setCategorias, usosCategoria, quitarSubDeIncidencias,
    incidencias, incidencia, activa, activaEn, incidenciasDeMotor, estadoMotor, colorIncidencia, nombreIncidencia, ordenGravedad,
    guardarIncidencia, resolverIncidencia, pideChecks, textoChecks, marcarChecks, reabrirIncidencia, borrarIncidencia,
    averias, averia, guardarAveria, borrarAveria, setTiposAveria,
    almacen, material, guardarMaterial, marcarRecibido, borrarMaterial, textoMaterial, setUnidades,
    acotados, acotado, acotadoMotores, motorAcotado, textoMotorAcotado,
    guardarAcotado, borrarAcotado, guardarMotorAcotado, moverMotoresAcotado, borrarMotoresAcotado,
    usuarios, usuario, anadirUsuario, comprobarClave, cambiarClave, actualizarUsuario, borrarUsuario,
    setRecuperacion, comprobarRecuperacion, get hayRecuperacion() { return !!state.recuperacion; },
    actividad: () => state.actividad,
    registrar(ambito, accion, texto, ref) { registrar(ambito, accion, texto, ref); return guardar(); },
    validar, resumen, exportar, importar, marcarCopia, necesitaCopia,
  };
})();
