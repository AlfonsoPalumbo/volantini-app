// Volantini - app (PWA). Nessuna libreria: dati da data/offerte.json e data/volantini.json
'use strict';

// Codice demo: si confronta solo l'hash SHA-256 di "volantini:<CODICE>".
// Per cambiarlo vedi README. NB: è una protezione leggera, adatta solo a una demo.
const HASH_CODICE = 'd97a43b95e6661e2ec89f6fc50368df1f265f85e01492480621b62212036c36b';
const PAGINA = 60;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const stato = { dati: null, volantini: [], catena: 'tutte', periodo: 'corso', cerca: '', mostrati: PAGINA, vista: 'offerte', soloAlimentari: localStorage.getItem('soloAlimentari') !== '0' };

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const euro = (n) => (n == null ? '' : n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }));
const gm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const oggi = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });

// ---------- accesso ----------
async function sha256(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function controllaAccesso() {
  if (localStorage.getItem('accesso') === HASH_CODICE) return true;
  $('#accesso').hidden = false;
  return new Promise((ok) => {
    $('#form-accesso').addEventListener('submit', async (e) => {
      e.preventDefault();
      const h = await sha256('volantini:' + $('#codice').value.trim().toUpperCase());
      if (h === HASH_CODICE) { localStorage.setItem('accesso', h); $('#accesso').hidden = true; ok(true); }
      else $('#errore-accesso').hidden = false;
    });
  });
}

// ---------- preferenze "Per te" ----------
const prefs = {
  lista() { try { return JSON.parse(localStorage.getItem('preferenze') || '[]'); } catch { return []; } },
  salva(l) { localStorage.setItem('preferenze', JSON.stringify([...new Set(l)])); },
  aggiungi(t) { t = t.trim(); if (t) this.salva([...this.lista(), t]); },
  togli(t) { this.salva(this.lista().filter((x) => x !== t)); },
  ha(t) { return this.lista().some((x) => norm(x) === norm(t)); },
};
// termine da salvare con la stella: la marca se c'è, altrimenti le prime parole del nome
const termineDi = (o) => o.b || norm(o.n).split(' ').filter((w) => w.length > 2).slice(0, 2).join(' ');
const corrisponde = (o, t) => {
  const testo = ' ' + norm(`${o.b || ''} ${o.n}`) + ' ';
  return norm(t).split(' ').every((w) => testo.includes(' ' + w) || testo.includes(w + ' '));
};

// ---------- rendering offerte ----------
function cardOfferta(o) {
  const li = $('#tpl-offerta').content.firstElementChild.cloneNode(true);
  const cat = stato.dati.catene[o.c];
  if (o.u) $('.link', li).href = o.u; else $('.link', li).removeAttribute('href');
  const img = $('img', li);
  if (o.img) img.src = o.img; else img.remove();
  img.onerror = () => img.remove();
  $('.catena', li).textContent = cat?.nome || o.c;
  $('.catena', li).classList.add(o.c);
  const v = $('.validita', li);
  if (o.dal && o.dal > oggi()) { v.textContent = `dal ${gm(o.dal)}`; v.classList.add('futuro'); }
  else if (o.al) v.textContent = `fino al ${gm(o.al)}`;
  $('.nome', li).textContent = o.n;
  $('.dettagli', li).textContent = [o.b, o.f].filter(Boolean).join(' · ');
  $('.prezzo', li).textContent = euro(o.p);
  $('.pieno', li).textContent = o.pp ? euro(o.pp) : '';
  const etichette = [o.m, o.x ? 'dal volantino' : null].filter(Boolean).join(' · ');
  if (etichette) $('.mecc', li).textContent = etichette; else $('.mecc', li).remove();
  if (o.x) li.title = 'Prodotto letto automaticamente dalle pagine del volantino: verifica il prezzo sul volantino.';
  $('.sconto', li).textContent = o.s ? `-${o.s}%` : '';
  const st = $('.stella', li);
  const t = termineDi(o);
  const aggiorna = () => { const on = prefs.ha(t); st.textContent = on ? '★' : '☆'; st.classList.toggle('attiva', on); st.title = on ? `Togli "${t}" dai tuoi prodotti` : `Aggiungi "${t}" ai tuoi prodotti`; };
  aggiorna();
  st.addEventListener('click', () => { prefs.ha(t) ? prefs.togli(prefs.lista().find((x) => norm(x) === norm(t))) : prefs.aggiungi(t); aggiorna(); if (stato.vista === 'perte') disegnaPerTe(); });
  return li;
}

function inPeriodo(o, periodo) {
  const d = oggi();
  const futuro = o.dal && o.dal > d;
  return periodo === 'arrivo' ? futuro : !futuro;
}

function filtrate() {
  const q = norm(stato.cerca);
  return stato.dati.offerte.filter((o) =>
    (stato.catena === 'tutte' || o.c === stato.catena) &&
    (!stato.soloAlimentari || o.a !== 0) &&
    inPeriodo(o, stato.periodo) &&
    (!q || norm(`${o.b || ''} ${o.n}`).includes(q)));
}

function disegnaOfferte() {
  const elenco = filtrate();
  const ul = $('#lista-offerte');
  ul.replaceChildren(...elenco.slice(0, stato.mostrati).map(cardOfferta));
  const conSconto = elenco.filter((o) => o.s).length;
  $('#conteggio-offerte').textContent = elenco.length
    ? `${elenco.length} prodotti${conSconto ? `, ${conSconto} con sconto indicato` : ''} · ordinati per sconto`
    : (stato.periodo === 'arrivo' ? 'Nessuna offerta futura pubblicata per ora.' : 'Nessuna offerta trovata.');
  $('#altri-offerte').hidden = elenco.length <= stato.mostrati;
}

function disegnaPerTe() {
  const lista = prefs.lista();
  $('#chips-preferenze').replaceChildren(...lista.map((t) => {
    const b = document.createElement('button'); b.className = 'chip attivo'; b.type = 'button';
    b.innerHTML = `<span></span><span class="x">✕</span>`; b.firstChild.textContent = t;
    b.addEventListener('click', () => { prefs.togli(t); disegnaPerTe(); });
    return b;
  }));
  // suggerimenti: marche più frequenti in offerta
  const conteggio = new Map();
  for (const o of stato.dati.offerte) if (o.b && o.s) conteggio.set(o.b, (conteggio.get(o.b) || 0) + 1);
  const sugg = [...conteggio].sort((a, b) => b[1] - a[1]).map(([b]) => b).filter((b) => !prefs.ha(b)).slice(0, 10);
  const box = $('#suggerimenti'); box.replaceChildren();
  if (sugg.length) {
    box.append('Marche con più offerte: ');
    for (const s of sugg) { const b = document.createElement('button'); b.className = 'chip'; b.type = 'button'; b.textContent = '+ ' + s; b.onclick = () => { prefs.aggiungi(s); disegnaPerTe(); }; box.append(b); }
  }
  const trovate = lista.length ? stato.dati.offerte.filter((o) => lista.some((t) => corrisponde(o, t))) : [];
  $('#conteggio-perte').textContent = !lista.length ? 'Aggiungi qualche prodotto per vedere le offerte che ti interessano.'
    : trovate.length ? `${trovate.length} offerte sui tuoi prodotti (in corso e in arrivo)` : 'Nessuna offerta sui tuoi prodotti in questo momento.';
  $('#lista-perte').replaceChildren(...trovate.slice(0, 200).map(cardOfferta));
}

function disegnaCataloghi() {
  const d = oggi();
  const box = $('#cataloghi'); box.replaceChildren();
  for (const [id, cat] of Object.entries(stato.dati.catene)) {
    const vols = stato.volantini.filter((v) => v.c === id);
    const gruppi = {
      'In corso': vols.filter((v) => (!v.dal || v.dal <= d) && (!v.al || v.al >= d)),
      'In arrivo': vols.filter((v) => v.dal && v.dal > d),
      Passati: vols.filter((v) => v.al && v.al < d),
    };
    const sec = document.createElement('section'); sec.className = 'catalogo';
    sec.innerHTML = `<h2><span class="catena ${id}"></span></h2><p class="negozio"></p>`;
    $('.catena', sec).textContent = cat.nome;
    $('.negozio', sec).textContent = `Negozio: ${cat.negozio}`;
    for (const [nome, elenco] of Object.entries(gruppi)) {
      const cont = nome === 'Passati' ? document.createElement('details') : sec;
      if (nome === 'Passati') { const s = document.createElement('summary'); s.textContent = `Storico volantini (${elenco.length})`; cont.append(s); sec.append(cont); }
      else { const h = document.createElement('h3'); h.textContent = nome; sec.append(h); }
      if (!elenco.length) { const p = document.createElement('p'); p.className = 'vuoto'; p.textContent = nome === 'In arrivo' ? 'Nessun volantino futuro pubblicato per ora.' : 'Nessuno.'; cont.append(p); continue; }
      for (const v of elenco) {
        const r = document.createElement('div'); r.className = 'vol';
        r.innerHTML = '<div><div class="t"></div><div class="d"></div></div><a target="_blank" rel="noopener">Sfoglia ›</a>';
        $('.t', r).textContent = v.titolo;
        $('.d', r).textContent = [v.dal && v.al ? `dal ${gm(v.dal)} al ${gm(v.al)}` : '', v.prodotti ? `${v.prodotti} prodotti` : ''].filter(Boolean).join(' · ');
        $('a', r).href = v.url || cat.volantini;
        cont.append(r);
      }
    }
    const tutti = document.createElement('p'); tutti.className = 'nota';
    tutti.innerHTML = '<a target="_blank" rel="noopener">Tutti i volantini sul sito ›</a>'; $('a', tutti).href = cat.volantini;
    sec.append(tutti);
    box.append(sec);
  }
}

// ---------- navigazione ----------
const TITOLI = { offerte: 'Offerte', perte: 'Giulia per te', cataloghi: 'Cataloghi' };
function vai(vista) {
  stato.vista = vista;
  for (const v of ['offerte', 'perte', 'cataloghi']) $(`#vista-${v}`).hidden = v !== vista;
  $$('.scheda').forEach((b) => b.classList.toggle('attiva', b.dataset.vista === vista));
  $('#titolo').textContent = TITOLI[vista];
  if (vista === 'offerte') disegnaOfferte();
  if (vista === 'perte') disegnaPerTe();
  if (vista === 'cataloghi') disegnaCataloghi();
  window.scrollTo(0, 0);
}

function preparaFiltri() {
  const chips = $('#chips-catene');
  const voci = [['tutte', 'Tutte'], ...Object.entries(stato.dati.catene).map(([k, v]) => [k, v.nome])];
  chips.replaceChildren(...voci.map(([k, nome]) => {
    const b = document.createElement('button'); b.className = 'chip' + (k === stato.catena ? ' attivo' : ''); b.textContent = nome; b.type = 'button';
    b.onclick = () => { stato.catena = k; stato.mostrati = PAGINA; $$('.chip', chips).forEach((x) => x.classList.toggle('attivo', x === b)); disegnaOfferte(); };
    return b;
  }));
  $$('.seg').forEach((b) => b.addEventListener('click', () => {
    stato.periodo = b.dataset.periodo; stato.mostrati = PAGINA;
    $$('.seg').forEach((x) => x.classList.toggle('attivo', x === b)); disegnaOfferte();
  }));
  const alim = $('#solo-alimentari');
  alim.checked = stato.soloAlimentari;
  alim.addEventListener('change', () => { stato.soloAlimentari = alim.checked; localStorage.setItem('soloAlimentari', alim.checked ? '1' : '0'); stato.mostrati = PAGINA; disegnaOfferte(); });
  let t; $('#cerca').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { stato.cerca = e.target.value; stato.mostrati = PAGINA; disegnaOfferte(); }, 200); });
  $('#altri-offerte').addEventListener('click', () => { stato.mostrati += PAGINA; disegnaOfferte(); });
  $$('.scheda').forEach((b) => b.addEventListener('click', () => vai(b.dataset.vista)));
  $('#form-preferenza').addEventListener('submit', (e) => { e.preventDefault(); prefs.aggiungi($('#nuova-preferenza').value); $('#nuova-preferenza').value = ''; disegnaPerTe(); });
}

