// ===== Mi Lista: organizador de anime, manga y novelas =====
const CLAVE = 'mi-lista-v1';
const CLAVE_AJ = 'mi-lista-ajustes-v1';
const SIN_FOTO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#352529"/><text x="100" y="160" font-size="48" text-anchor="middle" fill="#6b5459">?</text></svg>');
const $ = id => document.getElementById(id);
const ESTADOS = ['Viendo / leyendo', 'Pendiente', 'Terminado', 'Abandonado'];
const EMISION = { RELEASING: 'En emisión', FINISHED: 'Finalizado', NOT_YET_RELEASED: 'Aún no sale', CANCELLED: 'Cancelado', HIATUS: 'En pausa' };
const COLORES = ['#ff7a8a', '#ff9f5a', '#f5c542', '#6fd39a', '#4fc3f7', '#7c8cff', '#c77dff', '#ff6fb5', '#e8e8e8'];

let items = cargar();
let filtro = 'todos';
let abiertoId = null;     // id mostrado en detalle
let editandoId = null;    // id en el formulario (null = nuevo)
let fotoActual = '';      // foto del formulario
let fAid = null, fEmision = '', fProximo = null, fDonde = [];   // datos extra del formulario

function cargar() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (e) { return []; }
}
function guardarLocal() {
  try { localStorage.setItem(CLAVE, JSON.stringify(items)); }
  catch (e) { alert('No se pudo guardar (almacenamiento lleno).'); }
}
function guardar() {
  guardarLocal();
  if (window.alCambiar) window.alCambiar(items);   // la nube (nube.js) sincroniza
}
const nombreTipo = t => ({ anime: 'Anime', manga: 'Manga', novela: 'Novela' }[t] || t);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const entero = v => parseInt(v, 10) || 0;

// ---------- Ajustes de interfaz ----------
const AJ_DEF = {
  tema: 'oscuro', acento: '#ff7a8a', vista: 'lista', tam: 'normal', escala: 100,
  orden: 'nombre', region: 'mx',
  mostrar: { cap: true, temp: true, faltan: true, gen: true, tipo: true }
};
let aj = cargarAj();
function cargarAj() {
  let g = {};
  try { g = JSON.parse(localStorage.getItem(CLAVE_AJ)) || {}; } catch (e) {}
  return { ...AJ_DEF, ...g, mostrar: { ...AJ_DEF.mostrar, ...(g.mostrar || {}) } };
}
function guardarAj() { try { localStorage.setItem(CLAVE_AJ, JSON.stringify(aj)); } catch (e) {} }
function textoSobre(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1a0d10' : '#ffffff';
}
function aplicarAj() {
  const r = document.documentElement;
  r.dataset.tema = aj.tema;
  r.style.setProperty('--acc', aj.acento);
  r.style.setProperty('--acc-txt', textoSobre(aj.acento));
  r.style.fontSize = aj.escala + '%';
  $('lista').className = 'vista-' + aj.vista + ' tam-' + aj.tam;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = { oscuro: '#1a1214', amoled: '#000000', claro: '#faf5f6' }[aj.tema] || '#1a1214';
  document.querySelectorAll('[data-aj]').forEach(b => b.classList.toggle('activo', String(aj[b.dataset.aj]) === b.dataset.v));
  document.querySelectorAll('[data-mostrar]').forEach(c => { c.checked = !!aj.mostrar[c.dataset.mostrar]; });
  document.querySelectorAll('#aj-muestras button').forEach(b => b.classList.toggle('activo', b.dataset.color === aj.acento));
  $('aj-escala').value = aj.escala;
  $('aj-escala-v').textContent = aj.escala + '%';
  $('aj-orden').value = aj.orden;
  $('aj-region').value = aj.region;
  $('aj-color').value = /^#[0-9a-f]{6}$/i.test(aj.acento) ? aj.acento : '#ff7a8a';
}
function iniciarAjustes() {
  $('aj-muestras').innerHTML = COLORES.map(c => `<button data-color="${c}" style="background:${c}" aria-label="${c}"></button>`).join('');
  $('aj-muestras').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    aj.acento = b.dataset.color; guardarAj(); aplicarAj();
  };
  $('ajustes').addEventListener('click', e => {
    const b = e.target.closest('[data-aj]'); if (!b) return;
    aj[b.dataset.aj] = b.dataset.v; guardarAj(); aplicarAj(); pintar();
  });
  document.querySelectorAll('[data-mostrar]').forEach(c => c.onchange = () => {
    aj.mostrar[c.dataset.mostrar] = c.checked; guardarAj(); pintar();
  });
  $('aj-escala').oninput = e => { aj.escala = +e.target.value; guardarAj(); aplicarAj(); };
  $('aj-color').oninput = e => { aj.acento = e.target.value; guardarAj(); aplicarAj(); };
  $('aj-orden').onchange = e => { aj.orden = e.target.value; guardarAj(); pintar(); };
  $('aj-region').onchange = e => { aj.region = e.target.value; guardarAj(); };
  $('aj-btn').onclick = () => { $('ajustes').hidden = false; };
  $('aj-cerrar').onclick = () => { $('ajustes').hidden = true; };
  aplicarAj();
}

