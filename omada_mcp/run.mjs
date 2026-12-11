// Translate Home Assistant app options into omada-mcp's environment,
// run upstream on loopback only, and expose it through a bearer-token
// proxy. Secrets stay in options.json and process memory; none are logged.
import { spawn } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';

const o = JSON.parse(readFileSync('/data/options.json', 'utf8'));
const UPSTREAM_PORT = 3001;

const env = {
  ...process.env,
  OMADA_BASE_URL: o.omada_base_url,
  OMADA_CLIENT_ID: o.omada_client_id,
  OMADA_CLIENT_SECRET: o.omada_client_secret,
  OMADA_OMADAC_ID: o.omada_id,
  OMADA_STRICT_SSL: String(o.strict_ssl ?? true),
  MCP_SERVER_USE_HTTP: 'true',
  MCP_HTTP_BIND_ADDR: '127.0.0.1',
  MCP_HTTP_PORT: String(UPSTREAM_PORT),
  MCP_TOOL_PROFILE: o.tool_profile ?? 'read-only',
};
if (o.omada_site_id) env.OMADA_SITE_ID = o.omada_site_id;
if (o.omada_web_username) env.OMADA_WEB_USERNAME = o.omada_web_username;
if (o.omada_web_password) env.OMADA_WEB_PASSWORD = o.omada_web_password;

const token = Buffer.from(o.mcp_token ?? '');
if (token.length < 16) {
  console.error('mcp_token must be at least 16 characters');
  process.exit(1);
}

function fromTailscale(req) {
  // Tailscale peers use 100.64.0.0/10; the tailnet itself is the auth.
  const a = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
  const m = /^100\.(\d+)\./.exec(a);
  return !!m && +m[1] >= 64 && +m[1] <= 127;
}

function authorized(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
  if (!m) return false;
  const given = Buffer.from(m[1]);
  return given.length === token.length && timingSafeEqual(given, token);
}

const child = spawn(process.execPath, ['/app/dist/index.js'], {
  env,
  stdio: 'inherit',
});

const server = createServer((req, res) => {
  const isHealth = req.method === 'GET' && req.url === '/healthz';
  if (!isHealth && !authorized(req) && !fromTailscale(req)) {
    console.log(`401 for ${req.method} ${req.url} from ${req.socket.remoteAddress}`);
    res.writeHead(401, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'unauthorized' }));
    return;
  }
  const headers = { ...req.headers };
  delete headers.authorization;
  headers.host = `127.0.0.1:${UPSTREAM_PORT}`;
  const up = request(
    { host: '127.0.0.1', port: UPSTREAM_PORT, method: req.method, path: req.url, headers },
    (upRes) => {
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    },
  );
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'upstream unavailable' }));
  });
  req.pipe(up);
});
server.listen(18300, '0.0.0.0');

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => child.kill(sig));
}
child.on('exit', (code, signal) => {
  process.exit(signal ? 1 : (code ?? 1));
});
