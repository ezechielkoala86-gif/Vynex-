// Garage 3D de la Fauve V4 : modèle Blender (moto.glb), mouvement du moteur, son en direct.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const B = (x, y, z) => new THREE.Vector3(x, z, -y); // repère Blender -> three.js

const CACHES = new Set(['carrosserie', 'refroidissement', 'echappement', 'cadre', 'electrique']);
const SYSTEMES = {
  pilote: 'Pilote', moteur: 'Moteur', equipage_mobile: 'Équipage mobile', distribution: 'Distribution',
  admission: 'Admission', embrayage: 'Embrayage', transmission: 'Transmission', roue_avant: 'Roue avant',
  roue_arriere: 'Roue arrière', freins: 'Freinage', suspension: 'Suspension', direction: 'Direction',
  cadre: 'Châssis', commandes: 'Commandes', carrosserie: 'Carrosserie', eclairage: 'Éclairage',
  electrique: 'Électricité', refroidissement: 'Refroidissement', echappement: 'Échappement', combustion: 'Combustion',
};
const VUES = {
  trois_quarts: { az: 47, el: 12, d: 3.7, r: 1.04, c: [0.0, 0.55, 0] },
  profil: { az: 90, el: 4, d: 4.0, r: 1.12, c: [-0.01, 0.56, 0] },
  gauche: { az: -90, el: 6, d: 4.0, r: 1.12, c: [-0.01, 0.56, 0] },
  moteur: { az: 64, el: 13, d: 1.55, r: 0.40, c: [-0.01, 0.46, 0] },
  cockpit: { az: 164, el: 34, d: 1.35, r: 0.46, c: [0.40, 1.02, 0] },
  avant: { az: 14, el: 7, d: 2.7, r: 0.62, c: [0.35, 0.65, 0] },
  visage: { az: 30, el: 6, d: 1.25, r: 0.30, c: [0.09, 1.54, 0] },
};
// avec le pilote en selle, on vise plus haut et d'un peu plus loin
const VUES_HAUTES = new Set(['trois_quarts', 'profil', 'gauche', 'avant']);

// ------------------------------------------------------------------ scène
const toile = $('scene');
const rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' });
let finesse = Math.min(window.devicePixelRatio || 1, 1.75);
rendu.setPixelRatio(finesse);
rendu.toneMapping = THREE.ACESFilmicToneMapping;
rendu.toneMappingExposure = 1.3;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.03, 60);
const controles = new OrbitControls(camera, toile);
controles.enableDamping = true;
controles.minDistance = 0.35;
controles.maxDistance = 16;
controles.maxPolarAngle = Math.PI * 0.53;
controles.autoRotate = true;
controles.autoRotateSpeed = 0.55;

function degrade(stops, taille = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = taille;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(taille / 2, taille / 2, 0, taille / 2, taille / 2, taille / 2);
  for (const [p, coul] of stops) r.addColorStop(p, coul);
  g.fillStyle = r;
  g.fillRect(0, 0, taille, taille);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
scene.background = degrade([[0, '#1a1f2c'], [0.45, '#0e1118'], [1, '#06070a']]);

// studio : boîtes à lumière précalculées en carte d'environnement
function environnement() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x0c0e13);
  const boite = (coul, force, l, h, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(coul).multiplyScalar(force), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0.5, 0);
    s.add(m);
  };
  boite(0xfff4e8, 3.0, 5, 2.2, [0, 5, 0.5]);
  boite(0xffeedd, 1.9, 2.4, 2.4, [3.5, 2.6, 4.2]);
  boite(0xdfe8ff, 1.2, 3, 2.5, [-4.5, 1.8, 3.0]);
  boite(0x4d8dff, 3.6, 0.6, 3.2, [-4.0, 2.2, -3.2]);
  boite(0xff3a18, 3.2, 0.5, 2.8, [3.8, 1.8, -3.6]);
  boite(0xffffff, 1.2, 7, 0.35, [0, 0.9, 5.0]);
  boite(0xffffff, 0.9, 7, 0.35, [0, 1.2, -5.0]);
  boite(0x2a3244, 1.0, 12, 12, [0, -3.0, 0]);
  const p = new THREE.PMREMGenerator(rendu);
  const t = p.fromScene(s, 0.02).texture;
  p.dispose();
  return t;
}
scene.environment = environnement();

for (const [coul, force, pos] of [[0xfff1e2, 1.5, [2.5, 3.2, 3.0]], [0x5b9bff, 1.1, [-3.2, 1.8, -2.4]],
  [0xff4422, 0.8, [2.8, 1.2, -2.8]], [0xcfd9ff, 0.7, [-1.5, 1.0, 3.5]]]) {
  const l = new THREE.DirectionalLight(coul, force);
  l.position.set(...pos);
  scene.add(l);
}

