<?php
declare(strict_types=1);

// The only file under the web root. Use the host's password-protected directory.
ini_set('display_errors', '0');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('Cross-Origin-Resource-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'");

function respond(int $code, array $body = []): never
{
    http_response_code($code);
    if ($code !== 204) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }
    exit;
}

function reject(int $code, string $message): never
{
    respond($code, ['error' => $message]);
}

// Audio elements seek and loop using byte ranges. Fall back to a full response
// for unsupported range formats or multiple ranges.
function audioFile(string $file, string $method): never
{
    $size = filesize($file);
    $start = 0;
    $end = $size - 1;
    header('Accept-Ranges: bytes');
    if ($method === 'GET' && !isset($_SERVER['HTTP_IF_RANGE'])
        && preg_match('/^bytes=(\d*)-(\d*)$/D', $_SERVER['HTTP_RANGE'] ?? '', $match)
        && ($match[1] !== '' || $match[2] !== '')) {
        if ($match[1] === '') {
            $start = max(0, $size - (int)$match[2]);
        } else {
            $start = (int)$match[1];
            if ($match[2] !== '') $end = min($end, (int)$match[2]);
        }
        if ($start > $end) {
            header("Content-Range: bytes */$size");
            reject(416, 'Range unavailable');
        }
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
    $length = $end - $start + 1;
    header('Content-Length: ' . $length);
    if ($method === 'GET') {
        $stream = fopen($file, 'rb');
        stream_copy_to_stream($stream, fopen('php://output', 'wb'), $length, $start);
        fclose($stream);
    }
    exit;
}

set_exception_handler(static function (Throwable $error): void {
    // Avoid leaking server paths, credentials, SQL or ride information.
    error_log('Ride server: ' . get_class($error) . ' (' . $error->getCode() . ')');
    if (!headers_sent()) reject(500, 'Server error. Check the private configuration and error log.');
    exit;
});

if (strtolower($_SERVER['HTTPS'] ?? '') !== 'on' && ($_SERVER['HTTPS'] ?? '') !== '1') {
    reject(403, 'HTTPS required');
}
$user = $_SERVER['REMOTE_USER'] ?? $_SERVER['REDIRECT_REMOTE_USER'] ?? '';
if ($user === '') reject(403, 'Enable directory password protection first');

// For nonstandard hosting layouts change this one line to the private absolute path.
$root = dirname($_SERVER['DOCUMENT_ROOT']) . '/ride-on-quest';
$private = $root . '/php-server/private';
if (!is_file($private . '/config.php')) reject(503, 'Private configuration missing');
$config = require $private . '/config.php';
if ($user !== $config['user']) reject(403, 'Access denied');

$origin = $config['origin'];
$method = $_SERVER['REQUEST_METHOD'];
$read = in_array($method, ['GET', 'HEAD'], true);
if ($origin !== 'https://' . ($_SERVER['HTTP_HOST'] ?? '')
    || (isset($_SERVER['HTTP_ORIGIN']) && $_SERVER['HTTP_ORIGIN'] !== $origin)
    || (!$read && ($_SERVER['HTTP_ORIGIN'] ?? '') !== $origin)
    || (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site' && ($_SERVER['HTTP_SEC_FETCH_MODE'] ?? '') !== 'navigate')) {
    reject(403, 'Same origin required');
}

// Read the original path so an optional rewrite for PHP-FPM works without PATH_INFO.
$uri = explode('?', $_SERVER['REQUEST_URI'], 2)[0];
$path = explode('/index.php/', $uri, 2)[1] ?? '';
if ($read && $path === '') {
    header('Location: ' . (str_ends_with($uri, '/index.php/') ? '' : 'index.php/') . 'renderer/index.html', true, 302);
    exit;
}
if ($read && $path === 'renderer/index.html') {
    $html = file_get_contents($root . '/play/renderer/index.html');
    $entry = '<script src="app.js"></script>';
    if (!$html || !str_contains($html, $entry)) reject(503, 'Check the browser client version');
    $html = preg_replace('~<script[^>]*src="https://www\.googletagmanager\.com/[^"]+"[^>]*></script>~', '', $html);
    header('Content-Type: text/html; charset=utf-8');
    echo str_replace($entry, '<script src="../hosted.js"></script>' . $entry, $html);
    exit;
}
if ($read && $path === 'hosted.js') {
    header('Content-Type: text/javascript; charset=utf-8');
    readfile($private . '/hosted.js');
    exit;
}
if ($read && preg_match('~^(?:renderer|assets)/[a-zA-Z0-9_./-]+$~D', $path)) {
    $types = [
        'js' => 'text/javascript; charset=utf-8', 'css' => 'text/css; charset=utf-8',
        'json' => 'application/json', 'ttf' => 'font/ttf', 'webp' => 'image/webp',
        'jpg' => 'image/jpeg', 'png' => 'image/png', 'webm' => 'audio/webm',
    ];
    $type = $types[pathinfo($path, PATHINFO_EXTENSION)] ?? null;
    $play = realpath($root . '/play');
    $file = realpath($play . '/' . $path);
    if (!$play || !$type || str_contains($path, '/.') || !$file || !str_starts_with($file, $play . '/') || !is_file($file)) {
        reject(404, 'File not found');
    }
    header('Content-Type: ' . $type);
    header('Cache-Control: private, max-age=3600');
    if ($type === 'audio/webm') audioFile($file, $method);
    if ($method !== 'HEAD') readfile($file);
    exit;
}

require $private . '/api.php';
