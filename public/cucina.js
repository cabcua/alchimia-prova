// Cucina e cassa. Gli ordini stanno sul server: quelli completati o eliminati NON tornano,
// nemmeno ricaricando la pagina o aprendola su un altro schermo.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const soldi = n => (Number(n) || 0).toFixed(2).replace('.', ',');
const CHIAVE_ACCESSO = 'alchimia_cucina_accesso';
const TITOLO = document.title;

let ordini = [], giaNotificati = null, numeriConto = [];

// ---------- accesso con password ----------
function leggiToken() { try { return localStorage.getItem(CHIAVE_ACCESSO) || ''; } catch (e) { return ''; } }
function salvaToken(t) { try { t ? localStorage.setItem(CHIAVE_ACCESSO, t) : localStorage.removeItem(CHIAVE_ACCESSO); } catch (e) {} }
let token = leggiToken();
const socket = io('/cucina', { transports: ['websocket', 'polling'], autoConnect: false });

function statoBadge(testo, stato) { const b = $('statusBadge'); b.textContent = testo; b.dataset.stato = stato; }
function mostraAccesso(errore) {
  statoBadge('🔒 Serve la password', 'wait');
  ordini = []; giaNotificati = null;
  $('accesso').hidden = false;
  $('dashboard').hidden = true;
  $('accErr').textContent = errore || '';
  $('qrBox').hidden = true; $('qrGriglia').innerHTML = '';
  $('accBtn').disabled = false;
  disegna();
  $('accPass').focus();
}
$('accesso').addEventListener('submit', e => {
  e.preventDefault();
  if (!$('accPass').value) return;
  $('accErr').textContent = '';
  $('accBtn').disabled = true;
  attivaAvvisi(); // il tocco sul pulsante permette al browser di far suonare la pagina
  socket.auth = { password: $('accPass').value };
  socket.disconnect().connect();
});
socket.on('accesso', d => {
  token = d.token;
  salvaToken(token);
  socket.auth = { token };
  $('accPass').value = '';
  $('accBtn').disabled = false;
  $('accesso').hidden = true;
  $('dashboard').hidden = false;
  disegnaQr(d.tavoli || []);
});
socket.on('connect', () => statoBadge('🟢 Connesso', 'ok'));
socket.on('disconnect', motivo => {
  if (motivo !== 'io client disconnect') statoBadge('🔴 Disconnesso – riprovo…', 'err');
});
socket.on('connect_error', err => {
  if (err.message === 'PASSWORD') {
    const provata = socket.auth && socket.auth.password;
    token = ''; salvaToken('');
    return mostraAccesso(provata ? 'Password sbagliata.' : 'Inserisci la password.');
  }
  if (err.message === 'CONFIGURAZIONE') return mostraAccesso('Sul server CUCINA_PASSWORD manca o è troppo facile: servono almeno 12 caratteri difficili da indovinare.');
  statoBadge('🔴 Server non raggiungibile – riprovo…', 'err');
  $('accBtn').disabled = false;
});

// ---------- ordini ----------
socket.on('ordini', lista => {
  ordini = Array.isArray(lista) ? lista : [];
  const nuovi = daVedere().filter(o => !giaNotificati || !giaNotificati.has(o.numero));
  giaNotificati = new Set(ordini.map(o => o.numero));
  disegna();
  if (nuovi.length) { suona(); notifica(nuovi); }
});
const inCucina = () => ordini.filter(o => !o.completato);
const daVedere = () => inCucina().filter(o => !o.visto);
const nomeOrdine = o => (o.servizio === 'Tavolo' ? `Tavolo ${o.tavolo}` : `${o.servizio === 'Domicilio' ? 'Domicilio' : 'Asporto'} – ${o.cliente.nome}`);

function invia(evento, numeri, dopo) {
  const fine = () => { if (dopo) dopo(); };
  if (!numeri.length) return fine();
  if (!socket.connected) { errore('Non sei collegato: riprova tra qualche secondo.'); return fine(); }
  socket.timeout(8000).emit(evento, numeri, (err, r) => {
    if (err || !r || !r.ok) errore('Operazione non salvata: riprova.');
    fine();
  });
}
let erroreT;
function errore(msg) {
  $('errore').textContent = '⚠️ ' + msg;
  $('errore').hidden = false;
  clearTimeout(erroreT); erroreT = setTimeout(() => { $('errore').hidden = true; }, 6000);
}

