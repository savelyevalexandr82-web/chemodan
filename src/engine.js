// Маленькие правила шахмат: разбор записи ходов и список возможных ходов.
// Клетка = ряд * 8 + вертикаль, a1 = 0. Доска — массив из 64 букв FEN, '' — пусто.
const Chess = (() => {
  const N = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const B = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const R = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const K = [...B, ...R];
  const white = (p) => p !== '' && p === p.toUpperCase();
  const sq = (s) => s.charCodeAt(0) - 97 + (s[1] - 1) * 8;
  const name = (i) => 'abcdefgh'[i & 7] + ((i >> 3) + 1);
  function start() {
    const b = Array(64).fill('');
    [...'RNBQKBNR'].forEach((p, f) => {
      b[f] = p; b[8 + f] = 'P'; b[48 + f] = 'p'; b[56 + f] = p.toLowerCase();
    });
    return { b, w: true, c: 'KQkq', ep: -1 };
  }
  function fromFen(fen) {
    const [rows, w, c, ep] = fen.split(' ');
    const b = Array(64).fill('');
    rows.split('/').forEach((row, r) => {
      let f = 0;
      for (const x of row) if (+x) f += +x; else b[(7 - r) * 8 + f++] = x;
    });
    return { b, w: w === 'w', c, ep: ep === '-' ? -1 : sq(ep) };
  }
  function fen(s) {
    const rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', e = 0;
      for (let f = 0; f < 8; f++) {
        const p = s.b[r * 8 + f];
        if (!p) e++; else { row += (e || '') + p; e = 0; }
      }
      rows.push(row + (e || ''));
    }
    return `${rows.join('/')} ${s.w ? 'w' : 'b'} ${s.c || '-'} ${s.ep < 0 ? '-' : name(s.ep)} 0 1`;
  }
  const step = (i, [df, dr]) => {
    const f = (i & 7) + df, r = (i >> 3) + dr;
    return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f;
  };
  function attacked(b, i, byWhite) {
    const is = (j, ps) => j >= 0 && b[j] && white(b[j]) === byWhite && ps.includes(b[j].toLowerCase());
    for (const d of N) if (is(step(i, d), 'n')) return true;
    for (const d of K) if (is(step(i, d), 'k')) return true;
    for (const df of [1, -1]) if (is(step(i, [df, byWhite ? -1 : 1]), 'p')) return true;
    for (const [dirs, ps] of [[B, 'bq'], [R, 'rq']])
      for (const d of dirs) {
        let j = step(i, d);
        while (j >= 0 && !b[j]) j = step(j, d);
        if (is(j, ps)) return true;
      }
    return false;
  }
  const check = (s) => attacked(s.b, s.b.indexOf(s.w ? 'K' : 'k'), !s.w);
  function pseudo(s) {
    const out = [], { b, w } = s;
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || white(p) !== w) continue;
      const t = p.toLowerCase();
      const add = (j) => {
        if (t === 'p' && (j >> 3 === 7 || j >> 3 === 0)) for (const q of 'qrbn') out.push({ from: i, to: j, promo: q });
        else out.push({ from: i, to: j });
      };
      if (t === 'p') {
        const d = w ? 1 : -1, one = step(i, [0, d]);
        if (one >= 0 && !b[one]) {
          add(one);
          if (i >> 3 === (w ? 1 : 6)) { const two = step(one, [0, d]); if (!b[two]) out.push({ from: i, to: two, dbl: one }); }
        }
        for (const df of [1, -1]) {
          const j = step(i, [df, d]);
          if (j < 0) continue;
          if (b[j] ? white(b[j]) !== w : false) add(j);
          else if (!b[j] && j === s.ep) out.push({ from: i, to: j, ep: j - 8 * d });
        }
      } else if (t === 'n' || t === 'k') {
        for (const d of t === 'n' ? N : K) {
          const j = step(i, d);
          if (j >= 0 && (!b[j] || white(b[j]) !== w)) out.push({ from: i, to: j });
        }
        if (t === 'k' && i === (w ? 4 : 60) && !attacked(b, i, !w)) {
          if (s.c.includes(w ? 'K' : 'k') && !b[i + 1] && !b[i + 2] && !attacked(b, i + 1, !w))
            out.push({ from: i, to: i + 2, rook: [i + 3, i + 1] });
          if (s.c.includes(w ? 'Q' : 'q') && !b[i - 1] && !b[i - 2] && !b[i - 3] && !attacked(b, i - 1, !w))
            out.push({ from: i, to: i - 2, rook: [i - 4, i - 1] });
        }
      } else {
        for (const d of t === 'b' ? B : t === 'r' ? R : K) {
          let j = step(i, d);
          while (j >= 0) {
            if (!b[j]) out.push({ from: i, to: j });
            else { if (white(b[j]) !== w) out.push({ from: i, to: j }); break; }
            j = step(j, d);
          }
        }
      }
    }
    return out;
  }
  function play(s, m) {
    const b = s.b.slice(), p = b[m.from];
    b[m.to] = m.promo ? (s.w ? m.promo.toUpperCase() : m.promo) : p;
    b[m.from] = '';
    if (m.ep !== undefined) b[m.ep] = '';
    if (m.rook) { b[m.rook[1]] = b[m.rook[0]]; b[m.rook[0]] = ''; }
    let c = s.c;
    for (const [i, x] of [[4, 'KQ'], [60, 'kq'], [0, 'Q'], [7, 'K'], [56, 'q'], [63, 'k']])
      if (m.from === i || m.to === i) for (const y of x) c = c.replace(y, '');
    return { b, w: !s.w, c, ep: m.dbl === undefined ? -1 : m.dbl };
  }
  function legal(s) {
    return pseudo(s).filter((m) => {
      const n = play(s, m);
      return !attacked(n.b, n.b.indexOf(s.w ? 'K' : 'k'), !s.w);
    });
  }
  // Ход из записи: e4, Nxf7, O-O, Qh5+, exd5, Nbd7, e8=Q
  function san(s, text) {
    const t = text.replace(/[+#!?]/g, '');
    let l = legal(s);
    if (/^O-O/.test(t)) l = l.filter((m) => m.rook && m.to - m.from === (t === 'O-O' ? 2 : -2));
    else {
      const [, pc, f, r, to, pr] = /^([KQRBN]?)([a-h]?)([1-8]?)x?([a-h][1-8])(?:=([QRBN]))?$/.exec(t);
      l = l.filter((m) => !m.rook && m.to === sq(to) && s.b[m.from].toUpperCase() === (pc || 'P') &&
        (!f || name(m.from)[0] === f) && (!r || name(m.from)[1] === r) && (!m.promo || m.promo.toUpperCase() === (pr || 'Q')));
    }
    if (l.length !== 1) throw Error(`Ход ${text}: подходит ${l.length}`);
    return l[0];
  }
  return { start, fromFen, fen, legal, play, san, check, sq, name, white };
})();
if (typeof module !== 'undefined') module.exports = Chess;
