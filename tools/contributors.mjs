// Draws the contributors picture shown in the READMEs: the author of every merged pull request,
// oldest first. The index.html beside it gets the same people on the footbridge at its end, newest last.
// The Website workflow runs it on each push to main: node tools/contributors.mjs <site>/contributors.svg
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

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
  for (const { merged_at, user } of pulls) {
    if (!merged_at || user?.type !== 'User') continue;
    const known = people.get(user.login);
    people.set(user.login, { avatar: user.avatar_url, pulls: (known?.pulls ?? 0) + 1 });
  }
}
if (!people.size) throw new Error('no merged pull request found');

const size = 64, step = 72, columns = 11;
const pictures = await Promise.all([...people].map(async ([login, { avatar }], i) => {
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

const page = join(dirname(process.argv[2]), 'index.html');
if (existsSync(page)) {
  const places = 11, github = `https://github.com/${repo}`; // what the bridge holds at 55px a face, 34px a step
  const crossing = [...people].slice(people.size > places ? -(places - 1) : 0);
  const faces = crossing.map(([login, { avatar, pulls }]) =>
    `<a href="${github}/pulls?q=is%3Apr+is%3Amerged+author%3A${login}"><img src="${avatar}&amp;s=178" width="89" height="89" loading="lazy" alt=""><span><b>${login}</b>${pulls} merged pull request${pulls > 1 ? 's' : ''}</span></a>`);
  if (people.size > crossing.length) faces.unshift(`<a class="more" href="${github}/graphs/contributors">+${people.size - crossing.length}<span><b>See everyone</b>on GitHub</span></a>`);
  faces.push(`<a class="open" href="${github}/issues"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18"/></svg><span><b>This place is free</b>Pick an open issue</span></a>`);
  const html = readFileSync(page, 'utf8');
  const written = html.replace(/<!-- people[\s\S]*?<!-- \/people -->/, () => `<h2 id="people-title">${people.size} ${people.size > 1 ? 'people' : 'person'} built this bridge.</h2>
              <ol class="people${faces.length > 6 ? '' : ' few'}" style="--n:${faces.length}">${faces.map((face, i) => `<li style="--i:${i}">${face}</li>`).join('')}</ol>`);
  if (written === html) throw new Error('index.html has no place for the contributors');
  writeFileSync(page, written);
}
console.log(`contributors: ${[...people.keys()].join(', ')}`);
