import type { FirebaseOptions } from 'firebase/app';

export interface AppEnvironment {
  apiBaseUrl: string;
  useMockData: boolean;
  klipyApiKey: string;
  firebase: FirebaseOptions;
}

export const environment: AppEnvironment = {
  apiBaseUrl: 'http://localhost:8080/api/v1',
  useMockData: false,
  klipyApiKey: '',
  firebase: {
    apiKey: '',
    authDomain: 'cychat-firebase.firebaseapp.com',
    projectId: 'cychat-firebase',
    storageBucket: 'cychat-firebase.firebasestorage.app',
    messagingSenderId: '976536721420',
    appId: '1:976536721420:web:bc6c75ebbb77a82d3ef629',
  },
};
