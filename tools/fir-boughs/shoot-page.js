import * as T from 'three';
const meta=await(await fetch('/meta.json')).json(), W=512,Hh=224,SS=3, COL=4, R=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}); R.setSize(W*SS,Hh*SS,false); R.outputColorSpace=T.SRGBColorSpace;
const tex=async(f,c)=>{const t=await new T.TextureLoader().loadAsync('/src/'+f);t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=16;if(c)t.colorSpace=T.SRGBColorSpace;return t};
const map=await tex('twig_diff_2k.jpg',1),al=await tex('twig_alpha_2k.png'),bk=await tex('textures/fir_tree_01_bark_diff_1k.jpg',1); bk.repeat.set(1.2,.1);bk.offset.set(0,.9);
const nm=new T.MeshLambertMaterial({map,alphaMap:al,alphaTest:.35,side:T.DoubleSide}),bm=new T.MeshLambertMaterial({map:bk,side:T.DoubleSide,color:0xbbaa99});
const sheet=()=>{const c=document.createElement('canvas');c.width=W*COL;c.height=Hh*Math.ceil(meta.length*3/COL);return c}; const col=sheet(),alp=sheet(),cc=col.getContext('2d'),ac=alp.getContext('2d'); cc.fillStyle='rgb(52,62,36)';cc.fillRect(0,0,col.width,col.height);ac.fillStyle='#000';ac.fillRect(0,0,alp.width,alp.height); cc.imageSmoothingQuality=ac.imageSmoothingQuality='high';
const out=[]; let n=0;
for(let i=0;i<meta.length;i++){const m=meta[i],buf=await(await fetch('/b'+i+'.bin')).arrayBuffer();let o=0;const f=c=>{const a=new Float32Array(buf,o,c);o+=c*4;return a},u=c=>{const a=new Uint32Array(buf,o,c);o+=c*4;return a};
 const geo=(V,I)=>{const g=new T.BufferGeometry(),ib=new T.InterleavedBuffer(V,8);g.setAttribute('position',new T.InterleavedBufferAttribute(ib,3,0));g.setAttribute('normal',new T.InterleavedBufferAttribute(ib,3,3));g.setAttribute('uv',new T.InterleavedBufferAttribute(ib,2,6));g.setIndex(new T.BufferAttribute(I,1));return g};
 const tv=f(m.tv),ti=u(m.ti),bv=f(m.bv),bi=u(m.bi),s=new T.Scene();s.add(new T.Mesh(geo(tv,ti),nm),new T.Mesh(geo(bv,bi),bm));s.add(new T.HemisphereLight(0xffffff,0x9a9a80,3.2));
 const e={len:m.len,v:[]};
 for(const a of [180,240,120]){ // looked at along the card's own normal: all from above
  const t=a*Math.PI/180, V=[0,Math.sin(t),Math.cos(t)], N=[0,Math.cos(t),-Math.sin(t)]; const xs=[],vs=[];for(let q=0;q<tv.length;q+=40){xs.push(tv[q]);vs.push(tv[q+1]*V[1]+tv[q+2]*V[2])}xs.sort((a,b)=>a-b);vs.sort((a,b)=>a-b);const L=vs.length,x0=-.03*m.len,x1=xs[L*.998|0]+.03,v0=vs[L*.004|0]-.02,v1=vs[L*.996|0]+.02;
  const cam=new T.OrthographicCamera(x0,x1,v1,v0,-9,9); const M=new T.Matrix4().makeBasis(new T.Vector3(1,0,0),new T.Vector3(...V),new T.Vector3().crossVectors(new T.Vector3(1,0,0),new T.Vector3(...V)));cam.quaternion.setFromRotationMatrix(M);cam.updateMatrixWorld();
  R.setClearColor(0,0);R.render(s,cam);const c=n%COL,r=n/COL|0,X=c*W,Y=r*Hh,pad=3; const tmp=document.createElement('canvas');tmp.width=W-2*pad;tmp.height=Hh-2*pad;const tc=tmp.getContext('2d');tc.imageSmoothingQuality='high';tc.drawImage(R.domElement,0,0,tmp.width,tmp.height);
  cc.save();cc.beginPath();cc.rect(X,Y,W,Hh);cc.clip();for(const g of [14,8,4,2])for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])cc.drawImage(tmp,X+pad+dx*g,Y+pad+dy*g);cc.drawImage(tmp,X+pad,Y+pad);cc.restore();
  const d=tc.getImageData(0,0,tmp.width,tmp.height);for(let q=0;q<d.data.length;q+=4){d.data[q]=d.data[q+1]=d.data[q+2]=d.data[q+3];d.data[q+3]=255}ac.putImageData(d,X+pad,Y+pad);
  e.v.push({a,x:[x0,x1].map(v=>+v.toFixed(3)),y:[v0,v1].map(v=>+v.toFixed(3)),t:[X+pad,Y+pad,tmp.width,tmp.height]});n++}
 out.push(e)}
window.done={'boughs.jpg':col.toDataURL('image/jpeg',.86),'boughs-a.jpg':alp.toDataURL('image/jpeg',.82),'boughs.json':JSON.stringify({w:col.width,h:col.height,b:out})};
