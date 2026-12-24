const fileInput = document.getElementById('grades-screenshots');
const manualButton = document.getElementById('grades-manual');
const editor = document.getElementById('grades-editor');
const editRows = document.getElementById('grades-edit-rows');
const results = document.getElementById('grades-results');
const message = document.getElementById('grades-message');
const status = document.getElementById('dashboard-grades-status');
const saveButton = document.getElementById('grades-save');
const cancelButton = document.getElementById('grades-cancel');
const intro = document.getElementById('grades-intro');
let savedGrades = [];
let workingGrades = [];

function setMessage(value) {
  message.textContent = value;
}

function normalizeGrade(entry = {}) {
  return {
    letter: String(entry.letter || '').trim().toUpperCase(),
    percentage: String(entry.percentage || '').replace(/\s/g, ''),
    className: String(entry.className || '').trim(),
  };
}

function renderSavedGrades() {
  results.replaceChildren();
  for (const grade of savedGrades) {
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
  status.textContent = savedGrades.length === 4 ? '4 classes saved' : 'No grades saved';
  intro.hidden = savedGrades.length === 4;
}

function openEditor(grades = savedGrades) {
  workingGrades = Array.from({ length: 4 }, (_, index) => normalizeGrade(grades[index] || {}));
  editRows.replaceChildren();
  workingGrades.forEach((grade, index) => {
    const row = document.createElement('div');
    row.className = 'grade-edit-row';
    row.dataset.index = String(index);
    const letter = document.createElement('input');
    letter.type = 'text';
    letter.maxLength = 3;
    letter.autocomplete = 'off';
    letter.setAttribute('aria-label', 'Class ' + (index + 1) + ' letter grade');
    letter.placeholder = 'A';
    letter.value = grade.letter;
    const percentage = document.createElement('input');
    percentage.type = 'text';
    percentage.inputMode = 'decimal';
    percentage.maxLength = 8;
    percentage.autocomplete = 'off';
    percentage.setAttribute('aria-label', 'Class ' + (index + 1) + ' percentage');
    percentage.placeholder = '95%';
    percentage.value = grade.percentage;
    const className = document.createElement('input');
    className.type = 'text';
    className.maxLength = 80;
    className.autocomplete = 'off';
    className.setAttribute('aria-label', 'Class ' + (index + 1) + ' name');
    className.placeholder = 'Class name';
    className.value = grade.className;
    [letter, percentage, className].forEach((input, field) => {
      input.addEventListener('input', () => {
        workingGrades[index] = {
          ...workingGrades[index],
          ...(field === 0 ? { letter: input.value.toUpperCase() } :
            field === 1 ? { percentage: input.value } : { className: input.value }),
        };
      });
    });
    row.append(letter, percentage, className);
    editRows.append(row);
  });
  editor.hidden = false;
  saveButton.disabled = false;
}

function parseOcrText(text) {
  const found = [];
  const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const gradePattern = /\b(A[+-]?|B[+-]?|C[+-]?|D[+-]?|F|P|I|W)(?=$|[^A-Za-z])/i;
  const percentPattern = /\b(100(?:\.0)?|\d{1,2}(?:\.\d{1,2})?)\s*%/;
  for (const line of lines) {
    const percent = line.match(percentPattern);
    const letter = line.match(gradePattern);
    if (!percent || !letter) continue;
    const className = line
      .replace(percent[0], ' ')
      .replace(letter[0], ' ')
      .replace(/[|•·:()[\]{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!className || className.length < 2) continue;
    found.push({
      letter: letter[0].toUpperCase(),
      percentage: Number(percent[1]) + '%',
      className: className.slice(0, 80),
    });
  }
  return found;
}

async function readScreenshots(files) {
  if (!files.length) return;
  if (files.length > 5) {
    setMessage('Please select up to five screenshots at a time.');
    return;
  }
  if (files.some((file) => !/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024)) {
    setMessage('Use PNG, JPG, or WebP screenshots under 8 MB each.');
    return;
  }
  if (!window.Tesseract?.createWorker) {
    setMessage('The screenshot reader could not load. You can still enter the four grades manually.');
    openEditor(savedGrades);
    return;
  }

  setMessage('Preparing the screenshot reader…');
  fileInput.disabled = true;
  manualButton.disabled = true;
  const merged = new Map(savedGrades.map((grade) => [grade.className.toLowerCase(), grade]));
  let worker;
  try {
    worker = await window.Tesseract.createWorker('eng');
    for (let index = 0; index < files.length; index += 1) {
      setMessage('Reading screenshot ' + (index + 1) + ' of ' + files.length + '…');
      const result = await worker.recognize(files[index]);
      for (const grade of parseOcrText(result.data?.text)) {
        merged.set(grade.className.toLowerCase(), grade);
      }
    }
    const extracted = [...merged.values()].slice(0, 4);
    if (!extracted.length) {
      setMessage('I could not confidently read the grade rows. Enter the four classes below; the screenshot stays on your device.');
      openEditor(savedGrades);
    } else {
      setMessage('Found ' + extracted.length + ' class row(s). Check every field before saving.');
      openEditor(extracted);
    }
  } catch {
    setMessage('Screenshot reading failed. You can enter or correct the four classes manually.');
    openEditor(savedGrades);
  } finally {
    try { await worker?.terminate(); } catch {}
    fileInput.disabled = false;
    manualButton.disabled = false;
    fileInput.value = '';
  }
}

async function loadGrades() {
  try {
    const response = await fetch('/api/dashboard/grades', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    if (response.status === 401) return;
    if (!response.ok) throw new Error('Could not load grades');
    const data = await response.json();
    savedGrades = Array.isArray(data.grades) ? data.grades.map(normalizeGrade) : [];
    renderSavedGrades();
    if (savedGrades.length === 4) setMessage('Your four saved classes are shown below. Upload a new screenshot to update them.');
  } catch {
    setMessage('Grades could not be loaded right now.');
  }
}

async function saveGrades() {
  const grades = workingGrades.map(normalizeGrade);
  const validLetter = /^(A\+?|A-|B\+?|B-|C\+?|C-|D\+?|D-|F|P|I|W)$/;
  const validPercentage = /^(?:100(?:\.0)?|\d{1,2}(?:\.\d{1,2})?)%?$/;
  if (grades.length !== 4 || grades.some((grade) =>
    !validLetter.test(grade.letter) || !validPercentage.test(grade.percentage) || !grade.className)) {
    setMessage('Fill in all four rows with a letter grade, percentage, and class name.');
    return;
  }
  saveButton.disabled = true;
  setMessage('Saving your four classes…');
  try {
    const response = await fetch('/api/dashboard/grades', {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ grades }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Save failed');
    savedGrades = data.grades.map(normalizeGrade);
    renderSavedGrades();
    editor.hidden = true;
    setMessage('Your four classes are saved. Upload another screenshot whenever your grades change.');
  } catch {
    setMessage('Could not save grades. Please check your entries and try again.');
  } finally {
    saveButton.disabled = false;
  }
}

fileInput.addEventListener('change', () => readScreenshots([...fileInput.files]));
manualButton.addEventListener('click', () => {
  setMessage('Enter or correct the four class rows, then save them.');
  openEditor(savedGrades);
});
saveButton.addEventListener('click', saveGrades);
cancelButton.addEventListener('click', () => {
  editor.hidden = true;
  setMessage(savedGrades.length === 4 ? 'Showing your saved grades.' : 'Choose a screenshot or enter your four classes manually.');
});

window.addEventListener('hso:grades-updated', (event) => {
  const data = event.detail || {};
  if (!Array.isArray(data.grades)) return;
  savedGrades = data.grades.map(normalizeGrade);
  renderSavedGrades();
  editor.hidden = true;
  setMessage('Jupiter grades were checked and saved. Review the letter grades and percentages; letter grades may use a default percentage scale.');
});

loadGrades();
