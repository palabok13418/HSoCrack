const results = document.getElementById('grades-results');
let savedGrades = [];

function normalizeGrade(entry = {}) {
  return {
    letter: String(entry.letter || '').trim().toUpperCase(),
    percentage: String(entry.percentage || '').replace(/\\s/g, ''),
    className: String(entry.className || '').trim(),
  };
}

function renderSavedGrades() {
  if (!results) return;
  results.replaceChildren();
  for (const grade of savedGrades.slice(0, 4)) {
    if (!grade.className || !grade.percentage) continue;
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
  try {
    const response = await fetch('/api/dashboard/grades', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    if (response.status === 401 || !response.ok) return;
    const data = await response.json();
    savedGrades = Array.isArray(data.grades) ? data.grades.map(normalizeGrade) : [];
    renderSavedGrades();
  } catch {
    // Keep the grades card quiet when the grade store is temporarily unavailable.
  }
}

window.addEventListener('hso:grades-updated', (event) => {
  const data = event.detail || {};
  if (!Array.isArray(data.grades)) return;
  savedGrades = data.grades.map(normalizeGrade);
  renderSavedGrades();
});

if (results) loadGrades();
