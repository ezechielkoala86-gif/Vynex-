// Les règles : pièces, courses de taxi, contre-la-montre, bonus de saut et de glissade.
'use strict';

(function () {
  const T = window.THREE;
  const { PLAN, routes, centreBloc, distance, clamp, choix } = TV;

  TV.creerJeu = (scene, ville, sorties) => {
    const r = Math.random;

    // ---------- Pièces ----------
    const lieux = [];
    for (const ligne of routes) {
      for (let k = 0; k < PLAN.N; k++) {
        const milieu = centreBloc(k);
        if ((k + routes.indexOf(ligne)) % 2) continue;
        lieux.push([ligne - TV.VOIE, 1.2, milieu - 6], [ligne - TV.VOIE, 1.2, milieu + 2]);
        lieux.push([milieu - 6, 1.2, ligne + TV.VOIE], [milieu + 2, 1.2, ligne + TV.VOIE]);
      }
    }
    // Pièces en l'air, à prendre en sautant depuis les tremplins.
    for (const p of ville.rampes) {
      for (const k of [3, 7]) lieux.push([p.x + p.dx * (p.longueur + k), p.haut + 1.6 - k * 0.12, p.z + p.dz * (p.longueur + k)]);
    }
    const geoPiece = new T.CylinderGeometry(0.75, 0.75, 0.18, 16);
    geoPiece.rotateX(Math.PI / 2);
    const pieces = new T.InstancedMesh(geoPiece, new T.MeshLambertMaterial({ color: 0xffc933, emissive: 0x7a5200 }), lieux.length);
    pieces.frustumCulled = false;
    scene.add(pieces);
    const attente = new Array(lieux.length).fill(0);
    const gabarit = new T.Object3D();
    let angle = 0;

    function majPieces(dt, voiture) {
      angle += dt * 2.6;
      lieux.forEach(([x, y, z], k) => {
        if (attente[k] > 0) attente[k] -= dt;
        else {
          const dx = voiture.x - x, dz = voiture.z - z;
          if (dx * dx + dz * dz < 5.5 && Math.abs(voiture.y + 1 - y) < 2) {
            attente[k] = 45;
            sorties.gagner(2);
            sorties.son.piece();
          }
        }
        gabarit.position.set(x, y, z);
        gabarit.rotation.y = angle + k;
        gabarit.scale.setScalar(attente[k] > 0 ? 0 : 1);
        gabarit.updateMatrix();
        pieces.setMatrixAt(k, gabarit.matrix);
      });
      pieces.instanceMatrix.needsUpdate = true;
    }

    // ---------- Repère d'objectif ----------
    const repere = new T.Group();
    const matAnneau = new T.MeshBasicMaterial({ color: 0x2ee66b, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false });
    const anneau = new T.Mesh(new T.CylinderGeometry(3.6, 3.6, 2.4, 28, 1, true), matAnneau);
    anneau.position.y = 1.2;
    const losange = new T.Mesh(new T.OctahedronGeometry(1.1), new T.MeshBasicMaterial({ color: 0x2ee66b }));
    losange.position.y = 7;
    repere.add(anneau, losange);
    repere.visible = false;
    scene.add(repere);

    const passager = new T.Group();
    const corps = new TV.Lot();
    corps.boite(-0.14, 0.4, 0, 0.22, 0.8, 0.26, '#2b3a55').boite(0.14, 0.4, 0, 0.22, 0.8, 0.26, '#2b3a55');
    corps.boite(0, 1.15, 0, 0.62, 0.75, 0.36, '#ffc933').boule(0, 1.8, 0, 0.5, 0.52, 0.5, '#c98d63');
    corps.boite(0.42, 1.55, 0, 0.14, 0.6, 0.16, '#ffc933', 0, 0, -0.55).boite(-0.4, 1.05, 0, 0.14, 0.65, 0.16, '#ffc933');
    passager.add(corps.objet(TV.matPlein));
    passager.visible = false;
    scene.add(passager);

    function placerRepere(p, couleur) {
      repere.position.set(p.x, 0, p.z);
      repere.visible = true;
      matAnneau.color.set(couleur);
      losange.material.color.set(couleur);
    }

    // Un arrêt au bord d'une rue, avec le trottoir juste à côté.
    function arretAuHasard(loinDe, mini) {
      let p;
      do {
        const ligne = 1 + Math.floor(r() * (PLAN.N - 1));
        const milieu = centreBloc(Math.floor(r() * PLAN.N)) + (r() - 0.5) * 18;
        const cote = r() < 0.5 ? -1 : 1;
        p =
          r() < 0.5
            ? { x: routes[ligne] + cote * 4.2, z: milieu, tx: routes[ligne] + cote * 8.2, tz: milieu }
            : { x: milieu, z: routes[ligne] + cote * 4.2, tx: milieu, tz: routes[ligne] + cote * 8.2 };
      } while (loinDe && distance(p, loinDe) < mini);
      return p;
    }

    // ---------- Modes ----------
    let mode = 'balade';
    let etat = null;
    let glisse = 0;

    function nouveauPassager(voiture) {
      const p = arretAuHasard(voiture, 60);
      etat = Object.assign(etat || { courses: 0 }, { phase: 'chercher', cible: p });
      placerRepere(p, 0x2ee66b);
      passager.position.set(p.tx, 0.1, p.tz);
      passager.rotation.y = Math.atan2(p.x - p.tx, p.z - p.tz);
      passager.visible = true;
    }

    function nouveauParcours() {
      const points = [];
      let avant = { x: -TV.VOIE, z: -29 };
      while (points.length < 8) {
        const p = { x: routes[Math.floor(r() * (PLAN.N + 1))], z: routes[Math.floor(r() * (PLAN.N + 1))] };
        const d = distance(p, avant);
        if (d < 100 || d > 200 || points.some((o) => distance(o, p) < 30)) continue;
        points.push(p);
        avant = p;
      }
      return points;
    }

    function demarrer(nouveau, voiture) {
      mode = nouveau;
      etat = null;
      repere.visible = false;
      passager.visible = false;
      glisse = 0;
      if (mode === 'taxi') nouveauPassager(voiture);
      if (mode === 'course') {
        etat = { phase: 'depart', decompte: 3.999, chrono: 0, points: nouveauParcours(), n: 0 };
        etat.cible = etat.points[0];
        placerRepere(etat.cible, 0xffc933);
      }
    }

    // La voiture reste sur place pendant le décompte.
    const bloquee = () => mode === 'course' && etat && etat.phase === 'depart';

    function maj(dt, voiture, ev, chocFort) {
      majPieces(dt, voiture);
      losange.rotation.y += dt * 2;
      losange.position.y = 7 + Math.sin(angle * 1.5) * 0.5;

      if (ev.saut > 0.4) {
        const gain = Math.round(ev.saut * 16);
        sorties.gagner(gain);
        sorties.annoncer(`Beau saut ! +${gain}`);
        sorties.son.bonus();
      }
      if (ev.derape && voiture.auSol) glisse += dt;
      else if (glisse > 0) {
        if (glisse > 0.9 && !chocFort) {
          const gain = Math.round(Math.min(glisse, 6) * 4);
          sorties.gagner(gain);
          sorties.annoncer(`Belle glissade ! +${gain}`);
        }
        glisse = 0;
      }

      if (!etat || !etat.cible) return;
      const arrete = voiture.vitesse < 4 && voiture.y < 1;
      const surCible = distance(voiture, etat.cible) < 4.6;

      if (mode === 'taxi') {
        passager.position.y = 0.1 + Math.abs(Math.sin(angle * 2)) * 0.18;
        if (etat.phase === 'chercher') {
          if (surCible && arrete) {
            const depart = etat.cible;
            const but = arretAuHasard(depart, 130);
            const d = distance(depart, but);
            Object.assign(etat, { phase: 'livrer', cible: but, distance: d, temps: d / 11 + 14, chocs: 0 });
            passager.visible = false;
            placerRepere(but, 0x2a8cff);
            sorties.annoncer('Client à bord !');
            sorties.son.bonus();
          }
        } else {
          etat.temps -= dt;
          if (chocFort) etat.chocs++;
          if (surCible && arrete) {
            const prix = Math.round(12 + etat.distance * 0.12);
            const pourboire = Math.max(0, Math.round(etat.temps * 0.8) - etat.chocs * 4);
            etat.courses++;
            sorties.gagner(prix + pourboire);
            sorties.annoncer(pourboire ? `Arrivé ! +${prix} et ${pourboire} de pourboire` : `Arrivé ! +${prix}`);
            sorties.son.bonus();
            nouveauPassager(voiture);
          } else if (etat.temps <= 0) {
            sorties.annoncer('Trop tard, le client est descendu');
            sorties.son.rate();
            nouveauPassager(voiture);
          }
        }
      }

      if (mode === 'course') {
        if (etat.phase === 'depart') {
          const avant = Math.ceil(etat.decompte - 1);
          etat.decompte -= dt;
          const apres = Math.ceil(etat.decompte - 1);
          if (apres !== avant || etat.decompte > 3.9) {
            if (apres !== etat.affiche) {
              etat.affiche = apres;
              sorties.annoncer(apres > 0 ? String(apres) : 'Partez !');
              sorties.son.bip(apres > 0 ? 440 : 880);
            }
          }
          if (etat.decompte <= 1) etat.phase = 'rouler';
        } else if (etat.phase === 'rouler') {
          etat.chrono += dt;
          if (distance(voiture, etat.cible) < 8) {
            etat.n++;
            sorties.son.bip(660 + etat.n * 40);
            if (etat.n === etat.points.length) {
              const temps = etat.chrono;
              const record = TV.sauvegarde.record;
              const gain = Math.round(clamp(240 - temps * 1.8, 30, 180));
              const battu = !record || temps < record;
              if (battu) TV.sauvegarde.record = temps;
              sorties.gagner(gain);
              sorties.annoncer(`${battu ? 'Record' : 'Arrivée'} : ${temps.toFixed(1)} s, +${gain}`);
              sorties.son.bonus();
              etat.phase = 'fini';
              repere.visible = false;
              etat.cible = null;
            } else {
              etat.cible = etat.points[etat.n];
              placerRepere(etat.cible, 0xffc933);
            }
          }
        }
      }
    }

    function panneau() {
      if (mode === 'taxi' && etat) {
        const d = Math.round(distance(sorties.voiture(), etat.cible));
        return etat.phase === 'chercher'
          ? { titre: 'Taxi', texte: `Va chercher le client, ${d} m. Arrête-toi dans le cercle vert.`, chrono: '' }
          : { titre: 'Taxi', texte: `Dépose le client, ${d} m. Arrête-toi dans le cercle bleu.`, chrono: `${Math.ceil(etat.temps)} s` };
      }
      if (mode === 'course' && etat) {
        if (etat.phase === 'fini') return { titre: 'Contre-la-montre', texte: 'Terminé. Touche le menu pour recommencer.', chrono: `${etat.chrono.toFixed(1)} s` };
        const record = TV.sauvegarde.record ? ` Record : ${TV.sauvegarde.record.toFixed(1)} s.` : '';
        return { titre: 'Contre-la-montre', texte: `Passage ${etat.n + 1} sur ${etat.points.length}.${record}`, chrono: `${etat.chrono.toFixed(1)} s` };
      }
      return { titre: 'Balade libre', texte: 'Ramasse les pièces. Les tremplins orange sont sur la carte.', chrono: '' };
    }

    return {
      demarrer,
      maj,
      panneau,
      bloquee,
      pieces: lieux,
      attente,
      cible: () => (etat ? etat.cible : null),
      etat: () => etat,
    };
  };
})();
