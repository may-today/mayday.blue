// Loaded audio kept in this browser's IndexedDB, so the waveform is back the
// next time the editor opens. Keyed by the linked song, so every preset of a
// song shares one file; a preset without a song keeps its own. Nothing is
// uploaded.
import type { LoadedAudio, StoredAudio } from './audio.ts'

const DB_NAME = 'mayday-blue-editor'
const STORE = 'audio'

let dbPromise: Promise<IDBDatabase> | undefined

const openDb = (): Promise<IDBDatabase> => {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  dbPromise.catch(() => {
    dbPromise = undefined
  })
  return dbPromise
}

const run = async <T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> => {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(STORE, mode)
    const request = action(transaction.objectStore(STORE))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export const audioKey = (id: string | undefined, song: string | undefined): string =>
  song ? `song:${song}` : `preset:${id ?? 'new'}`

export const readStoredAudio = (key: string): Promise<StoredAudio | undefined> =>
  run('readonly', (store) => store.get(key) as IDBRequest<StoredAudio | undefined>)

export const storeAudio = async (key: string, audio: LoadedAudio): Promise<void> => {
  const stored: StoredAudio = {
    durationMs: audio.durationMs,
    file: audio.file,
    name: audio.name,
    peaks: audio.peaks,
  }
  await run('readwrite', (store) => store.put(stored, key))
}

export const removeStoredAudio = async (key: string): Promise<void> => {
  await run('readwrite', (store) => store.delete(key))
}
