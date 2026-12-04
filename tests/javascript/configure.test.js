import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const configure = require('../../scripts/configure.js');
const plist = require('plist');
const xcode = require('xcode');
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
const iosProjectPath = 'platforms/ios/App.xcodeproj/project.pbxproj';
function iosProject() {
  write(
    iosProjectPath,
    fs.readFileSync(
      new URL('../fixtures/ios-project.pbxproj', import.meta.url),
      'utf8',
    ),
  );
  write(
    'platforms/ios/App/SceneDelegate.swift',
    'import Cordova\nclass SceneDelegate: CDVSceneDelegate {}\n',
  );
  write('platforms/ios/App/Entitlements-Debug.plist', plist.build({}));
  write('platforms/ios/App/Entitlements-Release.plist', plist.build({}));
  write(
    'GoogleService-Info.plist',
    plist.build({
      GOOGLE_APP_ID: '1:123:ios:abcdef',
      GCM_SENDER_ID: '123',
      API_KEY: 'NOT_A_REAL_KEY',
      PROJECT_ID: 'build-fixture',
      BUNDLE_ID: 'com.example.app',
    }),
  );
}
const project = () =>
  xcode.project(path.join(root, iosProjectPath)).parseSync();
const readPlist = (file) =>
  plist.parse(fs.readFileSync(path.join(root, file), 'utf8'));
