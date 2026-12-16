// Draws the contributors picture shown in the READMEs: the author of every merged pull request,
// oldest first. The Website workflow runs it on each push to main: node tools/contributors.mjs <file.svg>
import { writeFileSync } from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY ?? 'nativia-co/passerelle';
const headers = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};

async function get(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`); // the published picture stays as it is
  return res;
}

const people = new Map();
for (let page = 1, pulls; !pulls || pulls.length === 100; page++) {
  const url = `https://api.github.com/repos/${repo}/pulls?state=closed&sort=created&direction=asc&per_page=100&page=${page}`;
  pulls = await (await get(url, { headers })).json();
  for (const { merged_at, user } of pulls) if (merged_at && user?.type === 'User') people.set(user.login, user.avatar_url);
}
if (!people.size) throw new Error('no merged pull request found');

const size = 64, step = 72, columns = 11;
const pictures = await Promise.all([...people].map(async ([login, avatar], i) => {
  const res = await get(`${avatar}&s=${size * 2}`);
  const data = Buffer.from(await res.arrayBuffer()).toString('base64');
  const [x, y] = [(i % columns) * step, Math.floor(i / columns) * step];
  return `<image x="${x}" y="${y}" width="${size}" height="${size}" clip-path="url(#round)" href="data:${res.headers.get('content-type')};base64,${data}"><title>${login}</title></image>`;
}));
const width = Math.min(people.size, columns) * step - (step - size);
const height = Math.ceil(people.size / columns) * step - (step - size);
writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
<clipPath id="round" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath>
${pictures.join('\n')}
</svg>
`);
console.log(`contributors: ${[...people.keys()].join(', ')}`);
