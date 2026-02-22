# Building installables (Windows + macOS)

## 1) One-time setup

- Install dependencies:
  - `npm install`
- Ensure native Electron dependencies are available for your OS.

## 2) Build installer for Windows

Run:

- `npm run dist:win`

Output:

- `release/Loop-<version>-setup.exe`

## 3) Build installer for macOS

Run on macOS (or macOS CI runner):

- `npm run dist:mac`

Output:

- `release/Loop-<version>-<arch>.dmg`
- `release/Loop-<version>-<arch>.zip`

## 4) Code signing notes

- Windows: set certificate env vars for signed installer if required.
- macOS: notarization requires Apple Developer credentials and signing certs.

## 5) App icon/logo files

- Source logo: `assets/logo.svg`
- For installer-grade branding, export the logo to:
  - `assets/icon.ico` (Windows)
  - `assets/icon.icns` (macOS)

After adding those files, set icon fields in `package.json` `build.win.icon` and `build.mac.icon`.
