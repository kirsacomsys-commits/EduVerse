import { auth, db } from '../../firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  writeBatch,
  where
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const $ = id => document.getElementById(id);
const recordsCollection = 'attendanceRecords';
const eventsCollection = 'attendanceEvents';
const statusLabels = { present: 'Present', late: 'Late', absent: 'Absent', excused: 'Excused' };

let students = [];
let records = [];
let campuses = [];
let activeRecord = null;
let currentUser = null;
let currentUserName = '';
let unsubscribeRecords = null;
let unsubscribeCampuses = null;
let recordsUpdatedAt = null;

const today = dateKey(new Date());
$('attendanceDate').value = today;
$('attendanceDate').max = today;
$('recordDate').max = today;
$('recordDate').readOnly = true;

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function timestampDate(value) {
  if (value?.toDate) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function timestampValue(value) {
  return timestampDate(value)?.getTime() ?? 0;
}

function dateTimeInputValue(date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function formatTime(value) {
  const date = timestampDate(value);
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
    : '—';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function setNotice(message, type = '') {
  const notice = $('pageNotice');
  notice.textContent = message;
  notice.className = `attendance-notice${type ? ` ${type}` : ''}`;
  notice.hidden = !message;
}

function setDialogNotice(message, type = '') {
  const notice = $('dialogNotice');
  notice.textContent = message;
  notice.className = `dialog-notice${type ? ` ${type}` : ''}`;
  notice.hidden = !message;
}

function studentName(student) {
  const fullName = typeof student.fullName === 'string' ? student.fullName.trim() : '';
  return fullName || student.email?.split('@')[0] || 'Unnamed student';
}

function activeFilters() {
  return {
    search: $('attendanceSearch').value.trim().toLowerCase(),
    campus: $('campusFilter').value,
    status: $('statusFilter').value
  };
}

function getVisibleRecords() {
  const filters = activeFilters();
  const markedRecords = records
    .filter(record => !filters.campus || record.campus === filters.campus)
    .filter(record => !filters.status || filters.status === 'unmarked' || record.status === filters.status)
    .filter(record => !filters.search || [
      record.studentName,
      record.email,
      record.campus,
      record.location,
      record.notes
    ].join(' ').toLowerCase().includes(filters.search))
    .sort((first, second) =>
      timestampValue(second.checkInAt || second.updatedAt) -
      timestampValue(first.checkInAt || first.updatedAt));

  if (filters.status !== 'unmarked') return markedRecords;

  const markedIds = new Set(records.map(record => record.userId));
  return students
    .filter(student => !markedIds.has(student.id))
    .filter(student => !filters.search || [
      studentName(student),
      student.email
    ].join(' ').toLowerCase().includes(filters.search))
    .map(student => ({
      id: `unmarked_${student.id}`,
      userId: student.id,
      studentName: studentName(student),
      email: student.email || '',
      status: 'unmarked',
      date: $('attendanceDate').value
    }));
}

function renderStats() {
  const rosterIds = new Set(students.map(student => student.id));
  const markedIds = new Set(records.filter(record => rosterIds.has(record.userId)).map(record => record.userId));
  $('presentCount').textContent = String(records.filter(record => record.status === 'present').length);
  $('lateCount').textContent = String(records.filter(record => record.status === 'late').length);
  $('absentCount').textContent = String(records.filter(record => record.status === 'absent').length);
  $('unmarkedCount').textContent = String(Math.max(0, students.length - markedIds.size));
}

function renderRows() {
  const visible = getVisibleRecords();
  const body = $('attendanceRows');
  if (!visible.length) {
    const filtered = $('attendanceSearch').value || $('campusFilter').value || $('statusFilter').value;
    body.innerHTML = `<tr><td class="table-message" colspan="6">${filtered ? 'No records match these filters.' : 'No attendance records for this date yet. Record attendance to get started.'}</td></tr>`;
  } else {
    body.innerHTML = visible.map(record => {
      const location = [record.campus, record.location].filter(Boolean).map(escapeHtml).join(' · ');
      const unmarked = record.status === 'unmarked';
      const checkoutAction = record.date === today && record.checkInAt && !record.checkOutAt && ['present', 'late'].includes(record.status)
        ? `<button type="button" data-checkout-id="${escapeHtml(record.id)}">Check out</button>`
        : '';
      const recordAction = unmarked
        ? `<button type="button" data-mark-id="${escapeHtml(record.userId)}">Mark</button>`
        : `<button type="button" data-edit-id="${escapeHtml(record.id)}">Edit</button>`;
      return `<tr>
        <td><div class="student-cell"><strong>${escapeHtml(record.studentName || 'Unnamed student')}</strong><span>${escapeHtml(record.email || '')}</span></div></td>
        <td><span>${location || '—'}</span>${record.notes ? `<div class="secondary-cell">${escapeHtml(record.notes)}</div>` : ''}</td>
        <td><span class="status-pill status-${escapeHtml(record.status)}">${escapeHtml(statusLabels[record.status] || (unmarked ? 'Unmarked' : 'Unknown'))}</span></td>
        <td>${unmarked ? '—' : formatTime(record.checkInAt)}</td>
        <td>${unmarked ? '—' : formatTime(record.checkOutAt)}</td>
        <td><div class="row-actions">${checkoutAction}${recordAction}</div></td>
      </tr>`;
    }).join('');
  }
  $('resultCount').textContent = `${visible.length} ${visible.length === 1 ? 'record' : 'records'} shown · ${students.length} active students`;
  $('lastUpdated').textContent = recordsUpdatedAt
    ? `Live data updated ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(recordsUpdatedAt)}`
    : 'Waiting for live records…';
  $('exportAttendance').disabled = visible.length === 0;
  renderStats();
}

function renderCampusOptions() {
  const filter = $('campusFilter');
  const previous = filter.value;
  const options = campuses.map(campus => `<option value="${escapeHtml(campus)}">${escapeHtml(campus)}</option>`).join('');
  filter.innerHTML = `<option value="">All campuses</option>${options}`;
  filter.value = campuses.includes(previous) ? previous : '';
  $('campusOptions').innerHTML = campuses.map(campus => `<option value="${escapeHtml(campus)}"></option>`).join('');
}

function updateCheckInRequirements() {
  const requiresCheckIn = ['present', 'late'].includes($('recordStatus').value);
  $('recordCheckIn').required = requiresCheckIn;
  if (!requiresCheckIn) {
    $('recordCheckIn').value = '';
    $('recordCheckOut').value = '';
  } else if (!$('recordCheckIn').value && $('recordDate').value === today) {
    $('recordCheckIn').value = dateTimeInputValue(new Date());
  }
}

function updateBulkCheckInRequirements() {
  const requiresCheckIn = ['present', 'late'].includes($('bulkStatus').value);
  $('bulkCheckIn').required = requiresCheckIn;
  if (!requiresCheckIn) {
    $('bulkCheckIn').value = '';
  } else if (!$('bulkCheckIn').value && $('bulkDate').value === today) {
    $('bulkCheckIn').value = dateTimeInputValue(new Date());
  }
}

function closeBulkDialog() {
  if ($('bulkAttendanceDialog').open) $('bulkAttendanceDialog').close();
}

function unmarkedStudents() {
  const markedIds = new Set(records.map(record => record.userId));
  return students.filter(student => !markedIds.has(student.id));
}

function openBulkDialog() {
  const unmarked = unmarkedStudents();
  if (!unmarked.length) {
    setNotice('Every active student already has an attendance record for this date.', 'success');
    return;
  }
  $('bulkAttendanceForm').reset();
  $('bulkDate').value = $('attendanceDate').value;
  $('bulkStatus').value = 'present';
  $('bulkCampus').value = campuses[0] || '';
  $('bulkSummary').textContent = `${unmarked.length} active student${unmarked.length === 1 ? '' : 's'} will be marked.`;
  setBulkDialogNotice('');
  updateBulkCheckInRequirements();
  $('bulkAttendanceDialog').showModal();
  $('bulkStatus').focus();
}

function setBulkDialogNotice(message, type = '') {
  const notice = $('bulkDialogNotice');
  notice.textContent = message;
  notice.className = `dialog-notice${type ? ` ${type}` : ''}`;
  notice.hidden = !message;
}

function populateStudentOptions(selectedId = '') {
  const alreadyMarked = new Set(records.map(record => record.userId));
  const available = activeRecord
    ? students
    : students.filter(student => !alreadyMarked.has(student.id));
  $('studentSelect').innerHTML = available.length
    ? available.map(student => `<option value="${escapeHtml(student.id)}">${escapeHtml(studentName(student))} · ${escapeHtml(student.email || '')}</option>`).join('')
    : '<option value="">All active students have a record for this date</option>';
  $('studentSelect').disabled = Boolean(activeRecord) || available.length === 0;
  if (selectedId && available.some(student => student.id === selectedId)) $('studentSelect').value = selectedId;
}

function openDialog(record = null, selectedStudentId = '') {
  activeRecord = record;
  setDialogNotice('');
  $('attendanceForm').reset();
  $('recordDate').value = $('attendanceDate').value;
  $('recordDate').max = today;
  populateStudentOptions(record?.userId || selectedStudentId);
  $('dialogTitle').textContent = record ? 'Edit attendance record' : 'Record attendance';
  $('saveAttendance').textContent = record ? 'Save changes' : 'Save record';
  $('recordStatus').value = record?.status || 'present';
  $('recordCampus').value = record?.campus || campuses[0] || '';
  $('recordLocation').value = record?.location || '';
  $('recordCheckIn').value = timestampDate(record?.checkInAt)
    ? dateTimeInputValue(timestampDate(record.checkInAt))
    : record || $('recordDate').value !== today ? '' : dateTimeInputValue(new Date());
  $('recordCheckOut').value = timestampDate(record?.checkOutAt)
    ? dateTimeInputValue(timestampDate(record.checkOutAt))
    : '';
  $('recordNotes').value = record?.notes || '';
  updateCheckInRequirements();
  $('attendanceDialog').showModal();
  (record ? $('recordStatus') : $('studentSelect')).focus();
}

function closeDialog() {
  if ($('attendanceDialog').open) $('attendanceDialog').close();
  activeRecord = null;
}

async function loadRoster() {
  const snapshot = await getDocs(query(collection(db, 'users'), where('role', '==', 'student')));
  students = snapshot.docs
    .map(studentDoc => ({ id: studentDoc.id, ...studentDoc.data() }))
    .filter(student => student.status === 'active')
    .sort((first, second) => studentName(first).localeCompare(studentName(second)));
  renderRows();
}

function subscribeToRecords() {
  if (unsubscribeRecords) unsubscribeRecords();
  const selectedDate = $('attendanceDate').value;
  $('attendanceRows').innerHTML = '<tr><td class="table-message" colspan="6">Loading attendance records…</td></tr>';
  unsubscribeRecords = onSnapshot(
    query(collection(db, recordsCollection), where('date', '==', selectedDate)),
    snapshot => {
      records = snapshot.docs.map(recordDoc => ({ id: recordDoc.id, ...recordDoc.data() }));
      recordsUpdatedAt = new Date();
      renderRows();
    },
    error => {
      $('attendanceRows').innerHTML = '<tr><td class="table-message" colspan="6">Attendance data could not be loaded.</td></tr>';
      setNotice(`Could not load live attendance records: ${error.message}`, 'error');
    }
  );
}

function subscribeToCampuses() {
  unsubscribeCampuses = onSnapshot(collection(db, 'instituteEntities'), snapshot => {
    campuses = snapshot.docs
      .map(campusDoc => campusDoc.data())
      .filter(entity => entity.category === 'campus' && entity.status !== 'inactive')
      .map(entity => entity.name)
      .filter(name => typeof name === 'string' && name.trim())
      .sort((first, second) => first.localeCompare(second));
    renderCampusOptions();
  }, error => setNotice(`Could not load campus options: ${error.message}`, 'error'));
}

async function verifyAccess(user) {
  const [profileSnapshot, adminSnapshot] = await Promise.all([
    getDoc(doc(db, 'users', user.uid)),
    getDoc(doc(db, 'admins', user.uid))
  ]);
  if (!profileSnapshot.exists() || profileSnapshot.data().status !== 'active') {
    throw new Error('An active EduVerse account is required to access attendance management.');
  }
  if (!adminSnapshot.exists()) {
    throw new Error('Administrator access is required to view and manage attendance records.');
  }

  currentUser = user;
  currentUserName = studentName(profileSnapshot.data()).slice(0, 120);
  await loadRoster();
  $('accountLabel').textContent = 'Administrator';
  [
    $('exportAttendance'),
    $('bulkAttendance'),
    $('refreshAttendance'),
    $('addAttendance'),
    $('attendanceSearch'),
    $('attendanceDate'),
    $('campusFilter'),
    $('statusFilter')
  ].forEach(control => { control.disabled = false; });

  subscribeToCampuses();
  subscribeToRecords();
}

function csvCell(value) {
  const text = String(value ?? '');
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function exportCsv() {
  const visible = getVisibleRecords();
  if (!visible.length) return;
  const rows = [
    ['Date', 'Student', 'Email', 'Campus', 'Location', 'Status', 'Check-in', 'Check-out', 'Notes'],
    ...visible.map(record => [
      record.date,
      record.studentName,
      record.email,
      record.campus,
      record.location,
      statusLabels[record.status] || record.status,
      timestampDate(record.checkInAt)?.toISOString() || '',
      timestampDate(record.checkOutAt)?.toISOString() || '',
      record.notes
    ])
  ];
  const content = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `eduverse-attendance-${$('attendanceDate').value}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function saveRecord(event) {
  event.preventDefault();
  if (!currentUser) return;

  const isEditing = Boolean(activeRecord);
  const date = $('recordDate').value;
  const status = $('recordStatus').value;
  const student = students.find(item => item.id === (activeRecord?.userId || $('studentSelect').value))
    || (activeRecord
      ? { id: activeRecord.userId, fullName: activeRecord.studentName, email: activeRecord.email || '' }
      : null);
  if (!student) {
    setDialogNotice('Select an active student before saving.', 'error');
    return;
  }
  if (!date || date > today) {
    setDialogNotice('Attendance can only be recorded for today or an earlier date.', 'error');
    return;
  }

  const checkInValue = $('recordCheckIn').value;
  const checkOutValue = $('recordCheckOut').value;
  if (['present', 'late'].includes(status) && !checkInValue) {
    setDialogNotice('A check-in time is required for present or late attendance.', 'error');
    return;
  }
  if (!['present', 'late'].includes(status) && (checkInValue || checkOutValue)) {
    setDialogNotice('Clear check-in and check-out times for absent or excused records.', 'error');
    return;
  }

  const checkInDate = checkInValue ? new Date(checkInValue) : null;
  const checkOutDate = checkOutValue ? new Date(checkOutValue) : null;
  if ((checkInDate && Number.isNaN(checkInDate.getTime())) || (checkOutDate && Number.isNaN(checkOutDate.getTime()))) {
    setDialogNotice('Enter valid check-in and check-out times.', 'error');
    return;
  }
  if ([checkInDate, checkOutDate].some(value => value && dateKey(value) !== date)) {
    setDialogNotice('Check-in and check-out must fall on the attendance date.', 'error');
    return;
  }
  const now = new Date();
  if ([checkInDate, checkOutDate].some(value => value && value > now)) {
    setDialogNotice('Attendance times cannot be in the future.', 'error');
    return;
  }
  if (checkOutDate && (!checkInDate || checkOutDate <= checkInDate)) {
    setDialogNotice('Check-out must be later than check-in.', 'error');
    return;
  }

  const recordId = `${date}_${student.id}`;
  const recordRef = doc(db, recordsCollection, recordId);
  const eventRef = doc(collection(db, eventsCollection));
  const saveButton = $('saveAttendance');
  saveButton.disabled = true;
  setDialogNotice('');
  try {
    await runTransaction(db, async transaction => {
      const existingSnapshot = await transaction.get(recordRef);
      if (!isEditing && existingSnapshot.exists()) {
        throw new Error('This student already has an attendance record for the selected date. Refresh the register and edit the existing record.');
      }
      if (isEditing && !existingSnapshot.exists()) {
        throw new Error('This attendance record no longer exists. Refresh the register before making changes.');
      }

      const existing = existingSnapshot.exists() ? existingSnapshot.data() : null;
      const recordData = {
        userId: student.id,
        studentName: (existing?.studentName || studentName(student)).slice(0, 120),
        email: existing?.email ?? student.email ?? '',
        date,
        status,
        campus: $('recordCampus').value.trim(),
        location: $('recordLocation').value.trim(),
        checkInAt: checkInDate,
        checkOutAt: checkOutDate,
        notes: $('recordNotes').value.trim(),
        createdAt: existing?.createdAt || serverTimestamp(),
        createdBy: existing?.createdBy || currentUser.uid,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid
      };
      transaction.set(recordRef, recordData);
      transaction.set(eventRef, {
        recordId,
        date,
        userId: student.id,
        action: existing ? (existing.checkOutAt || !checkOutDate ? 'corrected' : 'checked_out') : 'marked',
        previousStatus: existing?.status || 'none',
        status,
        actorUid: currentUser.uid,
        actorName: currentUserName,
        occurredAt: serverTimestamp()
      });
    });
    closeDialog();
    setNotice(`${studentName(student)}'s attendance was ${isEditing ? 'updated' : 'recorded'}.`, 'success');
  } catch (error) {
    setDialogNotice(`Could not save attendance: ${error.message}`, 'error');
  } finally {
    saveButton.disabled = false;
  }
}

async function saveBulkRecords(event) {
  event.preventDefault();
  if (!currentUser) return;

  const date = $('bulkDate').value;
  const status = $('bulkStatus').value;
  const campus = $('bulkCampus').value.trim();
  const location = $('bulkLocation').value.trim();
  const notes = $('bulkNotes').value.trim();
  const unmarked = unmarkedStudents();

  if (!date || date > today) {
    setBulkDialogNotice('Bulk attendance can only be recorded for today or an earlier date.', 'error');
    return;
  }
  if (!campus) {
    setBulkDialogNotice('Enter a campus before marking attendance.', 'error');
    return;
  }
  if (!unmarked.length) {
    setBulkDialogNotice('Every active student now has an attendance record for this date.', 'error');
    return;
  }

  const checkInValue = $('bulkCheckIn').value;
  if (['present', 'late'].includes(status) && !checkInValue) {
    setBulkDialogNotice('A check-in time is required for present or late attendance.', 'error');
    return;
  }
  const checkInDate = checkInValue ? new Date(checkInValue) : null;
  if (checkInDate && (Number.isNaN(checkInDate.getTime()) || dateKey(checkInDate) !== date)) {
    setBulkDialogNotice('Check-in must be a valid time on the selected attendance date.', 'error');
    return;
  }
  if (checkInDate && checkInDate > new Date()) {
    setBulkDialogNotice('Attendance times cannot be in the future.', 'error');
    return;
  }

  const saveButton = $('saveBulkAttendance');
  saveButton.disabled = true;
  setBulkDialogNotice('Saving bulk attendance…', 'info');
  try {
    const chunkSize = 200;
    for (let start = 0; start < unmarked.length; start += chunkSize) {
      const batch = writeBatch(db);
      const chunk = unmarked.slice(start, start + chunkSize);
      chunk.forEach(student => {
        const recordId = `${date}_${student.id}`;
        const recordRef = doc(db, recordsCollection, recordId);
        const eventRef = doc(collection(db, eventsCollection));
        batch.set(recordRef, {
          userId: student.id,
          studentName: studentName(student).slice(0, 120),
          email: student.email ?? '',
          date,
          status,
          campus,
          location,
          checkInAt: checkInDate,
          checkOutAt: null,
          notes,
          createdAt: serverTimestamp(),
          createdBy: currentUser.uid,
          updatedAt: serverTimestamp(),
          updatedBy: currentUser.uid
        });
        batch.set(eventRef, {
          recordId,
          date,
          userId: student.id,
          action: 'marked',
          previousStatus: 'none',
          status,
          actorUid: currentUser.uid,
          actorName: currentUserName,
          occurredAt: serverTimestamp()
        });
      });
      await batch.commit();
    }
    closeBulkDialog();
    setNotice(`Bulk attendance marked for ${unmarked.length} student${unmarked.length === 1 ? '' : 's'}.`, 'success');
  } catch (error) {
    setBulkDialogNotice(`Could not mark bulk attendance: ${error.message}`, 'error');
  } finally {
    saveButton.disabled = false;
  }
}

async function checkOut(record) {
  if (!currentUser || !record) return;
  if (record.date !== today) {
    setNotice('Check-out can only be recorded on the attendance date. Edit the record to correct a historical entry.', 'error');
    return;
  }
  if (!window.confirm(`Record check-out for ${record.studentName}?`)) return;
  try {
    const recordRef = doc(db, recordsCollection, record.id);
    const eventRef = doc(collection(db, eventsCollection));
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(recordRef);
      if (!snapshot.exists()) throw new Error('This attendance record no longer exists.');
      const current = snapshot.data();
      if (!current.checkInAt || current.checkOutAt) throw new Error('This record cannot be checked out again.');
      transaction.update(recordRef, { checkOutAt: new Date(), updatedAt: serverTimestamp(), updatedBy: currentUser.uid });
      transaction.set(eventRef, {
        recordId: record.id,
        date: current.date,
        userId: current.userId,
        action: 'checked_out',
        previousStatus: current.status,
        status: current.status,
        actorUid: currentUser.uid,
        actorName: currentUserName,
        occurredAt: serverTimestamp()
      });
    });
    setNotice(`${record.studentName}'s check-out was recorded.`, 'success');
  } catch (error) {
    setNotice(`Could not record check-out: ${error.message}`, 'error');
  }
}

$('addAttendance').addEventListener('click', () => {
  if (!students.length) {
    setNotice('There are no active student accounts to record. Activate student accounts first.', 'error');
    return;
  }
  if (students.length === records.filter(record => students.some(student => student.id === record.userId)).length) {
    setNotice('Every active student already has a record for this date. Use Edit to make a correction.', 'info');
    return;
  }
  openDialog();
});
$('bulkAttendance').addEventListener('click', openBulkDialog);
$('closeBulkDialog').addEventListener('click', closeBulkDialog);
$('cancelBulkDialog').addEventListener('click', closeBulkDialog);
$('bulkAttendanceDialog').addEventListener('cancel', event => {
  event.preventDefault();
  closeBulkDialog();
});
$('bulkStatus').addEventListener('change', updateBulkCheckInRequirements);
$('bulkAttendanceForm').addEventListener('submit', event => { void saveBulkRecords(event); });
$('refreshAttendance').addEventListener('click', async () => {
  $('refreshAttendance').disabled = true;
  try {
    await loadRoster();
    subscribeToRecords();
    setNotice('Attendance roster refreshed. Live records will continue to update automatically.', 'success');
  } catch (error) {
    setNotice(`Could not refresh the student roster: ${error.message}`, 'error');
  } finally {
    $('refreshAttendance').disabled = false;
  }
});
$('exportAttendance').addEventListener('click', exportCsv);
$('attendanceDate').addEventListener('change', () => {
  if ($('attendanceDate').value > today) {
    $('attendanceDate').value = today;
    setNotice('Future attendance dates are not available.', 'error');
    return;
  }
  subscribeToRecords();
  renderRows();
});
[$('attendanceSearch'), $('campusFilter'), $('statusFilter')].forEach(control => {
  control.addEventListener(control === $('attendanceSearch') ? 'input' : 'change', renderRows);
});
$('attendanceRows').addEventListener('click', event => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const markButton = target.closest('[data-mark-id]');
  if (markButton) {
    openDialog(null, markButton.dataset.markId);
    return;
  }
  const editButton = target.closest('[data-edit-id]');
  if (editButton) {
    const record = records.find(item => item.id === editButton.dataset.editId);
    if (record) openDialog(record);
    return;
  }
  const checkOutButton = target.closest('[data-checkout-id]');
  if (checkOutButton) {
    const record = records.find(item => item.id === checkOutButton.dataset.checkoutId);
    void checkOut(record);
  }
});
$('recordStatus').addEventListener('change', updateCheckInRequirements);
$('attendanceForm').addEventListener('submit', event => { void saveRecord(event); });
$('closeDialog').addEventListener('click', closeDialog);
$('cancelDialog').addEventListener('click', closeDialog);
$('attendanceDialog').addEventListener('cancel', event => {
  event.preventDefault();
  closeDialog();
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    sessionStorage.setItem('eduverse-auth-notice', 'Sign in with an active administrator account to continue.');
    window.location.replace('../../');
    return;
  }
  try {
    await verifyAccess(user);
  } catch (error) {
    setNotice(error.message, 'error');
    $('accountLabel').textContent = 'Access restricted';
    $('attendanceRows').innerHTML = '<tr><td class="table-message" colspan="6">Administrator access is required to view attendance records.</td></tr>';
  }
});

window.addEventListener('pagehide', () => {
  if (unsubscribeRecords) unsubscribeRecords();
  if (unsubscribeCampuses) unsubscribeCampuses();
});
