
import { auth, db } from './firebase-config.js';

import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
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

const roleHomePaths = {
  super_admin: 'dashboard/index.html',
  admin: 'dashboard/index.html',
  student: 'dashboard/index.html',
  internee: 'dashboard/index.html',
  parent_guardian: 'dashboard/index.html',
  faculty: 'dashboard/index.html',
  staff: 'dashboard/index.html',
  management: 'dashboard/index.html',
  business_partner: 'dashboard/index.html',
  guest: 'dashboard/index.html'
};

const roles = {
  student: {
    label: 'Student',
    designations: ['Regular Student', 'Online Student', 'Research Student'],
    fields: ['phone', 'campus', 'course']
  },
  internee: {
    label: 'Internee',
    designations: ['Internship Applicant', 'Technical Intern', 'Research Intern', 'Administrative Intern'],
    fields: ['phone', 'campus', 'course']
  },
  parent_guardian: {
    label: 'Parent / Guardian',
    designations: ['Parent', 'Guardian'],
    fields: ['phone', 'relationship']
  },
  faculty: {
    label: 'Faculty',
    designations: ['Teacher', 'Instructor', 'Lecturer', 'Professor', 'Trainer'],
    fields: ['phone', 'department']
  },
  staff: {
    label: 'Staff',
    designations: [
      'Developer', 'Accountant', 'Librarian', 'Marketing Officer',
      'Research Officer', 'Certification Officer', 'Events Coordinator',
      'Driver', 'Security Officer', 'Device Controller', 'Support Staff'
    ],
    fields: ['phone', 'department']
  },
  management: {
    label: 'Management',
    designations: [
      'Director', 'Department Head',
      'Academic Coordinator', 'Institution Administrator'
    ],
    fields: ['phone', 'department']
  },
  business_partner: {
    label: 'Business Partner',
    designations: ['Company Representative', 'Vendor', 'Supplier'],
    fields: ['phone', 'organization']
  },
  guest: {
    label: 'Guest',
    designations: ['Visitor', 'Guest Speaker', 'External Examiner'],
    fields: ['phone', 'purpose']
  },
  admin: {
    label: 'Admin',
    designations: ['Administrator'],
    fields: ['phone', 'department']
  }
};

let mode = 'login';
let processingSubmission = false;

function getElement(...ids) {
  for (const id of ids) {
    const element = $(id);
    if (element) return element;
  }
  return null;
}

const form = getElement('authForm', 'accessForm');
const emailInput = getElement('usernameInput', 'email');
const passwordInput = getElement('passwordInput', 'password');
const nameInput = getElement('fullNameInput', 'fullname');
const confirmInput = getElement('confirmPasswordInput', 'confirm');
const submitButton = getElement('submitBtn');
const feedback = getElement('formFeedback', 'notice');

function showMessage(message, type = 'info') {
  if (!feedback) {
    alert(message);
    return;
  }

  feedback.textContent = message;
  feedback.hidden = false;
  feedback.dataset.type = type;
}

function clearMessage() {
  if (feedback) {
    feedback.textContent = '';
    feedback.hidden = true;
  }
}

function createField(id, label, type = 'text', required = true) {
  const wrapper = document.createElement('div');
  wrapper.className = 'auth-dynamic-field';

  const title = document.createElement('label');
  title.htmlFor = id;
  title.textContent = label;

  const input = document.createElement('input');
  input.id = id;
  input.name = id;
  input.type = type;
  input.required = required;
  input.autocomplete = type === 'email' ? 'email' : 'off';

  wrapper.append(title, input);
  return { wrapper, input };
}

function createSelect(id, label, options) {
  const wrapper = document.createElement('div');
  wrapper.className = 'auth-dynamic-field';

  const title = document.createElement('label');
  title.htmlFor = id;
  title.textContent = label;

  const select = document.createElement('select');
  select.id = id;
  select.name = id;
  select.required = true;

  const placeholder = new Option(`Select ${label}`, '');
  placeholder.disabled = true;
  placeholder.selected = true;
  select.add(placeholder);

  options.forEach(item => {
    select.add(new Option(item.label, item.value));
  });

  wrapper.append(title, select);
  return { wrapper, input: select };
}