// ---------- Cuánto falta ----------
function faltanCap(i) { const t = entero(i.totalCap); return t ? Math.max(t - entero(i.capitulo), 0) : null; }
function faltanTemp(i) { const t = entero(i.totalTemp); return t ? Math.max(t - entero(i.temporada), 0) : null; }
function textoFaltan(i) {
  const c = faltanCap(i), t = faltanTemp(i), p = [];
  if (c) p.push(c + (c === 1 ? ' capítulo' : ' capítulos'));
  if (t) p.push(t + (t === 1 ? ' temporada' : ' temporadas'));
  if (p.length) return 'Faltan ' + p.join(' y ');
  if (c === 0 || t === 0) return 'Al día ✓';
  return '';
}
function textoEmision(i) {
  const p = [];
  if (i.emision && EMISION[i.emision]) p.push(EMISION[i.emision]);
  if (i.proximo && i.proximo.t) {
    const d = new Date(i.proximo.t * 1000);
    const dias = Math.ceil((d - Date.now()) / 864e5);
    if (dias >= 0) {
      const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : 'en ' + dias + ' días';
      p.push(`Próximo episodio: ${i.proximo.ep} ${cuando} (${d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })})`);
    }
  }
  return p.join('\n');
}
function enlacesValidos(arr) { return (arr || []).filter(x => x && x.u && /^https?:\/\//i.test(x.u)); }
function pintarEnlaces(el, arr, conBorrar) {
  const ok = enlacesValidos(arr);
  if (!ok.length) { el.innerHTML = '<span class="sin-datos">Sin sitios guardados.</span>'; return; }
  el.innerHTML = ok.map((x, k) => conBorrar
    ? `<span class="enlace">${esc(x.s)} <a href="#" data-borrar="${k}" aria-label="Quitar">✕</a></span>`
    : `<a class="enlace" href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.s)} ↗</a>`).join('');
}
function mezclarEnlaces(base, nuevos) {
  const res = enlacesValidos(base).slice();
  for (const n of enlacesValidos(nuevos)) if (!res.some(r => r.u === n.u)) res.push({ s: n.s, u: n.u });
  return res;
}
function urlBuscar(i) {
  const q = encodeURIComponent(i.nombre);
  if (i.tipo === 'anime') {
    const ruta = aj.region === 'us' ? 'search' : 'buscar';
    return `https://www.justwatch.com/${aj.region}/${ruta}?q=${q}`;
  }
  const extra = i.tipo === 'manga' ? 'leer manga oficial online' : 'leer novela ligera oficial online';
  return 'https://www.google.com/search?q=' + encodeURIComponent(i.nombre + ' ' + extra);
}

// ---------- Lista ----------
const ORDENES = {
  nombre: (a, b) => a.nombre.localeCompare(b.nombre),
  recientes: (a, b) => (b.mod || 0) - (a.mod || 0),
  estado: (a, b) => ESTADOS.indexOf(a.estado) - ESTADOS.indexOf(b.estado) || a.nombre.localeCompare(b.nombre)
};
function tarjetaLista(i) {
  const m = aj.mostrar, f = textoFaltan(i);
  const cap = m.cap ? 'Cap. ' + (i.capitulo || '—') + (i.totalCap ? ' / ' + esc(i.totalCap) : '') : '';
  const temp = m.temp ? 'Temp. ' + (i.temporada || '—') + (i.totalTemp ? ' / ' + esc(i.totalTemp) : '') : '';
  const linea = [esc(cap), esc(temp)].filter(Boolean).join(' · ');
  return `
    <div class="tarjeta" data-id="${i.id}">
      <img src="${esc(i.foto || SIN_FOTO)}" alt="" loading="lazy" onerror="this.src='${SIN_FOTO}'">
      <div class="info">
        <h3>${esc(i.nombre)}</h3>
        ${linea ? `<p>${linea}</p>` : ''}
        ${m.faltan && f ? `<p class="falta">${esc(f)}</p>` : ''}
        ${m.gen && i.genero ? `<p class="gen">${esc(i.genero)}</p>` : ''}
        ${m.tipo ? `<div><span class="chip">${nombreTipo(i.tipo)}</span><span class="chip">${esc(i.estado)}</span></div>` : ''}
      </div>
    </div>`;
}
function celdaCuadricula(i) {
  const m = aj.mostrar, f = textoFaltan(i);
  return `
    <div class="celda" data-id="${i.id}">
      <div class="portada">
        <img src="${esc(i.foto || SIN_FOTO)}" alt="" loading="lazy" onerror="this.src='${SIN_FOTO}'">
        ${m.cap && i.capitulo ? `<span class="insignia">Cap. ${esc(i.capitulo)}</span>` : ''}
      </div>
      <span class="nombre">${esc(i.nombre)}</span>
      ${m.faltan && f ? `<small>${esc(f)}</small>` : ''}
    </div>`;
}
function pintar() {
  const q = $('buscar').value.trim().toLowerCase();
  const lista = items
    .filter(i => filtro === 'todos' || i.tipo === filtro)
    .filter(i => !q || (i.nombre + ' ' + (i.genero || '')).toLowerCase().includes(q))
    .sort(ORDENES[aj.orden] || ORDENES.nombre);
  $('lista').innerHTML = lista.map(aj.vista === 'cuadricula' ? celdaCuadricula : tarjetaLista).join('');
  $('vacio').hidden = lista.length > 0;
}
$('lista').addEventListener('click', e => {
  const t = e.target.closest('[data-id]');
  if (t) abrirDetalle(t.dataset.id);
});
$('buscar').addEventListener('input', pintar);
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  filtro = b.dataset.tipo;
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('activo', x === b));
  pintar();
});

