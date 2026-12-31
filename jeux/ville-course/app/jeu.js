import * as T from './three.module.min.js';
/* ───────── Outils ───────── */
const $ = (i) => document.getElementById(i),
  PI = Math.PI,
  TAU = PI * 2;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  mix = (a, b, t) => a + (b - a) * t,
  ss = (a, b, v) => {
    v = cl((v - a) / (b - a), 0, 1);
    return v * v * (3 - 2 * v);
  },
  mod = (a, n) => ((a % n) + n) % n,
  vers = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
let graine = 7;
const R = () => {
    graine = (graine * 16807) % 2147483647;
    return graine / 2147483647;
  },
  rr = (a, b) => a + R() * (b - a),
  pick = (a) => a[Math.floor(R() * a.length)];
let sauve = {};
try {
  sauve = JSON.parse(localStorage.getItem('baievive') || '{}') || {};
} catch {}
const garde = () => {
  try {
    localStorage.setItem('baievive', JSON.stringify(sauve));
  } catch {}
};
const opt = { voiture: 0, couleur: 0, heure: 0, niveau: 1, qualite: 0, ...sauve.opt };
/* peintures d'origine de l'Orvane : Bleu Minuit, Noir Obsidienne, Blanc Nacre, Rouge Grenat, Vert Forêt, Or Champagne */
const ORV = ['#0f1f45', '#07070a', '#d9d6cc', '#52060f', '#0b3226', '#9c8352'];
const VOIT = [
    ['orvane', 'Orvane', 67, 0.98, ORV],
    ['comete', 'Comète', 66, 1.0],
    ['boreal', 'Boréal', 68, 0.92],
    ['pepite', 'Pépite', 62, 1.14],
  ],
  COUL = ['#c80f0a', '#f2a900', '#0a4fb8', '#0e8f86', '#e9ebec', '#111418', '#e2570c'];
const palette = () => VOIT[opt.voiture][4] || COUL,
  teinteJ = () => palette()[opt.couleur] || palette()[0];
const HEURES = ['Jour', 'Coucher', 'Nuit'],
  NIV = ['Tranquille', 'Rapide', 'Féroce'],
  QUAL = ['Auto', 'Léger', 'Beau', '4K'];
const panne = (t) => {
  $('charge').hidden = false;
  $('etape').textContent = t;
  $('barre').hidden = true;
};
const etape = (t, p) => {
  $('etape').textContent = t;
  $('barre').firstChild.style.width = p + '%';
};

/* ───────── Moteur ───────── */
let rendu;
try {
  rendu = new T.WebGLRenderer({ canvas: $('vue'), antialias: false, powerPreference: 'high-performance', stencil: false });
} catch (e) {
  panne("Cet appareil n'affiche pas la 3D. Mets Chrome à jour, puis réessaie.");
  throw e;
}
rendu.toneMapping = T.NoToneMapping;
rendu.outputColorSpace = T.LinearSRGBColorSpace;
rendu.shadowMap.enabled = true;
rendu.shadowMap.type = T.PCFSoftShadowMap;
rendu.info.autoReset = false;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(65, 1, 0.35, 3400);
scene.fog = new T.Fog(0xbfdcec, 200, 2300);
const soleil = new T.DirectionalLight(0xffffff, 3),
  ciel = new T.HemisphereLight(0xffffff, 0x887766, 1);
soleil.castShadow = true;
soleil.shadow.mapSize.set(2048, 2048);
Object.assign(soleil.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 10, far: 520 });
soleil.shadow.bias = -0.0005;
soleil.shadow.normalBias = 0.18;
soleil.shadow.radius = 2.5;
scene.add(soleil, soleil.target, ciel);

/* ───────── Chargement ───────── */
const POIDS = { ville: 2.2, objets: 0.06, voitures: 0.3 },
  TEX = {};
let fait = 0,
  total = 1;
const avance = (n = 1) => {
  fait += n;
  etape('Ouverture de la ville', Math.min(96, (100 * fait) / total));
};
async function binaire(n) {
  let b,
    r = await fetch(`assets/${n}.bin`).catch(() => 0);
  if (r && r.ok) b = await r.arrayBuffer();
  else {
    /* hébergeurs qui refusent les .bin : même contenu en texte */ r = await fetch(`assets/${n}.txt`);
    if (!r.ok) throw Error('fichier ' + n);
    b = Uint8Array.from(atob((await r.text()).trim()), (c) => c.charCodeAt(0)).buffer;
  }
  if (new Uint8Array(b, 0, 1)[0] === 0x1f)
    b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  avance(6);
  const l = new Uint32Array(b, 0, 1)[0],
    h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))),
    o = 4 + l;
  h.geo = h.meshes.map((m) => {
    const N = m.n,
      U = (k, n, A) => new A(b, o + m.o[k], n),
      g = new T.BufferGeometry(),
      p = U(0, N * 3, Uint16Array),
      n = U(1, N * 3, Uint8Array),
      u = U(2, N * 2, Uint16Array),
      c = U(3, N * 4, Uint8Array),
      i = U(4, m.k, Int32Array);
    const P = new Float32Array(N * 3),
      Q = new Int8Array(N * 4),
      V = new Float32Array(N * 2),
      C = new Uint8Array(N * 4),
      I = N > 65535 ? new Uint32Array(m.k) : new Uint16Array(m.k);
    for (let d = 0; d < 3; d++) {
      let a = 0,
        e = 0;
      for (let j = 0; j < N; j++) {
        a = (a + p[d * N + j]) & 65535;
        P[j * 3 + d] = m.lo[d] + (a / 65535) * m.e[d];
        e = (e + n[d * N + j]) & 255;
        Q[j * 4 + d] = e;
      }
    }
    for (let d = 0; d < 2; d++) {
      let a = 0;
      for (let j = 0; j < N; j++) {
        a = (a + u[d * N + j]) & 65535;
        V[j * 2 + d] = m.ul[d] + (a / 65535) * m.ue[d];
      }
    }
    for (let d = 0; d < 4; d++) {
      let a = 0;
      for (let j = 0; j < N; j++) {
        a = (a + c[d * N + j]) & 255;
        C[j * 4 + d] = a;
      }
    }
    let a = 0;
    for (let j = 0; j < m.k; j++) I[j] = a += i[j];
    g.setAttribute('position', new T.BufferAttribute(P, 3));
    g.setAttribute('normal', new T.BufferAttribute(Q, 4, true));
    g.setAttribute('uv', new T.BufferAttribute(V, 2));
    g.setAttribute('color', new T.BufferAttribute(C, 4, true));
    g.setIndex(new T.BufferAttribute(I, 1));
    return { m: m.m, g: m.g, geo: g };
  });
  return h;
}
const img = new T.TextureLoader(),
  tex = (n, srgb, rep = 1) =>
    TEX[n] ||
    (total++,
    (TEX[n] = img.load(
      `assets/${n}.webp`,
      () => avance(),
      undefined,
      () => avance(),
    )),
    (TEX[n].colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace),
    (TEX[n].wrapS = TEX[n].wrapT = rep ? T.RepeatWrapping : T.ClampToEdgeWrapping),
    (TEX[n].anisotropy = 8),
    TEX[n]);
const toile = (w, h, f) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
};
const lueur = toile(128, 128, (g) => {
  const l = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  l.addColorStop(0, 'rgba(255,255,255,1)');
  l.addColorStop(0.18, 'rgba(255,255,255,.55)');
  l.addColorStop(0.5, 'rgba(255,255,255,.12)');
  l.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = l;
  g.fillRect(0, 0, 128, 128);
});

/* ───────── Matières : la couleur de sommet porte la teinte (rvb) et l'ombrage ambiant (a) ───────── */
const M = {},
  temps = { value: 0 },
  nuitU = { value: 0 },
  solU = { value: 0 };
function habille(m, o = {}) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = temps;
    s.uniforms.uNuit = nuitU;
    s.uniforms.uSol = solU;
    s.fragmentShader =
      'uniform float uT,uNuit,uSol;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          o.teinte
            ? 'float ombre=vColor.a;diffuseColor.rgb*=mix(vec3(1.),vColor.rgb*1.06,texture2D(roughnessMap,vRoughnessMapUv).r);diffuseColor.rgb*=1.12;'
            : 'float ombre=vColor.a;diffuseColor.rgb*=vColor.rgb;' + (o.fragCouleur || ''),
        )
        .replace(
          '#include <aomap_fragment>',
          `float oa=.18+.82*ombre;reflectedLight.indirectDiffuse*=oa;reflectedLight.indirectSpecular*=oa;reflectedLight.directDiffuse*=mix(.55,1.,smoothstep(.1,.75,ombre));if(uNuit>.05){float hs=max(0.,(vec4(-vViewPosition,0.)*viewMatrix).y+cameraPosition.y-uSol);reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.60,.27)*(uNuit*uNuit*(.62*exp(-hs*.13)+.05)*(.35+.65*ombre));}`,
        );
    if (o.feuille) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        .replace('#include <alphatest_fragment>', 'diffuseColor.a*=1.35;\n#include <alphatest_fragment>')
        .replace(
          '#include <lights_fragment_end>',
          T.ShaderChunk.lights_fragment_end +
            '\n#if NUM_DIR_LIGHTS>0\n{float dos=max(0.,-dot(normal,directionalLights[0].direction)*.5+.35);reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.1,.45)*directionalLights[0].color*dos*.10;}\n#endif',
        );
      s.vertexShader =
        'uniform float uT;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
   #ifdef USE_INSTANCING
   {float f=max(0.,position.y-2.)*.012;float ph=instanceMatrix[3].x*.3+instanceMatrix[3].z*.2;transformed.x+=sin(uT*1.4+ph+position.y*.4)*f*(1.+abs(position.x));transformed.z+=cos(uT*1.1+ph)*f;}
   #endif`,
        );
    }
    if (o.fen)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{float le=max(totalEmissiveRadiance.r,max(totalEmissiveRadiance.g,totalEmissiveRadiance.b));totalEmissiveRadiance=mix(le*mix(vec3(1.,.66,.34),vec3(.95,.92,.85),step(.62,fract(dot(totalEmissiveRadiance,vec3(3.1,7.7,5.3))))),totalEmissiveRadiance,${o.fen});}`,
      );
    if (o.apres) o.apres(s);
  };
  m.customProgramCacheKey = () => JSON.stringify([o.teinte, o.fen, o.feuille, o.fragCouleur, !!o.apres && o.cle]);
  return m;
}
const std = (n, p, o) => (M[n] = habille(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...p }), o));
function matieres() {
  for (const n of 'HOPGMS')
    std(
      n,
      {
        map: tex(n, 1),
        normalMap: tex(n + '_n'),
        roughnessMap: tex(n + '_r'),
        metalnessMap: tex(n + '_r'),
        roughness: 1,
        metalness: 1,
        emissiveMap: tex(n + '_l', 1),
        emissive: 0xffffff,
        emissiveIntensity: 0,
      },
      { teinte: n != 'S', fen: n == 'S' ? '.45' : '.12' },
    );
  reflet(M.G, 1.55).fixe = 1;
  for (const [n, f, ro, ns] of [
    ['bitume', 'bitume', 0.78, 0.8],
    ['pave', 'pave', 0.5, 1.3],
    ['trottoir', 'trottoir', 0.75, 1],
    ['pierre', 'pierre', 0.88, 1.2],
    ['haie', 'haie', 0.8, 1.2],
    ['tuile', 'tuile', 0.8, 1.3],
    ['roche', 'roche', 0.95, 1.4],
    ['terre', 'terre', 1, 0.8],
  ])
    std(n, { map: tex(f, 1), normalMap: tex(f + '_n'), roughness: ro, normalScale: new T.Vector2(ns, ns) });
  M.roche.normalScale.setScalar(0.9);
  habille(M.terre, {
    cle: 'terre',
    apres: (s) => {
      s.uniforms.uR = { value: tex('roche', 1) };
      s.vertexShader =
        'varying vec3 wp;varying float wn;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=position;wn=normal.y;');
      s.fragmentShader =
        'uniform sampler2D uR;varying vec3 wp;varying float wn;\n' +
        s.fragmentShader.replace(
          'float ombre=vColor.a;',
          'float ombre=vColor.a;{float pe=smoothstep(.86,.66,wn);vec3 a=texture2D(uR,vec2(wp.x+wp.z*.6,wp.y*1.1)*.021).rgb,b=texture2D(uR,vec2(wp.z-wp.x*.4,wp.y)*.0065+.3).rgb;diffuseColor.rgb=mix(diffuseColor.rgb*(.75+.5*texture2D(map,wp.xz*.011).r),a*(.5+b*1.6)*1.5,pe);}',
        );
    },
  });
  M.bitume.color.setRGB(0.98, 0.92, 0.82);
  std('zinc', { map: tex('zinc', 1), roughness: 0.5, metalness: 0.25 });
  std('rail', { map: tex('rail', 1), roughness: 0.42, metalness: 0.1 });
  std('saut', { map: tex('saut', 1), roughness: 0.5, side: 2 });
  std('panneaux', {
    map: tex('panneaux', 1, 0),
    roughness: 0.45,
    emissive: 0xffffff,
    emissiveMap: tex('panneaux', 1, 0),
    emissiveIntensity: 0.05,
  });
  std('uni', { roughness: 0.72 });
  std('crepi', { roughness: 0.92 });
  std('toile', { roughness: 0.9, side: 2 });
  std('marque', { roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  std('lumf', { roughness: 0.08, metalness: 0.4, emissive: 0xffb765, emissiveIntensity: 0 });
  std('noirr', { roughness: 0.08, metalness: 0.5 });
  std('lampe', { roughness: 0.4, emissive: 0xffd58c, emissiveIntensity: 0.25 });
  std('garde', { map: tex('garde', 1), alphaTest: 0.4, side: 2, roughness: 0.5, metalness: 0.4 }, { feuille: 0 });
  std('lointains', { map: tex('lointains', 1, 0), alphaTest: 0.45, side: 2, roughness: 1 }, { feuille: 1 });
  for (const n of ['palme', 'feuillage']) std(n, { map: tex(n, 1, 0), alphaTest: 0.42, side: 2, roughness: 0.62 }, { feuille: 1 });
  std('eauf', { color: 0x1aa6b4, roughness: 0.05, metalness: 0.2 });
  std('ecume', { color: 0xffffff, transparent: true, opacity: 0.55, roughness: 0.3, side: 2, depthWrite: false });
  std('nitro', { color: 0x07b6cf, emissive: 0x00d5ff, emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.3 });
  std('or', { color: 0xffb71c, metalness: 0.9, roughness: 0.25, emissive: 0xff9500, emissiveIntensity: 0.45 });
  M.neon = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(5, 4.2, 3), fog: false });
  const carreau = toile(256, 256, (g) => {
    g.fillStyle = '#d9d9d9';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const v = Math.floor(rr(205, 255));
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
      }
  });
  carreau.wrapS = carreau.wrapT = T.RepeatWrapping;
  carreau.anisotropy = 8;
  M.tunnel = new T.MeshBasicMaterial({ map: carreau, vertexColors: true, color: new T.Color(1.5, 1.4, 1.3) });
}
/* ───────── Ciel : peint une fois en 360°, sert aussi aux reflets ───────── */
const AMB = [
  {
    sol: [0.66, 0.6, 0.52],
    cs: '#ffeccc',
    is: 5.0,
    haut: '#1f6fd0',
    bas: '#a9d8f2',
    lueur: '#fff2d0',
    nu: 0.52,
    nc: '#ffffff',
    ns: '#8fa6c4',
    brume: '#b4d3e6',
    b0: 260,
    b1: 3000,
    hc: '#dfeaf6',
    hs: '#c2a67c',
    hi: 2.0,
    env: 1.6,
    nuit: 0,
    eau: '#04808f',
    expo: 1.12,
  },
  {
    sol: [-0.8, 0.21, 0.42],
    cs: '#ffab5c',
    is: 4.6,
    haut: '#27528f',
    bas: '#ffb27a',
    lueur: '#ffc36e',
    nu: 0.56,
    nc: '#ffd2a0',
    ns: '#a4607a',
    brume: '#eab08c',
    b0: 160,
    b1: 2500,
    hc: '#f0c6c4',
    hs: '#7d5d4e',
    hi: 1.9,
    env: 1.7,
    nuit: 0.4,
    eau: '#0a5f78',
    expo: 1.12,
  },
  {
    sol: [0.42, 0.55, 0.62],
    cs: '#9fc0ff',
    is: 0.55,
    haut: '#050d22',
    bas: '#1c3354',
    lueur: '#7d9ad0',
    nu: 0.5,
    nc: '#33456b',
    ns: '#0e1830',
    brume: '#14263f',
    b0: 120,
    b1: 2000,
    hc: '#38558c',
    hs: '#2c2a33',
    hi: 1.5,
    env: 1.5,
    nuit: 1,
    eau: '#04283c',
    expo: 1.35,
  },
];
const plein = new T.Mesh(
  new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
  null,
);
plein.frustumCulled = false;
const sceneP = new T.Scene(),
  camP = new T.Camera();
sceneP.add(plein);
const VS = 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const passeM = (fs, u) =>
  new T.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: 'precision highp float;varying vec2 v;\n' + fs,
    uniforms: u,
    depthTest: false,
    depthWrite: false,
  });
const dessine = (m, c) => {
  plein.material = m;
  rendu.setRenderTarget(c);
  rendu.render(sceneP, camP);
};
const cielRT = new T.WebGLRenderTarget(4096, 2048, {
  type: T.HalfFloatType,
  depthBuffer: false,
  generateMipmaps: false,
  minFilter: T.LinearFilter,
});
cielRT.texture.mapping = T.EquirectangularReflectionMapping;
cielRT.texture.wrapS = T.RepeatWrapping;
const cielM = passeM(
  `uniform vec3 S,H,B,L,C,D,I;uniform float cou,nuit,rue;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float F(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<7;i++){s+=a*n(p);p=m*p;a*=.5;}return s;}
