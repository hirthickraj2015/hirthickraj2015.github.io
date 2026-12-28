// Seven cut-paper creatures, keyed by the position of the act. Each one is drawn as its engineering problem.
import { A } from './art.js';
const{cut,oval,limb,P,curve,jit}=A;let uid=0;
const PAL=[null,
{g:'#F9B208',ink:'#25102B',a:'#D81E5B',b:'#17614A',c:'#0D3F33',d:'#FFF4D6',e:'#F2557F',btn:'#25102B',bt:'#FFF4D6'},
{g:'#FF7350',ink:'#25102B',a:'#3A1A5E',b:'#FFE45C',c:'#8ADACC',d:'#FFF4D6',e:'#D81E5B',btn:'#25102B',bt:'#FFF4D6'},
{g:'#86CDEB',ink:'#2A1038',a:'#D8480F',b:'#4A1942',c:'#FFD23F',d:'#FFF8E6',e:'#F58A3C',btn:'#2A1038',bt:'#FFF8E6'},
{g:'#F7A6C4',ink:'#2B0F2E',a:'#0B6B52',b:'#FFC928',c:'#C43B74',d:'#FFF4D6',e:'#F0592B',btn:'#2B0F2E',bt:'#FFF4D6'},
{g:'#0A6264',ink:'#FFF8E6',a:'#F9C22E',b:'#E8562A',c:'#F7A6C4',d:'#FFF8E6',e:'#9BD7E8',btn:'#F9C22E',bt:'#1D1030'},
{g:'#CBDD3B',ink:'#2A1038',a:'#6B2D8B',b:'#FF7A30',c:'#F7A6C4',d:'#FFF8E6',e:'#47195F',btn:'#2A1038',bt:'#FFF8E6'},
{g:'#2446C8',ink:'#FFF8E6',a:'#FF9EBB',b:'#FFC928',c:'#4FC28B',d:'#FFF8E6',e:'#FF6B3D',btn:'#FFC928',bt:'#1D1030'}];
const DK='#1D1030';let sd=1;
const seed=n=>{sd=n};
/* one piece of paper: hard shadow, then the sheet */
const pc=(pts,fill,o={})=>{const d=P(pts);return`<g class="pc ${o.c||''}" ${o.at||''}>${o.flat?'':`<path d="${d}" transform="translate(${o.sx||6} ${o.sy||8})" fill="${DK}" opacity=".2"/>`}<path class="sh" d="${d}" fill="${fill}"/>${o.in||''}</g>`};
const bl=(pts,fill,o={})=>pc(cut(pts,o.s||++sd,o.st||26,o.j||4),fill,o);
const ov=(x,y,rx,ry,fill,o={})=>pc(cut(oval(x,y,rx,ry,o.r||0,o.n||10),o.s||++sd,o.st||16,o.j||2.5),fill,o);
const tri=(pts,fill,o={})=>pc(jit(pts,2,++sd),fill,o);
const eye=(x,y,r,col,o={})=>`<g class="eye">${ov(x,y,r,r*.96,o.w||'#FFF8E6',{flat:o.flat})}<g class="pupil" data-r="${r*.32}">${ov(x+(o.dx||0),y+(o.dy||0),r*.5,r*.52,DK,{flat:1})}${ov(x+(o.dx||0)-r*.14,y+(o.dy||0)-r*.18,r*.15,r*.15,'#FFF8E6',{flat:1,st:6,j:1})}</g>${o.lid?pc(cut([[x-r*1.12,y-r*1.1],[x,y-r*1.25],[x+r*1.12,y-r*1.1],[x+r*1.1,y+r*(o.lid-1)*1.1+(o.tilt||0)],[x,y+r*(o.lid-1)*1.05],[x-r*1.1,y+r*(o.lid-1)*1.1-(o.tilt||0)]],++sd,14,2),col,{flat:1}):''}</g>`;
const finger=(x,y,a,l,w,col,nail,o={})=>{const L=limb([[x,y],[x+Math.cos(a)*l*.5+Math.cos(a+1.57)*l*(o.k||.08),y+Math.sin(a)*l*.5+Math.sin(a+1.57)*l*(o.k||.08)],[x+Math.cos(a)*l,y+Math.sin(a)*l]],[w,w*1.05,w*.86]);const t=L.at(.93);
 return pc(L.slice(0,1,++sd,1,2),col,{c:o.c,at:o.at,in:ov(t.x,t.y,w*.27,w*.33,nail,{flat:1,st:7,j:1,r:a+1.57})})};
