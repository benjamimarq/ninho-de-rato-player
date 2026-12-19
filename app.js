// Ninho de Rato Player — site independente
// Dados compartilhados: Firebase (Firestore + login anônimo). Escuta: ListenBrainz.
const CFG = window.NINHO_CONFIG || {};
const vazio = v => !v || /^COLE_AQUI/.test(v);
const DEMO = !CFG.firebase || vazio(CFG.firebase.apiKey) || !CFG.firebase.projectId;
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const num = n => (n || 0).toLocaleString('pt-BR');
const FONTE = { spotify: 'Spotify', youtube: 'YouTube Music', outro: 'Ao vivo na vitrola' };
const veredito = n => n == null ? '' : n >= 9.5 ? 'Clássico absoluto' : n >= 8.5 ? 'Discaço' : n >= 7 ? 'Muito bom' : n >= 5.5 ? 'Bom de ouvir' : n >= 4 ? 'Morno' : n >= 2 ? 'Não desceu' : 'Devolve pra loja';
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) };
const normal = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const haQuanto = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d` };
const httpsOk = u => /^https:\/\//.test(u || '') ? u : '';
const inicial = n => esc((String(n || '?')[0] || '?').toUpperCase());

/* ---------- capas desenhadas (quando não há imagem) ---------- */
const PAL = [['#111', '#f4f4f2', '#fff'], ['#f4f4f2', '#111', '#111'], ['#2b2b2b', '#bdbdbd', '#fff'], ['#d9d8d3', '#111', '#111'], ['#111', '#d7596f', '#fff'], ['#e9e8e3', '#555', '#111']];
function capaStyle(a) {
  const h = hash((a.album || '') + (a.artista || '')), [x, y, t] = PAL[h % PAL.length], k = (h >> 3) % 5;
  const bg = k == 0 ? `radial-gradient(circle at 70% 30%,${y} 0 22%,transparent 22.5%),${x}` : k == 1 ? `linear-gradient(${x} 0 58%,${y} 58% 64%,${x} 64%)` : k == 2 ? `radial-gradient(circle at 0 100%,${y} 0 40%,transparent 40.5%),${x}` : k == 3 ? `radial-gradient(${y} 28%,transparent 31%) 0 0/9px 9px,${x}` : `linear-gradient(135deg,${x} 0 50%,${y} 50%)`;
  return `background:${bg};color:${t}`;
}
function capaHTML(a, extra = '', id = '') {
  const img = httpsOk(a.capa);
  return `<div class="capa${extra}${img ? ' foto' : ''}"${id ? ` id="${id}"` : ''} style="${img ? 'background:#111' : capaStyle(a)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<b>${esc(extra ? (a.album || '?').slice(0, 18) : a.album)}</b>${extra ? '' : `<span>${esc(a.artista)}</span>`}</div>`;
}

/* ================= LISTENBRAINZ ================= */
// Leitura pública, sem chave. Capas: Cover Art Archive.
const LB = 'https://api.listenbrainz.org/1/';
const capaCAA = m => m?.caa_release_mbid && m?.caa_id ? `https://coverartarchive.org/release/${m.caa_release_mbid}/${m.caa_id}-250.jpg` : '';
// O ListenBrainz aceita ~30 consultas a cada 10 s por conexão: as consultas
// passam por uma fila, uma por vez, e esperam quando o limite está perto.
const dorme = ms => new Promise(r => setTimeout(r, ms));
let lbFila = Promise.resolve(), lbLivreEm = 0;
async function lbBuscar(caminho) {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const falta = lbLivreEm - Date.now(); if (falta > 0) await dorme(falta);
    const r = await fetch(LB + caminho);
    const resta = parseInt(r.headers.get('x-ratelimit-remaining'), 10), reset = parseInt(r.headers.get('x-ratelimit-reset-in'), 10);
    if (r.status === 429 || (!isNaN(resta) && resta <= 4)) lbLivreEm = Date.now() + ((isNaN(reset) ? 5 : reset) + 0.5) * 1000;
    if (r.status === 429) continue;
    if (r.status === 204) return null;
    if (r.status === 404) throw Object.assign(new Error('não encontrado'), { code: 404 });
    if (!r.ok) throw Object.assign(new Error('ListenBrainz ' + r.status), { code: r.status });
    return r.json();
  }
  throw Object.assign(new Error('ListenBrainz ocupado'), { code: 429 });
}
function lb(caminho) {
  if (DEMO) return demoLb(caminho);
  const vez = lbFila.then(() => lbBuscar(caminho));
  lbFila = vez.catch(() => { });
  return vez;
}
const u = s => encodeURIComponent(s);
function lerEscuta(l) {
  const t = l?.track_metadata || {}, m = t.mbid_mapping || {}, ai = t.additional_info || {};
  const spId = x => /^[A-Za-z0-9]{22}$/.test(x || '') ? x : '';
  return { spotify: spId(ai.spotify_id && String(ai.spotify_id).split(/[/:]/).pop()), spotifyAlbum: spId(ai.spotify_album_id && String(ai.spotify_album_id).split(/[/:]/).pop()), faixa: t.track_name || '', artista: t.artist_name || '', album: t.release_name || '', capa: capaCAA(m), quando: l?.listened_at ? l.listened_at * 1000 : Date.now(), id: m.recording_mbid || normal(t.track_name) + '|' + normal(t.artist_name) };
}
const ultimaDe = {};
async function tocandoAgora(user) {
  const pn = await lb(`user/${u(user)}/playing-now`);
  const p = pn?.payload?.listens?.[0];
  if (p) return { ...lerEscuta(p), agora: true };
  const c = ultimaDe[user];
  if (c && Date.now() - c.t < 60000) return c.v;
  const r = await lb(`user/${u(user)}/listens?count=1`);
  const l = r?.payload?.listens?.[0];
  if (!l) { ultimaDe[user] = { t: Date.now(), v: null }; return null }
  const t = lerEscuta(l), v = { ...t, agora: false };
  ultimaDe[user] = { t: Date.now(), v };
  return v;
}
// Escutas dos últimos N dias (até 3.000), guardadas por 5 minutos.
const cacheEsc = {};
const buscandoEsc = {};
function escutas(user, dias) {
  const k = user + '|' + dias, c = cacheEsc[k];
  if (c && Date.now() - c.t < 5 * 60000) return Promise.resolve(c.l);
  return buscandoEsc[k] || (buscandoEsc[k] = buscarEscutas(user, dias, k).finally(() => delete buscandoEsc[k]));
}
async function buscarEscutas(user, dias, k) {
  const min = Math.floor((Date.now() - dias * 864e5) / 1000);
  let max = Math.floor(Date.now() / 1000) + 60, todas = [];
  for (let pag = 0; pag < 3; pag++) {
    const r = await lb(`user/${u(user)}/listens?count=1000&max_ts=${max}`);
    const l = r?.payload?.listens || [];
    const dentro = l.filter(x => x.listened_at >= min);
    todas = todas.concat(dentro);
    if (l.length < 1000 || dentro.length < l.length) break;
    max = l[l.length - 1].listened_at;
  }
  const lista = todas.map(lerEscuta);
  cacheEsc[k] = { t: Date.now(), l: lista };
  return lista;
}
async function capaDoAlbum(artista, album) {
  for (const k in cacheEsc) for (const e of cacheEsc[k].l) if (e.capa && normal(e.album) === normal(album)) return e.capa;
  try {
    const r = await fetch('https://musicbrainz.org/ws/2/release-group/?fmt=json&limit=1&query=' + encodeURIComponent(`releasegroup:"${album}" AND artist:"${artista}"`));
    const id = r.ok ? (await r.json())['release-groups']?.[0]?.id : null;
    return id ? `https://coverartarchive.org/release-group/${id}/front-250` : '';
  } catch { return '' }
}

