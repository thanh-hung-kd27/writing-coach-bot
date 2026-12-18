const { TASK1_TYPES, TASK2_PROMPTS, getTask1Prompts } = require('../public/engine/promptBank');
const { SAMPLE_ESSAYS } = require('../public/engine/evaluator');

module.exports = (req, res) => {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  try {
    const url = new URL(req.url || '/api/prompts', 'http://localhost');
    const subType = (req.query && req.query.subType) || url.searchParams.get('subType') || 'all';

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        task1Types: TASK1_TYPES,
        task1Prompts: getTask1Prompts(subType),
        task2Prompts: TASK2_PROMPTS,
        samples: SAMPLE_ESSAYS
      })
    );
  } catch (err) {
    console.error('[api/prompts] error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Không thể tải danh sách đề bài.' }));
  }
};
