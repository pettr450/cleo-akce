// 1) Údaje z Firebase konzole
export const firebaseConfig = {
  apiKey: 'AIzaSyBMYSfbiM6wqfbsnVGxSoCv9lZ1CXhAme8',
  authDomain: 'cleomusic-c8be0.firebaseapp.com',
  projectId: 'cleomusic-c8be0',
  appId: '1:662548643246:web:af2cf52eee1bb598859c3f',
};

// 2) Kdo smí do aplikace (Google účty, malými písmeny). Stejný seznam musí být ve firestore.rules.
export const ALLOWED_EMAILS = [
  'pettr450@gmail.com',
  'cleohouslistka@gmail.com',
];

// 3) Název v záhlaví
export const APP_NAME = 'Cleo – akce';