/* ================= DADOS COMPARTILHADOS ================= */
let me = null, store = null;
const estado = { perfis: [], rodas: [], notas: [], mensagens: [] };

async function conectar() {
  if (DEMO) { store = demoStore(); me = 'eu'; return }
  const [{ initializeApp }, A, F] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  const app = initializeApp(CFG.firebase);
  const auth = A.getAuth(app), db = F.getFirestore(app);
  me = await new Promise((ok, erro) => {
    const off = A.onAuthStateChanged(auth, u => { if (u) { off(); ok(u.uid) } });
    A.signInAnonymously(auth).catch(erro);
  });
  const ref = p => F.doc(db, ...p.split('/'));
  store = {
    ouvir(nome, cb) {
      const q = nome === 'mensagens' ? F.query(F.collection(db, nome), F.orderBy('t', 'desc'), F.limit(150)) : F.collection(db, nome);
      return F.onSnapshot(q, s => cb(s.docs.map(d => ({ ...d.data(), _id: d.id }))), e => aviso('Não consegui ler os dados (' + nome + '). Confira as regras do Firebase.'));
    },
    set: (p, o) => F.setDoc(ref(p), o),
    update: (p, o) => F.updateDoc(ref(p), o),
    add: (c, o) => F.addDoc(F.collection(db, c), o),
    del: p => F.deleteDoc(ref(p))
  };
}

function aviso(t, html) { const a = $('#aviso'); if (html) a.innerHTML = t; else a.textContent = t || '' }

/* ================= PERFIL ================= */
const meuPerfil = () => estado.perfis.find(p => p._id === me);
const perfilDe = uid => estado.perfis.find(p => p._id === uid);
const nome = uid => uid === me ? 'Você' : (perfilDe(uid)?.nome || 'Alguém da roda');
function abrirEntrar(msg) {
  const p = meuPerfil(); $('#eNome').value = p?.nome || ''; $('#eLfm').value = p?.lastfm || '';
  $('#emsg').textContent = msg || ''; const d = $('#dlgEntrar'); if (!d.open) d.showModal();
}
$('#formEntrar').addEventListener('submit', async e => {
  e.preventDefault();
  const n = $('#eNome').value.trim(), u = $('#eLfm').value.trim().replace(/^@/, '');
  if (!n || !u) return;
  $('#emsg').textContent = 'Conferindo seu ListenBrainz…';
  try {
    await lb(`user/${encodeURIComponent(u)}/listen-count`);
    const real = u;
    await store.set('perfis/' + me, { nome: n.slice(0, 30), lastfm: real, em: Date.now() });
    $('#dlgEntrar').close(); aviso('');
  } catch (err) {
    $('#emsg').textContent = err.code == 404 ? 'Não achei esse usuário no ListenBrainz. Confira o nome (é o da conta MusicBrainz).' : 'Não consegui falar com o ListenBrainz agora. Tente de novo.';
  }
});
$('#eCancel').addEventListener('click', () => $('#dlgEntrar').close());
function exigirEntrada() { if (meuPerfil()?.lastfm) return true; abrirEntrar('Entre no Ninho com seu nome e seu ListenBrainz para participar.'); return false }

/* ================= RODA ================= */
let ordem = 'nota', minhaNota = null, salvando = 0, palcoKey = null, tocando = false, faixaTxt = '';
const atual = () => estado.rodas.filter(a => a.status === 'aberta').sort((a, b) => b.em - a.em)[0];
const notasDe = id => estado.notas.filter(n => n.roda === id && typeof n.nota === 'number');
const media = l => l.length ? l.reduce((s, n) => s + n.nota, 0) / l.length : null;
const vinilHTML = () => `<div class="vinil${tocando ? ' tocando' : ''}" id="vinil"><div class="disco"><div class="selo"></div></div><div class="brilho"></div><div class="braco"><i></i></div></div>`;
function setTocando(v, txt) {
  tocando = !!v; faixaTxt = txt || '';
  $('#vinil')?.classList.toggle('tocando', tocando);
  const f = $('#faixa'); if (f) { f.textContent = faixaTxt; f.hidden = !faixaTxt }
}

