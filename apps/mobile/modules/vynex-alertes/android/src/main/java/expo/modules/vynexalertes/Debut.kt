package expo.modules.vynexalertes

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri

/** Android l'appelle au tout début, avant que l'app n'ouvre sa première liaison. Ne contient et ne partage aucune donnée. */
class Debut : ContentProvider() {
  override fun onCreate(): Boolean {
    context?.let {
      Langue.direction(it)
      Reseau.prepare(it)
    }
    return true
  }

  override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null

  override fun getType(uri: Uri): String? = null

  override fun insert(uri: Uri, values: ContentValues?): Uri? = null

  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}
