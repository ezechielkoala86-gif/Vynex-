package expo.modules.vynexalertes

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.util.Log
import com.facebook.react.modules.network.OkHttpClientProvider
import java.util.WeakHashMap
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import okhttp3.Call
import okhttp3.Connection
import okhttp3.ConnectionPool
import okhttp3.Dispatcher
import okhttp3.EventListener
import org.json.JSONObject

/** Connexion du téléphone : à quoi il est relié, et des liaisons qui ne restent pas bloquées quand le réseau est mauvais. */
internal object Reseau {
  private val pools = WeakHashMap<ConnectionPool, Boolean>()
  private val links = WeakHashMap<Connection, Boolean>()
  private var prepared = false
  private var watching = false
  private var current: Network? = null
  private var valid = false
  @Volatile var listener: ((String) -> Unit)? = null

  /**
   * Réglages posés avant la première demande de l'app. D'origine, Android n'ouvre que cinq demandes à la fois vers un même serveur,
   * attend sans limite une liaison qui ne s'ouvre pas, et garde cinq minutes une liaison peut-être morte.
   */
  @Synchronized
  fun prepare(c: Context) {
    if (prepared) return
    prepared = true
    val app = c.applicationContext ?: c
    try {
      OkHttpClientProvider.setOkHttpClientFactory {
        val pool = ConnectionPool(5, 100, TimeUnit.SECONDS)
        synchronized(pools) { pools[pool] = true }
        OkHttpClientProvider.createClientBuilder(app)
          .dispatcher(Dispatcher().apply { maxRequestsPerHost = 16 })
          .connectionPool(pool)
          .connectTimeout(12, TimeUnit.SECONDS)
          .eventListenerFactory { Follow }
          .build()
      }
    } catch (e: Throwable) {
      Log.w("VynexReseau", "Réglages d'origine gardés", e)
    }
  }

  /** Retient les liaisons utilisées, sans les garder en mémoire. */
  private object Follow : EventListener() {
    override fun connectionAcquired(call: Call, connection: Connection) {
      synchronized(links) { links[connection] = true }
    }
  }

  /**
   * Une demande est restée sans réponse : les liaisons inoccupées sont fermées, la prochaine en ouvre une neuve.
   * « hard » : l'app a la preuve que la liaison est morte. Elle est fermée même occupée, et ses demandes repartent sur une neuve.
   */
  fun fresh(hard: Boolean) {
    val idle = synchronized(pools) { pools.keys.toList() }
    val busy = if (hard) synchronized(links) { links.keys.toList() } else emptyList()
    thread {
      for (x in busy) try { x.socket().close() } catch (e: Throwable) { /* déjà fermée */ }
      for (p in idle) try { p.evictAll() } catch (e: Throwable) { /* déjà fermée */ }
    }
  }

  private fun manager(c: Context) = c.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager

  /** Débit annoncé par Android, en kbit/s. Seulement une indication. */
  fun link(c: Context): String {
    val caps = try { manager(c)?.let { it.getNetworkCapabilities(it.activeNetwork) } } catch (e: Exception) { null }
    return JSONObject().put("on", caps != null).put("down", caps?.linkDownstreamBandwidthKbps ?: 0).put("libre", free(caps)).toString()
  }

  /** Vrai en Wi-Fi ordinaire : les données n'y sont pas comptées. Faux en données mobiles, ou sur le partage de connexion d'un autre téléphone. */
  private fun free(caps: NetworkCapabilities?) = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) == true

  /** Prévient l'app quand le téléphone change de réseau, le perd ou le retrouve. Pas à chaque variation de débit. */
  @Synchronized
  fun watch(c: Context) {
    if (watching) return
    watching = true
    try {
      val m = manager(c.applicationContext ?: c) ?: return
      var first = m.activeNetwork != null // l'état du démarrage n'est pas un changement
      m.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
          val ok = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
          val other = network != current
          val back = ok && !valid
          current = network
          valid = ok
          if (first) { first = false; return }
          if (other || back) tell(true, caps.linkDownstreamBandwidthKbps, other, free(caps))
        }

        override fun onLost(network: Network) {
          first = false
          if (network != current) return
          current = null
          valid = false
          tell(false, 0, false, false)
        }
      })
    } catch (e: Throwable) {
      Log.w("VynexReseau", "Suivi du réseau indisponible", e)
    }
  }

  private fun tell(on: Boolean, down: Int, other: Boolean, libre: Boolean) {
    listener?.invoke(JSONObject().put("on", on).put("down", down).put("neuf", other).put("libre", libre).toString())
  }
}