// lumière d'appoint portée par la caméra : la moto reste lisible sous tous les angles
const appoint = new THREE.DirectionalLight(0xfff6ee, 0.9);
appoint.position.set(-0.6, 0.8, 1.0);
camera.add(appoint, appoint.target);
appoint.target.position.set(0, 0, -3);
scene.add(camera);

const sol = new THREE.Mesh(new THREE.CircleGeometry(5, 72),
  new THREE.MeshBasicMaterial({ color: 0x171b26, transparent: true, depthWrite: false,
    alphaMap: degrade([[0, '#fff'], [0.35, '#999'], [1, '#000']]) }));
sol.rotation.x = -Math.PI / 2;
sol.position.y = -0.002;
scene.add(sol);
const ombre = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false,
  alphaMap: degrade([[0, '#fff'], [0.45, '#999'], [1, '#000']], 128) });
for (const [x, sx, sz, o] of [[0.74, 0.42, 0.2, 0.9], [-0.72, 0.46, 0.28, 0.9], [0, 2.1, 0.62, 0.65]]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), ombre.clone());
  m.material.opacity = o;
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.001, 0);
  scene.add(m);
}

// flammes d'échappement
const texFlamme = degrade([[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,205,90,.95)'], [0.45, 'rgba(255,90,20,.55)'],
  [1, 'rgba(40,60,255,0)']], 128);
const flammes = [];
const sensSortie = B(-0.892, -0.072, 0.446);
for (const bout of [B(-0.744, -0.201, 0.466), B(-0.721, -0.201, 0.511)]) {
  for (let k = 0; k < 3; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texFlamme, blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true }));
    s.position.copy(bout).addScaledVector(sensSortie, 0.015 + 0.04 * k);
    s.userData.taille = 0.13 - 0.028 * k;
    s.visible = false;
    scene.add(s);
    flammes.push(s);
  }
}

// ----------------------------------------------------------------- modèle
const moto = new THREE.Group();
scene.add(moto);
const pieces = [];          // objets individuels : {o, repos, eclate, donnees}
const lots = [];            // vis et maillons regroupés (InstancedMesh)
const piecesCarter = [];
const materiaux = {};
let fiche = null;
let ecranCtx = null, ecranTex = null;

