/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  sourceSkips: ['ExpoConfigVersions', 'PackageJsonAndroidAndIosScriptsIfNotContainRun'],
  extraSources: [
    {
      type: 'dir',
      filePath: 'native-assets/ios',
      reasons: ['honeyNativeAssets'],
    },
  ],
};
