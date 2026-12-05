import { auth, db } from '../../firebase-config.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const authKey = 'eduverse-demo-authenticated';
const roleKey = 'eduverse-demo-role';
const userIdKey = 'eduverse-demo-user-id';
const userEmailKey = 'eduverse-demo-user-email';
const loginUrl = '../index.html';
let validationStarted = false;

function clearCachedIdentity() {
  [sessionStorage, localStorage].forEach(storage => {
    [authKey, roleKey, userIdKey, userEmailKey].forEach(key => storage.removeItem(key));
  });
}

function cacheIdentity(user, profile) {
  const remember = localStorage.getItem(authKey) === 'true';
  const destination = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  destination.setItem(authKey, 'true');
  destination.setItem(roleKey, profile.role);
  destination.setItem(userIdKey, user.uid);
  destination.setItem(userEmailKey, user.email || profile.email);
  [authKey, roleKey, userIdKey, userEmailKey].forEach(key => other.removeItem(key));
}

async function validateSession(user) {
  if (!user || validationStarted) return;
  validationStarted = true;
  try {
    const profileSnapshot = await getDoc(doc(db, 'users', user.uid));
    if (!profileSnapshot.exists()) {
      throw new Error('Your account profile is not available.');
    }
    const profile = profileSnapshot.data();
    if (profile.status !== 'active') {
      throw new Error(profile.status === 'pending'
        ? 'Your account is awaiting administrator approval.'
        : 'This account is not active.');
    }
    if (!profile.role) throw new Error('Your account role is not available.');
    cacheIdentity(user, profile);
    document.getElementById('welcome').textContent = `Welcome back, ${profile.fullName || user.email?.split('@')[0] || 'to EduVerse'}`;
    document.getElementById('role').textContent = profile.role.replaceAll('_', ' ');
    document.getElementById('accountEmail').textContent = user.email || profile.email || 'Not provided';
  } catch (error) {
    try {
      await signOut(auth);
    } catch (signOutError) {
      sessionStorage.setItem('eduverse-auth-notice', `${error.message} Sign-out also failed: ${signOutError.message}`);
      window.location.replace(loginUrl);
      return;
    }
    clearCachedIdentity();
    sessionStorage.setItem('eduverse-auth-notice', error.message);
    window.location.replace(loginUrl);
  } finally {
    validationStarted = false;
  }
}

onAuthStateChanged(auth, user => {
  if (!user) {
    clearCachedIdentity();
    window.location.replace(loginUrl);
    return;
  }
  void validateSession(user);
});

document.getElementById('logout')?.addEventListener('click', async () => {
  try {
    await signOut(auth);
    clearCachedIdentity();
    window.location.replace(loginUrl);
  } catch (error) {
    document.getElementById('accountEmail').textContent = `Sign-out failed: ${error.message}`;
  }
});