const fantome = new THREE.ShaderMaterial({
  uniforms: { dose: { value: 1 } },
  vertexShader: `varying vec3 n; varying vec3 v;
    void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = -p.xyz;
      gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float dose; varying vec3 n; varying vec3 v;
    void main() { float f = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.2);
      gl_FragColor = vec4(vec3(0.10, 0.45, 1.0) * (0.35 + 1.5 * f), (0.035 + 0.55 * f) * dose); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
const feu = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.2, 0.35), transparent: true, opacity: 0.92,
  blending: THREE.AdditiveBlending, depthWrite: false });

function reglerMateriau(m) {
  const n = m.name;
  if (n === 'verre') return new THREE.MeshStandardMaterial({ name: n, color: 0xaabbcc, roughness: 0.03,
    metalness: 0.2, transparent: true, opacity: 0.25 });
  if (n === 'verre_fume') return new THREE.MeshStandardMaterial({ name: n, color: 0x10141c, roughness: 0.04,
    metalness: 0.4, transparent: true, opacity: 0.62 });
  if (n === 'explosion') return feu;
  if (n === 'ecran') {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 300;
    ecranCtx = c.getContext('2d');
    ecranTex = new THREE.CanvasTexture(c);
    ecranTex.colorSpace = THREE.SRGBColorSpace;
    ecranTex.flipY = false;
    return new THREE.MeshBasicMaterial({ name: n, map: ecranTex, toneMapped: false });
  }
  if (m.anisotropy) m.anisotropy = 0; // sans tangentes dans le fichier, l'anisotropie vire au blanc
  if (n === 'led_blanche') m.emissiveIntensity = 4;
  if (n === 'led_rouge') m.emissiveIntensity = 3;
  if (n === 'led_ambre') m.emissiveIntensity = 1.2;
  if (n === 'peinture_rouge' || n === 'jante' || n === 'chrome') m.envMapIntensity = 1.3;
  if (n === 'carbone' && m.map) m.map.anisotropy = 4;
  return m;
}

async function charger() {
  const gltf = await new GLTFLoader().loadAsync('moto.glb', (e) => {
    if (e.total) $('jauge').style.width = `${Math.round(8 + 90 * e.loaded / e.total)}%`;
  });
  fiche = JSON.parse(gltf.scene.userData.fiche);
  const racine = gltf.scene;
  racine.updateMatrixWorld(true);

  racine.traverse((o) => {
    if (!o.isMesh) return;
    let m = materiaux[o.material.name];
    if (!m) m = materiaux[o.material.name] = reglerMateriau(o.material);
    o.material = m;
  });

  const noeuds = [];
  racine.traverse((o) => { if (o.userData.piece) noeuds.push(o); });
  const groupesLots = new Map();
  for (const o of noeuds) {
    const d = o.userData;
    const e = d.eclate || [0, 0, 0];
    const enLot = d.anim === 'maillon' || o.name.startsWith('vis_');
    if (enLot) {
      const maillages = o.isMesh ? [o] : o.children.filter((c) => c.isMesh);
      for (const m of maillages) {
        const cle = m.geometry.uuid + m.material.uuid;
        if (!groupesLots.has(cle)) groupesLots.set(cle, { geo: m.geometry, mat: m.material, liste: [], d });
        groupesLots.get(cle).liste.push({ position: o.position.clone(), quaternion: o.quaternion.clone(),
          eclate: B(...e), indice: d.indice });
      }
    } else {
      pieces.push({ o, d, repos: o.position.clone(), eclate: B(...e), cache: CACHES.has(d.systeme),
        tige: d.tige ? B(...d.tige) : null });
      moto.add(o);
      if (d.carter || o.name.startsWith('marquage')) {
        o.traverse((c) => { if (c.isMesh) piecesCarter.push({ m: c, origine: c.material }); });
      }
    }
  }
  for (const g of groupesLots.values()) {
    const im = new THREE.InstancedMesh(g.geo, g.mat, g.liste.length);
    im.userData = { piece: g.d.piece, systeme: g.d.systeme };
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    moto.add(im);
    lots.push({ im, liste: g.liste, chaine: g.d.anim === 'maillon', cache: g.d.anim !== 'maillon' });
  }
  $('pieces').textContent = String(noeuds.length);
}

// ------------------------------------------------------------------ pilote
const pilote = new THREE.Group();
moto.add(pilote);
const morphes = [], casques = [];
let piloteVoulu = true, casqueVoulu = true, couche = 0, vueActive = 'trois_quarts';

async function chargerPilote() {
  const gltf = await new GLTFLoader().loadAsync('pilote.glb');
  gltf.scene.traverse((o) => {
    if (o.isMesh && o.material.name === 'p_peau') o.material.envMapIntensity = 0.7;
    if (o.isMesh && o.morphTargetInfluences) morphes.push(o);
    if (o.userData.casque) casques.push(o);
  });
  pilote.add(gltf.scene);
}

// il se couche sur le réservoir quand la vitesse monte, et se relève au freinage
function animerPilote(dt) {
  const cible = THREE.MathUtils.clamp((moteur.vitesse - 50) / 90, 0, 1);
  couche += (cible - couche) * (1 - Math.exp(-dt * 2.4));
  for (const m of morphes) m.morphTargetInfluences[0] = couche;
  for (const c of casques) c.visible = casqueVoulu;
  // caché pour voir la mécanique, et au guidon (la caméra prend sa place)
  pilote.visible = piloteVoulu && vueActive !== 'cockpit' && ecart < 0.02 && rx < 0.02;
}

// ------------------------------------------------------------ cinématique
const direction = (deg) => [Math.sin(deg * Math.PI / 180), Math.cos(deg * Math.PI / 180)];
function bielleEtPiston(theta, c) {
  const bp = 45 - theta - c.calage;
  const [px, pz] = direction(bp);
  const mx = fiche.centre[0] + fiche.manivelle * px, mz = fiche.centre[1] + fiche.manivelle * pz;
  const d = (bp - c.banc) * Math.PI / 180;
  const s = fiche.manivelle * Math.cos(d) + Math.sqrt(fiche.bielle ** 2 - (fiche.manivelle * Math.sin(d)) ** 2);
  const [dx, dz] = direction(c.banc);
  const x = fiche.centre[0] + s * dx, z = fiche.centre[1] + s * dz;
  return { mx, mz, x, z, inclinaison: Math.atan2(x - mx, z - mz) };
}
function levee(theta, admission, allumage) {
  const centre = (allumage + (admission ? 470 : 255)) % 720;
  const d = ((theta - centre + 360) % 720 + 720) % 720 - 360;
  if (Math.abs(d) >= fiche.duree / 2) return 0;
  return fiche.levee * Math.cos(Math.PI * d / fiche.duree) ** 2;
}
const eclair = (theta, allumage) => {
  const d = ((theta - allumage) % 720 + 720) % 720;
  return d < 150 ? Math.exp(-d / 34) : 0;
};
function pointChaine(s) {
  const c = fiche.chaine, n = c.points.length;
  const u = ((s / c.longueur) % 1 + 1) % 1 * n;
  const i = Math.floor(u), f = u - i;
  const a = c.points[i % n], b = c.points[(i + 1) % n];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

const tmpM = new THREE.Matrix4(), tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
const axeZ = new THREE.Vector3(0, 0, 1), un = new THREE.Vector3(1, 1, 1);
let dernierLot = '';

function poser(theta, roue, ex, rx) {
  if (!fiche) return;
  const cyl = Object.fromEntries(fiche.cylindres.map((c) => [c.nom, c]));
  const sChaine = roue * fiche.rayon_couronne;
  const fuite = 1.6 * rx;
  for (const p of pieces) {
    const { o, d } = p;
    let k = ex + (p.cache ? fuite : 0);
    o.position.copy(p.repos);
    switch (d.anim) {
      case 'vilebrequin': o.rotation.z = theta * Math.PI / 180; break;
      case 'bielle':
      case 'piston': {
        const c = cyl[d.cylindre], e = bielleEtPiston(theta, c);
        if (d.anim === 'bielle') { o.position.set(e.mx, e.mz, -c.y); o.rotation.z = -e.inclinaison; }
        else o.position.set(e.x, e.z, -c.y);
        break;
      }
      case 'eclair': {
        const f = eclair(theta, cyl[d.cylindre].allumage);
        const v = moteur.etat === 'on' && rx > 0.5 && f > 0.02 ? 1.15 * Math.sqrt(f) : 0;
        o.scale.setScalar(v);
        o.visible = v > 0;
        break;
      }
      case 'came': o.rotation.z = -theta / 2 * Math.PI / 180; break;
      case 'soupape':
      case 'ressort': {
        const l = levee(theta, d.admission, cyl[d.cylindre].allumage);
        if (d.anim === 'soupape') o.position.addScaledVector(p.tige, -l);
        else o.scale.y = 1 - l / d.longueur;
        break;
      }
      case 'embrayage': o.rotation.z = -theta * 0.55 * Math.PI / 180; break;
      case 'roue_arriere': o.rotation.z = -roue; break;
      case 'roue_avant': o.rotation.z = -roue * 0.318 / 0.300; break;
      case 'pignon': o.rotation.z = -sChaine / fiche.rayon_pignon_sortie; break;
      default: break;
    }
    o.position.addScaledVector(p.eclate, k);
    if (p.cache) o.visible = rx < 0.96;
  }
  const cle = `${ex.toFixed(4)}|${rx.toFixed(4)}|${sChaine.toFixed(4)}`;
  if (cle === dernierLot) return;
  dernierLot = cle;
  for (const lot of lots) {
    lot.liste.forEach((q, i) => {
      if (lot.chaine) {
        const a = pointChaine(q.indice * fiche.chaine.pas + sChaine);
        const b = pointChaine((q.indice + 1) * fiche.chaine.pas + sChaine);
        tmpP.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -fiche.chaine.y);
        tmpQ.setFromAxisAngle(axeZ, Math.atan2(b[1] - a[1], b[0] - a[0]));
      } else {
        tmpP.copy(q.position);
        tmpQ.copy(q.quaternion);
      }
      tmpP.addScaledVector(q.eclate, ex);
      lot.im.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, un));
    });
    lot.im.instanceMatrix.needsUpdate = true;
    if (lot.cache) lot.im.visible = rx < 0.3;
    lot.im.boundingSphere = null;
  }
}

// ------------------------------------------------------------- son et moteur
const son = { ctx: null, noeud: null, pret: false };
function ouvrirSon() {
  if (son.ctx) { son.ctx.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    son.ctx = new AC();
    son.ctx.resume().catch(() => {});
    if (!son.ctx.audioWorklet) { sonDeSecours(); return; }
    son.ctx.audioWorklet.addModule('son-worklet.js').then(() => {
      son.noeud = new AudioWorkletNode(son.ctx, 'moteur-v4', { numberOfInputs: 0, outputChannelCount: [2] });
      son.noeud.connect(son.ctx.destination);
      son.mode = 'worklet';
      son.pret = true;
    }).catch(sonDeSecours);
  } catch {
    signaler('Son indisponible', 'Ce navigateur ne gère pas le Web Audio.');
  }
}
// si le module audio est refusé, le même synthétiseur tourne dans la page
function sonDeSecours() {
  const refus = () => signaler('Son indisponible', 'Ce navigateur a refusé le moteur sonore.');
  const s = document.createElement('script');
  s.src = 'son-worklet.js';
  s.onerror = refus;
  s.onload = () => {
    try {
      window.sampleRate = son.ctx.sampleRate;
      const synthe = new window.MoteurV4();
      const n = son.ctx.createScriptProcessor(2048, 1, 2);
      n.onaudioprocess = (e) => synthe.process([], [[e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1)]]);
      n.connect(son.ctx.destination);
      son.noeud = { port: { postMessage: (m) => synthe.port.onmessage({ data: m }) }, sortie: n };
      son.mode = 'secours';
      son.pret = true;
    } catch { refus(); }
  };
  document.head.append(s);
}
const envoyer = (m) => { if (son.pret) son.noeud.port.postMessage(m); };

const RAPPORTS = [0, 92, 68, 55, 47, 42, 38]; // tr/min par km/h
const moteur = { etat: 'off', depuis: 0, regime: 0, gaz: 0, rapport: 0, vitesse: 0, angle: 0, roue: 0, prochainPop: 0, coupure: 0 };
const appuis = new Set();

function demarrer() {
  ouvrirSon();
  if (moteur.etat === 'off') { moteur.etat = 'start'; moteur.depuis = 0; }
  else { moteur.etat = 'off'; }
  libelleContact();
}
function libelleContact() {
  $('contact').textContent = moteur.etat === 'off' ? 'Démarrer' : 'Couper';
  $('contact').setAttribute('aria-pressed', String(moteur.etat !== 'off'));
}
function rapport(pas) {
  const n = Math.max(0, Math.min(6, moteur.rapport + pas));
  if (n === moteur.rapport) return;
  moteur.rapport = n;
  if (moteur.etat === 'on') envoyer({ rapport: 1 });
}

function simuler(dt, maintenant) {
  const m = moteur;
  const u = appuis.size ? 1 : 0;
  m.gaz += (u - m.gaz) * Math.min(1, dt * 14);
  const vers = (cible, raideur) => { m.regime += (cible - m.regime) * (1 - Math.exp(-dt * raideur)); };
  if (m.etat === 'start') {
    m.depuis += dt;
    vers(310, 14);
    if (m.depuis > 0.95) { m.etat = 'on'; m.regime = 3400; }
  } else if (m.etat === 'off') {
    m.regime *= Math.exp(-dt * 4.5);
    m.vitesse = Math.max(0, m.vitesse - 60 * dt);
  } else if (m.rapport === 0) {
    if (m.gaz > 0.08) vers(1300 + m.gaz * 13800, 2.6);
    else vers(1300 + 45 * Math.sin(maintenant * 7.3) + 30 * Math.sin(maintenant * 13.1), 1.9);
    m.vitesse = Math.max(0, m.vitesse - 25 * dt);
  } else {
    const k = RAPPORTS[m.rapport];
    const couple = 0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, m.regime / 15000));
    const trainee = 0.00042 * m.vitesse * m.vitesse;
    const a = m.gaz > 0.08 ? m.gaz * couple * (k / 92) * 52 - trainee : -(7 * k / 92 + trainee);
    m.vitesse = Math.max(0, m.vitesse + (m.regime > 14000 && a > 0 ? 0 : a) * dt);
    const lie = m.vitesse * k;
    vers(Math.max(lie, 1300 + (lie < 3500 ? m.gaz * 3600 : 0)), 16);
  }
  if (m.etat === 'on' && m.regime > 14050) { m.regime = 13500; m.coupure = 0.05; }
  m.coupure = Math.max(0, m.coupure - dt);

  if (m.etat === 'on' && m.gaz < 0.1 && m.regime > 4200 && maintenant > m.prochainPop) {
    m.prochainPop = maintenant + 0.05 + Math.random() * 0.13;
    if (Math.random() < 0.6) {
      envoyer({ pop: (0.3 + Math.random() * 0.6) * Math.min(1, m.regime / 9000) });
      eclaterFlamme(0.07, 0.6 + Math.random() * 0.7);
    }
  }
  if (m.coupure > 0 && Math.random() < 0.5) eclaterFlamme(0.05, 1.1);

  // à l'écran le moteur tourne au ralenti (1/30) pour qu'on voie les pièces
  m.angle += m.regime * 6 * dt / ($('ralenti').getAttribute('aria-pressed') === 'true' ? 30 : 1);
  const omega = m.vitesse > 0.5 ? 14 * (1 - Math.exp(-m.vitesse / 55)) : 0;
  m.roue += omega * dt;
  envoyer({ rpm: m.regime, gaz: m.coupure > 0 ? 0 : m.gaz, allume: m.etat === 'on', demarreur: m.etat === 'start' });
}

let finFlamme = 0;
function eclaterFlamme(duree, taille) {
  finFlamme = performance.now() / 1000 + duree;
  for (const f of flammes) {
    const t = f.userData.taille * taille * (0.7 + Math.random() * 0.6);
    f.scale.set(t, t, 1);
    f.material.rotation = Math.random() * 6.3;
  }
}

// ------------------------------------------------------------- compteurs
const compteur = $('compteur').getContext('2d');
let dernierCadran = '';
function cadran() {
  const m = moteur;
  const cle = `${Math.round(m.regime / 50)}|${m.rapport}|${Math.round(m.vitesse)}|${m.etat}`;
  if (cle === dernierCadran) return;
  dernierCadran = cle;
  const dessiner = (g, w, h, ecran) => {
    g.clearRect(0, 0, w, h);
    if (ecran) { g.fillStyle = '#05070b'; g.fillRect(0, 0, w, h); }
    const cx = w / 2, cy = h * (ecran ? 0.64 : 0.60), r = ecran ? h * 0.56 : h * 0.52;
    const a0 = Math.PI * 0.82, a1 = Math.PI * 2.18;
    g.lineWidth = r * 0.14;
    const arc = (de, a, coul) => { g.strokeStyle = coul; g.beginPath(); g.arc(cx, cy, r, de, a); g.stroke(); };
    arc(a0, a1, 'rgba(150,170,200,.16)');
    arc(a0 + (a1 - a0) * 13 / 15, a1, 'rgba(229,39,28,.55)');
    const f = Math.min(1, m.regime / 15000);
    if (f > 0.004) arc(a0, a0 + (a1 - a0) * f, m.regime > 13000 ? '#ff2d20' : m.regime > 10000 ? '#ffaa22' : '#3b9dff');
    g.fillStyle = '#93a0b6';
    g.font = `600 ${Math.round(r * 0.15)}px "Barlow Condensed", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let k = 0; k <= 15; k += 3) {
      const a = a0 + (a1 - a0) * k / 15;
      g.fillText(String(k), cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
    }
    g.fillStyle = m.rapport === 0 ? '#3cff8c' : '#ffffff';
    g.font = `italic 800 ${Math.round(r * 0.56)}px "Barlow Condensed", sans-serif`;
    g.fillText(m.rapport === 0 ? 'N' : String(m.rapport), cx, cy - r * 0.04);
    g.fillStyle = '#eef2f8';
    g.font = `600 ${Math.round(r * 0.20)}px "Barlow Condensed", sans-serif`;
    g.fillText(`${Math.round(m.vitesse)} km/h`, cx, cy + r * 0.40);
    g.fillStyle = '#93a0b6';
    g.font = `500 ${Math.round(r * 0.15)}px "Barlow Condensed", sans-serif`;
    g.fillText(`${(Math.round(m.regime / 50) * 50).toLocaleString('fr-FR')} tr/min`, cx, cy + r * 0.64);
  };
  dessiner(compteur, 296, 224, false);
  if (ecranCtx) { dessiner(ecranCtx, 512, 300, true); ecranTex.needsUpdate = true; }
}

