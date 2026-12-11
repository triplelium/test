/*
 * Borrador de correo con vista previa.
 *
 * Sin servidor, la aplicación no puede enviar correos por sí misma. Prepara el
 * mensaje y ofrece:
 *  - «Copiar y abrir Outlook»: copia el mensaje con formato (tablas y colores)
 *    y abre un correo nuevo con destinatario y asunto; solo hay que pegar.
 *  - «Abrir en Outlook (solo texto)»: abre el correo con el texto ya escrito.
 *  - «Copiar con formato» y «Copiar texto».
 *
 * Por defecto se abre Outlook web (outlook.cloud.microsoft) en una pestaña nueva;
 * en Ajustes → Correo se puede cambiar a la aplicación de escritorio (mailto).
 *
 * Correo.abrir({ asunto, intro, bloques: [{ titulo, columnas: [..], filas: [[celda, ..]] }] })
 * Una celda puede ser texto o { texto, color, debajo } (etiqueta de color; «debajo»
 * es una lista opcional de líneas { texto, fuerte, color } que se ponen bajo la
 * etiqueta; si una línea lleva color, sale también como etiqueta de ese color).
 */
window.Correo = (function () {
  'use strict';

  const { el } = window.UI;
  // Por encima de estos caracteres el texto podría cortarse al pasarlo en el enlace.
  const LIMITE = { escritorio: 1800, web: 6000 };
  const OTRO = '__otro__';

  const textoCelda = (c) => {
    if (c && typeof c === 'object') return c.texto + (c.debajo && c.debajo.length ? ' (' + c.debajo.map((d) => d.texto).join('; ') + ')' : '');
    return c == null ? '' : String(c);
  };
  const esc = (s) => Util.escapeHtml(s);

  function htmlCorreo(m) {
    const p = (t) => t.trim()
      ? t.split(/\n{2,}/).map((par) => `<p style="margin:0 0 10px">${esc(par).replace(/\n/g, '<br>')}</p>`).join('')
      : '';
    const celda = (c) => {
      if (c && typeof c === 'object' && c.color) {
        const lineas = (c.debajo || []).map((d) => d.color
          ? `<div style="margin-top:4px"><span style="display:inline-block;padding:1px 8px;border-radius:10px;background:${d.color};color:${Util.contraste(d.color)};font-size:12px;font-weight:bold">${esc(d.texto).replace(/\n/g, '<br>')}</span></div>`
          : `<div style="margin-top:3px;font-size:12px;${d.fuerte ? 'font-weight:bold;color:#111' : 'color:#555'}">${esc(d.texto).replace(/\n/g, '<br>')}</div>`).join('');
        return `<span style="display:inline-block;padding:1px 8px;border-radius:10px;background:${c.color};color:${Util.contraste(c.color)};font-weight:bold;white-space:nowrap">${esc(c.texto)}</span>${lineas}`;
      }
      return esc(textoCelda(c)).replace(/\n/g, '<br>');
    };
    const td = 'border:1px solid #d1d5db;padding:4px 8px;vertical-align:top;text-align:left';
    const bloques = m.bloques.map((b) => {
      const filas = b.filas.filter((_, i) => b.incluir[i]);
      if (!filas.length) return '';
      return `<p style="margin:14px 0 6px;font-weight:bold">${esc(b.titulo)} (${filas.length})</p>` +
        '<table style="border-collapse:collapse;width:100%;font-family:Calibri,Arial,sans-serif;font-size:13px">' +
        `<thead><tr>${b.columnas.map((c) => `<th style="${td};background:#f3f4f6">${esc(c)}</th>`).join('')}</tr></thead>` +
        `<tbody>${filas.map((f) => `<tr>${f.map((c) => `<td style="${td}">${celda(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }).join('');
    return `<div style="font-family:Calibri,Arial,sans-serif;font-size:14px;color:#111">${p(m.intro)}${bloques}` +
      `${m.notas.trim() ? '<div style="margin-top:14px">' + p(m.notas) + '</div>' : ''}` +
      `<div style="margin-top:14px">${p(m.cierre)}</div></div>`;
  }

  function textoCorreo(m) {
    const partes = [];
    if (m.intro.trim()) partes.push(m.intro.trim());
    for (const b of m.bloques) {
      const filas = b.filas.filter((_, i) => b.incluir[i]);
      if (!filas.length) continue;
      partes.push(`${b.titulo.toUpperCase()} (${filas.length})\n` +
        filas.map((f) => '- ' + f.map(textoCelda).map((t) => t.replace(/\s*\n\s*/g, ' / ')).filter(Boolean).join(' · ')).join('\n'));
    }
    if (m.notas.trim()) partes.push(m.notas.trim());
    if (m.cierre.trim()) partes.push(m.cierre.trim());
    return partes.join('\n\n');
  }

  function mailto(m, cuerpo) {
    const q = [];
    if (m.cc.trim()) q.push('cc=' + encodeURIComponent(m.cc.trim()));
    q.push('subject=' + encodeURIComponent(m.asunto));
    if (cuerpo) q.push('body=' + encodeURIComponent(cuerpo.replace(/\r?\n/g, '\r\n')));
    return 'mailto:' + encodeURIComponent(m.para.trim()).replace(/%40/g, '@').replace(/%2C/gi, ',').replace(/%3B/gi, ';') + '?' + q.join('&');
  }

  /** Enlace de Outlook web para un correo nuevo (to, cc, subject, body). */
  function enlaceWeb(m, cuerpo) {
    const q = ['to=' + encodeURIComponent(m.para.trim().replace(/\s*[;,]\s*/g, ';'))];
    if (m.cc.trim()) q.push('cc=' + encodeURIComponent(m.cc.trim().replace(/\s*[;,]\s*/g, ';')));
    q.push('subject=' + encodeURIComponent(m.asunto));
    if (cuerpo) q.push('body=' + encodeURIComponent(cuerpo));
    const base = Store.ajustes().correoWeb;
    return base + (base.includes('?') ? '&' : '?') + q.join('&');
  }

  const esWeb = () => Store.ajustes().correoModo !== 'escritorio';
  const nombreDestino = () => (esWeb() ? 'Outlook web' : 'Outlook');

  /** Abre el correo nuevo en Outlook web (pestaña nueva) o en la aplicación de escritorio. */
  function abrirCorreo(m, cuerpo) {
    if (esWeb()) {
      // Sin 'noopener' en las opciones: con él window.open devuelve siempre null
      // y no se podría saber si el navegador bloqueó la ventana.
      const w = window.open(enlaceWeb(m, cuerpo), '_blank');
      if (w) w.opener = null;
      else UI.toast('El navegador ha bloqueado la ventana nueva: permite las ventanas emergentes para esta página');
      return;
    }
    const a = el('a', { href: mailto(m, cuerpo) });
    document.body.append(a);
    a.click();
    a.remove();
  }

  function abrir(op) {
    const aj = Store.ajustes();
    const dest = aj.destinatarios.slice().sort((a, b) => (b.predeterminado ? 1 : 0) - (a.predeterminado ? 1 : 0));
    const usuario = Auth.actual();
    const m = {
      para: dest.length && dest[0].email ? dest[0].email : '',
      cc: '',
      asunto: op.asunto || '',
      intro: op.intro != null ? op.intro : (dest.length && dest[0].nombre ? `Hola, ${dest[0].nombre}:` : 'Hola:'),
      notas: '',
      cierre: aj.firma.trim() || ('Un saludo,' + (usuario ? '\n' + usuario.nombre : '')),
      bloques: (op.bloques || []).map((b) => Object.assign({}, b, { incluir: b.filas.map(() => true) })),
    };

    const vista = el('div', { class: 'correo-vista', 'aria-label': 'Vista previa' });
    const cuentaTexto = el('p', { class: 'muted pequeno' });
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });

    function actualizar() {
      vista.innerHTML = htmlCorreo(m); // HTML generado aquí con todo el texto escapado
      const n = textoCorreo(m).length;
      cuentaTexto.textContent = n > LIMITE[esWeb() ? 'web' : 'escritorio']
        ? `El mensaje es largo (${n} caracteres): «Abrir en ${nombreDestino()} (solo texto)» podría cortarlo. Usa «Copiar y abrir ${nombreDestino()}».`
        : '';
      err.hidden = true;
    }

    const campoTexto = (etiqueta, clave, filas) => el('label', {}, etiqueta,
      filas
        ? el('textarea', { rows: String(filas), value: m[clave], oninput: (e) => { m[clave] = e.target.value; actualizar(); } })
        : el('input', { type: 'text', value: m[clave], oninput: (e) => { m[clave] = e.target.value; actualizar(); } }));

    // Destinatario: lista de Ajustes + «otro».
    const inPara = el('input', {
      type: 'email', multiple: true, value: m.para, placeholder: 'correo@empresa.com', 'aria-label': 'Correo del destinatario',
      oninput: (e) => { m.para = e.target.value; },
    });
    const selPara = el('select', {
      'aria-label': 'Destinatario',
      onchange: (e) => {
        const d = dest.find((x) => x.id === e.target.value);
        inPara.value = m.para = d ? d.email : '';
        if (d && d.nombre && /^Hola(, .*)?:$/.test(m.intro.split('\n')[0])) {
          m.intro = m.intro.replace(/^Hola(, [^\n]*)?:/, `Hola, ${d.nombre}:`);
          areaIntro.value = m.intro;
        }
        actualizar();
        if (!d) inPara.focus();
      },
    },
    dest.map((d) => el('option', { value: d.id, text: d.nombre + (d.email ? ` <${d.email}>` : ' (sin correo)') })),
    el('option', { value: OTRO, text: 'Otro destinatario…' }));
    if (!dest.length) selPara.value = OTRO;
    const avisoSinCorreo = dest.length && !dest[0].email
      ? el('p', { class: 'aviso pequeno', text: `«${dest[0].nombre}» no tiene correo guardado. Escríbelo abajo o añádelo en Ajustes → Correo.` })
      : null;

    const areaIntro = el('textarea', { rows: '3', value: m.intro, oninput: (e) => { m.intro = e.target.value; actualizar(); } });

    const listas = m.bloques.map((b) => el('fieldset', { class: 'correo-bloque' },
      el('legend', { text: b.titulo }),
      el('label', { class: 'check' },
        UI.el('input', {
          type: 'checkbox', checked: true,
          onchange: (e) => {
            b.incluir = b.incluir.map(() => e.target.checked);
            e.target.closest('fieldset').querySelectorAll('.correo-fila input').forEach((c) => { c.checked = e.target.checked; });
            actualizar();
          },
        }), 'Todas'),
      el('div', { class: 'correo-filas' }, b.filas.map((f, i) => el('label', { class: 'check correo-fila' },
        el('input', { type: 'checkbox', checked: true, onchange: (e) => { b.incluir[i] = e.target.checked; actualizar(); } }),
        f.map(textoCelda).filter(Boolean).join(' · '))))));

    const datos = () => {
      if (!m.para.trim()) { UI.error(err, 'Indica el correo del destinatario.', inPara); return false; }
      return true;
    };

    const btnCopiarAbrir = el('button', {
      type: 'button', class: 'btn', text: 'Copiar y abrir ' + nombreDestino(),
      title: 'Copia el mensaje con formato y abre un correo nuevo' + (esWeb() ? ' en Outlook web (pestaña nueva)' : '') + ': pega con Ctrl+V',
      onclick: async () => {
        if (!datos()) return;
        const ok = await UI.copiar(htmlCorreo(m), textoCorreo(m));
        abrirCorreo(m, '');
        UI.toast(ok ? 'Mensaje copiado: pégalo en el cuerpo del correo con Ctrl+V' : `No se pudo copiar; usa «Abrir en ${nombreDestino()} (solo texto)»`);
        registrar();
      },
    });
    const btnTexto = el('button', {
      type: 'button', class: 'btn secundario', text: `Abrir en ${nombreDestino()} (solo texto)`,
      onclick: () => { if (!datos()) return; abrirCorreo(m, textoCorreo(m)); registrar(); },
    });
    const btnCopiarFormato = el('button', {
      type: 'button', class: 'btn ghost', text: 'Copiar con formato',
      onclick: async () => UI.toast(await UI.copiar(htmlCorreo(m), textoCorreo(m)) ? 'Copiado con formato' : 'No se pudo copiar'),
    });
    const btnCopiarTexto = el('button', {
      type: 'button', class: 'btn ghost', text: 'Copiar texto',
      onclick: async () => UI.toast(await UI.copiar('', textoCorreo(m)) ? 'Texto copiado' : 'No se pudo copiar'),
    });

    let registrado = false;
    function registrar() {
      if (registrado) return;
      registrado = true;
      Store.registrar('correo', 'preparado', `Correo a ${m.para.trim()}: ${m.asunto}`, '');
    }

    UI.dialogo({
      titulo: 'Preparar correo',
      ancho: 'enorme',
      cuerpo: el('div', { class: 'correo' },
        el('div', { class: 'correo-editor' },
          el('label', {}, 'Para', selPara),
          inPara,
          avisoSinCorreo,
          campoTexto('CC (opcional)', 'cc'),
          campoTexto('Asunto', 'asunto'),
          el('label', {}, 'Texto inicial', areaIntro),
          listas,
          campoTexto('Comentarios', 'notas', 3),
          campoTexto('Despedida y firma', 'cierre', 3)),
        el('div', { class: 'correo-previa' },
          el('h3', { text: 'Vista previa' }),
          vista,
          cuentaTexto)),
      pie: [err, UI.botonCancelar('Cerrar'), btnCopiarTexto, btnCopiarFormato, btnTexto, btnCopiarAbrir],
    });
    actualizar();
  }

  return { abrir, htmlCorreo, textoCorreo, enlaceWeb };
})();
