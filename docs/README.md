# Documentation

[AI:X — EXECUTE](https://0rwx.com/) · [Project and AI disclosure](../README.md#ai-disclosure)

These guides describe the version 1.0.1 implementation. The package is prepared for
local use and has not been published to npm. Requirements are selected release
baselines, not a claim that these are the latest available SDK versions.

## Integrate an application

1. Follow [installation](../README.md#install).
2. Set up [Firebase files, signing, and preferences](CONFIGURATION.md).
3. Register listeners and use the [JavaScript API](API.md).
4. Check [delivery and payload behavior](DELIVERY.md) against your backend messages.
5. Complete [device acceptance](DEVICE-TESTS.md) with your real app configuration.

For existing applications, begin with [migration](../MIGRATION.md) and the
[compatibility audit](../COMPATIBILITY.md). For failures, use
[troubleshooting](TROUBLESHOOTING.md).

## Maintain the plugin

- [Development](DEVELOPMENT.md): commands, smoke fixtures, CI, packaging, commits.
- [Architecture](IMPLEMENTATION-REPORT.md): bridge, native runtime, hooks, ownership.
- [Validation](VALIDATION.md): dated evidence and work that remains unverified.
- [Changelog](../CHANGELOG.md): changes by implementation version.

API behavior comes from the source and tests in this repository. Historical build
results do not establish device delivery or guarantee that a later hosted CI run
passes. The AI:X label is an authorship disclosure, not a quality certification.