// ---------- Detalle ----------
function abrirDetalle(id, sinPush) {
  const i = items.find(x => x.id === id); if (!i) return;
  abiertoId = id;
  $('det-foto').src = i.foto || SIN_FOTO;
  $('det-foto').onerror = e => { e.target.src = SIN_FOTO; };
  $('det-nombre').textContent = i.nombre;
  $('det-tipo').textContent = nombreTipo(i.tipo);
  $('det-estado').textContent = i.estado;
  $('det-cap').textContent = (i.capitulo || '—') + (i.totalCap ? ' de ' + i.totalCap : '');
  $('det-temp').textContent = (i.temporada || '—') + (i.totalTemp ? ' de ' + i.totalTemp : '');
  const f = textoFaltan(i);
  $('det-faltan').textContent = f.replace(/^Faltan /, '');
  $('det-faltan-box').hidden = !f;
  const em = textoEmision(i);
  $('det-emision').textContent = em;
  $('det-emision-box').hidden = !em;
  pintarEnlaces($('det-donde'), i.donde, false);
  $('det-gen').textContent = i.genero || '—';
  $('det-nota').textContent = i.nota || '';
  $('det-nota-box').hidden = !i.nota;
  $('det-buscar').href = urlBuscar(i);
  $('det-buscar').textContent = i.tipo === 'anime' ? '🔍 Buscar dónde verlo' : '🔍 Buscar dónde leerlo';
  $('detalle').hidden = false;
  if (!sinPush) history.pushState({ v: 'detalle' }, '');
}
function cerrarDetalle() { $('detalle').hidden = true; abiertoId = null; pintar(); }
$('det-cerrar').onclick = () => history.back();
$('det-mas').onclick = () => {
  const i = items.find(x => x.id === abiertoId); if (!i) return;
  i.capitulo = entero(i.capitulo) + 1;
  i.mod = Date.now();
  guardar(); abrirDetalle(i.id, true);
};
$('det-sig').onclick = () => {
  const i = items.find(x => x.id === abiertoId); if (!i) return;
  const sig = entero(i.temporada) + 1;
  if (!confirm(`¿Pasar a la temporada ${sig}? El capítulo vuelve a 0 y se borra el total de capítulos (puedes ponerlo con ✎ o con "Actualizar datos").`)) return;
  i.temporada = sig; i.capitulo = 0; i.totalCap = ''; i.proximo = null; i.emision = '';
  i.mod = Date.now();
  guardar(); abrirDetalle(i.id, true);
};
$('det-act').onclick = async () => {
  const i = items.find(x => x.id === abiertoId); if (!i) return;
  if (!i.aid) { alert('Para actualizar, toca ✎ y elige este título con "Buscar portada y datos".'); return; }
  const btn = $('det-act'); btn.disabled = true; btn.textContent = 'Actualizando…';
  try {
    const x = await traerPorId(i.aid);
    if (x.total) i.totalCap = x.total;
    i.emision = x.emision; i.proximo = x.proximo;
    i.donde = mezclarEnlaces(i.donde, x.donde);
    i.mod = Date.now();
    guardar(); abrirDetalle(i.id, true);
  } catch (e) { alert('No se pudo actualizar. Revisa tu internet.'); }
  btn.disabled = false; btn.textContent = '↻ Actualizar datos';
};
$('det-borrar').onclick = () => {
  if (!confirm('¿Eliminar este título de tu lista?')) return;
  items = items.filter(x => x.id !== abiertoId);
  guardar(); history.back();
};
$('det-editar').onclick = () => abrirForm(abiertoId);

