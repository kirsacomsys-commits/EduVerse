const tabs = Array.from(document.querySelectorAll('[data-tab]'));
const panels = Array.from(document.querySelectorAll('[data-panel]'));
const cards = Array.from(document.querySelectorAll('.application-card'));
const addButton = document.getElementById('addItem');
const routeLabel = document.getElementById('routeLabel');
const pipelineStatus = document.getElementById('pipelineStatus');

const stageOrder = ['inquiry', 'counseling', 'registration', 'payment', 'admission', 'enrollment'];
const stateKey = 'eduverse-application-Ayesha-Khan';
const defaultState = {
  stage: 'inquiry',
  routeBranch: null,
  feeGenerated: false,
  feeReceived: false,
  admissionConfirmed: false,
  certificateRequired: false,
  enrolled: false,
  examAllowed: false
};

let application = { ...defaultState };
try {
  application = { ...defaultState, ...JSON.parse(localStorage.getItem(stateKey) || '{}') };
} catch (error) {
  localStorage.removeItem(stateKey);
}

function saveApplication() {
  localStorage.setItem(stateKey, JSON.stringify(application));
}

function getRouteStage() {
  const match = window.location.hash.match(/^#\/student\/([a-z-]+)$/);
  return match?.[1] || null;
}

function activateTab(tabName) {
  tabs.forEach(tab => {
    const active = tab.dataset.tab === tabName;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  panels.forEach(panel => {
    const active = panel.dataset.panel === tabName;
    panel.classList.toggle('active', active);
    panel.hidden = !active;
  });

  const labels = {
    inquiry: 'New Inquiry',
    counseling: 'Schedule Counseling',
    registration: 'Register Applicant',
    payment: 'Record Payment',
    admission: 'Review Admissions',
    enrollment: 'Enroll Student'
  };
  addButton.textContent = labels[tabName];
  routeLabel.textContent = tabName.charAt(0).toUpperCase() + tabName.slice(1);
  localStorage.setItem('eduverse-student-active-tab', tabName);
}

function navigateToStage(tabName) {
  activateTab(tabName);
  const hash = `#/student/${tabName}`;
  if (window.location.hash !== hash) {
    window.history.pushState({ stage: tabName }, '', hash);
  }
}

function renderStageGates() {
  const activeIndex = stageOrder.indexOf(application.stage);

  cards.forEach(card => {
    const cardIndex = stageOrder.indexOf(card.dataset.stage);
    let isVisible = cardIndex <= activeIndex;
    if (card.dataset.stage === 'counseling') {
      isVisible = application.routeBranch === 'counseling'
        && application.stage === 'counseling';
    }
    if (card.dataset.stage === 'registration') {
      isVisible = application.routeBranch !== null
        && application.stage === 'registration';
    }
    if (card.dataset.stage === 'admission') isVisible = application.feeReceived;
    if (card.dataset.stage === 'enrollment') isVisible = application.admissionConfirmed;
    card.dataset.stageVisible = isVisible ? 'true' : 'false';
    card.hidden = !isVisible;
  });

  panels.forEach(panel => {
    const grid = panel.querySelector('.entity-grid');
    if (!grid) return;
    let empty = grid.querySelector('.workflow-empty');
    if (!empty) {
      empty = document.createElement('div');
      empty.className = 'workflow-empty';
      grid.appendChild(empty);
    }
    const visibleCards = Array.from(grid.querySelectorAll('.application-card'))
      .filter(card => !card.hidden);
    empty.hidden = visibleCards.length > 0;
    if (!empty.hidden) {
      const requiredStage = panel.dataset.panel;
      empty.innerHTML = `<strong>No confirmed ${requiredStage} records</strong><span>Complete and confirm the previous stage first.</span>`;
    }
  });

  document.querySelectorAll('[data-stage-count]').forEach(count => {
    const panel = count.closest('.tab-panel');
    const visible = panel ? Array.from(panel.querySelectorAll('.application-card')).filter(card => !card.hidden).length : 0;
    count.textContent = `${visible} record${visible === 1 ? '' : 's'}`;
  });

  document.querySelectorAll('[data-step]').forEach((step, index) => {
    const isCounseling = step.dataset.step === 'counseling';
    const skipped = isCounseling && application.routeBranch === 'direct';
    step.hidden = skipped;
    step.classList.toggle('active', !skipped && index <= activeIndex);
    step.classList.toggle('complete', !skipped && index < activeIndex);
  });

  const stageLabels = {
    inquiry: 'Inquiry',
    counseling: 'Counseling Approved',
    registration: 'Registration Approved',
    payment: application.feeReceived ? 'Payment Received' : 'Payment Scheduled',
    admission: 'Admission Confirmed',
    enrollment: application.examAllowed ? 'Exam Eligible' : 'Enrolled'
  };
  pipelineStatus.textContent = stageLabels[application.stage];

  const feeText = document.getElementById('feeScheduleText');
  if (feeText) {
    feeText.textContent = application.feeGenerated
      ? 'Fee INV-2026-0041 generated · Registration Rs. 5,000 · Tuition Rs. 45,000'
      : 'Registration Rs. 5,000 · Tuition Rs. 45,000';
  }

  const certificate = document.getElementById('certificateRequired');
  if (certificate) certificate.checked = application.certificateRequired;

  const enrollmentText = document.getElementById('enrollmentText');
  if (enrollmentText) {
    enrollmentText.textContent = application.certificateRequired
      ? 'Computer Science · Main Campus · Semester 1 · Certificate track included'
      : 'Computer Science · Main Campus · Semester 1';
  }

  document.querySelectorAll('[data-applicant-status]').forEach(status => {
    const card = status.closest('.application-card');
    if (!card) return;
    const cardIndex = stageOrder.indexOf(card.dataset.stage);
    if (cardIndex < activeIndex) status.textContent = 'Confirmed';
  });

  const examButton = document.querySelector('[data-action="allow-exam"]');
  if (examButton) {
    examButton.disabled = !application.enrolled;
    examButton.textContent = application.examAllowed ? 'Exam Allowed' : 'Allow for Exams';
  }

  applyCardFilters();
}

tabs.forEach(tab => {
  tab.addEventListener('click', () => navigateToStage(tab.dataset.tab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const index = tabs.indexOf(tab);
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const next = tabs[(index + direction + tabs.length) % tabs.length];
    navigateToStage(next.dataset.tab);
    next.focus();
  });
});

window.addEventListener('popstate', () => {
  const stage = getRouteStage();
  if (stage && panels.some(panel => panel.dataset.panel === stage)) activateTab(stage);
});
window.addEventListener('hashchange', () => {
  const stage = getRouteStage();
  if (stage && panels.some(panel => panel.dataset.panel === stage)) activateTab(stage);
});

document.querySelectorAll('[data-step]').forEach(step => {
  step.setAttribute('role', 'button');
  step.setAttribute('tabindex', '0');
  const navigate = () => navigateToStage(step.dataset.step);
  step.addEventListener('click', navigate);
  step.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      navigate();
    }
  });
});

