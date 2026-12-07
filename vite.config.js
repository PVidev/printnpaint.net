import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { defineConfig } from 'vite';

const ROOT_DIR = process.cwd();
const SRC_DATA_FILE = path.join(ROOT_DIR, 'src', 'site-data.json');
const PUBLIC_DATA_FILE = path.join(ROOT_DIR, 'public', 'data', 'site-data.json');
const ASSETS_DIR = path.join(ROOT_DIR, 'public', 'assets');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const BACKUP_DIR = path.join(ROOT_DIR, '.admin-backups');

const SITE_BASE_URL = 'https://printnpaint.net';

const ADMIN_USERS = {
  pvidev: {
    salt: 'pnp2026salt91',
    hash: 'da16e92daf502cc180e2e070bac0d38baed89bebb1034f042f34939a9849057b'
  },
  hristo: {
    salt: 'pnp2026hristo95',
    hash: 'faf20d1e9d097526050cb54e981c8979eade9cffed36044a9a12fe671d350530'
  }
};

const ALLOWED_IMG_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif', '.avif']);
const devSessions = new Map();

const CYRILLIC_MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch',
  ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya'
};

function sanitizeFilename(originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const base = path.basename(originalName, path.extname(originalName)).toLowerCase();
  let transliterated = '';
  for (const ch of base) {
    transliterated += CYRILLIC_MAP[ch] ?? ch;
  }
  const clean = transliterated
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'image';
  return `${clean}${ext}`;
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

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getLocField(obj, field, lang, defLang) {
  if (!obj) return '';
  if (obj.i18n) {
    const v = obj.i18n[lang]?.[field] ?? obj.i18n[defLang]?.[field];
    if (v) return String(v);
  }
  if (obj[field] && typeof obj[field] === 'object') {
    const v = obj[field][lang] ?? obj[field][defLang];
    if (v) return String(v);
  }
  return typeof obj[field] === 'string' ? obj[field] : '';
}

function regenerateSitemapAndLlms(data) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const languages = Array.isArray(data.languages) && data.languages.length
      ? data.languages
      : [{ code: 'bg', isDefault: true }];
    const defLang = languages.find((l) => l.isDefault)?.code || languages[0].code || 'bg';

    const alternates = languages
      .filter((l) => l && l.code)
      .map((l) => ({
        code: l.code,
        href: l.code === defLang
          ? `${SITE_BASE_URL}/`
          : `${SITE_BASE_URL}/?lang=${encodeURIComponent(l.code)}`
      }));

    // Image sitemap entries for catalog models (modern Google spec uses <image:loc> only)
    let imagesXml = '';
    const seen = new Set();
    for (const item of data.catalogData || []) {
      const cover = String(item.cover || '');
      if (!cover || seen.has(cover)) continue;
      seen.add(cover);
      const abs = cover.startsWith('http') ? cover : `${SITE_BASE_URL}/${cover.replace(/^\/+/, '')}`;
      imagesXml += `    <image:image>\n`;
      imagesXml += `      <image:loc>${escapeXml(abs)}</image:loc>\n`;
      imagesXml += `    </image:image>\n`;
    }

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n`;
    xml += `        xmlns:xhtml="http://www.w3.org/1999/xhtml"\n`;
    xml += `        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;

    for (const alt of alternates) {
      const isPrimary = alt.code === defLang;
      xml += `  <url>\n`;
      xml += `    <loc>${escapeXml(alt.href)}</loc>\n`;
      xml += `    <lastmod>${today}</lastmod>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`;
      xml += `    <priority>${isPrimary ? '1.0' : '0.9'}</priority>\n`;
      for (const linkAlt of alternates) {
        xml += `    <xhtml:link rel="alternate" hreflang="${escapeXml(linkAlt.code)}" href="${escapeXml(linkAlt.href)}" />\n`;
      }
      xml += `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(SITE_BASE_URL + '/')}" />\n`;
      if (isPrimary && imagesXml) {
        xml += imagesXml;
      }
      xml += `  </url>\n`;
    }
    xml += `</urlset>\n`;

    fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), xml, 'utf8');

    // Generate /llms.txt for AI Agents & PageSpeed Agentic Browsing
    const cfg = data.siteConfig || {};
    const siteName = cfg.name || 'Print & Paint';
    const email = cfg.email || 'contact@printnpaint.net';
    const seoEn = cfg.seo?.en?.description || cfg.seo?.[defLang]?.description || '3D Printing, Hand Painting & Custom Art Studio in Sofia, Bulgaria.';

    let llms = `# ${siteName}\n\n`;
    llms += `> ${seoEn}\n\n`;
    llms += `Last updated: ${today}\n\n`;
    llms += `## Key Pages\n\n`;
    llms += `- [Homepage (Bulgarian)](${SITE_BASE_URL}/): Main portfolio, catalog, services, workshop workflow, and custom order form.\n`;
    for (const alt of alternates) {
      if (alt.code !== defLang) {
        llms += `- [Version (${alt.code.toUpperCase()})](${alt.href}): Localized storefront and catalog.\n`;
      }
    }
    llms += `- [Structured Catalog Data (JSON)](${SITE_BASE_URL}/data/site-data.json): Complete machine-readable catalog, categories, services, and multilingual translations.\n`;
    llms += `- [XML Sitemap](${SITE_BASE_URL}/sitemap.xml): Canonical URLs and catalog image index.\n\n`;

    llms += `## Services\n\n`;
    for (const srv of data.servicesData || []) {
      const t = getLocField(srv, 'title', 'en', defLang);
      const d = getLocField(srv, 'desc', 'en', defLang);
      llms += `- **${t}**: ${d}\n`;
    }

    llms += `\n## Featured Catalog\n\n`;
    for (const item of data.catalogData || []) {
      const code = item.codeId || '';
      const id = item.id || code;
      const name = getLocField(item, 'name', 'en', defLang);
      const scale = item.scale || '';
      const tech = item.tech || '';
      llms += `- [${code} — ${name}](${SITE_BASE_URL}/#figure:${id}): Scale ${scale}; Tech: ${tech}.\n`;
    }

    llms += `\n## Contact & Custom Orders\n\n`;
    llms += `- [Order Request Form](${SITE_BASE_URL}/#contact): Request a quote by Reference ID (e.g. PNP-001) or custom idea with STL/OBJ/image attachments.\n`;
    llms += `- Email: ${email}\n`;
    for (const m of data.teamData || []) {
      const mName = getLocField(m, 'name', 'en', defLang);
      const mRole = getLocField(m, 'role', 'en', defLang);
      llms += `- ${mName} (${mRole}): ${m.phone || ''}\n`;
    }

    fs.writeFileSync(path.join(PUBLIC_DIR, 'llms.txt'), llms, 'utf8');
  } catch {
    // Non-fatal
  }
}