/* a hand: palm and five fingers; ids lets the game address each finger */
const hand=(x,y,a,s,col,nail,o={})=>{let h='';const n=o.n||5,sp=o.sp||2.3;for(let i=0;i<n;i++){const b=a-sp/2+sp*i/(n-1);h+=finger(x+Math.cos(b)*s*.42,y+Math.sin(b)*s*.42,b,s*(i==0?.85:i==n-1?.95:1.18-Math.abs(i-(n-1)/2)*.08),s*.34*Math.min(1,5.6/n),col,nail,{at:o.id?`data-f="${i}"`:''})}
 return h+ov(x,y,s*.62,s*.56,col,{r:a})};
const arm=(ctrl,w,k,c1,c2,id,cutOff=0)=>{const L=limb(ctrl,w);let h='';for(let i=0;i<k-cutOff;i++)h+=pc(L.slice(i/k-(i?0:.02),(i+1)/k+.004,++sd),i%2?c2:c1,{at:`data-seg="${id}-${i}"`});return{h,L,end:L.at(1)}};
const say=(t,x,y,s,fill,rot=0,a='middle')=>`<text x="${x}" y="${y}" font-family="Londrina Solid" font-size="${s}" fill="${fill}" text-anchor="${a}" transform="rotate(${rot} ${x} ${y})">${t}</text>`;
const wrap=h=>`<g class="crea">${h}</g>`;

