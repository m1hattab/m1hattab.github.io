/* مشهد التطبيق: الباترون ينرسم، يتدرج، ينقص، ويصير طقم بالألوان المائية. كله مربوط بالسحب */
(function(){
'use strict';
const root=document.getElementById('suit');if(!root)return;
const cv=root.querySelector('canvas'),x=cv.getContext('2d'),$=s=>root.querySelector(s);
const C={paper:'#fbf5ec',ink:'#3b2527',wine:'#6a1e2a',rose:'#8d6365',pink:'#dba6af',gold:'#e9cfa6'};
const CAP=[['تكتبين المقاس','والخط الأول ينرسم وحده'],['البنسات وحواف الخياطة','كل خط بمكانه الصحيح'],['التدريج','كل المقاسات من 34 إلى 60 فوق بعض'],['القص','تمشين بالمقص على الخط وبس'],['الخياطة','القطع تجتمع وتاخذ شكلها'],['اللون','طبقة فوق طبقة، لحد آخر لمعة'],['الطقم جاهز','من مقاس وباترون إلى قطعة']];
const TT=[0,.17,.29,.42,.55,.77];
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),seg=(p,a,b)=>cl((p-a)/(b-a)),es=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t;
let J,SU,SK,W,H,S=1,p=0,tgt=0,raf=0,cur=-1,ready=false,mk,mx,tc,tx;
const K=.37;
// مكان كل قطعة على الورقة، وبعدها على الجسم [x,y,scale,rot]
const POS=[[44,58],[204,54],[368,66],[92,432],[318,436]];
const TO=[[168,150,.22,0],[262,150,.22,0],[108,170,.27,.06],[150,430,.36,0],[300,440,.36,-.04]];
const img=u=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=u});
function pre(v){const q=new Path2D;let L=0,D=[0];for(let i=0;i<v.length;i+=2){i?q.lineTo(v[i],v[i+1]):q.moveTo(v[0],v[1]);if(i){L+=Math.hypot(v[i]-v[i-2],v[i+1]-v[i-1]);D.push(L)}}return{q,L,D,v}}
function closed(v){const n=v.length;return v[0]===v[n-2]&&v[1]===v[n-1]?v:v.concat(v[0],v[1])}
function at(o,t){const d=t*o.L;let i=1;while(i<o.D.length-1&&o.D[i]<d)i++;const a=o.D[i-1],b=o.D[i],k=b>a?(d-a)/(b-a):0,v=o.v,x0=v[2*i-2],y0=v[2*i-1],x1=v[2*i],y1=v[2*i+1];return[mix(x0,x1,k),mix(y0,y1,k),Math.atan2(y1-y0,x1-x0)]}
function line(o,t,c,w,dash){if(t<=0)return;x.strokeStyle=c;x.lineWidth=w;
 if(dash){x.save();if(t<1){x.beginPath();const m=Math.max(1,Math.floor(o.D.findIndex(d=>d>=t*o.L)));for(let i=0;i<=m&&2*i<o.v.length;i++)i?x.lineTo(o.v[2*i],o.v[2*i+1]):x.moveTo(o.v[0],o.v[1]);x.setLineDash(dash);x.stroke()}else{x.setLineDash(dash);x.stroke(o.q)}x.restore()}
 else{x.setLineDash(t<1?[o.L*t,o.L]:[]);x.stroke(o.q);x.setLineDash([])}}
function pen(q){x.save();x.translate(q[0],q[1]);x.rotate(-.7);x.fillStyle=C.wine;x.beginPath();x.moveTo(0,0);x.lineTo(26,-9);x.lineTo(108,-9);x.lineTo(108,9);x.lineTo(26,9);x.closePath();x.fill();x.fillStyle='#e9cfa6';x.beginPath();x.moveTo(6,-2);x.lineTo(26,-9);x.lineTo(26,9);x.lineTo(6,2);x.fill();x.fillStyle='#8d6365';x.fillRect(92,-9,16,18);x.restore()}
function sciss(q,k){x.save();x.translate(q[0],q[1]);x.rotate(q[2]);const o=.12+.26*Math.abs(Math.sin(k*46));x.lineWidth=9;x.lineCap='round';for(const s of[1,-1]){x.save();x.rotate(s*o);x.strokeStyle='#5c3c3f';x.beginPath();x.moveTo(34,0);x.lineTo(-22,0);x.stroke();x.strokeStyle=C.wine;x.beginPath();x.ellipse(-44,s*7,20,14,0,0,7);x.stroke();x.restore()}x.fillStyle=C.gold;x.beginPath();x.arc(-6,0,5,0,7);x.fill();x.restore()}
function build(){W=J.w;H=J.h;J.p.forEach(q=>{q.O=pre(closed(q.o));q.S=q.s.map(v=>pre(closed(v)));q.D=q.d.map(pre);q.G=q.g.map(v=>pre(closed(v)))});
 J.K=J.k.map(pre);const T=J.K.reduce((a,o)=>a+Math.sqrt(o.L)+3,0);let a=0;J.K.forEach(o=>{o.a=a/T;a+=Math.sqrt(o.L)+3;o.b=a/T});
 mk=document.createElement('canvas');mk.width=W;mk.height=H;mx=mk.getContext('2d');tc=document.createElement('canvas');tx=tc.getContext('2d')}
