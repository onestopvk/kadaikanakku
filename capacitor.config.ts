import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kadaikanakku.app',
  appName: 'Kadai Kanakku',
  webDir: 'dist/client',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SystemBars: {
      style: 'LIGHT',
    },
  },
};

export default config;
