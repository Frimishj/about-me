const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT) || 3000;
const publicDir = path.join(__dirname, '..', 'public');
const dataDir = path.join(__dirname, '..', 'data');
const messagesFile = path.join(dataDir, 'messages.jsonl');
const maxBodyBytes = 8 * 1024;
const rateWindowMs = 10 * 60 * 1000;
const rateLimit = 3;
const submissionsByIp = new Map();

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(payload));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    let tooLarge = false;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBodyBytes) tooLarge = true;
      else if (!tooLarge) body += chunk;
    });
    request.on('end', () => {
      if (tooLarge) {
        reject(Object.assign(new Error('Request body is too large'), { statusCode: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON'), { statusCode: 400 }));
      }
    });
    request.on('error', reject);
  });
}

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, maxLength) : '';
}

function checkRateLimit(ip, now) {
  const recent = (submissionsByIp.get(ip) || []).filter((timestamp) => now - timestamp < rateWindowMs);
  if (recent.length >= rateLimit) {
    submissionsByIp.set(ip, recent);
    return false;
  }
  recent.push(now);
  submissionsByIp.set(ip, recent);
  return true;
}

async function saveMessage(message) {
  await fs.promises.mkdir(dataDir, { recursive: true });
  await fs.promises.appendFile(messagesFile, `${JSON.stringify(message)}\n`, { mode: 0o600 });
}

async function handleContact(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('allow', 'POST');
    sendJson(response, 405, { error: 'Only POST is supported' });
    return;
  }

  const ip = request.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(ip, Date.now())) {
    sendJson(response, 429, { error: '提交太频繁，请稍后再试。' });
    return;
  }

  try {
    const input = await readJsonBody(request);
    const name = cleanText(input.name, 80);
    const email = cleanText(input.email, 254).toLowerCase();
    const messageText = typeof input.message === 'string' ? input.message.trim().slice(0, 2000) : '';
    const errors = {};

    if (name.length < 2) errors.name = '姓名至少需要 2 个字符。';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = '请输入有效的邮箱地址。';
    if (messageText.length < 10) errors.message = '留言至少需要 10 个字符。';
    if (Object.keys(errors).length) {
      sendJson(response, 400, { error: '请检查表单内容。', fields: errors });
      return;
    }

    const record = { id: require('node:crypto').randomUUID(), name, email, message: messageText, createdAt: new Date().toISOString() };
    await saveMessage(record);
    sendJson(response, 201, { ok: true, message: '收到啦，谢谢你的留言！' });
  } catch (error) {
    if (response.headersSent || response.destroyed) return;
    sendJson(response, error.statusCode || 500, {
      error: error.statusCode ? error.message : '暂时无法保存留言，请稍后再试。',
    });
  }
}

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname;

  if (pathname === '/health' && request.method === 'GET') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }
  if (pathname === '/api/contact') {
    await handleContact(request, response);
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { allow: 'GET, HEAD' });
    response.end('Method not allowed');
    return;
  }

  const requestedFile = pathname === '/' ? 'index.html' : pathname.slice(1);
  const filePath = path.resolve(publicDir, requestedFile);
  if (!filePath.startsWith(`${publicDir}${path.sep}`) && filePath !== path.join(publicDir, 'index.html')) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, { 'content-type': contentTypes[path.extname(filePath)] || 'application/octet-stream' });
    response.end(request.method === 'HEAD' ? undefined : content);
  });
});

server.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
