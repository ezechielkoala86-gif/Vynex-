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

## Version 1.3.0 : nouvelle interface
- Identité sombre violette, 5 onglets (Accueil, Amis, Vynex AI, Explorer, Profil), connexion par e-mail et mot de passe.
- Navigation conservée (React Navigation) au lieu d'Expo Router, pour ne pas modifier l'architecture existante.
- Vynex AI : réponses progressives, Markdown, images, PDF, dictée, mode vocal, choix du modèle.
- Communautés publiques, salons vocaux, suggestions d'amis, appareils connectés, double authentification imposée par la base.
- Ordre de mise en ligne : migration 0011, puis fonction `serveur`, puis l'app.
- À configurer : SMTP (e-mails), Firebase (alertes app fermée), prix de Vynex Plus (table `plans`).