// ---------- Formulario ----------
function abrirForm(id) {
  editandoId = id || null;
  const i = id ? items.find(x => x.id === id) : null;
  $('f-titulo').textContent = i ? 'Editar' : 'Agregar';
  $('f-tipo').value = i ? i.tipo : (filtro !== 'todos' ? filtro : 'anime');
  $('f-nombre').value = i ? i.nombre : '';
  $('f-cap').value = i ? i.capitulo : '';
  $('f-totcap').value = i ? (i.totalCap || '') : '';
  $('f-temp').value = i ? i.temporada : '';
  $('f-tottemp').value = i ? (i.totalTemp || '') : '';
  $('f-gen').value = i ? i.genero : '';
  $('f-estado').value = i ? i.estado : 'Viendo / leyendo';
  $('f-nota').value = i ? i.nota : '';
  fAid = i ? (i.aid || null) : null;
  fEmision = i ? (i.emision || '') : '';
  fProximo = i ? (i.proximo || null) : null;
  fDonde = i ? enlacesValidos(i.donde).slice() : [];
  pintarEnlaces($('f-donde'), fDonde, true);
  ponerFoto(i ? i.foto : '');
  $('resultados').hidden = true;
  $('form').hidden = false;
  history.pushState({ v: 'form' }, '');
}
function cerrarForm() { $('form').hidden = true; $('resultados').hidden = true; }
function ponerFoto(url) { fotoActual = url || ''; $('f-img').src = fotoActual || SIN_FOTO; }
$('fab').onclick = () => abrirForm(null);
$('f-cerrar').onclick = () => history.back();