function renderPalco() {
  const a = atual(), box = $('#palcoIn');
  const key = a ? [a.id, a.album, a.artista, a.ano, a.link, a.fonte, a.capa, a.spotifyAlbum].join('|') : 'vazio';
  if (key === palcoKey) return; palcoKey = key;
  if (!a) {
    box.innerHTML = `<div class="capa-box">${vinilHTML()}<div class="capa" style="background:radial-gradient(#444 28%,transparent 31%) 0 0/9px 9px,#111;color:#fff"><b>Lado A</b><span>esperando o próximo disco</span></div></div>
    <div class="info vazio"><h1>Nada girando na roda agora</h1><p>Coloque o álbum que vocês vão ouvir. Cada um dá a sua nota de 0 a 10 e a média aparece aqui, ao vivo.</p>
    <div id="meuAgora"></div>
    <div class="acoes"><button type="button" data-novo>Colocar um álbum</button><button type="button" data-lfm style="background:#fff;color:#111">Pegar do meu Spotify</button></div></div>`;
    $('#votar').hidden = true; meuAgoraKey = null; renderMeuAgora(); return;
  }
  const link = httpsOk(a.link) ? `<a href="${esc(a.link)}" target="_blank" rel="noopener">Abrir no ${esc(FONTE[a.fonte] || 'player')} ↗</a>` : '';
  box.innerHTML = `<div class="capa-box">${vinilHTML()}${capaHTML(a, '', 'capaAtual')}</div>
  <div class="info"><div class="eb"><span class="chip">Na roda</span><span>${esc(FONTE[a.fonte] || '')}</span>${a.ano ? `<span>· ${esc(a.ano)}</span>` : ''}<span>· posto por ${esc(nome(a.por))}</span></div>
  <h1>${esc(a.album)}</h1><div class="art">${esc(a.artista)}</div><div class="faixa" id="faixa" hidden></div><p>${link}</p>${/^[A-Za-z0-9]{22}$/.test(a.spotifyAlbum || '') ? `<iframe class="spa" src="https://open.spotify.com/embed/album/${a.spotifyAlbum}?utm_source=generator&theme=0" height="152" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(a.album)} no Spotify"></iframe>` : ''}</div>`;
  $('#votar').hidden = false;
  setTocando(tocando, faixaTxt);
}

let meuAgoraKey = null;
function renderMeuAgora() {
  const el = $('#meuAgora'); if (!el) return;
  const t = agoraDe[me];
  const key = t?.agora ? (t.spotify || t.faixa) : '';
  if (key === meuAgoraKey) return; meuAgoraKey = key;
  if (!t?.agora) { el.innerHTML = ''; setTocando(false); return }
  el.innerHTML = `<div class="meu-agora"><span class="chip">Seu Spotify agora</span>${t.spotify ? `<iframe class="spf" src="https://open.spotify.com/embed/track/${t.spotify}?utm_source=generator&theme=0" height="80" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(t.faixa)} no Spotify"></iframe>` : `<p><b>${esc(t.faixa)}</b> · ${esc(t.artista)}</p>`}${t.album ? `<button type="button" data-lfm>Colocar “${esc(t.album)}” na roda</button>` : ''}</div>`;
  setTocando(true, '');
}
function renderVoto() {
  const a = atual(); if (!a) return;
  const mine = estado.notas.find(n => n.roda === a.id && n.uid === me);
  if (!salvando) minhaNota = mine ? mine.nota : null;
  $('#minha').textContent = minhaNota == null ? '–' : fmt(minhaNota);
  $('#ver').textContent = minhaNota == null ? 'Ainda sem nota' : veredito(minhaNota);
  const sl = $('#slider'); if (document.activeElement !== sl) sl.value = minhaNota ?? 5;
  sl.style.opacity = minhaNota == null ? .5 : 1;
  $('#rapidos').innerHTML = [...Array(11)].map((_, i) => `<button type="button" data-n="${i}" class="${minhaNota === i ? 'on' : ''}" aria-label="Nota ${i}">${i}</button>`).join('');
}

function renderRoda() {
  const a = atual(); if (!a) return;
  const l = notasDe(a.id).sort((x, y) => y.nota - x.nota), votei = l.some(n => n.uid === me);
  $('#qtd').textContent = l.length ? `${l.length} ${l.length == 1 ? 'pessoa votou' : 'pessoas votaram'}` : 'Ninguém votou ainda.';
  const el = $('#resultado');
  if (!votei) { el.innerHTML = `<div class="trava">As notas da roda aparecem depois que você der a sua, pra ninguém ser influenciado.</div>`; return }
  const m = media(l);
  el.innerHTML = `<div class="anel" style="--p:${Math.round(m * 10)}"><div><b>${fmt(m)}</b><span>${l.length} ${l.length == 1 ? 'voto' : 'votos'}</span></div></div><div class="veredito" style="text-align:center">${esc(veredito(m))}</div>
  <ul class="lista">${l.map(n => { const nm = nome(n.uid); return `<li><span class="av">${inicial(nm)}</span><div><div class="nm">${esc(nm)}</div><div class="barra"><i style="width:${n.nota * 10}%"></i></div></div><span class="n">${esc(fmt(n.nota))}</span></li>` }).join('')}</ul>`;
}

