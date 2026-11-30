// Server della Pizzeria Alchimia: riceve gli ordini, li SALVA e poi avvisa la cucina.
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Server } = require('socket.io');
const DATI = require('./public/dati.js');

const PORT = process.env.PORT || 3000;
const PASSWORD = process.env.CUCINA_PASSWORD || '';
const SEGRETO_TAVOLI = process.env.TAVOLI_SEGRETO || '';
const FILE = path.resolve(process.env.ORDINI_FILE || './dati/ordini.json');
const GIORNI_ARCHIVIO = 30; // dopo, gli ordini chiusi vengono cancellati (privacy)

// ---------- salvataggio ----------
let ordini = [];
fs.mkdirSync(path.dirname(FILE), { recursive: true });
if (fs.existsSync(FILE)) {
  try {
    ordini = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!Array.isArray(ordini)) throw new Error('formato');
  } catch (e) {
    const copia = FILE + '.rovinato-' + Date.now();
    fs.renameSync(FILE, copia);
    ordini = [];
    console.error('⚠️ File ordini illeggibile, conservato in', copia);
  }
}
// Scrive su un file provvisorio e poi lo sostituisce: un blocco a metà non rovina gli ordini.
function salva(nuovi) {
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(nuovi));
  fs.renameSync(FILE + '.tmp', FILE);
  ordini = nuovi;
}
// Un tavolo resta aperto finché non paga, anche se la cucina ha già finito le pizze.
const chiuso = o => o.annullato || (o.servizio === 'Tavolo' ? o.saldato : o.completato);
const attivi = () => ordini.filter(o => !chiuso(o));

// ---------- pagine ----------
const app = express();
app.disable('x-powered-by');
app.get('/', (req, res) => res.redirect('/asporto.html'));
app.use(express.static(path.join(__dirname, 'public')));
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 20000 });

// ---------- codice segreto di ogni tavolo (sta dentro il QR) ----------
const codiceTavolo = require('./codici.js');
function tavoloGiusto(tavolo, codice) {
  if (SEGRETO_TAVOLI.length < 16 || !DATI.tavoloValido(tavolo) || typeof codice !== 'string') return false;
  return uguali(codice, codiceTavolo(SEGRETO_TAVOLI, tavolo));
}

// ---------- fasce da mezz'ora: quante pizze sono già prenotate oggi ----------
function prenotate() {
  const oggi = DATI.giornoInItalia(), conta = {};
  ordini.forEach(o => {
    if (o.servizio === 'Tavolo' || o.annullato || DATI.giornoInItalia(new Date(o.creatoIl)) !== oggi) return;
    conta[o.ora] = (conta[o.ora] || 0) + contaPizze([o]);
  });
  return conta;
}
const libere = ora => Math.max(0, DATI.MAX_PIZZE_FASCIA - (prenotate()[ora] || 0));

