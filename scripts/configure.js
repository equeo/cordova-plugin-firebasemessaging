/* Use Cordova/platform-owned parsers; no npm runtime dependencies are required. */
const fs = require('node:fs');
const path = require('node:path');
const pluginId = 'cordova-plugin-equeo-firebasemessaging';

function write(file, content) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
function read(file, platform) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(
      `FCM ${platform}: cannot read ${file}. Download this platform's Firebase configuration into the Cordova project root, or set FCM_${platform.toUpperCase()}_CONFIG_FILE. ${error.message}`,
      { cause: error },
    );
  }
}
module.exports = function configure(context) {
  const root = context.opts?.projectRoot;
  if (!root || !fs.existsSync(path.join(root, 'config.xml')))
    throw new Error(
      'FCM: Cordova hook context must contain opts.projectRoot with config.xml',
    );
  const load = (name) => {
    try {
      return require(name);
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
      return require(
        require.resolve(name, {
          paths: [root, path.join(root, 'node_modules', 'cordova-ios')],
        }),
      );
    }
  };
  const { ConfigParser } = context.requireCordovaModule
    ? context.requireCordovaModule('cordova-common')
    : load('cordova-common');
  const config = new ConfigParser(path.join(root, 'config.xml'));
  const requested = context.opts.platforms;
  const installed = ['android', 'ios'].filter((platform) =>
    fs.existsSync(path.join(root, 'platforms', platform)),
  );
  const platforms = requested?.length
    ? installed.filter((platform) => requested.includes(platform))
    : installed;
  if (context.hook === 'before_plugin_rm') {
    const sceneFile = path.join(
      root,
      'platforms',
      'ios',
      'App',
      'SceneDelegate.swift',
    );
    if (fs.existsSync(sceneFile)) {
      const scene = fs.readFileSync(sceneFile, 'utf8');
      write(
        sceneFile,
        scene
          .replace(/^import EqueoFirebaseMessaging\r?\n/m, '')
          .replace(
            /(class\s+SceneDelegate\s*:\s*)FCMSceneDelegate\b/,
            '$1CDVSceneDelegate',
          ),
      );
    }
    return;
  }
  let variables = context.opts.cli_variables || {};
  const packagePath = path.join(root, 'package.json');
  if (fs.existsSync(packagePath)) {
    const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
    variables = { ...pkg.cordova?.plugins?.[pluginId], ...variables };
  }
  const source = (platform, fallback) =>
    path.resolve(
      root,
      config.getPreference(
        `FCM_${platform.toUpperCase()}_CONFIG_FILE`,
        platform,
      ) ||
        variables[`FCM_${platform.toUpperCase()}_CONFIG_FILE`] ||
        fallback,
    );
  if (context.hook === 'before_prepare') {
    if (platforms.includes('android')) {
      if (!config.doc.find('platform[@name="android"]'))
        config.addElement('platform', { name: 'android' });
      const preferences = {
        GradlePluginKotlinEnabled: 'true',
        GradlePluginGoogleServicesEnabled: 'true',
        GradlePluginGoogleServicesVersion: '4.5.0',
      };
      let changed = false;
      for (const [name, value] of Object.entries(preferences)) {
        if (config.getPreference(name, 'android') !== value) {
          config.setPreference(name, 'android', value);
          changed = true;
        }
      }
      if (changed) config.write();
    }
    return;
  }
  for (const platform of platforms) {
    const native = path.join(root, 'platforms', platform);
    if (platform === 'android') {
      if (!fs.existsSync(path.join(native, 'app'))) continue; // platform creation not complete yet
      const file = source(platform, 'google-services.json');
      const text = read(file, platform);
      let json;
      try {
        json = JSON.parse(text);
      } catch (error) {
        throw new Error(
          `FCM Android: invalid JSON in ${file}: ${error.message}`,
          { cause: error },
        );
      }
      const packageName = config.android_packageName() || config.packageName();
      const client = Array.isArray(json?.client)
        ? json.client.find(
            (item) =>
              item?.client_info?.android_client_info?.package_name ===
              packageName,
          )
        : undefined;
      if (
        !json?.project_info?.project_number ||
        !json.project_info?.project_id ||
        !client?.client_info?.mobilesdk_app_id ||
        !(
          Array.isArray(client?.api_key) &&
          client.api_key.some((item) => item?.current_key)
        )
      )
        throw new Error(
          `FCM Android: ${file} must contain project_info and a Firebase Android client with app ID/API key matching ${packageName}.`,
        );
      write(path.join(native, 'app', 'google-services.json'), text);
    } else {
      const projectFile = path.join(native, 'App.xcodeproj', 'project.pbxproj');
      if (!fs.existsSync(projectFile)) continue;
      const plist = load('plist');
      const xcode = load('xcode');
      const file = source(platform, 'GoogleService-Info.plist');
      const text = read(file, platform);
      let info;
      try {
        info = plist.parse(text);
      } catch (error) {
        throw new Error(`FCM iOS: invalid plist ${file}: ${error.message}`, {
          cause: error,
        });
      }
      const bundle = config.ios_CFBundleIdentifier() || config.packageName();
      if (
        !['GOOGLE_APP_ID', 'GCM_SENDER_ID', 'API_KEY', 'PROJECT_ID'].every(
          (key) => typeof info?.[key] === 'string' && info[key].length,
        ) ||
        !/^1:[0-9]+:ios:[0-9a-fA-F]+$/.test(info.GOOGLE_APP_ID) ||
        !/^[0-9]+$/.test(info.GCM_SENDER_ID) ||
        info.BUNDLE_ID !== bundle
      )
        throw new Error(
          `FCM iOS: ${file} must contain Firebase app/sender/API/project IDs and BUNDLE_ID matching ${bundle}.`,
        );
      write(
        path.join(native, 'App', 'Resources', 'GoogleService-Info.plist'),
        text,
      );
      const project = xcode.project(projectFile).parseSync();
      const resource = 'App/Resources/GoogleService-Info.plist';
      if (!project.hasFile(resource)) {
        project.addResourceFile(resource, {
          target: project.getFirstTarget().uuid,
          sourceTree: 'SOURCE_ROOT',
        });
        write(projectFile, project.writeSync());
      }
      const sceneFile = path.join(native, 'App', 'SceneDelegate.swift');
      const scene = fs.readFileSync(sceneFile, 'utf8');
      if (!scene.includes('FCMSceneDelegate')) {
        if (!/class\s+SceneDelegate\s*:\s*CDVSceneDelegate\b/.test(scene))
          throw new Error(
            'FCM iOS: custom SceneDelegate hierarchy. Import EqueoFirebaseMessaging and derive SceneDelegate from FCMSceneDelegate; call super in willConnectTo.',
          );
        write(
          sceneFile,
          scene
            .replace(
              'import Cordova',
              'import Cordova\nimport EqueoFirebaseMessaging',
            )
            .replace(
              /(class\s+SceneDelegate\s*:\s*)CDVSceneDelegate\b/,
              '$1FCMSceneDelegate',
            ),
        );
      }
      const appInfoPath = path.join(native, 'App', 'App-Info.plist');
      if (fs.existsSync(appInfoPath)) {
        const appInfo = plist.parse(fs.readFileSync(appInfoPath, 'utf8'));
        if (appInfo.FirebaseAppDelegateProxyEnabled === false)
          throw new Error(
            'FCM iOS: remove FirebaseAppDelegateProxyEnabled=false from config.xml. Firebase proxy integration is required.',
          );
      }
    }
  }
};