function renderHist() {
  const fech = estado.rodas.filter(a => a.status === 'fechada').map(a => { const l = notasDe(a.id); return { ...a, m: media(l), q: l.length } });
  fech.sort(ordem === 'nota' ? (x, y) => (y.m ?? -1) - (x.m ?? -1) : (x, y) => (y.fechadaEm || y.em) - (x.fechadaEm || x.em));
  $('#histVazio').hidden = fech.length > 0;
  const seq = fech.slice().sort((x, y) => (x.fechadaEm || x.em) - (y.fechadaEm || y.em)).slice(-14);
  $('#segs').innerHTML = seq.map((_, i) => `<i class="${i % 2 ? 'c' : 'v'}"></i>`).join('') + (atual() ? '<i class="a"></i>' : '') + '<i></i><i></i>';
  $('#rank').innerHTML = fech.map((a, i) => `<li><span class="pos">${i + 1}</span>${capaHTML(a, ' sm')}
  <div><div class="t">${esc(a.album)}</div><div class="s">${esc(a.artista)}${a.ano ? ' · ' + esc(a.ano) : ''} · ${esc(FONTE[a.fonte] || '')}</div></div>
  <div class="m">${a.m == null ? '–' : fmt(a.m)}<small>${a.q} ${a.q == 1 ? 'nota' : 'notas'}</small></div></li>`).join('');
}

async function salvarNota(v) {
  const a = atual(); if (!a || !exigirEntrada()) return;
  minhaNota = v; salvando++; renderVoto();
  $('#salvo').textContent = 'Salvando…';
  try { await store.set(`notas/${a.id}_${me}`, { roda: a.id, uid: me, nota: v, em: Date.now() }); $('#salvo').textContent = 'Nota guardada ✓' }
  catch { $('#salvo').textContent = 'Não consegui salvar sua nota agora.' }
  salvando--; renderRoda();
}

async function novoAlbum(d) {
  const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const capa = d.capa || await capaDoAlbum(d.artista, d.album);
  const doc = { id, album: d.album.slice(0, 120), artista: d.artista.slice(0, 120), ano: (d.ano || '').slice(0, 4), fonte: d.fonte, link: httpsOk(d.link), capa: httpsOk(capa), spotifyAlbum: /^[A-Za-z0-9]{22}$/.test(d.spotifyAlbum || '') ? d.spotifyAlbum : '', status: 'aberta', em: Date.now(), por: me };
  const ant = atual();
  if (ant) await store.update('rodas/' + ant.id, { status: 'fechada', fechadaEm: Date.now() });
  await store.set('rodas/' + id, doc);
}

async function fechar() {
  const a = atual(); if (!a) return;
  const b = $('#bFechar');
  if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Toque de novo para encerrar'; setTimeout(() => { b.dataset.c = ''; b.textContent = 'Encerrar e guardar no histórico' }, 3500); return }
  b.dataset.c = ''; b.textContent = 'Encerrar e guardar no histórico';
  try { await store.update('rodas/' + a.id, { status: 'fechada', fechadaEm: Date.now() }) } catch { $('#qtd').textContent = 'Não consegui encerrar agora.' }
}

/* ---------- formulário de álbum ---------- */
let capaPendente = '', spotifyPendente = '';
function abrirForm(p = {}) {
  $('#form').reset(); $('#fmsg').textContent = p.msg || ''; capaPendente = p.capa || ''; spotifyPendente = p.spotifyAlbum || '';
  if (p.spotifyAlbum) $('#fLink').value = 'https://open.spotify.com/album/' + p.spotifyAlbum;
  if (p.fonte) $('#fFonte').value = p.fonte;
  if (p.album) $('#fAlbum').value = p.album;
  if (p.artista) $('#fArtista').value = p.artista;
  const d = $('#dlg'); if (!d.open) d.showModal();
}
$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  const d = { album: $('#fAlbum').value.trim(), artista: $('#fArtista').value.trim(), ano: $('#fAno').value.trim(), fonte: $('#fFonte').value, link: $('#fLink').value.trim(), capa: capaPendente, spotifyAlbum: spotifyPendente || (($('#fLink').value.match(/open\.spotify\.com\/album\/([A-Za-z0-9]{22})/) || [])[1] || '') };
  if (!d.album || !d.artista) return;
  $('#fmsg').textContent = 'Buscando a capa e começando a roda…';
  try { await novoAlbum(d); $('#dlg').close() } catch { $('#fmsg').textContent = 'Não consegui salvar. Tente de novo.' }
});
$('#fLink').addEventListener('input', e => { const v = e.target.value; if (/spotify\.com/.test(v)) $('#fFonte').value = 'spotify'; else if (/music\.youtube|youtu/.test(v)) $('#fFonte').value = 'youtube' });
$('#fCancel').addEventListener('click', () => $('#dlg').close());

async function pegarDoLfm() {
  if (!exigirEntrada()) return;
  try {
    const t = await tocandoAgora(meuPerfil().lastfm);
    if (!t || !t.album) { abrirForm({ msg: 'Seu ListenBrainz não mostrou nenhum álbum agora. Dá o play no Spotify e tente de novo, ou preencha à mão.' }); return }
    abrirForm({ album: t.album, artista: t.artista, capa: t.capa, spotifyAlbum: t.spotifyAlbum, fonte: 'spotify', msg: (t.agora ? 'Tocando agora no seu Spotify. ' : 'Última coisa que você ouviu. ') + 'Confira e comece a roda.' });
  } catch { abrirForm({ msg: 'Não consegui falar com o ListenBrainz agora. Preencha à mão.' }) }
}

