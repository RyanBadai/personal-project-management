/* ================================================================
   API CONFIGURATION & AUTH STATE
================================================================ */
const API_URL = 'https://script.google.com/macros/s/AKfycbyWMZEfSq_NmuSjWw75UzzRFe6UVw8vUYpbDGUXbBZR1IyCb57MCCqpvLQogZKIrIfP/exec';
const AUTH_STORAGE_KEY = 'project_mgmt_admin_key';

function getAdminPassword() {
  return sessionStorage.getItem(AUTH_STORAGE_KEY) || '';
}

function isAdminLoggedIn() {
  return Boolean(getAdminPassword());
}

function applyAuthStateUI() {
  const isAdmin = isAdminLoggedIn();
  document.body.classList.toggle('is-admin', isAdmin);

  const authLabel = document.getElementById('authLabel');
  const authIcon = document.getElementById('authIcon');
  const authBtn = document.getElementById('authBtn');

  if (isAdmin) {
    authLabel.textContent = 'Logout';
    authBtn.title = 'Exit Admin Mode';
    authIcon.innerHTML =
      '<path d="M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h1.9c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2z"/>';
  } else {
    authLabel.textContent = 'Admin';
    authBtn.title = 'Admin Login';
    authIcon.innerHTML =
      '<path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>';
  }
}

/* ================================================================
   API FETCH HELPERS
================================================================ */
async function apiGetProjects() {
  const res = await fetch(API_URL + '?action=getProjects');
  if (!res.ok) throw new Error('Network error (' + res.status + ')');
  const json = await res.json();
  if (json.status !== 'success') throw new Error(json.message || 'Failed to load projects');
  return json.data;
}

async function apiPost(action, dataObj) {
  const password = getAdminPassword();
  if (!password) {
    openLoginModal();
    throw new Error('Admin login required');
  }

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      password: password,
      action: action,
      data: dataObj || {},
    }),
  });

  if (!res.ok) throw new Error('Network error (' + res.status + ')');
  const json = await res.json();

  if (json.status !== 'success') {
    if (json.code === 'UNAUTHORIZED') {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      applyAuthStateUI();
      openLoginModal();
    }
    throw new Error(json.message || 'Operation failed');
  }

  return json.data || {};
}

/* ================================================================
   STATE & DOM REFERENCES
================================================================ */
var allProjects = [];
var searchQuery = '';

// Status values as stored in the sheet.
var STATUSES = ['In Progress', 'Idea', 'Saved', 'Done'];
var ideaFilter = 'All';

var ICON_LINK =
  '<svg viewBox="0 0 24 24" aria-label="Has resource"><path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/></svg>';

var subtitleEl = document.getElementById('subtitle');
var searchInput = document.getElementById('searchInput');
var overlay = document.getElementById('overlay');
var form = document.getElementById('projectForm');
var sheetTitle = document.getElementById('sheetTitle');
var projectSheet = document.getElementById('projectSheet');
var editBtn = document.getElementById('editBtn');
var deleteBtn = document.getElementById('deleteBtn');
var metaRow = document.getElementById('metaRow');
var saveBtn = document.getElementById('saveBtn');
var cancelBtn = document.getElementById('cancelBtn');

var loginOverlay = document.getElementById('loginOverlay');
var loginForm = document.getElementById('loginForm');
var loginSubmitBtn = document.getElementById('loginSubmitBtn');

function showToast(msg) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(function () {
    t.classList.remove('show');
  }, 2400);
}

/* ================================================================
   LOGIN / LOGOUT HANDLERS
================================================================ */
function openLoginModal() {
  loginForm.reset();
  loginOverlay.classList.add('open');
  setTimeout(function () {
    document.getElementById('adminPasswordInput').focus();
  }, 50);
}

function closeLoginModal() {
  loginOverlay.classList.remove('open');
}

document.getElementById('authBtn').addEventListener('click', function () {
  if (isAdminLoggedIn()) {
    if (confirm('Exit Admin Mode?')) {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      overlay.classList.remove('open');
      applyAuthStateUI();
      showToast('Switched to Read-Only mode');
    }
  } else {
    openLoginModal();
  }
});

document.getElementById('loginCancelBtn').addEventListener('click', closeLoginModal);

loginOverlay.addEventListener('click', function (e) {
  if (e.target === loginOverlay) closeLoginModal();
});

loginForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  var password = document.getElementById('adminPasswordInput').value;

  loginSubmitBtn.disabled = true;
  loginSubmitBtn.innerHTML = '<span class="spinner"></span>Checking…';

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'login', password: password }),
    });
    const json = await res.json();

    if (json.status !== 'success') {
      throw new Error(json.message || 'Invalid password');
    }

    sessionStorage.setItem(AUTH_STORAGE_KEY, password);
    applyAuthStateUI();
    closeLoginModal();
    showToast('Admin mode unlocked');
  } catch (err) {
    showToast(err.message || 'Login failed');
  } finally {
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = 'Unlock';
  }
});

/* ================================================================
   LOAD & RENDER BOARD
================================================================ */
function loadProjects() {
  subtitleEl.textContent = 'Loading projects…';

  apiGetProjects()
    .then(function (projects) {
      allProjects = projects;
      render();
    })
    .catch(function (err) {
      subtitleEl.textContent = 'Error loading data';
      showToast(err.message || String(err));
    });
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function matchesSearch(p) {
  if (!searchQuery) return true;
  return (
    (p.Idea_Name || '').toLowerCase().indexOf(searchQuery) !== -1 ||
    (p.Note || '').toLowerCase().indexOf(searchQuery) !== -1 ||
    (p.Category || '').toLowerCase().indexOf(searchQuery) !== -1
  );
}

function render() {
  subtitleEl.textContent = allProjects.length + ' project' + (allProjects.length === 1 ? '' : 's') + ' total';

  STATUSES.forEach(function (status) {
    var items = allProjects.filter(function (p) {
      if (p.Status !== status) return false;
      if (status === 'Idea' && ideaFilter !== 'All' && p.Category !== ideaFilter) return false;
      return matchesSearch(p);
    });
    document.getElementById('count-' + status).textContent = items.length;

    var container = document.getElementById('cards-' + status);
    if (items.length === 0) {
      container.innerHTML =
        '<div class="empty-col">' + (searchQuery ? 'No matches' : 'No projects') + '</div>';
      return;
    }

    container.innerHTML = items
      .map(function (p) {
        var hint = p.ID_Project + (p.Date_Created ? ' · ' + p.Date_Created : '');
        return (
          '<div class="tile" role="button" tabindex="0" data-row="' +
          p.rowIndex +
          '" title="' +
          escapeHtml(hint) +
          '">' +
          '<div class="tile-body">' +
          '<div class="tile-title">' +
          escapeHtml(p.Idea_Name) +
          '</div>' +
          (p.Note ? '<div class="tile-note">' + escapeHtml(p.Note) + '</div>' : '') +
          '</div>' +
          '<div class="tile-meta">' +
          '<span class="chip chip-' +
          escapeHtml(p.Category) +
          '">' +
          escapeHtml(p.Category || '-') +
          '</span>' +
          '<span class="indicators">' +
          (p.Resource ? ICON_LINK : '') +
          '</span>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    Array.prototype.forEach.call(container.querySelectorAll('.tile'), function (tile) {
      function open() {
        var row = Number(tile.getAttribute('data-row'));
        var project = allProjects.find(function (p) {
          return p.rowIndex === row;
        });
        if (project) openProjectDialog(project);
      }
      tile.addEventListener('click', open);
      tile.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  });
}

searchInput.addEventListener('input', function () {
  searchQuery = searchInput.value.trim().toLowerCase();
  render();
});

document.getElementById('ideaFilters').addEventListener('click', function (e) {
  var btn = e.target.closest('.filter-chip');
  if (!btn) return;
  ideaFilter = btn.getAttribute('data-cat');
  Array.prototype.forEach.call(this.querySelectorAll('.filter-chip'), function (b) {
    b.classList.toggle('active', b === btn);
  });
  render();
});

/* ================================================================
   PROJECT DIALOG (Read-Only for Public / Editable for Admin)
================================================================ */
// Renders "- " lines as a bullet list and other lines as paragraphs.
function renderRich(text) {
  if (!text) return '<p class="muted">—</p>';
  var html = '';
  var inList = false;
  text.split(/\r?\n/).forEach(function (line) {
    var t = line.trim();
    if (/^[-*•]\s+/.test(t)) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += '<li>' + escapeHtml(t.replace(/^[-*•]\s+/, '')) + '</li>';
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      if (t) html += '<p>' + escapeHtml(t) + '</p>';
    }
  });
  if (inList) html += '</ul>';
  return html || '<p class="muted">—</p>';
}

function showViewMode() {
  projectSheet.classList.add('viewing');
  editBtn.style.display = isAdminLoggedIn() ? 'inline-flex' : 'none';
  deleteBtn.style.display = 'none';
}

function showEditMode() {
  projectSheet.classList.remove('viewing');
  editBtn.style.display = 'none';
  deleteBtn.style.display = 'inline-block';
  deleteBtn.disabled = false;
  saveBtn.textContent = 'Update';
  cancelBtn.textContent = 'Cancel';
  sheetTitle.textContent = 'Edit Project';
  document.getElementById('Idea_Name').focus();
}

document.getElementById('addBtn').addEventListener('click', openAdd);

function openAdd() {
  if (!isAdminLoggedIn()) return openLoginModal();
  form.reset();
  document.getElementById('rowIndex').value = '';
  document.getElementById('ID_Project').value = '';
  metaRow.style.display = 'none';
  projectSheet.classList.remove('viewing');
  editBtn.style.display = 'none';
  deleteBtn.style.display = 'none';
  saveBtn.textContent = 'Save';
  cancelBtn.textContent = 'Cancel';
  sheetTitle.textContent = 'New Project';
  overlay.classList.add('open');
}

function openProjectDialog(p) {
  document.getElementById('rowIndex').value = p.rowIndex;
  document.getElementById('ID_Project').value = p.ID_Project;
  document.getElementById('Idea_Name').value = p.Idea_Name;
  document.getElementById('Category').value = p.Category;
  document.getElementById('Status').value = p.Status;
  document.getElementById('Resource').value = p.Resource || '';
  document.getElementById('Note').value = p.Note || '';

  document.getElementById('metaId').textContent = p.ID_Project;
  document.getElementById('metaDate').textContent = p.Date_Created || '-';
  metaRow.style.display = 'flex';

  document.getElementById('viewMetaId').textContent = p.ID_Project;
  document.getElementById('viewMetaDate').textContent = p.Date_Created || '-';
  document.getElementById('viewChips').innerHTML =
    '<span class="chip chip-' +
    escapeHtml(p.Category) +
    '">' +
    escapeHtml(p.Category || '-') +
    '</span>' +
    '<span class="chip">' +
    escapeHtml(p.Status) +
    '</span>';
  document.getElementById('viewResource').innerHTML = renderRich(p.Resource);
  document.getElementById('viewNote').innerHTML = renderRich(p.Note);

  sheetTitle.textContent = 'Project Details';
  showViewMode();
  overlay.classList.add('open');
}

editBtn.addEventListener('click', function () {
  if (isAdminLoggedIn()) showEditMode();
});

document.getElementById('closeViewBtn').addEventListener('click', function () {
  overlay.classList.remove('open');
});

cancelBtn.addEventListener('click', function () {
  overlay.classList.remove('open');
});

overlay.addEventListener('click', function (e) {
  if (e.target === overlay) overlay.classList.remove('open');
});

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    overlay.classList.remove('open');
    closeLoginModal();
  }
});