// ---------- limiti contro gli ordini finti ----------
// Dietro Render l'indirizzo vero sta nelle intestazioni. Se non lo conosciamo torna '' e quel limite non si applica.
let giaDetto = false;
function collegamento(socket) {
  const h = socket.handshake.headers;
  let ip = socket.handshake.address || '';
  if (process.env.RENDER || process.env.DIETRO_PROXY) {
    ip = h['cf-connecting-ip'] || String(h['x-forwarded-for'] || '').split(',')[0].trim();
    if (!giaDetto) console.log('Limite ordini per collegamento:', h['cf-connecting-ip'] ? 'ATTIVO' : ip ? 'DEBOLE (indirizzo falsificabile)' : 'NON ATTIVO (indirizzo sconosciuto)');
    giaDetto = true;
  }
  ip = ip.replace(/^::ffff:/, '');
  if (!ip || ip === '127.0.0.1' || ip === '::1') return '';
  if (ip.includes(':')) { // IPv6: una casa ha un intero blocco di indirizzi, conta il blocco
    const [a, b] = ip.split('::'), prima = a.split(':'), dopo = b ? b.split(':') : [];
    if (b !== undefined) while (prima.length + dopo.length < 8) prima.push('0');
    ip = prima.concat(dopo).slice(0, 4).map(x => x.replace(/^0+(?=.)/, '').toLowerCase()).join(':');
  }
  return crypto.createHmac('sha256', SEGRETO_TAVOLI || 'x').update(ip).digest('hex').slice(0, 12); // non salviamo l'indirizzo
}
function troppiOrdini(telefono, origine, pezzi) {
  const t = DATI.telefonoBase(telefono), oggi = DATI.giornoInItalia(), unOraFa = Date.now() - 3600000;
  const esterni = ordini.filter(o => o.servizio !== 'Tavolo');
  // Conta solo lo stesso collegamento: chi usa il numero di un altro da casa sua non blocca il vero cliente.
  const aperti = esterni.filter(o => !chiuso(o) && (!origine || !o.origine || o.origine === origine) && DATI.telefonoBase(o.cliente.telefono) === t && DATI.giornoInItalia(new Date(o.creatoIl)) === oggi);
  if (aperti.length >= DATI.MAX_ORDINI_TELEFONO) return 'Con questo numero ci sono già ' + aperti.length + ' ordini in preparazione: per aggiungerne altri chiamaci.';
  if (!origine) return '';
  const vicini = esterni.filter(o => o.origine === origine && Date.parse(o.creatoIl) > unOraFa); // anche quelli eliminati
  if (vicini.length >= DATI.MAX_ORDINI_COLLEGAMENTO || contaPizze(vicini) + pezzi > DATI.MAX_PIZZE_COLLEGAMENTO) return 'Troppi ordini da questo collegamento: riprova più tardi o chiamaci.';
  return '';
}
const contaPizze = lista => lista.reduce((s, o) => s + o.righe.reduce((n, r) => n + r.qta, 0), 0);
function troppiAlTavolo(tavolo, pezzi) {
  const diStasera = ordini.filter(o => o.servizio === 'Tavolo' && o.tavolo === tavolo && DATI.serata(new Date(o.creatoIl)) === DATI.serata());
  const recenti = diStasera.filter(o => Date.parse(o.creatoIl) > Date.now() - 600000); // anche quelli eliminati
  if (recenti.length >= DATI.MAX_ORDINI_TAVOLO) return 'Troppi ordini da questo tavolo in pochi minuti: chiedi al personale.';
  if (contaPizze(diStasera.filter(o => !chiuso(o))) + pezzi > DATI.MAX_PIZZE_TAVOLO) return 'Questo tavolo ha già tante pizze ordinate: per aggiungerne altre chiedi al personale.';
  return '';
}

