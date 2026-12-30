import fs from 'fs'; import {prim,comps} from './load.mjs';
const out=[]; const all={trees:[]};
for(const m of [0,1,2]){ const b=prim(m,/fir_tree_01_bark/); b.weld=true; const c=comps(b), nb=b.P.length/3;
 const tr=prim(m,/trunk/), ax=[]; { const s={}; for(let i=0;i<tr.P.length;i+=3){const k=Math.round(tr.P[i+1]*4);const a=s[k]||(s[k]=[0,0,0]);a[0]+=tr.P[i];a[1]+=tr.P[i+2];a[2]++} for(const k in s) ax[k]=[s[k][0]/s[k][2],s[k][1]/s[k][2]]; }
 const axis=y=>{let k=Math.round(y*4);while(k>=0&&!ax[k])k--;return ax[Math.max(k,0)]||[0,0]};
 // rings of 4..6 verts along each curve: use uv.y? simply sample points sorted by distance from start
 const V=Array.from({length:c.n},()=>[]); for(let i=0;i<nb;i++)V[c.C[i]].push(i);
 const L=V.map(v=>{let near=1e9,s=0,far=0,e=0;for(const i of v){const [x,z]=axis(b.P[i*3+1]);const r=Math.hypot(b.P[i*3]-x,b.P[i*3+2]-z);if(r<near){near=r;s=i}if(r>far){far=r;e=i}}return{v,near,far,s,e}});
 const main=L.map((l,i)=>l.near<0.12&&l.far>0.25?i:-1).filter(i=>i>=0), grp=new Int32Array(c.n).fill(-1); main.forEach((i,k)=>grp[i]=k);
 // sub-branches join whichever branch they start on
 const key=(x,y,z,s)=>Math.floor(x/s)+','+Math.floor(y/s)+','+Math.floor(z/s);
 let left=L.map((_,i)=>i).filter(i=>grp[i]<0); for(let pass=0;pass<8&&left.length;pass++){const next=[];for(const i of left){let best=.12+pass*.12,g=-1;const S=L[i].v;for(let q=0;q<c.n;q++)if(grp[q]>=0)for(const a of L[q].v)for(const o of [L[i].s,S[0],S[S.length-1]]){const d=Math.hypot(b.P[a*3]-b.P[o*3],b.P[a*3+1]-b.P[o*3+1],b.P[a*3+2]-b.P[o*3+2]);if(d<best){best=d;g=grp[q]}}if(g>=0)L[i].want=g;else next.push(i)}for(const i of left)if(L[i].want!==undefined)grp[i]=L[i].want;left=next}
 console.log('tree',m,'branches',c.n,'main',main.length,'unplaced',left.length);
 const G=new Map();for(let i=0;i<nb;i++){if(grp[c.C[i]]<0)continue;const k=key(b.P[i*3],b.P[i*3+1],b.P[i*3+2],.2);(G.get(k)||G.set(k,[]).get(k)).push(i)}
 const t=prim(m,/twig/),tc=comps(t),nt=t.P.length/3,cx=new Float64Array(tc.n*4);for(let i=0;i<nt;i++){const k=tc.C[i]*4;cx[k]+=t.P[i*3];cx[k+1]+=t.P[i*3+1];cx[k+2]+=t.P[i*3+2];cx[k+3]++}
 const tg=new Int32Array(tc.n).fill(-1);let lost=0;for(let i=0;i<tc.n;i++){const x=cx[i*4]/cx[i*4+3],y=cx[i*4+1]/cx[i*4+3],z=cx[i*4+2]/cx[i*4+3];let bd=1e9,g=-1;for(let R=1;R<=3&&g<0;R++)for(let a=-R;a<=R;a++)for(let d=-R;d<=R;d++)for(let e=-R;e<=R;e++){const h=G.get(key(x+a*.2,y+d*.2,z+e*.2,.2));if(h)for(const q of h){const D=(b.P[q*3]-x)**2+(b.P[q*3+1]-y)**2+(b.P[q*3+2]-z)**2;if(D<bd){bd=D;g=grp[c.C[q]]}}}if(g<0)lost++;tg[i]=g}
 const count=new Int32Array(main.length);for(const g of tg)if(g>=0)count[g]++;
 const list=main.map((i,k)=>{const l=L[i],P=o=>[b.P[o*3],b.P[o*3+1],b.P[o*3+2]],s=P(l.s),e=P(l.e);return{k,s,e,len:Math.hypot(e[0]-s[0],e[1]-s[1],e[2]-s[2]),needles:count[k]}});
 console.log(' twigs lost',lost,'of',tc.n); console.log(list.sort((a,b)=>b.needles-a.needles).slice(0,14).map(o=>`#${o.k} y${o.s[1].toFixed(1)} len${o.len.toFixed(1)} drop${(o.e[1]-o.s[1]).toFixed(1)} n${o.needles}`).join('\n')); console.log(' median needles',list[list.length>>1].needles);
 all.trees.push({m,list});
 // keep everything needed to cut out one bough
 fs.writeFileSync(`t${m}-tg.bin`,Buffer.from(tg.buffer)); fs.writeFileSync(`t${m}-tc.bin`,Buffer.from(tc.C.buffer)); fs.writeFileSync(`t${m}-bg.bin`,Buffer.from(Int32Array.from(c.C,x=>grp[x]).buffer)); }
fs.writeFileSync('boughs.json',JSON.stringify(all));
