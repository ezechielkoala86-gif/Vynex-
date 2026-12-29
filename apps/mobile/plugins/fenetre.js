// Petite fenêtre des appels vidéo : Android ne l'ouvre que si l'écran principal l'annonce, et sans le recréer quand sa taille change.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = (config) => withAndroidManifest(config, (c) => {
  const a = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults).$;
  a['android:supportsPictureInPicture'] = 'true';
  a['android:configChanges'] = [...new Set([...(a['android:configChanges'] ?? '').split('|').filter(Boolean), 'keyboard', 'keyboardHidden', 'orientation', 'screenSize', 'smallestScreenSize', 'screenLayout', 'uiMode'])].join('|');
  return c;
});
