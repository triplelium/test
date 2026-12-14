# Motores y averías · Laminación

Aplicación web para llevar:
- el estado de los motores de las mesas de rodillos;
- un registro de averías y sus soluciones;
- el material que hay que pedir al almacén.

- No necesita instalar nada, ni internet, ni servidor.
- Funciona en **Edge** o **Chrome**. En Internet Explorer no funciona, y tampoco en
  Edge en «modo Internet Explorer». Si se abre en un navegador que no es compatible,
  la propia página lo dice.
- Los datos se guardan en el propio navegador.

## Cómo abrirla

1. Descarga el proyecto (en GitHub: botón verde **Code** → **Download ZIP**) y
   descomprímelo en una carpeta, por ejemplo `Documentos\MotoresLaminacion`.
2. Haz clic derecho en **`index.html`** → **Abrir con** → **Microsoft Edge** (o Chrome).
3. Opcional: crea un acceso directo a `index.html` en el escritorio o añádelo a
   favoritos para abrirlo siempre igual.

Abre siempre la aplicación **con el mismo navegador y el mismo usuario de Windows**.
Los datos están guardados en ese navegador; si la abres con otro (por ejemplo
Chrome en lugar de Edge), aparecerá vacía. Puedes mover la carpeta sin perder datos.

**En iPhone o iPad** no se puede abrir el archivo desde la app Archivos ni desde un
correo, porque así no se ejecuta. Tiene que estar publicada en una dirección web
(https://…) y abrirse con Safari. Aun así, los datos del móvil serían distintos de los
del PC.

### Si ya usabas la versión anterior
La primera vez que se abre esta versión, la aplicación **convierte los datos** al nuevo
formato y avisa arriba. Los datos originales se quedan sin tocar en el navegador.
Al convertir:
- Las averías dejan de estar ligadas a un motor: la mesa pasa a ser la «zona» y el
  número de motor, el «equipo».
- Los tiempos de parada ya no se usan y no se convierten.
- Lo registrado antes aparece firmado como «(versión anterior)».

Las copias de seguridad de la versión anterior también se pueden restaurar.

## Usuarios y claves

**Por defecto está desactivado:** la aplicación no pide usuario ni clave, Ajustes está
abierto y los cambios no llevan nombre. Se activa en **Ajustes → Usuarios y claves**
(al activarlo se crea o se pide un administrador) y se puede volver a desactivar; los
usuarios guardados se conservan. Lo que sigue explica cómo funciona cuando está activado.

Para **hacer cualquier cambio** hay que identificarse con un usuario y su clave:
incidencias, averías, almacén y ajustes. Cada cambio queda firmado con el nombre de
quien lo hace, y todo se apunta en el **registro de actividad**. Para consultar no hace
falta identificarse.

- La primera vez que alguien intenta cambiar algo, la aplicación pide **crear el primer
  usuario**, que será administrador. Después muestra un **código de recuperación**:
  apúntalo, porque solo se ve en ese momento. Sirve para poner una clave nueva si
  ningún administrador recuerda la suya.
- Los administradores dan de alta al resto en **Ajustes → Usuarios y claves**. Desde
  ahí también pueden cambiar nombres y claves y decidir quién es administrador.
- **Qué puede hacer cada uno:**
  - **Cualquier usuario:** añadir, editar, resolver y reabrir incidencias; marcar si un
    motor está desconectado o desacoplado; añadir y editar averías; y el almacén.
  - **Cualquier usuario** también crea acotados y mete, mueve o borra motores en ellos.
  - **Solo administradores:** borrar incidencias y averías, y cambiar los Ajustes. Si
    un usuario normal pulsa «Borrar», la aplicación pide la clave de un administrador.
- La sesión se cierra sola tras 15 minutos sin actividad (se puede cambiar en Ajustes)
  o con el botón **Salir**.

**Importante:** sin servidor no hay seguridad real. La clave sirve para saber quién
hizo cada cambio y evitar cambios por descuido. Alguien con conocimientos técnicos
podría saltársela, así que no uses una clave que uses en otros sitios.

## Qué hace

**Motores**
- Una tarjeta por mesa con un cuadrado numerado por motor. Cada cuadrado lleva el
  color de su estado, y el número se pone en blanco o negro para que se lea bien.
- Al pasar el ratón por un motor se ven sus **incidencias activas** y, aparte, las
  últimas resueltas.
- Un motor puede tener **varias incidencias activas a la vez**. Toma el color de la
  más grave, y un número pequeño indica cuántas tiene.
- La ficha de un motor permite:
  - añadir incidencias (estado, subcategoría, descripción, fecha y notas);
  - editarlas, marcarlas como resueltas, reabrirlas o borrarlas (borrar solo los
    administradores);
  - si el motor está **fuera de servicio**, marcar si está **desconectado** y/o
    **desacoplado**. Se puede cambiar en cualquier momento desde la ficha, y se ve en
    la tabla, en el recuadro al pasar el ratón y en los correos;
  - mientras escribes la descripción, ver las averías parecidas ya registradas.
- **📅 Filtro por fechas:**
  - En el calendario, el primer día que pulsas es el inicio y el segundo, el final
    (si pulsas solo uno, se filtra ese día). Los días con cambios llevan un punto.
  - Las mesas muestran el estado que tenían al final de esa fecha, y los motores con
    cambios llevan un punto blanco.
  - La tabla distingue las incidencias **nuevas**, **resueltas**, **modificadas** y
    las **activas de antes**.
  - Todo se puede enviar por correo, por ejemplo lo que cambió en un día concreto.
- **Listado de incidencias:**
  - Un **filtro de día** arriba muestra, por defecto, las incidencias que cambiaron
    **hoy** (nuevas, resueltas o modificadas). Puedes elegir otro día en el
    calendario, volver con **Hoy** o ver **Todos los días**.
  - Con los botones **Activas / Resueltas / Todas** se ven también las resueltas, sin
    entrar en cada motor. Las resueltas muestran la fecha en que se resolvieron.
- **Enviar las incidencias por correo:**
  - **✉ Enviar por correo** envía lo que se ve en la lista (por defecto, los cambios
    de hoy). Si marcas casillas en la tabla, se envían solo las seleccionadas.
  - Con el filtro de fechas por rango, «Enviar las del rango» manda solo los cambios y
    «Enviar todas» añade también las activas de antes.
  - En el correo las incidencias van **ordenadas por mesa**, en el orden de
    Ajustes → Mesas (de la 7 y la 0 hasta la tijera), y luego por motor.
  - Debajo del estado se ve si el motor está **desconectado** o **desacoplado** (en
    negrita cuando sí) y la **solución** aplicada en una etiqueta verde, si está resuelta.

- **Presión de los motores:** en la pantalla principal hay una tarjeta con la
  **presión del motor superior** y la del **inferior**. Cada día se apunta con
  «+ Apuntar presión de hoy» (o se corrige con «✎ Corregir»). Al pasar el ratón por un
  valor se ven los **últimos 5 valores** con lo que subió (▲) o bajó (▼) cada día; en el
  móvil se ven al pulsar el valor. La unidad (bar) se cambia en `js/config.js`
  (`unidadPresion`).

**Averías**
- Es un registro de averías y soluciones para consultarlo cuando vuelvan a pasar, y
  es **independiente** del estado de los motores.
- Cada avería guarda fecha, zona, equipo, tipo, síntoma, causa, solución y etiquetas.
  Las averías antiguas que tenían enlaces a SharePoint los conservan y los siguen
  mostrando.
- Hay un buscador (sin distinguir mayúsculas ni acentos) y filtros por zona, tipo,
  etiqueta y fechas. El buscador busca primero en este registro. Si no aparece, el
  botón **🔎 Consultar en SharePoint** busca el mismo texto en SharePoint (pestaña nueva).
- Al escribir una avería nueva aparecen debajo las parecidas ya registradas, con su
  solución, y el botón **Consultar en SharePoint** para buscar el síntoma allí. Lo mismo
  ocurre al añadir una incidencia a un motor.

**Almacén**
- El botón **+ Añadir material** está bien visible debajo del título.
- Lista del material necesario: nombre, cantidad, unidad, referencia, para qué es,
  notas y si es urgente.
- El cuadro **Recibido** marca una línea como recibida, con la fecha y quién lo hizo.
- Con las casillas de la izquierda se seleccionan varias líneas para **enviarlas por
  correo**, marcarlas como recibidas o borrarlas de una vez.
- La pestaña muestra cuántas líneas quedan pendientes.

**Acotado**
- Empieza vacío. Se crean uno o varios **acotados por nombre** (por ejemplo «Para
  reparar» o «Para planta») y en cada uno se añaden motores indicando su **zona**
  (sugiere las mesas y las zonas ya usadas) y, si se quiere, el número de motor, su
  identificación (nº de serie, marca…) y notas.
- Pulsando un acotado se ven solo sus motores; «Todos» los muestra todos.
- Con las casillas se seleccionan varios motores para **moverlos a otro acotado**,
  enviarlos por correo (agrupados por acotado) o borrarlos.
- Los acotados se pueden renombrar o borrar (si tienen motores, avisa de que se
  borran también).

**Estadísticas**
- Incidencias por mesa y por estado, los motores con más incidencias, y las averías
  por tipo, zona y etiqueta.
- Se pueden filtrar por periodo y enviar como resumen por correo.

**Enviar por correo**
- Casi todas las pantallas tienen un botón **✉**. Envía lo seleccionado o, si no hay
  nada seleccionado, todo lo que se ve.
- Se abre un borrador con **vista previa al lado**. En él se puede:
  - elegir el destinatario (Piriz sale el primero);
  - cambiar el asunto y los textos;
  - quitar líneas y añadir comentarios.
- Para enviarlo:
  - **Copiar y abrir Outlook web** copia el mensaje con tablas y colores y abre en una
    pestaña nueva un correo de **Outlook web** (outlook.cloud.microsoft) con el
    destinatario y el asunto puestos. Solo hay que pegar (Ctrl+V) y enviar.
  - **Abrir en Outlook web (solo texto)** abre el correo con el texto ya escrito, sin
    formato. Si el mensaje es muy largo, puede cortarse.
  - Si el navegador bloquea la pestaña nueva, hay que permitir las ventanas emergentes
    para esta página.
- El correo de Piriz y los demás destinatarios se configuran en **Ajustes → Correo**.
  Ahí también se puede volver a la aplicación de escritorio de Outlook o cambiar la
  dirección de Outlook web.

**Ajustes** (solo administradores)
- **Usuarios y claves.**
- **Estados de los motores:**
  - nombre y color de cada estado, y su orden de gravedad;
  - añadir y quitar estados;
  - añadir y quitar subcategorías de cada estado, cada una con su propio color o con
    el del estado;
  - elegir qué estados preguntan si el motor está desconectado / desacoplado (por
    defecto, «Fuera de servicio»).
- **Mesas:** nombre, número de motores, en qué número empieza la numeración (**0 o 1**) y orden. El orden se cambia con **↑ Subir / ↓ Bajar**,
  y **+ Mesa debajo** añade una mesa nueva entre dos
  sin tener que mover las demás. Si al reducir quedan fuera motores con
  incidencias, avisa antes de guardar (los datos no se borran).
- **Listas:** tipos de avería y unidades del almacén.
- **Correo:** destinatarios, firma, y si se abre Outlook web o la aplicación de escritorio.
- **General:** título, minutos de sesión, aviso de copia de seguridad y búsqueda de
  SharePoint.
- **Copias de seguridad** y exportación a Excel de averías, incidencias, almacén y acotados.
- **Registro de actividad:** quién hizo cada cambio y cuándo, con buscador y
  exportación.

## Copias de seguridad

Los datos **solo están en el navegador de ese PC**. Si se borran los datos de
navegación, se reinstala el navegador o se cambia de PC, se pierden. Por eso:

### Hacer una copia
1. Ve a **Ajustes → Copia de seguridad**, o usa el aviso que sale arriba cuando toca.
2. Pulsa **Descargar copia (.json)**. Se descarga un archivo
   `copia-motores-AAAA-MM-DD.json` en la carpeta de descargas.
3. Guarda ese archivo en un sitio seguro: carpeta de red, OneDrive o SharePoint.

### Restaurar una copia
1. Ve a **Ajustes → Copia de seguridad → Restaurar desde copia (.json)…**.
2. Elige el archivo. La aplicación lo comprueba y muestra un resumen. Si el archivo no
   es válido, no cambia nada.
3. Pulsa **Sustituir los datos actuales** y otra vez para confirmar.
   **Se reemplazan todos los datos actuales, usuarios incluidos**, por los de la copia.

Así también se pasan los datos a otro PC o navegador: descarga una copia en uno y
restáurala en el otro.

## Cambiar la configuración inicial

Casi todo se cambia desde **Ajustes**. El archivo `js/config.js` (se edita con el Bloc
de notas) tiene los valores con los que arranca la aplicación la primera vez, o al
pulsar «Valores por defecto»: mesas, estados y subcategorías, tipos de avería,
unidades y destinatarios.

## Estructura

```
index.html            Página y aviso de navegador no compatible
css/styles.css        Estilos (claro/oscuro automático, pantalla grande y móvil)
js/config.js          Valores iniciales
js/store.js           Datos: guardado, conversión de la versión anterior, validación y copias
js/ui.js              Utilidades de interfaz: diálogos, tooltip, portapapeles, CSV
js/auth.js            Usuarios, claves y sesión
js/calendario.js      Selector de fecha o rango
js/correo.js          Borrador de correo con vista previa
js/motores.js         Pestaña Motores
js/averias.js         Pestaña Averías
js/almacen.js         Pestaña Almacén
js/estadisticas.js    Pestaña Estadísticas
js/ajustes.js         Pestaña Ajustes
js/app.js             Navegación, avisos y arranque
```

HTML, CSS y JavaScript puros, sin dependencias ni compilación. Los scripts son
clásicos (no módulos) para que funcione abriendo el archivo con doble clic.
