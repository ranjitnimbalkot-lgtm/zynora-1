import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zynora.app',
  appName: 'Zynora',
  webDir: 'dist',
  // Bundle the web app by default. For a live backend set VITE_API_URL when building,
  // e.g. VITE_API_URL=https://api.example.com ./scripts/apk-debug.sh
  android: {
    allowMixedContent: false,
    captureInput: true,
  },
};

export default config;