function size(){const r=cv.clientWidth;if(!r)return;const d=Math.min(devicePixelRatio||1,2.5);cv.width=Math.round(r*d);cv.height=Math.round(r*d*H/W);S=cv.width/W;tc.width=Math.min(cv.width,W*2);tc.height=Math.round(tc.width*H/W)}
const spr=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,8,32,32,32);r.addColorStop(0,'#000');r.addColorStop(.72,'#000d');r.addColorStop(1,'#0000');g.fillStyle=r;g.fillRect(0,0,64,64);return c})();
function masked(im,al){tx.globalCompositeOperation='source-over';tx.clearRect(0,0,tc.width,tc.height);tx.drawImage(mk,0,0,tc.width,tc.height);tx.globalCompositeOperation='source-in';tx.drawImage(im,0,0,tc.width,tc.height);x.globalAlpha=al;x.drawImage(tc,0,0,W,H);x.globalAlpha=1}
function draw(){
 x.setTransform(S,0,0,S,0,0);x.lineJoin=x.lineCap='round';x.globalAlpha=1;x.fillStyle=C.paper;x.fillRect(0,0,W,H);
 const gA=1-seg(p,.58,.7);if(gA>0){x.globalAlpha=.16*gA;x.strokeStyle=C.rose;x.lineWidth=.7;x.beginPath();for(let i=0;i<=W;i+=28){x.moveTo(i,0);x.lineTo(i,H)}for(let i=0;i<=H;i+=28){x.moveTo(0,i);x.lineTo(W,i)}x.stroke();x.globalAlpha=1}
 const fly=es(seg(p,.55,.68)),gone=seg(p,.61,.7);
 if(gone<1)J.p.forEach((q,i)=>{const n=J.p.length,ot=seg(p,.004+i*.03,.004+i*.03+.055),st=seg(p,.165+i*.014,.225+i*.014),dt=seg(p,.19+i*.014,.25+i*.014),gu=es(seg(p,.29,.355))*(1-es(seg(p,.375,.42))),ct=seg(p,.42+i*.022,.42+i*.022+.04),
  a=POS[i],b=TO[i],k=mix(K,b[2],fly);
  x.save();x.globalAlpha=1-gone;x.translate(mix(a[0],b[0],fly),mix(a[1],b[1],fly)-Math.sin(fly*Math.PI)*26);x.rotate(b[3]*fly);x.scale(k,k);
  if(ot>=1&&ct<=0){x.fillStyle='#fdf9f2';x.globalAlpha=(1-gone)*seg(p,.1,.2);x.fill(q.O.q);x.globalAlpha=1-gone}
  if(ct>0){const f=seg(ct,.75,1);x.save();x.shadowColor='#3b252755';x.shadowBlur=18*S*f;x.shadowOffsetY=8*S*f;x.fillStyle='#fdf9f2';x.fill(q.O.q);x.restore();if(f>0){const g=x.createLinearGradient(0,0,q.w,q.h);g.addColorStop(0,'#8c2f3c');g.addColorStop(.5,'#6a1e2a');g.addColorStop(1,'#4a121c');x.globalAlpha=f*(1-gone);x.fillStyle=g;x.fill(q.O.q);x.globalAlpha=1-gone}}
  if(gu>0){const M=q.G.length;q.G.forEach((o,z)=>{const u=cl(gu*M-Math.abs(z-3)*.9);if(u<=0)return;x.globalAlpha=u*.9;x.strokeStyle=z===3?C.wine:z<3?C.pink:`rgb(${mix(219,106,z/M)|0},${mix(166,50,z/M)|0},${mix(175,62,z/M)|0})`;x.lineWidth=z===3?4:2;x.stroke(o.q)});x.globalAlpha=1-gone}
  const lt=seg(ct,.75,1);
  line(q.O,ot,lt?'#4a121c':C.ink,4.4);
  q.S.forEach(o=>line(o,st,lt>.5?'#f6ecdd':'#8d6365',2.6,[11,8]));q.D.forEach(o=>line(o,dt,lt>.5?'#e9cfa6':'#8d6365',2.6));
  if(ct>0&&ct<1){line(q.O,ct,C.wine,8)}
  x.restore();
  if(fly<=0&&ot>0){x.globalAlpha=seg(ot,.6,1)*(1-seg(p,.5,.55));x.fillStyle=ct>.9?C.wine:C.rose;x.font='700 15px "El Messiri",Tajawal,sans-serif';x.textAlign='center';x.direction='rtl';x.fillText(q.n,a[0]+q.w*K/2,a[1]+q.h*K+17);x.globalAlpha=1}
  const tr=(t,f)=>{const s=at(q.O,t);x.save();x.translate(a[0],a[1]);x.scale(K,K);f(s);x.restore()};
  if(ot>0&&ot<1)tr(ot,pen);if(ct>0&&ct<1)tr(ct,s=>sciss(s,ct));
 });
 // القلم الرصاص
 const sp=seg(p,.6,.78),sf=seg(p,.74,.82);
 if(sp>0){mx.setTransform(1,0,0,1,0,0);mx.clearRect(0,0,W,H);mx.lineCap=mx.lineJoin='round';mx.strokeStyle='#000';mx.lineWidth=13;let last;
  for(const o of J.K){const t=seg(sp,o.a*.8,o.a*.8+.2*Math.max(.2,o.b-o.a)+.05);if(t<=0)continue;mx.setLineDash(t<1?[o.L*t,o.L]:[]);mx.stroke(o.q);if(t<1)last=[o,t]}
  mx.setLineDash([]);const kA=1-.75*seg(p,.86,.96);masked(SK,kA);if(sf>0){x.globalAlpha=sf*kA;x.drawImage(SK,0,0,W,H);x.globalAlpha=1}
  if(last&&sp<1){x.save();x.scale(1,1);const s=at(last[0],last[1]);x.translate(s[0],s[1]);x.scale(.5,.5);pen([0,0]);x.restore()}}
 // الماي واللون
 const wp=seg(p,.76,.965);
 if(wp>0){mx.setTransform(1,0,0,1,0,0);mx.clearRect(0,0,W,H);for(const b of J.b){const t=seg(wp,b[3]*.86,b[3]*.86+.13);if(t<=0)continue;const r=b[2]*(.35+.95*es(t));mx.globalAlpha=Math.min(1,t*1.6);mx.drawImage(spr,b[0]-r,b[1]-r,2*r,2*r)}mx.globalAlpha=1;x.globalCompositeOperation='multiply';masked(SU,1);x.globalCompositeOperation='source-over';
  const f=seg(p,.93,.985);if(f>0){x.globalAlpha=f;x.drawImage(SU,0,0,W,H);x.globalAlpha=1}}
 // لمعة البروش
 const gl=seg(p,.95,.99);if(gl>0){const tm=performance.now()/600;for(let i=0;i<16;i++){const a=i*2.4,r=8+(i*29)%58,xx=(i%3?297:172)+Math.cos(a)*r,yy=(i%3?285:140)+Math.sin(a)*r,z=(.5+.5*Math.sin(tm+i*1.7))*gl*5.5;x.fillStyle='#fff3d6';x.beginPath();x.moveTo(xx,yy-z);x.quadraticCurveTo(xx,yy,xx+z,yy);x.quadraticCurveTo(xx,yy,xx,yy+z);x.quadraticCurveTo(xx,yy,xx-z,yy);x.quadraticCurveTo(xx,yy,xx,yy-z);x.fill()}}
 let c=0;while(c<5&&p>=TT[c+1])c++;if(p>.95)c=6;if(c!==cur){cur=c;$('.sn').textContent=CAP[c][0];$('.sd').textContent=CAP[c][1];root.classList.toggle('fin',c===6)}
 root.querySelectorAll('.sg i').forEach((e,i)=>e.style.transform=`scaleX(${seg(p,TT[i],TT[i+1]||.97)})`);
}
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
function goal(){const r=root.getBoundingClientRect();return still?1:cl(-r.top/(r.height-innerHeight))}
function loop(){raf=0;const r=root.getBoundingClientRect();if(!r.height||r.bottom<-200||r.top>innerHeight+200)return;tgt=goal();const d=tgt-p;p=Math.abs(d)<.0004?tgt:p+cl(d*.16,-.02,.02);draw();if(p!==tgt||p>.95)raf=requestAnimationFrame(loop)}
const kick=()=>{if(ready&&!raf)raf=requestAnimationFrame(loop)};
let booted=false;function boot(){if(booted)return;booted=true;Promise.all([fetch('suit.json').then(r=>r.json()),img('suit.jpg'),img('sk.webp')]).then(a=>{[J,SU,SK]=a;build();size();ready=true;root.classList.add('ok');p=goal();draw();kick()}).catch(()=>root.classList.add('bad'))}
new IntersectionObserver(e=>{if(e.some(q=>q.isIntersecting)){boot();kick()}},{rootMargin:'250% 0px'}).observe(root);
addEventListener('scroll',kick,{passive:true});addEventListener('resize',()=>{if(ready){size();draw()}});
window.__suit=()=>{if(ready){size();kick()}};
})();
