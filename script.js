
'use strict';

const PAGE_META = {
  'dashboard':    { title: 'Dashboard Overview', sub: 'Ringkasan performa model & statistik sentimen' },
  'perbandingan': { title: 'Perbandingan Model',  sub: 'Analisis detail NB vs SVM dengan metrik evaluasi' },
  'visualisasi':  { title: 'Visualisasi Data',    sub: 'Distribusi sentimen, word cloud & tren waktu' },
  'data-ulasan':  { title: 'Data Ulasan',         sub: 'Sample ulasan pengguna Shopee dengan hasil prediksi' },
  'tentang':      { title: 'Tentang Penelitian',  sub: 'Metodologi, dataset & algoritma yang digunakan' },
};

const CHART_COLORS = {
  nb: '#0d9488', nbSoft: 'rgba(13,148,136,.15)',
  svm: '#6366f1', svmSoft: 'rgba(99,102,241,.15)',
  positif: '#16a34a', negatif: '#dc2626',
};

const loadedSections = {};
let charts = {};

/* ─── NAVIGASI ─────────────────────────────── */
function switchSection(target) {
  document.querySelectorAll('.page-section').forEach(sec => sec.classList.remove('active'));
  const el = document.getElementById('section-' + target);
  if (el) el.classList.add('active');

  document.querySelectorAll('.nav-item').forEach(l => l.classList.remove('active'));
  const activeLink = document.querySelector(`.nav-item[data-section="${target}"]`);
  if (activeLink) activeLink.classList.add('active');

  const meta = PAGE_META[target] || { title: target, sub: '' };
  document.getElementById('pageTitle').textContent = meta.title;
  document.getElementById('pageSub').textContent = meta.sub;

  if (!loadedSections[target]) {
    loadedSections[target] = true;
    if (target === 'dashboard') loadDashboard();
    if (target === 'perbandingan') loadPerbandingan();
    if (target === 'visualisasi') loadVisualisasi();
    if (target === 'data-ulasan') loadDataUlasan();
    if (target === 'tentang') loadTentang();
  }

  if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');
  document.querySelector('.content-area').scrollTop = 0;
}

document.querySelectorAll('.nav-item[data-section]').forEach(link => {
  link.addEventListener('click', e => {
    e.preventDefault();
    switchSection(link.dataset.section);
  });
});

/* ─── SIDEBAR TOGGLE (mobile) ─────────────── */
const sidebar = document.getElementById('sidebar');
document.getElementById('sidebarToggle').addEventListener('click', () => {
  if (window.innerWidth <= 768) sidebar.classList.toggle('open');
  else document.body.classList.toggle('sidebar-collapsed');
});

/* ─── AVATAR DROPDOWN ──────────────────────── */
const avatarBtn = document.getElementById('avatarBtn');
const avatarDropdown = document.getElementById('avatarDropdown');
avatarBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  document.getElementById('notifDropdown').classList.remove('open');
  avatarDropdown.classList.toggle('open');
});

/* ─── NOTIFIKASI (bell) ────────────────────── */
const bellBtn = document.getElementById('bellBtn');
const notifDropdown = document.getElementById('notifDropdown');
let notifLoaded = false;
bellBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  avatarDropdown.classList.remove('open');
  notifDropdown.classList.toggle('open');
  if (notifDropdown.classList.contains('open') && !notifLoaded) loadNotifications();
});

