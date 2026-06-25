const STORAGE_KEY = 'prompt-library:prompts';
const MODEL_PRESET_VALUES = Array.from(document.querySelectorAll('#model-select option'))
  .map(o => o.value)
  .filter(v => v && v !== 'Other');

let prompts = loadPrompts();
let editingId = null;
let searchText = '';

function loadPrompts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('Failed to load prompts from localStorage', e);
    return [];
  }
}

function savePrompts() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prompts));
}

function generateId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

// ---- CRUD + versioning ----

function createPrompt(title, content, model) {
  const now = new Date().toISOString();
  prompts.push({
    id: generateId(),
    title,
    content,
    model,
    createdAt: now,
    updatedAt: now,
    versions: [{ version: 1, title, content, model, savedAt: now }]
  });
  savePrompts();
}

function updatePrompt(id, { title, content, model }) {
  const prompt = prompts.find(p => p.id === id);
  if (!prompt) return;
  const now = new Date().toISOString();
  const nextVersion = prompt.versions.length + 1;
  prompt.versions.push({ version: nextVersion, title, content, model, savedAt: now });
  prompt.title = title;
  prompt.content = content;
  prompt.model = model;
  prompt.updatedAt = now;
  savePrompts();
}

function deletePrompt(id) {
  prompts = prompts.filter(p => p.id !== id);
  savePrompts();
}

function restoreVersion(id, versionNumber) {
  const prompt = prompts.find(p => p.id === id);
  if (!prompt) return;
  const oldVersion = prompt.versions.find(v => v.version === versionNumber);
  if (!oldVersion) return;
  const now = new Date().toISOString();
  const nextVersion = prompt.versions.length + 1;
  prompt.versions.push({
    version: nextVersion,
    title: oldVersion.title,
    content: oldVersion.content,
    model: oldVersion.model,
    savedAt: now
  });
  prompt.title = oldVersion.title;
  prompt.content = oldVersion.content;
  prompt.model = oldVersion.model;
  prompt.updatedAt = now;
  savePrompts();
  render();
}

// ---- Rendering ----

function render() {
  renderList();
  document.getElementById('prompt-count').textContent = prompts.length;
}

function renderList() {
  const container = document.getElementById('prompt-list');
  const filter = searchText.trim().toLowerCase();
  const filtered = prompts.filter(p => {
    if (!filter) return true;
    return p.title.toLowerCase().includes(filter) || p.content.toLowerCase().includes(filter);
  });

  container.innerHTML = '';

  if (filtered.length === 0) {
    const msg = document.createElement('p');
    msg.textContent = prompts.length === 0
      ? 'No prompts saved yet. Add your first prompt using the form on the left.'
      : 'No prompts match your search.';
    container.appendChild(msg);
    return;
  }

  filtered.forEach(p => container.appendChild(buildPromptCard(p)));
}

function buildPromptCard(p) {
  const card = document.createElement('div');
  card.className = 'prompt-card';

  const title = document.createElement('h3');
  title.textContent = p.title;
  card.appendChild(title);

  const meta = document.createElement('div');
  meta.textContent = 'Model: ' + (p.model || '(none)') +
    ' | Updated: ' + new Date(p.updatedAt).toLocaleString() +
    ' | Version: ' + p.versions.length;
  card.appendChild(meta);

  const pre = document.createElement('pre');
  pre.textContent = p.content;
  card.appendChild(pre);

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.textContent = 'Edit';
  editBtn.addEventListener('click', () => startEdit(p.id));
  card.appendChild(editBtn);

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.textContent = 'Delete';
  deleteBtn.addEventListener('click', () => {
    if (confirm('Delete this prompt? This cannot be undone.')) {
      deletePrompt(p.id);
      render();
    }
  });
  card.appendChild(deleteBtn);

  const historyDiv = document.createElement('div');
  historyDiv.style.display = 'none';

  const historyBtn = document.createElement('button');
  historyBtn.type = 'button';
  historyBtn.textContent = 'History (' + p.versions.length + ')';
  historyBtn.addEventListener('click', () => {
    historyDiv.style.display = historyDiv.style.display === 'none' ? 'block' : 'none';
  });
  card.appendChild(historyBtn);

  const latestVersion = p.versions.length;
  [...p.versions].reverse().forEach(v => {
    const row = document.createElement('div');
    row.className = 'version-row';

    const info = document.createElement('span');
    const preview = v.content.length > 60 ? v.content.slice(0, 60) + '...' : v.content;
    info.textContent = 'v' + v.version + ' - "' + v.title + '" - ' + (v.model || '(none)') +
      ' - ' + new Date(v.savedAt).toLocaleString() + ' - ' + preview + ' ';
    row.appendChild(info);

    if (v.version !== latestVersion) {
      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.textContent = 'Restore';
      restoreBtn.addEventListener('click', () => restoreVersion(p.id, v.version));
      row.appendChild(restoreBtn);
    } else {
      const current = document.createElement('em');
      current.textContent = '(current)';
      row.appendChild(current);
    }

    historyDiv.appendChild(row);
  });

  card.appendChild(historyDiv);
  return card;
}

