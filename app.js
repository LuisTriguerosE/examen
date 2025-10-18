/* ---------- Configuración DB ---------- */
const DB_NAME = 'TareasDB';
const DB_VERSION = 1;
const STORE_USERS = 'usuarios';
const STORE_TASKS = 'tareas';

/* ---------- Selectores DOM ---------- */
const registerForm = document.getElementById('register-form');
const regUsername = document.getElementById('reg-username');
const regDisplay = document.getElementById('reg-display');
const btnRegister = document.getElementById('btn-register');

const loginForm = document.getElementById('login-form');
const loginUsername = document.getElementById('login-username');
const btnLogin = document.getElementById('btn-login');

const authMsg = document.getElementById('auth-msg');
const sessionInfo = document.getElementById('session-info');
const sessionName = document.getElementById('session-name');
const btnLogout = document.getElementById('btn-logout');

const presets = document.querySelectorAll('.preset');

const form = document.getElementById('task-form');
const descripcionInput = document.getElementById('descripcion');
const guardarBtn = document.getElementById('guardar');
const cancelBtn = document.getElementById('cancel');
const tasksContainer = document.getElementById('tasks-container');
const emptyEl = document.getElementById('empty');
const formMsg = document.getElementById('form-msg');

/* ---- Estado --- */
let db;               // referencia IndexedDB
let editId = null;    // id de tarea en edición
let currentUser = null; // {id, username, display}

/* --- Abrir/crear DB---*/
/* Crea stores 'usuarios' (índice username único) y 'tareas' (índice userId) */
function abrirDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = function (event) {
      const database = event.target.result;
      if (!database.objectStoreNames.contains(STORE_USERS)) {
        const usersStore = database.createObjectStore(STORE_USERS, { keyPath: 'id', autoIncrement: true });
        usersStore.createIndex('idx_username', 'username', { unique: true });
      }
      if (!database.objectStoreNames.contains(STORE_TASKS)) {
        const tasksStore = database.createObjectStore(STORE_TASKS, { keyPath: 'id', autoIncrement: true });
        tasksStore.createIndex('idx_userId', 'userId', { unique: false });
      }
    };

    req.onsuccess = function (event) {
      db = event.target.result;
      resolve(db);
    };

    req.onerror = function (event) {
      console.error('Error abriendo IndexedDB', event.target.error);
      reject(event.target.error);
    };
  });
}

/* ---- CRUD usuarios ---- */
function addUsuario(usuario) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_USERS, 'readwrite');
    const store = tx.objectStore(STORE_USERS);
    const req = store.add(usuario);
    req.onsuccess = () => resolve({ id: req.result, ...usuario });
    req.onerror = () => reject(req.error);
  });
}

function getUsuarioPorUsername(username) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_USERS, 'readonly');
    const store = tx.objectStore(STORE_USERS);
    const index = store.index('idx_username');
    const req = index.get(username);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/* ------ CRUD tareas ----- */
function createTarea(tarea) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TASKS, 'readwrite');
    const store = tx.objectStore(STORE_TASKS);
    const req = store.add(tarea);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getTareasPorUsuario(userId) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TASKS, 'readonly');
    const store = tx.objectStore(STORE_TASKS);
    const index = store.index('idx_userId');
    const req = index.getAll(IDBKeyRange.only(userId));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function deleteTarea(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TASKS, 'readwrite');
    const store = tx.objectStore(STORE_TASKS);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function updateTarea(tarea) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TASKS, 'readwrite');
    const store = tx.objectStore(STORE_TASKS);
    const req = store.put(tarea);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/* ------ Sesión simple (sessionStorage) ----- */
function setSession(user) {
  currentUser = user;
  sessionStorage.setItem('tareas_user', JSON.stringify(user));
  renderSession();
}

function clearSession() {
  currentUser = null;
  sessionStorage.removeItem('tareas_user');
  renderSession();
}

function loadSessionFromStorage() {
  const s = sessionStorage.getItem('tareas_user');
  if (!s) return null;
  try { return JSON.parse(s); } catch { return null; }
}

/* ------ UI: sesión ------- */
function renderSession() {
  if (currentUser) {
    authMsg.textContent = '';
    document.getElementById('auth-forms').classList.add('hide');
    sessionInfo.classList.remove('hide');
    sessionName.textContent = currentUser.display || currentUser.username;
    emptyEl.textContent = 'Cargando tareas...';
    renderTasks();
  } else {
    document.getElementById('auth-forms').classList.remove('hide');
    sessionInfo.classList.add('hide');
    sessionName.textContent = '';
    tasksContainer.innerHTML = '';
    emptyEl.textContent = 'Inicia sesión para ver y administrar tus tareas';
  }
}

