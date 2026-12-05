import { auth, db } from '../../firebase-config.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const $ = id => document.getElementById(id);
const usersCollection = 'users';
const allowedRoles = [
  'student',
  'parent_guardian',
  'faculty',
  'staff',
  'management',
  'business_partner',
  'guest'
];
const allowedStatuses = ['pending', 'active', 'suspended'];
const roleLabels = {
  super_admin: 'Super Admin',
  student: 'Student',
  parent_guardian: 'Parent / Guardian',
  faculty: 'Faculty',
  staff: 'Staff',
  management: 'Management',
  business_partner: 'Business Partner',
  guest: 'Guest'
};
const statusLabels = {
  pending: 'Pending review',
  active: 'Active',
  suspended: 'Suspended'
};

let profiles = [];
let currentManager = null;
let managerProfile = null;
let activeProfile = null;
let quickStatus = '';
let lastUpdated = null;

const tableBody = $('userRows');
const searchInput = $('userSearch');
const roleFilter = $('roleFilter');
const dialog = $('userDialog');

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function roleLabel(role) {
  if (roleLabels[role]) return roleLabels[role];
  return String(role || 'Unassigned')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
}

function userName(profile) {
  const fullName = typeof profile.fullName === 'string' ? profile.fullName.trim() : '';
  const email = typeof profile.email === 'string' ? profile.email : '';
  return fullName || email.split('@')[0] || 'Unnamed user';
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U';
}

