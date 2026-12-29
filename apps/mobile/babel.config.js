const { dirname } = require('path');
// Le réglage habituel d'Expo, rangé dans le paquet « expo », plus la traduction des textes
const expo = require.resolve('babel-preset-expo', { paths: [dirname(require.resolve('expo/package.json'))] });

module.exports = (api) => {
  api.cache.using(() => require('fs').statSync(require.resolve('./outils/langues/en.json')).mtimeMs);
  return { presets: [expo], plugins: ['./outils/langue.js'] };
};
