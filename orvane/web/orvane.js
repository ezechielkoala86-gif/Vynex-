// Orvane 1er : la voiture en 3D, son V8 et son tableau de bord.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (i) => document.getElementById(i);
const doux = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fr = (x, n = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: n, maximumFractionDigits: n });
const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const LUM = 32;                       // les images du décor sont rangées en (lumière / 32) ^ 1/4

// Même rendu de couleur que les photos : AgX avec un peu plus de contraste et de couleur.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('color = AgXOutsetMatrix * color;', `
  color = pow(max(color, vec3(0.)), vec3(1.28));
  color = mix(vec3(dot(color, vec3(.2126, .7152, .0722))), color, 1.32);
  color = AgXOutsetMatrix * color;`);

// ---------------------------------------------------------------- scène
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, .02, 60);
let rendu;
try {
  rendu = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch {
  $('message').textContent = 'Ce navigateur n’affiche pas la 3D. Essaie avec un autre navigateur.';
  $('barre').hidden = true;
}
let finesse = Math.min(devicePixelRatio || 1, 2);
if (rendu) {
  rendu.setPixelRatio(finesse);
  rendu.toneMapping = THREE.AgXToneMapping;
  rendu.toneMappingExposure = 1.5;
  $('scene').prepend(rendu.domElement);
  rendu.domElement.setAttribute('aria-label', 'Voiture en 3D : un doigt pour tourner, deux doigts pour zoomer');
}
const orbite = new OrbitControls(camera, rendu ? rendu.domElement : document.createElement('div'));
Object.assign(orbite, { enablePan: false, enableDamping: true, dampingFactor: .07, rotateSpeed: .75, maxPolarAngle: 1.54, minPolarAngle: .25, autoRotate: !doux, autoRotateSpeed: .9 });

// Vues : caméra et visée en mètres (X vers l'avant, Y en haut, Z à droite), distances permises, largeur à garder dans l'image
const VUES = {
  voiture: { cam: [6.0, 1.35, 3.7], vis: [0, .62, 0], min: 2.4, max: 8.6, large: 4.7, aide: 'Fais tourner la voiture avec un doigt.' },
  moteur: { cam: [2.62, 1.02, -1.05], vis: [1.37, .43, 0], min: .5, max: 3.2, large: .90, aide: 'Le V8 complet, à sa place dans la voiture.' },
  pistons: { cam: [2.35, .72, 1.12], vis: [1.37, .43, 0], min: .35, max: 3.2, large: .74, aide: 'Démarre : pistons, bielles et soupapes bougent, au ralenti.' },
  taille: { cam: [3.4, 3.7, 6.2], vis: [.05, .45, .15], min: 3, max: 8.8, large: 5.3, aide: '' },
};
let vue = 'voiture', aPeindre = 3, trajet = null;

function placer(nom, vite) {
  const v = VUES[nom], vis = new THREE.Vector3(...v.vis), dir = new THREE.Vector3(...v.cam).sub(vis);
  const besoin = v.large / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(camera.aspect, 1.9);
  const d = borne(besoin * 1.12, v.min * 1.15, v.max);
  const cam = vis.clone().addScaledVector(dir.normalize(), d);
  orbite.minDistance = 0; orbite.maxDistance = 20;
  if (vite || doux) {
    camera.position.copy(cam); orbite.target.copy(vis);
    orbite.minDistance = v.min; orbite.maxDistance = v.max; trajet = null;
  } else trajet = { t: 0, c0: camera.position.clone(), v0: orbite.target.clone(), c1: cam, v1: vis, nom };
  aPeindre = 3;
}

function cadrer() {
  const r = $('scene').getBoundingClientRect();
  if (!rendu || !r.width || !r.height) return;
  rendu.setPixelRatio(finesse);
  rendu.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  camera.fov = camera.aspect < 1.1 ? 42 : 32;
  camera.updateProjectionMatrix();
  aPeindre = 3;
}

// ---------------------------------------------------------------- décor : murs, sol et reflets
const charger = (u) => new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = non; i.src = u; });

function texture(im) {
  const t = new THREE.Texture(im);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

function reflets(im) {
  const c = document.createElement('canvas'), l = c.width = im.width, h = c.height = im.height, g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const a = g.getImageData(0, 0, l, h).data, d = new Uint16Array(l * h * 4), T = new Uint16Array(256);
  for (let i = 0; i < 256; i++) T[i] = THREE.DataUtils.toHalfFloat((i / 255) ** 4 * LUM);
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const s = (y * l + x) * 4, p = ((h - 1 - y) * l + x) * 4;
    d[p] = T[a[s]]; d[p + 1] = T[a[s + 1]]; d[p + 2] = T[a[s + 2]]; d[p + 3] = 15360;
  }
  const t = new THREE.DataTexture(d, l, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const p = new THREE.PMREMGenerator(rendu), e = p.fromEquirectangular(t).texture;
  t.dispose(); p.dispose();
  return e;
}

function hangar(pano, sol) {
  // Le panorama est projeté sur les vrais volumes du hangar depuis le point où il a été pris (1,25 m de haut).
  const m = new THREE.ShaderMaterial({
    uniforms: { pano: { value: pano }, sol: { value: sol } },
    side: THREE.DoubleSide,
    vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D pano, sol; varying vec3 p;
      void main(){
        vec3 d = normalize(p - vec3(0.,1.25,0.));
        vec3 c = texture2D(pano, vec2(atan(d.z,d.x)*.15915494+.5, asin(d.y)*.31830989+.5)).rgb;
        if (p.y < .01) {
          float r = max(abs(p.x), abs(p.z));
          vec3 s = texture2D(sol, vec2(p.x, -p.z)/9.+.5).rgb;
          c = mix(s, c, smoothstep(4.0, 4.45, r));
        }
        gl_FragColor = vec4(pow(c, vec3(4.))*${LUM.toFixed(1)}, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const k = 1 / Math.cos(Math.PI / 12), g = new THREE.Group();
  const mur = new THREE.CylinderGeometry(10.1 * k, 9.35 * k, 6.4, 12, 6, true, Math.PI / 12).translate(0, 3.2, 0);
  const plan = new THREE.PlaneGeometry(21, 21, 24, 24).rotateX(-Math.PI / 2);
  const haut = new THREE.PlaneGeometry(23, 23, 12, 12).rotateX(Math.PI / 2).translate(0, 6.38, 0);
  for (const q of [mur, plan, haut]) g.add(new THREE.Mesh(q, m));
  return g;
}

// ---------------------------------------------------------------- voiture
const P = {};                         // pièces par nom
const mats = {};
const fantome = (coul, force, puiss) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { c: { value: new THREE.Color(coul) }, f: { value: force }, q: { value: puiss } },
  vertexShader: 'varying vec3 n,v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); v=-p.xyz; n=normalMatrix*normal; gl_Position=projectionMatrix*p; }',
  fragmentShader: 'uniform vec3 c; uniform float f,q; varying vec3 n,v; void main(){ float k=1.-abs(dot(normalize(n),normalize(v))); gl_FragColor=vec4(c*(pow(k,q)+.02)*f,1.); }',
});
const FANTOMES = { voiture: fantome('#ff5a62', .16, 2.4), moteur: fantome('#cfd8e6', .20, 2.2) };

function preparer(m) {
  if (mats[m.name]) return mats[m.name];
  mats[m.name] = m;
  if (m.name === 'lentille') { m.transparent = true; m.opacity = .18; m.depthWrite = false; }
  if (m.name === 'vitre' || m.name.startsWith('verre')) m.depthWrite = false;
  if (m.name === 'peinture') m.color.multiplyScalar(.7);
  m.onBeforeCompile = (s) => {       // ombrage des creux, calculé d'avance et rangé avec les normales
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ombre; varying float vOmbre;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOmbre = ombre;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOmbre;').replace('#include <aomap_fragment>', `
      float creux = clamp(vOmbre, 0., 1.);
      reflectedLight.indirectDiffuse *= creux;
      float vu = saturate(dot(geometryNormal, geometryViewDir));
      float brillant = saturate(pow(vu + creux, exp2(-16. * material.roughness - 1.)) - 1. + creux);
      reflectedLight.indirectSpecular *= brillant;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= mix(1., creux, .75);
      #endif`);
  };
  m.userData.force = m.emissiveIntensity;
  return m;
}

