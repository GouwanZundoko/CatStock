import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore, collection, doc, getDocFromServer, getDocsFromServer, onSnapshot, runTransaction
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { defaults, stores } from './db.js';

const firebaseApp = initializeApp({
  apiKey: 'AIzaSyAz4dP46vCu1ku8BGtHE73eLDmtWG2X1qw',
  authDomain: 'catstock-697be.firebaseapp.com',
  projectId: 'catstock-697be',
  storageBucket: 'catstock-697be.firebasestorage.app',
  messagingSenderId: '750209773611',
  appId: '1:750209773611:web:0f1f4d5e5d00ad3029fa6e'
});
const auth = getAuth(firebaseApp);
const firestore = getFirestore(firebaseApp);

export const watchAccount = callback => onAuthStateChanged(auth, callback);
export const login = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const logout = () => signOut(auth);

const photoTailId = 'photo-tail';
const photoHeadLength = 750000;
const attempts = 5;
const retry = new Error('Firestore の保存内容が変更されました。');

function editableStore(records) {
  const values = structuredClone(records);
  const changes = new Map();
  const put = item => {
    const value = structuredClone(item);
    values.set(value.id, value);
    changes.set(value.id, value);
  };
  const remove = id => {
    values.delete(id);
    changes.set(id, null);
  };
  return {
    values, changes, operations: {
      get: id => Promise.resolve(structuredClone(values.get(id))),
      getAll: () => Promise.resolve(structuredClone([...values.values()])),
      put,
      add(item) {
        if (values.has(item.id)) throw new Error('同じデータがすでに登録されています。');
        put(item);
      },
      delete: remove,
      clear: () => { for (const id of values.keys()) remove(id); }
    }
  };
}

export function cloudDatabase(uid) {
  const owner = doc(firestore, 'users', uid);
  const revisionRef = doc(owner, 'sync', 'state');
  const storeRef = name => collection(owner, name);
  const cache = new Map();
  let closed = false;
  let lastSnapshotRevision;

  function checkAccount() {
    if (closed || auth.currentUser?.uid !== uid) throw new Error('ログインし直してください。');
  }

  async function readStore(name) {
    const snapshot = await getDocsFromServer(storeRef(name));
    const records = new Map(snapshot.docs.map(entry => [entry.id, { ...entry.data(), id: entry.id }]));
    if (name === 'settings' && records.has(photoTailId)) {
      const settings = records.get('app');
      if (settings) settings.catImage += records.get(photoTailId).value;
      records.delete(photoTailId);
    }
    return records;
  }

  async function read(names) {
    checkAccount();
    if (!navigator.onLine) throw new Error('同期にはインターネット接続が必要です。');
    for (let attempt = 0; attempt < attempts; attempt++) {
      const revision = (await getDocFromServer(revisionRef)).data();
      const entries = await Promise.all(names.map(async name => {
        const version = revision?.versions?.[name];
        const cached = cache.get(name);
        return [name, cached && revision && cached.version === version
          ? cached
          : { version, records: await readStore(name) }];
      }));
      // All app writes change the revision atomically with their records.
      const latest = (await getDocFromServer(revisionRef)).data();
      checkAccount();
      if (revision?.id !== latest?.id) continue;
      if (revision) for (const [name, entry] of entries) cache.set(name, entry);
      return { revision, entries: Object.fromEntries(entries) };
    }
    throw new Error('別の端末が編集中です。もう一度お試しください。');
  }

  function saveRecord(tx, name, id, value) {
    const ref = doc(storeRef(name), id);
    if (name === 'settings' && id === 'app') {
      // Older backups can contain an image larger than one Firestore document.
      const tail = doc(storeRef(name), photoTailId);
      const image = value?.catImage ?? '';
      if (image.length > photoHeadLength) tx.set(tail, { value: image.slice(photoHeadLength) });
      else tx.delete(tail);
      if (value) value = { ...value, catImage: image.slice(0, photoHeadLength) };
    }
    if (value) tx.set(ref, value);
    else tx.delete(ref);
  }

  return {
    async snapshot() {
      const { revision, entries } = await read(stores);
      lastSnapshotRevision = revision?.id;
      if (!revision && stores.every(name => !entries[name].records.size)) return null;
      return {
        products: structuredClone([...entries.products.records.values()]),
        schedules: structuredClone([...entries.schedules.records.values()]),
        histories: structuredClone([...entries.histories.records.values()]),
        settings: structuredClone(entries.settings.records.get('app')) || defaults()
      };
    },
    async write(names, work, { firstImport = false } = {}) {
      for (let attempt = 0; attempt < attempts; attempt++) {
        const { revision, entries } = await read(names);
        if (firstImport && (revision || names.some(name => entries[name].records.size))) {
          throw new Error('クラウドにデータがあるため初回取り込みはできません。「クラウドのデータを開く」を選んでください。');
        }
        const edits = names.map(name => [name, editableStore(entries[name].records)]);
        const value = await work(Object.fromEntries(edits.map(([name, store]) => [name, store.operations])));
        const changed = edits.filter(([, store]) => store.changes.size);
        if (!changed.length) return value;
        const id = crypto.randomUUID();
        const versions = { ...revision?.versions };
        for (const [name] of changed) versions[name] = id;
        try {
          await runTransaction(firestore, async tx => {
            const current = (await tx.get(revisionRef)).data();
            checkAccount();
            if (current?.id !== revision?.id) throw retry;
            for (const [name, store] of changed) {
              for (const [recordId, record] of store.changes) saveRecord(tx, name, recordId, record);
            }
            tx.set(revisionRef, { id, versions });
          });
          checkAccount();
          for (const [name, store] of changed) cache.set(name, { version: id, records: store.values });
          return value;
        } catch (error) {
          if (error !== retry) throw error;
        }
      }
      throw new Error('別の端末が編集中です。もう一度お試しください。');
    },
    watch(refresh, onError) {
      return onSnapshot(revisionRef, { includeMetadataChanges: true }, event => {
        if (!event.metadata.fromCache && !event.metadata.hasPendingWrites &&
            event.data()?.id !== lastSnapshotRevision) refresh();
      }, onError);
    },
    close() {
      closed = true;
      cache.clear();
    }
  };
}
