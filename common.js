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


  /* ---------- tartalék út: MQTT relay WebSocketen ----------
     Ha a wifi nem engedi a közvetlen WebRTC kapcsolatot (pl. kliensizoláció, letiltott mDNS),
     a PeerJS ingyenes TURN szerverei pedig nem működnek, az üzenetek egy nyilvános MQTT szerveren mennek át.
     A tévé mindkét szerverre felcsatlakozik, a telefon az elsőt használja, amelyik működik. */
  G.BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
  const TOPIC = (room) => 'g40jatek/v1/' + room + '/';
  const enc = new TextEncoder(), dec = new TextDecoder();
  function mqttStr(x) { const b = enc.encode(x); return [b.length >> 8, b.length & 255, ...b]; }
  function mqttPkt(head, body) {
    const len = []; let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0);
    return new Uint8Array([head, ...len, ...body]);
  }
  /* Egy szerverhez kapcsolódó, magától újrakapcsolódó MQTT 3.1.1 kliens (csak QoS 0). */
  function mqtt(url, subs, onMsg, onUp, onDown) {
    let ws, buf = new Uint8Array(0), up = false, dead = false, ping = null, wait = 1000;
    function open() {
      if (dead) return;
      try { ws = new WebSocket(url, ['mqtt']); } catch (e) { return later(); }
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        const id = 'g40' + Math.random().toString(36).slice(2, 12);
        ws.send(mqttPkt(0x10, [...mqttStr('MQTT'), 4, 2, 0, 30, ...mqttStr(id)]));
      };
      ws.onmessage = (e) => {
        const d = new Uint8Array(e.data), nb = new Uint8Array(buf.length + d.length); nb.set(buf); nb.set(d, buf.length); buf = nb;
        for (;;) {
          let i = 1, len = 0, mul = 1, b;
          do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
          if (buf.length < i + len) return;
          const hd = buf[0], type = hd >> 4, body = buf.subarray(i, i + len); buf = buf.slice(i + len);
          if (type === 2) {
            if (body[1] !== 0) { try { ws.close(); } catch (x) {} return; }
            ws.send(mqttPkt(0x82, [0, 1, ...[].concat(...subs.map((t) => [...mqttStr(t), 0]))]));
          } else if (type === 9) {
            up = true; wait = 1000;
            clearInterval(ping); ping = setInterval(() => { try { ws.send(new Uint8Array([0xc0, 0])); } catch (x) {} }, 20000);
            onUp && onUp();
          } else if (type === 3) {
            const tl = (body[0] << 8) | body[1], topic = dec.decode(body.subarray(2, 2 + tl)), hasId = (hd >> 1) & 3 ? 2 : 0;
            let m; try { m = JSON.parse(dec.decode(body.subarray(2 + tl + hasId))); } catch (x) { continue; }
            onMsg(topic, m);
          }
        }
      };
      ws.onclose = () => { const was = up; up = false; buf = new Uint8Array(0); clearInterval(ping); if (was && onDown) onDown(); later(); };
      ws.onerror = () => { try { ws.close(); } catch (x) {} };
    }
    function later() { if (!dead) { setTimeout(open, wait); wait = Math.min(wait * 2, 15000); } }
    open();
    return {
      up: () => up,
      pub(topic, m) { if (!up) return false; try { ws.send(mqttPkt(0x30, [...mqttStr(topic), ...enc.encode(JSON.stringify(m))])); return true; } catch (x) { return false; } },
      close() { dead = true; up = false; clearInterval(ping); try { ws.send(new Uint8Array([0xe0, 0])); ws.close(); } catch (x) {} },
    };
  }
  G.mqtt = mqtt;

  /* Tévé oldal: minden szerveren hallgatja a saját postaládáját. A kliensek kulcsa 'r:<szerver>:<id>'. */
  function relayHost(room, h) {
    const T = TOPIC(room), seen = {}, links = [];
    G.BROKERS.forEach((url, bi) => {
      links[bi] = mqtt(url, [T + 'h'], (topic, d) => {
        if (!d || typeof d.f !== 'string' || !/^[\w-]{4,24}$/.test(d.f)) return;
        const k = 'r:' + bi + ':' + d.f, isNew = !seen[k];
        if (d._ === 'bye') { if (!isNew) { delete seen[k]; h.onLeave && h.onLeave(k); } return; }
        seen[k] = Date.now();
        if (isNew) {
          /* Ismeretlen telefon (pl. újratöltött tévé után): ha nem bemutatkozás, kérjük újra. */
          if (d._ !== 'hi') { delete seen[k]; links[bi].pub(T + 'c/' + d.f, { _: 're' }); return; }
          h.onJoin && h.onJoin(k);
        }
        if (d.m !== undefined) h.onMsg(k, d.m);
      }, () => h.onRelayUp && h.onRelayUp());
    });
    setInterval(() => {
      const now = Date.now();
      Object.keys(seen).forEach((k) => { if (now - seen[k] > 35000) { delete seen[k]; h.onLeave && h.onLeave(k); } });
    }, 5000);
    return {
      up: () => links.some((l) => l.up()),
      owns: (k) => typeof k === 'string' && k.startsWith('r:'),
      send(k, m) { const p = k.split(':'); const l = links[+p[1]]; if (l && seen[k]) l.pub(T + 'c/' + p[2], { m }); },
    };
  }

  /* Telefon oldal: az első működő szerveren bemutatkozik, és addig ismétli, amíg a tévé nem válaszol. */
  function relayClient(room, h) {
    const T = TOPIC(room), id = 'c' + Math.random().toString(36).slice(2, 12);
    let bi = 0, link = null, open = false, hiT = null, pingT = null, tries = 0;
    function hi() { open = false; clearTimeout(hiT); if (link) link.pub(T + 'h', { f: id, _: 'hi' }); hiT = setTimeout(() => { if (!open) { tries++; if (tries % 3 === 0) swap(); else hi(); } }, 4000); }
    function swap() { try { link.close(); } catch (e) {} bi = (bi + 1) % G.BROKERS.length; go(); }
    function go() {
      link = mqtt(G.BROKERS[bi], [T + 'c/' + id], (topic, d) => {
        if (!d) return;
        if (d._ === 're') { if (open) { open = false; h.onClose && h.onClose('relay'); } hi(); return; }
        if (!open) { open = true; clearTimeout(hiT); h.onOpen && h.onOpen(); }
        if (d.m !== undefined) h.onMsg(d.m);
      }, hi, () => { if (open) { open = false; h.onClose && h.onClose('relay'); } });
    }
    go();
    pingT = setInterval(() => { if (link && open) link.pub(T + 'h', { f: id, _: 'ping' }); }, 10000);
    addEventListener('pagehide', () => { if (link) link.pub(T + 'h', { f: id, _: 'bye' }); });
    return { send: (m) => { if (link && open) link.pub(T + 'h', { f: id, m }); }, isOpen: () => open };
  }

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
    const R = relayHost(room, Object.assign({}, h, { onRelayUp: () => h.onOpen && h.onOpen() }));
    const peer = new Peer(G.hostId(room), { debug: 1 });
    const conns = {};
    peer.on('open', () => h.onOpen && h.onOpen());
    /* A foglalt kódot mindig jelezzük; más szerverhibát csak akkor, ha a tartalék út sem él. */
    peer.on('error', (e) => { if (h.onError && ((e && e.type === 'unavailable-id') || !R.up())) h.onError(e); });
    peer.on('disconnected', () => { setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch (e) {} }, 2000); });
    peer.on('connection', (c) => {
      conns[c.peer] = c;
      c.on('open', () => h.onJoin && h.onJoin(c.peer));
      c.on('data', (m) => h.onMsg(c.peer, m));
      const gone = () => { if (conns[c.peer] === c) { delete conns[c.peer]; h.onLeave && h.onLeave(c.peer); } };
      c.on('close', gone);
      c.on('error', gone);
    });
    return { send: (k, m) => { if (R.owns(k)) return R.send(k, m); const c = conns[k]; if (c && c.open) c.send(m); } };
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
    /* Először közvetlen (WebRTC) kapcsolat; ha 8 mp alatt nem jön létre, átváltunk a tartalék útra,
       és ezt a böngésző megjegyzi, hogy újratöltéskor már egyből azon induljon. */
    const RKEY = 'g40-relay-' + room;
    const remember = () => { try { localStorage.setItem(RKEY, '1'); } catch (e) {} };
    let relayed = false; try { relayed = localStorage.getItem(RKEY) === '1' || q.get('relay') === '1'; } catch (e) {}
    if (q.get('relay') === '0') relayed = false;
    let peer, conn, R = null, dead = false, retrying = false, fails = 0;
    function toRelay(why) {
      if (R) return;
      dead = true; remember();
      try { peer && peer.destroy(); } catch (e) {}
      h.onStage && h.onStage('relay', why);
      R = relayClient(room, h);
    }
    function retry(e) {
      if (dead || retrying) return;
      const why = e && e.type ? e.type : (e === 'timeout' ? 'timeout' : '');
      /* Ha a tévé megvan, de a közvetlen út nem épül fel, vagy a PeerJS szerver nem érhető el: tartalék út. */
      if (why === 'timeout' || (why && why !== 'peer-unavailable' && ++fails >= 2)) return toRelay(why);
      retrying = true;
      h.onClose && h.onClose(why);
      try { peer.destroy(); } catch (x) {}
      setTimeout(() => { retrying = false; start(); }, 2000);
    }
    function start() {
      peer = new Peer({ debug: 1 });
      peer.on('open', () => {
        h.onStage && h.onStage('server');
        conn = peer.connect(G.hostId(room), { reliable: true });
        const c = conn, t = setTimeout(() => { if (conn === c && !c.open) retry('timeout'); }, 8000);
        conn.on('open', () => { clearTimeout(t); fails = 0; h.onOpen && h.onOpen(); });
        conn.on('data', (m) => h.onMsg(m));
        conn.on('close', retry);
        conn.on('error', retry);
      });
      peer.on('error', retry);
    }
    if (relayed) toRelay('remembered'); else start();
    return { send: (m) => { if (R) return R.send(m); if (conn && conn.open) conn.send(m); } };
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
