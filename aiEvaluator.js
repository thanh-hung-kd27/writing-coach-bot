const {
  evaluateEssay,
  mergeApiEvaluation
} = require('./public/engine/evaluator');
const { findTask1PromptByIdOrText } = require('./public/engine/promptBank');
const {
  DEFAULT_MODEL_ID,
  resolveLanguageModel,
  buildFastProviderOptions,
  sanitizeConnection
} = require('./agentEngine');

const AI_ANALYSIS_SYSTEM_PROMPT = `Bạn là Giám khảo IELTS Writing Học thuật (Academic Module) cấp cao, chấm thi cực kỳ khách quan, nghiêm khắc trên toàn bộ thang Band 0.0–9.0 theo IELTS Public Band Descriptors.

NGUYÊN TẮC TỐI THƯỢNG — CHỐNG RẬP KHUÔN, MỖI BÀI MỘT PHÂN TÍCH RIÊNG BIỆT:
1. TUYỆT ĐỐI CẤM dùng câu nhận xét chung chung, văn mẫu lặp lại giữa các bài (như "Đánh giá mức độ trả lời trọn vẹn câu hỏi...", "Lập trường nhất quán, trả lời đầy đủ các vế...", "Cần phát triển thêm lập luận...").
2. MỌI câu nhận xét (overviewNarrative, strengths, weaknesses, improvements, summary của 4 tiêu chí, và từng mục deepAnalysis) PHẢI phản ánh đích danh:
   - Chủ đề cụ thể, góc nhìn/lập luận riêng hoặc xu hướng số liệu cụ thể của BÀI VIẾT NÀY.
   - Trích dẫn trực tiếp nguyên văn cụm từ / câu tiếng Anh (verbatim) nằm trong chính bài viết của thí sinh để làm bằng chứng.
   - Đánh giá đa dạng sắc thái: chỉ ra đúng điểm hay thật sự của bài này (nếu có) và đúng nút thắt đặc trưng đang giữ bài này ở mức band hiện tại.
3. KHÔNG bơm điểm lịch sự lên 6.5–7.0. Phải tôn trọng các giới hạn cứng từ báo cáo kỹ thuật nền (số từ hợp lệ dưới chuẩn 150/250, sao chép nguyên văn đề, thiếu Overview ở Task 1, sai số liệu Task 1).
4. Ngôn ngữ: Giải thích và phân tích bằng tiếng Việt sắc bén, tự nhiên, giàu chuyên môn khảo thí (không dùng emoji); mọi trích dẫn, ví dụ sửa và nâng cấp giữ nguyên tiếng Anh học thuật chuẩn xác.
5. Yêu cầu bắt buộc cho từng trường:
   - executiveSummary.overviewNarrative: Đoạn tổng quan 2–3 câu sắc nét, mang tính cá nhân hóa cao cho riêng bài viết này (nêu rõ bài này tiếp cận đề như thế nào, điểm nổi bật thực sự nằm ở đâu, và rào cản lớn nhất ngăn bài lên band cao hơn).
   - executiveSummary.strengths (0–2 mục) & weaknesses (1–3 mục): Ngắn gọn, đích danh, gắn bằng chứng thực tế trong bài.
   - executiveSummary.improvements (1–4 mục): Mỗi mục gồm relatedTo và action cụ thể, gắn chặt với từng điểm yếu đã nêu kèm ví dụ cải thiện ngay trên chính ý tưởng của bài này.
   - criteria.{task, cohesion, lexical, grammar}.summary: 2–3 câu nhận xét chuyên sâu dành riêng cho bài viết này (không liệt kê máy móc các chỉ số đếm từ vốn đã hiện trong ô số liệu).
   - criteria.{task, cohesion, lexical, grammar}.deepAnalysis (đúng 3 mục mỗi tiêu chí):
     * aspect: Tên khía cạnh cụ thể phát hiện trong bài này (đa dạng cách đặt tên theo nội dung bài).
     * evidence: Trích nguyên văn 1 câu hoặc mệnh đề tiếng Anh có thật trong bài viết kèm vị trí (ví dụ: "Đoạn 2, câu 1") và highlight là cụm từ then chốt nằm nguyên văn trong quote.
     * analysis: Phân tích trực tiếp bằng chứng đó tác động thế nào tới thang Band Descriptors.
     * whyOrAction: Hướng nâng cấp cụ thể áp dụng ngay cho câu/đoạn đó.
   - criteria.lexical.wordUpgrades (4–6 mục): Chọn các từ/cụm từ CÓ THẬT NGUYÊN VĂN trong bài viết (original phải khớp chính xác từng ký tự với một cụm trong sentence, và sentence phải nằm trong bài viết). Giải thích rõ whyUse (vì sao nên dùng từ thay thế này về mặt sắc thái nghĩa, collocation tự nhiên và văn phong học thuật IELTS/PhD) và cung cấp rewrittenSentence.
   - annotations (0–8 mục quan trọng nhất): spanText PHẢI là chuỗi con xuất hiện nguyên văn trong bài viết.`;

