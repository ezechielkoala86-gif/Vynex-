# Vynex

Messagerie pour Android : messages, vocaux, photos, groupes, canaux, stories, appels audio et vidéo, assistant IA. En neuf langues : français, anglais, espagnol, portugais du Brésil, arabe, hindi, indonésien, swahili et haoussa.

## Contenu

- `apps/mobile` : l'application (Expo, React Native, TypeScript) et ses modules Android en Kotlin (`modules/`).
- `supabase/migrations` : la base PostgreSQL, ses règles d'accès et ses fonctions.
- `supabase/functions/serveur` : le serveur (IA, appels, alertes, suppression de compte). Les clés privées n'existent que là.
- `supabase/tests` : essais de la base.
- `.github/workflows/android.yml` : construit l'APK à chaque envoi sur `main` et le publie dans les versions du dépôt.

## Règles

- Aucune clé privée dans l'application ni dans ce dépôt. `apps/mobile/.env.example` contient seulement des valeurs publiques ; les secrets sont dans Supabase, Edge Functions, Secrets.
- Le code s'écrit avec les textes français. Les traductions sont dans `apps/mobile/outils/langues/xx.json` ; après un changement, `npm run langues` refait les tables lues par l'app (`src/core/tables`). Un texte absent d'une langue s'affiche en anglais ; absent partout, il reste en français. `npm test` refuse une langue incomplète.
- Pluriels : `{0} [voto|votos]` ; quatre formes en arabe. L'arabe s'affiche de droite à gauche : une icône qui montre une direction est dans `SENS` (`outils/icones.py`), et l'écran d'appel garde le sens gauche-droite.
- Règles (confidentialité, conditions, protection des enfants, suppression) : `src/features/legal/textes.ts`, à garder vraies quand l'app change. L'adresse de contact y est vide tant que le responsable ne l'a pas choisie.
- La modération ne voit d'une discussion privée que la copie jointe par la personne qui signale (`0026_confiance.sql`).
- Le ménage (`old_files` et `menage.ts`) efface chaque heure les stories finies, les photos à vue unique ouvertes et les fichiers sans message.
- Chiffrement de bout en bout (`0027_chiffrement.sql`) : une discussion privée ou un groupe devient chiffré quand un membre l'active, et le reste pour toujours. Les clés vivent dans le coffre du téléphone (`modules/vynex-alertes/.../vynexcoffre` : `Serrure.kt` les opérations, `Coffre.kt` les règles, `Tiroir.kt` le rangement). `src/core/coffre.web.ts` et `serrure.ts` refont la même chose en JavaScript, seulement pour les essais. Côté app : `src/features/messages/scelle.ts`.
- Une discussion chiffrée n'accepte plus aucun message en clair : `vx.post_message` est la seule porte d'entrée. Une nouvelle sorte de message y passe donc aussi, fermée par `shutMsg`.
- N'écrire « chiffré de bout en bout » que pour ce qui l'est : ni les appels, ni les stories, ni les canaux, ni les communautés, ni l'IA, ni les messages d'avant l'activation.
- `update vx.adresse set e2e_auto = true` chiffre d'elles-mêmes les discussions dont tous les membres ont la bonne version. À faire après un essai sur de vrais téléphones, avec le texte de `guide.ts` et de `textes.ts` remis à jour.
- L'app doit répondre tout de suite sur un téléphone modeste. Une icône est une lettre d'une police (`outils/icones.py`), jamais un dessin SVG. Un panneau s'ouvre dans l'app (`src/core/layer.tsx`), pas dans une fenêtre `Modal`. Une ligne de liste ne se redessine que si elle change (`src/core/same.ts`, `src/core/seen.ts`).
- Un message s'affiche avant que son fichier soit prêt (`wait` dans `src/features/messages/outbox.ts`) : le vocal ou la photo se termine derrière, puis part.
- Le mode vocal de l'IA est une liaison directe entre le téléphone et OpenAI (WebRTC, `src/features/ai/oral.ts`). Le serveur la règle (route `ai/direct`) et garde la clé. Les règles de la discussion sont dans `oralPlan.ts`, testées seules. Si la liaison est impossible, `Relay.tsx` prend la suite : enregistrer, envoyer, lire la réponse. Rien n'est écrit ni gardé, sauf si la personne active « Garder le texte ».

## Vérifier

```
cd apps/mobile && npm ci && npm run verif && npm test
```
