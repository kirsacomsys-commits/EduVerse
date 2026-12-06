import { auth, db } from '../../firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  updateDoc
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const $ = id => document.getElementById(id);
const usersCollection = 'users';
const linksCollection = 'parentStudentLinks';
const relationshipLabels = {
  parent: 'Parent',
  guardian: 'Guardian',
  mother: 'Mother',
  father: 'Father',
  step_parent: 'Step-parent',
  foster_parent: 'Foster parent',
  other: 'Other'
};
const allowedRelationships = Object.keys(relationshipLabels);

let parents = [];
let students = [];
let links = [];
let currentManager = null;
let activeParent = null;
let lastUpdated = null;

const tableBody = $('parentRows');
const searchInput = $('parentSearch');
const statusFilter = $('statusFilter');
const dialog = $('parentDialog');
const studentSelect = $('studentSelect');

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function profileName(profile) {
  const fullName = typeof profile.fullName === 'string' ? profile.fullName.trim() : '';
  const email = typeof profile.email === 'string' ? profile.email : '';
  return fullName || email.split('@')[0] || 'Unnamed user';
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'P';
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

function setNotice(message, type = '') {
  const notice = $('pageNotice');
  notice.textContent = message;
  notice.className = `user-notice${type === 'error' ? ' error' : type === 'success' ? ' success' : ''}`;
  notice.hidden = !message;
}

function setDialogNotice(message, type = '') {
  const notice = $('dialogNotice');
  notice.textContent = message;
  notice.className = `dialog-notice${type === 'error' ? ' error' : type === 'success' ? ' success' : ''}`;
  notice.hidden = !message;
}

function setControlsEnabled(enabled) {
  [
    $('refreshParents'),
    $('exportParents'),
    searchInput,
    statusFilter,
    $('clearFilters')
  ].forEach(control => { control.disabled = !enabled; });
}

function parentLinks(parentId) {
  return links.filter(link => link.parentId === parentId);
}

function linkedStudent(link) {
  return students.find(student => student.id === link.studentId);
}

function renderStats() {
  const studentIds = new Set(students.map(student => student.id));
  const connectedIds = new Set(links.map(link => link.studentId).filter(id => studentIds.has(id)));
  $('parentCount').textContent = String(parents.length);
  $('connectionCount').textContent = String(links.length);
  $('connectedStudentCount').textContent = String(connectedIds.size);
  $('unlinkedStudentCount').textContent = String(students.filter(student => !connectedIds.has(student.id)).length);
}

function matchingParents() {
  const query = searchInput.value.trim().toLowerCase();
  const selectedStatus = statusFilter.value;
  return parents.filter(parent => {
    const linked = parentLinks(parent.id);
    const studentText = linked.map(link => {
      const student = linkedStudent(link);
      return student ? `${profileName(student)} ${student.email || ''}` : link.studentName || '';
    }).join(' ');
    const text = `${profileName(parent)} ${parent.email || ''} ${parent.designation || ''} ${studentText}`.toLowerCase();
    return (!query || text.includes(query)) && (!selectedStatus || parent.status === selectedStatus);
  });
}

function renderRows() {
  const visibleParents = matchingParents();
  $('resultCount').textContent = `${visibleParents.length} of ${parents.length} ${parents.length === 1 ? 'account' : 'accounts'}`;

  if (!visibleParents.length) {
    const filtered = searchInput.value || statusFilter.value;
    tableBody.innerHTML = `<tr><td class="table-message" colspan="5"><strong>${filtered ? 'No matching parents or guardians' : 'No parent or guardian profiles yet'}</strong><span>${filtered ? 'Try adjusting your search or filter.' : 'Parent and guardian accounts appear here after they register.'}</span></td></tr>`;
    return;
  }

  tableBody.innerHTML = visibleParents.map(parent => {
    const name = profileName(parent);
    const parentStudentLinks = parentLinks(parent.id);
    const status = ['active', 'pending', 'suspended'].includes(parent.status) ? parent.status : 'unknown';
    const studentList = parentStudentLinks.length
      ? `<div class="parent-student-list">${parentStudentLinks.map(link => {
        const student = linkedStudent(link);
        const studentName = student ? profileName(student) : link.studentName || 'Student account unavailable';
        const relationship = relationshipLabels[link.relationship] || 'Other';
        return `<span class="parent-student-chip" title="${escapeHtml(`${studentName} · ${relationship}`)}"><span>${escapeHtml(studentName)}</span><small>${escapeHtml(relationship)}</small></span>`;
      }).join('')}</div>`
      : '<span class="parent-empty-students">No students linked</span>';

    return `<tr>
      <td><div class="user-identity"><span class="user-avatar" aria-hidden="true">${escapeHtml(initials(name))}</span><div><strong>${escapeHtml(name)}</strong><span>${escapeHtml(parent.email || 'No email on profile')}</span></div></div></td>
      <td><span class="user-status user-status-${escapeHtml(status)}">${escapeHtml(parent.status || 'Unknown')}</span></td>
      <td>${studentList}</td>
      <td class="joined-date">${escapeHtml(formatDate(parent.createdAt))}</td>
      <td><div class="row-actions"><button class="row-action" type="button" data-manage-parent="${escapeHtml(parent.id)}">Manage links</button></div></td>
    </tr>`;
  }).join('');
}

function renderDirectory() {
  parents.sort((first, second) => profileName(first).localeCompare(profileName(second)));
  renderStats();
  renderRows();
  $('lastUpdated').textContent = lastUpdated
    ? `Last refreshed ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(lastUpdated)}`
    : 'Directory is up to date.';
}

async function loadDirectory() {
  const refreshButton = $('refreshParents');
  refreshButton.disabled = true;
  refreshButton.innerHTML = '<span class="loading-indicator" aria-hidden="true"></span> Loading';
  setNotice('');
  tableBody.innerHTML = '<tr><td class="table-message" colspan="5"><span class="loading-indicator" aria-hidden="true"></span>Loading family directory securely…</td></tr>';

  try {
    const [usersSnapshot, linksSnapshot] = await Promise.all([
      getDocs(collection(db, usersCollection)),
      getDocs(collection(db, linksCollection))
    ]);
    const profiles = usersSnapshot.docs.map(profileDoc => ({ id: profileDoc.id, ...profileDoc.data() }));
    parents = profiles.filter(profile => profile.role === 'parent_guardian');
    students = profiles.filter(profile => profile.role === 'student');
    links = linksSnapshot.docs.map(linkDoc => ({ id: linkDoc.id, ...linkDoc.data() }));
    lastUpdated = new Date();
    renderDirectory();
  } catch (error) {
    parents = [];
    students = [];
    links = [];
    renderStats();
    $('resultCount').textContent = 'Unavailable';
    tableBody.innerHTML = '<tr><td class="table-message" colspan="5"><strong>Could not load the family directory</strong><span data-load-error></span></td></tr>';
    tableBody.querySelector('[data-load-error]').textContent = error.message || 'Check your connection and administrator permissions, then try again.';
    setNotice('The family directory could not be loaded. Verify your administrator access and try refreshing.', 'error');
    $('lastUpdated').textContent = 'The latest directory data is unavailable.';
  } finally {
    refreshButton.disabled = false;
    refreshButton.innerHTML = '<span aria-hidden="true">↻</span> Refresh';
  }
}

function linkStudentOptions(parentId) {
  const linkedIds = new Set(parentLinks(parentId).map(link => link.studentId));
  return students
    .filter(student => !linkedIds.has(student.id))
    .sort((first, second) => profileName(first).localeCompare(profileName(second)))
    .map(student => `<option value="${escapeHtml(student.id)}">${escapeHtml(profileName(student))} · ${escapeHtml(student.email || 'No email')} · ${escapeHtml(student.status || 'Unknown status')}</option>`)
    .join('');
}

function relationshipOptions(selected) {
  return allowedRelationships.map(relationship =>
    `<option value="${relationship}"${relationship === selected ? ' selected' : ''}>${relationshipLabels[relationship]}</option>`
  ).join('');
}

function renderLinkedStudents() {
  if (!activeParent) return;
  const activeLinks = parentLinks(activeParent.id);
  $('linkedCount').textContent = `${activeLinks.length} ${activeLinks.length === 1 ? 'student' : 'students'}`;
  const linkedStudentIds = new Set(activeLinks.map(link => link.studentId));
  studentSelect.innerHTML = '<option value="">Select a student</option>' + linkStudentOptions(activeParent.id);
  studentSelect.disabled = !students.some(student => !linkedStudentIds.has(student.id));
  $('addLink').disabled = studentSelect.disabled;

  if (!activeLinks.length) {
    $('linkedStudentsList').innerHTML = '<p class="linked-empty">No students are linked to this account yet.</p>';
    return;
  }

  $('linkedStudentsList').innerHTML = activeLinks
    .slice()
    .sort((first, second) => {
      const firstStudent = linkedStudent(first);
      const secondStudent = linkedStudent(second);
      return (first.studentName || (firstStudent && profileName(firstStudent)) || '')
        .localeCompare(second.studentName || (secondStudent && profileName(secondStudent)) || '');
    })
    .map(link => {
      const student = linkedStudent(link);
      const name = student ? profileName(student) : link.studentName || 'Student account unavailable';
      const email = student?.email || link.studentEmail || 'No email on profile';
      const relationship = allowedRelationships.includes(link.relationship) ? link.relationship : 'other';
      return `<article class="linked-student-row" data-link-row="${escapeHtml(link.id)}">
        <div class="linked-student-identity"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(email)}</span></div>
        <label class="visually-hidden" for="relationship-${escapeHtml(link.id)}">Relationship to ${escapeHtml(name)}</label>
        <select id="relationship-${escapeHtml(link.id)}" data-relationship="${escapeHtml(link.id)}">${relationshipOptions(relationship)}</select>
        <button class="linked-action" type="button" data-save-link="${escapeHtml(link.id)}">Save</button>
        <button class="linked-action linked-action-remove" type="button" data-remove-link="${escapeHtml(link.id)}">Unlink</button>
      </article>`;
    }).join('');
}

function openParent(parent) {
  activeParent = parent;
  const name = profileName(parent);
  $('dialogName').textContent = name;
  $('dialogEmail').textContent = parent.email || 'No email on profile';
  $('dialogAvatar').textContent = initials(name);
  $('newRelationship').value = parent.designation?.toLowerCase() === 'guardian' ? 'guardian' : 'parent';
  setDialogNotice('');
  renderLinkedStudents();
  dialog.showModal();
}

async function addStudentLink(event) {
  event.preventDefault();
  if (!currentManager || !activeParent) return;
  const student = students.find(item => item.id === studentSelect.value);
  const relationship = $('newRelationship').value;
  if (!student || !allowedRelationships.includes(relationship)) {
    setDialogNotice('Select a student and a valid relationship.', 'error');
    return;
  }
  if (parentLinks(activeParent.id).some(link => link.studentId === student.id)) {
    setDialogNotice('This student is already linked to this parent or guardian.', 'error');
    return;
  }

  const linkId = `${activeParent.id}_${student.id}`;
  const linkRef = doc(db, linksCollection, linkId);
  const addButton = $('addLink');
  addButton.disabled = true;
  addButton.textContent = 'Connecting…';
  setDialogNotice('');
  try {
    await runTransaction(db, async transaction => {
      const existing = await transaction.get(linkRef);
      if (existing.exists()) throw new Error('This student is already linked to this parent or guardian.');
      transaction.set(linkRef, {
        parentId: activeParent.id,
        parentName: profileName(activeParent),
        parentEmail: activeParent.email || '',
        studentId: student.id,
        studentName: profileName(student),
        studentEmail: student.email || '',
        relationship,
        createdAt: serverTimestamp(),
        createdBy: currentManager.uid,
        updatedAt: serverTimestamp(),
        updatedBy: currentManager.uid
      });
    });
    links.push({
      id: linkId,
      parentId: activeParent.id,
      studentId: student.id,
      studentName: profileName(student),
      studentEmail: student.email || '',
      relationship
    });
    renderDirectory();
    renderLinkedStudents();
    setDialogNotice(`${profileName(student)} is now linked to ${profileName(activeParent)}.`, 'success');
  } catch (error) {
    setDialogNotice(`Could not connect this student: ${error.message}`, 'error');
  } finally {
    addButton.textContent = 'Connect student';
    addButton.disabled = studentSelect.disabled;
  }
}

async function updateRelationship(linkId) {
  const link = links.find(item => item.id === linkId);
  const relationship = dialog.querySelector(`[data-relationship="${CSS.escape(linkId)}"]`)?.value;
  if (!currentManager || !link || !allowedRelationships.includes(relationship)) return;
  if (relationship === link.relationship) {
    setDialogNotice('Choose a different relationship before saving.', 'info');
    return;
  }
  const button = dialog.querySelector(`[data-save-link="${CSS.escape(linkId)}"]`);
  button.disabled = true;
  try {
    await updateDoc(doc(db, linksCollection, linkId), {
      relationship,
      updatedAt: serverTimestamp(),
      updatedBy: currentManager.uid
    });
    links = links.map(item => item.id === linkId ? { ...item, relationship } : item);
    renderDirectory();
    renderLinkedStudents();
    setDialogNotice('The student relationship was updated.', 'success');
  } catch (error) {
    setDialogNotice(`Could not update this relationship: ${error.message}`, 'error');
  } finally {
    const saveButton = dialog.querySelector(`[data-save-link="${CSS.escape(linkId)}"]`);
    if (saveButton) saveButton.disabled = false;
  }
}

async function removeStudentLink(linkId) {
  const link = links.find(item => item.id === linkId);
  if (!currentManager || !activeParent || !link) return;
  const student = linkedStudent(link);
  const studentName = student ? profileName(student) : link.studentName || 'this student';
  if (!window.confirm(`Unlink ${studentName} from ${profileName(activeParent)}?`)) return;
  const button = dialog.querySelector(`[data-remove-link="${CSS.escape(linkId)}"]`);
  button.disabled = true;
  try {
    await deleteDoc(doc(db, linksCollection, linkId));
    links = links.filter(item => item.id !== linkId);
    renderDirectory();
    renderLinkedStudents();
    setDialogNotice(`${studentName} was unlinked.`, 'success');
  } catch (error) {
    setDialogNotice(`Could not unlink this student: ${error.message}`, 'error');
    button.disabled = false;
  }
}

function exportCsv() {
  const rows = matchingParents();
  if (!rows.length) {
    setNotice('There are no matching parent or guardian accounts to export.', 'info');
    return;
  }
  const csvValue = value => {
    const text = String(value ?? '');
    const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replaceAll('"', '""')}"`;
  };
  const columns = [
    ['Parent / guardian', parent => profileName(parent)],
    ['Email', parent => parent.email || ''],
    ['Account status', parent => parent.status || ''],
    ['Students', parent => parentLinks(parent.id).map(link => {
      const student = linkedStudent(link);
      return `${student ? profileName(student) : link.studentName || 'Unknown student'} (${relationshipLabels[link.relationship] || 'Other'})`;
    }).join('; ')],
    ['Joined', parent => formatDate(parent.createdAt)],
    ['User ID', parent => parent.id]
  ];
  const contents = [
    columns.map(([label]) => csvValue(label)).join(','),
    ...rows.map(parent => columns.map(([, value]) => csvValue(value(parent))).join(','))
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${contents}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `eduverse-parents-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  setNotice(`Exported ${rows.length} ${rows.length === 1 ? 'account' : 'accounts'}.`, 'success');
}

async function verifyAccess(user) {
  const [profileSnapshot, adminSnapshot] = await Promise.all([
    getDoc(doc(db, usersCollection, user.uid)),
    getDoc(doc(db, 'admins', user.uid))
  ]);
  if (!profileSnapshot.exists() || profileSnapshot.data().status !== 'active') {
    throw new Error('An active EduVerse account is required to access parent management.');
  }
  if (!adminSnapshot.exists()) {
    throw new Error('Administrator access is required to manage parents, guardians and student links.');
  }
  currentManager = user;
  $('accountLabel').textContent = user.email || profileSnapshot.data().email || 'Administrator';
  setControlsEnabled(true);
  await loadDirectory();
}

tableBody.addEventListener('click', event => {
  const button = event.target.closest('[data-manage-parent]');
  if (!button) return;
  const parent = parents.find(item => item.id === button.dataset.manageParent);
  if (parent) openParent(parent);
});

$('linkedStudentsList').addEventListener('click', event => {
  const saveButton = event.target.closest('[data-save-link]');
  if (saveButton) void updateRelationship(saveButton.dataset.saveLink);
  const removeButton = event.target.closest('[data-remove-link]');
  if (removeButton) void removeStudentLink(removeButton.dataset.removeLink);
});

$('linkForm').addEventListener('submit', event => { void addStudentLink(event); });
$('closeDialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
searchInput.addEventListener('input', renderRows);
statusFilter.addEventListener('change', renderRows);
$('refreshParents').addEventListener('click', () => void loadDirectory());
$('exportParents').addEventListener('click', exportCsv);
$('clearFilters').addEventListener('click', () => {
  searchInput.value = '';
  statusFilter.value = '';
  renderRows();
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    sessionStorage.setItem('eduverse-auth-notice', 'Sign in with an active administrator account to continue.');
    window.location.replace('../../');
    return;
  }
  if (currentManager?.uid === user.uid) return;
  $('accountLabel').textContent = user.email || 'Verifying access…';
  try {
    await verifyAccess(user);
  } catch (error) {
    currentManager = null;
    setControlsEnabled(false);
    $('accountLabel').textContent = 'Access restricted';
    setNotice(error.message, 'error');
    tableBody.innerHTML = '<tr><td class="table-message" colspan="5"><strong>Administrator access is required</strong><span>Sign in with an active administrator account to view and manage family links.</span></td></tr>';
    $('resultCount').textContent = 'Unavailable';
  }
});
