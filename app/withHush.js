const { withFinalizedMod, withProjectBuildGradle } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

module.exports = function withHush(config) {
  config = withProjectBuildGradle(config, project => {
    project.modResults.contents += '\nrootProject.ext.ndkVersion = "28.2.13676358"\n';
    project.modResults.contents += `// Keep Android libraries on the same installed toolchain as the app.
subprojects { project ->
  ['com.android.application', 'com.android.library'].each { pluginId ->
    project.plugins.withId(pluginId) {
      project.androidComponents.finalizeDsl { dsl ->
        dsl.buildToolsVersion = '36.0.0'
        dsl.ndkVersion = '28.2.13676358'
      }
    }
  }
}
`;
    return project;
  });
  return withFinalizedMod(config, ['android', async project => {
    require('./configure-window.cjs')(project.modRequest.platformProjectRoot);
    const res = path.join(project.modRequest.platformProjectRoot, 'app/src/main/res');
    const folder = path.join(res, 'mipmap-anydpi-v24');
    fs.mkdirSync(folder, { recursive: true });
    const mono = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
      android:width="108dp" android:height="108dp"
      android:viewportWidth="108" android:viewportHeight="108">
      <path android:fillColor="#141414" android:pathData="M0 0H108V108H0Z"/>
      <group android:translateX="19" android:translateY="19" android:scaleX="0.7" android:scaleY="0.7">
        <path android:fillColor="#E4FE72" android:pathData="M16 15H38V46L60 29H81V84H59V51L38 68V84H16Z"/>
      </group>
    </vector>`;
    for (const name of ['ic_launcher', 'ic_launcher_round']) {
      fs.writeFileSync(path.join(folder, name + '.xml'), mono);
    }
    return project;
  }]);
};
