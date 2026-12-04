const tabs = Array.from(document.querySelectorAll('[data-tab]'));
const panels = Array.from(document.querySelectorAll('[data-panel]'));
const addButton = document.getElementById('addItem');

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
    exams: 'Schedule Exam',
    'question-bank': 'Add Question',
    rubrics: 'Create Rubric',
    grading: 'Open Grading',
    results: 'Publish Results',
    analytics: 'Generate Report'
  };
  addButton.textContent = labels[tabName];
}

tabs.forEach(tab => {
  tab.addEventListener('click', () => activateTab(tab.dataset.tab));
});
