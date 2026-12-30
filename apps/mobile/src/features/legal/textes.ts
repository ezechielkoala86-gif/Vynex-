/**
 * Textes officiels de Vynex : confidentialité, conditions, sécurité des enfants, suppression du compte.
 * Affichés dans l'app et publiés tels quels sur le web (outils/pages.js). Écrits en français et en anglais ; les autres langues voient l'anglais.
 * À relire à chaque changement de l'app : tout ce qui est écrit ici doit être vrai.
 */
export const DATE = { fr: '29 décembre 2026', en: 'December 29, 2026' };
/** Qui répond. L'adresse e-mail reste vide tant que le responsable ne l'a pas choisie : les textes renvoient alors vers l'app. */
export const CONTACT = { nom: 'Vynex', email: '' };
export type Page = { titre: string; intro: string; parts: [string, string[]][] };
export type Cle = 'confidentialite' | 'conditions' | 'enfants' | 'suppression';

const ecrire = { fr: ['Dans l\'app : Réglages, Centre d\'aide, Signaler un problème.', ...(CONTACT.email ? [`Par e-mail : ${CONTACT.email}`] : [])], en: ['In the app: Settings, Help center, Report a problem.', ...(CONTACT.email ? [`By e-mail: ${CONTACT.email}`] : [])] };