function installer(gltf) {
  for (const o of [...gltf.scene.children]) {
    const nom = o.userData.name || o.name;
    P[nom] = o;
    o.userData.q0 = o.quaternion.clone();
    o.traverse((x) => {
      if (!x.isMesh) return;
      x.material = preparer(x.material);
      x.userData.vrai = x.material;
      const n = x.geometry.attributes.normal;
      if (n.isInterleavedBufferAttribute && !x.geometry.attributes.ombre) x.geometry.setAttribute('ombre', new THREE.InterleavedBufferAttribute(n.data, 1, 3, true));
    });
    scene.add(o);
  }
  lueurs();
}

const chaque = (debut, f) => { for (const n in P) if (n.startsWith(debut)) f(P[n], n); };
const INTERNE = ['Moteur.Rotation', 'Moteur.Piston', 'Moteur.Bielle', 'Moteur.Cames', 'Moteur.Soupape'];

function montrer() {
  const dehors = vue === 'voiture' || vue === 'taille';
  for (const n in P) {
    const interne = INTERNE.some((x) => n.startsWith(x)), mot = n.startsWith('Moteur');
    let f = null, v = true;
    if (interne) v = vue === 'pistons' || n === 'Moteur.Rotation';      // la poulie du vilebrequin se voit toujours
    else if (n === 'Moteur.Coque') f = vue === 'pistons' ? FANTOMES.moteur : null;
    else if (n === 'Moteur') v = vue !== 'pistons';
    else if (!mot) { f = dehors ? null : FANTOMES.voiture; if (!dehors && n === 'Interieur') v = false; }
    P[n].visible = v;
    P[n].traverse((x) => { if (x.isMesh) x.material = f || x.userData.vrai; });
  }
  for (const s of eclats) s.visible = dehors && phares;
  chambres.visible = vue === 'pistons';
  aPeindre = 3;
}

