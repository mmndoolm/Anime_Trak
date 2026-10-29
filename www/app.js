// ===== Mi Lista: organizador de anime, manga y novelas =====
const CLAVE = 'mi-lista-v1';
const SIN_FOTO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#352529"/><text x="100" y="160" font-size="48" text-anchor="middle" fill="#6b5459">?</text></svg>');
const $ = id => document.getElementById(id);

let items = cargar();
let filtro = 'todos';
let abiertoId = null;     // id mostrado en detalle
let editandoId = null;    // id en el formulario (null = nuevo)
let fotoActual = '';      // foto del formulario

function cargar() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (e) { return []; }
}
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(items)); }
  catch (e) { alert('No se pudo guardar (almacenamiento lleno).'); }
}
const nombreTipo = t => ({ anime: 'Anime', manga: 'Manga', novela: 'Novela' }[t] || t);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Lista ----------
function pintar() {
  const q = $('buscar').value.trim().toLowerCase();
  const lista = items
    .filter(i => filtro === 'todos' || i.tipo === filtro)
    .filter(i => !q || (i.nombre + ' ' + i.genero).toLowerCase().includes(q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  $('lista').innerHTML = lista.map(i => `
    <div class="tarjeta" data-id="${i.id}">
      <img src="${esc(i.foto || SIN_FOTO)}" alt="" loading="lazy" onerror="this.src='${SIN_FOTO}'">
      <div class="info">
        <h3>${esc(i.nombre)}</h3>
        <p>Capítulo: ${esc(i.capitulo || '—')}</p>
        <p>Temporada: ${esc(i.temporada || '—')}</p>
        <p>${esc(i.genero || 'Sin género')}</p>
        <div><span class="chip">${nombreTipo(i.tipo)}</span><span class="chip">${esc(i.estado)}</span></div>
      </div>
    </div>`).join('');
  $('vacio').hidden = lista.length > 0;
}
$('lista').addEventListener('click', e => {
  const t = e.target.closest('.tarjeta');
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
  $('det-cap').textContent = i.capitulo || '—';
  $('det-temp').textContent = i.temporada || '—';
  $('det-gen').textContent = i.genero || '—';
  $('det-nota').textContent = i.nota || '';
  $('det-nota-box').hidden = !i.nota;
  $('detalle').hidden = false;
  if (!sinPush) history.pushState({ v: 'detalle' }, '');
}
function cerrarDetalle() { $('detalle').hidden = true; abiertoId = null; pintar(); }
$('det-cerrar').onclick = () => history.back();
$('det-mas').onclick = () => {
  const i = items.find(x => x.id === abiertoId); if (!i) return;
  i.capitulo = (parseInt(i.capitulo, 10) || 0) + 1;
  guardar(); $('det-cap').textContent = i.capitulo;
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
  $('f-temp').value = i ? i.temporada : '';
  $('f-gen').value = i ? i.genero : '';
  $('f-estado').value = i ? i.estado : 'Viendo / leyendo';
  $('f-nota').value = i ? i.nota : '';
  ponerFoto(i ? i.foto : '');
  $('resultados').hidden = true;
  $('form').hidden = false;
  history.pushState({ v: 'form' }, '');
}
function cerrarForm() { $('form').hidden = true; $('resultados').hidden = true; }
function ponerFoto(url) { fotoActual = url || ''; $('f-img').src = fotoActual || SIN_FOTO; }
$('fab').onclick = () => abrirForm(null);
$('f-cerrar').onclick = () => history.back();

$('f-guardar').onclick = async () => {
  const nombre = $('f-nombre').value.trim();
  if (!nombre) { alert('Escribe el nombre.'); return; }
  // Si no hay foto, intenta ponerla automáticamente
  if (!fotoActual) {
    $('f-guardar').disabled = true;
    try {
      const r = await buscarAniList(nombre, $('f-tipo').value);
      if (r.length) {
        ponerFoto(r[0].foto);
        if (!$('f-gen').value.trim() && r[0].generos) $('f-gen').value = r[0].generos;
      }
    } catch (e) { /* sin internet: se guarda sin foto */ }
    $('f-guardar').disabled = false;
  }
  const datos = {
    tipo: $('f-tipo').value, nombre,
    capitulo: $('f-cap').value, temporada: $('f-temp').value,
    genero: $('f-gen').value.trim(), estado: $('f-estado').value,
    nota: $('f-nota').value.trim(), foto: fotoActual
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

// ---------- Búsqueda de portadas (AniList, gratis) ----------
async function buscarAniList(texto, tipo) {
  const esNovela = tipo === 'novela';
  const media = tipo === 'anime' ? 'ANIME' : 'MANGA';
  const filtroFormato = tipo === 'anime' ? '' : esNovela ? ', format_in:[NOVEL]' : ', format_not_in:[NOVEL]';
  const query = `query($s:String){Page(perPage:9){media(search:$s,type:${media}${filtroFormato},sort:SEARCH_MATCH){
    title{romaji english} coverImage{large} genres}}}`;
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables: { s: texto } })
  });
  if (!res.ok) throw new Error('AniList ' + res.status);
  const j = await res.json();
  return (j.data?.Page?.media || []).map(m => ({
    titulo: m.title.english || m.title.romaji,
    foto: m.coverImage.large,
    generos: (m.genres || []).join(', ')
  }));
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
      const x = r[+d.dataset.k];
      ponerFoto(x.foto);
      if (!$('f-gen').value.trim()) $('f-gen').value = x.generos;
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

pintar();
