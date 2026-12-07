// Print & Paint - Dynamic Data Layer
// Uses bundled src/site-data.json as instant snapshot, and hydrates live from /data/site-data.json
import bundledData from './site-data.json';

export let siteData = bundledData;
export let languages = bundledData.languages || [{ code: 'bg', label: 'BG', name: 'Български', isDefault: true }];
export let siteConfig = bundledData.siteConfig || {};
export let heroStats = bundledData.heroStats || [];
export let categories = bundledData.categories || [];
export let catalogData = bundledData.catalogData || [];
export let servicesData = bundledData.servicesData || [];
export let workshopSteps = bundledData.workshopSteps || [];
export let teamData = bundledData.teamData || [];
export let translations = bundledData.translations || {};

function applyDataObject(next) {
  if (!next || typeof next !== 'object' || !Array.isArray(next.catalogData)) return false;
  siteData = next;
  languages = next.languages || [{ code: 'bg', label: 'BG', name: 'Български', isDefault: true }];
  siteConfig = next.siteConfig || {};
  heroStats = next.heroStats || [];
  categories = next.categories || [];
  catalogData = next.catalogData || [];
  servicesData = next.servicesData || [];
  workshopSteps = next.workshopSteps || [];
  teamData = next.teamData || [];
  translations = next.translations || {};
  return true;
}

export async function loadLiveSiteData() {
  try {
    const res = await fetch(`/data/site-data.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const json = await res.json();
    return applyDataObject(json);
  } catch {
    return false;
  }
}

export function getDefaultLang() {
  const def = languages.find((l) => l.isDefault);
  return def ? def.code : (languages[0]?.code || 'bg');
}

export function getLocalizedField(obj, field, lang) {
  if (!obj) return '';
  const fallbackLang = getDefaultLang();
  if (obj.i18n) {
    const val = obj.i18n[lang]?.[field] ?? obj.i18n[fallbackLang]?.[field];
    if (val !== undefined && val !== '') return val;
    const anyLang = Object.values(obj.i18n).find((v) => v && v[field]);
    if (anyLang) return anyLang[field];
  }
  if (obj[field] && typeof obj[field] === 'object') {
    const val = obj[field][lang] ?? obj[field][fallbackLang];
    if (val !== undefined && val !== '') return val;
    const anyVal = Object.values(obj[field]).find((v) => v);
    if (anyVal) return anyVal;
  }
  const cap = lang.charAt(0).toUpperCase() + lang.slice(1);
  if (obj[`${field}${cap}`]) return obj[`${field}${cap}`];
  return obj[field] || '';
}

export function getCategoryLabel(categoryId, lang) {
  const cat = categories.find((c) => c.id === categoryId);
  if (!cat) return categoryId || '';
  return getLocalizedField(cat, 'label', lang);
}

export function getTranslation(lang, key) {
  const fallbackLang = getDefaultLang();
  return translations[lang]?.[key] ?? translations[fallbackLang]?.[key] ?? '';
}
