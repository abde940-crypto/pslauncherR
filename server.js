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
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

const CANONICAL_DIRS = new Set([
  '/games',
  '/themes',
  '/remote-play-guide',
  '/controllers',
  '/faq',
]);

app.use((req, res, next) => {
  if (req.method === 'GET' && CANONICAL_DIRS.has(req.path)) {
    return res.redirect(301, req.path + '/');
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
      } else if (rel.endsWith('.html')) {
        res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
        res.setHeader('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1');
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
      if (rel === 'index.html') {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        res.setHeader('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1');
      } else if (
        rel.startsWith('assets/') ||
        rel.startsWith('public/assets/') ||
        rel.startsWith('fonts/') ||
        rel.startsWith('sounds/') ||
        rel.startsWith('media/')
      ) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (rel === 'js/dist/chunk-6H3MMM2L.js') {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      } else if (rel.startsWith('js/dist/') || rel.startsWith('css/')) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      }
    },
  })
);

app.use((req, res) => {
  if (req.method === 'GET' && req.accepts('html') && !path.extname(req.path)) {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.setHeader('X-Robots-Tag', 'index, follow, max-image-preview:large, max-snippet:-1');
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
  res.status(404).end();
});

app.listen(port, host, () => {
  console.log(`Server listening on http://${host}:${port}`);
});
