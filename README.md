# Vynex

Messagerie pour Android : messages, vocaux, photos, groupes, canaux, stories, appels audio et vidéo, assistant IA. En français et en anglais.

## Contenu

- `apps/mobile` : l'application (Expo, React Native, TypeScript) et ses modules Android en Kotlin (`modules/`).
- `supabase/migrations` : la base PostgreSQL, ses règles d'accès et ses fonctions.
- `supabase/functions/serveur` : le serveur (IA, appels, alertes, suppression de compte). Les clés privées n'existent que là.
- `supabase/tests` : essais de la base.
- `.github/workflows/android.yml` : construit l'APK à chaque envoi sur `main` et le publie dans les versions du dépôt.

## Règles

- Aucune clé privée dans l'application ni dans ce dépôt. `apps/mobile/.env.example` contient seulement des valeurs publiques ; les secrets sont dans Supabase, Edge Functions, Secrets.
- Le code s'écrit avec les textes français. La version anglaise est dans `apps/mobile/outils/en.json` ; un texte absent de ce fichier reste en français.
- Les messages ne sont pas chiffrés de bout en bout : ne jamais l'écrire dans l'app.
- L'app doit répondre tout de suite sur un téléphone modeste. Une icône est une lettre d'une police (`outils/icones.py`), jamais un dessin SVG. Un panneau s'ouvre dans l'app (`src/core/layer.tsx`), pas dans une fenêtre `Modal`. Une ligne de liste ne se redessine que si elle change (`src/core/same.ts`, `src/core/seen.ts`).
- Un message s'affiche avant que son fichier soit prêt (`wait` dans `src/features/messages/outbox.ts`) : le vocal ou la photo se termine derrière, puis part.
- Le mode vocal de l'IA est une liaison directe entre le téléphone et OpenAI (WebRTC, `src/features/ai/oral.ts`). Le serveur la règle (route `ai/direct`) et garde la clé. Les règles de la discussion sont dans `oralPlan.ts`, testées seules. Si la liaison est impossible, `Relay.tsx` prend la suite : enregistrer, envoyer, lire la réponse. Rien n'est écrit ni gardé, sauf si la personne active « Garder le texte ».

## Vérifier

```
cd apps/mobile && npm ci && npm run verif && npm test
```