void main(){float f=(v.x-.5)*6.2831853,t=(v.y-.5)*3.14159265;vec3 d=vec3(cos(t)*cos(f),sin(t),cos(t)*sin(f));float y=max(d.y,0.),s=max(dot(d,S),0.);
 vec3 c=mix(B,H,pow(smoothstep(0.,.62,y),.62));c+=L*(pow(s,6.)*.28+pow(s,48.)*.55)*(1.-.75*nuit);
 if(d.y>.005){vec2 p=d.xz/(d.y+.16)*1.15+vec2(3.1,7.7);float w=F(p*.7),q=F(p+w*1.1);vec2 g=normalize(S.xz+.001)*.09;float q2=F(p+g+w*1.1);float a=smoothstep(cou,cou+.2,q);float li=clamp(.62+(q-q2)*4.2,0.,1.);float ep=smoothstep(cou+.05,cou+.42,q);vec3 k=mix(D,C,li*(1.-.42*ep)+.12);k+=L*pow(s,10.)*(1.-ep)*.7*(1.-nuit*.8);a*=smoothstep(.01,.16,d.y);c=mix(c,k*1.08,a*.94);
  float ci=F(p*vec2(.5,2.6)+20.);c+=C*smoothstep(.55,.95,ci)*.12*(1.-a)*smoothstep(.1,.4,d.y);
  if(nuit>.6){vec2 e=vec2(f*90.,t*90.);float st=step(.9965,h(floor(e)));float r=length(fract(e)-.5);c+=st*smoothstep(.35,.0,r)*(1.-a)*1.6*smoothstep(.05,.3,d.y);}}
 c+=I*(smoothstep(.99955,.99985,dot(d,S))*(nuit>.6?1.6:26.)+pow(s,900.)*1.2*(1.-nuit*.7));
 if(d.y<0.)c=mix(B,B*.55,smoothstep(0.,-.3,d.y));
 if(rue>.5){float q=v.x*26.,id=floor(q),hb=h(vec2(id,3.7));float ht=.07+hb*.30;if(mod(id,9.)>6.5)ht=.03;float fx=fract(q);if(d.y>0.&&d.y<ht){vec3 mu=mix(B,C,.6)*mix(vec3(.62,.52,.40),vec3(.85,.80,.72),h(vec2(id,9.1)))*(.35+.75*max(0.,dot(normalize(vec3(-d.x,.2,-d.z)),S)))*.62;float w=step(.3,fract(fx*5.))*step(.35,fract(d.y*38.));mu=mix(mu,mix(vec3(.02,.03,.045),vec3(1.3,.75,.3),nuit*step(.55,h(vec2(floor(q*5.),floor(d.y*38.))))),w*.8);c=mix(mu,B,.08);}if(d.y<=0.){c=mix(vec3(.10,.11,.13)*(1.-nuit*.75),vec3(.035,.038,.045)*(1.-nuit*.6),smoothstep(0.,-.35,d.y));c+=step(.93,fract(v.x*16.))*smoothstep(-.05,-.12,d.y)*smoothstep(-.35,-.2,d.y)*.25;}}
 gl_FragColor=vec4(c,1.);}`,
  {
    rue: { value: 0 },
    S: { value: new T.Vector3() },
    H: { value: new T.Color() },
    B: { value: new T.Color() },
    L: { value: new T.Color() },
    C: { value: new T.Color() },
    D: { value: new T.Color() },
    I: { value: new T.Color() },
    cou: { value: 0.5 },
    nuit: { value: 0 },
  },
);
const rueRT = cielRT.clone();
rueRT.setSize(1024, 512);
const voute = new T.Mesh(
  new T.SphereGeometry(100, 48, 32),
  new T.ShaderMaterial({
    uniforms: { t: { value: cielRT.texture } },
    vertexShader:
      'varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position=q.xyww;}',
    fragmentShader:
      'uniform sampler2D t;varying vec3 d;void main(){vec3 n=normalize(d);gl_FragColor=vec4(texture2D(t,vec2(atan(n.z,n.x)*.15915494+.5,asin(clamp(n.y,-1.,1.))*.31830989+.5)).rgb,1.);}',
    side: 2,
    depthWrite: false,
    fog: false,
  }),
);
voute.frustumCulled = false;
voute.renderOrder = 5;
scene.add(voute);
rueRT.texture.mapping = T.EquirectangularReflectionMapping;
const carros = new Set(),
  reflet = (m, k) => {
    m.kr = k;
    carros.add(m);
    m.envMap = rueEnv?.texture || null;
    return m;
  };
let rueEnv;
const pm = new T.PMREMGenerator(rendu);
let envRT,
  amb = AMB[0];
const dirS = new T.Vector3();
function heure(i) {
  amb = AMB[i];
  const u = cielM.uniforms;
  dirS.set(...amb.sol).normalize();
  u.S.value.copy(dirS);
  u.H.value.set(amb.haut);
  u.B.value.set(amb.bas);
  u.L.value.set(amb.lueur);
  u.C.value.set(amb.nc);
  u.D.value.set(amb.ns);
  u.I.value.set(amb.cs);
  u.cou.value = amb.nu;
  u.nuit.value = amb.nuit;
  dessine(cielM, cielRT);
  rendu.setRenderTarget(null);
  cielRT.texture.needsPMREMUpdate = true;
  const e = pm.fromEquirectangular(cielRT.texture);
  scene.environment = e.texture;
  envRT?.dispose();
  envRT = e;
  /* reflets de carrosserie : même ciel, avec façades et chaussée à l'horizon */
  u.rue.value = 1;
  dessine(cielM, rueRT);
  u.rue.value = 0;
  rendu.setRenderTarget(null);
  const f = pm.fromEquirectangular(rueRT.texture);
  rueEnv?.dispose();
  rueEnv = f;
  for (const m of carros) {
    m.envMap = f.texture;
    m.needsUpdate = true;
  }
  soleil.color.set(amb.cs);
  ciel.color.set(amb.hc);
  ciel.groundColor.set(amb.hs);
  scene.fog.color.set(amb.brume);
  scene.fog.near = amb.b0;
  scene.fog.far = amb.b1;
  const n = amb.nuit;
  nuitU.value = n;
  for (const k of 'HOPGM') M[k].emissiveIntensity = n > 0.8 ? 1.5 : n * 0.9;
  M.S.emissiveIntensity = n > 0.8 ? 1.6 : 0.5 + n * 0.8;
  M.lumf.emissiveIntensity = n > 0.8 ? 0.8 : 0;
  M.panneaux.emissiveIntensity = n > 0.8 ? 0.9 : 0.04 + n * 0.3;
  M.lampe.emissiveIntensity = n > 0.8 ? 7 : 0.25 + n * 6;
  if (mer) {
    mer.material.color.set(amb.eau);
  }
  if (halos) {
    halos.visible = n > 0.2;
    halos.material.opacity = n;
    flaques.visible = n > 0.8;
  }
  tunK = -1;
}

/* ───────── Ville ───────── */
let V,
  L,
  N,
  DS,
  P,
  TH,
  W,
  ZN,
  RAMPES,
  LIGNE,
  MUR,
  mer,
  halos,
  flaques,
  tunK = -1;
const champs = [],
  inst = {};
const o0 = {};
const lieu = (s, d = 0, o = {}) => {
  const f = mod(s, L) / DS,
    i = Math.floor(f) % N,
    j = (i + 1) % N,
    t = f - Math.floor(f),
    a = P[i],
    b = P[j];
  o.th = mix(TH[i], TH[i + 1], t);
  o.k = mix(KK[i], KK[j], t);
  o.i = i;
  o.x = mix(a[0], b[0], t) - Math.cos(o.th) * d;
  o.z = mix(a[2], b[2], t) + Math.sin(o.th) * d;
  o.y = mix(a[1], b[1], t);
  return o;
};
let KK;
const hR = (s, r) => {
  const t = s / r.len;
  return r.h * t * t * (1.6 - 0.6 * t);
};
const solY = (s, d) => {
  let y = lieu(s, 0, o0).y;
  for (const r of RAMPES) {
    const e = mod(s - r.s + L / 2, L) - L / 2;
    if (e >= 0 && e <= r.len && Math.abs(d - r.d) < r.w / 2 + 0.4) y += hR(e, r);
  }
  return y;
};
/* objets répétés : seuls ceux proches de la caméra sont dessinés */
const morceaux = [];
class Champ {
  constructor(parts, liste, portee, max, ombre = 1) {
    this.l = liste;
    this.r = portee * portee;
    this.max = Math.min(max, liste.length);
    const O = new T.Object3D();
    this.m = liste.map((q) => {
      O.position.set(q[0], q[1], q[2]);
      O.rotation.y = q[3];
      O.scale.setScalar(q[4]);
      O.updateMatrix();
      return O.matrix.clone();
    });
    this.im = parts.map((p) => {
      const i = new T.InstancedMesh(p.geo, p.mat, Math.max(1, this.max));
      i.frustumCulled = false;
      i.castShadow = !!ombre;
      i.receiveShadow = true;
      i.count = 0;
      if (p.coul) i.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
      scene.add(i);
      return i;
    });
    this.parts = parts;
    champs.push(this);
  }
  maj(c, f) {
    const v = [],
      D = this.r * det * det;
    for (let i = 0; i < this.l.length; i++) {
      const q = this.l[i],
        x = q[0] - c.x,
        z = q[2] - c.z,
        d = x * x + z * z;
      if (d < D && (d < 2500 || x * f.x + z * f.z > -0.1 * Math.sqrt(d))) v.push([d, i]);
    }
    if (v.length > this.max) {
      v.sort((a, b) => a[0] - b[0]);
      v.length = this.max;
    }
    this.im.forEach((im, k) => {
      im.count = v.length;
      for (let j = 0; j < v.length; j++) {
        im.setMatrixAt(j, this.m[v[j][1]]);
        if (this.parts[k].coul) im.setColorAt(j, this.parts[k].coul[v[j][1] % this.parts[k].coul.length]);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });
  }
}
function eau() {
  /* profondeur lue dans le relief : turquoise près du bord, écume sur la plage */
  const n = 177,
    C = 2950,
    x0 = -60 - C / 2,
    z0 = -160 - C / 2,
    h = new Float32Array(n * n).fill(60);
  for (const m of V.geo)
    if (m.m == 'terre') {
      const p = m.geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = Math.round(((p.getX(i) - x0) / C) * (n - 1)),
          b = Math.round(((p.getZ(i) - z0) / C) * (n - 1));
        if (a >= 0 && b >= 0 && a < n && b < n) h[b * n + a] = p.getY(i);
      }
    }
  const d = new Uint16Array(n * n);
  for (let i = 0; i < n * n; i++) d[i] = T.DataUtils.toHalfFloat(h[i]);
  const ht = new T.DataTexture(d, n, n, T.RedFormat, T.HalfFloatType);
  ht.minFilter = ht.magFilter = T.LinearFilter;
  ht.needsUpdate = true;
  const q = 256,
    c = document.createElement('canvas');
  c.width = c.height = q;
  {
    const g = c.getContext('2d'),
      D = g.createImageData(q, q),
      H = new Float32Array(q * q),
      W_ = [
        [1, 2, 0, 1],
        [3, -1, 2, 0.7],
        [-2, 4, 4, 0.55],
        [5, 3, 1, 0.4],
        [-6, 5, 3, 0.33],
        [9, -4, 5, 0.22],
        [7, 11, 2, 0.17],
        [-13, 6, 1, 0.13],
        [15, 14, 4, 0.09],
      ];
    for (let y = 0; y < q; y++)
      for (let x = 0; x < q; x++) {
        let v = 0;
        for (const [a, b, p, k] of W_) v += k * (1 - Math.abs(Math.sin(((x * a + y * b) / q) * PI + p))) * 1.4;
        H[y * q + x] = v;
      }
    for (let y = 0; y < q; y++)
      for (let x = 0; x < q; x++) {
        const a = (H[y * q + ((x + 1) % q)] - H[y * q + ((x + q - 1) % q)]) * 3,
          b = (H[((y + 1) % q) * q + x] - H[((y + q - 1) % q) * q + x]) * 3,
          l = Math.hypot(a, b, 1),
          i = (y * q + x) * 4;
        D.data[i] = 128 - (a / l) * 127;
        D.data[i + 1] = 128 - (b / l) * 127;
        D.data[i + 2] = 128 + 127 / l;
        D.data[i + 3] = 255;
      }
    g.putImageData(D, 0, 0);
  }
  const nt = new T.CanvasTexture(c);
  nt.wrapS = nt.wrapT = T.RepeatWrapping;
  nt.anisotropy = 8;
  const m = new T.MeshStandardMaterial({
    color: 0x04808f,
    roughness: 0.1,
    metalness: 0.02,
    normalMap: nt,
    normalScale: new T.Vector2(0.42, 0.42),
    envMapIntensity: 1.15,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = temps;
    s.uniforms.fond = { value: ht };
    s.vertexShader =
      'varying vec3 wp;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader =
      'uniform float uT;uniform sampler2D fond;varying vec3 wp;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `float prof=-texture2D(fond,(wp.xz-vec2(${x0.toFixed(1)},${z0.toFixed(1)}))/${C.toFixed(1)}).r;float cote=smoothstep(6.6,.2,prof);diffuseColor.rgb=mix(diffuseColor.rgb*.8,mix(diffuseColor.rgb,vec3(.12,.72,.68),.75),cote*.9);
   float vg=sin(prof*5.5+uT*1.1+sin(wp.x*.21)*1.3+sin(wp.x*.063+uT*.2)*2.);float ec=smoothstep(.72,1.,vg)*smoothstep(1.7,.25,prof)+smoothstep(.35,.02,prof)*.8;ec*=.55+.45*texture2D(normalMap,wp.xz*.09+uT*.01).r*1.6;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95),clamp(ec,0.,.92));`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 n1=texture2D(normalMap,wp.xz*.045+vec2(uT*.018,uT*.011)).xyz*2.-1.,n2=texture2D(normalMap,wp.zx*.013+vec2(-uT*.007,uT*.009)).xyz*2.-1.,n3=texture2D(normalMap,wp.xz*.16-vec2(uT*.03,-uT*.022)).xyz*2.-1.;float dist=length(vViewPosition);float at=1./(1.+dist*.0035);vec3 nn=normalize(vec3((n1.xy+n2.xy*1.2+n3.xy*.6*at)*normalScale.x*(.35+.65*at),1.));normal=normalize((viewMatrix*vec4(nn.x,nn.z,nn.y,0.)).xyz);`,
        );
  };
  mer = new T.Mesh(new T.PlaneGeometry(7600, 7600), m);
  mer.rotation.x = -PI / 2;
  mer.receiveShadow = true;
  scene.add(mer);
}
let objets, roue;
const partsDe = (g, src = objets) => src.geo.filter((q) => q.g == g).map((q) => ({ geo: q.geo, mat: M[q.m] || M.uni, nom: q.m }));
function plante() {
  for (const q of V.geo) {
    const m = new T.Mesh(q.geo, M[q.m] || M.uni);
    m.receiveShadow = !['tunnel', 'neon'].includes(q.m);
    m.castShadow = !['bitume', 'pave', 'trottoir', 'marque', 'terre', 'tunnel', 'neon', 'lampe'].includes(q.m);
    m.matrixAutoUpdate = false;
    q.geo.computeBoundingSphere();
    if (q.m == 'bitume' || q.m == 'pave') m.renderOrder = -1;
    const bs = q.geo.boundingSphere;
    morceaux.push({
      m,
      x: bs.center.x,
      z: bs.center.z,
      r: bs.radius,
      fixe: bs.radius > 420 || q.m == 'lointains' || q.m == 'terre',
      p: 3000,
    });
    scene.add(m);
  }
  const I = V.inst,
    pt = {
      palmier0: [700, 90],
      palmier1: [700, 90],
      arbre0: [420, 110],
      arbre1: [420, 110],
      buisson: [300, 70],
      lampe0: [300, 40],
      lampe1: [380, 40],
      banc: [130, 24],
      cafe: [150, 36],
      borne: [90, 40],
      bac: [150, 30],
      plage: [330, 120],
      voilier: [1300, 60],
      yacht: [1300, 40],
      barque: [500, 20],
      fontaine: [400, 2],
    };
  for (const n in I) {
    if (n == 'roue' || n.startsWith('gare_')) continue;
    const a = pt[n] || [260, 16];
    new Champ(partsDe(n), I[n], a[0], a[1], n != 'borne');
  }
  {
    const r = I.roue[0];
    roue = new T.Group();
    roue.position.set(r[0], r[1], r[2]);
    roue.rotation.y = r[3];
    roue.d = new T.Group();
    for (const p of partsDe('roue_d')) roue.d.add(new T.Mesh(p.geo, p.mat));
    for (const p of partsDe('roue_p')) roue.add(new T.Mesh(p.geo, p.mat));
    roue.add(roue.d);
    roue.n = [];
    const np = partsDe('nacelle'),
      cs = ['#e8432a', '#1799a6', '#ffc02c', '#ffffff'].map((c) => {
        const m = M.uni.clone();
        m.onBeforeCompile = M.uni.onBeforeCompile;
        m.color.set(c);
        return m;
      });
    for (let k = 0; k < 20; k++) {
      const g = new T.Group();
      for (const p of np) g.add(new T.Mesh(p.geo, p.nom == 'uni' ? cs[k % 4] : p.mat));
      roue.add(g);
      roue.n.push(g);
    }
    scene.add(roue);
  }
  const pts = [],
    fl = [];
  for (const [n, h, av] of [
    ['lampe0', 3.85, 0.85],
    ['lampe1', 7.7, 2.5],
  ])
    for (const q of I[n]) {
      const c = Math.cos(q[3]),
        s = Math.sin(q[3]);
      for (const e of n == 'lampe0' ? [-1, 1] : [1]) pts.push(q[0] + c * av * e, q[1] + h, q[2] - s * av * e);
      fl.push([q[0] + c * (av + 1), q[1] - 0.08, q[2] - s * (av + 1), 0, n == 'lampe0' ? 0.8 : 1.15]);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  halos = new T.Points(
    g,
    new T.PointsMaterial({
      map: lueur,
      color: new T.Color(2.4, 1.5, 0.7),
      size: 4.2,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  halos.frustumCulled = false;
  scene.add(halos);
  const dg = new T.CircleGeometry(9, 24).rotateX(-PI / 2);
  flaques = new T.InstancedMesh(
    dg,
    new T.MeshBasicMaterial({
      map: lueur,
      color: new T.Color(0.95, 0.6, 0.26),
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
    }),
    fl.length,
  );
  const O = new T.Object3D();
  fl.forEach((q, i) => {
    O.position.set(q[0], q[1] + 0.05, q[2]);
    O.scale.setScalar(q[4]);
    O.updateMatrix();
    flaques.setMatrixAt(i, O.matrix);
  });
  flaques.frustumCulled = false;
  scene.add(flaques);
}

/* ───────── Voitures ───────── */
let VO;
const CL = {
    peinture: 'peinture',
    verre: 'verre',
    optique: 'verre',
    noir: 'sombre',
    carbone: 'sombre',
    grille: 'sombre',
    joint: 'sombre',
    pneu: 'sombre',
    etrier: 'sombre',
    bande: 'sombre',
    chrome: 'metal',
    jante: 'metal',
    disque: 'metal',
    feu: 'feu',
    feu2: 'feu',
    led: 'led',
    plaque: 'plaque',
    vitre: 'vitre',
    laiton: 'metal',
    plaqueO: 'plaqueO',
    don_costume: 'costume',
    don_peau: 'peau',
    don_divers: 'tissu',
    don_laiton: 'metal',
  },
  TEINTE = {
    noir: '#0b0c0d',
    carbone: '#17191c',
    grille: '#2a2e31',
    joint: '#040404',
    pneu: '#161616',
    etrier: '#d8a012',
    bande: '#f4f4f0',
    chrome: '#e6e9eb',
    jante: '#c9ced2',
    disque: '#7f8589',
    verre: '#10171c',
    optique: '#222b33',
    vitre: '#0a0e14',
    laiton: '#c2a35b',
    cuir: '#5c3320',
    garniture: '#151419',
    cadran: '#f2ead2',
    bois: '#3a1d0e',
  };
const MV = {};
function matVoitures() {
  const f = (n, p) => (MV[n] = habille(new T.MeshStandardMaterial({ vertexColors: true, ...p })));
  f('sombre', { roughness: 0.45, metalness: 0.1, side: 2 });
  f('metal', { side: 2, roughness: 0.2, metalness: 1, envMapIntensity: 1.3 });
  f('verre', { roughness: 0.03, metalness: 0.35, envMapIntensity: 1.5 });
  f('feu', { side: 2, color: 0xb00800, emissive: 0xff1505, emissiveIntensity: 1.3, roughness: 0.2 });
  f('led', { color: 0xffffff, emissive: 0xdfeeff, emissiveIntensity: 2.2 });
  for (const k of ['metal', 'verre']) reflet(MV[k], 1.25);
  f('vitre', { roughness: 0.03, metalness: 0.4, transparent: true, opacity: 0.34, depthWrite: false, side: 2 });
  reflet(MV.vitre, 1.5);
  f('tissu', { roughness: 0.55 });
  MV.peau = habille(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 }), {
    fragCouleur: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.66)*1.12;',
  });
  /* costume : rayures tennis tracées sur le patron du tissu (uv = largeur et profondeur du corps au repos) */
  MV.costume = habille(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: 2, defines: { USE_UV: '' } }), {
    fragCouleur:
      '{vec2 w=fwidth(vUv);float c=w.x>w.y*.8?vUv.x:vUv.y;float e=abs(fract(c/.019+.25)-.5)*.019,q=max(fwidth(c),.0002);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.20,.23),(1.-smoothstep(.00055-q,.00055+q,e))*.75);}',
  });
  MV.plaqueO = new T.MeshStandardMaterial({
    map: toile(512, 128, (g) => {
      g.fillStyle = '#10141f';
      g.fillRect(0, 0, 512, 128);
      g.fillStyle = '#d8c58c';
      g.font = '64px Georgia,serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('O R V A N E', 256, 66);
    }),
    roughness: 0.4,
  });
  MV.plaqueO.emissive.set(0xffffff);
  MV.plaqueO.emissiveMap = MV.plaqueO.map;
  MV.plaqueO.emissiveIntensity = 0.22;
  MV.plaque = new T.MeshStandardMaterial({
    map: toile(512, 118, (g) => {
      g.fillStyle = '#f6f6f2';
      g.fillRect(0, 0, 512, 118);
      g.fillStyle = '#0f4c9a';
      g.fillRect(0, 0, 46, 118);
      g.fillRect(466, 0, 46, 118);
      g.fillStyle = '#111';
      g.font = '700 88px "Saira Condensed",sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('VYNEX 06', 256, 64);
    }),
    roughness: 0.4,
  });
  MV.plaque.emissive.set(0xffffff);
  MV.plaque.emissiveMap = MV.plaque.map;
  MV.plaque.emissiveIntensity = 0.22;
}
const peint = (c, phys) => {
  const m = new (phys ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({
    vertexColors: true,
    color: c,
    roughness: 0.13,
    metalness: phys ? 0.4 : 0.3,
    envMapIntensity: 1.15,
    ...(phys ? { clearcoat: 1, clearcoatRoughness: 0.02, ior: 2.1 } : {}),
  });
  return reflet(habille(m), phys ? 1.05 : 0.95);
};
const fusion = {};
function pieces(g) {
  if (fusion[g]) return fusion[g];
  const d = {};
  for (const q of VO.geo) if (q.g == g) (d[CL[q.m] || 'sombre'] ??= []).push(q);
  const r = [];
  for (const k in d) {
    let n = 0,
      t = 0;
    for (const q of d[k]) {
      n += q.geo.attributes.position.count;
      t += q.geo.index.count;
    }
    const p = new Float32Array(n * 3),
      nn = new Int8Array(n * 4),
      u = new Float32Array(n * 2),
      don = g.startsWith('don_'),
      pl = don ? 65535 : 255,
      c = new (don ? Uint16Array : Uint8Array)(n * 4),
      I = new Uint32Array(t);
    let a = 0,
      b = 0;
    for (const q of d[k]) {
      const A = q.geo.attributes,
        m = A.position.count,
        co = new T.Color(TEINTE[q.m] || '#fff');
      p.set(A.position.array, a * 3);
      nn.set(A.normal.array, a * 4);
      u.set(A.uv.array, a * 2);
      for (let i = 0; i < m; i++) {
        const k = (a + i) * 4,
          z = A.color.array;
        if (don) {
          for (let d = 0; d < 3; d++) c[k + d] = (z[i * 4 + d] / 255) ** 2 * pl;
          c[k + 3] = pl;
        } else {
          c[k] = co.r * 255;
          c[k + 1] = co.g * 255;
          c[k + 2] = co.b * 255;
          c[k + 3] = z[i * 4 + 3];
        }
      }
      const x = q.geo.index.array;
      for (let i = 0; i < x.length; i++) I[b + i] = x[i] + a;
      a += m;
      b += x.length;
    }
    const G = new T.BufferGeometry();
    G.setAttribute('position', new T.BufferAttribute(p, 3));
    G.setAttribute('normal', new T.BufferAttribute(nn, 4, true));
    G.setAttribute('uv', new T.BufferAttribute(u, 2));
    G.setAttribute('color', new T.BufferAttribute(c, 4, true));
    G.setIndex(new T.BufferAttribute(I, 1));
    r.push({ k, geo: G });
  }
  return (fusion[g] = r);
}
const flammeG = (() => {
  const g = new T.ConeGeometry(0.12, 1.7, 14, 6, true).translate(0, -0.85, 0).rotateX(PI / 2),
    p = g.attributes.position,
    c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = cl(-p.getZ(i) / 1.7, 0, 1),
      k = (1 - t) ** 1.7;
    c.set([k * (1 - t * 0.6), k * (1 - t * 0.75), k], i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  return g;
})();
const ombreC = toile(128, 256, (g) => {
  g.filter = 'blur(14px)';
  g.fillStyle = '#000';
  g.fillRect(28, 34, 72, 188);
});
function voiture(nom, coul, phys) {
  const g = new T.Group(),
    c = new T.Group();
  g.add(c);
  g.corps = c;
  const mp = peint(coul, phys);
  g.peinture = mp;
  for (const p of pieces(nom)) {
    const m = new T.Mesh(
      p.geo,
      p.k == 'peinture' ? mp : p.k == 'feu' ? ((g.feu = MV.feu.clone()), (g.feu.onBeforeCompile = MV.feu.onBeforeCompile), g.feu) : MV[p.k],
    );
    m.castShadow = p.k != 'vitre';
    if (p.k == 'vitre') m.renderOrder = 4;
    c.add(m);
  }
  if (nom == 'orvane') {
    g.don = {};
    for (const [k, pa] of [
      ['assis', c],
      ['debout', g],
    ]) {
      const d = (g.don[k] = new T.Group());
      for (const p of pieces('don_' + k)) {
        const m = new T.Mesh(p.geo, MV[p.k]);
        m.castShadow = true;
        m.receiveShadow = true;
        d.add(m);
      }
      pa.add(d);
    }
  }
  const [ar, av, ry, xr, xv] = VO.roues[nom];
  g.roues = [];
  for (const [f, x, d] of [
    [ar, xr, 0],
    [av, xv, 1],
  ])
    for (const s of [-1, 1]) {
      const p = new T.Group(),
        r = new T.Group();
      for (const q of pieces(nom + '_roue')) {
        const m = new T.Mesh(q.geo, MV[q.k]);
        m.castShadow = true;
        r.add(m);
      }
      if (s < 0) r.rotation.y = PI;
      p.position.set(s * x, ry, f);
      p.add(r);
      p.tourne = r;
      p.dir = d;
      p.s = s;
      g.add(p);
      g.roues.push(p);
    }
  const o = new T.Mesh(
    new T.PlaneGeometry(2.7, 5.6).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      map: ombreC,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -6,
    }),
  );
  o.position.y = 0.04;
  scene.add(o);
  g.ombre = o;
  if (phys) {
    g.fl = [];
    for (const x of [-0.42, 0.42]) {
      const f = new T.Mesh(
        flammeG,
        new T.MeshBasicMaterial({
          vertexColors: true,
          color: new T.Color(0.6, 1.6, 6),
          transparent: true,
          opacity: 0.8,
          blending: T.AdditiveBlending,
          depthWrite: false,
          side: 2,
        }),
      );
      f.position.set(x, 0.42, ar - 0.95);
      const h = new T.Sprite(
        new T.SpriteMaterial({
          map: lueur,
          color: new T.Color(0.8, 1.6, 5),
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      );
      h.scale.setScalar(0.9);
      f.add(h);
      c.add(f);
      g.fl.push(f);
    }
    g.phare = new T.Mesh(
      new T.PlaneGeometry(9, 24).rotateX(-PI / 2),
      new T.MeshBasicMaterial({
        map: lueur,
        color: new T.Color(0.55, 0.55, 0.5),
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
      }),
    );
    g.phare.position.set(0, 0.07, 13);
    g.add(g.phare);
  }
  scene.add(g);
  return g;
}
function gares() {
  const cs = ['#c9cdd0', '#1d2226', '#7d1a16', '#16365f', '#e9e7df', '#3d5a50', '#b9812a', '#5d6469'].map((c) => new T.Color(c));
  for (const n of ['berline', 'pepite', 'boreal']) {
    const l = V.inst['gare_' + n];
    if (!l) continue;
    const mp = peint('#fff');
    new Champ(
      pieces('gare_' + n).map((p) => ({ geo: p.geo, mat: p.k == 'peinture' ? mp : MV[p.k], coul: p.k == 'peinture' ? cs : 0 })),
      l,
      130,
      12,
    );
  }
}

/* ───────── Filtre cinéma ───────── */
const FX = { rt: null, b: [] };
const uC = {
  t: { value: null },
  bl: { value: null },
  gl: { value: null },
  px: { value: new T.Vector2() },
  vit: { value: 0 },
  nit: { value: 0 },
  sol: { value: new T.Vector3() },
  cs: { value: new T.Color() },
  expo: { value: 1 },
  asp: { value: 1 },
  tt: temps,
  nuit: nuitU,
  crash: { value: 0 },
  force: { value: 1 },
};
const mSeuil = passeM(
  'uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);vec3 q=min(texture2D(t,v+o*px).rgb,vec3(24.));c+=q/(1.+max(q.r,max(q.g,q.b))*.3);}c*=.25;float l=max(c.r,max(c.g,c.b));c*=smoothstep(1.0,2.2,l);gl_FragColor=vec4(c,1.);}',
  { t: { value: null }, px: { value: new T.Vector2() } },
);
const mBas = passeM(
  'uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v-vec2(px.x,-px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}',
  { t: { value: null }, px: { value: new T.Vector2() } },
);
const mHaut = passeM(
  'uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,v+vec2(-2.*px.x,0.)).rgb+texture2D(t,v+vec2(2.*px.x,0.)).rgb+texture2D(t,v+vec2(0.,2.*px.y)).rgb+texture2D(t,v-vec2(0.,2.*px.y)).rgb;c+=2.*(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v-vec2(px.x,-px.y)).rgb);gl_FragColor=vec4(c/12.*k,1.);}',
  { t: { value: null }, px: { value: new T.Vector2() }, k: { value: 1 } },
);
mHaut.blending = T.AdditiveBlending;
mHaut.transparent = true;
const mFin = passeM(
  `uniform sampler2D t,bl,gl;uniform vec2 px;uniform float vit,nit,expo,asp,tt,nuit,crash,force;uniform vec3 sol,cs;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 x){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(B*x,0.,1.);}
void main(){vec2 c=v-vec2(.5,.52);float r2=dot(c*vec2(asp,1.),c*vec2(asp,1.));float fl=vit*smoothstep(.05,.75,r2);vec3 k=vec3(0.);
 if(fl>.004){float j=h(gl_FragCoord.xy+fract(tt)*17.);for(int i=0;i<7;i++){float a=1.-fl*.085*(float(i)+j)/7.;vec2 q=.5+vec2(0.,.02)+c*a;float w=float(i)/6.;k+=texture2D(t,q).rgb*mix(vec3(1.25,1.,.75),vec3(.75,1.,1.25),w);}k/=7.;}
 else{k=texture2D(t,v).rgb;}
 vec3 m=(texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb)*.25;vec3 dt=k-m;k+=clamp(dt,-.12,.12)*.55*(1.-min(1.,fl*3.))*force;k=max(k,0.);
 vec3 B=texture2D(bl,v).rgb;k+=B*(.30+.30*nuit);
 if(sol.z>0.){vec2 S=sol.xy;float vis=clamp(dot(texture2D(gl,clamp(S,.01,.99)).rgb,vec3(.4)),0.,1.)*sol.z;vec3 g=vec3(0.);vec2 d=(S-v)/11.;vec2 q=v+d*h(gl_FragCoord.xy);for(int i=0;i<10;i++){g+=texture2D(bl,q).rgb*(1.-float(i)/10.);q+=d;}k+=g/10.*cs*.55*vis;
  vec2 u=(v-.5)*vec2(asp,1.),w=(S-.5)*vec2(asp,1.);float an=length(u-w);k+=cs*vis*(.10*exp(-an*2.2)+.03/(an*9.+.35));
  k+=vis*.05*vec3(1.,.45,.2)*smoothstep(.13,.10,length(u+w*.45));k+=vis*.045*vec3(.3,.9,.7)*smoothstep(.07,.05,length(u+w*.8));k+=vis*.05*vec3(.3,.5,1.)*smoothstep(.2,.17,length(u+w*1.25))*smoothstep(.1,.2,length(u+w*1.25));float hl=length(u-w*-.15);k+=vis*.07*vec3(smoothstep(.02,.0,abs(hl-.66)),smoothstep(.02,.0,abs(hl-.645)),smoothstep(.02,.0,abs(hl-.63)))*smoothstep(.0,.8,dot(normalize(u+.001),normalize(-w+.001)));}
 k*=expo;k*=1.-smoothstep(.2,1.25,r2)*.5;k=aces(k*1.12);
 float l=dot(k,vec3(.2126,.7152,.0722));k=mix(vec3(l),k,1.30-crash*1.0);k=max(k,0.);vec3 g2=pow(k,vec3(.4545));g2=mix(g2,g2*g2*(3.-2.*g2),.52*force);k=pow(g2,vec3(2.2));
 k+=mix(vec3(-.003,.003,.007),vec3(.030,.013,-.026),smoothstep(.05,.7,l))*(1.-nuit*.5);k+=nit*vec3(-.01,.01,.04)*smoothstep(.1,.9,r2);
 k=clamp(k,0.,1.);k=mix(k*12.92,1.055*pow(max(k,vec3(.0031)),vec3(1./2.4))-.055,step(.0031308,k));k+=(h(gl_FragCoord.xy*.7+fract(tt)*91.)-.5)*.022;gl_FragColor=vec4(k,1.);}`,
  uC,
);
/* paliers : [finesse d'image, détail du décor, lissage] ; « Auto » monte ou descend selon la fluidité réelle */
const PAL = [
  [1, 1, 4],
  [0.85, 0.8, 4],
  [0.74, 0.65, 2],
  [0.62, 0.5, 2],
  [0.52, 0.38, 0],
];
const doigt = matchMedia('(pointer:coarse)').matches;
let palier = cl(sauve.palier ?? (doigt ? 1 : 0), 0, 4),
  det = 1,
  larg = 0,
  haut_ = 0,
  nIm = 0;
function taille() {
  const w = innerWidth,
    h = innerHeight,
    q = opt.qualite;
  const pa = q == 1 ? PAL[3] : q == 0 ? PAL[palier] : PAL[0];
  det = pa[1];
  let pr = Math.min(devicePixelRatio || 1, q == 2 ? 3 : 2) * pa[0];
  if (q == 3) pr = 3840 / Math.max(w, h);
  cam.far = det < 0.6 ? 2200 : 3400;
  for (const c of morceaux) c.p = c.fixe ? 1e9 : 3000 * det;
  for (const c of [J, ...riv, ...trafic]) if (c?.m) ombres(c.m);
  const mx = rendu.capabilities.maxTextureSize;
  pr = Math.min(pr, mx / w, mx / h);
  rendu.setPixelRatio(pr);
  rendu.setSize(w, h, false);
  const W_ = rendu.domElement.width,
    H_ = rendu.domElement.height;
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  if (W_ == larg && H_ == haut_ && FX.rt?.samples == pa[2]) return;
  larg = W_;
  haut_ = H_;
  FX.rt?.dispose();
  FX.b.forEach((b) => b.dispose());
  FX.rt = new T.WebGLRenderTarget(W_, H_, { type: T.HalfFloatType, samples: pa[2] });
  FX.b = [];
  let a = W_ >> 1,
    b = H_ >> 1;
  for (let i = 0; i < 6; i++) {
    FX.b.push(new T.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), { type: T.HalfFloatType, depthBuffer: false }));
    a >>= 1;
    b >>= 1;
  }
  uC.px.value.set(1 / W_, 1 / H_);
  uC.asp.value = W_ / H_;
  const om = q == 3 ? 4096 : det < 0.6 ? 1024 : 2048;
  if (soleil.shadow.mapSize.x != om) {
    soleil.shadow.mapSize.set(om, om);
    soleil.shadow.map?.dispose();
    soleil.shadow.map = null;
  }
}
const vs = new T.Vector3(),
  av_ = new T.Vector3();
