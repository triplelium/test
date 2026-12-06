# Motores y averías · Laminación

Aplicación web para llevar el estado de los motores de las mesas de rodillos de la
línea de laminación y un registro de averías.

- No necesita instalar nada, ni internet, ni servidor.
- Funciona en **Edge** o **Chrome** del PC del trabajo.
- Los datos se guardan en el propio navegador.

## Cómo abrirla

1. Descarga el proyecto (en GitHub: botón verde **Code** → **Download ZIP**) y
   descomprímelo en una carpeta, por ejemplo `Documentos\MotoresLaminacion`.
2. Haz doble clic en **`index.html`**. Se abre en el navegador.
3. Opcional: crea un acceso directo a `index.html` en el escritorio o añádelo a
   favoritos para abrirlo siempre igual.

Abre siempre la aplicación **con el mismo navegador y el mismo usuario de Windows**.
Los datos están guardados en ese navegador; si la abres con otro (por ejemplo
Chrome en lugar de Edge), aparecerá vacía. Puedes mover la carpeta sin perder datos.

## Qué hace

**Motores**
- Vista general: una tarjeta por mesa con el total de motores, los que están fuera de
  servicio y con incidencia, y una tira de colores con todos sus motores. Debajo, una
  tabla con los motores que no están en servicio, filtrable por mesa y estado.
- Al pulsar una mesa se ve la cuadrícula de motores (verde: en servicio, naranja: con
  incidencia, rojo: fuera de servicio). Al pasar el ratón por un motor se ven sus
  averías, incidencias y tiempo de parada acumulado.
- Al pulsar un motor se abre su ficha: incidencia actual, botones para añadir, editar,
  marcar reparado o borrar, el historial de incidencias anteriores y las averías
  registradas para ese motor. «Registrar avería» abre el formulario con la mesa y el
  motor ya rellenados.

**Averías**
- Registro con fecha, mesa o zona, motor o equipo, tipo, síntoma, causa, solución,
  tiempo de parada, etiquetas y enlaces a documentos de SharePoint.
- Buscador (sin distinguir mayúsculas ni acentos) y filtros por zona, tipo y etiqueta.
- Mientras escribes el síntoma de una avería nueva, aparecen debajo las averías
  parecidas ya registradas (primero las de la misma zona).
- «Buscar en SharePoint» abre la búsqueda de SharePoint con el texto del buscador.

**Estadísticas**
- Ranking de averías e incidencias por motor o equipo, con tiempo de parada, última
  avería y tipo más frecuente. Se puede filtrar por zona y periodo.

**Ajustes**
- Cambiar el nombre y el número de motores de cada mesa. Si al reducirlo quedan fuera
  motores con datos, avisa antes de guardar (los datos no se borran).
- Copias de seguridad y exportación a Excel (ver abajo).

## Copias de seguridad

Los datos **solo están en el navegador de ese PC**. Si se borran los datos de
navegación, se reinstala el navegador o se cambia de PC, se pierden. Por eso:

### Hacer una copia
1. Ve a **Ajustes → Copia de seguridad**.
2. Pulsa **Descargar copia (.json)**. Se descarga un archivo
   `copia-motores-AAAA-MM-DD.json` en la carpeta de descargas.
3. Guarda ese archivo en un sitio seguro: carpeta de red, OneDrive o SharePoint.

Si hay datos y han pasado más de 30 días desde la última copia, la aplicación muestra
un aviso arriba con un botón para descargarla.

### Restaurar una copia
1. Ve a **Ajustes → Copia de seguridad → Restaurar desde copia (.json)…**.
2. Elige el archivo. La aplicación lo comprueba y muestra un resumen (mesas,
   incidencias, averías). Si el archivo no es válido, no cambia nada.
3. Pulsa **Sustituir los datos actuales** y otra vez para confirmar.
   **Se reemplazan todos los datos actuales** por los de la copia.

Así también se pasan los datos a otro PC o navegador: descarga una copia en uno y
restáurala en el otro.

### Exportar a Excel
**Ajustes → Exportar averías a CSV (Excel)** descarga un archivo `.csv` que se abre
directamente con Excel (separado por `;`, con acentos correctos).

## Cambiar la configuración

- Las mesas se pueden cambiar desde **Ajustes**.
- Los valores iniciales de las mesas, los tipos de avería, la dirección de búsqueda de
  SharePoint y los días del aviso de copia están en `js/config.js` (se puede editar
  con el Bloc de notas). Las mesas de ese archivo solo se usan la primera vez o al
  pulsar «Valores por defecto» en Ajustes.

## Notas

- Las fechas se muestran como dd/mm/aaaa. En los campos de fecha de los formularios,
  el formato lo pone el navegador según su idioma (en Edge o Chrome en español,
  dd/mm/aaaa).
- Si el navegador no puede guardar (por ejemplo, por falta de espacio), aparece un
  aviso rojo arriba: descarga una copia de seguridad en ese momento.
- Si tienes la aplicación abierta en dos pestañas, los cambios de una se ven en la otra.

## Estructura

```
index.html        Página y formularios
css/styles.css    Estilos (claro/oscuro automático, pantalla grande y móvil)
js/config.js      Mesas iniciales y opciones editables
js/store.js       Datos: guardado en localStorage, validación y copias
js/motores.js     Menú Motores: vista general, vista por mesa y ficha
js/averias.js     Menú Averías, averías parecidas, estadísticas y CSV
js/app.js         Navegación, avisos, Ajustes y utilidades de interfaz
```

HTML, CSS y JavaScript puros, sin dependencias ni compilación. Los scripts son
clásicos (no módulos) para que funcione abriendo el archivo con doble clic.
