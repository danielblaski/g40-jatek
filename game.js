/* G40 játéklogika: kérdések beolvasása, szerepek, pontozás. Nincs benne DOM, ezért külön is tesztelhető. */
(function (root) {
  const CHAPTERS = ['baba', 'kisgyerek', 'tini', 'fiatal felnott', 'ferj', 'apuka'];
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const PLAYERS = [
    { id: 'gabor', name: 'Gábor' }, { id: 'agi', name: 'Ági' }, { id: 'felix', name: 'Félix' },
    { id: 'gyuszi', name: 'Gyuszi', alias: 'Ópi' }, { id: 'tundi', name: 'Tündi', alias: 'Ómi' },
    { id: 'davi', name: 'Davi' }, { id: 'teni', name: 'Téni' }, { id: 'dani', name: 'Dani' },
    { id: 'manna', name: 'Manna' }, { id: 'panka', name: 'Panka' },
  ];
  const playerByName = (n) => { const k = norm(n); return k ? PLAYERS.find((p) => norm(p.name) === k || (p.alias && norm(p.alias) === k)) : undefined; };

  /* Gábor 40 évének helyszínei. c: az ország ISO-száma, amelyik színt kap a térképen. */
  const LOCS = [
    ['jakarta','Jakarta, Indonézia','360'],['budapest','Budapest','348'],['nagykovacsi','Nagykovácsi','348'],['alsoors','Alsóörs','348'],
    ['gorog','Görögország','300'],['horvat','Horvátország','191'],['francia','Franciaország','250'],['seoul','Seoul, Korea','410',['szoul']],
    ['tokyo','Tokyo, Japán','392',['tokio']],['bangkok','Bangkok, Thaiföld','764'],['angkor','Angkor Wat, Kambodzsa','116',['angkor']],
    ['bali','Bali, Indonézia','360'],['belitung','Belitung, Indonézia','360'],['kohlipe','Koh Lipe, Thaiföld','764'],
    ['thessaloniki','Thessaloniki, Görögország','300',['szaloniki']],['firenze','Firenze, Olaszország','380'],
    ['cortina',"Cortina d'Ampezzo",'380',["cortine d'ampezzo",'cortina']],['vietnam','Vietnám','704'],['bc','BC, Kanada','124',['kanada','vancouver']],
    ['york','York, Pennsylvania','840'],['newyork','New York','840'],['miami','Miami','840',['miaimi']],['puertorico','Puerto Rico','630'],
    ['usvi','US Virgin Islands','',['virgin-szigetek']],['belgium','Belgium','056'],['madrid','Madrid, Spanyolország','724'],
    ['mallorca','Mallorca, Spanyolország','724'],['koppenhaga','Koppenhága, Dánia','208'],['stockholm','Stockholm, Svédország','752'],
    ['london','London','826'],['skocia','Skócia','826'],['szlovenia','Szlovénia','705'],['ausztria','Ausztria','040'],
    ['praga','Prága, Csehország','203'],['varso','Varsó, Lengyelország','616'],['nemet','Németország','276'],['loire','Loire régió, Franciaország','250',['loire']],
  ].map(([id, name, c, alias]) => ({ id, name, c, alias: alias || [] }));
  const head1 = (s) => norm(s).split(/[,(]/)[0].trim();
  const locByName = (n) => { const k = head1(n); return k ? LOCS.find((l) => head1(l.name) === k || l.alias.includes(k)) : undefined; };
  /* Azok a helyszínek, amelyekhez már megválaszolt kérdés tartozik, a megválaszolás sorrendjében. */
  const visited = (qs, results) => { const out = []; qs.forEach((q) => { if (q.loc && results[q.id] && !out.includes(q.loc)) out.push(q.loc); }); return out; };

  /* Képes kérdés: csak kép van, a mesélő élőben kérdez, és ő osztja a pontot. */
  const ready = (q) => q.kind === 'kihivas' || (q.kind === 'kepes' && !!(q.media && q.media.fid)) || (Array.isArray(q.opts) && q.opts.length === 4 && q.opts.every(Boolean));

  /* Ki tippel, ki a „titkos választó”, ki a mesélő. */
  function roles(q, off) {
    const on = PLAYERS.filter((p) => !off[p.id]);
    const teller = playerByName(q.author);
    let secret = null;
    if (q.kind === 'gabor') secret = 'gabor';
    else if (q.kind === 'abcd' && q.correct == null && teller && !off[teller.id]) secret = teller.id;
    const tippers = on.filter((p) => p.id !== secret && !(teller && p.id === teller.id));
    return { on, teller, secret, tippers };
  }

  /* A helyes betű: a táblázatban megadott, vagy a titkos választó szavazata. */
  function correctOf(q, votes, off) {
    if (q.kind === 'kihivas' || q.kind === 'kepes') return null;
    if (q.correct != null) return q.correct;
    const r = roles(q, off);
    return r.secret && votes && votes[r.secret] != null ? votes[r.secret] : null;
  }

  /* Felfedéskor: kik találták el a szavazatok alapján. */
  function autoRight(q, votes, off, correct) {
    if (correct == null) return [];
    const r = roles(q, off);
    return r.tippers.filter((p) => votes && votes[p.id] === correct).map((p) => p.id);
  }

  /* Egy kérdés pontjai egy játékosnak. */
  function pointsFor(pid, q, res, off) {
    if (!res) return 0;
    if (q.kind === 'kihivas') { const perf = playerByName(q.to); return perf && perf.id === pid ? res.pts || 0 : 0; }
    if (q.kind === 'kepes') return (res.right || []).includes(pid) ? 1 : 0;
    const r = roles(q, off), right = res.right || [];
    let pts = right.includes(pid) ? 1 : 0;
    const n = r.tippers.length;
    if (q.kind === 'gabor') {
      if (pid === 'gabor' && !off.gabor && right.length > 0 && right.length * 2 >= n) pts += 1;
    } else if (r.teller && r.teller.id === pid && !off[pid]) {
      if (right.length > 0 && right.length < n) pts += 1;
    }
    return pts;
  }

  function scoreboard(qs, results, off) {
    const t = {};
    PLAYERS.forEach((p) => (t[p.id] = 0));
    qs.forEach((q) => { const res = results[q.id]; if (res) PLAYERS.forEach((p) => (t[p.id] += pointsFor(p.id, q, res, off))); });
    return t;
  }

  /* ---------- táblázat beolvasása (TSV, idézőjeles cellákkal) ---------- */
  function parseTSV(t) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && cell === '') q = true;
      else if (c === '\t') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  const driveId = (u) => { const m = String(u || '').match(/\/d\/([\w-]{20,})/) || String(u || '').match(/[?&]id=([\w-]{20,})/); return m ? m[1] : ''; };

  /* Zenelinkek felismerése a beágyazáshoz. */
  function ytInfo(u) {
    let x; try { x = new URL(u); } catch (e) { return null; }
    const h = x.hostname.replace(/^(www|m|music)\./, '');
    let id = '';
    if (h === 'youtu.be') id = x.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
      if (x.pathname === '/watch') id = x.searchParams.get('v') || '';
      else { const m = x.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/); if (m) id = m[1]; }
    }
    if (!/^[\w-]{6,20}$/.test(id)) return null;
    const ts = x.searchParams.get('t') || x.searchParams.get('start') || '';
    const mm = ts.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    const t = mm && ts ? (+mm[1] || 0) * 3600 + (+mm[2] || 0) * 60 + (+mm[3] || 0) : 0;
    return { id, t };
  }
  function spInfo(u) {
    let x; try { x = new URL(u); } catch (e) { return null; }
    if (x.hostname !== 'open.spotify.com') return null;
    const m = x.pathname.match(/\/(track|album|playlist|episode)\/([A-Za-z0-9]{10,40})/);
    return m ? { kind: m[1], id: m[2] } : null;
  }

  function importRows(text) { return importTable(parseTSV(text)); }

  /* Sorok tömbjéből (fejléc + sorok) olvas: a beillesztett szöveg és az élő táblázat is ide fut be. */
  function importTable(rows) {
    if (!Array.isArray(rows)) throw new Error('Nem táblázatot kaptam.');
    rows = rows.map((r) => (Array.isArray(r) ? r.map((x) => (x == null ? '' : String(x))) : []));
    if (rows.length < 2) throw new Error('Legalább a fejléc és egy sor kell.');
    const hd = rows[0].map(norm);
    const col = (...names) => { for (const n of names) { const i = hd.indexOf(norm(n)); if (i >= 0) return i; } return -1; };
    const c = {
      text: col('Feladat rövid leírása', 'Feladat'), cat: col('Feladat típusa'), author: col('Ötletgazda'), to: col('Kinek szól a kérdés'),
      kor: col('Korszak'), loc: col('Helyszín'), A: col('A'), B: col('B'), C: col('C'), D: col('D'), ok: col('Helyes'), story: col('Sztori'),
      link: col('Link', 'Média link'), media: col('Média'), no: col('No', 'ID'), file: col('Fájl link'), fname: col('Fájl'), mask: col('Takarás'),
    };
    if (c.text < 0) throw new Error('Nem találom a „Feladat rövid leírása” oszlopot a fejlécben.');
    const g = (r, i) => (i >= 0 ? (r[i] || '').trim() : '');
    const out = [];
    rows.slice(1).forEach((r, ri) => {
      const text = g(r, c.text);
      if (!text || /^PÉLDA/i.test(text)) return;
      const cat = g(r, c.cat), k = norm(cat);
      const kind = /kepes/.test(k) ? 'kepes' : /mutogat|kihiv|szerep/.test(k) ? 'kihivas' : /valasztana|gabor-kor/.test(k) ? 'gabor' : 'abcd';
      const opts = [g(r, c.A), g(r, c.B), g(r, c.C), g(r, c.D)];
      const okL = g(r, c.ok).toUpperCase(), ok = 'ABCD'.indexOf(okL.charAt(0));
      const q = { id: 'r' + (g(r, c.no) || ri), author: g(r, c.author), kind, cat, kor: norm(g(r, c.kor)), text, story: g(r, c.story) };
      const locT = g(r, c.loc), loc = locByName(locT);
      if (loc) q.loc = loc.id; else if (locT) q.locUnknown = locT;
      if (opts.every(Boolean)) q.opts = opts;
      if (kind === 'abcd' && okL && ok >= 0) q.correct = ok;
      if (kind === 'kihivas') q.to = g(r, c.to);
      /* Média: a feltöltött fájl Drive-azonosítója (fid) és/vagy egy link. t: foto | video | zene | link. */
      const m = norm(g(r, c.media)), link = g(r, c.link), fn = g(r, c.fname), fid = driveId(g(r, c.file));
      const url = /^https?:\/\//.test(link) ? link : '';
      let t = m === 'zene' || m === 'foto' || m === 'video' ? m : '';
      if (!t && fid) t = /\.(mp4|mov|m4v|webm)$/i.test(fn) ? 'video' : /\.(mp3|m4a|wav|aac|ogg)$/i.test(fn) ? 'zene' : 'foto';
      if (!t && url) t = 'link';
      if (t) q.media = { t, url, fid };
      const mk = g(r, c.mask);
      if (q.media && fid && /^[hk]:[\d.,;]+$/.test(mk)) q.media.mask = mk;
      if (g(r, c.no)) q.sid = g(r, c.no);
      out.push(q);
    });
    if (!out.length) throw new Error('Egy kitöltött feladatot sem találtam.');
    return out;
  }

  /* Fejezetek szerint rendezett, játszható kérdések. */
  function playable(all) {
    const list = all.filter(ready);
    const rank = (q) => { const i = CHAPTERS.indexOf(q.kor); return i < 0 ? 99 : i; };
    return list.map((q, i) => [q, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
  }

  /* Általános mintakérdések, hogy a rendszer a tábla nélkül is kipróbálható legyen (nincs bennük személyes adat). */
  const SAMPLE = [
    { id: 's1', author: 'Dani', kind: 'abcd', cat: 'találós', kor: 'baba', text: 'Melyik bolygó a Naprendszer legnagyobbja?', opts: ['Szaturnusz', 'Jupiter', 'Neptunusz', 'Föld'], correct: 1, story: 'Minta kérdés.', sample: true },
    { id: 's2', author: 'Ági', kind: 'abcd', cat: 'találós', kor: 'baba', text: 'Hány húr van egy klasszikus gitáron?', opts: ['4', '5', '6', '8'], correct: 2, loc: 'madrid', story: '', sample: true },
    { id: 's3', author: 'Dani', kind: 'gabor', cat: 'találós', kor: 'kisgyerek', text: 'Mit választana Gábor: tengerpart vagy hegyek?', opts: ['Tengerpart', 'Hegyek', 'Város', 'Tó'], loc: 'bali', sample: true },
    { id: 's4', author: 'Davi', kind: 'abcd', cat: 'találós', kor: 'kisgyerek', text: 'Melyik filmben hangzik el: „Yippee-ki-yay”?', opts: ['Con Air', 'The Rock', 'Die Hard', 'Face/Off'], correct: 2, loc: 'newyork', story: '', sample: true },
    { id: 's5', author: 'Ági', kind: 'kihivas', cat: 'találós', kor: 'apuka', text: 'Mutasd be 30 másodpercben a kedvenc filmkarakteredet!', to: 'Dani', sample: true },
  ];

  const api = { driveId, ytInfo, spInfo, LOCS, locByName, visited, CHAPTERS, PLAYERS, norm, playerByName, ready, roles, correctOf, autoRight, pointsFor, scoreboard, importRows, importTable, parseTSV, playable, SAMPLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GAME = api;
})(typeof window !== 'undefined' ? window : globalThis);