// --------------------------------------------------------------- caméra
let vol = null;
function positionVue(v) {
  const aspect = camera.aspect;
  const demiH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect;
  const haut = piloteVoulu && ecartVoulu === 0 && VUES_HAUTES.has(Object.keys(VUES).find((k) => VUES[k] === v));
  let d = Math.max(v.d, v.r * 0.98 / demiH) * (v === VUES.trois_quarts && ecartVoulu > 0 ? 1.9 : 1);
  if (haut) {
    // toute la hauteur moto + pilote doit tenir entre le titre et le tableau de bord
    const h = window.innerHeight;
    const libre = (h - 110 - (h <= 560 ? 0 : $('bord').offsetHeight)) / h;
    d = Math.max(d, 1.92 / (Math.max(libre, 0.34) * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
  }
  const az = THREE.MathUtils.degToRad(v.az), el = THREE.MathUtils.degToRad(v.el);
  const c = new THREE.Vector3(...v.c);
  if (haut) c.y = 0.84;
  return { c, p: c.clone().add(new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(d)) };
}
function aller(nom, immediat = false) {
  vueActive = nom;
  const { c, p } = positionVue(VUES[nom]);
  if (immediat) { camera.position.copy(p); controles.target.copy(c); controles.update(); return; }
  const rel = (pos, cible) => new THREE.Spherical().setFromVector3(pos.clone().sub(cible));
  const de = rel(camera.position, controles.target), vers = rel(p, c);
  while (vers.theta - de.theta > Math.PI) vers.theta -= 2 * Math.PI;
  while (vers.theta - de.theta < -Math.PI) vers.theta += 2 * Math.PI;
  vol = { t: 0, de, vers, c0: controles.target.clone(), c1: c };
}
function voler(dt) {
  if (!vol) return;
  vol.t = Math.min(1, vol.t + dt / 0.9);
  const k = vol.t * vol.t * (3 - 2 * vol.t);
  const s = new THREE.Spherical(THREE.MathUtils.lerp(vol.de.radius, vol.vers.radius, k),
    THREE.MathUtils.lerp(vol.de.phi, vol.vers.phi, k), THREE.MathUtils.lerp(vol.de.theta, vol.vers.theta, k));
  controles.target.lerpVectors(vol.c0, vol.c1, k);
  camera.position.setFromSpherical(s).add(controles.target);
  if (vol.t >= 1) vol = null;
}

function dimensionner() {
  const w = window.innerWidth, h = window.innerHeight;
  rendu.setSize(w, h, false);
  camera.aspect = w / h;
  const bord = $('bord').getBoundingClientRect();
  if (h <= 560) camera.setViewOffset(w, h, bord.width / 2, -20, w, h);
  else camera.setViewOffset(w, h, 0, (bord.height - 90) / 2, w, h);
  camera.updateProjectionMatrix();
}

// ------------------------------------------------------------- interactions
let ecartVoulu = 0, ecart = 0, rxVoulu = 0, rx = 0;
let choisi = null;
const rayon = new THREE.Raycaster();

function signaler(nom, detail) {
  $('fiche-nom').textContent = nom;
  $('fiche-systeme').textContent = detail;
  $('fiche').hidden = false;
}
function deselectionner() {
  if (choisi) for (const [m, orig] of choisi) m.material = orig;
  choisi = null;
  $('fiche').hidden = true;
}
function choisir(x, y) {
  rayon.setFromCamera(new THREE.Vector2(x / window.innerWidth * 2 - 1, 1 - y / window.innerHeight * 2), camera);
  const visibles = [];
  moto.traverseVisible((o) => { if (o.isMesh) visibles.push(o); });
  const touches = rayon.intersectObjects(visibles, false);
  const touche = touches.find((t) => t.object.material !== fantome && t.object.material !== feu) || touches[0];
  deselectionner();
  if (!touche) return;
  let o = touche.object;
  while (o && !o.userData.piece) o = o.parent;
  if (!o) return;
  choisi = [];
  o.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || !m.material.emissive) return;
    choisi.push([m, m.material]);
    m.material = m.material.clone();
    m.material.emissive.set(0x1c6dff);
    m.material.emissiveIntensity = 0.55;
  });
  signaler(o.userData.piece, SYSTEMES[o.userData.systeme] || o.userData.systeme);
}

