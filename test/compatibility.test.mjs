import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

const DSH_03_PLUS = [
  '0.3.0-alpha.1',
  '0.3.0-rc.1',
  '0.3.0-rc.2',
  '0.3.0-rc.3',
  '0.3.0-rc.4',
  '0.3.0-rc.5',
  '0.4.0-alpha.1',
  '0.4.0-alpha.2',
  '0.4.0-alpha.3',
  '0.4.0-rc.1',
  '0.4.0-rc.2',
  '0.4.1-alpha.1',
]

function parse(version) {
  const m = String(version).trim().match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/)
  if (!m) throw new Error('invalid semver: ' + version)
  return { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : [] }
}

function compareSemver(a, b) {
  const x = parse(a), y = parse(b)
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] < y.core[i] ? -1 : 1
  if (x.pre.length === 0 && y.pre.length === 0) return 0
  if (x.pre.length === 0) return 1
  if (y.pre.length === 0) return -1
  const len = Math.max(x.pre.length, y.pre.length)
  for (let i = 0; i < len; i++) {
    const p = x.pre[i], q = y.pre[i]
    if (p === undefined) return -1
    if (q === undefined) return 1
    const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q)
    if (pn && qn) { if (Number(p) !== Number(q)) return Number(p) < Number(q) ? -1 : 1 }
    else if (pn !== qn) return pn ? -1 : 1
    else if (p !== q) return p < q ? -1 : 1
  }
  return 0
}

test('DSH engines range covers every published 0.3+ release without an upper bound', () => {
  const range = pkg.engines?.dsh
  assert.equal(typeof range, 'string')
  assert.match(range, /^>=/)
  assert.doesNotMatch(range, /<|\^|~|\s/)
  const lower = range.slice(2)
  assert.ok(compareSemver(lower, '0.3.0-alpha.1') <= 0, 'lower bound must include 0.3.0-alpha.1')
  for (const version of DSH_03_PLUS) assert.ok(compareSemver(version, lower) >= 0, version + ' should be covered')
})

test('package files exclude multi-megabyte promo media from the npm tarball', () => {
  assert.ok(Array.isArray(pkg.files))
  assert.ok(!pkg.files.includes('docs'))
  assert.ok(pkg.files.includes('docs/*.md'))
})
