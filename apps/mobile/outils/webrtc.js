// Après l'installation : la vue vidéo de LiveKit accepte notre affichage (IA). Une seule ligne changée ; arrêt net si le code a bougé.
const { existsSync, readFileSync, writeFileSync } = require('node:fs'), { join } = require('node:path');
const f = join(__dirname, '../node_modules/@livekit/react-native-webrtc/android/src/main/java/io/livekit/reactnative/webrtc/WebRTCView.java');
if (!existsSync(f)) process.exit(0);
let s = readFileSync(f, 'utf8');
if (!s.includes('drawerFactory')) {
  const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error('WebRTCView a changé : revoir outils/webrtc.js'); s = s.replace(a, b); };
  swap('surfaceViewRenderer.init(sharedContext, rendererEvents);', 'surfaceViewRenderer.init(sharedContext, rendererEvents, EglBase.CONFIG_PLAIN,\n                        drawerFactory != null ? drawerFactory.get() : new GlRectDrawer());');
  swap('public class WebRTCView extends ViewGroup {', 'public class WebRTCView extends ViewGroup {\n    /** Vynex : affichage des images, remplacé par le module vynex-image. */\n    public static volatile java.util.function.Supplier<RendererCommon.GlDrawer> drawerFactory;\n');
  swap('import livekit.org.webrtc.EglBase;', 'import livekit.org.webrtc.EglBase;\nimport livekit.org.webrtc.GlRectDrawer;');
  writeFileSync(f, s);
}
