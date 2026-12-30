# carves the hill above the Alpine Pass: rock bands, then running water (droplets) and falling stones, at 0.4 m; the road and what stands by it stay put
# run from tools/hill (which holds the hill as it was, and the road): uv run --python 3.12 --with numpy --with scipy --with numba --with pillow python ../carve-hill.py
# then copy hill.bin, hill.json, hill-shape.jpg and hill-cover.jpg to assets/fine
import numpy as np, json, sys, time
from numba import njit, prange
from scipy.ndimage import zoom, gaussian_filter, distance_transform_edt, map_coordinates
G=json.load(open('land.json')); R=json.load(open('road.json')); base=np.fromfile('land.f32','<f4').reshape(G['nz'],G['nx']).astype(np.float32)
D=0.4; NX=int((G['x1']-G['x0'])/D)+1; NZ=int((G['z1']-G['z0'])/D)+1
xs=np.linspace(G['x0'],G['x1'],NX); zs=np.linspace(G['z0'],G['z1'],NZ); print(NX,NZ)
jj,ii=np.meshgrid((zs-G['z0'])/G['st'],(xs-G['x0'])/G['st'],indexing='ij'); h=map_coordinates(base,[jj,ii],order=3,mode='nearest').astype(np.float32); h0=h.copy()
# distance to the road, everywhere
m=np.ones((NZ,NX),bool); X,Z=np.array(R['X']),np.array(R['Z'])
for t in np.linspace(0,1,4)[:-1]:
    xx=X*(1-t)+np.roll(X,-1)*t; zz=Z*(1-t)+np.roll(Z,-1)*t; i=np.round((xx-G['x0'])/D).astype(int); j=np.round((zz-G['z0'])/D).astype(int); ok=(i>=0)&(j>=0)&(i<NX)&(j<NZ); m[j[ok],i[ok]]=False
rd=(distance_transform_edt(m)*D).astype(np.float32)
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
rng=np.random.default_rng(4)
def noise(sx,sz,seed,octs=5):                                   # smooth noise, feature size in metres
    r=np.random.default_rng(seed); o=np.zeros((NZ,NX),np.float32); a=.5; s=0
    for k in range(octs):
        gx=int((xs[-1]-xs[0])/sx*2**k)+4; gz=int((zs[-1]-zs[0])/sz*2**k)+4
        if gx>NX or gz>NZ: break
        o+=a*zoom(r.random((gz,gx),dtype=np.float32),(NZ/gz,NX/gx),order=1 if k>4 else 3,grid_mode=False)[:NZ,:NX]; s+=a; a*=.5
    return o/s
edge=np.minimum.reduce([X2 for X2 in np.broadcast_arrays((xs-xs[0])[None,:],(xs[-1]-xs)[None,:],(zs-zs[0])[:,None],(zs[-1]-zs)[:,None])]); free=sst(5.5,26,rd)*sst(0,60,edge)            # where the hill may change, and how much
i=int(np.argmin(np.abs(np.array(R['S'])-R['view']))); a,b=X[(i+3)%len(X)]-X[i-3],Z[(i+3)%len(X)]-Z[i-3]; l=np.hypot(a,b); a/=l; b/=l; hx,hz=X[i]+b*12,Z[i]-a*12      # the terrace at the top, where the hut stands
u=(xs[None,:]-hx)*a+(zs[:,None]-hz)*b; v=(xs[None,:]-hx)*-b+(zs[:,None]-hz)*a; free=free*sst(14,40,np.hypot(np.maximum(0,np.abs(u+12)-34),v)); print('hut',hx,hz)
up=sst(110,250,h0)
high=sst(-430,-620,np.broadcast_to(zs[:,None],h.shape)); h=h*(1-high)+gaussian_filter(h[::4,::4],11).repeat(4,0).repeat(4,1)[:NZ,:NX]*high       # the old hill far above the road is made of squares: melt it first
def warped(sx,sz,seed,o=5):                                        # noise bent by other noise, so no straight lines
    a=noise(sx,sz,seed,o); w1=(noise(80,80,seed+50,3)-.5)*70/D; w2=(noise(80,80,seed+51,3)-.5)*70/D; J,I=np.meshgrid(np.arange(NZ),np.arange(NX),indexing='ij'); return map_coordinates(a,[J+w2,I+w1],order=1,mode='mirror').astype(np.float32)
