const results = document.getElementById('grades-results');
let savedGrades = [];
let loading = false;
let reloadAfterCurrentRequest = false;

function normalizeGrade(entry = {}) {
  return {
    letter: String(entry.letter || '').trim().toUpperCase(),
    percentage: String(entry.percentage || '').replace(/\s/g, ''),
    className: String(entry.className || '').trim(),
  };
}

function renderGradesMessage(message) {
  if (!results) return;
  const note = document.createElement('p');
  note.className = 'grades-empty-note';
  note.setAttribute('role', 'status');
  note.textContent = message;
  results.replaceChildren(note);
}

function renderSavedGrades() {
  if (!results) return;
  results.replaceChildren();
  const visibleGrades = savedGrades.slice(0, 4).filter((grade) => grade.className && grade.percentage);
  if (!visibleGrades.length) {
    renderGradesMessage('No grades are available for this Jupiter account yet.');
    return;
  }
  for (const grade of visibleGrades) {
    const row = document.createElement('div');
    row.className = 'grades-item';
    const letter = document.createElement('span');
    letter.className = 'grades-letter';
    letter.textContent = grade.letter;
    const percentage = document.createElement('span');
    percentage.className = 'grades-percent';
    percentage.textContent = grade.percentage;
    const className = document.createElement('span');
    className.className = 'grades-class';
    className.textContent = grade.className;
    row.append(letter, percentage, className);
    results.append(row);
  }
}

async function loadGrades() {
  if (!results) return;
  if (loading) {
    reloadAfterCurrentRequest = true;
    return;
  }
  loading = true;
  renderGradesMessage('Loading grades…');
  try {
    const response = await fetch('/api/dashboard/grades', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    if (response.status === 401) {
      renderGradesMessage('Your dashboard session could not load grades. Refresh the page to reconnect.');
      return;
    }
    if (!response.ok) {
      renderGradesMessage('Grades are temporarily unavailable. Try again later.');
      return;
    }
    const data = await response.json();
    savedGrades = Array.isArray(data.grades) ? data.grades.map(normalizeGrade) : [];
    renderSavedGrades();
  } catch {
    renderGradesMessage('Grades are temporarily unavailable. Try again later.');
  } finally {
    loading = false;
    if (reloadAfterCurrentRequest) {
      reloadAfterCurrentRequest = false;
      void loadGrades();
    }
  }
}

window.addEventListener('hso:grades-updated', (event) => {
  const data = event.detail || {};
  if (!Array.isArray(data.grades)) return;
  savedGrades = data.grades.map(normalizeGrade);
  renderSavedGrades();
});

window.addEventListener('hso:grades-connection-ready', () => {
  void loadGrades();
});

if (results) void loadGrades();