function editProject(edit) {
  const parsed = project();
  edit(parsed);
  write(iosProjectPath, parsed.writeSync());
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
            '@equeo-legacy/cordova-plugin-firebasemessaging': {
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

describe('iOS Push Notifications capability', () => {
  beforeEach(iosProject);
  it('repairs empty Debug/Release entitlements and enables only the app capability', () => {
    const before = project().pbxXCBuildConfigurationSection();
    configure(context(['ios']));
    const after = project();
    const attributes =
      after.getFirstProject().firstProject.attributes.TargetAttributes;
    expect(attributes.A00000000000000000000002.SystemCapabilities).toEqual({
      'com.apple.BackgroundModes': { enabled: 1 },
      'com.apple.Push': { enabled: 1 },
    });
    expect(attributes.A00000000000000000000002.ProvisioningStyle).toBe(
      'Automatic',
    );
    expect(attributes.A00000000000000000000003).toBeUndefined();
    expect(after.pbxXCBuildConfigurationSection()).toEqual(before);
    for (const mode of ['Debug', 'Release'])
      expect(readPlist(`platforms/ios/App/Entitlements-${mode}.plist`)).toEqual(
        { 'aps-environment': 'development' },
      );
    expect(
      fs.existsSync(
        path.join(root, 'platforms/ios/Extension/Custom.entitlements'),
      ),
    ).toBe(false);
  });
  it('preserves existing environments, build-setting expressions and unrelated entitlements', () => {
    const values = { Debug: '$(PUSH_ENVIRONMENT)', Release: 'production' };
    const originals = {};
    for (const [mode, value] of Object.entries(values)) {
      const file = `platforms/ios/App/Entitlements-${mode}.plist`;
      originals[file] = plist.build({
        'aps-environment': value,
        'com.apple.security.application-groups': ['group.com.example.app'],
      });
      write(file, originals[file]);
    }
    configure(context(['ios']));
    for (const [file, text] of Object.entries(originals))
      expect(fs.readFileSync(path.join(root, file), 'utf8')).toBe(text);
  });
  it('does not rewrite generated files on repeated prepare', () => {
    configure(context(['ios']));
    const files = [
      iosProjectPath,
      'platforms/ios/App/Entitlements-Debug.plist',
      'platforms/ios/App/Entitlements-Release.plist',
    ];
    const before = files.map(
      (file) => fs.statSync(path.join(root, file)).mtimeMs,
    );
    configure(context(['ios']));
    expect(
      files.map((file) => fs.statSync(path.join(root, file)).mtimeMs),
    ).toEqual(before);
  });
  it('honors an explicit environment preference without removing other entitlements', () => {
    const config = new ConfigParser(path.join(root, 'config.xml'));
    config.addElement('platform', { name: 'ios' });
    config.setPreference('FCM_APNS_ENVIRONMENT', 'ios', 'production');
    config.write();
    write(
      'platforms/ios/App/Entitlements-Debug.plist',
      plist.build({ 'aps-environment': 'development', 'get-task-allow': true }),
    );
    configure(context(['ios']));
    expect(readPlist('platforms/ios/App/Entitlements-Debug.plist')).toEqual({
      'aps-environment': 'production',
      'get-task-allow': true,
    });
    expect(
      readPlist('platforms/ios/App/Entitlements-Release.plist')[
        'aps-environment'
      ],
    ).toBe('production');
  });
  it('uses the scoped plugin installation variable', () => {
    write(
      'package.json',
      JSON.stringify({
        cordova: {
          plugins: {
            '@equeo-legacy/cordova-plugin-firebasemessaging': {
              FCM_APNS_ENVIRONMENT: 'production',
            },
          },
        },
      }),
    );
    configure(context(['ios']));
    expect(
      readPlist('platforms/ios/App/Entitlements-Debug.plist')[
        'aps-environment'
      ],
    ).toBe('production');
  });
  it('creates missing files and configures a missing entitlement path', () => {
    editProject((p) => {
      delete p.pbxXCBuildConfigurationSection().A00000000000000000000022
        .buildSettings.CODE_SIGN_ENTITLEMENTS;
    });
    fs.rmSync(path.join(root, 'platforms/ios/App/Entitlements-Debug.plist'));
    configure(context(['ios']));
    expect(
      readPlist('platforms/ios/App/Entitlements-Debug.plist')[
        'aps-environment'
      ],
    ).toBe('development');
    expect(
      project().pbxXCBuildConfigurationSection().A00000000000000000000022
        .buildSettings.CODE_SIGN_ENTITLEMENTS,
    ).toContain('App/Entitlements-$(CONFIGURATION).plist');
  });
  it('resolves inherited custom paths and configurations without touching the old files', () => {
    editProject((p) => {
      const configs = p.pbxXCBuildConfigurationSection();
      const debug = configs.A00000000000000000000022;
      delete debug.buildSettings.CODE_SIGN_ENTITLEMENTS;
      debug.name = 'Staging';
      const parent = configs.A00000000000000000000020;
      parent.name = 'Staging';
      parent.buildSettings.CODE_SIGN_ENTITLEMENTS =
        '"${SRCROOT}/Custom Signing/Entitlements-$(CONFIGURATION).plist"';
    });
    configure(context(['ios']));
    expect(
      readPlist('platforms/ios/Custom Signing/Entitlements-Staging.plist')[
        'aps-environment'
      ],
    ).toBe('development');
    expect(readPlist('platforms/ios/App/Entitlements-Debug.plist')).toEqual({});
    expect(
      project().pbxXCBuildConfigurationSection().A00000000000000000000022
        .buildSettings.CODE_SIGN_ENTITLEMENTS,
    ).toBeUndefined();
  });
  it('reports unresolved custom entitlement paths instead of writing to a literal variable', () => {
    editProject((p) => {
      p.pbxXCBuildConfigurationSection().A00000000000000000000022.buildSettings.CODE_SIGN_ENTITLEMENTS =
        '"$(UNKNOWN_SIGNING_PATH)/App.entitlements"';
    });
    expect(() => configure(context(['ios']))).toThrow(
      'cannot resolve CODE_SIGN_ENTITLEMENTS',
    );
  });
  it('rejects invalid environment preferences and malformed entitlement files', () => {
    const ctx = context(['ios']);
    ctx.opts.cli_variables = { FCM_APNS_ENVIRONMENT: 'sandbox' };
    expect(() => configure(ctx)).toThrow('must be development or production');
    write('platforms/ios/App/Entitlements-Debug.plist', 'invalid plist');
    expect(() => configure(context(['ios']))).toThrow(
      'cannot parse entitlements',
    );
  });
  it('rejects invalid existing environment values without overwriting them', () => {
    write(
      'platforms/ios/App/Entitlements-Debug.plist',
      plist.build({ 'aps-environment': 'sandbox' }),
    );
    expect(() => configure(context(['ios']))).toThrow(
      'invalid aps-environment',
    );
    expect(
      readPlist('platforms/ios/App/Entitlements-Debug.plist')[
        'aps-environment'
      ],
    ).toBe('sandbox');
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
