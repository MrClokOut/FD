// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore } from 'firebase/firestore';
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBLFT51X4KG-V9MlLXFUynxqb9F6Ky9nsk",
  authDomain: "game-project-5dd07.firebaseapp.com",
  projectId: "game-project-5dd07",
  storageBucket: "game-project-5dd07.firebasestorage.app",
  messagingSenderId: "975472447708",
  appId: "1:975472447708:web:4c9f6244fc200e138b6419",
  measurementId: "G-JCRCGWS9E0"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

export const db = getFirestore(app);