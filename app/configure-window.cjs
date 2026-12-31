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
  // Android runs animated vectors on RenderThread, even during WebView setup.
  const heights=[16,42,26,54,76,47,30,52,22];
  const paths=heights.map((h,i)=>{
    const x=32+11*i;
    return `<group android:name="bar${i}" android:pivotY="76" android:scaleY="0">
    <path android:strokeWidth="6" android:strokeLineCap="round" android:strokeColor="#E4FE72" android:pathData="M${x},${79-h/2}v${h-6}"/></group>`;
  });
  const targets=heights.map((_,i)=>`<target android:name="bar${i}"><aapt:attr name="android:animation">
    <objectAnimator android:propertyName="scaleY" android:valueFrom="0" android:valueTo="1" android:valueType="floatType"
      android:startOffset="${i*24}" android:duration="250" android:repeatCount="1" android:repeatMode="reverse"/>
    </aapt:attr></target>`);
  fs.writeFileSync(path.join(main,'res/drawable/hush_intro.xml'),`<animated-vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt">
    <aapt:attr name="android:drawable"><vector android:width="152dp" android:height="152dp" android:viewportWidth="152" android:viewportHeight="152">
    ${paths.join('')}
    <path android:name="mark" android:fillColor="#E4FE72" android:fillAlpha="0" android:pathData="M42,19H64V50L86,33H107V88H85V55L64,72V88H42Z"/>
    </vector></aapt:attr>
    ${targets.join('')}
    <target android:name="mark"><aapt:attr name="android:animation">
      <objectAnimator android:propertyName="fillAlpha" android:valueFrom="0" android:valueTo="1" android:valueType="floatType" android:startOffset="580" android:duration="220"/>
    </aapt:attr></target>
  </animated-vector>`);
};