async function loadNotifications() {
  const list = document.getElementById('notifList');
  list.innerHTML = '<div style="padding:16px;text-align:center;color:var(--muted);font-size:12.5px"><i class="fa-solid fa-spinner fa-spin"></i> Memuat…</div>';
  try {
    const res = await fetch('/api/dashboard');
    const d = await res.json();
    const items = [
      { icon: 'fa-trophy', color: 'var(--amber)', text: `${d.best_model} unggul dengan akurasi ${fmtPct(Math.max(d.nb.acc, d.svm.acc))}` },
      { icon: 'fa-database', color: 'var(--indigo)', text: `Dataset aktif berisi ${fmtNum(d.total)} ulasan (${fmtNum(d.positif)} positif, ${fmtNum(d.negatif)} negatif)` },
      { icon: 'fa-chart-line', color: 'var(--green)', text: `Periode data: ${d.periode}` },
      { icon: 'fa-circle-check', color: 'var(--teal)', text: 'Semua model siap digunakan untuk analisis ulasan baru' },
    ];
    list.innerHTML = items.map(it => `
      <div class="avatar-dropdown-item" style="cursor:default;align-items:flex-start">
        <i class="fa-solid ${it.icon}" style="color:${it.color};margin-top:2px"></i>
        <span style="white-space:normal;line-height:1.5">${it.text}</span>
      </div>`).join('');
    notifLoaded = true;
  } catch (e) {
    list.innerHTML = '<div style="padding:16px;text-align:center;color:var(--red);font-size:12.5px">Gagal memuat notifikasi.</div>';
  }
}

document.addEventListener('click', () => {
  avatarDropdown.classList.remove('open');
  notifDropdown.classList.remove('open');
});

/* ─── GLOBAL SEARCH (topbar) ───────────────── */
document.getElementById('globalSearch').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const query = e.target.value.trim();
    switchSection('data-ulasan');
    setTimeout(() => {
      const duInput = document.getElementById('du-search');
      if (duInput) {
        duInput.value = query;
        duState.search = query;
        duState.page = 1;
        fetchDataUlasan();
      }
    }, 60);
  }
});

/* ─── MODAL HELPERS ────────────────────────── */
function openModal(id) { document.getElementById(id).classList.remove('d-none'); }
function closeModal(id) { document.getElementById(id).classList.add('d-none'); }
document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.add('d-none'); });
});

document.getElementById('openAccountModalBtn').addEventListener('click', () => {
  avatarDropdown.classList.remove('open');
  openModal('modal-account');
});
document.getElementById('openUploadModalBtn2').addEventListener('click', () => {
  avatarDropdown.classList.remove('open');
  openModal('modal-upload');
});
document.getElementById('openUploadModalBtn').addEventListener('click', () => openModal('modal-upload'));

/* ─── FORMAT HELPERS ───────────────────────── */
function fmtNum(n) { return Number(n).toLocaleString('id-ID'); }
function fmtPct(n) { return Number(n).toFixed(1) + '%'; }

/* ─── DASHBOARD ────────────────────────────── */
async function loadDashboard() {
  try {
    const res = await fetch('/api/dashboard');
    const d = await res.json();

    document.getElementById('db-total').textContent = fmtNum(d.total);
    document.getElementById('db-nb-acc').textContent = fmtPct(d.nb.acc);
    document.getElementById('db-svm-acc').textContent = fmtPct(d.svm.acc);
    document.getElementById('db-diff').textContent = `+${d.diff}% vs NB`;
    document.getElementById('db-best').textContent = d.best_model;
    document.getElementById('db-periode').textContent = `Periode ${d.periode}`;

    updateSidebarStatus(d.best_model, Math.max(d.nb.acc, d.svm.acc));

    // Bar chart metrik
    renderBarChart('chartMetricBar', d.nb, d.svm);

    // Donut distribusi
    renderDonut('chartDonut', d.positif, d.negatif);

    // Tren line chart
    renderTrend('chartTrend', d.trend);
  } catch (e) { console.error(e); }
}

function updateSidebarStatus(best, acc) {
  document.getElementById('sidebarStatusSub').textContent = `${best} memimpin dengan akurasi ${fmtPct(acc)}`;
}

function renderBarChart(canvasId, nb, svm) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  if (charts[canvasId]) charts[canvasId].destroy();
  charts[canvasId] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['Accuracy', 'Precision', 'Recall', 'F1-Score'],
      datasets: [
        { label: 'Naive Bayes', data: [nb.acc, nb.prec, nb.rec, nb.f1], backgroundColor: CHART_COLORS.nb, borderRadius: 6, maxBarThickness: 44 },
        { label: 'SVM', data: [svm.acc, svm.prec, svm.rec, svm.f1], backgroundColor: CHART_COLORS.svm, borderRadius: 6, maxBarThickness: 44 },
      ]
    },
    options: {
      responsive: true,
      scales: { y: { beginAtZero: true, max: 100, grid: { color: '#f1f5f9' } }, x: { grid: { display: false } } },
      plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8 } } }
    }
  });
}

