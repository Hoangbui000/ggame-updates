'use strict';

let versions = [];
let portalInfo = null;
let currentFilter = 'all';
let searchText = '';

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function deduplicateVersions(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter(v => {
    const key = `${v.version}_${v.buildNumber || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function loadPortal() {
  try {
    const infoRes = await fetch('/api/portal-info');
    if (infoRes.ok) portalInfo = await infoRes.json();
  } catch (_) {}

  try {
    const verRes = await fetch('versions.json?t=' + Date.now());
    if (verRes.ok) {
      const parsed = await verRes.json();
      if (Array.isArray(parsed)) versions = deduplicateVersions(parsed);
    }
  } catch (_) {}

  renderHero();
  renderCatalog();
}

function resolveDownloadUrl(remoteUrl, localFileName) {
  if (portalInfo && localFileName) {
    return `downloads/${encodeURIComponent(localFileName)}`;
  }
  if (remoteUrl && /^https?:\/\//i.test(String(remoteUrl))) {
    return remoteUrl;
  }
  return '';
}

function matchesFilter(v, filter) {
  if (filter === 'all') return true;
  const t = String(v.type || '').toLowerCase();
  if (filter === 'major') return t.includes('major') || t.includes('lớn');
  if (filter === 'minor') return t.includes('minor') || t.includes('vừa');
  if (filter === 'patch') return t.includes('patch') || t.includes('nhỏ');
  return t.includes(filter);
}

function buildDeepLink(release) {
  const ver = release && release.version ? `?version=${encodeURIComponent(release.version)}` : '';
  return `ggame://update${ver}`;
}

function openAndroidIntentFallback(release) {
  if (!/android/i.test(navigator.userAgent || '')) return;
  const ver = release && release.version ? `?version=${encodeURIComponent(release.version)}` : '';
  const intentUrl = `intent://update${ver}#Intent;scheme=ggame;package=com.ggame.app.ggame;end`;
  setTimeout(() => {
    window.location.href = intentUrl;
  }, 50);
}

function copyText(text, successMsg) {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(successMsg))
      .catch(() => fallbackCopy(text, successMsg));
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg);
  } catch (_) {
    showToast('Link: ' + text);
  }
  document.body.removeChild(ta);
}

function renderHero() {
  const latest = versions.find(v => v.isLatest) || versions[0];
  if (!latest) return;

  const titleEl = document.getElementById('latest-title');
  const descEl = document.getElementById('latest-desc');
  const typeEl = document.getElementById('latest-type');
  const dateEl = document.getElementById('latest-date');
  const sizeEl = document.getElementById('latest-size');
  const notesEl = document.getElementById('latest-notes');
  const dlBtn = document.getElementById('download-apk-btn');
  const openAppBtn = document.getElementById('open-app-btn');

  if (titleEl) {
    titleEl.textContent = `GGame v${latest.version}${latest.buildNumber ? ` (Build ${latest.buildNumber})` : ''}`;
  }
  if (descEl) descEl.textContent = latest.title || 'Bản phát hành mới nhất của GGame';
  if (typeEl) typeEl.textContent = latest.typeName || latest.type || 'Release';
  if (dateEl) dateEl.textContent = latest.releaseDate || '-';
  if (sizeEl) sizeEl.textContent = `Android · ${latest.fileSize || 'APK'}`;

  if (notesEl) {
    const notes = Array.isArray(latest.releaseNotes) ? latest.releaseNotes : [latest.releaseNotes].filter(Boolean);
    notesEl.innerHTML = notes.map(n => `<li>${escapeHtml(n)}</li>`).join('');
  }

  if (openAppBtn) {
    openAppBtn.href = buildDeepLink(latest);
    openAppBtn.onclick = () => openAndroidIntentFallback(latest);
  }

  if (dlBtn) {
    const apkFile = latest.apkFileName || `GGame-v${latest.version}.apk`;
    const href = resolveDownloadUrl(latest.downloadUrl, apkFile) || 'download-latest';
    dlBtn.href = href;
    dlBtn.setAttribute('download', apkFile);
    dlBtn.classList.toggle('hidden', !href);
  }
}

function renderCatalog() {
  const grid = document.getElementById('versions-grid');
  if (!grid) return;

  const q = searchText.trim().toLowerCase();
  const filtered = versions.filter(v => {
    if (!matchesFilter(v, currentFilter)) return false;
    if (!q) return true;
    const notes = Array.isArray(v.releaseNotes) ? v.releaseNotes.join(' ') : String(v.releaseNotes || '');
    return `${v.version} ${v.buildNumber || ''} ${v.title || ''} ${notes}`.toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    grid.innerHTML = '<div class="empty">Không tìm thấy phiên bản nào phù hợp.</div>';
    return;
  }

  grid.innerHTML = filtered.map(v => {
    const notes = Array.isArray(v.releaseNotes) ? v.releaseNotes : [v.releaseNotes].filter(Boolean);
    const apkFile = v.apkFileName || `GGame-v${v.version}.apk`;
    const apkHref = resolveDownloadUrl(v.downloadUrl, apkFile);
    const remoteUrl = v.downloadUrl && /^https?:\/\//i.test(String(v.downloadUrl)) ? v.downloadUrl : '';

    return `
      <article class="ver-card ${v.isLatest ? 'is-latest' : ''}">
        <div class="ver-top">
          <div class="ver-badges">
            <span class="ver-tag">v${escapeHtml(v.version)}</span>
            ${v.buildNumber ? `<span class="pill">Build ${escapeHtml(v.buildNumber)}</span>` : ''}
            <span class="pill">${escapeHtml(v.typeName || v.type || 'Release')}</span>
          </div>
          <span class="muted small">${escapeHtml(v.releaseDate || '')}${v.fileSize ? ` • ${escapeHtml(v.fileSize)}` : ''}</span>
        </div>
        <h3>${escapeHtml(v.title || `GGame v${v.version}`)}</h3>
        <ul class="notes-list">${notes.map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ul>
        <div class="card-foot">
          ${apkHref ? `<a href="${escapeHtml(apkHref)}" download="${escapeHtml(apkFile)}" class="btn btn-sm btn-primary">Tải APK</a>` : ''}
          <a href="${escapeHtml(buildDeepLink(v))}" class="btn btn-sm btn-secondary">Mở app cập nhật</a>
          ${remoteUrl ? `<button type="button" class="btn btn-sm btn-ghost copy-btn" data-url="${escapeHtml(remoteUrl)}">Sao chép link</button>` : ''}
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      copyText(btn.getAttribute('data-url'), 'Đã sao chép link tải APK');
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter || 'all';
      renderCatalog();
    });
  });

  const search = document.getElementById('search-input');
  if (search) {
    search.addEventListener('input', e => {
      searchText = e.target.value || '';
      renderCatalog();
    });
  }

  const copyBtn = document.getElementById('copy-portal-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const url = new URL('index.html', window.location.href).href.replace(/index\.html$/, '');
      copyText(url, 'Đã sao chép link trang cập nhật');
    });
  }

  loadPortal();
});