/* 1. THE REGROWER. Any limb that is not removed cleanly comes back twice. */
function regrower(o={}){sd=100;const mid='mo'+(++uid);const p=PAL[1],stage=o.stage||1,sg=n=>(o.seg||{})[n]||{},K=(n,d)=>Math.max(2,Math.min(8,sg(n).k||d)),X=n=>Math.min(K(n,4),sg(n).cut||0),hid=n=>o.aim===n?1:0,fn=n=>o.aim===n&&o.fingers||5,has=n=>!(o.gone||[]).includes(n);const part={};
 const crest=[[268,318,232,214],[318,262,298,146],[384,226,388,96],[458,214,490,92],[524,240,592,146]];
 crest.forEach(([x,y,tx,ty],i)=>{const nx=(ty-y)*.24,ny=-(tx-x)*.24;part[1+i]=pc(cut([[x-nx,y-ny],[(x+tx)/2-nx*.8+6,(y+ty)/2-ny*.8],[tx,ty],[(x+tx)/2+nx*.8+6,(y+ty)/2+ny*.8],[x+nx,y+ny+12],[x,y+44]],++sd,20,3),i%2?p.c:p.b,{at:`data-part="${1+i}"`})});
 const tail=limb([[560,742],[690,838],[826,798],[838,668],[756,628],[708,694]],[120,108,92,72,52,26]);
 for(let i=0;i<5;i++)part[6+i]=pc(tail.slice(i/5,(i+1)/5+.004,++sd,i==4),i%2?p.e:p.b,{at:`data-part="${6+i}"`});
 part[25]=bl([[292,268],[400,204],[512,226],[582,330],[612,480],[648,640],[596,778],[430,828],[262,800],[192,672],[214,500],[240,360]],p.a,{s:7,st:40,j:6,at:'data-part="25"'});
 const A2=arm([[262,430],[160,452],[84,372],[118,262]],[92,76,62,56],K(12,4),p.b,p.c,'12',X(12)),A3=arm([[232,610],[126,610],[64,690],[120,784]],[96,80,64,56],K(13,4),p.c,p.b,'13',X(13)),A4=arm([[606,612],[706,640],[790,590],[806,520]],[92,78,62,54],K(14,4),p.b,p.c,'14',X(14)),A5=arm([[348,250],[250,176],[226,82],[262,58]],[84,66,56,50],K(15,4),p.c,p.b,'15',X(15));
 part[12]=`<g data-part="12">${X(12)?'':`<g class="hand">${hand(118,232,-1.75,66,hid(12)?p.e:p.b,p.d,{id:hid(12),n:fn(12)})}</g>`}${A2.h}</g>`;part[13]=`<g data-part="13">${X(13)?'':`<g class="hand">${hand(146,806,.7,66,hid(13)?p.e:p.c,p.d,{id:hid(13),n:fn(13)})}</g>`}${A3.h}</g>`;part[14]=`<g data-part="14">${X(14)?'':`<g class="hand">${hand(806,492,-1.4,62,hid(14)?p.e:p.b,p.d,{id:hid(14),n:fn(14)})}</g>`}${A4.h}</g>`;part[15]=`<g data-part="15">${X(15)?'':`<g class="hand">${hand(284,46,-.25,56,hid(15)?p.e:p.c,p.d,{id:hid(15),n:fn(15)})}</g>`}${A5.h}</g>`;
 const A1=arm([[540,452],[668,500],[772,420],[752,282],[652,226]],[112,100,88,78,70],K(11,7),p.b,p.c,'11',X(11));
 part[11]=`<g data-part="11">${X(11)?'':`<g class="hand">${hand(622,196,-2.0,92,p.e,p.d,{id:hid(11),n:fn(11),sp:2.9})}</g>`}${A1.h}</g>`;
 for(let i=0;i<5;i++){const y=640+i*36,w=[118,136,142,130,100][i];part[16+i]=pc(cut([[430-w,y],[430,y+16],[430+w,y-4],[430+w-8,y+20],[430,y+44],[430-w+8,y+24]],++sd,22,3),i%2?p.g:p.d,{at:`data-part="${16+i}"`,sx:3,sy:4})}
 /* the face changes at every stage: smug, cross, wary, worried, cornered */
 const md=o.mood||0,lid=o.sleep?1.72:[.62,.5,.24,0,0][stage-1]+[0,.12,-.1,.2][md]*(stage<4),tilt=o.sleep?0:[0,14,8,-14,-22][stage-1]*[1,-1,1,.4][md];
 part[22]=eye(346,404,80,p.e,{lid:lid>0?lid:0,tilt,dx:16,dy:4});part[23]=eye(496,388,58,p.e,{lid:lid>0?lid+.1:0,tilt:-tilt,dx:10,dy:4});
 if(o.sleep)part[23]+=`<path d="M282 428q62 46 128 0M448 410q48 36 98 0" stroke="${DK}" stroke-width="10" fill="none"/>`;
 const M=[[[274,530],[360,560],[470,556],[566,502],[552,560],[470,610],[350,612]],[[284,556],[360,540],[470,532],[560,540],[540,586],[450,582],[350,596]],[[290,548],[380,556],[470,548],[556,528],[540,580],[450,600],[350,598]],[[318,590],[380,546],[450,540],[526,574],[500,604],[430,582],[360,600]],[[340,560],[400,528],[470,530],[510,570],[490,612],[420,622],[356,606]]][stage-1];
 const mt=cut(M,++sd,20,2);let teeth='';for(let i=0;i<7;i++){const x=306+i*34;teeth+=tri([[x-16,520],[x+18,518],[x+2,572-(i%2)*8]],p.d,{flat:1})}
 part[21]=`<g data-part="21">${pc(mt,DK,{flat:1})}<clipPath id="${mid}"><path d="${P(mt)}"/></clipPath><g clip-path="url(#${mid})"><g transform="translate(0 ${[0,8,10,22,14][stage-1]})">${teeth}</g>${ov(440,626,70,34,p.e,{flat:1})}</g></g>`;
 part[24]=ov(424,474,24,16,p.e,{sx:2,sy:3})+ov(416,472,5,5,DK,{flat:1,st:5,j:1})+ov(434,472,5,5,DK,{flat:1,st:5,j:1});
 const gh=(d,n)=>`<g class="ghost" data-ghost="${n}">${d.replace(/<path[^>]*opacity="\.2"\/>/g,'')}</g>`;
 let h='';const order=[1,2,3,4,5,6,7,8,9,10,15,12,13,14,25,16,17,18,19,20,24,22,23,21,11];
 order.forEach(n=>{h+=has(n)?part[n]:(o.ghost&&n<16?gh(part[n],n):'')});
 return wrap(h)}


