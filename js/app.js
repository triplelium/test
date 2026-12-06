// Lógica de interfaz.
(function () {
  const { zonas, estados } = window.APP_CONFIG;
  const db = window.MotoresDB;

  const $ = (id) => document.getElementById(id);
  const form = $('motorForm');
  const tbody = $('tbody');
  const emptyMsg = $('emptyMsg');

  function fillSelect(select, options) {
    for (const [value, label] of options) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = label;
      select.appendChild(opt);
    }
  }

  function cell(text, className) {
    const td = document.createElement('td');
    td.textContent = text;
    if (className) td.className = className;
    return td;
  }

  async function render() {
    let rows;
    try {
      rows = await db.getAll();
    } catch (err) {
      console.error(err);
      emptyMsg.textContent = 'Error abriendo la base de datos del navegador.';
      emptyMsg.hidden = false;
      return;
    }

    tbody.replaceChildren();
    emptyMsg.hidden = rows.length > 0;

    rows.reverse().forEach((r) => {
      const estado = estados[r.estado] || { label: r.estado, className: '' };
      const tr = document.createElement('tr');
      tr.append(
        cell(r.zona),
        cell(r.num),
        cell(estado.label, estado.className),
        cell(r.desc || '—'),
        cell(r.fecha),
      );
      const tdBtn = document.createElement('td');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'danger';
      btn.textContent = 'Borrar';
      btn.addEventListener('click', async () => {
        if (!confirm(`¿Borrar motor ${r.num} (${r.zona})?`)) return;
        await db.remove(r.id);
        render();
      });
      tdBtn.appendChild(btn);
      tr.appendChild(tdBtn);
      tbody.appendChild(tr);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const num = $('numMotor').value.trim();
    if (!num) { $('numMotor').focus(); return; }
    const entry = {
      zona: $('zona').value,
      num,
      estado: $('estado').value,
      desc: $('desc').value.trim(),
      fecha: new Date().toLocaleDateString('es-ES'),
      creado: Date.now(),
    };
    try {
      await db.add(entry);
      $('numMotor').value = '';
      $('desc').value = '';
      $('numMotor').focus();
      render();
    } catch (err) {
      console.error(err);
      alert('No se pudo guardar el registro.');
    }
  });

  // Tema claro/oscuro: auto -> claro -> oscuro
  const THEME_KEY = 'motores-theme';
  const themes = ['auto', 'light', 'dark'];
  const themeLabels = { auto: 'Tema: auto', light: 'Tema: claro', dark: 'Tema: oscuro' };
  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    $('themeBtn').textContent = themeLabels[t];
  }
  let theme = localStorage.getItem(THEME_KEY) || 'auto';
  applyTheme(theme);
  $('themeBtn').addEventListener('click', () => {
    theme = themes[(themes.indexOf(theme) + 1) % themes.length];
    localStorage.setItem(THEME_KEY, theme);
    applyTheme(theme);
  });

  fillSelect($('zona'), zonas.map((z) => [z, z]));
  fillSelect($('estado'), Object.entries(estados).map(([k, v]) => [k, v.label]));
  render();
})();
