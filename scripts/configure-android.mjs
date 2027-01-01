import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const androidDir = path.join(root, 'android');

if (!fs.existsSync(androidDir)) {
  throw new Error('android/ directory not found. Run "npx cap add android" first.');
}

// 1. Force landscape orientation in AndroidManifest.xml
const manifestPath = path.join(androidDir, 'app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
if (manifest.includes('android:screenOrientation=')) {
  manifest = manifest.replace(
    /android:screenOrientation="[^"]*"/,
    'android:screenOrientation="sensorLandscape"'
  );
} else {
  manifest = manifest.replace(
    /(<activity\b[^>]*android:name="\.MainActivity")/,
    '$1\n            android:screenOrientation="sensorLandscape"'
  );
}
if (!manifest.includes('android:resizeableActivity=')) {
  manifest = manifest.replace(
    /(<activity\b[^>]*android:name="\.MainActivity")/,
    '$1\n            android:resizeableActivity="false"'
  );
}
fs.writeFileSync(manifestPath, manifest, 'utf8');

// 2. Patch MainActivity.java for immersive fullscreen + display cutout edge-to-edge
const javaRoot = path.join(androidDir, 'app/src/main/java/com/opensoldat/web');
const mainActivityPath = path.join(javaRoot, 'MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  const mainActivity = `package com.opensoldat.web;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        } else {
            View decorView = getWindow().getDecorView();
            decorView.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
            );
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, mainActivity, 'utf8');
}

// 3. Apply dark background theme + no action bar
const stylesPath = path.join(androidDir, 'app/src/main/res/values/styles.xml');
if (fs.existsSync(stylesPath)) {
  const styles = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">#0e1114</item>
        <item name="android:windowBackground">#0e1114</item>
        <item name="android:windowFullscreen">true</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">#0e1114</item>
        <item name="windowSplashScreenBackground">#0e1114</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>
`;
  fs.writeFileSync(stylesPath, styles, 'utf8');
}

// 4. Generate Android mipmap launcher icons from the Soldatoid icon (public/pwa-512x512.png)
const resDir = path.join(androidDir, 'app/src/main/res');
const srcIcon = path.join(root, 'public/pwa-512x512.png');
const srcMaskable = path.join(root, 'public/pwa-maskable-512x512.png');

const mipmaps = [
  { dir: 'mipmap-mdpi', size: 48, fg: 108 },
  { dir: 'mipmap-hdpi', size: 72, fg: 162 },
  { dir: 'mipmap-xhdpi', size: 96, fg: 216 },
  { dir: 'mipmap-xxhdpi', size: 144, fg: 324 },
  { dir: 'mipmap-xxxhdpi', size: 192, fg: 432 },
];

for (const m of mipmaps) {
  const dirPath = path.join(resDir, m.dir);
  fs.mkdirSync(dirPath, { recursive: true });
  execSync(`convert "${srcIcon}" -filter Lanczos -resize ${m.size}x${m.size} "${path.join(dirPath, 'ic_launcher.png')}"`);
  execSync(`convert "${srcIcon}" -filter Lanczos -resize ${m.size}x${m.size} "${path.join(dirPath, 'ic_launcher_round.png')}"`);
  execSync(`convert "${srcMaskable}" -filter Lanczos -resize ${m.fg}x${m.fg} "${path.join(dirPath, 'ic_launcher_foreground.png')}"`);
}

// Update adaptive icon background to match the grenade icon background (#222932)
const icBgPath = path.join(resDir, 'values/ic_launcher_background.xml');
fs.mkdirSync(path.dirname(icBgPath), { recursive: true });
fs.writeFileSync(
  icBgPath,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#222932</color>\n</resources>\n`,
  'utf8'
);

// 5. Ensure APK launcher name is Soldatoid
const stringsPath = path.join(resDir, 'values/strings.xml');
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml
    .replace(/<string name="app_name">[^<]*<\/string>/, '<string name="app_name">Soldatoid</string>')
    .replace(/<string name="title_activity_main">[^<]*<\/string>/, '<string name="title_activity_main">Soldatoid</string>');
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
}

console.log('Configured Android project "Soldatoid" for sensorLandscape immersive fullscreen with Soldatoid grenade icon.');
