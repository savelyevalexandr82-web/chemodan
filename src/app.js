const $ = (s, r = document) => r.querySelector(s);
const pageEl = $('#page'), homeEl = $('#home'), stage = $('.stage');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const course = (from) => `https://alexsaveliev.ru/lovushki?utm_source=chemodan&utm_medium=leadmagnet&utm_campaign=klyuch&utm_content=${from}`;
function eventKey(key) { window.dataLayer = window.dataLayer || []; window.dataLayer.push({ event: 'case_' + key }); }
document.addEventListener('click', (e) => { if (e.target.closest('a[href^="https://alexsaveliev"]')) eventKey('course'); });

// Что уже открыто: помним на этом телефоне
const store = { done: [], mute: false, log: {} };
try { Object.assign(store, JSON.parse(localStorage.getItem('chemodan') || '{}')); } catch (e) {}
const keep = () => { try { localStorage.setItem('chemodan', JSON.stringify(store)); } catch (e) {} };
const did = (id) => store.done.includes(id);
function done(id) { if (!did(id)) { store.done.push(id); keep(); eventKey('finish_' + id); } }

// ---------- Звук: тихие щелчки и голос дедушки ----------
let ac;
function wake() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); loadSounds(); } catch (e) {}
}
['pointerdown', 'touchend', 'click'].forEach((e) => document.addEventListener(e, wake, { passive: true }));
function tock(freq = 900, vol = .16, len = .05) {
  if (!ac || store.mute) return;
  try {
    const n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2; g.gain.value = vol;
    s.connect(f).connect(g).connect(ac.destination); s.start();
  } catch (e) {}
}
// Звуки Lichess, те же, что в курсе. Играем через AudioContext: без задержки и на iPhone
const bufs = {};
function loadSounds() {
  if (!ac || bufs.ready) return;
  bufs.ready = true;
  for (const n in SND) {
    const bin = atob(SND[n].split(',')[1]), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    ac.decodeAudioData(u.buffer, (b) => (bufs[n] = b), () => {});
  }
}
function sound(n) {
  if (!ac || store.mute || !bufs[n]) return;
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = bufs[n]; g.gain.value = .7; s.connect(g).connect(ac.destination); s.start();
}
// ---------- Голос ----------
// Файлы лежат в src/voice, имя файла = id реплики. Чего нет, то просто не звучит.
// VOICE — список готовых файлов, его вписывает build.py.
const words = {};
let talk = null, turn = 0;
const hasVoice = (id) => VOICE.includes(id);
const voiceBuf = (id) => words[id] || (words[id] = fetch(voiceUrl(id)).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })
  .then((b) => new Promise((y, n) => ac.decodeAudioData(b, y, n))).catch((e) => { delete words[id]; throw e; }));
function quiet() { turn++; if (talk) { const t = talk; talk = null; try { t.stop(); } catch (e) {} } lips(false); }
// Заранее качаем голос урока, по три файла сразу, чтобы ходы не ждали сеть
let queueNo = 0;
function preload(ids) {
  const my = ++queueNo, L = [...new Set(ids)].filter((id) => id && hasVoice(id) && !words[id]);
  if (!ac || store.mute) return;
  const next = async () => { while (L.length && my === queueNo) { try { await voiceBuf(L.shift()); } catch (e) {} } };
  next(); next(); next();
}
// Сказать реплики по очереди. Обещание выполняется, когда дедушка договорил или его перебили
async function speak(...ids) {
  ids = ids.filter((id) => id && hasVoice(id));
  if (!ids.length || !ac || store.mute) return;
  quiet();
  const my = turn;
  for (const id of ids) {
    let b;
    // Ход без голоса лучше, чем пауза: медленную сеть ждём недолго
    try { b = await Promise.race([voiceBuf(id), sleep(id.startsWith('hod-') ? 1500 : 6000)]); } catch (e) { continue; }
    if (!b && my === turn) continue;
    if (my !== turn) return;
    await new Promise((end) => {
      talk = ac.createBufferSource(); talk.buffer = b; talk.connect(ac.destination);
      talk.onended = end; lips(true); talk.start();
    });
    if (my !== turn) return;
  }
  talk = null; lips(false);
}
// Реплики дуэли приходят готовым текстом: ищем в нём озвученные фразы
function dedSays(html) {
  if (typeof DUEL_LINES === 'undefined') return;
  const t = html.replace(/<[^>]+>/g, '').toLowerCase();
  const hit = Object.entries(DUEL_LINES).map(([id, x]) => [t.indexOf(x.toLowerCase()), id]).filter((x) => x[0] >= 0).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  if (hit.length) speak(...hit); else if (t.trim()) quiet();
}

// ---------- Дедушка ----------
const cache = {};
let mood = 0, rest = 0;
const clip = (n) => cache[n] || (cache[n] = fetch(FX[n]).then((r) => { if (!r.ok) throw 0; return r.blob(); }).catch((e) => { delete cache[n]; throw e; }));
const ded = () => '<div class="ded"><img src="' + FX.idle + '" alt="Дедушка"></div>';
const sayBox = (html) => `<div class="say">${ded()}<div class="bubble" aria-live="polite">${html}</div></div>`;
function hush() { mood++; clearTimeout(rest); quiet(); }
// Новый кадр проступает поверх старого, поэтому рывка нет
function show(src, t) {
  const box = $('.ded', pageEl);
  if (!box) return;
  const img = new Image();
  img.alt = ''; img.style.opacity = 0;
  img.onload = () => {
    if (t !== mood || !box.isConnected) return;
    const old = [...box.children];
    box.append(img); img.offsetWidth; img.style.opacity = 1;
    old.forEach((o) => { o.style.opacity = 0; setTimeout(() => o.remove(), 300); });
  };
  img.src = src;
}
function react(name, hold = 3400) {
  const t = ++mood;
  clearTimeout(rest);
  clip(name).then((blob) => {
    if (t !== mood) return;
    const url = URL.createObjectURL(blob);
    show(url, t); setTimeout(() => URL.revokeObjectURL(url), 9000);
    if (hold) rest = setTimeout(() => { if (t === mood) show(FX.idle, ++mood); }, hold);
  }).catch(() => {});
}
// Пока звучит голос, у дедушки двигаются губы
// Между короткими репликами губы не останавливаем, иначе дедушка дёргается
function lips(on) {
  clearTimeout(lips.off);
  if (on) { if (!lips.on || !$('.ded', pageEl)?.dataset.talk) { lips.on = true; const d = $('.ded', pageEl); if (d) d.dataset.talk = 1; react('talk', 0); } return; }
  if (!lips.on) return;
  lips.off = setTimeout(() => { lips.on = false; const d = $('.ded', pageEl); if (d) { delete d.dataset.talk; show(FX.idle, ++mood); } }, 420);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(); });
const sndIcon = () => { $('#snd').classList.toggle('off', store.mute); $('#snd').ariaLabel = store.mute ? 'Включить звук' : 'Выключить звук'; };
$('#snd').onclick = () => { store.mute = !store.mute; if (store.mute) quiet(); keep(); sndIcon(); };
sndIcon();

