# Development and local packaging

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](README.md)

Use the Node.js and native-tool baselines in [configuration](CONFIGURATION.md).
Commands in this guide run from the plugin repository unless stated otherwise.
Native builds run in generated applications, not in the plugin root.

## JavaScript and declarations

```sh
npm ci
npm run build
npm test
npm run lint
npm run typecheck
npm run format:check
npm run check:generated
npm run check:package
```

`src/ts/FCMPlugin.ts` is the bridge source. `npm run build` emits the CommonJS entry
in `www` and declarations in `types`; those generated files are distributed and
must stay in sync. `check:generated` checks without rewriting them. Type checking
includes the consumer declaration fixture.

Vitest discovery is limited to `tests/javascript/**/*.test.js`, so dependency
checkouts created by Xcode/SwiftPM are not treated as this plugin's tests.

## Native tests and smoke applications

On macOS with Xcode, run the Swift state/payload/configuration tests:

```sh
npm run test:native:swift
```

For installation, preparation, native builds, and removal/reinstallation checks:

```sh
node scripts/smoke.cjs android --build --verify-remove
node scripts/smoke.cjs ios --build --verify-remove
```

Android needs JDK 17, Android Platform 36, Build Tools 36.0.0, and a `gradle` command
on `PATH` to bootstrap Cordova's wrapper. Its smoke run also executes Kotlin/JUnit
and Robolectric tests in the generated Android app. iOS needs Xcode 26.2+; its smoke
build targets the simulator with signing disabled.

The smoke scripts generate deliberately nonfunctional Firebase configuration in a
temporary app. They validate builds and integration, not token issuance or delivery.
They do not send push messages. Removal checks recreate the generated iOS platform
to avoid Cordova's empty-Podfile removal quirk.

| Environment variable          | Purpose                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------- |
| `FCM_SMOKE_DIR`               | Explicit location for the generated application. Use a disposable directory. |
| `FCM_PLUGIN_SOURCE`           | Local plugin directory to install; defaults to this checkout.                |
| `FCM_IOS_PLATFORM_SOURCE`     | Override the default `ios@8.2.0` platform source.                            |
| `FCM_ANDROID_PLATFORM_SOURCE` | Override the default `android@15.1.0` platform source.                       |

Simulator build outputs and Swift package checkouts stay under the smoke app's
`DerivedData` and `SourcePackages` directories. Native test/build results do not
replace the [device acceptance checklist](DEVICE-TESTS.md).

## Package without publishing

```sh
mkdir -p artifacts
npm pack --pack-destination artifacts
```

This creates a local `.tgz`; it does not publish to npm. `prepack` verifies that the
generated bridge and declarations are current. `check:package` checks identity,
version agreement, required files, and exclusion of Firebase application files.

For a consuming Cordova app, extract the tarball and install the resulting
`package` directory. Do not rely on direct `.tgz` installation with the tested CLI.
To smoke-test exactly that extracted artifact, set `FCM_PLUGIN_SOURCE` to it.

If npm cannot write its cache in a restricted environment, point `npm_config_cache`
to a writable temporary directory. Reusing an installed platform package offline
also requires its parser dependencies to be resolvable. Do not let npm lifecycle
scripts rebuild a shared source package you intend to keep read-only.

## Continuous integration

The [workflow](../.github/workflows/ci.yml) has three jobs:

| Job                       | Checks                                                                         |
| ------------------------- | ------------------------------------------------------------------------------ |
| JavaScript / Ubuntu 24.04 | Build, tests, lint, types, formatting, generated outputs, package validation.  |
| Android / Ubuntu 24.04    | JDK 17, Gradle setup, SDK packages, APK build, native tests, remove/reinstall. |
| iOS / macOS 26            | Xcode minimum, Swift tests, simulator build, remove/reinstall.                 |

Android SDK installation uses the explicit `sdkmanager` path beneath `ANDROID_HOME`.
Consult the actual workflow run for hosted results; local passes and workflow
configuration alone do not establish a successful GitHub Actions run.

## Commit conventions

Use Conventional Commit subjects, such as `fix(ios): ...`, `fix(ci): ...`, or
`docs: ...`. AI-authored changes made with Codex in this repository include:

```text
Co-authored-by: Codex <noreply@openai.com>
```

The project-level AI:X disclosure is in the [README](../README.md#ai-disclosure).
