// Version represents the last GitHub client. The private feed must offer a newer build.
module.exports = {
  appId: 'com.vexonastudios.recordertransition',
  productName: 'Vexona Screen Recorder',
  extraMetadata: { main: 'migration/main.cjs', version: '1.0.8' },
  directories: { output: 'dist/transition' },
  files: ['migration/main.cjs','migration/update.yml','src/main/desktop-updates.cjs','LICENSE','package.json'],
  win: { target: 'portable', icon: 'src/assets/icon.ico', executableName: 'Vexona Update Assistant' },
  portable: { artifactName: 'Vexona-Recorder-Update-Assistant.exe' },
  publish: null,
};
