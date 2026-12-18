const { buildEssayDocx } = require('../../docxBuilder');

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

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    const userEssay = String(body.userEssay || '');
    if (!userEssay.trim()) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Không có nội dung bài viết để xuất file Word.' }));
      return;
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

    res.statusCode = 200;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="ielts-writing.docx"');
    res.setHeader('Content-Length', String(docxBuf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.end(docxBuf);
  } catch (err) {
    console.error('[api/export/docx] error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err.message || 'Không thể tạo tệp Word (.docx).' }));
  }
};
