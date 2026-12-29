/** Textes venus de la base et du serveur, toujours en français : refus, contenu des offres, modèles IA. Ici, le « vous » là où la base tutoyait. */
const VOUS: Record<string, string> = {
  "cette personne n'accepte pas tes appels": "cette personne n'accepte pas vos appels", "cette personne n'accepte pas tes messages": "cette personne n'accepte pas vos messages", "rejoins d'abord l'appel": "rejoignez d'abord l'appel", "trop d'appels, patiente un instant": "trop d'appels, patientez un instant", 'trop de messages, patiente un instant': 'trop de messages, patientez un instant',
};
/** Textes des alertes, montrés par Android quand l'app est fermée. {0} : un nom. */
export const ALERTES = [
  "Nouveau message", "Nouvelle publication", "Photo", "Vidéo", "Message vocal", "Position", "Sondage", "Autocollant", "Document", "Contact", "Message", "Messages", "Vous", "Votre réponse", "Répondre", "Refuser", "Accepter", "Rappeler", "Raccrocher", "Appel vidéo entrant", "Appel audio entrant", "Appel vidéo manqué", "Appel audio manqué", "Appel vidéo en cours", "Appel audio en cours", "Appels", "Appels audio", "Appels vidéo", "Appels manqués", "Appel en cours", "Appels, sonnerie du téléphone", "Messages, son du téléphone", "Messages, vibration seule", "Messages sans son", "Goutte", "Cristal", "Éclat", "Carillon", "Classique", "Douce", "veut devenir votre ami", "a accepté votre demande", "Nouvelle connexion à votre compte", "Si ce n'est pas vous, ouvrez Vynex et déconnectez cet appareil.", "Sécurité de votre compte", "La double authentification est activée.", "La double authentification a été désactivée.", "Votre numéro de téléphone a été changé.", "Un réglage de sécurité a changé.", "Les alertes marchent sur ce téléphone.", "vous a ajouté au groupe « {0} »", "vous a nommé administrateur du canal « {0} »",
];
/** Texte venu de la base ou du serveur, dans la langue de l'app (traductions : outils/langues, partie « serveur »). Inconnu : rendu tel quel. */
export const dit = (m: string): string => (globalThis.__l ? globalThis.__d(m) : VOUS[m]) ?? m;
/** Mot attendu par le serveur pour effacer un compte, quelle que soit la langue de l'app. */
export const CONFIRMER = 'SUPPRIMER';
/** Motifs d'un signalement, enregistrés en français quelle que soit la langue de l'app : la modération lit toujours la même chose. À l'écran : dit(motif). */
export const DANGER = "Mise en danger d'un enfant";
export const MOTIFS = ['Contenu indésirable', 'Harcèlement', 'Faux compte', 'Contenu choquant', DANGER, 'Autre'];
export const MOTIFS_IA = ['Choquante ou violente', 'Sexuelle', 'Haineuse', 'Dangereuse', 'Fausse', 'Autre'];