function renderDonut(canvasId, pos, neg) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  if (charts[canvasId]) charts[canvasId].destroy();
  charts[canvasId] = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Positif', 'Negatif'],
      datasets: [{ data: [pos, neg], backgroundColor: [CHART_COLORS.positif, CHART_COLORS.negatif], borderWidth: 0 }]
    },
    options: {
      responsive: true, cutout: '68%',
      plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, padding: 16 } } }
    }
  });
}

function renderTrend(canvasId, trend) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  if (charts[canvasId]) charts[canvasId].destroy();
  charts[canvasId] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trend.labels,
      datasets: [
        { label: 'positif', data: trend.positif, borderColor: CHART_COLORS.positif, backgroundColor: CHART_COLORS.positif, tension: .35, pointRadius: 3 },
        { label: 'negatif', data: trend.negatif, borderColor: CHART_COLORS.negatif, backgroundColor: CHART_COLORS.negatif, tension: .35, pointRadius: 3 },
      ]
    },
    options: {
      responsive: true,
      scales: { y: { beginAtZero: true, grid: { color: '#f1f5f9' } }, x: { grid: { display: false } } },
      plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } } }
    }
  });
}

function renderArea(canvasId, trend) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  if (charts[canvasId]) charts[canvasId].destroy();
  charts[canvasId] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trend.labels,
      datasets: [
        { label: 'positif', data: trend.positif, borderColor: CHART_COLORS.positif, backgroundColor: 'rgba(22,163,74,.15)', fill: true, tension: .35, pointRadius: 3 },
        { label: 'negatif', data: trend.negatif, borderColor: CHART_COLORS.negatif, backgroundColor: 'rgba(220,38,38,.15)', fill: true, tension: .35, pointRadius: 3 },
      ]
    },
    options: {
      responsive: true,
      scales: { y: { beginAtZero: true, grid: { color: '#f1f5f9' } }, x: { grid: { display: false } } },
      plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } } }
    }
  });
}

/* ─── PERBANDINGAN MODEL ───────────────────── */
async function loadPerbandingan() {
  try {
    const res = await fetch('/api/compare');
    const d = await res.json();

    document.getElementById('cmp-nb-acc').textContent = fmtPct(d.nb.acc);
    document.getElementById('cmp-nb-prec').textContent = fmtPct(d.nb.prec);
    document.getElementById('cmp-nb-rec').textContent = fmtPct(d.nb.rec);
    document.getElementById('cmp-nb-f1').textContent = fmtPct(d.nb.f1);

    document.getElementById('cmp-svm-acc').textContent = fmtPct(d.svm.acc);
    document.getElementById('cmp-svm-prec').textContent = fmtPct(d.svm.prec);
    document.getElementById('cmp-svm-rec').textContent = fmtPct(d.svm.rec);
    document.getElementById('cmp-svm-f1').textContent = fmtPct(d.svm.f1);

    renderBarChart('chartCompareBar', d.nb, d.svm);
    renderRadar('chartRadar', d.radar);

    document.getElementById('cm-nb-pp').textContent = fmtNum(d.nb.confusion.positif.positif);
    document.getElementById('cm-nb-pn').textContent = fmtNum(d.nb.confusion.positif.negatif);
    document.getElementById('cm-nb-np').textContent = fmtNum(d.nb.confusion.negatif.positif);
    document.getElementById('cm-nb-nn').textContent = fmtNum(d.nb.confusion.negatif.negatif);

    document.getElementById('cm-svm-pp').textContent = fmtNum(d.svm.confusion.positif.positif);
    document.getElementById('cm-svm-pn').textContent = fmtNum(d.svm.confusion.positif.negatif);
    document.getElementById('cm-svm-np').textContent = fmtNum(d.svm.confusion.negatif.positif);
    document.getElementById('cm-svm-nn').textContent = fmtNum(d.svm.confusion.negatif.negatif);

    const diff = (d.svm.acc - d.nb.acc).toFixed(1);
    document.getElementById('conc-1').textContent = `SVM mencapai akurasi ${fmtPct(d.svm.acc)}, mengungguli NB sebesar ${diff} poin persen.`;
    document.getElementById('conc-2').textContent = `F1-Score SVM (${fmtPct(d.svm.f1)}) menunjukkan keseimbangan precision dan recall yang lebih baik.`;
  } catch (e) { console.error(e); }
}

