// ===== Nube: inicio de sesión con Google + sincronización con Firestore =====
// Se carga como módulo; app.js (la app) funciona igual aunque esto falle.
const V = '10.14.1';
const BASE = `https://www.gstatic.com/firebasejs/${V}/`;
const $ = id => document.getElementById(id);

const cfg = window.FIREBASE_CONFIG;
const configurado = cfg && cfg.apiKey && !String(cfg.apiKey).startsWith('PEGA');

function estado(txt) { const e = $('cu-estado'); if (e) e.textContent = txt; }
function botones(conectado) {
  $('cu-entrar').hidden = conectado;
  $('cu-salir').hidden = !conectado;
  $('nube-btn').classList.toggle('on', conectado);
}

let iniciado = false;

async function iniciar() {
  if (iniciado) return;
  if (!configurado) { estado('La nube aún no está configurada (falta firebase-config.js).'); return; }
  let A, F, S;
  try {
    estado('Cargando nube…');
    [A, F, S] = await Promise.all([
      import(BASE + 'firebase-app.js'),
      import(BASE + 'firebase-auth.js'),
      import(BASE + 'firebase-firestore.js')
    ]);
  } catch (e) {
    estado('Sin conexión. La nube se activará cuando tengas internet.');
    return;
  }
  iniciado = true;

  const app = A.initializeApp(cfg);
  const auth = F.getAuth(app);
  const db = S.initializeFirestore(app, { localCache: S.persistentLocalCache() });

  let uid = null, unsub = null, listo = false;
  const nubeMod = new Map();
  let FA = null;
  const nativo = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  if (nativo) FA = window.Capacitor.registerPlugin('FirebaseAuthentication');

  const coleccion = () => S.collection(db, 'usuarios', uid, 'items');
  const limpio = i => JSON.parse(JSON.stringify({ ...i, mod: i.mod || 0 }));

  async function mezclarInicial() {
    const col = coleccion();
    const snap = await S.getDocs(col);
    const nube = new Map();
    snap.forEach(d => nube.set(d.id, d.data()));
    const res = new Map(nube);
    const subir = [];
    for (const i of window.Lista.getItems()) {
      const c = nube.get(i.id);
      if (!c || (i.mod || 0) > (c.mod || 0)) { res.set(i.id, i); subir.push(i); }
    }
    window.Lista.setItems([...res.values()]);
    res.forEach((v, id) => nubeMod.set(id, v.mod || 0));
    for (const i of subir) await S.setDoc(S.doc(col, i.id), limpio(i));
  }

  function escuchar() {
    unsub = S.onSnapshot(coleccion(), snap => {
      const arr = [];
      nubeMod.clear();
      snap.forEach(d => { const v = d.data(); arr.push(v); nubeMod.set(d.id, v.mod || 0); });
      // Evita borrar la lista local por un caché vacío
      if (snap.metadata.fromCache && arr.length === 0 && window.Lista.getItems().length > 0) return;
      listo = true;
      window.Lista.setItems(arr);
    }, err => estado('Error de sincronización: ' + (err.message || err)));
  }

  function sincronizar(items) {
    const col = coleccion();
    const ids = new Set(items.map(i => i.id));
    for (const i of items) {
      const m = i.mod || 0;
      if (!nubeMod.has(i.id) || m > nubeMod.get(i.id)) {
        nubeMod.set(i.id, m);
        S.setDoc(S.doc(col, i.id), limpio(i)).catch(e => estado('No se pudo guardar: ' + (e.message || e)));
      }
    }
    for (const id of [...nubeMod.keys()]) {
      if (!ids.has(id)) {
        nubeMod.delete(id);
        S.deleteDoc(S.doc(col, id)).catch(() => {});
      }
    }
  }
  window.alCambiar = items => { if (uid && listo) sincronizar(items); };

  F.onAuthStateChanged(auth, async user => {
    if (unsub) { unsub(); unsub = null; }
    listo = false; nubeMod.clear();
    if (!user) { uid = null; botones(false); estado('Sin conectar. Entra con Google para guardar tu lista en la nube.'); return; }
    uid = user.uid; botones(true);
    estado('Sincronizando…');
    try {
      await mezclarInicial();
      escuchar();
      estado('Conectado como ' + (user.email || 'tu cuenta') + '\nTu lista se guarda sola en la nube ☁');
    } catch (e) {
      estado('No se pudo sincronizar: ' + (e.message || e) + '\nTu lista local sigue a salvo.');
    }
  });

  $('cu-entrar').onclick = async () => {
    try {
      estado('Abriendo Google…');
      if (FA) {
        const r = await FA.signInWithGoogle();
        const idToken = r && r.credential && r.credential.idToken;
        if (!idToken) throw new Error('Google no devolvió credencial');
        const cred = F.GoogleAuthProvider.credential(idToken, r.credential.accessToken);
        await F.signInWithCredential(auth, cred);
      } else {
        await F.signInWithPopup(auth, new F.GoogleAuthProvider());
      }
    } catch (e) {
      estado('No se pudo entrar: ' + (e.message || e));
    }
  };
  $('cu-salir').onclick = async () => {
    try { await F.signOut(auth); } catch (e) {}
    if (FA) { try { await FA.signOut(); } catch (e) {} }
  };
}

iniciar();
window.addEventListener('online', iniciar);
