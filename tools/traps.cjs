// База ловушек для разбора партий. Запуск: node tools/traps.cjs путь/к/stockfish.js → src/traps.js
// err — ходы до ошибки включительно. win — чем наказать, save — чем сыграть вместо ошибки.
// Списки win и save расширяет Стокфиш: туда попадают все ходы, которые почти не хуже лучшего.
const fs = require('fs'), path = require('path'), C = require('../src/engine.js');
const T = [
  ['Мат дурака', 1, 'f3 e5 g4', 'Qh4#'], ['Мат дурака', 1, 'f4 e5 g4', 'Qh4#'],
  ['Детский мат', 1, 'e4 e5 Bc4 Nc6 Qh5 Nf6', 'Qxf7#'],
  ['Гамбит Фрома', 1, 'f4 e5 fxe5 d6 exd6 Bxd6 Nc3', 'Qh4+'],
  ['Спёртый мат в Каро-Канн', 1, 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6', 'Nd6#'],
  ['Ловушка в защите Оуэна', 1, 'e4 b6 d4 Bb7 Bd3 f5 exf5 Bxg2 Qh5+ g6 fxg6 Nf6', 'gxh7+'],
  ['Защита Дамиано', 1, 'e4 e5 Nf3 f6', 'Nxe5'],
  ['Мат Легаля', 1, 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1', 'Bxf7+'],
  ['Мат Легаля', 1, 'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1', 'Bxf7+'],
  ['Жареная печень', 2, 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5', 'Nxf7'],
  ['Гамбит Стаффорда', 2, 'e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3 Bc5 Bg5', 'Nxe4'],
  ['Гамбит Теннисона', 2, 'e4 d5 Nf3 dxe4 Ng5 Nf6 d3 exd3 Bxd3 h6', 'Nxf7'],
  ['Гамбит Энглунда', 3, 'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3', 'Bb4'],
  ['Ловушка в принятом ферзевом гамбите', 3, 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5', 'Qf3'],
  ['Ловушка Мортимера', 3, 'e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Ne7 Nxe5', 'c6'],
  ['Гамбит Блэкберна', 3, 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5', 'Qg5'],
  ['Ловушка во французской защите', 3, 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4', 'Bb5+'],
  ['«Повторюшка» в русской партии', 4, 'e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6', 'Nc6+'],
  ['Ловушка «Слон»', 4, 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5', 'Nxd5'],
  ['Ловушка Кенингера', 4, 'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4', 'Nd3#'],
  ['Ноев ковчег', 4, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4', 'c5'],
  ['Сибирская ловушка', 4, 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 Qc7 O-O Nf6 Qe2 Ng4 h3', 'Nd4'],
  ['Удочка', 4, 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Ng4 h3 h5 hxg4', 'hxg4'],
  ['Ловушка Ласкера', 4, 'd4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4', 'exf2+'],
  ['Ферзь на прогулке', 4, 'e4 e5 d4 exd4 Qxd4 Nc6 Qc3', 'Bb4'],
];
const uci = (m) => C.name(m.from) + C.name(m.to) + (m.promo || '');
const p = require('child_process').spawn('node', [process.argv[2]]); let buf = '', wait;
p.stdout.on('data', (d) => { buf += d; if (wait && wait[0].test(buf)) { const b = buf; buf = ''; wait[1](b); wait = null; } });
const ask = (c, re) => new Promise((r) => { wait = [re, r]; p.stdin.write(c + '\n'); });
async function top(s, gap) {
  const o = await ask(`position fen ${C.fen(s)}\ngo depth 16`, /bestmove/), best = {};
  for (const l of o.split('\n')) {
    const m = /depth (\d+) .*multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);
    if (m) best[m[2]] = { v: m[3] === 'mate' ? (+m[4] > 0 ? 10000 - m[4] : -10000 - m[4]) : +m[4], u: m[5] };
  }
  const L = Object.values(best), v0 = L[0].v;
  return { v: v0, ok: L.filter((x) => v0 > 9000 ? x.v > 9000 && (v0 < 9999 || x.v === v0) : v0 - x.v <= gap).map((x) => x.u) };
}
(async () => {
  await ask('uci', /uciok/); p.stdin.write('setoption name MultiPV value 8\n');
  const out = [];
  for (const [n, ch, err, win] of T) {
    const M = err.split(' '); let s = C.start(), before;
    for (const t of M) { before = s; s = C.play(s, C.san(s, t)); }
    const e = uci(C.san(before, M[M.length - 1])), w = uci(C.san(s, win));
    const a = await top(before, 60), b = await top(s, 110), drop = a.v + b.v;
    const flag = a.ok.includes(e) ? 'НЕ ОШИБКА' : drop < 90 ? 'слабо' : b.v < 60 ? 'нет выигрыша' : b.ok.includes(w) ? '' : 'наш ход не лучший';
    console.log(flag || 'ok', '|', n, '| было', a.v, 'стало', -b.v, '| наказать', w, b.ok.join(' '), '| спастись', a.ok.join(' '));
    if (flag === 'НЕ ОШИБКА' || flag === 'нет выигрыша' || flag === 'слабо') continue;
    out.push({ n, ch, who: before.w ? 'w' : 'b', from: C.fen(before).split(' ').slice(0, 2).join(' '), key: C.fen(s).split(' ').slice(0, 2).join(' '), win: [...new Set([w, ...b.ok])], save: a.ok });
  }
  fs.writeFileSync(path.join(__dirname, '../src/traps.js'), '// Собрано tools/traps.cjs, руками не править\nconst TRAPDB = ' + JSON.stringify(out) + ';\nif (typeof module !== \'undefined\') module.exports = { TRAPDB };\n');
  console.log('в базе', out.length); p.kill();
})();
