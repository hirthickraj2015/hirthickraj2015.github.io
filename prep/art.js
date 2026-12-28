// Drawing and motion helpers for every scene. No dependencies, no user text.
export const A = {};
A.rng=s=>{let a=(s*2654435761)>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const f=n=>Math.round(n*10)/10;
A.P=(p,open)=>'M'+p.map(q=>f(q[0])+' '+f(q[1])).join('L')+(open?'':'Z');
/* Catmull-Rom sampled into short straight snips: what scissors really do. */
A.curve=(pts,step=14,open=false)=>{const n=pts.length,o=[];const g=i=>open?pts[Math.max(0,Math.min(n-1,i))]:pts[(i%n+n)%n];
 for(let i=0;i<(open?n-1:n);i++){const[a,b,c,d]=[g(i-1),g(i),g(i+1),g(i+2)];const L=Math.hypot(c[0]-b[0],c[1]-b[1]);const k=Math.max(1,Math.round(L/step));
  for(let j=0;j<k;j++){const t=j/k,t2=t*t,t3=t2*t;o.push([0,1].map(z=>.5*(2*b[z]+(c[z]-a[z])*t+(2*a[z]-5*b[z]+4*c[z]-d[z])*t2+(3*b[z]-a[z]-3*c[z]+d[z])*t3)))}}
 if(open)o.push(pts[n-1]);return o};
A.jit=(pts,j,seed)=>{const r=A.rng(seed);return pts.map(p=>[p[0]+(r()-.5)*j,p[1]+(r()-.5)*j])};
A.cut=(pts,seed=1,step=22,j=3)=>A.jit(A.curve(pts,step),j,seed);
A.oval=(cx,cy,rx,ry,rot=0,n=10)=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2,x=Math.cos(a)*rx,y=Math.sin(a)*ry,c=Math.cos(rot),s=Math.sin(rot);return[cx+x*c-y*s,cy+x*s+y*c]});
/* A tapering limb. Returns {pts,at(t),slice(t0,t1)} */
A.limb=(ctrl,widths)=>{const c=A.curve(ctrl,6,true),n=c.length-1;
 const w=t=>{const x=t*(widths.length-1),i=Math.min(widths.length-2,Math.floor(x));return widths[i]+(widths[i+1]-widths[i])*(x-i)};
 const at=t=>{const x=Math.max(0,Math.min(1,t))*n,i=Math.min(n-1,Math.floor(x)),k=x-i;const p=[c[i][0]+(c[i+1][0]-c[i][0])*k,c[i][1]+(c[i+1][1]-c[i][1])*k];const a=c[Math.max(0,i-2)],b=c[Math.min(n,i+3)];const an=Math.atan2(b[1]-a[1],b[0]-a[0]);return{x:p[0],y:p[1],a:an,w:w(t)}};
 const side=(t,s)=>{const q=at(t);return[q.x-Math.sin(q.a)*q.w/2*s,q.y+Math.cos(q.a)*q.w/2*s]};
 const slice=(t0,t1,seed=1,cap=0,j=2.4)=>{const k=Math.max(2,Math.round((t1-t0)*n/4));const l=[],r=[];for(let i=0;i<=k;i++){const t=t0+(t1-t0)*i/k;l.push(side(t,1));r.unshift(side(t,-1))}
  if(cap){const q=at(t1),m=[];for(let i=1;i<6;i++){const a=q.a+Math.PI/2-Math.PI*i/6;m.push([q.x+Math.cos(a)*q.w/2,q.y+Math.sin(a)*q.w/2])}l.push(...m)}
  return A.jit(l.concat(r),j,seed)};
 return{at,side,slice,c}};
/* ---- motion: every animation is registered so a tap can finish it ---- */
const live=new Set();A.reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||A.still===true;
A.ease={out:'cubic-bezier(.2,.8,.2,1)',in:'cubic-bezier(.5,0,.9,.4)',io:'cubic-bezier(.6,0,.3,1)',lin:'linear'};
A.mo=(el,k,o={})=>{if(!el||!el.animate)return Promise.resolve();const d=A.reduced()?1:(o.d||300);
 const an=el.animate(k,{duration:d,delay:A.reduced()?0:(o.delay||0),easing:o.e||A.ease.out,fill:o.fill||'both',iterations:o.n||1});live.add(an);
 return an.finished.then(()=>{live.delete(an);return an},()=>{live.delete(an)})};
A.wait=ms=>{if(A.reduced())return Promise.resolve();return new Promise(r=>{const t={finish(){clearTimeout(id);live.delete(t);r()}};const id=setTimeout(()=>{live.delete(t);r()},ms);live.add(t)})};
/* tween any numbers, still skippable */
A.tween=(from,to,d,cb,e=t=>1-Math.pow(1-t,3))=>{const mix=(a,b,k)=>Array.isArray(a)?a.map((v,i)=>mix(v,b[i],k)):typeof a=='object'?Object.fromEntries(Object.keys(a).map(q=>[q,mix(a[q],b[q]??a[q],k)])):a+(b-a)*k;
 if(A.reduced()){cb(to);return Promise.resolve()}return new Promise(r=>{let raf,t0=performance.now();const t={finish(){cancelAnimationFrame(raf);live.delete(t);cb(to);r()}};live.add(t);const f=n=>{const k=Math.min(1,(n-t0)/d);cb(k<1?mix(from,to,e(k)):to);if(k<1)raf=requestAnimationFrame(f);else{live.delete(t);r()}};raf=requestAnimationFrame(f)})};
A.busy=()=>live.size>0;
A.skip=()=>{[...live].forEach(a=>{try{a.finish()}catch(e){}})};
/* Drawings are strings written in these files only. They are parsed as SVG, never put in as HTML. */
A.frag=h=>{const d=new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">'+h+'</svg>','image/svg+xml');const e=d.querySelector('parsererror');if(e)throw new Error('drawing: '+e.textContent.slice(0,200));return document.importNode(d.documentElement,true)};
A.el=h=>A.frag(h).firstElementChild;
A.fill=(g,h)=>{g.replaceChildren(...A.frag(h).childNodes);return g};
A.svg=(box,h,attrs={})=>{const e=A.frag(h);e.setAttribute('viewBox',box);e.setAttribute('aria-hidden','true');for(const k in attrs)e.setAttribute(k,attrs[k]);return e};
A.esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
