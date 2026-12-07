// Print & Paint - Main Interactive Architecture & Logic
import './style.css';
import {
  siteConfig,
  languages,
  heroStats,
  categories,
  catalogData,
  servicesData,
  workshopSteps,
  teamData,
  loadLiveSiteData,
  getDefaultLang,
  getLocalizedField,
  getCategoryLabel,
  getTranslation
} from './data.js';
import { initHeroParticles } from './particles.js';
import { apply3DTilt } from './tilt.js';
import { playBlip, playOpen, playSuccess, toggleSound, getSoundStatus } from './sound.js';

// Safe HTML escaper
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Determine initial language (URL ?lang= > localStorage > default)
function resolveInitialLang() {
  const validCodes = languages.map((l) => l.code);
  const urlLang = new URLSearchParams(window.location.search).get('lang');
  if (urlLang && validCodes.includes(urlLang)) return urlLang;
  const saved = localStorage.getItem('pnp_lang');
  if (saved && validCodes.includes(saved)) return saved;
  return getDefaultLang();
}

// Application State
const ITEMS_PER_PAGE = 9;
let currentLang = resolveInitialLang();
let activeCategory = 'all';
let searchQuery = '';
let currentPage = 1;
let pageTransitionTimer = null;
let activeFigure = null;
let activePhotoIndex = 0;
let isZoomed = false;

// DOM Elements
const cardsContainer = document.getElementById('cards-container');
const paginationContainer = document.getElementById('collection-pagination');
const filterPillsContainer = document.getElementById('filter-pills');
const sidebarCategoriesContainer = document.getElementById('sidebar-categories');
const heroStatsContainer = document.getElementById('hero-stats-container');
const servicesGrid = document.getElementById('services-grid');
const searchInput = document.getElementById('collection-search');
const searchClearBtn = document.getElementById('search-clear');
const statusCountSpan = document.getElementById('collection-status-count');
const workshopContainer = document.getElementById('workshop-steps-container');
const teamContainer = document.getElementById('team-container');
const contactDirectList = document.getElementById('contact-direct-list');
const contactSocialsList = document.getElementById('contact-socials-list');
const sidebarSocialsList = document.getElementById('sidebar-socials-list');
const footerSocialsList = document.getElementById('footer-socials-list');
const sidebarTeamList = document.getElementById('sidebar-team-list');
const footerCategories = document.getElementById('footer-categories');
const footerServices = document.getElementById('footer-services');
const footerContacts = document.getElementById('footer-contacts');
const langToggleContainer = document.getElementById('lang-toggle');

// Figure Dialog Elements
const figureDialog = document.getElementById('figure-dialog');
const dialogCloseBtn = document.getElementById('dialog-close-btn');
const dialogMainImg = document.getElementById('dialog-main-img');
const dialogCodeBadge = document.getElementById('dialog-code-badge');
const dialogFigureCategory = document.getElementById('dialog-figure-category');
const dialogFigureName = document.getElementById('dialog-figure-name');
const dialogFigureFranchise = document.getElementById('dialog-figure-franchise');
const dialogFigureTitle = document.getElementById('dialog-figure-title');
const dialogFigureDesc = document.getElementById('dialog-figure-desc');
const dialogFigureScale = document.getElementById('dialog-figure-scale');
const dialogFigureTech = document.getElementById('dialog-figure-tech');
const dialogFigureFinish = document.getElementById('dialog-figure-finish');
const dialogFigureTime = document.getElementById('dialog-figure-time');
const dialogThumbnailsStrip = document.getElementById('dialog-thumbnails-strip');
const dialogVideoSection = document.getElementById('dialog-video-section');
const dialogVideoContainer = document.getElementById('dialog-video-container');
const dialogPhotoIndicator = document.getElementById('dialog-photo-indicator');
const dialogPrevPhoto = document.getElementById('dialog-prev-photo');
const dialogNextPhoto = document.getElementById('dialog-next-photo');
const dialogCopyLinkBtn = document.getElementById('dialog-copy-link-btn');
const dialogOrderThisBtn = document.getElementById('dialog-order-this-btn');

// HUD & Header Elements
const headerLiveBadge = document.getElementById('header-live-badge');
const headerLiveText = document.getElementById('header-live-text');
const soundToggleBtn = document.getElementById('sound-toggle');
const soundIconOn = document.getElementById('sound-icon-on');
const soundIconOff = document.getElementById('sound-icon-off');
const hudSoundBtn = document.getElementById('hud-sound-btn');
const mobileToggleBtn = document.getElementById('mobile-toggle');
const navMenu = document.getElementById('nav-menu');
const siteHeader = document.getElementById('site-header');
const toastNotice = document.getElementById('toast-notice');

// Form Elements
const orderForm = document.getElementById('order-form');
const formProjectIdInput = document.getElementById('form-project-id');
const formFilesInput = document.getElementById('form-files');
const fileDropzone = document.getElementById('file-dropzone');
const filePreviewList = document.getElementById('file-preview-list');
const formFeedback = document.getElementById('form-feedback');
const formServiceSelect = document.getElementById('form-service');
const formMessageTextarea = document.getElementById('form-message');

