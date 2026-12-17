const $ = (s, r = document) => r.querySelector(s);
const pageEl = $('#page'), homeEl = $('#home'), stage = $('.stage');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const course = (from) => `https://alexsaveliev.ru/lovushki?utm_source=chemodan&utm_medium=leadmagnet&utm_campaign=klyuch&utm_content=${from}`;
function eventKey(key) { window.dataLayer = window.dataLayer || []; window.dataLayer.push({ event: 'case_' + key }); }
document.addEventListener('click', (e) => { if (e.target.closest('a[href^="https://alexsaveliev"]')) eventKey('course'); });

// Что уже открыто: помним на этом телефоне
const store = { done: [], mute: false };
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
const cache = {}, words = {};
let mood = 0, talk = null;
function quiet() { if (talk) { try { talk.stop(); } catch (e) {} talk = null; } }
async function speakUp(n, t) {
  if (!ac || store.mute) return;
  try {
    if (!words[n]) words[n] = fetch(FX[n] + '.mp3').then((r) => r.arrayBuffer()).then((b) => new Promise((y, x) => ac.decodeAudioData(b, y, x)));
    const b = await words[n];
    if (t !== mood || store.mute) return;
    quiet(); talk = ac.createBufferSource(); talk.buffer = b; talk.connect(ac.destination); talk.start();
  } catch (e) { delete words[n]; }
}
const clip = (n) => cache[n] || (cache[n] = fetch(FX[n] + '.webp').then((r) => { if (!r.ok) throw 0; return r.blob(); }).catch((e) => { delete cache[n]; throw e; }));
const ring = () => '<div class="face-ring"><img src="idle.webp" alt="Дедушка"></div>';
function hush() { mood++; quiet(); }
// Новый кадр плавно проступает поверх старого
function react(name, speak) {
  const box = $('.face-ring', pageEl), t = ++mood;
  if (!box) return;
  quiet();
  clip(name).then((blob) => {
    if (t !== mood) return;
    const url = URL.createObjectURL(blob), img = new Image();
    img.alt = ''; img.style.opacity = 0;
    img.onload = () => {
      if (t !== mood) return;
      box.append(img); img.offsetWidth; img.style.opacity = 1;
      if (speak) speakUp(name, t);
      setTimeout(() => { while (box.children.length > 1 && box.firstChild !== img) box.firstChild.remove(); }, 320);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    };
    img.src = url;
  }).catch(() => {});
}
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

