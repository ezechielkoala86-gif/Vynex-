import numpy as np,jax,jax.numpy as J,time,sys
from jax import lax
d=np.load('d.npz');x,y=[d[k].astype('float32')/255 for k in 'xy'];tx,ty=[d[k].astype('float32')/255 for k in ('tx','ty')]
import cv2
sharp=lambda a:np.stack([np.clip(i+.35*(i-cv2.GaussianBlur(i,(0,0),1.2)),0,1) for i in a])
Ys=sharp(y);C=8;L=3
def pack(a): return J.stack([a[:,::2,::2],a[:,::2,1::2],a[:,1::2,::2],a[:,1::2,1::2]],-1)
def unpack(p):
    b,h,w,_=p.shape;return J.stack([J.stack([p[...,0],p[...,1]],-1).reshape(b,h,w*2),J.stack([p[...,2],p[...,3]],-1).reshape(b,h,w*2)],2).reshape(b,h*2,w*2)
@jax.custom_vjp
def clip(v): return J.clip(v,0,1)
clip.defvjp(lambda v:(J.clip(v,0,1),v),lambda v,g:(g*J.where((v<0)|(v>1),.05,1.),))
q=lambda v:v+lax.stop_gradient(J.round(v*255)/255-v)
def conv(h,w,b): return lax.conv_general_dilated(J.pad(h,((0,0),(1,1),(1,1),(0,0)),mode='edge'),w,(1,1),'VALID',dimension_numbers=('NHWC','HWIO','NHWC'))+b
def net(p,a):
    h=pack(a);y0=h
    for i,(w,b) in enumerate(p[:-1]): h=q(clip(conv(h,w,b)))
    r=q(clip(conv(h,*p[-1])*1+.5));return unpack(y0+(r-.5)*.5)
r=np.random.default_rng(0);p=[];n=4
for o in [C]*L+[4]:
    w=r.normal(0,(1.4 if o!=4 else .1)/np.sqrt(9*n),(3,3,n,o)).astype('float32');p.append((J.array(w),J.full(o,.3 if o!=4 else 0.)));n=o
g=lambda a:(a[:,1:]-a[:,:-1],a[:,:,1:]-a[:,:,:-1])
def loss(p,a,t):
    o=net(p,a);return J.sqrt((o-t)**2+1e-5).mean()+.5*sum(J.abs(u-v).mean() for u,v in zip(g(o),g(t)))
T=int(sys.argv[1])
@jax.jit
def step(p,m,v,i,a,t):
    l,gr=jax.value_and_grad(loss)(p,a,t);lr=2e-3*.5*(1+J.cos(J.pi*i/T))+1e-5
    m=jax.tree.map(lambda m,g:.9*m+.1*g,m,gr);v=jax.tree.map(lambda v,g:.999*v+.001*g*g,v,gr)
    return jax.tree.map(lambda p,m,v:p-lr*(m/(1-.9**(i+1)))/(J.sqrt(v/(1-.999**(i+1)))+1e-8),p,m,v),m,v,l
z=jax.tree.map(J.zeros_like,p);m,v=z,z;S=96;t0=time.time();f=jax.jit(net)
psnr=lambda a,b:-10*np.log10(((a-b)**2).mean())
hf=lambda a:float(np.abs(a-cv2.GaussianBlur(a,(0,0),1.5)).mean())
def rep(i,l):
    o=np.asarray(f(p,tx));print(i,round(float(l),5),'PSNR %.2f -> %.2f'%(psnr(tx,ty),psnr(o,ty)),'cible nette %.2f -> %.2f'%(psnr(tx,sharp(ty)),psnr(o,sharp(ty))),'detail',*['%.4f'%np.mean([hf(k) for k in q]) for q in (tx,o,ty)],round(time.time()-t0),flush=True)
for i in range(T):
    k=r.integers(0,len(x),16);u=r.integers(0,(x.shape[1]-S)//2,16)*2;w=r.integers(0,(x.shape[2]-S)//2,16)*2
    a=np.stack([x[k[j],u[j]:u[j]+S,w[j]:w[j]+S] for j in range(16)]);t=np.stack([Ys[k[j],u[j]:u[j]+S,w[j]:w[j]+S] for j in range(16)])
    if i%2:a,t=a[:,:,::-1],t[:,:,::-1]
    p,m,v,l=step(p,m,v,i,a,t)
    if i%2000==1999 or i==199: rep(i+1,l)
np.savez('p.npz',**{f'w{i}':np.asarray(w) for i,(w,b) in enumerate(p)},**{f'b{i}':np.asarray(b) for i,(w,b) in enumerate(p)})
import pickle
o=np.asarray(f(p,tx));cv2.imwrite('cmp.png',np.concatenate([np.concatenate([tx[k],o[k],ty[k]],1) for k in (0,2)],0)*255)