form.addEventListener('submit', function (e) {
  e.preventDefault();
  if (!isAdminLoggedIn()) return;

  var rowIndex = document.getElementById('rowIndex').value;
  var payload = {
    rowIndex: rowIndex,
    ID_Project: document.getElementById('ID_Project').value,
    Idea_Name: document.getElementById('Idea_Name').value.trim(),
    Category: document.getElementById('Category').value,
    Status: document.getElementById('Status').value,
    Resource: document.getElementById('Resource').value.replace(/^\s+|\s+$/g, ''),
    Note: document.getElementById('Note').value.replace(/^\s+|\s+$/g, ''),
  };

  if (!payload.Idea_Name) {
    showToast('Idea Name is required');
    return;
  }

  saveBtn.disabled = true;
  saveBtn.innerHTML = '<span class="spinner"></span>Saving…';

  var action = rowIndex ? 'updateProject' : 'addProject';

  apiPost(action, payload)
    .then(function () {
      saveBtn.disabled = false;
      saveBtn.textContent = rowIndex ? 'Update' : 'Save';
      overlay.classList.remove('open');
      showToast(rowIndex ? 'Project updated' : 'Project added');
      loadProjects();
    })
    .catch(function (err) {
      saveBtn.disabled = false;
      saveBtn.textContent = rowIndex ? 'Update' : 'Save';
      showToast(err.message || String(err));
    });
});

deleteBtn.addEventListener('click', function () {
  if (!isAdminLoggedIn()) return;
  if (!confirm('Delete this project? This cannot be undone.')) return;

  var payload = {
    rowIndex: document.getElementById('rowIndex').value,
    ID_Project: document.getElementById('ID_Project').value,
  };
  deleteBtn.disabled = true;

  apiPost('deleteProject', payload)
    .then(function () {
      overlay.classList.remove('open');
      deleteBtn.disabled = false;
      showToast('Project deleted');
      loadProjects();
    })
    .catch(function (err) {
      deleteBtn.disabled = false;
      showToast(err.message || String(err));
    });
});

/* ================================================================
   INIT
================================================================ */
applyAuthStateUI();
loadProjects();