// ---------- controllo di un ordine: prezzi e totale li decide SOLO il server ----------
const testo = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
function controllaOrdine(d, origine) {
  const errore = m => ({ errore: m });
  if (!d || typeof d !== 'object') return errore('Ordine non valido.');
  if (typeof d.chiave !== 'string' || !/^[a-f0-9]{32}$/.test(d.chiave)) return errore('Ordine non valido: ricarica la pagina.');
  if (!['Asporto', 'Domicilio', 'Tavolo'].includes(d.servizio)) return errore('Scegli ritiro o consegna.');
  if (!Array.isArray(d.righe) || !d.righe.length || d.righe.length > DATI.PIZZE.size) return errore('Il carrello è vuoto.');
  const righe = [], viste = new Set();
  let pezzi = 0, centesimi = 0;
  for (const r of d.righe) {
    const p = r && DATI.PIZZE.get(r.id);
    if (!p || viste.has(p.id) || !Number.isInteger(r.qta) || r.qta < 1) return errore('Una pizza non è più disponibile: ricarica la pagina.');
    viste.add(p.id);
    pezzi += r.qta;
    centesimi += Math.round(p.prezzo * 100) * r.qta;
    righe.push({ id: p.id, nome: p.nome, prezzo: p.prezzo, qta: r.qta });
  }
  if (pezzi > DATI.MAX_PIZZE) return errore(`Per più di ${DATI.MAX_PIZZE} pizze chiamaci direttamente.`);

  const c = d.cliente && typeof d.cliente === 'object' ? d.cliente : {};
  const cliente = { nome: testo(c.nome, 60), telefono: '', indirizzo: '' };
  const { minuti } = DATI.adessoInItalia();
  let ora = String(Math.floor(minuti / 60)).padStart(2, '0') + ':' + String(minuti % 60).padStart(2, '0');
  let tavolo = null;
  if (d.servizio === 'Tavolo') {
    if (!tavoloGiusto(d.tavolo, d.codice)) return errore('Tavolo non riconosciuto: inquadra il QR sul tavolo.');
    const st = DATI.statoTavoli();
    if (!st.aperto) return errore(st.avviso);
    const troppi = troppiAlTavolo(d.tavolo, pezzi);
    if (troppi) return errore(troppi);
    tavolo = d.tavolo;
  } else {
    if (cliente.nome.length < 2) return errore('Scrivi il tuo nome.');
    if (!DATI.telefonoValido(c.telefono)) return errore('Il numero di telefono non sembra giusto.');
    cliente.telefono = DATI.telefonoPulito(c.telefono);
    if (d.servizio === 'Domicilio') {
      cliente.indirizzo = testo(c.indirizzo, 120);
      if (cliente.indirizzo.length < 5) return errore('Scrivi via e numero civico.');
    }
    const s = DATI.orariDisponibili(d.servizio, undefined, 15);
    if (s.chiuso) return errore(s.avviso);
    if (!s.orari.includes(d.ora)) return errore('Questo orario non è più disponibile: scegline un altro.');
    if (pezzi > DATI.MAX_PIZZE_FASCIA) return errore(`Al massimo ${DATI.MAX_PIZZE_FASCIA} pizze per ordine: per di più chiamaci.`);
    const posti = libere(d.ora);
    if (pezzi > posti) return errore(posti ? `Alle ${d.ora} possiamo fare ancora ${posti === 1 ? '1 pizza' : posti + ' pizze'}: scegli un altro orario.` : `Alle ${d.ora} siamo al completo: scegli un altro orario.`);
    const troppi = troppiOrdini(cliente.telefono, origine, pezzi);
    if (troppi) return errore(troppi);
    ora = d.ora;
  }
  return {
    ordine: {
      chiave: d.chiave, numero: nuovoNumero(), servizio: d.servizio, tavolo, cliente, ora, righe,
      totale: centesimi / 100, note: testo(d.note, 300), pagamento: 'DA PAGARE', origine, creatoIl: new Date().toISOString(),
      visto: false, completato: false, saldato: false, annullato: false
    }
  };
}
function nuovoNumero() {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let n;
  do {
    n = 'ORD-' + Array.from(crypto.randomBytes(6), b => alfabeto[b % alfabeto.length]).join('');
  } while (ordini.some(o => o.numero === n));
  return n;
}
const perCliente = o => ({ numero: o.numero, servizio: o.servizio, tavolo: o.tavolo, cliente: o.cliente, ora: o.ora, righe: o.righe, totale: o.totale });

// ---------- CLIENTI: possono solo inviare un ordine, non vedono quelli degli altri ----------
io.on('connection', socket => {
  let invii = [], controlli = [];
  const origine = collegamento(socket);
  socket.emit('fasce', prenotate()); // solo i numeri, nessun dato dei clienti
  socket.on('controlla_tavolo', (d, rispondi) => {
    if (typeof rispondi !== 'function') return;
    const adesso = Date.now();
    controlli = controlli.filter(t => adesso - t < 60000);
    if (controlli.length >= 20) return rispondi({ ok: false });
    controlli.push(adesso);
    rispondi({ ok: !!d && tavoloGiusto(d.tavolo, d.codice), ...DATI.statoTavoli() });
  });
  socket.on('invia_ordine', (d, rispondi) => {
    if (typeof rispondi !== 'function') return;
    const adesso = Date.now();
    invii = invii.filter(t => adesso - t < 60000);
    if (invii.length >= 10) return rispondi({ ok: false, errore: 'Troppi tentativi: aspetta un minuto.' });
    invii.push(adesso);
    try {
      // Stesso ordine rimandato (doppio tocco o rete lenta): non lo duplichiamo.
      const gia = d && typeof d.chiave === 'string' && ordini.find(o => o.chiave === d.chiave);
      if (gia) return rispondi({ ok: true, giaRicevuto: true, ordine: perCliente(gia) });
      const r = controllaOrdine(d, origine);
      if (r.errore) return rispondi({ ok: false, errore: r.errore });
      const limite = adesso - GIORNI_ARCHIVIO * 864e5;
      salva([...ordini.filter(o => !chiuso(o) || Date.parse(o.creatoIl) > limite), r.ordine]); // prima si salva...
      rispondi({ ok: true, ordine: perCliente(r.ordine) });                                     // ...poi si conferma
      aggiornaCucina();
    } catch (e) {
      console.error('Ordine non salvato:', e.message);
      rispondi({ ok: false, errore: 'Problema nel salvare l\'ordine: riprova tra poco o chiamaci.' });
    }
  });
});

