<?php
declare(strict_types=1);

function check(bool $ok): void
{
    if (!$ok) reject(422, 'Invalid record or query');
}

function number(mixed $n): bool
{
    return is_int($n) || (is_float($n) && is_finite($n));
}

function label(mixed $s, int $max = 64): bool
{
    return is_string($s) && trim($s) !== ''
        && preg_match('/^[^\x00-\x1f<>]{1,' . $max . '}$/uD', $s) === 1;
}

function month(mixed $s): bool
{
    return is_string($s) && preg_match('/^\d{4}-(0[1-9]|1[0-2])$/D', $s) === 1;
}

function checkedGhost(object $g): array
{
    check(($g->v ?? null) === 1 && label($g->net ?? null) && label($g->course ?? null));
    check(label($g->name ?? null) && label($g->hero ?? null, 32));
    check(in_array($g->side ?? null, ['left', 'right'], true) && number($g->sec ?? null) && $g->sec > 0);
    check(is_array($g->route ?? null) && count($g->route) >= 1 && count($g->route) <= 600);
    foreach ($g->route as $r) {
        check(is_array($r) && count($r) === 2 && label($r[0], 128) && in_array($r[1], [1, -1], true));
    }
    check(is_array($g->pts ?? null) && count($g->pts) >= 2 && count($g->pts) <= 8000);
    $previous = 0;
    foreach ($g->pts as $p) {
        check(is_array($p) && count($p) === 3 && number($p[0]) && number($p[2]));
        check($p[0] >= $previous && $p[0] <= $g->sec && is_int($p[1]) && isset($g->route[$p[1]]));
        $previous = $p[0];
    }
    // Persist only the fields the client needs to replay this ghost.
    $record = array_intersect_key((array)$g, array_flip(['v', 'net', 'course', 'name', 'hero', 'side', 'sec', 'route', 'pts']));
    if (isset($g->race)) {
        $laps = $g->race->laps ?? null;
        $time = $g->race->time ?? null;
        check(is_int($laps) && $laps > 0 && $laps <= 10000 && number($time) && $time > 0);
        $record['race'] = compact('laps', 'time');
    }
    return $record;
}

function metrics(mixed $input, array $fields): ?array
{
    if ($input === null) return null;
    check(is_object($input));
    $out = [];
    foreach ($fields as $key) {
        $value = $input->$key ?? null;
        check($value === null || number($value));
        $out[$key] = $value;
    }
    return $out;
}

function checkedRide(object $r): array
{
    check(($r->v ?? null) === 1 && is_int($r->start ?? null) && $r->start > 0);
    check(number($r->sec ?? null) && $r->sec > 0 && (!isset($r->kind) || label($r->kind, 32)));
    check(is_string($r->day ?? null) && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $r->day, $date)
        && checkdate((int)$date[2], (int)$date[3], (int)$date[1]));
    $out = ['v' => 1, 'start' => $r->start, 'day' => $r->day, 'kind' => $r->kind ?? null, 'sec' => $r->sec];
    $out += metrics($r, ['ftp', 'hrMax', 'km', 'avgP', 'np', 'IF', 'tss', 'kj']);
    foreach (['zones' => 7, 'hrZones' => 5] as $field => $count) {
        $values = $r->$field ?? null;
        if ($values !== null) {
            check(is_array($values) && count($values) === $count);
            foreach ($values as $value) check(number($value));
        }
        $out[$field] = $values;
    }
    $out['hr'] = metrics($r->hr ?? null, ['avg', 'max']);
    $out['peaks'] = metrics($r->peaks ?? null, ['s5', 'm1', 'm5', 'm20']);
    $out['steady'] = metrics($r->steady ?? null, ['sec', 'p', 'hr', 'ef']);
    $out['drift'] = metrics($r->drift ?? null, ['min', 'pct']);
    if ($out['drift'] !== null) {
        foreach (['first', 'second'] as $half) {
            $out['drift'][$half] = metrics($r->drift->$half ?? null, ['p', 'hr']);
        }
    }
    return $out;
}

function findGhosts(PDO $db, bool $race): array
{
    $net = $_GET['net'] ?? null;
    $course = $_GET['course'] ?? null;
    $limit = filter_var($_GET['limit'] ?? ($race ? 12 : 10), FILTER_VALIDATE_INT);
    check(label($net) && label($course) && $limit > 0);
    $limit = min($limit, $race ? 30 : 20);
    $sql = 'SELECT id, created, payload FROM rq_ghosts WHERE net=? AND course=?';
    $args = [$net, $course];
    if ($race) {
        $laps = filter_var($_GET['laps'] ?? null, FILTER_VALIDATE_INT);
        $near = filter_var($_GET['near'] ?? null, FILTER_VALIDATE_FLOAT);
        check($laps > 0 && $near !== false && is_finite($near) && $near >= 0);
        $sql .= ' AND laps=? ORDER BY ABS(seconds - ?), seq DESC';
        array_push($args, $laps, $near);
    } else {
        $sql .= ' AND laps IS NULL';
        if (isset($_GET['dir'])) {
            check(in_array($_GET['dir'], ['left', 'right'], true));
            $sql .= ' AND side=?';
            $args[] = $_GET['dir'];
        }
        $sql .= ' ORDER BY seq DESC';
    }
    $stmt = $db->prepare($sql . ' LIMIT ' . $limit);
    $stmt->execute($args);
    $result = [];
    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $result[] = ['id' => $row['id'], 'created' => (int)$row['created']]
            + json_decode($row['payload'], true, 32, JSON_THROW_ON_ERROR);
    }
    return $result;
}