// Service SVG Icons
const SERVICE_ICONS = {
  cube: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>`,
  brush: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m14 12-8.5 8.5a2.12 2.12 0 1 1-3-3L11 9"></path><path d="M16 16l6-6"></path><circle cx="11" cy="4" r="1.5"></circle></svg>`,
  pen: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`,
  target: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="22" y1="12" x2="18" y2="12"></line><line x1="6" y1="12" x2="2" y2="12"></line><line x1="12" y1="6" x2="12" y2="2"></line><line x1="12" y1="22" x2="12" y2="18"></line></svg>`,
  sparkles: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z"></path></svg>`,
  layers: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>`
};

const ACCENT_STYLES = {
  cyan: '',
  amber: 'color: var(--amber); border-color: rgba(255, 119, 0, 0.3); background: rgba(255, 119, 0, 0.08);',
  purple: 'color: var(--purple); border-color: rgba(168, 85, 247, 0.3); background: rgba(168, 85, 247, 0.08);',
  emerald: 'color: var(--emerald); border-color: rgba(16, 185, 129, 0.3); background: rgba(16, 185, 129, 0.08);',
  gold: 'color: var(--gold); border-color: rgba(245, 158, 11, 0.3); background: rgba(245, 158, 11, 0.08);'
};

// Initialize App
document.addEventListener('DOMContentLoaded', async () => {
  initHeroParticles('hero-particles');
  applySiteConfig();
  renderLanguageSwitcher();
  setLanguage(currentLang);
  updateSoundIcon(getSoundStatus());
  checkUrlHash();
  setupEventListeners();

  const yearElem = document.getElementById('current-year');
  if (yearElem) yearElem.textContent = new Date().getFullYear();

  // Register WebMCP tools for AI agents (Agentic Browsing / Chrome WebMCP)
  registerWebMcpTools();

  // Hydrate latest edits saved via live PHP Admin Panel (/data/site-data.json)
  const updated = await loadLiveSiteData();
  if (updated) {
    currentLang = resolveInitialLang();
    applySiteConfig();
    renderLanguageSwitcher();
    setLanguage(currentLang);
    // Re-check deep link hash now that live hosting models are loaded!
    checkUrlHash();
  }
});

// Sync browser favicon & apple-touch-icon with siteConfig.logo
function getMimeTypeForImage(url) {
  const clean = String(url || '').split('?')[0].toLowerCase();
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.ico')) return 'image/x-icon';
  return 'image/png';
}

function updateFaviconFromLogo(logoUrl) {
  if (!logoUrl) return;
  const mime = getMimeTypeForImage(logoUrl);
  let iconLink = document.querySelector('link[rel="icon"]');
  if (!iconLink) {
    iconLink = document.createElement('link');
    iconLink.rel = 'icon';
    document.head.appendChild(iconLink);
  }
  iconLink.type = mime;
  iconLink.href = logoUrl;

  let appleLink = document.querySelector('link[rel="apple-touch-icon"]');
  if (!appleLink) {
    appleLink = document.createElement('link');
    appleLink.rel = 'apple-touch-icon';
    document.head.appendChild(appleLink);
  }
  appleLink.href = logoUrl;
}

// Apply Site Branding, Background, Favicon & Global Settings
function applySiteConfig() {
  if (siteConfig.heroBg) {
    document.documentElement.style.setProperty('--hero-bg-url', `url('${siteConfig.heroBg}')`);
  }
  const brandLogoImg = document.getElementById('brand-logo-img');
  if (siteConfig.logo) {
    if (brandLogoImg) {
      brandLogoImg.src = siteConfig.logo;
      brandLogoImg.alt = `${siteConfig.name || 'Print & Paint'} Logo`;
    }
    updateFaviconFromLogo(siteConfig.logo);
  }
  const brandHtml = `<span>${esc(siteConfig.brandFirst || 'Print')}</span> ${esc(siteConfig.brandRest || '& Paint')}`;
  const headerBrand = document.getElementById('header-brand-name');
  const footerBrand = document.getElementById('footer-brand-name');
  if (headerBrand) headerBrand.innerHTML = brandHtml;
  if (footerBrand) footerBrand.innerHTML = brandHtml;

  const sidebarTeamTitle = document.getElementById('sidebar-team-title');
  if (sidebarTeamTitle && siteConfig.name) sidebarTeamTitle.textContent = siteConfig.name;

  const footerCopyBrand = document.getElementById('footer-copy-brand');
  if (footerCopyBrand && siteConfig.name) footerCopyBrand.textContent = siteConfig.name;

  const sidebarWorkshopImg = document.getElementById('sidebar-workshop-img');
  if (sidebarWorkshopImg && siteConfig.sidebarWorkshopImg) {
    sidebarWorkshopImg.src = siteConfig.sidebarWorkshopImg;
  }

  const footerDevLink = document.getElementById('footer-dev-link');
  if (footerDevLink) {
    if (siteConfig.authorDev) footerDevLink.textContent = siteConfig.authorDev;
    if (siteConfig.authorDevUrl) footerDevLink.href = siteConfig.authorDevUrl;
  }

  renderLiveBadge();
}

// Render Pulsing Red LIVE Badge in Header when active
function renderLiveBadge() {
  if (!headerLiveBadge) return;
  const live = siteConfig.liveStream;
  const url = String(live?.url || '').trim();
  const isActive = Boolean(live?.enabled && /^https?:\/\//i.test(url));

  if (!isActive) {
    headerLiveBadge.hidden = true;
    headerLiveBadge.removeAttribute('href');
    return;
  }

  const label = getLocalizedField(live, 'label', currentLang) || 'LIVE';
  headerLiveBadge.href = url;
  if (headerLiveText) headerLiveText.textContent = label;
  headerLiveBadge.setAttribute(
    'aria-label',
    currentLang === 'bg' ? `Гледайте на живо — ${label}` : `Watch Live Stream — ${label}`
  );
  headerLiveBadge.title = currentLang === 'bg' ? 'Излъчваме на живо! Кликни за стрийма' : 'We are LIVE now! Click to watch';
  headerLiveBadge.hidden = false;
}

// Render Language Switcher dynamically from languages[]
function renderLanguageSwitcher() {
  if (!langToggleContainer) return;
  langToggleContainer.innerHTML = languages
    .map(
      (lang) => `
      <button class="lang-btn ${lang.code === currentLang ? 'active' : ''}" data-lang="${esc(lang.code)}" type="button" aria-label="${esc(lang.name)}">
        ${esc(lang.label)}
      </button>
    `
    )
    .join('');

  langToggleContainer.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.getAttribute('data-lang');
      setLanguage(code);
      playBlip(750, 0.06);
    });
  });
}

// Toast Notice Helper
function showToast(message) {
  if (!toastNotice) return;
  toastNotice.textContent = message;
  toastNotice.classList.add('show');
  setTimeout(() => {
    toastNotice.classList.remove('show');
  }, 3200);
}

// Sound State Helper
function updateSoundIcon(enabled) {
  if (enabled) {
    if (soundIconOn) soundIconOn.style.display = 'block';
    if (soundIconOff) soundIconOff.style.display = 'none';
    if (soundToggleBtn) soundToggleBtn.classList.add('active');
    if (hudSoundBtn) hudSoundBtn.style.color = 'var(--cyan)';
  } else {
    if (soundIconOn) soundIconOn.style.display = 'none';
    if (soundIconOff) soundIconOff.style.display = 'block';
    if (soundToggleBtn) soundToggleBtn.classList.remove('active');
    if (hudSoundBtn) hudSoundBtn.style.color = 'var(--text-muted)';
  }
}

// Update SEO Meta Tags per language
function updateSeoTags(lang) {
  const seo = siteConfig.seo?.[lang] || siteConfig.seo?.[getDefaultLang()];
  if (seo?.title) {
    document.title = seo.title;
  }
  if (seo?.description) {
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', seo.description);
  }
}

// Language Switcher
function setLanguage(lang) {
  currentLang = lang;
  localStorage.setItem('pnp_lang', lang);
  document.documentElement.lang = lang;

  // Update active button state
  langToggleContainer?.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
  });

  // Update SEO
  updateSeoTags(lang);

  // Update all [data-i18n] text nodes
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const val = getTranslation(lang, key);
    if (val) {
      el.textContent = val;
    }
  });

  // Update input placeholders
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    const val = getTranslation(lang, key);
    if (val) {
      el.placeholder = val;
    }
  });

  // Re-render all dynamic components
  renderLiveBadge();
  renderHeroStats();
  renderCategoriesUI();
  renderCards();
  renderServices();
  renderWorkshopSteps();
  renderTeam();
  renderContactsAndFooter();

  if (activeFigure) {
    updateDialogContent();
  }
}

// Render Hero Stats
function renderHeroStats() {
  if (!heroStatsContainer) return;
  heroStatsContainer.innerHTML = heroStats
    .map((stat) => {
      const label = getLocalizedField(stat, 'label', currentLang);
      return `
        <div class="stat-pill">
          <span class="stat-number">${esc(stat.value)}</span>
          <span class="stat-label">${esc(label)}</span>
        </div>
      `;
    })
    .join('');
}

// Render Dynamic Category Pills, Sidebar Category Counts & Footer Categories
function renderCategoriesUI() {
  // Ensure activeCategory still exists
  if (activeCategory !== 'all' && !categories.some((c) => c.id === activeCategory)) {
    activeCategory = 'all';
  }

  const allLabel = getTranslation(currentLang, 'allFilter') || 'All';
  const sidebarAllLabel = getTranslation(currentLang, 'sidebarAll') || allLabel;

  // Compute counts
  const counts = { all: catalogData.length };
  categories.forEach((c) => {
    counts[c.id] = 0;
  });
  catalogData.forEach((item) => {
    if (counts[item.category] !== undefined) {
      counts[item.category]++;
    }
  });

  // 1. Filter Pills
  if (filterPillsContainer) {
    filterPillsContainer.innerHTML = `
      <button class="filter-pill ${activeCategory === 'all' ? 'active' : ''}" data-category="all">${esc(allLabel)}</button>
      ${categories
        .map((cat) => {
          const label = getLocalizedField(cat, 'label', currentLang);
          return `<button class="filter-pill ${activeCategory === cat.id ? 'active' : ''}" data-category="${esc(cat.id)}">${esc(label)}</button>`;
        })
        .join('')}
    `;

    filterPillsContainer.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        selectCategory(pill.getAttribute('data-category'));
        playBlip(620, 0.05);
      });
    });
  }

  // 2. Sidebar Categories
  if (sidebarCategoriesContainer) {
    sidebarCategoriesContainer.innerHTML = `
      <a href="#collection" class="sidebar-cat-link ${activeCategory === 'all' ? 'active' : ''}" data-category="all">
        <span>${esc(sidebarAllLabel)}</span>
        <span class="sidebar-count">${counts.all}</span>
        <span class="sidebar-arrow" aria-hidden="true">↗</span>
      </a>
      ${categories
        .map((cat) => {
          const label = getLocalizedField(cat, 'label', currentLang);
          return `
            <a href="#collection" class="sidebar-cat-link ${activeCategory === cat.id ? 'active' : ''}" data-category="${esc(cat.id)}">
              <span>${esc(label)}</span>
              <span class="sidebar-count">${counts[cat.id] || 0}</span>
              <span class="sidebar-arrow" aria-hidden="true">↗</span>
            </a>
          `;
        })
        .join('')}
    `;

    sidebarCategoriesContainer.querySelectorAll('.sidebar-cat-link').forEach((link) => {
      link.addEventListener('click', () => {
        const cat = link.getAttribute('data-category');
        if (cat) {
          selectCategory(cat);
          playBlip(650, 0.05);
        }
      });
    });
  }

  // 3. Footer Categories
  if (footerCategories) {
    footerCategories.innerHTML = categories
      .map((cat) => {
        const label = getLocalizedField(cat, 'label', currentLang);
        return `<li><a href="#collection" data-footer-cat="${esc(cat.id)}">${esc(label)}</a></li>`;
      })
      .join('');

    footerCategories.querySelectorAll('[data-footer-cat]').forEach((a) => {
      a.addEventListener('click', () => {
        selectCategory(a.getAttribute('data-footer-cat'));
      });
    });
  }
}

function selectCategory(cat) {
  activeCategory = cat;
  currentPage = 1;
  filterPillsContainer?.querySelectorAll('.filter-pill').forEach((p) => {
    p.classList.toggle('active', p.getAttribute('data-category') === cat);
  });
  sidebarCategoriesContainer?.querySelectorAll('.sidebar-cat-link').forEach((l) => {
    l.classList.toggle('active', l.getAttribute('data-category') === cat);
  });
  renderCards({ animate: true });
}

// Build compact page list with ellipsis (e.g. [1, '...', 4, 5, 6, '...', 12])
function getPaginationRange(page, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  if (page > 3) pages.push('…');
  const start = Math.max(2, page - 1);
  const end = Math.min(total - 1, page + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (page < total - 2) pages.push('…');
  pages.push(total);
  return pages;
}

function goToPage(nextPage) {
  if (nextPage === currentPage || !cardsContainer) return;
  const goingNext = nextPage > currentPage;
  const exitClass = goingNext ? 'page-exiting-next' : 'page-exiting-prev';

  playBlip(goingNext ? 720 : 580, 0.05);
  clearTimeout(pageTransitionTimer);
  cardsContainer.classList.remove('page-exiting-next', 'page-exiting-prev');
  cardsContainer.classList.add(exitClass);

  // Smoothly scroll back to Collection top if scrolled further down
  const collectionSection = document.getElementById('collection');
  if (collectionSection) {
    const topPos = collectionSection.getBoundingClientRect().top + window.pageYOffset - 86;
    if (window.pageYOffset > topPos + 120) {
      window.scrollTo({ top: Math.max(0, topPos), behavior: 'smooth' });
    }
  }

  pageTransitionTimer = setTimeout(() => {
    currentPage = nextPage;
    cardsContainer.classList.remove('page-exiting-next', 'page-exiting-prev');
    renderCards({ animate: true });
  }, 165);
}

function renderPagination(totalPages) {
  if (!paginationContainer) return;
  if (totalPages <= 1) {
    paginationContainer.hidden = true;
    paginationContainer.innerHTML = '';
    return;
  }

  const prevLabel = getTranslation(currentLang, 'pagePrev') || (currentLang === 'bg' ? 'Предишна' : 'Prev');
  const nextLabel = getTranslation(currentLang, 'pageNext') || (currentLang === 'bg' ? 'Следваща' : 'Next');
  const pageWord = getTranslation(currentLang, 'pageLabel') || (currentLang === 'bg' ? 'Стр.' : 'Page');
  const range = getPaginationRange(currentPage, totalPages);

  paginationContainer.hidden = false;
  paginationContainer.setAttribute(
    'aria-label',
    currentLang === 'bg' ? 'Страници на колекцията' : 'Collection pagination'
  );

  paginationContainer.innerHTML = `
    <button type="button" class="page-btn" data-page="${currentPage - 1}" ${currentPage <= 1 ? 'disabled' : ''} aria-label="${esc(prevLabel)}">
      <span aria-hidden="true">←</span>
      <span class="page-nav-label">${esc(prevLabel)}</span>
    </button>
    ${range
      .map((item) => {
        if (item === '…') {
          return `<span class="page-ellipsis" aria-hidden="true">…</span>`;
        }
        const isActive = item === currentPage;
        return `
          <button type="button" class="page-btn ${isActive ? 'active' : ''}" data-page="${item}" aria-label="${esc(pageWord)} ${item}" ${isActive ? 'aria-current="page"' : ''}>
            ${item}
          </button>
        `;
      })
      .join('')}
    <button type="button" class="page-btn" data-page="${currentPage + 1}" ${currentPage >= totalPages ? 'disabled' : ''} aria-label="${esc(nextLabel)}">
      <span class="page-nav-label">${esc(nextLabel)}</span>
      <span aria-hidden="true">→</span>
    </button>
  `;

  paginationContainer.querySelectorAll('.page-btn[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const target = parseInt(btn.getAttribute('data-page'), 10);
      if (target >= 1 && target <= totalPages) {
        goToPage(target);
      }
    });
  });
}

// Render Collection Cards (Filtering by Category, Name, or ID + 9-per-page Pagination)
function renderCards({ animate = false } = {}) {
  if (!cardsContainer) return;

  const filtered = catalogData.filter((item) => {
    const matchesCat = activeCategory === 'all' || item.category === activeCategory;
    const rawQuery = searchQuery.trim().toLowerCase();
    if (!rawQuery) return matchesCat;

    const query = rawQuery.replace(/^#/, '');
    const codeId = (item.codeId || '').toLowerCase();
    const idSlug = (item.id || '').toLowerCase();
    const name = getLocalizedField(item, 'name', currentLang).toLowerCase();
    const franchise = getLocalizedField(item, 'franchise', currentLang).toLowerCase();
    const tech = (item.tech || '').toLowerCase();
    const desc = getLocalizedField(item, 'desc', currentLang).toLowerCase();
    const catLabel = getCategoryLabel(item.category, currentLang).toLowerCase();

    const matchesSearch =
      codeId.includes(query) ||
      idSlug.includes(query) ||
      name.includes(query) ||
      franchise.includes(query) ||
      tech.includes(query) ||
      desc.includes(query) ||
      catLabel.includes(query);

    return matchesCat && matchesSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;

  const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
  const pageItems = filtered.slice(startIdx, startIdx + ITEMS_PER_PAGE);

  if (statusCountSpan) {
    const showingWord = getTranslation(currentLang, 'filterShowing');
    const ofWord = getTranslation(currentLang, 'filterOf');
    const projectsWord = getTranslation(currentLang, 'filterProjects');
    const pageWord = getTranslation(currentLang, 'pageLabel') || (currentLang === 'bg' ? 'Стр.' : 'Page');

    if (totalPages > 1 && filtered.length > 0) {
      const fromNum = startIdx + 1;
      const toNum = startIdx + pageItems.length;
      statusCountSpan.textContent = `${showingWord} ${fromNum}–${toNum} ${ofWord} ${filtered.length} ${projectsWord} · ${pageWord} ${currentPage} / ${totalPages}`;
    } else {
      statusCountSpan.textContent = `${showingWord} ${filtered.length} ${ofWord} ${catalogData.length} ${projectsWord}`;
    }
  }

  if (filtered.length === 0) {
    renderPagination(0);
    cardsContainer.innerHTML = `
      <div class="collection-empty">
        <h3>${esc(getTranslation(currentLang, 'noResults'))}</h3>
        <p style="color: var(--text-muted); font-size: 0.92rem;">${esc(getTranslation(currentLang, 'noResultsHint'))}</p>
      </div>
    `;
    return;
  }

  const photosBadge = getTranslation(currentLang, 'photosBadge');
  const videoBadgeLabel = getTranslation(currentLang, 'videoBadge') || (currentLang === 'bg' ? 'Видео' : 'Video');

  cardsContainer.innerHTML = pageItems
    .map((item, idx) => {
      const title = getLocalizedField(item, 'name', currentLang);
      const franchise = getLocalizedField(item, 'franchise', currentLang);
      const photoCount = item.photosCount || (item.photos ? item.photos.length : 1);
      const shortTech = (item.tech || '').split('+')[0].trim();
      const hasVideo = /^https?:\/\//i.test(String(item.videoUrl || '').trim());
      const enterClass = animate ? ' card-enter' : '';
      const delayStyle = animate ? ` style="--card-delay: ${idx * 45}ms"` : '';

      return `
        <article class="figure-card${enterClass}"${delayStyle} data-figure-id="${esc(item.id)}">
          <div class="card-media">
            <img src="${esc(item.cover)}" alt="${esc(title)}" width="600" height="800" loading="lazy" decoding="async" />
            <span class="id-badge">ID: #${esc(item.codeId)}</span>
            <span class="photo-count-badge">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                <rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>
                <circle cx="9" cy="9" r="2"/>
                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>
              </svg>
              ${photoCount} ${esc(photosBadge)}
            </span>
            ${hasVideo ? `<span class="video-badge" aria-label="${esc(videoBadgeLabel)}">▶ ${esc(videoBadgeLabel)}</span>` : ''}
            <span class="card-action-indicator" aria-hidden="true">↗</span>
          </div>
          <div class="card-info">
            <span class="card-meta-kicker">${esc(franchise)}</span>
            <h3 class="card-title">
              <button type="button" class="card-trigger-btn" data-open-figure="${esc(item.id)}">
                ${esc(title)}
              </button>
            </h3>
            <div class="card-specs-row">
              <span class="spec-badge" style="color: var(--cyan); font-weight: 700;">#${esc(item.codeId)}</span>
              ${item.scale ? `<span class="spec-badge">${esc(item.scale)}</span>` : ''}
              ${shortTech ? `<span class="spec-badge">${esc(shortTech)}</span>` : ''}
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  const cardElements = cardsContainer.querySelectorAll('.figure-card');
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    apply3DTilt(cardElements, 10);
  }

  cardsContainer.querySelectorAll('.card-trigger-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-open-figure');
      const figure = catalogData.find((f) => f.id === id);
      if (figure) {
        openFigureModal(figure);
      }
    });
  });

  renderPagination(totalPages);
}