const ombres = (m) =>
  m.traverse((o) => {
    if (o.isMesh && o.geometry !== flammeG && o.material !== MV.vitre) o.castShadow = det >= 0.9 && !o.material.transparent;
  });
function image() {
  rendu.info.reset();
  {
    const S = rendu.shadowMap;
    nIm++;
    S.autoUpdate = det >= 0.9;
    if (det < 0.9 && (nIm % (det < 0.6 ? 3 : 2) == 0 || nIm < 4 || etat == 'menu')) S.needsUpdate = true;
  }
  rendu.setRenderTarget(FX.rt);
  rendu.render(scene, cam);
  const b = FX.b;
  mSeuil.uniforms.t.value = FX.rt.texture;
  mSeuil.uniforms.px.value.set(1 / larg, 1 / haut_);
  dessine(mSeuil, b[0]);
  for (let i = 1; i < b.length; i++) {
    mBas.uniforms.t.value = b[i - 1].texture;
    mBas.uniforms.px.value.set(0.5 / b[i].width, 0.5 / b[i].height);
    dessine(mBas, b[i]);
  }
  rendu.autoClear = false;
  for (let i = b.length - 1; i > 0; i--) {
    mHaut.uniforms.t.value = b[i].texture;
    mHaut.uniforms.px.value.set(0.5 / b[i].width, 0.5 / b[i].height);
    mHaut.uniforms.k.value = 0.86;
    dessine(mHaut, b[i - 1]);
  }
  rendu.autoClear = true;
  cam.getWorldDirection(av_);
  vs.copy(dirS).multiplyScalar(2000).add(cam.position).project(cam);
  const de = av_.dot(dirS);
  uC.sol.value.set(
    vs.x * 0.5 + 0.5,
    vs.y * 0.5 + 0.5,
    de > 0 ? ss(1.5, 0.9, Math.max(Math.abs(vs.x), Math.abs(vs.y))) * (amb.nuit > 0.8 ? 0.15 : 1) * (1 - tunnelF) : 0,
  );
  uC.cs.value.set(amb.cs);
  uC.t.value = FX.rt.texture;
  uC.bl.value = b[0].texture;
  uC.gl.value = b[4].texture;
  dessine(mFin, null);
}

