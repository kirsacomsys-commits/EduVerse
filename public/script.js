import { auth, db } from './firebase-config.js';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const $ = id => document.getElementById(id);
const authKey = 'eduverse-demo-authenticated';
const roleKey = 'eduverse-demo-role';
const userIdKey = 'eduverse-demo-user-id';
const userEmailKey = 'eduverse-demo-user-email';
const profileCollection = 'users';
const roleHomePaths = {
  super_admin: 'dashboard/index.html',
  student: 'dashboard/index.html',
  parent_guardian: 'dashboard/index.html',
  faculty: 'dashboard/index.html',
  staff: 'dashboard/index.html',
  management: 'dashboard/index.html',
  business_partner: 'dashboard/index.html',
  guest: 'dashboard/index.html'
};
const roles = {
  student: ['Regular Student', 'Online Student', 'Research Student', 'Internee'],
  parent_guardian: ['Parent', 'Guardian'],
  faculty: ['Teacher', 'Instructor', 'Lecturer', 'Professor', 'Trainer'],
  staff: ['Developer', 'Accountant', 'Librarian', 'Marketing Officer', 'Research Officer', 'Certification Officer', 'Events Coordinator', 'Driver', 'Security Officer', 'Device Controller', 'Support Staff'],
  management: ['Director', 'Department Head', 'Academic Coordinator', 'Institution Administrator'],
  business_partner: ['Company Representative', 'Vendor', 'Supplier'],
  guest: ['Visitor', 'Guest Speaker', 'External Examiner']
};
const roleHints = {
  student: 'Student access is subject to registration verification.',
  parent_guardian: 'Parent / Guardian access is subject to verification of the student relationship.',
  faculty: 'Faculty accounts require institutional verification or an invitation.',
  staff: 'Staff accounts require institutional verification or an invitation.',
  management: 'Management designations require administrator approval.',
  business_partner: 'Business Partner accounts require business verification.',
  guest: 'Guest accounts receive limited access.'
};

let mode = 'login';
let processingSubmission = false;

function clearCachedIdentity() {
  [sessionStorage, localStorage].forEach(storage => {
    [authKey, roleKey, userIdKey, userEmailKey].forEach(key => storage.removeItem(key));
  });
}

function cacheIdentity(user, profile, remember) {
  const destination = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  destination.setItem(authKey, 'true');
  destination.setItem(roleKey, profile.role);
  destination.setItem(userIdKey, user.uid);
  destination.setItem(userEmailKey, user.email || profile.email);
  [authKey, roleKey, userIdKey, userEmailKey].forEach(key => other.removeItem(key));
}

async function getActiveProfile(user) {
  const profileSnapshot = await getDoc(doc(db, profileCollection, user.uid));
  if (!profileSnapshot.exists()) {
    throw new Error('Your account profile is not available. Contact an administrator.');
  }
  const profile = profileSnapshot.data();
  if (profile.status !== 'active') {
    throw new Error(profile.status === 'pending'
      ? 'Your account is awaiting administrator approval.'
      : 'This account is not active. Contact an administrator.');
  }
  if (!roleHomePaths[profile.role]) {
    throw new Error('Your account role is not recognized. Contact an administrator.');
  }
  return profile;
}

function setMode(nextMode) {
  mode = nextMode;
  const signup = mode === 'signup';
  $('accessTabs').classList.remove('hidden');
  $('loginTab').classList.toggle('active', !signup);
  $('signupTab').classList.toggle('active', signup);
  $('loginTab').setAttribute('aria-selected', String(!signup));
  $('signupTab').setAttribute('aria-selected', String(signup));
  $('heading').textContent = signup ? 'Create your account' : 'Login';
  $('subtitle').textContent = signup
    ? 'Join the EduVerse learning experience.'
    : 'Sign in to continue to your EduVerse.';
  $('nameField').classList.toggle('hidden', !signup);
  $('roleField').classList.toggle('hidden', !signup);
  $('subroleField').classList.toggle('hidden', !signup);
  $('confirmField').classList.toggle('hidden', !signup);
  $('loginOptions').classList.toggle('hidden', signup);
  $('submitBtn').textContent = signup ? 'CREATE ACCOUNT' : 'SIGN IN';
  $('password').autocomplete = signup ? 'new-password' : 'current-password';
  $('notice').textContent = '';
  if (signup) {
    $('subroleField').classList.add('hidden');
    $('roleHint').classList.add('hidden');
    $('subrole').replaceChildren(new Option('Select your main role first', ''));
    $('subrole').disabled = true;
    $('role').value = '';
  }
}

function updateRoleFields() {
  const role = $('role').value;
  const subrole = $('subrole');
  subrole.replaceChildren();
  const choices = roles[role] || [];
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = choices.length ? 'Select your designation' : 'Select a main role first';
  placeholder.disabled = true;
  placeholder.selected = true;
  subrole.appendChild(placeholder);
  choices.forEach(label => {
    const option = document.createElement('option');
    option.value = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    option.textContent = label;
    subrole.appendChild(option);
  });
  subrole.disabled = choices.length === 0;
  $('subroleField').classList.toggle('hidden', choices.length === 0);
  $('roleHint').textContent = roleHints[role] || '';
  $('roleHint').classList.toggle('hidden', !role);
}

function redirectToDashboard(profile) {
  window.location.replace(roleHomePaths[profile.role]);
}

$('loginTab').addEventListener('click', () => setMode('login'));
$('signupTab').addEventListener('click', () => setMode('signup'));
$('role').addEventListener('change', updateRoleFields);
$('subrole').addEventListener('change', () => {
  if ($('role').value === 'student' && $('subrole').value === 'internee') {
    $('roleHint').textContent = 'Internship applicants can create an account and access internship application updates.';
  }
});
$('togglePass').addEventListener('click', () => {
  const password = $('password');
  password.type = password.type === 'password' ? 'text' : 'password';
  $('togglePass').textContent = password.type === 'password' ? 'SHOW' : 'HIDE';
});

