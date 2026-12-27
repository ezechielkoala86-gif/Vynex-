# Vidéos d'appel simulées : photos libres animées, compressées en VP8 à bas débit comme pendant un appel.
import numpy as np,subprocess,os,skimage,cv2
from sklearn.datasets import load_sample_images
D=os.path.join(os.path.dirname(skimage.__file__),'data')
def rd(n): return cv2.cvtColor(cv2.imread(os.path.join(D,n)),cv2.COLOR_BGR2RGB)
s=load_sample_images().images
train={n:rd(n) for n in ['astronaut.png','coffee.png','rocket.jpg','motorcycle_left.png','ihc.png','camera.png','brick.png','grass.png','gravel.png','page.png','hubble_deep_field.jpg','coins.png']};train['flower']=s[1]
test={'chelsea':rd('chelsea.png'),'china':s[0]}
W,H=360,480;rng=np.random.default_rng(1)
def clip(im,n=12):
    h,w=im.shape[:2];k0=max(W/w,H/h);z=k0*rng.uniform(1.0,1.5);zz=rng.uniform(-.004,.004);cx=rng.uniform(0,1);cy=rng.uniform(0,1);vx,vy=rng.normal(0,.6,2);fl=rng.random()<.5;g=rng.uniform(.55,1.15);out=[]
    for i in range(n):
        k=max(k0,z*(1+zz*i));mw,mh=w*k-W,h*k-H;x=np.clip(mw*cx+vx*i,0,mw);y=np.clip(mh*cy+vy*i,0,mh)
        f=cv2.warpAffine(im,np.float32([[k,0,-x],[0,k,-y]]),(W,H),flags=cv2.INTER_AREA if k<1 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
        if fl:f=f[:,::-1]
        out.append(np.clip(f*g+rng.normal(0,1.5,f.shape),0,255).astype('uint8'))
    return np.stack(out)
def code(c,kb):
    p=subprocess.run(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','15','-i','-','-c:v','libvpx','-deadline','realtime','-cpu-used','8','-b:v',f'{kb}k','-maxrate',f'{kb}k','-bufsize',f'{kb}k','-f','ivf','/tmp/c.ivf'],input=c.tobytes())
    r=subprocess.run(['ffmpeg','-v','error','-i','/tmp/c.ivf','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    return np.frombuffer(r,'uint8').reshape(-1,H,W,3)
Y=lambda c:(c.astype('float32')@np.float32([.299,.587,.114]))
def make(src,reps):
    a=[];b=[]
    for r in range(reps):
        for im in src.values():
            c=clip(im);d=code(c,int(rng.choice([120,180,260,380,550])));n=min(len(c),len(d))
            for i in (n-1,n-5): a.append(Y(d[i]));b.append(Y(c[i]))
    return np.stack(a).round().astype('uint8'),np.stack(b).round().astype('uint8')
if __name__=='__main__':
    x,y=make(train,14);tx,ty=make(test,6);np.savez('d.npz',x=x,y=y,tx=tx,ty=ty);print(x.shape,tx.shape,-10*np.log10(((tx/255.-ty/255.)**2).mean()))