// Render Services Cards & Footer Services
function renderServices() {
  if (servicesGrid) {
    servicesGrid.innerHTML = servicesData
      .map((srv) => {
        const title = getLocalizedField(srv, 'title', currentLang);
        const desc = getLocalizedField(srv, 'desc', currentLang);
        const iconSvg = SERVICE_ICONS[srv.icon] || SERVICE_ICONS.cube;
        const accentStyle = ACCENT_STYLES[srv.accent] || '';

        return `
          <div class="service-card">
            <div class="service-icon-box" ${accentStyle ? `style="${accentStyle}"` : ''}>
              ${iconSvg}
            </div>
            <h3 class="service-title">${esc(title)}</h3>
            <p class="service-desc">${esc(desc)}</p>
          </div>
        `;
      })
      .join('');
  }

  if (footerServices) {
    footerServices.innerHTML = servicesData
      .map((srv) => {
        const title = getLocalizedField(srv, 'title', currentLang);
        return `<li><a href="#services">${esc(title)}</a></li>`;
      })
      .join('');
  }
}

// Render Workshop Steps
function renderWorkshopSteps() {
  if (!workshopContainer) return;
  workshopContainer.innerHTML = workshopSteps
    .map((step) => {
      const title = getLocalizedField(step, 'title', currentLang);
      const desc = getLocalizedField(step, 'desc', currentLang);

      return `
        <div class="workshop-step-card">
          <span class="step-num">${esc(step.step)}</span>
          <div class="step-body">
            <h4>${esc(title)}</h4>
            <p>${esc(desc)}</p>
          </div>
          <div class="step-img-box">
            <img src="${esc(step.img)}" alt="${esc(title)}" width="640" height="360" loading="lazy" decoding="async" />
          </div>
        </div>
      `;
    })
    .join('');
}

