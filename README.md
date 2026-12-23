# Vexona Screen Recorder

Free desktop screen and window recording, custom regions, optional microphone/system audio and webcam, and local WebM files. Windows and Apple Silicon Mac builds are available from [Vexona](https://www.vexona.com/vexona-screen-recorder) with a free account.

## Recording safety

- Recording data is written to a temporary local file in bounded chunks while recording. The entire video is not held in memory.
- The app stays in Saving until finalization completes. A new recording cannot interrupt that save.
- Interrupted recordings appear in the recovery panel on the next launch. Recovery contains the data successfully written before interruption; review the ending before sharing.
- Failed writes can be retried or moved to another folder. Keep the app open to retain any unwritten buffered data.
- Quit and update installation wait for the recording to finish saving. UI sounds are muted during recording, pause and save so system loopback does not record those sounds.
- Gallery deletion moves a file to the system Trash or Recycle Bin.

## Privacy and supported formats

Captures are stored on the computer, without a recording-upload service or a Vexona account. Windows 1.0.9 checks for updates through Vexona after a one-time connection. Select Check for updates in the tray menu, compare the code, and approve. Disconnect in My account. Updates send only the version, package ID and update credential. The Mac 1.0.8 build still uses GitHub. Fonts and interface code are packaged locally.

The output format is WebM (VP9/VP8 video, Opus audio when enabled). Use a separate conversion tool if a destination requires MP4. System audio availability depends on the operating system, capture source and permissions. The Mac download is for Apple Silicon; no Intel build is advertised. Use the release notes and operating-system requirements for the selected build.

Windows installers currently have no publisher Authenticode certificate. Signing/notarization status should be verified for each published platform package; the existence of a Mac signature folder alone is not proof of Developer ID signing or notarization. Do not disable operating-system protections to run an untrusted download.

## Development and verification

```sh
npm ci
npm run check
npm test
npm run test:native
npm start
```

The native test uses generated video frames and synthetic audio in test windows that are shown without focus and minimized. It exercises the real sandboxed preload, recording pipeline, disk writer and local playback protocol. On Windows it also records its own generated fixture window through the OS capture API and checks decoded moving colors. It never captures the user's desktop, other windows, camera or microphone. Native tests also run against the packaged app archive on Windows and macOS.

```sh
npm run build
npm run test:native -- --app-root dist/win-unpacked/resources/app.asar
```

Public CI verifies builds without uploading installers. Check SHA-256 and native tests before private distribution. Pin the verified size, object identity, SHA-256 and SHA-512 in the Vexona site catalog. Real-device checks remain necessary for OS permissions, microphone hardware, screen capture, mixed-DPI displays and sleep behavior.

## License

This project is licensed under the [MIT License](LICENSE). Commercial use, modification, redistribution, and bundling with other tools are permitted, provided the copyright and license notices are retained with copies or substantial portions of the software.

Third-party components and content remain subject to their respective licenses.

## Moving existing Windows installations

Version 1.0.8 and earlier look for GitHub update metadata. Keep a public
Windows transition feed for those copies. Run `npm run build:transition`
to package the portable assistant. Its allowlist includes only update code.
It offers to open Vexona, waits for account approval, verifies the download
through electron-updater, then asks before installing. The account credential
is protected under the same Windows user profile as Screen Recorder.
It does not contain the recorder. Never publish the private installer,
its block map or its generated release manifest in this feed.
