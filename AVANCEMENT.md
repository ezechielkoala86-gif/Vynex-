# Avancement

| Phase | État |
| --- | --- |
| 1. Architecture et base de données | Terminée |
| 2. Inscription et connexion | Terminée, à essayer avec un vrai projet Supabase |
| 3. Profils et contacts | Commencée : recherche, demandes d'amitié, photo |
| 4. Messagerie en temps réel | Base prête. Écran simple : texte seulement |
| 5. Fichiers et messages vocaux | Base et stockage prêts, pas d'écran |
| 6. Appels audio et vidéo | Repris du module précédent, reliés au nouveau serveur |
| 7. Stories | Base prête, pas d'écran |
| 8. Groupes et communautés | Base prête, pas d'écran |
| 9. Paramètres | Base prête. Écran : apparence, déconnexion, suppression |
| 10. Vynex AI | Limites par offre prêtes, OpenAI non relié |
| 11. Abonnements | 3 offres modifiables dans la table `plans`, aucun paiement relié |
| 12. Administration | Rôles et signalements prêts, pas d'interface |
| 13. Tests et déploiement | 31 tests automatiques |

## Choix à connaître
- Âge minimum 13 ans. Avant 18 ans, seuls les amis peuvent contacter la personne, et elle n'apparaît qu'avec son identifiant exact. L'âge est déclaré, pas vérifié.
- Par défaut, seuls les amis peuvent écrire et appeler.
- Les messages ne sont **pas** chiffrés de bout en bout : la personne qui gère Supabase peut techniquement les lire. À traiter avec une bibliothèque reconnue avant de le promettre.
- La taille maximale des fichiers est de 100 Mo dans le stockage. Les offres à 1 et 2 Go demanderont une offre Supabase payante (phase 11).
- Un abonnement vendu dans l'app doit passer par Google Play et l'App Store.
- Version ordinateur (React) : à créer pendant la phase 4.
