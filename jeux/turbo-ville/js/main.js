// Le chef d'orchestre : écran, commandes, caméra, mini-carte et menu.
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const T = window.THREE;
  if (!T) {
    $('erreur').hidden = false;
    $('menu').hidden = true;
    return;
  }
  const { clamp, sauvegarde, sauver, son, MODELES, COULEURS, routes, VOIE } = TV;

  let rendu;
  try {
    rendu = new T.WebGLRenderer({ canvas: $('vue'), antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('erreur').textContent = "Ce navigateur n'arrive pas à afficher la 3D. Essaie avec une version récente de Chrome ou de Safari.";
    $('erreur').hidden = false;
    $('menu').hidden = true;
    return;
  }
  const tactile = window.matchMedia('(pointer: coarse)').matches;
  rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, tactile ? 1.5 : 2));
  rendu.shadowMap.enabled = !tactile;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(62, 1, 0.5, 1200);
  const ville = TV.creerVille(scene);
  const trafic = TV.creerTrafic(scene, 24);

  const spec = () => MODELES.find((m) => m.id === sauvegarde.voiture) || MODELES[0];
  const voiture = new TV.Voiture(spec());
  const depart = () => voiture.placer(-VOIE, -29, 0);
  depart();

  let modele = null;
  function habiller(id, couleur) {
    if (modele) scene.remove(modele.groupe);
    modele = TV.creerModele(id, couleur);
    scene.add(modele.groupe);
  }
  habiller(spec().id, sauvegarde.couleur);

  // Flèche au-dessus de la voiture, pointée vers l'objectif.
  // Elle penche toujours vers la caméra : à plat, on ne la verrait que par la tranche.
  const fleche = new T.Group();
  const formeFleche = new TV.Lot();
  const trait = '#10151f';
  formeFleche.tri([0, 0, 1.75], [-1.2, 0, -0.14], [1.2, 0, -0.14], trait).quad([-0.52, 0, 0], [-0.52, 0, -1.28], [0.52, 0, -1.28], [0.52, 0, 0], trait);
  formeFleche.tri([0, 0, 1.45], [-0.84, 0, 0.02], [0.84, 0, 0.02], '#ffc933').quad([-0.34, 0, 0.04], [-0.34, 0, -1.1], [0.34, 0, -1.1], [0.34, 0, 0.04], '#ffc933');
  const aiguille = formeFleche.objet(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, depthTest: false, transparent: true, fog: false }));
  aiguille.renderOrder = 5;
  const inclinaison = new T.Group();
  inclinaison.rotation.x = -0.8;
  inclinaison.add(aiguille);
  fleche.add(inclinaison);
  fleche.visible = false;
  scene.add(fleche);

  let minuteurAnnonce = 0;
  function annoncer(texte) {
    const a = $('annonce');
    a.textContent = texte;
    a.classList.add('visible');
    clearTimeout(minuteurAnnonce);
    minuteurAnnonce = setTimeout(() => a.classList.remove('visible'), 1700);
  }

  function gagner(n) {
    sauvegarde.argent += n;
    sauver();
  }

  const jeu = TV.creerJeu(scene, ville, { annoncer, gagner, son, voiture: () => voiture });

  // ---------- Commandes ----------
  const cmd = { gaz: false, frein: false, gauche: false, droite: false, main: false, klaxon: false };
  const TOUCHES = {
    ArrowUp: 'gaz', KeyW: 'gaz', ArrowDown: 'frein', KeyS: 'frein',
    ArrowLeft: 'gauche', KeyA: 'gauche', ArrowRight: 'droite', KeyD: 'droite',
    Space: 'main', KeyH: 'klaxon',
  };
  const clavier = new Set();
  const doigts = new Map(); // un doigt → la commande qu'il touche

  function lireCommandes() {
    for (const k in cmd) cmd[k] = false;
    for (const code of clavier) cmd[TOUCHES[code]] = true;
    for (const nom of doigts.values()) if (nom) cmd[nom] = true;
    document.querySelectorAll('[data-cmd]').forEach((b) => b.classList.toggle('appuie', cmd[b.dataset.cmd]));
  }

  addEventListener('keydown', (e) => {
    if (!enJeu) return;
    if (TOUCHES[e.code]) {
      e.preventDefault();
      clavier.add(e.code);
      lireCommandes();
    } else if (!e.repeat) {
      if (e.code === 'KeyC') changerCamera();
      else if (e.code === 'KeyN') changerNuit();
      else if (e.code === 'KeyR') replacer();
      else if (e.code === 'Escape' || e.code === 'KeyP') ouvrirMenu();
    }
  });
  addEventListener('keyup', (e) => {
    if (clavier.delete(e.code)) lireCommandes();
  });

  // Sur écran tactile, on suit chaque doigt pour pouvoir glisser d'un bouton à l'autre.
  const boutonSous = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const b = el && el.closest('[data-cmd]');
    return b ? b.dataset.cmd : null;
  };
  $('tactile').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    son.demarrer();
    if (e.target.hasPointerCapture && e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
    doigts.set(e.pointerId, boutonSous(e));
    lireCommandes();
  });
  addEventListener('pointermove', (e) => {
    if (!doigts.has(e.pointerId)) return;
    doigts.set(e.pointerId, boutonSous(e));
    lireCommandes();
  });
  for (const fin of ['pointerup', 'pointercancel']) {
    addEventListener(fin, (e) => {
      if (doigts.delete(e.pointerId)) lireCommandes();
    });
  }
  const toutLacher = () => {
    clavier.clear();
    doigts.clear();
    lireCommandes();
  };
  addEventListener('blur', toutLacher);
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- Caméra ----------
  const VUES = ['suivi', 'haut', 'volant'];
  let vue = 0;
  let capCamera = voiture.h;
  const oeil = new T.Vector3();
  const regard = new T.Vector3();
  const voulu = new T.Vector3();
  let secousse = 0;

  // Rapproche la caméra quand un immeuble se trouve entre elle et la voiture.
  function degage(x0, z0, x1, z1) {
    let t = 1;
    for (const b of ville.colliders) {
      if (b.h < 4 || b.x1 - b.x0 < 2) continue;
      let entree = 0, sortie = 1;
      for (const [o, d, mini, maxi] of [[x0, x1 - x0, b.x0 - 0.6, b.x1 + 0.6], [z0, z1 - z0, b.z0 - 0.6, b.z1 + 0.6]]) {
        if (Math.abs(d) < 1e-6) {
          if (o < mini || o > maxi) entree = 2;
          continue;
        }
        const a = (mini - o) / d, c = (maxi - o) / d;
        entree = Math.max(entree, Math.min(a, c));
        sortie = Math.min(sortie, Math.max(a, c));
      }
      if (entree <= sortie && entree > 0) t = Math.min(t, entree);
    }
    return clamp(t, 0.3, 1);
  }

  function placerCamera(dt, coller) {
    const v = voiture.vitesse;
    let ecart = voiture.h - capCamera;
    ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
    capCamera += ecart * (coller ? 1 : 1 - Math.exp(-4.5 * dt));
    const fx = Math.sin(capCamera), fz = Math.cos(capCamera);
    const nom = VUES[vue];
    if (nom === 'volant') {
      const nx = Math.sin(voiture.h), nz = Math.cos(voiture.h);
      oeil.set(voiture.x + nx * 0.4, voiture.y + 2.35, voiture.z + nz * 0.4);
      regard.set(voiture.x + nx * 12, voiture.y + 1.3, voiture.z + nz * 12);
    } else {
      const recul = nom === 'haut' ? 16 : 9.5 + v * 0.05;
      const haut = nom === 'haut' ? 42 : 4.6;
      const t = nom === 'haut' ? 1 : degage(voiture.x, voiture.z, voiture.x - fx * recul, voiture.z - fz * recul);
      voulu.set(voiture.x - fx * recul * t, voiture.y + haut + (1 - t) * 4, voiture.z - fz * recul * t);
      if (coller) oeil.copy(voulu);
      else oeil.lerp(voulu, 1 - Math.exp(-12 * dt));
      regard.set(voiture.x + fx * 4, voiture.y + 1.4, voiture.z + fz * 4);
    }
    camera.position.copy(oeil);
    if (secousse > 0.01) {
      camera.position.x += (Math.random() - 0.5) * secousse;
      camera.position.y += (Math.random() - 0.5) * secousse;
      secousse *= Math.exp(-7 * dt);
    }
    camera.lookAt(regard);
    const champ = 62 + Math.min(v, 50) * 0.28;
    if (Math.abs(camera.fov - champ) > 0.1) {
      camera.fov += (champ - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
    }
  }

  function changerCamera() {
    vue = (vue + 1) % VUES.length;
    placerCamera(0, true);
  }
  function changerNuit() {
    sauvegarde.nuit = !sauvegarde.nuit;
    sauver();
    majBoutons();
  }
  function changerSon() {
    sauvegarde.muet = !sauvegarde.muet;
    sauver();
    son.muet(sauvegarde.muet);
    majBoutons();
  }
  function majBoutons() {
    for (const id of ['nuit', 'menu-nuit']) {
      $(id).setAttribute('aria-pressed', sauvegarde.nuit);
      $(id).textContent = sauvegarde.nuit ? 'Jour' : 'Nuit';
    }
    $('son').setAttribute('aria-pressed', sauvegarde.muet);
    $('son').textContent = sauvegarde.muet ? 'Son coupé' : 'Son';
  }

  // Remet la voiture sur la voie la plus proche, dans le sens où elle regarde.
  function replacer() {
    const proche = (v) => routes.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
    const rx = proche(voiture.x), rz = proche(voiture.z);
    const borne = (v) => clamp(v, routes[0], routes[routes.length - 1]);
    if (Math.abs(voiture.x - rx) < Math.abs(voiture.z - rz)) {
      const sens = Math.cos(voiture.h) >= 0 ? 1 : -1;
      voiture.placer(rx - sens * VOIE, borne(voiture.z), sens > 0 ? 0 : Math.PI);
    } else {
      const sens = Math.sin(voiture.h) >= 0 ? 1 : -1;
      voiture.placer(borne(voiture.x), rz + sens * VOIE, (sens * Math.PI) / 2);
    }
    placerCamera(0, true);
  }

  // ---------- Mini-carte ----------
  const plan = $('carte');
  const gc = plan.getContext('2d');
  function dessinerCarte() {
    const taille = plan.width;
    const k = taille / 170; // 170 m visibles
    const c = Math.cos(voiture.h), s = Math.sin(voiture.h);
    const point = (x, z) => {
      const dx = x - voiture.x, dz = z - voiture.z;
      return [taille / 2 + (-dx * c + dz * s) * k, taille / 2 + (-dx * s - dz * c) * k];
    };
    const rond = (x, z, r, couleur) => {
      gc.fillStyle = couleur;
      gc.beginPath();
      gc.arc(...point(x, z), r, 0, 7);
      gc.fill();
    };
    gc.setTransform(1, 0, 0, 1, 0, 0);
    gc.fillStyle = '#1fa6b8';
    gc.fillRect(0, 0, taille, taille);
    gc.setTransform(-c * k, -s * k, s * k, -c * k, taille / 2, taille / 2);
    gc.translate(-voiture.x, -voiture.z);
    gc.drawImage(ville.carte, -ville.portee, -ville.portee, ville.portee * 2, ville.portee * 2);
    gc.setTransform(1, 0, 0, 1, 0, 0);
    jeu.pieces.forEach(([x, , z], i) => {
      if (jeu.attente[i] <= 0 && Math.abs(x - voiture.x) < 120 && Math.abs(z - voiture.z) < 120) rond(x, z, 2.5, '#ffc933');
    });
    for (const v of trafic.vehicules) rond(v.x, v.z, 3, '#f2efe6');
    const cible = jeu.cible();
    if (cible) {
      // L'objectif reste sur le bord de la carte quand il est loin.
      let [x, y] = point(cible.x, cible.z);
      const dx = x - taille / 2, dy = y - taille / 2;
      const d = Math.hypot(dx, dy), maxi = taille / 2 - 12;
      if (d > maxi) {
        x = taille / 2 + (dx / d) * maxi;
        y = taille / 2 + (dy / d) * maxi;
      }
      gc.fillStyle = '#2ee66b';
      gc.strokeStyle = '#10151f';
      gc.lineWidth = 3;
      gc.beginPath();
      gc.arc(x, y, 9, 0, 7);
      gc.fill();
      gc.stroke();
    }
    gc.fillStyle = '#ffffff';
    gc.strokeStyle = '#10151f';
    gc.lineWidth = 3;
    gc.beginPath();
    gc.moveTo(taille / 2, taille / 2 - 13);
    gc.lineTo(taille / 2 + 9, taille / 2 + 10);
    gc.lineTo(taille / 2, taille / 2 + 5);
    gc.lineTo(taille / 2 - 9, taille / 2 + 10);
    gc.closePath();
    gc.stroke();
    gc.fill();
  }

  // ---------- Menu et garage ----------
  let enJeu = false;
  let partie = null; // mode en cours, gardé pendant la pause
  let vitrine = MODELES.indexOf(spec());

  function majMenu() {
    const m = MODELES[vitrine];
    const a = sauvegarde.garage.includes(m.id);
    $('nom-voiture').textContent = m.nom;
    $('desc-voiture').textContent = m.desc;
    $('jauge-vitesse').style.width = (m.vmax / 60) * 100 + '%';
    $('jauge-accel').style.width = (m.accel / 29) * 100 + '%';
    $('jauge-route').style.width = (m.adherence / 11) * 100 + '%';
    $('acheter').hidden = a;
    $('acheter').textContent = sauvegarde.argent >= m.prix ? `Acheter pour ${m.prix} pièces` : `${m.prix} pièces, il t'en manque ${m.prix - sauvegarde.argent}`;
    $('acheter').disabled = sauvegarde.argent < m.prix;
    $('solde').textContent = sauvegarde.argent;
    document.querySelectorAll('[data-mode]').forEach((b) => (b.disabled = !a));
    $('reprendre').hidden = !partie;
    $('couleurs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.couleur === sauvegarde.couleur));
  }

  function montrer() {
    const m = MODELES[vitrine];
    if (sauvegarde.garage.includes(m.id)) {
      sauvegarde.voiture = m.id;
      voiture.spec = m;
      sauver();
    }
    habiller(m.id, sauvegarde.couleur);
    majMenu();
  }

  COULEURS.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'couleur-' + i;
    b.dataset.couleur = c;
    b.style.background = c;
    b.setAttribute('aria-label', 'Couleur ' + (i + 1));
    b.addEventListener('click', () => {
      sauvegarde.couleur = c;
      sauver();
      montrer();
    });
    $('couleurs').appendChild(b);
  });
  $('precedente').addEventListener('click', () => {
    vitrine = (vitrine + MODELES.length - 1) % MODELES.length;
    montrer();
  });
  $('suivante').addEventListener('click', () => {
    vitrine = (vitrine + 1) % MODELES.length;
    montrer();
  });
  $('acheter').addEventListener('click', () => {
    const m = MODELES[vitrine];
    if (sauvegarde.argent < m.prix) return;
    sauvegarde.argent -= m.prix;
    sauvegarde.garage.push(m.id);
    son.demarrer();
    son.bonus();
    montrer();
  });

  function reprendre() {
    // La voiture affichée au garage redevient celle qu'on possède.
    vitrine = MODELES.indexOf(spec());
    voiture.spec = spec();
    habiller(spec().id, sauvegarde.couleur);
    enJeu = true;
    document.body.classList.add('en-jeu');
    $('menu').hidden = true;
    $('hud').hidden = false;
    camera.clearViewOffset();
    son.demarrer();
    placerCamera(0, true);
    if (document.activeElement) document.activeElement.blur();
  }

  function lancer(mode) {
    if (mode !== 'balade' || voiture.y > 0 || !partie) depart();
    partie = mode;
    reprendre();
    jeu.demarrer(mode, voiture);
  }

  function ouvrirMenu() {
    enJeu = false;
    toutLacher();
    son.pause(true);
    document.body.classList.remove('en-jeu');
    $('menu').hidden = false;
    $('hud').hidden = true;
    fleche.visible = false;
    majMenu();
    cadrerMenu();
  }

  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => lancer(b.dataset.mode)));
  $('reprendre').addEventListener('click', reprendre);
  $('retour').addEventListener('click', ouvrirMenu);
  $('camera').addEventListener('click', changerCamera);
  $('nuit').addEventListener('click', changerNuit);
  $('menu-nuit').addEventListener('click', changerNuit);
  $('son').addEventListener('click', changerSon);
  $('replacer').addEventListener('click', replacer);
  // Un bouton cliqué ne doit pas garder le clavier (Espace sert de frein à main).
  $('barre').addEventListener('click', (e) => e.target.blur());

  // ---------- Taille de l'écran ----------
  // Au menu, la voiture est centrée dans la partie de l'écran que la fiche ne cache pas.
  function cadrerMenu() {
    if (enJeu) return;
    const L = innerWidth, H = innerHeight;
    const fiche = $('fiche').getBoundingClientRect();
    const titre = $('panneau-ville').getBoundingClientRect();
    let cx = L / 2, cy = H / 2;
    if (fiche.width < L * 0.7) cx = (fiche.right + L) / 2;
    else cy = (titre.bottom + fiche.top) / 2;
    camera.setViewOffset(L, H, L / 2 - cx, H / 2 - cy, L, H);
  }

  function redimensionner() {
    const L = innerWidth || 1, H = innerHeight || 1;
    rendu.setSize(L, H, false);
    camera.aspect = L / H;
    camera.updateProjectionMatrix();
    cadrerMenu();
  }
  addEventListener('resize', redimensionner);

  // ---------- Boucle ----------
  const PAS = 1 / 60;
  let avant = performance.now();
  let reste = 0;
  let tour = 2.5;
  let image = 0;
  let pauseChoc = 0;

  function pas(dt) {
    const libre = !jeu.bloquee();
    const commande = libre ? cmd : { gauche: cmd.gauche, droite: cmd.droite };
    const ev = voiture.maj(dt, commande, ville);
    const choc = Math.max(ev.choc, trafic.percuter(voiture));
    trafic.maj(dt, ville, voiture);
    ville.maj(dt, sauvegarde.nuit, voiture);
    pauseChoc -= dt;
    const fort = choc > 6 && pauseChoc <= 0;
    if (choc > 3 && pauseChoc <= 0) {
      son.choc(choc);
      secousse = Math.min(choc * 0.04, 0.9);
      pauseChoc = 0.35;
    }
    jeu.maj(dt, voiture, ev, fort);
    son.crissement(ev.derape);
  }

  function animer() {
    const m = modele;
    m.groupe.position.set(voiture.x, voiture.y, voiture.z);
    const pente = voiture.auSol ? Math.atan2(ville.solHauteur(voiture.x + Math.sin(voiture.h), voiture.z + Math.cos(voiture.h)) - ville.solHauteur(voiture.x - Math.sin(voiture.h), voiture.z - Math.cos(voiture.h)), 2) : clamp(voiture.vy * 0.02, -0.25, 0.25);
    m.groupe.rotation.set(-pente, voiture.h, 0, 'YXZ');
    for (const p of m.pivots) p.rotation.y = -voiture.dir * 0.5;
    m.stop.color.set(enJeu && cmd.frein ? 0xff3b30 : 0x8c1a14);
    m.faisceau.material.opacity = sauvegarde.nuit && voiture.auSol ? 0.55 : 0;
  }

  function boucle(maintenant) {
    requestAnimationFrame(boucle);
    const dt = Math.min((maintenant - avant) / 1000, 0.1);
    avant = maintenant;
    if (!(dt > 0)) return;

    if (enJeu) {
      reste += dt;
      while (reste >= PAS) {
        pas(PAS);
        reste -= PAS;
      }
      for (const r of modele.roues) r.rotation.x += (voiture.avance * dt) / modele.rayonRoue;
      animer();
      placerCamera(dt, false);

      const cible = jeu.cible();
      fleche.visible = !!cible;
      if (cible) {
        fleche.position.set(voiture.x, voiture.y + 3.7, voiture.z);
        fleche.rotation.y = capCamera;
        aiguille.rotation.y = Math.atan2(cible.x - voiture.x, cible.z - voiture.z) - capCamera;
      }
      son.moteur(Math.abs(voiture.avance), voiture.spec.vmax, cmd.gaz, true);
      son.klaxon(cmd.klaxon);

      if (image++ % 3 === 0) {
        const p = jeu.panneau();
        $('mission-titre').textContent = p.titre;
        $('mission-texte').textContent = p.texte;
        $('chrono').textContent = p.chrono;
        $('vitesse').textContent = Math.round(Math.abs(voiture.avance) * 3.6);
        $('argent').textContent = sauvegarde.argent;
      }
      dessinerCarte();
    } else {
      // Au garage, la caméra tourne lentement autour de la voiture ; la ville continue de vivre.
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) tour += dt * 0.18;
      if (!partie) {
        trafic.maj(dt, ville, voiture);
      }
      ville.maj(partie ? 0 : dt, sauvegarde.nuit, voiture);
      animer();
      const d = innerWidth < innerHeight ? 12.5 : 10;
      camera.position.set(voiture.x + Math.sin(tour) * d, voiture.y + 4.2, voiture.z + Math.cos(tour) * d);
      camera.lookAt(voiture.x, voiture.y + 0.9, voiture.z);
      if (camera.fov !== 50) {
        camera.fov = 50;
        camera.updateProjectionMatrix();
      }
    }
    rendu.render(scene, camera);
  }

  // Changement d'onglet : on arrête le moteur.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && enJeu) ouvrirMenu();
  });

  majBoutons();
  majMenu();
  redimensionner();
  requestAnimationFrame(boucle);

  // Quand la page est mise à jour, la voiture reste au même endroit.
  const hot = window.claude && window.claude.hot;
  const etat = () => ({ partie, x: voiture.x, z: voiture.z, h: voiture.h });
  const restaurer = (d) => {
    if (!d || !d.partie) return;
    lancer(d.partie);
    voiture.placer(d.x, d.z, d.h);
    placerCamera(0, true);
    ouvrirMenu();
  };
  if (hot) {
    if (hot.snapshot) hot.snapshot(etat);
    if (hot.ready) hot.ready(restaurer);
    else restaurer(hot.data);
  }

  // Accès pour les essais.
  TV.essai = { voiture, ville, trafic, jeu, cmd, pas, lancer, scene, rendu, camera };
})();