// ---------- Урок: доска, реплика и одна кнопка ----------
// В реальном времени ходит только по нажатию: никакой автопрокрутки.
let live = 0;
function lesson({ name, right, side, pre = '', steps, finish, voiceAt = {} }) {
  const token = ++live;
  hush();
  pageEl.innerHTML = `<div class="lesson-h"><h2>${name}</h2><span>${right}</span></div><div class="prog"><i></i></div>
    <div class="board-w"><div class="board"></div></div><div class="say">${ring()}<div class="bubble" aria-live="polite"></div></div>
    <div class="ctrl"><button class="btn alt" id="prev">Назад</button><button class="btn" id="next">Дальше</button></div><div id="tail"></div>`;
  scrollTo(0, 0);
  const board = new Board($('.board'), side), bubble = $('.bubble'), next = $('#next'), prev = $('#prev');
  // Позиции перед каждым шагом, чтобы можно было вернуться
  const pos = []; let s = after(pre), ply = pre ? pre.split(' ').length : 0, last = null;
  if (pre) { const p = pre.split(' '); last = Chess.san(after(p.slice(0, -1).join(' ')), p[p.length - 1]); }
  for (const st of steps) {
    pos.push({ s, ply, last });
    for (const t of (st.ask || st.m).split(' ')) { last = Chess.san(s, t); s = Chess.play(s, last); ply++; }
  }
  board.set(pos[0].s, pos[0].last);
  let n = -1, busy = false, solved = true, miss = 0, hints = 0;
  const alive = () => token === live;
  const write = (html, cls = '') => { bubble.className = 'bubble ' + cls; bubble.innerHTML = html; };
  const ui = () => {
    prev.disabled = n <= 0 || busy;
    next.disabled = busy;
    next.textContent = !solved ? (hints ? 'Показать ход' : 'Подсказка') : n === steps.length - 1 ? (more() ? finish.ask : finish.label) : 'Дальше';
    next.classList.toggle('alt', !solved);
    $('.prog i').style.width = ((n + (solved ? 1 : .5)) / steps.length) * 100 + '%';
  };
  async function open(i) {
    n = i; busy = true; miss = hints = 0;
    const st = steps[i];
    $('#tail').innerHTML = '';
    if (st.ask) {
      solved = false; busy = false;
      write(`<b>${st.t}</b>`); board.ask(answer); ui();
      return;
    }
    solved = true; board.ask(null);
    const moves = st.m.split(' ');
    write(`<div class="nota">${nota(moves, pos[i].ply)}</div>${st.t}`); ui();
    if (voiceAt[i]) react(voiceAt[i], true);
    for (const t of moves) {
      await sleep(calm ? 60 : 330);
      if (!alive() || n !== i) return;
      board.go(Chess.san(board.state, t));
    }
    await sleep(calm ? 0 : 260);
    if (!alive() || n !== i) return;
    busy = false; ui();
    if (i === steps.length - 1) end();
  }
  function win(m) {
    const st = steps[n];
    board.ask(null); board.go(m); solved = true;
    const final = !steps.slice(n + 1).some((x) => x.ask);
    write(`<div class="nota">${nota([st.ask], pos[n].ply)}</div>${st.ok}`, 'good');
    if (final) setTimeout(() => sound('Confirmation'), 250);
    react('krasivo', final);
    ui();
    if (n === steps.length - 1) end();
  }
  function answer(m) {
    const st = steps[n], same = (t) => { const x = Chess.san(board.state, t); return x.from === m.from && x.to === m.to; };
    if (same(st.ask)) { win(m); return true; }
    const alt = (st.alt || []).some(same);
    board.back(); miss++; sound('Error');
    if (alt) write('Тоже хороший ход! Но у меня припасён другой. Поищи.');
    else { write(miss > 1 ? st.hint : 'Не то. Посмотри на доску ещё раз.', 'bad'); if (miss === 1) react('oy', false); }
    if (miss > 1) { hints = 1; hint(); }
    ui();
    return true;
  }
  function hint() { board.draw([{ orig: Chess.name(Chess.san(board.state, steps[n].ask).from), brush: 'green' }]); }
  let ended = false;
  function end() { if (!ended) { ended = true; finish.done && finish.done(); } }
  const more = () => finish.tail && !$('#tail').innerHTML;
  function tail() {
    $('#tail').innerHTML = finish.tail; ui();
    setTimeout(() => alive() && $('#tail').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'end' }), 60);
  }
  next.onclick = () => {
    if (busy) return;
    if (!solved) {
      if (!hints) { hints = 1; write(steps[n].hint); hint(); ui(); return; }
      win(Chess.san(board.state, steps[n].ask)); return;
    }
    if (n === steps.length - 1) return more() ? tail() : finish.next();
    open(n + 1);
  };
  prev.onclick = () => {
    if (busy || n < 1) return;
    board.set(pos[n - 1].s, pos[n - 1].last); open(n - 1);
  };
  open(0);
}

// ---------- Карточки ----------
const courseCard = (from, h, t, b) => `<div class="course"><h3>${h}</h3><p>${t}</p><a class="btn" target="_blank" rel="noopener" href="${course(from)}">${b}</a><small>Автор: Александр Савельев, КМС, 2600 на Lichess</small></div>`;
const title = (e, h, t) => `<div class="title"><span class="eyebrow">${e}</span><h2>${h}</h2><p>${t}</p></div>`;
function screen(html) { live++; hush(); pageEl.innerHTML = html; scrollTo(0, 0); }
function finishScreen({ h, t, card, again, nextId, mood: m = 'ha' }) {
  screen(`<div class="finish">${ring()}<h2>${h}</h2><p>${t}</p></div>${card}<button class="btn alt" id="nx">${nextId === undefined ? 'Вернуться в чемоданчик' : 'Дальше в чемоданчике: ' + ITEMS[nextId].name}</button><button class="link" id="ag">${again[0]}</button>`);
  $('#nx').onclick = () => nextId === undefined ? closeItem() : openItem(nextId);
  $('#ag').onclick = again[1];
  react(m, true);
}