function basculerRayons(force) {
  deselectionner();
  rxVoulu = force ?? (rxVoulu ? 0 : 1);
  $('rayons').setAttribute('aria-pressed', String(rxVoulu > 0));
  if (rxVoulu) { controles.autoRotate = false; majRotation(); aller('moteur'); }
}
function basculerEclate() {
  deselectionner();
  ecartVoulu = ecartVoulu > 0 ? 0 : Number($('ecart').value) / 100 || 1;
  $('eclate').setAttribute('aria-pressed', String(ecartVoulu > 0));
  $('curseur').hidden = ecartVoulu === 0;
  dimensionner();
  aller('trois_quarts');
}
function majRotation() { $('tourner').setAttribute('aria-pressed', String(controles.autoRotate)); }

$('contact').addEventListener('click', demarrer);
$('plus').addEventListener('click', () => rapport(1));
$('moins').addEventListener('click', () => rapport(-1));
$('rayons').addEventListener('click', () => basculerRayons());
$('eclate').addEventListener('click', basculerEclate);
$('ralenti').addEventListener('click', (e) => e.currentTarget.setAttribute('aria-pressed',
  String(e.currentTarget.getAttribute('aria-pressed') !== 'true')));
$('tourner').addEventListener('click', () => { controles.autoRotate = !controles.autoRotate; majRotation(); });
$('ecart').addEventListener('input', (e) => { ecartVoulu = Math.max(0.001, Number(e.target.value) / 100); });
$('fiche-fermer').addEventListener('click', deselectionner);
$('pilote').addEventListener('click', (e) => {
  deselectionner();
  piloteVoulu = !piloteVoulu;
  e.currentTarget.setAttribute('aria-pressed', String(piloteVoulu));
  aller(vueActive === 'visage' && !piloteVoulu ? 'trois_quarts' : vueActive);
});
$('casque').addEventListener('click', (e) => {
  casqueVoulu = !casqueVoulu;
  e.currentTarget.setAttribute('aria-pressed', String(casqueVoulu));
});
document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.vue === 'visage') {            // voir le pilote : on le remet en selle, moto entière
    piloteVoulu = true;
    $('pilote').setAttribute('aria-pressed', 'true');
    if (rxVoulu) basculerRayons(0);
    if (ecartVoulu > 0) basculerEclate();
  }
  controles.autoRotate = false; majRotation(); aller(b.dataset.vue);
}));

