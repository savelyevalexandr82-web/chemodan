// Проверка правил (perft) и всего наполнения. С аргументом — ещё и Стокфишем: node tests/verify.cjs путь/к/stockfish.js
const C=require('../src/engine.js'),D=require('../src/content.js');
const perft=(s,d)=>d?C.legal(s).reduce((a,m)=>a+perft(C.play(s,m),d-1),0):1;
const ok=(a,b,t)=>{if(a!==b)throw Error(t+': '+a+' вместо '+b)};
ok(perft(C.start(),3),8902,'perft');ok(perft(C.fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'),3),97862,'kiwipete');
ok(perft(C.fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'),4),43238,'p3');
const asks=[];
for(const [g,L] of Object.entries({TRAPS:D.TRAPS,HUNT:D.HUNT,OPENINGS:D.OPENINGS,FILM:[{name:'Опера',...D.FILM}]}))for(const x of L){
 let s=C.start(),n=0;const go=t=>{const m=C.san(s,t);s=C.play(s,m);n++;
  const mate=C.check(s)&&!C.legal(s).length;ok(/#/.test(t),mate,x.name+' '+t+' мат');ok(/[+#]/.test(t),C.check(s),x.name+' '+t+' шах')};
 for(const t of(x.pre||'').split(' ').filter(Boolean))go(t);
 for(const st of x.steps){if(st.ask){ok(s.w,x.side==='w',x.name+' чей ход');for(const a of st.alt||[])C.san(s,a);asks.push({g,name:x.name,ask:st.ask,alt:st.alt||[],fen:C.fen(s)});go(st.ask)}else for(const t of st.m.split(' '))go(t)}
}
console.log('ходы законны, вопросов',asks.length);
const uci=m=>C.name(m.from)+C.name(m.to)+(m.promo||'');
if(process.argv[2])(async()=>{
 const p=require('child_process').spawn('node',[process.argv[2]]);let buf='',wait;
 p.stdout.on('data',d=>{buf+=d;if(wait&&wait[0].test(buf)){const b=buf;buf='';wait[1](b);wait=null}});
 const ask=(c,re)=>new Promise(r=>{wait=[re,r];p.stdin.write(c+'\n')});
 await ask('uci',/uciok/);p.stdin.write('setoption name MultiPV value 4\n');
 for(const a of asks){
  const o=await ask(`position fen ${a.fen}\ngo depth 18`,/bestmove/),s=C.fromFen(a.fen),best={};
  for(const l of o.split('\n')){const m=/depth 18 .*multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);if(m)best[m[1]]=m[4]+' '+(m[2]==='mate'?'#':'')+m[3]}
  const want=uci(C.san(s,a.ask));const r=Object.values(best).findIndex(v=>v.startsWith(want));
  console.log(r===0?'  ':'!!',a.g,a.name,a.ask,want,'|',Object.values(best).join(' , '));
 }
 p.kill();
})();
