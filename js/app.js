const API = 'https://aerocarbon-1.onrender.com';
let pendingDeleteId = null;
let focosData = [];

/* ── Fetch helpers ─────────────────────────────────────────── */
async function apiFetch(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.detail || `HTTP ${res.status}`);
  return data;
}

/* ── Toasts ────────────────────────────────────────────────── */
function toast(msg, type = 'info', duration = 3500) {
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type]}</span><span>${msg}</span>`;
  document.getElementById('toast-container').prepend(el);
  setTimeout(() => el.remove(), duration);
}

/* ── Badges ────────────────────────────────────────────────── */
function riscoBadge(nivel) {
  const map = { 'Crítico': 'critico', 'Alto': 'alto', 'Médio': 'medio' };
  const cls = map[nivel] || 'medio';
  return `<span class="badge badge-${cls}">${nivel}</span>`;
}

function statusBadge(s) {
  const cls = s === 'Ativo' ? 'ativo' : 'resolvido';
  return `<span class="badge badge-${cls}">${s}</span>`;
}

/* ── Render table ──────────────────────────────────────────── */
function renderTable(focos) {
  focosData = focos;
  const tbody = document.getElementById('focos-tbody');
  document.getElementById('table-count').textContent = `(${focos.length})`;

  if (focos.length === 0) {
    tbody.innerHTML = `<tr class="state-row"><td colspan="7">
      <span class="state-icon">🌿</span>
      Nenhum foco registrado no momento.
    </td></tr>`;
    return;
  }

  tbody.innerHTML = focos.map(f => `
    <tr>
      <td><strong>#${f.id}</strong></td>
      <td>${f.regiao}</td>
      <td>${riscoBadge(f.nivel_risco)}</td>
      <td class="coords">${f.latitude.toFixed(4)}, ${f.longitude.toFixed(4)}</td>
      <td><strong>${f.carbono_estimado.toFixed(1)}</strong> <span style="color:var(--muted);font-size:.75rem">t</span></td>
      <td>${statusBadge(f.status)}</td>
      <td style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-warning btn-sm" onclick="openEditModal(${f.id})">
          ✏️ Editar
        </button>
        <button class="btn btn-danger btn-sm" onclick="confirmDelete(${f.id}, '${f.regiao.replace(/'/g, "\\'")}')">
          🗑️ Excluir
        </button>
      </td>
    </tr>`).join('');
}

/* ── Update stats ──────────────────────────────────────────── */
function updateStats(focos) {
  document.getElementById('s-total').textContent   = focos.length;
  document.getElementById('s-critico').textContent = focos.filter(f => f.nivel_risco === 'Crítico').length;
  document.getElementById('s-alto').textContent    = focos.filter(f => f.nivel_risco === 'Alto').length;
  document.getElementById('s-medio').textContent   = focos.filter(f => f.nivel_risco === 'Médio').length;
  const totalCarbon = focos.reduce((acc, f) => acc + f.carbono_estimado, 0);
  document.getElementById('s-carbon').textContent  = totalCarbon.toFixed(1);
}

/* ── Load all focos (GET /focos) ───────────────────────────── */
async function loadFocos() {
  const tbody = document.getElementById('focos-tbody');
  tbody.innerHTML = `<tr class="state-row"><td colspan="7"><span class="loader"></span></td></tr>`;
  try {
    const focos = await apiFetch('/focos');
    renderTable(focos);
    updateStats(focos);
  } catch (err) {
    tbody.innerHTML = `<tr class="state-row"><td colspan="7">
      <span class="state-icon">⚠️</span>
      Erro ao carregar dados: ${err.message}
    </td></tr>`;
    toast(`Erro ao carregar focos: ${err.message}`, 'error');
  }
}

/* ── Create foco (POST /focos) ─────────────────────────────── */
async function handleCreate(e) {
  e.preventDefault();
  const btn = document.getElementById('submit-btn');
  const statusEl = document.getElementById('form-status');

  const payload = {
    id:               parseInt(document.getElementById('f-id').value),
    regiao:           document.getElementById('f-regiao').value.trim(),
    latitude:         parseFloat(document.getElementById('f-lat').value),
    longitude:        parseFloat(document.getElementById('f-lon').value),
    nivel_risco:      document.getElementById('f-risco').value,
    carbono_estimado: parseFloat(document.getElementById('f-carbono').value),
    status:           document.getElementById('f-status').value,
  };

  btn.disabled = true;
  btn.innerHTML = '<span class="loader"></span> Registrando...';
  statusEl.textContent = '';

  try {
    await apiFetch('/focos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    toast(`Foco #${payload.id} registrado com sucesso!`, 'success');
    resetForm();
    loadFocos();
  } catch (err) {
    toast(`Erro: ${err.message}`, 'error');
    statusEl.textContent = '⚠️ ' + err.message;
    statusEl.style.color = 'var(--critico)';
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Registrar Foco';
  }
}