export const LEGAL: Record<Cle, { fr: Page; en: Page }> = {
  confidentialite: {
    fr: {
      titre: 'Politique de confidentialité',
      intro: 'Vynex est une messagerie. Cette page dit quelles informations nous utilisons, pourquoi, qui les reçoit et comment les effacer. Vynex n\'affiche pas de publicité et ne vend aucune information.',
      parts: [
        ['Ce que vous nous donnez', [
          'Votre numéro de téléphone crée votre compte et sert à vous reconnecter. Les autres ne le voient que si vous le décidez.',
          'Votre nom, votre @identifiant, votre photo, votre biographie et votre statut sont visibles selon vos réglages.',
          'Votre date de naissance sert à vérifier l\'âge minimum et à protéger les mineurs. Elle n\'est montrée à personne.',
          'Vos messages, photos, vidéos, vocaux, documents, stories, réactions et votes sont gardés sur notre serveur pour vous être livrés et rester disponibles sur vos appareils. Ceux d\'une discussion chiffrée de bout en bout y sont gardés fermés : nous ne pouvons pas les lire.',
          'Votre position est utilisée seulement quand vous l\'envoyez, ou pendant la durée que vous choisissez pour un partage en direct.',
          'Si vous autorisez votre répertoire, ses numéros sont comparés aux comptes Vynex, puis oubliés. Les noms de vos contacts restent sur votre téléphone.',
        ]],
        ['Ce qui est enregistré par l\'app', [
          'Les appareils connectés à votre compte et la date de chaque connexion, pour vous prévenir si quelqu\'un d\'autre entre.',
          'La liste de vos appels : avec qui, quand, et si l\'appel a abouti. Le son et l\'image ne sont jamais enregistrés.',
          'Votre présence en ligne et votre dernière connexion, montrées selon vos réglages.',
          'Un rapport technique quand l\'app se ferme ou ralentit : modèle du téléphone, cause, durées. Il ne contient aucun message et s\'efface après 30 jours.',
          'Votre adresse internet (IP) apparaît dans les journaux de sécurité de notre hébergeur.',
        ]],
        ['Qui reçoit quoi', [
          'Supabase héberge la base et les fichiers, sur des serveurs situés à Paris.',
          'Twilio reçoit votre numéro pour vous envoyer le code par SMS.',
          'LiveKit fait passer le son et l\'image des appels.',
          'Google (Firebase) transmet le signal qui réveille votre téléphone, sans le texte du message.',
          'OpenAI reçoit ce que vous envoyez vous-même à Vynex AI : vos questions, vos fichiers, les textes à traduire ou à résumer, et votre voix en mode vocal.',
          'Pour répondre avec des informations récentes, OpenAI peut faire une recherche sur internet à partir de votre question.',
          'ElevenLabs reçoit la réponse de l\'IA que vous faites lire, si la voix naturelle est active.',
          'Ces services traitent ces informations pour notre compte, selon leurs propres règles, parfois hors de votre pays, notamment aux États-Unis. Personne d\'autre ne les reçoit, sauf si la loi nous y oblige.',
        ]],
        ['Vos messages sont-ils chiffrés ?', [
          'Tous les échanges avec Vynex passent par une connexion chiffrée.',
          'Une discussion privée ou un groupe peut aussi être chiffré de bout en bout : touchez son nom, puis Chiffrement. Ses nouveaux messages et ses fichiers sont alors fermés sur votre téléphone et ouverts seulement sur ceux de ses membres. Nous ne pouvons pas les lire.',
          'Même chiffrée, une discussion laisse voir au serveur qui écrit à qui, à quelle heure, la taille des fichiers, les réactions et les votes.',
          'Ne sont pas chiffrés de bout en bout : les discussions où ce n\'est pas activé, les messages envoyés avant, les appels, les stories, les canaux, les communautés et Vynex AI. Le responsable du serveur pourrait techniquement y accéder. Nous ne les lisons pas.',
          'Traduire, résumer ou transcrire envoie le texte ou le vocal concerné à OpenAI, seulement quand vous le demandez ou tant que vous laissez la traduction automatique active dans une discussion.',
          'Si vous créez un code de récupération, une copie de vos clés est gardée sur le serveur, fermée par ce code. Nous ne connaissons pas ce code et ne pouvons pas vous le redonner.',
          'Quand une personne signale un message, elle peut en joindre une copie : seul ce contenu est alors montré à la modération.',
        ]],
        ['Combien de temps', [
          'Vos messages restent jusqu\'à ce que vous les supprimiez. « Supprimer pour tous » efface le contenu aussitôt, et les fichiers dans les jours qui suivent.',
          'Les messages temporaires s\'effacent à la fin du délai choisi, les stories après 24 heures, les photos à vue unique après leur ouverture.',
          'Quand vous supprimez votre compte, votre profil, vos messages, vos fichiers, vos stories et vos conversations avec l\'IA sont effacés. La trace d\'un paiement est gardée sans votre nom.',
        ]],
        ['Vos droits', [
          'Voir et corriger vos informations : Réglages, puis votre profil.',
          'Recevoir une copie de vos données : Réglages, Mon compte, Exporter mes données.',
          'Tout effacer : Réglages, Mon compte, Supprimer mon compte.',
          'Retirer une autorisation (répertoire, photos, position, micro) : dans les réglages du téléphone. Couper la traduction par IA : Réglages, Confidentialité.',
          'Vous pouvez aussi saisir l\'autorité de protection des données de votre pays.',
        ]],
        ['Enfants', [
          'Vynex est réservé aux personnes de 13 ans et plus. Avant 18 ans, seuls les amis acceptés peuvent écrire ou appeler, et le compte n\'est jamais proposé à des inconnus.',
        ]],
        ['Nous écrire', ecrire.fr],
        ['Changements', ['Si cette page change de façon importante, nous le dirons dans l\'app avant que le changement s\'applique.']],
      ],
    },
    en: {
      titre: 'Privacy policy',
      intro: 'Vynex is a messaging app. This page says what information we use, why, who receives it and how to erase it. Vynex shows no ads and sells no information.',
      parts: [
        ['What you give us', [
          'Your phone number creates your account and lets you log back in. Others only see it if you decide so.',
          'Your name, @username, photo, bio and status are visible according to your settings.',
          'Your date of birth is used to check the minimum age and to protect minors. It is shown to nobody.',
          'Your messages, photos, videos, voice messages, documents, stories, reactions and votes are kept on our server so they can be delivered to you and stay available on your devices. Those of an end-to-end encrypted chat are kept locked there: we cannot read them.',
          'Your location is used only when you send it, or for the time you choose when sharing it live.',
          'If you allow your phone book, its numbers are compared with Vynex accounts, then forgotten. Your contacts\' names stay on your phone.',
        ]],
        ['What the app records', [
          'The devices connected to your account and the date of each login, to warn you if someone else gets in.',
          'Your list of calls: with whom, when, and whether the call was answered. Sound and picture are never recorded.',
          'Your online presence and last connection, shown according to your settings.',
          'A technical report when the app closes or slows down: phone model, cause, durations. It contains no message and is erased after 30 days.',
          'Your internet (IP) address appears in our host\'s security logs.',
        ]],
        ['Who receives what', [
          'Supabase hosts the database and the files, on servers located in Paris.',
          'Twilio receives your number to send you the code by SMS.',
          'LiveKit carries the sound and picture of calls.',
          'Google (Firebase) passes the signal that wakes your phone, without the text of the message.',
          'OpenAI receives what you send to Vynex AI yourself: your questions, your files, the texts to translate or summarize, and your voice in voice mode.',
          'To answer with recent information, OpenAI may run a web search based on your question.',
          'ElevenLabs receives the AI answer you have read aloud, if the natural voice is active.',
          'These services process this information for us, under their own rules, sometimes outside your country, notably in the United States. Nobody else receives it, unless the law requires us to.',
        ]],
        ['Are your messages encrypted?', [
          'All exchanges with Vynex go through an encrypted connection.',
          'A private chat or a group can also be end-to-end encrypted: tap its name, then Encryption. Its new messages and files are then locked on your phone and opened only on those of its members. We cannot read them.',
          'Even when a chat is encrypted, the server sees who writes to whom, when, the size of files, reactions and votes.',
          'Not end-to-end encrypted: chats where it is not turned on, messages sent before, calls, stories, channels, communities and Vynex AI. The person who runs the server could technically access them. We do not read them.',
          'Translating, summarizing or transcribing sends the text or voice message concerned to OpenAI, only when you ask for it or while you leave automatic translation on in a chat.',
          'If you create a recovery code, a copy of your keys is kept on the server, locked by that code. We do not know this code and cannot give it back to you.',
          'When someone reports a message, they can attach a copy of it: only that content is then shown to moderation.',
        ]],
        ['For how long', [
          'Your messages stay until you delete them. “Delete for everyone” erases the content right away, and the files within the following days.',
          'Disappearing messages are erased when the chosen time is up, stories after 24 hours, view-once photos after they are opened.',
          'When you delete your account, your profile, messages, files, stories and AI conversations are erased. The trace of a payment is kept without your name.',
        ]],
        ['Your rights', [
          'See and correct your information: Settings, then your profile.',
          'Get a copy of your data: Settings, My account, Export my data.',
          'Erase everything: Settings, My account, Delete my account.',
          'Withdraw a permission (contacts, photos, location, microphone): in your phone settings. Turn off AI translation: Settings, Privacy.',
          'You can also contact the data protection authority of your country.',
        ]],
        ['Children', [
          'Vynex is for people aged 13 and over. Under 18, only accepted friends can write or call, and the account is never suggested to strangers.',
        ]],
        ['Contact us', ecrire.en],
        ['Changes', ['If this page changes in an important way, we will say so in the app before the change applies.']],
      ],
    },
  },
  conditions: {
    fr: {
      titre: 'Conditions d\'utilisation',
      intro: 'En utilisant Vynex, vous acceptez ces règles. Elles sont courtes pour être lues.',
      parts: [
        ['Votre compte', [
          'Vous avez au moins 13 ans et vous utilisez votre propre numéro de téléphone.',
          'Le code reçu par SMS est personnel. L\'équipe Vynex ne vous le demandera jamais.',
          'Ne vous faites pas passer pour une autre personne ou une entreprise.',
        ]],
        ['Ce qui est interdit', [
          'Tout contenu qui sexualise ou met en danger un enfant.',
          'Les menaces, le harcèlement, la haine contre une personne ou un groupe, l\'appel à la violence ou au terrorisme.',
          'Les images intimes d\'une personne sans son accord.',
          'Les arnaques, les faux comptes, les messages envoyés en masse et la vente de produits illégaux.',
          'Les virus, et toute tentative d\'entrer dans le compte d\'un autre ou de perturber le service.',
          'Le contenu d\'autrui partagé sans en avoir le droit.',
          'L\'utilisation de l\'IA pour créer l\'un de ces contenus.',
        ]],
        ['Signaler, et ce que nous faisons', [
          'Un message, une story, un profil, un canal, une communauté ou une réponse de l\'IA se signale avec « Signaler ». La personne ne sait pas que c\'est vous.',
          'Nous pouvons retirer un contenu, suspendre un compte ou le fermer, et prévenir les autorités quand la loi l\'exige.',
          'Si vous pensez qu\'une décision est une erreur, écrivez-nous : nous la relirons.',
        ]],
        ['Vos contenus', ['Ce que vous écrivez et envoyez reste à vous. Vous nous autorisez seulement à le garder et à le transmettre aux personnes que vous avez choisies, pour faire marcher le service.']],
        ['Vynex AI', ['L\'IA peut se tromper. Vérifiez ce qui compte, surtout pour la santé, l\'argent et le droit. Une image créée par l\'IA ne doit pas servir à tromper quelqu\'un.']],
        ['Appels', ['Vynex ne permet pas d\'appeler les secours. En cas d\'urgence, utilisez le téléphone.']],
        ['Vynex Plus', ['L\'abonnement est facultatif. Son prix et ce qu\'il contient sont affichés avant de payer. Si une fonction promise ne marche pas, écrivez-nous.']],
        ['Le service', [
          'Vynex est en cours de développement : l\'app peut changer, ralentir ou s\'arrêter un moment. Gardez une copie de ce qui est important.',
          'Vous pouvez partir à tout moment en supprimant votre compte.',
          'Si ces règles changent de façon importante, nous le dirons dans l\'app avant.',
        ]],
        ['Nous écrire', ecrire.fr],
      ],
    },
    en: {
      titre: 'Terms of use',
      intro: 'By using Vynex, you accept these rules. They are short so that you can read them.',
      parts: [
        ['Your account', [
          'You are at least 13 and you use your own phone number.',
          'The code received by SMS is personal. The Vynex team will never ask you for it.',
          'Do not pretend to be another person or a company.',
        ]],
        ['What is forbidden', [
          'Any content that sexualizes or endangers a child.',
          'Threats, harassment, hatred against a person or a group, calls for violence or terrorism.',
          'Intimate images of a person without their consent.',
          'Scams, fake accounts, bulk messages and the sale of illegal products.',
          'Viruses, and any attempt to enter someone else\'s account or to disrupt the service.',
          'Other people\'s content shared without the right to do so.',
          'Using the AI to create any of this content.',
        ]],
        ['Reporting, and what we do', [
          'A message, a story, a profile, a channel, a community or an AI answer can be reported with “Report”. The person does not know it was you.',
          'We can remove content, suspend an account or close it, and inform the authorities when the law requires it.',
          'If you think a decision is a mistake, write to us: we will review it.',
        ]],
        ['Your content', ['What you write and send remains yours. You only allow us to keep it and pass it on to the people you chose, so that the service works.']],
        ['Vynex AI', ['The AI can be wrong. Check what matters, especially about health, money and law. An image created by the AI must not be used to deceive anyone.']],
        ['Calls', ['Vynex cannot call emergency services. In an emergency, use the telephone.']],
        ['Vynex Plus', ['The subscription is optional. Its price and what it includes are shown before you pay. If a promised feature does not work, write to us.']],
        ['The service', [
          'Vynex is under development: the app may change, slow down or stop for a while. Keep a copy of what is important.',
          'You can leave at any time by deleting your account.',
          'If these rules change in an important way, we will say so in the app beforehand.',
        ]],
        ['Contact us', ecrire.en],
      ],
    },
  },
  enfants: {
    fr: {
      titre: 'Sécurité des enfants',
      intro: 'Vynex n\'accepte aucune forme d\'abus ou d\'exploitation sexuelle des enfants. Ces règles s\'appliquent partout dans l\'app : messages, groupes, canaux, stories, appels, profils et Vynex AI.',
      parts: [
        ['Ce qui est interdit', [
          'Les images, vidéos, textes ou dessins qui sexualisent un enfant, qu\'ils soient réels ou créés par ordinateur.',
          'Approcher un enfant pour obtenir des images, une rencontre ou des faveurs sexuelles.',
          'Le chantage, la vente, l\'échange ou la recherche de ces contenus, et tout lien qui y mène.',
        ]],
        ['Comment signaler', [
          'Message : appui long, puis Signaler. Profil, story, canal ou communauté : Signaler, dans leur menu. Choisissez « Mise en danger d\'un enfant ».',
          'Si un enfant est en danger maintenant, appelez d\'abord la police ou les secours de votre pays.',
          ...ecrire.fr,
        ]],
        ['Ce que nous faisons', [
          'Ces signalements sont traités avant tous les autres.',
          'Le contenu est retiré et le compte est fermé dès que les faits sont établis.',
          'Les preuves sont conservées et transmises aux autorités compétentes, comme la loi le demande.',
        ]],
        ['Comment les mineurs sont protégés', [
          'Âge minimum : 13 ans.',
          'Avant 18 ans, seuls les amis acceptés peuvent écrire, appeler ou ajouter à un groupe.',
          'Le compte d\'un mineur n\'est jamais proposé à des inconnus et ne se trouve qu\'avec son identifiant exact.',
        ]],
      ],
    },
    en: {
      titre: 'Child safety standards',
      intro: 'Vynex does not accept any form of child sexual abuse or exploitation (CSAE). These standards apply everywhere in the app: messages, groups, channels, stories, calls, profiles and Vynex AI.',
      parts: [
        ['What is forbidden', [
          'Images, videos, texts or drawings that sexualize a child (CSAM), whether real or computer-generated.',
          'Approaching a child to obtain images, a meeting or sexual favours (grooming).',
          'Blackmail, sale, exchange or search of such content, and any link leading to it.',
        ]],
        ['How to report', [
          'Message: long press, then Report. Profile, story, channel or community: Report, in their menu. Choose “A child is in danger”.',
          'If a child is in danger right now, first call the police or the emergency services of your country.',
          ...ecrire.en,
        ]],
        ['What we do', [
          'These reports are handled before all others.',
          'The content is removed and the account is closed as soon as the facts are established.',
          'Evidence is kept and passed on to the competent authorities, as the law requires.',
        ]],
        ['How minors are protected', [
          'Minimum age: 13.',
          'Under 18, only accepted friends can write, call or add to a group.',
          'A minor\'s account is never suggested to strangers and can only be found with its exact username.',
        ]],
      ],
    },
  },
  suppression: {
    fr: {
      titre: 'Supprimer mon compte Vynex',
      intro: 'Vous pouvez effacer votre compte et vos données vous-même, à tout moment.',
      parts: [
        ['Depuis l\'app', ['Ouvrez Réglages, Mon compte, puis Supprimer mon compte.', 'Écrivez le mot demandé pour confirmer. L\'effacement commence aussitôt.']],
        ['Sans l\'app', [CONTACT.email ? `Écrivez à ${CONTACT.email} avec votre numéro de téléphone, au format international. Nous vous enverrons un code par SMS pour vérifier que c'est bien vous, puis nous effacerons le compte.` : 'Une adresse e-mail sera indiquée ici avant la publication sur Google Play.']],
        ['Ce qui est effacé', ['Votre profil, votre numéro, vos photos, vos messages envoyés, vos fichiers, vos stories, votre liste d\'amis et vos conversations avec Vynex AI.']],
        ['Ce qui reste', ['Les messages que les autres vous ont envoyés restent chez eux.', 'La trace d\'un paiement est gardée sans votre nom.', 'Un signalement en cours garde une copie du contenu signalé jusqu\'à sa fermeture.']],
      ],
    },
    en: {
      titre: 'Delete my Vynex account',
      intro: 'You can erase your account and your data yourself, at any time.',
      parts: [
        ['From the app', ['Open Settings, My account, then Delete my account.', 'Type the requested word to confirm. Erasing starts right away.']],
        ['Without the app', [CONTACT.email ? `Write to ${CONTACT.email} with your phone number in international format. We will send you a code by SMS to check that it is really you, then we will erase the account.` : 'An e-mail address will be shown here before publication on Google Play.']],
        ['What is erased', ['Your profile, your number, your photos, the messages you sent, your files, your stories, your friends list and your conversations with Vynex AI.']],
        ['What remains', ['The messages others sent you stay with them.', 'The trace of a payment is kept without your name.', 'An open report keeps a copy of the reported content until it is closed.']],
      ],
    },
  },
};