/* ───────── Particules ───────── */
const NP = 420,
  pp = {
    i: 0,
    p: new Float32Array(NP * 3),
    c: new Float32Array(NP * 4),
    s: new Float32Array(NP),
    v: new Float32Array(NP * 3),
    l: new Float32Array(NP),
    d: new Float32Array(NP),
    g: new Float32Array(NP),
    b: new Float32Array(NP * 4),
    e: new Float32Array(NP),
  };
let part;
function particules() {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pp.p, 3));
  g.setAttribute('co', new T.BufferAttribute(pp.c, 4));
  g.setAttribute('ta', new T.BufferAttribute(pp.s, 1));
  part = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: { m: { value: lueur }, h: { value: 1 } },
      vertexShader:
        'attribute vec4 co;attribute float ta;uniform float h;varying vec4 c;void main(){c=co;vec4 q=modelViewMatrix*vec4(position,1.);gl_PointSize=min(ta*h/-q.z,h*.6);gl_Position=projectionMatrix*q;}',
      fragmentShader:
        'uniform sampler2D m;varying vec4 c;void main(){float a=texture2D(m,gl_PointCoord).a;gl_FragColor=vec4(c.rgb*a*c.a,a*c.a*step(c.r,1.5));}',
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    }),
  );
  part.frustumCulled = false;
  scene.add(part);
}
function emet(x, y, z, vx, vy, vz, vie, t, co, al, gr = 0, exp = 2) {
  const i = (pp.i = (pp.i + 1) % NP);
  pp.p.set([x, y, z], i * 3);
  pp.v.set([vx, vy, vz], i * 3);
  pp.l[i] = vie;
  pp.d[i] = vie;
  pp.b.set([...co, al], i * 4);
  pp.s[i] = t;
  pp.e[i] = exp;
  pp.g[i] = gr;
}
function majPart(dt) {
  for (let i = 0; i < NP; i++) {
    if (pp.l[i] <= 0) {
      pp.c[i * 4 + 3] = 0;
      continue;
    }
    pp.l[i] -= dt;
    pp.v[i * 3 + 1] -= pp.g[i] * dt;
    for (let k = 0; k < 3; k++) pp.p[i * 3 + k] += pp.v[i * 3 + k] * dt;
    const f = Math.max(0, pp.l[i] / pp.d[i]);
    pp.s[i] += pp.e[i] * dt;
    pp.c.set([pp.b[i * 4], pp.b[i * 4 + 1], pp.b[i * 4 + 2], pp.b[i * 4 + 3] * f], i * 4);
  }
  part.material.uniforms.h.value = haut_ * 0.9;
  for (const k of ['position', 'co', 'ta']) part.geometry.attributes[k].needsUpdate = true;
}
const gerbe = (c, n) => {
  for (let i = 0; i < n; i++)
    emet(
      c.x + rr(-1, 1),
      c.y + rr(0.2, 1),
      c.z + rr(-1, 1),
      Math.sin(c.th) * c.v * 0.6 + rr(-7, 7),
      rr(1, 9),
      Math.cos(c.th) * c.v * 0.6 + rr(-7, 7),
      rr(0.3, 0.8),
      rr(0.12, 0.3),
      [9, 4.5, 1.2],
      1,
      18,
      0,
    );
};