// ---------- notifiche: banner, suono ripetuto, titolo lampeggiante, notifica del browser ----------
let audio = null, wakeLock = null;
async function attivaAvvisi() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume();
  } catch (e) { audio = null; }
  aggiornaPulsanteSuono();
  schermoAcceso();
  try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch (e) {}
}
const suonoAttivo = () => !!audio && audio.state === 'running';
function aggiornaPulsanteSuono() {
  const on = suonoAttivo();
  $('btnSuono').textContent = on ? '🔔 Suono attivo' : '🔕 Suono spento: tocca per attivarlo';
  $('btnSuono').classList.toggle('spento', !on);
}
function suona() {
  if (!suonoAttivo()) return aggiornaPulsanteSuono();
  [[0, 784], [.22, 988], [.44, 1319]].forEach(([t, hz]) => {
    const o = audio.createOscillator(), g = audio.createGain(), q = audio.currentTime + t;
    o.type = 'triangle'; o.frequency.value = hz;
    o.connect(g); g.connect(audio.destination);
    g.gain.setValueAtTime(.6, q);
    g.gain.exponentialRampToValueAtTime(.001, q + .35);
    o.start(q); o.stop(q + .36);
  });
}
async function schermoAcceso() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
}
function notifica(nuovi) {
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  if (document.visibilityState === 'visible') return;
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification('🍕 Nuovo ordine in cucina', { body: nuovi.map(nomeOrdine).join('\n'), tag: 'alchimia-ordini', renotify: true });
      n.onclick = () => { window.focus(); n.close(); };
    }
  } catch (e) {} // su alcuni telefoni Android le notifiche di sistema non sono permesse alle pagine
}
setInterval(() => { if (daVedere().length) suona(); }, 7000); // ripete finché non premi "Visto"
let lampo = false;
setInterval(() => {
  const n = daVedere().length;
  lampo = !lampo;
  document.title = n && lampo ? `🔔 ${n} ${n === 1 ? 'NUOVO ORDINE' : 'NUOVI ORDINI'}` : TITOLO;
}, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (audio) audio.resume().then(aggiornaPulsanteSuono, () => {});
  if (wakeLock) schermoAcceso();
});
$('btnSuono').addEventListener('click', async () => { await attivaAvvisi(); suona(); });
// dopo un ricaricamento il browser blocca il suono: lo riattiviamo al primo tocco
document.addEventListener('pointerdown', () => { if (!suonoAttivo()) attivaAvvisi(); });

// ---------- ordini di altri giorni e ordini sospetti ----------
const dataIt = iso => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit' }).format(new Date(iso));
function vecchio(o) { // i tavoli seguono la serata (fino alle 5), asporto e domicilio il giorno
  const g = o.servizio === 'Tavolo' ? DATI.serata : DATI.giornoInItalia;
  return g(new Date(o.creatoIl)) !== g();
}
function sospetto(o) { // perché conviene controllare questo ordine ('' = niente)
  if (vecchio(o)) return '';
  if (o.servizio === 'Tavolo') {
    const n = contoDi(o.tavolo).filter(x => !vecchio(x)).reduce((s, x) => s + x.righe.reduce((m, r) => m + r.qta, 0), 0);
    return n >= DATI.PIZZE_TAVOLO_SOSPETTE ? `${n} pizze al Tavolo ${o.tavolo}: controlla di persona prima di infornare` : '';
  }
  const altri = ordini.filter(x => x.servizio !== 'Tavolo' && !vecchio(x)), t = DATI.telefonoBase(o.cliente.telefono);
  const rete = o.origine ? altri.filter(x => x.origine === o.origine).length : 0, tel = altri.filter(x => DATI.telefonoBase(x.cliente.telefono) === t).length;
  if (rete < 3 && tel < 3) return '';
  return `${Math.max(rete, tel)} ordini ${tel >= rete ? 'con lo stesso numero' : 'dallo stesso collegamento'}: richiama prima di infornare`;
}
// a mezzanotte e a fine serata la schermata si aggiorna anche senza nuovi ordini
let giornoVisto = DATI.giornoInItalia() + DATI.serata();
setInterval(() => { const g = DATI.giornoInItalia() + DATI.serata(); if (g !== giornoVisto) { giornoVisto = g; disegna(); } }, 30000);

