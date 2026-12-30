const fs = require('node:fs');
const path = require('node:path');
module.exports = function configureWindow(android) {
  const main = path.join(android,'app/src/main');
  const pkg = path.join(main,'java/app/hush/player');
  const activity = path.join(pkg,'MainActivity.kt');
  let src = fs.readFileSync(activity,'utf8');
  if(!src.includes('HushLaunch(this)')) {
    src=src.replace('super.onCreate(null)',`super.onCreate(null)
    immersiveHush()
    HushLaunch(this).show(this)
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) immersiveHush()`);
    if (!src.includes('HushLaunch(this)')) throw Error('Unexpected MainActivity format');
    fs.writeFileSync(activity,src);
  }
  fs.copyFileSync(path.join(__dirname,'HushLaunch.kt'),path.join(pkg,'HushLaunch.kt'));
  const styles=path.join(main,'res/values/styles.xml');
  let xml=fs.readFileSync(styles,'utf8');
  if(!xml.includes('hush_launch_mark')){
    xml=xml.replace(/<item name="android:windowBackground">[^<]+<\/item>/,
    `<item name="android:windowBackground">#141414</item>
    <item name="android:windowSplashScreenBackground" tools:targetApi="31">#141414</item>
    <item name="android:windowSplashScreenAnimatedIcon" tools:targetApi="31">@drawable/hush_launch_mark</item>`)
    .replace('<item name="android:statusBarColor">#ffffff</item>',`<item name="android:statusBarColor">@android:color/transparent</item>
    <item name="android:windowBackground">#141414</item>`);
    fs.writeFileSync(styles,xml);
  }
  fs.writeFileSync(path.join(main,'res/drawable/hush_launch_mark.xml'),`<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="288dp" android:height="288dp" android:viewportWidth="288" android:viewportHeight="288">
    <path android:fillColor="#E4FE72" android:pathData="M141 122h6v44h-6zM130 130h6v28h-6zM152 130h6v28h-6z"/>
  </vector>`);
};