/* ───────── Son ───────── */
let AC,
  son = {};
let muet = !!sauve.muet;
function sonne() {
  if (AC) {
    AC.resume?.();
    return;
  }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const g = (son.g = AC.createGain());
    g.gain.value = muet ? 0 : 0.5;
    const co = AC.createDynamicsCompressor();
    g.connect(co);
    co.connect(AC.destination);
    const f = (son.f = AC.createBiquadFilter());
    f.type = 'lowpass';
    f.frequency.value = 700;
    son.m = AC.createGain();
    son.m.gain.value = 0;
    f.connect(son.m);
    son.m.connect(g);
    son.o = [
      ['sawtooth', 1, 0.4],
      ['square', 0.5, 0.28],
      ['sawtooth', 1.505, 0.16],
    ].map(([t, k, v]) => {
      const o = AC.createOscillator(),
        q = AC.createGain();
      o.type = t;
      q.gain.value = v;
      o.connect(q);
      q.connect(f);
      o.start();
      return { o, k };
    });
    const b = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const br = (ty, fr, q) => {
      const s = AC.createBufferSource();
      s.buffer = b;
      s.loop = true;
      const F = AC.createBiquadFilter();
      F.type = ty;
      F.frequency.value = fr;
      F.Q.value = q;
      const v = AC.createGain();
      v.gain.value = 0;
      s.connect(F);
      F.connect(v);
      v.connect(g);
      s.start();
      return { F, v };
    };
    son.vent = br('bandpass', 900, 0.5);
    son.pneu = br('bandpass', 2300, 6);
    son.nitro = br('lowpass', 1300, 2);
    son.b = b;
  } catch {}
}
const bip = (f, d = 0.12, v = 0.2, t = 'triangle', f2) => {
  if (!AC || !son.g) return;
  const o = AC.createOscillator(),
    g = AC.createGain(),
    n = AC.currentTime;
  o.type = t;
  o.frequency.setValueAtTime(f, n);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + d);
  g.gain.setValueAtTime(v, n);
  g.gain.exponentialRampToValueAtTime(0.001, n + d);
  o.connect(g);
  g.connect(son.g);
  o.start();
  o.stop(n + d);
};
const boum = (v = 0.7) => {
  if (!AC || !son.g) return;
  const s = AC.createBufferSource(),
    f = AC.createBiquadFilter(),
    g = AC.createGain(),
    n = AC.currentTime;
  s.buffer = son.b;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(2600, n);
  f.frequency.exponentialRampToValueAtTime(90, n + 0.7);
  g.gain.setValueAtTime(v, n);
  g.gain.exponentialRampToValueAtTime(0.001, n + 0.8);
  s.connect(f);
  f.connect(g);
  g.connect(son.g);
  s.start();
  s.stop(n + 0.9);
};

/* ───────── Course ───────── */
const NOMS = ['Nova', 'Kofi', 'Lina', 'Marco', 'Zéphyr'],
  TOURS = 2;
let etat = 'menu',
  mode = 'course',
  J,
  riv = [],
  trafic = [],
  items = [],
  imB,
  imP,
  tps = 0,
  compte = 0,
  ptout = 0,
  camM = 0,
  tunnelF = 0,
  zAff = -1,
  secousse = 0,
  ralenti = 1,
  fini = 0,
  tCam = 0;
