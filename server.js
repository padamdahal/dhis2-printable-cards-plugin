import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const SRC_DIR = path.join(__dirname, 'src');
const PUBLIC_DIR = path.join(__dirname, 'public');

const app = express();

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

app.use((req, _res, next) => {
  console.log(`${req.ip} - "${req.method} ${req.originalUrl}"`);
  next();
});

app.use(express.static(SRC_DIR));
app.use('/public', express.static(PUBLIC_DIR));
app.use(express.static(PUBLIC_DIR));

// Directory listing fallback (replicates Python SimpleHTTPRequestHandler for src/)
app.get('*', async (req, res, next) => {
  try {
    const reqPath = decodeURIComponent(req.path);
    const resolvedPath = path.resolve(SRC_DIR, '.' + reqPath);

    if (!resolvedPath.startsWith(SRC_DIR)) {
      return res.status(403).send('Forbidden');
    }

    const stat = await fs.stat(resolvedPath).catch(() => null);
    if (!stat || !stat.isDirectory()) {
      return next();
    }

    const entries = await fs.readdir(resolvedPath, { withFileTypes: true });
    entries.sort((a, b) => {
      const aIsHtml = !a.isDirectory() && a.name.endsWith('.html');
      const bIsHtml = !b.isDirectory() && b.name.endsWith('.html');
      if (aIsHtml !== bIsHtml) return aIsHtml ? -1 : 1;
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const baseHref = reqPath.endsWith('/') ? reqPath : `${reqPath}/`;
    const items = entries
      .map((entry) => {
        const suffix = entry.isDirectory() ? '/' : '';
        const href = `${baseHref}${encodeURIComponent(entry.name)}${suffix}`;
        const label = `${escapeHtml(entry.name)}${suffix}`;
        return `<li><a href="${href}">${label}</a></li>`;
      })
      .join('\n');

    const title = `Directory listing for ${escapeHtml(reqPath)}`;
    res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Patient Cards — ${title}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; color: #222; }
    h1 { font-size: 1.25rem; margin-bottom: 1rem; }
    ul { line-height: 1.8; }
    a { color: #1a6bb5; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <hr>
  <ul>
    ${reqPath !== '/' ? '<li><a href="../">../</a></li>' : ''}
    ${items}
  </ul>
  <hr>
</body>
</html>`);
  } catch (err) {
    next(err);
  }
});

app.listen(PORT, HOST, () => {
  console.log(`Serving src/ on http://${HOST}:${PORT}`);
});