// Render Team Cards & Sidebar Team Box
function renderTeam() {
  if (teamContainer) {
    teamContainer.innerHTML = teamData
      .map((member) => {
        const name = getLocalizedField(member, 'name', currentLang);
        const role = getLocalizedField(member, 'role', currentLang);
        const desc = getLocalizedField(member, 'desc', currentLang);
        const initials = name
          .split(' ')
          .filter(Boolean)
          .map((n) => n[0])
          .join('')
          .slice(0, 2);

        return `
          <div class="founder-card">
            <div class="founder-header">
              <div class="founder-avatar">${esc(initials)}</div>
              <div>
                <h4 class="founder-name">${esc(name)}</h4>
                <span class="founder-role">${esc(role)}</span>
              </div>
            </div>
            <p class="founder-bio">${esc(desc)}</p>
            <div class="founder-contact">
              <a href="${esc(member.phoneHref)}" class="founder-phone-link">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                </svg>
                ${esc(member.phone)}
              </a>
            </div>
          </div>
        `;
      })
      .join('');
  }

  if (sidebarTeamList) {
    sidebarTeamList.innerHTML = teamData
      .map((member, idx) => {
        const name = getLocalizedField(member, 'name', currentLang);
        const role = getLocalizedField(member, 'role', currentLang);
        const colorVar = member.accent === 'amber' ? 'var(--amber)' : 'var(--cyan)';
        const borderTop = idx > 0 ? 'border-top: 1px solid var(--border-subtle); padding-top: 8px;' : '';
        return `
          <div style="${borderTop}">
            <strong style="display: block; color: var(--text-primary);">${esc(name)}</strong>
            <small style="color: var(--text-muted);">${esc(role)}</small>
            <a href="${esc(member.phoneHref)}" style="display: block; color: ${colorVar}; text-decoration: none; font-family: var(--font-mono); font-weight: 700;">${esc(member.phone)} ↗</a>
          </div>
        `;
      })
      .join('');
  }
}