crag=sst(.53,.66,warped(120,85,3)+.10*(up-.5))                       # where bare rock stands out of the hill
rib=1-np.abs(warped(70,190,1)*2-1); rib2=1-np.abs(warped(24,60,2)*2-1)
h+=free*(up*.7+.3)*((rib-.62)*30*(.45+.55*crag)+(rib2-.6)*10*crag)
bed=7.+4*noise(200,200,7); warp=(warped(70,70,5)-.5)*22; y=(h+warp)/bed; f=y-np.floor(y); step=np.floor(y)+sst(.45,.97,f)
h+=free*crag*(up*.7+.3)*(step*bed-warp-h)*.9
h+=free*(noise(2.6,2.6,8,3)-.5)*(.25+.9*crag)
@njit
def rain(h,free,n,seed,life,flow,dep):
    np.random.seed(seed); NZ,NX=h.shape
    for d in range(n):
        x=np.random.random()*(NX-3)+1; z=np.random.random()*(NZ-3)+1; dx=dz=0.; v=1.; w=1.; s=0.
        for t in range(life):
            i=int(x); j=int(z); u=x-i; q=z-j
            a,b,c,e=h[j,i],h[j,i+1],h[j+1,i],h[j+1,i+1]; gx=(b-a)*(1-q)+(e-c)*q; gz=(c-a)*(1-u)+(e-b)*u; y=a*(1-u)*(1-q)+b*u*(1-q)+c*(1-u)*q+e*u*q
            dx=dx*.12-gx*.88; dz=dz*.12-gz*.88; l=np.sqrt(dx*dx+dz*dz)
            if l<1e-6: break
            dx/=l; dz/=l; nx=x+dx; nz=z+dz
            if nx<1 or nz<1 or nx>=NX-2 or nz>=NZ-2: break
            i2=int(nx); j2=int(nz); u2=nx-i2; q2=nz-j2; y2=h[j2,i2]*(1-u2)*(1-q2)+h[j2,i2+1]*u2*(1-q2)+h[j2+1,i2]*(1-u2)*q2+h[j2+1,i2+1]*u2*q2; dy=y2-y
            cap=max(-dy,.004)*v*w*5.; fr=free[j,i]; flow[j,i]+=w
            if s>cap or dy>0:
                am=min(min(dy,s) if dy>0 else (s-cap)*.25,.03)
                s-=am; am*=fr; dep[j,i]+=am; h[j,i]+=am*(1-u)*(1-q); h[j,i+1]+=am*u*(1-q); h[j+1,i]+=am*(1-u)*q; h[j+1,i+1]+=am*u*q
            else:
                am=min(min((cap-s)*.22,-dy*.5),.02)*fr; s+=am
                for jj in range(-1,3):
                    for ii in range(-1,3):
                        k=max(0.,1.9-np.sqrt((ii-u)**2+(jj-q)**2)); h[min(max(j+jj,0),NZ-1),min(max(i+ii,0),NX-1)]-=am*k/7.9
            v=min(np.sqrt(max(v*v-dy*3,.05)),5.); w*=.985; x=nx; z=nz
@njit
def fall(h,free,hard,n,D,dep):                                     # loose stones slide until they lie at 36 degrees; hard rock stands
    NZ,NX=h.shape
    for k in range(n):
        for p in range(2):
            for j in range(1,NZ-1):
                for i in range(1,NX-1):
                    if (i+j)&1!=p: continue
                    for a,b in ((1,0),(-1,0),(0,1),(0,-1)):
                        d=h[j,i]-h[j+b,i+a]; lim=D/D*(.72+hard[j,i]*3.2)
                        if d>lim:
                            q=(d-lim)*.22*min(free[j,i],free[j+b,i+a]); h[j,i]-=q; h[j+b,i+a]+=q; dep[j+b,i+a]+=q; dep[j,i]-=q*.5
