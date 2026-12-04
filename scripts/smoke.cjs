const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const plist = require('plist');
const xcode = require('xcode');
const root = path.resolve(__dirname, '..');
const pluginId = require('../package.json').cordova.id;
const pluginSource = process.env.FCM_PLUGIN_SOURCE || root;
const destination =
  process.env.FCM_SMOKE_DIR ||
  fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-smoke-'));
const targets = process.argv.includes('android')
  ? ['android']
  : process.argv.includes('ios')
    ? ['ios']
    : ['android', 'ios'];
const platformSource = (target) =>
  process.env[`FCM_${target.toUpperCase()}_PLATFORM_SOURCE`] ||
  `${target}@${target === 'ios' ? '8.2.0' : '15.1.0'}`;
const cli = path.join(root, 'node_modules', 'cordova', 'bin', 'cordova');
function run(...args) {
  console.log('cordova', args.join(' '));
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: destination,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.status !== 0)
    throw new Error(`Cordova ${args.join(' ')} failed (${result.status})`);
}
function verifyInstalled(installed) {
  for (const target of targets) {
    const state = JSON.parse(
      fs.readFileSync(
        path.join(destination, 'plugins', `${target}.json`),
        'utf8',
      ),
    );
    if (Object.hasOwn(state.installed_plugins, pluginId) !== installed)
      throw new Error(
        `Unexpected ${target} installation state for ${pluginId}`,
      );
  }
}
function verifyIosPush() {
  if (!targets.includes('ios')) return;
  const native = path.join(destination, 'platforms/ios');
  const project = xcode
    .project(path.join(native, 'App.xcodeproj/project.pbxproj'))
    .parseSync();
  const target = project.getTarget('com.apple.product-type.application');
  const attributes = project.getFirstProject().firstProject.attributes;
  if (
    attributes.TargetAttributes[target.uuid].SystemCapabilities[
      'com.apple.Push'
    ].enabled !== 1
  )
    throw new Error('iOS Push Notifications capability is missing');
  for (const configuration of ['Debug', 'Release']) {
    const entitlements = plist.parse(
      fs.readFileSync(
        path.join(native, `App/Entitlements-${configuration}.plist`),
        'utf8',
      ),
    );
    if (entitlements['aps-environment'] !== 'development')
      throw new Error(`iOS ${configuration} APNs entitlement is missing`);
  }
}
fs.mkdirSync(destination, { recursive: true });
fs.cpSync(path.join(root, 'example'), destination, {
  recursive: true,
  filter: (src) =>
    !/(?:^|[/\\])(platforms|plugins|node_modules)(?:[/\\]|$)/.test(src),
});
// Deliberately nonfunctional BUILD FIXTURES. Never use for delivery or production.
const api = 'AIza' + 'BUILD_FIXTURE_NOT_A_REAL_KEY_00000000';
fs.writeFileSync(
  path.join(destination, 'google-services.json'),
  JSON.stringify(
    {
      project_info: {
        project_number: '123456789000',
        project_id: 'fcm-build-fixture-not-production',
      },
      client: [
        {
          client_info: {
            mobilesdk_app_id: '1:123456789000:android:0000000000000000',
            android_client_info: { package_name: 'com.equeo.fcmexample' },
          },
          api_key: [{ current_key: api }],
        },
      ],
      configuration_version: '1',
    },
    null,
    2,
  ),
);
fs.writeFileSync(
  path.join(destination, 'GoogleService-Info.plist'),
  plist.build({
    GOOGLE_APP_ID: '1:123456789000:ios:0000000000000000',
    GCM_SENDER_ID: '123456789000',
    API_KEY: api,
    PROJECT_ID: 'fcm-build-fixture-not-production',
    BUNDLE_ID: 'com.equeo.fcmexample',
    PLIST_VERSION: '1',
    IS_GCM_ENABLED: true,
  }),
);
console.log('Smoke project:', destination);
run('plugin', 'add', pluginSource);
for (const target of targets) run('platform', 'add', platformSource(target));
run('prepare');
run('prepare'); // idempotence
// Engine mismatches can skip native installation without failing the command.
verifyInstalled(true);
verifyIosPush();
if (targets.includes('android')) {
  fs.cpSync(
    path.join(root, 'tests/android'),
    path.join(
      destination,
      'platforms/android/app/src/test/java/com/equeo/firebase/messaging',
    ),
    { recursive: true },
  );
  fs.mkdirSync(
    path.join(destination, 'platforms/android/app/src/test/resources'),
    { recursive: true },
  );
  fs.copyFileSync(
    path.join(root, 'tests/fixtures/payloads.json'),
    path.join(
      destination,
      'platforms/android/app/src/test/resources/payloads.json',
    ),
  );
  fs.copyFileSync(
    path.join(root, 'scripts/android-tests.gradle'),
    path.join(destination, 'platforms/android/app/build-extras.gradle'),
  );
  fs.appendFileSync(
    path.join(destination, 'platforms/android/gradle.properties'),
    '\n# Robolectric BouncyCastle has multi-release classes Jetifier cannot parse.\nandroid.jetifier.ignorelist=bcprov-jdk18on\n',
  );
}
if (process.argv.includes('--build')) {
  for (const target of targets) {
    if (target === 'ios') {
      const result = spawnSync(
        'xcodebuild',
        [
          '-project',
          'App.xcodeproj',
          '-scheme',
          'App',
          '-destination',
          'generic/platform=iOS Simulator',
          '-derivedDataPath',
          path.join(destination, 'DerivedData'),
          '-clonedSourcePackagesDirPath',
          path.join(destination, 'SourcePackages'),
          'CODE_SIGNING_ALLOWED=NO',
          'build',
        ],
        { cwd: path.join(destination, 'platforms/ios'), stdio: 'inherit' },
      );
      if (result.status !== 0) throw new Error('iOS build failed');
    } else {
      run('build', 'android');
      const wrapper =
        process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
      const result = spawnSync(
        wrapper,
        [':app:testDebugUnitTest', '--no-daemon'],
        {
          cwd: path.join(destination, 'platforms/android'),
          stdio: 'inherit',
          shell: process.platform === 'win32',
        },
      );
      if (result.status !== 0) throw new Error('Android unit tests failed');
    }
  }
}
if (process.argv.includes('--verify-remove')) {
  run('plugin', 'remove', pluginId);
  verifyInstalled(false);
  if (targets.includes('ios')) {
    const scene = fs.readFileSync(
      path.join(destination, 'platforms/ios/App/SceneDelegate.swift'),
      'utf8',
    );
    if (scene.includes('FCMSceneDelegate'))
      throw new Error('iOS scene adapter was not restored on removal');
    const manifest = fs.readFileSync(
      path.join(
        destination,
        'platforms/ios/packages/cordova-ios-plugins/Package.swift',
      ),
      'utf8',
    );
    if (manifest.includes(pluginId))
      throw new Error('Scoped Swift package reference was not removed');
    // Cordova iOS 8 creates an empty Podfile even when removing an SPM-only
    // plugin. Recreate the generated platform before preparing the reinstall,
    // as documented for migration; do not introduce CocoaPods or delete a
    // consuming application's Podfile from a plugin hook.
    run('platform', 'remove', 'ios');
    run('platform', 'add', platformSource('ios'));
  }
  run('plugin', 'add', pluginSource);
  run('prepare');
  verifyInstalled(true);
  verifyIosPush();
}
console.log('PASS: plugin installation and repeated prepare', destination);