// ---------- Доска ----------
const RU = { K: 'Кр', Q: 'Ф', R: 'Л', B: 'С', N: 'К' };
const ru = (s) => s.replace(/O/g, '0').replace(/[KQRBN]/g, (x) => RU[x]);
function nota(moves, ply) {
  return moves.map((m, i) => { const p = ply + i, n = (p >> 1) + 1; return (p % 2 ? (i ? '' : n + '…') : n + '.') + ru(m); }).join(' ');
}
const at = (i, side) => { const f = i & 7, r = i >> 3; return side === 'w' ? [f, 7 - r] : [7 - f, r]; };
const place = (el, i, side) => { const [x, y] = at(i, side); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; };
function mini(state, side) {
  return '<div class="mini">' + state.b.map((p, i) => { if (!p) return ''; const [x, y] = at(i, side); return `<div style="left:${x * 12.5}%;top:${y * 12.5}%">${pieces[p]}</div>`; }).join('') + '</div>';
}
function after(...parts) {
  let s = Chess.start();
  for (const t of parts.join(' ').split(' ').filter(Boolean)) s = Chess.play(s, Chess.san(s, t));
  return s;
}
// Доска Lichess (Chessground) с теми же настройками, что в курсе
class Board {
  constructor(el, side) {
    this.side = side; this.on = null;
    this.cg = Chessground(el, {
      orientation: side === 'w' ? 'white' : 'black', ranksPosition: 'left', animation: { enabled: !calm, duration: 240 },
      highlight: { lastMove: true, check: true }, premovable: { enabled: false }, draggable: { showGhost: true }, drawable: { enabled: false, visible: true },
      movable: { free: false, showDests: true, events: { after: (a, b) => this.moved(a, b) } },
    });
    ['pointerdown', 'touchstart', 'mousedown'].forEach((e) => el.addEventListener(e, () => this.cg.state.dom.bounds.clear(), { capture: true, passive: true }));
  }
  sync(still) {
    const s = this.state, dests = new Map(), color = s.w ? 'white' : 'black';
    if (this.on) for (const m of Chess.legal(s)) { const f = Chess.name(m.from); dests.set(f, [...(dests.get(f) || []), Chess.name(m.to)]); }
    if (still) this.cg.set({ animation: { enabled: false } });
    this.cg.set({ fen: Chess.fen(s).split(' ')[0], turnColor: color, lastMove: this.last ? [Chess.name(this.last.from), Chess.name(this.last.to)] : undefined, check: Chess.check(s) ? color : false, movable: { color: this.on ? color : undefined, dests } });
    if (still) this.cg.set({ animation: { enabled: !calm } });
  }
  set(state, last) { this.state = state; this.last = last; this.on = null; this.draw(); this.sync(true); }
  go(m) {
    const hit = this.state.b[m.to] || m.ep !== undefined;
    this.state = Chess.play(this.state, m); this.last = m; this.on = null; this.draw(); this.sync();
    sound(hit ? 'Capture' : 'Move');
  }
  ask(fn) { this.on = fn; this.sync(); }
  moved(a, b) {
    const m = Chess.legal(this.state).find((x) => Chess.name(x.from) === a && Chess.name(x.to) === b);
    if (m && this.on) this.on(m);
  }
  back() { setTimeout(() => this.sync(), 260); }
  draw(shapes = []) { this.cg.setAutoShapes(shapes); }
}