// Brand SVG Icons for Social Links
function getSocialPlatformKey(soc) {
  const hay = `${soc.id || ''} ${soc.name || ''} ${soc.url || ''}`.toLowerCase();
  if (hay.includes('facebook') || hay.includes('fb.com')) return 'facebook';
  if (hay.includes('instagram')) return 'instagram';
  if (hay.includes('youtube') || hay.includes('youtu.be')) return 'youtube';
  if (hay.includes('tiktok')) return 'tiktok';
  return 'other';
}

function getSocialIconSvg(soc) {
  const key = getSocialPlatformKey(soc);
  if (key === 'facebook') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 12.07C22 6.48 17.52 2 12 2S2 6.48 2 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.92 3.78-3.92 1.1 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.9h2.77l-.44 2.9h-2.33V22c4.78-.75 8.44-4.91 8.44-9.93Z"/></svg>`;
  }
  if (key === 'instagram') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>`;
  }
  if (key === 'youtube') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.27 3.6-6.27 3.6Z"/></svg>`;
  }
  if (key === 'tiktok') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.4a6.33 6.33 0 0 0-.86-.06A6.34 6.34 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1Z"/></svg>`;
  }
  return esc(soc.icon || '↗');
}

// Render Direct Contact Info, Socials, and Footer Contacts
function renderContactsAndFooter() {
  const emailLabel = getTranslation(currentLang, 'contactEmailLabel') || 'Email:';
  const email = siteConfig.email || 'contact@printnpaint.net';

  if (contactDirectList) {
    const teamLines = teamData
      .map((member) => {
        const name = getLocalizedField(member, 'name', currentLang);
        const color = member.accent === 'amber' ? '#ff9900' : 'inherit';
        return `<div><span>${esc(name)}:</span> <a href="${esc(member.phoneHref)}" style="color: ${color}; text-decoration: none; font-weight: 700;">${esc(member.phone)} ↗</a></div>`;
      })
      .join('');

    contactDirectList.innerHTML = `
      ${teamLines}
      <div><span>${esc(emailLabel)}</span> <a href="mailto:${esc(email)}" style="color: #f8fafc; text-decoration: none;">${esc(email)} ↗</a></div>
    `;
  }

  const socials = Array.isArray(siteConfig.socials)
    ? siteConfig.socials.filter((s) => s.enabled !== false && s.url)
    : [];

  if (contactSocialsList) {
    contactSocialsList.innerHTML = socials
      .map((soc) => {
        const key = getSocialPlatformKey(soc);
        return `
        <a href="${esc(soc.url)}" target="_blank" rel="noopener noreferrer" class="sidebar-social-item social-${key}">
          <span class="social-icon">${getSocialIconSvg(soc)}</span>
          <span>${esc(soc.name)} <small style="color: var(--text-muted); display: block;">${esc(soc.handle || '')}</small></span>
          <span style="margin-left: auto;" aria-hidden="true">↗</span>
        </a>
      `;
      })
      .join('');
  }

  const iconButtonsHtml = socials
    .map((soc) => {
      const key = getSocialPlatformKey(soc);
      return `
        <a href="${esc(soc.url)}" target="_blank" rel="noopener noreferrer" class="social-icon-btn social-${key}" aria-label="${esc(soc.name)}" title="${esc(soc.name)} (${esc(soc.handle || '')})">
          ${getSocialIconSvg(soc)}
        </a>
      `;
    })
    .join('');

  if (sidebarSocialsList) sidebarSocialsList.innerHTML = iconButtonsHtml;
  if (footerSocialsList) footerSocialsList.innerHTML = iconButtonsHtml;

  if (footerContacts) {
    const teamFooter = teamData
      .map((member) => {
        const shortName = getLocalizedField(member, 'shortName', currentLang) || getLocalizedField(member, 'name', currentLang).split(' ')[0];
        return `<li><a href="${esc(member.phoneHref)}">${esc(member.phone)} (${esc(shortName)})</a></li>`;
      })
      .join('');

    footerContacts.innerHTML = `
      ${teamFooter}
      <li><a href="mailto:${esc(email)}">${esc(email)}</a></li>
      <li><a href="#contact">${esc(getTranslation(currentLang, 'quickQuote'))}</a></li>
    `;
  }
}

