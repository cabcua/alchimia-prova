// DATI DELLA PIZZERIA: menu, prezzi, orari. Li usano sia le pagine sia il server.
// Cambia qui un prezzo o un orario e vale dappertutto.
(function (radice, crea) {
  if (typeof module === 'object' && module.exports) module.exports = crea();
  else radice.DATI = crea();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Orari confermati il 29/11/2026. 0 = domenica ... 6 = sabato. null = chiuso.
  const ORARI_APERTURA = {
    0: ['18:30', '23:00'], 1: ['18:30', '23:00'], 2: ['18:30', '23:00'], 3: ['18:30', '23:00'],
    4: ['18:30', '23:00'], 5: ['18:30', '23:30'], 6: ['18:30', '23:30']
  };
  const MINUTI_PREPARAZIONE = { Asporto: 30, Domicilio: 45 };
  const PASSO_MINUTI = 30;        // asporto e domicilio: una fascia ogni mezz'ora
  const MAX_PIZZE_FASCIA = 20;    // massimo di pizze per fascia, asporto e domicilio insieme
  const NUM_TAVOLI = 8;
  const TELEFONO = '+39 328 692 0810';
  const INDIRIZZO = 'Corso Nazionale 187, 72015 Pezze di Greco (BR)';
  const ZONA_CONSEGNA = 'Pezze di Greco'; // dove consegniamo
  const MAX_PIZZE = 30;
  // Limiti contro gli ordini finti
  const MAX_ORDINI_TELEFONO = 2;      // ordini ancora aperti con lo stesso numero
  const MAX_ORDINI_COLLEGAMENTO = 5;  // ordini in un'ora dallo stesso collegamento internet
  const MAX_PIZZE_COLLEGAMENTO = 40;  // pizze in un'ora dallo stesso collegamento internet
  const MAX_ORDINI_TAVOLO = 10;       // ordini in 10 minuti dallo stesso tavolo (ognuno può usare il suo telefono)
  const MAX_PIZZE_TAVOLO = 60;        // pizze non ancora pagate allo stesso tavolo
  const PIZZE_TAVOLO_SOSPETTE = 30;   // da qui la cucina viene avvisata

  const MENU = [
    { id: 'classiche', titolo: 'Le Classiche', pizze: [
      ['01', 'Margherita', 'Pomodoro, mozzarella, basilico', 5.00],
      ['02', 'Margheritella', 'Pomodoro, basilico, parmigiano grattugiato', 5.50],
      ['03', 'Margherita senza lattosio', 'Pomodoro, mozzarella senza lattosio', 5.50, 'free'],
      ['04', 'Napoli', 'Pomodoro, mozzarella, acciughe, capperi, origano', 6.00],
      ['05', 'Diavola', 'Pomodoro, mozzarella, salamino piccante', 6.50, 'hot'],
      ['06', 'Nuova 4 Stagioni', 'Base pomodoro e mozzarella, divisa in 4 spicchi: Margherita, Basilico, Cotto e Funghi, Salame Piccante, Acciughe', 7.50],
      ['07', 'Tonno e Cipolla', 'Pomodoro, mozzarella, tonno, cipolla', 7.50],
      ['08', 'Wurstel e Patatine', 'Mozzarella, wurstel, patatine fritte', 7.00],
      ['09', 'Capricciosa', 'Pomodoro, mozzarella, prosciutto cotto, funghi', 7.00],
      ['10', 'Calzone', 'Pomodoro, mozzarella, prosciutto cotto, funghi', 7.00],
      ['11', 'Porcini e Salsiccia', 'Pomodoro, mozzarella, funghi porcini, salsiccia', 8.50],
      ['12', 'Ortolana', 'Pomodoro, mozzarella, melanzane, zucchine, peperoni', 7.00],
      ['13', 'Completa', 'Pomodoro, mozzarella, prosciutto cotto, capperi, funghi, carciofi', 7.50],
      ['14', 'Principessa', 'Pomodoro, mozzarella, panna e crudo', 8.00]
    ]},
    { id: 'speciali', titolo: 'Le Speciali', pizze: [
      ['15', 'Martinese', 'Pomodoro, mozzarella, capocollo di Martina Franca, stracciatella', 8.00],
      ['16', 'Alchimia', 'Mozzarella, mortadella, pesto di pistacchio, burrata', 10.00, 'firma']
    ]},
    { id: 'bianche', titolo: 'Le Bianche & Sfiziose', pizze: [
      ['17', 'Bufalina', 'Senza pomodoro, mozzarella, mozzarella di bufala fresca', 8.00],
      ['18', '4 Formaggi', 'Mozzarella, gorgonzola, emmental, fontina', 8.00],
      ['19', 'Fumè', 'Speck e scamorza', 8.00],
      ['20', 'Bresaola e Rucola', 'Bresaola, rucola, scaglie di grana, citronette', 8.50],
      ['21', 'Furore', 'Mozzarella, tonno, scamorza affumicata', 8.00],
      ['22', 'Fresca', 'Mozzarella, pomodorini freschi, scaglie di grana, funghi (tutto in uscita)', 7.50]
    ]}
  ];
  const PIZZE = new Map();
  MENU.forEach(s => s.pizze.forEach(([id, nome, , prezzo]) => PIZZE.set(id, { id, nome, prezzo })));

  const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const aMinuti = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const aOra = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');

  // Giorno e ora SEMPRE italiani, anche se il server sta in un altro fuso (Render usa UTC).
  function adessoInItalia(data) {
    const p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Rome', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(data || new Date()).forEach(x => { p[x.type] = x.value; });
    return { giorno: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), minuti: Number(p.hour) * 60 + Number(p.minute) };
  }

  // Data italiana, es. 2026-11-29
  // La serata di un tavolo finisce alle 5 del mattino: chi si ferma oltre mezzanotte resta nella stessa
  const serata = data => giornoInItalia(new Date((data || new Date()).getTime() - 5 * 3600000));
  const giornoInItalia = data => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(data || new Date());

  function prossimaApertura(oggi) {
    for (let i = 1; i <= 7; i++) {
      const g = (oggi + i) % 7;
      if (ORARI_APERTURA[g]) return (i === 1 ? 'domani' : GIORNI[g]) + ' alle ' + ORARI_APERTURA[g][0];
    }
    return 'presto';
  }

  // tolleranza: minuti di margine che il server concede a chi stava compilando il modulo
  function orariDisponibili(servizio, data, tolleranza) {
    const { giorno, minuti } = adessoInItalia(data), oggi = ORARI_APERTURA[giorno];
    if (!oggi) return { orari: [], chiuso: true, avviso: `Oggi siamo chiusi. Riapriamo ${prossimaApertura(giorno)}.` };
    const apre = aMinuti(oggi[0]), chiude = aMinuti(oggi[1]);
    const prep = MINUTI_PREPARAZIONE[servizio] - (tolleranza || 0);
    const orari = [];
    for (let t = Math.ceil(Math.max(minuti + prep, apre) / PASSO_MINUTI) * PASSO_MINUTI; t <= chiude; t += PASSO_MINUTI) orari.push(aOra(t));
    if (!orari.length) return { orari, chiuso: true, avviso: `Per oggi gli ordini sono chiusi. Riapriamo ${prossimaApertura(giorno)}.` };
    return { orari, chiuso: false, avviso: minuti < apre ? `Apriamo alle ${oggi[0]}: puoi già ordinare per stasera.` : '' };
  }

  // Dai tavoli si ordina solo a locale aperto
  function statoTavoli(data) {
    const { giorno, minuti } = adessoInItalia(data), oggi = ORARI_APERTURA[giorno];
    if (oggi && minuti >= aMinuti(oggi[0]) && minuti <= aMinuti(oggi[1])) return { aperto: true, avviso: '' };
    const quando = oggi && minuti < aMinuti(oggi[0]) ? 'alle ' + oggi[0] : prossimaApertura(giorno);
    return { aperto: false, avviso: `Adesso siamo chiusi. Apriamo ${quando}.` };
  }

  const telefonoPulito = s => String(s || '').replace(/[\s.\-\/()]/g, '');
  // Numero senza il prefisso italiano: così +39 333... e 333... sono lo stesso telefono
  const telefonoBase = s => telefonoPulito(s).replace(/^(\+39|0039|39(?=3\d{9}$))/, '').replace(/^00(?=[1-9])/, '+');
  function telefonoValido(s) {
    const t = telefonoBase(s);
    if (/(\d)\1{6}/.test(t)) return false; // es. 3333333333
    return /^3\d{8,9}$/.test(t) || /^0[1-9]\d{4,9}$/.test(t) || /^\+[1-9]\d{7,14}$/.test(t);
  }
  const tavoloValido = n => Number.isInteger(n) && n >= 1 && n <= NUM_TAVOLI;

  return { MENU, PIZZE, TELEFONO, INDIRIZZO, ZONA_CONSEGNA, NUM_TAVOLI, MAX_PIZZE, MAX_PIZZE_FASCIA, MAX_ORDINI_TELEFONO, MAX_ORDINI_COLLEGAMENTO, MAX_PIZZE_COLLEGAMENTO, MAX_ORDINI_TAVOLO, MAX_PIZZE_TAVOLO, PIZZE_TAVOLO_SOSPETTE,
    adessoInItalia, giornoInItalia, serata, orariDisponibili, statoTavoli, telefonoPulito, telefonoBase, telefonoValido, tavoloValido };
});
