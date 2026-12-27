const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

/**
 * Ensures Android's resource shrinker (enableShrinkResourcesInReleaseBuilds)
 * NEVER strips dynamically-loaded custom notification sounds from res/raw/.
 */
module.exports = function withKeepNotificationSounds(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const rawDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'raw'
      );
      if (!fs.existsSync(rawDir)) {
        fs.mkdirSync(rawDir, { recursive: true });
      }
      const keepXml = `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools"
    tools:keep="@raw/crystal,@raw/droplet,@raw/zen,@raw/pulse" />
`;
      fs.writeFileSync(path.join(rawDir, 'keep.xml'), keepXml, 'utf8');
      return modConfig;
    },
  ]);
};