document.querySelectorAll('[data-action]').forEach(button => {
  button.addEventListener('click', () => {
    const action = button.dataset.action;

    if (action === 'assign-counseling' && application.stage === 'inquiry') {
      application.routeBranch = 'counseling';
      application.stage = 'counseling';
    }
    if (action === 'direct-registration' && application.stage === 'inquiry') {
      application.routeBranch = 'direct';
      application.stage = 'registration';
    }
    if (action === 'approve-counseling' && application.stage === 'inquiry') {
      application.routeBranch = 'counseling';
      application.stage = 'counseling';
    }
    if (action === 'approve-registration' && application.stage === 'counseling') application.stage = 'registration';
    if (action === 'schedule-payment' && application.stage === 'registration') application.stage = 'payment';
    if (action === 'generate-fee' && application.stage === 'payment') application.feeGenerated = true;
    if (action === 'receive-fee' && application.stage === 'payment') {
      application.feeGenerated = true;
      application.feeReceived = true;
    }
    if (action === 'confirm-admission') {
      if (!application.feeReceived) {
        alert('Admission requires confirmed fee payment.');
        return;
      }
      application.certificateRequired = document.getElementById('certificateRequired')?.checked || false;
      application.stage = 'admission';
      application.admissionConfirmed = true;
    }
    if (action === 'complete-enrollment' && application.stage === 'admission') {
      application.stage = 'enrollment';
      application.enrolled = true;
    }
    if (action === 'allow-exam' && application.enrolled) application.examAllowed = true;

    saveApplication();
    renderStageGates();

    const nextRoutes = {
      'assign-counseling': 'counseling',
      'direct-registration': 'registration',
      'approve-counseling': 'counseling',
      'approve-registration': 'registration',
      'schedule-payment': 'payment',
      'confirm-admission': 'admission',
      'complete-enrollment': 'enrollment'
    };
    if (nextRoutes[action]) navigateToStage(nextRoutes[action]);
  });
});

const certificate = document.getElementById('certificateRequired');
certificate?.addEventListener('change', () => {
  application.certificateRequired = certificate.checked;
  saveApplication();
  renderStageGates();
});

const searchInput = document.getElementById('studentSearch');
const campusFilter = document.getElementById('campusFilter');
const domainFilter = document.getElementById('domainFilter');
const trackFilter = document.getElementById('trackFilter');
const departmentFilter = document.getElementById('departmentFilter');
const statusFilter = document.getElementById('statusFilter');

function applyCardFilters() {
  cards.forEach(card => {
    if (card.dataset.stageVisible !== 'true') {
      card.hidden = true;
      return;
    }
    const text = card.textContent.toLowerCase();
    const values = [
      [searchInput, ''],
      [campusFilter, 'All Campuses'],
      [domainFilter, 'All Domains'],
      [trackFilter, 'All Tracks'],
      [departmentFilter, 'All Departments'],
      [statusFilter, 'All Statuses']
    ];
    const query = searchInput?.value.trim().toLowerCase() || '';
    let matches = !query || text.includes(query);
    values.slice(1).forEach(([control, allValue]) => {
      if (!matches || !control || control.value === allValue) return;
      matches = text.includes(control.value.toLowerCase());
    });

    card.hidden = !matches;
  });
}

[searchInput, campusFilter, domainFilter, trackFilter, departmentFilter, statusFilter].forEach(control => {
  control?.addEventListener(control === searchInput ? 'input' : 'change', applyCardFilters);
});

const routeStage = getRouteStage();
const savedView = localStorage.getItem('eduverse-student-active-tab');
const initialStage = routeStage && panels.some(panel => panel.dataset.panel === routeStage)
  ? routeStage
  : savedView && panels.some(panel => panel.dataset.panel === savedView)
    ? savedView
    : 'inquiry';
activateTab(initialStage);
if (!getRouteStage()) {
  window.history.replaceState({ stage: initialStage }, '', `#/student/${initialStage}`);
}
renderStageGates();