// ---------- schermata ----------
function cardOrdine(o) {
  const tavolo = o.servizio === 'Tavolo', c = o.cliente;
  const titolo = tavolo ? `Tavolo ${o.tavolo}${c.nome ? ' – ' + esc(c.nome) : ''}`
    : `${o.servizio === 'Domicilio' ? '🛵 DOMICILIO' : '📦 ASPORTO'} – ${esc(c.nome)}`;
  const cliente = tavolo ? '' : `<div class="order-client">
      <div>📞 <a href="tel:${esc(c.telefono)}">${esc(c.telefono)}</a></div>
      ${o.servizio === 'Domicilio' ? `<div>📍 ${esc(c.indirizzo)}, ${esc(DATI.ZONA_CONSEGNA)}</div>` : ''}
      <div>💶 <strong>€ ${soldi(o.totale)}</strong> · ${esc(o.pagamento)}</div>
    </div>`;
  return `<article class="order-card ${tavolo ? 'tavolo-card' : 'asporto-card'}${o.visto ? '' : ' nuovo'}">
    <div class="order-header"><span>${o.visto ? '' : '<span class="nuovo-tag">NUOVO</span> '}${titolo}</span><span class="order-time">${tavolo ? '' : '⏰ '}${esc(o.ora)}</span></div>
    ${vecchio(o) ? `<div class="avviso-ordine">📅 Ordine del ${dataIt(o.creatoIl)}, non di oggi</div>` : ''}
    ${sospetto(o) ? `<div class="avviso-ordine">⚠️ ${esc(sospetto(o))}</div>` : ''}
    <div class="order-id">${esc(o.numero)}</div>
    <ul class="order-items">${o.righe.map(r => `<li><strong>${r.qta}x</strong> ${esc(r.id)} - ${esc(r.nome)}</li>`).join('')}</ul>
    ${cliente}
    ${o.note ? `<div class="order-notes">📝 ${esc(o.note)}</div>` : ''}
    ${o.visto ? '' : `<button class="btn-evadi btn-visto" type="button" data-azione="visti" data-numero="${esc(o.numero)}">👀 Visto</button>`}
    <div class="due">
      <button class="btn-evadi btn-ok" type="button" data-azione="completa" data-numero="${esc(o.numero)}">✔️ Completato</button>
      <button class="btn-evadi btn-no" type="button" data-azione="annulla" data-numero="${esc(o.numero)}">🗑️ Elimina</button>
    </div>
  </article>`;
}
function disegna() {
  const lista = inCucina(), vuoto = '<p class="vuoto">Nessun ordine</p>';
  $('listaOrdiniTavoli').innerHTML = lista.filter(o => o.servizio === 'Tavolo').map(cardOrdine).join('') || vuoto;
  $('listaOrdiniAsporto').innerHTML = lista.filter(o => o.servizio !== 'Tavolo')
    .sort((a, b) => a.ora.localeCompare(b.ora)).map(cardOrdine).join('') || vuoto; // il più urgente in alto
  const nuovi = daVedere();
  $('banner').hidden = !nuovi.length;
  $('bannerTesto').textContent = nuovi.length ? `🔔 ${nuovi.length === 1 ? 'Nuovo ordine' : nuovi.length + ' nuovi ordini'}: ${nuovi.map(nomeOrdine).join(' · ')}` : '';
  calcolaConto();
}

// ---------- cassa ----------
const contoDi = t => ordini.filter(o => o.servizio === 'Tavolo' && o.tavolo === t);
const sommaConto = lista => lista.reduce((s, o) => s + Math.round(o.totale * 100), 0) / 100;
for (let i = 1; i <= DATI.NUM_TAVOLI; i++) $('cassaSelectTavolo').add(new Option('Tavolo ' + i, i));

// Nel conto entrano gli ordini spuntati. Quelli di altre serate partono NON spuntati.
// La spunta cambiata dalla cassa sta sul server e vale fino a fine serata.
let spunteInAttesa = 0;
const nelConto = o => (o.spunta && o.spunta.serata === DATI.serata() ? o.spunta.si : !vecchio(o));
const PAUSA_SOSPETTA = 90 * 60000; // due ordini così distanti: forse è cambiato il cliente

