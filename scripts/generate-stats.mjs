import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const headers = { Accept: 'application/vnd.github+json' }
if (process.env.GITHUB_TOKEN)
  headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN
async function api(path) {
  for (let i = 0; i < 3; i++) {
    try {
      const response = await fetch('https://api.github.com/' + path, {
        headers,
        signal: AbortSignal.timeout(20000),
      })
      if (!response.ok) throw Error(path + ' returned ' + response.status)
      return await response.json()
    } catch (err) {
      if (i === 2) throw err
      await delay(1500 * (i + 1))
    }
  }
}
const repos = []
for (let page = 1; ; page++) {
  const data = await api(
    'users/LHRUN/repos?type=owner&per_page=100&sort=full_name&page=' + page,
  )
  assert(Array.isArray(data))
  for (const r of data) {
    assert(r.owner.login.toLowerCase() === 'lhrun' && r.private === false)
    for (const key of ['stargazers_count', 'forks_count'])
      assert(Number.isSafeInteger(r[key]) && r[key] >= 0)
    if (!r.fork) repos.push(r)
  }
  if (data.length < 100) break
}
assert(repos.length && new Set(repos.map((r) => r.id)).size === repos.length)
const sum = (k) => repos.reduce((n, r) => n + r[k], 0)
// Count all owned, public, non-fork repositories above. Ignore generated Pages output for languages.
const bytes = new Map()
for (const r of repos) {
  if (
    ['blogs', 'lhrun.github.io', 'lhrun'].includes(r.name.toLowerCase()) ||
    !r.language
  )
    continue
  const languages = await api(
    'repos/LHRUN/' + encodeURIComponent(r.name) + '/languages',
  )
  assert(
    languages && !Array.isArray(languages) && Object.keys(languages).length,
  )
  for (const [key, n] of Object.entries(languages)) {
    assert(Number.isSafeInteger(n) && n >= 0)
    bytes.set(key, (bytes.get(key) || 0) + n)
  }
}
const total = [...bytes.values()].reduce((a, b) => a + b, 0)
assert(total > 0)
const top = [...bytes]
  .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
  .slice(0, 3)
assert.equal(top.length, 3)
const labels = top
  .map(([key]) =>
    key
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;'),
  )
  .concat('Other')
const values = top.map(([, n]) => n)
values.push(total - values.reduce((a, b) => a + b))
const output = new Map()
const save = (name, data) => output.set(name, data)
const svg = (w, h, s) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="' +
  w +
  '" height="' +
  h +
  '" viewBox="0 0 ' +
  w +
  ' ' +
  h +
  '" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif">' +
  s +
  '</svg>'
