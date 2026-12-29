// Les voitures : leur dessin et la conduite de celle du joueur.
'use strict';

(function () {
  const T = window.THREE;
  const { clamp, Lot } = TV;

  // vmax et accel en mètres par seconde, braquage en radians par seconde.
  TV.MODELES = [
    { id: 'puce', nom: 'La Puce', prix: 0, desc: 'Petite citadine, facile à conduire.', vmax: 32, accel: 14, frein: 34, adherence: 9, braquage: 2.5 },
    { id: 'baroudeur', nom: 'Le Baroudeur', prix: 150, desc: 'Gros 4x4 qui accroche la route.', vmax: 37, accel: 16, frein: 34, adherence: 11, braquage: 2.3 },
    { id: 'fleche', nom: 'La Flèche', prix: 500, desc: 'Coupé sportif, vif et joueur.', vmax: 48, accel: 22, frein: 42, adherence: 8, braquage: 2.6 },
    { id: 'bolide', nom: 'Le Bolide', prix: 1200, desc: 'La plus rapide de Turbo Ville.', vmax: 60, accel: 29, frein: 50, adherence: 9.5, braquage: 2.6 },
  ];
  TV.COULEURS = ['#e8392b', '#ff8a1f', '#ffc933', '#2fae5d', '#17a7b5', '#2a63d6', '#8a4fd8', '#f2efe6', '#2b2f38'];

  const VITRE = '#1d2b3d';
  const NOIR = '#23272f';
  const PHARE = '#fff6c4';

  // rayon, largeur, demi-voie, essieu avant, essieu arrière
  const ROUES = {
    puce: [0.39, 0.34, 0.87, 1.12, -1.12],
    baroudeur: [0.52, 0.45, 1.0, 1.3, -1.3],
    fleche: [0.42, 0.4, 0.95, 1.42, -1.38],
    bolide: [0.43, 0.48, 1.0, 1.5, -1.42],
    camionnette: [0.42, 0.36, 0.95, 1.55, -1.35],
    bus: [0.55, 0.45, 1.15, 2.9, -2.7],
  };

  // Hauteur des feux arrière et position en profondeur.
  const ARRIERE = {
    puce: [0.62, 0.84, -1.76],
    baroudeur: [0.72, 1.18, -2.07],
    fleche: [0.66, 0.68, -2.22],
    bolide: [0.72, 0.62, -2.32],
    camionnette: [0.72, 0.8, -2.32],
    bus: [0.95, 0.95, -4.02],
  };

  const carrosseries = {
    puce(l, c) {
      l.trapeze(0, 0.4, 0, 1.82, 3.5, 1.76, 3.36, 0.62, 0, c);
      l.trapeze(0, 1.02, -0.2, 1.68, 2.25, 1.48, 1.45, 0.6, -0.08, VITRE);
      l.boite(0, 1.66, -0.28, 1.54, 0.1, 1.5, c);
      for (const x of [-0.79, 0.79]) l.boite(x, 1.32, -0.28, 0.06, 0.62, 0.14, c);
      for (const x of [-0.56, 0.56]) l.boite(x, 0.8, 1.73, 0.38, 0.2, 0.08, PHARE);
      l.boite(0, 0.5, 1.76, 1.86, 0.22, 0.14, NOIR).boite(0, 0.5, -1.76, 1.86, 0.22, 0.14, NOIR);
    },
    baroudeur(l, c) {
      l.trapeze(0, 0.55, 0, 2.02, 4.1, 1.96, 3.96, 0.85, 0, c);
      l.trapeze(0, 1.4, -0.45, 1.9, 2.75, 1.74, 2.35, 0.72, -0.08, VITRE);
      l.boite(0, 2.17, -0.53, 1.8, 0.12, 2.4, c);
      for (const x of [-0.92, 0.92]) for (const z of [-1.3, -0.5]) l.boite(x, 1.76, z, 0.08, 0.76, 0.14, c);
      for (const x of [-0.72, 0.72]) l.boite(x, 2.3, -0.53, 0.09, 0.09, 2.1, NOIR);
      for (const z of [-1.3, -0.53, 0.24]) l.boite(0, 2.34, z, 1.55, 0.06, 0.09, NOIR);
      for (const x of [-0.6, 0.6]) l.boite(x, 1.12, 2.02, 0.4, 0.26, 0.1, PHARE);
      l.boite(0, 1.1, 2.03, 0.62, 0.3, 0.08, NOIR);
      l.boite(0, 0.72, 2.08, 2.1, 0.34, 0.22, NOIR).boite(0, 0.72, -2.08, 2.1, 0.34, 0.18, NOIR);
      l.cylindre(0, 1.32, -2.17, 0.85, 0.26, NOIR, 0, Math.PI / 2);
      for (const x of [-1.02, 1.02]) l.boite(x, 0.62, 0, 0.16, 0.14, 1.6, NOIR);
    },
    fleche(l, c) {
      l.trapeze(0, 0.36, 0, 1.96, 4.4, 1.86, 4.1, 0.46, -0.08, c);
      l.trapeze(0, 0.82, -0.5, 1.74, 2.3, 1.42, 1.05, 0.5, -0.12, VITRE);
      l.boite(0, 1.35, -0.62, 1.46, 0.09, 1.08, c);
      for (const x of [-0.66, 0.66]) l.boite(x, 0.66, 2.14, 0.46, 0.13, 0.1, PHARE);
      l.boite(0, 0.4, 2.2, 1.9, 0.12, 0.18, NOIR).boite(0, 0.42, -2.2, 1.9, 0.18, 0.12, NOIR);
      for (const x of [-0.7, 0.7]) l.boite(x, 0.95, -1.9, 0.1, 0.24, 0.14, NOIR);
      l.boite(0, 1.09, -1.94, 1.9, 0.07, 0.36, c);
      for (const x of [-0.98, 0.98]) l.boite(x, 0.42, 0, 0.08, 0.14, 1.9, NOIR);
    },
    bolide(l, c) {
      l.trapeze(0, 0.3, 0, 2.08, 4.6, 1.92, 4.3, 0.44, -0.1, c);
      l.trapeze(0, 0.74, -0.45, 1.7, 2.3, 1.2, 0.85, 0.46, -0.08, VITRE);
      l.boite(0, 1.22, -0.53, 1.24, 0.07, 0.86, c);
      for (const x of [-0.3, 0.3]) {
        l.boite(x, 0.748, 1.35, 0.2, 0.02, 1.5, '#f2efe6');
        l.boite(x, 1.262, -0.53, 0.2, 0.02, 0.86, '#f2efe6');
        l.boite(x, 0.748, -1.75, 0.2, 0.02, 0.6, '#f2efe6');
      }
      for (const x of [-0.74, 0.74]) l.boite(x, 0.58, 2.24, 0.44, 0.1, 0.1, PHARE);
      l.boite(0, 0.3, 2.3, 2.12, 0.1, 0.3, NOIR).boite(0, 0.36, -2.3, 2.0, 0.22, 0.14, NOIR);
      for (const x of [-0.8, 0.8]) l.boite(x, 0.98, -2.0, 0.09, 0.48, 0.22, NOIR);
      l.boite(0, 1.24, -2.06, 2.16, 0.08, 0.5, NOIR);
      for (const x of [-1.03, 1.03]) l.boite(x, 0.55, -0.7, 0.1, 0.22, 0.9, NOIR);
    },
    camionnette(l, c) {
      l.trapeze(0, 0.45, 1.45, 1.95, 1.7, 1.9, 1.6, 0.75, -0.05, c);
      l.trapeze(0, 1.2, 1.3, 1.86, 1.4, 1.7, 0.95, 0.65, -0.18, VITRE);
      l.boite(0, 1.9, 1.1, 1.74, 0.1, 1.02, c);
      l.boite(0, 1.4, -0.85, 2.05, 1.9, 2.9, '#eceae2');
      l.boite(0, 0.5, -0.2, 1.9, 0.25, 4.1, NOIR);
      l.boite(0, 1.2, -0.85, 2.07, 0.28, 2.9, c);
      for (const x of [-0.65, 0.65]) l.boite(x, 0.85, 2.3, 0.35, 0.2, 0.08, PHARE);
    },
    bus(l, c) {
      l.boite(0, 1.15, 0, 2.6, 1.3, 8, c);
      l.boite(0, 2.3, 0, 2.54, 1.0, 7.9, VITRE);
      l.boite(0, 2.98, 0, 2.6, 0.36, 8, '#f2efe6');
      for (let z = -3.9; z <= 4; z += 1.3) for (const x of [-1.29, 1.29]) l.boite(x, 2.3, z, 0.06, 1.0, 0.16, c);
      for (const x of [-0.85, 0.85]) l.boite(x, 0.9, 4.02, 0.45, 0.25, 0.08, PHARE);
    },
  };

  function roue(lot, x, y, z, rayon, largeur) {
    lot.cylindre(x, y, z, rayon * 2, largeur, NOIR, 0, 0, Math.PI / 2);
    lot.cylindre(x, y, z, rayon * 1.15, largeur + 0.03, '#c9ced8', 0, 0, Math.PI / 2);
    lot.boite(x, y, z, largeur + 0.05, rayon * 1.05, 0.09, '#6b7280');
    lot.boite(x, y, z, largeur + 0.05, 0.09, rayon * 1.05, '#6b7280');
  }

  // Voiture d'un seul bloc (circulation et parking).
  TV.lotVoiture = (id, couleur) => {
    const lot = new Lot();
    carrosseries[id](lot, couleur);
    const [r, l, x, av, ar] = ROUES[id];
    for (const sx of [-x, x]) for (const z of [av, ar]) roue(lot, sx, r, z, r, l);
    const [fx, fy, fz] = ARRIERE[id];
    for (const sx of [-fx, fx]) lot.boite(sx, fy, fz, 0.34, 0.16, 0.06, '#c3241c');
    return lot;
  };

  // Voiture du joueur : roues qui tournent, feux stop, phares la nuit.
  TV.creerModele = (id, couleur) => {
    const groupe = new T.Group();
    const caisse = new Lot();
    carrosseries[id](caisse, couleur);
    const corps = caisse.objet(TV.matPlein);
    corps.castShadow = true;
    groupe.add(corps);

    const [r, l, x, av, ar] = ROUES[id];
    const modeleRoue = new Lot();
    roue(modeleRoue, 0, 0, 0, r, l);
    const geoRoue = modeleRoue.objet(TV.matPlein).geometry;
    const roues = [];
    const pivots = [];
    for (const z of [av, ar]) {
      for (const sx of [-x, x]) {
        const pivot = new T.Group();
        pivot.position.set(sx, r, z);
        const mesh = new T.Mesh(geoRoue, TV.matPlein);
        mesh.castShadow = true;
        pivot.add(mesh);
        groupe.add(pivot);
        roues.push(mesh);
        if (z === av) pivots.push(pivot);
      }
    }

    const stop = new T.MeshBasicMaterial({ color: 0x8c1a14 });
    const [fx, fy, fz] = ARRIERE[id];
    for (const sx of [-fx, fx]) {
      const feu = new T.Mesh(new T.BoxGeometry(0.4, 0.18, 0.08), stop);
      feu.position.set(sx, fy, fz);
      groupe.add(feu);
    }

    // Faisceau des phares : une lueur posée sur la route, moins coûteuse qu'une vraie lampe.
    const lueur = TV.texture(64, 128, (g) => {
      const d = g.createLinearGradient(0, 0, 0, 128);
      d.addColorStop(0, 'rgba(255,240,190,0)');
      d.addColorStop(1, 'rgba(255,240,190,0.85)');
      g.fillStyle = d;
      g.beginPath();
      g.moveTo(22, 128);
      g.lineTo(42, 128);
      g.lineTo(64, 0);
      g.lineTo(0, 0);
      g.fill();
    });
    const faisceau = new T.Mesh(
      new T.PlaneGeometry(9, 16),
      new T.MeshBasicMaterial({ map: lueur, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })
    );
    faisceau.rotation.set(-Math.PI / 2, 0, Math.PI);
    faisceau.position.set(0, 0.2, 10);
    groupe.add(faisceau);

    return { groupe, roues, pivots, stop, faisceau, rayonRoue: r };
  };

  const RAYON = 1.1; // la voiture est vue comme deux cercles, avant et arrière
  const ECART = 1.15;

  TV.Voiture = class {
    constructor(spec) {
      this.spec = spec;
      this.placer(0, 0, 0);
    }

    placer(x, z, h) {
      Object.assign(this, { x, z, h, y: 0, vx: 0, vz: 0, vy: 0, dir: 0, auSol: true, vol: 0 });
    }

    get vitesse() {
      return Math.hypot(this.vx, this.vz);
    }

    // Vitesse dans le sens de la voiture (négative en marche arrière).
    get avance() {
      return this.vx * Math.sin(this.h) + this.vz * Math.cos(this.h);
    }

    maj(dt, cmd, monde) {
      const s = this.spec;
      const ev = { choc: 0, saut: 0, derape: 0 };
      const fx = Math.sin(this.h), fz = Math.cos(this.h);
      const rx = -fz, rz = fx;
      let av = this.vx * fx + this.vz * fz;
      let lat = this.vx * rx + this.vz * rz;

      const volant = (cmd.droite ? 1 : 0) - (cmd.gauche ? 1 : 0);
      const reprise = (volant ? 5 : 9) * dt;
      this.dir += clamp(volant - this.dir, -reprise, reprise);

      if (this.auSol) {
        if (cmd.gaz) {
          if (av < -0.5) av += s.frein * dt;
          else av += s.accel * Math.max(0, 1 - Math.pow(Math.max(av, 0) / s.vmax, 2)) * dt;
        }
        if (cmd.frein) {
          if (av > 0.5) av -= s.frein * dt;
          else av = Math.max(av - s.accel * 0.6 * dt, -s.vmax * 0.3);
        }
        av -= av * (cmd.gaz || cmd.frein ? 0.1 : 0.55) * dt;
        if (!cmd.gaz && !cmd.frein) av -= clamp(av, -1.2 * dt, 1.2 * dt);
        if (cmd.main) av -= clamp(av, -7 * dt, 7 * dt);

        // Les pneus ramènent la voiture dans son axe ; le frein à main les fait glisser.
        const lat2 = lat * Math.exp(-(cmd.main ? 1.5 : s.adherence) * dt);
        if (Math.abs(av) > 1) av = Math.sign(av) * Math.sqrt(av * av + (lat * lat - lat2 * lat2) * (cmd.main ? 0.55 : 0.9));
        lat = lat2;

        this.vx = fx * av + rx * lat;
        this.vz = fz * av + rz * lat;

        const prise = clamp(Math.abs(av) / 7, 0, 1);
        const vivacite = s.braquage * (1 - 0.45 * clamp(Math.abs(av) / s.vmax, 0, 1)) * (cmd.main ? 1.35 : 1);
        this.h -= this.dir * vivacite * prise * Math.sign(av) * dt;

        if (Math.abs(lat) > 4.5 && this.vitesse > 10) ev.derape = Math.abs(lat);
      }

      const px = this.x, pz = this.z;
      this.x += this.vx * dt;
      this.z += this.vz * dt;

      let sol = monde.solHauteur(this.x, this.z);
      if (sol - this.y > 0.6) {
        // Flanc ou dos d'un tremplin : c'est un mur.
        ev.choc = this.vitesse;
        this.x = px;
        this.z = pz;
        this.vx *= -0.3;
        this.vz *= -0.3;
        sol = monde.solHauteur(px, pz);
      }
      if (this.auSol) {
        if (sol >= this.y - 0.25) {
          this.vy = Math.min((sol - this.y) / dt, this.vitesse * 0.45);
          this.y = sol;
        } else {
          this.auSol = false;
          this.vol = 0;
        }
      }
      if (!this.auSol) {
        this.vy -= 22 * dt;
        this.y += this.vy * dt;
        this.vol += dt;
        if (this.y <= sol) {
          if (this.vy < -13) ev.choc = Math.max(ev.choc, -this.vy * 0.6);
          this.y = sol;
          this.vy = 0;
          this.auSol = true;
          ev.saut = this.vol;
        }
      }

      for (const decalage of [ECART, -ECART]) {
        for (const b of monde.colliders) {
          if (this.y > b.h) continue;
          const nezX = Math.sin(this.h), nezZ = Math.cos(this.h);
          const cx = this.x + nezX * decalage, cz = this.z + nezZ * decalage;
          if (cx < b.x0 - RAYON || cx > b.x1 + RAYON || cz < b.z0 - RAYON || cz > b.z1 + RAYON) continue;
          const dx = cx - clamp(cx, b.x0, b.x1);
          const dz = cz - clamp(cz, b.z0, b.z1);
          const d = Math.hypot(dx, dz);
          let nx, nz, fond;
          if (d > 1e-6) {
            if (d >= RAYON) continue;
            nx = dx / d;
            nz = dz / d;
            fond = RAYON - d;
          } else {
            const cotes = [cx - b.x0, b.x1 - cx, cz - b.z0, b.z1 - cz];
            const mini = Math.min(...cotes);
            [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][cotes.indexOf(mini)];
            fond = mini + RAYON;
          }
          ev.choc = Math.max(ev.choc, this.repousser(nx, nz, fond));
          // Le nez pivote pour glisser le long du mur.
          this.h += decalage * (nx * nezZ - nz * nezX) * Math.min(this.vitesse, 8) * 0.0025;
        }
      }

      const bord = TV.LIMITE - 1.8;
      if (this.x > bord) ev.choc = Math.max(ev.choc, this.repousser(-1, 0, this.x - bord));
      if (this.x < -bord) ev.choc = Math.max(ev.choc, this.repousser(1, 0, -bord - this.x));
      if (this.z > bord) ev.choc = Math.max(ev.choc, this.repousser(0, -1, this.z - bord));
      if (this.z < -bord) ev.choc = Math.max(ev.choc, this.repousser(0, 1, -bord - this.z));
      return ev;
    }

    // Sort la voiture d'un obstacle et renvoie la force du choc.
    repousser(nx, nz, fond) {
      this.x += nx * fond;
      this.z += nz * fond;
      const vn = this.vx * nx + this.vz * nz;
      if (vn >= 0) return 0;
      this.vx = (this.vx - 1.3 * vn * nx) * 0.96;
      this.vz = (this.vz - 1.3 * vn * nz) * 0.96;
      return -vn;
    }
  };
})();