function calcolaConto() {
  [...$('cassaSelectTavolo').options].slice(1).forEach(op => {
    const tutti = contoDi(Number(op.value)), tot = sommaConto(tutti.filter(nelConto));
    op.textContent = 'Tavolo ' + op.value + (tot ? ` – € ${soldi(tot)}` : '') + (tutti.some(vecchio) ? ' ⚠️ vecchio conto' : tutti.some(o => !nelConto(o)) ? ' ⚠️ ordine escluso' : '');
  });
  const t = Number($('cassaSelectTavolo').value), box = $('contoSummary');
  const tutti = (t ? contoDi(t) : []).sort((a, b) => a.creatoIl.localeCompare(b.creatoIl)), lista = tutti.filter(nelConto);
  numeriConto = lista.map(o => o.numero);
  $('btnSalda').disabled = !lista.length || spunteInAttesa > 0; // non si incassa mentre la spunta si sta salvando
  if (!t) { box.innerHTML = '<p class="conto-vuoto">Seleziona un tavolo per vedere il riepilogo del conto.</p>'; return; }
  if (!tutti.length) { box.innerHTML = `<p class="conto-vuoto">Nessun conto aperto per <strong>Tavolo ${t}</strong>.</p>`; return; }
  const aperti = lista.filter(o => !o.completato).length, vecchi = tutti.filter(vecchio).length;
  const oggi = tutti.filter(o => !vecchio(o));
  const pausa = oggi.some((o, k) => k && Date.parse(o.creatoIl) - Date.parse(oggi[k - 1].creatoIl) > PAUSA_SOSPETTA);
  const fuoco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.conto : null;
  box.innerHTML = `<h3 class="conto-titolo">Tavolo ${t}</h3>` + tutti.map(o => `
    <label class="conto-ordine${nelConto(o) ? '' : ' escluso'}">
      <span class="conto-testa"><input type="checkbox" data-conto="${esc(o.numero)}"${nelConto(o) ? ' checked' : ''}> ${vecchio(o) ? '📅 ' + dataIt(o.creatoIl) + ' · ' : ''}ore ${esc(o.ora)}${o.cliente.nome ? ' · ' + esc(o.cliente.nome) : ''}</span>
      ${o.righe.map(r => `<span class="conto-item"><span>${r.qta}x ${esc(r.nome)}</span><span>€ ${soldi(r.prezzo * r.qta)}</span></span>`).join('')}
    </label>`).join('') +
    `<div class="conto-totale">Totale: € ${soldi(sommaConto(lista))}</div>` +
    (vecchi ? '<p class="conto-avviso">📅 Gli ordini di un altro giorno non sono nel totale. Per chiuderli spunta solo quelli.</p>' : '') +
    (pausa ? '<p class="conto-avviso">⚠️ Ci sono ordini a più di un\'ora e mezza di distanza: se sono di clienti diversi, togli la spunta.</p>' : '') +
    (aperti ? `<p class="conto-avviso">⚠️ ${aperti === 1 ? '1 ordine è ancora' : aperti + ' ordini sono ancora'} in cucina</p>` : '');
  if (fuoco) { const c = box.querySelector(`[data-conto="${fuoco}"]`); if (c) c.focus({ preventScroll: true }); }
}
$('contoSummary').addEventListener('change', e => {
  const n = e.target.dataset.conto;
  if (!n) return;
  spunteInAttesa++;
  $('btnSalda').disabled = true;
  invia(e.target.checked ? 'conto_si' : 'conto_no', [n], () => { spunteInAttesa--; calcolaConto(); });
});
$('cassaSelectTavolo').addEventListener('change', calcolaConto);

$('btnSalda').addEventListener('click', () => {
  const t = Number($('cassaSelectTavolo').value), numeri = numeriConto.slice();
  if (!t || !numeri.length) return;
  const scelti = contoDi(t).filter(o => numeri.includes(o.numero)), tot = soldi(sommaConto(scelti));
  if (!confirm(`Hai incassato € ${tot} dal Tavolo ${t}? Il conto verrà chiuso.`)) return;
  invia('salda', numeri);
});

// ---------- pulsanti ----------
$('btnTuttiVisti').addEventListener('click', () => invia('visti', daVedere().map(o => o.numero)));
document.addEventListener('click', e => {
  const b = e.target.closest('[data-azione]');
  if (!b) return;
  const o = ordini.find(x => x.numero === b.dataset.numero);
  if (!o) return;
  if (b.dataset.azione === 'annulla' && !confirm(`Eliminare l'ordine ${o.numero} (${nomeOrdine(o)})? Sparisce da tutti gli schermi${o.servizio === 'Tavolo' ? ' e dal conto' : ''}.`)) return;
  invia(b.dataset.azione, [o.numero]);
});

// ---------- QR dei tavoli ----------
function disegnaQr(tavoli) {
  $('qrBox').hidden = !tavoli.length;
  $('qrGriglia').innerHTML = tavoli.map(t => {
    const indirizzo = `${location.origin}/menu.html?tavolo=${Number(t.tavolo)}&c=${encodeURIComponent(t.codice)}`;
    const qr = qrcode(0, 'M');
    qr.addData(indirizzo);
    qr.make();
    return `<div class="qr-carta"><strong>Tavolo ${Number(t.tavolo)}</strong>${qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true })}<a href="${esc(indirizzo)}" target="_blank" rel="noopener">Apri per provare</a></div>`;
  }).join('');
}
$('btnStampaQr').addEventListener('click', () => window.print());

// ---------- avvio ----------
disegna();
aggiornaPulsanteSuono();
if (token) { socket.auth = { token }; statoBadge('🟡 Connessione in corso…', 'wait'); socket.connect(); }
else mostraAccesso();
