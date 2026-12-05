import { auth, db } from '../../firebase-config.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  updateDoc
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const $ = id => document.getElementById(id);
const collectionName = 'instituteEntities';
const categoryLabels = {
  campus: 'Campus',
  domain: 'Tech Domain',
  academics: 'Academics',
  trade: 'Trade Group',
  track: 'Career Track'
};
const categoryDescriptions = {
  campus: 'Physical locations and campus assignments',
  domain: 'Technology fields managed by this institute',
  academics: 'Programs, curriculum and academic terms',
  trade: 'Technical and vocational trade groups',
  track: 'Professional pathways learners can pursue'
};
const categoryIcons = { campus: 'CA', domain: 'TD', academics: 'AC', trade: 'TG', track: 'CT' };

let entities = [];
let activeCategory = 'overview';
let activeEntity = null;
let isAdmin = false;
let unsubscribeEntities = null;

const starterEntities = [
  { category: 'campus', name: 'Main Campus', description: 'Central campus and primary administration hub', status: 'active' },
  { category: 'campus', name: 'North Campus', description: 'North district campus serving regional students', status: 'active' },
  { category: 'campus', name: 'Online Campus', description: 'Virtual learning campus for remote education', status: 'active' },
  { category: 'domain', name: 'Software & Computing', description: 'Software engineering and application development', status: 'active' },
  { category: 'domain', name: 'Data & Artificial Intelligence', description: 'Data science, machine learning and AI', status: 'active' },
  { category: 'domain', name: 'Networks & Cybersecurity', description: 'Infrastructure, networking and information security', status: 'active' },
  { category: 'domain', name: 'Engineering & Electronics', description: 'Hardware, systems engineering and embedded technology', status: 'active' },
  { category: 'academics', name: 'Academic Programs', description: 'Qualifications and structured study pathways', status: 'active' },
  { category: 'academics', name: 'Curriculum', description: 'Courses, outcomes and learning requirements', status: 'active' },
  { category: 'academics', name: 'Academic Terms', description: 'Academic dates and term schedules', status: 'active' },
  { category: 'trade', name: 'Construction & Building', description: 'Carpentry, masonry and site operations', status: 'active' },
  { category: 'trade', name: 'Electrical & Energy', description: 'Electrical installation and renewable energy', status: 'active' },
  { category: 'trade', name: 'Automotive & Mechanical', description: 'Vehicle service and mechanical systems', status: 'active' },
  { category: 'trade', name: 'Hospitality & Culinary', description: 'Food preparation, catering and hospitality', status: 'active' },
  { category: 'track', name: 'Software Developer', description: 'Build and maintain software applications', status: 'active' },
  { category: 'track', name: 'Data Scientist', description: 'Analyze data and develop predictive models', status: 'active' },
  { category: 'track', name: 'Cybersecurity Analyst', description: 'Protect systems, networks and information', status: 'active' },
  { category: 'track', name: 'Network Engineer', description: 'Design and operate secure network systems', status: 'active' }
];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'IN';
}

function setNotice(message, type = '') {
  const notice = $('pageNotice');
  notice.textContent = message;
  notice.className = `institute-notice${type ? ` ${type}` : ''}`;
  notice.hidden = !message;
}

function setDialogNotice(message, type = '') {
  const notice = $('dialogNotice');
  notice.textContent = message;
  notice.className = `dialog-notice${type ? ` ${type}` : ''}`;
  notice.hidden = !message;
}

function countFor(category) {
  return entities.filter(entity => entity.category === category).length;
}

function renderStats() {
  $('campusCount').textContent = String(countFor('campus'));
  $('domainCount').textContent = String(countFor('domain'));
  $('academicCount').textContent = String(countFor('academics'));
  $('tradeCount').textContent = String(countFor('trade'));
  $('trackCount').textContent = String(countFor('track'));
}

function filteredEntities(category) {
  const query = $('entitySearch').value.trim().toLowerCase();
  const status = $('statusFilter').value;
  return entities
    .filter(entity => entity.category === category)
    .filter(entity => !status || (entity.status || 'active') === status)
    .filter(entity => {
      if (!query) return true;
      return [entity.name, entity.description, entity.category]
        .join(' ')
        .toLowerCase()
        .includes(query);
    })
    .sort((first, second) => (first.name || '').localeCompare(second.name || ''));
}