/* ------ Render tareas (tabla) ------ */
async function renderTasks() {
  if (!currentUser) return;
  try {
    const tareas = await getTareasPorUsuario(currentUser.id);
    tasksContainer.innerHTML = '';

    if (!tareas.length) {
      emptyEl.textContent = 'No tienes tareas todavía';
      return;
    }
    emptyEl.textContent = '';

    const table = document.createElement('table');
    const thead = document.createElement('thead');
    thead.innerHTML = '<tr><th>ID</th><th>Tarea</th><th>Estado</th><th class="col-actions">Acciones</th></tr>';
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    tareas.forEach(t => {
      const tr = document.createElement('tr');

      const tdId = document.createElement('td'); tdId.textContent = t.id; tr.appendChild(tdId);

      const tdTarea = document.createElement('td');
      tdTarea.textContent = t.descripcion;
      if (t.completed) tdTarea.classList.add('completed');
      tr.appendChild(tdTarea);

      const tdEstado = document.createElement('td');
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!t.completed;
      chk.addEventListener('change', async () => {
        t.completed = chk.checked;
        try { await updateTarea(t); await renderTasks(); }
        catch (err) { console.error('Error actualizando estado', err); alert('No se pudo actualizar el estado'); }
      });
      tdEstado.appendChild(chk);
      tr.appendChild(tdEstado);

      const tdAcc = document.createElement('td'); tdAcc.style.textAlign = 'right';
      const btnEdit = document.createElement('button'); btnEdit.className = 'row-btn'; btnEdit.textContent = 'Editar';
      btnEdit.addEventListener('click', () => {
        editId = t.id;
        descripcionInput.value = t.descripcion;
        guardarBtn.textContent = 'Guardar cambios';
        descripcionInput.focus();
      });

      const btnDel = document.createElement('button'); btnDel.className = 'row-btn del'; btnDel.textContent = 'Eliminar';
      btnDel.addEventListener('click', async () => {
        const ok = confirm('¿Desea eliminar esta tarea?');
        if (!ok) return;
        try { await deleteTarea(t.id); await renderTasks(); }
        catch (err) { console.error('Error borrando tarea', err); alert('No se pudo eliminar la tarea'); }
      });

      tdAcc.appendChild(btnEdit);
      tdAcc.appendChild(btnDel);
      tr.appendChild(tdAcc);

      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    tasksContainer.appendChild(table);
  } catch (err) {
    console.error('Error renderizando tareas', err);
    emptyEl.textContent = 'Error al cargar tareas';
  }
}

/* ------ Eventos: registro y login ------- */
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authMsg.textContent = '';
  const username = regUsername.value.trim();
  const display = regDisplay.value.trim() || username;

  if (!username) { authMsg.textContent = 'El nombre de usuario es obligatorio'; return; }

  try {
    const existing = await getUsuarioPorUsername(username);
    if (existing) { authMsg.textContent = 'El usuario ya existe, elige otro nombre'; return; }

    const newUser = { username, display };
    const added = await addUsuario(newUser);
    setSession({ id: added.id, username, display });
    regUsername.value = ''; regDisplay.value = '';
    authMsg.textContent = 'Usuario creado e iniciada sesión';
  } catch (err) {
    console.error('Error registrando usuario', err);
    authMsg.textContent = 'No se pudo registrar el usuario';
  }
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authMsg.textContent = '';
  const username = loginUsername.value.trim();
  if (!username) { authMsg.textContent = 'Ingresa un nombre de usuario'; return; }

  try {
    const user = await getUsuarioPorUsername(username);
    if (!user) { authMsg.textContent = 'Usuario no encontrado'; return; }
    setSession({ id: user.id, username: user.username, display: user.display || user.username });
    loginUsername.value = '';
  } catch (err) {
    console.error('Error en login', err);
    authMsg.textContent = 'No se pudo iniciar sesión';
  }
});

btnLogout.addEventListener('click', () => clearSession());

/* ------ Presets: tareas rápidas ---- */
presets.forEach(btn => {
  btn.addEventListener('click', async () => {
    if (!currentUser) { alert('Debes iniciar sesión para asignar tareas'); return; }
    const descripcion = btn.dataset.task;
    const tareaObj = {
      descripcion,
      userId: currentUser.id,
      completed: false,
      createdAt: new Date().toISOString()
    };
    try { await createTarea(tareaObj); await renderTasks(); }
    catch (err) { console.error('Error creando tarea preset', err); alert('No se pudo crear la tarea'); }
  });
});

/* ------ Form tareas: CREATE / UPDATE ------ */
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  formMsg.textContent = '';

  if (!currentUser) { formMsg.textContent = 'Inicia sesión primero'; return; }

  const descripcion = descripcionInput.value.trim();
  if (!descripcion) { formMsg.textContent = 'La descripción no puede estar vacía'; descripcionInput.focus(); return; }

  guardarBtn.disabled = true;

  const tareaObj = {
    descripcion,
    userId: currentUser.id,
    completed: false,
    updatedAt: new Date().toISOString()
  };

  try {
    if (editId) {
      tareaObj.id = editId;
      const all = await getTareasPorUsuario(currentUser.id);
      const existing = all.find(x => x.id === editId);
      if (existing) tareaObj.completed = existing.completed || false;
      await updateTarea(tareaObj);
      editId = null;
      guardarBtn.textContent = 'Guardar Tarea';
    } else {
      await createTarea(tareaObj);
    }
    form.reset();
    await renderTasks();
  } catch (err) {
    console.error('Error guardando tarea', err);
    alert('No se pudo guardar la tarea');
  } finally {
    guardarBtn.disabled = false;
  }
});

cancelBtn.addEventListener('click', () => {
  editId = null;
  form.reset();
  guardarBtn.textContent = 'Guardar Tarea';
  formMsg.textContent = '';
});

/* ----- Inicialización ---- */
window.addEventListener('DOMContentLoaded', async () => {
  try {
    await abrirDB();
    const s = loadSessionFromStorage();
    if (s) currentUser = s;
    renderSession();
  } catch (err) {
    console.error('Inicialización falló', err);
    authMsg.textContent = 'No se pudo inicializar la aplicación';
  }
});
