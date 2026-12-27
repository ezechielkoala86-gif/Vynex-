package expo.modules.vyneximage

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import io.livekit.reactnative.webrtc.WebRTCView
import io.livekit.reactnative.webrtc.videoEffects.ProcessorProvider
import io.livekit.reactnative.webrtc.videoEffects.VideoFrameProcessorFactoryInterface
import java.util.function.Supplier

/** Image des appels vidéo : effets sur sa caméra, IA sur la vidéo reçue. */
class VynexImageModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VynexImage")

    OnCreate {
      ProcessorProvider.addProcessor("vynex", VideoFrameProcessorFactoryInterface { EffectProcessor() })
      // Champ ajouté par outils/webrtc.js
      WebRTCView.drawerFactory = Supplier { Enhancer() }
    }

    Function("effects") { Shaders.EFFECTS.keys.toList() }

    Function("effect") { name: String ->
      EffectProcessor.problem = false
      EffectProcessor.current = if (Shaders.EFFECTS.containsKey(name)) name else ""
    }

    // Faux si la puce graphique du téléphone a refusé l'effet
    Function("effectWorks") { !EffectProcessor.problem }

    Function("enhance") { on: Boolean -> Ai.set(on) }

    Function("enhanceState") { mapOf("etat" to Ai.state, "ms" to Ai.ms, "largeur" to Ai.width, "hauteur" to Ai.height) }
  }
}
