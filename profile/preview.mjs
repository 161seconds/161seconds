import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);

createServer(async (req, res) => {
  try {
    if (req.url === '/') {
      const readme = await readFile(new URL('README.md', root), 'utf8');
      const sections = ['light', 'dark'].map(theme => {
        const markup = readme.replace(/<source[^>]+>/g, '').replace(/-light\.svg(?=")/g, `-${theme}.svg`);
        return `<section class="${theme}"><article><h1>${theme} preview</h1>${markup}</article></section>`;
      }).join('');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>GitHub profile preview</title>
<style>*{box-sizing:border-box}body{margin:0;font:16px system-ui}section{padding:24px 16px}.light{background:white;color:#1f2328}.dark{background:#0d1117;color:#f0f6fc}article{max-width:896px;margin:auto;padding:32px;border:1px solid #8885;border-radius:6px}h1{margin:0 0 16px;font-size:16px;text-transform:capitalize}p{margin:0 0 12px}img{vertical-align:middle;height:auto;max-width:100%}a{display:inline}@media(max-width:600px){article{padding:8px}}</style>
${sections}</html>`);
    } else if (/^\/profile\/cards\/[a-z0-9-]+\.svg$/.test(req.url)) {
      const svg = await readFile(new URL(req.url.slice(1), root));
      res.setHeader('Content-Type', 'image/svg+xml');
      res.end(svg);
    } else {
      res.writeHead(404).end();
    }
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}).listen(port, host, () => console.log(`http://${host}:${port}/`));