/* ── Delete foco (DELETE /focos/{id}) ──────────────────────── */
function confirmDelete(id, regiao) {
  pendingDeleteId = id;
  document.getElementById('modal-desc').textContent =
    `Remover o foco #${id} — "${regiao}"? Esta ação não pode ser desfeita.`;
  document.getElementById('modal-overlay').classList.add('open');
}

function closeModal() {
  pendingDeleteId = null;
  document.getElementById('modal-overlay').classList.remove('open');
}

document.getElementById('modal-confirm-btn').addEventListener('click', async () => {
  if (pendingDeleteId === null) return;
  const btn = document.getElementById('modal-confirm-btn');
  btn.disabled = true;
  btn.innerHTML = '<span class="loader"></span>';
  try {
    await apiFetch(`/focos/${pendingDeleteId}`, { method: 'DELETE' });
    toast(`Foco #${pendingDeleteId} removido.`, 'success');
    closeModal();
    loadFocos();
  } catch (err) {
    toast(`Erro ao excluir: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Excluir';
  }
});

/* ── Edit foco (PUT /focos/{id}) ───────────────────────────── */
function openEditModal(id) {
  const foco = focosData.find(f => f.id === id);
  if (!foco) return;

  document.getElementById('e-id').value      = foco.id;
  document.getElementById('e-regiao').value  = foco.regiao;
  document.getElementById('e-lat').value     = foco.latitude;
  document.getElementById('e-lon').value     = foco.longitude;
  document.getElementById('e-risco').value   = foco.nivel_risco;
  document.getElementById('e-carbono').value = foco.carbono_estimado;
  document.getElementById('e-status').value  = foco.status;

  document.getElementById('edit-modal-subtitle').textContent = `Editando foco #${foco.id} — ${foco.regiao}`;
  document.getElementById('edit-modal-overlay').classList.add('open');
}

function closeEditModal() {
  document.getElementById('edit-modal-overlay').classList.remove('open');
}

async function handleEditSubmit(e) {
  e.preventDefault();
  const id  = parseInt(document.getElementById('e-id').value);
  const btn = document.getElementById('edit-submit-btn');

  const payload = {
    id,
    regiao:           document.getElementById('e-regiao').value.trim(),
    latitude:         parseFloat(document.getElementById('e-lat').value),
    longitude:        parseFloat(document.getElementById('e-lon').value),
    nivel_risco:      document.getElementById('e-risco').value,
    carbono_estimado: parseFloat(document.getElementById('e-carbono').value),
    status:           document.getElementById('e-status').value,
  };

  btn.disabled = true;
  btn.innerHTML = '<span class="loader"></span> Salvando...';

  try {
    await apiFetch(`/focos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    toast(`Foco #${id} atualizado com sucesso!`, 'success');
    closeEditModal();
    loadFocos();
  } catch (err) {
    toast(`Erro ao atualizar: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Salvar Alterações';
  }
}

document.getElementById('edit-modal-overlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeEditModal();
});

/* ── Form helpers ──────────────────────────────────────────── */
function toggleForm() {
  const body    = document.getElementById('form-body');
  const chevron = document.getElementById('form-chevron');
  body.classList.toggle('open');
  chevron.classList.toggle('open');
}

function resetForm() {
  document.getElementById('create-form').reset();
  document.getElementById('form-status').textContent = '';
}

/* Close modal on overlay click */
document.getElementById('modal-overlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeModal();
});

/* ── Boot ──────────────────────────────────────────────────── */
loadFocos();