// ---------- installazione sulla schermata Home ----------
// Pulsante "Installa" sempre visibile (tranne quando l'app è già aperta come app installata):
// se il browser lo permette apre la richiesta di installazione, altrimenti mostra i passaggi.
let richiestaInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); richiestaInstall = e; });
window.addEventListener('appinstalled', () => { $('#installa-btn').hidden = true; });
function passiInstallazione() {
  const ua = navigator.userAgent;
  if (/; wv\)|FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\//.test(ua)) return [
    'Questo link è aperto dentro un\'altra app (es. WhatsApp): tocca ⋮ e scegli "Apri in Chrome".',
    'In Chrome tocca di nuovo "Installa".'];
  if (/SamsungBrowser/.test(ua)) return ['Tocca il menu ≡ in basso a destra.', 'Scegli "Aggiungi pagina a" → "Schermata Home".'];
  if (/iPhone|iPad/.test(ua)) return ['Tocca il pulsante Condividi (quadrato con la freccia).', 'Scegli "Aggiungi alla schermata Home".'];
  return ['Tocca il menu ⋮ in alto a destra di Chrome.', 'Scegli "Aggiungi a schermata Home" e poi "Installa".',
    'Se vedi "Apri app", l\'app è già installata: cercala tra le app del telefono.'];
}
function preparaInstalla() {
  const btn = $('#installa-btn');
  btn.hidden = matchMedia('(display-mode: standalone)').matches;
  btn.addEventListener('click', async () => {
    if (richiestaInstall) {
      richiestaInstall.prompt();
      const r = await richiestaInstall.userChoice; richiestaInstall = null;
      if (r.outcome === 'accepted') btn.hidden = true;
      return;
    }
    $('#installa-passi').replaceChildren(...passiInstallazione().map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('#installa-guida').showModal();
  });
}

async function avvia() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try { preparaInstalla(); } catch (e) { console.error(e); }
  await controllaAccesso();
  try {
    const [o, v] = await Promise.all([fetch('data/offerte.json').then((r) => r.json()), fetch('data/volantini.json').then((r) => r.json()).catch(() => ({ volantini: [] }))]);
    stato.dati = o; stato.volantini = v.volantini || [];
  } catch {
    $('#conteggio-offerte').textContent = 'Impossibile caricare le offerte. Controlla la connessione.';
    return;
  }
  $('#zona').textContent = stato.dati.zona;
  const agg = new Date(stato.dati.aggiornato);
  $('#aggiornato').textContent = `aggiornato\n${agg.toLocaleDateString('it-IT')} ${agg.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
  preparaFiltri();
  vai('offerte');
}
avvia();
