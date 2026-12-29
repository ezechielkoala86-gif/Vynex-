package expo.modules.vynexalertes

import android.content.Context

/** Textes des alertes en anglais, quand la personne a choisi cette langue dans Vynex. Un texte inconnu reste en français. */
internal object Langue {
  private val EN = mapOf(
    "Nouveau message" to "New message",
    "Nouvelle publication" to "New post",
    "Photo" to "Photo",
    "Vidéo" to "Video",
    "Message vocal" to "Voice message",
    "Position" to "Location",
    "Sondage" to "Poll",
    "Autocollant" to "Sticker",
    "Vous" to "You",
    "Votre réponse" to "Your reply",
    "Répondre" to "Reply",
    "Refuser" to "Decline",
    "Accepter" to "Accept",
    "Rappeler" to "Call back",
    "Raccrocher" to "Hang up",
    "Appel vidéo entrant" to "Incoming video call",
    "Appel audio entrant" to "Incoming audio call",
    "Appel vidéo manqué" to "Missed video call",
    "Appel audio manqué" to "Missed audio call",
    "Appel vidéo en cours" to "Video call in progress",
    "Appel audio en cours" to "Audio call in progress",
    "Appels" to "Calls",
    "Appels audio" to "Audio calls",
    "Appels vidéo" to "Video calls",
    "Appels manqués" to "Missed calls",
    "Appel en cours" to "Call in progress",
    "Appels, sonnerie du téléphone" to "Calls, phone ringtone",
    "Messages, son du téléphone" to "Messages, phone sound",
    "Messages, vibration seule" to "Messages, vibration only",
    "Messages sans son" to "Messages without sound",
    "Goutte" to "Drop",
    "Cristal" to "Crystal",
    "Éclat" to "Spark",
    "Carillon" to "Chimes",
    "Classique" to "Classic",
    "Douce" to "Soft",
    "veut devenir votre ami" to "wants to be your friend",
    "a accepté votre demande" to "accepted your request",
    "Nouvelle connexion à votre compte" to "New login to your account",
    "Si ce n'est pas vous, ouvrez Vynex et déconnectez cet appareil." to "If this wasn't you, open Vynex and log out that device.",
    "Sécurité de votre compte" to "Your account security",
    "La double authentification est activée." to "Two-step verification is on.",
    "La double authentification a été désactivée." to "Two-step verification was turned off.",
    "Votre numéro de téléphone a été changé." to "Your phone number was changed.",
    "Un réglage de sécurité a changé." to "A security setting changed.",
    "Les alertes marchent sur ce téléphone." to "Alerts work on this phone.",
  )

  /** Textes qui contiennent un nom. */
  private val NOMS = listOf(
    "vous a ajouté au groupe « " to "added you to the group “",
    "vous a nommé administrateur du canal « " to "made you an administrator of the channel “",
  )

  fun tr(c: Context, s: String): String {
    if (Alerts.prefs(c).getString("lang", "fr") != "en") return s
    EN[s]?.let { return it }
    for ((fr, en) in NOMS) if (s.startsWith(fr) && s.endsWith(" »")) return en + s.removePrefix(fr).removeSuffix(" »") + "”"
    return s
  }
}