$('f-donde').addEventListener('click', e => {
  const a = e.target.closest('[data-borrar]'); if (!a) return;
  e.preventDefault();
  fDonde = enlacesValidos(fDonde); fDonde.splice(+a.dataset.borrar, 1);
  pintarEnlaces($('f-donde'), fDonde, true);
});
$('f-donde-add').onclick = () => {
  const s = (prompt('Nombre del sitio (ej: Crunchyroll):') || '').trim();
  if (!s) return;
  const u = (prompt('Enlace de ese sitio (empieza con https://):') || '').trim();
  if (!/^https?:\/\//i.test(u)) { alert('El enlace debe empezar con http:// o https://'); return; }
  fDonde = mezclarEnlaces(fDonde, [{ s, u }]);
  pintarEnlaces($('f-donde'), fDonde, true);
};

// Aplica los datos que trae AniList al formulario
function aplicarResultado(x) {
  ponerFoto(x.foto);
  if (!$('f-gen').value.trim() && x.generos) $('f-gen').value = x.generos;
  if (x.total) $('f-totcap').value = x.total;
  fAid = x.aid; fEmision = x.emision; fProximo = x.proximo;
  fDonde = mezclarEnlaces(fDonde, x.donde);
  pintarEnlaces($('f-donde'), fDonde, true);
}

$('f-guardar').onclick = async () => {
  const nombre = $('f-nombre').value.trim();
  if (!nombre) { alert('Escribe el nombre.'); return; }
  // Si no hay foto, intenta ponerla (y traer los datos) automáticamente
  if (!fotoActual) {
    $('f-guardar').disabled = true;
    try {
      const r = await buscarAniList(nombre, $('f-tipo').value);
      if (r.length) aplicarResultado(r[0]);
    } catch (e) { /* sin internet: se guarda sin foto */ }
    $('f-guardar').disabled = false;
  }
  const datos = {
    tipo: $('f-tipo').value, nombre,
    capitulo: $('f-cap').value, totalCap: $('f-totcap').value,
    temporada: $('f-temp').value, totalTemp: $('f-tottemp').value,
    genero: $('f-gen').value.trim(), estado: $('f-estado').value,
    nota: $('f-nota').value.trim(), foto: fotoActual,
    aid: fAid, emision: fEmision, proximo: fProximo, donde: enlacesValidos(fDonde),
    mod: Date.now()
  };
  if (editandoId) {
    Object.assign(items.find(x => x.id === editandoId), datos);
  } else {
    items.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...datos });
  }
  guardar();
  const eraEdicion = !!editandoId;
  history.back();               // cierra el formulario
  if (eraEdicion) abrirDetalle(editandoId, true);
};

