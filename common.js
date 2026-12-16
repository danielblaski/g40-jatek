/* G40 közös kapcsolati réteg.
   Éles módban PeerJS (WebRTC) köti össze a telefont és a tévés oldalt, fiók és szerver nélkül.
   A ?mock=1 kapcsoló BroadcastChannel-t használ: ugyanazon a gépen két lap között működik, tesztelésre. */
(function () {
  const G = (window.G40 = {});
  const q = new URLSearchParams(location.search);
  const MOCK = q.get('mock') === '1';
  G.hostId = (room) => 'g40-' + room;

  G.PLAYERS = [
    { id: 'gabor', name: 'Gábor' },
    { id: 'agi', name: 'Ági' },
    { id: 'felix', name: 'Félix' },
    { id: 'gyuszi', name: 'Gyuszi', alias: 'Ópi' },
    { id: 'tundi', name: 'Tündi', alias: 'Ómi' },
    { id: 'davi', name: 'Davi' },
    { id: 'teni', name: 'Téni' },
    { id: 'dani', name: 'Dani' },
    { id: 'manna', name: 'Manna' },
    { id: 'panka', name: 'Panka' },
  ];
  G.LETTERS = ['A', 'B', 'C', 'D'];

  /* ---------- házigazda (tévé) oldal ---------- */
  G.host = function (room, h) {
    if (MOCK) {
      const bc = new BroadcastChannel('g40-' + room);
      bc.onmessage = (e) => {
        const d = e.data;
        if (d.to !== 'host') return;
        if (d.m.t === 'hello' && h.onJoin) h.onJoin(d.from);
        h.onMsg(d.from, d.m);
      };
      setTimeout(() => h.onOpen && h.onOpen(), 0);
      return { send: (k, m) => bc.postMessage({ to: k, m }) };
    }
    const peer = new Peer(G.hostId(room), { debug: 1 });
    const conns = {};
    peer.on('open', () => h.onOpen && h.onOpen());
    peer.on('error', (e) => h.onError && h.onError(e));
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
    peer.on('connection', (c) => {
      conns[c.peer] = c;
      c.on('open', () => h.onJoin && h.onJoin(c.peer));
      c.on('data', (m) => h.onMsg(c.peer, m));
      const gone = () => { if (conns[c.peer] === c) { delete conns[c.peer]; h.onLeave && h.onLeave(c.peer); } };
      c.on('close', gone);
      c.on('error', gone);
    });
    return { send: (k, m) => { const c = conns[k]; if (c && c.open) c.send(m); } };
  };

  /* ---------- telefon oldal ---------- */
  G.client = function (room, h) {
    if (MOCK) {
      const id = 'c' + Math.random().toString(36).slice(2, 8);
      const bc = new BroadcastChannel('g40-' + room);
      bc.onmessage = (e) => { if (e.data.to === id) h.onMsg(e.data.m); };
      setTimeout(() => h.onOpen && h.onOpen(), 0);
      return { send: (m) => bc.postMessage({ to: 'host', from: id, m }) };
    }
    let peer, conn, dead = false, retrying = false;
    function retry(e) {
      if (dead || retrying) return;
      retrying = true;
      h.onClose && h.onClose(e && e.type ? e.type : (e === 'timeout' ? 'timeout' : ''));
      try { peer.destroy(); } catch (e) {}
      setTimeout(() => { retrying = false; start(); }, 2000);
    }
    function start() {
      peer = new Peer({ debug: 1 });
      peer.on('open', () => {
        h.onStage && h.onStage('server');
        conn = peer.connect(G.hostId(room), { reliable: true });
        /* Ha a szerver megvan, de a közvetlen kapcsolat 15 mp alatt sem jön létre, újrapróbáljuk (és jelezzük az okát). */
        const c = conn, t = setTimeout(() => { if (conn === c && !c.open) retry('timeout'); }, 15000);
        conn.on('open', () => { clearTimeout(t); h.onOpen && h.onOpen(); });
        conn.on('data', (m) => h.onMsg(m));
        conn.on('close', retry);
        conn.on('error', retry);
      });
      peer.on('error', retry);
    }
    start();
    return { send: (m) => { if (conn && conn.open) conn.send(m); } };
  };

  /* Konfetti: 1,6 mp, utána eltűnik. */
  G.confetti = function (n) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cols = ['#ffd23f', '#ff2e88', '#ff6a3a', '#2f7bff', '#16b17a', '#fff6e2'];
    const box = document.createElement('div'); box.className = 'confetti';
    for (let i = 0; i < (n || 60); i++) {
      const e = document.createElement('i');
      e.style.left = Math.random() * 100 + '%';
      e.style.background = cols[i % cols.length];
      e.style.setProperty('--dx', (Math.random() * 240 - 120) + 'px');
      e.style.setProperty('--rot', (Math.random() * 1080 - 540) + 'deg');
      e.style.setProperty('--t', (1.4 + Math.random() * 1.6) + 's');
      e.style.setProperty('--dl', (Math.random() * 0.5) + 's');
      box.appendChild(e);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4000);
  };

  G.norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  G.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  G.playerByName = (n) => { const k = G.norm(n); return k ? G.PLAYERS.find((p) => G.norm(p.name) === k || (p.alias && G.norm(p.alias) === k)) : undefined; };
})();
