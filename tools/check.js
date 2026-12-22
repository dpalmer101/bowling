// Static checks that would normally come from a linter; hand-written to keep the project dependency-free.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MAX_SITE_BYTES = 1_000_000;
const TEXT = new Set(['.js', '.css', '.html', '.json', '.md', '.yml', '.webmanifest', '.svg']);
const problems = [];
const report = (file, line, message) => problems.push(`${relative(ROOT, file)}${line ? `:${line}` : ''} ${message}`);

const walk = dir => existsSync(dir)
  ? readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])
  : [];
const site = walk(join(ROOT, 'site'));
const files = [...site, ...['tools', 'test', 'docs', '.github'].flatMap(d => walk(join(ROOT, d))), join(ROOT, 'README.md')];

for (const file of files) {
  const ext = extname(file);
  if (!TEXT.has(ext)) continue;
  const source = readFileSync(file, 'utf8');
  const inSite = file.startsWith(join(ROOT, 'site'));
  source.split('\n').forEach((line, i) => {
    if (/[ \t]+$/.test(line)) report(file, i + 1, 'trailing whitespace');
    if (/^ *\t/.test(line)) report(file, i + 1, 'tab indentation');
    if (inSite && /(https?:|["'`(=])\/\/(?!www\.w3\.org\/)\w/.test(line)) report(file, i + 1, 'external URL in the site');
    if (inSite && ext === '.js' && /\b(debugger|console\.log)\b/.test(line)) report(file, i + 1, 'debugging code left in');
  });
  if (!source.endsWith('\n')) report(file, 0, 'no newline at end of file');
  if (ext === '.js') {
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (e) {
      report(file, 0, e.stderr.toString().trim());
    }
    const imports = /^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)|^\s*import\s*['"]([^'"]+)|\bimport\(\s*['"`]([^'"`]+)/gm;
    for (const [, a, b, c] of source.matchAll(imports)) {
      const target = a ?? b ?? c;
      if (target.startsWith('.')) {
        if (!existsSync(join(dirname(file), target))) report(file, 0, `import not found: ${target}`);
      } else if (inSite || !target.startsWith('node:')) {
        report(file, 0, `third-party import: ${target}`);
      }
    }
  }
}

for (const file of site.filter(f => f.endsWith('.html'))) {
  for (const [, target] of readFileSync(file, 'utf8').matchAll(/\b(?:src|href)="([^"#]+)/g)) {
    if (!/^(data:|\.\/$)/.test(target) && !existsSync(join(dirname(file), target))) report(file, 0, `file not found: ${target}`);
  }
}

// Node's test runner passes when it finds no tests, so a moved folder would go unnoticed.
for (const kind of ['unit', 'browser']) {
  if (!walk(join(ROOT, 'test', kind)).some(f => f.endsWith('.test.js'))) problems.push(`no tests in test/${kind}`);
}

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
  if (Object.keys(pkg[key] ?? {}).length) problems.push(`package.json has ${key}`);
}

// Game logic must run and be tested without a page.
const core = join(ROOT, 'site/js/core');
for (const file of walk(core)) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    const [, target] = line.match(/from '([^']+)'/) ?? [];
    if (target && !`${join(dirname(file), target)}/`.startsWith(`${core}/`) && !target.endsWith('/util/math.js')) report(file, i + 1, `core imports ${target}`);
    if (/\b(window|document|navigator|localStorage|performance|requestAnimationFrame)\./.test(line)) report(file, i + 1, 'core uses the browser');
  });
}

// These need their own copy of the brand, because they are read before any script runs.
const { default: brand } = await import('../site/js/brand.js');
const page = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
for (const text of [`<title>${brand.name}</title>`, `content="${brand.description}"`, brand.copyright]) {
  if (!page.includes(text)) problems.push(`site/index.html does not match brand.js: ${text}`);
}
const manifest = JSON.parse(readFileSync(join(ROOT, 'site/manifest.webmanifest'), 'utf8'));
if (manifest.name !== brand.name || manifest.short_name !== brand.name || manifest.description !== brand.description) problems.push('site/manifest.webmanifest does not match brand.js');

// A file missing from this list would break the game offline.
const expected = ['./', ...site.map(f => relative(join(ROOT, 'site'), f)).filter(f => f !== 'sw.js' && f !== 'index.html')].sort();
const listed = [...readFileSync(join(ROOT, 'site/sw.js'), 'utf8').matchAll(/^  '([^']+)',$/gm)].map(m => m[1]);
if (expected.join() !== listed.join()) problems.push(`the file list in site/sw.js should be:\n${expected.map(f => `  '${f}',`).join('\n')}`);

const bytes = site.reduce((n, f) => n + statSync(f).size, 0);
if (bytes > MAX_SITE_BYTES) problems.push(`site is ${bytes} bytes, over the ${MAX_SITE_BYTES} limit`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Checks passed: ${files.length} files, site is ${(bytes / 1000).toFixed(1)} kB`);
