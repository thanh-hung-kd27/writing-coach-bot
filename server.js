const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const EVALUATOR_ENGINE_PATH = path.join(__dirname, 'public', 'engine', 'evaluator.js');
const PROMPT_BANK_ENGINE_PATH = path.join(__dirname, 'public', 'engine', 'promptBank.js');
let evaluatorModule = require('./evaluator');
let evaluatorMtime = fs.statSync(EVALUATOR_ENGINE_PATH).mtimeMs;

function getEvaluator() {
  try {
    const m = fs.statSync(EVALUATOR_ENGINE_PATH).mtimeMs;
    if (m !== evaluatorMtime) {
      delete require.cache[require.resolve('./public/engine/promptBank')];
      delete require.cache[require.resolve('./public/engine/evaluator')];
      delete require.cache[require.resolve('./evaluator')];
      evaluatorModule = require('./evaluator');
      evaluatorMtime = m;
    }
  } catch {
    // Keep previously loaded module
  }
  return evaluatorModule;
}

const { TASK1_TYPES, TASK2_PROMPTS, getTask1Prompts } = require(PROMPT_BANK_ENGINE_PATH);
const { buildEssayDocx } = require('./docxBuilder');
const { getAgentCatalogPayload, runAgentStream, testAiConnection } = require('./agentEngine');

const PORT = Number(process.env.PORT) || 3050;
const HOST = '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify({ evaluations: [] }, null, 2), 'utf8');
  }
}

function readStore() {
  ensureStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : []
    };
  } catch {
    return { evaluations: [] };
  }
}

function writeStore(data) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify({ evaluations: data.evaluations || [] }, null, 2), 'utf8');
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function extractApiReplyText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  const texts = [];
  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const item of step.content) {
        if (item?.type === 'text' && typeof item.text === 'string') {
          texts.push(item.text);
        }
      }
    }
  }
  return texts.join('\n').trim();
}

async function evaluateWithOptionalGeminiApi({ prompt, essayText, taskType, task1PromptId, task1SubType }) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  const evMod = getEvaluator();

  const response = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      'Api-Revision': '2026-05-20'
    },
    body: JSON.stringify({
      model: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
      system_instruction: evMod.EXAMINER_SYSTEM_PROMPT,
      input: evMod.buildExaminerUserPrompt({ prompt, essayText, taskType, task1PromptId })
    })
  });

  if (!response.ok) return null;
  const data = await response.json().catch(() => ({}));
  const replyText = extractApiReplyText(data);
  if (!replyText) return null;

  const parsedJson = evMod.parseJsonFromModelText(replyText);
  return evMod.mergeApiEvaluation({
    apiJson: parsedJson,
    prompt,
    essayText,
    taskType,
    task1PromptId,
    task1SubType
  });
}

function serveStatic(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const fullPath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(fullPath).pipe(res);
}

function createAppServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/prompts') {
        const subType = url.searchParams.get('subType') || 'all';
        return sendJson(res, 200, {
          task1Types: TASK1_TYPES,
          task1Prompts: getTask1Prompts(subType),
          task2Prompts: TASK2_PROMPTS,
          samples: getEvaluator().SAMPLE_ESSAYS
        });
      }

      if (req.method === 'GET' && pathname === '/api/history') {
        const store = readStore();
        return sendJson(res, 200, { evaluations: store.evaluations });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/history/')) {
        const id = pathname.replace('/api/history/', '');
        const store = readStore();
        store.evaluations = store.evaluations.filter((e) => e.id !== id);
        writeStore(store);
        return sendJson(res, 200, { evaluations: store.evaluations });
      }

      if (req.method === 'POST' && pathname === '/api/evaluate') {
        const body = await readBody(req);
        const prompt = String(body.prompt || '').trim();
        const essayText = String(body.essayText || '').trim();
        const taskType = body.taskType === 'task1' ? 'task1' : 'task2';
        const task1PromptId = String(body.task1PromptId || '').trim();
        const task1SubType = String(body.task1SubType || '').trim();

        if (!essayText) {
          return sendJson(res, 400, { error: 'Vui lòng nhập bài viết tiếng Anh trước khi chấm.' });
        }

        let evaluation = null;
        try {
          evaluation = await evaluateWithOptionalGeminiApi({
            prompt,
            essayText,
            taskType,
            task1PromptId,
            task1SubType
          });
        } catch {
          evaluation = null;
        }

        if (!evaluation) {
          evaluation = getEvaluator().evaluateEssay({
            prompt,
            essayText,
            taskType,
            task1PromptId,
            task1SubType
          });
        }

        if (body.saveHistory !== false) {
          const store = readStore();
          store.evaluations.unshift({
            id: `eval_${Date.now()}`,
            createdAt: evaluation.meta.evaluatedAt,
            taskType,
            task1PromptId,
            task1SubType,
            prompt: evaluation.meta.prompt,
            essayText,
            wordCount: evaluation.meta.wordCount,
            scores: evaluation.scores
          });
          store.evaluations = store.evaluations.slice(0, 25);
          writeStore(store);
        }

        return sendJson(res, 200, evaluation);
      }

      if (req.method === 'GET' && pathname === '/api/agent') {
        return sendJson(res, 200, getAgentCatalogPayload());
      }

      if (req.method === 'POST' && pathname === '/api/agent') {
        const body = await readBody(req);

        if (body.action === 'test-connection') {
          const result = await testAiConnection(body.connection);
          return sendJson(res, 200, result);
        }

        const messages = Array.isArray(body.messages) ? body.messages : [];
        if (!messages.length) {
          return sendJson(res, 400, { error: 'Vui lòng nhập nội dung yêu cầu cho AI Agent.' });
        }

        res.writeHead(200, {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Cache-Control': 'no-store, no-transform',
          'X-Accel-Buffering': 'no'
        });
        if (typeof res.flushHeaders === 'function') res.flushHeaders();

        const emit = (eventObj) => {
          if (!res.writableEnded) {
            res.write(`${JSON.stringify(eventObj)}\n`);
          }
        };

        await runAgentStream({
          agent: body.agent,
          context: body.context,
          messages,
          connection: body.connection,
          emit
        });

        if (!res.writableEnded) {
          res.end();
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/export/docx') {
        const body = await readBody(req);
        const userEssay = String(body.userEssay || '');
        if (!userEssay.trim()) {
          return sendJson(res, 400, { error: 'Không có nội dung bài viết để xuất file Word.' });
        }
        const docxBuf = buildEssayDocx({
          taskLabel: String(body.taskLabel || 'IELTS Writing'),
          prompt: String(body.prompt || ''),
          wordCount: Number(body.wordCount) || 0,
          exportedAt: String(body.exportedAt || new Date().toLocaleString('vi-VN')),
          userEssay,
          includeAnalysis: Boolean(body.includeAnalysis),
          evaluation: body.includeAnalysis ? body.evaluation || null : null
        });
        res.writeHead(200, {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': 'attachment; filename="ielts-writing.docx"',
          'Content-Length': docxBuf.length
        });
        res.end(docxBuf);
        return;
      }

      if (req.method === 'GET') {
        return serveStatic(pathname, res);
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Internal Server Error' });
    }
  });
}

function openBrowser(url) {
  let cmd;
  let args;
  if (process.platform === 'win32') {
    cmd = 'cmd';
    args = ['/c', 'start', '', url];
  } else if (process.platform === 'darwin') {
    cmd = 'open';
    args = [url];
  } else {
    cmd = 'xdg-open';
    args = [url];
  }
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
  child.unref();
}

if (require.main === module) {
  ensureStore();
  const shouldOpen = process.argv.includes('--open');
  const appUrl = `http://${HOST}:${PORT}`;
  const server = createAppServer();

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`IELTS Writing Examiner is already running at ${appUrl}`);
      if (shouldOpen) {
        openBrowser(appUrl);
        process.exit(0);
      }
      process.exit(1);
    }
    throw err;
  });

  server.listen(PORT, HOST, () => {
    console.log(`IELTS Writing Examiner running at ${appUrl}`);
    if (shouldOpen) {
      openBrowser(appUrl);
    }
  });
}

module.exports = { createAppServer };
