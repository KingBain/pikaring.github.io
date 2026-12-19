<?php
declare(strict_types=1);

// Build text only from aggregates. Neither handler needs a database connection.
function story(object $s): string
{
    check(($s->v ?? null) === 1 && number($s->min ?? null) && number($s->km ?? null));
    $ja = ($s->lang ?? '') === 'ja';
    $place = $s->course ?? $s->island ?? null;
    $prefix = label($place) ? $place . ' · ' : '';
    $lines = [$prefix . $s->min . ($ja ? '分で ' : ' min · ') . $s->km . ' km'];
    if (number($s->gain ?? null)) $lines[0] .= ($ja ? ' · 獲得標高 ' : ' · climbed ') . $s->gain . ' m';
    if (number($s->wins ?? null) && number($s->stars ?? null)) {
        $lines[] = $ja ? "{$s->wins}勝 · 星 $s->stars 個" : "Battles won $s->wins · Stars earned $s->stars";
    }
    $race = $s->race ?? null;
    if (number($race->rank ?? null) && number($race->total ?? null)) {
        $lines[] = ($ja ? '順位 ' : 'Race result ') . "$race->rank / $race->total"
            . (label($race->time ?? null) ? ' · ' . $race->time : '');
    }
    if (number($s->trial->ftp ?? null)) $lines[] = 'FTP ' . $s->trial->ftp . ' W';
    return implode("\n", $lines);
}

function report(object $s): string
{
    check(($s->v ?? null) === 1 && month($s->ym ?? null) && ($s->cur->ym ?? null) === $s->ym);
    $ja = ($s->lang ?? '') === 'ja';
    $sections = [];
    foreach ([$s->cur, $s->prev ?? null] as $m) {
        if ($m === null) continue;
        check(month($m->ym ?? null) && is_int($m->rides ?? null) && $m->rides >= 0);
        if (!$m->rides) {
            $sections[] = $m->ym . ($ja ? ' · 記録なし' : ' · No rides');
            continue;
        }
        foreach (['min', 'days', 'km', 'tss', 'longestMin'] as $field) check(number($m->$field ?? null));
        $lines = [
            $m->ym . ' · ' . ($ja ? "{$m->rides}回 / {$m->days}日" : "Rides $m->rides · Riding days $m->days"),
            "$m->km km · $m->min" . ($ja ? '分' : ' min') . " · $m->tss TSS",
            ($ja ? '最長 ' : 'Longest ride ') . $m->longestMin . ($ja ? '分' : ' min'),
        ];
        if (number($m->peaks->m20 ?? null)) $lines[] = ($ja ? '20分の最高平均 ' : 'Best 20 minutes ') . $m->peaks->m20 . ' W';
        if (number($m->ftp->last ?? null)) $lines[] = 'FTP ' . $m->ftp->last . ' W';
        $sections[] = implode("\n", $lines);
    }
    return implode("\n\n", $sections);
}
