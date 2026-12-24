// app.json reste la référence. Sans google-services.json (Firebase), l'app se construit quand même, sans notifications.
const fs = require('fs'), path = require('path');
module.exports = ({ config }) => {
  if (!fs.existsSync(path.join(__dirname, 'google-services.json'))) delete config.android.googleServicesFile;
  return config;
};