// ---------- CUCINA: solo con password ----------
const cucina = io.of('/cucina');
const hash = s => crypto.createHash('sha256').update(String(s)).digest();
const uguali = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const token = PASSWORD ? crypto.createHmac('sha256', PASSWORD).update('cucina-v1').digest('hex') : '';
// Niente blocco dopo troppi errori: chiunque potrebbe usarlo per chiudere fuori la pizzeria.
// Per questo la password dev'essere lunga e difficile da indovinare (npm run password).
const passwordDebole = PASSWORD.length < 12 || new Set(PASSWORD).size < 6 || /alchimia|pizz|password|cucina|12345|qwert/i.test(PASSWORD);
cucina.use((socket, next) => {
  if (passwordDebole) return next(new Error('CONFIGURAZIONE'));
  const a = socket.handshake.auth || {};
  if (a.token && uguali(a.token, token)) return next();
  if (a.password && uguali(a.password, PASSWORD)) return next();
  setTimeout(() => next(new Error('PASSWORD')), 1000);
});
function aggiornaCucina() {
  cucina.emit('ordini', attivi());
  io.emit('fasce', prenotate());
}
cucina.on('connection', socket => {
  // I codici dei tavoli li vede solo chi è entrato con la password
  const tavoli = SEGRETO_TAVOLI.length < 16 ? [] : Array.from({ length: DATI.NUM_TAVOLI }, (_, i) => ({ tavolo: i + 1, codice: codiceTavolo(SEGRETO_TAVOLI, i + 1) }));
  socket.emit('accesso', { token, tavoli });
  socket.emit('ordini', attivi()); // a ogni (ri)connessione arriva solo ciò che è ancora aperto
  const azione = (nome, cambia) => socket.on(nome, (numeri, rispondi) => {
    const fine = typeof rispondi === 'function' ? rispondi : () => {};
    try {
      const scelti = new Set(Array.isArray(numeri) ? numeri : []);
      salva(ordini.map(o => (scelti.has(o.numero) ? { ...o, ...cambia(o) } : o)));
      aggiornaCucina(); // si aggiornano tutti gli schermi
      fine({ ok: true });
    } catch (e) {
      console.error(nome, e.message);
      fine({ ok: false });
    }
  });
  azione('visti', () => ({ visto: true }));
  azione('completa', () => ({ visto: true, completato: true }));
  azione('annulla', () => ({ visto: true, annullato: true }));
  // Spunta del conto: la salva il server, così vale su tutti gli schermi. Dura solo per la serata.
  const spunta = si => o => (o.servizio === 'Tavolo' ? { spunta: { si, serata: DATI.serata() } } : {});
  azione('conto_si', spunta(true));
  azione('conto_no', spunta(false));
  azione('salda', o => (o.servizio === 'Tavolo' ? { visto: true, completato: true, saldato: true } : {}));
});

server.listen(PORT, () => {
  if (SEGRETO_TAVOLI.length < 16) console.warn('⚠️ Imposta TAVOLI_SEGRETO nel file .env: senza, dai tavoli non si può ordinare.');
  console.log(`🍕 Pizzeria Alchimia su http://localhost:${PORT}`);
  if (passwordDebole) console.warn('⚠️ CUCINA_PASSWORD manca o è troppo facile: la cucina resta chiusa. Con "npm run password" ne ottieni una sicura.');
});
