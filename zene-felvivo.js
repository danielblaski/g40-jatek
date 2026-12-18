/* Zenés kérdés a kérdésgyűjtőben: „zenés” feladattípus, ahol a négy válasz négy Spotify-szám.
   A reszlet.js tölti be, így a kérdésgyűjtő Apps Script kódjához nem kell nyúlni.
   Soronként: felirat, Spotify-link, kis lejátszó, Kezdet és Vége (a „most” gombokkal lejátszás közben is).
   Mentéskor a négy sort a meglévő A–D cellákba írja, „választós” típusként:
     Queen – Bohemian Rhapsody https://open.spotify.com/track/xyz#1:05-1:35
   Ha ez nem férne 120 karakterbe, a link rövid alakját írja (spotify:track:xyz#1:05-1:35); a játék mindkettőt olvassa.
   Szerkesztéskor az a kérdés számít zenésnek, amelynek mind a négy válaszában Spotify-dal van. */
(function () {
  if (window.__zeneFelvivo) return;
  const g = window, $ = (id) => document.getElementById(id);
  const ok = ['build', 'reset', 'submit', 'render', 'show'].every((f) => typeof g[f] === 'function') && g.cur && $('opts') && $('type') && $('optsbox');
  if (!ok) return;
  g.__zeneFelvivo = 1;

  const Z = 'zenés', L = 'ABCD', MAXCELL = 120;
  if (g.HELP) g.HELP[Z] = 'A négy válasz négy Spotify-szám. A játékban a tévén mindegyikből a megadott részlet szól, mindenki A–D kártyával tippel, a helyes számot te tudod: te leszel a mesélő.';

  /* ---- link és idő ---- */
  const secOf = (t) => {
    /* Telefonon a számbillentyűzeten nincs kettőspont: 1:05, 1.05, 1,05, 1 05 és 105 is 1:05; egy-két számjegy másodperc (45 = 0:45). */
    t = String(t || '').trim();
    let m = t.match(/^(\d{1,3})\s*[:.,\s]\s*(\d{1,2})$/);
    if (m) return +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
    m = t.match(/^(\d{1,2})$/);
    if (m) return +m[1];
    m = t.match(/^(\d{1,2})(\d{2})$/);
    return m && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
  };
  const mmss = (t) => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const RX_URL = /https?:\/\/open\.spotify\.com\/(?:intl-[\w-]+\/)?(?:embed\/)?(track|episode)\/([A-Za-z0-9]{10,40})[^\s#]*(#\S*)?/;
  const RX_URI = /spotify:(track|episode):([A-Za-z0-9]{10,40})(#\S*)?/;
  /* Beillesztett szövegből (akár „Hallgasd meg … Spotifyon: https://…?si=…”) a dal. */
  function linkOf(raw) {
    raw = String(raw || '').trim();
    if (!raw) return null;
    const m = raw.match(RX_URL) || raw.match(RX_URI);
    if (m) return { kind: m[1], id: m[2], hash: m[3] ? decodeURIComponent(m[3].slice(1)) : '' };
    if (/spotify\.link\/|spotify\.app\.link\//i.test(raw)) return { err: 'Ez rövidített link. Nyisd meg, és a böngészőben megjelenő open.spotify.com/track/… címet másold ide.' };
    if (/open\.spotify\.com\/(?:intl-[\w-]+\/)?(album|playlist|artist)\//i.test(raw)) return { err: 'Ez album, lejátszási lista vagy előadó linkje. Egy dal linkje kell: a dal melletti ⋯ › Megosztás › Dal linkjének másolása.' };
    return { err: 'Ez nem Spotify-dal link. Spotifyban: a dal melletti ⋯ › Megosztás › Dal linkjének másolása.' };
  }
  /* Egy A–D cella: felirat + link (+ részlet). null, ha nincs benne Spotify-dal. */
  function cellParse(t) {
    t = String(t || '');
    const m = t.match(RX_URL) || t.match(RX_URI);
    if (!m) return null;
    const label = t.replace(m[0], ' ').replace(/^[\s|:;–—-]+|[\s|:;–—-]+$/g, '').replace(/\s+/g, ' ').trim();
    const h = m[3] ? decodeURIComponent(m[3].slice(1)).split(/\s*[-–]\s*/) : [];
    return { label, link: 'https://open.spotify.com/' + m[1] + '/' + m[2], s: h[0] || '', e: h[1] || '' };
  }
  const isSongQ = (q) => !!q && ['a', 'b', 'c', 'd'].every((k) => cellParse(q[k]));

  /* ---- felület ---- */
  const css = document.createElement('style');
  css.textContent = `#zbox .zrow{border:2px solid var(--line,#cdd5e0);border-radius:12px;padding:10px;margin-bottom:10px;display:grid;gap:8px}
#zbox .zhead{display:grid;grid-template-columns:46px 1fr 46px;gap:8px;align-items:center}
#zbox .zhead .l{height:46px;border-radius:10px;display:grid;place-items:center;color:#fff;font-weight:800;font-size:22px}
#zbox .zhead .okb{height:46px;border-radius:10px;border:2px solid var(--line,#cdd5e0);background:#f5f7fa;font-size:20px;cursor:pointer;color:var(--muted,#56627c)}
#zbox .zhead .okb.on{background:var(--d,#1f9a6c);border-color:var(--d,#1f9a6c);color:#fff}
#zbox .zrow.ok{border-color:var(--d,#1f9a6c)}
#zbox .zclip{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:15px;font-weight:700}
#zbox .zclip label{white-space:nowrap}
#zbox .zct{flex-basis:100%}
#zbox .zt{display:inline-flex;gap:6px;align-items:center}
#zbox .zclip input{width:84px;padding:8px 10px;margin-left:4px}
#zbox .zclip button,#zbox .zpaste{font:inherit;font-size:15px;font-weight:700;padding:7px 12px;border-radius:10px;border:2px solid var(--line,#cdd5e0);background:#f5f7fa;color:var(--ink,#14213d);cursor:pointer}
#zbox .zclip button:disabled{opacity:.45;cursor:default}
#zbox .zpos{font-variant-numeric:tabular-nums;color:var(--muted,#56627c)}
#zbox .zplayer iframe{width:100%;height:80px;border:0;border-radius:12px;display:block}
#zbox .zerr{color:#8a2a10;font-size:14px;font-weight:700}
#zbox .zerr:empty{display:none}
#zbox .zwarn{font-size:14px;color:#7a4b00}
#zbox .zlinkrow{display:flex;gap:8px}
#zbox .zlinkrow input{flex:1 1 auto;min-width:0}
#zbox [hidden]{display:none!important}`;
  document.head.appendChild(css);

  const zbox = document.createElement('div');
  zbox.id = 'zbox';
  zbox.hidden = true;
  zbox.innerHTML = `<p class="muted" style="margin:0 0 10px">Spotifyban a dal melletti ⋯ › <b>Megosztás</b> › <b>Dal linkjének másolása</b>, aztán illeszd be ide. Megjelenik a lejátszó, így rögtön hallod, jó-e a szám, és soronként kijelölheted a részletet: írd be a kezdetét és a végét (telefonon kettőspont nélkül is jó: 105 = 1:05), vagy lejátszás közben nyomd meg a „most” gombot. Részlet nélkül a szám elejétől szól. A felirat (előadó – cím) látszik a tévén és a telefonokon.</p>` +
    [0, 1, 2, 3].map((i) => `<div class="zrow" data-i="${i}">
  <div class="zhead"><span class="l l${i}">${L[i]}</span><input type="text" class="zlab" maxlength="70" placeholder="Előadó – Cím" aria-label="${L[i]} felirat"><button type="button" class="okb" aria-label="${L[i]} a helyes">✓</button></div>
  <div class="zlinkrow"><input type="url" class="zurl" placeholder="https://open.spotify.com/track/…" aria-label="${L[i]} Spotify-link" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="zpaste" hidden>Beillesztés</button></div>
  <div class="zerr"></div>
  <div class="zplayer" hidden></div>
  <div class="zclip"><b class="zct">Részlet kijelölése</b>
    <span class="zt"><label>Kezdet<input type="text" class="zs" placeholder="pl. 105" inputmode="numeric" pattern="[0-9]*"></label><button type="button" data-now="s" disabled>most</button></span>
    <span class="zt"><label>Vége<input type="text" class="ze" placeholder="pl. 135" inputmode="numeric" pattern="[0-9]*"></label><button type="button" data-now="e" disabled>most</button></span>
    <button type="button" class="ztry">▶ Részlet</button><span class="zpos"></span></div>
  <div class="zwarn" hidden>Bejelentkezés nélkül a Spotify csak 30 mp-es előnézetet játszik le, így a „most” gombok nem a teljes számban mérnek. Jelentkezz be a lejátszóban, vagy írd be kézzel az időket.</div>
</div>`).join('');
  $('opts').insertAdjacentElement('afterend', zbox);
  const rows = Array.from(zbox.querySelectorAll('.zrow'));
  const R = (i) => rows[i], q1 = (i, s) => rows[i].querySelector(s);
  if (navigator.clipboard && navigator.clipboard.readText) rows.forEach((r) => { r.querySelector('.zpaste').hidden = false; });

  /* ---- lejátszók (Spotify iFrame API; ha nem tölt be, sima beágyazás) ---- */
  let apiP = null;
  const loadApi = () => apiP || (apiP = new Promise((res, rej) => {
    const prev = g.onSpotifyIframeApiReady;
    if (g.SpotifyIframeApi) return res(g.SpotifyIframeApi);
    g.onSpotifyIframeApiReady = (A) => { g.SpotifyIframeApi = A; res(A); if (typeof prev === 'function') try { prev(A); } catch (e) {} };
    if (!document.querySelector('script[src*="embed/iframe-api"]')) {
      const s = document.createElement('script');
      s.src = 'https://open.spotify.com/embed/iframe-api/v1';
      s.onerror = () => { apiP = null; rej(); };
      document.head.appendChild(s);
    }
    setTimeout(() => rej(), 8000);
  }));
  const P = [null, null, null, null]; /* soronként: {key, ctl, pos, started, stopAt} */
  function setPlayer(i, sp) {
    const key = sp ? sp.kind + ':' + sp.id : '';
    if (P[i] && P[i].key === key) return;
    if (P[i] && P[i].ctl) { try { P[i].ctl.destroy(); } catch (e) {} }
    P[i] = key ? { key, ctl: null, pos: 0, started: false, stopAt: null } : null;
    const pl = q1(i, '.zplayer');
    pl.textContent = '';
    pl.hidden = !key;
    q1(i, '.ztry').disabled = !key;
    q1(i, '.zpos').textContent = '';
    nowBtns(i);
    if (!key) return;
    const me = P[i], ph = document.createElement('div');
    pl.appendChild(ph);
    loadApi().then((A) => {
      if (P[i] !== me) return;
      A.createController(ph, { uri: 'spotify:' + key, width: '100%', height: 80 }, (c) => {
        if (P[i] !== me) { try { c.destroy(); } catch (e) {} return; }
        me.ctl = c;
        c.addListener('playback_update', (ev) => {
          const d = ev && ev.data; if (!d || P[i] !== me) return;
          me.pos = d.position / 1000;
          if (!d.isPaused) {
            if (!me.started) { me.started = true; nowBtns(i); }
            P.forEach((o, j) => { if (j !== i && o && o.ctl && o.playing) { try { o.ctl.pause(); } catch (e) {} o.playing = false; } });
          }
          me.playing = !d.isPaused;
          q1(i, '.zpos').textContent = me.started ? mmss(me.pos) : '';
          q1(i, '.zwarn').hidden = !(d.duration > 0 && d.duration <= 30500);
          if (!d.isPaused && me.stopAt != null && me.pos >= me.stopAt) { me.stopAt = null; c.pause(); }
        });
      });
    }).catch(() => {
      if (P[i] !== me) return;
      pl.innerHTML = `<iframe src="https://open.spotify.com/embed/${sp.kind}/${sp.id}" title="${L[i]} lejátszó" allow="autoplay; encrypted-media; clipboard-write" loading="lazy"></iframe>`;
      q1(i, '.ztry').hidden = true;
    });
  }
  function nowBtns(i) { const on = !!(P[i] && P[i].started); q1(i, '[data-now="s"]').disabled = !on; q1(i, '[data-now="e"]').disabled = !on; }

  /* ---- soronkénti állapot ---- */
  const labelAuto = ['', '', '', ''];
  function clipOf(i) {
    const a = q1(i, '.zs').value.trim(), b = q1(i, '.ze').value.trim();
    if (!a && !b) return '';
    const s = a ? secOf(a) : 0, e = b ? secOf(b) : null;
    if (s == null || (b && e == null)) return { err: 'Az időt így írd: 105 vagy 1:05 (= 1 perc 5 mp)' };
    if (e != null && e <= s) return { err: 'A részlet vége a kezdet után legyen.' };
    return mmss(s) + (e != null ? '-' + mmss(e) : '');
  }
  function check(i) {
    const lk = linkOf(q1(i, '.zurl').value), c = clipOf(i);
    q1(i, '.zerr').textContent = (lk && lk.err) || (c && c.err) || '';
    setPlayer(i, lk && !lk.err ? lk : null);
    return { lk, c };
  }
  function onLink(i) {
    const inp = q1(i, '.zurl'), lk = linkOf(inp.value);
    if (lk && !lk.err) {
      /* A ?si=… és a többi farok levágva, a beillesztett részletet a mezőkbe tesszük. */
      inp.value = 'https://open.spotify.com/' + lk.kind + '/' + lk.id;
      const h = lk.hash.split(/\s*[-–]\s*/);
      if (lk.hash && /^\d/.test(lk.hash)) { q1(i, '.zs').value = h[0] || ''; q1(i, '.ze').value = h[1] || ''; }
      autoLabel(i, lk);
    }
    check(i);
  }
  /* Üres feliratnál a Spotify-ból kérjük a szám címét (ha a böngésző engedi); az előadót érdemes elé írni. */
  function autoLabel(i, lk) {
    const lab = q1(i, '.zlab');
    if (lab.value.trim() && lab.value !== labelAuto[i]) return;
    fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/' + lk.kind + '/' + lk.id))
      .then((r) => r.ok ? r.json() : null).then((j) => {
        const t = j && j.title ? String(j.title).slice(0, 70) : '';
        if (!t || (lab.value.trim() && lab.value !== labelAuto[i])) return;
        lab.value = labelAuto[i] = t;
      }).catch(() => {});
  }
  rows.forEach((r, i) => {
    const u = q1(i, '.zurl');
    u.addEventListener('input', () => onLink(i));
    u.addEventListener('paste', () => setTimeout(() => onLink(i), 0));
    u.addEventListener('blur', () => onLink(i));
    q1(i, '.zs').addEventListener('input', () => check(i));
    q1(i, '.ze').addEventListener('input', () => check(i));
    /* Kilépéskor perc:mp alakra írjuk át, hogy látsszon, mit értettünk (105 → 1:05). */
    ['.zs', '.ze'].forEach((k) => q1(i, k).addEventListener('blur', (e) => { const v = secOf(e.target.value); if (v != null) e.target.value = mmss(v); check(i); }));
    q1(i, '.zlab').addEventListener('input', () => { labelAuto[i] = ''; });
    q1(i, '.okb').addEventListener('click', () => { g.cur.ok = L[i]; g.build(); });
    q1(i, '.zpaste').addEventListener('click', () => {
      navigator.clipboard.readText().then((t) => { u.value = t; onLink(i); })
        .catch(() => { q1(i, '.zerr').textContent = 'A böngésző nem engedi a beillesztést gombbal. Nyomd hosszan a mezőt, és válaszd a Beillesztést.'; });
    });
    r.querySelector('.zclip').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const p = P[i];
      if (b.dataset.now) {
        if (!p || !p.started) return;
        q1(i, b.dataset.now === 's' ? '.zs' : '.ze').value = mmss(p.pos);
        check(i);
      } else if (b.classList.contains('ztry')) {
        const c = clipOf(i);
        if (!p || !p.ctl) { q1(i, '.zerr').textContent = 'A lejátszó még töltődik, próbáld újra egy pillanat múlva.'; return; }
        if (c && c.err) return check(i);
        const [a, z] = String(c || '0:00').split('-');
        p.stopAt = z ? secOf(z) : (c ? secOf(a) + 20 : null);
        if (!p.started) { p.ctl.play(); setTimeout(() => P[i] === p && p.ctl && p.ctl.seek(secOf(a)), 900); }
        else { p.ctl.seek(secOf(a)); p.ctl.resume(); }
      }
    });
  });

  function fillRows(q) {
    rows.forEach((r, i) => {
      const c = q ? cellParse(q['abcd'[i]]) : null;
      q1(i, '.zlab').value = c ? c.label : '';
      q1(i, '.zurl').value = c ? c.link : '';
      q1(i, '.zs').value = c ? c.s : '';
      q1(i, '.ze').value = c ? c.e : '';
      labelAuto[i] = '';
      check(i);
    });
  }
  /* A négy sorból a négy cella; hibánál üzenet és null. */
  function cells() {
    const out = [];
    for (let i = 0; i < 4; i++) {
      const { lk, c } = check(i);
      if (!lk) { g.show('A ' + L[i] + ' sorból hiányzik a Spotify-link.', true); q1(i, '.zurl').focus(); return null; }
      if (lk.err) { g.show(L[i] + ' sor: ' + lk.err, true); q1(i, '.zurl').focus(); return null; }
      if (c && c.err) { g.show(L[i] + ' sor: ' + c.err, true); return null; }
      const lab = q1(i, '.zlab').value.replace(/\s+/g, ' ').trim().slice(0, 70);
      const tail = c ? '#' + c : '';
      let s = (lab ? lab + ' ' : '') + 'https://open.spotify.com/' + lk.kind + '/' + lk.id + tail;
      if (s.length > MAXCELL) s = (lab ? lab + ' ' : '') + 'spotify:' + lk.kind + ':' + lk.id + tail;
      out.push(s);
    }
    return out;
  }

  /* ---- a kérdésgyűjtő függvényeinek kiegészítése ---- */
  const oBuild = g.build, oReset = g.reset, oSubmit = g.submit, oRender = g.render;
  g.build = function () {
    oBuild.apply(this, arguments);
    const z = g.cur.type === Z, t = $('type');
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = Z; b.className = z ? 'on' : '';
    b.onclick = () => { g.cur.type = Z; g.build(); };
    t.insertBefore(b, t.children[1] || null);
    $('opts').hidden = z; zbox.hidden = !z;
    if (z) {
      $('optlab').textContent = 'Négy szám. Jelöld meg pipával a helyeset.';
      $('text').placeholder = 'Pl.: Melyik számra táncoltak Gáborék az esküvőn?';
      if ($('linkbox')) $('linkbox').hidden = true;
    }
    rows.forEach((r, i) => { const on = g.cur.ok === L[i]; q1(i, '.okb').classList.toggle('on', on); r.classList.toggle('ok', on); });
  };
  g.reset = function (q) {
    fillRows(isSongQ(q) ? q : null);
    oReset.apply(this, arguments);
    if (isSongQ(q)) { g.cur.type = Z; g.build(); }
  };
  g.submit = function () {
    if (g.cur.type !== Z) return oSubmit.apply(this, arguments);
    if (g.busy) return;
    const c = cells(); if (!c) return;
    if (!g.cur.ok) return g.show('Jelöld meg pipával, melyik szám a helyes válasz.', true);
    c.forEach((s, i) => { $('o' + i).value = s; });
    if ($('link')) $('link').value = '';
    g.cur.type = 'választós';
    try { oSubmit.apply(this, arguments); } finally { if (g.cur.type === 'választós') g.cur.type = Z; }
  };
  g.render = function () {
    oRender.apply(this, arguments);
    const qs = Array.from(document.querySelectorAll('#mine > .q'));
    ((g.D && g.D.mine) || []).forEach((q, n) => {
      const d = qs[n]; if (!d || !isSongQ(q)) return;
      const tag = d.querySelector('.tag'); if (tag) tag.textContent = 'zenés';
      const ans = d.querySelector('div.muted');
      if (ans) ans.textContent = ['a', 'b', 'c', 'd'].map((k, i) => { const c = cellParse(q[k]); return L[i] + ') ' + (c.label || 'Spotify-szám') + (c.s ? ' (' + c.s + (c.e ? '–' + c.e : '') + ')' : '') + (q.ok === L[i] ? ' ✓' : ''); }).join('   ');
    });
  };

  /* Ha valaki a sima A–D mezőkbe illeszt Spotify-linket, átváltunk zenésre, és a beírtakat átvisszük. */
  /* Az A–D mezők később jönnek létre (setup), ezért a közös tárolón figyelünk. */
  {
    const go = (o) => {
      if (!o || !/^o[0-3]$/.test(o.id)) return;
      if (g.cur.type !== 'választós' || !cellParse(o.value)) return;
      for (let j = 0; j < 4; j++) {
        const oj = $('o' + j), c = cellParse(oj.value);
        if (c) { q1(j, '.zlab').value = c.label; q1(j, '.zurl').value = c.link; q1(j, '.zs').value = c.s; q1(j, '.ze').value = c.e; }
        else if (oj.value.trim() && !q1(j, '.zlab').value) q1(j, '.zlab').value = oj.value.trim().slice(0, 70);
        oj.value = '';
        check(j);
      }
      g.cur.type = Z; g.build();
      g.show('Spotify-linket illesztettél be, ezért átváltottam zenés kérdésre: itt soronként a részletet is kijelölheted.', false);
    };
    $('opts').addEventListener('input', (e) => go(e.target));
    $('opts').addEventListener('paste', (e) => setTimeout(() => go(e.target), 0));
  }

  /* Ha a kérdésgyűjtő már betöltött, mire ez a fájl megérkezett: a gombot és a listát most frissítjük. */
  if ($('save') && $('save').onclick === oSubmit) $('save').onclick = g.submit;
  if (g.D) { g.build(); g.render(); }
})();
