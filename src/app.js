const $=s=>document.querySelector(s),pageEl=$('#page'),names=['Тетрадь','Ферзь','Карта','Дуэль','Кино','Письмо'];
let timer,game,k,selected,practice,active;
const course='<a target="_blank" rel="noopener" href="https://alexsaveliev.ru/lovushki">Посмотреть курс · 41 ловушка за 990 ₽ →</a>';
function eventKey(key){window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:'case_'+key})}
document.addEventListener('click',e=>{if(e.target.closest('a[href^="https"]'))eventKey('course')});
$('.box').innerHTML=names.map((v,i)=>'<button onclick="openItem('+i+')"><span>'+v+'</span></button>').join('');
// Реакции дедушки: анимация с прозрачным фоном и голос. FX — адреса файлов, их подставляет build.py
let sound=true,lastUrl,token=0;const voice=new Audio(),cache={};
function load(n){return cache[n]||(cache[n]=fetch(FX[n]+'.webp').then(r=>{if(!r.ok)throw 0;return r.blob()}).catch(e=>{delete cache[n];throw e}))}
function hush(){token++;voice.pause()}
function react(n){
const img=$('#sage');if(!img)return;const t=++token;
if(sound){voice.src=FX[n]+'.mp3';voice.play().catch(()=>{})}
load(n).then(b=>{if(t!==token)return;const u=URL.createObjectURL(b);img.onload=()=>{if(lastUrl&&lastUrl!==u)URL.revokeObjectURL(lastUrl);lastUrl=u};img.src=u}).catch(()=>{})}
$('#snd').onclick=()=>{sound=!sound;if(!sound)voice.pause();$('#snd').textContent=sound?'🔊':'🔇';$('#snd').ariaLabel=sound?'Выключить звук':'Включить звук'};
// [сюжет][номер хода] — какая реакция звучит
const moods=[{0:'tss',8:'smotri',10:'ha'},{0:'smotri',9:'oy',12:'krasivo'},{0:'tss',10:'krasivo'}];
function homeView(){clearTimeout(timer);hush();$('#snd').hidden=true;$('#home').hidden=false;for(let s of ['#page','#back','#asQuiz'])$(s).hidden=true;scrollTo(0,0)}
function cards(rows){return rows.map(([a,b])=>'<article><b>'+a+'</b>'+b+'</article>').join('')}
function openItem(i){
clearTimeout(timer);hush();active=i;$('#snd').hidden=i!==1&&i!==4;eventKey(['notes','queen','map','duel','film','letter'][i]);$('#home').hidden=true;$('#back').hidden=false;pageEl.hidden=i===3;$('#asQuiz').hidden=i!==3;scrollTo(0,0);
if(i===3)return;
if(i===1||i===4)return play(i===1?0:1);
let body=i===0?'<h2>Три заметки на полях</h2>'+cards([
['01 &nbsp; Ферзь в подарок?','Прежде чем брать, найди все шахи соперника после взятия. В мате Легаля за ферзя отдают короля.'],
['02 &nbsp; Считай до двух','В начале партии поле f7 защищает только король. Если туда смотрят слон и ферзь белых, проверь угрозу мата.'],
['03 &nbsp; Загляни за коня','Если за конём стоит ферзь или ладья, мысленно убери коня. Кого атакует дальнобойная фигура? Так можно заметить вскрытый шах.']])+'<button class="red" onclick="openItem(1)">Увидеть вскрытый шах →</button>':
i===2?'<h2>Карта первых ходов</h2><p>Три маршрута. Если соперник свернул, сначала проверь его угрозу.</p>'+cards([
['Белыми · Итальянская партия','1. e4 e5 &nbsp; 2. Кf3 Кc6 &nbsp; 3. Сc4<br>Слон смотрит на f7. Подготовь рокировку и поддержи центр ходом d3.'],
['Чёрными против e4 · Каро-Канн','1. e4 c6 &nbsp; 2. d4 d5<br>Бей по центру. На 3. Кc3 можно разменять пешки на e4 и после 4. Кxe4 вывести слона на f5.'],
['Чёрными против d4 · Ферзевый гамбит','1. d4 d5 &nbsp; 2. c4 e6<br>Пешка e6 держит центр. Выводи коня на f6 и слона на e7, готовь рокировку.']])+'<a class="red" href="map.png" target="_blank" rel="noopener" download="Карта-дебютов.png">Скачать карту ↓</a>':
'<img src="guru.webp" alt=""><h2>Письмо за доской</h2><article>Друг мой, в первой партии после нашей встречи попробуй одну вещь. Когда соперник сделает ход, спроси себя, что он перестал защищать.<br><br>Я люблю ловушки за этот момент. Ещё секунду назад всё было в порядке, а теперь конь уходит с шахом и забирает ферзя.<br><br><em>Твой дедушка</em></article><p>В курсе Александра Савельева можно разобрать и разыграть на доске 41 дебютную ловушку за белых и чёрных.</p>';
pageEl.innerHTML='<small>✦ '+names[i]+' дедушки</small>'+body+(i===5?course.replace('<a ','<a class="red" '):course)}
const captions=[
{0:'Белые занимают центр. Смотри, как чёрные копируют ходы.',5:'Оба коня взяли пешки. Теперь белые ставят ферзя на линию короля.',7:'Конь e5 пока закрывает линию. Что будет, если он уйдёт?',8:'Конь напал на ферзя, а белый ферзь открыл шах по линии e.',9:'Слон закрыл короля. Ферзь остался под ударом.',10:'Ферзь пойман! Чёрных подвело повторение. Вместо взятия на e4 стоило сначала прогнать коня ходом d6.'},
{0:'Белые выводят коня и слона к центру.',5:'Слон на g4 смотрит через коня на белого ферзя.',8:'Конь уходит! Чёрные могут забрать ферзя…',9:'Теперь следи за полем f7.',10:'Слон с шахом вытаскивает короля.',12:'Мат! Два коня и слон справились без ферзя.'},
{0:'В защите Каро-Канн чёрные атакуют центр ходом d5.',7:'Чёрный конь занял d7 и отнял у короля путь к отступлению.',8:'Ферзь на e2 смотрит на короля через пешку e7.',10:'Мат! Пешка e7 не может взять коня на d6 — откроется шах от ферзя.'}];
function play(n){game=n;practice=false;selected=null;clearTimeout(timer);
pageEl.innerHTML='<small>'+(n?'Киноплёнка · '+n+' / 2':'Золотой ферзь · за белых')+'</small><h2>'+['Повторяй за мной','Мат Легаля','Спёртый мат'][n]+'</h2><div id="board"></div><div class="talk"><img id="sage" src="guru.webp" alt="Дедушка"><p id="msg" aria-live="polite"></p></div><div id="controls"></div>'+(n?'<button onclick="play('+(3-n)+')">Другой сюжет →</button>':'')+course;draw(0,true)}
const sq=i=>'abcdefgh'[i%8]+(1+Math.floor(i/8));
function draw(j,run){
clearTimeout(timer);k=j;let [moves,frames]=games[game],last=k===moves.length-1,html='';
for(let t=0;t<64;t++){let i=t^56,pos=sq(i);html+='<button aria-label="'+pos+'" '+(practice?'onclick="choose('+i+')"':'disabled')+' class="'+((t+Math.floor(t/8))%2?'dark ':'')+(moves[k].includes(pos)?'mark ':'')+(selected===i?'sel':'')+'">'+(pieces[frames[k][i]]||'')+'</button>'}
$('#board').innerHTML=html;$('#msg').textContent=practice?'Ход белых. Нажми на коня, затем на поле, откуда он нападёт на ферзя с открытием шаха.':Object.entries(captions[game]).filter(([n])=>n<=k).pop()[1];
$('#controls').innerHTML=practice?'<button onclick="practice=false;selected=null;draw(8,true)">Показать ответ</button>':(last&&!game?'<button class="red" onclick="practice=true;draw(7,false)">Найти ход самому</button><br>':'')+'<button onclick="draw(Math.max(0,k-1),false)">←</button><button onclick="'+(last?'play(game)':run?'draw(k,false)':'draw(k+1,true)')+'">'+(last?'Сначала':run?'Пауза':'Продолжить')+'</button> '+(k+1)+' / '+moves.length+' <button '+(last?'disabled':'')+' onclick="draw(k+1,false)">→</button>';
if(run&&!last)timer=setTimeout(()=>draw(k+1,true),captions[game][k]?2600:800);
if(!practice&&moods[game][k]&&(run||last))react(moods[game][k]);
if(last)eventKey('finish_'+game)}
function choose(i){if(selected===36&&sq(i)==='c6'){practice=false;selected=null;draw(8,true);react('krasivo');eventKey('solved');return}selected=i;draw(7,false);if(i!==36)react('oy');$('#msg').textContent=i===36?'Отлично. С какого поля конь нападёт на d8?':'Попробуй ещё. Уйти должен конь с e5.'}
