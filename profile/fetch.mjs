import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is missing. Skipping GitHub data fetch.');
  process.exit(0);
}

const { username } = JSON.parse(await readFile(new URL('config.json', import.meta.url)));
const endpoint = 'https://api.github.com/graphql';
const now = new Date();
const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 364));
const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59));

async function query(document, variables) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'github-profile-cards' },
    body: JSON.stringify({ query: document, variables: { login: username, ...variables } }),
    signal: AbortSignal.timeout(30_000)
  });
  const result = await response.json();
  if (!response.ok || result.errors?.length || !result.data?.user) {
    throw new Error(`GitHub GraphQL (${response.status}): ${result.errors?.map(error => error.message).join('; ') ?? result.message ?? 'User not found'}`);
  }
  return result.data.user;
}

const { followers, contributionsCollection: activity } = await query(`
  query($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      followers { totalCount }
      contributionsCollection(from: $from, to: $to) {
        contributionCalendar {
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
        commitContributionsByRepository(maxRepositories: 100) {
          repository { isPrivate }
          contributions { totalCount }
        }
        pullRequestContributionsByRepository(maxRepositories: 100) {
          repository { isPrivate }
          contributions { totalCount }
        }
        issueContributionsByRepository(maxRepositories: 100) {
          repository { isPrivate }
          contributions { totalCount }
        }
      }
    }
  }
`, { from: from.toISOString(), to: to.toISOString() });

function publicCount(groups) {
  if (groups.length === 100) throw new Error('GitHub reached the 100-repository contribution limit.');
  return groups.reduce((total, { repository, contributions }) =>
    total + (repository.isPrivate ? 0 : contributions.totalCount), 0);
}

const repos = [];
let cursor = null;
do {
  const { repositories } = await query(`
    query($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(first: 25, after: $cursor, privacy: PUBLIC, ownerAffiliations: OWNER) {
          pageInfo { hasNextPage endCursor }
          nodes {
            nameWithOwner stargazerCount isFork
            languages(first: 100, orderBy: { field: SIZE, direction: DESC }) {
              pageInfo { hasNextPage }
              edges { size node { name color } }
            }
          }
        }
      }
    }
  `, { cursor });
  repos.push(...repositories.nodes);
  cursor = repositories.pageInfo.hasNextPage ? repositories.pageInfo.endCursor : null;
} while (cursor);

const languages = new Map();
for (const repo of repos.filter(repo => !repo.isFork)) {
  if (repo.languages.pageInfo.hasNextPage) throw new Error(`Too many languages in ${repo.nameWithOwner}`);
  for (const { size, node: { name, color } } of repo.languages.edges) {
    languages.set(name, { name, color, size: (languages.get(name)?.size ?? 0) + size });
  }
}

const firstDate = from.toISOString().slice(0, 10);
const lastDate = to.toISOString().slice(0, 10);
const calendar = activity.contributionCalendar.weeks.flatMap(week => week.contributionDays)
  .filter(day => day.date >= firstDate && day.date <= lastDate)
  .map(({ date, contributionCount, contributionLevel }) => ({
    date, count: contributionCount, level: ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'].indexOf(contributionLevel)
  }));
if (!calendar.length) throw new Error('GitHub returned an empty contribution calendar.');

const data = {
  username,
  calendar,
  totalContributions: calendar.reduce((total, day) => total + day.count, 0),
  stats: {
    commits: publicCount(activity.commitContributionsByRepository),
    prs: publicCount(activity.pullRequestContributionsByRepository),
    issues: publicCount(activity.issueContributionsByRepository),
    stars: repos.reduce((total, repo) => total + repo.stargazerCount, 0),
    repos: repos.length,
    followers: followers.totalCount
  },
  repos: repos.map(({ nameWithOwner, stargazerCount, isFork }) => ({ nameWithOwner, stargazerCount, isFork }))
    .sort((a, b) => a.nameWithOwner.localeCompare(b.nameWithOwner, 'en')),
  languages: [...languages.values()].sort((a, b) => b.size - a.size || a.name.localeCompare(b.name, 'en'))
};

const dir = new URL('data/', import.meta.url);
const temp = new URL(`github.${process.pid}.tmp`, dir);
await mkdir(dir, { recursive: true });
await writeFile(temp, JSON.stringify(data, null, 2) + '\n');
await rename(temp, new URL('github.json', dir));
console.log(`Fetched public repository data for ${username}.`);