function verifyCredentials(username, password) {
  const inputUser = String(username || '').trim();
  for (const [u, creds] of Object.entries(ADMIN_USERS)) {
    const a = Buffer.from(inputUser, 'utf8');
    const b = Buffer.from(u, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const derived = crypto.scryptSync(String(password || ''), creds.salt, 32);
      const expected = Buffer.from(creds.hash, 'hex');
      if (derived.length === expected.length && crypto.timingSafeEqual(derived, expected)) {
        return u;
      }
      return null;
    }
  }
  return null;
}

function parseCookies(req) {
  const map = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return map;
}

function getDevSession(req) {
  const cookies = parseCookies(req);
  const sid = cookies.PNP_ADMIN_SID;
  if (!sid) return null;
  const sess = devSessions.get(sid);
  if (!sess) return null;
  if (Date.now() > sess.expiresAt) {
    devSessions.delete(sid);
    return null;
  }
  return { sid, ...sess };
}

function readJsonBody(req, maxBytes = 30 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Файлът е твърде голям (макс 30MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Невалиден JSON формат.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function readCurrentDataFile() {
  const target = fs.existsSync(PUBLIC_DATA_FILE) ? PUBLIC_DATA_FILE : SRC_DATA_FILE;
  return JSON.parse(fs.readFileSync(target, 'utf8'));
}

function listMediaFiles() {
  const results = [];
  if (fs.existsSync(ASSETS_DIR)) {
    for (const file of fs.readdirSync(ASSETS_DIR)) {
      const ext = path.extname(file).toLowerCase();
      if (!ALLOWED_IMG_EXTS.has(ext)) continue;
      const fullPath = path.join(ASSETS_DIR, file);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      results.push({ name: file, path: `/assets/${file}`, folder: 'assets', size: stat.size, mtime: stat.mtimeMs });
    }
  }
  if (fs.existsSync(PUBLIC_DIR)) {
    for (const file of fs.readdirSync(PUBLIC_DIR)) {
      const ext = path.extname(file).toLowerCase();
      if (!ALLOWED_IMG_EXTS.has(ext)) continue;
      const fullPath = path.join(PUBLIC_DIR, file);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      results.push({ name: file, path: `/${file}`, folder: 'root', size: stat.size, mtime: stat.mtimeMs });
    }
  }
  return results.sort((a, b) => b.mtime - a.mtime);
}

function saveBackup() {
  try {
    const src = fs.existsSync(PUBLIC_DATA_FILE) ? PUBLIC_DATA_FILE : SRC_DATA_FILE;
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(src, path.join(BACKUP_DIR, `site-data-${stamp}.json`));
    const all = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('site-data-') && f.endsWith('.json')).sort();
    while (all.length > 15) fs.unlinkSync(path.join(BACKUP_DIR, all.shift()));
  } catch {
    // Non-fatal
  }
}

function escapeHtmlAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function requireDevAuth(req, res, checkCsrf = false) {
  const sess = getDevSession(req);
  if (!sess) {
    sendJson(res, 401, { ok: false, error: 'Необходим е вход в админ панела.' });
    return null;
  }
  if (checkCsrf) {
    const token = String(req.headers['x-csrf-token'] || '');
    if (!token || token !== sess.csrf) {
      sendJson(res, 403, { ok: false, error: 'Невалиден CSRF токен. Презаредете страницата.' });
      return null;
    }
  }
  return sess;
}

function adminStudioPlugin() {
  return {
    name: 'printnpaint-admin-studio',

    // Auto-regenerate sitemap.xml and llms.txt on every production build
    buildStart() {
      try {
        regenerateSitemapAndLlms(readCurrentDataFile());
      } catch {
        // Non-fatal
      }
    },

    // Sync default SEO meta & logo-based favicon into index.html (dev + production build)
    transformIndexHtml(html) {
      try {
        const data = readCurrentDataFile();
        const defLang = (data.languages || []).find((l) => l.isDefault)?.code || 'bg';
        const seo = data.siteConfig?.seo?.[defLang];
        const logo = data.siteConfig?.logo || '/logo.svg';
        const logoMime = getMimeForImage(logo);

        let out = html.replace(/<html lang="[^"]*"/, `<html lang="${escapeHtmlAttr(defLang)}"`);
        if (seo?.title) {
          out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtmlAttr(seo.title)}</title>`);
          out = out.replace(/<meta property="og:title" content="[^"]*"/, `<meta property="og:title" content="${escapeHtmlAttr(seo.title)}"`);
        }
        if (seo?.description) {
          out = out.replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${escapeHtmlAttr(seo.description)}"`);
          out = out.replace(/<meta property="og:description" content="[^"]*"/, `<meta property="og:description" content="${escapeHtmlAttr(seo.description)}"`);
        }
        out = out.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="${escapeHtmlAttr(logoMime)}" href="${escapeHtmlAttr(logo)}" />`);
        out = out.replace(/<link rel="apple-touch-icon"[^>]*>/, `<link rel="apple-touch-icon" href="${escapeHtmlAttr(logo)}" />`);
        return out;
      } catch {
        return html;
      }
    },

    // Dev server parity for /admin/ and /admin/handler.php
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const urlObj = new URL(req.url, 'http://localhost');
        const pathname = urlObj.pathname;

        if (pathname === '/admin') {
          res.statusCode = 302;
          res.setHeader('Location', '/admin/');
          res.end();
          return;
        }
        if (pathname === '/admin/') {
          const adminHtml = path.join(PUBLIC_DIR, 'admin', 'index.html');
          if (fs.existsSync(adminHtml)) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(fs.readFileSync(adminHtml, 'utf8'));
            return;
          }
        }

        if (pathname !== '/admin/handler.php') {
          return next();
        }

        const action = urlObj.searchParams.get('action') || '';
        const method = req.method || 'GET';

        if (action === 'me' && method === 'GET') {
          const sess = getDevSession(req);
          if (sess) {
            sendJson(res, 200, { ok: true, authenticated: true, username: sess.user, csrf: sess.csrf, mode: 'vite-dev' });
          } else {
            sendJson(res, 200, { ok: true, authenticated: false, mode: 'vite-dev' });
          }
          return;
        }

        if (action === 'login' && method === 'POST') {
          try {
            const body = await readJsonBody(req);
            const matchedUser = verifyCredentials(body.username, body.password);
            if (!matchedUser) {
              await new Promise((r) => setTimeout(r, 350));
              sendJson(res, 401, { ok: false, error: 'Грешно потребителско име или парола.' });
              return;
            }
            const sid = crypto.randomBytes(24).toString('hex');
            const csrf = crypto.randomBytes(24).toString('hex');
            devSessions.set(sid, { user: matchedUser, csrf, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
            res.setHeader('Set-Cookie', `PNP_ADMIN_SID=${sid}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200`);
            sendJson(res, 200, { ok: true, authenticated: true, username: matchedUser, csrf, mode: 'vite-dev' });
          } catch (err) {
            sendJson(res, 400, { ok: false, error: err.message });
          }
          return;
        }

        if (action === 'logout' && method === 'POST') {
          const sess = getDevSession(req);
          if (sess) devSessions.delete(sess.sid);
          res.setHeader('Set-Cookie', 'PNP_ADMIN_SID=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
          sendJson(res, 200, { ok: true });
          return;
        }

        if (action === 'data' && method === 'GET') {
          if (!requireDevAuth(req, res, false)) return;
          try {
            sendJson(res, 200, { ok: true, data: readCurrentDataFile() });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err.message });
          }
          return;
        }

        if (action === 'save' && method === 'POST') {
          if (!requireDevAuth(req, res, true)) return;
          try {
            const body = await readJsonBody(req);
            if (!body || typeof body !== 'object' || !Array.isArray(body.catalogData)) {
              sendJson(res, 400, { ok: false, error: 'Невалидна структура на данните.' });
              return;
            }
            saveBackup();
            const serialized = JSON.stringify(body, null, 2) + '\n';
            fs.mkdirSync(path.dirname(PUBLIC_DATA_FILE), { recursive: true });
            fs.writeFileSync(PUBLIC_DATA_FILE, serialized, 'utf8');
            fs.writeFileSync(SRC_DATA_FILE, serialized, 'utf8');
            regenerateSitemapAndLlms(body);
            sendJson(res, 200, { ok: true, savedAt: new Date().toISOString() });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err.message });
          }
          return;
        }

        if (action === 'media' && method === 'GET') {
          if (!requireDevAuth(req, res, false)) return;
          try {
            sendJson(res, 200, { ok: true, files: listMediaFiles() });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err.message });
          }
          return;
        }

        if (action === 'upload' && method === 'POST') {
          if (!requireDevAuth(req, res, true)) return;
          try {
            const body = await readJsonBody(req);
            const { filename, dataBase64, overwrite } = body;
            if (!filename || !dataBase64) {
              sendJson(res, 400, { ok: false, error: 'Липсва име на файл или съдържание.' });
              return;
            }
            const ext = path.extname(filename).toLowerCase();
            if (!ALLOWED_IMG_EXTS.has(ext)) {
              sendJson(res, 400, { ok: false, error: `Неподдържан формат (${ext}). Позволени: JPG, PNG, WEBP, SVG, GIF, AVIF.` });
              return;
            }
            const pureBase64 = dataBase64.includes(',') ? dataBase64.split(',').pop() : dataBase64;
            const buffer = Buffer.from(pureBase64, 'base64');
            if (buffer.includes('<?php') || buffer.includes('<?=')) {
              sendJson(res, 400, { ok: false, error: 'Недопустимо съдържание във файла.' });
              return;
            }
            fs.mkdirSync(ASSETS_DIR, { recursive: true });
            let safeName = sanitizeFilename(filename);
            if (!overwrite) {
              const base = path.basename(safeName, ext);
              let counter = 1;
              while (fs.existsSync(path.join(ASSETS_DIR, safeName))) {
                safeName = `${base}-${counter}${ext}`;
                counter++;
              }
            }
            fs.writeFileSync(path.join(ASSETS_DIR, safeName), buffer);
            sendJson(res, 200, {
              ok: true,
              file: { name: safeName, path: `/assets/${safeName}`, folder: 'assets', size: buffer.length, mtime: Date.now() }
            });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err.message });
          }
          return;
        }

        if (action === 'delete_media' && (method === 'POST' || method === 'DELETE')) {
          if (!requireDevAuth(req, res, true)) return;
          try {
            const body = method === 'POST' ? await readJsonBody(req) : {};
            const name = urlObj.searchParams.get('name') || body.name || '';
            if (!name) {
              sendJson(res, 400, { ok: false, error: 'Липсва параметър name.' });
              return;
            }
            const safeName = path.basename(name);
            const ext = path.extname(safeName).toLowerCase();
            if (!ALLOWED_IMG_EXTS.has(ext)) {
              sendJson(res, 400, { ok: false, error: 'Може да се трият само изображения.' });
              return;
            }
            const target = path.join(ASSETS_DIR, safeName);
            if (!fs.existsSync(target)) {
              sendJson(res, 404, { ok: false, error: 'Файлът не е намерен в public/assets/.' });
              return;
            }
            fs.unlinkSync(target);
            sendJson(res, 200, { ok: true, deleted: safeName });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err.message });
          }
          return;
        }

        if (action === 'build' && method === 'POST') {
          if (!requireDevAuth(req, res, true)) return;
          exec('npm run build', { cwd: ROOT_DIR, maxBuffer: 5 * 1024 * 1024 }, (err, stdout, stderr) => {
            if (err) {
              sendJson(res, 500, { ok: false, error: 'Грешка при build.', output: (stdout + '\n' + stderr).trim() });
              return;
            }
            sendJson(res, 200, { ok: true, distPath: path.join(ROOT_DIR, 'dist'), output: (stdout + '\n' + stderr).trim() });
          });
          return;
        }

        sendJson(res, 404, { ok: false, error: 'Непозната заявка.' });
      });
    }
  };
}

export default defineConfig({
  plugins: [adminStudioPlugin()],
  server: {
    port: 5173,
    strictPort: false
  }
});
