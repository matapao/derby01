import type { RoundSummary, ResultStats } from './gameplay/competition.ts';

interface StandingsPort {
  summary(): RoundSummary | null;
  subscribe(change: () => void): () => void;
  opening(): void;
}
export function formatCompetitionValue(value: number | null, unit = ''): string {
  return value === null
    ? '—'
    : `${Number.isFinite(value) ? Number(value.toFixed(1)).toLocaleString() : '—'}${unit}`;
}
export function mountCompetitionPanel(port: StandingsPort) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog competition-dialog';
  dialog.setAttribute('aria-labelledby', 'standingsTitle');
  const header = document.createElement('header'),
    title = document.createElement('h2'),
    close = document.createElement('button');
  title.id = 'standingsTitle';
  title.textContent = 'Crew standings';
  close.className = 'btn small';
  close.textContent = 'Close';
  close.onclick = () => dialog.close();
  header.append(title, close);
  // This match's report only: Derby keeps no high scores or records of rounds once the match is over.
  const body = document.createElement('div');
  body.className = 'competition-body';
  body.tabIndex = 0;
  dialog.append(header, body);
  document.body.append(dialog);
  function paragraph(text: string): void {
    const p = document.createElement('p');
    p.textContent = text;
    body.append(p);
  }
  function heading(text: string): void {
    const h = document.createElement('h3');
    h.textContent = text;
    body.append(h);
  }
  function table(labels: string[], rows: (string | number)[][]): void {
    const wrap = document.createElement('div');
    wrap.className = 'competition-table';
    const table = document.createElement('table'),
      head = document.createElement('thead'),
      tr = document.createElement('tr');
    for (const label of labels) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      tr.append(th);
    }
    head.append(tr);
    table.append(head);
    const tbody = document.createElement('tbody');
    for (const row of rows) {
      const tr = document.createElement('tr');
      for (const text of row) {
        const td = document.createElement('td');
        td.textContent = String(text);
        tr.append(td);
      }
      tbody.append(tr);
    }
    table.append(tbody);
    wrap.append(table);
    body.append(wrap);
  }
  function facts(stats: ResultStats): string[] {
    const n = formatCompetitionValue;
    return [
      n(stats.points),
      `${stats.hits}/${stats.shots}`,
      n(stats.accuracy, '%'),
      n(stats.topSpeedKmh),
      n(stats.distanceM),
      n(stats.survivalS),
      n(stats.longestBurnS),
      n(stats.jobs),
      n(stats.repairs),
      n(stats.fuel),
      n(stats.precision, '%'),
    ];
  }
  function render(): void {
    body.replaceChildren();
    const summary = port.summary();
    if (!summary) {
      paragraph(
        'Finish a round to see the crew report. Drive, fire paint, repair systems and keep the car alive: each role has its own measures.',
      );
      return;
    }
    paragraph(
      `Round ${summary.round} · ${formatCompetitionValue(summary.duration, ' s')} · This report stays within this match.`,
    );
    heading('Team round results');
    const labels = [
      'Crew',
      'Points',
      'Hits/shots',
      'Accuracy',
      'Top km/h',
      'Distance m',
      'Survived s',
      'Burn s',
      'Jobs',
      'Repairs',
      'Fuel',
      'Precision',
    ];
    table(
      labels,
      [...summary.teams].sort((a, b) => b.points - a.points).map((team) => [team.name, ...facts(team)]),
    );
    heading('Mechanics championship');
    paragraph(
      'A separate crew title: completed jobs, system repairs and fuel delivered earn mechanic points. Measured action precision is shown separately.',
    );
    table(
      ['Crew', 'Jobs', 'Repairs', 'Fuel', 'Precision', 'Actions', 'Round pts', 'Championship pts'],
      [...summary.mechanics]
        .sort((a, b) => b.totalPoints - a.totalPoints)
        .map((m) => [
          m.name,
          m.jobs,
          formatCompetitionValue(m.repairs),
          formatCompetitionValue(m.fuel),
          formatCompetitionValue(m.precision, '%'),
          m.precisionAttempts,
          formatCompetitionValue(m.points),
          formatCompetitionValue(m.totalPoints),
        ]),
    );
    heading('Constructors championship');
    paragraph(
      'Car builds compete across rounds in this match. Starting a new match resets the championship.',
    );
    table(
      ['Constructor', 'Points', 'Wins', 'Rounds'],
      [...summary.constructors]
        .sort((a, b) => b.points - a.points)
        .map((c) => [c.name, formatCompetitionValue(c.points), c.wins, c.rounds]),
    );
    heading('Player contributions');
    if (summary.players.length)
      table(
        ['Player', 'Crew', ...labels.slice(2)],
        summary.players.map((p) => [
          p.name,
          summary.teams.find((t) => t.team === p.team)?.name ?? '—',
          ...facts(p).slice(1),
        ]),
      );
    else paragraph('Bots filled the crew seats this round.');
    paragraph(
      '— means no measured result. Precision measures supported discrete mechanic actions; remote precision is unavailable. Team points are shared; individual rows show attributable actions. Bot actions contribute to team totals.',
    );
  }
  for (const event of ['keydown', 'keyup', 'pointerdown', 'pointerup'])
    dialog.addEventListener(event, (e) => e.stopPropagation());
  const unsubscribe = port.subscribe(() => {
    if (dialog.open) render();
    const button = document.getElementById('statsBtn');
    if (button && port.summary()) button.textContent = 'Round results';
  });
  return {
    open() {
      port.opening();
      render();
      if (!dialog.open) dialog.showModal();
    },
    destroy() {
      unsubscribe();
      dialog.remove();
    },
  };
}