// ---------- Дедушка наблюдает ----------
// По каждому вопросу помним только первую попытку: потом ответ уже известен.
const watch = { streak: 0, greedy: 0 };
function note(key, rec) { if (key && !store.log[key]) { store.log[key] = rec; keep(); } }
// Что сказать на неверный ход
function wrongLine(m, board, st, ms, miss) {
  const took = !!board.state.b[m.to], need = /[x+#]/.test(st.ask) || !!board.state.b[Chess.san(board.state, st.ask).to];
  if (took && ++watch.greedy > 2) { watch.greedy = 0; return 'ne-to-zhadnost'; }
  if (ms < 2500 && miss === 1) return 'ne-to-speshka';
  if (took) return 'ne-to-vzyatie';
  return need ? 'ne-to-tiho' : 'ne-to';
}
function tally() {
  const L = Object.values(store.log), sum = (f) => L.reduce((a, x) => a + (f(x) || 0), 0), clean = (x) => !x.miss && !x.hint;
  const sac = L.filter((x) => x.sac), other = L.filter((x) => !x.sac), part = (A) => (A.length ? A.filter(clean).length / A.length : 0);
  return { n: L.length, clean: L.filter(clean).length, first: part(L), miss: sum((x) => x.miss), greedy: sum((x) => x.greedy), quick: sum((x) => x.quick), hints: L.filter((x) => x.hint).length, sacN: sac.length, sac: part(sac), other: part(other) };
}
// Характер честно следует из ходов. Меньше шести вопросов — рано судить
function nature() {
  const t = tally();
  if (t.n < 6) return null;
  if (t.first >= .8) return 'ohotnik';
  if (t.greedy >= 3 && t.greedy * 2 >= t.miss) return 'sobiratel';
  if (t.quick >= 3 && t.quick * 2 >= t.miss) return 'molniya';
  if (t.sacN >= 3 && t.sac >= .6 && t.sac >= t.other) return 'romantik';
  if (t.sacN >= 2 && t.sac < t.other || t.hints * 3 >= t.n) return 'strazh';
  return t.first >= .6 ? 'ohotnik' : t.greedy * 2 >= t.miss ? 'sobiratel' : 'strazh';
}

// ---------- Урок: доска, реплика и одна кнопка ----------
// Вперёд только по нажатию. Нажал раньше времени — дедушка не спорит, идём дальше.
let live = 0;
function lesson({ name, right, side, pre = '', steps, finish, vid = '' }) {
  const token = ++live;
  hush();
  pageEl.innerHTML = `<div class="lesson-h"><h2>${name}</h2><span>${right}</span></div><div class="prog"><i></i></div>
    <div class="board-w"><div class="board"></div></div>${sayBox('')}
    <div class="ctrl"><button class="btn alt" id="prev">Назад</button><button class="btn" id="next">Дальше</button></div><div id="tail"></div>`;
  scrollTo(0, 0);
  const board = new Board($('.board'), side), bubble = $('.bubble'), next = $('#next'), prev = $('#prev');
  const uciOf = (m) => Chess.name(m.from) + Chess.name(m.to) + (m.promo || '');
  // Позиции перед каждым шагом, чтобы можно было вернуться
  const pos = []; let s = Chess.start(), ply = 0, last = null;
  for (const t of pre.split(' ').filter(Boolean)) { last = Chess.san(s, t); s = Chess.play(s, last); ply++; }
  for (const st of steps) {
    pos.push({ s, ply, last });
    for (const t of (st.ask || st.m).split(' ')) { last = Chess.san(s, t); s = Chess.play(s, last); ply++; }
  }
  pos.push({ s, ply, last });
  board.set(pos[0].s, pos[0].last);
  let n = -1, busy = false, solved = true, miss = 0, hints = 0, rec, since;
  const alive = () => token === live;
  const write = (html, cls = '') => { bubble.className = 'bubble ' + cls; bubble.innerHTML = html; };
  const line = (id, cls = '') => { write(LINES[id], cls); speak(id); };
  const key = () => vid && `${vid}-${n + 1}`;
  const voice = (kind) => vid && `${vid}-${n + 1}${kind}`;
  const ui = () => {
    prev.disabled = n <= 0;
    pageEl.dataset.busy = busy ? 1 : '';
    next.textContent = !solved ? (hints ? 'Показать ход' : 'Подсказка') : n === steps.length - 1 && !busy ? (more() ? finish.ask : finish.label) : 'Дальше';
    next.classList.toggle('alt', !solved);
    $('.prog i').style.width = ((n + (solved ? 1 : .5)) / steps.length) * 100 + '%';
  };
  async function open(i) {
    n = i; busy = true; miss = hints = 0; quiet();
    const st = steps[i];
    $('#tail').innerHTML = '';
    if (st.ask) {
      solved = false; busy = false; since = Date.now(); rec = { miss: 0, greedy: 0, quick: 0, hint: 0, sac: st.sac || 0 };
      write(`<b>${st.t}</b>`); board.ask(answer); ui(); speak(voice('-vopros'));
      return;
    }
    solved = true; board.ask(null);
    const moves = st.m.split(' ');
    write(`<div class="nota">${nota(moves, pos[i].ply)}</div>${st.t}`); ui();
    for (const t of moves) {
      await sleep(calm ? 60 : vid && hasVoice(moveLine(t).id) && !store.mute ? 130 : 330);
      if (!alive() || n !== i || !busy) return;
      board.go(Chess.san(board.state, t));
      if (vid) await speak(moveLine(t).id);
    }
    await sleep(calm ? 0 : 260);
    if (!alive() || n !== i || !busy) return;
    busy = false; ui(); speak(voice(''));
    if (i === steps.length - 1) end();
  }
  function win(m, shown) {
    const st = steps[n], exact = uciOf(m) === uciOf(Chess.san(board.state, st.ask)), san = exact ? st.ask : '';
    board.ask(null); board.go(m); solved = true;
    note(key(), rec); keep();
    const final = !steps.slice(n + 1).some((x) => x.ask), clean = !rec.miss && !rec.hint;
    watch.streak = clean ? watch.streak + 1 : 0;
    const seen = !vid ? '' : shown ? 'pokazal' : watch.streak === 3 ? 'seriya-3' : watch.streak === 6 ? 'seriya-6' : rec.miss && !rec.hint ? 'so-vtoroy' : '';
    write(`${san ? `<div class="nota">${nota([san], pos[n].ply)}</div>` : ''}${st.ok}${seen ? `<div class="seen">${LINES[seen]}</div>` : ''}`, 'good');
    if (final) setTimeout(() => sound('Confirmation'), hasVoice(voice('-otvet')) && !store.mute ? 0 : 250);
    const id = voice('-otvet');
    if (vid && hasVoice(id)) speak(moveLine(st.ask).id, id, seen); else react(shown ? 'vo' : final ? 'ha' : ['krasivo', 'vo'][n % 2]);
    ui();
    if (n === steps.length - 1) end();
  }
  function answer(m) {
    const st = steps[n], u = uciOf(m), is = (t) => u === uciOf(Chess.san(board.state, t));
    if (is(st.ask) || (st.accept || []).includes(u)) { win(m); return; }
    board.back(); sound('Error');
    if ((st.alt || []).some(is)) { line('tozhe-horosho'); return; }
    const ms = Date.now() - since; since = Date.now();
    miss++; rec.miss++; if (board.state.b[m.to]) rec.greedy++; if (ms < 2500) rec.quick++;
    note(key(), rec); keep();
    if (miss > 1) { hints = rec.hint = 1; write(st.hint, 'bad'); speak(voice('-podskazka')); hint(); } else { line(wrongLine(m, board, st, ms, miss), 'bad'); if (!talk) react(['oy', 'palec', 'priehali'][rec.miss % 3]); }
    ui();
  }
  function hint() { board.draw([{ orig: Chess.name(Chess.san(board.state, steps[n].ask).from), brush: 'green' }]); }
  let ended = false;
  function end() { if (!ended) { ended = true; finish.done && finish.done(); } }
  const more = () => finish.tail && !$('#tail').innerHTML;
  function tail() {
    $('#tail').innerHTML = finish.tail; ui();
    if (vid) { speak(vid + '-zashchita'); if (!talk) react('palec'); }
    setTimeout(() => alive() && $('#tail').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }), 60);
  }
  next.onclick = () => {
    if (!solved) {
      if (!hints) { hints = rec.hint = 1; note(key(), rec); keep(); write(steps[n].hint); speak(voice('-podskazka')); hint(); ui(); return; }
      win(Chess.san(board.state, steps[n].ask), true); return;
    }
    if (busy) { // не дождался показа: ставим итоговую позицию
      busy = false; quiet(); board.set(pos[n + 1].s, pos[n + 1].last);
      if (n === steps.length - 1) { ui(); end(); return; }
    } else if (n === steps.length - 1) return more() ? tail() : finish.next();
    open(n + 1);
  };
  prev.onclick = () => {
    if (n < 1) return;
    busy = false; board.set(pos[n - 1].s, pos[n - 1].last); open(n - 1);
  };
  if (vid) preload(steps.flatMap((st, k) => { const v = `${vid}-${k + 1}`, m = (st.ask || st.m).split(' ').map((x) => moveLine(x).id); return st.ask ? [v + '-vopros', ...m, v + '-otvet', v + '-podskazka'] : [...m, v]; }).concat(vid + '-zashchita', 'ne-to', 'ne-to-vzyatie', 'ne-to-tiho'));
  open(0);
}

