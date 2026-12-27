import json,asyncio,base64,cv2,numpy as np,skimage,os
from playwright.async_api import async_playwright
s=json.load(open('shaders.json'));d=np.load('d.npz')
D=os.path.join(os.path.dirname(skimage.__file__),'data')
b64=lambda im:'data:image/png;base64,'+base64.b64encode(cv2.imencode('.png',im)[1]).decode()
im=cv2.imread(D+'/chelsea.png');im=cv2.resize(im[:,60:285],(360,480))
g=d['tx'][2]
JS='''async([s,img,gray])=>{
const c=document.createElement('canvas');const gl=c.getContext('webgl',{preserveDrawingBuffer:true});const bad=[];
const sh=(t,x)=>{const o=gl.createShader(t);gl.shaderSource(o,x);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))bad.push(gl.getShaderInfoLog(o));return o};
const prog=f=>{const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,'attribute vec2 a;varying vec2 v;void main(){v=a*0.5+0.5;gl_Position=vec4(a,0.0,1.0);}'));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,f));gl.bindAttribLocation(p,0,'a');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))bad.push('lien '+gl.getProgramInfoLog(p));return p};
const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
const tex=(w,h,src)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const [k,x] of [[gl.TEXTURE_MIN_FILTER,src=='lin'||src instanceof Image?gl.LINEAR:gl.NEAREST],[gl.TEXTURE_MAG_FILTER,src=='lin'||src instanceof Image?gl.LINEAR:gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,x);
 if(src instanceof Image){gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src)}else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return {t,f,w,h}};
const run=(p,ins,px,out,extra)=>{gl.useProgram(p);ins.forEach((x,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,x.t);gl.uniform1i(gl.getUniformLocation(p,'t'+i),i)});gl.uniform2f(gl.getUniformLocation(p,'px'),px[0],px[1]);extra&&extra(p);gl.bindFramebuffer(gl.FRAMEBUFFER,out?out.f:null);gl.viewport(0,0,out?out.w:c.width,out?out.h:c.height);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)};
const load=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=u});const res={};
{const i=await load(gray),w=i.width,h=i.height,S=tex(w,h,i);let h2=[tex(w/2,h/2)];run(prog(s.S.PACK),[S],[1/w,1/h],h2[0]);
 const L=[...new Set(s.net.map(n=>n.layer))];for(const l of L){const o=[];for(const n of s.net.filter(n=>n.layer==l)){const t=tex(w/2,h/2);run(prog(n.src),h2,[2/w,2/h],t);o.push(t)}h2=o}
 const E=tex(w,h,'lin');run(prog(s.S.MERGE),[S,h2[0]],[1/w,1/h],E);c.width=w;c.height=h;run(prog(s.S.SCREEN),[E],[1/w,1/h],null);res.ia=c.toDataURL();c.width=w*2;c.height=h*2;run(prog(s.S.SCREEN),[E],[1/w,1/h],null);res.ia2=c.toDataURL();run(prog('precision highp float;varying vec2 v;uniform sampler2D t0;void main(){gl_FragColor=texture2D(t0,v);}'),[S],[1,1],null);res.brut2=c.toDataURL()}
const i=await load(img),w=i.width,h=i.height,S=tex(w,h,i);c.width=w;c.height=h;
for(const k in s.fx){run(prog(s.fx[k]),[S],[1/w,1/h],null,p=>{const u=n=>gl.getUniformLocation(p,n);gl.uniform1f(u('time'),7.3);gl.uniform1f(u('ratio'),h/w);gl.uniformMatrix2fv(u('up'),false,[1,0,0,1]);gl.uniformMatrix2fv(u('down'),false,[1,0,0,1])});res[k]=c.toDataURL()}
// téléphone tourné : l'image du capteur est couchée, l'effet doit rester à l'endroit
{const r=document.createElement('canvas');r.width=h;r.height=w;const x=r.getContext('2d');x.translate(0,w);x.rotate(-Math.PI/2);x.drawImage(i,0,0);const j=await load(r.toDataURL()),T=tex(h,w,j);c.width=h;c.height=w;
 const an=90*Math.PI/180,C=Math.cos(an),N=Math.sin(an);run(prog(s.fx.neige),[T],[1/h,1/w],null,p=>{const u=n=>gl.getUniformLocation(p,n);gl.uniform1f(u('time'),7.3);gl.uniform1f(u('ratio'),h/w);gl.uniformMatrix2fv(u('down'),false,[C,N,-N,C]);gl.uniformMatrix2fv(u('up'),false,[C,-N,N,C])});
 r.width=w;r.height=h;const y=r.getContext('2d');y.translate(w,0);y.rotate(Math.PI/2);y.drawImage(c,0,0);res.neige90=r.toDataURL()}
return [bad,gl.getError(),res]}'''
async def m():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);p=await b.new_page();bad,e,r=await p.evaluate(JS,[s,b64(im),b64(g)]);print('erreurs',bad,e)
        r={k:cv2.imdecode(np.frombuffer(base64.b64decode(x.split(',')[1]),'uint8'),1) for k,x in r.items()}
        from importlib import util
        print('écart avec le modèle entraîné',np.abs(r['ia'][...,0].astype(float)-REF).max(),np.abs(r['ia'][...,0].astype(float)-REF).mean())
        print('neige à l endroit',np.abs(r['neige90'].astype(float)-r['neige']).mean())
        L=[im]+[r[k] for k in s['fx']];
        for x,n in zip(L,['Aucun']+list(s['fx'])): cv2.putText(x,n,(8,30),0,1,(0,0,0),5);cv2.putText(x,n,(8,30),0,1,(255,255,255),2)
        while len(L)%6: L.append(np.zeros_like(im))
        cv2.imwrite('fx.png',cv2.resize(np.concatenate([np.concatenate(L[i:i+6],1) for i in range(0,len(L),6)],0),None,fx=.6,fy=.6,interpolation=cv2.INTER_AREA))
        cv2.imwrite('av.png',np.concatenate([r['brut2'][300:900,60:660],r['ia2'][300:900,60:660]],1))
p=np.load('p.npz')
def ref(a):
    a=a.astype('float32')/255;h=np.stack([a[::2,::2],a[::2,1::2],a[1::2,::2],a[1::2,1::2]],-1);y0=h;n=len(p.files)//2
    for l in range(n):
        q=np.pad(h,((1,1),(1,1),(0,0)),mode='edge');o=sum(q[i:i+h.shape[0],j:j+h.shape[1]]@p[f'w{l}'][i,j] for i in range(3) for j in range(3))+p[f'b{l}']+(.5 if l==n-1 else 0);h=np.round(np.clip(o,0,1)*255)/255
    e=y0+(h-.502)*.5;o=np.zeros_like(a);o[::2,::2],o[::2,1::2],o[1::2,::2],o[1::2,1::2]=[e[...,k] for k in range(4)];return np.clip(o,0,1)*255
REF=ref(g);asyncio.run(m())
