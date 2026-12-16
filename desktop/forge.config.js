const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseVersion, FuseV1Options } = require('@electron/fuses');

module.exports = {
  packagerConfig: { asar: true, executableName: 'PriorityDesk', icon: 'assets/priority-desk' },
  plugins: [
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.OnlyLoadAppFromAsar]: true
    })
  ],
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: { name: 'PriorityDesk', exe: 'PriorityDesk.exe', setupIcon: 'assets/priority-desk.ico' }
    }
  ]
};