function renderRadar(canvasId, radar) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  if (charts[canvasId]) charts[canvasId].destroy();
  charts[canvasId] = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: radar.labels,
      datasets: [
        { label: 'Naive Bayes', data: radar.nb, borderColor: CHART_COLORS.nb, backgroundColor: CHART_COLORS.nbSoft, pointBackgroundColor: CHART_COLORS.nb },
        { label: 'SVM', data: radar.svm, borderColor: CHART_COLORS.svm, backgroundColor: CHART_COLORS.svmSoft, pointBackgroundColor: CHART_COLORS.svm },
      ]
    },
    options: {
      responsive: true,
      scales: { r: { beginAtZero: true, max: 100, grid: { color: '#e5e7eb' }, angleLines: { color: '#e5e7eb' } } },
      plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } } }
    }
  });
}

/* ─── VISUALISASI DATA ─────────────────────── */
async function loadVisualisasi() {
  try {
    const res = await fetch('/api/visualisasi');
    const d = await res.json();

    renderDonut('chartVisDonut', d.distribution.positif, d.distribution.negatif);

    // bar horizontal-ish (label vertical categories)
    const ctxBar = document.getElementById('chartVisBar');
    if (charts['chartVisBar']) charts['chartVisBar'].destroy();
    charts['chartVisBar'] = new Chart(ctxBar, {
      type: 'bar',
      data: {
        labels: ['Positif', 'Negatif'],
        datasets: [{ data: [d.distribution.positif, d.distribution.negatif],
          backgroundColor: [CHART_COLORS.positif, CHART_COLORS.negatif], borderRadius: 6, maxBarThickness: 50 }]
      },
      options: {
        indexAxis: 'y', responsive: true,
        scales: { x: { beginAtZero: true, grid: { color: '#f1f5f9' } }, y: { grid: { display: false } } },
        plugins: { legend: { display: false } }
      }
    });

    renderArea('chartVisArea', d.trend);

    renderWordcloud('positif', d.top_words.positif, CHART_COLORS.positif);
    renderWordcloud('negatif', d.top_words.negatif, CHART_COLORS.negatif);
  } catch (e) { console.error(e); }
}

function renderWordcloud(key, words, color) {
  const cloudEl = document.getElementById(`wc-${key}-cloud`);
  const barsEl = document.getElementById(`wc-${key}-bars`);
  if (!words || !words.length) {
    cloudEl.innerHTML = '<span style="color:var(--muted);font-size:13px">Belum ada data kata.</span>';
    barsEl.innerHTML = '';
    return;
  }
  const maxCount = Math.max(...words.map(w => w.count));
  const minCount = Math.min(...words.map(w => w.count));
  const range = Math.max(1, maxCount - minCount);

  cloudEl.innerHTML = words.slice(0, 8).map(w => {
    const scale = (w.count - minCount) / range; // 0..1
    const size = 15 + scale * 26; // 15px..41px
    const opacity = 0.55 + scale * 0.45;
    return `<span class="wc-word" style="font-size:${size}px;color:${color};opacity:${opacity}">${w.word}</span>`;
  }).join('');

  barsEl.innerHTML = words.slice(0, 5).map(w => {
    const pct = Math.round((w.count / maxCount) * 100);
    return `<div class="wc-bar-row">
      <div class="wc-bar-label">${w.word}</div>
      <div class="wc-bar-track"><div class="wc-bar-fill" style="width:${pct}%;background:${color}"></div></div>
      <div class="wc-bar-count">${w.count}</div>
    </div>`;
  }).join('');
}

