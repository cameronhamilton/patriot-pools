const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = {'.woff2':'font/woff2','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml'};

function server() {
  return http.createServer((req,res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const url = pathname.replace(/^\/patriot-pools\//,'/').replace(/^\/compact\.html$/,'/').replace(/\/$/, '/index.html');
    if (!/^\/(?:(?:app|assets|styles|sample|mockups)\/[\w/-]+\.[\w.]+|(?:index|lobby)\.html)$/.test(url) || !types[path.extname(url)]) {
      res.writeHead(404).end();
      return;
    }
    fs.readFile(path.join(root, url), (err, bytes) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, {'Content-Type':types[path.extname(url)],'Cache-Control':'no-cache'});
      res.end(bytes);
    });
  });
}
module.exports = server;
if (require.main === module) {
  const port = Number(process.env.PORT || 4173);
  server().listen(port, '127.0.0.1', () => console.log('Patriot Pools at http://127.0.0.1:'+port+'/'));
}
