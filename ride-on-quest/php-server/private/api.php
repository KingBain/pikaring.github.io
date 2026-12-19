<?php
declare(strict_types=1);

require __DIR__ . '/records.php';
require __DIR__ . '/summaries.php';

function body(int $max = 65536): object
{
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($type !== 'application/json') reject(415, 'JSON required');
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $max) reject(413, 'Body too large');
    $raw = file_get_contents('php://input', false, null, 0, $max + 1);
    if (strlen($raw) > $max) reject(413, 'Body too large');
    $record = json_decode($raw, false, 32);
    if (!is_object($record)) reject(400, 'Expected a JSON object');
    return $record;
}

function downloadBackup(PDO $db): never
{
    // Export only the schema and a consistent snapshot of the two private tables.
    $db->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    $db->beginTransaction();
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="database.sql"');
    echo file_get_contents(__DIR__ . '/schema.sql'), "\nSTART TRANSACTION;\n";
    foreach ([
        'rq_ghosts' => 'seq,id,key_hash,created,net,course,side,laps,seconds,payload',
        'rq_rides' => 'owner_hash,start_ms,ride_month,payload',
    ] as $table => $columns) {
        $query = $db->query("SELECT $columns FROM $table");
        while ($row = $query->fetch(PDO::FETCH_ASSOC)) {
            $values = [];
            foreach ($row as $value) {
                // Hex-encode strings to avoid escaping differences across SQL modes.
                $values[] = match (true) {
                    $value === null => 'NULL',
                    is_int($value), is_float($value) => json_encode($value, JSON_THROW_ON_ERROR),
                    default => "CONVERT(X'" . bin2hex($value) . "' USING utf8mb4)",
                };
            }
            echo "INSERT INTO $table ($columns) VALUES (", implode(',', $values), ");\n";
        }
        $query->closeCursor();
    }
    $db->commit();
    echo "COMMIT;\n-- End of ride backup\n";
    exit;
}

if ($method === 'POST' && ($path === 'story' || $path === 'report')) {
    respond(200, ['text' => $path === 'story' ? story(body()) : report(body())]);
}

if (!in_array($path, ['health', 'ghosts', 'races', 'rides', 'backup'], true)
    && !preg_match('~^ghosts/[a-f0-9]{24}$~D', $path)) {
    reject(404, 'Not found');
}

$db = new PDO($config['dsn'], $config['db_user'], $config['db_password'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_EMULATE_PREPARES => false,
    (PHP_VERSION_ID >= 80400 ? Pdo\Mysql::ATTR_USE_BUFFERED_QUERY : PDO::MYSQL_ATTR_USE_BUFFERED_QUERY) => false,
]);

if ($read && $path === 'health') {
    foreach (['rq_ghosts', 'rq_rides'] as $table) $db->query("SELECT 1 FROM $table LIMIT 0")->closeCursor();
    respond(200, ['ok' => true, 'races' => true]);
}
if ($read && ($path === 'ghosts' || $path === 'races')) {
    respond(200, ['ghosts' => findGhosts($db, $path === 'races')]);
}
if ($method === 'POST' && $path === 'ghosts') {
    $g = checkedGhost(body(512 * 1024));
    $id = bin2hex(random_bytes(12));
    $key = bin2hex(random_bytes(32));
    $db->prepare('INSERT INTO rq_ghosts (id,key_hash,created,net,course,side,laps,seconds,payload)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([
        $id, hash('sha256', $key), time(), $g['net'], $g['course'], $g['side'],
        $g['race']['laps'] ?? null, $g['race']['time'] ?? null,
        json_encode($g, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
    ]);
    respond(201, compact('id', 'key'));
}
if ($method === 'DELETE' && str_starts_with($path, 'ghosts/')) {
    $id = substr($path, 7);
    $key = $_SERVER['HTTP_X_DELETE_KEY'] ?? '';
    $stmt = $db->prepare('DELETE FROM rq_ghosts WHERE id=? AND key_hash=?');
    $stmt->execute([$id, hash('sha256', $key)]);
    if ($stmt->rowCount()) respond(204);
    $exists = $db->prepare('SELECT 1 FROM rq_ghosts WHERE id=?');
    $exists->execute([$id]);
    if ($exists->fetchColumn()) reject(403, 'Invalid deletion key');
    reject(404, 'Unknown ghost');
}
if ($path === 'rides') {
    $key = $_SERVER['HTTP_X_OWNER_KEY'] ?? '';
    if (!preg_match('/^[0-9a-f]{32,64}$/D', $key)) reject(401, 'Invalid owner key');
    $owner = hash('sha256', $key);
    if ($read) {
        $from = $_GET['from'] ?? null;
        $to = $_GET['to'] ?? null;
        check(month($from) && month($to) && $from <= $to);
        $stmt = $db->prepare('SELECT payload FROM rq_rides WHERE owner_hash=? AND ride_month BETWEEN ? AND ? ORDER BY start_ms DESC');
        $stmt->execute([$owner, $from, $to]);
        $rides = [];
        while (($raw = $stmt->fetchColumn()) !== false) $rides[] = json_decode($raw, false, 32, JSON_THROW_ON_ERROR);
        respond(200, ['rides' => $rides]);
    }
    if ($method === 'POST') {
        $ride = checkedRide(body());
        $month = substr($ride['day'], 0, 7);
        $encoded = json_encode($ride, JSON_THROW_ON_ERROR);
        $db->prepare('INSERT INTO rq_rides (owner_hash,start_ms,ride_month,payload) VALUES (?, ?, ?, ?)
                      ON DUPLICATE KEY UPDATE ride_month=?,payload=?')
            ->execute([$owner, $ride['start'], $month, $encoded, $month, $encoded]);
        respond(201, ['ok' => true]);
    }
    if ($method === 'DELETE') {
        $stmt = $db->prepare('DELETE FROM rq_rides WHERE owner_hash=?');
        $stmt->execute([$owner]);
        respond(200, ['deleted' => $stmt->rowCount()]);
    }
}
if ($method === 'POST' && $path === 'backup') {
    body();
    downloadBackup($db);
}
reject(405, 'Unsupported method');