/* 2. THE SMILER. The mask is delighted. The hands are hiding the evidence. */
function smiler(){sd=200;const mid='ms'+(++uid);const p=PAL[2];let h='';
 h+=bl([[90,820],[300,790],[560,806],[820,780],[850,850],[600,880],[260,884],[70,872]],p.e,{st:44});
 h+=bl([[60,800],[110,740],[220,730],[320,780],[350,850],[200,870],[60,860]],'#8E0F3B',{st:30})+tri([[40,850],[96,770],[128,862]],p.d)+tri([[104,866],[150,790],[196,868]],p.c)+tri([[176,872],[236,804],[258,874]],p.d)+tri([[10,880],[52,848],[84,890]],p.b);
 h+=bl([[430,190],[560,150],[680,220],[742,400],[770,600],[800,810],[620,846],[420,838],[300,790],[330,600],[352,380]],p.a,{st:46,j:6});
 h+=bl([[470,240],[556,214],[640,262],[660,356],[600,420],[500,404],[452,330]],'#5B3191',{st:26});
 h+=eye(596,300,44,'#5B3191',{lid:.5,tilt:14,dx:-14,dy:8})+bl([[560,372],[600,364],[640,378],[600,384]],DK,{flat:1,st:12});
 const a=arm([[372,560],[250,560],[200,640],[222,730]],[84,72,58,52],4,'#5B3191',p.a,'x');h+=hand(226,744,1.5,56,p.c,p.d,{sp:2})+a.h;
 const b=arm([[700,600],[830,590],[868,470],[826,356]],[92,76,62,54],4,'#5B3191',p.a,'y');h+=b.h;
 h+=finger(836,300,-1.95,128,34,p.c,p.d,{k:.02})+finger(806,300,-1.2,128,34,p.c,p.d,{k:-.02})+finger(850,326,-.5,58,28,p.c,p.d)+finger(850,342,-.1,50,26,p.c,p.d)+ov(822,330,46,42,p.c)+finger(796,340,.35,56,26,p.c,p.d);
 h+=pc(cut([[292,420],[312,414],[372,690],[350,696]],++sd,40,2),p.d);
 h+=ov(286,268,186,180,p.b,{st:26,n:12});
 h+=bl([[186,220],[222,178],[262,220],[224,202]],DK,{flat:1,st:12})+bl([[312,212],[350,170],[390,208],[350,194]],DK,{flat:1,st:12});
 h+=ov(172,300,34,26,p.g,{flat:1})+ov(404,290,34,26,p.g,{flat:1});
 const m=cut([[176,300],[290,330],[404,292],[380,372],[296,410],[208,378]],++sd,22,2);h+=pc(m,DK,{flat:1})+`<clipPath id="${mid}"><path d="${P(m)}"/></clipPath><g clip-path="url(#${mid})">${bl([[170,290],[290,322],[410,284],[404,326],[290,356],[176,336]],p.d,{flat:1})}${ov(300,408,60,30,p.e,{flat:1})}</g>`;
 h+=finger(330,470,-2.5,64,30,p.c,p.d)+finger(334,496,-2.8,62,30,p.c,p.d)+finger(338,522,-3.05,60,30,p.c,p.d)+ov(356,506,38,44,p.c);
 const c=arm([[690,650],[670,760],[560,772]],[84,68,54],3,p.a,'#5B3191','z');
 h+=pc(jit([[400,664],[556,646],[574,800],[418,818]],3,++sd),p.d,{in:say('10/10',482,722,56,p.e,-6)})+c.h+hand(556,770,2.9,40,p.c,p.d,{sp:1.8,n:4});
 return wrap(h)}

/* 3. THE GULPER. Swallows a whole stack at once, then lets words out through a straw. Its back is the roofline. */
function gulper(){sd=300;const p=PAL[3];let h='';
 [[330,640,300,820],[392,660,404,830],[452,670,500,820],[512,670,592,806]].forEach(([x,y,x2,y2],i)=>{const L=limb([[x,y],[(x+x2)/2+30,(y+y2)/2-10],[x2,y2]],[86,64,44]);h+=pc(L.slice(0,1,++sd),i%2?p.a:'#B23608')+bl([[x2-34,y2-10],[x2+10,y2-18],[x2+36,y2+14],[x2-44,y2+18]],p.b,{st:16})});
 const hl=limb([[724,600],[754,700],[736,800]],[96,78,54]);h+=pc(hl.slice(0,1,++sd),'#B23608')+bl([[672,802],[750,770],[800,806],[790,842],[676,844]],p.c,{st:18})+ov(776,772,18,18,p.d);
 const st=limb([[770,450],[850,440],[872,520],[866,620]],[70,34,24,22]);h+=pc(st.slice(0,1,++sd),p.e);
 [[866,662,12],[864,716,10],[868,768,8],[862,812,6]].forEach(([x,y,r])=>h+=ov(x,y,r,r*1.3,p.b,{st:7,j:1,sx:2,sy:3}));
 h+=bl([[196,420],[330,330],[470,238],[640,236],[790,244],[830,360],[816,520],[760,640],[600,690],[420,690],[280,660],[180,560]],p.a,{st:50,j:7});
 let r='';for(let i=0;i<5;i++){const t=i/5,x=196+t*290,y=404-t*196;r+=pc(jit([[x-12,y+26],[x+44,y-54],[x+104,y-52],[x+72,y+20]],4,++sd),i%2?p.b:'#6B2A60',{sx:3,sy:5})}
 for(let i=0;i<5;i++){const x=470+i*68;r+=pc(jit([[x,162],[x+76,160],[x+80,236],[x+4,240]],4,++sd),i%2?'#6B2A60':p.b,{sx:3,sy:5})}
 h+=r+pc(jit([[694,60],[764,56],[768,164],[700,166]],3,++sd),p.e)+pc(jit([[684,44],[776,38],[778,72],[688,76]],3,++sd),p.b);
 h+=bl([[60,380],[180,320],[300,400],[340,520],[290,640],[170,690],[50,640],[120,560],[60,500]],'#B23608',{st:36});
 h+=bl([[76,400],[180,352],[276,420],[304,520],[262,620],[166,660],[80,634],[150,556],[96,490]],DK,{flat:1,st:30});
 [[30,470,70,-.12,p.c],[92,520,74,.1,p.d],[20,560,66,.2,'#F7A6C4'],[118,440,60,.3,'#F7A6C4'],[176,500,64,-.2,p.c],[110,590,60,-.1,p.d]].forEach(([x,y,s,a,c])=>{const q=[[-s/2,-s/2],[s/2,-s/2],[s/2,s/2],[-s/2,s/2]].map(([u,v])=>[x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a)]);h+=pc(jit(q,4,++sd),c,{in:bl([[x-s*.28,y-6],[x+s*.28,y-9],[x+s*.28,y-1],[x-s*.28,y+2]],DK,{flat:1,st:20,j:1})+bl([[x-s*.28,y+10],[x+s*.1,y+8],[x+s*.1,y+15],[x-s*.28,y+17]],DK,{flat:1,st:20,j:1})})});
 h+=eye(372,430,58,'#F58A3C',{lid:.45,tilt:-10,dx:-20,dy:10});
 [[560,440],[640,520],[700,400],[520,570],[620,340]].forEach(([x,y],i)=>h+=ov(x,y,26-i*2,20,p.e,{flat:1}));
 return wrap(h)}

