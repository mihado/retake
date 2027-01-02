import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function parseFile(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || !line.includes('=')) continue
    const i = line.indexOf('=')
    const key = line.slice(0, i).trim()
    let val = line.slice(i + 1).trim()
    if (val.length >= 2 && val[0] === val[val.length - 1] && (val[0] === '"' || val[0] === "'")) val = val.slice(1, -1)
    if (/^[A-Za-z0-9_]+$/.test(key)) out[key] = val
  }
  return out
}

const local = parseFile(path.join(ROOT, '.env.local'))
const pick = (key, fallback) => {
  if (process.env[key] !== undefined && process.env[key] !== '') return process.env[key]
  if (local[key] !== undefined && local[key] !== '') return local[key]
  return fallback
}
const temp = process.env.TMPDIR || '/tmp'
const root = pick('RETAKE_ROOT', path.join(temp, 'retake'))
const data = pick('RETAKE_DATA', path.join(root, 'data'))

export const config = {
  root,
  data,
  project: pick('RETAKE_PROJECT', path.join(root, 'project')),
  testProject: pick('RETAKE_TEST', path.join(root, 'test-project')),
  testHome: pick('RETAKE_TEST_HOME', path.join(root, 'test-home')),
  out: pick('RETAKE_OUT', path.join(root, 'shots')),
  review: pick('RETAKE_REVIEW', path.join(root, 'review')),
  repo: pick('RETAKE_REPO', path.join(root, 'repo')),
  previewDist: pick('RETAKE_PREVIEW_DIST', path.join(root, 'preview-dist')),
  uiDist: pick('RETAKE_UI_DIST', path.join(root, 'ui-dist')),
  bind: pick('RETAKE_BIND', '127.0.0.1'),
  port: Number(pick('RETAKE_PORT', '8772')),
  token: pick('RETAKE_TOKEN', ''),
}

if (!config.token) {
  try {
    const projects = JSON.parse(fs.readFileSync(path.join(data, 'projects.json'), 'utf8')).projects || {}
    const p = Object.values(projects).find((x) => x && x.active !== false && x.token)
    if (p) config.token = p.token
  } catch { /* no project registry: leave empty */ }
}
