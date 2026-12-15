// Builds the DocuMind browser extension (D4) for Chromium (Chrome, Edge) and Firefox from one source tree.
//
//   node build.mjs            -> dist/chromium, dist/firefox and zips in dist/ (production API only)
//   node build.mjs --dev      -> same, but the extension may also talk to http://127.0.0.1:8000 (local backend)
//
// No bundler: plain ES modules and one vendored file (Mozilla Readability, Apache-2.0).
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'

/** Every file under dir, sorted, as paths relative to it with forward slashes. */
function filesIn(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort()
}

/** A plain deflate ZIP of dir (what the stores and "Load unpacked" expect). Fixed dates keep builds reproducible.
 *  Written here because `tar -a` only makes zips with Windows' bsdtar; GNU tar silently writes a tarball. */
function zipDir(dir, file) {
  const local = []
  const central = []
  let offset = 0
  const DOS_TIME = 0
  const DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1 // 1 Jan 2026
  for (const name of filesIn(dir)) {
    const data = readFileSync(join(dir, name))
    const packed = deflateRawSync(data, { level: 9 })
    const nameBuf = Buffer.from(name, 'utf8')
    const crc = crc32(data)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0)
    head.writeUInt16LE(20, 4)          // version needed
    head.writeUInt16LE(0x0800, 6)      // UTF-8 names
    head.writeUInt16LE(8, 8)           // deflate
    head.writeUInt16LE(DOS_TIME, 10)
    head.writeUInt16LE(DOS_DATE, 12)
    head.writeUInt32LE(crc, 14)
    head.writeUInt32LE(packed.length, 18)
    head.writeUInt32LE(data.length, 22)
    head.writeUInt16LE(nameBuf.length, 26)
    local.push(head, nameBuf, packed)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(20, 4)         // made by
    entry.writeUInt16LE(20, 6)
    entry.writeUInt16LE(0x0800, 8)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt16LE(DOS_TIME, 12)
    entry.writeUInt16LE(DOS_DATE, 14)
    entry.writeUInt32LE(crc, 16)
    entry.writeUInt32LE(packed.length, 20)
    entry.writeUInt32LE(data.length, 24)
    entry.writeUInt16LE(nameBuf.length, 28)
    entry.writeUInt32LE(offset, 42)
    central.push(entry, nameBuf)
    offset += head.length + nameBuf.length + packed.length
  }
  const dirBuf = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(central.length / 2, 8)
  end.writeUInt16LE(central.length / 2, 10)
  end.writeUInt32LE(dirBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  writeFileSync(file, Buffer.concat([...local, dirBuf, end]))
}

const DEV = process.argv.includes('--dev') || process.argv.includes('--test')
// --test: automated browser tests only. A test browser can't click the toolbar button or a permission prompt,
// so this build may read every page; store builds rely on the click (activeTab) and one-site prompts.
const TEST = process.argv.includes('--test')
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const API = 'https://cs-hug-documind.hf.space'
const WEB = 'https://documind-ai-ashy-ten.vercel.app'
// DocuMind's server and its own website (where the floating tile is on from the start); no other site.
const hosts = [`${API}/*`, `${WEB}/*`, ...(DEV ? ['http://127.0.0.1:8000/*', 'http://localhost:8000/*', 'http://127.0.0.1:8001/*', 'http://localhost/*'] : [])]

const common = {
  manifest_version: 3,
  name: 'DocuMind: ask this page',
  short_name: 'DocuMind',
  version: pkg.version,
  description: 'Send the page, PDF or YouTube video you are on to DocuMind and ask about it. Every answer cites the text.',
  icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
  action: { default_title: 'Ask this page with DocuMind', default_icon: { 16: 'icons/16.png', 32: 'icons/32.png' } },
  // activeTab: read the tab only after the user clicks; scripting: run the reader in that tab; storage: settings.
  permissions: ['activeTab', 'scripting', 'storage'],
  // DocuMind only. A page outside the click grant is asked for one site at a time (optional).
  host_permissions: hosts,
  optional_host_permissions: ['https://*/*', 'http://*/*'],
  commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+D' }, description: 'Open DocuMind for this page' } },
}

const targets = {
  chromium: {
    ...common,
    permissions: [...common.permissions, 'sidePanel'],
    side_panel: { default_path: 'panel.html' },
    background: { service_worker: 'background.js', type: 'module' },
    minimum_chrome_version: '116',
  },
  firefox: {
    ...common,
    sidebar_action: { default_panel: 'panel.html', default_title: 'DocuMind', default_icon: 'icons/32.png', open_at_install: false },
    background: { scripts: ['background.js'], type: 'module' },
    browser_specific_settings: {
      gecko: {
        id: 'documind@cs-gitrp.github.io',
        // 140: the first Firefox with data_collection_permissions and the CSS Highlight API.
        strict_min_version: '140.0',
        // Sent only when you press Add or ask: the page's text and its address.
        data_collection_permissions: { required: ['websiteContent', 'browsingActivity'] },
      },
    },
  },
}

rmSync('dist', { recursive: true, force: true })
for (const [name, manifest] of Object.entries(targets)) {
  const out = join('dist', name)
  mkdirSync(out, { recursive: true })
  cpSync('src', out, { recursive: true })
  const config = { api: API, web: WEB, dev: DEV, apis: DEV ? [API, 'http://127.0.0.1:8000', 'http://127.0.0.1:8001'] : [API], webs: DEV ? [WEB, 'http://localhost:3100', 'http://localhost:3100'] : [WEB] }
  writeFileSync(join(out, 'config.js'), `// generated by build.mjs\nexport const CONFIG = ${JSON.stringify(config, null, 2)}\n`)
  if (TEST) manifest.host_permissions = [...manifest.host_permissions, '<all_urls>']
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
  const zip = join('dist', `documind-${name}-${pkg.version}${TEST ? '-test' : DEV ? '-dev' : ''}.zip`)
  zipDir(out, zip)
  console.log(`built ${out} and ${zip}`)
}
