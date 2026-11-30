// Disegni delle pizze. Per usare una foto vera mettila in public/foto/ e aggiungila a FOTO.
(function () {
  var FOTO = {}; // esempio: { '01': 'foto/01.jpg', '16': 'foto/16.webp' }

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function f(n) { return n.toFixed(1); }
  function shape(t, x, y, c, o, r, ang) {
    var rot = ' transform="rotate(' + f(ang) + ' ' + f(x) + ' ' + f(y) + ')"';
    switch (t) {
      case 'leaf':  return '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="4.8" ry="2.3" fill="' + c + '"' + rot + '/>';
      case 'disc':  return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '" fill="' + c + '" stroke="' + (o || 'rgba(0,0,0,.25)') + '" stroke-width=".8"/>';
      case 'strip': return '<rect x="' + f(x - 4.5) + '" y="' + f(y - 1.1) + '" width="9" height="2.2" rx="1.1" fill="' + c + '"' + rot + '/>';
      case 'chunk': return '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(r * 1.2) + '" ry="' + f(r * .8) + '" fill="' + c + '"' + rot + '/>';
      case 'ring':  return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="1.3"/>';
      case 'blob':  return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '" fill="' + c + '" stroke="rgba(0,0,0,.1)" stroke-width=".6"/>';
      case 'flake': return '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="2.2" ry=".8" fill="' + c + '"' + rot + '/>';
      default:      return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '" fill="' + c + '"/>';
    }
  }
  var TOP = [
    [/basilico/, 'leaf', ['#2f7d32', '#43a047'], '', 5, 0],
    [/salamino|salame piccante/, 'disc', ['#b3261e'], '#7e150f', 7, 5.5],
    [/acciughe/, 'strip', ['#8a5a3a'], '', 6, 0],
    [/capperi/, 'dot', ['#5f8a3a'], '', 9, 1.8],
    [/tonno/, 'chunk', ['#e0a58f', '#c98772'], '', 8, 3.2],
    [/cipolla/, 'ring', ['#efdcf0'], '', 6, 3.2],
    [/wurstel/, 'disc', ['#e59a8d'], '#c4695c', 7, 4.5],
    [/patatine/, 'strip', ['#f2c94c'], '', 11, 0],
    [/prosciutto cotto/, 'chunk', ['#f3aaa4'], '', 7, 3.6],
    [/funghi(?!\s+porcini)/, 'chunk', ['#e8d9bd', '#d8c3a0'], '', 7, 3],
    [/porcini/, 'chunk', ['#8a5a32'], '', 6, 3.6],
    [/salsiccia/, 'chunk', ['#9b5a3c'], '', 6, 3.2],
    [/melanzane/, 'chunk', ['#5b3a6e'], '', 6, 3.4],
    [/zucchine/, 'disc', ['#7db356'], '#4f8a32', 6, 3.6],
    [/peperoni/, 'strip', ['#d6382a', '#f0b429'], '', 7, 0],
    [/carciofi/, 'leaf', ['#8a9a4a'], '', 5, 0],
    [/panna/, 'blob', ['#fffaf0'], '', 4, 4],
    [/crudo/, 'strip', ['#e58a8a'], '', 6, 0],
    [/capocollo/, 'disc', ['#a8483a'], '#7e2d22', 6, 5],
    [/stracciatella/, 'blob', ['#fffdf5'], '', 5, 3.6],
    [/mortadella/, 'disc', ['#f0a6a6'], '#d98080', 6, 6],
    [/pistacchio/, 'dot', ['#8fb04a'], '', 14, 1.6],
    [/burrata/, 'blob', ['#ffffff'], '', 1, 9],
    [/bufala/, 'blob', ['#ffffff'], '', 5, 4.6],
    [/gorgonzola/, 'chunk', ['#a9bdd0'], '', 5, 3.2],
    [/emmental/, 'chunk', ['#f4d35e'], '', 4, 3.2],
    [/fontina/, 'chunk', ['#f6d98a'], '', 4, 3.2],
    [/speck/, 'strip', ['#8b3a3a'], '', 8, 0],
    [/scamorza/, 'chunk', ['#f3d9a0'], '', 5, 3.4],
    [/bresaola/, 'strip', ['#7a2a2a'], '', 8, 0],
    [/rucola/, 'leaf', ['#2e8b3a'], '', 10, 0],
    [/grana|parmigiano/, 'flake', ['#fff4d6'], '', 14, 0],
    [/pomodorini/, 'disc', ['#d63b2b'], '#9d2418', 6, 3.6],
    [/origano/, 'dot', ['#4e7d2a'], '', 18, .9]
  ];
  function place(R, a0, a1, rad) { var a = a0 + R() * (a1 - a0), d = rad * Math.sqrt(R()); return [50 + d * Math.cos(a), 50 + d * Math.sin(a)]; }
  function toppingsSvg(R, list, a0, a1, rad, mult) {
    var out = '';
    list.forEach(function (T) {
      var n = Math.max(1, Math.round(T[4] * (mult || 1)));
      for (var i = 0; i < n; i++) { var p = place(R, a0, a1, rad); out += shape(T[1], p[0], p[1], T[2][Math.floor(R() * T[2].length)], T[3], T[5], R() * 180); }
    });
    return out;
  }
  function pick(re) { return TOP.filter(function (T) { return T[0].source === re; }); }
  function calzoneSvg(id) {
    return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs>' +
      '<linearGradient id="cz' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0c27a"/><stop offset="1" stop-color="#c98235"/></linearGradient></defs>' +
      '<path d="M6 68 Q6 24 50 24 Q94 24 94 68 Q94 78 84 78 L16 78 Q6 78 6 68Z" fill="url(#cz' + id + ')" stroke="#a66a28" stroke-width="1.5"/>' +
      '<path d="M14 66 Q16 36 50 33" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M12 74 L88 74" stroke="#a66a28" stroke-width="1.2" stroke-dasharray="2.5 2.5"/>' +
      '<path d="M42 38 Q50 46 58 38 M36 48 Q50 58 64 48" fill="none" stroke="#b97a30" stroke-width="1.4" stroke-linecap="round"/>' +
      '<circle cx="30" cy="52" r=".9" fill="#fff6d8"/><circle cx="70" cy="50" r=".9" fill="#fff6d8"/><circle cx="55" cy="62" r=".9" fill="#fff6d8"/>' +
      '<path d="M30 78 Q50 70 70 78" fill="none" stroke="#d3382a" stroke-width="2" opacity=".8"/></svg>';
  }
  function pizzaSvg(num, desc) {
    if (num === '10') return calzoneSvg(num);
    var d = desc.toLowerCase(), id = num, R = rng(parseInt(num, 10) * 7919 + 13);
    var noSauce = /senza pomodoro/.test(d) || !/pomodoro/.test(d);
    var cheese = /mozzarella|scamorza|fontina|emmental|gorgonzola|burrata|formaggi/.test(d);
    var s = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs>' +
      '<radialGradient id="cr' + id + '"><stop offset=".78" stop-color="#e9b96e"/><stop offset="1" stop-color="#c0792f"/></radialGradient>' +
      '<radialGradient id="sa' + id + '"><stop offset="0" stop-color="#dc4a38"/><stop offset="1" stop-color="#b32a1c"/></radialGradient>' +
      '<radialGradient id="ch' + id + '"><stop offset="0" stop-color="#fff0a8"/><stop offset="1" stop-color="#f1cf62"/></radialGradient></defs>';
    s += '<circle cx="50" cy="50" r="48" fill="url(#cr' + id + ')"/><circle cx="50" cy="50" r="48" fill="none" stroke="#a96a28" stroke-width="1.2"/>';
    s += '<circle cx="50" cy="50" r="41" fill="' + (noSauce ? '#f3e2bd' : 'url(#sa' + id + ')') + '"/>';
    if (cheese) {
      s += '<circle cx="50" cy="50" r="39.5" fill="url(#ch' + id + ')"/>';
      for (var i = 0; i < 9; i++) { var p = place(R, 0, 6.283, 34); s += '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="' + f(2 + R() * 3) + '" fill="rgba(255,255,255,.5)"/>'; }
      for (var j = 0; j < 5; j++) { var q = place(R, 0, 6.283, 34); s += '<circle cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" r="' + f(1.5 + R() * 2) + '" fill="rgba(214,150,40,.35)"/>'; }
    }
    if (num === '06') {
      var PI = Math.PI;
      s += toppingsSvg(R, pick('basilico'), 0, PI / 2, 33, .6);
      s += toppingsSvg(R, pick('prosciutto cotto').concat(pick('funghi(?!\\s+porcini)')), PI / 2, PI, 33, .6);
      s += toppingsSvg(R, pick('salamino|salame piccante'), PI, PI * 1.5, 33, .6);
      s += toppingsSvg(R, pick('acciughe'), PI * 1.5, PI * 2, 33, .8);
      s += '<path d="M50 9 V91 M9 50 H91" stroke="rgba(120,40,20,.55)" stroke-width="1.2"/>';
    } else {
      s += toppingsSvg(R, TOP.filter(function (T) { return T[0].test(d); }), 0, 6.283, 34, 1);
    }
    return s + '</svg>';
  }
  function loadReal(box, num) {
    if (!FOTO[num]) return;
    var im = new Image();
    im.alt = '';
    im.onload = function () { box.innerHTML = ''; box.appendChild(im); };
    im.src = FOTO[num];
  }

  document.querySelectorAll('.card').forEach(function (card) {
    var box = card.querySelector('.pz-photo');
    box.innerHTML = pizzaSvg(card.dataset.num, card.querySelector('.card-info p').textContent);
    loadReal(box, card.dataset.num);
  });

  var lb = document.createElement('div');
  lb.id = 'pz-lightbox';
  lb.innerHTML = '<div class="lb-card" role="dialog" aria-modal="true"><div class="lb-pic"></div><h3></h3><p></p><div class="lb-price"></div>' +
    '<div class="lb-actions"><button class="btn btn-ghost lb-close" type="button">Chiudi</button><button class="btn btn-primary lb-add" type="button">+ Aggiungi</button></div></div>';
  document.body.appendChild(lb);
  var current = null;
  function closeLb() { lb.classList.remove('open'); if (current) { var ph0 = current.querySelector('.pz-photo'); if (ph0) ph0.focus(); } current = null; }
  function openLb(ph) {
    var card = ph.closest('.card');
    current = card;
    lb.querySelector('.lb-pic').innerHTML = ph.innerHTML;
    lb.querySelector('h3').textContent = card.querySelector('h3').textContent;
    lb.querySelector('p').textContent = card.querySelector('.card-info p').textContent;
    lb.querySelector('.lb-price').textContent = '€ ' + euro(parseFloat(card.dataset.price));
    lb.classList.add('open');
    lb.querySelector('.lb-add').focus();
  }
  document.addEventListener('click', function (e) {
    var ph = e.target.closest('.pz-photo');
    if (ph) return openLb(ph);
    if (e.target === lb || e.target.closest('.lb-close')) closeLb();
    else if (e.target.closest('.lb-add') && current) { current.querySelector('.add').click(); closeLb(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && lb.classList.contains('open')) { closeLb(); return; }
    var ph = e.target.closest && e.target.closest('.pz-photo');
    if (ph && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openLb(ph); }
  });
})();