function buildStructuredPrompt({ prompt, essayText, taskType, task1PromptId, base }) {
  const taskLabel = taskType === 'task1' ? 'IELTS Academic Writing Task 1' : 'IELTS Academic Writing Task 2';
  const task1Meta = taskType === 'task1' ? findTask1PromptByIdOrText(task1PromptId, prompt) : null;

  const indexedParagraphs = (base.paragraphs || [])
    .map((p, idx) => `[Đoạn ${idx + 1}] ${p.text}`)
    .join('\n\n');

  const signals = [
    `- Số từ tổng: ${base.meta.wordCount} từ | Số từ hợp lệ sau trừ chép đề: ${base.meta.effectiveWordCount}/${base.meta.minWords} từ`,
    `- Số đoạn: ${base.meta.paragraphCount} | Số câu: ${base.meta.sentenceCount}`,
    base.meta.copiedWordCount > 0 ? `- Phát hiện chép nguyên văn đề bài: ${base.meta.copiedWordCount} từ` : '',
    base.executiveSummary.hardPenalties.length
      ? `- Cảnh báo phạt cứng kỹ thuật: ${base.executiveSummary.hardPenalties.join(' ; ')}`
      : '- Không có phạt cứng độ dài/chép đề.',
    task1Meta?.groundTruth?.factsSummary
      ? `- DỮ LIỆU GỐC TASK 1 (bắt buộc đối chiếu chính xác): ${task1Meta.groundTruth.factsSummary}`
      : '',
    `- Tham chiếu điểm kỹ thuật ban đầu (chỉ để chống bơm điểm, bạn hãy chấm chính xác theo chất lượng lập luận & ngôn ngữ thực tế): TA/TR=${base.scores.taskAchievement}, CC=${base.scores.coherenceCohesion}, LR=${base.scores.lexicalResource}, GRA=${base.scores.grammaticalRange}`
  ]
    .filter(Boolean)
    .join('\n');

  return `Hãy chấm và viết bộ phân tích chuyên sâu ĐỘC BẢN, KHÔNG RẬP KHUÔN cho bài thi ${taskLabel} dưới đây.

ĐỀ BÀI:
${prompt || '(Thí sinh không nhập đề bài cụ thể — hãy đánh giá dựa trên chủ đề tự suy ra từ bài viết)'}

THÔNG SỐ KỸ THUẬT NỀN:
${signals}

BÀI VIẾT CỦA THÍ SINH (trích dẫn verbatim từ đúng nội dung này):
${indexedParagraphs || essayText}`;
}