// ---------- Fotos ----------
$('f-galeria').onclick = () => $('f-archivo').click();
$('f-archivo').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const img = new Image();
    img.onload = () => {
      const w = 400, h = Math.round(img.height * w / img.width);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      ponerFoto(c.toDataURL('image/jpeg', 0.8));
    };
    img.src = r.result;
  };
  r.readAsDataURL(f);
  e.target.value = '';
};
$('f-url').onclick = () => {
  const u = prompt('Pega el enlace de la imagen:');
  if (u && /^https?:\/\//i.test(u.trim())) ponerFoto(u.trim());
  else if (u) alert('El enlace debe empezar con http:// o https://');
};

// ---------- AniList (gratis): portadas, totales, dónde ver ----------
const CAMPOS = 'id title{romaji english} coverImage{large} genres status episodes chapters nextAiringEpisode{episode airingAt} externalLinks{site url type}';
function mapMedia(m) {
  return {
    aid: m.id,
    titulo: m.title.english || m.title.romaji,
    foto: m.coverImage.large,
    generos: (m.genres || []).join(', '),
    total: m.episodes || m.chapters || '',
    emision: m.status || '',
    proximo: m.nextAiringEpisode ? { ep: m.nextAiringEpisode.episode, t: m.nextAiringEpisode.airingAt } : null,
    donde: (m.externalLinks || []).filter(l => l.type === 'STREAMING' && l.url).map(l => ({ s: l.site, u: l.url }))
  };
}
async function consultar(query, variables) {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables })
  });
  if (!res.ok) throw new Error('AniList ' + res.status);
  return res.json();
}
async function buscarAniList(texto, tipo) {
  const media = tipo === 'anime' ? 'ANIME' : 'MANGA';
  const filtroFormato = tipo === 'anime' ? '' : tipo === 'novela' ? ', format_in:[NOVEL]' : ', format_not_in:[NOVEL]';
  const j = await consultar(
    `query($s:String){Page(perPage:9){media(search:$s,type:${media}${filtroFormato},sort:SEARCH_MATCH){${CAMPOS}}}}`,
    { s: texto });
  return (j.data?.Page?.media || []).map(mapMedia);
}
async function traerPorId(id) {
  const j = await consultar(`query($id:Int){Media(id:$id){${CAMPOS}}}`, { id });
  if (!j.data?.Media) throw new Error('sin datos');
  return mapMedia(j.data.Media);
}
$('f-auto').onclick = async () => {
  const n = $('f-nombre').value.trim();
  if (!n) { alert('Primero escribe el nombre.'); return; }
  const grid = $('res-grid');
  grid.innerHTML = '<div class="msg">Buscando…</div>';
  $('resultados').hidden = false;
  try {
    const r = await buscarAniList(n, $('f-tipo').value);
    if (!r.length) { grid.innerHTML = '<div class="msg">Sin resultados. Prueba con otro nombre o sube tu propia foto.</div>'; return; }
    grid.innerHTML = r.map((x, k) => `<div data-k="${k}"><img src="${esc(x.foto)}" alt=""><span>${esc(x.titulo)}</span></div>`).join('');
    grid.onclick = e => {
      const d = e.target.closest('div[data-k]'); if (!d) return;
      aplicarResultado(r[+d.dataset.k]);
      $('resultados').hidden = true;
    };
  } catch (e) {
    grid.innerHTML = '<div class="msg">No se pudo buscar. Revisa tu internet o sube la foto desde tu galería.</div>';
  }
};
$('res-cerrar').onclick = () => { $('resultados').hidden = true; };

// ---------- Botón "atrás" de Android ----------
window.addEventListener('popstate', () => {
  if (!$('form').hidden) cerrarForm();
  else if (!$('detalle').hidden) cerrarDetalle();
});

// ---------- Puente con la nube (nube.js) ----------
window.Lista = {
  getItems: () => items,
  setItems(arr) {                       // lo usa la nube cuando llegan cambios
    items = arr;
    guardarLocal();
    if (abiertoId && !$('detalle').hidden) {
      if (items.some(x => x.id === abiertoId)) abrirDetalle(abiertoId, true);
      else { $('detalle').hidden = true; abiertoId = null; }
    }
    pintar();
  }
};

// ---------- Panel de nube y respaldo ----------
$('nube-btn').onclick = () => { $('cuenta').hidden = false; };
$('cu-cerrar').onclick = () => { $('cuenta').hidden = true; };
$('cu-copiar').onclick = async () => {
  const txt = JSON.stringify(items);
  try { await navigator.clipboard.writeText(txt); alert('Respaldo copiado. Pégalo en una nota o en un mensaje a ti mismo.'); }
  catch (e) { prompt('Copia este texto y guárdalo:', txt); }
};
$('cu-pegar').onclick = () => {
  const txt = prompt('Pega aquí tu respaldo:');
  if (!txt) return;
  try {
    const arr = JSON.parse(txt);
    if (!Array.isArray(arr)) throw new Error('formato');
    let nuevos = 0;
    for (const x of arr) {
      if (!x || !x.id || !x.nombre) continue;
      const k = items.findIndex(i => i.id === x.id);
      if (k < 0) { items.push(x); nuevos++; }
      else if ((x.mod || 0) > (items[k].mod || 0)) { items[k] = x; nuevos++; }
    }
    guardar(); pintar();
    alert('Listo: se agregaron o actualizaron ' + nuevos + ' títulos.');
  } catch (e) { alert('Ese texto no parece un respaldo válido.'); }
};

iniciarAjustes();
pintar();
