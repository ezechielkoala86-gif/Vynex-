# Avancement

| Partie | État |
| --- | --- |
| Inscription par numéro et code SMS | Terminée. Twilio est à l'essai : seuls les numéros déclarés reçoivent un code |
| Messages, fichiers, vocaux, sondages, vue unique, position en direct, listes de diffusion | Terminés |
| Groupes, liens d'invitation, communautés, canaux, stories, contacts, QR code | Terminés |
| Appels audio et vidéo, double appel, petite fenêtre, partage d'écran | Terminés |
| Vynex AI : questions, images, traduction, mode vocal en direct | Terminé |
| Alertes, app fermée | Terminées |
| Neuf langues, dont l'arabe de droite à gauche | Terminées. Traductions non relues par des personnes dont c'est la langue |
| Règles, signalement avec copie, modération, ménage du serveur | Terminés. Il faut une personne qui traite les signalements |
| Vynex Plus | Affiché. Paiement non relié |
| Chiffrement de bout en bout des discussions privées et des groupes | Terminé, à activer discussion par discussion. Non relu par un spécialiste de la sécurité |
| Chiffrement de bout en bout des appels | Pas encore fait, et dit clairement dans l'app |
| iPhone, ordinateur | Pas commencés |

## À faire par le responsable
- Compte Twilio payant (codes SMS pour tout le monde), offre payante de Supabase, compte Google Play et ses 12 testeurs.
- Adresse de contact des règles, et publication de ces règles sur une page web.
- Nommer la personne qui modère (rôle `moderator`).

## Choix à connaître
- Âge minimum 13 ans. Avant 18 ans, seuls les amis peuvent contacter la personne, et elle n'apparaît qu'avec son identifiant exact. L'âge est déclaré, pas vérifié.
- Par défaut, seuls les amis peuvent écrire et appeler.
- Une discussion n'est chiffrée de bout en bout qu'une fois activée. Pour les autres, et pour les appels, stories, canaux, communautés et l'IA, la personne qui gère Supabase peut techniquement lire. Ne jamais écrire le contraire.
- Une personne qui perd son téléphone sans code de récupération perd ses anciens messages chiffrés. Personne ne peut les rouvrir, pas même le responsable.
- La taille maximale des fichiers est de 50 Mo, la limite de l'offre gratuite de Supabase.
- Un abonnement vendu dans une app installée depuis Google Play doit passer par le paiement de Google.
- Ordre de mise en ligne : migration, puis fonction `serveur`, puis l'app.