// ---------- Тетрадь ----------
function notebook() {
  screen(title('Тетрадь дедушки', 'Пять ловушек <em>на каждый день</em>', 'Каждую поставишь своими руками. И узнаешь, как самому не попасться.') +
    `<div class="sheet">${TRAPS.map((x, i) => `<button class="row ${did('trap' + i) ? 'done' : ''}" data-i="${i}"><b>${x.name}</b><p>${x.lead}</p><small>${x.side === 'w' ? 'За белых' : 'За чёрных'} · ${x.tag}</small><i>${did('trap' + i) ? '✓' : i + 1}</i></button>`).join('')}</div>` +
    courseCard('notebook', 'В тетради 5 ловушек. В курсе 41', 'Мат в первые ходы, удары по f7, наказание за жадность. Каждую ставишь сам, а потом защищаешься от неё.', 'Посмотреть все 41'));
  pageEl.querySelectorAll('.row').forEach((b) => (b.onclick = () => trap(+b.dataset.i)));
}
function trap(i) {
  const x = TRAPS[i];
  lesson({
    ...x, right: `${i + 1} из 5 · ${x.side === 'w' ? 'за белых' : 'за чёрных'}`, voiceAt: i === 0 ? { 2: 'tss' } : {},
    finish: {
      ask: 'Как не попасться самому?', label: i < 4 ? 'Следующая ловушка' : 'Закрыть тетрадь',
      tail: `<div class="save"><b>Как не попасться самому</b>${x.save}</div>`,
      done: () => { done('trap' + i); if (TRAPS.every((_, j) => did('trap' + j))) done('0'); },
      next: () => i < 4 ? trap(i + 1) : finishScreen({
        h: 'Тетрадь твоя', t: 'Завтра ты вспомнишь две ловушки из пяти. Это нормально: за один раз рука не запоминает.', nextId: 1, again: ['Открыть оглавление', notebook],
        card: courseCard('notebook_end', 'Чтобы ход находился сам', 'В курсе каждую ловушку проходишь четыре раза: смотришь, ставишь, защищаешься, повторяешь по памяти. Всего их 41.', 'Забрать 41 ловушку за 990 ₽'),
      }),
    },
  });
}

