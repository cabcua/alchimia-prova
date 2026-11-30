// Codice segreto di un tavolo: si ricava da TAVOLI_SEGRETO, quindi non si può indovinare dal numero.
// Se cambi TAVOLI_SEGRETO tutti i QR stampati smettono di funzionare.
const crypto = require('crypto');
module.exports = (segreto, tavolo) => crypto.createHmac('sha256', segreto).update('tavolo-' + tavolo).digest('hex').slice(0, 12);

// "npm run tavoli" mostra gli indirizzi da mettere nei QR
if (require.main === module) {
  require('dotenv').config({ path: require('path').join(__dirname, '.env') });
  const { NUM_TAVOLI } = require('./public/dati.js');
  const s = process.env.TAVOLI_SEGRETO || '', base = process.argv[2] || 'https://alchimia-pizzeria.onrender.com';
  if (s.length < 16) { console.error('Manca TAVOLI_SEGRETO nel file .env'); process.exit(1); }
  for (let t = 1; t <= NUM_TAVOLI; t++) console.log(`${base}/menu.html?tavolo=${t}&c=${module.exports(s, t)}`);
}