const ent = { g: 0, d: 0, f: 0 };
const neuve = (nom, m, s, d) => ({
  nom,
  m,
  s,
  d,
  h: 0,
  v: 0,
  y: solY(s, d),
  vy: 0,
  air: 0,
  st: 0,
  slip: 0,
  nit: 0.35,
  boost: 0,
  parf: 0,
  prog: s - LIGNE,
  acc: 0,
  crash: 0,
  inv: 0,
  roul: 0,
  tan: 0,
  ph: R() * 9,
  x: 0,
  z: 0,
  th: 0,
  lig: d,
  fin: 0,
  spin: 0,
  tAir: 0,
  der: 0,
  pieces: 0,
  prec: s,
  ks: 0,
  spr: 0,
});
const ote = (m) => {
  scene.remove(m, m.ombre);
  carros.delete(m.peinture);
};
function creeJoueur() {
  const v = VOIT[opt.voiture];
  if (J?.m) {
    scene.remove(J.m, J.m.ombre);
    carros.delete(J.m.peinture);
  }
  J = neuve('Toi', voiture(v[0], teinteJ(), 1), LIGNE - 9, 3.4);
  if (J.m.don) {
    J.m.don.debout.visible = etat == 'menu';
    J.m.don.assis.visible = etat != 'menu';
  }
  J.vmax = v[2];
  J.man = v[3];
  place(J, 0);
}
function rivaux() {
  riv.forEach((r) => ote(r.m));
  riv = [];
  if (mode != 'course') return;
  const cs = ['#e3ae05', '#dfe3e5', '#1450ad', '#128a54', '#5a2a86'],
    vs = ['comete', 'boreal', 'pepite', 'comete', 'boreal'];
  NOMS.forEach((n, i) => {
    const r = neuve(
      n,
      voiture(vs[i], cs[i]),
      LIGNE - 9 - (i < 1 ? 0 : Math.floor((i + 1) / 2) * 9) + (i % 2 ? 0 : 0) + (i < 1 ? 0 : 9) * 0,
      i % 2 ? 3.4 : -3.4,
    );
    r.vb = [56, 61, 64.5][opt.niveau] * (1 + 0.018 * (2 - i));
    riv.push(r);
  });
  J.s = LIGNE - 9 - 27;
  J.d = 3.4;
  J.prog = J.s - LIGNE;
  [...riv].forEach((r, i) => {
    r.s = LIGNE - 9 - Math.floor(i / 2) * 9;
    r.d = i % 2 ? 3.4 : -3.4;
    r.lig = r.d;
    r.prog = r.s - LIGNE;
  });
  if (riv[4]) {
    riv[4].s = LIGNE - 36;
    riv[4].d = riv[4].lig = -3.4;
    riv[4].prog = riv[4].s - LIGNE;
  }
  [J, ...riv].forEach((c) => {
    c.y = solY(c.s, c.d);
    place(c, 0);
  });
}
function circulation() {
  const im = ['berline', 'pepite', 'berline'];
  for (let i = 0; i < 9; i++) {
    const n = im[i % 3],
      g = new T.Group(),
      mp = peint(pick(['#d8dadb', '#20262b', '#6f1613', '#1b3f6e', '#b98b1c', '#4f6b5d']));
    for (const p of pieces('gare_' + n)) {
      const m = new T.Mesh(p.geo, p.k == 'peinture' ? mp : MV[p.k]);
      m.castShadow = true;
      g.add(m);
    }
    scene.add(g);
    trafic.push({
      m: g,
      s: 300 + (i * L) / 9,
      sens: i % 2 ? -1 : 1,
      d: i % 2 ? -6.6 : 6.6,
      v: i % 2 ? 15 : 19,
      ej: 0,
      fr: 0,
      x: 0,
      y: 0,
      z: 0,
    });
  }
}
function semeItems() {
  graine = 99;
  const q = [];
  for (let s = 170; s < L - 40; s += rr(62, 95)) {
    const d = pick([-6, -3, 0, 3, 6]);
    if (R() < 0.42) q.push({ s, d, b: 1 });
    else for (let k = 0; k < 4; k++) q.push({ s: s + k * 7, d: cl(d + Math.sin(k * 0.8) * 1.2, -7, 7), b: 0 });
  }
  for (const r of RAMPES) q.push({ s: r.s + r.len + 16, d: r.d, b: 1, h: 3 });
  q.forEach((i) => {
    const o = lieu(i.s, i.d);
    i.x = o.x;
    i.z = o.z;
    i.y = solY(i.s, i.d) + 0.55 + (i.h || 0);
    i.t = 0;
  });
  items = q;
  const f = (g, l) =>
    partsDe(g).map((p) => {
      const i = new T.InstancedMesh(p.geo, p.mat, l.length);
      i.frustumCulled = false;
      scene.add(i);
      return i;
    });
  items.B = q.filter((i) => i.b);
  items.P = q.filter((i) => !i.b);
  imB = f('bouteille', items.B);
  imP = f('piece', items.P);
}
const OB = new T.Object3D();
function majItems(dt) {
  const f = (l, im, k) => {
    l.forEach((i, j) => {
      if (i.t > 0) i.t -= dt;
      const pr = Math.abs(mod(i.s - J.s + L / 2, L) - L / 2) < 420;
      OB.position.set(i.x, i.y + Math.sin(temps.value * 2.4 + i.s) * 0.12, i.z);
      OB.rotation.set(i.b ? 0.25 : 0, temps.value * 2.2 + i.s, 0);
      OB.scale.setScalar(i.t > 0 || !pr ? 0 : k);
      OB.updateMatrix();
      for (const m of im) m.setMatrixAt(j, OB.matrix);
    });
    for (const m of im) m.instanceMatrix.needsUpdate = true;
  };
  f(items.B, imB, 1.25);
  f(items.P, imP, 1.5);
  if (etat == 'course')
    for (const i of items)
      if (i.t <= 0 && Math.abs(mod(i.s - J.s + L / 2, L) - L / 2) < 2.6 && Math.abs(i.d - J.d) < 1.75 && Math.abs(i.y - 0.55 - J.y) < 2.6) {
        i.t = 25;
        if (i.b) {
          J.nit = Math.min(1, J.nit + 0.34);
          bip(420, 0.25, 0.18, 'sine', 980);
        } else {
          J.pieces += 15;
          bip(1180, 0.1, 0.12);
          bip(1570, 0.16, 0.1);
        }
        for (let k = 0; k < 9; k++)
          emet(
            i.x,
            i.y + 0.3,
            i.z,
            rr(-3, 3) + Math.sin(J.th) * J.v * 0.7,
            rr(0, 4),
            rr(-3, 3) + Math.cos(J.th) * J.v * 0.7,
            0.45,
            0.2,
            i.b ? [0.6, 3, 5] : [5, 3.2, 0.7],
            1,
            4,
            0,
          );
      }
}
const mot = (t, n) => {
  const e = document.createElement('div');
  e.textContent = t;
  if (n) {
    e.append(document.createElement('br'));
    const b = document.createElement('b');
    b.textContent = n;
    e.append(b);
  }
  $('mots').prepend(e);
  while ($('mots').children.length > 3) $('mots').lastChild.remove();
  setTimeout(() => e.remove(), 1700);
};
function nitro() {
  if (etat != 'course' || J.crash > 0) return;
  if (J.boost > 0) {
    const t = J.boost;
    if (!J.parf && t > 0.45 && t < 0.95) {
      J.parf = 1;
      mot('Nitro parfaite');
      J.nit = Math.min(1, J.nit + 0.1);
      bip(300, 0.5, 0.25, 'sawtooth', 1300);
      secousse = 0.4;
    }
    return;
  }
  if (J.nit > 0.12) {
    J.boost = 0.001;
    J.parf = 0;
    bip(160, 0.4, 0.2, 'sawtooth', 620);
    secousse = 0.25;
  }
}
function accident(c, joueur) {
  c.crash = joueur ? 1.7 : 2.6;
  c.vy = 6;
  c.spr = rr(-1, 1) > 0 ? 1 : -1;
  c.boost = 0;
  gerbe(c, joueur ? 46 : 20);
  if (joueur) {
    boum(0.9);
    secousse = 1.4;
    ralenti = 0.28;
    uC.crash.value = 1;
  } else boum(0.4);
}
/* conduite dans le repère de la route : s = avance, d = écart, h = cap relatif (positif à gauche) */
function conduit(c, dt, cde) {
  const o = lieu(c.s, 0, o0),
    k = o.k;
  c.inv = Math.max(0, c.inv - dt);
  if (c.crash > 0) {
    c.crash -= dt;
    c.tan += dt * 7 * c.spr;
    c.roul += dt * 4;
    c.v *= Math.exp(-1.6 * dt);
    c.vy -= 20 * dt;
    c.y += c.vy * dt;
    const g = solY(c.s, c.d);
    if (c.y < g) {
      c.y = g;
      c.vy = Math.abs(c.vy) * 0.35;
      if (c.vy > 1) gerbe(c, 6);
    }
    c.s += c.v * dt;
    c.prog += c.v * dt;
    c.d = cl(c.d + Math.sin(-c.h) * c.v * dt * 0.4, -MUR + 1.5, MUR - 1.5);
    if (c.crash <= 0) {
      c.v = 24;
      c.h = 0;
      c.d *= 0.4;
      c.lig = c.d;
      c.roul = c.tan = 0;
      c.y = solY(c.s, c.d);
      c.vy = 0;
      c.inv = 2.2;
    }
    place(c, dt);
    return;
  }
  const vm = cde.vmax * (c.boost > 0 ? (c.parf ? 1.4 : 1.27) : 1) * (cde.frein && !c.der ? 0.35 : 1);
  const a = c.v < vm ? Math.min(19, (vm - c.v) * 0.75 + 3) * (c.boost > 0 ? 1.8 : 1) : -(cde.frein && !c.der ? 30 : 7);
  c.v = Math.max(0, c.v + a * dt * (c.air ? 0.3 : 1));
  if (c.v > vm && a > 0) c.v = vm;
  c.acc = a;
  c.st = vers(c.st, cde.dir, cde.dir ? 7 : 10, dt);
  const der = (c.der = cde.derap && Math.abs(c.st) > 0.25 && c.v > 25 && !c.air ? 1 : 0);
  const ds = (Math.cos(c.h) * c.v * dt) / (1 + k * c.d);
  if (!c.air) {
    c.h -= c.st * (der ? 1.5 : 0.92) * (cde.man || 1) * Math.min(1, c.v / 18) * dt;
    c.h -= k * ds * (1 - cde.aide);
    if (Math.abs(cde.dir) < 0.1) c.h *= Math.exp(-2.6 * dt);
    c.h = cl(c.h, der ? -0.75 : -0.5, der ? 0.75 : 0.5);
  }
  c.slip = vers(c.slip, der ? c.st * 0.62 : c.st * 0.05, der ? 5 : 6, dt);
  if (der) {
    c.v -= 5 * dt;
    c.nit = Math.min(1, c.nit + dt * 0.12);
    c.tDer = (c.tDer || 0) + c.v * dt;
  }
  c.s += ds;
  c.prog += ds;
  c.d -= Math.sin(c.h) * c.v * dt;
  const g = solY(c.s, c.d);
  if (c.y < g - 0.9 && !c.air) {
    c.d += Math.sign(c.d - c.pd || 1) * 0.4;
    c.s -= ds * 0.2;
  }
  if (c.air) {
    c.vy -= 21 * dt;
    c.y += c.vy * dt;
    c.tAir += dt;
    c.tan = vers(c.tan, cl(-c.vy * 0.025, -0.22, 0.3), 2.5, dt);
    if (c.y <= solY(c.s, c.d)) {
      c.y = solY(c.s, c.d);
      c.air = 0;
      if (cde.moi) {
        if (c.tAir > 0.55) {
          mot('Temps de vol', c.tAir.toFixed(2) + ' s');
          c.nit = Math.min(1, c.nit + c.tAir * 0.12);
        }
        secousse = Math.min(0.8, -c.vy * 0.05);
        if (c.vy < -5) {
          boum(0.25);
          gerbe(c, 8);
        }
      }
      c.vy = 0;
      c.tAir = 0;
    }
  } else {
    const g2 = solY(c.s, c.d),
      pg = (g2 - c.y) / Math.max(dt, 0.004);
    if (g2 < c.y - 0.45) {
      c.air = 1;
      c.vy = c.vg || 0;
    } else {
      c.y = g2;
      c.vg = vers(c.vg || 0, cl(pg, -14, 14), 12, dt);
    }
    c.tan = vers(c.tan, cl(-(c.vg || 0) / Math.max(12, c.v), -0.3, 0.3), 9, dt);
  }
  c.pd = c.d;
  if (Math.abs(c.d) > MUR - 0.95) {
    const e = Math.sign(c.d),
      lat = -Math.sin(c.h) * c.v * e;
    c.d = e * (MUR - 0.95);
    if (lat > 0) {
      if (cde.moi && lat > 21 && c.inv <= 0) {
        accident(c, 1);
        mot('Accident');
        place(c, dt);
        return;
      }
      c.h *= lat > 7 ? -0.3 : 0.0;
      c.v *= 1 - Math.min(0.25, lat * 0.02);
      if (c.v > 22) c.v -= (cde.moi ? 34 : 10) * dt;
      if (cde.moi) {
        secousse = Math.max(secousse, Math.min(0.6, lat * 0.06));
        if (lat > 5) boum(0.18);
      }
    }
    if (c.v > 12 && R() < 0.7)
      for (let i = 0; i < 2; i++)
        emet(
          c.x + Math.cos(c.th) * -e * 1.05,
          c.y + 0.5,
          c.z + Math.sin(c.th) * e * 1.05,
          Math.sin(c.th) * c.v * 0.75 + rr(-2, 2),
          rr(0, 4),
          Math.cos(c.th) * c.v * 0.75 + rr(-2, 2),
          0.35,
          0.13,
          [9, 5, 1.5],
          1,
          14,
          0,
        );
  }
  if (c.boost > 0) {
    c.boost += dt;
    c.nit -= dt * (c.parf ? 0.21 : 0.26);
    if (c.nit <= 0) {
      c.nit = 0;
      c.boost = 0;
      c.parf = 0;
    }
  } else if (cde.moi) c.nit = Math.min(1, c.nit + dt * 0.012);
  c.roul = vers(c.roul, cl(c.st * c.v * 0.0012 + c.slip * 0.05, -0.09, 0.09), 6, dt);
  place(c, dt);
}
const vp = new T.Vector3();
function place(c, dt) {
  const o = lieu(c.s, c.d, o0);
  c.x = o.x;
  c.z = o.z;
  c.th = o.th + c.h - c.slip;
  c.k = o.k;
  const m = c.m;
  m.position.set(c.x, c.y, c.z);
  m.rotation.set(0, c.th, 0, 'YXZ');
  if (c.crash > 0) {
    m.rotation.x = c.tan;
    m.rotation.z = c.roul;
    m.position.y += 0.6;
  } else {
    m.rotation.x = c.tan;
    m.corps.rotation.z = c.roul;
    m.corps.rotation.x = cl(-c.acc * 0.0011, -0.03, 0.035);
  }
  for (const r of m.roues) {
    r.tourne.rotation.x += ((c.v * dt) / 0.35) * (r.s < 0 ? -1 : 1);
    if (r.dir) r.rotation.y = -c.st * 0.32 - c.slip * -0.5;
  }
  m.ombre.position.set(c.x, solY(c.s, c.d) + 0.045, c.z);
  m.ombre.rotation.y = c.th;
  m.ombre.material.opacity = 0.78 * cl(1 - (c.y - m.ombre.position.y) * 0.22, 0, 1);
  m.visible = !(c.inv > 0 && c.inv < 2.1 && Math.floor(c.inv * 12) % 2);
  if (m.feu) m.feu.emissiveIntensity = c.acc < -6 ? 4.5 : 1 + amb.nuit * 0.9;
  if (m.fl)
    for (const f of m.fl) {
      f.visible = c.boost > 0;
      if (f.visible) {
        const e = (c.parf ? 1.6 : 1) * rr(0.8, 1.15);
        f.scale.set(1.15, 1.15, e * 0.9);
        f.material.color.setRGB(c.parf ? 2.6 : 0.5, c.parf ? 0.8 : 1.5, c.parf ? 4.2 : 4.6);
      }
    }
  if (m.phare) m.phare.visible = amb.nuit > 0.5 && c.crash <= 0;
}
const ecart = (a, b) => mod(a - b + L / 2, L) - L / 2;
function ia(r, dt) {
  let v = r.vb,
    dir = 0;
  const o = lieu(r.s + r.v * 0.7, 0, o0),
    k = Math.abs(o.k);
  v = Math.min(v, Math.sqrt(58 / Math.max(k, 0.0005)));
  const e = r.prog - J.prog;
  v *= e > 30 ? 1 - Math.min(0.09, (e - 30) * 0.0011) : e < -15 ? 1 + Math.min([0.05, 0.13, 0.2][opt.niveau], (-e - 15) * 0.0014) : 1;
  r.ph += dt;
  if (r.ph > 3) {
    r.ph = rr(0, 1.5);
    r.lig = cl(-Math.sign(o.k) * (k > 0.004 ? -3.6 : 0) + rr(-4.5, 4.5), -6.4, 6.4);
    if (R() < 0.24 && k < 0.006 && r.nit > 0.3 && r.boost <= 0) r.boost = 0.01;
  }
  for (const q of [...trafic, ...riv, J]) {
    if (q === r || q.ej > 0) continue;
    const a = ecart(q.s, r.s);
    if (a > 0 && a < 30 && Math.abs(q.d - r.d) < 2.3) {
      r.lig = cl(q.d + (r.d >= q.d ? 3.3 : -3.3), -7, 7);
      if (Math.abs(r.lig) > 6.8) r.lig = q.d - Math.sign(q.d) * 3.4;
    }
  }
  r.nit = Math.min(1, r.nit + dt * 0.04);
  dir = cl((r.lig - r.d) * 0.16 + r.h * 2.3, -1, 1);
  conduit(r, dt, { dir, vmax: v, aide: 0.97, man: 1 });
}
function chocs(dt) {
  const t = [J, ...riv];
  for (let i = 0; i < t.length; i++)
    for (let j = i + 1; j < t.length; j++) {
      const a = t[i],
        b = t[j];
      if (a.crash > 0 || b.crash > 0 || a.inv > 0 || b.inv > 0) continue;
      const s = ecart(b.s, a.s),
        d = b.d - a.d;
      if (Math.abs(s) < 4.3 && Math.abs(d) < 1.98 && Math.abs(a.y - b.y) < 1.3) {
        const moi = a === J || b === J,
          r = a === J ? b : b === J ? a : null;
        if (moi && r && J.boost > 0 && J.v > r.v + 4) {
          accident(r);
          mot('Éjection', r.nom);
          J.nit = Math.min(1, J.nit + 0.18);
          J.elim = (J.elim || 0) + 1;
          secousse = 0.7;
          continue;
        }
        if (1.98 - Math.abs(d) < (4.3 - Math.abs(s)) * 0.6) {
          const p = ((1.98 - Math.abs(d)) / 2) * Math.sign(d || 1);
          a.d -= p;
          b.d += p;
          const q = 0.05 * Math.sign(d || 1);
          a.h += q;
          b.h -= q;
          if (moi && secousse < 0.2) {
            secousse = 0.25;
            boum(0.14);
            gerbe(J, 4);
          }
        } else {
          const p = (Math.sign(s) * (4.3 - Math.abs(s))) / 2;
          a.s -= p;
          a.prog -= p;
          b.s += p;
          b.prog += p;
          const m = (a.v + b.v) / 2;
          const f = s > 0 ? a : b,
            g = s > 0 ? b : a;
          f.v = m * 0.97;
          g.v = Math.max(g.v, m * 1.03);
          if (moi && secousse < 0.2) {
            secousse = 0.35;
            boum(0.2);
          }
        }
      }
    }
  for (const q of trafic) {
    if (q.ej > 0) {
      q.ej -= dt;
      q.vy -= 20 * dt;
      q.y += q.vy * dt;
      q.s += q.ev * dt;
      q.d += q.el * dt;
      q.rx += dt * 6;
      q.rz += dt * q.el * 0.8;
      const g = solY(q.s, cl(q.d, -9, 9));
      if (q.y < g + 0.4) {
        q.y = g + 0.4;
        q.vy = Math.abs(q.vy) * 0.3;
      }
      if (q.ej <= 0) {
        q.s = mod(J.s + 900 + R() * 900, L);
        q.d = q.sens > 0 ? 6.6 : -6.6;
      }
    } else {
      let v = q.v;
      const a = ecart(J.s, q.s);
      q.s = mod(q.s + q.sens * v * dt, L);
      q.y = solY(q.s, q.d);
      if (J.crash <= 0 && J.inv <= 0) {
        const e = ecart(q.s, J.s),
          d = Math.abs(q.d - J.d);
        if (Math.abs(e) < 4.2 && d < 1.85 && Math.abs(q.y - J.y) < 1.3) {
          if (J.boost > 0 || J.v - q.v * q.sens < 17) {
            q.ej = 3;
            q.vy = 9;
            q.ev = J.v * 0.8 + 8;
            q.el = Math.sign(q.d - J.d || 1) * 5;
            q.rx = q.rz = 0;
            boum(0.55);
            secousse = 0.8;
            gerbe(J, 20);
            if (J.boost > 0) {
              mot('Percuté', '×1');
              J.nit = Math.min(1, J.nit + 0.08);
            } else J.v *= 0.7;
          } else {
            accident(J, 1);
            mot('Accident');
          }
        } else if (Math.abs(e) < 3 && d < 3.1 && J.v > 42 && !q.fr) {
          q.fr = 1;
          mot('Frôlé', '×1');
          J.nit = Math.min(1, J.nit + 0.09);
          bip(900, 0.18, 0.12, 'sine', 1500);
        } else if (Math.abs(e) > 30) q.fr = 0;
      }
      for (const r of riv)
        if (r.crash <= 0 && Math.abs(ecart(q.s, r.s)) < 4 && Math.abs(q.d - r.d) < 1.8) {
          r.d += (r.d > q.d ? 1 : -1) * 0.12;
          r.v *= 0.985;
        }
    }
    const o = lieu(q.s, q.d, o0);
    q.m.position.set(o.x, q.y, o.z);
    q.m.rotation.set(q.ej > 0 ? q.rx : 0, o.th + (q.sens < 0 ? PI : 0), q.ej > 0 ? q.rz : 0, 'YXZ');
    q.m.visible = Math.abs(ecart(q.s, J.s)) < 420;
  }
}
const fmt = (t) => {
  const m = Math.floor(t / 60),
    s = t % 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(2).padStart(5, '0');
};
/* ───────── Affichage ───────── */
let planFond;
function plan() {
  let x0 = 1e9,
    x1 = -1e9,
    z0 = 1e9,
    z1 = -1e9;
  for (const p of P) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    z0 = Math.min(z0, p[2]);
    z1 = Math.max(z1, p[2]);
  }
  const k = 176 / Math.max(x1 - x0, z1 - z0);
  plan.p = (x, z) => [104 + (x - (x0 + x1) / 2) * k, 104 + (z - (z0 + z1) / 2) * k];
  planFond = document.createElement('canvas');
  planFond.width = planFond.height = 208;
  const g = planFond.getContext('2d');
  g.lineJoin = 'round';
  for (const [c, w] of [
    ['rgba(3,26,38,.55)', 15],
    ['#fff', 6],
  ]) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    for (const p of P) g.lineTo(...plan.p(p[0], p[2]));
    g.closePath();
    g.stroke();
  }
  const l = lieu(LIGNE);
  g.fillStyle = '#ff5130';
  const q = plan.p(l.x, l.z);
  g.fillRect(q[0] - 3, q[1] - 9, 6, 18);
}
let hT = 0;
const rang = () => 1 + riv.filter((r) => r.prog > J.prog).length;
const deux = (e, a, b) => {
  e.textContent = a;
  const s = document.createElement('small');
  s.textContent = b;
  e.append(s);
};
function hud(dt) {
  $('vit').textContent = Math.round(J.v * 3.6);
  const j = $('jauge');
  j.firstChild.style.width = J.nit * 100 + '%';
  j.className = J.boost > 0 ? (J.parf ? 'parfait' : 'on') : '';
  $('bn').classList.toggle('fen', J.boost > 0.45 && J.boost < 0.95 && !J.parf);
  hT -= dt;
  if (hT > 0) return;
  hT = 0.1;
  if (mode == 'course') {
    deux($('pos'), rang(), ' / 6');
    deux($('tour'), cl(Math.floor(J.prog / L) + 1, 1, TOURS), ' / ' + TOURS + ' tours');
    $('temps').textContent = fmt(tps);
  } else {
    $('pos').textContent = '';
    $('tour').textContent = 'Balade';
    $('temps').textContent = '';
  }
  $('pieces').textContent = J.pieces;
  const g = $('plan').getContext('2d');
  g.clearRect(0, 0, 208, 208);
  g.drawImage(planFond, 0, 0);
  for (const r of [...riv, J]) {
    const q = plan.p(r.x, r.z);
    g.fillStyle = r === J ? '#ff5130' : '#ffd34d';
    g.beginPath();
    g.arc(q[0], q[1], r === J ? 9 : 6, 0, 7);
    g.fill();
    if (r === J) {
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.stroke();
    }
  }
  const z = ZN.findIndex((z) => o0i(J.s) >= z.i0 && o0i(J.s) < z.i1);
  if (z != zAff && z >= 0) {
    zAff = z;
    const e = $('quartier');
    e.firstChild.textContent = ZN[z].nom;
    e.style.opacity = 1;
    clearTimeout(e.t);
    e.t = setTimeout(() => (e.style.opacity = 0), 2200);
  }
}
const o0i = (s) => Math.floor(mod(s, L) / DS) % N;
const cp = new T.Vector3(),
  cv = new T.Vector3(),
  cR = new T.Vector3();
