/**
 * Adds the smart-ring Bluetooth library on top of app.json, so your app.json
 * (with its EAS project ID and update settings) stays exactly as it is.
 */
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins || []).filter((p) => (Array.isArray(p) ? p[0] : p) !== 'react-native-ble-plx'),
    [
      'react-native-ble-plx',
      {
        isBackgroundEnabled: false,
        modes: [],
        neverForLocation: false,
        bluetoothAlwaysPermission: 'UltraLife connects to your smart ring over Bluetooth to sync your activity, heart rate and sleep.',
      },
    ],
  ],
});