// phares : matières lumineuses et halo devant chaque feu
let phares = true;
const eclats = [];
function lueurs() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(.12, 'rgba(230,240,255,.5)'); d.addColorStop(.4, 'rgba(190,215,255,.12)'); d.addColorStop(1, 'rgba(160,200,255,0)');
  g.fillStyle = d; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  P.Carrosserie.updateMatrixWorld(true);
  P.Carrosserie.traverse((x) => {
    if (!x.isMesh || x.material.name !== 'led_phare') return;
    const p = x.geometry.attributes.position, v = new THREE.Vector3(), s = [[new THREE.Vector3(), 0], [new THREE.Vector3(), 0]];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(x.matrixWorld); const k = s[v.z > 0 ? 1 : 0]; k[0].add(v); k[1]++; }
    for (const [q, n] of s) {
      if (!n) continue;
      const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .5, toneMapped: false }));
      e.userData.p = q.divideScalar(n).clone();
      eclats.push(e); scene.add(e);
    }
  });
}
const vers = new THREE.Vector3();
function eblouir() {                  // le halo reste devant le phare et grandit quand on est en face
  for (const e of eclats) {
    vers.subVectors(camera.position, e.userData.p).normalize();
    const face = Math.max(0, vers.x) ** 1.6;
    e.position.copy(e.userData.p).addScaledVector(vers, .28);
    e.material.opacity = .75 * face;
    e.scale.setScalar(.35 + .55 * face);
  }
}
function allumer(o) {
  phares = o;
  $('phares').setAttribute('aria-pressed', o);
  for (const n in mats) if (n.startsWith('led_')) mats[n].emissiveIntensity = o ? mats[n].userData.force : .02;
  montrer();
}

// ---------------------------------------------------------------- mouvement du V8 (mêmes formules que blender/moteur.py)
let K = null, theta = 0;
const S = Math.SQRT1_2, chambres = new THREE.Group(), feux = [];
const banc = (n) => (n % 2 ? 1 : -1);
const xCyl = (n) => (1.5 - ((n - 1) >> 1)) * K.entraxe + banc(n) * K.decalage;
const mod = (x, m) => ((x % m) + m) % m;

/** Matrice d'une pièce : axes et origine donnés dans le repère Blender du moteur, rendus en repère de la page (Y en haut). */
function repere(o, m, x, y, z, org) {
  const [a, b, c] = [org[0] + K.moteur[0], org[1] + K.moteur[2], org[2] + K.moteur[1]];
  m.set(x[0], z[0], -y[0], a, x[2], z[2], -y[2], c, -x[1], -z[1], y[1], -b, 0, 0, 0, 1);
  m.decompose(o.position, o.quaternion, o.scale);
}
const M = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0);

function course(n, t) {
  const r = K.course / 2, a = K.manetons[(n - 1) >> 1] + t, phi = a - banc(n) * Math.PI / 4;
  return [r * Math.sin(a), r * Math.cos(a), r * Math.cos(phi) + Math.sqrt(K.bielle ** 2 - (r * Math.sin(phi)) ** 2)];
}
function levee(cycle, admission) {
  const d = mod(cycle - (admission ? 470 : 246) + 360, 720) - 360;
  return Math.abs(d) < 116 ? Math.cos(Math.PI * d / 232) ** 2 : 0;
}

function poser(t) {
  P['Moteur.Rotation'].quaternion.setFromAxisAngle(X, -t);
  P['Moteur.Cames'].quaternion.setFromAxisAngle(X, -t / 2);
  const deg = t * 180 / Math.PI - K.pmh1;
  let allume = 0, mieux = 1e9;
  for (let n = 1; n <= 8; n++) {
    const [y, z, s] = course(n, t), b = banc(n), x = xCyl(n), bx = [b, 0, 0];
    repere(P['Moteur.Piston.' + n], M, bx, [0, b * S, -S], [0, b * S, S], [x, b * S * s, S * s]);
    const d = [0, (b * S * s - y) / K.bielle, (S * s - z) / K.bielle];
    repere(P['Moteur.Bielle.' + n], M, bx, [0, d[2] * b, -d[1] * b], d, [x, y, z]);
    const c = mod(deg - K.allumage.indexOf(n) * 90, 720);
    for (const ad of [true, false]) {
      const h = K.pont + .004 - levee(c, ad) * .0125, xs = x + (ad ? .0245 : -.0245);
      repere(P[`Moteur.Soupape.${n}.${ad ? 'adm' : 'ech'}`], M, bx, [0, b * S, -S], [0, b * S, S], [xs, b * S * (.004 + h), S * (h - .004)]);
    }
    // gaz dans la chambre : bleu = admission et compression, orange = explosion, gris = échappement
    const bas = s + .034, haut = K.pont + .006, f = feux[n - 1], l = Math.max(.001, haut - bas), mil = (bas + haut) / 2;
    f.scale.set(1, l, 1);
    f.position.set(K.moteur[0] + x, K.moteur[1] + S * mil, -b * S * mil);
    const u = f.material;
    f.visible = marche;
    if (c < 180) { u.color.setRGB(1, .42 + .3 * Math.exp(-c / 25), .08); u.opacity = .95 * Math.exp(-c / 75); }
    else if (c < 360) { u.color.setRGB(.6, .6, .62); u.opacity = .16; }
    else { u.color.setRGB(.2, .5, 1); u.opacity = c < 540 ? .22 : .22 + .3 * (c - 540) / 180; }
    if (c < mieux) { mieux = c; allume = n; }
  }
  if (allume !== poser.dernier) {
    poser.dernier = allume;
    for (const li of $('ordre').children) li.classList.toggle('feu', +li.textContent === allume && marche);
  }
}

