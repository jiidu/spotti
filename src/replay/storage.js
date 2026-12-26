// Saved replays live in the browser's IndexedDB, which holds binary data and far more of it than
// localStorage.

const DATABASE_NAME = 'spotti';
const DATABASE_VERSION = 1;
const STORE_NAME = 'clips';

function toPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase() {
  const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
  };
  return toPromise(request);
}

async function withStore(mode, action) {
  const database = await openDatabase();
  try {
    return await toPromise(action(database.transaction(STORE_NAME, mode).objectStore(STORE_NAME)));
  } finally {
    database.close();
  }
}

export const saveClip = (clip) => withStore('readwrite', (store) => store.put(clip));

export const deleteClip = (id) => withStore('readwrite', (store) => store.delete(id));

export async function loadClips() {
  const clips = await withStore('readonly', (store) => store.getAll());
  return clips.sort((a, b) => b.createdAt - a.createdAt);
}
