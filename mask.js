/* G40 takarás: egy fotó kijelölt részeinek elhomályosítása.
   A takarás szövege: "h:x,y,w,h;x,y,w,h" (h = a kijelölt részek homályosak) vagy "k:..." (csak a kijelölt részek élesek).
   A számok a kép szélességének és magasságának arányai 0 és 1 között. Az eredeti kép nem változik.
   Ugyanez a kód fut a tévés oldalon és a kérdésgyűjtő felületén. */
var MASK = (function () {
  function parse(s) {
    var m = /^([hk]):(.+)$/.exec(String(s || ''));
    if (!m) return null;
    var r = m[2].split(';').map(function (p) { return p.split(',').map(Number); }).filter(function (a) {
      return a.length === 4 && a.every(function (n) { return n >= 0 && n <= 1; }) && a[2] > 0 && a[3] > 0;
    });
    return r.length ? { mode: m[1], r: r } : null;
  }
  function str(mode, r) {
    if (!r || !r.length) return '';
    return (mode === 'k' ? 'k' : 'h') + ':' + r.map(function (a) {
      return a.map(function (n) { return Math.max(0, Math.min(1, n)).toFixed(3); }).join(',');
    }).join(';');
  }
  /* Erős homály: a képrészt néhány képpontosra kicsinyítjük, majd simítva visszanagyítjuk. */
  function blur(c, img, sx, sy, sw, sh, dx, dy, dw, dh, n) {
    var k = n / Math.min(sw, sh), tw = Math.max(2, Math.round(sw * k)), th = Math.max(2, Math.round(sh * k));
    var mid = document.createElement('canvas'), t = document.createElement('canvas');
    /* két lépésben kicsinyítünk, hogy átlagolt színek maradjanak, ne véletlen képpontok */
    mid.width = Math.min(Math.round(sw), tw * 8); mid.height = Math.min(Math.round(sh), th * 8);
    var mc = mid.getContext('2d'); mc.imageSmoothingEnabled = true; mc.imageSmoothingQuality = 'high';
    mc.drawImage(img, sx, sy, sw, sh, 0, 0, mid.width, mid.height);
    t.width = tw; t.height = th;
    var tc = t.getContext('2d'); tc.imageSmoothingEnabled = true; tc.imageSmoothingQuality = 'high';
    tc.drawImage(mid, 0, 0, mid.width, mid.height, 0, 0, tw, th);
    c.save(); c.beginPath(); c.rect(dx, dy, dw, dh); c.clip();
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    /* fél forrás-képponttal befelé mintázunk, így a szélek sem maradnak élesek */
    c.drawImage(t, 0.5, 0.5, tw - 1, th - 1, dx, dy, dw, dh);
    c.restore();
  }
  /* A vászonra rajzolja a képet a takarással. mask: parse() eredménye vagy null (ekkor a sima kép). */
  function draw(cv, img, mask) {
    var W = img.naturalWidth, H = img.naturalHeight, s = Math.min(1, 1600 / Math.max(W, H));
    var w = cv.width = Math.max(1, Math.round(W * s)), h = cv.height = Math.max(1, Math.round(H * s));
    var c = cv.getContext('2d');
    c.drawImage(img, 0, 0, W, H, 0, 0, w, h);
    if (!mask || !mask.r.length) return;
    if (mask.mode === 'k') {
      blur(c, img, 0, 0, W, H, 0, 0, w, h, 12);
      mask.r.forEach(function (a) {
        c.drawImage(img, a[0] * W, a[1] * H, a[2] * W, a[3] * H, a[0] * w, a[1] * h, a[2] * w, a[3] * h);
      });
    } else {
      mask.r.forEach(function (a) {
        blur(c, img, a[0] * W, a[1] * H, a[2] * W, a[3] * H, a[0] * w, a[1] * h, a[2] * w, a[3] * h, 4);
      });
    }
  }

  /* Kijelölő: box-ba épül, img egy betöltött kép. onChange a takarás szövegét kapja (üres, ha nincs kijelölés). */
  function editor(box, img, initial, onChange) {
    var st = parse(initial) || { mode: 'h', r: [] }, drag = null;
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    box.textContent = '';
    var seg = el('div', 'mk-seg'), bh = el('button', '', 'A kijelölt rész legyen homályos'), bk = el('button', '', 'Csak a kijelölt rész maradjon éles');
    bh.type = bk.type = 'button'; seg.appendChild(bh); seg.appendChild(bk);
    var stage = el('div', 'mk-stage'), cv = el('canvas'), tmp = el('div', 'mk-rect mk-tmp');
    stage.appendChild(cv);
    var hint = el('p', 'mk-hint');
    box.appendChild(seg); box.appendChild(stage); box.appendChild(hint);
    function emit() { if (onChange) onChange(str(st.mode, st.r)); }
    function place(e, a) { e.style.left = a[0] * 100 + '%'; e.style.top = a[1] * 100 + '%'; e.style.width = a[2] * 100 + '%'; e.style.height = a[3] * 100 + '%'; }
    function paint() {
      bh.className = st.mode === 'h' ? 'on' : ''; bk.className = st.mode === 'k' ? 'on' : '';
      draw(cv, img, st.r.length ? st : null);
      Array.prototype.slice.call(stage.querySelectorAll('.mk-rect')).forEach(function (x) { x.remove(); });
      st.r.forEach(function (a, i) {
        var d = el('div', 'mk-rect'), x = el('button', 'mk-x', '×');
        x.type = 'button'; x.setAttribute('aria-label', 'Kijelölés törlése');
        x.onclick = function (ev) { ev.stopPropagation(); st.r.splice(i, 1); paint(); emit(); };
        x.onpointerdown = function (ev) { ev.stopPropagation(); };
        d.appendChild(x); place(d, a); stage.appendChild(d);
      });
      hint.textContent = st.r.length ? 'Így látszik majd a tévén a felfedésig. Húzással újabb részt jelölhetsz ki, az × törli.' :
        'Húzd végig az ujjad a képen azon a részen, amelyet ki szeretnél jelölni. Ha nem jelölsz ki semmit, a kép takarás nélkül jelenik meg.';
    }
    function pos(ev) {
      var b = stage.getBoundingClientRect();
      return [Math.max(0, Math.min(1, (ev.clientX - b.left) / b.width)), Math.max(0, Math.min(1, (ev.clientY - b.top) / b.height))];
    }
    function box4(p, q) { return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])]; }
    stage.onpointerdown = function (ev) {
      if (st.r.length >= 6) { hint.textContent = 'Legfeljebb hat részt lehet kijelölni. Előbb törölj egyet az ×-szel.'; return; }
      drag = pos(ev); try { stage.setPointerCapture(ev.pointerId); } catch (e) {}
      place(tmp, [drag[0], drag[1], 0, 0]); stage.appendChild(tmp); ev.preventDefault();
    };
    stage.onpointermove = function (ev) { if (drag) place(tmp, box4(drag, pos(ev))); };
    function end(ev) {
      if (!drag) return;
      var a = box4(drag, pos(ev)); drag = null; tmp.remove();
      if (a[2] >= 0.03 && a[3] >= 0.03) { st.r.push(a); emit(); }
      paint();
    }
    stage.onpointerup = end;
    stage.onpointercancel = function () { drag = null; tmp.remove(); };
    bh.onclick = function () { st.mode = 'h'; paint(); emit(); };
    bk.onclick = function () { st.mode = 'k'; paint(); emit(); };
    paint();
    return { value: function () { return str(st.mode, st.r); } };
  }
  return { parse: parse, str: str, draw: draw, editor: editor };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = MASK;
