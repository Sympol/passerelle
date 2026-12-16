const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const sdk = path.resolve(__dirname, '..');
const config = getDefaultConfig(__dirname);
// The SDK is linked from the folder above. Its own node_modules serve its tests: without this,
// the app would load React twice.
config.watchFolders = [sdk];
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')];
config.resolver.blockList = [config.resolver.blockList ?? []].flat().concat(new RegExp(`^${sdk.replace(/[.\\/]/g, '\\$&')}\\/node_modules\\/`));
module.exports = config;