const gaz = $('gaz');
function accelerer(cle, oui) {
  if (oui) {
    ouvrirSon();
    if (moteur.etat === 'off') { moteur.etat = 'start'; moteur.depuis = 0; libelleContact(); }
    appuis.add(cle);
  } else appuis.delete(cle);
  gaz.classList.toggle('actif', appuis.size > 0);
}
gaz.addEventListener('pointerdown', (e) => { e.preventDefault(); gaz.setPointerCapture(e.pointerId); accelerer('doigt', true); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) gaz.addEventListener(t, () => accelerer('doigt', false));
gaz.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); accelerer('clavier', true); }
  else if (e.repeat) return;
  else if (e.code === 'ArrowUp') rapport(1);
  else if (e.code === 'ArrowDown') rapport(-1);
  else if (e.code === 'KeyE') demarrer();
  else if (e.code === 'KeyX') basculerRayons();
  else if (e.code === 'Escape') { deselectionner(); fermerFilm(); }
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') accelerer('clavier', false); });
window.addEventListener('blur', () => { appuis.clear(); gaz.classList.remove('actif'); });

let depart = null;
toile.addEventListener('pointerdown', (e) => {
  depart = [e.clientX, e.clientY];
  vol = null;
  if (controles.autoRotate) { controles.autoRotate = false; majRotation(); }
});
toile.addEventListener('pointerup', (e) => {
  if (depart && Math.hypot(e.clientX - depart[0], e.clientY - depart[1]) < 7) choisir(e.clientX, e.clientY);
  depart = null;
});

