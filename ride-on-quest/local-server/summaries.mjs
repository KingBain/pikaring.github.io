// These handlers format the client's aggregate numbers without retaining the request.
import { check, month } from './records.mjs';

const number = Number.isFinite;
const text = s => typeof s === 'string' ? s.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 64) : '';

export function story(facts) {
  const { lang, min, km, gain, wins, stars, trial, race } = facts;
  check(facts.v === 1 && number(min) && number(km));
  const ja = lang === 'ja';
  const route = text(facts.course) || text(facts.island);
  const where = route ? route + ' · ' : '';
  const lines = [where + min + (ja ? '分で ' : ' min · ') + km + ' km'];
  if (number(gain)) lines[0] += (ja ? ' · 獲得標高 ' : ' · climbed ') + gain + ' m';
  if (number(wins) && number(stars)) {
    lines.push(ja ? wins + '勝 · 星 ' + stars + ' 個' : 'Battles won ' + wins + ' · Stars earned ' + stars);
  }
  if (number(race?.rank) && number(race.total)) {
    lines.push((ja ? '順位 ' : 'Race result ') + race.rank + ' / ' + race.total + ' · ' + text(race.time));
  }
  if (number(trial?.ftp)) lines.push('FTP ' + trial.ftp + ' W');
  return lines.join('\n');
}

export function report(facts) {
  const { cur, prev, lang } = facts;
  check(facts.v === 1 && cur && month(cur.ym) && cur.ym === facts.ym);
  const ja = lang === 'ja';
  const sections = [cur, prev].filter(Boolean).map(m => {
    check(month(m.ym) && Number.isInteger(m.rides) && m.rides >= 0);
    if (!m.rides) return m.ym + (ja ? ' · 記録なし' : ' · No rides');
    check([m.min, m.days, m.km, m.tss, m.longestMin].every(number));
    const lines = [
      m.ym + ' · ' + (ja ? m.rides + '回 / ' + m.days + '日' : 'Rides ' + m.rides + ' · Riding days ' + m.days),
      m.km + ' km · ' + m.min + (ja ? '分' : ' min') + ' · ' + m.tss + ' TSS',
      (ja ? '最長 ' : 'Longest ride ') + m.longestMin + (ja ? '分' : ' min'),
    ];
    if (number(m.peaks?.m20)) lines.push((ja ? '20分の最高平均 ' : 'Best 20 minutes ') + m.peaks.m20 + ' W');
    if (number(m.ftp?.last)) lines.push('FTP ' + m.ftp.last + ' W');
    return lines.join('\n');
  });
  return sections.join('\n\n');
}
