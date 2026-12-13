import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = resolve(rootDir, 'src/environments/environment.ts');
const exampleFile = resolve(rootDir, 'src/environments/environment.example.ts');

const hasEnvVars = Boolean(
  process.env.FIREBASE_API_KEY || process.env.API_BASE_URL || process.env.KLIPY_API_KEY,
);

if (hasEnvVars) {
  const config = {
    apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:8080/api/v1',
    useMockData: process.env.USE_MOCK_DATA === 'true',
    klipyApiKey: process.env.KLIPY_API_KEY || '',
    firebase: {
      apiKey: process.env.FIREBASE_API_KEY || '',
      authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'cychat-firebase.firebaseapp.com',
      projectId: process.env.FIREBASE_PROJECT_ID || 'cychat-firebase',
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'cychat-firebase.firebasestorage.app',
      messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '976536721420',
      appId: process.env.FIREBASE_APP_ID || '1:976536721420:web:bc6c75ebbb77a82d3ef629',
    },
  };

  const content = `import type { FirebaseOptions } from 'firebase/app';

export interface AppEnvironment {
  apiBaseUrl: string;
  useMockData: boolean;
  klipyApiKey: string;
  firebase: FirebaseOptions;
}

export const environment: AppEnvironment = ${JSON.stringify(config, null, 2)};
`;

  writeFileSync(envFile, content, 'utf8');
  console.log('[prebuild] Generated src/environments/environment.ts from environment variables.');
} else if (!existsSync(envFile)) {
  copyFileSync(exampleFile, envFile);
  console.log('[prebuild] Copied src/environments/environment.example.ts to environment.ts.');
} else {
  console.log('[prebuild] Using existing local src/environments/environment.ts.');
}
