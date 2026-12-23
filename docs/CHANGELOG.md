# Changelog

All notable changes to **Mobile Browser Tab KeepAlive** will be documented in this file.

The format is based on **Keep a Changelog** and this project adheres to **Semantic Versioning**.

## [Unreleased]

## [1.0.0] - 2026-12-23

First release under the new name. Mobile Browser Tab KeepAlive continues [MIUI Browser Tab KeepAlive](https://github.com/DJ-Flitzefinger/miui-browser-tab-keepalive) 3.2.0 with the same two KeepAlive profiles.

### Changed

- Renamed the script to Mobile Browser Tab KeepAlive and gave it a new `@namespace`. Userscript managers treat it as a separate script. See the [migration instructions](../README.md#coming-from-miui-browser-tab-keepalive).
- Renamed the button ID, the helper media IDs, the helper media marker and the storage keys to match the new name.
- Android’s media card shows `Mobile Browser Tab KeepAlive` as the artist.
- The README explains the experimental approach, differences between devices, the limits of form recovery and how to switch from the previous script. It links to both optional helpers.

### Added

- Included [Mobile Browser Background Video](mobile-browser-background-video/README.md) as an optional userscript with its own tests and version history.
- Added scenario tests in `tests/`. They run the script in a simulated browser and need only Node.js.