/* 4. THE STILTED GOOSE. Measures itself, stilts included. Its shadow tells the truth. */
function goose(){sd=400;const p=PAL[4];let h='';
 h+=bl([[540,800],[590,742],[680,730],[728,740],[742,690],[736,640],[770,606],[806,616],[858,632],[812,650],[800,700],[812,770],[780,840],[690,862],[600,852]],p.c,{flat:1,st:18})+bl([[640,850],[654,850],[656,876],[636,876]],p.c,{flat:1,st:18})+bl([[720,850],[736,850],[740,876],[718,876]],p.c,{flat:1,st:18});
 h+=bl([[40,846],[400,830],[860,850],[866,884],[420,890],[40,884]],p.c,{flat:1,st:50});
 const pole=(x1,y1,x2,y2)=>{const L=limb([[x1,y1],[(x1+x2)/2+4,(y1+y2)/2],[x2,y2]],[34,30,26]);let s='';for(let i=0;i<6;i++)s+=pc(L.slice(i/6,(i+1)/6+.003,++sd),i%2?p.d:p.b);return s};
 h+=pole(300,540,214,868)+pole(438,540,486,868);
 h+=bl([[200,580],[262,560],[310,556],[340,580],[270,604]],p.e,{st:18})+bl([[380,570],[440,552],[506,572],[490,600],[410,598]],p.e,{st:18});
 h+=bl([[116,380],[60,300],[150,330],[230,300],[330,276],[440,290],[520,380],[500,486],[400,560],[270,560],[170,500]],p.a,{st:40,j:6});
 const nk=limb([[446,400],[500,270],[438,170],[470,104]],[130,84,64,72]);h+=pc(nk.slice(0,1,++sd),p.a)+ov(478,96,60,52,p.a);
 h+=bl([[470,300],[520,350],[508,450],[440,500],[420,400]],p.d,{st:26});
 h+=bl([[526,70],[632,44],[606,92],[528,112]],p.e,{st:20})+bl([[520,108],[600,102],[536,128]],p.b,{st:16});
 h+=eye(484,82,22,p.a,{lid:.5,tilt:6,dx:4,dy:4})+pc(jit([[430,52],[512,30],[494,-52],[424,-30]],3,++sd),DK)+pc(jit([[404,64],[540,26],[544,44],[410,84]],3,++sd),DK)+pc(jit([[430,40],[510,18],[513,32],[433,54]],2,++sd),p.b,{flat:1});
 h+=bl([[180,400],[300,350],[400,400],[380,470],[280,500],[120,470]],'#0F8A69',{st:30})+bl([[200,430],[300,392],[360,424],[280,462]],p.a,{flat:1,st:24});
 let t=pc(jit([[36,-40],[92,-42],[96,850],[40,852]],2,++sd),p.b);for(let i=0;i<18;i++)t+=`<path d="M${40} ${-10+i*48}h${i%3?20:36}" stroke="${DK}" stroke-width="5"/>`;h+=t;
 h+=finger(118,470,3.0,70,30,'#0F8A69',p.d);
 h+=`<path d="M846 590V-34M826 -34h40M826 590h40" stroke="${p.ink}" stroke-width="7" stroke-dasharray="20 13" fill="none"/>`;
 return wrap(h)}

