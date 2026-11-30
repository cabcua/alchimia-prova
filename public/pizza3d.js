// Margherita 3D che gira. Si trascina col dito o col mouse. Usa vendor/three.min.js (r128).
(function () {
  'use strict';
  var stage = document.getElementById('pizzaStage');
  if (!stage) return;
  var hint = document.getElementById('dragHint');
  var menoMovimento = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function riserva() {
    stage.classList.add('is-fallback');
    var c = stage.querySelector('canvas'); if (c) c.remove();
    if (!stage.querySelector('.pz-fallback')) stage.insertAdjacentHTML('beforeend', '<div class="pz-fallback" aria-hidden="true"></div>');
  }
  if (!window.THREE) return riserva();

  var renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch (e) { return riserva(); }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.insertBefore(renderer.domElement, hint);

  // numeri casuali ma sempre uguali: la pizza è identica a ogni visita
  var seme = 20250;
  function R() { seme = (seme * 16807) % 2147483647; return (seme - 1) / 2147483646; }
  function tra(a, b) { return a + R() * (b - a); }

  // rumore liscio: rende irregolari bordo, pomodoro e mozzarella
  function onda(a, f) { return Math.sin(a * 3 + f) * .5 + Math.sin(a * 7 + f * 2.3) * .3 + Math.sin(a * 13 + f * 4.1) * .2; }

  var scena = new THREE.Scene();
  var cam = new THREE.PerspectiveCamera(32, 2, .1, 50);
  cam.position.set(0, 5.1, 5.6);
  cam.lookAt(0, 0, 0);

  scena.add(new THREE.HemisphereLight(0xfff1dd, 0x3a1f10, .42));
  var sole = new THREE.DirectionalLight(0xffe2bd, 1.2);
  sole.position.set(-3.6, 4.6, 2.2);
  sole.castShadow = true;
  sole.shadow.mapSize.set(1024, 1024);
  sole.shadow.camera.left = sole.shadow.camera.bottom = -2.6;
  sole.shadow.camera.right = sole.shadow.camera.top = 2.6;
  sole.shadow.bias = -.0006;
  sole.shadow.normalBias = .02;
  scena.add(sole);
  var forno = new THREE.PointLight(0xff8a3c, .9, 14);
  forno.position.set(3.5, 1.6, -2.5);
  scena.add(forno);

  var inclina = new THREE.Group(), pizza = new THREE.Group();
  inclina.add(pizza); scena.add(inclina);

  // ---------- pomodoro e mozzarella dipinti ----------
  function tela(n, disegna) {
    var c = document.createElement('canvas'); c.width = c.height = n;
    disegna(c.getContext('2d'), n);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  function macchia(g, x, y, r, f) {
    g.beginPath();
    for (var i = 0; i <= 40; i++) {
      var a = i / 40 * Math.PI * 2, d = r * (1 + onda(a, f) * .13);
      g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.closePath();
  }
  var mozzarelle = [[0, 0, .27]], i;
  for (i = 0; i < 6; i++) mozzarelle.push([Math.cos(i * 1.047 + .3) * tra(.68, .82), Math.sin(i * 1.047 + .3) * tra(.68, .82), tra(.2, .28)]);
  for (i = 0; i < 9; i++) mozzarelle.push([Math.cos(i * .698 + .1) * tra(1.18, 1.32), Math.sin(i * .698 + .1) * tra(1.18, 1.32), tra(.13, .2)]);

  var sugo = tela(1024, function (g, n) {
    var m = n / 2, k = m / 1.6;
    g.fillStyle = '#b9301a'; g.fillRect(0, 0, n, n);
    var gr = g.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, '#cf4023'); gr.addColorStop(.75, '#bf321b'); gr.addColorStop(1, '#8f2212');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    for (var i = 0; i < 900; i++) {
      var a = R() * 6.283, d = Math.sqrt(R()) * m;
      g.fillStyle = R() > .5 ? 'rgba(236,92,48,.16)' : 'rgba(96,16,6,.16)';
      macchia(g, m + Math.cos(a) * d, m + Math.sin(a) * d, tra(4, 22), R() * 9); g.fill();
    }
    // alone della mozzarella sciolta
    mozzarelle.forEach(function (z, i) {
      var x = m + z[0] * k, y = m + z[1] * k, r = z[2] * k * 1.32;
      g.fillStyle = 'rgba(244,190,130,.55)'; macchia(g, x, y, r * 1.1, i); g.fill();
      g.fillStyle = 'rgba(252,228,190,.85)'; macchia(g, x, y, r * .98, i); g.fill();
    });
    // gocce d'olio
    for (i = 0; i < 46; i++) {
      var b = R() * 6.283, q = Math.sqrt(R()) * m * .92;
      g.fillStyle = 'rgba(255,190,70,.3)';
      g.beginPath(); g.arc(m + Math.cos(b) * q, m + Math.sin(b) * q, tra(3, 11), 0, 7); g.fill();
    }
  });

  // ---------- pasta: profilo del cornicione ruotato, poi reso irregolare ----------
  var prof = [[0, -.1], [1.2, -.1], [1.72, -.08], [1.9, .0], [1.97, .12], [1.93, .25], [1.82, .33], [1.7, .31], [1.6, .2], [1.52, .1], [1.2, .07], [0, .07]]
    .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
  var curva = new THREE.SplineCurve(prof).getPoints(64);
  curva[0].x = curva[curva.length - 1].x = 0;
  curva.forEach(function (p) { p.x = Math.max(0, p.x); });
  var gPasta = new THREE.LatheGeometry(curva, 160);
  var pos = gPasta.attributes.position, colori = [], col = new THREE.Color();
  var bolle = [];
  for (i = 0; i < 34; i++) bolle.push([R() * 6.283, tra(.05, .13), tra(.02, .07)]);
  var bruciature = [];
  for (i = 0; i < 46; i++) bruciature.push([R() * 6.283, tra(1.66, 1.97), tra(.03, .1), tra(.45, 1)]);
  var chiara = new THREE.Color('#d9a05a').convertSRGBToLinear(), dorata = new THREE.Color('#b3692a').convertSRGBToLinear(), scura = new THREE.Color('#4a2512').convertSRGBToLinear();
  for (i = 0; i < pos.count; i++) {
    var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x);
    if (a < 0) a += Math.PI * 2;
    var bordo = Math.min(1, Math.max(0, (r - 1.5) / .25));
    if (bordo > 0) {
      var gonfia = onda(a, 1.7) * .035;
      bolle.forEach(function (b) {
        var d = Math.abs(a - b[0]); d = Math.min(d, Math.PI * 2 - d);
        gonfia += Math.exp(-d * d / (b[1] * b[1])) * b[2];
      });
      var s = 1 + (onda(a, .4) * .018 + gonfia * .05) * bordo;
      pos.setXYZ(i, x * s, y + (y > .05 ? gonfia * bordo : 0), z * s);
    }
    col.copy(chiara).lerp(dorata, Math.min(1, Math.max(0, .35 + onda(a, 5) * .35 + (y > .2 ? .25 : 0))));
    var bruc = 0;
    if (y > .02) bruciature.forEach(function (b) {
      var dx = Math.cos(b[0]) * b[1] - x, dz = Math.sin(b[0]) * b[1] - z;
      bruc = Math.max(bruc, b[3] * Math.exp(-(dx * dx + dz * dz) / (b[2] * b[2])));
    });
    col.lerp(scura, bruc * .8);
    if (y < -.02) col.lerp(scura, .35);
    colori.push(col.r, col.g, col.b);
  }
  gPasta.setAttribute('color', new THREE.Float32BufferAttribute(colori, 3));
  gPasta.computeVertexNormals();
  // la cucitura del giro: stesse normali all'inizio e alla fine, altrimenti si vede una riga
  var nor = gPasta.attributes.normal, N = curva.length;
  for (i = 0; i < N; i++) {
    var u = 160 * N + i;
    var nx = nor.getX(i) + nor.getX(u), ny = nor.getY(i) + nor.getY(u), nz = nor.getZ(i) + nor.getZ(u), l = Math.hypot(nx, ny, nz) || 1;
    nor.setXYZ(i, nx / l, ny / l, nz / l); nor.setXYZ(u, nx / l, ny / l, nz / l);
  }
  function aggiungi(geo, mat, ombra) {
    var m = new THREE.Mesh(geo, mat);
    m.castShadow = ombra !== false; m.receiveShadow = true;
    pizza.add(m); return m;
  }
  aggiungi(gPasta, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: THREE.DoubleSide }));

  // ---------- pomodoro ----------
  var gSugo = new THREE.CircleGeometry(1.6, 128);
  gSugo.rotateX(-Math.PI / 2);
  var ps = gSugo.attributes.position;
  for (i = 1; i < ps.count; i++) {
    var as = Math.atan2(ps.getZ(i), ps.getX(i)), k = 1 + onda(as, 2.2) * .03;
    ps.setXYZ(i, ps.getX(i) * k, 0, ps.getZ(i) * k);
  }
  aggiungi(gSugo, new THREE.MeshStandardMaterial({ map: sugo, roughness: .38 }), false).position.y = .13;

  // ---------- mozzarella sciolta ----------
  var matMozza = new THREE.MeshStandardMaterial({ color: new THREE.Color('#fff3dc').convertSRGBToLinear(), roughness: .42 });
  mozzarelle.forEach(function (zz, idx) {
    var g = new THREE.SphereGeometry(1, 40, 20), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), s = 1 + onda(a, idx * 1.9) * .11;
      var bozzo = 1 + Math.sin(x * 4 + idx) * .12 + Math.cos(z * 5 + idx * 2) * .12;
      p.setXYZ(i, x * s, y * bozzo, z * s);
    }
    g.computeVertexNormals();
    var m = aggiungi(g, matMozza);
    m.scale.set(zz[2], zz[2] * .3, zz[2]);
    m.position.set(zz[0], .145, zz[1]);
  });

  // ---------- basilico: foglia curva con nervatura ----------
  function foglia() {
    var nu = 14, nv = 8, v = [], c = [], idx = [];
    var verde = new THREE.Color('#3f9a3a').convertSRGBToLinear(), cupo = new THREE.Color('#1f6527').convertSRGBToLinear();
    for (var i = 0; i <= nu; i++) for (var j = 0; j <= nv; j++) {
      var t = i / nu, s = j / nv * 2 - 1;
      var largo = Math.pow(Math.sin(Math.PI * Math.pow(t, .8)), .8) * .36;
      v.push(t - .5, .1 * Math.sin(Math.PI * t) + Math.abs(s) * .11 * largo / .36 - .12 * t * t + .02 * Math.sin(t * 22) * Math.abs(s), s * largo);
      var cc = verde.clone().lerp(cupo, Math.abs(s) < .1 ? .75 : .2 + .3 * Math.abs(Math.sin(t * 14 + Math.abs(s) * 3)));
      c.push(cc.r, cc.g, cc.b);
    }
    for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) {
      var q = i * (nv + 1) + j;
      idx.push(q, q + 1, q + nv + 1, q + 1, q + nv + 2, q + nv + 1);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  var gFoglia = foglia();
  var matFoglia = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide });
  [[.1, .36, .5, .62], [-.12, .3, 2.5, .56], [.82, -.2, 1.1, .5], [-.8, -.35, 3.9, .54], [-.55, .95, 5.2, .46], [.5, 1.05, 2.1, .48], [.2, -1.05, 4.4, .5]]
    .forEach(function (b) {
      var m = aggiungi(gFoglia, matFoglia);
      m.position.set(b[0], .21, b[1]); m.rotation.y = b[2]; m.scale.setScalar(b[3]);
    });

  // ---------- ombra a terra ----------
  var ombra = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, map: tela(256, function (g, n) {
      var r = g.createRadialGradient(n / 2, n / 2, n * .2, n / 2, n / 2, n * .48);
      r.addColorStop(0, 'rgba(0,0,0,.65)'); r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r; g.fillRect(0, 0, n, n);
    })
  }));
  ombra.rotation.x = -Math.PI / 2; ombra.position.y = -.3;
  scena.add(ombra);

  // ---------- dimensioni ----------
  function misura() {
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    // sui telefoni stretti allontana la camera, così la pizza resta intera
    cam.position.set(0, 5.1, 5.6).multiplyScalar(Math.max(1, 1.16 / cam.aspect));
    cam.updateProjectionMatrix();
    disegna();
  }

  // ---------- trascinamento ----------
  var AUTO = menoMovimento ? 0 : .35, vel = AUTO, incl = 0, presa = null;
  stage.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    presa = { x: e.clientX, y: e.clientY, t: performance.now() };
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    hint.classList.add('hide');
  });
  stage.addEventListener('pointermove', function (e) {
    if (!presa) return;
    var ora = performance.now(), dx = e.clientX - presa.x, dy = e.clientY - presa.y, dt = Math.max(.008, (ora - presa.t) / 1000);
    pizza.rotation.y += dx * .01;
    incl = Math.max(-.35, Math.min(.35, incl + dy * .004));
    vel = Math.max(-7, Math.min(7, dx * .01 / dt));
    presa = { x: e.clientX, y: e.clientY, t: ora };
    if (menoMovimento) { vel = 0; inclina.rotation.x = incl; disegna(); }
  });
  function lascia() {
    if (!presa) return;
    if (performance.now() - presa.t > 120) vel = 0; // fermata prima di lasciarla
    presa = null;
    if (menoMovimento) vel = 0;
  }
  stage.addEventListener('pointerup', lascia);
  stage.addEventListener('pointercancel', lascia);

  // ---------- animazione: si ferma quando la pizza non si vede ----------
  var raf = 0, prima = 0, visibile = true, perso = false;
  function disegna() { if (!perso) renderer.render(scena, cam); }
  function passo(t) {
    raf = 0;
    var dt = Math.min(.05, (t - prima) / 1000 || 0);
    prima = t;
    if (!presa) {
      vel += (AUTO - vel) * Math.min(1, dt * 1.6);
      pizza.rotation.y += vel * dt;
      incl *= 1 - Math.min(1, dt * 1.5);
    }
    inclina.rotation.x += (incl - inclina.rotation.x) * Math.min(1, dt * 8);
    pizza.position.y = Math.sin(t / 1100) * .04;
    disegna();
    avvia();
  }
  function avvia() { if (!raf && visibile && !perso && !document.hidden && !menoMovimento) raf = requestAnimationFrame(passo); }
  document.addEventListener('visibilitychange', avvia);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visibile = es[es.length - 1].isIntersecting; avvia(); }).observe(stage);
  }
  renderer.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); perso = true; riserva(); });

  if ('ResizeObserver' in window) new ResizeObserver(misura).observe(stage);
  else window.addEventListener('resize', misura);
  misura();
  setTimeout(function () { hint.classList.add('hide'); }, 6000);
  avvia();
})();