function gazDesChambres() {
  const g = new THREE.CylinderGeometry(K.alesage / 2 - .001, K.alesage / 2 - .001, 1, 40);
  for (let n = 1; n <= 8; n++) {
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.rotation.x = -banc(n) * Math.PI / 4;
    feux.push(m); chambres.add(m);
  }
  scene.add(chambres);
}

// ---------------------------------------------------------------- moteur : régime et son
let marche = false, pied = 0, charge = 0, tours = 0, coupure = 0, chute = 0, vitesse = 0;
const MAXI = 6500, RALENTI = 700, REGIMES = [700, 1500, 2600, 3900, 5200, 6400];
let audio = null, essai = null;
const cache = {};
const octets = (u) => (cache[u] ||= fetch(u).then((r) => { if (!r.ok) throw Error(u); return r.arrayBuffer(); }).catch((e) => { delete cache[u]; throw e; }));
const PISTES = ['son/demarrage.wav', ...REGIMES.map((r) => `son/v8-${r}.wav`), 'son/orvane-v8.mp3'];

async function sono() {
  if (!audio) {
    const c = new (window.AudioContext || window.webkitAudioContext)();
    const sortie = c.createDynamicsCompressor(), filtre = c.createBiquadFilter(), moteur = c.createGain();
    sortie.threshold.value = -10; sortie.ratio.value = 4;
    filtre.type = 'lowpass'; filtre.frequency.value = 6000; filtre.Q.value = .4;
    moteur.gain.value = 0;
    moteur.connect(filtre).connect(sortie).connect(c.destination);
    audio = { c, sortie, filtre, moteur, sons: {}, boucles: [] };
  }
  audio.c.resume();
  audio.pret ||= Promise.all(PISTES.map(async (u) => { audio.sons[u] = await audio.c.decodeAudioData((await octets(u)).slice(0)); })).catch((e) => { audio.pret = null; throw e; });
  await audio.pret;
  if (!audio.boucles.length) for (const r of REGIMES) {
    const s = audio.c.createBufferSource(), g = audio.c.createGain();
    s.buffer = audio.sons[`son/v8-${r}.wav`]; s.loop = true; g.gain.value = 0;
    s.connect(g).connect(audio.moteur); s.start();
    audio.boucles.push({ r, s, g });
  }
}

function jouer(u, vol = 1) {
  const s = audio.c.createBufferSource(), g = audio.c.createGain();
  s.buffer = audio.sons[u]; g.gain.value = vol;
  s.connect(g).connect(audio.sortie); s.start();
  return { s, g, t0: audio.c.currentTime };
}

function petarade() {                 // petits claquements quand on lâche les gaz à haut régime
  const c = audio.c, n = Math.floor(c.sampleRate * .07), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 9);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = 260 + Math.random() * 500; f.Q.value = .8; g.gain.value = .5 + Math.random() * .7;
  s.connect(f).connect(g).connect(audio.sortie); s.start();
}

function sonner(t) {
  if (!audio || !audio.boucles.length) return;
  const c = audio.c.currentTime, r = Math.max(300, tours), vif = marche && !essai && !(t < finDemarrage);
  audio.moteur.gain.setTargetAtTime(vif ? .50 + .50 * charge : 0, c, vif ? .04 : .09);
  audio.filtre.frequency.setTargetAtTime(1300 + 13000 * charge ** 1.4 + r * .35, c, .04);
  let i = 0;
  while (i < REGIMES.length - 2 && r > REGIMES[i + 1]) i++;
  const k = borne(Math.log(r / REGIMES[i]) / Math.log(REGIMES[i + 1] / REGIMES[i]), 0, 1);
  audio.boucles.forEach((b, j) => {
    b.s.playbackRate.setTargetAtTime(borne(r / b.r, .4, 2.2), c, .015);
    b.g.gain.setTargetAtTime(j === i ? Math.cos(k * Math.PI / 2) : j === i + 1 ? Math.sin(k * Math.PI / 2) : 0, c, .02);
  });
}