let cTh = 0,
  cD = 0,
  fov = 65,
  cInit = 1;
function camera(dt) {
  tCam += dt;
  if (etat == 'menu' || etat == 'fin') {
    const a = etat == 'menu' ? tCam * 0.09 + 3.75 : tCam * 0.25,
      r = etat == 'menu' ? 6.6 : 7.4;
    const o = etat == 'menu' ? J.th : J.th;
    const por = cam.aspect < 1;
    cp.set(J.x + Math.sin(o + a) * r, J.y + 1.45 + 0.5 * Math.sin(tCam * 0.2), J.z + Math.cos(o + a) * r);
    cR.set(J.x, J.y + (por ? -0.75 : 0.62), J.z);
    if (!por && etat == 'menu') {
      const dx = cR.x - cp.x,
        dz = cR.z - cp.z,
        l = Math.hypot(dx, dz);
      cR.x += (dz / l) * 1.75;
      cR.z -= (dx / l) * 1.75;
      cp.x += (dz / l) * 0.4;
      cp.z -= (dx / l) * 0.4;
    }
    cam.position.copy(cp);
    cam.up.set(0, 1, 0);
    cam.lookAt(cR);
    fov = por ? 66 : 46;
    cInit = 1;
    uC.vit.value = 0;
    uC.nit.value = 0;
  } else {
    const o = lieu(J.s + J.v * 0.1, 0, o0),
      cible = o.th + (J.h - J.slip * 0.35) * 0.55;
    if (cInit) {
      cTh = cible;
      cD = 0;
      cInit = 0;
      fov = 62;
    }
    let d = cible - cTh;
    cTh += d * (1 - Math.exp(-7 * dt));
    const b = J.boost > 0 ? 1 : 0,
      di = [5.5, 4.3, 8.4][camM],
      ht = [1.85, 1.25, 3.2][camM];
    cD = vers(cD, b ? (J.parf ? 1.5 : 1) : 0, 4, dt);
    const D = di + cD * 0.75;
    const x = J.x - Math.sin(cTh) * D,
      z = J.z - Math.cos(cTh) * D;
    secousse = Math.max(0, secousse - dt * 1.6);
    const q = secousse * 0.16 + (b ? 0.02 : 0) + J.v * 0.00009;
    cp.set(x + rr(-q, q), J.y + ht + (J.air ? 0.25 : 0) + rr(-q, q), z + rr(-q, q));
    if (cam.position.distanceTo(cp) > 30) cam.position.copy(cp);
    cam.position.x = cp.x;
    cam.position.z = cp.z;
    cam.position.y = vers(cam.position.y, cp.y, 14, dt);
    cR.set(J.x + Math.sin(cTh) * 9, J.y + 1.05, J.z + Math.cos(cTh) * 9);
    cam.up.set(Math.cos(cTh) * J.st * -0.035, 1, -Math.sin(cTh) * J.st * -0.035).normalize();
    cam.lookAt(cR);
    fov = vers(fov, (cam.aspect < 1 ? 72 : 52) + cl(J.v - 20, 0, 60) * 0.24 + cD * 9, 4, dt);
    uC.vit.value = vers(uC.vit.value, cl((J.v - 34) / 50, 0, 1) * 0.7 + cD * 0.55, 4, dt);
    uC.nit.value = vers(uC.nit.value, cD, 6, dt);
  }
  if (Math.abs(cam.fov - fov) > 0.02) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
  uC.crash.value = Math.max(0, uC.crash.value - dt * 0.55);
}
function lumiere(dt, force) {
  const i = o0i(J.s),
    z = ZN[2],
    t = ss(z.i0 - 1, z.i0 + 4, i) * (1 - ss(z.i1 - 4, z.i1 + 1, i));
  tunnelF = force ? t : vers(tunnelF, t, 5, dt);
  if (Math.abs(tunnelF - tunK) > 0.004) {
    tunK = tunnelF;
    soleil.intensity = amb.is * (1 - tunnelF);
    const c = new T.Color(amb.hc);
    ciel.color.copy(c.lerp(new T.Color('#ffb060'), tunnelF));
    ciel.groundColor.set(amb.hs).lerp(new T.Color('#8a5426'), tunnelF);
    ciel.intensity = mix(amb.hi, 7, tunnelF);
    scene.environmentIntensity = mix(amb.env, 0.5, tunnelF);
    refK = mix(amb.nuit > 0.8 ? 1.5 : amb.env, 0.45, tunnelF);
    uC.expo.value = mix(amb.expo, 1.02, tunnelF);
  }
  const D = 30,
    x = J.x + Math.sin(cTh) * D,
    z2 = J.z + Math.cos(cTh) * D,
    p = 160 / soleil.shadow.mapSize.x;
  const q = etat == 'menu' ? [J.x, J.z] : [x, z2];
  soleil.target.position.set(Math.round(q[0] / p / 8) * p * 8, J.y, Math.round(q[1] / p / 8) * p * 8);
  soleil.position.copy(dirS).multiplyScalar(260).add(soleil.target.position);
  soleil.castShadow = opt.qualite != 1 || true;
}
let refK = 1.6;
let tCh = 0;
const fw = new T.Vector3();
function decor(dt, force) {
  for (const m of carros) {
    m.envMapIntensity = m.kr * refK;
    if (!m.fixe) m.envMapRotation.y = J.s * 0.028;
  }
  tCh -= dt;
  if (tCh < 0 || force) {
    tCh = 0.18;
    cam.getWorldDirection(fw);
    fw.y = 0;
    fw.normalize();
    for (const c of champs) c.maj(cam.position, fw);
    for (const q of morceaux) q.m.visible = Math.hypot(q.x - cam.position.x, q.z - cam.position.z) - q.r < q.p;
  }
  const a = temps.value * 0.07;
  roue.d.rotation.x = a;
  roue.n.forEach((n, k) => {
    const b = a + (k * TAU) / 20;
    n.position.set(0, -Math.sin(-b) * -20 * -1, Math.cos(b) * 20);
    n.position.set(0, 20 * Math.cos(b + PI / 2) * -1, 20 * Math.sin(b + PI / 2));
  });
}
function sonMoteur() {
  if (!AC || !son.o) return;
  const t = AC.currentTime,
    on = etat == 'course' || etat == 'compte',
    v = J.v,
    ra = [0, 14, 26, 39, 52, 68, 200];
  let g = 1;
  while (v > ra[g]) g++;
  const r = (v - ra[g - 1]) / (ra[g] - ra[g - 1]),
    f = (etat == 'compte' ? 70 + Math.abs(Math.sin(temps.value * 3)) * 60 : 62 + r * 86 + g * 9) * (J.boost > 0 ? 1.12 : 1);
  for (const q of son.o) q.o.frequency.setTargetAtTime(f * q.k, t, 0.05);
  son.f.frequency.setTargetAtTime(500 + r * 1300 + (J.boost > 0 ? 1200 : 0), t, 0.06);
  son.m.gain.setTargetAtTime(on ? 0.17 : 0, t, 0.1);
  son.vent.v.gain.setTargetAtTime(on ? (v / 80) * 0.12 : 0, t, 0.1);
  son.pneu.v.gain.setTargetAtTime(on && J.der && J.crash <= 0 ? 0.16 : 0, t, 0.05);
  son.nitro.v.gain.setTargetAtTime(on && J.boost > 0 ? 0.5 : 0, t, 0.08);
}
/* ───────── Déroulement ───────── */
const montre = (e) => {
  for (const i of ['accueil', 'arret', 'fin']) $(i).hidden = i != e;
  $('hud').hidden = !['course', 'compte'].includes(etat);
};
function depart(m) {
  mode = m;
  sonne();
  etat = 'compte';
  compte = m == 'course' ? 3.9 : 1.2;
  tps = 0;
  fini = 0;
  zAff = -1;
  ralenti = 1;
  creeJoueur();
  rivaux();
  for (const c of [J, ...riv]) ombres(c.m);
  if (m != 'course') {
    J.s = LIGNE + 4;
    J.d = 3;
    J.prog = 4;
    place(J, 0);
  }
  for (const i of items) i.t = 0;
  trafic.forEach((q, i) => {
    q.ej = 0;
    q.s = mod(330 + (i * (L - 300)) / 9, L);
    q.d = q.sens > 0 ? 6.6 : -6.6;
  });
  cInit = 1;
  $('mots').textContent = '';
  montre();
  decor(0, 1);
  if (matchMedia('(pointer:coarse)').matches) {
    try {
      document.documentElement
        .requestFullscreen?.()
        .then(() => screen.orientation?.lock?.('landscape').catch(() => {}))
        .catch(() => {});
    } catch {}
  }
}
function menu() {
  etat = 'menu';
  riv.forEach((r) => ote(r.m));
  riv = [];
  mode = 'course';
  creeJoueur();
  J.s = LIGNE - 22;
  J.d = 2.6;
  place(J, 0);
  tCam = 0;
  montre('accueil');
  const b = sauve.temps;
  $('record').textContent = b ? `Ton meilleur temps : ${fmt(b)}. Pièces : ${sauve.pieces || 0}.` : '';
  uC.crash.value = 0;
}
function arrivee() {
  fini = 1;
  etat = 'fin';
  const p = rang(),
    t = [{ n: 'Toi', t: tps, m: 1 }, ...riv.map((r) => ({ n: r.nom, t: r.fin || tps + Math.max(0.3, (TOURS * L - r.prog) / 58) }))].sort(
      (a, b) => a.t - b.t,
    );
  const rec = !sauve.temps || tps < sauve.temps;
  if (rec) sauve.temps = tps;
  J.pieces += [600, 400, 250, 120, 60, 30][p - 1];
  sauve.pieces = (sauve.pieces || 0) + J.pieces;
  garde();
  $('ftitre').textContent = p == 1 ? 'Victoire !' : p + 'e place';
  $('fbilan').textContent = `${fmt(tps)}${rec ? ', nouveau record' : ''}. ${J.pieces} pièces gagnées.`;
  $('ftab').replaceChildren(
    ...t.map((q, i) => {
      const r = document.createElement('tr');
      if (q.m) r.className = 'moi';
      for (const x of [i + 1, q.n, fmt(q.t)]) {
        const c = document.createElement('td');
        c.textContent = x;
        r.append(c);
      }
      return r;
    }),
  );
  tCam = 2;
  setTimeout(() => {
    if (etat == 'fin') montre('fin');
  }, 900);
  montre();
  $('hud').hidden = true;
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => bip(f, 0.35, 0.2), i * 130));
}
function pause(on) {
  if (on && (etat == 'course' || etat == 'compte')) {
    pause.e = etat;
    etat = 'pause';
    montre('arret');
    son.g && son.g.gain.setTargetAtTime(0, AC.currentTime, 0.05);
  } else if (!on && etat == 'pause') {
    AC?.resume?.();
    etat = pause.e;
    montre();
    son.g && son.g.gain.setTargetAtTime(muet ? 0 : 0.5, AC.currentTime, 0.05);
  }
}
function pas(dt) {
  temps.value += dt;
  solU.value = J.y;
  if (etat == 'compte') {
    const a = Math.ceil(compte - 0.9);
    compte -= dt;
    const b = Math.ceil(compte - 0.9);
    if (b != a && mode == 'course') {
      if (b > 0) bip(440, 0.16, 0.25);
    }
    const e = $('compte').firstChild;
    e.textContent = mode != 'course' ? '' : compte > 0.9 ? Math.min(3, b) : 'Partez !';
    if (compte < 0.9) {
      if (etat == 'compte') {
        etat = 'course';
        bip(880, 0.5, 0.3);
        setTimeout(() => (e.textContent = ''), 800);
      }
    }
    J.acc = 0;
    for (const c of [J, ...riv]) place(c, dt * 0.0);
  } else if (etat == 'course') {
    tps += dt;
    const dir = (ent.d ? 1 : 0) - (ent.g ? 1 : 0);
    conduit(J, dt, { dir, vmax: J.vmax, man: J.man, frein: ent.f && !dir, derap: ent.f, aide: 0.66, moi: 1 });
    if (!J.der && J.tDer > 45) {
      mot('Dérapage', J.tDer.toFixed(0) + ' m');
    }
    if (!J.der) J.tDer = 0;
    for (const r of riv) {
      ia(r, dt);
      if (!r.fin && r.prog >= TOURS * L) r.fin = tps;
    }
    chocs(dt);
    if ((J.der || (ent.f && J.v > 12)) && !J.air && J.crash <= 0)
      for (const e of [-1, 1]) {
        const x = J.x - Math.sin(J.th) * 1.5 + Math.cos(J.th) * e * 0.85,
          z = J.z - Math.cos(J.th) * 1.5 - Math.sin(J.th) * e * 0.85;
        emet(
          x,
          J.y + 0.2,
          z,
          rr(-1, 1),
          rr(0.4, 1.4),
          rr(-1, 1),
          rr(0.6, 1.1),
          1.1,
          amb.nuit > 0.8 ? [0.13, 0.13, 0.16] : [0.62, 0.6, 0.58],
          0.3,
          -0.4,
          3.4,
        );
      }
    if (mode == 'course' && J.prog >= TOURS * L) arrivee();
  } else if (etat == 'fin') {
    conduit(J, dt, { dir: cl((0 - J.d) * 0.16 + J.h * 2.3, -1, 1), vmax: 38, aide: 0.97 });
    for (const r of riv) ia(r, dt);
    chocs(dt);
  }
  majItems(dt);
  majPart(dt);
}
let av0 = 0,
  fpsT = 0,
  fpsN = 0,
  calme = 0,
  monte = 0,
  plafond = 0;
