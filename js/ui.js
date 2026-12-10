/*
 * Utilidades de interfaz (UI): creación de elementos, diálogos, botones de
 * borrado en dos pasos, avisos, descargas, portapapeles y tooltip.
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const PROPIEDADES = new Set(['value', 'checked', 'selected', 'disabled', 'hidden', 'required', 'indeterminate']);

  /** Crea un elemento. Los textos siempre se insertan como texto (nunca HTML). */
  function el(tag, props, ...hijos) {
    const e = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'dataset') Object.assign(e.dataset, v);
        else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
        else if (k === 'tip') tip(e, v);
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

  /** Cuadrado/pastilla de color con texto legible encima. */
  function colorear(elemento, color) {
    elemento.style.background = color;
    elemento.style.color = Util.contraste(color);
    return elemento;
  }

  /** Insignia con el nombre del estado y su color. */
  function insignia(texto, color) {
    return colorear(el('span', { class: 'badge', text: texto }), color);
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
    tToast = setTimeout(() => t.classList.remove('visible'), 2600);
  }

  /** Muestra un error en una caja (texto vacío la oculta) y enfoca el campo. */
  function error(caja, msg, campo) {
    if (typeof caja === 'string') caja = $(caja);
    caja.textContent = msg;
    caja.hidden = !msg;
    if (msg && campo) (typeof campo === 'string' ? $(campo) : campo).focus();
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

  /** Celda de CSV segura para Excel (separador ;). */
  function celdaCSV(v, esTexto = true) {
    let s = v == null ? '' : String(v);
    if (esTexto && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmulas
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function descargarCSV(nombre, cabecera, filas) {
    const lineas = [cabecera.map((c) => celdaCSV(c)).join(';')]
      .concat(filas.map((f) => f.map((v) => (typeof v === 'number' ? String(v).replace('.', ',') : celdaCSV(v))).join(';')));
    descargar(nombre, '﻿' + lineas.join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
  }

  /**
   * Diálogo modal creado al vuelo. Se elimina del documento al cerrarse.
   * opciones: { titulo, cuerpo (Node|array), pie (Node|array), ancho: 'normal'|'ancho'|'enorme', form: bool, alEnviar, alCerrar }
   */
  function dialogo(op) {
    const cerrar = el('button', { type: 'button', class: 'btn ghost icono', 'aria-label': 'Cerrar', text: '✕' });
    const tituloId = 'dlg-' + Util.uid();
    const cuerpo = el('div', { class: 'dlg-cuerpo' }, op.cuerpo);
    const pie = op.pie ? el('div', { class: 'dlg-pie' }, op.pie) : null;
    const interior = op.form
      ? el('form', { novalidate: true, onsubmit: (e) => { e.preventDefault(); if (op.alEnviar) op.alEnviar(e); } })
      : el('div', { class: 'dlg-col' });
    llenar(interior, el('div', { class: 'dlg-cab' }, el('h2', { id: tituloId, text: op.titulo }), cerrar), cuerpo, pie);
    const d = el('dialog', { class: 'dlg' + (op.ancho ? ' dlg-' + op.ancho : ''), 'aria-labelledby': tituloId }, interior);
    cerrar.addEventListener('click', () => d.close());
    d.addEventListener('close', () => { if (op.alCerrar) op.alCerrar(); d.remove(); });
    d.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) d.close(); });
    document.body.append(d);
    d.showModal();
    const foco = d.querySelector('[autofocus]') || cuerpo.querySelector('input:not([type=checkbox]):not([type=hidden]), select, textarea');
    if (foco) foco.focus();
    return d;
  }

  const botonCancelar = (texto = 'Cancelar') => el('button', { type: 'button', class: 'btn ghost', 'data-cerrar': '', text: texto });

  /** Copia al portapapeles: HTML con formato (si se puede) y texto plano. */
  async function copiar(html, texto) {
    try {
      if (html && window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([texto], { type: 'text/plain' }),
        })]);
        return true;
      }
      if (!html && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(texto);
        return true;
      }
    } catch (_) { /* se prueba el método antiguo */ }
    // Método antiguo: seleccionar un elemento oculto y copiar.
    const caja = el('div', { class: 'copia-oculta', contenteditable: 'true' });
    if (html) caja.innerHTML = html; else caja.textContent = texto;
    document.body.append(caja);
    const sel = window.getSelection();
    const r = document.createRange();
    r.selectNodeContents(caja);
    sel.removeAllRanges();
    sel.addRange(r);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    sel.removeAllRanges();
    caja.remove();
    return ok;
  }

  /* --------------------------------------------------------------- tooltip */
  // Aparece al instante. El contenido se genera al pasar el ratón: UI.tip(elemento, () => Node|string)

  const tips = new WeakMap();
  function tip(elemento, contenido) {
    tips.set(elemento, contenido);
    elemento.setAttribute('data-tip', '');
    return elemento;
  }

  let tipObjetivo = null;
  function mostrarTip(t) {
    const caja = $('tooltip');
    tipObjetivo = t;
    const c = tips.get(t);
    const valor = typeof c === 'function' ? c() : c;
    if (valor == null || valor === '') { caja.hidden = true; return; }
    llenar(caja, valor instanceof Node ? valor : el('div', { class: 'tip-texto', text: String(valor) }));
    caja.hidden = false;
    const r = t.getBoundingClientRect();
    const tr = caja.getBoundingClientRect();
    let top = r.top - tr.height - 8;
    if (top < 4) top = r.bottom + 8;
    if (top + tr.height > window.innerHeight - 4) top = Math.max(4, window.innerHeight - tr.height - 4);
    const left = Math.max(4, Math.min(r.left + r.width / 2 - tr.width / 2, window.innerWidth - tr.width - 4));
    caja.style.top = top + 'px';
    caja.style.left = left + 'px';
  }
  function ocultarTip() { tipObjetivo = null; const c = $('tooltip'); if (c) c.hidden = true; }
  function sobre(e) {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t === tipObjetivo) return;
    if (t && tips.has(t)) mostrarTip(t); else ocultarTip();
  }
  document.addEventListener('mouseover', sobre);
  document.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches(':focus-visible')) sobre(e); });
  document.addEventListener('focusout', ocultarTip);
  document.addEventListener('mouseleave', ocultarTip);
  document.addEventListener('touchstart', ocultarTip, { passive: true });
  window.addEventListener('scroll', ocultarTip, true);

  /** Casilla «seleccionar todo» enlazada a un conjunto de ids. */
  function casillaTodos(ids, seleccion, alCambiar) {
    const todos = ids.length > 0 && ids.every((id) => seleccion.has(id));
    const alguno = ids.some((id) => seleccion.has(id));
    return el('input', {
      type: 'checkbox',
      'aria-label': 'Seleccionar todo',
      checked: todos,
      indeterminate: alguno && !todos,
      disabled: !ids.length,
      onchange: (e) => {
        ids.forEach((id) => (e.target.checked ? seleccion.add(id) : seleccion.delete(id)));
        alCambiar();
      },
    });
  }

  function casilla(id, seleccion, alCambiar, etiqueta) {
    return el('input', {
      type: 'checkbox',
      'aria-label': etiqueta || 'Seleccionar',
      checked: seleccion.has(id),
      onclick: (e) => e.stopPropagation(),
      onchange: (e) => { if (e.target.checked) seleccion.add(id); else seleccion.delete(id); alCambiar(); },
    });
  }

  /** Línea «Creado por X el … · Modificado por Y el …». */
  function firma(x, extra) {
    const partes = [];
    partes.push(`Creado${x.creadoPor ? ' por ' + x.creadoPor : ''} el ${Util.fmtTsHora(x.creado)}`);
    if (x.modificado) partes.push(`modificado${x.modificadoPor ? ' por ' + x.modificadoPor : ''} el ${Util.fmtTsHora(x.modificado)}`);
    if (extra) partes.push(extra);
    return el('p', { class: 'firma', text: partes.join(' · ') });
  }

  window.UI = {
    el, llenar, colorear, insignia, botonBorrar, armar, toast, error, descargar, descargarCSV, celdaCSV,
    dialogo, botonCancelar, copiar, tip, ocultarTip, casillaTodos, casilla, firma,
  };
})();