/* 5. THE CONSTRICTOR. Ate one short rush. Still digesting it an hour later, while the queue waits. */
function constrictor(){sd=500;const p=PAL[5];let h='';
 const L=limb([[240,196],[380,150],[560,190],[690,320],[600,470],[400,530],[210,590],[150,720],[290,820],[520,800],[700,760],[800,640],[760,560]],[92,104,96,110,250,300,160,84,70,60,52,40,20]);
 const tail=[];for(let i=0;i<26;i++){const t0=.52+i*.0185;tail.push(pc(L.slice(t0,Math.min(1,t0+.0195),++sd,i==25),i%2?p.b:p.a))}h+=tail.join('');
 for(let i=0;i<12;i++){if(i>4&&i<11)continue;const t0=i*.0236;h+=pc(L.slice(t0,t0+.025,++sd),i%2?p.b:p.a)}
 h+=pc(L.slice(.115,.525,++sd),p.a,{at:'data-bulge="1"'});
 const box=(x,y,s,a,c,w)=>{const q=[[-s/2,-s*.4],[s/2,-s*.4],[s/2,s*.4],[-s/2,s*.4]].map(([u,v])=>[x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a)]);return pc(jit(q,3,++sd),c,{sx:3,sy:4,in:w?ov(x-9,y-3,8,9,'#FFF8E6',{flat:1,st:6,j:1})+ov(x+11,y-3,8,9,'#FFF8E6',{flat:1,st:6,j:1})+ov(x-8,y-1,4,4,DK,{flat:1,st:5,j:.5})+ov(x+12,y-1,4,4,DK,{flat:1,st:5,j:.5})+bl([[x-8,y+12],[x+1,y+9],[x+12,y+12],[x+1,y+13]],DK,{flat:1,st:6,j:.5}):''})};
 [[616,330,64,.3],[560,398,74,-.2],[642,420,60,.1],[498,470,80,.15],[584,486,56,-.4],[420,520,76,-.1],[356,470,62,.3],[330,560,66,.12],[440,426,54,-.3],[496,556,50,.2],[268,602,48,-.2]].forEach(([x,y,s,a],i)=>h+=box(x,y,s,a,[p.c,p.e,p.d,p.b][i%4],1));
 h+=bl([[250,120],[170,104],[96,140],[70,196],[110,250],[200,268],[264,246]],p.a,{st:24})+ov(130,216,40,34,p.b,{flat:1})+eye(190,146,34,p.a,{lid:.42,tilt:-8,dx:-6,dy:6});
 h+=`<path d="M72 200q50 18 112 6" stroke="${DK}" stroke-width="9" fill="none"/><path d="M206 90l22-34M176 84l4-40M236 108l36-20" stroke="${p.c}" stroke-width="9"/>`;
 [[56,330,54,p.c],[56,404,50,p.d],[62,474,54,p.e],[52,548,48,p.b]].forEach(([x,y,s,c],i)=>{h+=`<path d="M${x-10} ${y+18}v18M${x+12} ${y+18}v18" stroke="${p.d}" stroke-width="6"/>`+box(x,y,s,i%2?.08:-.06,c,1)});
 return wrap(h)}

