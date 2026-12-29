// La ville : rues, quartiers, décor, obstacles, feux tricolores, jour et nuit.
'use strict';

(function () {
  const T = window.THREE;
  const { PLAN, PAS, DEMI, LIMITE, routes, centreBloc, clamp, choix, Lot } = TV;
  const R = PLAN.ROUTE / 2;
  const B = PLAN.BLOC / 2;

  // Plan des quartiers : colonne i (ouest → est), ligne j (sud → nord).
  function quartier(i, j) {
    const special = {
      '2,2': 'place', '3,2': 'tours', '2,3': 'tours', '3,3': 'tours',
      '1,1': 'parc', '4,4': 'parc', '4,1': 'parking', '1,4': 'cascades', '0,2': 'station',
    }[i + ',' + j];
    if (special) return special;
    return i === 0 || j === 0 || i === 5 || j === 5 ? 'maisons' : 'immeubles';
  }

  TV.creerVille = (scene) => {
    const r = TV.hasard(2026);
    const fixe = new Lot(); // tout ce qui ne bouge pas
    const marques = new Lot(); // peinture au sol
    const facades = new Lot(); // murs à fenêtres
    const ampoules = new Lot();
    const halos = new Lot();
    const colliders = [];
    const rampes = [];
    const cones = [];

    const obstacle = (x, z, lx, lz, h = 99) => colliders.push({ x0: x - lx / 2, x1: x + lx / 2, z0: z - lz / 2, z1: z + lz / 2, h });

    // ---------- Décor réutilisable ----------
    function immeuble(x, z, l, p, h, couleur) {
      const cols = (d) => Math.max(1, Math.round(d / 3.2)) / 4;
      const v = Math.max(1, Math.round(h / 3)) / 4;
      const du = Math.floor(r() * 4) / 4, dv = Math.floor(r() * 4) / 4;
      const uv = (u) => [[du, dv], [du + u, dv], [du + u, dv + v], [du, dv + v]];
      const x0 = x - l / 2, x1 = x + l / 2, z0 = z - p / 2, z1 = z + p / 2;
      facades.quad([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], couleur, uv(cols(l)));
      facades.quad([x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1], couleur, uv(cols(p)));
      facades.quad([x1, 0, z0], [x0, 0, z0], [x0, h, z0], [x1, h, z0], couleur, uv(cols(l)));
      facades.quad([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], couleur, uv(cols(p)));
      fixe.boite(x, h + 0.2, z, l + 0.3, 0.4, p + 0.3, '#8d929c');
      if (r() < 0.7) fixe.boite(x + (r() - 0.5) * l * 0.5, h + 0.9, z + (r() - 0.5) * p * 0.5, 2 + r() * 2, 1, 1.6 + r() * 2, '#70757f');
      obstacle(x, z, l, p);
    }

    function arbre(x, z, solide = true) {
      const s = 0.8 + r() * 0.6;
      const vert = choix(r, ['#3f9b4b', '#56ad45', '#2f8556', '#7ab63f']);
      fixe.cylindre(x, 1.1 * s, z, 0.5 * s, 2.2 * s, '#7a5233');
      fixe.boule(x, 3.2 * s, z, 3.2 * s, 2.9 * s, 3.2 * s, vert, r() * 6);
      fixe.boule(x + 0.6 * s, 4.1 * s, z - 0.3 * s, 2 * s, 1.9 * s, 2 * s, vert, r() * 6);
      if (solide) obstacle(x, z, 0.7, 0.7);
    }

    function palmier(x, z) {
      const h = 4.5 + r() * 2;
      fixe.cylindre(x, h / 2, z, 0.42, h, '#9a7248');
      const a0 = r() * 6;
      for (let k = 0; k < 6; k++) {
        const a = a0 + (k * Math.PI) / 3;
        fixe.boite(x + Math.sin(a) * 1.3, h - 0.25, z + Math.cos(a) * 1.3, 0.6, 0.1, 2.8, '#2f9a58', a, 0.35);
      }
      obstacle(x, z, 0.5, 0.5);
    }

    function lampadaire(x, z, dx, dz) {
      fixe.cylindre(x, 2.6, z, 0.24, 5.2, '#4b515c');
      fixe.boite(x + dx * 0.6, 5.15, z + dz * 0.6, dx ? 1.3 : 0.16, 0.14, dz ? 1.3 : 0.16, '#4b515c');
      ampoules.boite(x + dx * 1.15, 5.02, z + dz * 1.15, 0.5, 0.18, 0.5, '#ffffff');
      const hx = x + dx * 2.6, hz = z + dz * 2.6, t = 6;
      halos.quad([hx - t, 0.16, hz + t], [hx + t, 0.16, hz + t], [hx + t, 0.16, hz - t], [hx - t, 0.16, hz - t], '#ffffff', [[0, 0], [1, 0], [1, 1], [0, 1]]);
      obstacle(x, z, 0.4, 0.4);
    }

    function banc(x, z, ry) {
      const l = new Lot();
      l.boite(0, 0.55, 0, 2.2, 0.12, 0.6, '#a9672f').boite(0, 0.95, -0.28, 2.2, 0.45, 0.1, '#a9672f');
      l.boite(-0.9, 0.28, 0, 0.12, 0.55, 0.5, '#3a3f47').boite(0.9, 0.28, 0, 0.12, 0.55, 0.5, '#3a3f47');
      fixe.ajouter(l, x, 0.1, z, ry);
    }

    function dalle(cx, cz, couleur) {
      fixe.boite(cx, 0.05, cz, PLAN.BLOC, 0.1, PLAN.BLOC, '#c9c4b8');
      fixe.boite(cx, 0.07, cz, PLAN.BLOC - 7, 0.1, PLAN.BLOC - 7, couleur);
    }

    // ---------- Quartiers ----------
    const genres = {
      tours(cx, cz) {
        dalle(cx, cz, '#a8a9ad');
        for (const dx of [-9.5, 9.5]) {
          for (const dz of [-9.5, 9.5]) {
            const h = 26 + r() * 34;
            const l = 12 + r() * 3, p = 12 + r() * 3;
            const couleur = choix(r, ['#bcd4e6', '#a7c0d8', '#d8dde6', '#9fbfc4', '#e3d9c6']);
            immeuble(cx + dx, cz + dz, l, p, h, couleur);
            if (r() < 0.5) {
              immeuble(cx + dx, cz + dz, l * 0.6, p * 0.6, h + 6 + r() * 10, couleur);
              colliders.pop();
              fixe.cylindre(cx + dx, h + 20, cz + dz, 0.2, 8, '#d0453a');
            }
          }
        }
      },
      immeubles(cx, cz) {
        dalle(cx, cz, '#b4aea2');
        for (const dx of [-9.5, 9.5]) {
          for (const dz of [-9.5, 9.5]) {
            const l = 14 + r() * 2.5, p = 14 + r() * 2.5;
            immeuble(cx + dx, cz + dz, l, p, 9 + r() * 13, choix(r, ['#f0b489', '#f3dcae', '#d98a6c', '#b9cfae', '#a9c1d9', '#e9c6c6', '#f4efe2']));
            // Store de boutique côté rue.
            const toile = choix(r, ['#d0453a', '#1f8a70', '#2a63d6', '#e0a020']);
            const cote = dx > 0 ? 1 : -1;
            fixe.boite(cx + dx + cote * (l / 2 + 0.5), 3, cz + dz, 1.2, 0.18, p * 0.6, toile, 0, 0, -cote * 0.25);
          }
        }
      },
      maisons(cx, cz) {
        dalle(cx, cz, '#79b356');
        for (const dx of [-11, 11]) {
          for (const dz of [-11, 11]) {
            const l = 8 + r() * 2.5, p = 8 + r() * 2.5, h = 4 + r() * 2;
            const x = cx + dx, z = cz + dz;
            immeuble(x, z, l, p, h, choix(r, ['#fdf0d5', '#f7c8a0', '#cfe3ef', '#f3e27c', '#f2b6a8', '#ffffff']));
            const tuile = choix(r, ['#b8442f', '#8f3f2e', '#4a5568', '#c4622d']);
            const x0 = x - l / 2 - 0.5, x1 = x + l / 2 + 0.5, z0 = z - p / 2 - 0.5, z1 = z + p / 2 + 0.5;
            const bas = h + 0.35, haut = h + 3.2;
            fixe.quad([x0, bas, z1], [x, haut, z1], [x, haut, z0], [x0, bas, z0], tuile);
            fixe.quad([x1, bas, z0], [x, haut, z0], [x, haut, z1], [x1, bas, z1], tuile);
            fixe.tri([x0, bas, z1], [x1, bas, z1], [x, haut, z1], '#e8dcc4');
            fixe.tri([x1, bas, z0], [x0, bas, z0], [x, haut, z0], '#e8dcc4');
            fixe.boite(x + l * 0.25, h + 2.4, z - p * 0.2, 0.9, 1.8, 0.9, '#8f5a44');
          }
        }
        arbre(cx, cz + (r() - 0.5) * 10);
        arbre(cx + (r() - 0.5) * 6 + 11, cz);
        arbre(cx - 11, cz + (r() - 0.5) * 4);
      },
      parc(cx, cz) {
        dalle(cx, cz, '#6fae4c');
        fixe.boite(cx, 0.09, cz, 5, 0.1, PLAN.BLOC - 7, '#dcc9a0');
        fixe.boite(cx, 0.095, cz, PLAN.BLOC - 7, 0.1, 5, '#dcc9a0');
        fixe.cylindre(cx, 0.2, cz, 17, 0.3, '#d8d2c4');
        fixe.cylindre(cx, 0.26, cz, 15.6, 0.3, '#3fa9d6');
        fixe.boule(cx + 2, 0.45, cz - 3, 1.6, 0.2, 1.6, '#4f9e4a');
        obstacle(cx, cz, 12.5, 12.5);
        for (let k = 0; k < 22; k++) {
          const x = cx + (r() - 0.5) * 34, z = cz + (r() - 0.5) * 34;
          if (Math.abs(x - cx) < 4.5 || Math.abs(z - cz) < 4.5 || Math.hypot(x - cx, z - cz) < 11) continue;
          arbre(x, z);
        }
        banc(cx + 3.4, cz + 14, -Math.PI / 2);
        banc(cx - 3.4, cz - 14, Math.PI / 2);
      },
      place(cx, cz) {
        dalle(cx, cz, '#d9c9a8');
        for (let k = -15; k <= 15; k += 6) fixe.boite(cx + k, 0.075, cz, 0.3, 0.1, 36, '#c4b08a');
        fixe.cylindre(cx, 0.55, cz, 10, 1, '#b9b2a4');
        fixe.cylindre(cx, 0.9, cz, 8.8, 0.45, '#46b3df');
        fixe.cylindre(cx, 2, cz, 1.5, 3, '#b9b2a4');
        fixe.cylindre(cx, 3.6, cz, 4, 0.5, '#b9b2a4');
        fixe.cylindre(cx, 3.95, cz, 3.2, 0.25, '#46b3df');
        fixe.cone(cx, 5, cz, 0.9, 2, '#9fdcf2');
        obstacle(cx, cz, 8.4, 8.4);
        for (const dx of [-14, 14]) for (const dz of [-14, 14]) arbre(cx + dx, cz + dz);
        banc(cx, cz + 9, Math.PI);
        banc(cx, cz - 9, 0);
      },
      parking(cx, cz) {
        dalle(cx, cz, '#4a4f59');
        for (const dz of [-11, 11]) {
          for (let k = -5; k <= 5; k++) marques.boite(cx + k * 3.4, 0.125, cz + dz, 0.16, 0.02, 6, '#e9e6dc');
          for (let k = -5; k < 5; k++) {
            if (r() < 0.45) continue;
            const x = cx + k * 3.4 + 1.7;
            const id = choix(r, ['puce', 'puce', 'baroudeur', 'fleche']);
            fixe.ajouter(TV.lotVoiture(id, choix(r, TV.COULEURS)), x, 0.12, cz + dz, r() < 0.5 ? 0 : Math.PI);
            obstacle(x, cz + dz, 2.1, 4.1, 2);
          }
        }
        fixe.boite(cx - 18, 3, cz, 0.3, 6, 0.3, '#4b515c').boite(cx - 18, 6, cz, 0.4, 3, 3, '#2257b8');
        fixe.boite(cx - 17.75, 6, cz - 0.45, 0.1, 2, 0.45, '#ffffff').boite(cx - 17.75, 6.75, cz + 0.2, 0.1, 0.45, 1.2, '#ffffff');
        fixe.boite(cx - 17.75, 6, cz + 0.2, 0.1, 0.45, 1.2, '#ffffff').boite(cx - 17.75, 6.38, cz + 0.6, 0.1, 0.8, 0.45, '#ffffff');
        obstacle(cx - 18, cz, 0.4, 0.4);
      },
      station(cx, cz) {
        dalle(cx, cz, '#8a8e96');
        fixe.boite(cx, 5.2, cz, 20, 0.8, 14, '#e8392b').boite(cx, 4.75, cz, 19.6, 0.15, 13.6, '#f2efe6');
        for (const dx of [-8, 8]) for (const dz of [-5, 5]) {
          fixe.boite(cx + dx, 2.4, cz + dz, 0.5, 4.8, 0.5, '#f2efe6');
          obstacle(cx + dx, cz + dz, 0.6, 0.6);
        }
        for (const dx of [-4.5, 4.5]) {
          fixe.boite(cx + dx, 0.25, cz, 1.4, 0.3, 4, '#c9c4b8').boite(cx + dx, 1.1, cz, 0.8, 1.6, 1, '#ffc933').boite(cx + dx, 1.45, cz, 0.84, 0.45, 0.7, '#1d2b3d');
          obstacle(cx + dx, cz, 1.3, 3.8);
        }
        immeuble(cx - 14, cz, 8, 22, 4.5, '#f4efe2');
        arbre(cx + 15, cz + 15);
        arbre(cx + 15, cz - 15);
      },
      cascades(cx, cz) {
        fixe.boite(cx, 0.02, cz, PLAN.BLOC, 0.05, PLAN.BLOC, '#565c68');
        for (let k = -20; k <= 20; k += 4) {
          for (const dz of [-21.4, 21.4]) marques.boite(cx + k, 0.06, cz + dz, 2, 0.02, 1.1, '#ffc933');
        }
        rampe(cx - 14, cz - 8, Math.PI / 2, 10, 7, 3);
        rampe(cx + 14, cz - 8, -Math.PI / 2, 10, 7, 3);
        rampe(cx + 7, cz - 1, 0, 12, 9, 4);
        for (let k = 0; k < 9; k++) cones.push({ x0: cx - 14 + k * 3.5, z0: cz + (k % 2 ? 16.5 : 14) });
        for (let k = 0; k < 5; k++) cones.push({ x0: cx - 12, z0: cz - 1 + k * 2.6 });
        for (const dx of [-19.5, 19.5]) for (const dz of [-19.5, 19.5]) {
          for (let k = 0; k < 3; k++) fixe.cylindre(cx + dx, 0.3 + k * 0.45, cz + dz, 1.9, 0.42, k % 2 ? '#e8392b' : '#23272f');
          obstacle(cx + dx, cz + dz, 1.7, 1.7, 1.6);
        }
      },
    };

    // Tremplin : part du sol en (x, z) et monte dans la direction a.
    function rampe(x, z, a, longueur, largeur, haut) {
      const dx = Math.sin(a), dz = Math.cos(a);
      rampes.push({ x, z, dx, dz, longueur, largeur, haut });
      const l = new Lot();
      const w = largeur / 2;
      l.quad([-w, 0, 0], [-w, haut, longueur], [w, haut, longueur], [w, 0, 0], '#ff8a1f');
      l.quad([w, 0, longueur], [-w, 0, longueur], [-w, haut, longueur], [w, haut, longueur], '#b9581a');
      l.tri([-w, 0, 0], [-w, 0, longueur], [-w, haut, longueur], '#d96d1b');
      l.tri([w, 0, 0], [w, haut, longueur], [w, 0, longueur], '#d96d1b');
      for (let k = 0.15; k < 0.9; k += 0.25) {
        const y0 = haut * k + 0.04, y1 = haut * (k + 0.1) + 0.04, z0 = longueur * k, z1 = longueur * (k + 0.1);
        l.quad([-w + 0.5, y0, z0], [-w + 0.5, y1, z1], [w - 0.5, y1, z1], [w - 0.5, y0, z0], '#fff3d0');
      }
      fixe.ajouter(l, x, 0.05, z, a);
    }

    // ---------- Sol, mer, plage ----------
    const cote = DEMI + R;
    fixe.boite(0, -1.6, 0, (LIMITE + 5) * 2, 3, (LIMITE + 5) * 2, '#e7d29a');
    fixe.quad([-cote, 0.005, cote], [cote, 0.005, cote], [cote, 0.005, -cote], [-cote, 0.005, -cote], '#434955');

    for (let i = 0; i < PLAN.N; i++) {
      for (let j = 0; j < PLAN.N; j++) {
        const genre = quartier(i, j);
        const cx = centreBloc(i), cz = centreBloc(j);
        genres[genre](cx, cz);
        if (genre !== 'cascades') {
          const d = B - 1;
          lampadaire(cx - d, cz - d, -1, 0);
          lampadaire(cx + d, cz + d, 1, 0);
          lampadaire(cx - d, cz + d, 0, 1);
          lampadaire(cx + d, cz - d, 0, -1);
        }
      }
    }

    // Marquage : ligne médiane et passages piétons.
    for (const ligne of routes) {
      for (let k = 0; k < PLAN.N; k++) {
        const debut = routes[k] + R, fin = routes[k + 1] - R;
        for (let s = debut + 5; s < fin - 5; s += 6) {
          marques.boite(ligne, 0.02, s + 1.5, 0.22, 0.02, 3, '#ffd75e');
          marques.boite(s + 1.5, 0.02, ligne, 3, 0.02, 0.22, '#ffd75e');
        }
        for (let t = -5; t <= 5; t += 2) {
          for (const bout of [debut + 1.8, fin - 1.8]) {
            marques.boite(ligne + t, 0.025, bout, 1, 0.02, 2.6, '#eeece4');
            marques.boite(bout, 0.025, ligne + t, 2.6, 0.02, 1, '#eeece4');
          }
        }
      }
    }

    // Barrière et palmiers au bord de l'île.
    for (let s = -LIMITE; s <= LIMITE; s += 5) {
      for (const [x, z, lx, lz] of [[s, LIMITE, 5, 0.16], [s, -LIMITE, 5, 0.16], [LIMITE, s, 0.16, 5], [-LIMITE, s, 0.16, 5]]) {
        fixe.boite(x, 0.85, z, lx, 0.22, lz, '#f2efe6').boite(x, 0.45, z, 0.24, 0.9, 0.24, '#d0453a');
      }
    }
    for (let s = -DEMI + 14; s < DEMI; s += 29) {
      const d = DEMI + R + 4;
      palmier(s, d);
      palmier(s + 9, -d);
      palmier(d, s + 5);
      palmier(-d, s + 16);
    }

    // ---------- Feux tricolores ----------
    const feux = {};
    for (const axe of ['ns', 'eo']) {
      feux[axe] = ['rouge', 'orange', 'vert'].map((nom) => ({ nom, lot: new Lot() }));
    }
    for (let i = 1; i < PLAN.N; i++) {
      for (let j = 1; j < PLAN.N; j++) {
        for (const sens of [-1, 1]) {
          const x = routes[i] + sens * (R + 0.6), z = routes[j] + sens * (R + 0.6);
          fixe.cylindre(x, 2.1, z, 0.22, 4.2, '#2f343d');
          fixe.boite(x, 4.7, z, 0.62, 1.5, 0.62, '#2f343d');
          obstacle(x, z, 0.3, 0.3);
          feux.ns.forEach((f, k) => f.lot.boite(x, 5.15 - k * 0.45, z, 0.3, 0.3, 0.68, '#ffffff'));
          feux.eo.forEach((f, k) => f.lot.boite(x, 5.15 - k * 0.45, z, 0.68, 0.3, 0.3, '#ffffff'));
        }
      }
    }
    const TEINTES = { rouge: [0xff3b30, 0x4a1512], orange: [0xffb020, 0x46300c], vert: [0x2ee66b, 0x0f3d20] };
    for (const axe of ['ns', 'eo']) {
      for (const f of feux[axe]) {
        f.mat = new T.MeshBasicMaterial({ color: TEINTES[f.nom][1] });
        scene.add(f.lot.objet(f.mat));
      }
    }

    // ---------- Objets finaux ----------
    const textureFenetres = (allumees) => {
      const alea = TV.hasard(77);
      const t = TV.texture(256, 256, (g) => {
        g.fillStyle = allumees ? '#000' : '#fff';
        g.fillRect(0, 0, 256, 256);
        for (let x = 0; x < 4; x++) {
          for (let y = 0; y < 4; y++) {
            const lit = alea() < 0.42;
            if (allumees) {
              if (!lit) continue;
              g.fillStyle = alea() < 0.8 ? '#ffd27a' : '#bfe0ff';
              g.fillRect(x * 64 + 14, y * 64 + 14, 36, 38);
            } else {
              g.fillStyle = '#3f5a78';
              g.fillRect(x * 64 + 14, y * 64 + 14, 36, 38);
              g.fillStyle = '#7fa3c2';
              g.fillRect(x * 64 + 14, y * 64 + 14, 36, 12);
              g.fillStyle = '#c3c0ba';
              g.fillRect(x * 64 + 10, y * 64 + 52, 44, 5);
            }
          }
        }
      });
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = 4;
      return t;
    };
    const matFacades = new T.MeshLambertMaterial({
      vertexColors: true,
      map: textureFenetres(false),
      emissive: 0xffffff,
      emissiveMap: textureFenetres(true),
      emissiveIntensity: 0,
    });
    const matAmpoules = new T.MeshBasicMaterial({ color: 0xdfe3e8 });
    const texHalo = TV.texture(64, 64, (g) => {
      const d = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      d.addColorStop(0, 'rgba(255,214,140,0.7)');
      d.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = d;
      g.fillRect(0, 0, 64, 64);
    });
    const matHalos = new T.MeshBasicMaterial({ map: texHalo, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 });

    const sol = fixe.objet(TV.matPlein);
    sol.castShadow = sol.receiveShadow = true;
    const peinture = marques.objet(TV.matPlein);
    peinture.receiveShadow = true;
    const murs = facades.objet(matFacades);
    murs.castShadow = murs.receiveShadow = true;
    const halosObjet = halos.objet(matHalos);
    halosObjet.visible = false;
    scene.add(sol, peinture, murs, ampoules.objet(matAmpoules), halosObjet);

    const mer = new T.Mesh(new T.PlaneGeometry(2400, 2400), new T.MeshLambertMaterial({ color: 0x1fa6b8 }));
    mer.rotation.x = -Math.PI / 2;
    mer.position.y = -0.9;
    scene.add(mer);

    // Plots de cascade : ils volent quand on les percute.
    const modelePlot = new Lot();
    modelePlot.boite(0, 0.06, 0, 0.9, 0.12, 0.9, '#23272f').cone(0, 0.7, 0, 0.7, 1.2, '#ff6b1a').cylindre(0, 0.68, 0, 0.42, 0.22, '#ffffff');
    const geoPlot = modelePlot.objet(TV.matPlein).geometry;
    for (const p of cones) {
      p.mesh = new T.Mesh(geoPlot, TV.matPlein);
      p.mesh.castShadow = true;
      p.mesh.position.set(p.x0, 0.05, p.z0);
      Object.assign(p, { x: p.x0, z: p.z0, y: 0.05, vx: 0, vz: 0, vy: 0, repos: 0 });
      scene.add(p.mesh);
    }

    // ---------- Ciel ----------
    const hemi = new T.HemisphereLight(0xdcefff, 0x8b8a7a, 0.72);
    const soleil = new T.DirectionalLight(0xfff1d4, 0.62);
    soleil.position.set(45, 80, 30);
    const c = soleil.shadow.camera;
    c.left = c.bottom = -65;
    c.right = c.top = 65;
    c.far = 220;
    soleil.shadow.mapSize.set(2048, 2048);
    soleil.shadow.bias = -0.0006;
    scene.add(hemi, soleil, soleil.target);
    scene.background = new T.Color();
    scene.fog = new T.Fog(0x000000, 110, 430);

    const nuages = new Lot();
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + r(), d = 150 + r() * 200;
      const x = Math.sin(a) * d, z = Math.cos(a) * d, y = 85 + r() * 40;
      for (let n = 0; n < 4; n++) nuages.boule(x + n * 9 - 14, y + r() * 4, z + r() * 8, 14 + r() * 10, 7 + r() * 4, 12 + r() * 8, '#ffffff', r() * 6);
    }
    const matNuages = new T.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.85 });
    scene.add(nuages.objet(matNuages));

    const points = [];
    for (let k = 0; k < 500; k++) {
      const a = r() * Math.PI * 2, e = 0.08 + r() * 1.3;
      points.push(Math.sin(a) * Math.cos(e) * 700, Math.sin(e) * 700, Math.cos(a) * Math.cos(e) * 700);
    }
    const geoEtoiles = new T.BufferGeometry();
    geoEtoiles.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    const matEtoiles = new T.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 });
    scene.add(new T.Points(geoEtoiles, matEtoiles));

    const cielJour = new T.Color(0xa6daf5), cielNuit = new T.Color(0x0e1533);
    let nuit = -1;
    function reglerNuit(t) {
      nuit = t;
      scene.background.copy(cielJour).lerp(cielNuit, t);
      scene.fog.color.copy(scene.background);
      hemi.intensity = 0.72 - 0.4 * t;
      soleil.intensity = 0.62 - 0.46 * t;
      soleil.color.set(0xfff1d4).lerp(new T.Color(0x8fa6ff), t);
      matFacades.emissiveIntensity = t * 0.95;
      matAmpoules.color.set(0xdfe3e8).lerp(new T.Color(0xffd98a), t);
      matHalos.opacity = t;
      halosObjet.visible = t > 0.02;
      matEtoiles.opacity = t;
      matNuages.opacity = 0.85 - 0.7 * t;
    }

    // ---------- Vie de la ville ----------
    let temps = 0;
    let phase = -1;
    // 20 secondes : nord-sud vert, orange, puis est-ouest vert, orange.
    const couleurFeu = (axe) => {
      const t = (temps + (axe === 'ns' ? 0 : 10)) % 20;
      return t < 8 ? 'vert' : t < 10 ? 'orange' : 'rouge';
    };

    function solHauteur(x, z) {
      let h = 0;
      for (const p of rampes) {
        const u = (x - p.x) * p.dx + (z - p.z) * p.dz;
        if (u < 0 || u > p.longueur) continue;
        const w = (x - p.x) * p.dz - (z - p.z) * p.dx;
        if (Math.abs(w) <= p.largeur / 2) h = Math.max(h, (p.haut * u) / p.longueur);
      }
      return h;
    }

    function maj(dt, nuitVoulue, voiture) {
      temps += dt;
      const cible = nuitVoulue ? 1 : 0;
      if (nuit !== cible) reglerNuit(nuit < 0 ? cible : clamp(cible, nuit - dt, nuit + dt));
      const nouvelle = Math.floor(temps % 20 < 8 ? 0 : temps % 20 < 10 ? 1 : temps % 20 < 18 ? 2 : 3);
      if (nouvelle !== phase) {
        phase = nouvelle;
        for (const axe of ['ns', 'eo']) {
          const actif = couleurFeu(axe);
          for (const f of feux[axe]) f.mat.color.set(TEINTES[f.nom][f.nom === actif ? 0 : 1]);
        }
      }
      soleil.position.set(voiture.x + 45, 80, voiture.z + 30);
      soleil.target.position.set(voiture.x, 0, voiture.z);

      for (const p of cones) {
        const dx = p.x - voiture.x, dz = p.z - voiture.z;
        if (dx * dx + dz * dz < 4.2 && voiture.y < 1.2 && p.y < 0.4 && voiture.vitesse > 1) {
          p.vx = voiture.vx * 1.15 + dx * 3;
          p.vz = voiture.vz * 1.15 + dz * 3;
          p.vy = 3 + voiture.vitesse * 0.18;
          p.repos = 0;
        }
        if (p.vx || p.vz || p.vy || p.y > 0.05) {
          p.vy -= 20 * dt;
          p.x = clamp(p.x + p.vx * dt, -LIMITE, LIMITE);
          p.z = clamp(p.z + p.vz * dt, -LIMITE, LIMITE);
          p.y += p.vy * dt;
          p.mesh.rotation.x += p.vz * dt * 0.7;
          p.mesh.rotation.z -= p.vx * dt * 0.7;
          if (p.y <= 0.05) {
            p.y = 0.05;
            p.vy = Math.abs(p.vy) > 3 ? -p.vy * 0.35 : 0;
            const f = Math.exp(-6 * dt);
            p.vx = Math.abs(p.vx) < 0.4 ? 0 : p.vx * f;
            p.vz = Math.abs(p.vz) < 0.4 ? 0 : p.vz * f;
          }
          p.mesh.position.set(p.x, p.y, p.z);
        } else if (p.x !== p.x0 || p.z !== p.z0) {
          // Remis en place après huit secondes, quand on est loin.
          p.repos += dt;
          if (p.repos > 8 && Math.hypot(voiture.x - p.x0, voiture.z - p.z0) > 8) {
            p.x = p.x0;
            p.z = p.z0;
            p.mesh.position.set(p.x, p.y, p.z);
            p.mesh.rotation.set(0, 0, 0);
          }
        }
      }
    }

    // ---------- Plan pour la mini-carte ----------
    const PORTEE = LIMITE + 6;
    const carte = document.createElement('canvas');
    carte.width = carte.height = 800;
    {
      const g = carte.getContext('2d');
      const k = carte.width / (PORTEE * 2);
      const rect = (x, z, lx, lz, couleur) => {
        g.fillStyle = couleur;
        g.fillRect((x - lx / 2 + PORTEE) * k, (z - lz / 2 + PORTEE) * k, lx * k, lz * k);
      };
      rect(0, 0, PORTEE * 2, PORTEE * 2, '#e7d29a');
      rect(0, 0, cote * 2, cote * 2, '#565d6b');
      const teintes = { tours: '#9aa7b8', immeubles: '#c9a58a', maisons: '#8fbd74', parc: '#4f9a46', place: '#e0cfa9', parking: '#3f6fc4', station: '#d0453a', cascades: '#ff8a1f' };
      for (let i = 0; i < PLAN.N; i++) {
        for (let j = 0; j < PLAN.N; j++) rect(centreBloc(i), centreBloc(j), PLAN.BLOC, PLAN.BLOC, teintes[quartier(i, j)]);
      }
    }

    return { colliders, rampes, cones, solHauteur, couleurFeu, maj, carte, portee: PORTEE, quartier };
  };
})();