function createEvaluationZodSchema(z) {
  const evidenceSchema = z.object({
    location: z.string().describe('Vị trí trong bài, ví dụ: Mở bài, câu 2 hoặc Đoạn 2, câu 1'),
    quote: z.string().describe('Trích dẫn nguyên văn câu hoặc mệnh đề tiếng Anh có thật trong bài viết'),
    highlight: z.string().describe('Cụm từ then chốt nằm nguyên văn trong quote để bôi đậm/đánh dấu'),
    note: z.string().describe('Ghi chú ngắn gọn về bằng chứng này')
  });

  const deepItemSchema = z.object({
    aspect: z.string().describe('Tên khía cạnh phân tích cụ thể cho bài này'),
    status: z.string().describe('Nhãn trạng thái ngắn gọn (3–6 từ), ví dụ: Lập trường rõ ràng, Thiếu chiều sâu giải thích'),
    tone: z.enum(['success', 'warning', 'danger']),
    evidence: z.array(evidenceSchema).min(1).max(2),
    analysis: z.string().describe('Phân tích chuyên sâu gắn trực tiếp bằng chứng vừa trích với IELTS Band Descriptors'),
    whyOrAction: z.string().describe('Hướng dẫn cải thiện cụ thể ngay trên câu/đoạn này')
  });

  const criterionSchema = z.object({
    summary: z.string().describe('2–3 câu nhận xét tổng hợp sắc bén dành riêng cho bài viết này ở tiêu chí này'),
    deepAnalysis: z.array(deepItemSchema).min(2).max(4)
  });

  const wordUpgradeSchema = z.object({
    original: z.string().describe('Từ hoặc cụm từ tiếng Anh xuất hiện NGUYÊN VĂN trong bài viết'),
    location: z.string().describe('Vị trí xuất hiện, ví dụ: Đoạn 2, câu 1'),
    sentence: z.string().describe('Câu gốc nguyên văn trong bài chứa cụm original'),
    upgrade: z.string().describe('Từ hoặc collocation học thuật nâng cấp tự nhiên, phù hợp văn phong IELTS/PhD'),
    bandImpact: z.string().describe('Tác động lên tiêu chí, ví dụ: Nâng LR 6.5 → 7.5+'),
    whyUse: z.string().describe('Giải thích chi tiết bằng tiếng Việt lý do nên dùng từ này (sắc thái nghĩa, collocation, register)'),
    rewrittenSentence: z.string().describe('Câu gốc sau khi thay bằng cụm nâng cấp')
  });

  return z.object({
    scores: z.object({
      taskAchievement: z.number().min(0).max(9),
      coherenceCohesion: z.number().min(0).max(9),
      lexicalResource: z.number().min(0).max(9),
      grammaticalRange: z.number().min(0).max(9)
    }),
    executiveSummary: z.object({
      overviewNarrative: z
        .string()
        .describe('Đoạn tổng quan 2–3 câu độc bản nhận xét trực tiếp bài viết này: cách tiếp cận chủ đề, ưu điểm nổi bật và điểm nghẽn chính'),
      strengths: z.array(z.string()).max(2),
      weaknesses: z.array(z.string()).min(1).max(3),
      improvements: z
        .array(
          z.object({
            relatedTo: z.string().describe('Tên nhóm điểm yếu tương ứng'),
            action: z.string().describe('Hành động cải thiện cụ thể kèm ví dụ trực tiếp từ bài viết này')
          })
        )
        .min(1)
        .max(4)
    }),
    annotations: z
      .array(
        z.object({
          sentenceText: z.string(),
          spanText: z.string().describe('Chuỗi con xuất hiện NGUYÊN VĂN trong bài viết'),
          criterion: z.enum(['task', 'cohesion', 'lexical', 'grammar']),
          severity: z.enum(['systemic', 'slip', 'style']),
          categoryLabel: z.string(),
          reason: z.string(),
          suggestion: z.string(),
          fixedSentence: z.string()
        })
      )
      .max(8),
    criteria: z.object({
      task: criterionSchema,
      cohesion: criterionSchema,
      lexical: criterionSchema.extend({
        wordUpgrades: z.array(wordUpgradeSchema).min(2).max(6)
      }),
      grammar: criterionSchema
    })
  });
}

