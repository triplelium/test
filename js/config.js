/*
 * Configuración INICIAL de la aplicación.
 *
 * Estos valores solo se usan la primera vez que se abre la aplicación en un
 * navegador (o al pulsar «Valores por defecto» en Ajustes). Después, casi todo
 * se cambia desde la pestaña Ajustes y se guarda con el resto de datos.
 *
 * Cada mesa, categoría y subcategoría tiene un "id" único que no debe
 * cambiarse una vez haya datos: las incidencias se asocian a ese id.
 */
window.APP_CONFIG = {
  titulo: 'Motores y averías',

  mesas: [
    { id: 'mesa-7', nombre: 'Mesa 7', motores: 16 },
    { id: 'mesa-0-aprox', nombre: 'Mesa 0 aproximación', motores: 16 },
    { id: 'mesa-1-aprox', nombre: 'Mesa 1 aproximación', motores: 16 },
    { id: 'mesa-2-aprox', nombre: 'Mesa 2 aproximación', motores: 17 },
    { id: 'mesa-principal-entrada', nombre: 'Mesa principal entrada', motores: 15 },
    { id: 'mesa-principal-salida', nombre: 'Mesa principal salida', motores: 9 },
    { id: 'mesa-2-salida', nombre: 'Mesa 2 de salida', motores: 17 },
    { id: 'mesa-aprox-tijera', nombre: 'Mesa aproximación a tijera', motores: 69 },
  ],

  /*
   * Estados de los motores, de menos a más grave. El primero es el estado
   * normal (sin incidencias) y no se puede borrar. Un motor toma el color de
   * su incidencia activa más grave. Una subcategoría sin color usa el de su
   * categoría.
   */
  categorias: [
    { id: 'servicio', nombre: 'En servicio', color: '#2e7d32', sub: [] },
    {
      id: 'incidencia', nombre: 'Con incidencia', color: '#d4a017',
      sub: [
        { id: 'ruido', nombre: 'Ruido o vibraciones', color: '' },
        { id: 'temperatura', nombre: 'Temperatura alta', color: '' },
        { id: 'pendiente-revision', nombre: 'Pendiente de revisión', color: '' },
      ],
    },
    {
      id: 'fuera', nombre: 'Fuera de servicio', color: '#c62828',
      // Pide marcar si el motor está desconectado y/o desacoplado.
      checks: true,
      sub: [
        { id: 'esperando-material', nombre: 'Esperando material', color: '' },
        { id: 'en-reparacion', nombre: 'En reparación', color: '' },
      ],
    },
  ],

  tiposAveria: [
    'Eléctrica',
    'Mecánica',
    'Variador/accionamiento',
    'Control/PLC',
    'Instrumentación',
    'Hidráulica/neumática',
    'Otra',
  ],

  // Unidades sugeridas en el Almacén (se puede escribir cualquier otra).
  unidades: ['ud', 'm', 'kg', 'l', 'caja', 'juego'],

  // Destinatarios de correo. El marcado como predeterminado aparece primero.
  destinatarios: [
    { nombre: 'Piriz', email: 'francisco-javier.piriz@arcelormittal.com', predeterminado: true },
  ],

  // Minutos sin actividad tras los que se cierra la sesión de usuario.
  // Pedir usuario y clave para hacer cambios (se puede cambiar en Ajustes).
  usuarios: false,
  minutosSesion: 15,

  // Límite de motores por mesa al editar en Ajustes.
  maxMotoresPorMesa: 500,
  // Unidad de la presión de los motores (tarjeta de la pantalla principal).
  unidadPresion: 'bar',

  // Búsqueda en SharePoint: se añade el texto del buscador codificado.
  sharePointBusqueda: 'https://arcelormittal.sharepoint.com/_layouts/15/search.aspx?q=',

  // Outlook web: dirección para abrir un correo nuevo (se añaden to, cc, subject y body).
  correoWeb: 'https://outlook.cloud.microsoft/mail/deeplink/compose',

  // Aviso de copia de seguridad pasados estos días desde la última.
  diasAvisoCopia: 30,

  // Claves de almacenamiento en el navegador (localStorage).
  storageKey: 'laminacion-motores-v2',
  storageKeyAnterior: 'laminacion-motores-v1',
};
