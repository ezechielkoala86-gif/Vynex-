# Avancement

| Partie | État |
| --- | --- |
| Inscription, connexion | Terminée. SMS : à relier à de bonnes clés Twilio |
| Messagerie, fichiers, vocaux, sondages | Terminée |
| Groupes, communautés, stories, contacts, QR code | Terminée |
| Profil, réglages, confidentialité, administration | Terminée |
| Appels audio et vidéo | Terminés, inactifs sans les secrets LiveKit |
| Vynex AI | Terminé, inactif sans le secret OpenAI |
| Offres | Affichées. Aucun paiement relié |

Pas encore faits, et signalés comme tels dans l'app : double authentification, alertes de connexion, salons vocaux, autres langues, paiement, notifications quand l'app est fermée (Firebase).

Essais : deux comptes simulés, avec une vraie base PostgreSQL et la vraie fonction serveur. Pas encore essayé avec deux vrais téléphones.

## Choix à connaître
- Âge minimum 13 ans. Avant 18 ans, seuls les amis peuvent contacter la personne, et elle n'apparaît qu'avec son identifiant exact. L'âge est déclaré, pas vérifié.
- Par défaut, seuls les amis peuvent écrire et appeler.
- Les messages ne sont **pas** chiffrés de bout en bout : la personne qui gère Supabase peut techniquement les lire. À traiter avec une bibliothèque reconnue avant de le promettre.
- La taille maximale des fichiers est de 50 Mo, la limite de l'offre gratuite de Supabase.
- Un abonnement vendu dans l'app doit passer par Google Play et l'App Store.
- Version ordinateur (React) : à créer.
