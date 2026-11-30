// Funzioni usate sia da menu.html (tavolo) sia da asporto.html. Il menu e i prezzi stanno in dati.js.
const { MENU } = DATI;
const MAX_PIZZE = CHIAVE_CARRELLO === 'alchimia_carrello_asporto' ? DATI.MAX_PIZZE_FASCIA : DATI.MAX_PIZZE;

// ================= FUNZIONI COMUNI =================
const TAG_LABEL = { firma: '★ Firma della casa', hot: '🌶 Piccante', free: 'Senza lattosio' };
const $ = id => document.getElementById(id);
const euro = n => n.toFixed(2).replace('.', ',');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nomeBreve = n => n.replace(/^\d+\s*-\s*/, '');
const PREZZI = new Map(); // nome pizza -> prezzo (unica fonte dei prezzi nel browser)

(function buildMenu() {
  const main = $('menu'), nav = $('catNav');
  MENU.forEach(sec => {
    nav.insertAdjacentHTML('beforeend', `<a href="#${sec.id}" data-sec="${sec.id}">${esc(sec.titolo)}</a>`);
    let html = `<section class="menu-section" id="${sec.id}" aria-labelledby="h-${sec.id}"><div class="section-head"><h2 id="h-${sec.id}">${esc(sec.titolo)}</h2><span class="count">${sec.pizze.length}</span></div>`;
    sec.pizze.forEach(([num, nome, desc, prezzo, tag]) => {
      const full = `${num} - ${nome}`;
      PREZZI.set(full, prezzo);
      html += `
        <article class="card" data-name="${esc(full)}" data-num="${num}" data-price="${prezzo}">
          <div class="pz-photo" role="button" tabindex="0" aria-label="Vedi ${esc(nome)} in grande"></div>
          <span class="qty-badge" aria-hidden="true"></span>
          <div class="card-info">
            <div class="card-title"><span class="num">${num}</span><h3>${esc(nome)}</h3>${tag ? `<span class="tag ${tag}">${TAG_LABEL[tag]}</span>` : ''}</div>
            <p>${esc(desc)}</p>
          </div>
          <div class="card-side">
            <div class="price"><small>€</small>${euro(prezzo)}</div>
            <button class="add" type="button" aria-label="Aggiungi ${esc(nome)}, ${euro(prezzo)} euro"><span class="plus" aria-hidden="true">+</span><span class="lbl">Aggiungi</span></button>
          </div>
        </article>`;
    });
    main.insertAdjacentHTML('beforeend', html + '</section>');
  });
})();

document.addEventListener('click', e => {
  const b = e.target.closest('.add, [data-aggiungi]');
  if (!b) return;
  aggiungiAlCarrello(b.dataset.aggiungi || b.closest('.card').dataset.name, b);
});

// ================= CONNESSIONE CON LA PIZZERIA =================
let socket = null;
function statoConnessione(testo, cls) {
  const n = $('connNote');
  if (n) { n.textContent = testo; n.className = 'conn-note' + (cls ? ' ' + cls : ''); }
}
try {
  if (typeof io === 'function') {
    socket = io({ transports: ['websocket', 'polling'] });
    statoConnessione('🟡 Collegamento alla pizzeria in corso…');
    socket.on('connect', () => statoConnessione('🟢 Collegato alla pizzeria', 'ok'));
    socket.on('disconnect', () => statoConnessione('🟡 Connessione persa, sto riprovando…'));
    socket.on('connect_error', () => statoConnessione('🟡 La pizzeria non risponde ancora, riprovo… (la prima volta può volerci fino a un minuto)'));
  }
} catch (e) { socket = null; }
if (!socket) statoConnessione('🔴 Impossibile collegarsi alla pizzeria. Ricarica la pagina.', 'err');

// ================= CARRELLO (salvato nel browser) =================
let carrelloCorrente = [];
const voce = nome => ({ name: nome, price: PREZZI.get(nome) });
const DURATA_CARRELLO = 3 * 3600000; // dopo 3 ore il carrello dimenticato si svuota
function salvaCarrello() {
  try {
    if (!carrelloCorrente.length) localStorage.removeItem(CHIAVE_CARRELLO);
    else localStorage.setItem(CHIAVE_CARRELLO, JSON.stringify({ t: Date.now(), pizze: carrelloCorrente.map(i => i.name) }));
  } catch (e) {}
}
function caricaCarrello() {
  try {
    const s = JSON.parse(localStorage.getItem(CHIAVE_CARRELLO));
    if (s && Array.isArray(s.pizze) && Date.now() - s.t < DURATA_CARRELLO) s.pizze.slice(0, MAX_PIZZE).forEach(n => { if (PREZZI.has(n)) carrelloCorrente.push(voce(n)); });
  } catch (e) {}
}
function aggiungiAlCarrello(nome, fromEl) {
  if (!PREZZI.has(nome)) return;
  if (carrelloCorrente.length >= MAX_PIZZE) { toast(`Per ordini di più di ${MAX_PIZZE} pizze chiamaci direttamente.`, 'err'); return; }
  carrelloCorrente.push(voce(nome));
  aggiornaVistaCarrello();
  feedbackAggiunta(fromEl);
}
function rimuoviUno(nome) {
  for (let i = carrelloCorrente.length - 1; i >= 0; i--) {
    if (carrelloCorrente[i].name === nome) { carrelloCorrente.splice(i, 1); break; }
  }
  aggiornaVistaCarrello();
}
function raggruppa(items) {
  const m = new Map();
  items.forEach(it => { const g = m.get(it.name) || { name: it.name, price: it.price, qty: 0 }; g.qty++; m.set(it.name, g); });
  return [...m.values()];
}
const totaleCarrello = () => Math.round(carrelloCorrente.reduce((s, i) => s + i.price * 100, 0)) / 100;

