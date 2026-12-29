// La circulation : des véhicules qui suivent leur voie, respectent les feux
// et s'arrêtent derrière les autres.
'use strict';

(function () {
  const { PLAN, routes, VOIE, clamp, choix } = TV;
  const R = PLAN.ROUTE / 2;
  const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  const droite = (d) => [-d[1], d[0]];
  const valide = (i, j) => i >= 0 && j >= 0 && i <= PLAN.N && j <= PLAN.N;

  function chemin(points) {
    let longueur = 0;
    const cumul = [0];
    for (let k = 1; k < points.length; k++) {
      longueur += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
      cumul.push(longueur);
    }
    return { points, cumul, longueur };
  }

  // Point d'une voie à l'entrée ou à la sortie d'un carrefour.
  function bord(i, j, d, recul) {
    const n = droite(d);
    return [routes[i] + d[0] * recul + n[0] * VOIE, routes[j] + d[1] * recul + n[1] * VOIE];
  }

  TV.creerTrafic = (scene, nombre) => {
    const r = TV.hasard(404);
    const vehicules = [];
    const types = ['puce', 'puce', 'puce', 'baroudeur', 'fleche', 'camionnette'];

    function ligne(v, i, j, d) {
      // Du carrefour (i, j) vers son voisin dans la direction d.
      v.segment = chemin([bord(i, j, d, R), bord(i + d[0], j + d[1], d, -R)]);
      v.tourne = false;
      v.d = d;
      v.vers = [i + d[0], j + d[1]];
      v.s = 0;
    }

    function carrefour(v) {
      const [i, j] = v.vers;
      const possibles = DIRECTIONS.filter((d) => valide(i + d[0], j + d[1]) && !(d[0] === -v.d[0] && d[1] === -v.d[1]));
      const d2 = choix(r, possibles);
      const p0 = bord(i, j, v.d, -R);
      const p2 = bord(i, j, d2, R);
      const avance = (p2[0] - p0[0]) * v.d[0] + (p2[1] - p0[1]) * v.d[1];
      const tout = d2[0] === v.d[0] && d2[1] === v.d[1];
      const p1 = tout ? [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2] : [p0[0] + v.d[0] * avance, p0[1] + v.d[1] * avance];
      const points = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10, u = 1 - t;
        points.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
      }
      v.segment = chemin(points);
      v.tourne = true;
      v.suite = d2;
      v.s = 0;
    }

    function poser(v) {
      const { points, cumul } = v.segment;
      let k = 1;
      while (k < points.length - 1 && cumul[k] < v.s) k++;
      const a = points[k - 1], b = points[k];
      const t = clamp((v.s - cumul[k - 1]) / (cumul[k] - cumul[k - 1] || 1), 0, 1);
      v.x = a[0] + (b[0] - a[0]) * t;
      v.z = a[1] + (b[1] - a[1]) * t;
      v.h = Math.atan2(b[0] - a[0], b[1] - a[1]);
      v.mesh.position.set(v.x, 0, v.z);
      v.mesh.rotation.y = v.h;
    }

    for (let n = 0; n < nombre; n++) {
      const type = n < 2 ? 'bus' : choix(r, types);
      const couleur = type === 'bus' ? '#1f8a70' : choix(r, TV.COULEURS);
      const mesh = TV.lotVoiture(type, couleur).objet(TV.matPlein);
      mesh.castShadow = true;
      scene.add(mesh);
      const v = {
        mesh,
        long: type === 'bus' ? 8 : 4.2,
        cercles: type === 'bus' ? [3, 1, -1, -3] : [1.1, -1.1],
        rayon: type === 'bus' ? 1.3 : 1.1,
        croisiere: type === 'bus' ? 7.5 : 8.5 + r() * 4,
        vitesse: 0,
        arret: 0,
        bloque: 0,
        fantome: 0,
      };
      let i, j, d;
      let essais = 0;
      do {
        i = Math.floor(r() * (PLAN.N + 1));
        j = Math.floor(r() * (PLAN.N + 1));
        d = choix(r, DIRECTIONS);
        essais++;
        if (!valide(i + d[0], j + d[1])) continue;
        ligne(v, i, j, d);
        v.s = r() * v.segment.longueur * 0.8;
        poser(v);
      } while (
        essais < 200 &&
        (!v.segment || Math.hypot(v.x + 3.4, v.z + 29) < 30 || vehicules.some((o) => Math.hypot(o.x - v.x, o.z - v.z) < 12))
      );
      vehicules.push(v);
    }

    function maj(dt, ville, joueur) {
      for (const v of vehicules) {
        const fx = Math.sin(v.h), fz = Math.cos(v.h);
        let cible = v.tourne ? Math.min(v.croisiere, 7) : v.croisiere;

        // Feu au bout de la ligne droite.
        const [i, j] = v.vers;
        if (!v.tourne && i > 0 && j > 0 && i < PLAN.N && j < PLAN.N) {
          const reste = v.segment.longueur - v.s - v.long / 2 - 2.5;
          const feu = ville.couleurFeu(v.d[0] ? 'eo' : 'ns');
          if (reste > -0.5 && (feu === 'rouge' || (feu === 'orange' && reste > 4))) cible = Math.min(cible, Math.sqrt(2 * 7 * Math.max(reste, 0)));
        }

        // Obstacle devant : le joueur, puis les autres véhicules.
        const devant = (o, long) => {
          const dx = o.x - v.x, dz = o.z - v.z;
          const avant = dx * fx + dz * fz;
          const cote = Math.abs(dx * fz - dz * fx);
          const marge = (v.long + long) / 2 + 1.6;
          if (avant <= 0 || avant > marge + 7 || cote > 2.3) return Infinity;
          return Math.max(0, avant - marge) * 1.6;
        };
        if (joueur.y < 2) cible = Math.min(cible, devant(joueur, 4));
        let gene = false;
        if (v.fantome <= 0) {
          for (const o of vehicules) {
            if (o === v) continue;
            const libre = devant(o, o.long);
            if (libre < cible) {
              cible = libre;
              gene = true;
            }
          }
        }
        // Deux véhicules qui se bloquent l'un l'autre finissent par se libérer.
        v.fantome -= dt;
        v.bloque = gene && v.vitesse < 0.3 ? v.bloque + dt : 0;
        if (v.bloque > 5) {
          v.fantome = 3;
          v.bloque = 0;
        }

        if (v.arret > 0) {
          v.arret -= dt;
          cible = 0;
        }
        v.vitesse += clamp(cible - v.vitesse, -16 * dt, 5 * dt);
        v.s += v.vitesse * dt;
        while (v.s >= v.segment.longueur) {
          const reste = v.s - v.segment.longueur;
          if (v.tourne) ligne(v, v.vers[0], v.vers[1], v.suite);
          else carrefour(v);
          v.s = reste;
        }
        poser(v);
      }
    }

    // Chocs entre la voiture du joueur et la circulation. Renvoie la force du choc.
    function percuter(joueur) {
      let choc = 0;
      if (joueur.y > 2.2) return 0;
      for (const v of vehicules) {
        if (Math.abs(v.x - joueur.x) > 9 || Math.abs(v.z - joueur.z) > 9) continue;
        for (const a of [1.15, -1.15]) {
          for (const b of v.cercles) {
            const dx = joueur.x + Math.sin(joueur.h) * a - (v.x + Math.sin(v.h) * b);
            const dz = joueur.z + Math.cos(joueur.h) * a - (v.z + Math.cos(v.h) * b);
            const d = Math.hypot(dx, dz);
            const mini = 1.1 + v.rayon;
            if (d >= mini || d < 1e-4) continue;
            const force = joueur.repousser(dx / d, dz / d, mini - d);
            if (force > 1) v.arret = 1.5;
            choc = Math.max(choc, force);
          }
        }
      }
      return choc;
    }

    return { vehicules, maj, percuter };
  };
})();