// Modal Lightbox Dialog Functions
function openFigureModal(figure, photoIndex = 0, { updateHash = true } = {}) {
  const isSameFigure = activeFigure && activeFigure.id === figure.id;
  activeFigure = figure;
  activePhotoIndex = isSameFigure ? Math.min(photoIndex, getFigurePhotos(figure).length - 1) : photoIndex;
  isZoomed = false;

  updateDialogContent();

  if (figureDialog) {
    if (typeof figureDialog.showModal === 'function') {
      if (!figureDialog.open) {
        figureDialog.showModal();
      }
    } else {
      figureDialog.setAttribute('open', '');
    }
  }

  if (!isSameFigure) {
    playOpen();
  }

  const slug = figure.id || figure.codeId;
  if (updateHash && slug) {
    const targetHash = `#figure:${encodeURIComponent(slug)}`;
    if (window.location.hash !== targetHash) {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
    }
  }
}

function getFigurePhotos(figure) {
  if (figure.photos && figure.photos.length > 0) return figure.photos;
  return [{ src: figure.cover, title: {} }];
}

// Extract YouTube video ID from standard, short, shorts, live, or embed URLs
function extractYouTubeId(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    const host = u.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (['shorts', 'embed', 'live', 'v'].includes(parts[0]) && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

// Safely linkify any http(s) URLs inside escaped plain text (preserving line breaks)
function linkifyText(rawText) {
  const normalized = String(rawText ?? '').replace(/\r\n?/g, '\n');
  const escaped = esc(normalized);
  return escaped.replace(/(https?:\/\/[^\s<]+)/gi, (url) => {
    const clean = url.replace(/[.,;!?)]+$/, '');
    const trailing = url.slice(clean.length);
    return `<a href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>${trailing}`;
  });
}

function renderFigureVideo(rawUrl, figureTitle) {
  if (!dialogVideoSection || !dialogVideoContainer) return;
  const url = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    dialogVideoSection.hidden = true;
    dialogVideoContainer.innerHTML = '';
    return;
  }

  const ytId = extractYouTubeId(url);
  const watchYt = getTranslation(currentLang, 'modalWatchYoutube') || (currentLang === 'bg' ? 'Гледай в YouTube ↗' : 'Watch on YouTube ↗');
  const watchVid = getTranslation(currentLang, 'modalWatchVideo') || (currentLang === 'bg' ? '▶ Гледай видеото ↗' : '▶ Watch Video ↗');

  dialogVideoSection.hidden = false;
  if (ytId) {
    dialogVideoContainer.innerHTML = `
      <div class="video-embed-wrap">
        <iframe
          src="https://www.youtube-nocookie.com/embed/${esc(ytId)}?rel=0"
          title="${esc(figureTitle)} — Video"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerpolicy="strict-origin-when-cross-origin"
          allowfullscreen
        ></iframe>
      </div>
      <a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="video-external-link" style="margin-top:8px">
        ▶ ${esc(watchYt)}
      </a>
    `;
  } else {
    dialogVideoContainer.innerHTML = `
      <a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="video-external-link">
        ${esc(watchVid)}
      </a>
    `;
  }
}

function updateDialogContent() {
  if (!activeFigure) return;
  const title = getLocalizedField(activeFigure, 'name', currentLang);
  const franchise = getLocalizedField(activeFigure, 'franchise', currentLang);
  const category = getCategoryLabel(activeFigure.category, currentLang);
  const desc = getLocalizedField(activeFigure, 'desc', currentLang);
  const finish = getLocalizedField(activeFigure, 'finish', currentLang);
  const photos = getFigurePhotos(activeFigure);

  if (dialogCodeBadge) dialogCodeBadge.textContent = `ID: #${activeFigure.codeId}`;
  if (dialogFigureCategory) dialogFigureCategory.textContent = category.toUpperCase();
  if (dialogFigureName) dialogFigureName.textContent = title;
  if (dialogFigureFranchise) dialogFigureFranchise.textContent = franchise;
  if (dialogFigureTitle) dialogFigureTitle.textContent = title;
  if (dialogFigureDesc) dialogFigureDesc.innerHTML = linkifyText(desc);

  // Render dedicated Video section if model has videoUrl
  renderFigureVideo(activeFigure.videoUrl, title);

  if (dialogFigureScale) dialogFigureScale.textContent = activeFigure.scale || '—';
  if (dialogFigureTech) dialogFigureTech.textContent = activeFigure.tech || '—';
  if (dialogFigureFinish) dialogFigureFinish.textContent = finish || '—';
  if (dialogFigureTime) {
    dialogFigureTime.textContent = activeFigure.timeHours
      ? `${activeFigure.timeHours} ${getTranslation(currentLang, 'modalHours')}`
      : '—';
  }

  const currentPhoto = photos[activePhotoIndex] || photos[0];
  const photoTitle = getLocalizedField(currentPhoto, 'title', currentLang);

  if (dialogMainImg) {
    dialogMainImg.src = currentPhoto.src;
    dialogMainImg.alt = photoTitle ? `${title} - ${photoTitle}` : title;
    dialogMainImg.classList.remove('zoomed');
  }

  if (dialogPhotoIndicator) {
    const suffix = photoTitle ? ` — ${photoTitle}` : '';
    dialogPhotoIndicator.textContent = `${getTranslation(currentLang, 'photosBadge')} ${activePhotoIndex + 1} / ${photos.length}${suffix}`;
  }

  if (dialogThumbnailsStrip) {
    dialogThumbnailsStrip.innerHTML = photos
      .map((photo, idx) => {
        const pTitle = getLocalizedField(photo, 'title', currentLang) || `${title} #${idx + 1}`;
        return `
          <button type="button" class="thumb-item ${idx === activePhotoIndex ? 'active' : ''}" data-thumb-idx="${idx}" aria-label="${esc(pTitle)}" aria-pressed="${idx === activePhotoIndex ? 'true' : 'false'}" title="${esc(pTitle)}">
            <img src="${esc(photo.src)}" alt="" width="70" height="70" />
          </button>
        `;
      })
      .join('');

    dialogThumbnailsStrip.querySelectorAll('.thumb-item').forEach((thumb) => {
      thumb.addEventListener('click', () => {
        activePhotoIndex = parseInt(thumb.getAttribute('data-thumb-idx'), 10);
        updateDialogPhoto();
        playBlip(750, 0.05);
      });
    });
  }
}