function renderOverview() {
  const grid = $('overviewGrid');
  grid.innerHTML = Object.keys(categoryLabels).map(category => {
    const count = countFor(category);
    return `<article class="overview-card">
      <div class="overview-icon">${categoryIcons[category]}</div>
      <h3>${categoryLabels[category]}</h3>
      <p>${count} ${count === 1 ? 'live record' : 'live records'}<br>${escapeHtml(categoryDescriptions[category])}</p>
      <button type="button" data-open-category="${category}">Open section</button>
    </article>`;
  }).join('');
  $('overviewCount').textContent = `${entities.length} total records`;
}

function renderCatalog() {
  if (activeCategory === 'overview') {
    renderOverview();
    return;
  }
  const visible = filteredEntities(activeCategory);
  $('catalogTitle').textContent = activeCategory === 'campus'
    ? 'Campus Network'
    : `${categoryLabels[activeCategory]} Directory`;
  $('catalogDescription').textContent = categoryDescriptions[activeCategory];
  $('catalogCount').textContent = `${visible.length} ${visible.length === 1 ? 'record' : 'records'}`;
  const grid = $('entityGrid');

  if (!visible.length) {
    const filtered = $('entitySearch').value || $('statusFilter').value;
    const seedAction = !filtered && isAdmin && entities.length === 0
      ? '<button class="institute-button primary" type="button" id="seedInstitute">Load starter records</button>'
      : '';
    grid.innerHTML = `<div class="catalog-empty"><div><strong>${filtered ? 'No matching records' : `No ${categoryLabels[activeCategory].toLowerCase()} records`}</strong><span>${filtered ? 'Try adjusting your search or status filter.' : 'Add the first record or load the starter catalog.'}</span>${seedAction}</div></div>`;
    return;
  }

  grid.innerHTML = visible.map(entity => {
    const status = entity.status || 'active';
    const statusLabel = status === 'active' ? 'Active' : 'Inactive';
    return `<article class="entity-card">
      <div class="entity-icon">${escapeHtml(initials(entity.name))}</div>
      <div><h3>${escapeHtml(entity.name)}</h3><p>${escapeHtml(entity.description || 'No description provided')}</p></div>
      <div class="entity-card-actions">
        <span class="status ${status === 'inactive' ? 'status-inactive' : 'active-status'}">${statusLabel}</span>
        <button type="button" data-edit-id="${escapeHtml(entity.id)}" ${isAdmin ? '' : 'disabled'}>Edit</button>
        <button class="delete-action" type="button" data-delete-id="${escapeHtml(entity.id)}" ${isAdmin ? '' : 'disabled'}>Delete</button>
      </div>
    </article>`;
  }).join('');
}

function render() {
  renderStats();
  renderOverview();
  renderCatalog();
}