function createSignupFields() {
  if (!form) return;

  let container = $('dynamicSignupFields');

  if (!container) {
    container = document.createElement('div');
    container.id = 'dynamicSignupFields';
    container.className = 'auth-dynamic-fields';

    const submitArea = submitButton?.closest('button') || submitButton;
    if (submitArea?.parentNode) {
      submitArea.parentNode.insertBefore(container, submitArea);
    } else {
      form.appendChild(container);
    }
  }

  container.replaceChildren();

  const roleField = createSelect(
    'signupRole',
    'Main Role',
    Object.entries(roles).map(([value, role]) => ({
      value,
      label: role.label
    }))
  );

  const designationField = createSelect(
    'signupDesignation',
    'Designation',
    []
  );

  const extraFields = document.createElement('div');
  extraFields.id = 'roleSpecificFields';

  container.append(
    roleField.wrapper,
    designationField.wrapper,
    extraFields
  );

  roleField.input.addEventListener('change', () => {
    const selectedRole = roles[roleField.input.value];

    designationField.input.replaceChildren(
      new Option('Select Designation', '')
    );

    selectedRole.designations.forEach(item => {
      designationField.input.add(new Option(item, item));
    });

    extraFields.replaceChildren();

    selectedRole.fields.forEach(field => {
      let config;

      switch (field) {
        case 'phone':
          config = createField('signupPhone', 'Phone Number', 'tel');
          break;
        case 'campus':
          config = createField('signupCampus', 'Preferred Campus');
          break;
        case 'course':
          config = createField('signupCourse', 'Course / Program');
          break;
        case 'department':
          config = createField('signupDepartment', 'Department');
          break;
        case 'organization':
          config = createField('signupOrganization', 'Organization Name');
          break;
        case 'relationship':
          config = createField('signupRelationship', 'Relationship with Student');
          break;
        case 'purpose':
          config = createField('signupPurpose', 'Purpose of Access');
          break;
      }

      if (config) extraFields.appendChild(config.wrapper);
    });
  });
}

function getValue(id) {
  return $(id)?.value?.trim() || '';
}

function setMode(nextMode) {
  mode = nextMode;
  clearMessage();

  const signup = mode === 'signup';

  $('loginTab')?.classList.toggle('active', !signup);
  $('signupTab')?.classList.toggle('active', signup);

  $('heading')?.textContent = signup
    ? 'Create your account'
    : 'Login';

  $('subtitle')?.textContent = signup
    ? 'Join the EduVerse learning experience.'
    : 'Sign in to continue to EduVerse.';

  getElement('nameField')?.classList.toggle('hidden', !signup);
  getElement('confirmField')?.classList.toggle('hidden', !signup);
  getElement('loginOptions')?.classList.toggle('hidden', signup);

  if (nameInput) nameInput.required = signup;
  if (confirmInput) confirmInput.required = signup;

  const dynamicFields = $('dynamicSignupFields');
  if (signup && !dynamicFields) createSignupFields();
  if (dynamicFields) dynamicFields.hidden = !signup;

  const buttonText = getElement('submitBtnText');
  if (buttonText) {
    buttonText.textContent = signup ? 'CREATE ACCOUNT' : 'SIGN IN';
  } else if (submitButton) {
    submitButton.textContent = signup ? 'CREATE ACCOUNT' : 'SIGN IN';
  }

  if (passwordInput) {
    passwordInput.autocomplete = signup ? 'new-password' : 'current-password';
  }
}

async function getActiveProfile(user) {
  const snapshot = await getDoc(doc(db, 'users', user.uid));

  if (!snapshot.exists()) {
    throw new Error('Account profile not found. Contact an administrator.');
  }

  const profile = snapshot.data();

  if (profile.status !== 'active') {
    throw new Error(
      profile.status === 'pending'
        ? 'Your account is awaiting Admin / Super Admin approval.'
        : 'Your account is not active. Contact an administrator.'
    );
  }

  if (!roleHomePaths[profile.role]) {
    throw new Error('Your account role is not recognized.');
  }

  return profile;
}

function redirectToDashboard(profile) {
  window.location.replace(roleHomePaths[profile.role]);
}