/* ================= QUEM ESTÁ OUVINDO (ListenBrainz) ================= */
const agoraDe = {}; // uid -> {faixa,artista,album,capa,agora,quando}
let girandoOuvindo = false;
async function atualizarOuvindo() {
  if (girandoOuvindo || document.hidden) return; girandoOuvindo = true;
  const ps = estado.perfis.filter(p => p.lastfm);
  for (const p of ps) {
    if (p._id === me) continue; // a sua é atualizada à parte
    try { agoraDe[p._id] = await tocandoAgora(p.lastfm) || { vazio: true } } catch { if (!agoraDe[p._id] || agoraDe[p._id].erro) agoraDe[p._id] = { erro: true } }
  }
  girandoOuvindo = false;
  renderOuvindo(); sincVinil(); renderMeuAgora();
}
let girandoEu = false;
async function atualizarEu() {
  const p = meuPerfil(); if (!p?.lastfm || document.hidden || girandoEu) return; girandoEu = true;
  try { agoraDe[me] = await tocandoAgora(p.lastfm) || { vazio: true } } catch { if (!agoraDe[me]) agoraDe[me] = { erro: true } }
  girandoEu = false; renderOuvindo(); sincVinil(); renderMeuAgora();
}
const cartoes = {}; // uid -> chave do conteúdo
function cartaoHTML(p, t) {
  const nm = nome(p._id), toca = t?.agora;
  const est = !t ? 'carregando…' : t.erro ? 'sem resposta, tentando de novo' : t.vazio ? 'nada ainda' : toca ? 'ouvindo agora' : haQuanto(t.quando);
  const corpo = !t?.faixa ? '' : t.spotify
    ? `<iframe class="spf" src="https://open.spotify.com/embed/track/${t.spotify}?utm_source=generator&theme=0" height="80" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(t.faixa)} no Spotify"></iframe>`
    : `<div class="fx">${t.capa ? `<img class="thumb" src="${esc(t.capa)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="thumb sem"></span>'}<div><b>${esc(t.faixa)}</b><span>${esc(t.artista)}${t.album ? ' · ' + esc(t.album) : ''}</span></div></div>`;
  return { classe: `card${toca ? ' toca' : ''}${t && !toca ? ' velho' : ''}`, est, chaveCorpo: (t?.spotify || '') + '|' + (t?.faixa || ''),
    html: `<div class="quem"><span class="av">${inicial(nm)}</span><b>${esc(nm)}</b><span class="estado"><i></i><span class="est">${esc(est)}</span></span></div><div class="corpo">${corpo}</div><a class="lfm" href="https://listenbrainz.org/user/${encodeURIComponent(p.lastfm)}/" target="_blank" rel="noopener">listenbrainz/${esc(p.lastfm)} ↗</a>` };
}
function renderOuvindo() {
  const el = $('#ouvLista'), vz = $('#ouvVazio');
  const ps = estado.perfis.filter(p => p.lastfm).map(p => ({ p, t: agoraDe[p._id] }));
  ps.sort((a, b) => (b.p._id === me) - (a.p._id === me) || ((b.t?.agora ? 1 : 0) - (a.t?.agora ? 1 : 0)) || ((b.t?.quando || 0) - (a.t?.quando || 0)));
  vz.hidden = ps.length > 0; vz.textContent = 'Ninguém entrou ainda. Clique em "Entrar no Ninho" e coloque seu ListenBrainz.';
  const vistos = new Set();
  ps.forEach(({ p, t }, idx) => {
    vistos.add(p._id);
    const c = cartaoHTML(p, t);
    let card = el.querySelector(`[data-uid="${CSS.escape(p._id)}"]`);
    if (!card) { card = document.createElement('div'); card.dataset.uid = p._id; card.innerHTML = c.html; cartoes[p._id] = c.chaveCorpo }
    else if (cartoes[p._id] !== c.chaveCorpo) { card.innerHTML = c.html; cartoes[p._id] = c.chaveCorpo }
    else { const e = card.querySelector('.est'); if (e) e.textContent = c.est }
    card.className = c.classe;
    if (el.children[idx] !== card) el.insertBefore(card, el.children[idx] || null);
  });
  [...el.children].forEach(c => { if (!vistos.has(c.dataset.uid)) c.remove() });
}
function sincVinil() {
  const a = atual(); if (!a) { setTocando(!!agoraDe[me]?.agora); return }
  const quem = Object.entries(agoraDe).filter(([, t]) => t?.agora && normal(t.album) === normal(a.album));
  if (quem.length) { const [uid, t] = quem.find(([u]) => u === a.por) || quem[0]; setTocando(true, `Faixa agora: ${t.faixa}${quem.length > 1 ? ` · ${quem.length} ouvindo junto` : ` · ${nome(uid)}`}`) }
  else setTocando(false);
}

