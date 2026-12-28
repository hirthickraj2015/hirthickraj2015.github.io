// Stickers for the proof album, cut from the same paper as the creatures.
import { A } from './art.js';
import { PAL, DK as K } from './creatures.js';
const W='#FFF6E4';let sd=1;
const f=n=>Math.round(n*10)/10;
/* the same piece of paper as everywhere else: a hard shadow, then the sheet */
const sheet=(d,fill,x='')=>`${fill==='none'?'':`<path class="sd" d="${d}" fill="${K}" opacity=".2" transform="translate(3 4)"/>`}<path d="${d}" fill="${fill}" ${fill==='none'?`stroke="${K}" stroke-width="5"`:''} ${x}/>`;
const R=(x,y,w,h,c)=>{const k=Math.min(3,w*.06+.6,h*.06+.6),r=A.rng(++sd),j=()=>(r()-.5)*2*k;return sheet(A.P([[x+j(),y+j()],[x+w*.5,y+j()*.6],[x+w+j(),y+j()],[x+w+j(),y+h+j()],[x+w*.45,y+h+j()*.6],[x+j(),y+h+j()]]),c)};
const E=(x,y,a,b,c,t=0)=>sheet(A.P(A.cut(A.oval(x,y,a,b,t*Math.PI/180,a>20?10:8),++sd,Math.max(5,a*.45),Math.min(2,a*.08))),c);
const C=(x,y,r,c)=>E(x,y,r,r,c);
const D=(d,c='none')=>sheet(d,c);
const N=(d,c,w)=>c&&c!=='none'?`<path d="${d}" fill="${c}"/>`:`<path d="${d}" fill="none" stroke="${w||K}" stroke-width="7"/>`;
const hi=(d,w=5)=>`<path d="${d}" fill="none" stroke="${W}" stroke-width="${w}" opacity=".8"/>`;
const T=(t,x,y,s,c=K,r=0)=>`<text x="${x}" y="${y}" font-family="Londrina Solid" font-size="${s*1.15}" fill="${c}" text-anchor="middle" transform="rotate(${r} ${x} ${y})">${t}</text>`;
const eyes=(x,y,g,r,dx=0,dy=0)=>[0,1].map(i=>`<g class="eye">${E(x+i*g,y,r,r,W)}<g class="pupil" data-r="${r*.35}"><circle cx="${x+i*g+dx}" cy="${y+dy}" r="${r*.45}" fill="${K}"/></g></g>`).join('');
/* objects drawn around 0,0, about 120 wide */
const O={
python:p=>D('M-52 34h104v20h-104z',p.c)+D('M-48 24h96v12h-96z',W)+D('M-30 22c-30-10-26-40 6-38c30 2 40-2 34-16c-6-12-26-8-28 2l-16-4c4-26 48-32 60-6c14 30-10 42-34 42c-20 0-14 10 0 10h40v12h-46z',p.b)+C(-8,-32,4,K)+N('M-34 -30l-14 4M-34 -30l-12-5','none',p.a),
crate:p=>R(-54,-20,108,70,p.d)+D('M-54 14h108M-20 -20v70M20 -20v70')+D('M-18 -22v-14a18 18 0 0 1 36 0v14')+R(-26,-24,52,42,p.b,8)+C(0,-6,6,K)+D('M0 -4v12'),
roller:p=>`<g transform="rotate(-28)">${R(-50,-46,100,40,W,18)}${D('M-26 -46v40M-2 -46v40M22 -46v40')}${D('M50 -26h14v34h-60v14')}${R(-6,20,20,44,p.a,9)}</g>`+C(-42,30,6,p.e)+C(-30,44,5,p.c)+C(-50,48,4,p.b),
barrier:p=>R(-54,-8,26,60,p.c)+R(-46,-34,10,26,W,4)+C(-41,-42,12,'#3BD16F')+`<g transform="rotate(-16 -40 6)">${R(-44,-4,104,18,W,8)}${D('M-14 -4l-10 18h18l10-18zM22 -4l-10 18h18l10-18z',p.a)}</g>`,
megaphone:p=>D('M-46 -10l70-34v84l-70-30z',p.a)+D('M24 -46q22 42 0 88',p.b)+R(-58,-14,16,28,W,6)+D('M-30 16l8 34h18l-8-28',p.c)+D('M46 -26l14-10M52 -2h16M46 22l14 10'),
tray:p=>D('M-56 -28h112l-8 62h-96z',p.c)+[[-32,-10],[0,-10],[32,-10],[-30,18],[0,18],[30,18]].map(([x,y],i)=>C(x,y,12,i%2?p.b:W)).join(''),
stamp:p=>C(0,-38,17,p.a)+D('M-9 -26h18l6 34h-30z',p.a)+R(-40,8,80,22,p.b)+R(-46,40,92,14,W,3)+N('M-14 46l8 6l18-12','none',K),
socket:p=>R(-52,-46,104,54,W,12)+C(-24,-19,15,p.b)+C(24,-19,15,p.b)+C(-29,-19,2.5,K)+C(-19,-19,2.5,K)+D('M19 -24v10M29 -24v10')+R(-40,22,28,24,p.a,8)+R(12,22,28,24,p.c,3)+D('M-32 22v-9M-20 22v-9M20 22v-9M32 22v-9M-26 46q0 14-20 12M26 46q0 14 22 12'),
signs:p=>D('M0 -54l26 42h-52z',p.b)+D('M-32 -2l26 42h-52zM32 -2l26 42h-52z',p.d)+D('M0 -38v12M-32 14v11M32 14v11')+C(0,-19,1.5,K)+C(-32,33,1.5,K)+C(32,33,1.5,K)+D('M-32 40v14M32 40v14'),
mic:p=>R(-19,-56,38,62,p.e,19)+D('M-19 -34h38M-19 -20h38')+D('M-34 -14q0 38 34 38t34-38M0 24v22')+R(-26,44,52,12,p.b,6)+hi('M-8 -44v8'),
phone:p=>D('M-40 48l10-52h60l10 52z',p.a)+C(0,22,17,W)+C(0,22,5,K)+D('M-58 -16q0-32 58-32t58 32l-20 8l-12-18q-26-6-52 0l-12 18z',p.a)+hi('M-34 -34q14-6 28-6'),
turnstile:p=>R(-52,-34,38,88,p.c)+T('20',-33,-6,22,W)+R(-26,10,18,18,p.b,9)+D('M-8 16L52 -14M-8 20h64M-8 24L46 52')+C(54,-15,5,p.a)+C(58,20,5,p.a)+C(48,53,5,p.a),
tap:p=>R(-58,-26,22,36,W)+D('M-36 -20h46q30 0 30 34h-22q0-14-12-14h-42z',p.b)+D('M-6 -20v-14')+R(-28,-48,44,14,p.a,7)+D('M29 24q12 18 0 22q-12-4 0-22z',p.c),
stopwatch:p=>R(-8,-58,16,14,p.a,4)+C(0,6,48,p.b)+C(0,6,36,W)+N('M0 6V-20','none',p.a)+N('M0 6L22 20','none',p.c)+N('M0 6L-20 18','none',p.e)+C(0,6,5,K),
bell:p=>D('M-46 26q0-54 46-54t46 54z',p.b)+R(-54,26,108,16,p.a)+R(-6,-42,12,14,W,4)+C(0,-44,7,p.a)+hi('M-28 10q4-20 18-24')+D('M-50 -34l-10-10M50 -34l10-10'),
parcel:p=>D('M-50 -20L0 -44L50 -20V34L0 56L-50 34z',p.d)+D('M-50 -20L0 2L50 -20M0 2v54')+N('M-26 -32L24 -9v26','none',p.a)+D('M0 -44q-22-18-6-20q8 4 6 20q0-16 8-20q14 4-8 20',p.a),
log:p=>D('M-40 -22h76q18 0 18 28t-18 28h-76z',p.d)+E(-40,6,17,28,'#FFE3B8')+E(-40,6,8,14,'none')+D('M-4 -8h24M4 20h26M36 -22l10 -14')+`<g transform="rotate(12 30 44)">${R(6,34,50,24,W,5)}${C(14,46,3,K)}${D('M24 42h24M24 50h16')}</g>`+D('M8 32q-4 6 8 14'),
container:p=>R(-52,-40,104,48,p.c,3)+D('M-32 -40v48M-14 -40v48M4 -40v48M22 -40v48M38 -40v48')+D('M-40 14h80l-8 12h-64z',W)+R(-34,26,68,30,p.b)+D('M-14 50a14 14 0 0 1 28 0M0 50l8-10'),
telescope:p=>`<g transform="rotate(-24)">${R(-52,-20,34,18,W)}${R(-22,-26,40,30,p.a)}${R(14,-32,42,42,p.b)}</g>`+D('M-4 0l-24 54M0 0v56M4 0l28 52')+C(0,2,8,p.c),
map:p=>D('M-54 -34l36-12l36 12l36-12v76l-36 12l-36-12l-36 12z','#FFE9B0')+D('M-18 -46v76M18 -34v76')+N('M-42 20q12-30 30-16t26-14t18-14','none',p.c)+N('M28 -34l14 14M42 -34l-14 14','none',p.a),
funnel:p=>D('M-40 -56v22M0 -60v24M40 -56v22')+R(-50,-58,20,16,p.a,3)+R(-10,-62,20,18,p.b,3)+R(30,-58,20,16,p.c,3)+D('M-54 -30h108l-38 44v26h-32v-26z',p.e)+R(-16,46,32,12,W,3)+hi('M-36 -20l18 22'),
plug:p=>D('M-58 40q26 14 34-10t26-18')+`<g transform="rotate(-30 14 0)">${R(-6,-14,42,32,p.a,8)}${D('M36 -6h16M36 10h16')}</g>`+D('M30 -56l-14 22h14l-10 22l28-30h-14l12-14z',p.b)+R(-56,-48,8,60,W,3)+D('M-48 -46h40l-12 14l12 14h-40z','#3BD16F'),
umbrella:p=>D('M-56 6q6-58 56-58t56 58q-14-14-28 0q-14-14-28 0q-14-14-28 0q-14-14-28 0z',p.a)+D('M-28 6q0-40 28-58q28 18 28 58q-14-14-28 0q-14-14-28 0z',p.b)+D('M0 0v44q0 12 12 12t12-12'),
blackbox:p=>R(-54,-26,108,60,p.d,8)+R(-40,-12,34,32,W,4)+D('M-34 4l6-8l6 14l6-10')+D('M6 -10h36M6 4h36M6 18h22')+D('M-24 -26v-14h48v14'),
octo:p=>octopus(p,7),
/* boss 2 */
drawer:p=>R(-50,-54,100,108,p.c)+R(-40,-44,80,34,W)+D('M-12 -28h24')+D('M-56 4h112l-10 38h-92z',p.b)+D('M-14 24h28')+T('?',0,-10,0)+D('M-22 4l6-8M8 4l-6-10'),
abacus:p=>R(-54,-50,108,100,p.d,8)+R(-42,-38,84,76,W,4)+D('M-42 -18h84M-42 2h84M-42 22h84')+[[-26,-18],[-10,-18],[26,-18],[-26,2],[14,2],[30,2],[-10,22],[6,22],[28,22]].map(([x,y],i)=>C(x,y,8,[p.a,p.c,p.b][i%3])).join(''),
gavel:p=>`<g transform="rotate(-35)">${R(-30,-50,60,34,p.a)}${R(-38,-54,12,42,p.b,4)}${R(26,-54,12,42,p.b,4)}${R(-6,-16,12,72,p.d,5)}</g>`+R(-10,40,64,14,p.c,5),
bucket:p=>D('M-40 -16h70l-8 62h-54z',p.a)+D('M-40 -16q4-24 20-20q8-16 22-4q22-6 28 24z',p.b)+D('M-40 -16q35 50 70 0')+D('M40 -52l-14 60','none')+D('M26 6q-14 22 2 40q20-12 14-36z',p.c)+R(32,-60,22,12,p.c,5),
trap:p=>R(-56,-6,112,46,p.d,5)+D('M-40 -6q0-46 34-46h12M-40 10h70')+D('M10 6l30-10v22z',p.b)+C(26,5,2.5,K)+N('M-6 -52a20 20 0 1 1 30 14','none',p.c),
poly:p=>R(-54,-34,108,74,p.c,8)+R(-44,-24,88,40,W,4)+N('M-40 -2h14l6-14l8 26l8-32l10 34l8-18h22','none',p.a)+C(-30,28,5,p.b)+C(-12,28,5,p.a)+D('M10 28h30')+D('M-40 40v12M40 40v12'),
/* boss 3 */
waffle:p=>R(-50,-50,100,100,p.c,14)+D('M-17 -50v100M17 -50v100M-50 -17h100M-50 17h100')+R(-10,-10,20,20,p.a,5)+D('M-6 10q0 18 8 24'),
dice:p=>`<g transform="rotate(-12)">${R(-54,-30,58,58,W,10)}${[[-40,-16],[-12,-16],[-26,-2],[-40,12],[-12,12]].map(q=>C(q[0],q[1],3.5,K)).join('')}</g><g transform="rotate(16 28 20)">${R(4,-6,52,52,p.a,10)}${C(20,10,3.5,W)}${C(40,30,3.5,W)}</g>`,
gears:p=>gear(-20,8,34,p.b)+gear(32,-24,24,p.d)+C(-20,8,10,W)+C(32,-24,7,W),
scissors:p=>D('M-52 -20h104v26h-104z',W)+T('to|ken',0,1,24)+`<g transform="translate(0 14)">${D('M-4 -48L16 24M4 -48L-16 24')}${C(-20,34,12,p.a)}${C(20,34,12,p.a)}</g>`,
tape:p=>D('M-50 -44h60q36 0 36 40v44h-96z',p.c)+C(-6,-2,24,W)+T('24',-6,7,22)+R(20,40,44,12,p.b,2)+D('M34 40v6M46 40v6')+hi('M-38 -34h30'),
/* boss 4 */
fork:p=>D('M-26 -56v40q0 20 20 22v48h12v-48q20-2 20-22v-40h-12v40q0 8-14 8t-14-8v-40z',p.d)+D('M-44 -44q-10 12 0 26M44 -44q10 12 0 26'),
cup:p=>D('M-34 -48h68v26q0 34-34 34t-34-34z',p.a)+D('M-34 -40h-18q0 30 24 32M34 -40h18q0 30-24 32')+D('M0 12v20')+R(-26,32,52,18,p.b)+C(8,-20,12,K)+D('M8 -8l4 60','none')+D('M4 44q10 12 16 2',p.d),
key:p=>C(-26,-10,28,p.b)+C(-26,-10,11,W)+D('M0 -18h56v16h-10v16h-14v-16h-8v10h-14v-10h-12z',p.b),
recipe:p=>`<g transform="rotate(-6)">${R(-46,-50,92,100,W,6)}${R(-46,-50,92,22,p.b,6)}${D('M-30 -10h60M-30 8h60M-30 26h34')}</g>`+D('M34 0l10 48',p.d)+E(32,-8,13,18,p.d,-10),
/* boss 5 */
engine:p=>R(-44,-20,70,56,p.b)+R(-30,-40,20,20,W,3)+R(0,-40,20,20,W,3)+D('M26 -6h18v28h-18M-44 4h-14v18h14')+C(-10,10,15,p.c)+D('M-10 10l8-8')+R(-36,36,56,12,K,3),
flag:p=>D('M-44 -52v108')+D('M-44 -48q28-14 50 0t46 0v54q-24 14-46 0t-50 0z',W)+N('M-20 -54h22v18h-22zM2 -34h24v18h-24zM-20 -18h22v18h-22zM26 -48h24v14h-24zM-42 -36h20v18h-20zM26 -16h24v16h-24z',K),
bookmark:p=>D('M-54 34v-70q28-12 54 4q26-16 54-4v70q-28-10-54 6q-26-16-54-6z',W)+D('M0 -32v72')+D('M14 -42h22v56l-11-10l-11 10z',p.a)+D('M-42 -18h28M-42 -2h28'),
plate:p=>D('M-6 -50a50 50 0 0 0-20 94l16-30l-14-20l22-16z',W)+D('M10 -50a50 50 0 0 1 8 98l-14-34l16-16l-16-22z',W)+N('M-30 -18a30 30 0 0 0 2 36M36 -14a30 30 0 0 1-4 34','none',p.b)+D('M-6 34l8 18l-14 2z',p.d),
sieve:p=>D('M-54 -16h82q0 46-41 46t-41-46z',p.c)+D('M-40 -4h54M-34 10h42M-28 -16v36M-12 -16v44M4 -16v36')+R(28,-20,34,10,p.a,5)+C(-26,44,5,p.b)+C(-10,52,5,p.b)+C(6,42,5,p.b)+C(-24,-30,9,p.d)+C(-2,-32,11,p.a),
valve:p=>R(-56,14,112,26,p.b,4)+D('M0 14v-28')+C(0,-26,24,p.a)+C(0,-26,8,W)+D('M0 -50v16M0 -18v16M-24 -26h16M8 -26h16')+D('M-44 6q-6-10 0-18M44 6q6-10 0-18'),
/* boss 6 */
binoc:p=>D('M-48 30l10-62h26l6 62z',p.c)+D('M48 30l-10-62h-26l-6 62z',p.c)+R(-10,-18,20,24,p.b,4)+E(-27,34,24,11,W)+E(27,34,24,11,W),
plane:p=>D('M-54 -4L56 -44L18 44L-6 14z',W)+D('M56 -44L-6 14l-6 32l14-20',p.d)+D('M-46 28l-10 8M-32 38l-8 8'),
tea:p=>D('M-46 -14h72v26q0 30-36 30t-36-30z',p.d)+D('M26 -8q28 0 24 18t-28 14')+R(-54,42,88,10,W,5)+D('M-26 -26q-8-10 0-20M-2 -26q-8-10 0-20')+hi('M-34 0v14'),
rocket:p=>`<g transform="rotate(38)">${D('M-20 36l-18 16v-32zM20 36l18 16v-32z',p.a)}${D('M0 -58q30 28 22 94h-44q-8-66 22-94z',W)}${C(0,-12,11,p.c)}${D('M-10 38q0 20 10 26q10-6 10-26z',p.b)}</g>`,
banana:p=>D('M-44 -34q4 62 66 60q22-2 32-16l-6-8q-60 14-74-40z',p.b)+D('M-44 -34l-4-14h16l4 12z',p.a)+D('M-24 -2q14 22 44 20')+D('M48 2l10-4'),
syringe:p=>`<g transform="rotate(-42)">${R(-30,-14,58,28,W,4)}${R(-30,-14,34,28,p.d,4)}${D('M28 0h28M-30 0h-20')}${R(-60,-12,10,24,p.c,3)}${D('M-10 -14v8M4 -14v8M18 -14v8')}</g>`+D('M44 -40q10 12 0 16q-10-4 0-16z',p.e),
/* boss 7 */
passport:p=>`<g transform="rotate(-8)">${R(-40,-54,80,108,p.a,8)}${C(0,-14,20,p.b)}${D('M-20 -14h40M0 -34q-14 20 0 40q14-20 0-40')}${D('M-20 24h40M-12 36h24')}</g>`,
eggtimer:p=>D('M-34 -50h68M-34 50h68')+D('M-26 -48h52q0 34-20 48q20 14 20 48h-52q0-34 20-48q-20-14-20-48z',W)+N('M-18 -26h36q-4 14-18 24q-14-10-18-24zM-20 44q4-20 20-24q16 4 20 24z',p.b)+R(-40,-58,80,12,p.a,4)+R(-40,46,80,12,p.a,4),
board:p=>R(-56,-46,112,74,'#1D5A46',4)+N('M-40 -26l20 14l-20 14M-12 6h26','none',W)+N('M20 -28l12 24l12-24','none',p.b)+R(-30,28,60,9,W,3)+D('M-34 38l-10 20M34 38l10 20'),
bridge:p=>D('M-60 24h120')+D('M-60 24q30-66 60 0q30-66 60 0')+D('M-30 -10v34M30 -10v34M-15 0v24M15 0v24M-46 2v22M46 2v22')+R(-8,-46,16,96,p.c,3)+D('M0 -46q-30 10-58 50M0 -46q30 10 58 50'),
diver:p=>D('M-40 42q0-20 40-20t40 20v12h-80z',p.d)+C(0,-10,44,p.b)+C(0,-12,26,W)+C(0,-12,18,p.c)+C(-46,-10,8,p.a)+C(46,-10,8,p.a)+hi('M-10 -20q4-6 10-8')+D('M-24 40h1M0 36h1M24 40h1'),
loop:p=>N('M-60 40h60a40 40 0 1 0-20-8q20 14 60 8h22','none',K)+N('M-60 50h120','none',K)+D('M-44 50v-10M-22 50v-10M26 50v-10M46 50v-10')+`<g transform="rotate(-38 34 -14)">${R(22,-26,30,20,p.a,5)}${C(30,-28,6,p.b)}${C(44,-28,6,p.b)}</g>`};
function gear(x,y,r,f){let d='';for(let i=0;i<16;i++){const a=i/16*6.283,q=i%2?r:r*1.24,b=a+.26;d+=(i?'L':'M')+(x+Math.cos(a)*q).toFixed(1)+' '+(y+Math.sin(a)*q).toFixed(1)+'L'+(x+Math.cos(b)*q).toFixed(1)+' '+(y+Math.sin(b)*q).toFixed(1)}return D(d+'z',f)}
const OCTO=[['M-34 34Q-96 40-108-6Q-114-40-92-52','plate',-92,-66],['M-30 46Q-96 78-134 40Q-150 22-148 2','cup',-148,-12],['M-18 56Q-60 112-118 98Q-140 90-142 74','bowl',-142,60],['M18 56Q60 112 118 98Q140 90 142 74','fish',142,58],['M30 46Q96 78 134 40Q150 22 148 2','cake',148,-14],['M34 34Q96 40 108-6Q114-40 92-52','bell',92,-66]];
const dish={plate:(p)=>D('M-30 6h60q-6 12-30 12t-30-12z',W)+D('M-18 4q0-18 18-18t18 18z',p.b),cup:p=>D('M-14 -16h28l-4 30h-20z',p.c)+D('M4 -16l6-16'),bowl:p=>D('M-24 -2h48q0 22-24 22t-24-22z',p.a)+D('M-12 -8q-4-8 2-14M6 -8q-4-8 2-14'),fish:p=>D('M-28 10h58q-8 10-29 10t-29-10z',W)+D('M-22 2q14-18 32 0l12-10v20l-12-10q-18 14-32 0z',p.d),cake:p=>D('M-20 14v-20l20-14l20 14v20z',p.d)+D('M-20 0h40'),bell:p=>D('M-28 10a28 26 0 0 1 56 0z',p.b)+R(-34,10,68,9,W,4)+C(0,-18,5,p.a)};
const limbO=(d,f)=>`<path class="sd" d="${d}" fill="none" stroke="${K}" stroke-width="24" opacity=".2" transform="translate(3 5)"/><path d="${d}" fill="none" stroke="${f}" stroke-width="24"/>`;
const part=(i,p)=>{if(i<6){const a=OCTO[i];return limbO(a[0],i%2?'#FF7D8F':p.a)+`<g transform="translate(${a[2]} ${a[3]})">${dish[a[1]](p)}</g>`}
 return D('M-52 44q-14-20-10-54q6-62 62-62t62 62q4 34-10 54q-52 30-104 0z',p.a)+eyes(-22,-10,44,17,0,2)+D('M-18 24q18 14 36 0')+C(-44,16,6,'#FF9AA8')+C(44,16,6,'#FF9AA8')+D('M-26 52l26 10l26-10v22l-26-10l-26 10z',K)+hi('M-40 -36q8-20 26-26')};