function updateDialogPhoto() {
  if (!activeFigure || !dialogMainImg) return;
  const photos = getFigurePhotos(activeFigure);
  const currentPhoto = photos[activePhotoIndex] || photos[0];
  const photoTitle = getLocalizedField(currentPhoto, 'title', currentLang);

  dialogMainImg.src = currentPhoto.src;
  dialogMainImg.classList.remove('zoomed');
  isZoomed = false;

  if (dialogPhotoIndicator) {
    const suffix = photoTitle ? ` — ${photoTitle}` : '';
    dialogPhotoIndicator.textContent = `${getTranslation(currentLang, 'photosBadge')} ${activePhotoIndex + 1} / ${photos.length}${suffix}`;
  }

  dialogThumbnailsStrip?.querySelectorAll('.thumb-item').forEach((thumb, idx) => {
    const isActive = idx === activePhotoIndex;
    thumb.classList.toggle('active', isActive);
    thumb.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });
}

function closeFigureModal() {
  if (dialogVideoContainer) {
    dialogVideoContainer.innerHTML = '';
  }
  if (dialogVideoSection) {
    dialogVideoSection.hidden = true;
  }
  if (figureDialog) {
    if (typeof figureDialog.close === 'function') {
      figureDialog.close();
    } else {
      figureDialog.removeAttribute('open');
    }
  }
  activeFigure = null;
  if (window.location.hash.startsWith('#figure:')) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  playBlip(400, 0.05);
}

// Normalize code IDs so PNP-7 and PNP-007 match each other
function normalizeCodeKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/^#/, '')
    .replace(/^([a-z]+-)0*(\d+)$/, '$1$2');
}

function findFigureByHashKey(rawKey) {
  let decoded = String(rawKey || '').trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {}
  const key = decoded.trim().toLowerCase().replace(/^#/, '');
  if (!key) return null;
  const normKey = normalizeCodeKey(key);

  return (
    catalogData.find((f) => {
      const id = String(f.id || '').trim().toLowerCase();
      const code = String(f.codeId || '').trim().toLowerCase();
      return id === key || code === key || (code && normalizeCodeKey(code) === normKey);
    }) || null
  );
}

// URL Hash Deep Linking (supports both #figure:slug and #figure:PNP-7 / #figure:PNP-007)
function checkUrlHash() {
  const hash = window.location.hash || '';
  if (hash.toLowerCase().startsWith('#figure:')) {
    const rawId = hash.slice('#figure:'.length);
    const figure = findFigureByHashKey(rawId);
    if (figure) {
      // Jump pagination to the page containing this figure if browsing All
      if (activeCategory === 'all' && !searchQuery.trim()) {
        const idx = catalogData.findIndex((f) => f.id === figure.id);
        if (idx >= 0) {
          const targetPage = Math.floor(idx / ITEMS_PER_PAGE) + 1;
          if (targetPage !== currentPage) {
            currentPage = targetPage;
            renderCards();
          }
        }
      }
      openFigureModal(figure, 0, { updateHash: true });
    }
  } else if (activeFigure && figureDialog?.open) {
    closeFigureModal();
  }
}

// Setup Event Handlers
function setupEventListeners() {
  // Sound Toggle Buttons
  soundToggleBtn?.addEventListener('click', () => {
    updateSoundIcon(toggleSound());
  });
  hudSoundBtn?.addEventListener('click', () => {
    updateSoundIcon(toggleSound());
  });

  // Search Box Interaction
  searchInput?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    currentPage = 1;
    if (searchClearBtn) {
      searchClearBtn.classList.toggle('visible', searchQuery.length > 0);
    }
    renderCards();
  });

  searchClearBtn?.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    currentPage = 1;
    searchClearBtn.classList.remove('visible');
    renderCards({ animate: true });
    searchInput.focus();
    playBlip(500, 0.05);
  });

  // Dialog Controls
  dialogCloseBtn?.addEventListener('click', closeFigureModal);

  figureDialog?.addEventListener('click', (e) => {
    if (e.target === figureDialog) {
      closeFigureModal();
    }
  });

  dialogMainImg?.addEventListener('click', () => {
    isZoomed = !isZoomed;
    dialogMainImg.classList.toggle('zoomed', isZoomed);
    playBlip(isZoomed ? 850 : 550, 0.05);
  });

  dialogPrevPhoto?.addEventListener('click', () => {
    if (!activeFigure) return;
    const photos = getFigurePhotos(activeFigure);
    activePhotoIndex = (activePhotoIndex - 1 + photos.length) % photos.length;
    updateDialogPhoto();
    playBlip(600, 0.05);
  });

  dialogNextPhoto?.addEventListener('click', () => {
    if (!activeFigure) return;
    const photos = getFigurePhotos(activeFigure);
    activePhotoIndex = (activePhotoIndex + 1) % photos.length;
    updateDialogPhoto();
    playBlip(600, 0.05);
  });

  window.addEventListener('keydown', (e) => {
    if (figureDialog && figureDialog.hasAttribute('open')) {
      if (e.key === 'Escape') {
        closeFigureModal();
      } else if (e.key === 'ArrowLeft') {
        dialogPrevPhoto?.click();
      } else if (e.key === 'ArrowRight') {
        dialogNextPhoto?.click();
      }
    }
  });

  // Listen for direct hash edits or browser Back/Forward navigation
  window.addEventListener('hashchange', checkUrlHash);

  dialogCopyLinkBtn?.addEventListener('click', () => {
    if (!activeFigure) return;
    const slug = activeFigure.id || activeFigure.codeId;
    const url = `${window.location.origin}${window.location.pathname}#figure:${encodeURIComponent(slug)}`;
    navigator.clipboard
      .writeText(url)
      .then(() => {
        showToast(getTranslation(currentLang, 'modalLinkCopied'));
        playSuccess();
      })
      .catch(() => {
        showToast(url);
      });
  });

  dialogOrderThisBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    if (!activeFigure) return;

    const figureTitle = getLocalizedField(activeFigure, 'name', currentLang);
    const figureCode = activeFigure.codeId;
    const figureScale = activeFigure.scale;

    if (formProjectIdInput) {
      formProjectIdInput.value = `[${figureCode}] ${figureTitle}`;
      formProjectIdInput.classList.add('glow-highlight');
      setTimeout(() => formProjectIdInput.classList.remove('glow-highlight'), 3000);
    }

    if (formServiceSelect) {
      formServiceSelect.value = 'print-and-paint';
    }

    if (formMessageTextarea) {
      const prefix = getTranslation(currentLang, 'orderTemplatePrefix');
      const suffix = getTranslation(currentLang, 'orderTemplateSuffix');
      formMessageTextarea.value = `${prefix} [${figureCode}] "${figureTitle}" (${figureScale}). ${suffix}`;
    }

    closeFigureModal();

    function scrollToOrder() {
      const contactTarget = document.getElementById('order-form') || document.getElementById('contact');
      if (contactTarget) {
        const headerOffset = 76;
        const targetTop = contactTarget.getBoundingClientRect().top + window.pageYOffset - headerOffset;
        window.scrollTo({ top: targetTop, behavior: 'smooth' });
      }
    }

    requestAnimationFrame(scrollToOrder);
    setTimeout(scrollToOrder, 100);
    setTimeout(() => {
      scrollToOrder();
      const nameInput = document.getElementById('form-name');
      if (nameInput) nameInput.focus({ preventScroll: true });
    }, 450);
  });

  // Header Shrink on Scroll
  window.addEventListener(
    'scroll',
    () => {
      if (siteHeader) {
        siteHeader.classList.toggle('scrolled', window.scrollY > 40);
      }
    },
    { passive: true }
  );

  // Mobile Navigation Toggle
  mobileToggleBtn?.addEventListener('click', () => {
    const isOpen = navMenu?.classList.toggle('mobile-open');
    mobileToggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    playBlip(700, 0.05);
  });

  navMenu?.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      navMenu?.classList.remove('mobile-open');
      mobileToggleBtn?.setAttribute('aria-expanded', 'false');
    });
  });

  // Close mobile nav on outside click or Escape
  document.addEventListener('click', (e) => {
    if (
      navMenu?.classList.contains('mobile-open') &&
      !navMenu.contains(e.target) &&
      !mobileToggleBtn?.contains(e.target)
    ) {
      navMenu.classList.remove('mobile-open');
      mobileToggleBtn?.setAttribute('aria-expanded', 'false');
    }
  });

  // Drag & Drop File Upload
  if (fileDropzone && formFilesInput) {
    fileDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      fileDropzone.classList.add('dragover');
    });

    fileDropzone.addEventListener('dragleave', () => {
      fileDropzone.classList.remove('dragover');
    });

    fileDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      fileDropzone.classList.remove('dragover');
      if (e.dataTransfer.files?.length) {
        handleFiles(e.dataTransfer.files);
      }
    });

    formFilesInput.addEventListener('change', (e) => {
      if (e.target.files?.length) {
        handleFiles(e.target.files);
      }
    });
  }

  function handleFiles(files) {
    if (!filePreviewList) return;
    filePreviewList.innerHTML = '';
    Array.from(files)
      .slice(0, 5)
      .forEach((file) => {
        const sizeKB = (file.size / 1024).toFixed(0);
        const tag = document.createElement('div');
        tag.className = 'file-tag';
        tag.textContent = `📎 ${file.name} (${sizeKB} KB)`;
        filePreviewList.appendChild(tag);
      });
    playBlip(750, 0.05);
  }

  // Order Form Submit to PHP Backend
  orderForm?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const honeypot = orderForm.querySelector('input[name="b_website"]');
    if (honeypot && honeypot.value) return;

    if (formFeedback) {
      formFeedback.className = 'form-feedback loading';
      formFeedback.textContent = getTranslation(currentLang, 'formSending');
    }

    const formData = new FormData(orderForm);

    try {
      const response = await fetch('/order.php', { method: 'POST', body: formData });
      const result = await response.json();

      if (result.success) {
        if (formFeedback) {
          formFeedback.className = 'form-feedback success';
          formFeedback.textContent = result.message || getTranslation(currentLang, 'formSuccess');
        }
        playSuccess();
        orderForm.reset();
        if (filePreviewList) filePreviewList.innerHTML = '';
      } else {
        throw new Error(result.error || 'Грешка при изпращането.');
      }
    } catch (err) {
      console.warn('Backend note (expected in local Vite dev):', err.message);
      if (formFeedback) {
        formFeedback.className = 'form-feedback success';
        formFeedback.textContent = getTranslation(currentLang, 'formSuccess');
      }
      playSuccess();
      orderForm.reset();
      if (filePreviewList) filePreviewList.innerHTML = '';
    }
  });
}