function verifyQuotesAgainstEssay(deepItems, essayText, fallbackItems) {
  if (!Array.isArray(deepItems) || !deepItems.length) return fallbackItems;
  const lowerEssay = String(essayText || '').toLowerCase();
  const cleaned = deepItems
    .filter((item) => item && item.aspect && item.analysis)
    .map((item) => {
      const validEvidence = (Array.isArray(item.evidence) ? item.evidence : []).filter((ev) => {
        if (!ev || !ev.quote) return false;
        const q = String(ev.quote).trim();
        if (q.length < 4) return false;
        // Accept exact match or normalized whitespace/quote match
        const normQ = q.replace(/\s+/g, ' ').toLowerCase();
        const normEssay = lowerEssay.replace(/\s+/g, ' ');
        return normEssay.includes(normQ.slice(0, Math.min(normQ.length, 28)));
      });
      return {
        ...item,
        evidence: validEvidence.length ? validEvidence : item.evidence?.slice(0, 1) || []
      };
    });
  return cleaned.length >= 2 ? cleaned : fallbackItems;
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
  // Top up cleanly from deterministic essay-grounded upgrades if fewer than 3 verified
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
 * Evaluates an IELTS Writing submission using the configured live LLM (Gemini / Groq / Claude / OpenAI / Gateway)
 * anchored to deterministic metrics & Task 1 ground-truth facts, with instant seamless fallback to local engine.
 */
async function evaluateWithAi({ prompt, essayText, taskType, task1PromptId = '', task1SubType = '', connection = null }) {
  const base = evaluateEssay({ prompt, essayText, taskType, task1PromptId, task1SubType });

  // Do not spend LLM calls on empty or gibberish text
  if (base.meta.wordCount < 15 || base.scores.overall <= 1.5) {
    return base;
  }

  const conn = sanitizeConnection(connection);
  const resolved = await resolveLanguageModel(conn, { model: DEFAULT_MODEL_ID });
  if (!resolved) {
    return base;
  }

  const candidates = [resolved];
  if (resolved.provider === 'google' && !conn.model) {
    for (const backupId of ['gemini-3.5-flash', 'gemini-3.8-flash']) {
      if (backupId !== resolved.modelId) {
        const b = await resolveLanguageModel({ ...conn, provider: 'google', model: backupId }, { model: DEFAULT_MODEL_ID });
        if (b) candidates.push(b);
      }
    }
  }

  const aiMod = await import('ai');
  const zodMod = await import('zod');
  const z = zodMod.z || zodMod.default;
  const { generateText, Output } = aiMod;
  const schema = createEvaluationZodSchema(z);
  const userPrompt = buildStructuredPrompt({ prompt, essayText, taskType, task1PromptId, base });

  for (const target of candidates) {
    try {
      const { output } = await generateText({
        model: target.modelInstance,
        output: Output.object({ schema }),
        system: AI_ANALYSIS_SYSTEM_PROMPT,
        prompt: userPrompt,
        temperature: 0.55,
        maxRetries: 0,
        timeout: 22000,
        providerOptions: buildFastProviderOptions(target.provider, target.modelId)
      });

      if (!output || typeof output !== 'object') continue;

      // Guardrail: enforce hard-penalty ceilings from deterministic engine so AI never inflates under-length/fabricated essays
      const safeScores = { ...output.scores };
      if (base.meta.effectiveWordCount < base.meta.minWords) {
        safeScores.taskAchievement = Math.min(safeScores.taskAchievement, base.scores.taskAchievement + 0.5);
      }
      if (base.executiveSummary.hardPenalties.some((p) => p.includes('Sai số liệu') || p.includes('Overview'))) {
        safeScores.taskAchievement = Math.min(safeScores.taskAchievement, Math.max(base.scores.taskAchievement + 0.5, 5.0));
      }

      const verifiedApiJson = {
        ...output,
        scores: safeScores,
        criteria: {
          task: {
            summary: output.criteria?.task?.summary || base.criteria.task.summary,
            deepAnalysis: verifyQuotesAgainstEssay(output.criteria?.task?.deepAnalysis, essayText, base.criteria.task.deepAnalysis)
          },
          cohesion: {
            summary: output.criteria?.cohesion?.summary || base.criteria.cohesion.summary,
            deepAnalysis: verifyQuotesAgainstEssay(output.criteria?.cohesion?.deepAnalysis, essayText, base.criteria.cohesion.deepAnalysis)
          },
          lexical: {
            summary: output.criteria?.lexical?.summary || base.criteria.lexical.summary,
            deepAnalysis: verifyQuotesAgainstEssay(output.criteria?.lexical?.deepAnalysis, essayText, base.criteria.lexical.deepAnalysis),
            wordUpgrades: verifyWordUpgradesAgainstEssay(output.criteria?.lexical?.wordUpgrades, essayText, base.criteria.lexical.wordUpgrades)
          },
          grammar: {
            summary: output.criteria?.grammar?.summary || base.criteria.grammar.summary,
            deepAnalysis: verifyQuotesAgainstEssay(output.criteria?.grammar?.deepAnalysis, essayText, base.criteria.grammar.deepAnalysis)
          }
        }
      };

      const merged = mergeApiEvaluation({
        apiJson: verifiedApiJson,
        prompt,
        essayText,
        taskType,
        task1PromptId,
        task1SubType
      });

      return merged;
    } catch (err) {
      console.error(`[aiEvaluator] ${target.provider}/${target.modelId} fallback:`, err?.message || err);
    }
  }

  return base;
}

module.exports = {
  AI_ANALYSIS_SYSTEM_PROMPT,
  evaluateWithAi,
  verifyWordUpgradesAgainstEssay
};
