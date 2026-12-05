import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyA4Qub83T1-3gu72Mrfnis7Xcm5dcXF6Tw',
  authDomain: 'eduverse-by-aipect.firebaseapp.com',
  projectId: 'eduverse-by-aipect',
  storageBucket: 'eduverse-by-aipect.firebasestorage.app',
  messagingSenderId: '85628569143',
  appId: '1:85628569143:web:0bfedf5f489b4c5cf0a1b2',
  measurementId: 'G-Z5S2V621FC'
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
