<?php
/**
 * Print & Paint — Admin Studio PHP Handler (Zero-Database JSON + Media Storage)
 * Lives inside /admin/handler.php so no /api/ folder is needed.
 * Automatically regenerates /sitemap.xml and /llms.txt on every save.
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

// Admin credentials (passwords stored as bcrypt hashes)
const ADMIN_USERS = [
    'pvidev' => '$2y$10$JD.ochRThSaNF/dl.hMBG.g4dp30T410Fk8FdtBWA4vNv/U2SvrJy',
    'hristo' => '$2y$10$fzUHQUMNHbKSx32EXl04y.E7rhnFLNTZSy6w1Z0ICLRb9u4WODQo.',
];

const SITE_BASE_URL = 'https://printnpaint.net';
const ALLOWED_IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif', 'avif'];
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

// Secure session settings
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443)
    || (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');

session_name('PNP_ADMIN_SID');
session_set_cookie_params([
    'lifetime' => 60 * 60 * 12,
    'path'     => '/',
    'secure'   => $isHttps,
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

$webRoot   = dirname(__DIR__);
$dataDir   = $webRoot . DIRECTORY_SEPARATOR . 'data';
$dataFile  = $dataDir . DIRECTORY_SEPARATOR . 'site-data.json';
$backupDir = $dataDir . DIRECTORY_SEPARATOR . 'backups';
$assetsDir = $webRoot . DIRECTORY_SEPARATOR . 'assets';

function sendJson(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function readJsonInput(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        sendJson(400, ['ok' => false, 'error' => 'Невалиден JSON формат.']);
    }
    return $decoded;
}

function isAuthenticated(): bool {
    return !empty($_SESSION['pnp_auth']) && $_SESSION['pnp_auth'] === true && !empty($_SESSION['pnp_user']);
}

function ensureCsrf(): string {
    if (empty($_SESSION['pnp_csrf'])) {
        $_SESSION['pnp_csrf'] = bin2hex(random_bytes(24));
    }
    return $_SESSION['pnp_csrf'];
}

function requireAuth(bool $checkCsrf = false): void {
    if (!isAuthenticated()) {
        sendJson(401, ['ok' => false, 'error' => 'Необходим е вход в админ панела.']);
    }
    if ($checkCsrf) {
        $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        $sessionToken = $_SESSION['pnp_csrf'] ?? '';
        if ($sessionToken === '' || !hash_equals($sessionToken, $headerToken)) {
            sendJson(403, ['ok' => false, 'error' => 'Невалиден CSRF токен. Презаредете страницата.']);
        }
    }
}

function xmlEsc(string $s): string {
    return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function getLocField(array $obj, string $field, string $lang, string $defLang): string {
    if (isset($obj['i18n']) && is_array($obj['i18n'])) {
        $v = $obj['i18n'][$lang][$field] ?? $obj['i18n'][$defLang][$field] ?? '';
        if ($v !== '') return (string)$v;
    }
    if (isset($obj[$field]) && is_array($obj[$field])) {
        $v = $obj[$field][$lang] ?? $obj[$field][$defLang] ?? '';
        if ($v !== '') return (string)$v;
    }
    return is_string($obj[$field] ?? null) ? $obj[$field] : '';
}

function regenerateSitemapAndLlms(array $data, string $webRoot): void {
    $today = gmdate('Y-m-d');
    $languages = is_array($data['languages'] ?? null) ? $data['languages'] : [['code' => 'bg', 'isDefault' => true]];
    $defLang = 'bg';
    foreach ($languages as $l) {
        if (!empty($l['isDefault']) && !empty($l['code'])) {
            $defLang = (string)$l['code'];
            break;
        }
    }

    // Build hreflang alternate links
    $alternates = [];
    foreach ($languages as $l) {
        $code = (string)($l['code'] ?? '');
        if ($code === '') continue;
        $href = $code === $defLang ? SITE_BASE_URL . '/' : SITE_BASE_URL . '/?lang=' . rawurlencode($code);
        $alternates[] = ['code' => $code, 'href' => $href];
    }

    // Collect unique catalog images for Google Image Sitemap (modern spec uses <image:loc> only)
    $imagesXml = '';
    $seenImages = [];
    foreach (($data['catalogData'] ?? []) as $item) {
        if (!is_array($item)) continue;
        $cover = (string)($item['cover'] ?? '');
        if ($cover !== '' && !isset($seenImages[$cover])) {
            $seenImages[$cover] = true;
            $abs = str_starts_with($cover, 'http') ? $cover : SITE_BASE_URL . '/' . ltrim($cover, '/');
            $imagesXml .= "    <image:image>\n";
            $imagesXml .= '      <image:loc>' . xmlEsc($abs) . "</image:loc>\n";
            $imagesXml .= "    </image:image>\n";
        }
    }

    // Generate clean, spec-compliant sitemap.xml with XSL styling for human browser viewing
    $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
    $xml .= "<?xml-stylesheet type=\"text/xsl\" href=\"/sitemap.xsl\"?>\n";
    $xml .= "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\"\n";
    $xml .= "        xmlns:xhtml=\"http://www.w3.org/1999/xhtml\"\n";
    $xml .= "        xmlns:image=\"http://www.google.com/schemas/sitemap-image/1.1\">\n";

    foreach ($alternates as $idx => $alt) {
        $isPrimary = ($alt['code'] === $defLang);
        $xml .= "  <url>\n";
        $xml .= '    <loc>' . xmlEsc($alt['href']) . "</loc>\n";
        $xml .= "    <lastmod>{$today}</lastmod>\n";
        $xml .= "    <changefreq>weekly</changefreq>\n";
        $xml .= '    <priority>' . ($isPrimary ? '1.0' : '0.9') . "</priority>\n";
        foreach ($alternates as $linkAlt) {
            $xml .= '    <xhtml:link rel="alternate" hreflang="' . xmlEsc($linkAlt['code']) . '" href="' . xmlEsc($linkAlt['href']) . "\" />\n";
        }
        $xml .= '    <xhtml:link rel="alternate" hreflang="x-default" href="' . xmlEsc(SITE_BASE_URL . '/') . "\" />\n";
        if ($isPrimary && $imagesXml !== '') {
            $xml .= $imagesXml;
        }
        $xml .= "  </url>\n";
    }
    $xml .= "</urlset>\n";

    @file_put_contents($webRoot . DIRECTORY_SEPARATOR . 'sitemap.xml', $xml, LOCK_EX);

    // Generate /llms.txt for AI Agents & PageSpeed Agentic Browsing
    $cfg = is_array($data['siteConfig'] ?? null) ? $data['siteConfig'] : [];
    $siteName = (string)($cfg['name'] ?? 'Print & Paint');
    $email = (string)($cfg['email'] ?? 'contact@printnpaint.net');
    $seoEn = $cfg['seo']['en']['description'] ?? $cfg['seo'][$defLang]['description'] ?? '3D Printing, Hand Painting & Custom Art Studio in Sofia, Bulgaria.';

    $llms = "# {$siteName}\n\n";
    $llms .= "> {$seoEn}\n\n";
    $llms .= "Last updated: {$today}\n\n";
    $llms .= "## Key Pages\n\n";
    $llms .= "- [Homepage (Bulgarian)](" . SITE_BASE_URL . "/): Main portfolio, catalog, services, workshop workflow, and custom order form.\n";
    foreach ($alternates as $alt) {
        if ($alt['code'] !== $defLang) {
            $llms .= "- [Version (" . strtoupper($alt['code']) . ")](" . $alt['href'] . "): Localized storefront and catalog.\n";
        }
    }
    $llms .= "- [Structured Catalog Data (JSON)](" . SITE_BASE_URL . "/data/site-data.json): Complete machine-readable catalog, categories, services, and multilingual translations.\n";
    $llms .= "- [XML Sitemap](" . SITE_BASE_URL . "/sitemap.xml): Canonical URLs and catalog image index.\n\n";

    $llms .= "## Services\n\n";
    foreach (($data['servicesData'] ?? []) as $srv) {
        if (!is_array($srv)) continue;
        $t = getLocField($srv, 'title', 'en', $defLang);
        $d = getLocField($srv, 'desc', 'en', $defLang);
        $llms .= "- **{$t}**: {$d}\n";
    }

    $llms .= "\n## Featured Catalog\n\n";
    foreach (($data['catalogData'] ?? []) as $item) {
        if (!is_array($item)) continue;
        $code = (string)($item['codeId'] ?? '');
        $id = (string)($item['id'] ?? $code);
        $name = getLocField($item, 'name', 'en', $defLang);
        $scale = (string)($item['scale'] ?? '');
        $tech = (string)($item['tech'] ?? '');
        $llms .= "- [{$code} — {$name}](" . SITE_BASE_URL . "/#figure:{$id}): Scale {$scale}; Tech: {$tech}.\n";
    }

    $llms .= "\n## Contact & Custom Orders\n\n";
    $llms .= "- [Order Request Form](" . SITE_BASE_URL . "/#contact): Request a quote by Reference ID (e.g. PNP-001) or custom idea with STL/OBJ/image attachments.\n";
    $llms .= "- Email: {$email}\n";
    foreach (($data['teamData'] ?? []) as $m) {
        if (!is_array($m)) continue;
        $mName = getLocField($m, 'name', 'en', $defLang);
        $mRole = getLocField($m, 'role', 'en', $defLang);
        $mPhone = (string)($m['phone'] ?? '');
        $llms .= "- {$mName} ({$mRole}): {$mPhone}\n";
    }

    @file_put_contents($webRoot . DIRECTORY_SEPARATOR . 'llms.txt', $llms, LOCK_EX);
}

function sanitizeFilename(string $originalName): string {
    $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
    $base = mb_strtolower(pathinfo($originalName, PATHINFO_FILENAME), 'UTF-8');

    $cyrillic = [
        'а'=>'a','б'=>'b','в'=>'v','г'=>'g','д'=>'d','е'=>'e','ж'=>'zh','з'=>'z',
        'и'=>'i','й'=>'y','к'=>'k','л'=>'l','м'=>'m','н'=>'n','о'=>'o','п'=>'p',
        'р'=>'r','с'=>'s','т'=>'t','у'=>'u','ф'=>'f','х'=>'h','ц'=>'ts','ч'=>'ch',
        'ш'=>'sh','щ'=>'sht','ъ'=>'a','ь'=>'y','ю'=>'yu','я'=>'ya'
    ];
    $base = strtr($base, $cyrillic);
    $clean = preg_replace('/[^a-z0-9_-]+/', '-', $base);
    $clean = trim(preg_replace('/-+/', '-', (string)$clean), '-');
    if ($clean === '') {
        $clean = 'image';
    }
    return $clean . '.' . $ext;
}

function listMediaFiles(string $assetsDir, string $webRoot): array {
    $results = [];

    if (is_dir($assetsDir)) {
        foreach (scandir($assetsDir) as $file) {
            if ($file === '.' || $file === '..') continue;
            $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
            if (!in_array($ext, ALLOWED_IMAGE_EXTS, true)) continue;
            $full = $assetsDir . DIRECTORY_SEPARATOR . $file;
            if (!is_file($full)) continue;
            $results[] = [
                'name'   => $file,
                'path'   => '/assets/' . $file,
                'folder' => 'assets',
                'size'   => filesize($full),
                'mtime'  => filemtime($full) * 1000,
            ];
        }
    }

    if (is_dir($webRoot)) {
        foreach (scandir($webRoot) as $file) {
            if ($file === '.' || $file === '..') continue;
            $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
            if (!in_array($ext, ALLOWED_IMAGE_EXTS, true)) continue;
            $full = $webRoot . DIRECTORY_SEPARATOR . $file;
            if (!is_file($full)) continue;
            $results[] = [
                'name'   => $file,
                'path'   => '/' . $file,
                'folder' => 'root',
                'size'   => filesize($full),
                'mtime'  => filemtime($full) * 1000,
            ];
        }
    }

    usort($results, fn($a, $b) => $b['mtime'] <=> $a['mtime']);
    return $results;
}

function saveBackup(string $dataFile, string $backupDir): void {
    if (!is_file($dataFile)) return;
    if (!is_dir($backupDir)) {
        @mkdir($backupDir, 0755, true);
    }
    $htaccess = $backupDir . DIRECTORY_SEPARATOR . '.htaccess';
    if (!is_file($htaccess)) {
        @file_put_contents($htaccess, "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
    }
    $stamp = gmdate('Y-m-d_H-i-s');
    @copy($dataFile, $backupDir . DIRECTORY_SEPARATOR . "site-data-{$stamp}.json");

    $backups = glob($backupDir . DIRECTORY_SEPARATOR . 'site-data-*.json') ?: [];
    sort($backups);
    while (count($backups) > 15) {
        $oldest = array_shift($backups);
        if ($oldest) @unlink($oldest);
    }
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// 1. Session status check
if ($action === 'me' && $method === 'GET') {
    if (isAuthenticated()) {
        sendJson(200, [
            'ok'            => true,
            'authenticated' => true,
            'username'      => $_SESSION['pnp_user'],
            'csrf'          => ensureCsrf(),
            'mode'          => 'php',
        ]);
    }
    sendJson(200, [
        'ok'            => true,
        'authenticated' => false,
        'mode'          => 'php',
    ]);
}

// 2. Login
if ($action === 'login' && $method === 'POST') {
    $body = readJsonInput();
    $username = trim((string)($body['username'] ?? ''));
    $password = (string)($body['password'] ?? '');

    $matchedUser = null;
    $matchedHash = null;
    foreach (ADMIN_USERS as $u => $h) {
        if (hash_equals($u, $username)) {
            $matchedUser = $u;
            $matchedHash = $h;
            break;
        }
    }

    $passOk = $matchedHash !== null && password_verify($password, $matchedHash);

    if ($matchedUser === null || !$passOk) {
        usleep(400000);
        sendJson(401, ['ok' => false, 'error' => 'Грешно потребителско име или парола.']);
    }

    session_regenerate_id(true);
    $_SESSION['pnp_auth'] = true;
    $_SESSION['pnp_user'] = $matchedUser;
    $csrf = bin2hex(random_bytes(24));
    $_SESSION['pnp_csrf'] = $csrf;

    sendJson(200, [
        'ok'            => true,
        'authenticated' => true,
        'username'      => $matchedUser,
        'csrf'          => $csrf,
        'mode'          => 'php',
    ]);
}

// 3. Logout
if ($action === 'logout' && $method === 'POST') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
    }
    session_destroy();
    sendJson(200, ['ok' => true]);
}

// 4. Get site data
if ($action === 'data' && $method === 'GET') {
    requireAuth(false);
    if (!is_file($dataFile)) {
        sendJson(404, ['ok' => false, 'error' => 'Липсва файл data/site-data.json на сървъра.']);
    }
    $raw = file_get_contents($dataFile);
    $parsed = json_decode((string)$raw, true);
    if (!is_array($parsed)) {
        sendJson(500, ['ok' => false, 'error' => 'Повреден JSON в data/site-data.json.']);
    }
    sendJson(200, ['ok' => true, 'data' => $parsed]);
}

// 5. Save site data + auto-regenerate sitemap.xml & llms.txt
if ($action === 'save' && $method === 'POST') {
    requireAuth(true);
    $body = readJsonInput();
    if (!isset($body['catalogData']) || !is_array($body['catalogData'])) {
        sendJson(400, ['ok' => false, 'error' => 'Невалидна структура на данните.']);
    }

    if (!is_dir($dataDir)) {
        @mkdir($dataDir, 0755, true);
    }
    saveBackup($dataFile, $backupDir);

    $encoded = json_encode($body, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
    $tmpFile = $dataFile . '.tmp';
    if (file_put_contents($tmpFile, $encoded, LOCK_EX) === false || !rename($tmpFile, $dataFile)) {
        sendJson(500, ['ok' => false, 'error' => 'Няма права за запис в data/site-data.json. Проверете chmod на папка data/.']);
    }

    // Auto-regenerate sitemap.xml and llms.txt with latest models & languages
    regenerateSitemapAndLlms($body, $webRoot);

    sendJson(200, ['ok' => true, 'savedAt' => gmdate('c')]);
}

// 6. List media
if ($action === 'media' && $method === 'GET') {
    requireAuth(false);
    sendJson(200, ['ok' => true, 'files' => listMediaFiles($assetsDir, $webRoot)]);
}

// 7. Upload media image
if ($action === 'upload' && $method === 'POST') {
    requireAuth(true);
    session_write_close(); // Release session lock during heavy image upload
    $body = readJsonInput();
    $filename = (string)($body['filename'] ?? '');
    $dataBase64 = (string)($body['dataBase64'] ?? '');
    $overwrite = !empty($body['overwrite']);

    if ($filename === '' || $dataBase64 === '') {
        sendJson(400, ['ok' => false, 'error' => 'Липсва файл или съдържание.']);
    }

    $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    if (!in_array($ext, ALLOWED_IMAGE_EXTS, true)) {
        sendJson(400, ['ok' => false, 'error' => "Неподдържан формат (.{$ext}). Позволени: JPG, PNG, WEBP, SVG, GIF, AVIF."]);
    }

    if (str_contains($dataBase64, ',')) {
        $parts = explode(',', $dataBase64, 2);
        $dataBase64 = $parts[1];
    }

    $binary = base64_decode($dataBase64, true);
    if ($binary === false) {
        sendJson(400, ['ok' => false, 'error' => 'Невалидни base64 данни.']);
    }
    if (strlen($binary) > MAX_UPLOAD_BYTES) {
        sendJson(400, ['ok' => false, 'error' => 'Файлът надвишава 25MB.']);
    }

    if (stripos($binary, '<?php') !== false || stripos($binary, '<?=') !== false) {
        sendJson(400, ['ok' => false, 'error' => 'Недопустимо съдържание във файла.']);
    }

    if (!is_dir($assetsDir)) {
        @mkdir($assetsDir, 0755, true);
    }

    $safeName = sanitizeFilename($filename);
    if (!$overwrite) {
        $base = pathinfo($safeName, PATHINFO_FILENAME);
        $counter = 1;
        while (file_exists($assetsDir . DIRECTORY_SEPARATOR . $safeName)) {
            $safeName = "{$base}-{$counter}.{$ext}";
            $counter++;
        }
    }

    $dest = $assetsDir . DIRECTORY_SEPARATOR . $safeName;
    if (file_put_contents($dest, $binary, LOCK_EX) === false) {
        sendJson(500, ['ok' => false, 'error' => 'Грешка при запис на снимката в assets/. Проверете правата на папката.']);
    }

    sendJson(200, [
        'ok'   => true,
        'file' => [
            'name'   => $safeName,
            'path'   => '/assets/' . $safeName,
            'folder' => 'assets',
            'size'   => strlen($binary),
            'mtime'  => time() * 1000,
        ],
    ]);
}

// 8. Delete media image
if ($action === 'delete_media' && ($method === 'POST' || $method === 'DELETE')) {
    requireAuth(true);
    $body = $method === 'POST' ? readJsonInput() : [];
    $name = (string)($_GET['name'] ?? ($body['name'] ?? ''));
    if ($name === '') {
        sendJson(400, ['ok' => false, 'error' => 'Липсва име на файл.']);
    }

    $safeName = basename($name);
    $ext = strtolower(pathinfo($safeName, PATHINFO_EXTENSION));
    if (!in_array($ext, ALLOWED_IMAGE_EXTS, true)) {
        sendJson(400, ['ok' => false, 'error' => 'Може да се трият само изображения.']);
    }

    $target = $assetsDir . DIRECTORY_SEPARATOR . $safeName;
    if (!is_file($target)) {
        sendJson(404, ['ok' => false, 'error' => 'Файлът не е намерен в assets/.']);
    }

    if (!@unlink($target)) {
        sendJson(500, ['ok' => false, 'error' => 'Неуспешно изтриване на файла.']);
    }

    sendJson(200, ['ok' => true, 'deleted' => $safeName]);
}

sendJson(404, ['ok' => false, 'error' => 'Непозната заявка.']);