/* ================= CONTADOR (ListenBrainz) ================= */
let modoCont = 'eu', periodo = '7day';
const cacheTop = {}; // `${user}|${periodo}` -> {t, faixas:[{nome,artista,n,capa}], total}
async function topDe(user, per) {
  const k = user + '|' + per, c = cacheTop[k];
  if (c && Date.now() - c.t < 10 * 60000) return c;
  let faixas = [], total = 0;
  if (per === '7day' || per === '1month') {
    const l = await escutas(user, per === '7day' ? 7 : 30), m = {};
    for (const e of l) { const it = m[e.id] || (m[e.id] = { nome: e.faixa, artista: e.artista, n: 0, capa: e.capa }); it.n++; if (!it.capa) it.capa = e.capa }
    faixas = Object.values(m).sort((a, b) => b.n - a.n); total = l.length;
  } else {
    const r = await lb(`stats/user/${u(user)}/recordings?range=${per === '12month' ? 'year' : 'all_time'}&count=100`);
    faixas = (r?.payload?.recordings || []).map(x => ({ nome: x.track_name, artista: x.artist_name, n: x.listen_count || 0, capa: capaCAA(x) }));
    total = faixas.reduce((s, f) => s + f.n, 0);
    if (per === 'overall') { try { total = (await lb(`user/${u(user)}/listen-count`))?.payload?.count || total } catch { } }
  }
  return cacheTop[k] = { t: Date.now(), faixas, total };
}
let contVez = 0;
async function renderContador() {
  const vez = ++contVez;
  const lista = $('#topLista'), vz = $('#topVazio');
  const ps = estado.perfis.filter(p => p.lastfm);
  const eu = meuPerfil();
  if (modoCont === 'eu' && !eu?.lastfm) { $('#tot').innerHTML = ''; lista.innerHTML = ''; vz.hidden = false; vz.innerHTML = 'Entre com seu ListenBrainz para ver suas reproduções. <button type="button" data-entrar style="margin-left:6px;min-height:34px;padding:2px 10px">Entrar no Ninho</button>' }
  const dados = {};
  await Promise.all(ps.map(async p => { try { dados[p._id] = await topDe(p.lastfm, periodo) } catch { } }));
  if (vez !== contVez) return;
  let itens = [], total = 0;
  if (modoCont === 'eu') { const d = dados[me]; if (d) { total = d.total; itens = d.faixas.map(f => ({ ...f, quem: 1 })) } }
  else {
    const m = {};
    for (const d of Object.values(dados)) { total += d.total; for (const f of d.faixas) { const k = normal(f.nome) + '|' + normal(f.artista); const it = m[k] || (m[k] = { ...f, n: 0, quem: 0 }); it.n += f.n; it.quem++; if (!it.capa) it.capa = f.capa } }
    itens = Object.values(m);
  }
  itens.sort((x, y) => y.n - x.n); itens = itens.slice(0, 15);
  if (modoCont === 'turma' || eu?.lastfm) {
    $('#tot').innerHTML = `${num(total)}<small>${modoCont === 'eu' ? 'reproduções suas' : 'reproduções da turma'} · ${{ '7day': 'últimos 7 dias', '1month': 'últimos 30 dias', '12month': 'último ano', overall: 'desde sempre' }[periodo]}</small>`;
    vz.hidden = itens.length > 0; vz.textContent = periodo === '12month' || periodo === 'overall' ? 'O ListenBrainz ainda está calculando essas estatísticas. Tente mais tarde.' : 'Nada registrado nesse período.';
    lista.innerHTML = itens.map((x, i) => `<li class="com-capa"><span class="pos">${i + 1}</span>${x.capa ? `<img class="capinha" src="${esc(x.capa)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="capinha"></span>'}<div><div class="t">${esc(x.nome)}</div><div class="s">${esc(x.artista)}</div></div><div class="n">${num(x.n)}×${modoCont === 'turma' && x.quem > 1 ? `<small> · ${x.quem} pessoas</small>` : ''}</div></li>`).join('');
  }
  const os = ps.map(p => ({ uid: p._id, total: dados[p._id]?.total || 0 })).sort((a, b) => b.total - a.total);
  $('#ouvintes').innerHTML = os.length ? os.map(o => { const nm = nome(o.uid); return `<li><span class="av">${inicial(nm)}</span><span class="nm">${esc(nm)}</span><span class="n">${num(o.total)}</span></li>` }).join('') : '<li class="mute" style="display:block">Ainda ninguém.</li>';
}

/* ================= GESTÃO TRANSPARENTE ================= */
async function topArtistas(user) {
  const l = await escutas(user, 7), m = {}, capas = {};
  for (const e of l) {
    const k = normal(e.artista); if (!k) continue;
    const it = m[k] || (m[k] = { nome: e.artista, n: 0, capa: '', albuns: {} }); it.n++;
    if (e.capa) { it.albuns[e.capa] = (it.albuns[e.capa] || 0) + 1 }
  }
  const bandas = Object.values(m).sort((a, b) => b.n - a.n).slice(0, 8).map(b => ({ nome: b.nome, n: b.n, url: 'https://listenbrainz.org/artist/?q=' + encodeURIComponent(b.nome), capa: Object.entries(b.albuns).sort((x, y) => y[1] - x[1])[0]?.[0] || '' }));
  return { bandas, total: l.length };
}
let gestVez = 0;
async function renderGestao() {
  const vez = ++gestVez, el = $('#gestaoLista');
  const ps = estado.perfis.filter(p => p.lastfm);
  if (!ps.length) { el.innerHTML = '<p class="mute">Quando a turma entrar com o ListenBrainz, as bandas de cada um aparecem aqui.</p>'; return }
  const dados = await Promise.all(ps.map(async p => { try { return { p, d: await topArtistas(p.lastfm) } } catch { return { p, d: null } } }));
  if (vez !== gestVez) return;
  dados.sort((x, y) => (y.d?.total || 0) - (x.d?.total || 0));
  el.innerHTML = dados.map(({ p, d }) => {
    const nm = p._id === me ? (p.nome || 'Você') + ' (você)' : (p.nome || 'Alguém');
    const grade = !d ? '<p class="nada">Não consegui ler o ListenBrainz dessa pessoa agora.</p>' : !d.bandas.length ? '<p class="nada">Nada ouvido nos últimos 7 dias.</p>' :
      `<div class="grade">${d.bandas.map((b, i) => `<a class="banda" href="${esc('https://listenbrainz.org/user/' + encodeURIComponent(p.lastfm) + '/stats/')}" target="_blank" rel="noopener"><div class="img" style="${b.capa ? '' : capaStyle({ album: b.nome })}"><span class="pos">${i + 1}</span>${b.capa ? `<img src="${esc(b.capa)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ini">${inicial(b.nome)}</span>`}</div><div class="txt"><div class="nm">${esc(b.nome)}</div><div class="pl"><b>${num(b.n)}</b> ${b.n == 1 ? 'play' : 'plays'}</div></div></a>`).join('')}</div>`;
    return `<div class="pessoa"><div class="cab"><span class="av">${inicial(p.nome)}</span><h3>${esc(nm)}</h3><span class="tt"><b>${num(d?.total || 0)}</b>plays em 7 dias</span></div>${grade}</div>`;
  }).join('');
}

/* ================= CONVERSA ================= */
let chatFeito = false;
function renderChat() {
  const el = $('#chat');
  const ult = estado.mensagens.slice().sort((a, b) => a.t - b.t).slice(-150);
  const embaixo = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  el.innerHTML = ult.length ? ult.map(m => {
    const nm = nome(m.uid), hr = new Date(m.t);
    return `<div class="fala${m.uid === me ? ' minha' : ''}"><span class="av">${inicial(nm)}</span><div><div class="cab"><b>${esc(nm)}</b><time>${hr.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hr.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>${m.uid === me ? `<button type="button" class="apagar" data-apagar="${esc(m._id)}">apagar</button>` : ''}</div><p>${esc(m.texto)}</p>${m.ouvindo ? `<span class="tag">ouvindo ${esc(m.ouvindo)}</span>` : ''}</div></div>`;
  }).join('') : '<p class="mute">Ninguém falou nada ainda. Começa você.</p>';
  if (embaixo || !chatFeito) { el.scrollTop = el.scrollHeight; chatFeito = true }
}
$('#fChat').addEventListener('submit', async e => {
  e.preventDefault(); const inp = $('#msg'), t = inp.value.trim(); if (!t) return;
  if (!exigirEntrada()) return;
  const a = agoraDe[me];
  inp.value = '';
  try { await store.add('mensagens', { uid: me, texto: t.slice(0, 400), t: Date.now(), ouvindo: a?.agora ? `${a.faixa} — ${a.artista}` : '' }) } catch { inp.value = t; aviso('Não consegui enviar a mensagem.') }
});

/* ================= EVENTOS ================= */
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'bNovo' || t.hasAttribute('data-novo')) { if (exigirEntrada()) abrirForm() }
  else if (t.id === 'bLfm' || t.hasAttribute('data-lfm')) pegarDoLfm();
  else if (t.id === 'bEu' || t.hasAttribute('data-entrar')) abrirEntrar();
  else if (t.dataset.n != null && t.closest('#rapidos')) salvarNota(+t.dataset.n);
  else if (t.id === 'bFechar') fechar();
  else if (t.dataset.apagar) store.del('mensagens/' + t.dataset.apagar).catch(() => { });
  else if (t.dataset.o) { ordem = t.dataset.o; t.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === t)); renderHist() }
  else if (t.dataset.c) { modoCont = t.dataset.c; t.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === t)); renderContador() }
  else if (t.dataset.p) { periodo = t.dataset.p; t.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === t)); renderContador() }
});
const sl = $('#slider');
sl.addEventListener('input', () => { const v = +sl.value; $('#minha').textContent = fmt(v); $('#ver').textContent = veredito(v); sl.style.opacity = 1 });
sl.addEventListener('change', () => salvarNota(+sl.value));

