/* Zenerészlet kiválasztása a kérdésgyűjtő felületen.
   A kérdésgyűjtő Index.html-je tölti be (a mask.js mellett). A „link” azonosítójú mező alá tesz egy
   Kezdet és Vége mezőt, Spotify-linknél egy lejátszót is „Most” gombokkal. A részlet a link végére
   kerül (…/track/xyz#1:05-1:35), így a táblázatba a Link oszloppal együtt mentődik, a webapp kódján
   nem kell változtatni. A játék (game.js) ugyanezt az alakot olvassa. */
(function () {
  const inp = document.getElementById('link');
  if (!inp || inp.dataset.clip) return;
  inp.dataset.clip = '1';

  const secOf = (t) => {
    /* Telefonon a számbillentyűzeten nincs kettőspont: 1:05, 1.05, 1,05, 1 05 és 105 is 1:05; egy-két számjegy másodperc. */
    t = String(t || '').trim();
    let m = t.match(/^(\d{1,3})\s*[:.,\s]\s*(\d{1,2})$/);
    if (m) return +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
    m = t.match(/^(\d{1,2})$/);
    if (m) return +m[1];
    m = t.match(/^(\d{1,2})(\d{2})$/);
    return m && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
  };
  const mmss = (t) => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const base = (u) => String(u || '').split('#')[0];
  const hashOf = (u) => { const i = String(u || '').indexOf('#'); return i < 0 ? '' : decodeURIComponent(u.slice(i + 1)); };
  const spInfo = (u) => { const m = String(u || '').match(/^https?:\/\/open\.spotify\.com\/(?:intl-[\w-]+\/)?(track|episode)\/([A-Za-z0-9]{10,40})/); return m ? { kind: m[1], id: m[2] } : null; };
  const isMusic = (u) => !!spInfo(u) || /^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//.test(String(u || ''));

  const css = document.createElement('style');
  css.textContent = `.clipbox{margin:8px 0 14px;padding:12px;border:2px dashed #c9bfa6;border-radius:12px}
.clipbox[hidden]{display:none}
.clipbox .crow{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}
.clipbox input.cnum{width:96px;margin:0 0 0 4px;padding:8px 10px;display:inline-block}
.clipbox button{font:inherit;font-weight:700;padding:6px 12px;border-radius:10px;border:2px solid #1a1440;background:#eadfc6;color:#1a1440;cursor:pointer}
.clipbox .cpos{font-weight:800;font-variant-numeric:tabular-nums}
.clipbox .cmsg{font-size:14px;color:#6b6480}
.clipbox .cwarn{font-size:14px;color:#c0392b;font-weight:700}
.clipbox .cplayer{margin-top:8px;height:152px}
.clipbox .cplayer iframe{width:100%;height:152px;border:0;border-radius:12px}`;
  document.head.appendChild(css);

  const box = document.createElement('div');
  box.className = 'clipbox';
  box.hidden = true;
  box.innerHTML = `<b>Csak egy részlet szóljon?</b> <span class="cmsg">Nem kötelező. Ha üresen hagyod, az egész szám szól.</span>
    <div class="cplayer" hidden></div>
    <div class="crow cnowrow" hidden><span>Lejátszás: <span class="cpos">0:00</span></span><span class="cwarn" hidden>Bejelentkezés nélkül a Spotify csak 30 mp-es előnézetet ad. Jelentkezz be a lejátszóban, vagy írd be kézzel az időket.</span></div>
    <div class="crow"><label>Kezdet <input type="text" class="cnum" id="clip-s" placeholder="105" inputmode="numeric" pattern="[0-9]*"></label><button type="button" data-now="s" hidden>Most</button>
    <label>Vége <input type="text" class="cnum" id="clip-e" placeholder="135" inputmode="numeric" pattern="[0-9]*"></label><button type="button" data-now="e" hidden>Most</button>
    <button type="button" class="ctry" hidden>Meghallgatom</button></div>
    <div class="cmsg cerr"></div>`;
  inp.insertAdjacentElement('afterend', box);
  const $ = (q) => box.querySelector(q);
  const fs = $('#clip-s'), fe = $('#clip-e'), err = $('.cerr');

  /* A mezőkből a link vége; hibás időnél a link vége üres marad. */
  function clipStr() {
    const a = fs.value.trim(), b = fe.value.trim();
    if (!a && !b) return '';
    const s = a ? secOf(a) : 0, e = b ? secOf(b) : null;
    if (s == null || (b && e == null)) { err.textContent = 'Az időt így írd: 105 vagy 1:05 (= 1 perc 5 mp)'; return null; }
    if (e != null && e <= s) { err.textContent = 'A vége a kezdet után legyen.'; return null; }
    err.textContent = '';
    return mmss(s) + (e != null ? '-' + mmss(e) : '');
  }
  let last = null;
  function writeLink() {
    const c = clipStr();
    if (c === null) return;
    const v = base(inp.value.trim());
    inp.value = v ? v + (c ? '#' + c : '') : '';
    last = inp.value;
  }
  fs.addEventListener('input', writeLink);
  fe.addEventListener('input', writeLink);
  [fs, fe].forEach((x) => x.addEventListener('blur', () => { const v = secOf(x.value); if (v != null) x.value = mmss(v); writeLink(); }));

  /* Ha a link mező megváltozik (begépelés, vagy egy meglévő kérdés betöltése), a mezőket abból töltjük. */
  let player = null;
  function readLink() {
    const v = inp.value.trim();
    if (v === last) return;
    last = v;
    box.hidden = !isMusic(v);
    const h = hashOf(v).split(/\s*[-–]\s*/);
    fs.value = h[0] || '';
    fe.value = h[1] || '';
    err.textContent = '';
    setPlayer(spInfo(v));
  }
  setInterval(readLink, 400);
  inp.addEventListener('input', readLink);

  /* Spotify-lejátszó a „Most” gombokhoz. */
  let api = null, P = null;
  const loadApi = () => api || (api = new Promise((res, rej) => {
    window.onSpotifyIframeApiReady = res;
    const s = document.createElement('script');
    s.src = 'https://open.spotify.com/embed/iframe-api/v1';
    s.onerror = () => { api = null; rej(); };
    document.head.appendChild(s);
  }));
  function setPlayer(sp) {
    const key = sp ? sp.kind + ':' + sp.id : '';
    if (player === key) return;
    player = key;
    if (P && P.ctl) { try { P.ctl.destroy(); } catch (e) {} }
    P = null;
    const pl = $('.cplayer');
    pl.innerHTML = '';
    const show = (on) => { pl.hidden = !on; $('.cnowrow').hidden = !on; box.querySelectorAll('[data-now],.ctry').forEach((b) => { b.hidden = !on; }); };
    show(false);
    if (!sp) return;
    const ph = document.createElement('div');
    pl.appendChild(ph);
    loadApi().then((A) => {
      if (player !== key) return;
      show(true);
      const me = { ctl: null, pos: 0, started: false, stopAt: null };
      P = me;
      A.createController(ph, { uri: 'spotify:' + key, width: '100%', height: 152 }, (c) => {
        me.ctl = c;
        c.addListener('playback_update', (ev) => {
          const d = ev && ev.data; if (!d || P !== me) return;
          me.pos = d.position / 1000;
          if (!d.isPaused) me.started = true;
          $('.cpos').textContent = mmss(me.pos);
          $('.cwarn').hidden = !(d.duration > 0 && d.duration <= 30500);
          if (!d.isPaused && me.stopAt != null && me.pos >= me.stopAt) { me.stopAt = null; c.pause(); }
        });
      });
    }).catch(() => { pl.hidden = true; });
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.now) {
      if (!P || !P.started) { err.textContent = 'Előbb indítsd el a zenét a lejátszóban.'; return; }
      (b.dataset.now === 's' ? fs : fe).value = mmss(P.pos);
      writeLink();
    } else if (b.classList.contains('ctry')) {
      const c = clipStr(); if (!c || !P || !P.ctl) return;
      const [a, z] = c.split('-');
      P.stopAt = z ? secOf(z) : null;
      if (!P.started) { P.ctl.play(); setTimeout(() => P && P.ctl && P.ctl.seek(secOf(a)), 800); }
      else { P.ctl.seek(secOf(a)); P.ctl.resume(); }
    }
  });
})();

/* Zenés kérdéstípus (négy Spotify-szám) a kérdésgyűjtőben: külön fájlban, innen töltjük be,
   így az Apps Script Index.html-jét nem kell módosítani. */
(function () {
  if (!document.getElementById('opts') || document.querySelector('script[data-zene]')) return;
  const me = document.currentScript && document.currentScript.src;
  const s = document.createElement('script');
  s.src = (me ? me.replace(/reszlet\.js.*$/, '') : 'https://danielblaski.github.io/g40-jatek/') + 'zene-felvivo.js?v=3';
  s.dataset.zene = '1';
  document.body.appendChild(s);
})();