/* ─── DATA ULASAN (tabel prediksi) ─────────── */
const duState = { page: 1, perPage: 10, search: '', label: 'all' };
let duSearchDebounce = null;

async function loadDataUlasan() {
  await fetchDataUlasan();

  document.getElementById('du-search').addEventListener('input', (e) => {
    clearTimeout(duSearchDebounce);
    duSearchDebounce = setTimeout(() => {
      duState.search = e.target.value;
      duState.page = 1;
      fetchDataUlasan();
    }, 350);
  });

  document.querySelectorAll('#du-filter-group .filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#du-filter-group .filter-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      duState.label = btn.dataset.filter;
      duState.page = 1;
      fetchDataUlasan();
    });
  });

  document.getElementById('du-prev').addEventListener('click', () => {
    if (duState.page > 1) { duState.page--; fetchDataUlasan(); }
  });
  document.getElementById('du-next').addEventListener('click', () => {
    duState.page++; fetchDataUlasan();
  });
}

async function fetchDataUlasan() {
  const tbody = document.getElementById('du-tbody');
  tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:30px;color:var(--muted)"><i class="fa-solid fa-spinner fa-spin"></i> Memuat data…</td></tr>';
  try {
    const params = new URLSearchParams({
      page: duState.page, per_page: duState.perPage, search: duState.search, label: duState.label
    });
    const res = await fetch('/api/data-table?' + params.toString());
    const d = await res.json();

    if (!d.rows || !d.rows.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:30px;color:var(--muted)">Tidak ada data ditemukan.</td></tr>';
    } else {
      tbody.innerHTML = d.rows.map((r, i) => {
        const num = (d.page - 1) * d.per_page + i + 1;
        const badge = (lbl) => `<span class="badge-label badge-${lbl.toLowerCase()}">${lbl}</span>`;
        const predCell = (lbl, correct) => `<span class="pred-cell">${badge(lbl)}<i class="fa-solid ${correct ? 'fa-check pred-check ok' : 'fa-xmark pred-check no'}"></i></span>`;
        return `<tr>
          <td class="rt-num">${num}</td>
          <td class="rt-text">${escapeHtml(r.ulasan)}</td>
          <td>${badge(r.aktual)}</td>
          <td>${predCell(r.nb, r.nb_correct)}</td>
          <td>${predCell(r.svm, r.svm_correct)}</td>
        </tr>`;
      }).join('');
    }

    document.getElementById('du-total').textContent = fmtNum(d.grand_total ?? d.total);
    document.getElementById('du-nb-correct').textContent = `${fmtNum(d.nb_correct)} (${fmtPct(d.nb_pct)})`;
    document.getElementById('du-svm-correct').textContent = `${fmtNum(d.svm_correct)} (${fmtPct(d.svm_pct)})`;
    document.getElementById('du-info').textContent = `Menampilkan ${d.rows.length} dari ${fmtNum(d.total)} ulasan`;
    document.getElementById('du-page-label').textContent = `${d.page} / ${d.total_pages}`;
    document.getElementById('du-prev').disabled = d.page <= 1;
    document.getElementById('du-next').disabled = d.page >= d.total_pages;
  } catch (e) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:30px;color:var(--red)">Gagal memuat data.</td></tr>';
    console.error(e);
  }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* ─── TENTANG PENELITIAN ───────────────────── */