const pendingNotice = sessionStorage.getItem('eduverse-auth-notice');
if (pendingNotice) {
  $('notice').textContent = pendingNotice;
  sessionStorage.removeItem('eduverse-auth-notice');
}

onAuthStateChanged(auth, async user => {
  if (!user || processingSubmission) return;
  try {
    const profile = await getActiveProfile(user);
    const remember = localStorage.getItem(authKey) === 'true';
    cacheIdentity(user, profile, remember);
    redirectToDashboard(profile);
  } catch (error) {
    try {
      await signOut(auth);
    } catch (signOutError) {
      $('notice').textContent = `${error.message} Sign-out also failed: ${signOutError.message}`;
      return;
    }
    clearCachedIdentity();
    $('notice').textContent = error.message;
  }
});

$('forgot').addEventListener('click', async event => {
  event.preventDefault();
  $('notice').textContent = '';
  const email = $('email').value.trim();
  if (!email || !$('email').checkValidity()) {
    $('notice').textContent = 'Enter a valid account email address first.';
    $('email').focus();
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    $('notice').textContent = 'If that account exists, password reset instructions have been sent to its email address.';
  } catch (error) {
    $('notice').textContent = `Could not send password reset instructions: ${error.message}`;
  }
});

$('accessForm').addEventListener('submit', async event => {
  event.preventDefault();
  $('notice').textContent = '';
  const email = $('email').value.trim();
  const password = $('password').value;
  if (!email || !$('email').checkValidity()) {
    $('notice').textContent = 'Please enter a valid email address.';
    $('email').focus();
    return;
  }
  if (password.length < 6) {
    $('notice').textContent = 'Password must be at least 6 characters.';
    $('password').focus();
    return;
  }
  if (mode === 'signup') {
    if (!$('fullname').value.trim()) {
      $('notice').textContent = 'Please enter your full name.';
      $('fullname').focus();
      return;
    }
    if (password !== $('confirm').value) {
      $('notice').textContent = 'Passwords do not match.';
      $('confirm').focus();
      return;
    }
    if (!roles[$('role').value]) {
      $('notice').textContent = 'Please select your main role.';
      $('role').focus();
      return;
    }
    if (!$('subrole').value) {
      $('notice').textContent = 'Please select a designation for your main role.';
      $('subrole').focus();
      return;
    }
  }

  processingSubmission = true;
  $('submitBtn').disabled = true;
  let profileSaved = false;
  try {
    if (mode === 'signup') {
      await setPersistence(auth, browserSessionPersistence);
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const role = $('role').value;
      const fullName = $('fullname').value.trim();
      const designation = $('subrole').selectedOptions[0].textContent;
      const profileRef = doc(db, profileCollection, credential.user.uid);
      const batch = writeBatch(db);
      batch.set(profileRef, {
        fullName,
        email: credential.user.email,
        role,
        designation,
        status: 'pending',
        createdAt: serverTimestamp()
      });

      if (role === 'student') {
        const now = new Date().toISOString();
        const year = new Date().getFullYear();
        batch.set(doc(db, 'admissions', credential.user.uid), {
          trackingId: `APP-${year}-${credential.user.uid.slice(0, 8).toUpperCase()}`,
          userId: credential.user.uid,
          fullName,
          email: credential.user.email,
          phone: '',
          course: '',
          careerPath: '',
          stage: 'inquiry',
          status: 'pending_approval',
          examResult: '',
          certificateId: '',
          notes: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          history: [{ stage: 'inquiry', status: 'pending_approval', at: now }]
        });
      }

      await batch.commit();
      profileSaved = true;
      await signOut(auth);
      clearCachedIdentity();
      setMode('login');
      $('email').value = email;
      $('password').value = '';
      $('confirm').value = '';
      $('notice').textContent = 'Your account request was submitted for administrator approval. Sign-in will be enabled after approval.';
      return;
    }

    await setPersistence(auth, $('remember').checked ? browserLocalPersistence : browserSessionPersistence);
    const credential = await signInWithEmailAndPassword(auth, email, password);
    let profile;
    try {
      profile = await getActiveProfile(credential.user);
    } catch (error) {
      try {
        await signOut(auth);
      } catch (signOutError) {
        throw new Error(`${error.message} Sign-out also failed: ${signOutError.message}`);
      }
      clearCachedIdentity();
      $('notice').textContent = error.message;
      return;
    }
    cacheIdentity(credential.user, profile, $('remember').checked);
    redirectToDashboard(profile);
  } catch (error) {
    if (mode === 'signup' && auth.currentUser) {
      let signOutError = null;
      try {
        await signOut(auth);
      } catch (signOutFailure) {
        signOutError = signOutFailure;
      }
      clearCachedIdentity();
      if (profileSaved) {
        setMode('login');
        $('email').value = email;
        $('password').value = '';
        $('confirm').value = '';
        $('notice').textContent = signOutError
          ? `Your account request was saved, but sign-out failed: ${signOutError.message}`
          : 'Your account request was submitted for administrator approval. Sign-in will be enabled after approval.';
      } else {
        $('notice').textContent = `Your authentication account was created, but the profile could not be saved: ${error.message}${signOutError ? ` Sign-out also failed: ${signOutError.message}` : ''} Contact an administrator before trying to sign up again.`;
      }
    } else {
      $('notice').textContent = `Could not ${mode === 'signup' ? 'create your account' : 'sign in'}: ${error.message}`;
    }
  } finally {
    processingSubmission = false;
    $('submitBtn').disabled = false;
  }
});

setMode('login');
