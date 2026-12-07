/* Print & Paint — Admin Studio (Works in both Vite Dev & Live PHP Hosting) */
(function () {
  'use strict';

  const API_URL = './handler.php';

  // Auth & Environment State
  let csrfToken = '';
  let currentUser = '';
  let serverMode = 'php'; // 'vite-dev' | 'php'

  // Application State
  let data = null;
  let mediaFiles = [];
  let activeTab = 'models';
  let isDirty = false;

  // Filters state
  let modelSearch = '';
  let modelCategoryFilter = 'all';
  let transSearch = '';
  let transGroupFilter = 'all';

  // Modal state
  let editingModelIndex = -1;
  let modelDraft = null;
  let modelEditorLang = 'bg';
  let mediaPickerCallback = null;

  const TRANS_GROUPS = [
    { id: 'all', label: 'Всички' },
    { id: 'nav', label: 'Навигация', prefixes: ['nav', 'quickQuote'] },
    { id: 'hero', label: 'Hero секция', prefixes: ['hero', 'btn'] },
    { id: 'sidebar', label: 'Странична лента', prefixes: ['sidebar'] },
    { id: 'collection', label: 'Колекция', prefixes: ['collection', 'search', 'allFilter', 'filter', 'noResults', 'photosBadge', 'quickView', 'idLabel'] },
    { id: 'modal', label: 'Модал фигурка', prefixes: ['modal', 'zoomHint', 'galleryTitle'] },
    { id: 'sections', label: 'Услуги / Работилница / За нас', prefixes: ['services', 'workshop', 'about'] },
    { id: 'contact', label: 'Контакти & Форма', prefixes: ['contact', 'form', 'placeholder', 'orderTemplate'] },
    { id: 'footer', label: 'Футър', prefixes: ['footer'] }
  ];

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function slugify(str) {
    const map = {
      а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z',
      и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
      р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch',
      ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya'
    };
    let out = '';
    for (const ch of String(str || '').toLowerCase()) {
      out += map[ch] ?? ch;
    }
    return out.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `item-${Date.now()}`;
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getMimeForImage(url) {
    const clean = String(url || '').split('?')[0].toLowerCase();
    if (clean.endsWith('.svg')) return 'image/svg+xml';
    if (clean.endsWith('.png')) return 'image/png';
    if (clean.endsWith('.webp')) return 'image/webp';
    if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
    if (clean.endsWith('.gif')) return 'image/gif';
    if (clean.endsWith('.ico')) return 'image/x-icon';
    return 'image/png';
  }

  function syncAdminBrandLogo(logoUrl) {
    if (!logoUrl) return;
    const fav = $('admin-favicon');
    if (fav) {
      fav.type = getMimeForImage(logoUrl);
      fav.href = logoUrl;
    }
    const topLogo = $('topbar-logo');
    if (topLogo) topLogo.src = logoUrl;
    const loginLogo = $('login-logo');
    if (loginLogo) loginLogo.src = logoUrl;
  }

  function getDefaultLang() {
    const def = (data?.languages || []).find((l) => l.isDefault);
    return def ? def.code : (data?.languages?.[0]?.code || 'bg');
  }

  function getLangField(obj, field, lang) {
    const def = getDefaultLang();
    if (!obj) return '';
    if (obj.i18n) {
      return obj.i18n[lang]?.[field] ?? obj.i18n[def]?.[field] ?? '';
    }
    if (obj[field] && typeof obj[field] === 'object') {
      return obj[field][lang] ?? obj[field][def] ?? '';
    }
    return obj[field] || '';
  }

  function showToast(msg, isErr = false) {
    const t = $('admin-toast');
    t.textContent = msg;
    t.className = `admin-toast show${isErr ? ' err' : ''}`;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      t.classList.remove('show');
    }, 3400);
  }

  function markDirty(dirty = true) {
    isDirty = dirty;
    const el = $('save-status');
    if (dirty) {
      el.textContent = '● Незапазени промени';
      el.className = 'save-status dirty';
    } else {
      el.textContent = '✓ Запазено';
      el.className = 'save-status saved';
    }
    updateBadges();
  }

  function updateBadges() {
    if (!data) return;
    const liveBadge = $('badge-live');
    if (liveBadge) {
      const isLive = Boolean(data.siteConfig?.liveStream?.enabled && data.siteConfig?.liveStream?.url);
      liveBadge.textContent = isLive ? 'ON' : 'OFF';
      liveBadge.classList.toggle('live-on', isLive);
    }
    $('badge-models').textContent = data.catalogData.length;
    $('badge-categories').textContent = data.categories.length;
    $('badge-langs').textContent = data.languages.length;
    $('badge-services').textContent = data.servicesData.length;
    $('badge-workshop').textContent = data.workshopSteps.length;
    $('badge-media').textContent = mediaFiles.length;
  }

  // Unified API helper
  async function apiRequest(action, options = {}) {
    const { method = 'GET', body = null, query = '' } = options;
    const headers = {};
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
    }
    if (csrfToken && method !== 'GET') {
      headers['X-CSRF-Token'] = csrfToken;
    }
    const url = `${API_URL}?action=${encodeURIComponent(action)}${query ? '&' + query : ''}`;
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    });
    const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    if (res.status === 401 && action !== 'login' && action !== 'me') {
      showLoginScreen();
      throw new Error(json.error || 'Сесията изтече. Влезте отново.');
    }
    return json;
  }

  // Auth UI transitions
  function showLoginScreen() {
    $('admin-app').hidden = true;
    $('login-screen').hidden = false;
    $('login-error').hidden = true;
    setTimeout(() => $('login-username')?.focus(), 50);
  }

  function showAdminApp() {
    $('login-screen').hidden = true;
    $('admin-app').hidden = false;
    $('user-label').textContent = currentUser;

    const badge = $('env-badge');
    const buildBtn = $('btn-build');
    const tipText = $('sidebar-tip-text');
    if (serverMode === 'vite-dev') {
      badge.textContent = 'LOCAL DEV';
      buildBtn.hidden = false;
      tipText.innerHTML = 'Режим разработка: промените се записват в <code>src/site-data.json</code> и <code>public/data/site-data.json</code>. Когато си готов, натисни <strong>Build за Хостинг</strong> и качи папка <code>dist/</code>.';
    } else {
      badge.textContent = 'LIVE PHP';
      buildBtn.hidden = true;
      tipText.innerHTML = 'Работиш директно на PHP сървъра. При <strong>Запази промените</strong> новият вид се вижда веднага на сайта (без нужда от build).';
    }
  }

  async function checkSession() {
    // Try to sync logo on login screen from public data
    fetch('../data/site-data.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.siteConfig?.logo) syncAdminBrandLogo(d.siteConfig.logo);
      })
      .catch(() => {});

    try {
      const me = await apiRequest('me');
      serverMode = me.mode || 'php';
      if (me.authenticated) {
        currentUser = me.username || '';
        csrfToken = me.csrf || '';
        showAdminApp();
        await loadAll();
      } else {
        showLoginScreen();
      }
    } catch (err) {
      showLoginScreen();
      const errBox = $('login-error');
      errBox.textContent = `Неуспешна връзка с админ сървъра (${err.message}).`;
      errBox.hidden = false;
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    const username = $('login-username').value.trim();
    const password = $('login-password').value;
    const errBox = $('login-error');
    const btn = $('login-submit');
    errBox.hidden = true;
    btn.disabled = true;
    btn.textContent = '⏳ Проверка…';

    try {
      const res = await apiRequest('login', {
        method: 'POST',
        body: { username, password }
      });
      if (!res.ok) {
        errBox.textContent = res.error || 'Грешно потребителско име или парола.';
        errBox.hidden = false;
        return;
      }
      currentUser = res.username || username;
      csrfToken = res.csrf || '';
      serverMode = res.mode || serverMode;
      $('login-password').value = '';
      showAdminApp();
      await loadAll();
    } catch (err) {
      errBox.textContent = err.message || 'Грешка при вход.';
      errBox.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = '🔐 Вход в Админ Панела';
    }
  }

  async function handleLogout() {
    if (isDirty && !confirm('Имаш незапазени промени. Сигурен ли си, че искаш да излезеш?')) return;
    await apiRequest('logout', { method: 'POST' }).catch(() => {});
    csrfToken = '';
    currentUser = '';
    data = null;
    isDirty = false;
    showLoginScreen();
  }

  // Data API Calls
  async function loadAll() {
    $('admin-main').innerHTML = '<div class="loading-box">Зареждане на данните…</div>';
    try {
      const [dataRes, mediaRes] = await Promise.all([
        apiRequest('data'),
        apiRequest('media')
      ]);
      if (!dataRes.ok) throw new Error(dataRes.error || 'Грешка при зареждане.');
      data = dataRes.data;
      mediaFiles = mediaRes.ok ? mediaRes.files : [];
      if (data.siteConfig?.logo) syncAdminBrandLogo(data.siteConfig.logo);
      markDirty(false);
      renderActiveTab();
    } catch (err) {
      $('admin-main').innerHTML = `<div class="panel"><h2 style="color:var(--red)">Грешка</h2><p>${esc(err.message)}</p></div>`;
    }
  }

  async function saveData() {
    if (!data) return;
    const btn = $('btn-save');
    btn.disabled = true;
    btn.textContent = '⏳ Записване…';
    try {
      const res = await apiRequest('save', { method: 'POST', body: data });
      if (!res.ok) throw new Error(res.error || 'Грешка при запис.');
      if (data.siteConfig?.logo) syncAdminBrandLogo(data.siteConfig.logo);
      markDirty(false);
      showToast('✓ Промените са запазени успешно!');
    } catch (err) {
      showToast(`Грешка: ${err.message}`, true);
    } finally {
      btn.disabled = false;
      btn.textContent = '💾 Запази промените';
    }
  }

  // Image Compression Settings (persisted in localStorage)
  function getCompressSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('pnp_compress_cfg') || '{}');
      return {
        enabled: saved.enabled !== false,
        maxEdge: Number(saved.maxEdge) || 1600,
        quality: Number(saved.quality) || 0.84
      };
    } catch {
      return { enabled: true, maxEdge: 1600, quality: 0.84 };
    }
  }

  function saveCompressSettings(next) {
    try {
      localStorage.setItem('pnp_compress_cfg', JSON.stringify(next));
    } catch {}
  }

  function readFileAsBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function loadImageElement(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  }

  async function compressImageFile(file) {
    const cfg = getCompressSettings();
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const skipExts = new Set(['svg', 'gif']);

    if (!cfg.enabled || skipExts.has(ext) || !file.type.startsWith('image/')) {
      return {
        filename: file.name,
        blob: file,
        originalSize: file.size,
        finalSize: file.size,
        compressed: false,
        alreadyOptimized: false
      };
    }

    // Never double-compress already lightweight WebP / AVIF images (<= 300 KB)
    if ((ext === 'webp' || ext === 'avif') && file.size <= 300 * 1024) {
      return {
        filename: file.name,
        blob: file,
        originalSize: file.size,
        finalSize: file.size,
        compressed: false,
        alreadyOptimized: true
      };
    }

    try {
      let source;
      let width;
      let height;
      let closeBitmap = false;

      if (typeof createImageBitmap === 'function') {
        try {
          source = await createImageBitmap(file);
          width = source.width;
          height = source.height;
          closeBitmap = true;
        } catch {
          source = await loadImageElement(file);
          width = source.naturalWidth || source.width;
          height = source.naturalHeight || source.height;
        }
      } else {
        source = await loadImageElement(file);
        width = source.naturalWidth || source.width;
        height = source.naturalHeight || source.height;
      }

      const maxDim = Math.max(width, height);
      const scale = maxDim > cfg.maxEdge ? cfg.maxEdge / maxDim : 1;
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, targetW, targetH);

      if (closeBitmap && typeof source.close === 'function') {
        source.close();
      }

      let outMime = 'image/webp';
      let outExt = 'webp';
      let outBlob = await new Promise((res) => canvas.toBlob(res, outMime, cfg.quality));

      // Fallback to JPEG if browser lacks WebP encoding
      if (!outBlob || outBlob.type !== 'image/webp') {
        outMime = 'image/jpeg';
        outExt = 'jpg';
        outBlob = await new Promise((res) => canvas.toBlob(res, outMime, cfg.quality));
      }

      if (!outBlob || outBlob.size >= file.size * 0.96) {
        return {
          filename: file.name,
          blob: file,
          originalSize: file.size,
          finalSize: file.size,
          compressed: false
        };
      }

      const baseName = file.name.replace(/\.[^.]+$/, '');
      return {
        filename: `${baseName}.${outExt}`,
        blob: outBlob,
        originalSize: file.size,
        finalSize: outBlob.size,
        compressed: true,
        width: targetW,
        height: targetH
      };
    } catch {
      // Safe fallback to original file on any decode error
      return {
        filename: file.name,
        blob: file,
        originalSize: file.size,
        finalSize: file.size,
        compressed: false
      };
    }
  }

  function setUploadPipeline(stage, compressEnabled) {
    const pComp = $('pipe-compress');
    const pUp = $('pipe-upload');
    const pDone = $('pipe-done');
    if (!pComp || !pUp || !pDone) return;

    pComp.className = 'pipe-step';
    pUp.className = 'pipe-step';
    pDone.className = 'pipe-step';

    if (stage === 'compress') {
      pComp.classList.add(compressEnabled ? 'active-compress' : 'done');
    } else if (stage === 'upload') {
      pComp.classList.add('done');
      pUp.classList.add('active-upload');
    } else if (stage === 'done') {
      pComp.classList.add('done');
      pUp.classList.add('done');
      pDone.classList.add('done');
    }
  }

  function formatSpeed(bytesPerSec) {
    if (!bytesPerSec || !isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 KB/s';
    if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(0)} KB/s`;
    return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
  }

  function uploadSingleWithProgress(payloadObj, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const url = `${API_URL}?action=upload`;
      xhr.open('POST', url, true);
      xhr.withCredentials = true;
      xhr.setRequestHeader('Content-Type', 'application/json');
      if (csrfToken) {
        xhr.setRequestHeader('X-CSRF-Token', csrfToken);
      }

      const startedAt = performance.now();
      let lastTime = startedAt;
      let lastLoaded = 0;

      xhr.upload.addEventListener('progress', (e) => {
        if (!e.lengthComputable) return;
        const now = performance.now();
        const dt = Math.max((now - lastTime) / 1000, 0.05);
        const totalElapsed = Math.max((now - startedAt) / 1000, 0.05);
        const instSpeed = (e.loaded - lastLoaded) / dt;
        const avgSpeed = e.loaded / totalElapsed;
        const speed = e.loaded > lastLoaded ? (instSpeed * 0.4 + avgSpeed * 0.6) : avgSpeed;
        lastTime = now;
        lastLoaded = e.loaded;

        const pct = Math.min(99, Math.round((e.loaded / e.total) * 100));
        onProgress({ loaded: e.loaded, total: e.total, pct, speed });
      });

      xhr.addEventListener('load', () => {
        let json = { ok: false, error: `HTTP ${xhr.status}` };
        try {
          json = JSON.parse(xhr.responseText);
        } catch {}
        if (xhr.status === 401) {
          showLoginScreen();
        }
        resolve(json);
      });

      xhr.addEventListener('error', () => {
        reject(new Error('Мрежова грешка при качване.'));
      });

      xhr.send(JSON.stringify(payloadObj));
    });
  }

  async function uploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return [];

    const cfg = getCompressSettings();
    const tray = $('upload-tray');
    const titleEl = $('upload-tray-title');
    const metaEl = $('upload-tray-meta');
    const totalFillEl = $('upload-total-fill');
    const savingsEl = $('upload-savings-banner');
    const listEl = $('upload-tray-list');

    tray.hidden = false;
    tray.classList.remove('collapsed');
    $('upload-tray-toggle').textContent = '▾';
    savingsEl.hidden = true;
    savingsEl.textContent = '';

    const items = files.map((file, idx) => ({
      idx,
      file,
      originalSize: Math.max(file.size, 1),
      finalSize: Math.max(file.size, 1),
      progress: 0, // 0..1 overall per-file (0..0.2 compress, 0.2..1.0 upload)
      status: 'pending'
    }));

    listEl.innerHTML = items
      .map(
        (it) => `
        <div class="upload-file-row" id="up-row-${it.idx}">
          <div class="upload-file-top">
            <span class="upload-file-name" id="up-name-${it.idx}" title="${esc(it.file.name)}">${esc(it.file.name)}</span>
            <span class="upload-file-stat" id="up-stat-${it.idx}">⏳ Изчаква · ${formatBytes(it.file.size)}</span>
          </div>
          <div class="upload-file-bar">
            <div class="upload-file-fill" id="up-fill-${it.idx}" style="width:0%"></div>
          </div>
        </div>
      `
      )
      .join('');

    let doneCount = 0;
    let errCount = 0;
    let totalOrigBytes = 0;
    let totalFinalBytes = 0;

    function updateOverall(phaseLabel, currentSpeed = 0, remainingUploadBytes = 0) {
      const avgProgress = items.reduce((s, it) => s + it.progress, 0) / items.length;
      const overallPct = Math.min(100, Math.round(avgProgress * 100));
      totalFillEl.style.width = `${overallPct}%`;

      if (doneCount + errCount < files.length) {
        const curNum = Math.min(files.length, doneCount + errCount + 1);
        titleEl.textContent = `${phaseLabel} (${curNum} / ${files.length})`;
        if (currentSpeed > 0) {
          const etaSec = remainingUploadBytes > 0 ? Math.ceil(remainingUploadBytes / currentSpeed) : 0;
          const etaStr = etaSec > 0 ? ` · ~${etaSec} сек` : '';
          metaEl.textContent = `${overallPct}% · ${formatSpeed(currentSpeed)}${etaStr}`;
        } else {
          metaEl.textContent = `${overallPct}% · ${cfg.enabled ? 'WebP оптимизация' : 'Оригинален размер'}`;
        }
      } else {
        setUploadPipeline('done', cfg.enabled);
        titleEl.textContent =
          errCount === 0
            ? `✅ Готово (${doneCount} / ${files.length} снимки)`
            : `⚠️ Завърши: ${doneCount} качени, ${errCount} грешки`;
        metaEl.textContent = `100% · ${formatBytes(totalFinalBytes)} качени`;

        if (totalOrigBytes > 0 && totalFinalBytes < totalOrigBytes) {
          const savedPct = Math.round((1 - totalFinalBytes / totalOrigBytes) * 100);
          savingsEl.hidden = false;
          savingsEl.textContent = `⚡ Спестен трафик: ${formatBytes(totalOrigBytes)} → ${formatBytes(totalFinalBytes)} (-${savedPct}%)`;
        }
      }
    }

    updateOverall(cfg.enabled ? '🗜️ Компресиране' : '📤 Качване');
    const uploaded = [];

    for (const it of items) {
      const rowEl = $(`up-row-${it.idx}`);
      const nameEl = $(`up-name-${it.idx}`);
      const statEl = $(`up-stat-${it.idx}`);
      const fillEl = $(`up-fill-${it.idx}`);

      rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

      try {
        // STAGE 1: COMPRESS
        setUploadPipeline('compress', cfg.enabled);
        rowEl.classList.add('compressing');
        statEl.textContent = cfg.enabled
          ? `🗜️ Компресиране… (${formatBytes(it.file.size)})`
          : `Подготовка… (${formatBytes(it.file.size)})`;
        fillEl.style.width = '12%';
        it.progress = 0.1;
        updateOverall(cfg.enabled ? '🗜️ Компресиране' : '📤 Подготовка');

        const result = await compressImageFile(it.file);
        it.finalSize = Math.max(result.finalSize, 1);
        totalOrigBytes += result.originalSize;
        totalFinalBytes += result.finalSize;

        if (result.compressed) {
          nameEl.textContent = result.filename;
          nameEl.title = `${it.file.name} → ${result.filename}`;
        }

        const savedPct = result.compressed
          ? Math.round((1 - result.finalSize / result.originalSize) * 100)
          : 0;
        const sizeLabel = result.compressed
          ? `${formatBytes(result.originalSize)} → ${formatBytes(result.finalSize)} (-${savedPct}%)`
          : result.alreadyOptimized
            ? `${formatBytes(result.finalSize)} (вече оптимизирана)`
            : formatBytes(result.finalSize);

        rowEl.classList.remove('compressing');
        fillEl.style.width = '20%';
        it.progress = 0.2;

        // STAGE 2: UPLOAD
        setUploadPipeline('upload', cfg.enabled);
        statEl.textContent = `⬆ 0% · ${formatBytes(result.finalSize)}`;
        updateOverall('⬆️ Качване');

        const dataBase64 = await readFileAsBase64(result.blob);
        const res = await uploadSingleWithProgress(
          { filename: result.filename, dataBase64 },
          ({ pct, speed }) => {
            const fileSpeed = speed / 1.33;
            const visualPct = Math.min(99, 20 + Math.round(pct * 0.8));
            it.progress = 0.2 + (pct / 100) * 0.8;
            fillEl.style.width = `${visualPct}%`;
            statEl.textContent = `⬆ ${pct}% · ${formatSpeed(fileSpeed)}`;
            const remBytes = Math.round(it.finalSize * (1 - pct / 100));
            updateOverall('⬆️ Качване', fileSpeed, remBytes);
          }
        );

        if (!res.ok) {
          it.status = 'error';
          it.progress = 1;
          errCount++;
          rowEl.classList.add('error');
          fillEl.style.width = '100%';
          statEl.textContent = `✕ ${res.error || 'Грешка'}`;
        } else {
          it.status = 'done';
          it.progress = 1;
          doneCount++;
          rowEl.classList.add('done');
          fillEl.style.width = '100%';
          statEl.textContent = `✓ ${sizeLabel}`;
          uploaded.push(res.file);
        }
      } catch (err) {
        it.status = 'error';
        it.progress = 1;
        errCount++;
        rowEl.classList.remove('compressing');
        rowEl.classList.add('error');
        fillEl.style.width = '100%';
        statEl.textContent = `✕ ${err.message || 'Грешка'}`;
      }
      updateOverall('⬆️ Качване');
    }

    if (uploaded.length) {
      const mediaRes = await apiRequest('media');
      if (mediaRes.ok) mediaFiles = mediaRes.files;
      updateBadges();
      showToast(`✓ Качени файлове: ${uploaded.length}`);
    }
    return uploaded;
  }

  async function runProductionBuild() {
    if (isDirty) {
      await saveData();
    }
    const modal = $('build-modal');
    const statusEl = $('build-status-msg');
    const logEl = $('build-log');
    modal.hidden = false;
    statusEl.className = 'build-status';
    statusEl.innerHTML = '⏳ Изпълнява се <code>npm run build</code>… Моля изчакайте.';
    logEl.textContent = '';

    try {
      const res = await apiRequest('build', { method: 'POST' });
      logEl.textContent = res.output || '';
      if (res.ok) {
        statusEl.className = 'build-status ok';
        statusEl.innerHTML = `✅ Build-ът е готов! Качи съдържанието на папка <code>dist/</code> на хостинга — вътре вече са сайтът, <code>admin/</code>, <code>order.php</code>, <code>sitemap.xml</code>, <code>llms.txt</code>, <code>.htaccess</code> и <code>data/site-data.json</code>.`;
      } else {
        statusEl.className = 'build-status err';
        statusEl.textContent = `❌ ${res.error || 'Грешка при build.'}`;
      }
    } catch (err) {
      statusEl.className = 'build-status err';
      statusEl.textContent = `❌ ${err.message}`;
    }
  }

  function getNextCodeId() {
    let maxNum = 0;
    for (const item of data.catalogData) {
      const m = String(item.codeId || '').match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
    return `PNP-${String(maxNum + 1).padStart(3, '0')}`;
  }

  function getCategoryName(catId) {
    const cat = data.categories.find((c) => c.id === catId);
    if (!cat) return catId || '—';
    return getLangField(cat, 'label', getDefaultLang());
  }

  function moveItem(arr, index, delta) {
    const target = index + delta;
    if (target < 0 || target >= arr.length) return false;
    const tmp = arr[index];
    arr[index] = arr[target];
    arr[target] = tmp;
    markDirty(true);
    return true;
  }

  // =========================
  // RENDER DISPATCHER
  // =========================
  function renderActiveTab() {
    if (!data) return;
    document.querySelectorAll('#admin-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });

    switch (activeTab) {
      case 'live': renderLiveTab(); break;
      case 'models': renderModelsTab(); break;
      case 'categories': renderCategoriesTab(); break;
      case 'translations': renderTranslationsTab(); break;
      case 'services': renderServicesTab(); break;
      case 'workshop': renderWorkshopTab(); break;
      case 'stats': renderStatsTab(); break;
      case 'team': renderTeamTab(); break;
      case 'settings': renderSettingsTab(); break;
      case 'media': renderMediaTab(); break;
    }
  }

  // =========================
  // 0. LIVE STREAM TAB
  // =========================
  function ensureLiveStreamConfig() {
    if (!data.siteConfig) data.siteConfig = {};
    if (!data.siteConfig.liveStream || typeof data.siteConfig.liveStream !== 'object') {
      data.siteConfig.liveStream = {
        enabled: false,
        url: 'https://www.tiktok.com/@print.and.paint/live',
        label: { bg: 'LIVE', en: 'LIVE' }
      };
    }
    if (!data.siteConfig.liveStream.label || typeof data.siteConfig.liveStream.label !== 'object') {
      data.siteConfig.liveStream.label = { bg: 'LIVE', en: 'LIVE' };
    }
    return data.siteConfig.liveStream;
  }

  function renderLiveTab() {
    const main = $('admin-main');
    const live = ensureLiveStreamConfig();
    const defLang = getDefaultLang();
    const previewText = live.label[defLang] || 'LIVE';

    const presets = [
      { label: '♫ TikTok Live', url: 'https://www.tiktok.com/@print.and.paint/live' },
      { label: '▶ YouTube Live', url: 'https://www.youtube.com/@Print-And-Paint/live' },
      { label: 'f Facebook', url: 'https://www.facebook.com/profile.php?id=100075994116320' },
      { label: '◎ Instagram', url: 'https://www.instagram.com/print.paint' }
    ];

    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>🔴 LIVE Стрийм в менюто</h1>
          <p>Включи бутона, когато излъчвате на живо — горе в менюто на сайта ще се появи пулсиращ червен <strong>LIVE</strong> бутон с линк към стрийма. Когато приключите, просто го изключи.</p>
        </div>
        <button class="btn btn-primary" id="btn-live-quick-save" type="button">💾 Запази LIVE статуса</button>
      </div>

      <div class="live-switch-row ${live.enabled ? 'active' : ''}" id="live-switch-row">
        <label class="live-toggle-label">
          <input type="checkbox" id="live-enabled" ${live.enabled ? 'checked' : ''} />
          <span>${live.enabled ? 'В момента излъчваме НА ЖИВО (бутонът е ВИДИМ на сайта)' : 'Стриймът е изключен (бутонът е СКРИТ на сайта)'}</span>
        </label>
        <div id="live-preview-wrap">
          ${live.enabled
            ? `<span class="live-preview-pill"><span class="live-preview-dot"></span><span id="live-preview-text">${esc(previewText)}</span></span>`
            : `<span style="color:var(--text-muted);font-family:var(--mono);font-size:0.82rem">OFFLINE · Скрит</span>`
          }
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">Линк към излъчването</div>
        <div class="field">
          <label for="live-url">URL адрес на Live стрийма (трябва да започва с https://)</label>
          <input type="url" id="live-url" class="input input-mono" value="${esc(live.url || '')}" placeholder="https://www.tiktok.com/@print.and.paint/live" />
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <span style="font-size:0.8rem;color:var(--text-muted);align-self:center">Бърз избор:</span>
          ${presets.map((p) => `
            <button type="button" class="btn btn-secondary btn-xs" data-live-preset="${esc(p.url)}">${esc(p.label)}</button>
          `).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">Текст на бутона по езици (по подразбиране: LIVE)</div>
        <div class="grid-2">
          ${data.languages.map((l) => `
            <div class="field" style="margin:0">
              <label>Надпис (${esc(l.label)} · ${esc(l.name)})</label>
              <input type="text" class="input input-mono" data-live-label="${esc(l.code)}" value="${esc(live.label[l.code] ?? 'LIVE')}" placeholder="LIVE" maxlength="20" />
            </div>
          `).join('')}
        </div>
      </div>
    `;

    $('btn-live-quick-save').addEventListener('click', saveData);

    $('live-enabled').addEventListener('change', (e) => {
      live.enabled = e.target.checked;
      markDirty(true);
      renderLiveTab();
    });

    $('live-url').addEventListener('input', (e) => {
      live.url = e.target.value.trim();
      markDirty(true);
    });

    main.querySelectorAll('[data-live-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        live.url = btn.dataset.livePreset;
        $('live-url').value = live.url;
        markDirty(true);
        showToast('Линкът е попълнен.');
      });
    });

    main.querySelectorAll('[data-live-label]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const lang = inp.dataset.liveLabel;
        live.label[lang] = inp.value;
        if (lang === defLang) {
          const pt = $('live-preview-text');
          if (pt) pt.textContent = inp.value || 'LIVE';
        }
        markDirty(true);
      });
    });
  }

  // =========================
  // 1. MODELS TAB
  // =========================
  function renderModelsTab() {
    const main = $('admin-main');
    const defLang = getDefaultLang();

    const filtered = data.catalogData
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (modelCategoryFilter !== 'all' && item.category !== modelCategoryFilter) return false;
        const q = modelSearch.trim().toLowerCase();
        if (!q) return true;
        const name = getLangField(item, 'name', defLang).toLowerCase();
        const code = (item.codeId || '').toLowerCase();
        const tech = (item.tech || '').toLowerCase();
        return name.includes(q) || code.includes(q) || tech.includes(q) || (item.id || '').toLowerCase().includes(q);
      });

    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>🗿 Модели / Каталог (${data.catalogData.length})</h1>
          <p>Добавяй, редактирай, подреждай и качвай снимки за всички фигурки и проекти.</p>
        </div>
        <button class="btn btn-primary" id="btn-add-model" type="button">+ Нов модел</button>
      </div>

      <div class="toolbar">
        <input type="text" id="model-search" class="input" style="max-width:340px" placeholder="Търси по ID (PNP-001) или име…" value="${esc(modelSearch)}" />
        <div class="pill-row" id="model-cat-pills">
          <button class="pill ${modelCategoryFilter === 'all' ? 'active' : ''}" data-cat="all" type="button">Всички (${data.catalogData.length})</button>
          ${data.categories.map((c) => {
            const cnt = data.catalogData.filter((m) => m.category === c.id).length;
            return `<button class="pill ${modelCategoryFilter === c.id ? 'active' : ''}" data-cat="${esc(c.id)}" type="button">${esc(getLangField(c, 'label', defLang))} (${cnt})</button>`;
          }).join('')}
        </div>
      </div>

      ${filtered.length === 0
        ? `<div class="panel"><p style="color:var(--text-2)">Няма намерени модели по зададения филтър.</p></div>`
        : `<div class="models-grid">
            ${filtered.map(({ item, idx }) => {
              const name = getLangField(item, 'name', defLang) || '(Без име)';
              const franchise = getLangField(item, 'franchise', defLang);
              const photoCount = (item.photos || []).length;
              const hasVideo = /^https?:\/\//i.test(String(item.videoUrl || '').trim());
              return `
                <div class="model-card">
                  <div class="model-card-thumb">
                    <img src="${esc(item.cover || '/logo.svg')}" alt="${esc(name)}" />
                    <span class="model-code-pill">#${esc(item.codeId)}</span>
                    <span class="model-cat-pill">${esc(getCategoryName(item.category))}</span>
                  </div>
                  <div class="model-card-body">
                    <div class="model-card-title">${esc(name)}</div>
                    <div class="model-card-meta">${esc(franchise)}</div>
                    <div class="model-card-meta">${esc(item.scale || '—')} · ${photoCount} снимки · ${item.timeHours || 0} ч.${hasVideo ? ' · 🎬 Видео' : ''}</div>
                  </div>
                  <div class="model-card-actions">
                    <button class="btn btn-primary btn-xs" data-edit="${idx}" type="button">✏️ Редактирай</button>
                    <button class="btn btn-secondary btn-xs" data-dup="${idx}" type="button" title="Дублирай">📋</button>
                    <button class="btn btn-secondary btn-xs" data-up="${idx}" type="button" title="Нагоре" ${idx === 0 ? 'disabled' : ''}>↑</button>
                    <button class="btn btn-secondary btn-xs" data-down="${idx}" type="button" title="Надолу" ${idx === data.catalogData.length - 1 ? 'disabled' : ''}>↓</button>
                    <button class="btn btn-danger btn-xs" style="margin-left:auto" data-del="${idx}" type="button" title="Изтрий">🗑️</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>`
      }
    `;

    $('btn-add-model').addEventListener('click', () => openModelEditor(-1));
    $('model-search').addEventListener('input', (e) => {
      modelSearch = e.target.value;
      renderModelsTab();
      const el = $('model-search');
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    main.querySelectorAll('#model-cat-pills .pill').forEach((p) => {
      p.addEventListener('click', () => {
        modelCategoryFilter = p.dataset.cat;
        renderModelsTab();
      });
    });
    main.querySelectorAll('[data-edit]').forEach((b) =>
      b.addEventListener('click', () => openModelEditor(Number(b.dataset.edit)))
    );
    main.querySelectorAll('[data-dup]').forEach((b) =>
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.dup);
        const copy = clone(data.catalogData[idx]);
        copy.codeId = getNextCodeId();
        copy.id = `${copy.id}-copy-${Date.now().toString().slice(-4)}`;
        data.catalogData.splice(idx + 1, 0, copy);
        markDirty(true);
        renderModelsTab();
        showToast(`Дублиран като #${copy.codeId}`);
      })
    );
    main.querySelectorAll('[data-up]').forEach((b) =>
      b.addEventListener('click', () => {
        if (moveItem(data.catalogData, Number(b.dataset.up), -1)) renderModelsTab();
      })
    );
    main.querySelectorAll('[data-down]').forEach((b) =>
      b.addEventListener('click', () => {
        if (moveItem(data.catalogData, Number(b.dataset.down), 1)) renderModelsTab();
      })
    );
    main.querySelectorAll('[data-del]').forEach((b) =>
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.del);
        const item = data.catalogData[idx];
        if (!confirm(`Изтриване на модел "${getLangField(item, 'name', defLang)}" (#${item.codeId})?`)) return;
        data.catalogData.splice(idx, 1);
        markDirty(true);
        renderModelsTab();
      })
    );
  }

  // =========================
  // MODEL EDITOR MODAL
  // =========================
  function openModelEditor(index) {
    editingModelIndex = index;
    modelEditorLang = getDefaultLang();

    if (index === -1) {
      const i18n = {};
      data.languages.forEach((l) => {
        i18n[l.code] = { name: '', franchise: '', finish: '', desc: '' };
      });
      modelDraft = {
        id: '',
        codeId: getNextCodeId(),
        category: data.categories[0]?.id || 'games',
        scale: '1/6 (30 cm)',
        tech: '8K SLA Resin + UV Cured',
        timeHours: 30,
        videoUrl: '',
        cover: mediaFiles[0]?.path || '/assets/cyber-samurai.jpg',
        i18n,
        photos: []
      };
      $('model-modal-title').textContent = `➕ Нов модел (${modelDraft.codeId})`;
    } else {
      modelDraft = clone(data.catalogData[index]);
      if (!modelDraft.i18n) modelDraft.i18n = {};
      data.languages.forEach((l) => {
        if (!modelDraft.i18n[l.code]) {
          modelDraft.i18n[l.code] = { name: '', franchise: '', finish: '', desc: '' };
        }
      });
      if (!Array.isArray(modelDraft.photos)) modelDraft.photos = [];
      $('model-modal-title').textContent = `✏️ Редакция: #${modelDraft.codeId}`;
    }

    renderModelModalBody();
    $('model-modal').hidden = false;
  }

  function renderModelModalBody() {
    const body = $('model-modal-body');
    const langObj = modelDraft.i18n[modelEditorLang] || (modelDraft.i18n[modelEditorLang] = { name: '', franchise: '', finish: '', desc: '' });

    body.innerHTML = `
      <div class="panel">
        <div class="panel-title">Основни технически данни</div>
        <div class="grid-3">
          <div class="field">
            <label>Уникално ID (codeId) *</label>
            <input type="text" id="m-codeId" class="input input-mono" value="${esc(modelDraft.codeId)}" placeholder="PNP-009" />
          </div>
          <div class="field">
            <label>URL Слаг (id)</label>
            <input type="text" id="m-id" class="input input-mono" value="${esc(modelDraft.id)}" placeholder="автоматично от името" />
          </div>
          <div class="field">
            <label>Категория *</label>
            <select id="m-category" class="select">
              ${data.categories.map((c) => `<option value="${esc(c.id)}" ${modelDraft.category === c.id ? 'selected' : ''}>${esc(getLangField(c, 'label', getDefaultLang()))}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid-3">
          <div class="field">
            <label>Мащаб / Размер</label>
            <input type="text" id="m-scale" class="input" value="${esc(modelDraft.scale)}" placeholder="1/6 (32 cm)" />
          </div>
          <div class="field">
            <label>Технология</label>
            <input type="text" id="m-tech" class="input" value="${esc(modelDraft.tech)}" placeholder="8K SLA Resin" />
          </div>
          <div class="field">
            <label>Време за изработка (часа)</label>
            <input type="number" id="m-hours" class="input" min="0" value="${Number(modelDraft.timeHours) || 0}" />
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">Текстове по езици</div>
        <div class="lang-tabs" id="m-lang-tabs">
          ${data.languages.map((l) => `
            <button type="button" class="lang-tab ${l.code === modelEditorLang ? 'active' : ''}" data-mlang="${esc(l.code)}">
              ${esc(l.label)} · ${esc(l.name)}
            </button>
          `).join('')}
        </div>

        <div class="grid-2">
          <div class="field">
            <label>Име на модела (${esc(modelEditorLang.toUpperCase())}) *</label>
            <input type="text" id="m-name" class="input" value="${esc(langObj.name)}" placeholder="напр. Cyber Ronin · Neo-Tokyo" />
          </div>
          <div class="field">
            <label>Франчайз / Вселена (${esc(modelEditorLang.toUpperCase())})</label>
            <input type="text" id="m-franchise" class="input" value="${esc(langObj.franchise)}" placeholder="напр. Cyberpunk 2077" />
          </div>
        </div>
        <div class="field">
          <label>Оцветяване / Финиш (${esc(modelEditorLang.toUpperCase())})</label>
          <input type="text" id="m-finish" class="input" value="${esc(langObj.finish)}" placeholder="Аерограф, NMM металик, UV лак…" />
        </div>
        <div class="field">
          <label>Пълно описание (${esc(modelEditorLang.toUpperCase())})</label>
          <textarea id="m-desc" class="textarea">${esc(langObj.desc)}</textarea>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">🎬 Видео към модела (по желание)</div>
        <div class="field" style="margin:0">
          <label for="m-videoUrl">Видео URL (YouTube, YouTube Shorts, TikTok, Instagram…)</label>
          <input type="url" id="m-videoUrl" class="input input-mono" value="${esc(modelDraft.videoUrl || '')}" placeholder="https://www.youtube.com/watch?v=..." />
          <small id="m-video-hint" style="color:var(--text-muted);font-size:0.78rem;margin-top:4px"></small>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">Корица (главна снимка на картичката)</div>
        <div class="image-field-row">
          <div class="image-preview-box">
            <img id="m-cover-preview" src="${esc(modelDraft.cover || '/logo.svg')}" alt="Cover" />
          </div>
          <div class="image-field-controls">
            <input type="text" id="m-cover" class="input input-mono" value="${esc(modelDraft.cover)}" />
            <div class="image-field-btns">
              <label class="btn btn-primary btn-sm">
                ⬆ Качи нова снимка
                <input type="file" id="m-cover-upload" accept="image/*" hidden />
              </label>
              <button type="button" class="btn btn-secondary btn-sm" id="m-cover-pick">🖼️ Избери от медия</button>
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>Галерия със снимки (${modelDraft.photos.length})</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.78rem;color:#d8b4fe;cursor:pointer">
              <input type="checkbox" id="m-compress-toggle" ${getCompressSettings().enabled ? 'checked' : ''} style="accent-color:var(--purple)" />
              ⚡ WebP компресия
            </label>
            <label class="btn btn-primary btn-sm">
              ⬆ Качи снимки в галерията
              <input type="file" id="m-photos-upload" accept="image/*" multiple hidden />
            </label>
            <button type="button" class="btn btn-secondary btn-sm" id="m-photo-pick">+ Добави от медия</button>
          </div>
        </div>
        <div id="m-photos-list">
          ${modelDraft.photos.length === 0
            ? `<p style="color:var(--text-muted);font-size:0.86rem">Няма добавени снимки в галерията — ще се показва корицата. Качи снимки отгоре.</p>`
            : modelDraft.photos.map((ph, pIdx) => {
                const phTitle = ph.title?.[modelEditorLang] || '';
                return `
                  <div class="photo-row">
                    <img src="${esc(ph.src)}" alt="" />
                    <div>
                      <input type="text" class="input input-mono" style="margin-bottom:6px" data-ph-src="${pIdx}" value="${esc(ph.src)}" />
                      <input type="text" class="input" data-ph-title="${pIdx}" value="${esc(phTitle)}" placeholder="Надпис на снимката (${esc(modelEditorLang.toUpperCase())})…" />
                    </div>
                    <div style="display:flex;flex-direction:column;gap:5px">
                      <button type="button" class="btn btn-secondary btn-xs" data-ph-cover="${pIdx}" title="Задай като корица">★ Корица</button>
                      <div style="display:flex;gap:4px">
                        <button type="button" class="btn btn-secondary btn-xs" data-ph-up="${pIdx}" ${pIdx === 0 ? 'disabled' : ''}>↑</button>
                        <button type="button" class="btn btn-secondary btn-xs" data-ph-down="${pIdx}" ${pIdx === modelDraft.photos.length - 1 ? 'disabled' : ''}>↓</button>
                        <button type="button" class="btn btn-danger btn-xs" data-ph-del="${pIdx}">✕</button>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')
          }
        </div>
      </div>
    `;

    $('m-codeId').addEventListener('input', (e) => { modelDraft.codeId = e.target.value; });
    $('m-id').addEventListener('input', (e) => { modelDraft.id = e.target.value; });
    $('m-category').addEventListener('change', (e) => { modelDraft.category = e.target.value; });
    $('m-scale').addEventListener('input', (e) => { modelDraft.scale = e.target.value; });
    $('m-tech').addEventListener('input', (e) => { modelDraft.tech = e.target.value; });
    $('m-hours').addEventListener('input', (e) => { modelDraft.timeHours = Number(e.target.value) || 0; });

    function updateVideoHint(raw) {
      const el = $('m-video-hint');
      if (!el) return;
      const v = String(raw || '').trim();
      if (!v) {
        el.style.color = 'var(--text-muted)';
        el.textContent = 'Ако поставиш YouTube линк, в страницата на модела автоматично ще се вгради видео плеър.';
        return;
      }
      if (/^https?:\/\/((www|m)\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)/i.test(v)) {
        el.style.color = 'var(--emerald)';
        el.textContent = '✓ Разпознато YouTube видео — ще се покаже вграден 16:9 плеър + значка „▶ Видео“ на картата.';
      } else if (/^https?:\/\//i.test(v)) {
        el.style.color = 'var(--cyan)';
        el.textContent = '✓ Външен видео линк — ще се покаже бутон „▶ Гледай видеото“ + значка „▶ Видео“ на картата.';
      } else {
        el.style.color = '#f87171';
        el.textContent = '⚠️ Линкът трябва да започва с https://';
      }
    }
    updateVideoHint(modelDraft.videoUrl);
    $('m-videoUrl').addEventListener('input', (e) => {
      modelDraft.videoUrl = e.target.value.trim();
      updateVideoHint(modelDraft.videoUrl);
    });

    $('m-name').addEventListener('input', (e) => {
      modelDraft.i18n[modelEditorLang].name = e.target.value;
      if (editingModelIndex === -1 && !modelDraft._idManual) {
        modelDraft.id = slugify(e.target.value);
        $('m-id').value = modelDraft.id;
      }
    });
    $('m-id').addEventListener('keydown', () => { modelDraft._idManual = true; });
    $('m-franchise').addEventListener('input', (e) => { modelDraft.i18n[modelEditorLang].franchise = e.target.value; });
    $('m-finish').addEventListener('input', (e) => { modelDraft.i18n[modelEditorLang].finish = e.target.value; });
    $('m-desc').addEventListener('input', (e) => { modelDraft.i18n[modelEditorLang].desc = e.target.value; });

    body.querySelectorAll('[data-mlang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        modelEditorLang = btn.dataset.mlang;
        renderModelModalBody();
      });
    });

    $('m-cover').addEventListener('input', (e) => {
      modelDraft.cover = e.target.value;
      $('m-cover-preview').src = e.target.value;
    });
    $('m-cover-upload').addEventListener('change', async (e) => {
      if (!e.target.files?.length) return;
      const files = await uploadFiles(e.target.files);
      if (files[0]) {
        modelDraft.cover = files[0].path;
        if (modelDraft.photos.length === 0) {
          modelDraft.photos.push({ src: files[0].path, title: {} });
        }
        renderModelModalBody();
      }
    });
    $('m-cover-pick').addEventListener('click', () => {
      openMediaPicker((selectedPath) => {
        modelDraft.cover = selectedPath;
        if (modelDraft.photos.length === 0) {
          modelDraft.photos.push({ src: selectedPath, title: {} });
        }
        renderModelModalBody();
      });
    });

    // Gallery handlers
    $('m-compress-toggle')?.addEventListener('change', (e) => {
      const cur = getCompressSettings();
      cur.enabled = e.target.checked;
      saveCompressSettings(cur);
    });
    $('m-photos-upload').addEventListener('change', async (e) => {
      if (!e.target.files?.length) return;
      const files = await uploadFiles(e.target.files);
      files.forEach((f) => {
        modelDraft.photos.push({ src: f.path, title: {} });
      });
      if (!modelDraft.cover && files[0]) modelDraft.cover = files[0].path;
      renderModelModalBody();
    });
    $('m-photo-pick').addEventListener('click', () => {
      openMediaPicker((selectedPath) => {
        modelDraft.photos.push({ src: selectedPath, title: {} });
        renderModelModalBody();
      });
    });

    body.querySelectorAll('[data-ph-src]').forEach((inp) => {
      inp.addEventListener('input', () => {
        modelDraft.photos[Number(inp.dataset.phSrc)].src = inp.value;
      });
    });
    body.querySelectorAll('[data-ph-title]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.phTitle);
        if (!modelDraft.photos[idx].title) modelDraft.photos[idx].title = {};
        modelDraft.photos[idx].title[modelEditorLang] = inp.value;
      });
    });
    body.querySelectorAll('[data-ph-cover]').forEach((btn) => {
      btn.addEventListener('click', () => {
        modelDraft.cover = modelDraft.photos[Number(btn.dataset.phCover)].src;
        renderModelModalBody();
        showToast('Корицата е обновена.');
      });
    });
    body.querySelectorAll('[data-ph-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.phUp);
        if (i > 0) {
          [modelDraft.photos[i - 1], modelDraft.photos[i]] = [modelDraft.photos[i], modelDraft.photos[i - 1]];
          renderModelModalBody();
        }
      });
    });
    body.querySelectorAll('[data-ph-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.phDown);
        if (i < modelDraft.photos.length - 1) {
          [modelDraft.photos[i + 1], modelDraft.photos[i]] = [modelDraft.photos[i], modelDraft.photos[i + 1]];
          renderModelModalBody();
        }
      });
    });
    body.querySelectorAll('[data-ph-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        modelDraft.photos.splice(Number(btn.dataset.phDel), 1);
        renderModelModalBody();
      });
    });
  }

  function commitModelEditor() {
    if (!modelDraft) return;
    const defLang = getDefaultLang();
    const defName = (modelDraft.i18n[defLang]?.name || '').trim();
    if (!defName) {
      showToast(`Моля, въведи име на модела (${defLang.toUpperCase()}).`, true);
      return;
    }
    delete modelDraft._idManual;
    if (!modelDraft.id || !modelDraft.id.trim()) {
      modelDraft.id = slugify(defName);
    }
    if (!modelDraft.codeId || !modelDraft.codeId.trim()) {
      modelDraft.codeId = getNextCodeId();
    }
    if (modelDraft.photos.length === 0 && modelDraft.cover) {
      modelDraft.photos.push({ src: modelDraft.cover, title: {} });
    }

    if (editingModelIndex === -1) {
      data.catalogData.unshift(modelDraft);
      showToast(`Добавен нов модел #${modelDraft.codeId} (натисни "Запази промените")`);
    } else {
      data.catalogData[editingModelIndex] = modelDraft;
      showToast(`Обновен модел #${modelDraft.codeId} (натисни "Запази промените")`);
    }
    $('model-modal').hidden = true;
    markDirty(true);
    renderModelsTab();
  }

  // =========================
  // 2. CATEGORIES TAB
  // =========================
  function renderCategoriesTab() {
    const main = $('admin-main');
    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>🏷️ Категории (${data.categories.length})</h1>
          <p>Категориите автоматично обновяват филтрите, страничната лента, броячите и футъра.</p>
        </div>
        <button class="btn btn-primary" id="btn-add-cat" type="button">+ Нова категория</button>
      </div>

      ${data.categories.map((cat, idx) => {
        const usedCount = data.catalogData.filter((m) => m.category === cat.id).length;
        return `
          <div class="list-item-card">
            <div class="list-item-head">
              <div class="list-item-head-title">
                <code>${esc(cat.id)}</code>
                <span style="color:var(--text-muted);font-size:0.82rem;font-weight:500">· ${usedCount} модела</span>
              </div>
              <div class="list-item-actions">
                <button class="btn btn-secondary btn-xs" data-cat-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                <button class="btn btn-secondary btn-xs" data-cat-down="${idx}" ${idx === data.categories.length - 1 ? 'disabled' : ''}>↓</button>
                <button class="btn btn-danger btn-xs" data-cat-del="${idx}">🗑️ Изтрий</button>
              </div>
            </div>
            <div class="grid-3">
              <div class="field">
                <label>Системен код (slug)</label>
                <input type="text" class="input input-mono" data-cat-id="${idx}" value="${esc(cat.id)}" />
              </div>
              ${data.languages.map((l) => `
                <div class="field">
                  <label>Име (${esc(l.label)} · ${esc(l.name)})</label>
                  <input type="text" class="input" data-cat-label="${idx}" data-lang="${esc(l.code)}" value="${esc(cat.label?.[l.code] || '')}" />
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }).join('')}
    `;

    $('btn-add-cat').addEventListener('click', () => {
      const label = {};
      data.languages.forEach((l) => { label[l.code] = 'Нова категория'; });
      data.categories.push({ id: `category-${data.categories.length + 1}`, label });
      markDirty(true);
      renderCategoriesTab();
    });

    main.querySelectorAll('[data-cat-id]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.dataset.catId);
        const oldId = data.categories[idx].id;
        const newId = slugify(inp.value);
        if (!newId || newId === oldId) return;
        data.categories[idx].id = newId;
        data.catalogData.forEach((m) => {
          if (m.category === oldId) m.category = newId;
        });
        inp.value = newId;
        markDirty(true);
        showToast(`Кодът е променен на "${newId}" (моделите са прехвърлени автоматично).`);
      });
    });

    main.querySelectorAll('[data-cat-label]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.catLabel);
        const lang = inp.dataset.lang;
        if (!data.categories[idx].label) data.categories[idx].label = {};
        data.categories[idx].label[lang] = inp.value;
        markDirty(true);
      });
    });

    main.querySelectorAll('[data-cat-up]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.categories, Number(b.dataset.catUp), -1)) renderCategoriesTab(); })
    );
    main.querySelectorAll('[data-cat-down]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.categories, Number(b.dataset.catDown), 1)) renderCategoriesTab(); })
    );
    main.querySelectorAll('[data-cat-del]').forEach((b) =>
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.catDel);
        const cat = data.categories[idx];
        const used = data.catalogData.filter((m) => m.category === cat.id).length;
        const msg = used > 0
          ? `Категория "${cat.id}" има ${used} модела. Сигурен ли си, че искаш да я изтриеш?`
          : `Изтриване на категория "${cat.id}"?`;
        if (!confirm(msg)) return;
        data.categories.splice(idx, 1);
        markDirty(true);
        renderCategoriesTab();
      })
    );
  }

  // =========================
  // 3. LANGUAGES & TRANSLATIONS TAB
  // =========================
  function getKeyGroup(key) {
    for (const g of TRANS_GROUPS) {
      if (g.prefixes && g.prefixes.some((p) => key.startsWith(p))) return g.id;
    }
    return 'other';
  }

  function renderTranslationsTab() {
    const main = $('admin-main');
    const defLang = getDefaultLang();
    const allKeys = Array.from(
      new Set(Object.values(data.translations).flatMap((obj) => Object.keys(obj || {})))
    );

    const filteredKeys = allKeys.filter((key) => {
      if (transGroupFilter !== 'all' && getKeyGroup(key) !== transGroupFilter) return false;
      const q = transSearch.trim().toLowerCase();
      if (!q) return true;
      if (key.toLowerCase().includes(q)) return true;
      return data.languages.some((l) =>
        String(data.translations[l.code]?.[key] || '').toLowerCase().includes(q)
      );
    });

    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>🌍 Езици &amp; Преводи</h1>
          <p>Управлявай активните езици и редактирай абсолютно всеки текст по сайта.</p>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title"><span>Активни езици на сайта (${data.languages.length})</span></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
          ${data.languages.map((l, idx) => `
            <div style="display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:10px;background:var(--surface-2);border:1px solid ${l.isDefault ? 'var(--cyan)' : 'var(--border)'}">
              <code>${esc(l.code)}</code>
              <strong>${esc(l.label)}</strong>
              <span style="color:var(--text-2);font-size:0.84rem">${esc(l.name)}</span>
              ${l.isDefault
                ? `<span class="env-badge">ПО ПОДРАЗБИРАНЕ</span>`
                : `<button class="btn btn-secondary btn-xs" data-lang-def="${idx}" type="button">Задай основен</button>
                   <button class="btn btn-danger btn-xs" data-lang-del="${idx}" type="button">✕</button>`
              }
            </div>
          `).join('')}
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;border-top:1px solid var(--border);padding-top:14px">
          <div class="field" style="margin:0;width:110px">
            <label>Код (напр. de)</label>
            <input type="text" id="new-lang-code" class="input input-mono" placeholder="de" maxlength="5" />
          </div>
          <div class="field" style="margin:0;width:110px">
            <label>Етикет</label>
            <input type="text" id="new-lang-label" class="input input-mono" placeholder="DE" maxlength="5" />
          </div>
          <div class="field" style="margin:0;width:200px">
            <label>Име на езика</label>
            <input type="text" id="new-lang-name" class="input" placeholder="Deutsch" />
          </div>
          <button class="btn btn-primary" id="btn-add-lang" type="button">+ Добави нов език</button>
        </div>
      </div>

      <div class="toolbar">
        <input type="text" id="trans-search" class="input" style="max-width:340px" placeholder="Търси текст или ключ (напр. София, Поръчка)…" value="${esc(transSearch)}" />
        <div class="pill-row">
          ${TRANS_GROUPS.map((g) => `
            <button type="button" class="pill ${transGroupFilter === g.id ? 'active' : ''}" data-tgroup="${g.id}">${esc(g.label)}</button>
          `).join('')}
        </div>
      </div>

      <div class="trans-table-wrap">
        <table class="trans-table">
          <thead>
            <tr>
              <th>Ключ</th>
              ${data.languages.map((l) => `<th>${esc(l.label)} — ${esc(l.name)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${filteredKeys.map((key) => {
              const sampleVal = String(data.translations[defLang]?.[key] || '');
              const isLong = sampleVal.length > 75;
              return `
                <tr>
                  <td class="trans-key-cell"><div class="trans-key-name">${esc(key)}</div></td>
                  ${data.languages.map((l) => {
                    const val = data.translations[l.code]?.[key] ?? '';
                    return `
                      <td>
                        ${isLong
                          ? `<textarea class="textarea" style="min-height:66px" data-tkey="${esc(key)}" data-tlang="${esc(l.code)}">${esc(val)}</textarea>`
                          : `<input type="text" class="input" data-tkey="${esc(key)}" data-tlang="${esc(l.code)}" value="${esc(val)}" />`
                        }
                      </td>
                    `;
                  }).join('')}
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    $('btn-add-lang').addEventListener('click', () => {
      const code = ($('new-lang-code').value || '').trim().toLowerCase().replace(/[^a-z-]/g, '');
      const label = ($('new-lang-label').value || code).trim().toUpperCase();
      const name = ($('new-lang-name').value || label).trim();
      if (!code) { showToast('Въведи код на езика (напр. de, fr, ro).', true); return; }
      if (data.languages.some((l) => l.code === code)) { showToast('Този език вече съществува.', true); return; }

      data.languages.push({ code, label, name, isDefault: false });
      const baseLang = data.translations.en ? 'en' : defLang;
      data.translations[code] = clone(data.translations[baseLang] || {});
      if (!data.siteConfig.seo) data.siteConfig.seo = {};
      data.siteConfig.seo[code] = clone(data.siteConfig.seo[baseLang] || { title: '', description: '' });
      markDirty(true);
      renderTranslationsTab();
      showToast(`Добавен нов език: ${name} (${label})`);
    });

    main.querySelectorAll('[data-lang-def]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.langDef);
        data.languages.forEach((l, i) => { l.isDefault = i === idx; });
        markDirty(true);
        renderTranslationsTab();
      });
    });

    main.querySelectorAll('[data-lang-del]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.langDel);
        const lang = data.languages[idx];
        if (!confirm(`Премахване на език ${lang.name} (${lang.label})?`)) return;
        data.languages.splice(idx, 1);
        delete data.translations[lang.code];
        markDirty(true);
        renderTranslationsTab();
      });
    });

    $('trans-search').addEventListener('input', (e) => {
      transSearch = e.target.value;
      renderTranslationsTab();
      const el = $('trans-search');
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });

    main.querySelectorAll('[data-tgroup]').forEach((p) => {
      p.addEventListener('click', () => {
        transGroupFilter = p.dataset.tgroup;
        renderTranslationsTab();
      });
    });

    main.querySelectorAll('[data-tkey]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.dataset.tkey;
        const lang = inp.dataset.tlang;
        if (!data.translations[lang]) data.translations[lang] = {};
        data.translations[lang][key] = inp.value;
        markDirty(true);
      });
    });
  }

  // =========================
  // 4. SERVICES TAB
  // =========================
  function renderServicesTab() {
    const main = $('admin-main');
    const icons = [
      { id: 'cube', label: '📦 3D Куб' },
      { id: 'brush', label: '🖌️ Четка / Боя' },
      { id: 'pen', label: '✏️ Скулптуриране' },
      { id: 'target', label: '🎯 Лазер' },
      { id: 'sparkles', label: '✨ Арт / Ефекти' },
      { id: 'layers', label: '📚 Слоеве' }
    ];
    const accents = ['cyan', 'amber', 'purple', 'emerald', 'gold'];

    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>⚡ Услуги (${data.servicesData.length})</h1>
          <p>Редактирай картите с услуги и текстовете им на всички езици.</p>
        </div>
        <button class="btn btn-primary" id="btn-add-srv" type="button">+ Нова услуга</button>
      </div>

      ${data.servicesData.map((srv, idx) => `
        <div class="list-item-card">
          <div class="list-item-head">
            <div class="list-item-head-title">#${idx + 1} · ${esc(getLangField(srv, 'title', getDefaultLang()) || 'Нова услуга')}</div>
            <div class="list-item-actions">
              <button class="btn btn-secondary btn-xs" data-srv-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button class="btn btn-secondary btn-xs" data-srv-down="${idx}" ${idx === data.servicesData.length - 1 ? 'disabled' : ''}>↓</button>
              <button class="btn btn-danger btn-xs" data-srv-del="${idx}">🗑️ Изтрий</button>
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label>Икона</label>
              <select class="select" data-srv-icon="${idx}">
                ${icons.map((ic) => `<option value="${ic.id}" ${srv.icon === ic.id ? 'selected' : ''}>${ic.label}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>Акцентен цвят</label>
              <select class="select" data-srv-accent="${idx}">
                ${accents.map((a) => `<option value="${a}" ${srv.accent === a ? 'selected' : ''}>${a}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="grid-2">
            ${data.languages.map((l) => `
              <div>
                <div class="field">
                  <label>Заглавие (${esc(l.label)})</label>
                  <input type="text" class="input" data-srv-field="title" data-idx="${idx}" data-lang="${esc(l.code)}" value="${esc(srv.i18n?.[l.code]?.title || '')}" />
                </div>
                <div class="field">
                  <label>Описание (${esc(l.label)})</label>
                  <textarea class="textarea" data-srv-field="desc" data-idx="${idx}" data-lang="${esc(l.code)}">${esc(srv.i18n?.[l.code]?.desc || '')}</textarea>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    `;

    $('btn-add-srv').addEventListener('click', () => {
      const i18n = {};
      data.languages.forEach((l) => { i18n[l.code] = { title: 'Нова услуга', desc: '' }; });
      data.servicesData.push({ id: `service-${Date.now()}`, icon: 'sparkles', accent: 'cyan', i18n });
      markDirty(true);
      renderServicesTab();
    });

    main.querySelectorAll('[data-srv-icon]').forEach((s) =>
      s.addEventListener('change', () => { data.servicesData[Number(s.dataset.srvIcon)].icon = s.value; markDirty(true); })
    );
    main.querySelectorAll('[data-srv-accent]').forEach((s) =>
      s.addEventListener('change', () => { data.servicesData[Number(s.dataset.srvAccent)].accent = s.value; markDirty(true); })
    );
    main.querySelectorAll('[data-srv-field]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.idx);
        const lang = inp.dataset.lang;
        const field = inp.dataset.srvField;
        if (!data.servicesData[idx].i18n) data.servicesData[idx].i18n = {};
        if (!data.servicesData[idx].i18n[lang]) data.servicesData[idx].i18n[lang] = {};
        data.servicesData[idx].i18n[lang][field] = inp.value;
        markDirty(true);
      });
    });
    main.querySelectorAll('[data-srv-up]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.servicesData, Number(b.dataset.srvUp), -1)) renderServicesTab(); })
    );
    main.querySelectorAll('[data-srv-down]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.servicesData, Number(b.dataset.srvDown), 1)) renderServicesTab(); })
    );
    main.querySelectorAll('[data-srv-del]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!confirm('Изтриване на тази услуга?')) return;
        data.servicesData.splice(Number(b.dataset.srvDel), 1);
        markDirty(true);
        renderServicesTab();
      })
    );
  }

  // =========================
  // 5. WORKSHOP TAB
  // =========================
  function renderWorkshopTab() {
    const main = $('admin-main');
    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>🛠️ Работилничка — Стъпки (${data.workshopSteps.length})</h1>
          <p>Редактирай стъпките от работния процес и снимките към всяка стъпка.</p>
        </div>
        <button class="btn btn-primary" id="btn-add-step" type="button">+ Нова стъпка</button>
      </div>

      ${data.workshopSteps.map((st, idx) => `
        <div class="list-item-card">
          <div class="list-item-head">
            <div class="list-item-head-title">Стъпка <code>${esc(st.step)}</code> · ${esc(getLangField(st, 'title', getDefaultLang()))}</div>
            <div class="list-item-actions">
              <button class="btn btn-secondary btn-xs" data-st-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button class="btn btn-secondary btn-xs" data-st-down="${idx}" ${idx === data.workshopSteps.length - 1 ? 'disabled' : ''}>↓</button>
              <button class="btn btn-danger btn-xs" data-st-del="${idx}">🗑️ Изтрий</button>
            </div>
          </div>

          <div class="grid-2" style="margin-bottom:12px">
            <div class="field">
              <label>Номер на стъпка</label>
              <input type="text" class="input input-mono" data-st-num="${idx}" value="${esc(st.step)}" />
            </div>
            <div class="field">
              <label>Снимка</label>
              <div class="image-field-row">
                <div class="image-preview-box" style="width:56px;height:56px">
                  <img src="${esc(st.img)}" alt="" />
                </div>
                <div class="image-field-controls">
                  <input type="text" class="input input-mono" data-st-img="${idx}" value="${esc(st.img)}" />
                  <div class="image-field-btns">
                    <label class="btn btn-primary btn-xs">⬆ Качи<input type="file" data-st-upload="${idx}" accept="image/*" hidden /></label>
                    <button type="button" class="btn btn-secondary btn-xs" data-st-pick="${idx}">🖼️ Избери</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="grid-2">
            ${data.languages.map((l) => `
              <div>
                <div class="field">
                  <label>Заглавие (${esc(l.label)})</label>
                  <input type="text" class="input" data-st-field="title" data-idx="${idx}" data-lang="${esc(l.code)}" value="${esc(st.i18n?.[l.code]?.title || '')}" />
                </div>
                <div class="field">
                  <label>Описание (${esc(l.label)})</label>
                  <textarea class="textarea" data-st-field="desc" data-idx="${idx}" data-lang="${esc(l.code)}">${esc(st.i18n?.[l.code]?.desc || '')}</textarea>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    `;

    $('btn-add-step').addEventListener('click', () => {
      const i18n = {};
      data.languages.forEach((l) => { i18n[l.code] = { title: 'Нова стъпка', desc: '' }; });
      data.workshopSteps.push({
        step: String(data.workshopSteps.length + 1).padStart(2, '0'),
        img: '/assets/workshop-airbrush.jpg',
        i18n
      });
      markDirty(true);
      renderWorkshopTab();
    });

    main.querySelectorAll('[data-st-num]').forEach((inp) =>
      inp.addEventListener('input', () => { data.workshopSteps[Number(inp.dataset.stNum)].step = inp.value; markDirty(true); })
    );
    main.querySelectorAll('[data-st-img]').forEach((inp) =>
      inp.addEventListener('input', () => { data.workshopSteps[Number(inp.dataset.stImg)].img = inp.value; markDirty(true); })
    );
    main.querySelectorAll('[data-st-upload]').forEach((inp) => {
      inp.addEventListener('change', async () => {
        if (!inp.files?.length) return;
        const files = await uploadFiles(inp.files);
        if (files[0]) {
          data.workshopSteps[Number(inp.dataset.stUpload)].img = files[0].path;
          markDirty(true);
          renderWorkshopTab();
        }
      });
    });
    main.querySelectorAll('[data-st-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.stPick);
        openMediaPicker((p) => {
          data.workshopSteps[idx].img = p;
          markDirty(true);
          renderWorkshopTab();
        });
      });
    });
    main.querySelectorAll('[data-st-field]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.idx);
        const lang = inp.dataset.lang;
        const field = inp.dataset.stField;
        if (!data.workshopSteps[idx].i18n) data.workshopSteps[idx].i18n = {};
        if (!data.workshopSteps[idx].i18n[lang]) data.workshopSteps[idx].i18n[lang] = {};
        data.workshopSteps[idx].i18n[lang][field] = inp.value;
        markDirty(true);
      });
    });
    main.querySelectorAll('[data-st-up]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.workshopSteps, Number(b.dataset.stUp), -1)) renderWorkshopTab(); })
    );
    main.querySelectorAll('[data-st-down]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.workshopSteps, Number(b.dataset.stDown), 1)) renderWorkshopTab(); })
    );
    main.querySelectorAll('[data-st-del]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!confirm('Изтриване на тази стъпка?')) return;
        data.workshopSteps.splice(Number(b.dataset.stDel), 1);
        markDirty(true);
        renderWorkshopTab();
      })
    );
  }

  // =========================
  // 6. HERO STATS TAB
  // =========================
  function renderStatsTab() {
    const main = $('admin-main');
    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>📊 Hero Статистики</h1>
          <p>Цифрите и етикетите в началото на страницата (напр. 66+, 8K / SLA, 100%, 5+).</p>
        </div>
        <button class="btn btn-primary" id="btn-add-stat" type="button">+ Нова статистика</button>
      </div>

      ${data.heroStats.map((st, idx) => `
        <div class="list-item-card">
          <div class="list-item-head">
            <div class="list-item-head-title"><code>${esc(st.value)}</code></div>
            <div class="list-item-actions">
              <button class="btn btn-secondary btn-xs" data-stat-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button class="btn btn-secondary btn-xs" data-stat-down="${idx}" ${idx === data.heroStats.length - 1 ? 'disabled' : ''}>↓</button>
              <button class="btn btn-danger btn-xs" data-stat-del="${idx}">🗑️</button>
            </div>
          </div>
          <div class="grid-3">
            <div class="field">
              <label>Стойност / Число</label>
              <input type="text" class="input input-mono" data-stat-val="${idx}" value="${esc(st.value)}" />
            </div>
            ${data.languages.map((l) => `
              <div class="field">
                <label>Етикет (${esc(l.label)})</label>
                <input type="text" class="input" data-stat-label="${idx}" data-lang="${esc(l.code)}" value="${esc(st.label?.[l.code] || '')}" />
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    `;

    $('btn-add-stat').addEventListener('click', () => {
      const label = {};
      data.languages.forEach((l) => { label[l.code] = 'Нов показател'; });
      data.heroStats.push({ value: '100+', label });
      markDirty(true);
      renderStatsTab();
    });
    main.querySelectorAll('[data-stat-val]').forEach((inp) =>
      inp.addEventListener('input', () => { data.heroStats[Number(inp.dataset.statVal)].value = inp.value; markDirty(true); })
    );
    main.querySelectorAll('[data-stat-label]').forEach((inp) =>
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.statLabel);
        if (!data.heroStats[idx].label) data.heroStats[idx].label = {};
        data.heroStats[idx].label[inp.dataset.lang] = inp.value;
        markDirty(true);
      })
    );
    main.querySelectorAll('[data-stat-up]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.heroStats, Number(b.dataset.statUp), -1)) renderStatsTab(); })
    );
    main.querySelectorAll('[data-stat-down]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.heroStats, Number(b.dataset.statDown), 1)) renderStatsTab(); })
    );
    main.querySelectorAll('[data-stat-del]').forEach((b) =>
      b.addEventListener('click', () => {
        data.heroStats.splice(Number(b.dataset.statDel), 1);
        markDirty(true);
        renderStatsTab();
      })
    );
  }

  // =========================
  // 7. TEAM & CONTACTS TAB
  // =========================
  function renderTeamTab() {
    const main = $('admin-main');
    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>👥 Екип, Телефони &amp; Социални мрежи</h1>
          <p>Промените тук обновяват секция „За Нас“, страничната лента, „Контакти“ и футъра.</p>
        </div>
        <button class="btn btn-primary" id="btn-add-member" type="button">+ Нов член на екипа</button>
      </div>

      ${data.teamData.map((m, idx) => `
        <div class="list-item-card">
          <div class="list-item-head">
            <div class="list-item-head-title">${esc(getLangField(m, 'name', getDefaultLang()) || 'Нов член')}</div>
            <div class="list-item-actions">
              <button class="btn btn-secondary btn-xs" data-tm-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button class="btn btn-secondary btn-xs" data-tm-down="${idx}" ${idx === data.teamData.length - 1 ? 'disabled' : ''}>↓</button>
              <button class="btn btn-danger btn-xs" data-tm-del="${idx}">🗑️</button>
            </div>
          </div>
          <div class="grid-3">
            <div class="field">
              <label>Телефон (видим)</label>
              <input type="text" class="input input-mono" data-tm-phone="${idx}" value="${esc(m.phone)}" />
            </div>
            <div class="field">
              <label>tel: линк</label>
              <input type="text" class="input input-mono" data-tm-href="${idx}" value="${esc(m.phoneHref)}" />
            </div>
            <div class="field">
              <label>Цвят на акцента</label>
              <select class="select" data-tm-accent="${idx}">
                <option value="cyan" ${m.accent === 'cyan' ? 'selected' : ''}>Cyan (син)</option>
                <option value="amber" ${m.accent === 'amber' ? 'selected' : ''}>Amber (оранжев)</option>
              </select>
            </div>
          </div>
          <div class="grid-2">
            ${data.languages.map((l) => `
              <div style="padding:12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border)">
                <div class="field">
                  <label>Име (${esc(l.label)})</label>
                  <input type="text" class="input" data-tm-f="name" data-idx="${idx}" data-lang="${esc(l.code)}" value="${esc(m.i18n?.[l.code]?.name || '')}" />
                </div>
                <div class="field">
                  <label>Кратко име за футъра (${esc(l.label)})</label>
                  <input type="text" class="input" data-tm-f="shortName" data-idx="${idx}" data-lang="${esc(l.code)}" value="${esc(m.i18n?.[l.code]?.shortName || '')}" />
                </div>
                <div class="field">
                  <label>Роля (${esc(l.label)})</label>
                  <input type="text" class="input" data-tm-f="role" data-idx="${idx}" data-lang="${esc(l.code)}" value="${esc(m.i18n?.[l.code]?.role || '')}" />
                </div>
                <div class="field" style="margin:0">
                  <label>Описание (${esc(l.label)})</label>
                  <textarea class="textarea" data-tm-f="desc" data-idx="${idx}" data-lang="${esc(l.code)}">${esc(m.i18n?.[l.code]?.desc || '')}</textarea>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}

      <div class="panel">
        <div class="panel-title">Имейл за контакти</div>
        <div class="field" style="max-width:420px;margin:0">
          <label>Имейл адрес (показва се в Контакти и Футър)</label>
          <input type="email" id="cfg-email" class="input input-mono" value="${esc(data.siteConfig.email || '')}" />
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>Социални мрежи</span>
          <button class="btn btn-secondary btn-sm" id="btn-add-social" type="button">+ Добави линк</button>
        </div>
        ${(data.siteConfig.socials || []).map((soc, idx) => `
          <div class="grid-4" style="align-items:end;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--border)">
            <div class="field" style="margin:0">
              <label>Мрежа</label>
              <input type="text" class="input" data-soc-f="name" data-idx="${idx}" value="${esc(soc.name)}" />
            </div>
            <div class="field" style="margin:0">
              <label>Handle / Потребител</label>
              <input type="text" class="input input-mono" data-soc-f="handle" data-idx="${idx}" value="${esc(soc.handle)}" />
            </div>
            <div class="field" style="margin:0">
              <label>URL адрес</label>
              <input type="url" class="input input-mono" data-soc-f="url" data-idx="${idx}" value="${esc(soc.url)}" />
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <input type="text" class="input" style="width:52px;text-align:center" title="Икона/символ" data-soc-f="icon" data-idx="${idx}" value="${esc(soc.icon || '↗')}" />
              <label style="font-size:0.8rem;display:flex;align-items:center;gap:4px;cursor:pointer">
                <input type="checkbox" data-soc-en="${idx}" ${soc.enabled !== false ? 'checked' : ''} /> Активен
              </label>
              <button class="btn btn-danger btn-xs" data-soc-del="${idx}" type="button">✕</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    $('btn-add-member').addEventListener('click', () => {
      const i18n = {};
      data.languages.forEach((l) => { i18n[l.code] = { name: 'Нов член', shortName: 'Име', role: '', desc: '' }; });
      data.teamData.push({ phone: '+359 ', phoneHref: 'tel:+359', accent: 'cyan', i18n });
      markDirty(true);
      renderTeamTab();
    });

    main.querySelectorAll('[data-tm-phone]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.dataset.tmPhone);
        data.teamData[i].phone = inp.value;
        data.teamData[i].phoneHref = `tel:${inp.value.replace(/[^+\d]/g, '')}`;
        const hrefEl = main.querySelector(`[data-tm-href="${i}"]`);
        if (hrefEl) hrefEl.value = data.teamData[i].phoneHref;
        markDirty(true);
      });
    });
    main.querySelectorAll('[data-tm-href]').forEach((inp) =>
      inp.addEventListener('input', () => { data.teamData[Number(inp.dataset.tmHref)].phoneHref = inp.value; markDirty(true); })
    );
    main.querySelectorAll('[data-tm-accent]').forEach((sel) =>
      sel.addEventListener('change', () => { data.teamData[Number(sel.dataset.tmAccent)].accent = sel.value; markDirty(true); })
    );
    main.querySelectorAll('[data-tm-f]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.dataset.idx);
        const l = inp.dataset.lang;
        if (!data.teamData[i].i18n) data.teamData[i].i18n = {};
        if (!data.teamData[i].i18n[l]) data.teamData[i].i18n[l] = {};
        data.teamData[i].i18n[l][inp.dataset.tmF] = inp.value;
        markDirty(true);
      });
    });
    main.querySelectorAll('[data-tm-up]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.teamData, Number(b.dataset.tmUp), -1)) renderTeamTab(); })
    );
    main.querySelectorAll('[data-tm-down]').forEach((b) =>
      b.addEventListener('click', () => { if (moveItem(data.teamData, Number(b.dataset.tmDown), 1)) renderTeamTab(); })
    );
    main.querySelectorAll('[data-tm-del]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!confirm('Премахване на този член на екипа?')) return;
        data.teamData.splice(Number(b.dataset.tmDel), 1);
        markDirty(true);
        renderTeamTab();
      })
    );

    $('cfg-email').addEventListener('input', (e) => {
      data.siteConfig.email = e.target.value;
      markDirty(true);
    });

    $('btn-add-social').addEventListener('click', () => {
      if (!Array.isArray(data.siteConfig.socials)) data.siteConfig.socials = [];
      data.siteConfig.socials.push({ id: `soc-${Date.now()}`, name: 'Social', handle: '@handle', icon: '↗', url: 'https://', enabled: true });
      markDirty(true);
      renderTeamTab();
    });
    main.querySelectorAll('[data-soc-f]').forEach((inp) => {
      inp.addEventListener('input', () => {
        data.siteConfig.socials[Number(inp.dataset.idx)][inp.dataset.socF] = inp.value;
        markDirty(true);
      });
    });
    main.querySelectorAll('[data-soc-en]').forEach((chk) => {
      chk.addEventListener('change', () => {
        data.siteConfig.socials[Number(chk.dataset.socEn)].enabled = chk.checked;
        markDirty(true);
      });
    });
    main.querySelectorAll('[data-soc-del]').forEach((b) => {
      b.addEventListener('click', () => {
        data.siteConfig.socials.splice(Number(b.dataset.socDel), 1);
        markDirty(true);
        renderTeamTab();
      });
    });
  }

  // =========================
  // 8. SETTINGS & SEO TAB
  // =========================
  function renderSettingsTab() {
    const main = $('admin-main');
    const cfg = data.siteConfig;
    if (!cfg.seo) cfg.seo = {};

    const imgFields = [
      { key: 'logo', label: 'Лого на сайта (автоматично се сменя и за Favicon в браузъра)' },
      { key: 'heroBg', label: 'Фоново изображение (Hero Wallpaper)' },
      { key: 'sidebarWorkshopImg', label: 'Снимка „Как творим“ в страничната лента' }
    ];

    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>⚙️ Настройки на сайта, SEO &amp; Backup</h1>
          <p>Бранд, лого + автоматичен Favicon, фонови изображения, SEO заглавия/описания и архив.</p>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">Бранд &amp; Автор</div>
        <div class="grid-3">
          <div class="field">
            <label>Име на студиото</label>
            <input type="text" id="set-name" class="input" value="${esc(cfg.name || '')}" />
          </div>
          <div class="field">
            <label>Бранд — 1-ва част (цветна)</label>
            <input type="text" id="set-b1" class="input" value="${esc(cfg.brandFirst || '')}" />
          </div>
          <div class="field">
            <label>Бранд — 2-ра част</label>
            <input type="text" id="set-b2" class="input" value="${esc(cfg.brandRest || '')}" />
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Изработено от (текст)</label>
            <input type="text" id="set-dev" class="input" value="${esc(cfg.authorDev || '')}" />
          </div>
          <div class="field">
            <label>Изработено от (URL)</label>
            <input type="url" id="set-dev-url" class="input input-mono" value="${esc(cfg.authorDevUrl || '')}" />
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">Глобални изображения &amp; Favicon</div>
        ${imgFields.map((f) => `
          <div class="field">
            <label>${esc(f.label)}</label>
            <div class="image-field-row">
              <div class="image-preview-box" style="width:60px;height:60px">
                <img src="${esc(cfg[f.key] || '')}" alt="" style="${f.key === 'logo' ? 'object-fit:contain;padding:4px' : ''}" />
              </div>
              <div class="image-field-controls">
                <input type="text" class="input input-mono" data-cfg-img="${f.key}" value="${esc(cfg[f.key] || '')}" />
                <div class="image-field-btns">
                  <label class="btn btn-primary btn-xs">⬆ Качи<input type="file" data-cfg-upload="${f.key}" accept="image/*" hidden /></label>
                  <button type="button" class="btn btn-secondary btn-xs" data-cfg-pick="${f.key}">🖼️ Избери от медия</button>
                </div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="panel">
        <div class="panel-title">SEO мета данни по езици</div>
        ${data.languages.map((l) => `
          <div style="padding:12px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);margin-bottom:10px">
            <div class="field">
              <label>SEO Заглавие &lt;title&gt; (${esc(l.label)} · ${esc(l.name)})</label>
              <input type="text" class="input" data-seo-f="title" data-lang="${esc(l.code)}" value="${esc(cfg.seo?.[l.code]?.title || '')}" />
            </div>
            <div class="field" style="margin:0">
              <label>SEO Описание &lt;meta description&gt; (${esc(l.label)})</label>
              <textarea class="textarea" data-seo-f="description" data-lang="${esc(l.code)}">${esc(cfg.seo?.[l.code]?.description || '')}</textarea>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="panel">
        <div class="panel-title">💾 Архив &amp; Възстановяване (JSON)</div>
        <p style="color:var(--text-2);font-size:0.88rem;margin-bottom:14px">
          При всяко запазване автоматично се пази резервно копие (последните 15 версии). Можеш и ръчно да изтеглиш или импортираш пълен JSON файл.
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn btn-secondary" id="btn-export-json" type="button">⬇ Изтегли Backup (JSON)</button>
          <label class="btn btn-secondary">
            ⬆ Импортирай от JSON
            <input type="file" id="import-json-input" accept="application/json,.json" hidden />
          </label>
        </div>
      </div>
    `;

    $('set-name').addEventListener('input', (e) => { cfg.name = e.target.value; markDirty(true); });
    $('set-b1').addEventListener('input', (e) => { cfg.brandFirst = e.target.value; markDirty(true); });
    $('set-b2').addEventListener('input', (e) => { cfg.brandRest = e.target.value; markDirty(true); });
    $('set-dev').addEventListener('input', (e) => { cfg.authorDev = e.target.value; markDirty(true); });
    $('set-dev-url').addEventListener('input', (e) => { cfg.authorDevUrl = e.target.value; markDirty(true); });

    main.querySelectorAll('[data-cfg-img]').forEach((inp) =>
      inp.addEventListener('input', () => {
        cfg[inp.dataset.cfgImg] = inp.value;
        if (inp.dataset.cfgImg === 'logo') syncAdminBrandLogo(inp.value);
        markDirty(true);
      })
    );
    main.querySelectorAll('[data-cfg-upload]').forEach((inp) => {
      inp.addEventListener('change', async () => {
        if (!inp.files?.length) return;
        const files = await uploadFiles(inp.files);
        if (files[0]) {
          cfg[inp.dataset.cfgUpload] = files[0].path;
          if (inp.dataset.cfgUpload === 'logo') syncAdminBrandLogo(files[0].path);
          markDirty(true);
          renderSettingsTab();
        }
      });
    });
    main.querySelectorAll('[data-cfg-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.cfgPick;
        openMediaPicker((p) => {
          cfg[key] = p;
          if (key === 'logo') syncAdminBrandLogo(p);
          markDirty(true);
          renderSettingsTab();
        });
      });
    });
    main.querySelectorAll('[data-seo-f]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const l = inp.dataset.lang;
        if (!cfg.seo[l]) cfg.seo[l] = { title: '', description: '' };
        cfg.seo[l][inp.dataset.seoF] = inp.value;
        markDirty(true);
      });
    });

    $('btn-export-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `printnpaint-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    $('import-json-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!Array.isArray(parsed.catalogData)) throw new Error('Невалиден backup файл.');
        data = parsed;
        if (data.siteConfig?.logo) syncAdminBrandLogo(data.siteConfig.logo);
        markDirty(true);
        renderActiveTab();
        showToast('✓ Данните са импортирани. Натисни „Запази промените“.');
      } catch (err) {
        showToast(`Грешка при импорт: ${err.message}`, true);
      }
    });
  }

  // =========================
  // 9. MEDIA LIBRARY TAB
  // =========================
  function getUsedMediaSet() {
    const used = new Set();
    const cfg = data.siteConfig || {};
    [cfg.logo, cfg.heroBg, cfg.ogImage, cfg.sidebarWorkshopImg].forEach((p) => p && used.add(p));
    (data.workshopSteps || []).forEach((s) => s.img && used.add(s.img));
    (data.catalogData || []).forEach((m) => {
      if (m.cover) used.add(m.cover);
      (m.photos || []).forEach((ph) => ph.src && used.add(ph.src));
    });
    return used;
  }

  function renderMediaTab() {
    const main = $('admin-main');
    const usedSet = getUsedMediaSet();
    const cfg = getCompressSettings();

    main.innerHTML = `
      <div class="section-header">
        <div>
          <h1>🖼️ Медия Библиотека (${mediaFiles.length})</h1>
          <p>Качвай снимки директно в <code>assets/</code>. Поддържа JPG, PNG, WEBP, SVG, GIF, AVIF.</p>
        </div>
      </div>

      <div class="compress-bar">
        <label class="chk">
          <input type="checkbox" id="media-compress-enabled" ${cfg.enabled ? 'checked' : ''} />
          <span>⚡ Автоматична WebP компресия преди качване (4MB → ~200KB)</span>
        </label>
        <div class="compress-opts">
          <label style="color:var(--text-2);font-size:0.8rem">Макс размер:</label>
          <select id="media-compress-edge" class="select" ${cfg.enabled ? '' : 'disabled'}>
            <option value="1200" ${cfg.maxEdge === 1200 ? 'selected' : ''}>1200px (Супер леко)</option>
            <option value="1600" ${cfg.maxEdge === 1600 ? 'selected' : ''}>1600px (Препоръчително)</option>
            <option value="2048" ${cfg.maxEdge === 2048 ? 'selected' : ''}>2048px (Ултра HD)</option>
          </select>
          <label style="color:var(--text-2);font-size:0.8rem">Качество:</label>
          <select id="media-compress-quality" class="select" ${cfg.enabled ? '' : 'disabled'}>
            <option value="0.75" ${cfg.quality === 0.75 ? 'selected' : ''}>75% (Малък файл)</option>
            <option value="0.84" ${cfg.quality === 0.84 ? 'selected' : ''}>84% (Баланс)</option>
            <option value="0.92" ${cfg.quality === 0.92 ? 'selected' : ''}>92% (Високо)</option>
          </select>
        </div>
      </div>

      <div class="dropzone" id="media-dropzone">
        <input type="file" id="media-file-input" accept="image/*" multiple hidden />
        <div style="font-size:1.8rem;margin-bottom:6px">📤</div>
        <div style="font-weight:700;margin-bottom:4px">Пусни снимки тук или кликни за качване</div>
        <div style="color:var(--text-2);font-size:0.84rem">Можеш да избереш много снимки наведнъж — записват се директно в <code>assets/</code></div>
      </div>

      <div class="media-grid">
        ${mediaFiles.map((f) => {
          const isUsed = usedSet.has(f.path);
          return `
            <div class="media-item">
              <div class="media-thumb">
                <img src="${esc(f.path)}" alt="${esc(f.name)}" loading="lazy" />
              </div>
              <div class="media-info">
                <div class="media-name" title="${esc(f.path)}">${esc(f.name)}</div>
                <div class="media-meta">
                  <span>${formatBytes(f.size)}</span>
                  <span style="color:${isUsed ? 'var(--emerald)' : 'var(--text-muted)'}">${isUsed ? '● Ползва се' : 'Неизползвана'}</span>
                </div>
              </div>
              <div class="media-actions">
                <button class="btn btn-secondary btn-xs" style="flex:1" data-copy-path="${esc(f.path)}" type="button">📋 Копирай път</button>
                ${f.folder === 'assets'
                  ? `<button class="btn btn-danger btn-xs" data-del-media="${esc(f.name)}" data-used="${isUsed ? '1' : '0'}" type="button" title="Изтрий">🗑️</button>`
                  : ''
                }
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    $('media-compress-enabled').addEventListener('change', (e) => {
      const cur = getCompressSettings();
      cur.enabled = e.target.checked;
      saveCompressSettings(cur);
      $('media-compress-edge').disabled = !cur.enabled;
      $('media-compress-quality').disabled = !cur.enabled;
    });
    $('media-compress-edge').addEventListener('change', (e) => {
      const cur = getCompressSettings();
      cur.maxEdge = Number(e.target.value) || 1600;
      saveCompressSettings(cur);
    });
    $('media-compress-quality').addEventListener('change', (e) => {
      const cur = getCompressSettings();
      cur.quality = Number(e.target.value) || 0.84;
      saveCompressSettings(cur);
    });

    const dz = $('media-dropzone');
    const fi = $('media-file-input');
    dz.addEventListener('click', () => fi.click());
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', async (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      if (e.dataTransfer.files?.length) {
        await uploadFiles(e.dataTransfer.files);
        renderMediaTab();
      }
    });
    fi.addEventListener('change', async () => {
      if (fi.files?.length) {
        await uploadFiles(fi.files);
        renderMediaTab();
      }
    });

    main.querySelectorAll('[data-copy-path]').forEach((b) => {
      b.addEventListener('click', () => {
        navigator.clipboard?.writeText(b.dataset.copyPath);
        showToast(`Копирано: ${b.dataset.copyPath}`);
      });
    });
    main.querySelectorAll('[data-del-media]').forEach((b) => {
      b.addEventListener('click', async () => {
        const name = b.dataset.delMedia;
        const used = b.dataset.used === '1';
        const msg = used
          ? `⚠️ Внимание: "${name}" се използва в сайта! Сигурен ли си, че искаш да го изтриеш от диска?`
          : `Изтриване на файл "${name}" от assets/?`;
        if (!confirm(msg)) return;
        const res = await apiRequest('delete_media', { method: 'POST', body: { name } });
        if (res.ok) {
          mediaFiles = mediaFiles.filter((f) => !(f.folder === 'assets' && f.name === name));
          updateBadges();
          renderMediaTab();
          showToast(`Изтрит файл: ${name}`);
        } else {
          showToast(res.error || 'Грешка при изтриване.', true);
        }
      });
    });
  }

  // =========================
  // MEDIA PICKER MODAL
  // =========================
  function openMediaPicker(onSelect) {
    mediaPickerCallback = onSelect;
    $('picker-search').value = '';
    renderMediaPickerGrid('');
    $('media-picker-modal').hidden = false;
  }

  function renderMediaPickerGrid(filterText) {
    const q = (filterText || '').trim().toLowerCase();
    const list = mediaFiles.filter((f) => !q || f.name.toLowerCase().includes(q));
    const grid = $('picker-media-grid');
    grid.innerHTML = list.map((f) => `
      <div class="media-item selectable" data-pick-path="${esc(f.path)}">
        <div class="media-thumb">
          <img src="${esc(f.path)}" alt="${esc(f.name)}" loading="lazy" />
        </div>
        <div class="media-info">
          <div class="media-name" title="${esc(f.path)}">${esc(f.name)}</div>
          <div class="media-meta"><span>${formatBytes(f.size)}</span></div>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('[data-pick-path]').forEach((card) => {
      card.addEventListener('click', () => {
        $('media-picker-modal').hidden = true;
        if (mediaPickerCallback) {
          mediaPickerCallback(card.dataset.pickPath);
          mediaPickerCallback = null;
        }
      });
    });
  }

  // =========================
  // GLOBAL EVENT BINDING
  // =========================
  document.addEventListener('DOMContentLoaded', () => {
    // Login form
    $('login-form').addEventListener('submit', handleLogin);
    $('toggle-pass').addEventListener('click', () => {
      const inp = $('login-password');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    // Sidebar navigation
    document.querySelectorAll('#admin-nav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        renderActiveTab();
      });
    });

    // Topbar actions
    $('btn-save').addEventListener('click', saveData);
    $('btn-build').addEventListener('click', runProductionBuild);
    $('btn-logout').addEventListener('click', handleLogout);

    // Shortcuts
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !$('admin-app').hidden) {
        e.preventDefault();
        saveData();
      }
      if (e.key === 'Escape') {
        if (!$('media-picker-modal').hidden) $('media-picker-modal').hidden = true;
        else if (!$('model-modal').hidden) $('model-modal').hidden = true;
        else if (!$('build-modal').hidden) $('build-modal').hidden = true;
      }
    });

    window.addEventListener('beforeunload', (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    // Model Modal buttons
    $('model-modal-close').addEventListener('click', () => { $('model-modal').hidden = true; });
    $('model-modal-cancel').addEventListener('click', () => { $('model-modal').hidden = true; });
    $('model-modal-save').addEventListener('click', commitModelEditor);

    // Media Picker Modal
    $('media-picker-close').addEventListener('click', () => { $('media-picker-modal').hidden = true; });
    $('picker-search').addEventListener('input', (e) => renderMediaPickerGrid(e.target.value));
    $('picker-upload-input').addEventListener('change', async (e) => {
      if (!e.target.files?.length) return;
      const uploaded = await uploadFiles(e.target.files);
      renderMediaPickerGrid($('picker-search').value);
      if (uploaded.length === 1 && mediaPickerCallback) {
        $('media-picker-modal').hidden = true;
        mediaPickerCallback(uploaded[0].path);
        mediaPickerCallback = null;
      }
    });

    // Build Modal
    $('build-modal-close').addEventListener('click', () => { $('build-modal').hidden = true; });
    $('build-modal-ok').addEventListener('click', () => { $('build-modal').hidden = true; });

    // Upload Progress Tray controls
    $('upload-tray-toggle').addEventListener('click', () => {
      const tray = $('upload-tray');
      const collapsed = tray.classList.toggle('collapsed');
      $('upload-tray-toggle').textContent = collapsed ? '▴' : '▾';
    });
    $('upload-tray-close').addEventListener('click', () => {
      $('upload-tray').hidden = true;
    });

    checkSession();
  });
})();