function renderTudo() { renderPalco(); renderVoto(); renderRoda(); renderHist(); sincVinil() }
function renderEu() {
  const p = meuPerfil(), b = $('#bEu');
  b.hidden = false; b.textContent = p?.nome ? p.nome : 'Entrar no Ninho';
  b.className = p?.nome ? '' : 'inv';
}

/* ================= DENTRO DO BLOG (iframe) ================= */
if (window.self !== window.top) {
  document.documentElement.classList.add('embutido');
  const manda = () => { try { window.parent.postMessage({ ninho: 'altura', h: Math.ceil(document.documentElement.scrollHeight) }, '*') } catch { } };
  new ResizeObserver(manda).observe(document.body); addEventListener('load', manda);
}

/* ================= INÍCIO ================= */
(async () => {
  try { await conectar() } catch (e) { aviso('Não consegui conectar ao banco de dados. Confira o config.js e se o login anônimo está ligado no Firebase.'); return }
  if (DEMO) aviso('Modo demonstração: os dados são de exemplo. Preencha a apiKey do Firebase no config.js para valer de verdade.');
  let perfisOk = false;
  store.ouvir('perfis', l => {
    estado.perfis = l; renderEu(); renderTudo(); renderChat();
    if (!perfisOk) { perfisOk = true; if (!meuPerfil()?.lastfm) abrirEntrar(); atualizarEu(); atualizarOuvindo(); setTimeout(() => { renderContador(); renderGestao() }, 1500) }
    else { renderOuvindo(); const n = l.filter(p => p.lastfm).length; if (n !== renderGestao.n) renderGestao() }
    renderGestao.n = l.filter(p => p.lastfm).length;
  });
  store.ouvir('rodas', l => { estado.rodas = l; renderTudo() });
  store.ouvir('notas', l => { estado.notas = l; if (!salvando) renderVoto(); renderRoda(); renderHist() });
  store.ouvir('mensagens', l => { estado.mensagens = l; renderChat() });
  setInterval(atualizarOuvindo, 30000);
  setInterval(atualizarEu, 10000);
  setInterval(() => { renderContador(); renderGestao() }, 10 * 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { atualizarEu(); atualizarOuvindo() } });
})();