hard=(crag*sst(.25,.6,noise(24,24,11))).astype(np.float32); flow=np.zeros((NZ,NX),np.float32); dep=np.zeros((NZ,NX),np.float32); h=h.astype(np.float32); free=free.astype(np.float32); t=time.time()
# big gullies first, on a coarse grid, then finer and finer: each pass only adds its own change
for f,n,k,amp in ((8,110000,14,.6),(4,220000,10,.55),(2,420000,7,.5),(1,800000,5,.35)):
    g=gaussian_filter(h,f*.4) if f>1 else h; c=np.ascontiguousarray(g[::f,::f])/f; c0=c.copy(); fr=np.ascontiguousarray(free[::f,::f]); fl=np.zeros_like(c); de=np.zeros_like(c)      # (heights in cells, so the same rules hold at every size)
    rain(c,fr,n,f,160,fl,de); fall(c,fr,np.ascontiguousarray(hard[::f,::f]),k,D,de)
    J,I=np.meshgrid(np.arange(NZ)/f,np.arange(NX)/f,indexing='ij'); back=lambda a:map_coordinates(a,[J,I],order=1 if f==1 else 3,mode='nearest').astype(np.float32)
    h+=back(c-c0)*f*amp*(.3+.7*up); flow+=np.maximum(back(np.log1p(fl)),0); dep+=back(de)*f; print(f,round(time.time()-t),'s')
wet=sst(9,17,flow); turf=np.clip(1-crag*1.3-wet*.7,0,1)*sst(1.15,.75,np.hypot(*np.gradient(gaussian_filter(h,4),D)))
h=h*(1-turf)+gaussian_filter(h,3.2)*turf; h=h*.7+gaussian_filter(h,.8)*.3; h=h0*(1-sst(0,.02,free))+h*sst(0,.02,free); h=h.astype(np.float32)
print('moved',np.abs(h-h0).max(),np.abs(h-h0).mean()); np.savez('carved.npz',h=h)

def shade(h,x0,x1,z0,z1,fn):
    from PIL import Image
    gz,gx=np.gradient(h,D); n=np.sqrt(gx*gx+gz*gz+1); L=(-gx*.62+.45-gz*-.62*-1)/n; a=np.clip((L*.75+.25),0,1); Image.fromarray((a[z0:z1,x0:x1]*255).astype('u1')).save(fn)
shade(h,0,NX,0,NZ,'sh.png'); shade(h,900,1900,1600,2600,'sh2.png')

# what the ride loads: heights to move the hill by, and two pictures: which way every spot faces, and what lies there
from PIL import Image
st=4; dl=(h-h0)[::st,::st]; lo,hi=float(dl.min()),float(dl.max()); (((dl-lo)/(hi-lo)*65535).round().astype('<u2')).tofile('hill.bin')
gz,gx=np.gradient(h,D); flat=sst(3.7,5.6,rd); gx=gx*flat; gz=gz*flat; n=np.sqrt(gx*gx+gz*gz+1)
P=2560; rs=lambda a:np.asarray(Image.fromarray(a.astype('f4')).resize((P,P),Image.LANCZOS))
nx,nz=rs(-gx/n),rs(-gz/n)
# hollow or proud: how a spot sits among its neighbours, near and far
hol=np.clip(.5+(gaussian_filter(h,3)-h)*.35+(gaussian_filter(h[::4,::4],6).repeat(4,0).repeat(4,1)[:NZ,:NX]-h)*.06,0,1)
stone=np.clip(sst(.88,1.4,np.hypot(*np.gradient(gaussian_filter(h,1.5),D))+(noise(5,5,31,3)-.5)*.35)+crag*sst(.6,.95,np.hypot(gx,gz)),0,1)*sst(4.5,9,rd)*sst(0,25,edge)
scree=np.clip(sst(8.5,13.5,flow+(noise(9,9,32,3)-.5)*5)*sst(.25,.5,np.hypot(gx,gz))+sst(.15,.9,gaussian_filter(np.maximum(dep,0),4))*(.35+.65*up),0,1)*(1-stone)*sst(3.2,6.5,rd)
Image.fromarray(np.stack([np.clip(nx*127.5+127.5,0,255),np.clip(nz*127.5+127.5,0,255),rs(hol)*255],-1).clip(0,255).astype('u1')).save('hill-shape.jpg',quality=88,subsampling=0)
Image.fromarray((np.stack([rs(stone),rs(scree),rs(sst(6,16,flow))],-1).clip(0,1)*255).astype('u1')).resize((1536,1536),Image.LANCZOS).save('hill-cover.jpg',quality=86,subsampling=0)
json.dump({'x0':G['x0'],'z0':G['z0'],'size':[G['x1']-G['x0'],G['z1']-G['z0']],'n':[dl.shape[1],dl.shape[0]],'step':D*st,'lo':lo,'hi':hi},open('hill.json','w')); print(open('hill.json').read()); print('stone',stone.mean(),'scree',scree.mean())