function octopus(p,n=7){let h='';for(let i=0;i<Math.min(6,n);i++)h+=part(i,p);return h+(n>6?part(6,p):'')}
const SLOT=[['python',86,664,1],['crate',214,682,1],['roller',338,668,.95],['barrier',98,520,.95],['megaphone',226,532,.95],
['tray',90,356,.9],['stamp',212,352,.9],['socket',330,376,.95],['signs',94,216,.95],['mic',214,212,.9],
['octo',600,612,1],['phone',420,548,.8],['turnstile',778,520,.85],['tap',806,652,.9],['stopwatch',430,672,.8],
['bell',934,520,.95],['parcel',930,672,1],['log',1064,532,.95],['container',1078,676,1],['telescope',1100,372,1.05],
['map',958,358,1],['funnel',850,216,1.05],['plug',980,204,1.05],['umbrella',1104,214,1],['blackbox',352,212,1]];
const PAGE=[null,null,['drawer','abacus','gavel','bucket','trap','poly'],['waffle','dice','gears','scissors','tape'],['fork','cup','key','recipe'],['engine','flag','bookmark','plate','sieve','valve'],['binoc','plane','tea','rocket','banana','syringe'],['passport','eggtimer','board','bridge','diver','loop']];

const EXTRA={
 seal:(p,n)=>E(0,0,50,50,p.a)+E(0,0,36,36,W)+T(n,0,16,40,p.a)+D('M-28 40l-14 34l20-8l12 16l8-34z',p.b)+D('M28 40l14 34l-20-8l-12 16l-8-34z',p.b),
 paper:p=>`<g transform="rotate(-7)">${R(-38,-52,76,104,W)}${D('M14 -52l24 24h-24z',p.c)}${[-22,-6,10,26].map((y,i)=>N(`M-26 ${y}h${[34,50,44,28][i]}`)).join('')}</g>`};
