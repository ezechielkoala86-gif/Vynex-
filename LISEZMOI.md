# Vynex

| Dossier | Rôle |
| --- | --- |
| `apps/mobile` | Application Android et iPhone (Expo, TypeScript) |
| `apps/api` | Serveur NestJS : appels, notifications, export et suppression de compte |
| `supabase/migrations` | Base de données : 8 fichiers à exécuter dans l’ordre |
| `supabase/tests` | Tests de sécurité de la base |

Le code est rangé par fonction (`features/auth`, `features/calls`…). La base vérifie elle-même les droits : même une app modifiée ne peut pas lire les messages des autres.

## Installation

### 1. Supabase
**Projet « Vynex » (Paris) : les étapes 1 et 2 sont déjà faites**, et `apps/mobile/.env` contient déjà son adresse et sa clé publique.

1. Crée un projet **neuf** sur supabase.com. N'utilise pas un projet où `0001_appels.sql` de l'ancien zip a été exécuté.
2. Dans SQL Editor, exécute les fichiers de `supabase/migrations`, de `0001` à `0008`.
3. Authentication > Email Templates : mets `{{ .Token }}` dans « Confirm signup » et « Reset password », pour envoyer un code.
4. Authentication > SMTP : ajoute un service d'e-mail. Celui de Supabase est réservé aux essais.
5. Facultatif, dans Authentication > Providers. Les boutons apparaissent dans l'app seulement si le service est activé :
   - **Google** : identifiants Google Cloud. Ajoute `vynex://auth` dans URL Configuration > Redirect URLs.
   - **Apple** : compte Apple Developer payant.
   - **Téléphone** : un fournisseur de SMS, payant à l'envoi.
6. Database > Cron : planifie `select public.purge_expired_messages()` chaque heure.

### 2. LiveKit
Crée un projet sur livekit.io et note l'URL, la clé et le secret.

### 3. Serveur
```
cd apps/api
cp .env.example .env     # remplis-le
npm install
npm run dev              # puis ouvre http://localhost:3000/health
```
En ligne : le `Dockerfile` fonctionne chez les hébergeurs qui acceptent Docker.

### 4. Application
```
cd apps/mobile
cp .env.example .env     # EXPO_PUBLIC_API_URL = adresse du serveur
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
cd apps/api && npm test
cd apps/mobile && npm test && npm run verif
```

## Secrets
La clé `service_role` et le secret LiveKit restent dans `apps/api/.env`. Ne les mets jamais dans l'app, ni dans une discussion.