let finDemarrage = 0, trace = null;
const dire = (t) => { if ($('etat').textContent !== t) $('etat').textContent = t; };
function boutons() {
  $('contact').textContent = marche || essai ? 'Couper le moteur' : 'Démarrer le V8';
  $('course').textContent = essai ? 'Arrêter' : '0 à 200';
  $('course').setAttribute('aria-pressed', !!essai);
}

async function demarrer() {
  if (marche) return true;
  dire('Mise en route…');
  try { await sono(); } catch { dire('Le son n’a pas chargé. Vérifie la connexion et réessaie.'); return false; }
  marche = true;
  jouer('son/demarrage.wav', .9);
  finDemarrage = performance.now() + 1250;
  boutons();
  dire('Reste appuyé sur Accélérer.');
  return true;
}
function couper() {
  marche = false; charge = pied = 0;
  if (essai) { essai.son.g.gain.setTargetAtTime(0, audio.c.currentTime, .06); essai.son.s.stop(audio.c.currentTime + .5); essai = null; }
  for (const li of $('ordre').children) li.classList.remove('feu');
  boutons();
  dire(VUES[vue].aide);
  for (const f of feux) f.visible = false;
  aPeindre = 3;
}

async function lancer() {
  if (essai) return couper();
  if (marche) couper();
  dire('Préparation…');
  try { await sono(); trace ||= await fetch('son/trace.json').then((r) => r.json()); } catch { dire('L’essai n’a pas chargé. Vérifie la connexion et réessaie.'); return; }
  marche = true;
  essai = { son: jouer('son/orvane-v8.mp3', 1), cent: 0 };
  boutons();
}

function suivreEssai() {
  const t = audio.c.currentTime - essai.son.t0, i = Math.min(trace.length - 2, Math.floor(t * 20)), k = borne(t * 20 - i, 0, 1);
  if (t > trace[trace.length - 1][0]) return couper();
  const a = trace[i], b = trace[i + 1], m = (j) => a[j] + (b[j] - a[j]) * k;
  tours = m(1); charge = m(2); vitesse = m(3);
  dire(t < 13.8 ? 'Le V8 chauffe…' : vitesse < 1 && t < 15 ? 'Départ !' : t < 28.4 ? (vitesse >= 100 ? '0 à 100 km/h en 5,3 s (calculé)' : 'Pied au plancher…') : t < 34.6 ? '0 à 200 km/h : 14,8 s (calculé). Freinage.' : 'Retour au ralenti.');
}

function mecanique(dt, t) {
  if (essai) return suivreEssai();
  vitesse = 0;
  if (!marche) { tours = Math.max(0, tours - (900 + tours * 1.6) * dt); charge = 0; return; }
  if (t < finDemarrage) { const x = 1 - (finDemarrage - t) / 1250; tours = x < .5 ? 210 : 210 + (x - .5) * 2 * 1200; return; }
  if (tours > MAXI) coupure = t + 70;
  const avant = charge, vise = t < coupure ? 0 : pied;
  charge += (vise - charge) * Math.min(1, dt * 14);
  if (avant > .5 && charge <= .5 && !pied && tours > 3600) chute = t + 900;
  if (t < chute && audio && Math.random() < dt * 9) petarade();
  const x = tours / 1000, couple = charge * (4600 + 2600 * Math.exp(-(((x - 4) / 2.6) ** 2))), frein = tours > RALENTI ? 620 + tours * .42 : 0;
  tours += (couple - frein * (1 - charge * .4)) * dt * 1.25;
  if (tours < RALENTI) tours += (RALENTI - tours) * Math.min(1, dt * 9);
  if (!pied && tours < RALENTI + 40) tours += Math.sin(t / 130) * 5 * dt * 10;
}

