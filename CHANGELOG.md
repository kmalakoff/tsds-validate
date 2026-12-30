# Changelog

All notable changes to tsds-validate are documented here.

## [1.8.1] - 2026-12-30

### Fixed

- The type check skips a package with no tsds config, as build and docs already do, so a config-only package such as `tsds-config` passes `tsds validate` again.

## [1.8.0] - 2026-12-29

### Added

- `tsds validate` type-checks `src` and `test` with the TypeScript compiler (`tsc --noEmit -p tsconfig.json`) after the build, and fails with the compiler's errors. A package without a `tsconfig.json` skips the check. Release `tsds-config` with `moduleResolution: bundler` first so a package's tests can import the package by name.

## [1.7.13] - 2026-12-29

### Fixed

- Importing the ES module build from node -e, node -p or a script piped to Node no longer resolves files and dependencies from the current directory (or crashes); it now behaves as it does from a script file.
