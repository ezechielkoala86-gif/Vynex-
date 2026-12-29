package expo.modules.vynexalertes

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.jstasks.HeadlessJsTaskEventListener

/**
 * Termine l'envoi des messages en attente quand Vynex n'est plus à l'écran, dès qu'il y a du réseau, même si l'app a été fermée.
 * L'envoi lui-même est celui de l'app (tâche « VynexEnvoi ») : mêmes règles, même file d'attente.
 */
class SendJob : JobService(), HeadlessJsTaskEventListener {
  private var params: JobParameters? = null
  private var tasks: HeadlessJsTaskContext? = null
  private var id = -1
  private var over = false

  // Fil principal
  override fun onStartJob(p: JobParameters): Boolean {
    val host = (application as? ReactApplication)?.reactHost ?: return false
    params = p
    running = this
    left = true
    return try {
      val now = host.currentReactContext
      if (now != null) {
        begin(now)
      } else {
        host.addReactInstanceEventListener(object : ReactInstanceEventListener {
          override fun onReactContextInitialized(context: ReactContext) {
            host.removeReactInstanceEventListener(this)
            Handler(Looper.getMainLooper()).post { begin(context) }
          }
        })
        host.start()
      }
      true
    } catch (e: Throwable) {
      Log.w("VynexEnvoi", "Envoi remis à plus tard", e)
      running = null
      false
    }
  }

  private fun begin(c: ReactContext) {
    if (over) return
    try {
      val t = HeadlessJsTaskContext.getInstance(c)
      tasks = t
      t.addTaskEventListener(this)
      id = t.startTask(HeadlessJsTaskConfig("VynexEnvoi", Arguments.createMap(), 9 * 60_000L, true))
    } catch (e: Throwable) {
      Log.w("VynexEnvoi", "Envoi remis à plus tard", e)
      end()
    }
  }

  override fun onHeadlessJsTaskStart(taskId: Int) {}

  override fun onHeadlessJsTaskFinish(taskId: Int) {
    if (taskId == id) end()
  }

  private fun end() {
    if (over) return
    over = true
    tasks?.removeTaskEventListener(this)
    running = null
    jobFinished(params, left)
  }

  /** Android reprend la main, par exemple parce que le réseau a disparu. L'envoi reprendra à son retour. */
  override fun onStopJob(p: JobParameters): Boolean {
    over = true
    running = null
    tasks?.let {
      it.removeTaskEventListener(this)
      if (id >= 0) it.finishTask(id)
    }
    return left
  }

  companion object {
    private const val JOB = 7341
    @Volatile private var running: SendJob? = null
    @Volatile private var left = false

    /** « on » : il reste des messages à envoyer. Sinon, rien à faire app fermée. */
    @Synchronized
    fun later(c: Context, on: Boolean) {
      left = on
      if (running != null) return
      val s = c.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
      if (!on) {
        s.cancel(JOB)
        return
      }
      fun job(fast: Boolean): JobInfo {
        val b = JobInfo.Builder(JOB, ComponentName(c, SendJob::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setBackoffCriteria(15_000, JobInfo.BACKOFF_POLICY_LINEAR)
        if (fast && Build.VERSION.SDK_INT >= 31) b.setExpedited(true)
        return b.build()
      }
      // Android 12 et plus : tout de suite, sans attendre l'économie de batterie. Si le quota est épuisé, tâche ordinaire
      val ok = try { s.schedule(job(true)) == JobScheduler.RESULT_SUCCESS } catch (e: Exception) { false }
      if (!ok) try { s.schedule(job(false)) } catch (e: Exception) { Log.w("VynexEnvoi", "Tâche refusée", e) }
    }
  }
}