function aggiornaVistaCarrello() {
  const summary = $('cartSummary'), gruppi = raggruppa(carrelloCorrente), totale = totaleCarrello();
  if (!gruppi.length) {
    summary.innerHTML = '<div class="cart-empty">Nessuna pizza selezionata.<br>Tocca <b>+</b> su una pizza per aggiungerla.</div>';
  } else {
    summary.innerHTML = '<ul class="cart-list">' + gruppi.map(g => {
      const n = esc(g.name), breve = esc(nomeBreve(g.name));
      return `<li class="cart-row">
        <div class="name">${breve}<small>€ ${euro(g.price)} cad.</small></div>
        <div class="stepper"><button type="button" data-act="minus" data-name="${n}" aria-label="Togli una ${breve}">−</button><span>${g.qty}</span><button type="button" data-act="plus" data-name="${n}" aria-label="Aggiungi una ${breve}">+</button></div>
        <div class="line-tot">€ ${euro(g.price * g.qty)}</div>
      </li>`;
    }).join('') + `</ul><div class="cart-total"><span>Totale</span><strong>€ ${euro(totale)}</strong></div>`;
  }
  const perNome = new Map(gruppi.map(g => [g.name, g]));
  document.querySelectorAll('.card').forEach(c => {
    const g = perNome.get(c.dataset.name);
    c.classList.toggle('in-cart', !!g);
    c.querySelector('.qty-badge').textContent = g ? '×' + g.qty : '';
  });
  const n = carrelloCorrente.length;
  $('cbCount').textContent = n;
  $('cbText').innerHTML = `${n === 1 ? '1 pizza' : n + ' pizze'} · <b>€ ${euro(totale)}</b>`;
  $('cart-bar').dataset.has = n > 0 ? '1' : '';
  aggiornaBarra();
  salvaCarrello();
  if (typeof carrelloCambiato === 'function') carrelloCambiato();
}

$('cartSummary').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const { act, name } = b.dataset;
  if (act === 'minus') rimuoviUno(name); else aggiungiAlCarrello(name);
  // dopo il ridisegno rimette il focus sullo stesso pulsante (utile da tastiera)
  const stesso = [...$('cartSummary').querySelectorAll('button[data-act]')].find(x => x.dataset.act === act && x.dataset.name === name);
  if (stesso) stesso.focus();
});

let cartVisibile = false;
function aggiornaBarra() {
  const bar = $('cart-bar'), mostra = bar.dataset.has === '1' && !cartVisibile;
  bar.classList.toggle('show', mostra);
  bar.inert = !mostra;
}
if ('IntersectionObserver' in window) {
  new IntersectionObserver(es => { cartVisibile = es[0].isIntersecting; aggiornaBarra(); }, { threshold: .15 }).observe($('cartBox'));
}
$('cbGo').addEventListener('click', () => $('cartBox').scrollIntoView({ behavior: 'smooth', block: 'start' }));

function feedbackAggiunta(el) {
  const box = $('cartBox');
  box.classList.add('fx-bump'); setTimeout(() => box.classList.remove('fx-bump'), 280);
  const c = $('cbCount');
  c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
  if (el && el.getBoundingClientRect) {
    const r = el.getBoundingClientRect(), s = document.createElement('div');
    s.className = 'fx-plus'; s.textContent = '+1 🍕'; s.setAttribute('aria-hidden', 'true');
    s.style.left = (r.left + r.width / 2) + 'px'; s.style.top = (r.top - 6) + 'px';
    document.body.appendChild(s); setTimeout(() => s.remove(), 900);
  }
  if (navigator.vibrate) navigator.vibrate(15);
}

let toastT;
function toast(msg, tipo) {
  const t = $('toast');
  const chiama = /chiamaci/i.test(msg); // se invita a chiamare, mostra il numero da toccare
  t.textContent = msg; t.className = 'show ' + (tipo || '');
  if (chiama) t.insertAdjacentHTML('beforeend', ' ' + LINK_TELEFONO);
  clearTimeout(toastT); toastT = setTimeout(() => t.className = '', chiama ? 10000 : tipo === 'err' ? 5000 : 3200);
}