function timestampDate(value) {
  if (value?.toDate) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function formatDate(value) {
  const date = timestampDate(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

function timestampValue(value) {
  if (value?.toMillis) return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return 0;
}

function setNotice(message, type = 'info') {
  const notice = $('pageNotice');
  notice.textContent = message;
  notice.className = `user-notice${type === 'error' ? ' error' : type === 'success' ? ' success' : ''}`;
  notice.hidden = !message;
}

function setDialogNotice(message, type = 'info') {
  const notice = $('dialogNotice');
  notice.textContent = message;
  notice.className = `dialog-notice${type === 'error' ? ' error' : type === 'success' ? ' success' : ''}`;
  notice.hidden = !message;
}

function setControlsEnabled(enabled) {
  [
    $('refreshUsers'),
    $('exportUsers'),
    $('copySignupLink'),
    searchInput,
    roleFilter,
    $('clearFilters')
  ].forEach(control => {
    control.disabled = !enabled;
  });
}

function renderStats() {
  const counts = profiles.reduce((result, profile) => {
    const status = profile.status;
    if (status === 'active') result.active += 1;
    if (status === 'pending') result.pending += 1;
    if (status === 'suspended') result.suspended += 1;
    return result;
  }, { active: 0, pending: 0, suspended: 0 });

  $('totalCount').textContent = String(profiles.length);
  $('pendingCount').textContent = String(counts.pending);
  $('activeCount').textContent = String(counts.active);
  $('suspendedCount').textContent = String(counts.suspended);
  $('allTabCount').textContent = String(profiles.length);
  $('pendingTabCount').textContent = String(counts.pending);
  $('activeTabCount').textContent = String(counts.active);
  $('suspendedTabCount').textContent = String(counts.suspended);
}

function matchingProfiles() {
  const query = searchInput.value.trim().toLowerCase();
  const selectedRole = roleFilter.value;
  return profiles.filter(profile => {
    const text = [
      userName(profile),
      profile.email,
      profile.designation,
      profile.role,
      profile.id
    ].join(' ').toLowerCase();
    return (!query || text.includes(query))
      && (!selectedRole || profile.role === selectedRole)
      && (!quickStatus || profile.status === quickStatus);
  });
}

function renderRows() {
  const visibleProfiles = matchingProfiles();
  $('resultCount').textContent = `${visibleProfiles.length} of ${profiles.length} ${profiles.length === 1 ? 'user' : 'users'}`;
  $('directoryTitle').textContent = quickStatus
    ? `${statusLabels[quickStatus] || roleLabel(quickStatus)} accounts`
    : 'All users';

  if (!visibleProfiles.length) {
    const isFiltered = searchInput.value || roleFilter.value || quickStatus;
    tableBody.innerHTML = `<tr><td class="table-message" colspan="5"><strong>${isFiltered ? 'No matching accounts' : 'No user profiles yet'}</strong><span>${isFiltered ? 'Try adjusting your search or filters.' : 'New users appear here after they register.'}</span></td></tr>`;
    return;
  }

  tableBody.innerHTML = visibleProfiles.map(profile => {
    const name = userName(profile);
    const status = statusLabels[profile.status] || 'Unknown status';
    const statusClass = allowedStatuses.includes(profile.status) ? profile.status : 'unknown';
    const isProtected = profile.role === 'super_admin';
    const approveButton = profile.status === 'pending' && !isProtected
      ? `<button class="row-action row-action-approve" type="button" data-action="approve" data-user-id="${escapeHtml(profile.id)}">Approve</button>`
      : '';
    return `<tr>
      <td><div class="user-identity"><span class="user-avatar" aria-hidden="true">${escapeHtml(initials(name))}</span><div><strong>${escapeHtml(name)}</strong><span>${escapeHtml(profile.email || 'No email on profile')}</span></div></div></td>
      <td class="role-cell"><strong>${escapeHtml(roleLabel(profile.role))}</strong><span>${escapeHtml(profile.designation || 'No designation')}</span></td>
      <td><span class="user-status user-status-${escapeHtml(statusClass)}">${escapeHtml(status)}</span></td>
      <td class="joined-date">${escapeHtml(formatDate(profile.createdAt))}</td>
      <td><div class="row-actions">${approveButton}<button class="row-action" type="button" data-action="manage" data-user-id="${escapeHtml(profile.id)}">${isProtected ? 'View' : 'Manage'}</button></div></td>
    </tr>`;
  }).join('');
}

function renderRoleFilter() {
  const previous = roleFilter.value;
  const roles = [...new Set(profiles.map(profile => profile.role).filter(Boolean))].sort();
  roleFilter.innerHTML = '<option value="">All roles</option>' + roles.map(role =>
    `<option value="${escapeHtml(role)}">${escapeHtml(roleLabel(role))}</option>`
  ).join('');
  roleFilter.value = roles.includes(previous) ? previous : '';
}

function renderDirectory() {
  profiles.sort((first, second) => timestampValue(second.createdAt) - timestampValue(first.createdAt));
  renderStats();
  renderRoleFilter();
  renderRows();
  $('lastUpdated').textContent = lastUpdated
    ? `Last refreshed ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(lastUpdated)}`
    : 'Directory is up to date.';
}

async function loadProfiles() {
  const refreshButton = $('refreshUsers');
  refreshButton.disabled = true;
  refreshButton.innerHTML = '<span class="loading-indicator" aria-hidden="true"></span> Loading';
  setNotice('');
  tableBody.innerHTML = '<tr><td class="table-message" colspan="5"><span class="loading-indicator" aria-hidden="true"></span>Loading accounts securely…</td></tr>';

  try {
    const snapshot = await getDocs(collection(db, usersCollection));
    profiles = snapshot.docs.map(profileDoc => ({ id: profileDoc.id, ...profileDoc.data() }));
    lastUpdated = new Date();
    renderDirectory();
  } catch (error) {
    profiles = [];
    renderStats();
    $('resultCount').textContent = 'Unavailable';
    tableBody.innerHTML = '<tr><td class="table-message" colspan="5"><strong>Could not load the user directory</strong><span id="loadError"></span></td></tr>';
    $('loadError').textContent = error.message || 'Check your connection and administrator permissions, then try again.';
    setNotice('The directory could not be loaded. Verify that your account has the Super Admin access marker and try refreshing.', 'error');
    $('lastUpdated').textContent = 'The latest directory data is unavailable.';
  } finally {
    refreshButton.disabled = false;
    refreshButton.innerHTML = '<span aria-hidden="true">↻</span> Refresh';
  }
}

function buildRoleOptions(selectedRole) {
  const options = [...allowedRoles];
  const unsupportedRole = selectedRole && !options.includes(selectedRole);
  if (unsupportedRole) options.unshift(selectedRole);
  return options.map(role =>
    `<option value="${escapeHtml(role)}"${role === selectedRole ? ' selected' : ''}${unsupportedRole && role === selectedRole ? ' disabled' : ''}>${escapeHtml(roleLabel(role))}${unsupportedRole && role === selectedRole ? ' (protected)' : ''}</option>`
  ).join('');
}

function buildStatusOptions(selectedStatus) {
  const options = [...allowedStatuses];
  const unsupportedStatus = !options.includes(selectedStatus);
  if (unsupportedStatus) options.unshift(selectedStatus ?? '');
  return options.map(status => {
    const selected = status === (selectedStatus ?? '');
    const isUnsupported = unsupportedStatus && selected;
    const label = statusLabels[status] || 'Unrecognized status';
    return `<option value="${escapeHtml(status)}"${selected ? ' selected' : ''}${isUnsupported ? ' disabled' : ''}>${escapeHtml(label)}${isUnsupported ? ' (protected)' : ''}</option>`;
  }).join('');
}

function openProfile(profile) {
  activeProfile = profile;
  const name = userName(profile);
  const protectedProfile = profile.role === 'super_admin';
  $('dialogName').textContent = name;
  $('dialogEmail').textContent = profile.email || 'No email on profile';
  $('dialogUid').textContent = profile.id;
  $('dialogJoined').textContent = formatDate(profile.createdAt);
  $('dialogAvatar').textContent = initials(name);
  $('dialogRole').innerHTML = buildRoleOptions(profile.role);
  $('dialogStatus').innerHTML = buildStatusOptions(profile.status);
  $('dialogStatus').value = profile.status ?? '';
  $('dialogRole').disabled = protectedProfile;
  $('dialogStatus').disabled = protectedProfile;
  $('dialogHelp').textContent = protectedProfile
    ? 'Super Admin accounts are protected here. Admin access markers must be managed through Firebase Console.'
    : 'Active users can sign in. Pending and suspended accounts cannot access the portal.';
  $('saveUser').hidden = protectedProfile;
  $('cancelDialog').textContent = protectedProfile ? 'Close' : 'Cancel';
  $('dialogTitle').textContent = protectedProfile ? 'Protected administrator' : 'Manage user';
  setDialogNotice('');
  dialog.showModal();
}

async function updateProfile(profile, changes) {
  await updateDoc(doc(db, usersCollection, profile.id), {
    ...changes,
    updatedAt: serverTimestamp(),
    updatedBy: currentManager.uid
  });
  profiles = profiles.map(item => item.id === profile.id ? { ...item, ...changes } : item);
  renderDirectory();
}

async function approveProfile(profile) {
  if (profile.role === 'super_admin' || profile.status !== 'pending') return;
  const approved = window.confirm(`Approve ${userName(profile)}? Their EduVerse sign-in will become active.`);
  if (!approved) return;
  try {
    await updateProfile(profile, { status: 'active' });
    setNotice(`${userName(profile)} is now active.`, 'success');
  } catch (error) {
    setNotice(`Could not approve this account: ${error.message}`, 'error');
  }
}

function exportCsv() {
  const rows = matchingProfiles();
  if (!rows.length) {
    setNotice('There are no matching accounts to export.', 'info');
    return;
  }
  const columns = [
    ['Name', profile => userName(profile)],
    ['Email', profile => profile.email || ''],
    ['Role', profile => roleLabel(profile.role)],
    ['Designation', profile => profile.designation || ''],
    ['Status', profile => statusLabels[profile.status] || profile.status || ''],
    ['Joined', profile => formatDate(profile.createdAt)],
    ['User ID', profile => profile.id]
  ];
  const csvValue = value => {
    const text = String(value ?? '');
    const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replaceAll('"', '""')}"`;
  };
  const contents = [
    columns.map(([label]) => csvValue(label)).join(','),
    ...rows.map(profile => columns.map(([, value]) => csvValue(value(profile))).join(','))
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${contents}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `eduverse-users-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  setNotice(`Exported ${rows.length} ${rows.length === 1 ? 'account' : 'accounts'}.`, 'success');
}

async function copySignupLink() {
  const link = `${window.location.origin}/`;
  try {
    await navigator.clipboard.writeText(link);
    setNotice('Sign-up link copied. New users can register and submit an account request.', 'success');
  } catch (error) {
    setNotice(`Could not copy the sign-up link: ${error.message}`, 'error');
  }
}

async function handleAuthentication(user) {
  if (!user) {
    window.location.replace('../../');
    return;
  }
  if (currentManager?.uid === user.uid && managerProfile) return;

  setNotice('');
  $('accountLabel').textContent = user.email || 'Signed in';
  try {
    const profileSnapshot = await getDoc(doc(db, usersCollection, user.uid));
    if (!profileSnapshot.exists()) {
      await signOut(auth);
      sessionStorage.setItem('eduverse-auth-notice', 'An active Super Admin profile is required to manage users.');
      window.location.replace('../../');
      return;
    }

    const profile = profileSnapshot.data();
    if (profile.role !== 'super_admin' || profile.status !== 'active') {
      await signOut(auth);
      sessionStorage.setItem('eduverse-auth-notice', 'User Management is available to active Super Admin accounts only.');
      window.location.replace('../../');
      return;
    }

    currentManager = user;
    managerProfile = profile;
    $('accountLabel').textContent = user.email || profile.email || 'Super Admin';
    setControlsEnabled(true);
    await loadProfiles();
  } catch (error) {
    setNotice(`Could not verify administrator access: ${error.message}`, 'error');
    tableBody.innerHTML = '<tr><td class="table-message" colspan="5"><strong>Administrator verification failed</strong><span>Check your connection and try again.</span></td></tr>';
  }
}

searchInput.addEventListener('input', renderRows);
roleFilter.addEventListener('change', renderRows);
$('refreshUsers').addEventListener('click', () => void loadProfiles());
$('exportUsers').addEventListener('click', exportCsv);
$('copySignupLink').addEventListener('click', () => void copySignupLink());
$('clearFilters').addEventListener('click', () => {
  searchInput.value = '';
  roleFilter.value = '';
  quickStatus = '';
  document.querySelectorAll('[data-quick-status]').forEach(button => {
    const selected = button.dataset.quickStatus === '';
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  renderRows();
});

document.querySelectorAll('[data-quick-status]').forEach(button => {
  button.addEventListener('click', () => {
    quickStatus = button.dataset.quickStatus;
    document.querySelectorAll('[data-quick-status]').forEach(tab => {
      const selected = tab === button;
      tab.classList.toggle('selected', selected);
      tab.setAttribute('aria-pressed', String(selected));
    });
    renderRows();
  });
});

tableBody.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const profile = profiles.find(item => item.id === button.dataset.userId);
  if (!profile) return;
  if (button.dataset.action === 'manage') openProfile(profile);
  if (button.dataset.action === 'approve') void approveProfile(profile);
});

$('closeDialog').addEventListener('click', () => dialog.close());
$('cancelDialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});

$('userForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!activeProfile || activeProfile.role === 'super_admin') return;

  const role = $('dialogRole').value;
  const status = $('dialogStatus').value;
  const roleIsUnchanged = role === activeProfile.role;
  const statusIsUnchanged = status === (activeProfile.status ?? '');
  if ((!allowedRoles.includes(role) && !roleIsUnchanged) || (!allowedStatuses.includes(status) && !statusIsUnchanged)) {
    setDialogNotice('Select a supported role and account status.', 'error');
    return;
  }
  if (roleIsUnchanged && statusIsUnchanged) {
    dialog.close();
    return;
  }

  const changesToSave = {};
  const changes = [];
  if (!roleIsUnchanged) {
    changesToSave.role = role;
    changes.push(`role to ${roleLabel(role)}`);
  }
  if (!statusIsUnchanged) {
    changesToSave.status = status;
    changes.push(`status to ${statusLabels[status]}`);
  }
  if (!window.confirm(`Save ${userName(activeProfile)} with ${changes.join(' and ')}?`)) return;

  const saveButton = $('saveUser');
  saveButton.disabled = true;
  saveButton.textContent = 'Saving…';
  setDialogNotice('');
  try {
    await updateProfile(activeProfile, changesToSave);
    dialog.close();
    setNotice(`${userName(activeProfile)}'s account was updated.`, 'success');
  } catch (error) {
    setDialogNotice(`Could not save these changes: ${error.message}`, 'error');
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = 'Save changes';
  }
});

onAuthStateChanged(auth, user => {
  void handleAuthentication(user);
});