async function loadTentang() {
  try {
    const res = await fetch('/api/dashboard');
    const d = await res.json();
    document.getElementById('tt-total').textContent = fmtNum(d.total);
    document.getElementById('tt-positif').textContent = fmtNum(d.positif);
    document.getElementById('tt-negatif').textContent = fmtNum(d.negatif);
    document.getElementById('tt-periode').textContent = d.periode;

    const cmpRes = await fetch('/api/compare');
    const c = await cmpRes.json();
    document.getElementById('tt-conclusion-1').innerHTML =
      `Berdasarkan hasil evaluasi pada dataset ulasan aplikasi Shopee, algoritma <strong>Support Vector Machine (SVM)</strong> menunjukkan performa yang lebih baik dengan akurasi ${fmtPct(c.svm.acc)} dibandingkan Naive Bayes dengan akurasi ${fmtPct(c.nb.acc)}. Perbedaan ini cukup signifikan, terutama dalam mengklasifikasikan ulasan dengan sentimen yang beririsan atau ambigu.`;
  } catch (e) { console.error(e); }
}

/* ─── UPLOAD DATASET ───────────────────────── */
const dropZone = document.getElementById('uploadDropZone');
const csvFileInput = document.getElementById('csvFileInput');
let pendingFile = null;

csvFileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault(); dropZone.classList.remove('dragover');
  if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
});

