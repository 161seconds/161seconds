export const dayMs = 86_400_000;

export function streaks(calendar) {
  let current = [];
  let longest = [];
  for (const day of calendar) {
    if (current.length && Date.parse(day.date) - Date.parse(current.at(-1).date) !== dayMs) current = [];
    if (!day.count) current = [];
    else current.push(day);
    if (current.length > longest.length) longest = [...current];
  }
  if (!current.length && calendar.length > 1 && !calendar.at(-1).count) {
    const yesterday = calendar.at(-2);
    if (Date.parse(calendar.at(-1).date) - Date.parse(yesterday.date) === dayMs && yesterday.count) {
      for (let i = calendar.length - 2; i >= 0 && calendar[i].count; i--) {
        if (current.length && Date.parse(current[0].date) - Date.parse(calendar[i].date) !== dayMs) break;
        current.unshift(calendar[i]);
      }
    }
  }
  return { current, longest };
}

export function languageShares(languages) {
  const sorted = languages.filter(language => language.size > 0).sort((a, b) => b.size - a.size);
  const visible = sorted.length <= 6 ? sorted : [
    ...sorted.slice(0, 5), { name: 'Other', size: sorted.slice(5).reduce((sum, language) => sum + language.size, 0) }
  ];
  const total = visible.reduce((sum, language) => sum + language.size, 0);
  const shares = visible.map(({ name, size }) => {
    const exact = size * 100 / total;
    return { name, percent: Math.floor(exact), remainder: exact % 1 };
  });
  let missing = 100 - shares.reduce((sum, language) => sum + language.percent, 0);
  for (const share of [...shares].sort((a, b) => b.remainder - a.remainder)) {
    if (missing-- <= 0) break;
    share.percent++;
  }
  return shares;
}

export function sampleData() {
  const calendar = Array.from({ length: 365 }, (_, i) => {
    const count = i % 31 < 8 || i % 3 ? (i * 7 % 11) + 1 : 0;
    return { date: new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(0, 10), count, level: Math.ceil(count / 3) };
  });
  return {
    sample: true,
    stats: { commits: 240, prs: 24, issues: 8, stars: 36, repos: 12 },
    calendar,
    totalContributions: calendar.reduce((total, day) => total + day.count, 0),
    languages: [
      { name: 'TypeScript', size: 48 }, { name: 'C#', size: 22 }, { name: 'Python', size: 13 },
      { name: 'JavaScript', size: 9 }, { name: 'CSS', size: 5 }, { name: 'HTML', size: 3 }
    ]
  };
}