// ---------- Ферзь ----------
function hunt(i = 0) {
  const x = HUNT[i];
  if (i === 0 && !hunt.seen) {
    hunt.seen = true;
    screen(title('Золотой ферзь', 'Охота <em>на ферзя</em>', 'Пять позиций из дебюта. В каждой соперник только что ошибся. Забери ферзя.') + `<div class="say">${ring()}<div class="bubble">Подсказка на все пять: ищи ход с шахом. Или связку.</div></div><button class="btn" id="go">Начать охоту</button>`);
    $('#go').onclick = () => hunt(0);
    react('smotri', false);
    return;
  }
  lesson({
    ...x, right: `${i + 1} из 5 · ${x.side === 'w' ? 'за белых' : 'за чёрных'}`,
    finish: {
      label: i < 4 ? 'Следующий ферзь' : 'Итоги охоты',
      done: () => { if (i === 4) done('1'); },
      next: () => i < 4 ? hunt(i + 1) : finishScreen({
        h: 'Пять ферзей. Неплохо!', t: 'Заметил? Каждый раз соперник думал, что выигрывает пешку или спасает фигуру.', nextId: 2, again: ['Поохотиться ещё раз', () => hunt(0)],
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
    <a class="btn alt" target="_blank" rel="noopener" href="map.png" download="Карта-дебютов.png">Сохранить карту картинкой</a>` +
    courseCard('map', 'Дебют выбрал. А капканы на нём видишь?', 'В курсе 41 место, где соперник ошибается чаще всего. Со статистикой Lichess по каждому.', 'Показать ловушки курса'));
  const fill = () => {
    pageEl.querySelectorAll('.tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.t === tab); b.ariaSelected = b.dataset.t === tab; });
    $('.map').innerHTML = OPENINGS.map((x, i) => x.group !== tab ? '' : `<button data-i="${i}">${mini(after(x.steps.map((y) => y.m).join(' ')), x.side)}<span><b>${x.name}</b><small>${x.who}${did('op' + i) ? ' · ✓' : ''}</small><p>${x.plan[0]}</p></span></button>`).join('');
    $('.map').querySelectorAll('button').forEach((b) => (b.onclick = () => opening(+b.dataset.i)));
  };
  pageEl.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => { tab = b.dataset.t; fill(); }));
  fill();
}
function opening(i) {
  const x = OPENINGS[i];
  lesson({
    ...x, right: x.side === 'w' ? 'за белых' : 'за чёрных',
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
    <div class="say">${ring()}<div class="bubble">Садись поудобнее. Листай сам, я буду рассказывать шёпотом.</div></div><button class="btn" id="go">Погасить свет</button>`);
  react('tss', false);
  $('#go').onclick = () => lesson({
    ...FILM, name: 'Партия в опере', right: 'Париж, 1858',
    finish: {
      label: 'Финальные титры', done: () => done('4'),
      next: () => finishScreen({
        h: 'Браво!', t: 'Морфи отдал коня, ладью и ферзя. Но партию он выиграл раньше: соперники ошиблись уже в дебюте.', nextId: 5, mood: 'krasivo', again: ['Посмотреть ещё раз', film],
        card: courseCard('film_end', 'Морфи рядом не будет. Будет ловушка', 'Красиво выигрывают на ошибках в дебюте. В курсе собраны те, которые соперники делают чаще всего.', 'Забрать 41 ловушку за 990 ₽'),
      }),
    },
  });
}

// ---------- Письмо ----------
function letter() {
  screen(`<article class="letter"><h2>Друг мой,</h2>
    <p>чемоданчик я собирал для тех, кому надоело проигрывать за десять ходов. Обидно ведь: сел играть, а играть уже нечем.</p>
    <p>Ты видел мои ловушки. Но увидеть мало. В партии никто не скажет: «Стой, сейчас можно выиграть ферзя». Ход надо узнать самому, за пару секунд.</p>
    <p>Этому учит Александр Савельев. Я ему доверяю, и вот почему:</p>
    <div class="facts"><div><b>КМС</b>кандидат в мастера спорта по шахматам</div><div><b>2600</b>рейтинг на Lichess</div><div><b>25 лет</b>в шахматах</div><div><b>5000+</b>уроков провёл, учит взрослых</div></div>
    <p>Он посмотрел, где люди чаще всего ошибаются на Lichess, и собрал 41 ловушку. В них попались <b>22 919 365 раз</b>. Каждую ты пройдёшь четырежды:</p>
    <ol class="four"><li><b>Смотришь</b>, где соперник ошибается и почему</li><li><b>Ставишь</b> ловушку сам, соперник отвечает</li><li><b>Защищаешься</b>: теперь ловят тебя</li><li><b>Повторяешь</b> по памяти, без подсказок</li></ol>
    <p>Скажу честно. Если ты уверенно играешь дебюты на 2000+, многое тебе уже знакомо. А если знаешь, как ходят фигуры, и проигрываешь в начале партии, это для тебя.</p>
    <p>Стоит это 990 ₽. Доступ сразу после оплаты, первый урок можно пройти прямо с телефона.</p>
    <p class="sign">Твой дедушка</p>
    <a class="btn" target="_blank" rel="noopener" href="${course('letter')}">Получить 41 ловушку за 990 ₽</a></article>
    <a class="link" target="_blank" rel="noopener" href="https://t.me/alex_savelievv">Спросить Александра в Telegram</a>`);
  done('5');
}

// ---------- Чемоданчик ----------
const ITEMS = [
  { name: 'Тетрадь', sub: '5 ловушек', key: 'notes', open: notebook },
  { name: 'Ферзь', sub: '5 задач', key: 'queen', open: () => hunt(0) },
  { name: 'Карта', sub: '9 дебютов', key: 'map', open: map },
  { name: 'Дуэль', sub: '3 партии', key: 'duel' },
  { name: 'Кино', sub: 'шедевр 1858', key: 'film', open: film },
  { name: 'Письмо', sub: 'лично тебе', key: 'letter', open: letter },
];
$('.box').innerHTML = ITEMS.map((x, i) => `<button data-i="${i}" tabindex="-1"><i>✓</i><span>${x.name}<small>${x.sub}</small></span></button>`).join('');
$('#homelink').href = course('home');
function refresh() {
  const n = ITEMS.filter((_, i) => did('' + i)).length;
  $('.box').querySelectorAll('button').forEach((b, i) => b.classList.toggle('done', did('' + i)));
  $('#count').textContent = n === 6 ? 'Чемоданчик пройден целиком' : n ? `Пройдено ${n} из 6` : 'Шесть предметов, и все бесплатно';
  $('#hello').textContent = n === 6 ? 'Больше мне прятать нечего. Остальное в курсе.' : n ? 'Продолжай. Тут ещё есть что взять.' : 'Нажми на любой предмет. Я бы начал с тетради.';
}
function openItem(i) {
  live++; hush(); eventKey(ITEMS[i].key);
  homeEl.hidden = true; $('#bar').hidden = false;
  document.body.classList.toggle('cinema', i === 4);
  pageEl.hidden = i === 3; $('#asQuiz').hidden = i !== 3; $('#snd').hidden = i === 3;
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
  opening1 = true; eventKey('open'); wake();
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
  ['tss', 'krasivo', 'smotri'].forEach((n) => clip(n).catch(() => {}));
}
$('#turn').onclick = $('.lid').onclick = unlock;
refresh();