function clearIdentity() {
  [
    'eduverse-demo-authenticated',
    'eduverse-demo-role',
    'eduverse-demo-user-id',
    'eduverse-demo-user-email'
  ].forEach(key => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
}

function cacheIdentity(user, profile, remember) {
  clearIdentity();

  const storage = remember ? localStorage : sessionStorage;

  storage.setItem('eduverse-demo-authenticated', 'true');
  storage.setItem('eduverse-demo-role', profile.role);
  storage.setItem('eduverse-demo-user-id', user.uid);
  storage.setItem('eduverse-demo-user-email', user.email || '');
}

async function submitSignup() {
  const fullName = nameInput?.value.trim() || '';
  const email = emailInput?.value.trim() || '';
  const password = passwordInput?.value || '';
  const confirmPassword = confirmInput?.value || '';

  const role = getValue('signupRole');
  const designation = getValue('signupDesignation');

  if (!fullName || !email || !password || !confirmPassword) {
    throw new Error('Please complete all required fields.');
  }

  if (password.length < 8) {
    throw new Error('Password must contain at least 8 characters.');
  }

  if (password !== confirmPassword) {
    throw new Error('Passwords do not match.');
  }

  if (!roles[role]) {
    throw new Error('Please select your main role.');
  }

  if (!roles[role].designations.includes(designation)) {
    throw new Error('Please select a valid designation.');
  }

  const extra = {};
  const fieldMap = {
    phone: 'signupPhone',
    campus: 'signupCampus',
    course: 'signupCourse',
    department: 'signupDepartment',
    organization: 'signupOrganization',
    relationship: 'signupRelationship',
    purpose: 'signupPurpose'
  };

  for (const field of roles[role].fields) {
    extra[field] = getValue(fieldMap[field]);
    if (!extra[field]) {
      throw new Error(`Please enter your ${field.replaceAll('_', ' ')}.`);
    }
  }

  let credential = null;
  let profileSaved = false;

  try {
    await setPersistence(auth, browserSessionPersistence);

    credential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    const uid = credential.user.uid;
    const batch = writeBatch(db);

    batch.set(doc(db, 'users', uid), {
      fullName,
      email: credential.user.email,
      role,
      designation,
      status: 'pending',
      createdAt: serverTimestamp()
    });

    if (role === 'student' || role === 'internee') {
      const year = new Date().getFullYear();

      batch.set(doc(db, 'admissions', uid), {
        trackingId: `APP-${year}-${uid.slice(0, 8).toUpperCase()}`,
        userId: uid,
        fullName,
        email: credential.user.email,
        phone: extra.phone || '',
        course: extra.course || '',
        careerPath: role === 'internee' ? 'internship' : 'regular',
        stage: 'inquiry',
        status: 'pending_approval',
        examResult: '',
        certificateId: '',
        notes: `Campus: ${extra.campus || ''}. Role: ${role}.`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        history: [{
          stage: 'inquiry',
          status: 'pending_approval',
          at: new Date().toISOString()
        }]
      });
    }

    await batch.commit();
    profileSaved = true;

    await signOut(auth);
    clearIdentity();

    setMode('login');
    if (emailInput) emailInput.value = email;
    if (passwordInput) passwordInput.value = '';
    if (confirmInput) confirmInput.value = '';

    showMessage(
      'Your account has been created successfully. It is now awaiting Admin / Super Admin approval.',
      'success'
    );

  } catch (error) {
    if (credential && !profileSaved && auth.currentUser) {
      try {
        await deleteUser(auth.currentUser);
      } catch (cleanupError) {
        console.error('Account cleanup failed:', cleanupError);
      }
    }

    throw error;
  }
}

async function submitLogin() {
  const email = emailInput?.value.trim() || '';
  const password = passwordInput?.value || '';

  if (!email || !emailInput.checkValidity()) {
    throw new Error('Enter a valid email address.');
  }

  if (!password) {
    throw new Error('Enter your password.');
  }

  await setPersistence(
    auth,
    getElement('rememberMe', 'remember')?.checked
      ? browserLocalPersistence
      : browserSessionPersistence
  );

  const credential = await signInWithEmailAndPassword(auth, email, password);

  try {
    const profile = await getActiveProfile(credential.user);
    cacheIdentity(
      credential.user,
      profile,
      getElement('rememberMe', 'remember')?.checked
    );
    redirectToDashboard(profile);
  } catch (error) {
    await signOut(auth);
    clearIdentity();
    throw error;
  }
}

form?.addEventListener('submit', async event => {
  event.preventDefault();

  if (processingSubmission) return;

  processingSubmission = true;
  clearMessage();

  if (submitButton) submitButton.disabled = true;

  try {
    if (mode === 'signup') {
      await submitSignup();
    } else {
      await submitLogin();
    }
  } catch (error) {
    console.error(error);
    showMessage(error.message || 'Something went wrong.', 'error');
  } finally {
    processingSubmission = false;
    if (submitButton) submitButton.disabled = false;
  }
});

getElement('loginTab')?.addEventListener('click', () => setMode('login'));
getElement('signupTab')?.addEventListener('click', () => setMode('signup'));

getElement('forgot')?.addEventListener('click', async event => {
  event.preventDefault();

  const email = emailInput?.value.trim() || '';

  if (!email || !emailInput.checkValidity()) {
    showMessage('Enter your registered email address first.', 'error');
    emailInput?.focus();
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    showMessage('If the account exists, password reset instructions have been sent.', 'success');
  } catch (error) {
    showMessage(error.message, 'error');
  }
});

onAuthStateChanged(auth, async user => {
  if (!user || processingSubmission) return;

  try {
    const profile = await getActiveProfile(user);
    cacheIdentity(
      user,
      profile,
      localStorage.getItem('eduverse-demo-authenticated') === 'true'
    );
    redirectToDashboard(profile);
  } catch (error) {
    await signOut(auth);
    clearIdentity();
    showMessage(error.message, 'error');
  }
});

setMode('login');