// film
function fermerFilm() { $('video').pause(); $('film').hidden = true; }
$('film-ouvrir').addEventListener('click', () => {
  if (!$('video').src) $('video').src = 'film.mp4';
  $('film').hidden = false;
  if (moteur.etat !== 'off') demarrer();
  $('video').play().catch(() => {});
});
$('film-fermer').addEventListener('click', fermerFilm);
$('video').addEventListener('error', () => { fermerFilm(); signaler('Film indisponible', 'La vidéo n’a pas pu être lue ici.'); });

// ------------------------------------------------------------------ boucle
let avant = performance.now(), lent = 0;
function boucle(t) {
  const brut = (t - avant) / 1000;
  const dt = Math.min(0.05, brut);
  avant = t;
  simuler(dt, t / 1000);
  ecart += (ecartVoulu - ecart) * (1 - Math.exp(-dt * 4.5));
  rx += Math.sign(rxVoulu - rx) * Math.min(Math.abs(rxVoulu - rx), dt / 0.8);
  const rxDoux = rx * rx * (3 - 2 * rx);
  poser(moteur.angle, moteur.roue, ecart < 0.002 ? 0 : ecart, rxDoux);
  animerPilote(dt);

  const enVerre = rxDoux > 0.35;
  fantome.uniforms.dose.value = rxDoux;
  for (const p of piecesCarter) p.m.material = enVerre ? fantome : (choisi?.some(([m]) => m === p.m) ? p.m.material : p.origine);

  const tremble = moteur.etat === 'on' && ecart < 0.01 ? 0.00025 + 0.0011 * moteur.regime / 14000 : 0;
  moto.position.set(0, (Math.random() - 0.5) * tremble, (Math.random() - 0.5) * tremble);

  const led = materiaux.led_blanche;
  if (led) led.emissiveIntensity = moteur.etat === 'off' ? 0.8 : moteur.etat === 'start' ? (Math.random() < 0.5 ? 0.6 : 2) : 4.5;
  const flamme = t / 1000 < finFlamme;
  for (const f of flammes) f.visible = flamme && ecart < 0.05 && rx < 0.5;

  cadran();
  voler(dt);
  controles.update(dt);
  rendu.render(scene, camera);

  // appareil modeste : on baisse la finesse une fois si les images traînent
  lent = brut > 0.045 ? lent + 1 : Math.max(0, lent - 1);
  if (lent > 90 && finesse > 1) { finesse = 1; rendu.setPixelRatio(1); dimensionner(); }
}

window.addEventListener('resize', dimensionner);
dimensionner();
aller('trois_quarts', true);
window.garage = { moteur, son, aller, basculerRayons, basculerEclate, choisir, camera, controles };

Promise.all([charger(), chargerPilote().catch((e) => console.warn('pilote absent', e))]).then(() => {
  aller('trois_quarts', true);
  $('attente').hidden = true;
  window.garage.pret = true;
  rendu.setAnimationLoop(boucle);
}).catch((e) => {
  $('attente-texte').textContent = 'La moto n’a pas pu être chargée. Rechargez la page.';
  console.error(e);
});
