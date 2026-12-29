// Réglages de la ville et petits outils partagés par tous les fichiers.
'use strict';

const TV = (window.TV = {});

// La ville est une grille de N × N pâtés de maisons séparés par des rues (mètres).
TV.PLAN = { N: 6, BLOC: 44, ROUTE: 14 };
TV.PAS = TV.PLAN.BLOC + TV.PLAN.ROUTE;
TV.DEMI = (TV.PLAN.N * TV.PAS) / 2;
TV.LIMITE = TV.DEMI + TV.PLAN.ROUTE / 2 + 9; // barrière au bord de l'île
TV.routes = Array.from({ length: TV.PLAN.N + 1 }, (_, i) => -TV.DEMI + i * TV.PAS);
TV.centreBloc = (i) => -TV.DEMI + TV.PAS * (i + 0.5);
TV.VOIE = 3.4; // distance entre le milieu de la rue et le milieu d'une voie

TV.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
TV.distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Hasard reproductible : la ville est la même à chaque partie.
TV.hasard = (graine) => () => {
  graine = (graine + 0x6d2b79f5) | 0;
  let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
TV.choix = (r, liste) => liste[Math.floor(r() * liste.length)];

// Ce qui est gardé sur l'appareil entre deux parties.
const CLE = 'turbo-ville-v1';
TV.sauvegarde = {
  argent: 0,
  garage: ['puce'],
  voiture: 'puce',
  couleur: '#e8392b',
  record: null,
  nuit: false,
  muet: false,
};
try {
  Object.assign(TV.sauvegarde, JSON.parse(localStorage.getItem(CLE) || '{}'));
} catch (e) {
  // Stockage refusé : on joue sans garder la progression.
}
TV.sauver = () => {
  try {
    localStorage.setItem(CLE, JSON.stringify(TV.sauvegarde));
  } catch (e) {
    // Stockage refusé ou plein.
  }
};
