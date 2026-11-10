const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const result = spawnSync(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['pack', '--dry-run', '--json', '--ignore-scripts'],
  {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  },
);
if (result.status !== 0) throw new Error(result.stderr);
const parsed = JSON.parse(result.stdout);
const info = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
const files = new Set(info.files.map((file) => file.path));
const required = [
  'plugin.xml',
  'Package.swift',
  'www/FCMPlugin.js',
  'types/FCMPlugin.d.ts',
  'scripts/configure.js',
  'LICENSE',
  'NOTICE',
  'README.md',
  'MIGRATION.md',
  'COMPATIBILITY.md',
  'CHANGELOG.md',
  'example/config.xml',
  'example/www/index.html',
];
for (const directory of ['src/ios', 'src/android']) {
  for (const file of fs.readdirSync(path.join(root, directory)))
    required.push(`${directory}/${file}`);
}
for (const file of required)
  if (!files.has(file)) throw new Error(`Package missing ${file}`);
for (const file of files) {
  if (
    /node_modules|(?:^|\/)(?:GoogleService-Info\.plist|google-services\.json)$|\.tgz$/.test(
      file,
    )
  )
    throw new Error(`Unexpected package file ${file}`);
}
if (info.name !== '@equeo-legacy/cordova-plugin-firebasemessaging')
  throw new Error('Incorrect package name');
console.log(
  `Verified npm package: ${files.size} files; native sources, hook, compiled bridge, declarations and example included; no Firebase config files.`,
);
