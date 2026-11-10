const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const plist = require('plist');
const root = path.resolve(__dirname, '..');
const destination =
  process.env.FCM_SMOKE_DIR ||
  fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-smoke-'));
const targets = process.argv.includes('android')
  ? ['android']
  : process.argv.includes('ios')
    ? ['ios']
    : ['android', 'ios'];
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
run('plugin', 'add', process.env.FCM_PLUGIN_SOURCE || root);
for (const target of targets)
  run('platform', 'add', `${target}@${target === 'ios' ? '8.2.0' : '15.1.0'}`);
run('prepare');
run('prepare'); // idempotence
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
console.log('PASS: plugin installation and repeated prepare', destination);
