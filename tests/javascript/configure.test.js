import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const configure = require('../../scripts/configure.js');
const plist = require('plist');
const { ConfigParser } = require('cordova-common');
let root;
const context = (platforms = [], hook = 'after_prepare') => ({
  hook,
  opts: { projectRoot: root, platforms },
});
const write = (file, content) => {
  const dest = path.join(root, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
};
const android = () => ({
  project_info: { project_number: '123', project_id: 'build-fixture' },
  client: [
    {
      client_info: {
        mobilesdk_app_id: 'fixture',
        android_client_info: { package_name: 'com.example.app' },
      },
      api_key: [{ current_key: 'NOT_A_REAL_KEY' }],
    },
  ],
});
function androidProject() {
  fs.mkdirSync(path.join(root, 'platforms/android/app'), { recursive: true });
}
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm hooks spaces '));
  write(
    'config.xml',
    '<widget id="com.example.app" xmlns="http://www.w3.org/ns/widgets"><name>App With Spaces</name><platform name="android" /></widget>',
  );
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));
describe('Firebase configuration hooks', () => {
  it('requires the Cordova context, never assumes cwd', () => {
    expect(() => configure({ opts: {} })).toThrow('projectRoot');
  });
  it('allows plugin installation before adding platforms', () => {
    expect(() => configure(context())).not.toThrow();
  });
  it('copies Android config once and leaves unrelated locations untouched', () => {
    androidProject();
    const text = JSON.stringify(android());
    write('google-services.json', text);
    configure(context(['android']));
    const file = path.join(root, 'platforms/android/app/google-services.json');
    const stat = fs.statSync(file);
    configure(context(['android']));
    expect(fs.readFileSync(file, 'utf8')).toBe(text);
    expect(fs.statSync(file).mtimeMs).toBe(stat.mtimeMs);
    expect(
      fs.existsSync(path.join(root, 'platforms/android/google-services.json')),
    ).toBe(false);
  });
  it('reinstalls after platform recreation', () => {
    androidProject();
    write('google-services.json', JSON.stringify(android()));
    configure(context());
    fs.rmSync(path.join(root, 'platforms/android'), { recursive: true });
    androidProject();
    configure(context());
    expect(
      fs.existsSync(
        path.join(root, 'platforms/android/app/google-services.json'),
      ),
    ).toBe(true);
  });
  it('rejects missing, invalid and mismatched Firebase config', () => {
    androidProject();
    expect(() => configure(context())).toThrow('cannot read');
    write('google-services.json', '{');
    expect(() => configure(context())).toThrow('invalid JSON');
    write('google-services.json', '{}');
    expect(() => configure(context())).toThrow('matching com.example.app');
    const wrong = android();
    wrong.client[0].client_info.android_client_info.package_name = 'other.app';
    write('google-services.json', JSON.stringify(wrong));
    expect(() => configure(context())).toThrow('matching com.example.app');
  });
  it('uses application preferences with spaces and installation variables', () => {
    androidProject();
    write('env files/staging.json', JSON.stringify(android()));
    const config = new ConfigParser(path.join(root, 'config.xml'));
    config.setPreference(
      'FCM_ANDROID_CONFIG_FILE',
      'android',
      'env files/staging.json',
    );
    config.write();
    configure(context(['android']));
    fs.rmSync(path.join(root, 'config.xml'));
    write(
      'config.xml',
      '<widget id="com.example.app" xmlns="http://www.w3.org/ns/widgets" />',
    );
    write(
      'package.json',
      JSON.stringify({
        cordova: {
          plugins: {
            'cordova-plugin-equeo-firebasemessaging': {
              FCM_ANDROID_CONFIG_FILE: 'env files/staging.json',
            },
          },
        },
      }),
    );
    expect(() => configure(context())).not.toThrow();
  });
  it('does not require credentials for unrequested platforms', () => {
    androidProject();
    fs.mkdirSync(path.join(root, 'platforms/ios'), { recursive: true });
    expect(() => configure(context(['ios']))).not.toThrow();
  });
  it('configures Cordova-owned build plugins idempotently before prepare', () => {
    androidProject();
    configure(context(['android'], 'before_prepare'));
    const config = new ConfigParser(path.join(root, 'config.xml'));
    expect(config.getPreference('GradlePluginKotlinEnabled', 'android')).toBe(
      'true',
    );
    expect(
      config.getPreference('GradlePluginGoogleServicesEnabled', 'android'),
    ).toBe('true');
    expect(
      config.getPreference('GradlePluginGoogleServicesVersion', 'android'),
    ).toBe('4.5.0');
    const content = fs.readFileSync(path.join(root, 'config.xml'), 'utf8');
    configure(context(['android'], 'before_prepare'));
    expect(fs.readFileSync(path.join(root, 'config.xml'), 'utf8')).toBe(
      content,
    );
  });
  it('validates iOS config without requiring Android config', () => {
    write('platforms/ios/App.xcodeproj/project.pbxproj', 'fixture');
    expect(() => configure(context(['ios']))).toThrow('cannot read');
    write('GoogleService-Info.plist', plist.build({ BUNDLE_ID: 'wrong' }));
    expect(() => configure(context(['ios']))).toThrow(
      'matching com.example.app',
    );
  });
});

it('restores the generated scene adapter on removal without removing custom code', () => {
  write(
    'platforms/ios/App/SceneDelegate.swift',
    'import Cordova\nimport EqueoFirebaseMessaging\nclass SceneDelegate: FCMSceneDelegate {\n  // application custom code\n}\n',
  );
  configure(context(['ios'], 'before_plugin_rm'));
  const source = fs.readFileSync(
    path.join(root, 'platforms/ios/App/SceneDelegate.swift'),
    'utf8',
  );
  expect(source).toContain('class SceneDelegate: CDVSceneDelegate');
  expect(source).toContain('// application custom code');
  expect(source).not.toContain('EqueoFirebaseMessaging');
});