/* ================= MODO DEMONSTRAÇÃO ================= */
function demoStore() {
  const agora = Date.now();
  const db = {
    perfis: { eu: { nome: 'Gui', lastfm: 'gui_demo', em: agora }, p2: { nome: 'Pedro', lastfm: 'pedro_demo', em: agora }, p3: { nome: 'Luiz', lastfm: 'luiz_demo', em: agora } },
    rodas: {
      r1: { id: 'r1', album: "Don't Need a Reason", artista: 'Downpresser', fonte: 'spotify', status: 'aberta', em: agora, por: 'p2' },
      r0: { id: 'r0', album: 'Da Lama ao Caos', artista: 'Chico Science & Nação Zumbi', fonte: 'spotify', ano: '1994', status: 'fechada', em: agora - 9e6, fechadaEm: agora - 8e6, por: 'eu' },
      rz: { id: 'rz', album: 'Reign in Blood', artista: 'Slayer', fonte: 'youtube', ano: '1986', status: 'fechada', em: agora - 7e6, fechadaEm: agora - 6e6, por: 'p3' }
    },
    notas: {
      a: { roda: 'r1', uid: 'p2', nota: 8.5 }, b: { roda: 'r1', uid: 'p3', nota: 7 },
      c: { roda: 'r0', uid: 'eu', nota: 10 }, d: { roda: 'r0', uid: 'p2', nota: 9 }, e: { roda: 'rz', uid: 'p3', nota: 9.5 }, f: { roda: 'rz', uid: 'eu', nota: 8 }
    },
    mensagens: { m1: { uid: 'p2', texto: 'Esse do Downpresser é pedrada demais', t: agora - 600000, ouvindo: 'Twist of Fate — Downpresser' }, m2: { uid: 'p3', texto: 'Bota o Reign in Blood de novo depois', t: agora - 300000, ouvindo: '' } }
  };
  const L = {};
  const lista = c => Object.entries(db[c] || {}).map(([id, o]) => ({ ...o, _id: id }));
  const avisar = c => (L[c] || []).forEach(f => f(lista(c)));
  let n = 0;
  return {
    ouvir(c, cb) { (L[c] = L[c] || []).push(cb); setTimeout(() => cb(lista(c)), 0) },
    async set(p, o) { const [c, id] = p.split('/'); (db[c] = db[c] || {})[id] = o; avisar(c) },
    async update(p, o) { const [c, id] = p.split('/'); Object.assign(db[c][id], o); avisar(c) },
    async add(c, o) { (db[c] = db[c] || {})['x' + (n++)] = o; avisar(c) },
    async del(p) { const [c, id] = p.split('/'); delete db[c][id]; avisar(c) }
  };
}
function demoLb(caminho) {
  const agora = Math.floor(Date.now() / 1000);
  const user = decodeURIComponent((caminho.match(/user\/([^/]+)\//) || [])[1] || '');
  const ouvem = {
    gui_demo: [['Twist of Fate', 'Downpresser', "Don't Need a Reason", 14], ['Hold Your Own', 'Downpresser', "Don't Need a Reason", 9], ['A Praieira', 'Chico Science & Nação Zumbi', 'Da Lama ao Caos', 9], ['Crucificados pelo Sistema', 'Ratos de Porão', 'Crucificados pelo Sistema', 7], ['Raining Blood', 'Slayer', 'Reign in Blood', 6], ['Padrão Fifa', 'Black Pantera', 'Ascensão', 5], ['Overcome', 'Terror', 'Keepers of the Faith', 4], ['Clube da Esquina Nº 2', 'Milton Nascimento', 'Clube da Esquina', 3], ['Mystery', 'Turnstile', 'Glow On', 2]],
    pedro_demo: [['Raining Blood', 'Slayer', 'Reign in Blood', 21], ['Angel of Death', 'Slayer', 'Reign in Blood', 12], ['Roots Bloody Roots', 'Sepultura', 'Roots', 15], ['Twist of Fate', 'Downpresser', "Don't Need a Reason", 6], ['Aids, Pop, Repressão', 'Ratos de Porão', 'Brasil', 5], ['Scum', 'Napalm Death', 'Scum', 4], ['Kings of Killing', 'Krisiun', 'AssassiNation', 3], ['Padrão Fifa', 'Black Pantera', 'Ascensão', 2]],
    luiz_demo: [['A Praieira', 'Chico Science & Nação Zumbi', 'Da Lama ao Caos', 11], ['Maracatu de Tiro Certeiro', 'Chico Science & Nação Zumbi', 'Da Lama ao Caos', 8], ['Meu Maracatu Pesa uma Tonelada', 'Nação Zumbi', 'Rádio S.Amb.A', 6], ['Meu Esquema', 'Mundo Livre S/A', 'Samba Esquema Noise', 5], ['Bob', 'Otto', 'Samba pra Burro', 3], ['Toda Vez Que Eu Dou um Passo', 'Siba', 'Avante', 2]]
  };
  const lista = (ouvem[user] || []).flatMap(([t, a, al, n], i) => Array.from({ length: n }, (_, k) => ({ listened_at: agora - (i * 3 + k) * 3600, track_metadata: { track_name: t, artist_name: a, release_name: al, mbid_mapping: {} } }))).sort((x, y) => y.listened_at - x.listened_at);
  return new Promise(ok => setTimeout(() => {
    if (/playing-now/.test(caminho)) ok({ payload: { listens: user === 'luiz_demo' ? [] : lista.slice(0, 1), playing_now: true } });
    else if (/listen-count/.test(caminho)) ok({ payload: { count: { gui_demo: 4210, pedro_demo: 9874, luiz_demo: 1530 }[user] || 100 } });
    else if (/listens/.test(caminho)) { const max = +(caminho.match(/max_ts=(\d+)/) || [])[1] || agora + 60; ok({ payload: { listens: lista.filter(l => l.listened_at < max).map((l, i) => user === 'luiz_demo' && i === 0 ? { ...l, listened_at: agora - 1500 } : l) } }) }
    else if (/stats\/user\/[^/]+\/recordings/.test(caminho)) { const m = {}; lista.forEach(l => { const k = l.track_metadata.track_name; (m[k] = m[k] || { track_name: k, artist_name: l.track_metadata.artist_name, listen_count: 0 }).listen_count += 20 }); ok({ payload: { recordings: Object.values(m).sort((a, b) => b.listen_count - a.listen_count) } }) }
    else ok(null);
  }, 100));
}