/* 6. THE HEADLESS SUCCESS. Its neck has snapped in two places. The head has not noticed. */
function snapped(){sd=600;const p=PAL[6];let h='';
 [[330,640,300,862],[420,660,430,862],[610,660,640,862]].forEach(([x,y,x2,y2],i)=>{const L=limb([[x,y],[(x+x2)/2+(i==1?14:-10),(y+y2)/2],[x2,y2]],[76,50,42]);h+=pc(L.slice(0,.86,++sd),i%2?p.e:p.a)+pc(L.slice(.86,1,++sd),DK)});
 h+=pc(jit([[688,640],[716,634],[760,858],[734,864]],3,++sd),p.d)+pc(jit([[660,632],[748,612],[752,640],[666,660]],3,++sd),p.b);
 h+=bl([[250,560],[340,480],[520,486],[690,500],[744,590],[720,690],[560,716],[380,712],[262,680]],p.a,{st:40,j:6});
 h+=pc(limb([[728,540],[800,560],[816,650]],[26,18,14]).slice(0,1,++sd),p.a)+ov(818,672,18,28,p.b);
 const pat=(x,y,r)=>ov(x,y,r,r*.8,p.b,{flat:1,n:6,st:24,j:8});h+=pat(360,570,40)+pat(460,640,46)+pat(560,560,44)+pat(650,630,36)+pat(470,530,22);
 const seg=(x1,y1,x2,y2,w1,w2)=>{const nx=(y2-y1),ny=-(x2-x1),l=Math.hypot(nx,ny),q=[];const z=(x,y,w,k)=>[0,1,2,3,4].map(i=>[x+nx/l*w*(i/2-1)/1,y+ny/l*w*(i/2-1)+(i%2?k:-k)]);return pc(z(x1,y1,w1,14).concat(z(x2,y2,w2,14).reverse()),p.a)};
 h+=seg(330,560,304,430,56,50)+pat(318,480,24);
 h+=`<g transform="rotate(16 420 330)">${seg(410,384,400,268,48,44)}${pat(406,326,22)}</g>`;
 h+=seg(268,226,262,150,42,40);
 [[372,420,404,396],[236,408,206,392],[356,238,330,214],[474,250,508,236],[214,246,186,262]].forEach(q=>h+=`<path d="M${q[0]} ${q[1]}L${q[2]} ${q[3]}" stroke="${p.ink}" stroke-width="9"/>`);
 h+=bl([[196,86],[250,50],[330,60],[420,92],[440,136],[390,166],[290,168],[206,150]],p.a,{st:24})+bl([[336,92],[424,96],[442,136],[388,166],[330,150]],p.c,{st:18})+ov(408,112,7,9,DK,{flat:1,st:6,j:1});
 h+=pc(limb([[236,64],[226,16]],[16,14]).slice(0,1,++sd),p.a)+ov(224,6,16,16,p.b)+pc(limb([[286,56],[294,8]],[16,14]).slice(0,1,++sd),p.a)+ov(296,-4,16,16,p.b)+bl([[206,96],[150,76],[166,118],[206,124]],p.e,{st:14});
 h+=eye(296,94,24,p.a,{dx:5,dy:-4})+`<path d="M330 140q44 24 96-6" stroke="${DK}" stroke-width="9" fill="none"/>`;
 h+=pc(jit([[520,60],[536,58],[552,470],[534,472]],2,++sd),DK)+bl([[536,52],[640,30],[790,60],[800,220],[690,204],[544,236]],p.d,{st:60})+pc(jit([[590,140],[622,112],[656,146],[728,72],[756,102],[660,202]],2,++sd),p.a,{flat:1});
 h+=`<g transform="rotate(-24 210 760)">${pc(jit([[130,740],[270,736],[272,776],[132,780]],3,++sd),p.d)}</g>`+ov(156,832,26,22,p.b,{n:6})+ov(214,848,16,14,p.a,{n:6});
 return wrap(h)}

