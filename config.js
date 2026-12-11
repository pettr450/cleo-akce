// 1) Údaje z Firebase konzole: Nastavení projektu → Vaše aplikace → Web → firebaseConfig
export const firebaseConfig = {
  apiKey: 'SEM-API-KEY',
  authDomain: 'SEM-ID-PROJEKTU.firebaseapp.com',
  projectId: 'SEM-ID-PROJEKTU',
  appId: 'SEM-APP-ID',
};

// 2) Kdo smí do aplikace (Google účty, malými písmeny). Stejný seznam musí být ve firestore.rules.
export const ALLOWED_EMAILS = [
  'vas.email@gmail.com',
  'houslistka@gmail.com',
];

// 3) Název v záhlaví
export const APP_NAME = 'Cleo – akce';