/* colours for one act, named the way the drawings ask for them */
const inks=n=>{const p=PAL[n];return n===1?{a:p.a,b:'#FFC21A',c:'#2F7FB5',d:'#F07A2B',e:p.b}:n===2?{a:p.e,b:p.b,c:p.c,d:'#F58A3C',e:p.a}:{a:n===5?p.b:n===7?p.e:p.a,b:n===5?p.a:n===7?p.b:n===4?p.b:n===6?p.b:p.c,c:n===5?p.e:n===7?p.c:n===4?p.c:n===6?p.c:'#2AA7D8',d:n===3?p.e:'#F58A3C',e:n===7?p.a:n===6?p.e:n===4?p.a:p.b}};
const FALL=['drawer','abacus','gavel','bucket','trap','poly'];
/* which drawing stands for a slot: fixed by its place on the page */
const art=(act,kind,i,n)=>{const p=inks(act);sd=act*1000+i*40;
 if(kind==='quest')return EXTRA.seal(p,n);if(kind==='paper')return EXTRA.paper(p);
 if(act===1&&i<25){const k=SLOT[i][0];return k==='octo'?octopus(p,7):O[k](p)}
 const list=PAGE[act]||FALL;return O[list[i%list.length]](p)};
/* a sticker has a cream rim; an empty place is only its shape */
const sticker=(...q)=>{const h=art(...q).replaceAll(' id="','');return`<g class="stick"><g class="rim">${h.replace(/<text[^]*?<\/text>/g,'')}</g>${h}</g>`};
const empty=(...q)=>`<g class="empty">${art(...q).replace(/<text[^]*?<\/text>/g,'')}</g>`;
/* Where things go on a page 1200 by 800. The first page is a print works with set places. */
const SPOT1=SLOT.map(([k,x,y,s])=>[x,y,k==='octo'?.95:s*.9]);
const spots=(act,slots)=>{const st=slots.filter(s=>s.kind==='step'),ex=slots.filter(s=>s.kind!=='step'),out=new Map();
 if(act===1&&st.length===25)st.forEach((s,i)=>out.set(s.ref,{i,x:SPOT1[i][0],y:SPOT1[i][1],s:SPOT1[i][2]}));
 else{const n=st.length,rows=n>26?5:4,L=Math.ceil(n/2),put=(k,x0,x1,from)=>{const cols=Math.ceil(k/rows);for(let i=0;i<k;i++){const c=Math.floor(i/rows),r=i%rows;out.set(st[from+i].ref,{i:from+i,x:x0+(x1-x0)*(c+.5)/cols+(r%2?10:-10),y:590-(r+.35)*(560/rows)+(c%2?12:-8),s:Math.min(.86,(x1-x0)/cols/140,560/rows/138)})}};put(L,20,400,0);put(n-L,800,1180,L)}
 ex.forEach((s,i)=>out.set(s.ref,{i,n:ex.slice(0,i+1).filter(q=>q.kind==='quest').length,x:act===1&&st.length===25?[440,520,680,760,600,470,730][i%7]:80+1040*(i+.5)/ex.length,y:act===1&&st.length===25?[84,64,64,84,60,170,170][i%7]:712,s:act===1?.5:.62}));
 return out};
export{art,sticker,empty,spots,inks,octopus,part as octoPart};
