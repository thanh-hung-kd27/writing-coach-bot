const crypto = require('node:crypto');
const {
  evaluateEssay,
  roundIeltsBand,
  parseJsonFromModelText,
  mergeApiEvaluation
} = require('./public/engine/evaluator');
const { findTask1PromptByIdOrText } = require('./public/engine/promptBank');
const {
  DEFAULT_MODEL_ID,
  resolveLanguageModel,
  buildFastProviderOptions,
  sanitizeConnection
} = require('./agentEngine');

const MAX_CACHE_ENTRIES = 120;
const EVAL_CACHE = new Map();

function buildEvaluationCacheKey({ prompt, essayText, taskType, task1PromptId = '', task1SubType = '' }) {
  const normalizedPrompt = String(prompt || '').replace(/\r\n/g, '\n').trim();
  const normalizedEssay = String(essayText || '').replace(/\r\n/g, '\n').trim();
  const payload = [
    'v3',
    taskType === 'task1' ? 'task1' : 'task2',
    String(task1PromptId || '').trim(),
    String(task1SubType || '').trim(),
    normalizedPrompt,
    normalizedEssay
  ].join('\n:::\n');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function getCachedEvaluation(cacheKey) {
  if (!EVAL_CACHE.has(cacheKey)) return null;
  const hit = EVAL_CACHE.get(cacheKey);
  // Refresh LRU order
  EVAL_CACHE.delete(cacheKey);
  EVAL_CACHE.set(cacheKey, hit);
  return JSON.parse(JSON.stringify(hit));
}

function setCachedEvaluation(cacheKey, evaluation) {
  if (!evaluation || evaluation.meta?.engine !== 'examiner-api') return;
  if (EVAL_CACHE.has(cacheKey)) EVAL_CACHE.delete(cacheKey);
  EVAL_CACHE.set(cacheKey, JSON.parse(JSON.stringify(evaluation)));
  if (EVAL_CACHE.size > MAX_CACHE_ENTRIES) {
    const oldestKey = EVAL_CACHE.keys().next().value;
    if (oldestKey) EVAL_CACHE.delete(oldestKey);
  }
}

function clearEvaluationCache() {
  EVAL_CACHE.clear();
}

function calibrateCriterionScore(aiVal, baseVal, { allowDeepDownward = false } = {}) {
  const b = roundIeltsBand(Number.isFinite(Number(baseVal)) ? Number(baseVal) : 5.0);
  const a = Number(aiVal);
  if (!Number.isFinite(a)) return b;
  const minAllowed = allowDeepDownward ? Math.max(0.0, b - 2.0) : Math.max(0.0, b - 0.5);
  const maxAllowed = Math.min(9.0, b + 0.5);
  return roundIeltsBand(Math.max(minAllowed, Math.min(maxAllowed, a)));
}

const AI_ANALYSIS_SYSTEM_PROMPT = `Bạn là Giám khảo IELTS Writing Học thuật (Academic Module) cấp cao, chấm thi khách quan và nghiêm khắc theo thang Band 0.0–9.0 của IELTS Public Band Descriptors.

NGUYÊN TẮC TỐI THƯỢNG — PHÂN TÍCH ĐỘC BẢN THEO TỪNG BÀI, KHÔNG LẶP VĂN MẪU:
1. CẤM TUYỆT ĐỐI viết nhận xét chung chung hoặc mẫu câu lặp lại giữa các bài (như "Đánh giá mức độ trả lời trọn vẹn câu hỏi...", "Lập trường nhất quán, trả lời đầy đủ...", "Cần phát triển thêm lập luận...").
2. MỌI nhận xét (overviewNarrative, strengths, weaknesses, improvements, summary của 4 tiêu chí, và deepAnalysis) PHẢI viết mới hoàn toàn cho riêng bài viết này:
   - Nêu đích danh chủ đề, luận điểm/ý tưởng riêng hoặc xu hướng số liệu cụ thể của BÀI NÀY.
   - Trích dẫn nguyên văn (verbatim) cụm từ/câu tiếng Anh có thật trong bài viết làm bằng chứng.
   - Không bơm điểm lịch sự vào 6.5–7.0; tôn trọng giới hạn cứng nếu bài dưới chuẩn số từ (150/250), chép đề, thiếu Overview hay sai số liệu Task 1.
3. Ngôn ngữ: Giải thích tiếng Việt tự nhiên, sắc bén, giàu chuyên môn khảo thí (không dùng emoji); mọi trích dẫn, gợi ý sửa và từ vựng nâng cấp giữ nguyên tiếng Anh học thuật chuẩn xác.
4. Yêu cầu số lượng gọn, đúng trọng tâm:
   - overviewNarrative: 2–3 câu tổng quan độc bản về chính bài viết này (cách tiếp cận đề, điểm nổi bật thực sự và nút thắt lớn nhất).
   - strengths: tối đa 2 điểm mạnh thực sự gắn bằng chứng trong bài.
   - weaknesses: 1–3 điểm yếu cụ thể đang kéo tụt band của bài này.
   - improvements: 1–3 hành động cải thiện cụ thể gắn trực tiếp với từng điểm yếu kèm ví dụ tiếng Anh nâng cấp ngay từ bài này.
   - Mỗi tiêu chí (task, cohesion, lexical, grammar): summary 2–3 câu riêng cho bài này + đúng 3 mục deepAnalysis (trích quote nguyên văn từ bài viết).
   - lexical.wordUpgrades: 4–5 từ/cụm có thật NGUYÊN VĂN trong bài cần nâng cấp kèm lý do học thuật chi tiết (whyUse) và câu viết lại. Ưu tiên collocation học thuật chuẩn IELTS Band 8.0–9.0 / PhD Academic Style (tránh hoàn toàn từ báo chí/cảm tính như skyrocketed, huge, very, a lot, super).
   - annotations: 0–6 lỗi tiêu biểu nhất có spanText nằm nguyên văn trong bài.`;

function buildStructuredPrompt({ prompt, essayText, taskType, task1PromptId, base }) {
  const taskLabel = taskType === 'task1' ? 'IELTS Academic Writing Task 1' : 'IELTS Academic Writing Task 2';
  const task1Meta = taskType === 'task1' ? findTask1PromptByIdOrText(task1PromptId, prompt) : null;

  const indexedParagraphs = (base.paragraphs || [])
    .map((p, idx) => `[Đoạn ${idx + 1}] ${p.text}`)
    .join('\n\n');

  const signals = [
    `- Số từ tổng: ${base.meta.wordCount} | Hợp lệ sau trừ chép đề: ${base.meta.effectiveWordCount}/${base.meta.minWords}`,
    `- Cấu trúc: ${base.meta.paragraphCount} đoạn, ${base.meta.sentenceCount} câu`,
    base.meta.copiedWordCount > 0 ? `- Sao chép nguyên văn đề: ${base.meta.copiedWordCount} từ` : '',
    base.executiveSummary.hardPenalties.length
      ? `- Phạt cứng kỹ thuật: ${base.executiveSummary.hardPenalties.join(' ; ')}`
      : '- Không có phạt cứng độ dài/chép đề.',
    task1Meta?.groundTruth?.factsSummary
      ? `- DỮ LIỆU GỐC TASK 1 (đối chiếu chính xác): ${task1Meta.groundTruth.factsSummary}`
      : '',
    `- Điểm kỹ thuật tham chiếu (chống bơm điểm): TA/TR=${base.scores.taskAchievement}, CC=${base.scores.coherenceCohesion}, LR=${base.scores.lexicalResource}, GRA=${base.scores.grammaticalRange}`
  ]
    .filter(Boolean)
    .join('\n');

  return `Hãy chấm điểm và viết nhận xét phân tích ĐỘC BẢN (không trùng lặp với bất kỳ bài nào khác) cho bài ${taskLabel} sau.

ĐỀ BÀI:
${prompt || '(Không nhập đề — đánh giá theo chủ đề thực tế của bài)'}

THÔNG SỐ KỸ THUẬT:
${signals}

BÀI VIẾT CỦA THÍ SINH:
${indexedParagraphs || essayText}

YÊU CẦU NGÔN NGỮ BẮT BUỘC: Toàn bộ overviewNarrative, strengths, weaknesses, improvements, summary, aspect, status, note, analysis, whyOrAction, reason và whyUse PHẢI viết bằng TIẾNG VIỆT học thuật tự nhiên (không viết phần giải thích bằng tiếng Anh). Chỉ giữ nguyên TIẾNG ANH thuần túy cho quote, spanText, highlight, original, upgrade, suggestion, sentence, rewrittenSentence và fixedSentence. RIÊNG trường suggestion trong annotations PHẢI chỉ chứa cụm từ tiếng Anh thay thế trực tiếp cho spanText (ví dụ spanText="is" thì suggestion="are"), TUYỆT ĐỐI KHÔNG viết câu hướng dẫn tiếng Việt kiểu "Thay 'is' thành 'are'".`;
}

/**
 * Intentionally flat, unbounded Zod schema (NO .min()/.max() numeric or array bounds,
 * NO nested array-of-arrays) so Gemini's finite-state structured output compiler stays
 * tiny, fast, and never throws "too many states for serving".
 */
function createCompactEvaluationSchema(z) {
  const deepItem = z.object({
    aspect: z.string(),
    status: z.string(),
    tone: z.enum(['success', 'warning', 'danger']),
    location: z.string(),
    quote: z.string(),
    highlight: z.string(),
    note: z.string(),
    analysis: z.string(),
    whyOrAction: z.string()
  });

  const critObj = z.object({
    summary: z.string(),
    deepAnalysis: z.array(deepItem)
  });

  const upgradeItem = z.object({
    original: z.string(),
    location: z.string(),
    sentence: z.string(),
    upgrade: z.string(),
    bandImpact: z.string(),
    whyUse: z.string(),
    rewrittenSentence: z.string()
  });

  return z.object({
    scores: z.object({
      taskAchievement: z.number(),
      coherenceCohesion: z.number(),
      lexicalResource: z.number(),
      grammaticalRange: z.number()
    }),
    executiveSummary: z.object({
      overviewNarrative: z.string(),
      strengths: z.array(z.string()),
      weaknesses: z.array(z.string()),
      improvements: z.array(
        z.object({
          relatedTo: z.string(),
          action: z.string()
        })
      )
    }),
    annotations: z.array(
      z.object({
        sentenceText: z.string(),
        spanText: z.string(),
        criterion: z.enum(['task', 'cohesion', 'lexical', 'grammar']),
        severity: z.enum(['systemic', 'slip', 'style']),
        categoryLabel: z.string(),
        reason: z.string(),
        suggestion: z.string(),
        fixedSentence: z.string()
      })
    ),
    criteria: z.object({
      task: critObj,
      cohesion: critObj,
      lexical: z.object({
        summary: z.string(),
        deepAnalysis: z.array(deepItem),
        wordUpgrades: z.array(upgradeItem)
      }),
      grammar: critObj
    })
  });
}

function hydrateDeepItems(rawItems, essayText, fallbackItems) {
  if (!Array.isArray(rawItems) || !rawItems.length) return fallbackItems;
  const mapped = rawItems
    .filter((item) => item && item.aspect && item.analysis)
    .slice(0, 4)
    .map((item) => {
      const nestedEv = Array.isArray(item.evidence) && item.evidence[0] ? item.evidence[0] : null;
      const q = String(item.quote || nestedEv?.quote || '').trim();
      const loc = String(item.location || nestedEv?.location || 'Trích từ bài viết').trim();
      const hl = String(item.highlight || nestedEv?.highlight || '').trim();
      const nt = String(item.note || nestedEv?.note || '').trim();
      return {
        aspect: String(item.aspect).trim(),
        status: String(item.status || '').trim(),
        tone: ['success', 'warning', 'danger'].includes(item.tone) ? item.tone : 'warning',
        evidence: q
          ? [
              {
                location: loc,
                quote: q,
                highlight: hl,
                note: nt
              }
            ]
          : [],
        analysis: String(item.analysis).trim(),
        whyOrAction: String(item.whyOrAction || '').trim()
      };
    });
  return mapped.length >= 2 ? mapped : fallbackItems;
}

function verifyWordUpgradesAgainstEssay(aiUpgrades, essayText, fallbackUpgrades) {
  const verified = [];
  const seen = new Set();
  if (Array.isArray(aiUpgrades)) {
    for (const u of aiUpgrades) {
      if (!u || !u.original || !u.upgrade || !u.whyUse) continue;
      const orig = String(u.original).trim();
      const upg = String(u.upgrade).trim();
      if (!orig || !upg || orig.toLowerCase() === upg.toLowerCase()) continue;
      if (!essayText.includes(orig)) continue;
      const key = orig.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      verified.push({
        original: orig,
        location: u.location || 'Trong bài viết',
        sentence: u.sentence && u.sentence.includes(orig) ? u.sentence : orig,
        upgrade: upg,
        bandImpact: u.bandImpact || 'Nâng LR',
        whyUse: u.whyUse,
        rewrittenSentence: u.rewrittenSentence || (u.sentence ? u.sentence.replace(orig, upg) : upg),
        isMultiOption: upg.includes('/')
      });
    }
  }
  for (const fb of fallbackUpgrades || []) {
    if (verified.length >= 5) break;
    const key = String(fb.original || '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    verified.push(fb);
  }
  return verified.length ? verified : fallbackUpgrades || [];
}

/**
 * Evaluates an IELTS Writing submission using the live configured LLM (Gemini / Groq / Claude / OpenAI / Gateway)
 * anchored to deterministic metrics & Task 1 ground-truth facts, with instant seamless fallback to local engine.
 */
async function evaluateWithAi({ prompt, essayText, taskType, task1PromptId = '', task1SubType = '', connection = null }) {
  const base = evaluateEssay({ prompt, essayText, taskType, task1PromptId, task1SubType });

  if (base.meta.wordCount < 15 || base.scores.overall <= 1.5) {
    return base;
  }

  const cacheKey = buildEvaluationCacheKey({ prompt, essayText, taskType, task1PromptId, task1SubType });
  const cached = getCachedEvaluation(cacheKey);
  if (cached) {
    return cached;
  }

  const conn = sanitizeConnection(connection);
  const resolved = await resolveLanguageModel(conn, { model: DEFAULT_MODEL_ID });
  const serverFallback =
    conn.provider !== 'auto' ? await resolveLanguageModel({ provider: 'auto' }, { model: DEFAULT_MODEL_ID }) : null;

  const candidates = [];
  const seenKey = new Set();
  const addCandidate = (cand) => {
    if (!cand) return;
    const k = `${cand.provider}::${cand.modelId}`;
    if (seenKey.has(k)) return;
    seenKey.add(k);
    candidates.push(cand);
  };

  addCandidate(resolved);
  const googleConn = resolved?.provider === 'google' ? conn : serverFallback?.provider === 'google' ? { provider: 'auto' } : null;
  if (googleConn && !conn.model) {
    addCandidate(serverFallback);
    for (const backupId of ['gemini-flash-latest', 'gemini-3-flash-preview', 'gemini-3.5-flash']) {
      const b = await resolveLanguageModel({ ...googleConn, provider: 'google', model: backupId }, { model: DEFAULT_MODEL_ID });
      addCandidate(b);
    }
  } else {
    addCandidate(serverFallback);
  }

  if (!candidates.length) {
    return base;
  }

  const aiMod = await import('ai');
  const zodMod = await import('zod');
  const z = zodMod.z || zodMod.default;
  const { generateText, Output } = aiMod;
  const schema = createCompactEvaluationSchema(z);
  const userPrompt = buildStructuredPrompt({ prompt, essayText, taskType, task1PromptId, base });

  const invokeModel = async (target) => {
    try {
      const res = await generateText({
        model: target.modelInstance,
        output: Output.object({ schema }),
        system: AI_ANALYSIS_SYSTEM_PROMPT,
        prompt: userPrompt,
        temperature: 0,
        maxRetries: 0,
        timeout: 22000,
        providerOptions: buildFastProviderOptions(target.provider, target.modelId)
      });
      return res.output;
    } catch (structErr) {
      // Fallback once to JSON-prompted plain text if a provider rejects structured schema constraints
      if (/(schema|constraint|states|json|parse|object)/i.test(String(structErr?.message || ''))) {
        const textRes = await generateText({
          model: target.modelInstance,
          system: `${AI_ANALYSIS_SYSTEM_PROMPT}

QUAN TRỌNG: Chỉ trả về đúng 1 khối JSON hợp lệ (không giải thích ngoài JSON) theo cấu trúc:
{"scores":{"taskAchievement":6.5,"coherenceCohesion":6.5,"lexicalResource":6.0,"grammaticalRange":6.5},"executiveSummary":{"overviewNarrative":"...","strengths":["..."],"weaknesses":["..."],"improvements":[{"relatedTo":"...","action":"..."}]},"annotations":[{"sentenceText":"...","spanText":"...","criterion":"grammar","severity":"slip","categoryLabel":"...","reason":"...","suggestion":"...","fixedSentence":"..."}],"criteria":{"task":{"summary":"...","deepAnalysis":[{"aspect":"...","status":"...","tone":"warning","location":"Đoạn 1","quote":"...","highlight":"...","note":"...","analysis":"...","whyOrAction":"..."}]},"cohesion":{"summary":"...","deepAnalysis":[...]},"lexical":{"summary":"...","deepAnalysis":[...],"wordUpgrades":[{"original":"...","location":"Đoạn 1","sentence":"...","upgrade":"...","bandImpact":"...","whyUse":"...","rewrittenSentence":"..."}]},"grammar":{"summary":"...","deepAnalysis":[...]}}}`,
          prompt: userPrompt,
          temperature: 0,
          maxRetries: 0,
          timeout: 22000,
          providerOptions: buildFastProviderOptions(target.provider, target.modelId)
        });
        return parseJsonFromModelText(textRes.text);
      }
      throw structErr;
    }
  };

  for (let idx = 0; idx < candidates.length; idx++) {
    const target = candidates[idx];
    try {
      let output = null;
      try {
        output = await invokeModel(target);
      } catch (firstErr) {
        const msg = String(firstErr?.message || '');
        if (idx === 0 && /(high demand|overloaded|unavailable|503)/i.test(msg)) {
          await new Promise((r) => setTimeout(r, 750));
          output = await invokeModel(target);
        } else {
          throw firstErr;
        }
      }

      if (!output || typeof output !== 'object') continue;

      // Guardrail: calibrate AI scores tightly against deterministic rubric baseline so repeated runs stay consistent
      const safeScores = {
        taskAchievement: calibrateCriterionScore(output.scores?.taskAchievement, base.scores.taskAchievement, {
          allowDeepDownward: true
        }),
        coherenceCohesion: calibrateCriterionScore(output.scores?.coherenceCohesion, base.scores.coherenceCohesion),
        lexicalResource: calibrateCriterionScore(output.scores?.lexicalResource, base.scores.lexicalResource),
        grammaticalRange: calibrateCriterionScore(output.scores?.grammaticalRange, base.scores.grammaticalRange)
      };
      if (base.meta.effectiveWordCount < base.meta.minWords) {
        safeScores.taskAchievement = Math.min(safeScores.taskAchievement, base.scores.taskAchievement);
      }
      if (base.executiveSummary.hardPenalties.some((p) => p.includes('Sai số liệu') || p.includes('Overview'))) {
        safeScores.taskAchievement = Math.min(safeScores.taskAchievement, Math.max(base.scores.taskAchievement, 5.0));
      }

      const taskDeepHydrated = hydrateDeepItems(output.criteria?.task?.deepAnalysis, essayText, base.criteria.task.deepAnalysis);
      const hasAiTaskDeep = taskDeepHydrated !== base.criteria.task.deepAnalysis;

      const verifiedApiJson = {
        ...output,
        scores: safeScores,
        criteria: {
          task: {
            summary: output.criteria?.task?.summary || base.criteria.task.summary,
            deepAnalysis: taskDeepHydrated,
            outline: hasAiTaskDeep ? [] : base.criteria.task.outline
          },
          cohesion: {
            summary: output.criteria?.cohesion?.summary || base.criteria.cohesion.summary,
            deepAnalysis: hydrateDeepItems(output.criteria?.cohesion?.deepAnalysis, essayText, base.criteria.cohesion.deepAnalysis)
          },
          lexical: {
            summary: output.criteria?.lexical?.summary || base.criteria.lexical.summary,
            deepAnalysis: hydrateDeepItems(output.criteria?.lexical?.deepAnalysis, essayText, base.criteria.lexical.deepAnalysis),
            wordUpgrades: verifyWordUpgradesAgainstEssay(output.criteria?.lexical?.wordUpgrades, essayText, base.criteria.lexical.wordUpgrades)
          },
          grammar: {
            summary: output.criteria?.grammar?.summary || base.criteria.grammar.summary,
            deepAnalysis: hydrateDeepItems(output.criteria?.grammar?.deepAnalysis, essayText, base.criteria.grammar.deepAnalysis)
          }
        }
      };

      const mergedResult = mergeApiEvaluation({
        apiJson: verifiedApiJson,
        prompt,
        essayText,
        taskType,
        task1PromptId,
        task1SubType
      });
      setCachedEvaluation(cacheKey, mergedResult);
      return mergedResult;
    } catch (err) {
      console.error(`[aiEvaluator] ${target.provider}/${target.modelId} fallback:`, err?.message || err);
    }
  }

  return base;
}

module.exports = {
  AI_ANALYSIS_SYSTEM_PROMPT,
  evaluateWithAi,
  verifyWordUpgradesAgainstEssay,
  buildEvaluationCacheKey,
  clearEvaluationCache,
  calibrateCriterionScore
};
