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
const nombreTipo = t => ({ anime: 'Anime', manga: 'Manga', novela: 'Novela ligera', novelaweb: 'Novela web', libro: 'Libro' }[t] || t);
const esNovela = t => t === 'novela' || t === 'novelaweb';
const abrevCap = i => i.tipo === 'libro' ? 'Pág.' : 'Cap.';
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
  const lib = i.tipo === 'libro';
  const c = faltanCap(i), t = lib ? null : faltanTemp(i), p = [];
  if (c) p.push(c + (lib ? (c === 1 ? ' página' : ' páginas') : (c === 1 ? ' capítulo' : ' capítulos')));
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
  if (i.tipo === 'libro') return 'https://www.google.com/search?tbm=bks&q=' + q;
  const extra = i.tipo === 'manga' ? 'leer manga oficial online'
    : i.tipo === 'novelaweb' ? 'leer novela web online'
    : 'leer novela ligera oficial online';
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
  const cap = m.cap ? abrevCap(i) + ' ' + (i.capitulo || '—') + (i.totalCap ? ' / ' + esc(i.totalCap) : '') : '';
  const temp = m.temp && i.tipo !== 'libro' ? 'Temp. ' + (i.temporada || '—') + (i.totalTemp ? ' / ' + esc(i.totalTemp) : '') : '';
  const linea = [esc(cap), esc(temp)].filter(Boolean).join(' · ');
  return `
    <div class="tarjeta" data-id="${i.id}">
      <img src="${esc(i.foto || SIN_FOTO)}" alt="" loading="lazy" onerror="this.src='${SIN_FOTO}'">
      <div class="info">
        <h3>${esc(i.nombre)}</h3>
        ${i.autor ? `<p class="gen">${esc(i.autor)}</p>` : ''}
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
        ${m.cap && i.capitulo ? `<span class="insignia">${abrevCap(i)} ${esc(i.capitulo)}</span>` : ''}
      </div>
      <span class="nombre">${esc(i.nombre)}</span>
      ${m.faltan && f ? `<small>${esc(f)}</small>` : ''}
    </div>`;
}
function pintar() {
  const q = $('buscar').value.trim().toLowerCase();
  const lista = items
    .filter(i => filtro === 'todos' || i.tipo === filtro || (filtro === 'novela' && i.tipo === 'novelaweb'))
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
  const lib = i.tipo === 'libro';
  $('det-cap-l').textContent = lib ? 'Página' : 'Capítulo';
  $('det-cap').textContent = (i.capitulo || '—') + (i.totalCap ? ' de ' + i.totalCap : '');
  $('det-temp').textContent = (i.temporada || '—') + (i.totalTemp ? ' de ' + i.totalTemp : '');
  $('det-temp-box').hidden = lib;
  $('det-autor').textContent = i.autor || '';
  $('det-autor-box').hidden = !i.autor;
  $('det-mas').textContent = lib ? '📖 Cambiar página' : '+1 capítulo';
  $('det-sig').hidden = lib;
  $('det-act').hidden = lib;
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
  if (i.tipo === 'libro') {
    const v = prompt('¿En qué página vas?', i.capitulo || '');
    if (v === null) return;
    i.capitulo = entero(v);
  } else i.capitulo = entero(i.capitulo) + 1;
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
  $('f-autor').value = i ? (i.autor || '') : '';
  ajustarCamposTipo();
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
function ajustarCamposTipo() {      // los libros se miden en páginas y no tienen temporadas
  const lib = $('f-tipo').value === 'libro';
  $('l-cap').textContent = lib ? 'Página (vas en)' : 'Capítulo (vas en)';
  $('l-totcap').textContent = lib ? 'Total de páginas' : 'Total de capítulos';
  $('f-fila-temp').style.display = lib ? 'none' : '';
}
$('f-tipo').onchange = ajustarCamposTipo;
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
  if (x.autor && !$('f-autor').value.trim()) $('f-autor').value = x.autor;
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
      const r = await buscarTitulos(nombre, $('f-tipo').value);
      if (r.length) aplicarResultado(r[0]);
    } catch (e) { /* sin internet: se guarda sin foto */ }
    $('f-guardar').disabled = false;
  }
  const datos = {
    tipo: $('f-tipo').value, nombre,
    capitulo: $('f-cap').value, totalCap: $('f-totcap').value,
    temporada: $('f-temp').value, totalTemp: $('f-tottemp').value,
    genero: $('f-gen').value.trim(), estado: $('f-estado').value,
    nota: $('f-nota').value.trim(), foto: fotoActual, autor: $('f-autor').value.trim(),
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
  if (!res.ok) {
    const err = new Error('AniList ' + res.status);
    err.status = res.status;
    err.retry = +res.headers.get('Retry-After') || 60;
    throw err;
  }
  return res.json();
}
async function buscarAniList(texto, tipo) {
  const media = tipo === 'anime' ? 'ANIME' : 'MANGA';
  const filtroFormato = tipo === 'anime' ? '' : esNovela(tipo) ? ', format_in:[NOVEL]' : ', format_not_in:[NOVEL]';
  const j = await consultar(
    `query($s:String){Page(perPage:9){media(search:$s,type:${media}${filtroFormato},sort:SEARCH_MATCH){${CAMPOS}}}}`,
    { s: texto });
  return (j.data?.Page?.media || []).map(mapMedia);
}
// ---------- Libros (Open Library, gratis): portada, autor, páginas ----------
function mapLibro(d) {
  return {
    aid: null, olid: d.key, _libro: true,
    titulo: d.title || '',
    foto: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
    generos: (d.subject || []).slice(0, 4).join(', '),
    total: d.number_of_pages_median || '',
    emision: '', proximo: null,
    donde: d.key ? [{ s: 'Open Library', u: 'https://openlibrary.org' + d.key }] : [],
    autor: (d.author_name || []).slice(0, 2).join(', ')
  };
}
async function buscarLibros(texto) {
  const campos = 'key,title,author_name,cover_i,number_of_pages_median,subject';
  const res = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(texto)}&limit=9&fields=${campos}`);
  if (!res.ok) { const err = new Error('OpenLibrary ' + res.status); err.status = res.status; throw err; }
  const j = await res.json();
  return (j.docs || []).map(mapLibro);
}
async function buscarTitulos(texto, tipo) {
  return tipo === 'libro' ? buscarLibros(texto) : buscarAniList(texto, tipo);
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
    const r = await buscarTitulos(n, $('f-tipo').value);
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

// ---------- Importar desde notas (Google Keep) ----------
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function esperar(ms) { return new Promise(r => setTimeout(r, ms)); }

const SEC_ESTADO = [
  [/^(?:los |las |mis )?(?:vistos|vistas|terminad[oa]s|completad[oa]s|finalizad[oa]s|leid[oa]s|ya vistos|ya leidos)$/, 'Terminado'],
  [/^(?:los |las |mis )?(?:pendientes|por ver|por leer|quiero ver|quiero leer|para ver|para leer|ver despues|en espera)$/, 'Pendiente'],
  [/^(?:los |las |mis )?(?:viendo|leyendo|en curso|actuales|en emision|siguiendo)$/, 'Viendo / leyendo'],
  [/^(?:los |las |mis )?(?:abandonad[oa]s|dropead[oa]s|dejad[oa]s|drop)$/, 'Abandonado']
];
function estadoDeSeccion(t) { const n = norm(t); for (const [re, e] of SEC_ESTADO) if (re.test(n)) return e; return null; }
function tipoDeSeccion(t) {
  const n = norm(t);
  if (/^(?:los |las |mis )?(?:mangas?)$/.test(n)) return 'manga';
  if (/^(?:los |las |mis )?(?:novelas? web|web ?novels?|novelas? en linea)$/.test(n)) return 'novelaweb';
  if (/^(?:los |las |mis )?(?:novelas?(?: ligeras?)?|light novels?|ln)$/.test(n)) return 'novela';
  if (/^(?:los |las |mis )?(?:libros?|books?)$/.test(n)) return 'libro';
  if (/^(?:los |las |mis )?(?:animes?|series?)$/.test(n)) return 'anime';
  return null;
}
function estadoEnParentesis(t) {
  const n = norm(t);
  if (/termin|complet|finaliz|visto|leido/.test(n)) return 'Terminado';
  if (/pendiente|por ver|por leer/.test(n)) return 'Pendiente';
  if (/abandon|drop/.test(n)) return 'Abandonado';
  if (/viendo|leyendo|en curso/.test(n)) return 'Viendo / leyendo';
  return null;
}
function tipoDeTexto(t) {   // para títulos y etiquetas de las notas
  const n = norm(t);
  const tipos = [];
  if (/\bnovelas? web\b|\bweb ?novels?\b/.test(n)) tipos.push('novelaweb');
  else if (/\bnovelas?\b|\blight novels?\b|\bln\b/.test(n)) tipos.push('novela');
  if (/\blibros?\b|\bbooks?\b/.test(n)) tipos.push('libro');
  if (/\bmangas?\b/.test(n)) tipos.push('manga');
  if (/\banimes?\b|\bseries?\b|\bpeliculas?\b/.test(n)) tipos.push('anime');
  return tipos.length === 1 ? tipos[0] : null;
}
function enlaceDeUrl(u) {
  let s = u; try { s = new URL(u).hostname.replace(/^www\./, ''); } catch (e) {}
  return { s, u };
}
function parsearLinea(raw) {
  let t = String(raw).replace(/ /g, ' ').trim();
  t = t.replace(/^(?:[-–—•*·▪►☐☑✅✔✓]+\s*|\[[ xX]?\]\s*|\d{1,3}\s*[.)]\s+)/, '').trim();
  const urls = [];
  t = t.replace(/https?:\/\/\S+/g, u => { urls.push(u); return ' '; });
  const notas = [];
  t = t.replace(/[(\[]([^)\]]{1,60})[)\]]/g, (_, d) => { notas.push(d.trim()); return ' '; });
  let estado = null;
  for (const d of notas) estado = estado || estadoEnParentesis(d);
  let cap = '', temp = '', m;
  if ((m = t.match(/\b(\d{1,2})\s*(?:da|ra|ta|nd|rd|th|st|°|º|a)?\s*(?:temporada|season)\b/i))) { temp = m[1]; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/\b(?:temporada|temp|season)s?\.?\s*[:#]?\s*(\d{1,2})\b/i)) || (m = t.match(/\b[st](\d{1,2})\b/i))) { temp = m[1]; t = t.replace(m[0], ' '); }
  if ((m = t.match(/\b(?:cap[ií]tulos?|caps?|episodios?|eps?|chapter|ch|p[aá]g(?:ina)?s?|pp?)\b\.?\s*[:#]?\s*(\d{1,4})\b/i)) || (m = t.match(/\b(\d{1,4})\s*(?:cap[ií]tulos?|caps?|episodios?|eps?)\b/i))) { cap = m[1]; t = t.replace(m[0], ' '); }
  else if ((m = t.match(/\s[-–—]\s*(\d{1,4})\s*$/))) { cap = m[1]; t = t.replace(m[0], ' '); }
  t = t.replace(/\s+/g, ' ').replace(/^[\s\-–—:,;|\/.]+|[\s\-–—:,;|\/.]+$/g, '').trim();
  return { nombre: t.length >= 2 ? t : '', cap, temp, estado, notas, urls };
}
function construirEntradas(bloques, tipoDef, estadoDef) {
  const vistos = new Map(), entradas = [];
  let repetidos = 0, omitidas = 0;
  for (const b of bloques) {
    const tipoBloque = tipoDeTexto((b.titulo || '') + ' ' + (b.etiquetas || '')) || tipoDef;
    let tipoSec = null, estadoSec = null, previa = null;
    for (const ln of b.lineas) {
      const t = String(ln.t ?? '').replace(/ /g, ' ').trim();
      if (!t) continue;
      if (t.length <= 40) {
        const eS = estadoDeSeccion(t);
        if (eS) { estadoSec = eS; continue; }
        const tS = tipoDeSeccion(t);
        if (tS) { tipoSec = tS; continue; }
      }
      if (t.length > 120) { omitidas++; continue; }
      const p = parsearLinea(t);
      if (!p.nombre) {
        if (p.urls.length && previa) previa.donde.push(...p.urls.map(enlaceDeUrl)); else omitidas++;
        continue;
      }
      const tipo = tipoSec || tipoBloque;
      const estado = ln.c ? 'Terminado' : (p.estado || estadoSec || estadoDef);
      const clave = tipo + '|' + norm(p.nombre);
      if (vistos.has(clave)) { repetidos++; previa = vistos.get(clave); continue; }
      const e = { nombre: p.nombre, tipo, estado, cap: p.cap, temp: p.temp, nota: p.notas.join(' · '), donde: p.urls.map(enlaceDeUrl) };
      vistos.set(clave, e); entradas.push(e); previa = e;
    }
  }
  return { entradas, repetidos, omitidas };
}

// --- Lectura de archivos (zip de Takeout, json, txt, html) ---
async function leerZip(file) {
  const cola = Math.min(file.size, 65557);
  const fin = new DataView(await file.slice(file.size - cola).arrayBuffer());
  let eocd = -1;
  for (let i = cola - 22; i >= 0; i--) if (fin.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('No parece un archivo .zip válido');
  const cdTam = fin.getUint32(eocd + 12, true), cdPos = fin.getUint32(eocd + 16, true);
  if (cdPos === 0xFFFFFFFF) throw new Error('Zip demasiado grande; usa los archivos .json sueltos');
  const cd = new DataView(await file.slice(cdPos, cdPos + cdTam).arrayBuffer());
  const dec = new TextDecoder();
  const salida = [];
  let p = 0;
  while (p + 46 <= cd.byteLength && cd.getUint32(p, true) === 0x02014b50) {
    const metodo = cd.getUint16(p + 10, true), tam = cd.getUint32(p + 20, true);
    const nlen = cd.getUint16(p + 28, true), elen = cd.getUint16(p + 30, true), clen = cd.getUint16(p + 32, true);
    const pos = cd.getUint32(p + 42, true);
    const nombre = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nlen));
    p += 46 + nlen + elen + clen;
    if (!/\.json$/i.test(nombre) || tam === 0xFFFFFFFF) continue;
    const lh = new DataView(await file.slice(pos, pos + 30).arrayBuffer());
    const ini = pos + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    const crudo = file.slice(ini, ini + tam);
    let texto;
    if (metodo === 0) texto = await crudo.text();
    else if (metodo === 8) {
      if (typeof DecompressionStream === 'undefined') throw new Error('Este teléfono no puede abrir .zip aquí; descomprímelo y elige los .json');
      texto = await new Response(new Response(crudo).body.pipeThrough(new DecompressionStream('deflate-raw'))).text();
    } else continue;
    salida.push({ nombre, texto });
  }
  return salida;
}
function bloqueDeJson(texto) {
  let j; try { j = JSON.parse(texto); } catch (e) { return null; }
  if (!j || typeof j !== 'object' || j.isTrashed) return null;
  if (typeof j.textContent !== 'string' && !Array.isArray(j.listContent) && typeof j.title !== 'string') return null;
  const lineas = [];
  if (typeof j.textContent === 'string') for (const t of j.textContent.split(/\r?\n/)) lineas.push({ t, c: false });
  if (Array.isArray(j.listContent)) for (const x of j.listContent) lineas.push({ t: (x && x.text) || '', c: !!(x && x.isChecked) });
  return { titulo: j.title || '', etiquetas: (j.labels || []).map(l => l.name).join(' '), lineas };
}
function bloqueDeTexto(titulo, texto) {
  return { titulo, etiquetas: '', lineas: String(texto).split(/\r?\n/).map(t => ({ t, c: false })) };
}
function htmlATexto(h) {
  try {
    const d = new DOMParser().parseFromString(h, 'text/html');
    d.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
    d.querySelectorAll('div,li,p,h1,h2,h3').forEach(e => e.append('\n'));
    return d.body.textContent;
  } catch (e) { return String(h).replace(/<[^>]+>/g, '\n'); }
}
async function bloquesDeArchivos(files) {
  const bloques = []; const fallos = [];
  for (const f of files) {
    try {
      const n = f.name.toLowerCase();
      if (n.endsWith('.zip')) { for (const a of await leerZip(f)) { const b = bloqueDeJson(a.texto); if (b) bloques.push(b); } }
      else if (n.endsWith('.json')) { const b = bloqueDeJson(await f.text()); if (b) bloques.push(b); }
      else if (n.endsWith('.html') || n.endsWith('.htm')) bloques.push(bloqueDeTexto(f.name.replace(/\.[^.]+$/, ''), htmlATexto(await f.text())));
      else bloques.push(bloqueDeTexto(f.name.replace(/\.[^.]+$/, ''), await f.text()));
    } catch (e) { fallos.push(f.name + ': ' + (e.message || e)); }
  }
  return { bloques, fallos };
}

// --- Parecido entre nombres, para no aceptar coincidencias absurdas ---
function similitud(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ta = new Set(a.split(' ')), tb = new Set(b.split(' '));
  let inter = 0; ta.forEach(t => { if (tb.has(t)) inter++; });
  const jac = inter / (ta.size + tb.size - inter);
  const cont = (a.includes(b) || b.includes(a)) ? 0.4 + 0.6 * Math.min(a.length, b.length) / Math.max(a.length, b.length) : 0;
  return Math.max(jac, cont);
}
function mejorCoincidencia(nombre, medias) {
  let mejor = null, punt = 0;
  for (const m of medias || []) {
    const titulos = [m.title && m.title.romaji, m.title && m.title.english, ...(m.synonyms || [])].filter(Boolean);
    for (const t of titulos) { const s = similitud(nombre, t); if (s > punt) { punt = s; mejor = m; } }
  }
  return punt >= 0.5 ? mejor : null;
}
const LOTE = 5;
async function buscarAniListLote(lote) {
  const vars = [], partes = [], valores = {};
  lote.forEach((e, k) => {
    const media = e.tipo === 'anime' ? 'ANIME' : 'MANGA';
    const fmt = e.tipo === 'anime' ? '' : esNovela(e.tipo) ? ', format_in:[NOVEL]' : ', format_not_in:[NOVEL]';
    vars.push('$s' + k + ':String');
    partes.push(`a${k}:Page(perPage:3){media(search:$s${k},type:${media}${fmt},sort:SEARCH_MATCH){${CAMPOS} synonyms}}`);
    valores['s' + k] = e.nombre;
  });
  const query = `query(${vars.join(',')}){${partes.join(' ')}}`;
  for (let intento = 0; intento < 4; intento++) {
    try {
      const j = await consultar(query, valores);
      if (j.errors && !j.data) throw new Error('consulta');
      return lote.map((e, k) => mejorCoincidencia(e.nombre, (j.data && j.data['a' + k] && j.data['a' + k].media) || []));
    } catch (err) {
      if (impCancelar) throw err;
      if (err.status === 429) {
        const s = Math.min(err.retry || 60, 65);
        $('imp-prog-txt').textContent = `AniList pide una pausa… esperando ${s} s para seguir.`;
        await esperar(s * 1000);
        continue;
      }
      if (intento === 0) { await esperar(1500); continue; }
      if (lote.length > 1) {          // por si rechaza el lote: uno por uno
        const res = [];
        for (const e of lote) res.push((await buscarAniListLote([e]))[0]);
        return res;
      }
      throw err;
    }
  }
  throw new Error('limite');
}

async function buscarLibroMejor(nombre) {
  const r = await buscarLibros(nombre);
  let mejor = null, punt = 0;
  for (const x of r) {
    const s = similitud(nombre, x.titulo) + (x.foto ? 0.05 : 0);
    if (s > punt) { punt = s; mejor = x; }
  }
  return punt >= 0.5 ? mejor : null;
}
// Un lote puede mezclar tipos: anime/manga/novelas van a AniList (juntos) y los libros a Open Library
async function buscarLote(lote) {
  const ani = [], lib = [];
  lote.forEach((e, k) => (e.tipo === 'libro' ? lib : ani).push({ e, k }));
  const res = new Array(lote.length).fill(null);
  if (ani.length) {
    const r = await buscarAniListLote(ani.map(x => x.e));
    r.forEach((m, n) => { res[ani[n].k] = m; });
  }
  for (const { e, k } of lib) {
    if (impCancelar) break;
    for (let n = 0; n < 2; n++) {
      try { res[k] = await buscarLibroMejor(e.nombre); break; }
      catch (err) { if (impCancelar) break; if (n === 0) { await esperar(1500); continue; } throw err; }
    }
    await esperar(300);
  }
  return res;
}

// --- Pantalla ---
let impNotas = [], impEntradas = [], impRepetidos = 0, impOmitidas = 0, impCancelar = false;

function etiquetaNota(n) {
  const t = (n.titulo || '').trim();
  if (t) return t;
  const l = n.lineas.find(x => String(x.t).trim());
  return l ? String(l.t).trim() : '(sin título)';
}
function infoNotas() {
  $('imp-notas-info').textContent = `${impNotas.length} notas leídas · ${impNotas.filter(n => n.sel).length} marcadas`;
}
function notasVisibles() {
  const q = norm($('imp-filtro').value);
  return impNotas.map((n, k) => ({ n, k })).filter(({ n }) => !q || n.busca.includes(q));
}
function pintarNotas() {
  $('imp-notas-lista').innerHTML = notasVisibles().map(({ n, k }) =>
    `<label class="nota-fila"><input type="checkbox" data-k="${k}" ${n.sel ? 'checked' : ''}><span><b>${esc(etiquetaNota(n).slice(0, 70))}</b><small>${n.lineas.length} líneas${n.tipoDet ? ' · ' + nombreTipo(n.tipoDet) : ''}</small></span></label>`
  ).join('') || '<p class="sin-datos">Ninguna nota coincide.</p>';
  infoNotas();
}
function abrirImportar() {
  impCancelar = false;
  $('imp-paso1').hidden = false; $('imp-vista').hidden = true; $('imp-prog').hidden = true; $('imp-fin').hidden = true;
  $('importar').hidden = false;
  history.pushState({ v: 'importar' }, '');
}
function cerrarImportar() { impCancelar = true; $('importar').hidden = true; pintar(); }

$('imp-btn').onclick = abrirImportar;
$('vacio-imp').onclick = abrirImportar;
$('imp-cerrar').onclick = () => history.back();
$('imp-ver').onclick = () => history.back();
$('imp-archivo-btn').onclick = () => $('imp-archivo').click();
$('imp-archivo').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  $('imp-archivo-btn').disabled = true; $('imp-archivo-btn').textContent = 'Leyendo archivos…';
  const { bloques, fallos } = await bloquesDeArchivos(files);
  $('imp-archivo-btn').disabled = false; $('imp-archivo-btn').textContent = '📁 Elegir archivo de Keep (.zip o .json)';
  if (fallos.length) alert('No pude leer:\n' + fallos.join('\n'));
  const nuevas = bloques.filter(b => b.lineas.some(l => String(l.t).trim())).map(b => {
    const tipoDet = tipoDeTexto(b.titulo + ' ' + b.etiquetas);
    return { ...b, tipoDet, sel: !!tipoDet, busca: norm(b.titulo + ' ' + b.etiquetas + ' ' + b.lineas.map(l => l.t).join(' ')) };
  });
  if (!nuevas.length) { if (!fallos.length) alert('No encontré notas con texto en ese archivo.'); return; }
  impNotas = impNotas.concat(nuevas);
  $('imp-notas').hidden = false;
  pintarNotas();
};
$('imp-filtro').oninput = pintarNotas;
$('imp-notas-lista').onchange = e => {
  const c = e.target.closest('input[data-k]'); if (!c) return;
  impNotas[+c.dataset.k].sel = c.checked; infoNotas();
};
$('imp-marcar-vis').onclick = () => { notasVisibles().forEach(({ n }) => { n.sel = true; }); pintarNotas(); };
$('imp-desmarcar').onclick = () => { impNotas.forEach(n => { n.sel = false; }); pintarNotas(); };

function pintarVista() {
  const existentes = new Set(items.map(i => i.tipo + '|' + norm(i.nombre)));
  const ya = impEntradas.filter(e => existentes.has(e.tipo + '|' + norm(e.nombre))).length;
  const c = t => impEntradas.filter(e => e.tipo === t).length;
  $('imp-resumen').innerHTML = `Encontré <b>${impEntradas.length}</b> títulos (${c('anime')} anime, ${c('manga')} manga, ${c('novela') + c('novelaweb')} novelas, ${c('libro')} libros).`
    + (ya ? ` <b>${ya}</b> ya están en tu lista y se omiten.` : '')
    + (impRepetidos ? ` ${impRepetidos} repetidos dentro de las notas.` : '')
    + ' Quita con ✕ lo que no sea un título.';
  $('imp-filas').innerHTML = impEntradas.slice(0, 500).map((e, k) => {
    const meta = [nombreTipo(e.tipo), e.estado, e.cap && 'cap ' + e.cap, e.temp && 'temp ' + e.temp, e.nota].filter(Boolean).join(' · ');
    return `<div class="imp-fila"><span>${esc(e.nombre)}<small>${esc(meta)}</small></span><button data-q="${k}" aria-label="Quitar">✕</button></div>`;
  }).join('') + (impEntradas.length > 500 ? `<p class="sin-datos">…y ${impEntradas.length - 500} más (se importarán igual).</p>` : '');
  const nuevos = impEntradas.length - ya;
  $('imp-importar').textContent = `Importar ${nuevos} títulos`;
  $('imp-importar').disabled = nuevos <= 0;
  $('imp-vista').hidden = false;
}
$('imp-filas').onclick = e => {
  const b = e.target.closest('button[data-q]'); if (!b) return;
  impEntradas.splice(+b.dataset.q, 1); pintarVista();
};
$('imp-analizar').onclick = () => {
  const bloques = impNotas.filter(n => n.sel).slice();
  const pegado = $('imp-texto').value;
  if (pegado.trim()) bloques.push(bloqueDeTexto('', pegado));
  if (!bloques.length) { alert('Pega el texto de tu nota o marca alguna nota de tus archivos.'); return; }
  const r = construirEntradas(bloques, $('imp-tipo').value, $('imp-estado').value);
  impEntradas = r.entradas; impRepetidos = r.repetidos; impOmitidas = r.omitidas;
  if (!impEntradas.length) { alert('No encontré títulos en eso. Revisa que haya un título por línea.'); return; }
  pintarVista();
  $('imp-vista').scrollIntoView({ behavior: 'smooth' });
};
$('imp-cancelar').onclick = () => {
  impCancelar = true;
  $('imp-prog').hidden = true; $('imp-paso1').hidden = false; $('imp-vista').hidden = false;
};
$('imp-importar').onclick = async () => {
  const existentes = new Set(items.map(i => i.tipo + '|' + norm(i.nombre)));
  const nuevas = impEntradas.filter(e => !existentes.has(e.tipo + '|' + norm(e.nombre)));
  const yaEstaban = impEntradas.length - nuevas.length;
  if (!nuevas.length) return;
  const buscar = $('imp-buscar').checked;
  impCancelar = false;
  $('imp-paso1').hidden = true; $('imp-vista').hidden = true; $('imp-fin').hidden = true; $('imp-prog').hidden = false;
  $('imp-barra').max = nuevas.length; $('imp-barra').value = 0;
  $('imp-prog-txt').textContent = buscar ? 'Buscando portadas y datos…' : 'Importando…';
  let sinRed = false;
  nuevas.forEach(e => { e.m = null; });
  if (buscar) {
    for (let k = 0; k < nuevas.length && !impCancelar; k += LOTE) {
      const lote = nuevas.slice(k, k + LOTE);
      try {
        const r = await buscarLote(lote);
        r.forEach((m, n) => { lote[n].m = m; });
      } catch (err) { if (impCancelar) break; sinRed = true; break; }
      $('imp-barra').value = Math.min(k + LOTE, nuevas.length);
      $('imp-prog-txt').textContent = `Buscando portadas y datos… ${Math.min(k + LOTE, nuevas.length)} de ${nuevas.length}`;
      await esperar(800);
    }
  }
  if (impCancelar) return;
  const ahora = Date.now();
  let conDatos = 0; const sin = [];
  nuevas.forEach((e, k) => {
    const x = e.m ? (e.m._libro ? e.m : mapMedia(e.m)) : null;
    items.push({
      id: (ahora + k).toString(36) + Math.random().toString(36).slice(2, 6),
      tipo: e.tipo, nombre: e.nombre, capitulo: e.cap, totalCap: x ? x.total : '',
      temporada: e.temp, totalTemp: '', genero: x ? x.generos : '', estado: e.estado,
      nota: e.nota, foto: x ? x.foto : '', aid: x ? x.aid : null, autor: x && x.autor ? x.autor : '',
      emision: x ? x.emision : '', proximo: x ? x.proximo : null,
      donde: mezclarEnlaces(e.donde, x ? x.donde : []), mod: ahora + k
    });
    if (x) conDatos++; else sin.push(e.nombre);
  });
  guardar(); pintar();
  $('imp-texto').value = ''; impNotas = []; impEntradas = []; $('imp-notas').hidden = true; $('imp-filtro').value = '';
  $('imp-fin-txt').innerHTML = `<h3>¡Listo!</h3><p>Se agregaron <b>${nuevas.length}</b> títulos`
    + (buscar ? ` (${conDatos} con portada y datos)` : '') + '.</p>'
    + (yaEstaban ? `<p>${yaEstaban} ya estaban en tu lista.</p>` : '')
    + (sinRed ? '<p>No pude seguir consultando AniList (sin internet o límite). Lo que faltó quedó sin portada: ábrelo, toca ✎ y elige <b>Buscar portada y datos</b>.</p>' : '')
    + (buscar && sin.length ? `<details><summary>${sin.length} sin portada (no los encontré en AniList)</summary><p>${sin.map(esc).join('<br>')}</p></details>` : '');
  $('imp-prog').hidden = true; $('imp-fin').hidden = false;
};

// ---------- Botón "atrás" de Android ----------
window.addEventListener('popstate', () => {
  if (!$('importar').hidden) cerrarImportar();
  else if (!$('form').hidden) cerrarForm();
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
