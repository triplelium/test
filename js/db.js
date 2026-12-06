// Capa de datos sobre IndexedDB con una API basada en Promesas.
window.MotoresDB = (function () {
  const DB_NAME = 'motoresDB';
  const DB_VERSION = 1;
  const STORE = 'motores';
  let dbPromise;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function run(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  return {
    getAll: () => run('readonly', (s) => s.getAll()),
    add: (entry) => run('readwrite', (s) => s.add(entry)),
    remove: (id) => run('readwrite', (s) => s.delete(id)),
  };
})();
