# Vynex

| Dossier | Rôle |
| --- | --- |
| `apps/mobile` | Application Android (Expo, TypeScript, Kotlin) |
| `supabase/functions/serveur` | Serveur : appels, Vynex AI, suppression de compte |
| `apps/api` | Ancien serveur, plus utilisé |
| `supabase/migrations` | Base de données : fichiers à exécuter dans l’ordre |
| `supabase/tests` | Tests de sécurité de la base |

Le code est rangé par fonction (`features/auth`, `features/calls`…). La base vérifie elle-même les droits : même une app modifiée ne peut pas lire les messages des autres.

## Installation

### 1. Supabase
**Projet « Vynex » (Paris) : les étapes 1 et 2 sont déjà faites**, et `apps/mobile/.env` contient déjà son adresse et sa clé publique.

1. Crée un projet **neuf** sur supabase.com. N'utilise pas un projet où `0001_appels.sql` de l'ancien zip a été exécuté.
2. Dans SQL Editor, exécute les fichiers de `supabase/migrations`, dans l'ordre de leur numéro.
3. Authentication > Providers > Phone : active le téléphone et relie Twilio Verify, payant à l'envoi. L'app n'accepte que les numéros.
4. Active l'extension pg_cron, puis : `select cron.schedule('vynex-messages-temporaires', '*/15 * * * *', 'select public.purge_expired_messages()');` (déjà fait pour le projet Vynex).

### 2. LiveKit
Crée un projet sur livekit.io et note l'URL, la clé et le secret.

### 3. Serveur
`npx supabase functions deploy serveur`, déjà fait pour le projet Vynex. Ajoute ensuite les secrets dans Supabase > Edge Functions > Secrets :
- Appels : `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
- Alertes app fermée : `FIREBASE_SERVICE_ACCOUNT` (le fichier JSON entier), et `google-services.json` dans `apps/mobile`
- Vynex AI : `OPENAI_API_KEY`, et au choix `OPENAI_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `OPENAI_REALTIME_MODEL` (mode vocal, `gpt-realtime-2.1-mini` si rien n'est mis). `VYNEX_DIRECT` à `non` coupe la discussion en direct : l'app garde l'ancien mode vocal

### 4. Application
```
cd apps/mobile
cp .env.example .env     # déjà rempli pour le projet Vynex
npm install
npx eas-cli init         # remplace A_REMPLACER dans app.json
npx eas-cli build --profile development --platform android
npx expo start --dev-client
```
Notifications Android : place `google-services.json` (Firebase) dans `apps/mobile` et ajoute la clé FCM V1 dans EAS.
Une app publiée exige un serveur en `https`.

## Tests
```
cd supabase/tests && npm install && npm test
cd apps/mobile && npm test && npm run verif
```

## Secrets
Les clés LiveKit, OpenAI et ElevenLabs (ELEVENLABS_API_KEY) restent dans les secrets Supabase. Ne les mets jamais dans l'app, ni dans une discussion.
