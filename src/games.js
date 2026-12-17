// Разбор партий с Lichess. Всё считает телефон посетителя: сервера и ключей нет.
// Движка тоже нет: ищем известные ловушки, пропущенный мат в один ход и бесплатно подставленного ферзя.
const Games = (() => {
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
  const key = (s) => Chess.fen(s).split(' ').slice(0, 2).join(' ');
  const uci = (m) => Chess.name(m.from) + Chess.name(m.to) + (m.promo || '');
  const isMate = (s) => Chess.check(s) && !Chess.legal(s).length;

  // Партии приходят строками: одна строка — одна партия
  async function load(nick, max, tick) {
    const url = `https://lichess.org/api/games/user/${encodeURIComponent(nick)}?max=${max}&moves=true&opening=true&perfType=bullet,blitz,rapid,classical,correspondence`;
    const r = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
    if (r.status === 404) throw Error('404');
    if (r.status === 429) throw Error('429');
    if (!r.ok) throw Error('net');
    const out = [], take = (line) => { if (line.trim()) { try { out.push(JSON.parse(line)); } catch (e) {} } };
    if (!r.body || !r.body.getReader) { (await r.text()).split('\n').forEach(take); return out; }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const L = buf.split('\n'); buf = L.pop(); L.forEach(take); tick && tick(out.length);
    }
    take(buf);
    return out;
  }

  // Находки в одной партии за игрока me ('w' или 'b')
  function scan(moves, me) {
    const found = [], T = moves.split(' ').filter(Boolean);
    let s = Chess.start(), prev = null, queenMiss = -9;
    for (let i = 0; i < T.length; i++) {
      let m;
      try { m = Chess.san(s, T[i]); } catch (e) { break; }
      const mine = (s.w ? 'w' : 'b') === me, next = Chess.play(s, m);
      if (mine) {
        // Соперник только что ошибся в известной ловушке: наказал или прошёл мимо?
        const t = prev && i < 34 ? TRAPDB.find((x) => x.who !== me && x.key === key(s)) : null;
        if (t) found.push({ type: t.win.includes(uci(m)) ? 'caught' : 'passed', trap: t, i, win: t.win });
        // Мат в один ход
        const mates = [];
        for (const x of Chess.legal(s)) { const n = Chess.play(s, x); if (Chess.check(n) && !Chess.legal(n).length) mates.push(uci(x)); }
        if (mates.length && !mates.includes(uci(m)) && !isMate(next)) found.push({ type: 'mate', i, win: mates });
        else if (!mates.length && i - queenMiss > 8) {
          // Ферзь под боем у фигуры дешевле
          const q = s.b.indexOf(me === 'w' ? 'q' : 'Q');
          if (q >= 0 && m.to !== q) {
            const win = Chess.legal(s).filter((x) => x.to === q && VAL[s.b[x.from].toLowerCase()] < 9 && safe(Chess.play(s, x), me)).map(uci);
            if (win.length && !laterTook(T, i, next, me)) { found.push({ type: 'queen', i, win }); queenMiss = i; }
          }
        }
        // Сам шагнул в ловушку
        const own = i < 33 ? TRAPDB.find((x) => x.who === me && x.key === key(next)) : null;
        if (own && own.from === key(s)) found.push({ type: 'trap', trap: own, i, win: own.save, hit: i + 1 < T.length && punished(next, T[i + 1], own) });
      }
      prev = s; s = next;
    }
    return found;
  }
  const punished = (s, san, t) => { try { return t.win.includes(uci(Chess.san(s, san))); } catch (e) { return false; } };
  // После взятия ферзя соперник не ставит мат и не бьёт нашего ферзя фигурой дешевле
  function safe(s, me) {
    const own = s.b.indexOf(me === 'w' ? 'Q' : 'q');
    for (const x of Chess.legal(s)) {
      if (x.to === own) return false;
      const n = Chess.play(s, x);
      if (Chess.check(n) && !Chess.legal(n).length) return false;
    }
    return true;
  }
  // Забрал ферзя ходом позже — не считаем за промах
  function laterTook(T, i, s, me) {
    try {
      const a = Chess.san(s, T[i + 1]), s2 = Chess.play(s, a), b = Chess.san(s2, T[i + 2]);
      return (s2.b[b.to] || '').toLowerCase() === 'q';
    } catch (e) { return false; }
  }

  async function analyze(list, nick, tick) {
    const id = nick.toLowerCase(), rep = { n: 0, w: [0, 0, 0], b: [0, 0, 0], first: {}, short: 0, finds: [], caught: 0, count: { mate: 0, queen: 0, trap: 0, passed: 0 } };
    for (let g = 0; g < list.length; g++) {
      const G = list[g], P = G.players || {}, u = (c) => ((P[c] || {}).user || {});
      if (G.variant !== 'standard' || !G.moves) continue;
      const me = (u('white').id || '').toLowerCase() === id ? 'w' : (u('black').id || '').toLowerCase() === id ? 'b' : null;
      const T = G.moves.split(' ');
      if (!me || T.length < 4) continue;
      const res = !G.winner ? 1 : (G.winner === 'white') === (me === 'w') ? 0 : 2; // победа, ничья, поражение
      rep.n++; rep[me][res]++;
      const k = me + (['e4', 'd4'].includes(T[0]) ? T[0] : '*');
      (rep.first[k] = rep.first[k] || [0, 0, 0])[res]++;
      if (res === 2 && T.length <= 40 && ['mate', 'resign'].includes(G.status)) rep.short++;
      const foe = u(me === 'w' ? 'black' : 'white').name || 'компьютер';
      const all = scan(G.moves, me);
      for (const f of all) {
        if (f.type === 'passed' && all.some((x) => x.type === 'mate' && x.i === f.i)) continue; // это тот же мат
        if (f.type === 'caught') { rep.caught++; continue; }
        rep.count[f.type]++;
        rep.finds.push({ ...f, trap: f.trap && { n: f.trap.n, ch: f.trap.ch }, me, res, foe, at: G.createdAt, id: G.id, moves: T.slice(0, f.i).join(' ') });
      }
      if (g % 2 === 0) { tick && tick(g + 1, list.length); await new Promise((r) => setTimeout(r)); }
    }
    // Сначала проигранные партии, потом остальные; не больше двух находок одного вида
    const order = { mate: 0, trap: 1, queen: 2, passed: 3 }, seen = {};
    rep.finds.sort((a, b) => (b.res === 2) - (a.res === 2) || order[a.type] - order[b.type] || b.at - a.at);
    // Из одной партии берём одну находку, чтобы карточки не повторялись
    const games = new Set(), one = rep.finds.filter((f) => !games.has(f.id) && games.add(f.id));
    rep.top = one.filter((f) => { const k = f.type; seen[k] = (seen[k] || 0) + 1; return seen[k] <= 2; }).slice(0, 5);
    for (const f of one) if (rep.top.length < 4 && !rep.top.includes(f)) rep.top.push(f);
    return rep;
  }
  return { load, scan, analyze, uci };
})();
if (typeof module !== 'undefined') module.exports = Games;