// ---- Form handling ----

const form = document.getElementById('prompt-form');
const titleInput = document.getElementById('title-input');
const contentInput = document.getElementById('content-input');
const titleError = document.getElementById('title-error');
const contentError = document.getElementById('content-error');
const modelSelect = document.getElementById('model-select');
const modelCustomInput = document.getElementById('model-custom-input');
const saveBtn = document.getElementById('save-btn');
const resetBtn = document.getElementById('reset-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');
const formTitle = document.getElementById('form-title');

modelSelect.addEventListener('change', () => {
  modelCustomInput.style.display = modelSelect.value === 'Other' ? 'inline' : 'none';
});

function getModelValue() {
  if (modelSelect.value === 'Other') return modelCustomInput.value.trim();
  return modelSelect.value;
}

function resetForm() {
  form.reset();
  modelCustomInput.style.display = 'none';
  modelCustomInput.value = '';
  titleError.classList.remove('visible');
  contentError.classList.remove('visible');
  editingId = null;
  formTitle.textContent = 'Add a Prompt';
  saveBtn.textContent = 'Save Prompt';
  cancelEditBtn.style.display = 'none';
}

function startEdit(id) {
  const prompt = prompts.find(p => p.id === id);
  if (!prompt) return;

  editingId = id;
  titleInput.value = prompt.title;
  contentInput.value = prompt.content;

  if (prompt.model && MODEL_PRESET_VALUES.includes(prompt.model)) {
    modelSelect.value = prompt.model;
    modelCustomInput.style.display = 'none';
    modelCustomInput.value = '';
  } else if (prompt.model) {
    modelSelect.value = 'Other';
    modelCustomInput.style.display = 'inline';
    modelCustomInput.value = prompt.model;
  } else {
    modelSelect.value = '';
    modelCustomInput.style.display = 'none';
    modelCustomInput.value = '';
  }

  formTitle.textContent = 'Edit Prompt';
  saveBtn.textContent = 'Update Prompt';
  cancelEditBtn.style.display = 'inline';
  titleError.classList.remove('visible');
  contentError.classList.remove('visible');
  window.scrollTo(0, 0);
}

resetBtn.addEventListener('click', resetForm);
cancelEditBtn.addEventListener('click', resetForm);

form.addEventListener('submit', (e) => {
  e.preventDefault();

  const title = titleInput.value.trim();
  const content = contentInput.value.trim();
  const model = getModelValue();

  let valid = true;

  if (!title) {
    titleError.classList.add('visible');
    valid = false;
  } else {
    titleError.classList.remove('visible');
  }

  if (!content) {
    contentError.classList.add('visible');
    valid = false;
  } else {
    contentError.classList.remove('visible');
  }

  if (!valid) return;

  if (editingId) {
    updatePrompt(editingId, { title, content, model });
  } else {
    createPrompt(title, content, model);
  }

  resetForm();
  render();
});

// ---- Search ----

document.getElementById('search-input').addEventListener('input', (e) => {
  searchText = e.target.value;
  renderList();
});

// ---- Export / Import ----

document.getElementById('export-btn').addEventListener('click', () => {
  const data = JSON.stringify(prompts, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const date = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = 'prompt-library-export-' + date + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

const importBtn = document.getElementById('import-btn');
const importFileInput = document.getElementById('import-file-input');

importBtn.addEventListener('click', () => importFileInput.click());

importFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data)) {
        alert('Invalid file: expected a JSON array of prompts.');
        return;
      }

      let importedCount = 0;
      data.forEach(item => {
        if (!item || typeof item.title !== 'string' || typeof item.content !== 'string') return;

        const now = new Date().toISOString();
        const model = typeof item.model === 'string' ? item.model : '';
        const versions = Array.isArray(item.versions) && item.versions.length
          ? item.versions
          : [{ version: 1, title: item.title, content: item.content, model, savedAt: now }];

        prompts.push({
          id: generateId(),
          title: item.title,
          content: item.content,
          model,
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
          versions
        });
        importedCount++;
      });

      savePrompts();
      render();
      alert('Imported ' + importedCount + ' prompt(s).');
    } catch (err) {
      alert('Failed to import file: ' + err.message);
    }
  };
  reader.readAsText(file);
  importFileInput.value = '';
});

// ---- Init ----

render();