// ================= CONTATTI (si cambiano in dati.js) =================
const LINK_TELEFONO = `<a class="tel" href="tel:${DATI.TELEFONO.replace(/[^\d+]/g, '')}">${esc(DATI.TELEFONO)}</a>`;
$('contatti').innerHTML = `<p>📞 ${LINK_TELEFONO}</p><p>📍 <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Pizzeria Alchimia, ' + DATI.INDIRIZZO)}" target="_blank" rel="noopener">${esc(DATI.INDIRIZZO)}</a></p>`;
$('confTel').innerHTML = LINK_TELEFONO;

// ================= INVIO ORDINE =================
let invioInCorso = false, ordiniChiusi = false, testoChiuso = 'ORDINI CHIUSI';

// Chiave che riconosce lo stesso ordine se viene rimandato (doppio tocco, rete lenta, pagina ricaricata).
const CHIAVE_INVIO = CHIAVE_CARRELLO + '_invio';
let chiaveInMemoria = null;
function chiaveInvio() {
  try { chiaveInMemoria = JSON.parse(sessionStorage.getItem(CHIAVE_INVIO)) || chiaveInMemoria; } catch (e) {}
  if (!chiaveInMemoria || Date.now() - chiaveInMemoria.t > 600000) {
    chiaveInMemoria = { k: Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''), t: Date.now() };
    try { sessionStorage.setItem(CHIAVE_INVIO, JSON.stringify(chiaveInMemoria)); } catch (e) {}
  }
  return chiaveInMemoria.k;
}
function dimenticaChiave() {
  chiaveInMemoria = null;
  try { sessionStorage.removeItem(CHIAVE_INVIO); } catch (e) {}
}
const righeCarrello = () => raggruppa(carrelloCorrente).map(g => ({ id: g.name.slice(0, 2), qta: g.qty }));

function aggiornaPulsanteInvio() {
  const b = $('btnInviaOrdine');
  b.disabled = invioInCorso || ordiniChiusi;
  b.textContent = invioInCorso ? 'Invio in corso…' : ordiniChiusi ? testoChiuso : 'INVIA ORDINE IN CUCINA';
}

function carrelloPronto() {
  if (invioInCorso) return false;
  if (!carrelloCorrente.length) {
    toast('Il carrello è vuoto: aggiungi almeno una pizza.', 'err');
    $('classiche').scrollIntoView({ behavior: 'smooth' });
    return false;
  }
  return true;
}

function collegato(aiuto) {
  if (socket && socket.connected) return true;
  toast('Non riusciamo a collegarci alla pizzeria. Aspetta qualche secondo e riprova' + (aiuto ? ', ' + aiuto : '.'), 'err');
  return false;
}

// La conferma appare SOLO quando il server risponde di aver salvato l'ordine.
function inviaOrdine(dati, quandoArrivato) {
  invioInCorso = true; aggiornaPulsanteInvio();
  socket.timeout(10000).emit('invia_ordine', { ...dati, chiave: chiaveInvio() }, (err, r) => {
    invioInCorso = false; aggiornaPulsanteInvio();
    if (err) return toast('Non abbiamo ricevuto conferma. Premi di nuovo "Invia": l\'ordine non verrà duplicato.', 'err');
    if (!r || !r.ok) {
      if (typeof ordineRifiutato === 'function') ordineRifiutato();
      return toast((r && r.errore) || 'Ordine non accettato: riprova.', 'err');
    }
    dimenticaChiave();
    carrelloCorrente = [];
    aggiornaVistaCarrello();
    quandoArrivato(r.ordine, r.giaRicevuto
      ? '<p>ℹ️ <b>Questo ordine era già arrivato</b>: vedi quello che ha la cucina. Se dopo hai cambiato qualcosa, dillo alla pizzeria.</p>' : '');
  });
}

// ================= SCHERMATA DI CONFERMA =================
function mostraConferma(o, infoHtml) {
  $('confNum').textContent = o.numero;
  $('confList').innerHTML = o.righe.map(r =>
    `<li class="cart-row"><div class="name">${r.qta}× ${esc(r.nome)}</div><div class="line-tot">€ ${euro(r.prezzo * r.qta)}</div></li>`).join('');
  $('confTot').textContent = '€ ' + euro(o.totale);
  $('confInfo').innerHTML = infoHtml;
  $('conferma').hidden = false;
  $('confClose').focus();
}
function chiudiConferma() {
  $('conferma').hidden = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$('confClose').addEventListener('click', chiudiConferma);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('conferma').hidden) chiudiConferma(); });

// ================= MENU CATEGORIE (evidenzia la sezione visibile) =================
(function () {
  const links = document.querySelectorAll('#catNav a');
  if (!('IntersectionObserver' in window)) return;
  const io2 = new IntersectionObserver(es => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(l => l.classList.toggle('active', l.dataset.sec === e.target.id));
      const a = document.querySelector(`#catNav a[data-sec="${e.target.id}"]`);
      if (a) a.parentNode.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' });
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  document.querySelectorAll('.menu-section').forEach(s => io2.observe(s));
})();
