/*
 * Datos de la aplicación: utilidades (Util) y almacén (Store).
 * Todo se guarda en localStorage como un único JSON.
 */
(function () {
  'use strict';

  const C = window.APP_CONFIG;
  const APP_ID = 'laminacion-motores';
  const ESTADOS = Object.keys(C.estados); // servicio, incidencia, fuera
  const DIA_MS = 86400000;

  /* ---------------------------------------------------------------- Util */

  const STOPWORDS = new Set((
    'de la el los las un una unos unas y o u e en con sin por para del al que se no es son esta este ' +
    'estan esto eso muy mas pero lo le les su sus como cuando hay ha han tras desde entre sobre ' +
    'hasta ya otra otro motor motores mesa ni si fue era tiene tenia hace'
  ).split(' '));

  const Util = {
    hoyISO() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
    },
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
    fmtTs(ts) {
      if (!ts) return '—';
      const d = new Date(ts);
      return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
    },
    /** Días completos entre dos fechas ISO (b por defecto hoy). */
    dias(isoA, isoB) {
      if (!Util.esFechaISO(isoA)) return null;
      const a = new Date(isoA + 'T00:00:00');
      const b = new Date((isoB && Util.esFechaISO(isoB) ? isoB : Util.hoyISO()) + 'T00:00:00');
      return Math.round((b - a) / DIA_MS);
    },
    sumarDiasISO(dias) {
      const d = new Date();
      d.setDate(d.getDate() + dias);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    },
    fmtMin(min) {
      if (min == null || isNaN(min)) return '—';
      min = Math.round(min);
      if (min < 60) return `${min} min`;
      const h = Math.floor(min / 60), m = min % 60;
      return m ? `${h} h ${m} min` : `${h} h`;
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
    /** Número de motor a partir del texto «nº de motor o equipo» ('12', 'M12', 'motor 12'). */
    motorNum(txt) {
      const m = /^\s*(?:motor|mot\.?|m)?\s*(?:n[º°o]\.?)?\s*(\d+)\s*$/i.exec(String(txt == null ? '' : txt));
      return m ? parseInt(m[1], 10) : null;
    },
    /** Palabras clave (normalizadas, sin palabras vacías). */
    palabras(s) {
      return Util.norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w));
    },
    esEnlace(s) {
      return /^https?:\/\/\S+$/i.test(String(s || '').trim());
    },
  };

  /* --------------------------------------------------------------- Store */

  let state = vacio();
  let guardadoOk = true;
  let errorGuardado = null;
  let avisoCarga = null;
  let indice = null; // averías por motor (se recalcula al cambiar datos)
  const oyentes = [];

  function vacio() {
    return {
      version: 1,
      mesas: C.mesas.map((m) => ({ id: m.id, nombre: m.nombre, motores: m.motores })),
      motores: {},
      averias: [],
      meta: { ultimaCopia: null, primerDato: null },
    };
  }

  const esObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
  const clave = (mesaId, n) => mesaId + '#' + n;

  /** Valida datos (copia exportada o estado guardado). No modifica nada. */
  function validar(entrada) {
    const errores = [];
    const err = (m) => { if (errores.length < 12) errores.push(m); };
    const d = esObj(entrada) && entrada.app === APP_ID && 'datos' in entrada ? entrada.datos : entrada;

    if (!esObj(d)) {
      return { ok: false, errores: ['El archivo no tiene el formato de una copia de seguridad de esta aplicación.'] };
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
        if (!Number.isInteger(m.motores) || m.motores < 1 || m.motores > C.maxMotoresPorMesa) {
          err(`${n}: número de motores no válido.`);
        }
      });
    }

    if (!esObj(d.motores)) {
      err('Falta el estado de los motores.');
    } else {
      for (const [k, m] of Object.entries(d.motores)) {
        if (!/^[^#]+#\d+$/.test(k)) { err(`Motor con clave no válida: ${k}.`); continue; }
        if (!esObj(m) || !ESTADOS.includes(m.estado)) { err(`Motor ${k}: estado no válido.`); continue; }
        if (m.historial !== undefined && !Array.isArray(m.historial)) { err(`Motor ${k}: historial no válido.`); continue; }
        (m.historial || []).forEach((h, i) => { if (!esObj(h)) err(`Motor ${k}: historial ${i + 1} no válido.`); });
      }
    }

    if (!Array.isArray(d.averias)) {
      err('Falta la lista de averías.');
    } else {
      d.averias.forEach((a, i) => {
        const n = `Avería ${i + 1}`;
        if (!esObj(a)) { err(`${n}: formato no válido.`); return; }
        if (typeof a.id !== 'string' || !a.id) err(`${n}: falta el identificador.`);
        if (!Util.esFechaISO(a.fecha)) err(`${n}: fecha no válida.`);
        if (typeof a.mesaId !== 'string') err(`${n}: falta la zona.`);
        else if (!a.mesaId && !str(a.zonaOtra).trim()) err(`${n}: falta la zona.`);
        if (a.etiquetas !== undefined && !Array.isArray(a.etiquetas)) err(`${n}: etiquetas no válidas.`);
        if (a.enlaces !== undefined && !Array.isArray(a.enlaces)) err(`${n}: enlaces no válidos.`);
        if (a.paradaMin != null && !(typeof a.paradaMin === 'number' && isFinite(a.paradaMin) && a.paradaMin >= 0)) {
          err(`${n}: tiempo de parada no válido.`);
        }
      });
    }

    return { ok: errores.length === 0, errores, datos: d };
  }

  /** Copia limpia de unos datos ya validados (solo campos conocidos). */
  function limpiar(d) {
    const fecha = (v) => (Util.esFechaISO(v) ? v : '');
    const ts = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : null);
    const motores = {};
    for (const [k, m] of Object.entries(d.motores)) {
      const historial = (m.historial || []).map((h) => ({
        estado: h.estado === 'fuera' ? 'fuera' : 'incidencia',
        descripcion: str(h.descripcion),
        fechaInicio: fecha(h.fechaInicio),
        fechaFin: fecha(h.fechaFin),
        notas: str(h.notas),
        notasReparacion: str(h.notasReparacion),
      }));
      if (m.estado === 'servicio' && !historial.length) continue;
      motores[k] = {
        estado: m.estado,
        descripcion: m.estado === 'servicio' ? '' : str(m.descripcion),
        fechaInicio: m.estado === 'servicio' ? '' : fecha(m.fechaInicio),
        notas: m.estado === 'servicio' ? '' : str(m.notas),
        historial,
      };
    }
    const meta = esObj(d.meta) ? d.meta : {};
    return {
      version: 1,
      mesas: d.mesas.map((m) => ({ id: m.id, nombre: m.nombre.trim(), motores: m.motores })),
      motores,
      averias: d.averias.map((a) => ({
        id: a.id,
        fecha: a.fecha,
        mesaId: a.mesaId,
        zonaOtra: a.mesaId ? '' : str(a.zonaOtra).trim(),
        zonaNombre: str(a.zonaNombre),
        motor: str(a.motor).trim(),
        tipo: str(a.tipo) || 'Otra',
        sintoma: str(a.sintoma),
        causa: str(a.causa),
        solucion: str(a.solucion),
        paradaMin: typeof a.paradaMin === 'number' ? a.paradaMin : null,
        etiquetas: (a.etiquetas || []).map(str).map((t) => t.trim()).filter(Boolean),
        enlaces: (a.enlaces || []).map(str).map((t) => t.trim()).filter(Util.esEnlace),
        creado: ts(a.creado) || Date.now(),
        modificado: ts(a.modificado),
      })),
      meta: { ultimaCopia: ts(meta.ultimaCopia), primerDato: ts(meta.primerDato) },
    };
  }

  function cargar() {
    avisoCarga = null;
    indice = null;
    let raw = null;
    try {
      raw = localStorage.getItem(C.storageKey);
    } catch (e) {
      avisoCarga = 'El navegador no permite acceder a su almacenamiento local, así que los datos no se guardarán. (' + e.message + ')';
      guardadoOk = false;
      state = vacio();
      return;
    }
    if (!raw) { state = vacio(); return; }
    try {
      const d = JSON.parse(raw);
      const v = validar(d);
      if (!v.ok) throw new Error(v.errores.join(' '));
      state = limpiar(v.datos);
    } catch (e) {
      const apartado = C.storageKey + '-danado-' + Date.now();
      try { localStorage.setItem(apartado, raw); } catch (_) { /* sin espacio */ }
      avisoCarga = 'Los datos guardados estaban dañados y no se han podido leer. Se han apartado sin borrarlos ' +
        `(clave «${apartado}»). Puedes restaurar una copia de seguridad desde Ajustes.`;
      state = vacio();
    }
  }

  function tieneDatos() {
    return state.averias.length > 0 || Object.keys(state.motores).length > 0;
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

  /* --- mesas */

  const mesas = () => state.mesas;
  const mesa = (id) => state.mesas.find((m) => m.id === id) || null;

  function setMesas(lista) {
    state.mesas = lista.map((m) => ({ id: m.id, nombre: m.nombre.trim(), motores: m.motores }));
    return guardar();
  }

  /* --- motores */

  function motor(mesaId, n) {
    const m = state.motores[clave(mesaId, n)];
    return m || { estado: 'servicio', descripcion: '', fechaInicio: '', notas: '', historial: [] };
  }

  function guardarIncidencia(mesaId, n, datos) {
    const k = clave(mesaId, n);
    const prev = state.motores[k];
    state.motores[k] = {
      estado: datos.estado,
      descripcion: datos.descripcion,
      fechaInicio: datos.fechaInicio,
      notas: datos.notas,
      historial: prev ? prev.historial : [],
    };
    return guardar();
  }

  function limpiarMotorSiVacio(k) {
    const m = state.motores[k];
    if (m && m.estado === 'servicio' && !m.historial.length) delete state.motores[k];
  }

  function reparar(mesaId, n, { fechaFin, notasReparacion }) {
    const k = clave(mesaId, n);
    const m = state.motores[k];
    if (!m || m.estado === 'servicio') return true;
    m.historial.unshift({
      estado: m.estado,
      descripcion: m.descripcion,
      fechaInicio: m.fechaInicio,
      fechaFin,
      notas: m.notas,
      notasReparacion,
    });
    Object.assign(m, { estado: 'servicio', descripcion: '', fechaInicio: '', notas: '' });
    return guardar();
  }

  function borrarIncidencia(mesaId, n) {
    const k = clave(mesaId, n);
    const m = state.motores[k];
    if (!m) return true;
    Object.assign(m, { estado: 'servicio', descripcion: '', fechaInicio: '', notas: '' });
    limpiarMotorSiVacio(k);
    return guardar();
  }

  function borrarHistorial(mesaId, n, i) {
    const k = clave(mesaId, n);
    const m = state.motores[k];
    if (!m || !m.historial[i]) return true;
    m.historial.splice(i, 1);
    limpiarMotorSiVacio(k);
    return guardar();
  }

  /* --- averías */

  const averias = () => state.averias;
  const averia = (id) => state.averias.find((a) => a.id === id) || null;

  function zonaNombre(a) {
    if (a.mesaId) {
      const m = mesa(a.mesaId);
      return m ? m.nombre : (a.zonaNombre || a.mesaId);
    }
    return a.zonaOtra || 'Otra zona';
  }

  function guardarAveria(datos) {
    const ahora = Date.now();
    const m = datos.mesaId ? mesa(datos.mesaId) : null;
    const obj = {
      id: datos.id || Util.uid(),
      fecha: datos.fecha,
      mesaId: datos.mesaId || '',
      zonaOtra: datos.mesaId ? '' : datos.zonaOtra,
      zonaNombre: m ? m.nombre : '',
      motor: datos.motor,
      tipo: datos.tipo,
      sintoma: datos.sintoma,
      causa: datos.causa,
      solucion: datos.solucion,
      paradaMin: datos.paradaMin,
      etiquetas: datos.etiquetas,
      enlaces: datos.enlaces,
      creado: ahora,
      modificado: null,
    };
    const i = datos.id ? state.averias.findIndex((a) => a.id === datos.id) : -1;
    if (i >= 0) {
      obj.creado = state.averias[i].creado;
      obj.modificado = ahora;
      state.averias[i] = obj;
    } else {
      state.averias.push(obj);
    }
    return { ok: guardar(), averia: obj };
  }

  function borrarAveria(id) {
    state.averias = state.averias.filter((a) => a.id !== id);
    return guardar();
  }

  function averiasDeMotor(mesaId, n) {
    if (!indice) {
      indice = new Map();
      for (const a of state.averias) {
        const num = a.mesaId ? Util.motorNum(a.motor) : null;
        if (num == null) continue;
        const k = clave(a.mesaId, num);
        if (!indice.has(k)) indice.set(k, []);
        indice.get(k).push(a);
      }
    }
    return indice.get(clave(mesaId, n)) || [];
  }

  /** Resumen de un motor: averías, incidencias (abierta + historial), parada y última avería. */
  function statsMotor(mesaId, n) {
    const avs = averiasDeMotor(mesaId, n);
    const m = motor(mesaId, n);
    let parada = 0, ultima = '';
    for (const a of avs) {
      parada += a.paradaMin || 0;
      if (a.fecha > ultima) ultima = a.fecha;
    }
    return {
      averias: avs.length,
      incidencias: m.historial.length + (m.estado !== 'servicio' ? 1 : 0),
      paradaMin: parada,
      ultima,
    };
  }

  function motorTieneDatos(mesaId, n) {
    const m = state.motores[clave(mesaId, n)];
    return !!m || averiasDeMotor(mesaId, n).length > 0;
  }

  function mesaTieneDatos(mesaId) {
    const pref = mesaId + '#';
    return Object.keys(state.motores).some((k) => k.startsWith(pref)) ||
      state.averias.some((a) => a.mesaId === mesaId);
  }

  /* --- copias de seguridad */

  function exportar() {
    return { app: APP_ID, version: 1, exportado: new Date().toISOString(), datos: state };
  }

  function resumen(entrada) {
    const v = validar(entrada);
    if (!v.ok) return v;
    const d = v.datos;
    const motores = Object.values(d.motores);
    return {
      ok: true,
      errores: [],
      mesas: d.mesas.length,
      abiertas: motores.filter((m) => m.estado !== 'servicio').length,
      historial: motores.reduce((s, m) => s + (m.historial ? m.historial.length : 0), 0),
      averias: d.averias.length,
      exportado: esObj(entrada) && typeof entrada.exportado === 'string' ? entrada.exportado : null,
    };
  }

  function importar(entrada) {
    const v = validar(entrada);
    if (!v.ok) return v;
    state = limpiar(v.datos);
    avisoCarga = null;
    return { ok: guardar(), errores: [] };
  }

  function marcarCopia() {
    state.meta.ultimaCopia = Date.now();
    return guardar();
  }

  function necesitaCopia() {
    if (!tieneDatos()) return false;
    const desde = state.meta.ultimaCopia || state.meta.primerDato;
    return !!desde && Date.now() - desde > C.diasAvisoCopia * DIA_MS;
  }

  window.Util = Util;
  window.Store = {
    cargar,
    guardar,
    onChange: (f) => oyentes.push(f),
    get guardadoOk() { return guardadoOk; },
    get errorGuardado() { return errorGuardado; },
    get avisoCarga() { return avisoCarga; },
    get meta() { return state.meta; },
    tieneDatos,
    mesas, mesa, setMesas,
    motor, guardarIncidencia, reparar, borrarIncidencia, borrarHistorial,
    averias, averia, guardarAveria, borrarAveria, zonaNombre, averiasDeMotor,
    statsMotor, motorTieneDatos, mesaTieneDatos,
    validar, resumen, exportar, importar, marcarCopia, necesitaCopia,
  };
})();