// ---------- Карточки ----------
const courseCard = (from, h, t, b) => `<div class="course"><h3>${h}</h3><p>${t}</p><a class="btn" target="_blank" rel="noopener" href="${course(from)}">${b}</a><small>Автор: Александр Савельев, КМС, 2600 на Lichess</small></div>`;
const title = (e, h, t) => `<div class="title"><span class="eyebrow">${e}</span><h2>${h}</h2><p>${t}</p></div>`;
function screen(html) { live++; hush(); pageEl.innerHTML = html; scrollTo(0, 0); }
function finishScreen({ h, line, t, card, again, nextId, mood: m = 'ha' }) {
  screen(`<div class="finish">${ded()}<h2>${h}</h2><p>${t}</p></div>${card}<button class="btn alt" id="nx">Дальше: ${ITEMS[nextId].name.toLowerCase()}</button><button class="link" id="ag">${again[0]}</button>`);
  $('#nx').onclick = () => openItem(nextId);
  $('#ag').onclick = again[1];
  if (hasVoice(line)) speak(line); else react(m, 0);
}
// Окно с картинкой, как сертификат в курсе: поделиться, скачать или удержать пальцем
async function shareImage(src, file, text, head) {
  $('.share')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="share" role="dialog" aria-label="${head}"><div><button class="x" aria-label="Закрыть">✕</button><b>${head}</b><img src="${src}" alt="">
    <button class="btn" data-m="share" hidden>Сохранить или отправить</button><button class="btn alt" data-m="dl">Скачать файл</button><small>Можно и проще: нажми на картинку и удерживай.</small></div></div>`);
  const box = $('.share'), close = () => { box.remove(); removeEventListener('keydown', esc); }, esc = (e) => e.key === 'Escape' && close();
  addEventListener('keydown', esc);
  box.onclick = (e) => e.target === box && close();
  $('.x', box).onclick = close;
  let blob;
  try { blob = await (await fetch(src)).blob(); } catch (e) { $('[data-m=dl]', box).hidden = true; return; }
  const url = URL.createObjectURL(blob);
  $('[data-m=dl]', box).onclick = () => { const a = document.createElement('a'); a.href = url; a.download = file; document.body.append(a); a.click(); a.remove(); };
  const f = new File([blob], file, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    const b = $('[data-m=share]', box); b.hidden = false;
    b.onclick = () => navigator.share({ files: [f], text }).catch(() => {});
  }
}

// ---------- Тетрадь ----------
function notebook() {
  screen(title('Тетрадь дедушки', 'Пять ловушек <em>на каждый день</em>', 'Каждую поставишь своими руками. И узнаешь, как самому не попасться.') +
    `<div class="sheet">${TRAPS.map((x, i) => `<button class="row ${did('trap' + i) ? 'done' : ''}" data-i="${i}"><b>${x.name}</b><p>${x.lead}</p><small>${x.side === 'w' ? 'За белых' : 'За чёрных'} · ${x.tag}</small><i>${did('trap' + i) ? '✓' : i + 1}</i></button>`).join('')}</div>` +
    courseCard('notebook', 'В тетради 5 ловушек. В курсе 41', 'Мат в первые ходы, удары по f7, наказание за жадность. Каждую ставишь сам, а потом защищаешься от неё.', 'Посмотреть все 41'));
  pageEl.querySelectorAll('.row').forEach((b) => (b.onclick = () => trap(+b.dataset.i)));
  speak('tetrad-vstuplenie');
}
function trap(i) {
  const x = TRAPS[i];
  lesson({
    ...x, right: `${i + 1} из 5 · ${x.side === 'w' ? 'за белых' : 'за чёрных'}`, vid: 'tetrad-' + (i + 1),
    finish: {
      ask: 'Как не попасться самому?', label: i < 4 ? 'Следующая ловушка' : 'Закрыть тетрадь',
      tail: `<div class="save"><b>Как не попасться самому</b>${x.save}</div>`,
      done: () => { done('trap' + i); if (TRAPS.every((_, j) => did('trap' + j))) done('0'); },
      next: () => i < 4 ? trap(i + 1) : finishScreen({
        h: 'Тетрадь твоя!', line: 'tetrad-itog', t: 'Завтра ты вспомнишь две ловушки из пяти. Это нормально: за один раз рука не запоминает.', nextId: 1, again: ['Открыть оглавление', notebook],
        card: courseCard('notebook_end', 'Чтобы ход находился сам', 'В курсе каждую ловушку проходишь четыре раза: смотришь, ставишь, защищаешься, повторяешь по памяти. Всего их 41.', 'Забрать 41 ловушку'),
      }),
    },
  });
}

// ---------- Ферзь ----------
function hunt(i = 0) {
  const x = HUNT[i];
  if (i === 0 && !hunt.seen) {
    hunt.seen = true;
    screen(title('Золотой ферзь', 'Охота <em>на ферзя</em>', 'Пять позиций из дебюта. В каждой соперник только что ошибся. Забери ферзя.') + sayBox(LINES['ferz-vstuplenie']) + `<button class="btn" id="go">Начать охоту</button>`);
    $('#go').onclick = () => hunt(0);
    if (hasVoice('ferz-vstuplenie')) speak('ferz-vstuplenie'); else react('smotri');
    return;
  }
  lesson({
    ...x, right: `${i + 1} из 5 · ${x.side === 'w' ? 'за белых' : 'за чёрных'}`, vid: 'ferz-' + (i + 1),
    finish: {
      label: i < 4 ? 'Следующий ферзь' : 'Итоги охоты',
      done: () => { if (i === 4) done('1'); },
      next: () => i < 4 ? hunt(i + 1) : finishScreen({
        h: 'Пять ферзей. Неплохо!', line: 'ferz-itog', t: 'Заметил? Каждый раз соперник думал, что выигрывает пешку или спасает фигуру.', nextId: 2, again: ['Поохотиться ещё раз', () => hunt(0)],
        card: courseCard('queen_end', 'Жадность наказуема', 'Так называется целая глава курса: 9 ловушек на тех, кто берёт всё подряд. А всего глав пять.', 'Посмотреть программу курса'),
      }),
    },
  });
}

// ---------- Карта ----------
let tab = 'w';
function map() {
  const tabs = { w: 'Играю белыми', e: 'Чёрными против e4', d: 'Чёрными против d4' };
  screen(title('Карта дебютов', 'Девять дорог <em>в партию</em>', 'Выбери по одному дебюту для каждого случая. Для начала этого хватит.') +
    `<div class="tabs" role="tablist">${Object.entries(tabs).map(([k, v]) => `<button role="tab" data-t="${k}">${v}</button>`).join('')}</div><div class="map"></div>
    <button class="btn alt" id="savemap">Сохранить карту картинкой</button>` +
    courseCard('map', 'Дебют выбрал. А капканы на нём видишь?', 'В курсе 41 место, где соперник ошибается чаще всего. Со статистикой Lichess по каждому.', 'Показать ловушки курса'));
  const fill = () => {
    pageEl.querySelectorAll('.tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.t === tab); b.ariaSelected = b.dataset.t === tab; });
    $('.map').innerHTML = OPENINGS.map((x, i) => x.group !== tab ? '' : `<button data-i="${i}">${mini(after(x.steps.map((y) => y.m).join(' ')), x.side)}<span><b>${x.name}</b><small>${x.who}${did('op' + i) ? ' · ✓' : ''}</small><p>${x.plan[0]}</p></span></button>`).join('');
    $('.map').querySelectorAll('button').forEach((b) => (b.onclick = () => opening(+b.dataset.i)));
  };
  pageEl.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => { tab = b.dataset.t; fill(); }));
  fill();
  $('#savemap').onclick = () => shareImage('map.png', 'Карта-дебютов.png', 'Карта дебютов дедушки', 'Карта дебютов');
  speak('karta-vstuplenie');
}
function opening(i) {
  const x = OPENINGS[i];
  lesson({
    ...x, right: x.side === 'w' ? 'за белых' : 'за чёрных', vid: 'karta-' + (i + 1),
    finish: {
      ask: 'Что делать дальше?', label: 'К другим дебютам', next: map,
      tail: `<div class="plan"><h3>Что делать дальше</h3><ul>${x.plan.map((p) => `<li>${p}</li>`).join('')}</ul><p><b>Осторожно.</b> ${x.trap}</p></div>`,
      done: () => { done('op' + i); done('2'); },
    },
  });
}

// ---------- Кино ----------
function film() {
  screen(`<div class="reel"><span class="eyebrow">Немое кино · 1858</span><h2>Партия в опере</h2><p>Самая знаменитая короткая партия в истории. Четыре хода в ней сделаешь ты.</p><div class="who"><span>Пол Морфи</span><i>против</i><span>герцога и графа</span></div></div>
    ${sayBox(LINES['kino-vstuplenie'])}<button class="btn" id="go">Погасить свет</button>`);
  if (hasVoice('kino-vstuplenie')) speak('kino-vstuplenie'); else react('tss');
  $('#go').onclick = () => lesson({
    ...FILM, name: 'Партия в опере', right: 'Париж, 1858', vid: 'kino',
    finish: {
      label: 'Финальные титры', done: () => done('4'),
      next: () => finishScreen({
        h: 'Браво!', line: 'kino-itog', t: 'Морфи отдал коня, ладью и ферзя. Но партию он выиграл раньше: соперники ошиблись уже в дебюте.', nextId: 5, mood: 'krasivo', again: ['Посмотреть ещё раз', film],
        card: courseCard('film_end', 'Морфи рядом не будет. Будет ловушка', 'Красиво выигрывают на ошибках в дебюте. В курсе собраны те, которые соперники делают чаще всего.', 'Забрать 41 ловушку'),
      }),
    },
  });
}

// ---------- Характер ----------
const plural = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c);
const pic = (src) => new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
async function natureCard(id) {
  const N = NATURES[id], t = tally(), W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = W; c.height = H;
  try { await document.fonts.load('700 60px Playfair', 'Охотник'); } catch (e) {}
  const head = (s) => `700 ${s}px Playfair, Georgia, serif`, text = (s, b = '') => `${b} ${s}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
  const wrap = (str, l, y, w, lh) => { let row = ''; for (const a of str.split(' ')) { if (row && x.measureText(row + ' ' + a).width > w) { x.fillText(row, l, y); y += lh; row = a; } else row = row ? row + ' ' + a : a; } x.fillText(row, l, y); return y + lh; };
  const g = x.createRadialGradient(760, 420, 40, 640, 560, 1000);
  g.addColorStop(0, '#f8dfae'); g.addColorStop(1, '#fdf4e2'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#c99a45'; x.lineWidth = 4; x.strokeRect(28, 28, W - 56, H - 56);
  const im = await pic(FX['k_' + N.pose]);
  if (im) { x.save(); x.beginPath(); x.rect(30, 30, W - 60, 742); x.clip(); x.drawImage(im, 392, 112, 630, 630 * im.height / im.width); x.restore(); }
  x.fillStyle = '#95602a'; x.font = text(28, '700'); x.fillText('МОЙ ШАХМАТНЫЙ ХАРАКТЕР', 76, 122);
  x.fillStyle = '#842338'; x.font = head(N.name.length > 8 ? 92 : 112); x.fillText(N.name, 70, 250);
  x.fillStyle = '#372012'; x.font = text(34); wrap(`С первой попытки: ${t.clean} из ${t.n} ходов`, 76, 320, 330, 46);
  x.fillStyle = '#fffaf0'; x.strokeStyle = '#dfc594'; x.lineWidth = 3; x.beginPath(); x.rect(60, 770, W - 120, 350); x.fill(); x.stroke();
  x.font = text(28, '700'); x.fillStyle = '#5e6b22'; x.fillText('Сила', 100, 830);
  x.font = text(38); x.fillStyle = '#372012'; wrap(N.plus, 100, 882, W - 200, 48);
  x.font = text(28, '700'); x.fillStyle = '#a5402f'; x.fillText('Слабость', 100, 970);
  x.font = text(38); x.fillStyle = '#372012'; wrap(N.minus, 100, 1022, W - 200, 48);
  x.fillStyle = '#842338'; x.fillRect(60, 1160, W - 120, 126);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = head(46); x.fillText('А ты какой?', W / 2, 1218); x.font = text(28); x.fillText('Напиши Александру Савельеву слово «ключ»', W / 2, 1262);
  return c.toDataURL('image/png');
}
function natureBlock(id) {
  const N = NATURES[id], t = tally();
  return `<section class="nature"><img src="${FX['k_' + N.pose]}" alt=""><div><span class="eyebrow">Твой характер</span><h3>${N.name}</h3><p>${N.say.split('. ').slice(1).join('. ')}</p></div>
    <ul><li class="p"><b>Сила</b>${N.plus}</li><li class="m"><b>Слабость</b>${N.minus}</li></ul><small>Я сужу по ходам: с первой попытки ты нашёл ${t.clean} из ${t.n}.</small><button class="btn alt" id="mycard">Поделиться характером</button></section>`;
}

// ---------- Письмо ----------
// Наблюдения из чемоданчика: где получилось, где споткнулся
function trail() {
  const out = [], at = (pre) => Object.entries(store.log).filter(([k]) => k.startsWith(pre));
  const byLesson = (pre, L) => L.map((x, i) => ({ name: x.name, R: at(`${pre}-${i + 1}-`).map((e) => e[1]) })).filter((x) => x.R.length);
  const ok = (x) => x.R.every((r) => !r.miss && !r.hint), H = byLesson('ferz', HUNT), T = byLesson('tetrad', TRAPS);
  if (H.length) { const a = H.filter(ok).length; out.push(a === H.length ? `Ферзя ты ловишь отлично: ${a} из ${H.length} с первой попытки.` : a ? `Ферзя ты поймал с первой попытки в ${a} из ${plural(H.length, 'позиции', 'позиций', 'позиций')}.` : 'Ферзь от тебя пока ускользает. Это поправимо.'); }
  const worst = [...T, ...H].map((x) => ({ name: x.name, n: x.R.reduce((a, r) => a + r.miss, 0) })).sort((a, b) => b.n - a.n)[0];
  if (worst && worst.n) out.push(`А вот на «${worst.name}» ты споткнулся${worst.n > 1 ? ' ' + plural(worst.n, 'раз', 'раза', 'раз') : ''}.`);
  else if (T.length) out.push(`Из тетради ты поставил ${plural(T.length, 'ловушку', 'ловушки', 'ловушек')} и ни разу не ошибся.`);
  return out;
}
const FOUND = { mate: 'не заметил мат в один ход', queen: 'не забрал ферзя, который стоял под боем', trap: 'попал в ловушку', passed: 'прошёл мимо ловушки, в которую попал соперник' };
const author = () => `<section class="author"><div class="arch"><img src="author.webp" alt="Александр Савельев за шахматной доской"><img class="hi" src="https://static.tildacdn.com/tila3963-3834-4234-b463-386563333835/author-card.webp" alt="" onerror="this.remove()"></div>
  <span class="eyebrow line">Автор курса</span><h3>Александр Савельев</h3><div class="pills"><span>КМС по шахматам</span><span>2600 на Lichess</span><span>25 лет в шахматах</span><span>5 000+ проведённых уроков</span></div>
  <p>В этот курс собрал ловушки, на которых чаще всего проигрывают в реальных партиях, и сделал так, чтобы каждую можно было сыграть самому.</p>
  <a class="tg" target="_blank" rel="noopener" href="https://t.me/alex_savelievv">Задать вопрос в Telegram <i>→</i></a></section>`;
function letter() {
  const id = nature(), N = NATURES[id], tr = trail(), r = store.rep;
  const ch = r && r.ch || (N ? N.ch : 1);
  const games = r ? `<p>Посмотрел я и твои партии, ${plural(r.n, 'штуку', 'штуки', 'штук')}. ${r.top ? `В одной ты ${FOUND[r.top.type]}${r.top.trap ? ` («${r.top.trap.replace(/[«»]/g, '')}»)` : ''}. Бывает. Но больше так не надо.` : 'Грубых ошибок не нашёл, молодец.'}</p>` : '';
  screen(`<div class="envelope" aria-hidden="true"><i class="back"></i><i class="sheetlet"></i><i class="front"></i><i class="flap"></i><i class="wax">${pieces.N}</i></div>
  <article class="letter"><div class="stamp" aria-hidden="true">${pieces.n}<b>ДЕБЮТ</b></div><h2>Друг мой!</h2>
    <p>${LINES[N || tr.length ? 'pismo-nachalo' : 'pismo-malo'].replace('Друг мой! ', '')}</p>
    ${tr.length ? `<p>${tr.join(' ')}</p>` : ''}${N ? natureBlock(id) : tr.length ? '<p class="hintline">Характер пока не разглядел. Поставь ещё пару ловушек и загляни сюда снова.</p>' : ''}${games}
    ${N || r ? `<p class="advice"><b>Мой совет.</b> Начни с ${['', 'первой', 'второй', 'третьей', 'четвёртой', 'пятой'][ch]} главы курса, «${CHAPTERS[ch]}».${N && N.ch === ch ? ` Там тебя ждут «${N.traps.map((x) => x.replace(/[«»]/g, '')).join('», «')}».` : ''}</p>` : ''}
    <p>${LINES['pismo-seredina']}</p></article>
  ${author()}
  <article class="letter end"><p>Он посмотрел, где люди чаще всего ошибаются, и собрал <b>41 ловушку</b>. На Lichess в них попались 22 919 365 раз. Каждую ты пройдёшь четырежды:</p>
    <ol class="four"><li><b>Смотришь</b>, где соперник ошибается</li><li><b>Ставишь</b> ловушку сам</li><li><b>Защищаешься</b>, когда ловят тебя</li><li><b>Повторяешь</b> по памяти</li></ol>
    <p>Скажу честно. Если ты уверенно играешь дебюты на 2000+, многое тебе уже знакомо. А если проигрываешь в начале партии, это для тебя.</p>
    <p class="sign">Жду тебя там,<br>твой дедушка</p><i class="wax" aria-hidden="true">${pieces.N}</i></article>
  <a class="btn" target="_blank" rel="noopener" href="${course('letter')}">Получить 41 ловушку</a>
  ${r ? '' : '<button class="link" id="togames">Дедушка, посмотри мои партии</button>'}`);
  if (N) $('#mycard').onclick = async (e) => { const b = e.target; b.textContent = 'Рисую…'; const src = await natureCard(id); b.textContent = 'Поделиться характером'; shareImage(src, 'Мой-шахматный-характер.png', `Мой шахматный характер: ${N.name}. А ты какой?`, 'Твой характер'); eventKey('nature_share'); };
  if (!r) $('#togames').onclick = () => openGames();
  if (N) eventKey('nature_' + id);
  speak(N || tr.length ? 'pismo-nachalo' : 'pismo-malo', N && 'harakter-' + id, 'pismo-seredina', 'pismo-konec');
  done('5');
}

// ---------- Разбор партий с Lichess ----------
function openGames() {
  live++; hush(); eventKey('games');
  homeEl.hidden = true; $('#bar').hidden = false; pageEl.hidden = false; $('#asQuiz').hidden = true;
  document.body.classList.remove('cinema'); askNick();
}
function askNick(msg = 'partii-vstuplenie', cls = '') {
  screen(title('Твои партии', 'Где ты теряешь <em>очки</em>', 'Посмотрю последние 100 партий и покажу, что исправить.') + sayBox(LINES[msg]) +
    `<form class="nick"><label for="nick">Твой ник на Lichess</label><input id="nick" maxlength="80" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="например, petya1982" value="${store.nick || ''}"><button class="btn">Посмотри, дедушка</button></form><p class="small">Пароль не нужен: партии на Lichess открыты всем. Я их никуда не отправляю.</p>`);
  if (cls) $('.bubble').classList.add(cls);
  if (hasVoice(msg)) speak(msg); else react(cls ? 'pochemu' : 'hm');
  $('.nick').onsubmit = (e) => {
    e.preventDefault();
    const v = $('#nick').value.trim().replace(/^.*lichess\.org\/@\//i, '').replace(/[/?#@].*$/, '');
    if (!/^[\w-]{2,30}$/.test(v)) { $('.bubble').innerHTML = LINES['partii-net']; $('.bubble').classList.add('bad'); react('pochemu'); return; }
    look(v);
  };
}
async function look(nick) {
  screen(title('Твои партии', 'Смотрю, <em>смотрю…</em>', '') + sayBox(LINES['partii-smotryu']) + '<div class="prog big"><i></i></div><p class="small" id="stat">Открываю партии</p>');
  const token = live, bar = (v, t) => { if (token !== live) return; $('.prog i').style.width = v * 100 + '%'; $('#stat').textContent = t; };
  speak('partii-smotryu'); if (!talk) react('hm', 0);
  const t0 = Date.now();
  let rep;
  try {
    const list = await Games.load(nick, 100, (n) => bar(n / 200, 'Открыл ' + plural(n, 'партию', 'партии', 'партий')));
    if (token !== live) return;
    rep = await Games.analyze(list, nick, (i, n) => bar(.5 + i / n / 2, `Смотрю партию ${i} из ${n}`));
  } catch (e) {
    if (token !== live) return;
    return askNick(e.message === '404' ? 'partii-net' : 'partii-svyaz', 'bad');
  }
  await sleep(Math.max(0, 1800 - (Date.now() - t0)));
  if (token !== live) return;
  store.nick = nick;
  if (rep.n < 5) { keep(); return askNick('partii-malo', 'bad'); }
  const f = rep.top[0];
  const ch = !f ? 4 : f.trap ? f.trap.ch : f.type === 'mate' ? 1 : 4;
  store.rep = { n: rep.n, ch, top: f ? { type: f.type, trap: f.trap && f.trap.n } : null }; keep();
  look.rep = rep; report();
}
const WHERE = { we4: 'белыми с ходом e4', wd4: 'белыми с ходом d4', 'w*': 'белыми с необычным первым ходом', be4: 'чёрными против e4', bd4: 'чёрными против d4', 'b*': 'чёрными против редких первых ходов' };
function report() {
  const R = look.rep, pct = (a) => { const n = a[0] + a[1] + a[2]; return n ? Math.round((a[0] + a[1] / 2) / n * 100) + '%' : '—'; };
  const G = Object.entries(R.first).map(([k, a]) => ({ k, a, n: a[0] + a[1] + a[2], p: (a[0] + a[1] / 2) / (a[0] + a[1] + a[2]) })).filter((x) => x.n >= 8).sort((x, y) => x.p - y.p);
  const bad = G[0], good = G[G.length - 1];
  const day = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const what = (f) => f.type === 'mate' ? ['Мат в один ход', 'Он был на доске, а ты сыграл иначе.'] : f.type === 'queen' ? ['Бесплатный ферзь', 'Соперник подставил ферзя, а ты прошёл мимо.'] : f.type === 'trap' ? [f.trap.n, f.hit ? 'Ты попался, и соперник это заметил.' : 'Ты попался. Повезло: соперник не заметил.'] : [f.trap.n, 'Соперник попался в ловушку, а ты его отпустил.'];
  const tot = [['mate', 'мат в один ход не замечен', R.count.mate], ['queen', 'ферзь соперника не взят', R.count.queen], ['trap', 'попал в ловушку', R.count.trap], ['passed', 'отпустил соперника', R.count.passed]].filter((x) => x[2]);
  const line = R.top.length ? 'partii-nashel' : 'partii-chisto', first = R.top[0], ch = store.rep.ch;
  screen(title('Твои партии', `${store.nick}, <em>вот что вижу</em>`, `Посмотрел ${plural(R.n, 'партию', 'партии', 'партий')}.`) + sayBox(LINES[line]) +
    `<div class="nums"><div><b>${pct(R.w)}</b>очков белыми</div><div><b>${pct(R.b)}</b>очков чёрными</div><div><b>${R.short}</b>${plural(R.short, 'разгром', 'разгрома', 'разгромов').replace(/^\d+ /, '')} до 20-го хода</div></div>
    ${bad ? `<p class="plan">${bad.p < .5 ? `<b>Слабее всего ты играешь ${WHERE[bad.k]}:</b> ${plural(bad.a[0], 'победа', 'победы', 'побед')} и ${plural(bad.a[2], 'поражение', 'поражения', 'поражений')}.` : `<b>Увереннее всего ты играешь ${WHERE[good.k]}:</b> ${plural(good.a[0], 'победа', 'победы', 'побед')} и ${plural(good.a[2], 'поражение', 'поражения', 'поражений')}.`}</p>` : ''}
    ${R.top.length ? `<h3 class="sub">Исправь сейчас</h3><div class="finds">${R.top.map((f, i) => `<button data-i="${i}">${mini(after(f.moves), f.me)}<span><b>${what(f)[0]}</b><p>${what(f)[1]}</p><small>${day(f.at)}, против ${f.foe.replace(/[<>&]/g, '')}${f.fixed ? ' · исправлено ✓' : ''}</small></span></button>`).join('')}</div>` : ''}
    ${tot.length ? `<p class="small">Всего за ${plural(R.n, 'партию', 'партии', 'партий')}: ${tot.map((x) => `${x[1]} — ${plural(x[2], 'раз', 'раза', 'раз')}`).join(', ')}.</p>` : ''}` +
    courseCard('games', first ? `Тебе нужна глава «${CHAPTERS[ch]}»` : 'Проверь себя на ловушках', first ? 'Я сужу по твоим партиям. В курсе ты отработаешь такие позиции на доске, пока рука не запомнит.' : 'В курсе 41 ловушка: ставишь сам и учишься не попадаться.', 'Посмотреть курс') +
    '<button class="btn alt" id="toletter">Дедушка напишет тебе письмо</button><button class="link" id="other">Посмотреть другой ник</button>');
  if (hasVoice(line)) speak(line); else react(R.top.length ? 'smotri' : 'vo');
  pageEl.querySelectorAll('.finds button').forEach((b) => (b.onclick = () => fix(+b.dataset.i)));
  $('#toletter').onclick = () => openItem(5);
  $('#other').onclick = () => askNick();
}
function fix(i) {
  const f = look.rep.top[i], T = f.moves.split(' '), s = after(f.moves), best = Chess.legal(s).find((m) => Games.uci(m) === f.win[0]);
  const toSan = (m) => { // короткая запись хода для подсказки
    const p = s.b[m.from].toUpperCase(), n = Chess.play(s, m), end = Chess.check(n) ? (Chess.legal(n).length ? '+' : '#') : '';
    if (m.rook) return (m.to > m.from ? 'O-O' : 'O-O-O') + end;
    return (p === 'P' ? (s.b[m.to] || m.ep !== undefined ? Chess.name(m.from)[0] : '') : p + Chess.name(m.from)) + (s.b[m.to] || m.ep !== undefined ? 'x' : '') + Chess.name(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '') + end;
  };
  const Q = { mate: ['Здесь был мат в один ход. Найди его.', 'Перебери все шахи. Один из них последний.', 'Мат! Вот чем надо было закончить.'], queen: ['Ферзь соперника под боем. Забери его.', 'Посмотри, какая твоя фигура до него достаёт.', 'Ферзь твой!'], trap: ['В партии ты здесь попался. Сыграй надёжнее.', 'Ищи ход, который убирает угрозу или спокойно выводит фигуру.', 'Вот это ход. Ловушка не сработала.'], passed: ['Соперник попался в ловушку. Накажи его.', 'Ищи шах или неожиданный удар.', 'Вот оно, наказание!'] }[f.type];
  lesson({
    name: f.type === 'mate' ? 'Мат в один ход' : f.type === 'queen' ? 'Забери ферзя' : f.trap.n.length > 20 ? 'Ловушка' : f.trap.n, right: f.me === 'w' ? 'ты за белых' : 'ты за чёрных', side: f.me,
    pre: T.slice(0, -1).join(' '),
    steps: [{ m: T[T.length - 1], t: `Твоя партия против ${f.foe.replace(/[<>&]/g, '')}. Соперник сыграл так.` }, { ask: toSan(best), accept: f.win, t: Q[0], hint: Q[1], ok: `${Q[2]} ${LINES['partii-ispravil']}` }],
    finish: { label: 'К моим партиям', done: () => { f.fixed = 1; eventKey('games_fixed'); }, next: report },
  });
}

// ---------- Чемоданчик ----------
const ITEMS = [
  { name: 'Тетрадь', sub: '5 ловушек', key: 'notes', open: notebook },
  { name: 'Ферзь', sub: '5 задач', key: 'queen', open: () => hunt(0) },
  { name: 'Карта', sub: '9 дебютов', key: 'map', open: map },
  { name: 'Дуэль', sub: 'поставь 3 мата', key: 'duel' },
  { name: 'Кино', sub: 'шедевр 1858', key: 'film', open: film },
  { name: 'Письмо', sub: 'лично тебе', key: 'letter', open: letter },
];
$('.box').innerHTML = ITEMS.map((x, i) => `<button data-i="${i}" tabindex="-1"><i>✓</i><span>${x.name}<small>${x.sub}</small></span></button>`).join('');
$('#homelink').href = course('home');
$('#mygames').onclick = openGames;
function refresh() {
  const n = ITEMS.filter((_, i) => did('' + i)).length;
  $('.box').querySelectorAll('button').forEach((b, i) => b.classList.toggle('done', did('' + i)));
  $('#hello').textContent = n === 6 ? 'Больше мне прятать нечего. Остальное в курсе.' : n ? `Открыто ${n} из 6. Тут ещё есть что взять.` : 'Нажми на любой предмет. Я бы начал с тетради.';
}
function openItem(i) {
  live++; hush(); eventKey(ITEMS[i].key);
  homeEl.hidden = true; $('#bar').hidden = false;
  document.body.classList.toggle('cinema', i === 4);
  pageEl.hidden = i === 3; $('#asQuiz').hidden = i !== 3;
  scrollTo(0, 0);
  if (i === 3) done('3'); else ITEMS[i].open();
}
function closeItem() {
  live++; hush();
  homeEl.hidden = false; stage.classList.remove('zoom'); document.body.classList.remove('cinema');
  for (const s of ['#page', '#bar', '#asQuiz']) $(s).hidden = true;
  pageEl.innerHTML = ''; refresh(); scrollTo(0, 0);
}
$('#back').onclick = closeItem;
$('.box').onclick = async (e) => {
  const b = e.target.closest('button');
  if (!b || stage.classList.contains('zoom')) return;
  const i = +b.dataset.i;
  tock(500, .15, .07);
  stage.style.transformOrigin = `${[18, 50, 82][i % 3]}% ${i < 3 ? 26 : 74}%`;
  stage.classList.add('zoom');
  await sleep(calm ? 0 : 380);
  openItem(i);
};

// Ключ → замок → крышка → свет
let opening1 = false;
async function unlock() {
  if (opening1) return;
  opening1 = true; eventKey('open'); wake(); preload(['otkrytie', 'tetrad-vstuplenie', 'ferz-vstuplenie', 'kino-vstuplenie']);
  const key = $('.key'), lid = $('.lid'), glow = $('.glow');
  const play = (el, frames, opt) => el.animate ? el.animate(frames, { fill: 'forwards', ...opt }).finished.catch(() => {}) : sleep(0);
  if (!calm && key.animate) {
    const from = getComputedStyle(key).transform; key.style.animation = 'none';
    await play(key, [{ transform: from }, { transform: 'translate(0%,12%) rotate(0deg)' }], { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)' });
    // Бородка уходит в скважину
    await play(key, [{ transform: 'translate(0%,12%) rotate(0deg) scale(1,1)' }, { transform: 'translate(0%,-9%) rotate(0deg) scale(.92,.62)' }], { duration: 260, easing: 'ease-in' });
    tock(1500, .16, .03); await sleep(130);
    await play(key, [{ transform: 'translate(0%,-9%) rotate(0deg) scale(.92,.62)' }, { transform: 'translate(0%,-9%) rotate(96deg) scale(.92,.62)' }, { transform: 'translate(0%,-9%) rotate(88deg) scale(.92,.62)' }], { duration: 560, easing: 'cubic-bezier(.5,0,.3,1)' });
    tock(700, .3, .06); setTimeout(() => tock(420, .24, .09), 70);
    await sleep(200);
    play(key, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 });
    for (let i = 0; i < 26; i++) {
      const s = document.createElement('div'), a = Math.random() * 6.28, r = 60 + Math.random() * 170;
      s.className = 'spark'; stage.append(s);
      play(s, [{ opacity: 0, transform: 'translate(0,0) scale(.4)' }, { opacity: 1, offset: .25 }, { opacity: 0, transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r - 50}px) scale(${.5 + Math.random()})` }], { duration: 1100 + Math.random() * 900, delay: 260 + Math.random() * 350, easing: 'cubic-bezier(.1,.6,.4,1)' }).then(() => s.remove());
    }
    homeEl.classList.add('opening');
    play(glow, [{ opacity: 1 }, { opacity: .9, offset: .35 }, { opacity: 0 }], { duration: 1900, easing: 'ease-in-out' });
    await play(lid, [{ transform: 'rotateX(0deg)', opacity: 1 }, { transform: 'rotateX(86deg)', opacity: 1, offset: .9 }, { transform: 'rotateX(93deg)', opacity: 0 }], { duration: 1150, easing: 'cubic-bezier(.45,0,.35,1)' });
  }
  homeEl.classList.add('open'); refresh();
  $('.box').querySelectorAll('button').forEach((b) => (b.tabIndex = 0));
  ['talk', 'krasivo', 'oy', 'vo'].forEach((n) => clip(n).catch(() => {}));
  speak('otkrytie');
}
$('#turn').onclick = $('.lid').onclick = unlock;
refresh();

// Полный список реплик для ТЗ на озвучку: tools/voice.py
function voiceLines() {
  const out = [], add = (id, text, where, how) => { if (!out.some((x) => x.id === id)) out.push({ id, text, where, how }); };
  const walk = (vid, x, where) => {
    x.steps.forEach((st, k) => {
      const v = `${vid}-${k + 1}`;
      if (st.ask) { add(v + '-vopros', st.t, where, 'вопрос'); add(v + '-podskazka', st.hint, where, 'подсказка'); add(v + '-otvet', st.ok, where, 'верный ход'); } else add(v, st.t, where, 'рассказ');
    });
    if (x.save) add(vid + '-zashchita', x.save, where, 'совет');
  };
  for (const [id, t] of Object.entries(LINES)) add(id, t, 'Общие реплики', '');
  for (const [id, N] of Object.entries(NATURES)) add('harakter-' + id, N.say, 'Характеры', 'рассказ');
  TRAPS.forEach((x, i) => walk('tetrad-' + (i + 1), x, 'Тетрадь. ' + x.name));
  HUNT.forEach((x, i) => walk('ferz-' + (i + 1), x, 'Ферзь. ' + x.name));
  OPENINGS.forEach((x, i) => walk('karta-' + (i + 1), x, 'Карта. ' + x.name));
  walk('kino', FILM, 'Кино. Партия в опере');
  for (const [id, t] of Object.entries(DUEL_LINES)) add(id, t, 'Дуэль', '');
  for (const x of [...TRAPS, ...HUNT, ...OPENINGS, FILM]) for (const st of x.steps) for (const m of (st.ask || st.m).split(' ')) { const v = moveLine(m); add(v.id, v.text, 'Ходы', 'ход'); }
  return out;
}