function handleFile(file) {
  if (!file || !file.name.toLowerCase().endsWith('.csv')) { alert('Hanya file CSV yang diizinkan.'); return; }
  pendingFile = file;
  document.getElementById('uploadFileInfo').innerHTML =
    `<i class="fa-solid fa-file-csv me-2" style="color:var(--orange-dk)"></i><strong>${file.name}</strong> (${(file.size / 1024).toFixed(1)} KB)`;

  const reader = new FileReader();
  reader.onload = (e) => {
    const lines = e.target.result.split(/\r?\n/).filter(Boolean).slice(0, 6);
    const rows = lines.map(l => l.split(','));
    document.getElementById('uploadPreviewHead').innerHTML = rows[0].map(h => `<th>${escapeHtml(h)}</th>`).join('');
    document.getElementById('uploadPreviewBody').innerHTML = rows.slice(1).map(r =>
      `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('');
  };
  reader.readAsText(file);

  document.getElementById('uploadPreviewBox').classList.remove('d-none');
  document.getElementById('uploadDropZone').classList.add('d-none');
}

document.getElementById('confirmUploadBtn').addEventListener('click', async () => {
  if (!pendingFile) return;
  document.getElementById('uploadPreviewBox').classList.add('d-none');
  document.getElementById('uploadProgress').classList.remove('d-none');

  const formData = new FormData();
  formData.append('file', pendingFile);
  try {
    const res = await fetch('/api/upload-dataset', { method: 'POST', body: formData });
    const d = await res.json();
    document.getElementById('uploadProgress').classList.add('d-none');
    if (d.error) {
      alert('Gagal upload: ' + d.error);
      document.getElementById('uploadDropZone').classList.remove('d-none');
      return;
    }
    document.getElementById('uploadSuccessMsg').textContent =
      `Total ${d.total} ulasan (${d.positif} positif, ${d.negatif} negatif) berhasil dimuat.`;
    document.getElementById('uploadSuccess').classList.remove('d-none');
    // reset cache supaya data ter-refresh ulang saat dibuka lagi
    Object.keys(loadedSections).forEach(k => delete loadedSections[k]);
  } catch (e) {
    document.getElementById('uploadProgress').classList.add('d-none');
    alert('Terjadi kesalahan saat upload.');
    console.error(e);
  }
});

document.querySelectorAll('[data-close="modal-upload"]').forEach(btn => {
  btn.addEventListener('click', () => {
    // reset state modal upload setiap ditutup
    pendingFile = null;
    document.getElementById('uploadDropZone').classList.remove('d-none');
    document.getElementById('uploadPreviewBox').classList.add('d-none');
    document.getElementById('uploadSuccess').classList.add('d-none');
    csvFileInput.value = '';
    // reload halaman aktif supaya data terbaru tampil
    const activeSection = document.querySelector('.page-section.active').id.replace('section-', '');
    if (loadedSections[activeSection] === undefined) {
      if (activeSection === 'dashboard') loadDashboard();
      if (activeSection === 'perbandingan') loadPerbandingan();
      if (activeSection === 'visualisasi') loadVisualisasi();
      if (activeSection === 'data-ulasan') loadDataUlasan();
      if (activeSection === 'tentang') loadTentang();
      loadedSections[activeSection] = true;
    }
  });
});

/* ─── GANTI PASSWORD ───────────────────────── */
document.querySelectorAll('.pw-toggle-eye').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    const icon = btn.querySelector('i');
    if (input.type === 'password') { input.type = 'text'; icon.classList.replace('fa-eye', 'fa-eye-slash'); }
    else { input.type = 'password'; icon.classList.replace('fa-eye-slash', 'fa-eye'); }
  });
});

document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const currentPassword = document.getElementById('currentPassword').value;
  const newPassword = document.getElementById('newPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;
  const alertBox = document.getElementById('pwAlertBox');
  const submitBtn = document.getElementById('savePasswordBtn');

  alertBox.className = 'd-none';
  submitBtn.disabled = true;

  try {
    const res = await fetch('/api/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword })
    });
    const d = await res.json();
    if (d.error) {
      alertBox.className = 'pw-alert pw-alert-error';
      alertBox.innerHTML = `<i class="fa-solid fa-circle-exclamation me-2"></i>${d.error}`;
    } else {
      alertBox.className = 'pw-alert pw-alert-success';
      alertBox.innerHTML = `<i class="fa-solid fa-circle-check me-2"></i>${d.message}`;
      document.getElementById('changePasswordForm').reset();
    }
  } catch (err) {
    alertBox.className = 'pw-alert pw-alert-error';
    alertBox.innerHTML = `<i class="fa-solid fa-circle-exclamation me-2"></i>Terjadi kesalahan koneksi.`;
  }
  submitBtn.disabled = false;
});

/* ─── ANALISIS SENTIMEN TEKS (predict) ─────── */
const predictBtn = document.getElementById('predictBtn');
const predictInput = document.getElementById('predictInput');
if (predictBtn) {
  predictBtn.addEventListener('click', async () => {
    const text = predictInput.value.trim();
    const errBox = document.getElementById('predictError');
    const resultBox = document.getElementById('predictResultBox');
    errBox.classList.add('d-none');

    if (text.length < 3) {
      errBox.classList.remove('d-none');
      errBox.innerHTML = '<i class="fa-solid fa-circle-exclamation me-2"></i>Masukkan minimal 3 karakter teks ulasan.';
      return;
    }

    predictBtn.disabled = true;
    predictBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i>Menganalisis…';

    try {
      const res = await fetch('/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      const d = await res.json();
      if (d.error) throw new Error(d.error);

      const nbPct = Math.round(d.naive_bayes.probability * 100);
      const svmPct = Math.round(d.svm.confidence * 100);

      document.getElementById('predictNbLabel').innerHTML =
        `<span class="badge-label badge-${d.naive_bayes.label.toLowerCase()}">${d.naive_bayes.label}</span>`;
      document.getElementById('predictNbBar').style.width = nbPct + '%';
      document.getElementById('predictNbConf').textContent = nbPct + '%';

      document.getElementById('predictSvmLabel').innerHTML =
        `<span class="badge-label badge-${d.svm.label.toLowerCase()}">${d.svm.label}</span>`;
      document.getElementById('predictSvmBar').style.width = svmPct + '%';
      document.getElementById('predictSvmConf').textContent = svmPct + '%';

      resultBox.classList.remove('d-none');
    } catch (e) {
      errBox.classList.remove('d-none');
      errBox.innerHTML = `<i class="fa-solid fa-circle-exclamation me-2"></i>Gagal menganalisis: ${e.message}`;
    }
    predictBtn.disabled = false;
    predictBtn.innerHTML = '<i class="fa-solid fa-magnifying-glass-chart me-2"></i>Analisis Sekarang';
  });

  predictInput.addEventListener('input', () => {
    const len = predictInput.value.trim().length;
    document.getElementById('predictHint').textContent = len < 3 ? 'Minimal 3 karakter' : `${len} karakter`;
  });
}

/* ─── INIT ─────────────────────────────────── */
loadDashboard();
loadedSections['dashboard'] = true;