function boucle(t) {
  requestAnimationFrame(boucle);
  let dt = Math.min(0.05, (t - av0) / 1000 || 0.016);
  const brut = (t - av0) / 1000;
  av0 = t;
  if (etat == 'pause' || document.hidden) return;
  if (brut < 0.5) {
    fpsT += brut;
    fpsN++;
    if (fpsT > 1.6) {
      const f = fpsN / fpsT;
      fpsT = fpsN = 0;
      if (opt.qualite == 0 && etat != 'menu') {
        if (f < 41 && palier < 4) {
          if (monte) plafond = palier + 1;
          monte = 0;
          palier = Math.min(4, palier + (f < 24 ? 2 : 1));
          sauve.palier = palier;
          garde();
          taille();
          calme = 0;
        } else if (f > 56 && palier > plafond && ++calme > 5) {
          calme = 0;
          monte = 1;
          palier--;
          sauve.palier = palier;
          garde();
          taille();
        }
      }
    }
  }
  ralenti = Math.min(1, ralenti + dt * 0.45);
  const d = dt * (J.crash > 0 ? ralenti : 1);
  pas(d);
  camera(dt);
  lumiere(dt);
  decor(dt);
  hud(dt);
  sonMoteur();
  image();
}
/* touche Retour d'Android : pause, puis menu, puis sortie */
window.retour = () => {
  if (etat == 'course' || etat == 'compte') {
    pause(1);
    return 1;
  }
  if (etat == 'pause' || etat == 'fin') {
    $('quitter').click();
    return 1;
  }
  return 0;
};
window.veille = () => {
  pause(1);
  AC?.suspend?.();
};
/* ───────── Commandes ───────── */
function commandes() {
  const T_ = { ArrowLeft: 'g', KeyA: 'g', KeyQ: 'g', ArrowRight: 'd', KeyD: 'd', ArrowDown: 'f', Space: 'f', KeyS: 'f' };
  addEventListener('keydown', (e) => {
    const k = T_[e.code];
    if (k && !$('hud').hidden) {
      ent[k] = 1;
      e.preventDefault();
    }
    if (e.repeat) return;
    if (['ShiftLeft', 'ShiftRight', 'ArrowUp', 'KeyN'].includes(e.code)) nitro();
    if (e.code == 'KeyC') camM = (camM + 1) % 3;
    if (e.code == 'Escape' || e.code == 'KeyP') pause(etat != 'pause');
  });
  addEventListener('keyup', (e) => {
    const k = T_[e.code];
    if (k) ent[k] = 0;
  });
  for (const [i, k] of [
    ['bg', 'g'],
    ['bd', 'd'],
    ['bf', 'f'],
  ]) {
    const b = $(i),
      on = (e) => {
        e.preventDefault();
        ent[k] = 1;
        b.classList.add('p');
      },
      off = () => {
        ent[k] = 0;
        b.classList.remove('p');
      };
    b.addEventListener('pointerdown', (e) => {
      on(e);
      try {
        b.setPointerCapture(e.pointerId);
      } catch {}
    });
    for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(x, off);
  }
  $('bn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    nitro();
  });
  $('pause').onclick = () => pause(1);
  $('reprise').onclick = () => pause(0);
  $('quitter').onclick = () => {
    etat = 'menu';
    son.g && son.g.gain.setTargetAtTime(muet ? 0 : 0.5, AC.currentTime, 0.05);
    menu();
  };
  $('encore').onclick = () => depart('course');
  $('retour').onclick = menu;
  $('go').onclick = () => depart('course');
  $('balade').onclick = () => depart('balade');
  const sb = () => ($('son').textContent = muet ? 'Remettre le son' : 'Couper le son');
  sb();
  $('son').onclick = () => {
    muet = !muet;
    sauve.muet = muet;
    garde();
    sb();
  };
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('resize', taille);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(1);
  });
  const groupe = (id, l, k, f) => {
    const h = $(id),
      r = () => [...h.children].forEach((b, i) => b.setAttribute('aria-pressed', i == opt[k]));
    l.forEach((t, i) => {
      const b = document.createElement('button');
      if (k == 'couleur') {
        b.style.backgroundColor = t;
        b.setAttribute('aria-label', 'Couleur ' + (i + 1));
      } else b.textContent = t;
      b.onclick = () => {
        opt[k] = i;
        sauve.opt = opt;
        garde();
        r();
        f?.();
      };
      h.append(b);
    });
    r();
  };
  const re = () => {
    const t = tCam;
    creeJoueur();
    J.s = LIGNE - 22;
    J.d = 2.6;
    place(J, 0);
    tCam = t;
  };
  const couls = () => {
    $('coul').textContent = '';
    if (opt.couleur >= palette().length) opt.couleur = 0;
    groupe('coul', palette(), 'couleur', () => J.m.peinture.color.set(teinteJ()));
  };
  groupe(
    'voit',
    VOIT.map((v) => v[1]),
    'voiture',
    () => {
      couls();
      re();
    },
  );
  couls();
  groupe('heure', HEURES, 'heure', () => heure(opt.heure));
  groupe('niveau', NIV, 'niveau');
  groupe('qual', QUAL, 'qualite', () => {
    larg = 0;
    taille();
    decor(0, 1);
  });
}
/* ───────── Ouverture ───────── */
(async () => {
  try {
    if (!('DecompressionStream' in window)) throw Error('navigateur trop ancien');
    total = 24;
    matieres();
    matVoitures();
    const [a, b, c, orv] = await Promise.all([
      binaire('ville'),
      binaire('objets'),
      binaire('voitures'),
      binaire('orvane'),
      document.fonts.load('700 20px "Saira Condensed"'),
    ]);
    V = a;
    objets = b;
    VO = c;
    VO.geo.push(...orv.geo);
    Object.assign(VO.roues, orv.roues);
    ({ L, N, P, TH, W, zones: ZN, rampes: RAMPES, ligne: LIGNE } = V);
    DS = L / N;
    MUR = W + 1.55;
    {
      const k = [];
      for (let i = 0; i < N; i++) k.push((TH[i + 1] - TH[i]) / DS);
      KK = k.map((_, i) => {
        let s = 0;
        for (let j = -4; j <= 4; j++) s += k[mod(i + j, N)];
        return s / 9;
      });
    }
    plante();
    gares();
    eau();
    particules();
    plan();
    semeItems();
    circulation();
    await new Promise((r) => {
      const t0 = performance.now(),
        q = () => (fait >= total - 1 || performance.now() - t0 > 25000 ? r() : setTimeout(q, 60));
      q();
    });
    etape('Allumage des moteurs', 98);
    await new Promise((r) => setTimeout(r, 30));
    commandes();
    creeJoueur();
    taille();
    heure(opt.heure);
    menu();
    chocs(0);
    lumiere(0, 1);
    camera(0.01);
    decor(0, 1);
    for (const k in TEX) rendu.initTexture(TEX[k]);
    rendu.setRenderTarget(FX.rt);
    rendu.compile(scene, cam);
    image();
    $('charge').hidden = true;
    window.jeu = {
      cielRT,
      get LIGNE() {
        return LIGNE;
      },
      get trafic() {
        return trafic;
      },
      get J() {
        return J;
      },
      get riv() {
        return riv;
      },
      ent,
      opt,
      pas,
      camera,
      lumiere,
      decor,
      image,
      hud,
      heure,
      depart,
      nitro,
      rendu,
      scene,
      cam,
      taille,
      get etat() {
        return etat;
      },
      set etat(v) {
        etat = v;
      },
      place,
      get L() {
        return L;
      },
      ZN,
      get DS() {
        return DS;
      },
      montre,
      FX,
      PAL,
      get palier() {
        return palier;
      },
      set palier(v) {
        palier = v;
      },
      rendu,
    };
    requestAnimationFrame(boucle);
  } catch (e) {
    console.error(e);
    panne("La ville ne s'est pas ouverte (" + (e.message || e) + '). Recharge la page.');
  }
})();
