/*
 * Configuración de la aplicación.
 *
 * Las mesas de esta lista son los valores INICIALES: se usan la primera vez
 * que se abre la aplicación en un navegador. Después se pueden cambiar desde
 * Ajustes (los cambios se guardan con el resto de datos). El botón
 * «Valores por defecto» de Ajustes vuelve a esta lista.
 *
 * Cada mesa necesita un "id" único que no debe cambiarse una vez haya datos
 * (las incidencias y averías se asocian a ese id, no al nombre).
 */
window.APP_CONFIG = {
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

  // Estados de un motor. El orden importa para los desplegables.
  estados: {
    servicio: { label: 'En servicio' },
    incidencia: { label: 'Con incidencia' },
    fuera: { label: 'Fuera de servicio' },
  },

  tiposAveria: [
    'Eléctrica',
    'Mecánica',
    'Variador/accionamiento',
    'Control/PLC',
    'Instrumentación',
    'Otra',
  ],

  // Límite de motores por mesa al editar en Ajustes.
  maxMotoresPorMesa: 500,

  // Búsqueda en SharePoint: se añade el texto del buscador codificado.
  sharePointBusqueda: 'https://arcelormittal.sharepoint.com/_layouts/15/search.aspx?q=',

  // Aviso de copia de seguridad pasados estos días desde la última.
  diasAvisoCopia: 30,

  // Clave de almacenamiento en el navegador (localStorage).
  storageKey: 'laminacion-motores-v1',
};