function activateTab(category) {
  activeCategory = category;
  document.querySelectorAll('[data-tab]').forEach(tab => {
    const active = tab.dataset.tab === category;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('[data-panel]').forEach(panel => panel.classList.remove('active'));
  if (category === 'overview') {
    $('overviewPanel').classList.add('active');
    $('overviewPanel').hidden = false;
    $('catalogPanel').classList.remove('active');
    $('catalogPanel').hidden = true;
  } else {
    $('overviewPanel').classList.remove('active');
    $('overviewPanel').hidden = true;
    $('catalogPanel').classList.add('active');
    $('catalogPanel').hidden = false;
  }
  const addLabels = {
    overview: 'Add Campus',
    campus: 'Add Campus',
    domain: 'Add Tech Domain',
    academics: 'Add Academic',
    trade: 'Add Trade Group',
    track: 'Add Career Track'
  };
  $('addItem').textContent = `+ ${addLabels[category]}`;
  localStorage.setItem('eduverse-institute-active-tab', category);
  renderCatalog();
}

function openDialog(entity = null) {
  activeEntity = entity;
  setDialogNotice('');
  $('entityName').value = entity?.name || '';
  $('entityDescription').value = entity?.description || '';
  $('entityStatus').value = entity?.status || 'active';
  $('entityCategory').value = entity?.category || (activeCategory === 'overview' ? 'campus' : activeCategory);
  $('entityCategory').disabled = Boolean(entity);
  $('dialogTitle').textContent = entity ? 'Edit institute record' : `Add ${categoryLabels[$('entityCategory').value].toLowerCase()}`;
  $('saveEntity').textContent = entity ? 'Save changes' : 'Add record';
  $('entityDialog').showModal();
  $('entityName').focus();
}

function closeDialog() {
  if ($('entityDialog').open) $('entityDialog').close();
  activeEntity = null;
}

async function loadLiveCatalog() {
  if (unsubscribeEntities) unsubscribeEntities();
  setNotice('');
  $('refreshEntities').disabled = true;
  unsubscribeEntities = onSnapshot(collection(db, collectionName), snapshot => {
    entities = snapshot.docs.map(entityDoc => ({ id: entityDoc.id, ...entityDoc.data() }));
    render();
    $('refreshEntities').disabled = false;
  }, error => {
    $('refreshEntities').disabled = false;
    setNotice(`Could not load live institute data: ${error.message}`, 'error');
  });
}

async function verifyAccess(user) {
  const [profileSnapshot, adminSnapshot] = await Promise.all([
    getDoc(doc(db, 'users', user.uid)),
    getDoc(doc(db, 'admins', user.uid))
  ]);
  if (!profileSnapshot.exists() || profileSnapshot.data().status !== 'active') {
    throw new Error('Your active account profile is required to access institute management.');
  }
  isAdmin = adminSnapshot.exists();
  $('accountLabel').textContent = isAdmin ? 'Administrator' : 'Read-only access';
  $('addItem').disabled = !isAdmin;
  $('refreshEntities').disabled = false;
  $('entitySearch').disabled = false;
  $('statusFilter').disabled = false;
  await loadLiveCatalog();
}

document.querySelectorAll('[data-tab]').forEach(tab => {
  tab.addEventListener('click', () => activateTab(tab.dataset.tab));
});
document.addEventListener('click', event => {
  const openCategory = event.target.closest('[data-open-category]');
  if (openCategory) activateTab(openCategory.dataset.openCategory);
  if (event.target.closest('#seedInstitute')) {
    if (!isAdmin) return;
    Promise.all(starterEntities.map(entity => addDoc(collection(db, collectionName), {
      ...entity,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })))
      .then(() => setNotice('Starter institute catalog loaded.', 'success'))
      .catch(error => setNotice(`Could not load starter records: ${error.message}`, 'error'));
  }
  const edit = event.target.closest('[data-edit-id]');
  if (edit) {
    const entity = entities.find(item => item.id === edit.dataset.editId);
    if (entity) openDialog(entity);
  }
  const remove = event.target.closest('[data-delete-id]');
  if (remove) {
    const entity = entities.find(item => item.id === remove.dataset.deleteId);
    if (entity && window.confirm(`Delete "${entity.name}"? This cannot be undone.`)) {
      deleteDoc(doc(db, collectionName, entity.id))
        .then(() => setNotice('Institute record deleted.', 'success'))
        .catch(error => setNotice(`Could not delete record: ${error.message}`, 'error'));
    }
  }
});

$('refreshEntities').addEventListener('click', () => {
  loadLiveCatalog();
  setNotice('Live institute catalog refreshed.', 'success');
});
$('entitySearch').addEventListener('input', renderCatalog);
$('statusFilter').addEventListener('change', renderCatalog);
$('addItem').addEventListener('click', () => openDialog());
$('closeDialog').addEventListener('click', closeDialog);
$('cancelDialog').addEventListener('click', closeDialog);
$('entityCategory').addEventListener('change', () => {
  if (!activeEntity) $('dialogTitle').textContent = `Add ${categoryLabels[$('entityCategory').value].toLowerCase()}`;
});
$('entityDialog').addEventListener('cancel', event => {
  event.preventDefault();
  closeDialog();
});
$('entityForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!isAdmin) {
    setDialogNotice('Administrator access is required to change institute records.', 'error');
    return;
  }
  const name = $('entityName').value.trim();
  const description = $('entityDescription').value.trim();
  if (!name || !description) {
    setDialogNotice('Name and description are required.', 'error');
    return;
  }
  $('saveEntity').disabled = true;
  try {
    const data = {
      name,
      description,
      category: $('entityCategory').value,
      status: $('entityStatus').value,
      updatedAt: serverTimestamp()
    };
    if (activeEntity) {
      await updateDoc(doc(db, collectionName, activeEntity.id), data);
      setNotice('Institute record updated.', 'success');
    } else {
      await addDoc(collection(db, collectionName), { ...data, createdAt: serverTimestamp() });
      setNotice('Institute record added.', 'success');
    }
    closeDialog();
  } catch (error) {
    setDialogNotice(`Could not save record: ${error.message}`, 'error');
  } finally {
    $('saveEntity').disabled = false;
  }
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    sessionStorage.setItem('eduverse-auth-notice', 'Sign in with an active EduVerse account to continue.');
    window.location.replace('../../');
    return;
  }
  try {
    await verifyAccess(user);
  } catch (error) {
    setNotice(error.message, 'error');
    $('addItem').disabled = true;
  }
});

const initialTab = localStorage.getItem('eduverse-institute-active-tab');
activateTab(document.querySelector(`[data-tab="${initialTab}"]`) ? initialTab : 'overview');
