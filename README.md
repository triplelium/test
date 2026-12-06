# Lista de motores

Aplicación web mínima para registrar motores fuera de servicio o con incidencia.
Sin dependencias ni compilación: HTML, CSS y JavaScript puros. Los datos se guardan
en el navegador con IndexedDB y funciona sin conexión.

## Uso

Abre `index.html` directamente en el navegador (doble clic), o sírvelo con cualquier
servidor estático, por ejemplo:

```bash
python3 -m http.server 8000
```

## Estructura

```
index.html      Página principal
css/styles.css  Estilos (tema claro/oscuro)
js/config.js    Zonas y estados (edítalo para cambiar las opciones)
js/db.js        Acceso a IndexedDB (getAll, add, remove)
js/app.js       Lógica de la interfaz
```

Los datos son locales a cada navegador y dispositivo: no se comparten entre equipos.
