const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-state-swift-'));
fs.mkdirSync(path.join(temp, 'Sources', 'FCMStateCore'), { recursive: true });
fs.mkdirSync(path.join(temp, 'Tests', 'FCMStateTests'), { recursive: true });
fs.copyFileSync(
  path.join(root, 'src/ios/NotificationState.swift'),
  path.join(temp, 'Sources/FCMStateCore/NotificationState.swift'),
);
fs.copyFileSync(
  path.join(root, 'src/ios/FirebaseConfiguration.swift'),
  path.join(temp, 'Sources/FCMStateCore/FirebaseConfiguration.swift'),
);
fs.copyFileSync(
  path.join(root, 'tests/ios/NotificationStateTests.swift'),
  path.join(temp, 'Tests/FCMStateTests/NotificationStateTests.swift'),
);
fs.writeFileSync(
  path.join(temp, 'Package.swift'),
  '// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: "FCMStateCore", targets: [.target(name: "FCMStateCore"), .testTarget(name: "FCMStateTests", dependencies: ["FCMStateCore"])])\n',
);
const result = spawnSync('swift', ['test', '--package-path', temp], {
  stdio: 'inherit',
  env: {
    ...process.env,
    FCM_FIXTURES: path.join(root, 'tests/fixtures/payloads.json'),
    CLANG_MODULE_CACHE_PATH: path.join(temp, 'modules'),
  },
});
process.exitCode = result.status ?? 1;
