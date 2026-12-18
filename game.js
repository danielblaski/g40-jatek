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

  /* Gábor 40 évének helyszínei: azonosító, név, az ország ISO-száma (ez kap színt a térképen), szélesség, hosszúság, más írásmódok.
     Ez az alaplista; ha a táblázatban van Helyszínek lap, a frissítéskor az lép a helyébe (setLocs). */
  const LOC_BASE = [
    ['jakarta','Jakarta, Indonézia','360',-6.21,106.85],
    ['budapest','Budapest','348',47.5,19.04],
    ['nagykovacsi','Nagykovácsi','348',47.58,18.88],
    ['alsoors','Alsóörs','348',46.99,17.98],
    ['gorog','Görögország','300',39.38,22.88],
    ['horvat','Horvátország','191',43.51,16.43],
    ['francia','Franciaország','250',48.86,2.31],
    ['seoul','Seoul, Korea','410',37.57,126.98,['szoul']],
    ['tokyo','Tokyo, Japán','392',35.68,139.65,['tokio']],
    ['bangkok','Bangkok, Thaiföld','764',13.76,100.5],
    ['angkor','Angkor Wat, Kambodzsa','116',13.41,103.87,['angkor']],
    ['bali','Bali, Indonézia','360',-8.41,115.19],
    ['belitung','Belitung, Indonézia','360',-2.87,107.95],
    ['kohlipe','Koh Lipe, Thaiföld','764',6.49,99.3],
    ['thessaloniki','Thessaloniki, Görögország','300',40.64,22.94,['szaloniki']],
    ['firenze','Firenze, Olaszország','380',43.77,11.26],
    ['cortina',"Cortina d'Ampezzo",'380',46.54,12.14,["cortine d'ampezzo",'cortina']],
    ['vietnam','Vietnám','704',21.06,105.84],
    ['bc','BC, Kanada','124',49.14,-123.12,['kanada','vancouver']],
    ['york','York, Pennsylvania','840',39.96,-76.73],
    ['newyork','New York','840',40.71,-74.01],
    ['miami','Miami','840',25.76,-80.19,['miaimi']],
    ['puertorico','Puerto Rico','630',18.22,-66.59],
    ['usvi','US Virgin Islands','',18.34,-64.9,['virgin-szigetek']],
    ['belgium','Belgium','056',50.85,4.32],
    ['madrid','Madrid, Spanyolország','724',40.42,-3.7],
    ['mallorca','Mallorca, Spanyolország','724',39.7,3.02],
    ['koppenhaga','Koppenhága, Dánia','208',55.68,12.57],
    ['stockholm','Stockholm, Svédország','752',59.33,18.07],
    ['london','London','826',51.51,-0.13],
    ['skocia','Skócia','826',55.92,-3.21],
    ['szlovenia','Szlovénia','705',46.05,14.5],
    ['ausztria','Ausztria','040',47.48,14.28],
    ['praga','Prága, Csehország','203',50.08,14.44],
    ['varso','Varsó, Lengyelország','616',52.23,21.01],
    ['nemet','Németország','276',51.21,10.48],
    ['loire','Loire régió, Franciaország','250',47.38,0.67,['loire']],
  ].map(([id, name, c, lat, lon, alias]) => ({ id, name, c, lat, lon, alias: alias || [] }));
  const LOCS = LOC_BASE.map((l) => Object.assign({}, l));
  /* A táblázatból jövő helyszínlista átvétele. A korábbi írásmód-változatok azonosító szerint megmaradnak. */
  function setLocs(list) {
    const ok = (list || []).filter((l) => l && l.id && l.name).map((l) => {
      const base = LOC_BASE.find((x) => x.id === l.id), lat = parseFloat(l.lat), lon = parseFloat(l.lon);
      return { id: String(l.id), name: String(l.name), c: /^\d{3}$/.test(l.c || '') || l.c === 'auto' ? l.c : '', lat: isFinite(lat) ? lat : null, lon: isFinite(lon) ? lon : null, alias: base ? base.alias : [] };
    });
    LOCS.length = 0; (ok.length ? ok : LOC_BASE.map((l) => Object.assign({}, l))).forEach((l) => LOCS.push(l));
  }
  /* A két térkép vetülete: világ (hengervetület, 1000×361) és Európa (Mercator, 600×582). to: fok -> képpont, from: képpont -> fok. */
  const RAD = Math.PI / 180;
  const PROJ = {
    world: { w: 1000, h: 361, to: (lat, lon) => [lon * 2.7778 + 500, 205.49 - lat * 2.7778], from: (x, y) => [(205.49 - y) / 2.7778, (x - 500) / 2.7778] },
    eu: { w: 600, h: 582, to: (lat, lon) => [lon * 13.953 + 167.72, 1096.19 - 800.1 * Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2))],
      from: (x, y) => [(2 * Math.atan(Math.exp((1096.19 - y) / 800.1)) - Math.PI / 2) / RAD, (x - 167.72) / 13.953] },
  };
  /* Egy helyszín helye a térképen, vagy null, ha nincs koordinátája vagy kilóg a térképről. */
  function pin(map, l) {
    const p = PROJ[map];
    if (!l || l.lat == null || l.lon == null || !p) return null;
    const xy = p.to(l.lat, l.lon);
    return xy[0] >= 4 && xy[0] <= p.w - 4 && xy[1] >= 4 && xy[1] <= p.h - 4 ? [Math.round(xy[0] * 10) / 10, Math.round(xy[1] * 10) / 10] : null;
  }
  const head1 = (s) => norm(s).split(/[,(]/)[0].trim();
  /* Előbb a teljes név egyezését keressük, csak utána a vessző előtti részt és a más írásmódokat. */
  const locByName = (n) => { const f = norm(n), k = head1(n); return k ? (LOCS.find((l) => norm(l.name) === f) || LOCS.find((l) => head1(l.name) === k || l.alias.includes(k))) : undefined; };
  /* Azok a helyszínek, amelyekhez már megválaszolt kérdés tartozik, a megválaszolás sorrendjében. */
  const visited = (qs, results) => { const out = []; qs.forEach((q) => { if (q.loc && results[q.id] && !out.includes(q.loc)) out.push(q.loc); }); return out; };

  /* Képes kérdés: csak kép van, a mesélő élőben kérdez, és ő osztja a pontot. */
  const ready = (q) => q.kind === 'kihivas' || (q.kind === 'kepes' && !!(q.media && (q.media.fid || q.media.dummy))) || (Array.isArray(q.opts) && q.opts.length === 4 && q.opts.every(Boolean));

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

  /* Kihívás: kik adják elő. A tévén átállítható (res.who); alapból a „Kinek szól a kérdés” oszlop nevei
     (több név is lehet, vesszővel vagy „és”-sel, ragozva is: „Daninak és Mannának”). */
  function performers(q, res) {
    if (res && Array.isArray(res.who)) return res.who;
    const ids = [];
    String(q.to || '').split(/\s*(?:,|;|\/|&|\+)\s*|\s+(?:és|es)\s+/i).forEach((t) => {
      const w = norm(t); if (!w) return;
      const p = playerByName(w) || playerByName(w.replace(/(nak|nek|nal|nel|tol|val|vel)$/, ''));
      if (p && !ids.includes(p.id)) ids.push(p.id);
    });
    return ids;
  }

  /* Egy kérdés pontjai egy játékosnak. */
  function pointsFor(pid, q, res, off) {
    if (!res) return 0;
    if (q.kind === 'kihivas') return performers(q, res).includes(pid) ? res.pts || 0 : 0;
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

  const driveIds = (u) => [...new Set((String(u || '').match(/(?:\/d\/|[?&]id=)[\w-]{20,}/g) || []).map((x) => x.replace(/^(\/d\/|[?&]id=)/, '')))];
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
    return { id, t, clip: clipOfUrl(x) };
  }
  function spInfo(u) {
    let x; try { x = new URL(u); } catch (e) { return null; }
    if (x.hostname !== 'open.spotify.com') return null;
    const m = x.pathname.match(/\/(track|album|playlist|episode)\/([A-Za-z0-9]{10,40})/);
    return m ? { kind: m[1], id: m[2], clip: clipOfUrl(x) } : null;
  }

  /* Részlet egy zenéből: kezdet és (nem kötelező) vége másodpercben.
     Elfogadott alakok: „1:05-1:35”, „1:05–1:35”, „65-95”, „1:05” (csak kezdet). */
  function secOf(t) {
    t = String(t || '').trim().replace(',', '.');
    let m = t.match(/^(\d{1,2}):(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
    if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    m = t.match(/^(\d{1,3}):(\d{1,2}(?:\.\d+)?)$/);
    if (m) return +m[1] * 60 + +m[2];
    m = t.match(/^(\d+(?:\.\d+)?)\s*(?:mp|s)?$/i);
    return m ? +m[1] : null;
  }
  function parseClip(v) {
    v = String(v || '').trim();
    if (!v) return null;
    const p = v.split(/\s*[-–—]\s*/);
    if (p.length > 2) return null;
    const a = secOf(p[0]), b = p.length > 1 && p[1] !== '' ? secOf(p[1]) : null;
    if (a == null || (p.length > 1 && p[1] !== '' && b == null)) return null;
    if (b != null && b <= a) return null;
    const r = { s: Math.round(a * 10) / 10 };
    if (b != null) r.e = Math.round(b * 10) / 10;
    return r.s || r.e ? r : null;
  }
  const mmss = (t) => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const clipText = (c) => (c ? mmss(c.s || 0) + (c.e != null ? '–' + mmss(c.e) : ' (kezdet)') : '');
  const clipStr = (c) => (c ? mmss(c.s || 0) + (c.e != null ? '-' + mmss(c.e) : '') : '');
  /* A link végére írt részlet: …/track/xyz#1:05-1:35 */
  function clipOfUrl(x) {
    const h = decodeURIComponent(String(x.hash || '').slice(1));
    return h ? parseClip(h) : null;
  }
  /* A link a részlettel együtt, a táblázatba másoláshoz. */
  const withClip = (u, c) => String(u || '').split('#')[0] + (c ? '#' + clipStr(c) : '');

  /* Zenés válasz: ha egy A–D cellában Spotify-link van, az a válasz egy szám. A link előtti/utáni szöveg a válasz felirata,
     a link végén a részlet (…/track/xyz#1:05-1:35). Visszaad: {url, label, clip} vagy null. */
  function songOf(cell) {
    const t = String(cell || '');
    let m = t.match(/https?:\/\/open\.spotify\.com\/\S+/), url = m ? m[0] : '';
    /* Rövid alak (a kérdésgyűjtő ezt írja, ha a teljes link nem férne a cellába): spotify:track:xyz#1:05-1:35 */
    if (!url) { const u = t.match(/spotify:(track|album|playlist|episode):([A-Za-z0-9]{10,40})(#\S*)?/); if (u) { m = u; url = 'https://open.spotify.com/' + u[1] + '/' + u[2] + (u[3] || ''); } }
    const sp = url && spInfo(url);
    if (!sp) return null;
    const label = t.replace(m[0], ' ').replace(/^[\s|:;–—-]+|[\s|:;–—-]+$/g, '').replace(/\s+/g, ' ').trim();
    const r = { url, label };
    if (sp.clip) r.clip = sp.clip;
    return r;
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
      link: col('Link', 'Média link'), media: col('Média'), no: col('No', 'ID'), file: col('Fájl link'), fname: col('Fájl'), mask: col('Takarás'), clip: col('Részlet', 'Zene részlet'),
    };
    if (c.text < 0) throw new Error('Nem találom a „Feladat rövid leírása” oszlopot a fejlécben.');
    const g = (r, i) => (i >= 0 ? (r[i] || '').trim() : '');
    const out = [];
    rows.slice(1).forEach((r, ri) => {
      const text = g(r, c.text);
      if (!text || /^PÉLDA/i.test(text)) return;
      const cat = g(r, c.cat), k = norm(cat);
      const kind = /korszakzar/.test(k) ? 'zaro' : /pillanat/.test(k) ? 'pillanat' : /kepes/.test(k) ? 'kepes' : /mutogat|kihiv|szerep/.test(k) ? 'kihivas' : /valasztana|gabor-kor/.test(k) ? 'gabor' : 'abcd';
      const opts = [g(r, c.A), g(r, c.B), g(r, c.C), g(r, c.D)];
      const okL = g(r, c.ok).toUpperCase(), ok = 'ABCD'.indexOf(okL.charAt(0));
      const q = { id: 'r' + (g(r, c.no) || ri), author: g(r, c.author), kind, cat, kor: norm(g(r, c.kor)), text, story: g(r, c.story) };
      const locT = g(r, c.loc), loc = locByName(locT);
      if (loc) q.loc = loc.id; else if (locT) q.locUnknown = locT;
      if (opts.every(Boolean)) q.opts = opts;
      /* Négy Spotify-szám közül kell választani: mindegyikből részlet szól a tévén. */
      const songs = opts.map(songOf);
      if (songs.every(Boolean)) { q.songs = songs; q.opts = songs.map((x) => x.label || 'Zenerészlet'); }
      if (kind === 'abcd' && okL && ok >= 0) q.correct = ok;
      if (kind === 'kihivas') q.to = g(r, c.to);
      /* Média: a feltöltött fájl Drive-azonosítója (fid) és/vagy egy link. t: foto | video | zene | link. */
      const m = norm(g(r, c.media)), link = g(r, c.link), fn = g(r, c.fname), fids = driveIds(g(r, c.file)), fid = fids[0] || '';
      const url = /^https?:\/\//.test(link) ? link : '';
      let t = m === 'zene' || m === 'foto' || m === 'video' ? m : '';
      if (!t && fid) t = /\.(mp4|mov|m4v|webm)$/i.test(fn) ? 'video' : /\.(mp3|m4a|wav|aac|ogg)$/i.test(fn) ? 'zene' : 'foto';
      if (!t && url) t = 'link';
      if (t) q.media = { t, url, fid };
      /* Slideshow: ha a Fájl link cellában több Drive-link van (sortöréssel vagy szóközzel elválasztva), a képek egymás után jönnek. */
      if (q.media && fids.length > 1) q.media.fids = fids;
      /* Zenerészlet: a Részlet oszlopból, vagy ha az üres, a link végéről (#1:05-1:35). */
      if (q.media && url) {
        const cl = parseClip(g(r, c.clip)) || (ytInfo(url) || spInfo(url) || {}).clip;
        if (cl) q.media.clip = cl;
      }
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

  /* ---------- Időgép: kevert, kiegyensúlyozott sorrend ----------
     Az első félidőben minden korszak keverve jön. A második félidőben a korszakok véletlen sorrendben,
     egyenként lezárulnak (a 0,5-ös ponttól a végéig egyenletesen elosztva), és mindegyik lezárásakor jön a korszakzáró.
     Közben lehetőleg nem jön egymás után ugyanaz a korszak, ugyanaz a mesélő vagy ugyanaz a feladattípus.
     list: játszható feladatok; rnd: véletlenszám-forrás (alapból Math.random). Visszaad: a feladatok új sorrendben. */
  function timeline(list, rnd) {
    rnd = rnd || Math.random;
    const items = (list || []).slice(), N = items.length;
    if (N < 2) return items;
    const korOf = (q) => (CHAPTERS.includes(q.kor) ? q.kor : '~');
    const groups = {};
    items.forEach((q) => (groups[korOf(q)] = groups[korOf(q)] || []).push(q));
    const kors = Object.keys(groups).filter((k) => k !== '~');
    for (let i = kors.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [kors[i], kors[j]] = [kors[j], kors[i]]; }
    /* Határidők: hányadik feladatig kell a korszaknak elfogynia. Ha egy korszak túl nagy a helyéhez, kitolódik. */
    const dl = {};
    let cum = 0, prev = 0;
    kors.forEach((k, i) => {
      cum += groups[k].length;
      const target = Math.round(N * (0.5 + (0.5 * (i + 1)) / kors.length));
      dl[k] = Math.min(N, Math.max(target, cum, prev));
      prev = dl[k];
    });
    if (groups['~']) dl['~'] = N;
    const keys = Object.keys(groups).sort((a, b) => dl[a] - dl[b]);
    const left = {};
    keys.forEach((k) => (left[k] = groups[k].slice()));
    const out = [];
    const teller = (q) => norm(q.author);
    for (let t = 0; t < N; t++) {
      /* Kényszer: ha a legkorábbi határidejű korszakoknak épp annyi feladata maradt, ahány hely, csak közülük lehet választani. */
      let allowed = keys.filter((k) => left[k].length);
      let need = 0;
      for (const k of keys) {
        if (!left[k].length) continue;
        need += left[k].length;
        if (need >= dl[k] - t) { allowed = keys.slice(0, keys.indexOf(k) + 1).filter((x) => left[x].length); break; }
      }
      const p1 = out[t - 1], p2 = out[t - 2];
      const cands = [];
      allowed.forEach((k) => {
        const urg = left[k].length / Math.max(1, dl[k] - t);
        /* A korszak utolsó feladata ne fogyjon el jóval a határideje előtt, hogy a lezárás a helyén legyen. */
        const hold = k !== '~' && left[k].length === 1 && t < dl[k] - 3 ? 0.05 : 1;
        left[k].forEach((q) => {
          let w = urg * hold / left[k].length;
          if (p1 && korOf(p1) === k) w *= 0.15;
          if (p1 && teller(p1) && teller(p1) === teller(q)) w *= 0.08;
          if (p2 && teller(p2) && teller(p2) === teller(q)) w *= 0.4;
          if (p1 && p1.kind === q.kind) w *= 0.35;
          cands.push([q, k, w]);
        });
      });
      let total = cands.reduce((s, c) => s + c[2], 0), r = rnd() * total, pick = cands[cands.length - 1];
      for (const c of cands) { r -= c[2]; if (r <= 0) { pick = c; break; } }
      out.push(pick[0]);
      left[pick[1]].splice(left[pick[1]].indexOf(pick[0]), 1);
    }
    return out;
  }
  /* A korszakok, amelyek az i-edik feladattal lezárulnak (ez volt az utolsó feladatuk). */
  const closesAt = (qs, i) => {
    const q = qs[i];
    return q && CHAPTERS.includes(q.kor) && !qs.slice(i + 1).some((x) => x.kor === q.kor) ? q.kor : null;
  };

  /* ---------- ünnepi pillanatok ----------
     Korszakzáró fotó (zaro) és Gábor-pillanat (pillanat): nem kérdések, a táblázatból jönnek, a játék közben jelennek meg. */
  const KOR_NAME = { 'baba': 'baba', 'kisgyerek': 'kisgyerek', 'tini': 'tini', 'fiatal felnott': 'fiatal felnőtt', 'ferj': 'férj', 'apuka': 'apuka' };
  const korName = (k) => KOR_NAME[k] || k || '';
  /* Ha a korszakzáró fotóhoz nincs felirat, ez kerül rá. */
  const CLOSE_LINE = {
    'baba': 'Ezt is túléltük: a pelenkás évek!', 'kisgyerek': 'Ezt is túléltük: a homokozós évek!', 'tini': 'Ezt is túléltük: a tiniévek!',
    'fiatal felnott': 'Ezt is túléltük: a fiatal felnőtt évek!', 'ferj': 'Ezt is túléltük: a férjjé válás!', 'apuka': 'Ezt is túléltük: az apukaévek (eddig)!',
  };
  const closeLine = (k) => CLOSE_LINE[k] || 'Ezt is túléltük!';
  /* Egy korszak záró fotója: az első ilyen sor a táblázatban, amelyhez fotó tartozik. */
  const closeOf = (all, kor) => (all || []).find((x) => x.kind === 'zaro' && x.kor === kor && x.media && x.media.fid) || null;
  /* Egy korszak összes záró fotója: ha több van, a plakáton diavetítésként mennek egymás után. */
  const closesOf = (all, kor) => (all || []).filter((x) => x.kind === 'zaro' && x.kor === kor && x.media && x.media.fid);
  const moments = (all) => (all || []).filter((x) => x.kind === 'pillanat' && ((x.media && x.media.fid) || x.text));

  /* A korszak bajnoka: aki a korszak kérdéseiből a legtöbb pontot szerezte (holtversenynél többen). */
  function champions(qs, results, off, kor) {
    const t = {};
    PLAYERS.forEach((p) => (t[p.id] = 0));
    qs.forEach((q) => { const res = results[q.id]; if (q.kor === kor && res) PLAYERS.forEach((p) => (t[p.id] += pointsFor(p.id, q, res, off))); });
    const max = Math.max(0, ...PLAYERS.filter((p) => !off[p.id]).map((p) => t[p.id]));
    return { pts: max, ids: max > 0 ? PLAYERS.filter((p) => !off[p.id] && t[p.id] === max).map((p) => p.id) : [] };
  }
  /* Poénos cím a korszak bajnokának. */
  const CHAMP_TITLE = {
    'baba': 'Cumi-bajnok', 'kisgyerek': 'Homokozó-bajnok', 'tini': 'Osztályelső (végre!)',
    'fiatal felnott': 'Albérlet-legenda', 'ferj': 'Hivatalos Gábor-tolmács', 'apuka': 'Apavicc-nagymester',
  };
  function champTitle(kor, ids) {
    if (!ids.length) return 'Ebben a korszakban senki nem szerzett pontot. Gábor titkai biztonságban vannak.';
    if (ids.length === 1 && ids[0] === 'gabor') return 'Gábor ismeri saját magát. Meglepő!';
    return (ids.length > 1 ? 'Megosztott cím: ' : '') + (CHAMP_TITLE[kor] || 'A korszak bajnoka');
  }

  /* Gábor-szakértő: hány találata van zsinórban egy játékosnak az idx-edik kérdéssel bezárólag.
     Csak az számít, ahol tippelt; a kihívás és a saját mesélése nem szakítja meg a sorozatot. */
  function streak(pid, qs, results, off, idx) {
    let n = 0;
    for (let i = 0; i <= idx && i < qs.length; i++) {
      const q = qs[i], res = results[q.id];
      if (!res || q.kind === 'kihivas') continue;
      if (q.kind !== 'kepes' && res.correct == null) continue;
      if (!roles(q, off).tippers.some((p) => p.id === pid)) continue;
      n = (res.right || []).includes(pid) ? n + 1 : 0;
    }
    return n;
  }
  /* Akik ezzel a kérdéssel értek el legalább 3 találatot zsinórban: [{id, n}]. */
  function experts(qs, results, off, idx) {
    const q = qs[idx], res = q && results[q.id];
    if (!res || q.kind === 'kihivas') return [];
    return PLAYERS.filter((p) => (res.right || []).includes(p.id)).map((p) => ({ id: p.id, n: streak(p.id, qs, results, off, idx) })).filter((x) => x.n >= 3);
  }

  /* ---------- próbajáték ----------
     A valódi kérdéssor szerkezete (sorrend, korszak, típus, mesélő, helyszín, média fajtája, ünnepi pillanatok) megmarad,
     a tartalom viszont álszöveg: így a játékmenet kipróbálható anélkül, hogy bárki látná a kérdéseket és a válaszokat. */
  const KIND_NAME = { abcd: 'A–D kérdés', gabor: 'mit választana Gábor', kepes: 'képes kérdés', kihivas: 'kihívás' };
  const MEDIA_NAME = { foto: 'fotóval', video: 'videóval', zene: 'zenével', link: 'linkkel' };
  /* Kiszámítható, de a valóditól független helyes betű, hogy a betű helye se áruljon el semmit. */
  const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  function dummy(all) {
    const list = all || [];
    let mi = 0;
    return list.map((q) => {
      const d = { id: 't-' + q.id, author: q.author, kind: q.kind, cat: q.cat, kor: q.kor, test: true };
      if (q.loc) d.loc = q.loc;
      if (q.kind === 'kihivas') d.to = q.to;
      if (q.media) {
        d.media = { t: q.media.t, dummy: true };
        if (q.media.mask) d.media.mask = '1';
      }
      const k = korName(q.kor) || 'ráadás', med = q.media ? ' ' + (MEDIA_NAME[q.media.t] || 'médiával') : '';
      if (q.kind === 'zaro') { d.text = ''; return d; }
      if (q.kind === 'pillanat') { if (!moments([q]).length) { d.text = ''; return d; } mi++; d.text = 'Gábor-pillanat helye (' + mi + '.): egy fotó és egy mondás'; return d; }
      d.text = 'Feladat · ' + k + ' · ' + (KIND_NAME[q.kind] || 'kérdés') + med;
      if (q.opts) d.opts = ['A válasz', 'B válasz', 'C válasz', 'D válasz'];
      if (q.songs && !q.media) d.media = { t: 'zene', dummy: true };
      if (q.kind === 'abcd' && q.correct != null) d.correct = hash(q.id) % 4;
      if (q.story) d.story = 'Itt jönne a sztori, ha élesben játszanánk.';
      if (q.kind === 'kepes' && !q.media) d.media = { t: 'foto', dummy: true };
      return d;
    });
  }

  /* Általános mintakérdések, hogy a rendszer a tábla nélkül is kipróbálható legyen (nincs bennük személyes adat). */
  const SAMPLE = [
    { id: 's1', author: 'Dani', kind: 'abcd', cat: 'találós', kor: 'baba', text: 'Melyik bolygó a Naprendszer legnagyobbja?', opts: ['Szaturnusz', 'Jupiter', 'Neptunusz', 'Föld'], correct: 1, story: 'Minta kérdés.', sample: true },
    { id: 's2', author: 'Ági', kind: 'abcd', cat: 'találós', kor: 'baba', text: 'Hány húr van egy klasszikus gitáron?', opts: ['4', '5', '6', '8'], correct: 2, loc: 'madrid', story: '', sample: true },
    { id: 's3', author: 'Dani', kind: 'gabor', cat: 'találós', kor: 'kisgyerek', text: 'Mit választana Gábor: tengerpart vagy hegyek?', opts: ['Tengerpart', 'Hegyek', 'Város', 'Tó'], loc: 'bali', sample: true },
    { id: 's4', author: 'Davi', kind: 'abcd', cat: 'találós', kor: 'kisgyerek', text: 'Melyik filmben hangzik el: „Yippee-ki-yay”?', opts: ['Con Air', 'The Rock', 'Die Hard', 'Face/Off'], correct: 2, loc: 'newyork', story: '', sample: true },
    { id: 's5', author: 'Ági', kind: 'kihivas', cat: 'találós', kor: 'apuka', text: 'Mutasd be 30 másodpercben a kedvenc filmkarakteredet!', to: 'Dani', sample: true },
  ];

  const api = { songOf, dummy, timeline, closesAt, closesOf, korName, closeLine, closeOf, moments, champions, champTitle, streak, experts, setLocs, PROJ, pin, LOC_BASE, driveId, ytInfo, spInfo, parseClip, clipText, clipStr, withClip, mmss, LOCS, locByName, visited, CHAPTERS, PLAYERS, norm, playerByName, ready, roles, performers, correctOf, autoRight, pointsFor, scoreboard, importRows, importTable, parseTSV, playable, SAMPLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GAME = api;
})(typeof window !== 'undefined' ? window : globalThis);
