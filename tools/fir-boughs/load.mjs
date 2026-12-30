import fs from 'fs'; export const D='/private/tmp/claude-501/s/254456189413/scratchpad/fir-src/';
export const j=JSON.parse(fs.readFileSync(D+'fir_tree_01_1k.gltf')); const bin=fs.readFileSync(D+'fir_tree_01.bin'); const N={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}, T={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
export const acc=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],A=T[a.componentType],n=a.count*N[a.type],o=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0); if(v.byteStride&&v.byteStride!==N[a.type]*A.BYTES_PER_ELEMENT) throw 'stride'; const b=bin.buffer.slice(o,o+n*A.BYTES_PER_ELEMENT); return new A(b)};
export const prim=(m,re)=>{const p=j.meshes[m].primitives.find(p=>re.test(j.materials[p.material].name)); return {P:acc(p.attributes.POSITION),N:acc(p.attributes.NORMAL),U:p.attributes.TEXCOORD_0!==undefined&&acc(p.attributes.TEXCOORD_0),C:acc(p.attributes.COLOR_0),C1:acc(p.attributes.COLOR_1),I:acc(p.indices)}};
export const comps=g=>{const n=g.P.length/3,f=new Uint32Array(n);for(let i=0;i<n;i++)f[i]=i;const F=x=>{while(f[x]!==x){f[x]=f[f[x]];x=f[x]}return x};
 // weld equal positions
 const H=new Map();for(let i=0;i<n;i++){const k=Math.round(g.P[i*3]*2e4)+','+Math.round(g.P[i*3+1]*2e4)+','+Math.round(g.P[i*3+2]*2e4);if(g.weld){const h=H.get(k);if(h!==undefined)f[F(i)]=F(h);else H.set(k,i)}}
 for(let i=0;i<g.I.length;i+=3){const a=F(g.I[i]);f[F(g.I[i+1])]=a;f[F(g.I[i+2])]=a}
 const id=new Map(),C=new Int32Array(n);for(let i=0;i<n;i++){const r=F(i);if(!id.has(r))id.set(r,id.size);C[i]=id.get(r)}return{C,n:id.size}};
