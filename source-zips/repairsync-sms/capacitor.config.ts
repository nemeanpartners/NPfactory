import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.repairsyncios.sms',
  appName: 'RepairSync',
  webDir: 'capacitor-web',
  server: {
    url: 'https://repairsync-sms-854444042755.us-west1.run.app',
    cleartext: false,
    allowNavigation: [
      'repairsync-sms-854444042755.us-west1.run.app',
      'gen-lang-client-0477801246.firebaseapp.com',
      'accounts.google.com',
      'www.google.com'
    ]
  },
  plugins: {
    FirebaseMessaging: {
      presentationOptions: ['sound', 'alert']
    }
  },
  android: {
    allowMixedContent: false
  }
};

export default config;