// ---------------------------------------------------------------- cadran
const ANG = (r) => -126 + r / 7000 * 252;
{
  const p = (a, r) => { const q = (a - 90) * Math.PI / 180; return `${(100 + r * Math.cos(q)).toFixed(1)} ${(98 + r * Math.sin(q)).toFixed(1)}`; };
  let h = '<circle cx="100" cy="98" r="95" fill="#fff"/><circle cx="100" cy="98" r="95" fill="none" stroke="#7d070e" stroke-width="3"/>';
  h += `<path d="M${p(ANG(6500), 84)}A84 84 0 0 1 ${p(ANG(7000), 84)}" stroke="#d3111c" stroke-width="13" fill="none"/>`;
  for (let r = 0; r <= 7000; r += 250) h += `<path d="M${p(ANG(r), 91)}L${p(ANG(r), r % 1000 ? 84 : 77)}" stroke="#17070a" stroke-width="${r % 1000 ? 1.4 : 3.4}"/>`;
  for (let r = 0; r <= 7; r++) { const [x, y] = p(ANG(r * 1000), 63).split(' '); h += `<text x="${x}" y="${+y + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="#17070a">${r}</text>`; }
  h += '<text x="100" y="66" text-anchor="middle" font-family="Michroma" font-size="7.6" fill="#17070a">ORVANE 1er</text><text x="100" y="78" text-anchor="middle" font-size="9" fill="#17070a">× 1000 tr/min</text>';
  h += '<text id="chiffre" x="100" y="146" text-anchor="middle" font-size="27" font-weight="750" fill="#17070a">0</text><text id="unite" x="100" y="161" text-anchor="middle" font-size="12.5" fill="#17070a">tr/min</text>';
  h += '<g id="aiguille"><path d="M97.4 112L99 20h2l1.600 92z" fill="#d3111c"/></g><circle cx="100" cy="98" r="9" fill="#17070a"/>';
  $('cadran').innerHTML = h;
}
let affiche = '';
function cadran() {
  $('aiguille').setAttribute('transform', `rotate(${ANG(borne(tours, 0, 7050)).toFixed(1)} 100 98)`);
  const v = essai ? String(Math.round(vitesse)) : fr(Math.round(tours / 10) * 10), u = essai ? 'km/h' : 'tr/min';
  if (v + u !== affiche) { affiche = v + u; $('chiffre').textContent = v; $('unite').textContent = u; }
}