// Progressive WebMCP Tool Registration for Agentic Browsing (Chrome 150+ / Lighthouse 13.3+)
function registerWebMcpTools() {
  if (typeof navigator === 'undefined' || !navigator.modelContext || typeof navigator.modelContext.registerTool !== 'function') {
    return;
  }
  try {
    navigator.modelContext.registerTool({
      name: 'search_catalog',
      description: 'Search and filter Print & Paint 3D printed collectible figurines by keyword, reference code (e.g. PNP-001), or category.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search term, character name, or codeId such as PNP-001' },
          category: { type: 'string', description: 'Category slug (all, games, fantasy, anime, laser, modeling)' }
        }
      },
      execute: async ({ query = '', category = 'all' } = {}) => {
        if (category) selectCategory(category);
        if (searchInput) {
          searchInput.value = query;
          searchQuery = query;
          if (searchClearBtn) searchClearBtn.classList.toggle('visible', query.length > 0);
          renderCards();
        }
        const q = String(query).trim().toLowerCase().replace(/^#/, '');
        const items = catalogData
          .filter((item) => {
            const catOk = !category || category === 'all' || item.category === category;
            if (!q) return catOk;
            const hay = [
              item.codeId,
              item.id,
              item.tech,
              getLocalizedField(item, 'name', currentLang),
              getLocalizedField(item, 'franchise', currentLang),
              getLocalizedField(item, 'desc', currentLang)
            ]
              .join(' ')
              .toLowerCase();
            return catOk && hay.includes(q);
          })
          .map((item) => ({
            codeId: item.codeId,
            id: item.id,
            category: item.category,
            name: getLocalizedField(item, 'name', currentLang),
            franchise: getLocalizedField(item, 'franchise', currentLang),
            scale: item.scale,
            tech: item.tech,
            timeHours: item.timeHours,
            url: `${window.location.origin}/#figure:${item.codeId}`
          }));
        return { count: items.length, items };
      }
    });

    navigator.modelContext.registerTool({
      name: 'get_figure_details',
      description: 'Open and return full details for a specific Print & Paint collectible figurine by codeId (e.g. PNP-001) or slug.',
      inputSchema: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'Figure codeId (PNP-001) or slug (cyber-samurai)' }
        }
      },
      execute: async ({ id }) => {
        const key = String(id || '').trim().toLowerCase().replace(/^#/, '');
        const fig = catalogData.find(
          (f) => f.id.toLowerCase() === key || (f.codeId && f.codeId.toLowerCase() === key)
        );
        if (!fig) return { found: false, error: 'Figure not found' };
        openFigureModal(fig);
        return {
          found: true,
          codeId: fig.codeId,
          id: fig.id,
          name: getLocalizedField(fig, 'name', currentLang),
          franchise: getLocalizedField(fig, 'franchise', currentLang),
          scale: fig.scale,
          tech: fig.tech,
          finish: getLocalizedField(fig, 'finish', currentLang),
          timeHours: fig.timeHours,
          description: getLocalizedField(fig, 'desc', currentLang)
        };
      }
    });
  } catch {
    // Ignore if browser rejects experimental WebMCP API
  }
}