/* 7. THE PANEL. Five heads, one table, one empty stool. */
function panel(){sd=700;const p=PAL[7];let h='';
 const neck=(c,w,col,c2,k)=>{const L=limb(c,w);let s='';for(let i=0;i<k;i++)s+=pc(L.slice(i/k,(i+1)/k+.005,++sd),i%2?c2:col);return s};
 h+=bl([[130,680],[200,560],[340,500],[560,500],[710,560],[780,680],[700,760],[200,760]],'#10206E',{st:46});
 h+=neck([[260,600],[190,480],[210,390]],[80,60,56],p.a,'#F06C96',5)+neck([[360,560],[330,360],[362,250]],[80,60,54],p.b,'#F0A500',7)+neck([[460,560],[480,440],[462,360]],[86,64,60],p.c,'#2E9E6A',4)+neck([[560,560],[620,360],[590,200]],[80,60,52],p.e,'#D94A1E',8)+neck([[660,610],[760,520],[742,420]],[80,60,54],p.d,'#E3D7B4',5);
 h+=pc(jit([[108,250],[292,236],[302,404],[118,414]],5,++sd),p.a)+eye(162,312,30,p.a,{lid:.3,dx:6,dy:8,flat:1})+eye(244,306,30,p.a,{lid:.3,dx:6,dy:8,flat:1})+`<path d="M128 312h68M210 306h70M196 310h14" stroke="${DK}" stroke-width="0"/><g fill="none" stroke="${DK}" stroke-width="8"><rect x="124" y="276" width="74" height="70" rx="6"/><rect x="208" y="270" width="74" height="70" rx="6"/></g><path d="M168 378l70-6" stroke="${DK}" stroke-width="9"/>`;
 h+=tri([[270,246],[376,22],[450,240]],p.b)+eye(362,158,26,p.b,{dx:4,dy:10,flat:1})+bl([[372,176],[476,214],[372,214]],'#F0A500',{st:16})+`<path d="M338 118l46-10" stroke="${DK}" stroke-width="10"/>`;
 h+=ov(462,330,92,86,p.c)+ov(462,362,52,44,DK,{flat:1})+ov(462,388,32,16,p.a,{flat:1})+eye(426,280,21,p.c,{dy:4,flat:1})+eye(498,278,21,p.c,{dy:4,flat:1});
 h+=bl([[530,80],[590,40],[656,72],[668,160],[640,230],[560,236],[522,170]],p.e,{st:22})+eye(596,126,42,p.e,{dx:-10,dy:12,flat:1})+`<path d="M556 70q40-22 80 0" stroke="${DK}" stroke-width="13" fill="none"/><path d="M574 204q22-18 48 2" stroke="${DK}" stroke-width="9" fill="none"/>`;
 h+=bl([[684,330],[742,300],[812,330],[826,400],[790,452],[700,452],[668,400]],p.d,{st:20})+eye(716,378,18,p.d,{dx:-4,dy:5,flat:1})+eye(776,376,18,p.d,{dx:-4,dy:5,flat:1})+`<path d="M726 420h40" stroke="${DK}" stroke-width="8"/><path d="M700 322l-12-44M744 302l4-46M790 316l22-40" stroke="${p.d}" stroke-width="12"/>`;
 h+=pc(jit([[30,640],[870,628],[880,712],[24,724]],5,++sd),p.e)+pc(jit([[70,716],[830,710],[812,866],[92,872]],5,++sd),'#C9371A');
 [[150,646,-.1],[330,640,.08],[520,642,-.05],[700,636,.1]].forEach(([x,y,a],i)=>{h+=pc(jit([[x-44,y-10],[x+40,y-18],[x+52,y+22],[x-34,y+28]],3,++sd),p.d,{sx:3,sy:4,in:`<path d="M${x-22} ${y-2}l46-5M${x-20} ${y+9}l50-5" stroke="${DK}" stroke-width="5"/>`})});
 h+=pc(jit([[404,628],[418,618],[470,676],[458,684]],1,++sd),p.b,{sx:3,sy:4})+pc(jit([[606,672],[664,620],[676,630],[618,684]],1,++sd),p.c,{sx:3,sy:4});
 h+=ov(450,802,82,20,p.b)+`<path d="M396 814l-22 70M450 822v64M504 814l22 70" stroke="${p.b}" stroke-width="14"/>`;
 return wrap(h)}

const draw=[null,regrower,smiler,gulper,goose,constrictor,snapped,panel];
/* The arms of the first creature: where each one runs, and where its hand is. */
export const ARMS={
 11:{c:[[540,452],[668,500],[772,420],[752,282],[652,226]],w:[112,100,88,78,70],hand:[622,196,-2.0,92,2.9]},
 12:{c:[[262,430],[160,452],[84,372],[118,262]],w:[92,76,62,56],hand:[118,232,-1.75,66,2.3]},
 13:{c:[[232,610],[126,610],[64,690],[120,784]],w:[96,80,64,56],hand:[146,806,.7,66,2.3]},
 14:{c:[[606,612],[706,640],[790,590],[806,520]],w:[92,78,62,54],hand:[806,492,-1.4,62,2.3]},
 15:{c:[[348,250],[250,176],[226,82],[262,58]],w:[84,66,56,50],hand:[284,46,-.25,56,2.3]}};
/* Panel colours: g ground, quiet the calmer ground for focus, lamp the button when the lights are down. */
const QUIET=[null,'#FCDD8F','#FFC9B8','#C7E7F4','#FBD3E0','#0B4F55','#E4ECA3','#1F3A9C'],LAMP=[null,'#F9B208','#FF9A7E','#86CDEB','#F7A6C4','#F9C22E','#CBDD3B','#FFC928'];
PAL.forEach((p,i)=>{if(p){p.quiet=QUIET[i];p.lamp=LAMP[i]}});
/* one limb in one piece */
const limbPiece=(ctrl,w,col)=>pc(limb(ctrl,w).slice(0,1,++sd,1,1.4),col,{sx:3,sy:4});
export{limbPiece,PAL,draw,pc,bl,ov,tri,eye,hand,finger,arm,seed,DK};
