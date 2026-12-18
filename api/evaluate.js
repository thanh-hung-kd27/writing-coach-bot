const {
  EXAMINER_SYSTEM_PROMPT,
  evaluateEssay,
  buildExaminerUserPrompt,
  parseJsonFromModelText,
  mergeApiEvaluation
} = require('../public/engine/evaluator');

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    try {
      return Promise.resolve(req.body.trim() ? JSON.parse(req.body) : {});
    } catch {
      return Promise.reject(new Error('Invalid JSON body'));
    }
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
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

  const response = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      'Api-Revision': '2026-05-20'
    },
    body: JSON.stringify({
      model: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
      system_instruction: EXAMINER_SYSTEM_PROMPT,
      input: buildExaminerUserPrompt({ prompt, essayText, taskType, task1PromptId })
    })
  });

  if (!response.ok) return null;
  const data = await response.json().catch(() => ({}));
  const replyText = extractApiReplyText(data);
  if (!replyText) return null;

  const parsedJson = parseJsonFromModelText(replyText);
  return mergeApiEvaluation({
    apiJson: parsedJson,
    prompt,
    essayText,
    taskType,
    task1PromptId,
    task1SubType
  });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    const prompt = String(body.prompt || '').trim();
    const essayText = String(body.essayText || '').trim();
    const taskType = body.taskType === 'task1' ? 'task1' : 'task2';
    const task1PromptId = String(body.task1PromptId || '').trim();
    const task1SubType = String(body.task1SubType || '').trim();

    if (!essayText) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Vui lòng nhập bài viết tiếng Anh trước khi chấm.' }));
      return;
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
    } catch (apiErr) {
      console.error('[api/evaluate] optional Gemini API fallback:', apiErr.message);
      evaluation = null;
    }

    if (!evaluation) {
      evaluation = evaluateEssay({
        prompt,
        essayText,
        taskType,
        task1PromptId,
        task1SubType
      });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(evaluation));
  } catch (err) {
    console.error('[api/evaluate] error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
  }
};