for (const dark of [false, true]) {
  const suffix = dark ? 'dark' : 'light',
    ink = dark ? '#f9eddb' : '#45332a',
    muted = dark ? '#d1c6b7' : '#69584a',
    base = dark ? '#232931' : '#fffbf3',
    stitch = dark ? '#64605a' : '#d6bfa0',
    teal = dark ? '#8ed3bc' : '#226154'
  const text = (
    x,
    y,
    s,
    size = 16,
    color = ink,
    weight = 600,
    align = 'start',
  ) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    size +
    '" font-weight="' +
    weight +
    '" text-anchor="' +
    align +
    '" fill="' +
    color +
    '">' +
    s +
    '</text>'
  const card = (title) =>
    '<rect x="1" y="1" width="438" height="190" rx="21" fill="' +
    base +
    '" stroke="' +
    stitch +
    '"/><rect x="8" y="8" width="424" height="176" rx="16" fill="none" stroke="' +
    stitch +
    '" stroke-width="1.25" stroke-dasharray="4 5" stroke-linecap="round"/>' +
    text(29, 45, title, 21, teal, 750)
  const icons = [
    'M0 -10L3 -3L10 -3L5 2L6 10L0 6L-6 10L-5 2L-10 -3L-3 -3Z',
    'M-7 -5V-2Q-7 1 0 1Q7 1 7 -2V-5M0 1V6M-7 -5a2.5 2.5 0 1 0 0 -5a2.5 2.5 0 1 0 0 5M7 -5a2.5 2.5 0 1 0 0 -5a2.5 2.5 0 1 0 0 5M0 6a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0 -5',
    'M-8 7V-7Q-8 -10 -5 -10H7V5H-5Q-10 5 -7 9H7M-3 -6V0',
  ]
  let left = card('Open source')
  ;['Stars earned', 'Forks', 'Original repos'].forEach((v, i) => {
    const y = 79 + i * 35
    left +=
      '<path transform="translate(39 ' +
      (y - 6) +
      ')" stroke="' +
      ['#d6992a', teal, '#cc7450'][i] +
      '" stroke-linejoin="round" stroke-width="2" fill="' +
      (i ? 'none' : '#f8c354') +
      '" d="' +
      icons[i] +
      '"/>' +
      text(63, y, v, 16, muted, 500) +
      text(
        256,
        y,
        [
          sum('stargazers_count').toLocaleString('en-US'),
          sum('forks_count'),
          repos.length,
        ][i],
        19,
        ink,
        700,
        'end',
      )
  })
  left +=
    '<g transform="translate(308 72) rotate(6 40 36)" stroke="#835830" stroke-width="2.4" stroke-linejoin="round"><path d="M40 0v-17"/><circle cx="40" cy="-17" r="6" fill="#eeb343"/><rect x="-7" y="16" width="94" height="23" rx="10" fill="#eeb343"/><rect width="80" height="63" rx="18" fill="#f7e5bb"/><rect x="9" y="9" width="62" height="30" rx="10" fill="#2d3338"/><path d="M28 20v8m23 -8v8" stroke="#ffda73" stroke-width="6" stroke-linecap="round"/><path d="M20 49h40" stroke-width="5" stroke-linecap="round"/><path d="M24 49h32q1 31 26 29H50Q27 80 24 49Z" fill="#fff9ea"/><path d="M35 55q3 12 13 17" stroke="#cf8554" stroke-dasharray="4 3"/></g>'
  save('assets/activity-' + suffix + '.svg', svg(440, 192, left))
  let right =
    card('Languages') + text(407, 44, 'BY CODE SIZE', 12, muted, 600, 'end')
  const colors = dark
    ? ['#71b9a8', '#ffcb67', '#ee9482', '#ada3df']
    : ['#398675', '#e7a236', '#d76d59', '#9281bc']
  let x = 29
  right +=
    '<clipPath id="bar"><rect x="29" y="66" width="382" height="17" rx="8"/></clipPath>'
  values.forEach((v, i) => {
    let w = (382 * v) / total,
      xx = 36 + (i % 2) * 200,
      y = 118 + Math.floor(i / 2) * 32
    right +=
      '<rect clip-path="url(#bar)" x="' +
      x +
      '" y="66" width="' +
      w +
      '" height="17" fill="' +
      colors[i] +
      '"/><circle cx="' +
      xx +
      '" cy="' +
      (y - 5) +
      '" r="6" fill="' +
      colors[i] +
      '"/>' +
      text(xx + 14, y, labels[i], 16, muted, 500) +
      text(
        xx + 172,
        y,
        ((v * 100) / total).toFixed(1) + '%',
        16,
        ink,
        700,
        'end',
      )
    x += w
  })
  save('assets/languages-' + suffix + '.svg', svg(440, 192, right))
}
assert.equal(output.size, 4)
for (const svg of output.values()) {
  assert(svg.startsWith('<svg ') && svg.endsWith('</svg>'))
  assert(!/NaN|Infinity|undefined|<script/i.test(svg))
}
for (const [file, svg] of output) writeFileSync(file, svg + '\n')
console.log(
  'Generated 4 cards for',
  repos.length,
  'public original repositories.',
)
