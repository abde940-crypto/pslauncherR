import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';

const BLOCKED_FILES = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
  '/_headers',
]);

app.use((req, res, next) => {
  if (BLOCKED_FILES.has(req.path) || req.path.startsWith('/node_modules')) {
    return res.status(404).end();
  }
  next();
});

app.use(
  express.static(path.join(__dirname, 'public'), {
    dotfiles: 'ignore',
    setHeaders(res, filePath) {
      const rel = path.relative(path.join(__dirname, 'public'), filePath).replaceAll(path.sep, '/');
      if (rel === 'manifest.json') {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      } else if (rel === 'sitemap.xml') {
        res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
      } else if (rel === 'robots.txt') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
      } else if (rel === 'og-image.jpg') {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      }
    },
  })
);

app.use(
  express.static(__dirname, {
    dotfiles: 'ignore',
    index: 'index.html',
    setHeaders(res, filePath) {
      const rel = path.relative(__dirname, filePath).replaceAll(path.sep, '/');
      if (
        rel.startsWith('assets/') ||
        rel.startsWith('public/assets/') ||
        rel.startsWith('fonts/') ||
        rel.startsWith('sounds/')
      ) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (rel === 'js/bundles/launcher.js' || rel === 'js/bundles/chunk-6H3MMM2L.js') {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      } else if (rel.startsWith('js/bundles/') || rel.startsWith('css/')) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      }
    },
  })
);

app.use((req, res) => {
  if (req.method === 'GET' && req.accepts('html') && !path.extname(req.path)) {
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
  res.status(404).end();
});

app.listen(port, host, () => {
  console.log(`Server listening on http://${host}:${port}`);
});