// ---------------------------------------------------------------- taille : traits de cote et étiquettes
const cotes = new THREE.Group(), etiquettes = [];
function dessinerCotes(f) {
  const L = f.longueur / 2, l = f.largeur / 2, h = f.hauteur, e = f.empattement / 2, z = l + .66, y = .012, cx = -.03;
  const traits = [
    ['Longueur', f.longueur, [cx - L, y, z], [cx + L, y, z], [0, 0, .09]],
    ['Empattement', f.empattement, [-e, y, l + .20], [e, y, l + .20], [0, 0, .06]],
    ['Largeur', f.largeur, [cx + L + .30, y, -l], [cx + L + .30, y, l], [.09, 0, 0]],
    ['Hauteur', f.hauteur, [cx - L - .2, 0, l], [cx - L - .2, h, l], [.09, 0, 0]],
  ];
  const mat = new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false });
  const barre = (a, b, ep) => {
    const v = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.BoxGeometry(ep, v.length(), ep), mat);
    m.position.copy(a).addScaledVector(v, .5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    cotes.add(m);
  };
  for (const [nom, val, a, b, d] of traits) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = new THREE.Vector3(...d);
    barre(A, B, .012);
    for (const q of [A, B]) barre(q.clone().sub(D), q.clone().add(D), .012);
    const s = document.createElement('div'), t = document.createElement('small');
    s.className = 'cote'; t.textContent = nom; s.append(t, fr(val, 2) + ' m'); s.hidden = true;
    $('scene').append(s);
    etiquettes.push({ s, p: A.clone().lerp(B, nom === 'Longueur' ? .66 : nom === 'Empattement' ? .2 : .5) });
  }
  cotes.visible = false;
  scene.add(cotes);
}
function placerEtiquettes() {
  const r = $('scene').getBoundingClientRect(), v = new THREE.Vector3();
  for (const { s, p } of etiquettes) {
    v.copy(p).project(camera);
    s.hidden = vue !== 'taille' || v.z > 1;
    if (s.hidden) continue;
    const l = s.offsetWidth, x = borne((v.x + 1) / 2 * r.width - l / 2, 4, r.width - l - 4), y = borne((1 - v.y) / 2 * r.height - 14, 4, r.height - 32);
    s.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`;
  }
}

function remplirFiche(f) {
  $('poids').textContent = fr(f.masse) + ' kg';
  $('poids-moteur').textContent = fr(f.masse_moteur);
  $('avant').textContent = `Avant ${fr(f.repartition_avant, 1)} %`; $('avant').style.width = f.repartition_avant + '%';
  $('arriere').textContent = `Arrière ${fr(100 - f.repartition_avant, 1)} %`; $('arriere').style.width = 100 - f.repartition_avant + '%';
  const lignes = [['Cylindrée', fr(f.cylindree_cm3) + ' cm³'], ['Alésage et course', `${fr(f.alesage_mm)} × ${fr(f.course_mm)} mm`], ['Puissance', '431 ch'], ['Couple', '575 Nm'], ['Architecture', 'V8 à 90°, 16 soupapes'], ['Pneus', f.pneus], ['Nom ORVANE écrit', `${f.inscriptions} fois, sur ${f.pieces_marquees} pièces`]];
  for (const [a, b] of lignes) { const d = document.createElement('div'), t = document.createElement('dt'), e = document.createElement('dd'); t.textContent = a; e.textContent = b; d.append(t, e); $('chiffres').append(d); }
  const max = Math.max(...f.detail.map((x) => x[1]));
  for (const [nom, kg] of [...f.detail].sort((a, b) => b[1] - a[1])) {
    const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('b'), i = document.createElement('i');
    s.textContent = nom; b.textContent = fr(kg, kg % 1 ? 1 : 0) + ' kg'; i.style.setProperty('--l', (kg / max * 100).toFixed(1) + '%');
    li.append(s, b, i); $('masses').append(li);
  }
}

// ---------------------------------------------------------------- commandes
function choisir(nom) {
  vue = nom;
  for (const n in VUES) $('vue-' + n).setAttribute('aria-pressed', n === nom);
  $('conduite').hidden = $('etat').hidden = nom === 'taille';
  $('fiche').hidden = nom !== 'taille';
  $('ordre').hidden = nom !== 'pistons';
  for (const n of ['capot', 'phares']) $(n).hidden = nom !== 'voiture';
  orbite.autoRotate = false;
  if (!marche) dire(VUES[nom].aide);
  if (nom === 'taille' && marche) couper();
  cotes.visible = nom === 'taille';
  if (P.Moteur) montrer();
  requestAnimationFrame(() => { cadrer(); placer(nom); });
}
for (const n in VUES) $('vue-' + n).addEventListener('click', () => choisir(n));

let capot = 0, capotVise = 0;
$('capot').addEventListener('click', () => {
  capotVise = capotVise ? 0 : 1;
  $('capot').setAttribute('aria-pressed', !!capotVise);
  if (doux) capot = capotVise;
  aPeindre = 3;
});
$('phares').addEventListener('click', () => allumer(!phares));
$('contact').addEventListener('click', () => (marche || essai ? couper() : demarrer()));
$('course').addEventListener('click', lancer);

const gaz = $('gaz');
async function appuyer(e) {
  if (e) { e.preventDefault(); if (e.pointerId !== undefined) try { gaz.setPointerCapture(e.pointerId); } catch { /* sans importance */ } }
  gaz.classList.add('appui');
  pied = 1;
  if (essai) couper(), (pied = 1);
  if (!marche && !(await demarrer())) pied = 0;
}
const lacher = () => { gaz.classList.remove('appui'); pied = 0; };
gaz.addEventListener('pointerdown', appuyer);
for (const e of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) gaz.addEventListener(e, lacher);
gaz.addEventListener('contextmenu', (e) => e.preventDefault());
gaz.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) appuyer(e); else if (e.key === ' ') e.preventDefault(); });
gaz.addEventListener('keyup', lacher);
document.addEventListener('visibilitychange', () => { if (document.hidden) { lacher(); if (marche || essai) couper(); audio?.c.suspend(); } else aPeindre = 3; });
orbite.addEventListener('start', () => { orbite.autoRotate = false; trajet = null; const v = VUES[vue]; orbite.minDistance = v.min; orbite.maxDistance = v.max; });
orbite.addEventListener('change', () => { aPeindre = Math.max(aPeindre, 2); });

// ---------------------------------------------------------------- photos 4K
let photo = 0;
fetch('photos/liste.json').then((r) => r.json()).then(galerie).catch(() => {});   // sans photo, le bouton reste caché
function galerie(PHOTOS) {
  if (!PHOTOS.length) return;
  $('photos').hidden = false;
  const rail = $('rail');
  for (const [f, nom] of PHOTOS) {
    const g = document.createElement('figure'), i = document.createElement('img');
    i.alt = 'Orvane 1er : ' + nom; i.dataset.src = `photos/orvane-1er-${f}.jpg`; i.width = 3840; i.height = 2160; i.style.height = 'auto';
    i.addEventListener('click', (e) => {
      const r = i.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, plein = g.classList.toggle('plein');
      if (plein) g.scrollTo(x * i.offsetWidth - g.clientWidth / 2, y * i.offsetHeight - g.clientHeight / 2);
    });
    g.append(i); rail.append(g);
  }
  const charge = () => { for (const k of [photo, photo + 1]) { const i = rail.children[k]?.firstChild; if (i && !i.src) i.src = i.dataset.src; } $('legende').textContent = `${PHOTOS[photo][1]}, ${photo + 1} sur ${PHOTOS.length}. Touche pour zoomer.`; };
  const aller = (k) => { photo = borne(k, 0, PHOTOS.length - 1); rail.scrollTo({ left: photo * rail.clientWidth, behavior: doux ? 'auto' : 'smooth' }); charge(); };
  rail.addEventListener('scroll', () => { const k = Math.round(rail.scrollLeft / rail.clientWidth); if (k !== photo && k < PHOTOS.length) { rail.children[photo].classList.remove('plein'); photo = k; charge(); } });
  $('photos').addEventListener('click', () => { if (marche) couper(); $('galerie').showModal(); rail.scrollLeft = photo * rail.clientWidth; charge(); });
  $('fermer').addEventListener('click', () => $('galerie').close());
  $('prec').addEventListener('click', () => aller(photo - 1));
  $('suiv').addEventListener('click', () => aller(photo + 1));
  $('galerie').addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') aller(photo + 1); if (e.key === 'ArrowLeft') aller(photo - 1); });
}

// ---------------------------------------------------------------- boucle d'images
const AXE = new THREE.Vector3(0, 0, -1), Q = new THREE.Quaternion();
let avantT = 0, roue = 0, lents = 0;
function image(t) {
  requestAnimationFrame(image);
  const dt = Math.min(.05, (t - avantT) / 1000 || .016), reel = t - avantT;
  avantT = t;
  if (!P.Moteur || $('galerie').open) return;
  const tourne = marche || tours > 1;
  if (tourne) { mecanique(dt, t); cadran(); }
  sonner(t);
  if (trajet) {
    trajet.t = Math.min(1, trajet.t + dt / 1.1);
    const k = trajet.t * trajet.t * (3 - 2 * trajet.t);
    orbite.target.lerpVectors(trajet.v0, trajet.v1, k);
    camera.position.lerpVectors(trajet.c0, trajet.c1, k);
    if (trajet.t === 1) { const v = VUES[trajet.nom]; orbite.minDistance = v.min; orbite.maxDistance = v.max; trajet = null; }
    aPeindre = 2;
  }
  orbite.update(dt);
  if (capot !== capotVise) {
    capot += Math.sign(capotVise - capot) * Math.min(Math.abs(capotVise - capot), dt * 1.1);
    const o = P['Capot.charniere'], e = capot * capot * (3 - 2 * capot);
    o.quaternion.copy(o.userData.q0).premultiply(Q.setFromAxisAngle(AXE, -e * 62 * Math.PI / 180));
    aPeindre = 2;
  }
  if (vitesse > .5) {
    roue += vitesse / 3.6 / .3266 * dt;
    for (const n of ['AV.G', 'AV.D', 'AR.G', 'AR.D']) { const o = P['Roue.' + n]; o.quaternion.copy(o.userData.q0).premultiply(Q.setFromAxisAngle(AXE, roue)); }
    aPeindre = 2;
  }
  if (tourne && (vue === 'pistons' || vue === 'moteur' || capot > 0)) { theta = (theta + tours / 60 * 2 * Math.PI / 16 * dt) % (4 * Math.PI); poser(theta); aPeindre = 2; }
  if (tourne && vue === 'moteur' && !doux) { const a = .0004 * (1 + charge); P['Moteur.Coque'].rotation.x = P.Moteur.rotation.x = Math.sin(t * .09) * a; aPeindre = 2; }
  if (aPeindre > 0) {
    aPeindre--;
    eblouir();
    rendu.render(scene, camera);
    placerEtiquettes();
    if (reel > 34 && reel < 400) { if (++lents > 24 && finesse > 1) { finesse = Math.max(1, finesse * .8); lents = 0; cadrer(); } } else lents = Math.max(0, lents - 1);
  }
}

// ---------------------------------------------------------------- chargement
async function telecharger(u, total) {
  const r = await fetch(u);
  if (!r.ok) throw Error(u);
  if (!r.body) return r.arrayBuffer();
  const l = r.body.getReader(), m = [];
  let n = 0;
  for (;;) {
    const { done, value } = await l.read();
    if (done) break;
    m.push(value); n += value.length;
    $('barre').value = Math.min(1, n / total);
    $('message').textContent = `Chargement de la voiture : ${fr(n / 1e6, 1)} Mo sur ${fr(total / 1e6, 1)}`;
  }
  return new Blob(m).arrayBuffer();
}

async function commencer() {
  cadran();
  for (const n of [1, 8, 4, 3, 6, 5, 7, 2]) { const li = document.createElement('li'); li.textContent = n; $('ordre').append(li); }
  if (!rendu) return;
  try {
    const f = await fetch('fiche.json').then((r) => r.json());
    K = await fetch('cinematique.json').then((r) => r.json());
    const [glb, ref, pano, sol] = await Promise.all([telecharger('orvane-1er.glb', K.octets), charger('decor/reflets.jpg'), charger('decor/panorama.jpg'), charger('decor/sol.jpg')]);
    $('message').textContent = 'Montage de la voiture…';
    scene.environment = reflets(ref);
    scene.add(hangar(texture(pano), texture(sol)));
    installer(await new GLTFLoader().parseAsync(glb, ''));
    gazDesChambres();
    dessinerCotes(f);
    remplirFiche(f);
    poser(.9);
    allumer(true);
    cadrer();
    placer('voiture', true);
    orbite.update();
    new ResizeObserver(() => { cadrer(); placerEtiquettes(); }).observe($('scene'));
    requestAnimationFrame(image);
    eblouir();
    rendu.render(scene, camera);
    $('attente').classList.add('fini');
    for (const u of PISTES) octets(u).catch(() => {});
  } catch (e) {
    console.error(e);
    $('message').textContent = 'La voiture n’a pas chargé. Vérifie la connexion, puis rouvre la page.';
    $('barre').hidden = true;
  }
}
Object.assign(window, { ORVANE: { P, poser, THREE, scene, camera, orbite, etat: () => ({ tours, charge, vitesse, marche, finesse, vue }) } });
commencer();
