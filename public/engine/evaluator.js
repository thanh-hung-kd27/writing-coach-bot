(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./promptBank'));
  } else {
    root.IeltsEvaluator = factory(root.IeltsPromptBank);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (promptBank) {
const { TASK1_PROMPTS, TASK2_PROMPTS, findTask1PromptByIdOrText } = promptBank;

/**
 * Official-grade System Prompt for LLM API structured JSON evaluation.
 * Strictly aligned with IELTS Public Band Descriptors (Band 0.0–9.0) and matches the UI schema 1-to-1.
 */
const EXAMINER_SYSTEM_PROMPT = `You are a Senior Certified IELTS Writing Examiner (Academic Module).
Evaluate the candidate's essay objectively across the full IELTS band scale (0.0 to 9.0) based strictly on official IELTS Public Band Descriptors. Never inflate scores politely into 6.5–7.0.

CORE SCORING PRINCIPLES:
1. Four Official Criteria (each scored 0.0–9.0 in 0.5 increments):
   - Task Achievement (Task 1) / Task Response (Task 2):
     * Task 1: Mandatory clear Overview (absence caps TA at <= 5.0). Verify factual accuracy of every number and unit against the provided source data; penalize fabricated/misread data. Assess grouping/comparison strategy (or chronological sequence + passive voice for Process; spatial/change language for Map). Penalize personal opinions.
     * Task 2: Check full coverage of ALL parts of the prompt (partial coverage caps TR at <= 5.5), position consistency, depth of explanation/examples, and balanced academic hedging ("tend to", "is likely to") vs sweeping absolutes ("always", "all people").
   - Coherence & Cohesion (CC): Logical paragraphing, clear topic sentences, natural referencing chains ("this", "such", "the former"), and penalize mechanical sentence-initial linker overuse ("Firstly", "Secondly", "Moreover", "In conclusion").
   - Lexical Resource (LR): Distinguish natural collocations from forced/unnatural C2-wannabe usage; detect repetition, word form, spelling, word choice, and informal register/contractions.
   - Grammatical Range & Accuracy (GRA): Assess syntactic variety, sentence boundaries (comma splices, fragments), and distinguish systemic errors (impeding clarity) from occasional slips.
2. Hard Penalties:
   - Under word count (Task 1 < 150 words, Task 2 < 250 words): apply clear TA/TR deduction proportional to shortfall.
   - Verbatim prompt copying: exclude copied strings from effective word count and penalize TA/TR & LR.
   - Memorized clichés/templates ("in this day and age", "every coin has two sides", "double-edged sword"): penalize LR & TA/TR.
3. Overall Band Rounding & Ceiling Cap:
   - Compute exact IELTS rounding on the 4-criterion mean (0.25 -> 0.5, 0.75 -> 1.0).
   - Prevent skew: if the weakest criterion is <= 4.0, Overall cannot exceed weakest + 1.0; if <= 5.5, Overall cannot exceed weakest + 1.5.
4. Output Requirements (Vietnamese explanations, exact English quotes):
   - Return ONLY valid JSON matching the exact requested schema.
   - Executive summary: maximum 2 genuine evidence-backed strengths, maximum 3 weaknesses pulling the band down, AND a corresponding "improvements" array (each item: { relatedTo, action }) specifying concrete, actionable improvements directly linked to each weakness with real examples from the essay.
   - Inline annotations: every issue must include exact substring spanText present in sentenceText, classification, concise reason explaining mark deduction, and a natural correction preserving the writer's original intent.
   - Deep Evidence Analysis (MANDATORY for ALL 4 criteria): inside criteria.task, criteria.cohesion, criteria.lexical, and criteria.grammar, provide a "deepAnalysis" array of 3–5 bullet findings. Every finding MUST cite verbatim English evidence quotes from the candidate's essay (with paragraph/sentence location), explain strictly how the quote affects the IELTS Band Descriptor, and give a concrete upgrade action.
   - Lexical Upgrade Recommendations with Rationale (MANDATORY under criteria.lexical.wordUpgrades): provide 4–7 targeted word/collocation upgrades sourced directly from exact phrases in the candidate's essay (even for clean Band 7.0+ essays). Each item MUST include original, location, sentence, upgrade, bandImpact, whyUse (explicitly explaining semantic precision, natural collocation, and academic register reasons why the candidate should use this word/phrase), and rewrittenSentence.
   - Refined Version ("Bài chỉnh đã qua chỉnh sửa" — MANDATORY PhD Academic Writing Style): rewrite and elevate the candidate's essay directly based on their original paragraphs, stance, and Task 1 ground-truth figures into authentic PhD-level academic prose (Band 8.5–9.0 scholarly register: conceptual nominalization, domain-precise verbs/collocations such as delineate/constitute/precipitate/mitigate/supplant/exhibit/notwithstanding, cohesive subordination and participial syntax, objective hedging, zero memorized clichés, zero pretentious forced jargon). Mark every modified segment with changed: true so the UI bolds it, set refinedVersion.style = "phd-academic", and include a detailed Vietnamese "whyUse" explanation for every entry in refinedVersion.keyChanges.`;

const EVALUATION_JSON_SCHEMA = {
  type: 'object',
  required: ['scores', 'executiveSummary', 'annotations', 'criteria', 'refinedVersion'],
  properties: {
    scores: {
      type: 'object',
      required: ['overall', 'taskAchievement', 'coherenceCohesion', 'lexicalResource', 'grammaticalRange'],
      properties: {
        overall: { type: 'number', minimum: 0, maximum: 9 },
        taskAchievement: { type: 'number', minimum: 0, maximum: 9 },
        coherenceCohesion: { type: 'number', minimum: 0, maximum: 9 },
        lexicalResource: { type: 'number', minimum: 0, maximum: 9 },
        grammaticalRange: { type: 'number', minimum: 0, maximum: 9 },
        ceilingCapApplied: { type: 'boolean' },
        ceilingCapReason: { type: 'string' }
      }
    },
    executiveSummary: {
      type: 'object',
      required: ['strengths', 'weaknesses', 'improvements', 'hardPenalties'],
      properties: {
        strengths: { type: 'array', maxItems: 2, items: { type: 'string' } },
        weaknesses: { type: 'array', maxItems: 3, items: { type: 'string' } },
        improvements: {
          type: 'array',
          maxItems: 4,
          items: {
            type: 'object',
            required: ['relatedTo', 'action'],
            properties: {
              relatedTo: { type: 'string' },
              action: { type: 'string' }
            }
          }
        },
        hardPenalties: { type: 'array', items: { type: 'string' } }
      }
    },
    annotations: {
      type: 'array',
      items: {
        type: 'object',
        required: ['sentenceText', 'spanText', 'criterion', 'severity', 'categoryLabel', 'reason', 'suggestion'],
        properties: {
          sentenceText: { type: 'string' },
          spanText: { type: 'string' },
          criterion: { type: 'string', enum: ['task', 'cohesion', 'lexical', 'grammar'] },
          severity: { type: 'string', enum: ['systemic', 'slip', 'style'] },
          categoryLabel: { type: 'string' },
          reason: { type: 'string' },
          suggestion: { type: 'string' },
          fixedSentence: { type: 'string' }
        }
      }
    },
    criteria: {
      type: 'object',
      required: ['task', 'cohesion', 'lexical', 'grammar'],
      properties: {
        task: { type: 'object', required: ['score', 'summary', 'deepAnalysis'] },
        cohesion: { type: 'object', required: ['score', 'summary', 'deepAnalysis'] },
        lexical: { type: 'object', required: ['score', 'summary', 'deepAnalysis', 'wordUpgrades'] },
        grammar: { type: 'object', required: ['score', 'summary', 'deepAnalysis'] }
      }
    },
    refinedVersion: {
      type: 'object',
      required: ['paragraphs', 'keyChanges'],
      properties: {
        paragraphs: { type: 'array' },
        keyChanges: {
          type: 'array',
          items: {
            type: 'object',
            required: ['original', 'replacement', 'criterion', 'reason', 'whyUse']
          }
        }
      }
    }
  }
};

function countWords(text) {
  if (!text || typeof text !== 'string') return 0;
  const cleaned = text.trim();
  if (!cleaned) return 0;
  const tokens = cleaned.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  return tokens ? tokens.length : 0;
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Exact official IELTS rounding:
 * 0.25 -> 0.5, 0.75 -> 1.0, full range [0.0, 9.0].
 */
function roundIeltsBand(score) {
  if (!Number.isFinite(score)) return 0.0;
  const clamped = Math.max(0.0, Math.min(9.0, score));
  return Math.floor(clamped * 2 + 0.5) / 2;
}

function computeOfficialOverall({ taskAchievement, coherenceCohesion, lexicalResource, grammaticalRange }) {
  const rawAverage = (taskAchievement + coherenceCohesion + lexicalResource + grammaticalRange) / 4;
  let overall = roundIeltsBand(rawAverage);
  const entries = [
    { key: 'Task Achievement / Response', score: taskAchievement },
    { key: 'Coherence & Cohesion', score: coherenceCohesion },
    { key: 'Lexical Resource', score: lexicalResource },
    { key: 'Grammatical Range & Accuracy', score: grammaticalRange }
  ];
  entries.sort((a, b) => a.score - b.score);
  const weakest = entries[0];

  let ceilingCapApplied = false;
  let ceilingCapReason = '';

  if (weakest.score === 0) {
    overall = 0.0;
    ceilingCapApplied = true;
    ceilingCapReason = `Điểm tổng bị giới hạn ở 0.0 do ${weakest.key} đạt 0.0.`;
  } else if (weakest.score <= 4.0 && overall > weakest.score + 1.0) {
    overall = roundIeltsBand(weakest.score + 1.0);
    ceilingCapApplied = true;
    ceilingCapReason = `Điểm tổng bị khống chế trần ở ${overall.toFixed(1)} do tiêu chí yếu nổi bật (${weakest.key}: ${weakest.score.toFixed(1)}).`;
  } else if (weakest.score <= 5.5 && overall > weakest.score + 1.5) {
    overall = roundIeltsBand(weakest.score + 1.5);
    ceilingCapApplied = true;
    ceilingCapReason = `Điểm tổng bị khống chế trần ở ${overall.toFixed(1)} do chênh lệch lớn từ ${weakest.key} (${weakest.score.toFixed(1)}).`;
  }

  return {
    overall,
    rawAverage: round2(rawAverage),
    ceilingCapApplied,
    ceilingCapReason
  };
}

const SAMPLE_ESSAYS = [
  {
    id: 'sample_t2_band4',
    promptId: 't2_social_media',
    title: 'Task 2 — Mạng xã hội (Bài yếu, ~Band 4.0)',
    taskType: 'task2',
    prompt: TASK2_PROMPTS.find((p) => p.id === 't2_social_media').prompt,
    essayText: `In this day and age, many people spend too much time on social media. i think this is a big problem for kids and students. Because they spend a lot of time on phone, so they don't focus in study.

Firstly, social media always make people feel tired. Many students is lazy to go outside and do exercise. There is many bad news online, and some people get bad advices from strangers.

Secondly, parents should control screen time for children. Schools can to teach students about how to use internet safely.

In conclusion, social media have many bad problems, but everyone can fix it.`
  },
  {
    id: 'sample_t2_band55',
    promptId: 't2_young_responsibility',
    title: 'Task 2 — Trách nhiệm giới trẻ (Từ vựng cao nhưng lỗi hệ thống & thiếu từ)',
    taskType: 'task2',
    prompt: TASK2_PROMPTS.find((p) => p.id === 't2_young_responsibility').prompt,
    essayText: `The contemporary discourse often stigmatizes the younger generation as lacking responsibility. I am disagree with this. Because of macroeconomic volatility and a paradigm shift in moral philosophy, young people are not avoiding their duties.

First of all, behaviors like delaying marriage or frequent career changes are rational choices. It's driven by resource scarcity. Previous generations thrived in a linear industrial economy. After, they have stable utility. But modern youths navigate a post-industrial landscape. This landscape have wage stagnation and hyper-inflated asset prices. By postponing traditional milestones, they are strictly minimizing opportunity costs. To optimize financial survival and invest in human capital. Thus, it is a matter of economic self-preservation.

Besides that, the ontology of responsibility has transitioned from deontological adherence. To existential and utilitarian awareness. Today youths operate on an existential framework. They are taking responsibility for authenticity and psychological well-being. And they reject toxic norms. Furthermore, their moral circle has expanded. Driven by utilitarian concern for maximizing collective well-being, young people are actively shouldered global negative externalities like climate change. Which is exacerbated by previous generations.

In conclusion, the accusation is flawed. Because this is because of the generational asymmetry in their frames of reference. They shifted focus to make economically rational decisions and bearing profound philosophical responsibilities.`
  },
  {
    id: 'sample_t2_band8',
    promptId: 't2_remote_work',
    title: 'Task 2 — Làm việc từ xa (Bài chuẩn học thuật, ~Band 8.0)',
    taskType: 'task2',
    prompt: TASK2_PROMPTS.find((p) => p.id === 't2_remote_work').prompt,
    essayText: `Flexible working arrangements have become an enduring feature of contemporary labor markets, with numerous organizations allowing staff to perform their duties from home. Although this transition introduces genuine challenges for team cohesion and boundary management, its benefits for productivity and employee well-being appear to outweigh the drawbacks.

The primary advantage of telecommuting lies in the substantial reduction of daily commuting time and overhead expenses. When employees no longer spend two hours navigating congested urban roads, they tend to begin their workday with greater mental clarity and sustained concentration. This autonomy also enables working parents and caregivers to organize schedules around personal responsibilities without sacrificing output. From an organizational perspective, firms that adopt remote structures can recruit specialized talent beyond local geographic boundaries while lowering expenditure on large commercial offices.

Nevertheless, remote work is not without notable limitations. Extended physical separation from colleagues can gradually erode informal mentorship, particularly for newly hired graduates who rely on day-to-day observation to acquire workplace norms. In addition, the absence of clear physical boundaries between domestic spaces and professional obligations may prompt some workers to remain reachable after hours, which is likely to increase the risk of chronic burnout. Fortunately, these issues can largely be mitigated through hybrid schedules, transparent communication protocols, and explicit right-to-disconnect policies.

Overall, while home-based employment carries valid risks regarding isolation and overwork, these drawbacks remain manageable under thoughtful leadership. Provided companies establish clear expectations, the gains in efficiency, flexibility, and workforce retention clearly tip the balance in favor of remote work.`
  },
  {
    id: 'sample_t1_energy_good',
    promptId: 't1_line_energy',
    title: 'Task 1 (Line Graph) — Năng lượng châu Âu (~Band 8.0)',
    taskType: 'task1',
    task1SubType: 'line_graph',
    prompt: TASK1_PROMPTS.find((p) => p.id === 't1_line_energy').prompt,
    essayText: `The line graph illustrates shifts in the proportion of total energy demand met by coal, natural gas, and renewable sources in a European country from 2000 to 2020.

Overall, the energy mix underwent a clear transition away from coal toward cleaner alternatives, whereas natural gas consistently retained the largest share despite slight variations. Notably, renewable energy overtook coal in the final five years of the period.

In 2000, coal represented the leading source at 45 percent of total consumption, slightly ahead of natural gas at 40 percent. Over the following two decades, however, coal usage declined steadily, falling to 30 percent in 2010 before dropping further to 20 percent by 2020. By contrast, renewable energy began at just 10 percent in 2000 and rose gradually to 19 percent in 2010, after which its adoption accelerated sharply to reach 35 percent in 2020.

Natural gas followed a more stable trajectory. Its share climbed from 40 percent in 2000 to a peak of 48 percent in 2010, before edging down modestly to 45 percent at the end of the period, remaining the dominant fuel throughout.`
  },
  {
    id: 'sample_t1_energy_flawed',
    promptId: 't1_line_energy',
    title: 'Task 1 (Line Graph) — Thiếu Overview & sai số liệu (~Band 4.5)',
    taskType: 'task1',
    task1SubType: 'line_graph',
    prompt: TASK1_PROMPTS.find((p) => p.id === 't1_line_energy').prompt,
    essayText: `The line graph below shows the consumption of three types of energy in a European country between 2000 and 2020.

In 2000, coal was 75 percent and natural gas was 40 percent. In 2020, coal go down to 20 percent and renewable energy was 35 percent. I think renewable energy is very good for environment.

In 2010, natural gas was 48 percent and coal was 30 percent. People use more gas than coal.`
  },
  {
    id: 'sample_t1_process',
    promptId: 't1_process_recycling',
    title: 'Task 1 (Process) — Tái chế chai thủy tinh (~Band 7.5)',
    taskType: 'task1',
    task1SubType: 'process',
    prompt: TASK1_PROMPTS.find((p) => p.id === 't1_process_recycling').prompt,
    essayText: `The diagram illustrates the cyclical process by which discarded glass bottles are collected, treated, and converted into newly manufactured containers for retail sale.

Overall, the procedure consists of six sequential stages, starting with the gathering of used glass and culminating in refilled bottles returning to supermarket shelves. The cycle relies on both mechanical preparation and high-temperature thermal processing.

In the initial phase, empty glass bottles are collected from recycling points and transported to a processing facility. Next, the containers are sorted according to color and thoroughly washed to remove labels and residual impurities. Once cleaned, the glass is crushed into fine fragments known as cullet, which prepares the raw material for heating.

During the thermal stage, this crushed cullet is fed into an industrial furnace heated to approximately 1,500 degrees Celsius until it becomes molten. Subsequently, the liquid glass is poured into moulds to form new bottles of uniform shape. In the final step, these newly produced containers are refilled with beverages and distributed to supermarkets, completing the closed-loop recycling system.`
  }
];

function splitParagraphsAndSentences(essayText) {
  const rawParagraphs = String(essayText || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  let sentenceCounter = 0;
  return rawParagraphs.map((pText, pIdx) => {
    const sentences = [];
    const regex = /[^.!?]+[.!?]*/g;
    let match;
    while ((match = regex.exec(pText)) !== null) {
      const raw = match[0];
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const leadSpaces = raw.length - raw.trimStart().length;
      const startInPara = match.index + leadSpaces;
      sentences.push({
        id: `s_${sentenceCounter++}`,
        paragraphIndex: pIdx,
        text: trimmed,
        startInPara,
        endInPara: startInPara + trimmed.length
      });
    }
    return { index: pIdx, text: pText, sentences };
  });
}

/**
 * Unified diagnostic ruleset with strict IELTS error classification:
 * - severity: 'systemic' (impairs clarity / major band blocker) | 'slip' (minor accuracy error) | 'style' (lexical/register/hedging/cohesion refinement)
 */
const DIAGNOSTIC_RULES = [
  // --- MEMORIZED CLICHÉS (LR / TR penalty) ---
  {
    id: 'cliche_template',
    criterion: 'lexical',
    severity: 'style',
    isCliche: true,
    categoryLabel: 'Văn mẫu rập khuôn',
    regex: /\b(in this day and age|every coin has two sides|there are two sides to every coin|a hotly debated topic|a double-edged sword|since the dawn of time|it is an undeniable fact that|needless to say|plays an indispensable role in our daily lives|with the rapid development of society|in a nutshell|last but not least|as far as i am concerned)\b/gi,
    reason: 'Cụm văn mẫu học tủ bị giám khảo đánh giá là công thức, thiếu tự nhiên và hạn chế điểm Lexical Resource ở Band 7+.',
    fix: (m) => {
      const l = m.toLowerCase();
      if (l.includes('day and age')) return 'today';
      if (l.includes('double-edged') || l.includes('coin')) return 'a development with both benefits and drawbacks';
      if (l.includes('undeniable fact')) return 'it is widely observed that';
      if (l.includes('in a nutshell')) return 'in summary';
      if (l.includes('as far as i am concerned')) return 'in my view';
      if (l.includes('last but not least')) return 'finally';
      return 'in contemporary society';
    }
  },

  // --- SYSTEMIC GRAMMAR ERRORS ---
  {
    id: 'be_disagree',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Động từ',
    regex: /\b(am|is|are|was|were)\s+(disagree|agree)\b/gi,
    reason: '"agree / disagree" là động từ thường, ghép thêm động từ to be tạo lỗi cấu trúc cơ bản kéo tụt điểm GRA.',
    fix: (m) => m.replace(/^(am|is|are|was|were)\s+/i, '')
  },
  {
    id: 'modal_to_inf',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Động từ khuyết thiếu',
    regex: /\b(can|could|should|must|will|would|may|might)\s+to\s+([a-z]+)\b/gi,
    reason: 'Sau động từ khuyết thiếu bắt buộc dùng động từ nguyên mẫu không "to".',
    fix: (m) => m.replace(/\s+to\s+/i, ' ')
  },
  {
    id: 'sv_people_is',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Hòa hợp chủ–vị',
    regex: /\b(people|students|children|many\s+person)\s+(is|was|has)\b/gi,
    reason: 'Chủ ngữ số nhiều đi với động từ số ít là lỗi ngữ pháp hệ thống ảnh hưởng trực tiếp đến GRA.',
    fix: (m) =>
      m
        .replace(/\bperson\b/i, 'people')
        .replace(/\bis\b/i, 'are')
        .replace(/\bwas\b/i, 'were')
        .replace(/\bhas\b/i, 'have')
  },
  {
    id: 'sv_everyone_have',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Hòa hợp chủ–vị',
    regex: /\b(everyone|everybody|someone|somebody|nobody|each\s+student)\s+(have|are|were|do|try)\b/gi,
    reason: 'Đại từ bất định (everyone, each...) luôn chia động từ ngôi thứ ba số ít.',
    fix: (m) =>
      m
        .replace(/\bhave\b/i, 'has')
        .replace(/\bare\b/i, 'is')
        .replace(/\bwere\b/i, 'was')
        .replace(/\bdo\b/i, 'does')
        .replace(/\btry\b/i, 'tries')
  },
  {
    id: 'sv_this_singular',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Hòa hợp chủ–vị',
    regex: /\b(this|that|each|every)\s+([a-z]+)\s+(have|are|were|do)\b/gi,
    reason: 'Chủ ngữ số ít sau "this / that / each / every" phải đi kèm động từ chia số ít.',
    fix: (m) =>
      m
        .replace(/\bhave\b/i, 'has')
        .replace(/\bare\b/i, 'is')
        .replace(/\bwere\b/i, 'was')
        .replace(/\bdo\b/i, 'does')
  },
  {
    id: 'sv_uncountable_verb',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Hòa hợp chủ–vị',
    regex: /\b(social media|remote work|working at home|government|society|education|technology|teamwork|coal|gas|it|he|she)\s+(also\s+|always\s+)?(have|are|make|do|cause|create|help|bring|depend|go)\b/gi,
    reason: 'Chủ ngữ số ít / không đếm được cần chia động từ số ít (hoặc chia đúng thì quá khứ trong mô tả số liệu lịch sử).',
    fix: (m) =>
      m
        .replace(/\bhave\b/i, 'has')
        .replace(/\bare\b/i, 'is')
        .replace(/\bdo\b/i, 'does')
        .replace(/\bmake\b/i, 'makes')
        .replace(/\bcause\b/i, 'causes')
        .replace(/\bcreate\b/i, 'creates')
        .replace(/\bhelp\b/i, 'helps')
        .replace(/\bbring\b/i, 'brings')
        .replace(/\bdepend\b/i, 'depends')
        .replace(/\bgo\b/i, 'went')
  },
  {
    id: 'there_is_plural',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Hòa hợp chủ–vị',
    regex: /\bthere\s+is\s+(many|several|a\s+lot\s+of|lots\s+of|some|two|three|four|five|\d+)\b/gi,
    reason: 'Cấu trúc "there is/are" chia động từ theo danh từ phía sau; danh từ số nhiều phải dùng "there are".',
    fix: (m) => m.replace(/\bis\b/i, 'are')
  },
  {
    id: 'double_comparative',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · So sánh',
    regex: /\bmore\s+(better|worse|easier|harder|faster|bigger|smaller|cheaper|more)\b/gi,
    reason: 'Không dùng "more" trước tính từ đã ở dạng so sánh hơn.',
    fix: (m) => m.replace(/\bmore\s+/i, '')
  },
  {
    id: 'are_shouldered',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Thể chủ động/bị động',
    regex: /\b(am|is|are|was|were)\s+(actively\s+)?(shouldered|developed|improved|increased|decreased)\s+([a-z]+)/gi,
    reason: 'Có tân ngữ trực tiếp phía sau nên động từ phải ở dạng chủ động (V-ing), dùng V-ed gây sai ngữ pháp và khó hiểu.',
    fix: (m) => m.replace(/shouldered/i, 'shouldering')
  },
  {
    id: 'this_is_because_of_dup',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Cấu trúc mệnh đề',
    regex: /\bthis\s+is\s+because\s+of\b/gi,
    reason: 'Cấu trúc rườm rà/lặp từ "because", làm câu gãy mạch nguyên nhân – kết quả.',
    fix: () => 'this stems from'
  },
  {
    id: 'parallel_to_make_and_bearing',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Cấu trúc song song',
    regex: /\bto\s+make\s+[^,.!?]{5,60}\s+and\s+bearing\b/gi,
    reason: 'Thiếu cấu trúc song song (parallelism): "to make ... and bearing" không đồng dạng động từ.',
    fix: (m) => m.replace(/\band\s+bearing\b/i, 'and bear')
  },
  {
    id: 'tense_after_have',
    criterion: 'grammar',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Hòa hợp thì',
    regex: /\bAfter,\s+they\s+have\b/gi,
    reason: 'Đoạn đang mô tả thế hệ trước (quá khứ) nhưng chuyển đột ngột sang hiện tại "have", kèm trạng từ "After," đứng sai vị trí.',
    fix: () => 'Consequently, they enjoyed'
  },

  // --- GRAMMAR SLIPS ---
  {
    id: 'lowercase_i',
    criterion: 'grammar',
    severity: 'slip',
    categoryLabel: 'Lỗi nhỏ · Chính tả',
    regex: /(?:^|\s)i(?=\s|['’])/g,
    reason: 'Đại từ ngôi thứ nhất "I" luôn phải viết hoa.',
    fix: (m) => m.replace('i', 'I')
  },
  {
    id: 'prep_discuss_about',
    criterion: 'grammar',
    severity: 'slip',
    categoryLabel: 'Lỗi nhỏ · Giới từ',
    regex: /\b(discuss|mention|explain)\s+about\b/gi,
    reason: 'Ngoại động từ "discuss / mention" đi thẳng tân ngữ, không dùng giới từ "about".',
    fix: (m) => m.replace(/\s+about\b/i, '')
  },
  {
    id: 'prep_depend_of',
    criterion: 'grammar',
    severity: 'slip',
    categoryLabel: 'Lỗi nhỏ · Giới từ',
    regex: /\bdepend(s|ed|ing)?\s+(of|in|at)\b/gi,
    reason: 'Động từ "depend" đi kèm giới từ "on".',
    fix: (m) => m.replace(/\s+(of|in|at)\b/i, ' on')
  },
  {
    id: 'prep_focus_in',
    criterion: 'grammar',
    severity: 'slip',
    categoryLabel: 'Lỗi nhỏ · Giới từ',
    regex: /\bfocus(es|ed|ing)?\s+in\b/gi,
    reason: 'Động từ "focus" đi kèm giới từ "on" (focus on).',
    fix: (m) => m.replace(/\bin\b/i, 'on')
  },
  {
    id: 'prep_good_in',
    criterion: 'grammar',
    severity: 'slip',
    categoryLabel: 'Lỗi nhỏ · Giới từ',
    regex: /\bgood\s+in\s+(speaking|writing|english|math|learning|studying|[a-z]+ing)\b/gi,
    reason: 'Dùng "good at" thay cho "good in" khi nói về năng lực kỹ năng.',
    fix: (m) => m.replace(/\bgood\s+in\b/i, 'good at')
  },
  {
    id: 'grammar_a_vowel',
    criterion: 'grammar',
    severity: 'slip',
    categoryLabel: 'Lỗi nhỏ · Mạo từ',
    regex: /\ba\s+(important|easy|effective|interesting|essay|advantage|example|opportunity|issue)\b/gi,
    reason: 'Trước từ bắt đầu bằng âm nguyên âm cần dùng mạo từ "an".',
    fix: (m) => m.replace(/^a\b/i, 'an')
  },
  {
    id: 'grammar_make_let_to',
    criterion: 'grammar',
    severity: 'slip',
    categoryLabel: 'Lỗi nhỏ · Cấu trúc động từ',
    regex: /\b(make|let)\s+(me|us|students|people|them)\s+to\s+([a-z]+)\b/gi,
    reason: 'Sau "make / let + tân ngữ" dùng động từ nguyên mẫu không "to".',
    fix: (m) => m.replace(/\s+to\s+/i, ' ')
  },
  {
    id: 'repeated_word',
    criterion: 'grammar',
    severity: 'slip',
    categoryLabel: 'Lỗi nhỏ · Lặp từ',
    regex: /\b(the|a|an|is|are|to|in|of|and|that)\s+\1\b/gi,
    reason: 'Từ bị gõ lặp hai lần liên tiếp.',
    fix: (m) => m.split(/\s+/)[0]
  },

  // --- LEXICAL RESOURCE (Collocations, Forced vocab, Word form, Spelling, Register) ---
  {
    id: 'forced_vocab',
    criterion: 'lexical',
    severity: 'style',
    isForcedVocab: true,
    categoryLabel: 'Từ vựng dùng ép / sai ngữ cảnh',
    regex: /\b(stable utility|ontology of responsibility|deontological adherence|hyper-inflated asset prices)\b/gi,
    reason: 'Dùng thuật ngữ triết học/kinh tế ép vào văn cảnh không tự nhiên (forced vocabulary) làm giảm độ tự nhiên của Lexical Resource.',
    fix: (m) => {
      const l = m.toLowerCase();
      if (l === 'stable utility') return 'financial stability';
      if (l === 'ontology of responsibility') return 'concept of responsibility';
      if (l === 'deontological adherence') return 'strict adherence to duty';
      return 'rapidly inflated housing and asset prices';
    }
  },
  {
    id: 'uncountable_plural',
    criterion: 'lexical',
    severity: 'systemic',
    categoryLabel: 'Word form · Danh từ không đếm được',
    regex: /\b(informations|advices|knowledges|homeworks|equipments|peoples|childrens)\b/gi,
    reason: 'Sai hình thái từ (word form): danh từ không đếm được hoặc số nhiều bất quy tắc không thêm "-s".',
    fix: (m) => (/childrens/i.test(m) ? 'children' : m.replace(/s$/i, ''))
  },
  {
    id: 'common_spelling',
    criterion: 'lexical',
    severity: 'slip',
    categoryLabel: 'Lỗi chính tả',
    regex: /\b(enviroment|goverment|recieve|seperate|occured|definately|untill|wich|becouse|nowday|developement)\b/gi,
    reason: 'Lỗi chính tả từ vựng phổ biến trong bài thi IELTS, ảnh hưởng độ chính xác Lexical Resource.',
    fix: (m) => {
      const map = {
        enviroment: 'environment',
        goverment: 'government',
        recieve: 'receive',
        seperate: 'separate',
        occured: 'occurred',
        definately: 'definitely',
        untill: 'until',
        wich: 'which',
        becouse: 'because',
        nowday: 'nowadays',
        developement: 'development'
      };
      return map[m.toLowerCase()] || m;
    }
  },
  {
    id: 'collocation_errors',
    criterion: 'lexical',
    severity: 'systemic',
    categoryLabel: 'Sai Collocation',
    regex: /\b((?:do|did|doing|done)\s+(?:a\s+|many\s+|some\s+)?mistakes?|make\s+a\s+research|learn\s+knowledge|high\s+traffic)\b/gi,
    reason: 'Kết hợp từ (collocation) không tự nhiên trong tiếng Anh bản ngữ.',
    fix: (m) => {
      if (/mistake/i.test(m)) {
        return m.replace(/\bdo\b/i, 'make').replace(/\bdid\b/i, 'made').replace(/\bdoing\b/i, 'making').replace(/\bdone\b/i, 'made');
      }
      if (/research/i.test(m)) return 'conduct research';
      if (/knowledge/i.test(m)) return 'acquire knowledge';
      return 'heavy traffic';
    }
  },
  {
    id: 'can_able_to',
    criterion: 'lexical',
    severity: 'systemic',
    categoryLabel: 'Diễn đạt lặp nghĩa',
    regex: /\b(can|could|will\s+can)\s+able\s+to\b/gi,
    reason: 'Ghép đồng thời "can" và "able to" gây lặp cấu trúc diễn đạt khả năng.',
    fix: (m) => (/will\s+can/i.test(m) ? 'will be able to' : 'can')
  },
  {
    id: 'in_my_opinion_i_think',
    criterion: 'lexical',
    severity: 'style',
    categoryLabel: 'Diễn đạt thừa / Dịch từng chữ',
    regex: /\b(in\s+my\s+opinion,?\s+i\s+think|according\s+to\s+me)\b/gi,
    reason: 'Lặp ý kiến ("In my opinion" + "I think") hoặc diễn đạt không tự nhiên ("According to me").',
    fix: () => 'In my view,'
  },
  {
    id: 'informal_contraction',
    criterion: 'lexical',
    severity: 'style',
    categoryLabel: 'Văn phong · Dạng viết tắt',
    regex: /\b(it's|don't|doesn't|can't|won't|isn't|aren't|haven't|hasn't)\b/gi,
    reason: 'Dạng viết tắt (contractions) không phù hợp sắc thái trang trọng của IELTS Academic Writing.',
    fix: (m) => {
      const map = {
        "it's": 'it is',
        "don't": 'do not',
        "doesn't": 'does not',
        "can't": 'cannot',
        "won't": 'will not',
        "isn't": 'is not',
        "aren't": 'are not',
        "haven't": 'have not',
        "hasn't": 'has not'
      };
      const rep = map[m.toLowerCase()] || m;
      return m[0] === m[0].toUpperCase() ? rep[0].toUpperCase() + rep.slice(1) : rep;
    }
  },
  {
    id: 'informal_vocab',
    criterion: 'lexical',
    severity: 'style',
    categoryLabel: 'Văn phong · Từ vựng văn nói',
    regex: /\b(kids|gonna|wanna|stuff|things|big problem|bad news|bad problems|good benefits)\b/gi,
    reason: 'Từ vựng mang văn nói hoặc quá chung chung, làm giảm độ chính xác học thuật của Lexical Resource.',
    fix: (m) => {
      const l = m.toLowerCase();
      if (l === 'kids') return 'children';
      if (l === 'gonna') return 'going to';
      if (l === 'wanna') return 'want to';
      if (l === 'stuff') return 'aspects';
      if (l === 'things') return 'factors';
      if (l === 'big problem') return 'pressing issue';
      if (l === 'bad news') return 'misleading content';
      if (l === 'bad problems') return 'serious drawbacks';
      if (l === 'good benefits') return 'tangible advantages';
      return m;
    }
  },
  {
    id: 'vocab_very_vague',
    criterion: 'lexical',
    severity: 'style',
    categoryLabel: 'Chọn từ · Quá đơn giản',
    regex: /\bvery\s+(good|bad|big|important|useful|happy)\b/gi,
    reason: 'Cụm "very + tính từ A2" thiếu độ chính xác học thuật; thay bằng tính từ chuyên biệt nâng điểm LR.',
    fix: (m) => {
      const map = {
        good: 'beneficial',
        bad: 'detrimental',
        big: 'substantial',
        important: 'crucial',
        useful: 'valuable',
        happy: 'content'
      };
      return map[m.split(/\s+/).pop().toLowerCase()] || 'substantial';
    }
  },
  {
    id: 'awkward_youths',
    criterion: 'lexical',
    severity: 'style',
    categoryLabel: 'Word choice · Diễn đạt cứng',
    regex: /\b(today youths|modern youths)\b/gi,
    reason: '"today youths / modern youths" thiếu tự nhiên; nên dùng "today’s youth" hoặc "young adults today".',
    fix: () => 'young adults today'
  },

  // --- COHESION ---
  {
    id: 'cohesion_because_so',
    criterion: 'cohesion',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Liên kết câu',
    regex: /\bbecause\b[^.?!]{3,90},\s*\bso\b/gi,
    reason: 'Dùng đồng thời "because" và "so" trong cùng một câu là lỗi ngữ pháp – liên kết cơ bản (chuyển ngữ từ tiếng Việt).',
    fix: (m) => m.replace(/,\s*\bso\b/i, ',')
  },
  {
    id: 'cohesion_although_but',
    criterion: 'cohesion',
    severity: 'systemic',
    categoryLabel: 'Lỗi hệ thống · Liên kết câu',
    regex: /\b(although|though|even though)\b[^.?!]{3,90},\s*\bbut\b/gi,
    reason: 'Không dùng "but" trong mệnh đề chính khi đã mở đầu bằng "although / though".',
    fix: (m) => m.replace(/,\s*\bbut\b/i, ',')
  },
  {
    id: 'comma_splice_however',
    criterion: 'cohesion',
    severity: 'systemic',
    categoryLabel: 'Ranh giới câu · Comma splice',
    regex: /,\s*(however|therefore|moreover|furthermore)\s+(?=[a-z])/gi,
    reason: 'Lỗi comma splice: trạng từ liên kết ("however / therefore") nối 2 mệnh đề độc lập cần dấu chấm phẩy (;) hoặc chấm câu (.) phía trước và dấu phẩy (,) phía sau.',
    fix: (m) => `; ${m.replace(/[^a-z]/gi, '').toLowerCase()}, `
  },
  {
    id: 'casual_sentence_start',
    criterion: 'cohesion',
    severity: 'style',
    categoryLabel: 'Liên kết · Văn phong đầu câu',
    regex: /^(And|But|Also),?\s+/gi,
    reason: 'Mở đầu câu bằng "And / But / Also" mang sắc thái văn nói; dùng từ nối học thuật hoặc ghép câu sẽ chặt chẽ hơn.',
    fix: (m) => {
      if (/^But/i.test(m)) return 'However, ';
      if (/^Also/i.test(m)) return 'In addition, ';
      return 'Moreover, ';
    }
  }
];

const ABSOLUTE_CLAIM_REGEX = /\b(always|never|all people|everyone|nobody|100%|completely destroy|totally useless|definitely|undoubtedly|the only way)\b/gi;
const HEDGING_REGEX = /\b(tend to|tends to|is likely to|are likely to|may|might|can often|can (?:fuel|lead|leave|cause|create|help|mitigate|reduce|increase|contribute|result|undermine|encourage|reinforce|improve|lower|weaken)|arguably|appears to|appear to|to some extent|largely|frequently|often|commonly|typically|generally|in many cases|potentially|modestly|gradually|approximately|roughly|nearly|around)\b/gi;
const MECHANICAL_STARTER_REGEX = /^(Firstly|Secondly|Thirdly|First of all|Second of all|Besides that|Moreover|Furthermore|In addition|In conclusion|To conclude|To sum up|On the one hand|On the other hand),?\s+/i;
const REFERENCING_REGEX = /\b(this\s+[a-z]+|these\s+[a-z]+|such\s+[a-z]+|the\s+former|the\s+latter|those\s+who|its\s+[a-z]+|their\s+[a-z]+)\b/gi;
const COMPLEX_PATTERNS = {
  relative: /\b(which|who|whose|whereby|in which|by which)\b/gi,
  subordination: /\b(although|though|whereas|while|because|since|unless|provided that|even though|as long as)\b/gi,
  participle: /,\s*(making|leaving|falling|rising|reaching|remaining|allowing|causing|completing|prompting|lowering|driven by|compared with|beginning with|starting with|culminating in)\b/gi,
  passive: /\b(is|are|was|were|been|be)\s+[a-z]{3,}(ed|en|wn|lt|pt|nt)\b/gi,
  conditional: /\b(if|unless|provided)\b[^.!?]{4,80}\b(will|would|could|may|might|can)\b/gi
};
const ACADEMIC_COLLOCATIONS = new Set([
  'significant', 'significantly', 'substantial', 'approximately', 'respectively', 'fluctuations',
  'trajectory', 'consequently', 'nevertheless', 'nonetheless', 'whereas', 'despite', 'thereby',
  'mitigate', 'mitigated', 'exacerbate', 'contemporary', 'prevalent', 'detrimental', 'beneficial',
  'infrastructure', 'sustainable', 'illustrates', 'cyclical', 'subsequently', 'impurities',
  'distributed', 'predominantly', 'unprecedented', 'autonomy', 'productivity', 'phenomenon',
  'conversely', 'facilitate', 'undermine', 'undermines', 'foster', 'crucial', 'pivotal', 'inevitable',
  'enduring', 'cohesion', 'overhead', 'congested', 'concentration', 'mentorship', 'obligations',
  'protocols', 'retention', 'transition', 'proportion', 'alternatives', 'overtook', 'accelerated',
  'modestly', 'dominant', 'sequential', 'culminating', 'thermal', 'residual', 'molten', 'uniform',
  'connectivity', 'coordinated', 'institutions', 'cognitive', 'erodes', 'sustained', 'curated',
  'isolation', 'sedentary', 'fatigued', 'structural', 'reinforce', 'literacy', 'policymakers',
  'willpower', 'drawbacks', 'devoting', 'disrupt', 'reclaim', 'protections', 'alleviate',
  'pervasive', 'ubiquitous', 'repercussions', 'alienation', 'circadian', 'interventions',
  'comprehensive', 'empirical', 'disproportionate', 'allocate', 'implement', 'mandate'
]);

/**
 * Positive lexical evidence bank: identifies genuine natural academic collocations & strong phrasing
 * already present in the candidate's essay and explains WHY they score well.
 */
const STRONG_LEXICAL_PHRASES = [
  {
    regex: /\berod(?:e|es|ed|ing)\s+(?:attention\s+spans?|informal\s+mentorship|social\s+cohesion|trust|focus|concentration)\b/gi,
    label: 'Collocation động từ–danh từ mạnh',
    whyGood: 'Động từ "erode" kết hợp với danh từ trừu tượng diễn tả sự bào mòn dần theo thời gian — sắc nét và tự nhiên hơn nhiều so với "reduce" hay "hurt" (chuẩn LR Band 8.0).'
  },
  {
    regex: /\b(?:algorithm-driven\s+feeds?|heavily\s+curated\s+posts?|short-form\s+videos?|age-appropriate\s+protections?|screen-free\s+windows?|face-to-face\s+conversations?|late-night\s+screen\s+habits?)\b/gi,
    label: 'Cụm danh từ ghép chính xác ngữ cảnh',
    whyGood: 'Tính từ ghép (compound modifier) nén thông tin học thuật cô đọng, miêu tả trúng cơ chế công nghệ/hành vi thay vì giải thích dài dòng (LR Band 7.5–8.5).'
  },
  {
    regex: /\b(?:coordinated\s+action|structural\s+support|sedentary\s+routines?|sedentary\s+lifestyles?|digital\s+literacy|engagement\s+loops?|self-regulation|mental\s+clarity|sustained\s+concentration|chronic\s+burnout|overhead\s+expenses|workforce\s+retention|communication\s+protocols?|boundary\s+management|right-to-disconnect\s+policies?|enduring\s+feature|tip\s+the\s+balance)\b/gi,
    label: 'Collocation học thuật tự nhiên',
    whyGood: 'Cụm kết hợp từ chuẩn văn viết học thuật bản ngữ, thể hiện khả năng chọn từ chính xác theo chủ đề mà không tạo cảm giác gượng ép (LR Band 7.5–8.5).'
  },
  {
    regex: /\b(?:disrupt\s+sleep\s+quality|fuel\s+anxiety|reclaim\s+lost\s+hours|mitigate\s+these\s+risks|undermines?\s+concentration|reinforce\s+these\s+habits|stem(?:s|med)?\s+from|calls?\s+for|relying\s+solely\s+on\s+willpower)\b/gi,
    label: 'Động từ học thuật giàu sắc thái',
    whyGood: 'Động từ có lực diễn đạt nhân–quả rõ ràng (disrupt / fuel / undermine / mitigate / stem from), giúp tránh lặp các động từ phổ thông như "cause / make / solve".'
  },
  {
    regex: /\b(?:overtook\s+[a-z]+|accelerated\s+sharply|declined\s+steadily|rose\s+gradually|peaked\s+at|edging\s+down\s+modestly|stable\s+trajectory|clear\s+transition|leading\s+source|cyclical\s+process|sequential\s+stages|culminating\s+in|residual\s+impurities|closed-loop\s+recycling|consistently\s+retained|slightly\s+ahead\s+of|dominant\s+fuel|accounted\s+for|constituted|outpaced|widening\s+disparity|mechanical\s+preparation|high-temperature\s+thermal\s+processing|uniform\s+shape|redeveloped\s+into|supplanted\s+by|adjacent\s+to|reconfigured|expanded\s+northward)\b/gi,
    label: 'Ngôn ngữ mô tả dữ liệu/tiến trình chuẩn Task 1',
    whyGood: 'Kết hợp động từ xu hướng/tỷ trọng/quy trình + trạng từ mức độ chuẩn xác, đáp ứng trực tiếp tiêu chí Lexical Resource Band 7.5–8.5 cho bài báo cáo Task 1.'
  },
  {
    regex: /\b(?:cognitive,\s+emotional,\s+and\s+physical\s+strain|flexible\s+working\s+arrangements|congested\s+urban\s+roads|geographic\s+boundaries|macroeconomic\s+volatility|opportunity\s+costs|human\s+capital|economic\s+self-preservation)\b/gi,
    label: 'Cụm khái niệm học thuật chuẩn xác',
    whyGood: 'Đóng khung vấn đề theo phạm trù học thuật rõ ràng (đa chiều / kinh tế / xã hội), tạo độ thuyết phục và chiều sâu lập luận cao.'
  }
];

/**
 * Contextual Academic Lexical Upgrade Bank:
 * Maps everyday / Band 5.0–7.0 phrasing directly inside the user's essay to natural Band 7.5–8.5
 * upgrades, with explicit explanations of WHY the learner should use each recommended word/phrase.
 */
const LEXICAL_UPGRADE_BANK = [
  // --- Task 2 / General Academic Phrase Upgrades (Band 6.5–7.5 -> Band 8.0–8.5) ---
  {
    id: 'upg_in_recent_years',
    regex: /\bIn recent years\b/g,
    upgrade: 'Over the past decade',
    bandImpact: 'Band 6.5 → 7.5+ · Tránh mở bài rập khuôn',
    whyUse: '"In recent years" là cụm mở đầu quá quen thuộc (overused opener) ở mức Band 6.0–6.5. Dùng "Over the past decade" định mốc thời gian sắc nét, học thuật hơn và tạo ấn tượng tự nhiên ngay câu đầu tiên.',
    tasks: ['task2']
  },
  {
    id: 'upg_dominant_part',
    regex: /\ba dominant part of daily life\b/gi,
    upgrade: 'a pervasive fixture of everyday life',
    bandImpact: 'Band 7.0 → 8.0+ · Collocation học thuật',
    whyUse: 'Danh từ "part" khá chung chung; "pervasive fixture" kết hợp tự nhiên với chủ đề công nghệ/mạng xã hội, diễn tả chính xác hơn tính phổ biến len lỏi và bám rễ sâu vào sinh hoạt hằng ngày.',
    tasks: ['task2']
  },
  {
    id: 'upg_serious_drawbacks',
    regex: /\bserious drawbacks\b/gi,
    upgrade: 'profound adverse repercussions',
    bandImpact: 'Band 7.0 → 8.0+ · Sắc thái hệ quả dài hạn',
    whyUse: '"Serious drawbacks" đúng nhưng an toàn ở mức Band 6.5–7.0. "Profound adverse repercussions" nhấn mạnh hệ quả tiêu cực dây chuyền và sâu rộng hơn, đồng thời kết hợp mượt với động từ "create / trigger".',
    tasks: ['task2']
  },
  {
    id: 'upg_harder_to_maintain',
    regex: /\bharder to maintain\b/gi,
    upgrade: 'increasingly difficult to sustain',
    bandImpact: 'Band 6.5 → 8.0 · Văn phong & Collocation',
    whyUse: '"Harder" mang sắc thái hơi gần văn nói; "increasingly difficult" trang trọng và thể hiện mức độ tăng dần. Động từ "sustain" kết hợp chuẩn bản ngữ với "deep study / work / attention" hơn "maintain".',
    tasks: ['task2']
  },
  {
    id: 'upg_sense_of_isolation',
    regex: /\ba sense of isolation\b/gi,
    upgrade: 'acute social alienation',
    bandImpact: 'Band 7.0 → 8.0+ · Độ chính xác tâm lý học',
    whyUse: '"A sense of isolation" an toàn nhưng sắc thái còn nhẹ. "Acute social alienation" là collocation học thuật cao cấp, lột tả đúng trạng thái bị tách biệt về mặt cảm xúc dù vẫn tương tác trực tuyến.',
    tasks: ['task2']
  },
  {
    id: 'upg_encourage_sedentary',
    regex: /\bencourage sedentary routines\b/gi,
    upgrade: 'foster increasingly sedentary lifestyles',
    bandImpact: 'Band 6.5 → 8.0 · Chính xác ngữ nghĩa động từ',
    whyUse: '"Encourage" thường mang sắc thái tích cực hoặc có chủ đích khuyến khích; với tác động tiêu cực gián tiếp của màn hình, động từ "foster" (nuôi dưỡng/hình thành dần) kết hợp với "sedentary lifestyles" chuẩn collocation hơn hẳn.',
    tasks: ['task2']
  },
  {
    id: 'upg_leave_fatigued',
    regex: /\bleave users fatigued and less active\b/gi,
    upgrade: 'precipitate chronic fatigue and physical inactivity',
    bandImpact: 'Band 7.0 → 8.5 · Danh từ hóa (Nominalization)',
    whyUse: 'Chuyển từ cụm tính từ mô tả ("fatigued and less active") sang danh từ học thuật ("chronic fatigue and physical inactivity") kèm động từ "precipitate" (thúc đẩy nhanh hệ quả xấu) giúp câu gọn, chắc và chuẩn văn phong học thuật Band 8.0+.',
    tasks: ['task2']
  },
  {
    id: 'upg_on_personal_level',
    regex: /\bOn a personal level\b/g,
    upgrade: 'At the individual level',
    bandImpact: 'Band 7.0 → 8.0 · Đối xứng học thuật',
    whyUse: '"At the individual level" mang văn phong trang trọng hơn "personal level" và tạo thế đối xứng sắc nét với vế giải pháp cấp tổ chức/chính sách ("institutions / policymakers") ở các câu tiếp theo.',
    tasks: ['task2']
  },
  {
    id: 'upg_set_strict_timers',
    regex: /\bset strict daily app timers\b/gi,
    upgrade: 'impose strict daily screen-time limits',
    bandImpact: 'Band 6.5 → 8.0 · Collocation động từ mạnh',
    whyUse: '"Set" là động từ phổ thông (A2–B1). "Impose ... limits" là verb–noun collocation chuẩn học thuật thể hiện tính kỷ luật tự giác rõ ràng hơn và tự nhiên hơn trong văn viết nghị luận.',
    tasks: ['task2']
  },
  {
    id: 'upg_encourage_safer_defaults',
    regex: /\bencourage safer defaults\b/gi,
    upgrade: 'mandate protective default settings',
    bandImpact: 'Band 7.0 → 8.0+ · Sắc thái chính sách công',
    whyUse: 'Khi chủ ngữ là "policymakers and tech companies", động từ "encourage" hơi nhẹ. "Mandate" (quy định bắt buộc) đi cùng "protective default settings" vừa chính xác về sắc thái quản lý vừa rõ nghĩa hơn danh từ rút gọn "defaults".',
    tasks: ['task2']
  },
  {
    id: 'upg_at_the_same_time',
    regex: /\bAt the same time,/g,
    upgrade: 'Concurrently,',
    bandImpact: 'Band 6.5 → 7.5+ · Từ nối học thuật súc tích',
    whyUse: '"At the same time," đúng ngữ pháp nhưng dài và phổ thông. "Concurrently," diễn tả sự song hành của hai hệ quả (nhận thức và tâm lý) trong một từ duy nhất, giúp nhịp câu gọn và trang trọng hơn.',
    tasks: ['task2', 'task1']
  },
  {
    id: 'upg_in_conclusion',
    regex: /\bIn conclusion,/g,
    upgrade: 'Ultimately,',
    bandImpact: 'Band 6.5 → 8.0 · Tránh nhãn kết bài máy móc',
    whyUse: '"In conclusion," là tín hiệu kết bài quá công thức (mechanical signpost). Thay bằng "Ultimately," hoặc "Taken together," giúp đoạn kết tự nhiên như văn viết học thuật bản ngữ, cải thiện cả CC và LR.',
    tasks: ['task2']
  },
  {
    id: 'upg_first_starter',
    regex: /^First,\s+/gm,
    upgrade: 'At a cognitive level, ',
    bandImpact: 'Band 7.0 → 8.0 · Liên kết ngữ nghĩa (Lexical Cohesion)',
    whyUse: 'Dùng "First," để mở ý thứ nhất mang tính liệt kê cơ học. Dùng cụm chuyển ý gắn trực tiếp nội dung ("At a cognitive level," / "Foremost among these concerns,") giúp mạch liên kết tinh tế hơn chuẩn Band 8.0.',
    tasks: ['task2'],
    requiresContext: /\b(cognitive|attention|mental|study|focus|mind|brain|concentration)\b/i
  },
  {
    id: 'upg_finally_starter',
    regex: /\bFinally,\s+(?=policymakers|governments?|authorities|companies|tech)/g,
    upgrade: 'From a regulatory standpoint, ',
    bandImpact: 'Band 7.0 → 8.0+ · Định vị góc nhìn lập luận',
    whyUse: 'Thay từ nối đếm thứ tự "Finally," bằng cụm định vị vai trò ("From a regulatory standpoint,") giúp chuyển mạch sang giải pháp cấp chính sách/doanh nghiệp một cách mượt mà và học thuật hơn.',
    tasks: ['task2']
  },
  // --- High-frequency Band 4.0–7.0 IELTS vocabulary upgrades ---
  {
    id: 'upg_many_people',
    regex: /\bmany people\b/gi,
    upgrade: 'a substantial proportion of individuals',
    bandImpact: 'Band 5.5 → 7.5 · Tránh lặp cụm phổ thông',
    whyUse: '"Many people" là cụm A2 xuất hiện lặp lại dày đặc nhất trong IELTS Writing. Dùng "a substantial proportion of individuals" hoặc "numerous individuals" tăng độ chính xác định lượng và sắc thái học thuật.',
    tasks: ['task2']
  },
  {
    id: 'upg_spend_too_much_time',
    regex: /\bspend too much time on\b/gi,
    upgrade: 'devote excessive hours to',
    bandImpact: 'Band 5.5 → 7.5+ · Collocation & Paraphrase đề',
    whyUse: 'Tránh lặp trực tiếp cụm từ đề bài ("spend too much time"). "Devote excessive hours to" là collocation tự nhiên diễn tả mức độ lạm dụng thời gian trang trọng hơn hẳn.',
    tasks: ['task2']
  },
  {
    id: 'upg_a_lot_of',
    regex: /\ba lot of\b/gi,
    upgrade: 'a considerable amount of',
    bandImpact: 'Band 5.0 → 7.0 · Nâng chuẩn văn phong Academic',
    whyUse: '"A lot of" mang sắc thái văn nói (informal). Trong IELTS Academic, thay bằng "a considerable amount of" (danh từ không đếm được) hoặc "numerous" (số nhiều) giúp giữ đúng register trang trọng.',
    tasks: ['task2', 'task1']
  },
  {
    id: 'upg_big_problem',
    regex: /\bbig problem\b/gi,
    upgrade: 'pressing issue',
    bandImpact: 'Band 5.0 → 7.5 · Tính từ học thuật chính xác',
    whyUse: '"Big" là tính từ mô tả kích thước vật lý, ghép với "problem" thiếu tự nhiên trong văn học thuật. "Pressing issue" hoặc "acute challenge" nhấn mạnh tính cấp bách chuẩn collocation bản ngữ.',
    tasks: ['task2']
  },
  {
    id: 'upg_bad_problems',
    regex: /\bbad problems\b/gi,
    upgrade: 'severe repercussions',
    bandImpact: 'Band 4.5 → 7.5 · Xóa lặp nghĩa & Nâng cấp từ',
    whyUse: '"Bad problems" bị thừa nghĩa vì bản thân "problem" đã mang nghĩa tiêu cực. Dùng "severe repercussions" (hệ quả nghiêm trọng) gọn, chuẩn collocation và nâng rõ rệt tiêu chí LR.',
    tasks: ['task2']
  },
  {
    id: 'upg_feel_tired',
    regex: /\bfeel tired\b/gi,
    upgrade: 'experience persistent fatigue',
    bandImpact: 'Band 5.0 → 7.5 · Từ vựng chuyên biệt về sức khỏe',
    whyUse: '"Feel tired" là diễn đạt giao tiếp hằng ngày (A2). "Experience persistent fatigue" diễn tả chính xác tình trạng kiệt sức kéo dài do thói quen sinh hoạt thiếu lành mạnh.',
    tasks: ['task2']
  },
  {
    id: 'upg_fix_it',
    regex: /\bfix it\b/gi,
    upgrade: 'mitigate this issue',
    bandImpact: 'Band 5.0 → 7.5 · Động từ học thuật & Đại từ rõ nghĩa',
    whyUse: 'Động từ "fix" thiên về sửa đồ vật (informal) và đại từ "it" khá mơ hồ. "Mitigate this issue" vừa dùng động từ học thuật chuẩn (giảm thiểu tác hại) vừa gọi tên rõ đối tượng quy chiếu.',
    tasks: ['task2']
  },
  {
    id: 'upg_control_screen_time',
    regex: /\bcontrol screen time\b/gi,
    upgrade: 'regulate daily screen exposure',
    bandImpact: 'Band 6.0 → 7.5+ · Collocation chủ đề công nghệ',
    whyUse: '"Regulate" mang sắc thái điều tiết có nguyên tắc, mềm dẻo và chuẩn học thuật hơn "control"; "screen exposure" là cụm chuyên ngành thường dùng trong các nghiên cứu giáo dục/sức khỏe.',
    tasks: ['task2']
  },
  {
    id: 'upg_nowadays',
    regex: /\bNowadays,\b/g,
    upgrade: 'In contemporary society,',
    bandImpact: 'Band 5.5 → 7.0+ · Đa dạng hóa mở bài',
    whyUse: '"Nowadays" đúng nhưng quá phổ biến ở mức Band 5.5–6.0. "In contemporary society," tạo giọng văn học thuật chững chạc hơn ngay từ câu mở đầu.',
    tasks: ['task2']
  },
  {
    id: 'upg_more_and_more',
    regex: /\bmore and more\b/gi,
    upgrade: 'an increasing number of',
    bandImpact: 'Band 5.5 → 7.0 · Sắc thái trang trọng',
    whyUse: '"More and more" thiên về văn nói. Dùng "an increasing number of" (+ danh từ đếm được) hoặc "steadily rising" nâng tính học thuật mà vẫn rất tự nhiên.',
    tasks: ['task2', 'task1']
  },
  {
    id: 'upg_very_good',
    regex: /\bvery good\b/gi,
    upgrade: 'highly beneficial',
    bandImpact: 'Band 5.0 → 7.0 · Loại bỏ "very + tính từ A2"',
    whyUse: 'Tránh ghép "very" với tính từ đơn giản ("good"). "Highly beneficial" vừa là collocation tự nhiên vừa làm rõ sắc thái "mang lại lợi ích rõ rệt".',
    tasks: ['task2', 'task1']
  },
  {
    id: 'upg_very_bad',
    regex: /\bvery bad\b/gi,
    upgrade: 'severely detrimental',
    bandImpact: 'Band 5.0 → 7.5 · Tính từ chuyên biệt',
    whyUse: '"Severely detrimental" diễn tả tác hại nghiêm trọng đúng văn phong học thuật IELTS, thay thế hoàn hảo cho cụm A2 "very bad".',
    tasks: ['task2']
  },
  {
    id: 'upg_very_important',
    regex: /\bvery important\b/gi,
    upgrade: 'pivotal',
    bandImpact: 'Band 5.5 → 7.5 · Cô đọng & Chính xác',
    whyUse: 'Một tính từ học thuật sắc bén như "pivotal" hoặc "crucial" mang sức nặng cao hơn cụm 2 từ "very important" và chứng tỏ vốn từ linh hoạt ở Band 7.5+.',
    tasks: ['task2']
  },
  {
    id: 'upg_rely_solely',
    regex: /\brelying solely on willpower\b/gi,
    upgrade: 'depending exclusively on individual self-discipline',
    bandImpact: 'Band 7.0 → 8.0 · Sắc thái học thuật',
    whyUse: '"Willpower" đúng nhưng hơi thiên về văn báo chí/tự lực; "individual self-discipline" kết hợp với "depending exclusively on" mang sắc thái phân tích chính sách–hành vi chặt chẽ hơn.',
    tasks: ['task2']
  },
  {
    id: 'upg_make_easier',
    regex: /\bmake(?:s|ing)?\s+it\s+easier\b/gi,
    upgrade: 'facilitate the process',
    bandImpact: 'Band 6.0 → 7.5 · Động từ học thuật chuẩn',
    whyUse: 'Động từ "facilitate" nén toàn bộ ý "làm cho việc gì dễ thực hiện hơn" vào một động từ học thuật duy nhất, tránh dùng cấu trúc "make it + adj" lặp lại.',
    tasks: ['task2']
  },
  // --- Additional Task 2 PhD Academic Style Polishers ---
  {
    id: 'upg_phd_t2_growing_scrolling',
    regex: /\bwith growing numbers of people devoting hours to scrolling each day\b/gi,
    upgrade: 'with an expanding demographic allocating substantial daily hours to algorithmic feeds',
    bandImpact: 'PhD Style · Danh từ hóa & chính xác đối tượng',
    whyUse: 'Cụm "growing numbers of people" khá phổ thông ở Band 6.5–7.0. "An expanding demographic allocating substantial daily hours" mang văn phong xã hội học bậc tiến sĩ, súc tích và giàu sắc thái định lượng hơn.',
    tasks: ['task2']
  },
  {
    id: 'upg_phd_t2_deep_study',
    regex: /\bmaking deep study or sustained work harder to maintain\b/gi,
    upgrade: 'rendering deep cognitive engagement and sustained productivity increasingly difficult to sustain',
    bandImpact: 'PhD Style · Cấu trúc "render + O + adj"',
    whyUse: 'Động từ học thuật "render" thay cho "make" kết hợp với "deep cognitive engagement and sustained productivity" tạo độ chính xác nhận thức học chuẩn văn viết nghiên cứu (PhD prose).',
    tasks: ['task2']
  },
  {
    id: 'upg_phd_t2_addressing_trend',
    regex: /\bAddressing this trend effectively calls for practical self-regulation alongside broader structural support\b/gi,
    upgrade: 'Countering this trajectory effectively necessitates disciplined individual boundaries alongside coordinated structural interventions',
    bandImpact: 'PhD Style · Collocation chính sách & hành vi',
    whyUse: '"Countering this trajectory" + "necessitates" + "structural interventions" thay thế hoàn hảo các cụm trung tính ("trend / calls for / practical support"), thể hiện tư duy phân tích đa tầng bậc tiến sĩ.',
    tasks: ['task2']
  },
  {
    id: 'upg_phd_t2_schools_reinforce',
    regex: /\bSchools and families can reinforce these habits by promoting\b/gi,
    upgrade: 'Educational institutions and households can consolidate these behavioral norms by cultivating',
    bandImpact: 'PhD Style · Nâng chuẩn danh từ thể chế',
    whyUse: 'Thay "schools and families / habits / promoting" bằng "educational institutions and households / behavioral norms / cultivating" nâng toàn bộ câu lên văn phong nghiên cứu giáo dục–xã hội học chuẩn mực.',
    tasks: ['task2']
  },
  {
    id: 'upg_phd_t2_heavy_social',
    regex: /\bheavy social media use undermines concentration, mood, and physical health\b/gi,
    upgrade: 'excessive digital engagement systematically impairs cognitive focus, emotional equilibrium, and physical vitality',
    bandImpact: 'PhD Style · Bộ ba khái niệm song song học thuật',
    whyUse: 'Cặp song song học thuật "cognitive focus, emotional equilibrium, and physical vitality" đi cùng trạng từ "systematically impairs" tạo đoạn kết uy lực và chính xác hơn nhiều so với "mood, and physical health".',
    tasks: ['task2']
  },
  {
    id: 'upg_phd_t2_practical_habits_mitigate',
    regex: /\bpractical habits and better platform design can mitigate these risks\b/gi,
    upgrade: 'deliberate personal routines coupled with accountable platform architecture can substantially mitigate these hazards',
    bandImpact: 'PhD Style · Thuật ngữ kiến trúc nền tảng',
    whyUse: '"Better platform design" là diễn đạt chung chung (so sánh cơ bản "better"); "accountable platform architecture" phản ánh chính xác trách nhiệm thiết kế công nghệ theo văn phong PhD.',
    tasks: ['task2']
  },
  {
    id: 'upg_phd_t2_remote_intro',
    regex: /\bAlthough this transition introduces genuine challenges\b/gi,
    upgrade: 'While this structural shift entails tangible challenges',
    bandImpact: 'PhD Style · Động từ học thuật chính xác',
    whyUse: 'Động từ "entails" (kéo theo như một hệ quả tất yếu) đi với "structural shift" và "tangible challenges" chuẩn văn phong nghiên cứu kinh tế lao động hơn "introduces genuine".',
    tasks: ['task2']
  },
  {
    id: 'upg_phd_t2_remote_primary',
    regex: /\bThe primary advantage of telecommuting lies in\b/gi,
    upgrade: 'The foremost empirical merit of telecommuting resides in',
    bandImpact: 'PhD Style · Văn phong phân tích học thuật',
    whyUse: '"Foremost empirical merit ... resides in" thay cho cụm quen thuộc "primary advantage ... lies in", nâng tầm sắc thái nghị luận lên Band 8.5–9.0.',
    tasks: ['task2']
  },
  {
    id: 'upg_phd_t2_remote_overall',
    regex: /\bOverall, while home-based employment carries valid risks\b/gi,
    upgrade: 'Ultimately, although home-based employment entails legitimate risks',
    bandImpact: 'PhD Style · Chốt lập luận trang trọng',
    whyUse: '"Ultimately, although ... entails legitimate risks" khép bài dứt khoát và học thuật hơn "carries valid risks".',
    tasks: ['task2']
  },

  // --- Task 1 Specific Data, Trend, Process & Map Upgrades (Band 4.0–8.5 -> PhD Academic Style) ---
  {
    id: 'upg_t1_below_shows',
    regex: /\bThe (line graph|bar chart|pie chart|table|diagram|maps?) below (shows?|illustrates?|compares?)\b/gi,
    upgrade: (m, g1) => `The provided ${g1.toLowerCase()} ${/^maps$/i.test(g1) ? 'delineate' : 'delineates'}`,
    bandImpact: 'PhD Style · Xóa chép đề "below shows"',
    whyUse: 'Cụm "below shows" là dấu hiệu sao chép trực tiếp đề thi. Thay bằng "The provided ... delineates" vừa xóa chép đề vừa dùng động từ mô tả dữ liệu học thuật bậc tiến sĩ ("delineate" = khắc họa chi tiết cấu trúc dữ liệu).',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_illustrates_shifts',
    regex: /\billustrates shifts in the proportion of\b/gi,
    upgrade: 'delineates longitudinal shifts in the relative share of',
    bandImpact: 'PhD Style · Thuật ngữ dữ liệu chuỗi thời gian',
    whyUse: '"Delineates longitudinal shifts in the relative share of" là diễn đạt chuẩn báo cáo nghiên cứu định lượng (empirical PhD style), nhấn mạnh chính xác bản chất biến thiên dọc theo chuỗi thời gian.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_consumption_three',
    regex: /\bthe consumption of three types of energy\b/gi,
    upgrade: 'the comparative distribution of energy consumption across three primary sources',
    bandImpact: 'PhD Style · Danh từ hóa chuẩn báo cáo số liệu',
    whyUse: 'Tránh cụm cơ bản "three types of energy". "Comparative distribution ... across three primary sources" thiết lập ngay khung so sánh phân bổ định lượng ngay từ câu mở đầu.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_between_years',
    regex: /\b(between|from)\s+(19\d\d|20\d\d)\s+(and|to)\s+(19\d\d|20\d\d)\b/gi,
    upgrade: (m, p1, y1, p2, y2) => {
      const span = Number(y2) - Number(y1);
      if (span === 20) return `across the two-decade interval from ${y1} to ${y2}`;
      if (span === 10) return `over the decade spanning ${y1} to ${y2}`;
      return `across the observed period spanning ${y1} to ${y2}`;
    },
    bandImpact: 'PhD Style · Paraphrase khung thời gian',
    whyUse: 'Chuyển cụm mốc thời gian quen thuộc ("from X to Y / between X and Y") thành cụm định lượng khoảng thời gian ("across the two-decade interval...") giúp tăng điểm Paraphrase và Lexical Resource.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_clear_transition',
    regex: /\bunderwent a clear transition away from\b/gi,
    upgrade: 'experienced a pronounced structural transition away from',
    bandImpact: 'PhD Style · Tính từ học thuật chính xác',
    whyUse: 'Tính từ "clear" khá phổ thông ở Band 6.5–7.0. "Pronounced structural transition" lột tả chính xác sự chuyển dịch mang tính cơ cấu rõ rệt của toàn bộ hệ thống năng lượng.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_despite_slight',
    regex: /\bdespite slight variations\b/gi,
    upgrade: 'notwithstanding minor periodic fluctuations',
    bandImpact: 'PhD Style · Giới từ & Collocation thống kê',
    whyUse: '"Notwithstanding" kết hợp với "minor periodic fluctuations" là collocation chuẩn văn phong học thuật bậc cao (PhD empirical register), chính xác về mặt biến động thống kê hơn "despite slight variations".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_overtook_final',
    regex: /\bovertook coal in the final five years of the period\b/gi,
    upgrade: 'surpassed coal during the closing five-year interval',
    bandImpact: 'PhD Style · Súc tích & Trang trọng',
    whyUse: '"Surpassed ... during the closing five-year interval" rút gọn cụm dài "in the final five years of the period" thành danh từ ghép học thuật súc tích, chuẩn văn phong nghiên cứu.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_represented_leading',
    regex: /\brepresented the leading source at\b/gi,
    upgrade: 'constituted the predominant energy source, accounting for',
    bandImpact: 'PhD Style · Cú pháp phân từ + tỷ trọng',
    whyUse: 'Ghép "constituted the predominant..." với cụm phân từ "accounting for" vừa dùng ngôn ngữ tỷ trọng chính xác hơn vừa tăng độ phức tạp cú pháp (nâng đồng thời LR và GRA lên Band 8.5–9.0).',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_slightly_ahead',
    regex: /\bslightly ahead of\b/gi,
    upgrade: 'marginally exceeding',
    bandImpact: 'PhD Style · Phân từ so sánh định lượng',
    whyUse: '"Marginally exceeding" cô đọng và học thuật hơn cụm giới từ quen thuộc "slightly ahead of", diễn tả chính xác độ chênh lệch nhỏ giữa hai đường số liệu.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_declined_steadily',
    regex: /\bdeclined steadily, falling to\b/gi,
    upgrade: 'followed a sustained downward trajectory, contracting to',
    bandImpact: 'PhD Style · Tránh lặp nghĩa xu hướng giảm',
    whyUse: '"Declined" và "falling" có nghĩa khá gần nhau. Thay bằng "followed a sustained downward trajectory, contracting to" phân tầng rõ hướng biến thiên dài hạn và biên độ thu hẹp thị phần.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_dropping_further',
    regex: /\bdropping further to\b/gi,
    upgrade: 'receding further to',
    bandImpact: 'PhD Style · Chính xác sắc thái giảm dần',
    whyUse: '"Receding" mô tả sự thu hẹp tỷ trọng dần dần qua thời gian tinh tế hơn "dropping" (vốn gợi cú giảm đột ngột).',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_rose_gradually',
    regex: /\brose gradually to\b/gi,
    upgrade: 'expanded incrementally to',
    bandImpact: 'PhD Style · Trạng từ tốc độ nghiên cứu',
    whyUse: '"Expanded incrementally" truyền tải chính xác tốc độ mở rộng từng bước ổn định trong báo cáo phân tích dữ liệu học thuật.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_accelerated_sharply',
    regex: /\baccelerated sharply to reach\b/gi,
    upgrade: 'surged markedly, culminating at',
    bandImpact: 'PhD Style · Động từ bứt tốc & điểm đích',
    whyUse: '"Surged markedly, culminating at" nén gọn biên độ tăng tốc và mốc đích cuối kỳ trong cấu trúc phân từ sắc nét chuẩn Band 8.5–9.0.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_stable_trajectory',
    regex: /\bfollowed a more stable trajectory\b/gi,
    upgrade: 'exhibited a comparatively resilient trajectory',
    bandImpact: 'PhD Style · Động từ báo cáo thực nghiệm',
    whyUse: 'Động từ "exhibited" kết hợp với "comparatively resilient trajectory" chuẩn văn phong phân tích dữ liệu bậc tiến sĩ hơn "followed a more stable".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_edging_down',
    regex: /\bedging down modestly to\b/gi,
    upgrade: 'moderating marginally to',
    bandImpact: 'PhD Style · Thuật ngữ thống kê – kinh tế',
    whyUse: '"Moderating marginally" là cụm thuật ngữ chuẩn thống kê chỉ sự hạ nhiệt nhẹ sau khi đạt đỉnh ("peak"), gọn và trang trọng hơn "edging down modestly".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_remaining_dominant',
    regex: /\bremaining the dominant fuel throughout\b/gi,
    upgrade: 'retaining its status as the predominant fuel across the entire timeframe',
    bandImpact: 'PhD Style · Chốt so sánh toàn chu kỳ',
    whyUse: '"Retaining its status as the predominant fuel across the entire timeframe" nâng tính học thuật và khẳng định rõ vị thế dẫn đầu xuyên suốt chuỗi dữ liệu.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_was_percent',
    regex: /\b(coal|natural gas|gas|renewable energy|oil|wind|solar)\s+was\s+(\d+(?:\.\d+)?\s*(?:percent|%))\b/gi,
    upgrade: (m) => m.replace(/\bwas\b/i, 'constituted'),
    bandImpact: 'PhD Style · Động từ báo cáo tỷ trọng Task 1',
    whyUse: 'Lặp động từ "was + số %" là dấu hiệu điển hình của Task 1 Band 5.5–6.0. Dùng "constituted" hoặc "accounted for" thể hiện ngôn ngữ tỷ trọng (proportion language) chuẩn học thuật Band 8.0+.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_go_down',
    regex: /\b(go|went)\s+down\s+to\b/gi,
    upgrade: 'contracted steadily to',
    bandImpact: 'PhD Style · Ngôn ngữ xu hướng Task 1',
    whyUse: 'Cụm "go/went down" thuộc văn nói. Dùng "contracted steadily to" vừa đúng thì quá khứ vừa bổ sung thông tin tốc độ thu hẹp tỷ trọng chuẩn báo cáo học thuật.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_go_up',
    regex: /\b(go|went)\s+up\s+to\b/gi,
    upgrade: 'expanded markedly to',
    bandImpact: 'PhD Style · Ngôn ngữ xu hướng Task 1',
    whyUse: 'Thay cụm phổ thông "go/went up" bằng "expanded markedly to" / "surged to" giúp phân biệt rõ biên độ tăng trưởng và nâng ngay điểm Lexical Resource.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_use_more',
    regex: /\bPeople use more ([a-z\s]{2,20}) than ([a-z\s]{2,20})\b/gi,
    upgrade: (m, g1, g2) => `Aggregate consumption of ${g1.trim()} consistently outpaced that of ${g2.trim()}`,
    bandImpact: 'PhD Style · Danh từ hóa & Động từ so sánh',
    whyUse: 'Trong Task 1, tránh mở câu bằng chủ ngữ chung chung "People use...". Danh từ hóa thành "Aggregate consumption of..." kết hợp động từ "outpaced" + đại từ quy chiếu "that of" nâng đồng thời LR, CC và GRA lên chuẩn PhD.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_stayed_same',
    regex: /\b(stayed the same|did not change)\b/gi,
    upgrade: 'remained virtually invariant',
    bandImpact: 'PhD Style · Thuật ngữ ổn định dữ liệu',
    whyUse: '"Remained virtually invariant" là cụm diễn đạt độ ổn định chuẩn nghiên cứu khoa học, thay thế hoàn hảo cho cụm A2 "stayed the same / did not change".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_the_biggest',
    regex: /\bthe (biggest|largest) (share|proportion|part|number|amount)\b/gi,
    upgrade: 'the predominant share',
    bandImpact: 'PhD Style · Tính từ định lượng cao cấp',
    whyUse: '"Predominant share" mang sắc thái phân bổ định lượng chính xác và trang trọng hơn hẳn tính từ cơ bản "biggest / largest".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_compared_to',
    regex: /\bcompared to\b/gi,
    upgrade: 'relative to',
    bandImpact: 'PhD Style · Giới từ đối chiếu học thuật',
    whyUse: 'Trong phân tích dữ liệu định lượng, "relative to" ngắn gọn, chuẩn văn phong báo cáo nghiên cứu và giúp tránh lặp "compared to / compared with".',
    tasks: ['task1']
  },
  // --- Task 1 Process & Manufacturing PhD Upgrades ---
  {
    id: 'upg_t1_proc_intro',
    regex: /\billustrates the cyclical process by which\b/gi,
    upgrade: 'delineates the closed-loop cyclical mechanism through which',
    bandImpact: 'PhD Style · Khung kỹ thuật Process',
    whyUse: '"Delineates the closed-loop cyclical mechanism" mang sắc thái kỹ thuật – học thuật chuẩn bậc tiến sĩ, miêu tả chính xác bản chất vận hành khép kín của sơ đồ.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_proc_stages',
    regex: /\bconsists of six sequential stages\b/gi,
    upgrade: 'comprises six interdependent sequential phases',
    bandImpact: 'PhD Style · Động từ cấu thành học thuật',
    whyUse: '"Comprises" trang trọng hơn "consists of"; bổ sung "interdependent" làm rõ tính liên kết chặt chẽ giữa các khâu trong dây chuyền.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_proc_initial',
    regex: /\bIn the initial phase,/g,
    upgrade: 'At the outset of the cycle,',
    bandImpact: 'PhD Style · Dẫn nhập giai đoạn tinh tế',
    whyUse: '"At the outset of the cycle," mở đầu mượt mà và gắn trực tiếp với bản chất tuần hoàn của quy trình hơn cụm quen thuộc "In the initial phase,".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_proc_collected',
    regex: /\bcollected from recycling points and transported to\b/gi,
    upgrade: 'recovered from designated collection points and conveyed to',
    bandImpact: 'PhD Style · Động từ kỹ thuật xử lý vật liệu',
    whyUse: '"Recovered" (thu hồi vật liệu) và "conveyed" (vận chuyển trong quy trình công nghiệp) là thuật ngữ kỹ thuật chính xác hơn hẳn các động từ thông dụng "collected / transported".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_proc_washed',
    regex: /\bsorted according to color and thoroughly washed to remove\b/gi,
    upgrade: 'segregated by chromatic category and subjected to intensive cleansing to eliminate',
    bandImpact: 'PhD Style · Bị động học thuật & Danh từ hóa',
    whyUse: 'Cụm "segregated by chromatic category" và "subjected to intensive cleansing to eliminate" nâng trình độ mô tả kỹ thuật từ Band 7.5 lên chuẩn văn phong nghiên cứu kỹ thuật PhD.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_proc_crushed',
    regex: /\bcrushed into fine fragments known as\b/gi,
    upgrade: 'pulverized into uniform fine fragments termed',
    bandImpact: 'PhD Style · Động từ cơ học chính xác',
    whyUse: '"Pulverized" diễn tả chính xác tác động nghiền mịn vật liệu rắn thành mảnh vụn đồng nhất ("cullet"), còn "termed" trang trọng và súc tích hơn "known as".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_proc_poured',
    regex: /\bpoured into moulds to form new bottles of uniform shape\b/gi,
    upgrade: 'cast into standardized moulds to yield uniformly contoured vessels',
    bandImpact: 'PhD Style · Collocation sản xuất công nghiệp',
    whyUse: 'Trong quy trình luyện nhiệt – tạo hình, "cast into moulds" (đúc khuôn) và "yield" (tạo sản phẩm đầu ra) là collocation chuyên ngành chuẩn xác hơn "poured / form".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_proc_refilled',
    regex: /\brefilled with beverages and distributed to\b/gi,
    upgrade: 'replenished with beverages and dispatched to',
    bandImpact: 'PhD Style · Chuỗi cung ứng học thuật',
    whyUse: '"Replenished" và "dispatched" nâng văn phong khâu đóng gói – phân phối lên chuẩn học thuật bậc cao mà vẫn giữ đúng nghĩa gốc.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_next_then',
    regex: /^Next,\s+/gm,
    upgrade: 'In the subsequent stage, ',
    bandImpact: 'PhD Style · Liên kết tiến trình Task 1',
    whyUse: 'Thay từ nối đơn giản "Next," bằng "In the subsequent stage," giúp đa dạng hóa cấu trúc nối các bước trong bài Process mà không lặp các từ nối cơ bản.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_final_step',
    regex: /\bIn the final step,/g,
    upgrade: 'In the terminal stage,',
    bandImpact: 'PhD Style · Ngôn ngữ giai đoạn cuối',
    whyUse: '"In the terminal stage," mang văn phong khoa học kỹ thuật trang trọng hơn "In the final step,".',
    tasks: ['task1']
  },
  // --- Task 1 Map & Spatial Transformation PhD Upgrades ---
  {
    id: 'upg_t1_map_replaced',
    regex: /\b(was|were) replaced by\b/gi,
    upgrade: (m, aux) => `${aux} supplanted by`,
    bandImpact: 'PhD Style · Động từ quy hoạch không gian (Map)',
    whyUse: '"Supplanted by" là động từ học thuật cao cấp thay cho cụm xuất hiện dày đặc "replaced by" trong các bài IELTS Map.',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_map_built',
    regex: /\b(was|were) built\b/gi,
    upgrade: (m, aux) => `${aux} erected`,
    bandImpact: 'PhD Style · Động từ kiến trúc – xây dựng (Map)',
    whyUse: '"Erected" hoặc "established" diễn tả việc xây dựng công trình mới trang trọng và giàu sắc thái học thuật hơn động từ phổ thông "built".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_map_turned',
    regex: /\b(was|were) (?:turned|changed) into\b/gi,
    upgrade: (m, aux) => `${aux} reconfigured into`,
    bandImpact: 'PhD Style · Ngôn ngữ tái cấu trúc không gian (Map)',
    whyUse: '"Reconfigured into" hoặc "repurposed as" mô tả sự chuyển đổi công năng địa điểm chuẩn văn phong quy hoạch đô thị hơn "turned/changed into".',
    tasks: ['task1']
  },
  {
    id: 'upg_t1_map_unchanged',
    regex: /\b(remained unchanged|stayed in the same place)\b/gi,
    upgrade: 'remained structurally intact',
    bandImpact: 'PhD Style · Mô tả hạng mục giữ nguyên (Map)',
    whyUse: '"Remained structurally intact" diễn tả chính xác các công trình được bảo tồn nguyên trạng trong bài so sánh bản đồ.',
    tasks: ['task1']
  }
];

function formatLocation(paraIdx, sentIdxInPara) {
  return `Đoạn ${paraIdx + 1} · Câu ${sentIdxInPara + 1}`;
}

function getSentenceMetaMap(paragraphs) {
  const map = new Map();
  paragraphs.forEach((p, pIdx) => {
    p.sentences.forEach((s, sIdx) => {
      map.set(s.id, { paraIdx: pIdx, sentIdx: sIdx, location: formatLocation(pIdx, sIdx), sentence: s });
    });
  });
  return map;
}

/**
 * Extracts contextual lexical upgrades WITH deep explanations of WHY to use each word/phrase.
 */
function buildWordUpgrades({ paragraphs, taskType, annotations, overRepeated, sentMetaMap }) {
  const upgrades = [];
  const usedKeys = new Set();

  const pushUpgrade = (item) => {
    const key = `${item.sentenceId}::${item.original.toLowerCase()}`;
    if (usedKeys.has(key)) return;
    if (!item.original || !item.upgrade || item.original.toLowerCase() === item.upgrade.toLowerCase()) return;
    usedKeys.add(key);
    upgrades.push(item);
  };

  // 1. First surface high-priority lexical annotations (forced vocab, clichés, wrong collocations, informal vocab)
  for (const ann of annotations) {
    if (ann.criterion !== 'lexical' || ann.isInstruction || !ann.suggestion) continue;
    const meta = sentMetaMap.get(ann.sentenceId);
    if (!meta) continue;
    const whyDetailed = ann.isForcedVocab
      ? `${ann.reason} Thay bằng "${ann.suggestion}" giúp diễn đạt tự nhiên như người bản ngữ, giữ đúng ý gốc mà không bị giám khảo đánh giá là "nhồi từ khó sai ngữ cảnh".`
      : ann.isCliche
        ? `${ann.reason} Dùng "${ann.suggestion}" ngắn gọn, trực diện và loại bỏ cảm giác học thuộc lòng công thức.`
        : `${ann.reason} Cụm "${ann.suggestion}" đáp ứng chuẩn collocation và sắc thái học thuật của IELTS Writing.`;
    pushUpgrade({
      sentenceId: ann.sentenceId,
      location: meta.location,
      sentence: ann.sentenceText,
      original: ann.spanText,
      upgrade: ann.suggestion,
      bandImpact: ann.severity === 'systemic' ? 'Sửa lỗi LR trọng yếu' : 'Nâng cấp văn phong & tự nhiên',
      whyUse: whyDetailed,
      rewrittenSentence: ann.sentenceText.replace(ann.spanText, ann.suggestion),
      priority: 1
    });
  }

  // 2. Scan essay with contextual LEXICAL_UPGRADE_BANK
  const fullText = paragraphs.map((p) => p.text).join('\n');
  for (const rule of LEXICAL_UPGRADE_BANK) {
    if (rule.tasks && !rule.tasks.includes(taskType)) continue;
    if (rule.requiresContext && !rule.requiresContext.test(fullText)) continue;

    let matchedThisRule = false;
    for (const para of paragraphs) {
      for (let sIdx = 0; sIdx < para.sentences.length; sIdx++) {
        const sent = para.sentences[sIdx];
        rule.regex.lastIndex = 0;
        const m = rule.regex.exec(sent.text);
        if (!m) continue;
        const rawMatch = m[0];
        let replacement = typeof rule.upgrade === 'function' ? rule.upgrade(...m) : rule.upgrade;
        // Preserve leading capitalization if original started uppercase and replacement starts lowercase
        if (/^[A-Z]/.test(rawMatch) && /^[a-z]/.test(replacement)) {
          replacement = replacement[0].toUpperCase() + replacement.slice(1);
        }
        // Preserve trailing space match cleanly
        const cleanOrig = rawMatch.trim();
        const cleanRep = replacement.trim();
        if (!sent.text.includes(cleanOrig)) continue;

        pushUpgrade({
          sentenceId: sent.id,
          location: formatLocation(para.index, sIdx),
          sentence: sent.text,
          original: cleanOrig,
          upgrade: cleanRep,
          bandImpact: rule.bandImpact,
          whyUse: rule.whyUse,
          rewrittenSentence: sent.text.replace(cleanOrig, cleanRep),
          priority: 2
        });
        matchedThisRule = true;
        break;
      }
      if (matchedThisRule) break;
    }
  }

  // 3. Add contextual synonym upgrades for repeated content words (>= 3 occurrences) if needed
  const REPEAT_SYNONYMS = {
    social: { rep: 'digital / online', why: 'Tránh lặp tính từ "social" nhiều lần trong cùng bài; luân phiên với "digital / online" giúp câu đa dạng hơn khi nói về nền tảng mạng.' },
    media: { rep: 'networking platforms / digital channels', why: 'Luân phiên giữa "social media" và "digital channels / online platforms" chứng tỏ khả năng paraphrase chủ đề linh hoạt (LR Band 7.5+).' },
    people: { rep: 'individuals / users / citizens', why: 'Gọi tên cụ thể nhóm đối tượng ("users / adolescents / citizens") thay vì lặp "people" giúp lập luận sắc nét và học thuật hơn.' },
    students: { rep: 'learners / adolescents / pupils', why: 'Paraphrase "students" bằng "learners / young people" tránh đơn điệu từ vựng xuyên suốt các đoạn thân bài.' },
    habits: { rep: 'behavioral patterns / routines', why: 'Thay "habits" ở lần lặp sau bằng "behavioral patterns" hoặc "daily routines" nâng sắc thái học thuật và tăng lexical range.' },
    energy: { rep: 'power generation / fuel sources', why: 'Trong Task 1 chủ đề năng lượng, luân phiên "energy" với "power sources / fuel mix" giúp tránh lặp từ đề bài.' },
    work: { rep: 'employment / professional duties', why: 'Dùng "employment / professional responsibilities" thay cho các lần lặp từ "work" tạo sắc thái trang trọng hơn.' },
    government: { rep: 'policymakers / regulatory authorities', why: 'Cụ thể hóa "government" thành "policymakers" hoặc "regulatory bodies" chính xác hơn khi bàn về giải pháp chính sách.' },
    time: { rep: 'hours / screen duration', why: 'Cụ thể hóa "time" theo ngữ cảnh ("daily hours / screen duration") tránh diễn đạt chung chung.' },
    problems: { rep: 'repercussions / structural challenges', why: 'Luân phiên "problems" với "repercussions" (hệ quả) hoặc "challenges" (thách thức) giúp phân tầng mức độ nghiêm trọng rõ ràng hơn.' },
    solutions: { rep: 'interventions / corrective measures', why: 'Dùng "interventions" hoặc "remedial measures" mang sắc thái học thuật mạnh hơn khi đề xuất hướng xử lý cấp hệ thống.' }
  };

  for (const repItem of overRepeated) {
    if (upgrades.length >= 8) break;
    const syn = REPEAT_SYNONYMS[repItem.word];
    if (!syn) continue;
    // Find the 2nd occurrence sentence to give concrete evidence
    let occ = 0;
    for (const para of paragraphs) {
      for (let sIdx = 0; sIdx < para.sentences.length; sIdx++) {
        const sent = para.sentences[sIdx];
        const re = new RegExp(`\\b${repItem.word}\\b`, 'i');
        const m = sent.text.match(re);
        if (m) {
          occ++;
          if (occ === 2) {
            const firstChoice = syn.rep.split('/')[0].trim();
            pushUpgrade({
              sentenceId: sent.id,
              location: formatLocation(para.index, sIdx),
              sentence: sent.text,
              original: m[0],
              upgrade: syn.rep,
              bandImpact: `Khắc phục lặp từ (${repItem.count} lần)`,
              whyUse: `Từ "${repItem.word}" xuất hiện ${repItem.count} lần trong bài. ${syn.why}`,
              rewrittenSentence: sent.text.replace(m[0], firstChoice),
              priority: 3,
              isMultiOption: true
            });
          }
        }
      }
    }
  }

  // Sort by priority first, then longest exact phrase first so multi-word PhD upgrades win cleanly over shorter sub-spans
  const sorted = upgrades.sort((a, b) => a.priority - b.priority || b.original.length - a.original.length);
  // Deduplicate overlapping spans within the same sentence so upgrades never conflict
  const cleanUpgrades = [];
  for (const item of sorted) {
    const pos = item.sentence.indexOf(item.original);
    if (pos === -1) continue;
    const overlaps = cleanUpgrades.some((existing) => {
      if (existing.sentenceId !== item.sentenceId) return false;
      const ePos = existing.sentence.indexOf(existing.original);
      return !(pos + item.original.length <= ePos || pos >= ePos + existing.original.length);
    });
    if (!overlaps) {
      cleanUpgrades.push(item);
    }
  }
  return cleanUpgrades.slice(0, 18);
}

/**
 * Finds repeated content words (>= 3 occurrences for early diagnostic warnings, plus >= 5 for strict penalty).
 */
function findRepeatedContentWords(prompt, words, minCount = 3) {
  const stop = new Set([
    'about', 'their', 'there', 'these', 'those', 'which', 'where', 'while', 'would', 'should', 'could',
    'being', 'having', 'other', 'every', 'through', 'between', 'before', 'after', 'during', 'under',
    'often', 'however', 'therefore', 'moreover', 'although', 'because', 'within', 'without', 'around',
    'among', 'across', 'toward', 'towards', 'percent', 'years', 'using', 'first', 'second', 'third',
    'overall', 'conclusion'
  ]);
  const counts = {};
  for (const w of words) {
    if (w.length < 4 || stop.has(w)) continue;
    counts[w] = (counts[w] || 0) + 1;
  }
  return Object.entries(counts)
    .filter(([, c]) => c >= minCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word, count]) => ({ word, count }));
}

/**
 * Extracts positive strong-lexis evidence directly from essay sentences.
 */
function extractStrongLexicalEvidence(paragraphs) {
  const hits = [];
  const seen = new Set();
  for (const para of paragraphs) {
    for (let sIdx = 0; sIdx < para.sentences.length; sIdx++) {
      const sent = para.sentences[sIdx];
      for (const item of STRONG_LEXICAL_PHRASES) {
        item.regex.lastIndex = 0;
        let m;
        while ((m = item.regex.exec(sent.text)) !== null) {
          const phrase = m[0].trim();
          const key = phrase.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          hits.push({
            location: formatLocation(para.index, sIdx),
            quote: sent.text,
            highlight: phrase,
            label: item.label,
            whyGood: item.whyGood
          });
          if (hits.length >= 6) return hits;
        }
      }
    }
  }
  return hits;
}

/**
 * Detects verbatim n-gram lifting (prompt copying).
 * Returns exact copied chunks (>= 6 consecutive words) and total copied word count.
 */
function detectPromptCopying(prompt, essayText) {
  const normTokens = (str) =>
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s']/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const promptTokens = normTokens(prompt);
  const essayTokens = normTokens(essayText);
  if (promptTokens.length < 6 || essayTokens.length < 6) {
    return { copiedWordCount: 0, copiedRatio: 0, copiedSpans: [] };
  }

  const promptNgrams = new Set();
  for (let i = 0; i <= promptTokens.length - 6; i++) {
    promptNgrams.add(promptTokens.slice(i, i + 6).join(' '));
  }

  const matchedIndices = new Set();
  const spans = [];
  let i = 0;
  while (i <= essayTokens.length - 6) {
    const gram = essayTokens.slice(i, i + 6).join(' ');
    if (promptNgrams.has(gram)) {
      let end = i + 6;
      while (end < essayTokens.length && promptNgrams.has(essayTokens.slice(end - 5, end + 1).join(' '))) {
        end++;
      }
      for (let k = i; k < end; k++) matchedIndices.add(k);
      spans.push(essayTokens.slice(i, end).join(' '));
      i = end;
    } else {
      i++;
    }
  }

  const copiedWordCount = matchedIndices.size;
  const copiedRatio = essayTokens.length ? copiedWordCount / essayTokens.length : 0;
  return { copiedWordCount, copiedRatio, copiedSpans: spans };
}

/**
 * Task 1 Ground-Truth Fact Verification:
 * Checks cited numbers against known chart/table/process/map data.
 */
function verifyTask1Facts(sentences, task1Meta) {
  const result = {
    checked: false,
    factsSummary: '',
    mismatchedFigures: [],
    hasUnit: true,
    entityCoverageRatio: 1
  };
  if (!task1Meta || !task1Meta.groundTruth) return result;

  const gt = task1Meta.groundTruth;
  result.checked = true;
  result.factsSummary = gt.factsSummary || '';

  const fullLower = sentences.map((s) => s.text.toLowerCase()).join(' ');

  // Unit check (when units are expected)
  if (gt.units && gt.units.length > 0) {
    result.hasUnit = gt.units.some((u) => fullLower.includes(u.toLowerCase()));
  }

  // Key entity coverage
  if (gt.keyEntities && gt.keyEntities.length > 0) {
    const covered = gt.keyEntities.filter((ent) => fullLower.includes(ent.toLowerCase()));
    result.entityCoverageRatio = covered.length / gt.keyEntities.length;
  }

  // Number fact-checking
  if (gt.validNumbers && gt.validNumbers.length > 0) {
    // Also allow small common prose numbers (1, 2, 3, 4, 5, 10, 20-year)
    const trivialCounts = new Set([1, 2, 3, 4, 5, 20]);
    for (const sent of sentences) {
      const numRegex = /\b\d{1,4}(?:,\d{3})*(?:\.\d+)?\b/g;
      let m;
      while ((m = numRegex.exec(sent.text)) !== null) {
        const rawNum = m[0];
        const parsed = Number(rawNum.replace(/,/g, ''));
        if (!Number.isFinite(parsed)) continue;

        // Ignore small structural counts like "three" / "20-year" / "5 years" unless followed by % or unit
        const afterText = sent.text.slice(m.index + rawNum.length, m.index + rawNum.length + 14).toLowerCase();
        const isYear = parsed >= 1800 && parsed <= 2050;
        const hasExplicitUnit = /^\s*(%|percent|km|million|hours?|h\b|degrees|°c)/.test(afterText);
        if (!isYear && !hasExplicitUnit && trivialCounts.has(parsed)) continue;

        const isValid = gt.validNumbers.some((v) => {
          if (isYear) return v === parsed;
          return Math.abs(v - parsed) <= (v >= 100 ? 5 : 2);
        });

        if (!isValid) {
          const spanEnd = hasExplicitUnit
            ? m.index + rawNum.length + (afterText.match(/^\s*(?:%|percent|km|million|hours?|h\b|degrees|°c)/)?.[0].length || 0)
            : m.index + rawNum.length;
          result.mismatchedFigures.push({
            sentence: sent,
            spanText: sent.text.slice(m.index, spanEnd).trim(),
            value: parsed
          });
        }
      }
    }
  }

  return result;
}

/**
 * Checks if a Task 2 essay addresses all parts of multi-part / balanced prompts.
 */
function checkTask2PromptCompleteness(prompt, fullLower) {
  const p = String(prompt || '').toLowerCase();
  const missingParts = [];

  if (/advantages?.*disadvantages?|outweigh/.test(p)) {
    const hasAdv = /\b(advantages?|benefits?|positives?|gains?|merits?|pros?|favorable|favor|strengths?)\b/.test(fullLower);
    const hasDis = /\b(disadvantages?|drawbacks?|limitations?|negatives?|risks?|downsides?|challenges?|problems?|weaknesses?)\b/.test(fullLower);
    if (!hasAdv) missingParts.push('chưa phân tích mặt tích cực / lợi ích');
    if (!hasDis) missingParts.push('chưa phân tích mặt hạn chế / bất lợi');
  } else if (/problems?.*solv|problems?.*measures?|challenges?.*address/.test(p)) {
    const hasProb = /\b(problems?|issues?|challenges?|drawbacks?|harms?|risks?|strains?|anxiety|isolation|negative|consequences?|erodes?|disrupts?|undermines?|tired|lazy)\b/.test(fullLower);
    const hasSol = /\b(solv(?:e|ed|ing)|solutions?|measures?|should|mitigat(?:e|ing)|address(?:ing)?|control|fix|polic(?:y|ies)|actions?|habits?|self-regulation|encourage|promote|promoting|reinforce)\b/.test(fullLower);
    if (!hasProb) missingParts.push('chưa phân tích vấn đề / hệ quả');
    if (!hasSol) missingParts.push('chưa đề xuất giải pháp cụ thể');
  } else if (/causes?.*measures?|causes?.*solv|why is this happening/.test(p)) {
    const hasCause = /\b(causes?|reasons?|because|due to|driven by|factors?|stems? from|results? of|leads? to)\b/.test(fullLower);
    const hasSecond = /\b(measures?|solutions?|solv(?:e|ed|ing)|should|positives?|negatives?|benefits?|drawbacks?|polic(?:y|ies))\b/.test(fullLower);
    if (!hasCause) missingParts.push('chưa làm rõ nguyên nhân');
    if (!hasSecond) missingParts.push('chưa trả lời vế thứ hai của đề bài');
  } else if (/discuss both views/.test(p)) {
    const hasContrast = /\b(however|whereas|on the other hand|nevertheless|conversely|while|although|other people|opponents?|critics?|supporters?)\b/.test(fullLower);
    const hasOpinion = /\b(my view|my opinion|i believe|i argue|personally|overall|appear to|clearly|in my perspective|in conclusion)\b/.test(fullLower);
    if (!hasContrast) missingParts.push('chưa thể hiện rõ cả hai luồng quan điểm đối lập');
    if (!hasOpinion) missingParts.push('chưa nêu rõ quan điểm cá nhân');
  }

  return {
    complete: missingParts.length === 0,
    missingParts
  };
}

/**
 * Finds over-repeated content words (>= 5 occurrences, excluding prompt words & function words).
 */
function findOverRepeatedWords(prompt, words) {
  const stop = new Set([
    'about', 'their', 'there', 'these', 'those', 'which', 'where', 'while', 'would', 'should', 'could',
    'being', 'having', 'other', 'every', 'through', 'between', 'before', 'after', 'during', 'under',
    'people', 'percent', 'years', 'often', 'however', 'therefore', 'moreover', 'although', 'because',
    'within', 'without', 'around', 'among', 'across', 'toward', 'towards'
  ]);
  const promptSet = new Set(
    String(prompt || '')
      .toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
  const counts = {};
  for (const w of words) {
    if (w.length < 5 || stop.has(w) || promptSet.has(w)) continue;
    counts[w] = (counts[w] || 0) + 1;
  }
  return Object.entries(counts)
    .filter(([, c]) => c >= 5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([word, count]) => ({ word, count }));
}

function detectAllAnnotations({ paragraphs, prompt, taskType, task1FactCheck, copyCheck }) {
  const annotations = [];
  let annIdx = 1;

  const pushUnique = (sentence, item) => {
    const key = `${sentence.id}::${item.spanText.toLowerCase()}::${item.criterion}`;
    const duplicate = annotations.some(
      (a) => `${a.sentenceId}::${a.spanText.toLowerCase()}::${a.criterion}` === key
    );
    if (!duplicate && item.spanText && sentence.text.includes(item.spanText)) {
      annotations.push({
        id: `ann_${annIdx++}`,
        sentenceId: sentence.id,
        paragraphIndex: sentence.paragraphIndex,
        sentenceText: sentence.text,
        ...item
      });
    }
  };

  // 1. Prompt verbatim copying spans
  if (copyCheck.copiedSpans.length > 0) {
    for (const copied of copyCheck.copiedSpans.slice(0, 2)) {
      const targetWords = copied.split(' ').slice(0, 7).join(' ');
      const regex = new RegExp(targetWords.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      for (const para of paragraphs) {
        for (const sent of para.sentences) {
          const match = sent.text.match(regex);
          if (match) {
            pushUnique(sent, {
              criterion: 'task',
              severity: 'systemic',
              categoryLabel: 'Chép nguyên văn đề bài',
              spanText: match[0],
              reason: 'Chép nguyên văn cụm từ từ đề bài (không paraphrase); các từ sao chép bị loại khỏi tổng số từ hợp lệ và trừ điểm TA/LR.',
              suggestion: 'Diễn đạt lại (paraphrase) bằng cấu trúc và từ đồng nghĩa tự nhiên của bạn',
              isInstruction: true,
              fixedSentence: sent.text
            });
          }
        }
      }
    }
  }

  // 2. Task 1 factual data mismatches
  for (const mismatch of task1FactCheck.mismatchedFigures) {
    pushUnique(mismatch.sentence, {
      criterion: 'task',
      severity: 'systemic',
      categoryLabel: 'Sai số liệu gốc (Task 1)',
      spanText: mismatch.spanText,
      reason: `Số liệu "${mismatch.spanText}" không khớp với dữ liệu trong biểu đồ/bảng gốc (${task1FactCheck.factsSummary}).`,
      suggestion: 'Đối chiếu lại biểu đồ gốc và sửa đúng số liệu chính xác',
      isInstruction: true,
      fixedSentence: mismatch.sentence.text
    });
  }

  // 3. Per-sentence checks
  for (const para of paragraphs) {
    for (const sent of para.sentences) {
      const text = sent.text;

      // 3a. Sentence fragments
      if (/^(Because|Although|Which|Whereas|To\s+[a-z]+|While)\b/i.test(text) && !text.includes(',')) {
        const firstWordMatch = text.match(/^(Because|Although|Which|Whereas|To\s+[a-z]+|While)\b/i);
        const span = firstWordMatch ? firstWordMatch[0] : text.slice(0, 12);
        const isWhich = /^Which/i.test(text);
        const isToInf = /^To\s+/i.test(text);
        pushUnique(sent, {
          criterion: 'grammar',
          severity: 'systemic',
          categoryLabel: 'Ranh giới câu · Sentence fragment',
          spanText: span,
          reason: isWhich
            ? 'Mệnh đề quan hệ bắt đầu bằng "Which" bị tách thành câu độc lập (thiếu mệnh đề chính), làm gãy ranh giới câu.'
            : isToInf
              ? 'Cụm nguyên mẫu "To + V..." đứng tách riêng không tạo thành một câu hoàn chỉnh.'
              : 'Câu chỉ có mệnh đề phụ thuộc, thiếu mệnh đề chính hoàn chỉnh.',
          suggestion: isWhich
            ? `, ${text[0].toLowerCase() + text.slice(1)}`
            : isToInf
              ? `to ${text.slice(3)}`
              : 'Nối với câu trước hoặc bổ sung mệnh đề chính',
          mergeWithPrevious: isWhich || isToInf,
          isInstruction: !(isWhich || isToInf),
          fixedSentence: isWhich
            ? `, ${text[0].toLowerCase() + text.slice(1)}`
            : isToInf
              ? `to ${text.slice(3)}`
              : `${text.replace(/\.$/, '')}, which creates a notable effect.`
        });
      }

      // 3b. Task 1 objective tone (no personal opinions)
      if (taskType === 'task1') {
        const opMatch = text.match(/\b(In my opinion|I think|I believe|I agree|I disagree|personally)\b/i);
        if (opMatch) {
          pushUnique(sent, {
            criterion: 'task',
            severity: 'systemic',
            categoryLabel: 'Lệch văn phong Task 1',
            spanText: opMatch[0],
            reason: 'IELTS Task 1 yêu cầu báo cáo số liệu/biểu đồ khách quan, không đưa nhận định hay quan điểm cá nhân.',
            suggestion: 'Overall, the data indicates that',
            fixedSentence: text.replace(opMatch[0], 'Overall, the data indicates that')
          });
        }
      }

      // 3c. Task 2 absolute claims (lack of hedging)
      if (taskType === 'task2') {
        ABSOLUTE_CLAIM_REGEX.lastIndex = 0;
        let absMatch;
        while ((absMatch = ABSOLUTE_CLAIM_REGEX.exec(text)) !== null) {
          const raw = absMatch[0];
          const lower = raw.toLowerCase();
          const hedged =
            lower === 'always'
              ? 'frequently'
              : lower === 'never'
                ? 'rarely'
                : lower === 'all people' || lower === 'everyone'
                  ? 'many individuals'
                  : lower === 'nobody'
                    ? 'few people'
                    : lower === 'definitely' || lower === 'undoubtedly'
                      ? 'arguably'
                      : 'tend to';
          pushUnique(sent, {
            criterion: 'task',
            severity: 'style',
            categoryLabel: 'Lập luận tuyệt đối · Thiếu hedging',
            spanText: raw,
            reason: 'Khẳng định tuyệt đối hóa (over-generalization) làm lập luận học thuật kém thuyết phục; cần tiết chế bằng ngôn ngữ hedging.',
            suggestion: hedged,
            fixedSentence: text.replace(raw, hedged)
          });
        }
      }

      // 3d. Unified linguistic rules
      for (const rule of DIAGNOSTIC_RULES) {
        rule.regex.lastIndex = 0;
        let m;
        while ((m = rule.regex.exec(text)) !== null) {
          const matched = m[0].trim();
          if (!matched) break;
          const replacement = rule.fix(matched).trim();
          pushUnique(sent, {
            criterion: rule.criterion,
            severity: rule.severity,
            categoryLabel: rule.categoryLabel,
            spanText: matched,
            reason: rule.reason,
            suggestion: replacement,
            fixedSentence: text.replace(matched, replacement),
            isCliche: Boolean(rule.isCliche),
            isForcedVocab: Boolean(rule.isForcedVocab)
          });
          if (!rule.regex.global) break;
        }
      }

      // 3e. Overly long run-on sentence (> 44 words)
      const wc = countWords(text);
      if (wc > 44) {
        pushUnique(sent, {
          criterion: 'cohesion',
          severity: 'style',
          categoryLabel: 'Ranh giới câu · Câu quá dài',
          spanText: text.slice(0, Math.min(text.length, 32)),
          reason: `Câu dài ${wc} từ dễ gây mất kiểm soát cấu trúc và làm giảm độ rõ mạch văn.`,
          suggestion: 'Tách thành 2 câu ngắn gọn (15–28 từ) để kiểm soát cấu trúc tốt hơn',
          isInstruction: true,
          fixedSentence: text
        });
      }
    }
  }

  // 4. Mechanical linker overuse check across the essay
  const mechanicalMatches = [];
  for (const para of paragraphs) {
    for (const sent of para.sentences) {
      const m = sent.text.match(MECHANICAL_STARTER_REGEX);
      if (m) {
        mechanicalMatches.push({ sent, matched: m[0].trim() });
      }
    }
  }
  const totalSentences = paragraphs.reduce((acc, p) => acc + p.sentences.length, 0);
  const mechanicalRatio = totalSentences ? mechanicalMatches.length / totalSentences : 0;
  if (mechanicalMatches.length >= 3 && (mechanicalRatio >= 0.3 || mechanicalMatches.length >= 4)) {
    for (const item of mechanicalMatches.slice(0, 3)) {
      const alt = /^first/i.test(item.matched)
        ? 'A primary consideration is that'
        : /^second/i.test(item.matched)
          ? 'An equally relevant point is that'
          : /^besides/i.test(item.matched)
            ? 'Beyond this,'
            : /^in conclusion/i.test(item.matched)
              ? 'Overall,'
              : 'In addition,';
      pushUnique(item.sent, {
        criterion: 'cohesion',
        severity: 'style',
        categoryLabel: 'Lạm dụng từ nối máy móc',
        spanText: item.matched,
        reason: `Có ${mechanicalMatches.length}/${totalSentences} câu mở đầu bằng từ nối khuôn mẫu đầu câu, khiến liên kết văn bản mang tính máy móc (chặn trần CC Band 7+).`,
        suggestion: alt,
        fixedSentence: item.sent.text.replace(item.matched, alt)
      });
    }
  }

  return {
    annotations,
    mechanicalStarterCount: mechanicalMatches.length,
    mechanicalRatio
  };
}

/**
 * Builds the Refined Version strictly preserving the writer's original paragraphs & ideas,
 * applying direct error corrections + fragment merges, plus selective natural lexical upgrades
 * (with explicit `whyUse` rationale) so even error-free Band 7.0+ essays show actionable Band 8+ refinements.
 */
function buildRefinedVersion(paragraphs, annotations, wordUpgrades = []) {
  const keyChanges = [];
  const appliedUpgradeIds = new Set();

  // Pick up to 6 clean, non-multi-option contextual upgrades to apply in the Refined Version
  const eligibleUpgrades = (wordUpgrades || []).filter((u) => !u.isMultiOption && u.original && u.upgrade);

  const refinedParagraphs = paragraphs.map((para) => {
    const paraAnns = annotations.filter((a) => a.paragraphIndex === para.index);

    const segments = [];
    for (let sIdx = 0; sIdx < para.sentences.length; sIdx++) {
      const sent = para.sentences[sIdx];
      const sentAnns = paraAnns.filter((a) => a.sentenceId === sent.id);
      const mergeAnn = sentAnns.find((a) => a.mergeWithPrevious);

      if (mergeAnn && segments.length > 0) {
        const lastSeg = segments[segments.length - 1];
        if (lastSeg && !lastSeg.changed && /\.\s*$/.test(lastSeg.text)) {
          lastSeg.text = lastSeg.text.replace(/\.\s*$/, '');
        }
        const replacement = /^Which/i.test(sent.text)
          ? `, ${sent.text[0].toLowerCase() + sent.text.slice(1)}`
          : ` ${sent.text[0].toLowerCase() + sent.text.slice(1)}`;
        segments.push({
          text: replacement,
          changed: true,
          original: sent.text,
          reason: mergeAnn.reason
        });
        keyChanges.push({
          original: sent.text,
          replacement: replacement.trim(),
          criterion: mergeAnn.criterion,
          reason: mergeAnn.categoryLabel,
          whyUse: mergeAnn.reason
        });
        continue;
      }

      if (sIdx > 0) {
        segments.push({ text: ' ', changed: false });
      }

      const directFixes = [];
      for (const ann of sentAnns) {
        if (ann.isInstruction || ann.mergeWithPrevious || !ann.suggestion) continue;
        const pos = sent.text.indexOf(ann.spanText);
        if (pos === -1) continue;
        const overlaps = directFixes.some((f) => !(pos + ann.spanText.length <= f.start || pos >= f.end));
        if (!overlaps) {
          directFixes.push({
            start: pos,
            end: pos + ann.spanText.length,
            original: ann.spanText,
            replacement: ann.suggestion,
            criterion: ann.criterion,
            reason: ann.categoryLabel,
            whyUse: ann.reason
          });
        }
      }

      // Layer PhD Academic Style lexical/syntactic upgrades across all paragraphs (up to 16 non-overlapping upgrades)
      const sentUpgrades = eligibleUpgrades
        .filter((u) => u.sentenceId === sent.id)
        .sort((a, b) => b.original.length - a.original.length);
      for (const upg of sentUpgrades) {
        if (appliedUpgradeIds.size >= 16) break;
        const uKey = `${sent.id}::${upg.original.toLowerCase()}`;
        if (appliedUpgradeIds.has(uKey)) continue;
        const pos = sent.text.indexOf(upg.original);
        if (pos === -1) continue;
        const overlaps = directFixes.some((f) => !(pos + upg.original.length <= f.start || pos >= f.end));
        if (!overlaps) {
          appliedUpgradeIds.add(uKey);
          directFixes.push({
            start: pos,
            end: pos + upg.original.length,
            original: upg.original,
            replacement: upg.upgrade,
            criterion: 'lexical',
            reason: upg.bandImpact || 'PhD Academic Style · Nâng cấp collocation',
            whyUse: upg.whyUse
          });
        }
      }

      directFixes.sort((a, b) => a.start - b.start);

      let cursor = 0;
      for (const fix of directFixes) {
        if (fix.start > cursor) {
          segments.push({ text: sent.text.slice(cursor, fix.start), changed: false });
        }
        segments.push({
          text: fix.replacement,
          changed: true,
          original: fix.original,
          reason: fix.whyUse || fix.reason
        });
        keyChanges.push({
          original: fix.original,
          replacement: fix.replacement,
          criterion: fix.criterion,
          reason: fix.reason,
          whyUse: fix.whyUse || fix.reason
        });
        cursor = fix.end;
      }
      if (cursor < sent.text.length) {
        segments.push({ text: sent.text.slice(cursor), changed: false });
      }
    }

    // Merge adjacent unchanged text segments for clean DOM
    const compact = [];
    for (const seg of segments) {
      if (!seg.text) continue;
      if (!seg.changed && compact.length > 0 && !compact[compact.length - 1].changed) {
        compact[compact.length - 1].text += seg.text;
      } else {
        compact.push(seg);
      }
    }

    return {
      paragraphIndex: para.index,
      segments: compact
    };
  });

  // Deduplicate keyChanges
  const seen = new Set();
  const uniqueChanges = [];
  for (const ch of keyChanges) {
    const k = `${ch.original.toLowerCase()}->${ch.replacement.toLowerCase()}`;
    if (!seen.has(k) && ch.original.toLowerCase() !== ch.replacement.toLowerCase()) {
      seen.add(k);
      uniqueChanges.push(ch);
    }
  }

  return {
    style: 'phd-academic',
    styleLabel: 'PhD Academic Writing Style',
    paragraphs: refinedParagraphs,
    keyChanges: uniqueChanges.slice(0, 16)
  };
}

/**
 * Deep evidence-backed analyzer for Task Achievement (Task 1) / Task Response (Task 2).
 */
function buildTaskDeepAnalysis({
  taskType,
  effectiveSubType,
  task1Meta,
  prompt,
  paragraphs,
  allSentences,
  sentMetaMap,
  copyCheck,
  task1FactCheck,
  completeness,
  hasThesis,
  hedgingCount,
  absoluteClaims,
  effectiveWordCount,
  minWords,
  kwCoverage
}) {
  const items = [];
  const p0 = paragraphs[0];
  const introFirst = p0?.sentences?.[0];
  const introLast = p0?.sentences?.[p0.sentences.length - 1];

  if (taskType === 'task1') {
    // 1. Paraphrase & Introduction
    items.push({
      aspect: 'Paraphrase mở bài & Khung phạm vi dữ liệu',
      tone: copyCheck.copiedWordCount >= 8 ? 'danger' : introFirst ? 'success' : 'warning',
      status: copyCheck.copiedWordCount >= 8 ? 'Còn sao chép đề' : 'Đạt yêu cầu',
      evidence: introFirst
        ? [{ location: 'Đoạn 1 · Câu 1', quote: introFirst.text, highlight: copyCheck.copiedSpans[0] || '' }]
        : [],
      analysis: copyCheck.copiedWordCount >= 8
        ? `Câu mở bài sao chép nguyên văn ${copyCheck.copiedWordCount} từ từ đề bài. Giám khảo IELTS trừ thẳng các từ chép đề khỏi tổng số từ hợp lệ và đánh giá thấp khả năng paraphrase.`
        : 'Mở bài đã diễn đạt lại yêu cầu đề và giới thiệu rõ đối tượng, loại hình biểu đồ/quy trình và phạm vi thời gian mà không chép nguyên văn đề bài.',
      whyOrAction: copyCheck.copiedWordCount >= 8
        ? 'Xóa cụm "below shows", đổi động từ dẫn sang "illustrates / delineates" và danh từ hóa đối tượng dữ liệu.'
        : 'Theo phong cách PhD style, có thể dùng "delineates longitudinal shifts in..." để mở đầu cô đọng và học thuật hơn.'
    });

    // 2. Overview (including check for accidental raw-number clutter inside Overview)
    const overviewSent = allSentences.find((s) =>
      /\b(overall|in general|broadly speaking|it is clear that|notably,|as an overview|in summary)\b/i.test(s.text)
    );
    const ovMeta = overviewSent ? sentMetaMap.get(overviewSent.id) : null;
    const overviewNumbers = overviewSent ? (overviewSent.text.match(/\b\d+(?:\.\d+)?\s*%/g) || []).length : 0;
    items.push({
      aspect: 'Đoạn Tổng quan (Overview — Tiêu chí quyết định trần Band 5.0)',
      tone: !overviewSent ? 'danger' : overviewNumbers >= 2 ? 'warning' : 'success',
      status: !overviewSent
        ? 'Thiếu Overview (Trần TA <= 5.0)'
        : overviewNumbers >= 2
          ? 'Có Overview (nhưng chứa nhiều số chi tiết)'
          : 'Có Overview rõ ràng',
      evidence: overviewSent
        ? [{ location: ovMeta?.location || 'Tổng quan', quote: overviewSent.text, highlight: (overviewSent.text.match(/\b(Overall|In general|Broadly speaking|It is clear that|Notably|As an overview|In summary)\b/i) || [''])[0] }]
        : [],
      analysis: !overviewSent
        ? 'Không tìm thấy đoạn/câu Overview rõ ràng. Theo IELTS Public Band Descriptors, thiếu Overview là lỗi trọng yếu khống chế trần Task Achievement tối đa Band 5.0.'
        : overviewNumbers >= 2
          ? 'Bài có đoạn Overview nhưng đang đưa trực tiếp số liệu % chi tiết vào phần tổng quan; Overview chuẩn Band 8.0+ chỉ khái quát xu hướng lớn, thứ hạng dẫn đầu và điểm đảo chiều.'
          : 'Bài viết có đoạn tổng quan tách bạch, khái quát trúng bức tranh lớn (xu hướng chủ đạo / đối tượng dẫn đầu / cấu trúc chu trình) mà không sa đà vào chi tiết rời rạc.',
      whyOrAction: overviewSent
        ? 'Đảm bảo Overview tóm lược đủ 2 đặc điểm nổi bật nhất (xu hướng chính + sự thay đổi thứ hạng/bản chất giai đoạn) bằng ngôn ngữ khái quát.'
        : 'Bổ sung ngay 2 câu Overview ngay sau mở bài (bắt đầu bằng "Overall, ...") nêu xu hướng lớn nhất và sự thay đổi thứ hạng nổi bật.'
    });

    // 3. Fact-grounding, Numbers, Units & Key Entity Coverage
    const numSents = allSentences.filter((s) => /\b\d+(?:,\d{3})*(?:\.\d+)?\b/.test(s.text)).slice(0, 2);
    const factEv = [];
    if (task1FactCheck.mismatchedFigures.length > 0) {
      task1FactCheck.mismatchedFigures.slice(0, 2).forEach((m) => {
        const meta = sentMetaMap.get(m.sentence.id);
        factEv.push({ location: `${meta?.location || 'Số liệu'} (Sai lệch gốc)`, quote: m.sentence.text, highlight: m.spanText });
      });
    } else {
      numSents.forEach((s) => {
        const meta = sentMetaMap.get(s.id);
        factEv.push({ location: meta?.location || 'Số liệu', quote: s.text, highlight: (s.text.match(/\b\d+(?:,\d{3})*(?:\.\d+)?(?:\s*(?:percent|%|degrees|million|km|hours?))?/i) || [''])[0] });
      });
    }
    const keyEntities = task1Meta?.groundTruth?.keyEntities || [];
    const fullLowerT1 = allSentences.map((s) => s.text.toLowerCase()).join(' ');
    const missingEntities = keyEntities.filter((e) => !fullLowerT1.includes(e.toLowerCase()));
    items.push({
      aspect: 'Độ chính xác số liệu, Đơn vị & Độ phủ đối tượng (Fact-Grounding)',
      tone: task1FactCheck.mismatchedFigures.length > 0 ? 'danger' : (!task1FactCheck.hasUnit || missingEntities.length > 0) ? 'warning' : 'success',
      status: task1FactCheck.mismatchedFigures.length > 0
        ? `Sai ${task1FactCheck.mismatchedFigures.length} số liệu gốc`
        : missingEntities.length > 0
          ? `Thiếu ${missingEntities.length} hạng mục gốc`
          : 'Số liệu & đối tượng khớp chuẩn',
      evidence: factEv,
      analysis: task1FactCheck.mismatchedFigures.length > 0
        ? `Phát hiện ${task1FactCheck.mismatchedFigures.length} số liệu không khớp với dữ liệu chuẩn (${task1FactCheck.factsSummary}). Báo cáo sai dữ liệu chặn trần TA <= 5.5.`
        : `Các số liệu trích dẫn nhất quán với biểu đồ/bảng gốc và ${task1FactCheck.hasUnit ? 'ghi nhận rõ đơn vị đo' : 'cần bổ sung rõ đơn vị đo chuẩn'}.${missingEntities.length ? ` Hạng mục trong dữ liệu gốc chưa được nhắc rõ: ${missingEntities.join(', ')}.` : keyEntities.length ? ` Bao phủ đủ ${keyEntities.length}/${keyEntities.length} đối tượng chính.` : ''}`,
      whyOrAction: task1FactCheck.mismatchedFigures.length > 0
        ? 'Kiểm tra lại từng mốc số liệu trên trục tung/bảng gốc trước khi so sánh chênh lệch.'
        : 'Luôn gắn số liệu vào cấu trúc so sánh/tỷ trọng (ví dụ: "constituted 45%, marginally exceeding...") thay vì liệt kê đơn điệu.'
    });

    // 4. Comparison / Process Passive / Map Spatial + Objective register
    const compRegex = effectiveSubType === 'process'
      ? /\b(initial|first|next|then|once|subsequently|finally|culminating|sorted|crushed|heated|poured|collected|transported|refilled)\b/i
      : effectiveSubType === 'map'
        ? /\b(north|south|east|west|adjacent|central|replaced|supplanted|converted|demolished|constructed|erected|expanded|transformed)\b/i
        : /\b(whereas|while|by contrast|compared|higher|lower|ahead of|overtook|surpassed|dominated|dominant|leading|peak|peaked|declined|rose|climbed|outpaced)\b/i;
    const compSents = allSentences.filter((s) => compRegex.test(s.text)).slice(0, 2);
    const opinionSent = allSentences.find((s) => /\b(in my opinion|i think|i believe|personally)\b/i.test(s.text));
    const compEv = compSents.map((cs) => ({
      location: sentMetaMap.get(cs.id)?.location || 'Thân bài',
      quote: cs.text,
      highlight: (cs.text.match(compRegex) || [''])[0]
    }));
    if (opinionSent) {
      compEv.push({
        location: `${sentMetaMap.get(opinionSent.id)?.location || 'Lỗi văn phong'} (Ý kiến cá nhân)`,
        quote: opinionSent.text,
        highlight: (opinionSent.text.match(/\b(in my opinion|i think|i believe|personally)\b/i) || [''])[0]
      });
    }
    items.push({
      aspect: effectiveSubType === 'process'
        ? 'Trình tự giai đoạn, Thể bị động & Giọng văn kỹ thuật'
        : effectiveSubType === 'map'
          ? 'Ngôn ngữ không gian, Biến đổi quy hoạch & Tính khách quan'
          : 'Chiến lược nhóm dữ liệu, So sánh định lượng & Tính khách quan',
      tone: opinionSent ? 'danger' : compSents.length >= 2 ? 'success' : 'warning',
      status: opinionSent
        ? 'Có ý kiến cá nhân (lỗi Task 1)'
        : compSents.length >= 2
          ? 'Đối chiếu & nhóm dữ liệu tốt'
          : 'Cần tăng so sánh trực tiếp',
      evidence: compEv,
      analysis: opinionSent
        ? 'Bài chêm quan điểm cá nhân vào Task 1 — vi phạm yêu cầu báo cáo số liệu khách quan của IELTS Academic Task 1.'
        : compSents.length >= 2
          ? effectiveSubType === 'process'
            ? 'Bài mô tả đầy đủ mạch tuần tự các công đoạn và kết hợp tốt thể bị động kỹ thuật, giúp người đọc hình dung rõ quy trình khép kín.'
            : effectiveSubType === 'map'
              ? 'Bài vận dụng tốt ngôn ngữ định vị không gian và động từ biến đổi quy hoạch để đối chiếu trước – sau.'
              : 'Bài viết áp dụng hiệu quả chiến lược nhóm dữ liệu và so sánh trực tiếp (chênh lệch, điểm giao cắt, đỉnh/đáy) thay vì liệt kê cơ học từng năm.'
          : 'Bài mới mô tả rời rạc từng mốc dữ liệu mà chưa tạo các phép so sánh/đối chiếu trực diện giữa các nhóm số liệu.',
      whyOrAction: effectiveSubType === 'process'
        ? 'Kết hợp đa dạng động từ bị động chuyên ngành ("recovered", "segregated", "pulverized", "cast") và mệnh đề rút gọn ("Once cleaned, ...") để đạt chuẩn PhD style.'
        : effectiveSubType === 'map'
          ? 'Nhóm các biến đổi theo trục không gian (Bắc–Nam hoặc Trung tâm–Ngoại vi) và dùng động từ quy hoạch học thuật ("supplanted by", "reconfigured into", "remained structurally intact").'
          : 'Ưu tiên nhóm các đối tượng có chung xu hướng vào cùng đoạn thân bài và chỉ rõ biên độ chênh lệch/điểm giao cắt bằng cấu trúc phân từ.'
    });

    return items;
  }

  // --- TASK 2 DEEP ANALYSIS ---
  // 1. Paraphrase & Thesis Statement
  const introEv = [];
  if (introFirst) {
    introEv.push({ location: 'Đoạn 1 · Câu 1 (Dẫn đề)', quote: introFirst.text, highlight: copyCheck.copiedSpans[0] || '' });
  }
  if (introLast && introLast.id !== introFirst?.id) {
    const thesisHit = (introLast.text.match(/\b(outweigh|serious drawbacks|coordinated action|agree|disagree|appear to|clearly|not avoiding|primary advantage|effective solutions|practical measures|both views|benefits and drawbacks|requires? action)\b/i) || [''])[0];
    introEv.push({ location: `Đoạn 1 · Câu ${p0.sentences.length} (Luận điểm)`, quote: introLast.text, highlight: thesisHit });
  }
  items.push({
    aspect: 'Paraphrase mở bài & Luận điểm trung tâm (Thesis Statement)',
    tone: copyCheck.copiedWordCount >= 8 ? 'danger' : hasThesis ? 'success' : 'warning',
    status: copyCheck.copiedWordCount >= 8 ? 'Còn sao chép đề' : hasThesis ? 'Lập trường rõ ràng' : 'Thesis chưa thật trực diện',
    evidence: introEv,
    analysis: copyCheck.copiedWordCount >= 8
      ? `Mở bài chép nguyên văn ${copyCheck.copiedWordCount} từ đề bài, làm giảm số từ hợp lệ và ảnh hưởng điểm Paraphrase.`
      : hasThesis
        ? 'Mở bài đã paraphrase bối cảnh đề bài và định vị rõ hướng lập luận/lập trường ngay trong câu luận điểm, giúp giám khảo nắm ngay khung tư duy toàn bài.'
        : 'Mở bài đã giới thiệu chủ đề nhưng câu luận điểm (thesis statement) chưa nêu thật trực diện lập trường hoặc định hướng cụ thể các luận điểm chính sẽ triển khai.',
    whyOrAction: hasThesis
      ? 'Để chạm Band 8.0+, câu thesis có thể gợi mở ngắn gọn trục nguyên nhân/giải pháp chính thay vì chỉ nêu khái quát ("coordinated action").'
      : 'Thêm 1 câu thesis cuối đoạn 1 nêu thẳng lập trường và định hướng 2 trục ý chính của thân bài.'
  });

  // 2. Prompt Coverage (All parts of question)
  const pLower = String(prompt || '').toLowerCase();
  const bodyAll = paragraphs.length >= 3 ? paragraphs.slice(1, -1) : paragraphs.slice(1);
  const covEv = [];
  if (/problems?.*solv|problems?.*measures?|challenges?.*address/.test(pLower)) {
    const probSent = bodyAll.flatMap((p) => p.sentences).find((s) => /\b(problems?|drawbacks?|strain|anxiety|erodes?|disrupts?|tired|lazy|issues?|risks?)\b/i.test(s.text));
    const solRegex = /\b(self-regulation|structural support|solutions?|measures?|timers|policymakers|should|mitigat|address(?:ing)? this|control screen|promote|reinforce)\b/i;
    const laterBodies = probSent ? bodyAll.filter((p) => p.index > probSent.paragraphIndex) : bodyAll;
    const solSent =
      laterBodies.flatMap((p) => p.sentences).find((s) => solRegex.test(s.text)) ||
      bodyAll.flatMap((p) => p.sentences).find((s) => s.id !== probSent?.id && solRegex.test(s.text));
    if (probSent) covEv.push({ location: `${sentMetaMap.get(probSent.id)?.location || 'Thân bài'} (Vế Vấn đề)`, quote: probSent.text, highlight: (probSent.text.match(/\b(problems?|drawbacks?|strain|anxiety|erodes?|disrupts?|risks?)\b/i) || [''])[0] });
    if (solSent) covEv.push({ location: `${sentMetaMap.get(solSent.id)?.location || 'Thân bài'} (Vế Giải pháp)`, quote: solSent.text, highlight: (solSent.text.match(solRegex) || [''])[0] });
  } else {
    bodyAll.slice(0, 2).forEach((bp, i) => {
      if (bp.sentences[0]) {
        covEv.push({ location: `Đoạn ${bp.index + 1} · Câu 1 (Trục ý ${i + 1})`, quote: bp.sentences[0].text, highlight: '' });
      }
    });
  }
  items.push({
    aspect: 'Bao phủ đầy đủ các vế yêu cầu đề bài & Độ dài hợp lệ',
    tone: !completeness.complete || effectiveWordCount < minWords ? 'danger' : kwCoverage >= 0.45 ? 'success' : 'warning',
    status: !completeness.complete
      ? 'Thiếu vế đề bài (Trần TR <= 5.5)'
      : effectiveWordCount < minWords
        ? `Thiếu từ (${effectiveWordCount}/${minWords})`
        : 'Bao phủ trọn vẹn yêu cầu',
    evidence: covEv,
    analysis: !completeness.complete
      ? `Bài viết chưa trả lời đầy đủ yêu cầu câu hỏi: ${completeness.missingParts.join('; ')}. Theo chuẩn IELTS, bỏ sót một vế của đề hai vế chặn trần Task Response <= 5.5.`
      : effectiveWordCount < minWords
        ? `Bài có xử lý đúng hướng đề bài nhưng mới đạt ${effectiveWordCount}/${minWords} từ hợp lệ (thiếu ${minWords - effectiveWordCount} từ), trực tiếp bị trừ điểm Task Response.`
        : `Bài viết đạt ${effectiveWordCount} từ hợp lệ (vượt chuẩn ${minWords} từ) và phân bổ cân đối cho các vế câu hỏi, bám sát chủ đề đề bài.`,
    whyOrAction: effectiveWordCount < minWords
      ? `Mở rộng thêm ít nhất ${minWords - effectiveWordCount + 15} từ bằng cách giải thích sâu cơ chế nhân–quả và bổ sung ví dụ thực tiễn cụ thể.`
      : 'Duy trì tỷ trọng cân bằng giữa hai vế lập luận và kết nối chặt giải pháp với đúng nguyên nhân đã phân tích ở đoạn trước.'
  });

  // 3. Idea Development & Depth per Body Paragraph
  const devEv = [];
  const thinBodies = [];
  bodyAll.forEach((bp, idx) => {
    const wc = countWords(bp.text);
    const hasSupport = /\b(for example|for instance|such as|especially when|when|because|making|so that|which over time|therefore|consequently)\b/i.test(bp.text);
    const supportSent =
      bp.sentences.find((s, i) => i > 0 && /\b(for example|for instance|such as|especially when|so that|because|making|which|when)\b/i.test(s.text)) ||
      bp.sentences[1] ||
      bp.sentences[0];
    if (supportSent) {
      devEv.push({
        location: `Thân bài ${idx + 1} (${wc} từ) · ${sentMetaMap.get(supportSent.id)?.location || ''}`,
        quote: supportSent.text,
        highlight: (supportSent.text.match(/\b(for example|for instance|such as|especially when|so that|because|making|which over time)\b/i) || [''])[0]
      });
    }
    if (wc < 65 || !hasSupport) thinBodies.push(`Thân bài ${idx + 1} (${wc} từ)`);
  });
  items.push({
    aspect: 'Chiều sâu lập luận, Cơ chế giải thích & Ví dụ hỗ trợ',
    tone: bodyAll.length === 0 ? 'danger' : thinBodies.length === 0 ? 'success' : 'warning',
    status: bodyAll.length === 0 ? 'Chưa tách thân bài' : thinBodies.length === 0 ? 'Phát triển có chiều sâu' : `Cần đào sâu thêm (${thinBodies.join(', ')})`,
    evidence: devEv,
    analysis: bodyAll.length === 0
      ? 'Toàn bộ ý tưởng đang gộp trong một đoạn duy nhất, chưa có không gian phát triển luận điểm – giải thích – dẫn chứng tách bạch.'
      : thinBodies.length === 0
        ? 'Các đoạn thân bài đều triển khai theo cấu trúc 3 tầng rõ rệt (Luận điểm chính → Cơ chế tác động cụ thể → Hệ quả / Ví dụ minh họa), tránh lỗi liệt kê ý bề mặt.'
        : `${thinBodies.join(', ')} còn tương đối mỏng hoặc mới dừng ở khẳng định khái quát, thiếu cơ chế giải thích sâu (tại sao/như thế nào) hoặc ví dụ cụ thể có sức thuyết phục.`,
    whyOrAction: thinBodies.length === 0
      ? 'Để nâng từ Band 7.5 lên 8.5, có thể cụ thể hóa một dẫn chứng thực tế hoặc cơ chế phản biện ngắn (counter-argument / limitation) thay vì liệt kê 3 ý nhỏ dàn trải trong một đoạn.'
      : 'Áp dụng công thức PEEL (Point → Explain mechanism → Evidence/Example → Link) với độ dài mục tiêu 85–110 từ mỗi đoạn thân bài.'
  });

  // 4. Academic Hedging vs Absolute Claims
  const hedgeEv = [];
  if (absoluteClaims.length > 0) {
    absoluteClaims.slice(0, 2).forEach((a) => {
      hedgeEv.push({
        location: `${sentMetaMap.get(a.sentenceId)?.location || 'Khẳng định tuyệt đối'} (Tuyệt đối hóa)`,
        quote: a.sentenceText,
        highlight: a.spanText
      });
    });
  }
  const hedgeSents = allSentences.filter((s) => {
    HEDGING_REGEX.lastIndex = 0;
    return HEDGING_REGEX.test(s.text);
  });
  hedgeSents.slice(0, 2).forEach((s) => {
    HEDGING_REGEX.lastIndex = 0;
    const m = HEDGING_REGEX.exec(s.text);
    hedgeEv.push({
      location: `${sentMetaMap.get(s.id)?.location || 'Hedging'} (Tiết chế tốt)`,
      quote: s.text,
      highlight: m ? m[0] : ''
    });
  });
  items.push({
    aspect: 'Sắc thái lập luận & Ngôn ngữ tiết chế (Academic Hedging)',
    tone: absoluteClaims.length > 0 ? 'warning' : hedgingCount >= 2 ? 'success' : 'warning',
    status: absoluteClaims.length > 0
      ? `Có ${absoluteClaims.length} khẳng định tuyệt đối`
      : hedgingCount >= 2
        ? `Tiết chế tốt (${hedgingCount} lượt hedging)`
        : 'Cần thêm hedging học thuật',
    evidence: hedgeEv,
    analysis: absoluteClaims.length > 0
      ? `Bài dùng ${absoluteClaims.length} từ tuyệt đối hóa ("always / everyone / all people..."), khiến lập luận dễ bị phản bác vì quá cực đoan trong văn phong học thuật.`
      : hedgingCount >= 2
        ? `Người viết kiểm soát tốt độ chừng mực học thuật (${hedgingCount} lượt hedging như "can fuel / tend to / is likely to / can mitigate"), giúp lập luận khách quan và đáng tin cậy chuẩn Band 7.5–8.5.`
        : 'Bài ít dùng ngôn ngữ tiết chế (tend to, is likely to, may, arguably), làm lập luận có xu hướng khẳng định cứng.',
    whyOrAction: absoluteClaims.length > 0
      ? 'Thay "always / everyone / completely" bằng "frequently / many individuals / tend to / is likely to" để giữ lập luận chặt chẽ.'
      : 'Kết hợp đa dạng động từ/trạng từ hedging ("tend to", "arguably", "are likely to", "to some extent") thay vì chỉ dùng lặp "can".'
  });

  return items;
}

/**
 * Deep evidence-backed analyzer for Coherence & Cohesion (CC).
 */
function buildCohesionDeepAnalysis({
  paragraphs,
  allSentences,
  sentMetaMap,
  referencingCount,
  mechanicalStarterCount,
  mechanicalRatio,
  annotations,
  fragmentCount
}) {
  const items = [];
  const bodyParas = paragraphs.length >= 3 ? paragraphs.slice(1, -1) : paragraphs.slice(1);

  // 1. Topic Sentences & Paragraphing
  const topicEv = [];
  const weakTopics = [];
  bodyParas.forEach((bp, idx) => {
    const first = bp.sentences[0];
    if (!first) return;
    const isWeak = /^(For example|For instance|Such as|In 20\d\d,|Also,|And |But )/i.test(first.text);
    if (isWeak) weakTopics.push(`Thân bài ${idx + 1}`);
    topicEv.push({
      location: `Đoạn ${bp.index + 1} · Câu chủ đề`,
      quote: first.text,
      highlight: ''
    });
  });
  items.push({
    aspect: 'Tổ chức đoạn văn & Câu chủ đề (Paragraphing & Topic Sentences)',
    tone: paragraphs.length < 3 ? 'danger' : weakTopics.length > 0 ? 'warning' : 'success',
    status: paragraphs.length < 3 ? `Chỉ có ${paragraphs.length} đoạn` : weakTopics.length > 0 ? 'Câu chủ đề chưa rõ trục ý' : `Rõ ràng (${paragraphs.length} đoạn)`,
    evidence: topicEv,
    analysis: paragraphs.length < 3
      ? `Bài mới có ${paragraphs.length} đoạn văn, thiếu cấu trúc 4 đoạn chuẩn (Mở – Thân 1 – Thân 2 – Kết), khiến luồng thông tin khó theo dõi.`
      : weakTopics.length > 0
        ? `${weakTopics.join(', ')} mở đầu trực tiếp bằng ví dụ/chi tiết hoặc từ nối văn nói thay vì câu chủ đề bao quát ý trung tâm của đoạn.`
        : 'Mỗi đoạn thân bài đều có câu chủ đề (topic sentence) nêu rõ ý trục ngay câu đầu tiên, sau đó triển khai nhất quán theo một chủ điểm duy nhất (chuẩn CC Band 7.5–8.5).',
    whyOrAction: weakTopics.length > 0
      ? 'Viết lại câu đầu mỗi đoạn thân bài theo dạng khái quát (umbrella statement) báo trước phạm vi lập luận của cả đoạn.'
      : 'Giữ mỗi đoạn thân bài xoay quanh 1 trục ý rõ ràng; đảm bảo câu cuối đoạn kết nối mượt sang đoạn tiếp theo.'
  });

  // 2. Referencing & Substitution chains
  const refEv = [];
  for (const para of paragraphs) {
    for (let sIdx = 0; sIdx < para.sentences.length; sIdx++) {
      const sent = para.sentences[sIdx];
      REFERENCING_REGEX.lastIndex = 0;
      const m = REFERENCING_REGEX.exec(sent.text);
      if (m && refEv.length < 3) {
        refEv.push({
          location: formatLocation(para.index, sIdx),
          quote: sent.text,
          highlight: m[0]
        });
      }
    }
  }
  items.push({
    aspect: 'Chuỗi quy chiếu & Liên kết ngầm (Referencing & Substitution)',
    tone: referencingCount >= 3 ? 'success' : referencingCount >= 1 ? 'warning' : 'danger',
    status: referencingCount >= 3 ? `Tốt (${referencingCount} lượt quy chiếu)` : referencingCount >= 1 ? `Mức cơ bản (${referencingCount} lượt)` : 'Thiếu phép quy chiếu',
    evidence: refEv,
    analysis: referencingCount >= 3
      ? `Bài viết vận dụng hiệu quả ${referencingCount} lượt quy chiếu ("this/these + danh từ", đại từ sở hữu) để móc nối trực tiếp khái niệm từ câu trước sang câu sau — đây là dấu hiệu cốt lõi giúp phân biệt CC Band 7.5–8.5 với Band 6.0.`
      : 'Bài còn ít phép quy chiếu danh từ ("this trend", "these measures", "such policies", "the former"), khiến các câu có nguy cơ đứng rời rạc hoặc phụ thuộc quá nhiều vào từ nối đầu câu.',
    whyOrAction: 'Dùng cấu trúc "this / these + danh từ tóm lược" (ví dụ: "this cognitive strain", "these structural measures") ở đầu câu tiếp theo để tạo mạch nối vô hình chuẩn Band 8.0+.'
  });

  // 3. Cohesive Devices & Mechanical Linker Audit
  const starterEv = [];
  const allStarters = [];
  const broaderLinkerRegex = /^(Firstly|Secondly|Thirdly|First of all|Second of all|First,|Second,|Finally,|Besides that|Moreover|Furthermore|In addition|At the same time|On a personal level|Physically,|In conclusion|To conclude|To sum up|Overall,|However,|Nevertheless,|By contrast,|On the one hand|On the other hand)/i;
  for (const para of paragraphs) {
    for (let sIdx = 0; sIdx < para.sentences.length; sIdx++) {
      const sent = para.sentences[sIdx];
      const m = sent.text.match(broaderLinkerRegex);
      if (m) {
        allStarters.push(m[0].replace(/,$/, ''));
        if (starterEv.length < 3) {
          starterEv.push({
            location: formatLocation(para.index, sIdx),
            quote: sent.text,
            highlight: m[0]
          });
        }
      }
    }
  }
  const isOverMechanical = mechanicalStarterCount >= 3 && (mechanicalRatio >= 0.3 || mechanicalStarterCount >= 4);
  items.push({
    aspect: 'Từ nối & Kiểm soát liên kết máy móc (Cohesive Devices)',
    tone: isOverMechanical ? 'danger' : allStarters.length >= 4 ? 'warning' : 'success',
    status: isOverMechanical
      ? `Lạm dụng máy móc (${mechanicalStarterCount}/${allSentences.length} câu)`
      : allStarters.length >= 4
        ? 'Hợp lý nhưng có thể tự nhiên hơn'
        : 'Liên kết tự nhiên, không máy móc',
    evidence: starterEv,
    analysis: isOverMechanical
      ? `Có ${mechanicalStarterCount}/${allSentences.length} câu (${Math.round(mechanicalRatio * 100)}%) mở đầu bằng từ nối công thức (${allStarters.slice(0, 5).join(', ')}). Việc dán nhãn đầu câu liên tục làm liên kết mang tính cơ học và chặn trần CC <= 5.5.`
      : allStarters.length > 0
        ? `Các tín hiệu nối câu được ghi nhận trong bài gồm: ${allStarters.join(', ')}. ${mechanicalStarterCount <= 1 ? 'Không có tình trạng lạm dụng từ nối máy móc, tuy nhiên các từ đếm thứ tự như "First / Finally / In conclusion" vẫn có thể nâng cấp thành cụm chuyển ý theo nội dung.' : 'Tỷ lệ từ nối đầu câu ở mức chấp nhận được nhưng cần đa dạng hóa vị trí đặt từ nối (giữa câu thay vì đầu câu).'}`
        : 'Bài nối ý chủ yếu bằng cấu trúc câu và ngữ nghĩa nội tại thay vì lạm dụng từ nối đầu câu.',
    whyOrAction: 'Hạn chế mở câu liên tiếp bằng "First, / Secondly, / Finally, / In conclusion,". Ưu tiên đặt từ nối giữa câu ("..., however, ...") hoặc dùng cụm nối ngữ nghĩa ("At a cognitive level,", "From a regulatory standpoint,").'
  });

  // 4. Sentence flow / boundary issues
  const cohErrors = annotations.filter((a) => a.criterion === 'cohesion' || a.categoryLabel.includes('Sentence fragment'));
  items.push({
    aspect: 'Ranh giới câu & Dòng chảy mạch văn (Sentence Boundaries)',
    tone: cohErrors.length > 0 ? 'danger' : 'success',
    status: cohErrors.length > 0 ? `Có ${cohErrors.length} điểm đứt mạch` : 'Mạch câu liền mạch, không lỗi',
    evidence: cohErrors.slice(0, 2).map((a) => ({
      location: sentMetaMap.get(a.sentenceId)?.location || 'Lỗi liên kết',
      quote: a.sentenceText,
      highlight: a.spanText
    })),
    analysis: cohErrors.length > 0
      ? `Phát hiện ${cohErrors.length} lỗi ranh giới/liên kết câu (${cohErrors.map((e) => e.categoryLabel).slice(0, 3).join('; ')}), khiến người đọc phải dừng lại xử lý lại mối quan hệ giữa các mệnh đề.`
      : `Không phát hiện lỗi đứt mạch câu (comma splice, sentence fragment, lặp cặp "because...so / although...but"). Luồng chuyển ý giữa các câu trong đoạn mượt mà và dễ theo dõi.`,
    whyOrAction: cohErrors.length > 0
      ? 'Sửa dứt điểm các câu bị tách mảnh (fragment) và lỗi dấu phẩy nối mệnh đề độc lập (comma splice) để mở khóa Band 7.0+ cho cả CC và GRA.'
      : 'Có thể tăng thêm các liên kết chuyển ý mang tính tương phản/nhượng bộ tinh tế giữa các câu để chạm mốc Band 8.5.'
  });

  return items;
}

/**
 * Deep evidence-backed analyzer for Lexical Resource (LR).
 */
function buildLexicalDeepAnalysis({
  paragraphs,
  sentMetaMap,
  strongLexis,
  uniqueRatio,
  academicCollocationHits,
  repeatedContent,
  annotations,
  clicheCount,
  forcedVocabCount,
  wordUpgrades
}) {
  const items = [];

  // 1. Positive strong lexical evidence
  items.push({
    aspect: 'Bằng chứng từ vựng học thuật & Collocation ĐÃ dùng tốt',
    tone: strongLexis.length >= 3 ? 'success' : strongLexis.length >= 1 ? 'warning' : 'danger',
    status: strongLexis.length >= 3 ? `Nổi bật (${strongLexis.length} cụm chất lượng)` : strongLexis.length >= 1 ? `Còn hạn chế (${strongLexis.length} cụm)` : 'Chủ yếu từ vựng cơ bản',
    evidence: strongLexis.slice(0, 4).map((h) => ({
      location: `${h.location} · ${h.label}`,
      quote: h.quote,
      highlight: h.highlight,
      note: h.whyGood
    })),
    analysis: strongLexis.length >= 3
      ? `Bài viết ghi điểm thực chất nhờ ${strongLexis.length} cụm collocation/từ ghép học thuật tự nhiên (như ${strongLexis.slice(0, 4).map((h) => `"${h.highlight}"`).join(', ')}). Đây là các kết hợp từ đúng sắc thái bản ngữ chứ không phải từ khó ghép gượng.`
      : strongLexis.length >= 1
        ? `Bài mới có ${strongLexis.length} cụm từ học thuật nổi bật (${strongLexis.map((h) => `"${h.highlight}"`).join(', ')}); phần lớn các câu còn lại vẫn dùng từ vựng phổ thông mức B1–B2.`
        : 'Bài viết chủ yếu dựa vào vốn từ thông dụng (A2–B1), chưa xuất hiện các collocation học thuật tự nhiên để mở khóa Lexical Resource Band 7.0+.',
    whyOrAction: 'Giữ vững phong cách chọn từ tự nhiên theo cụm (collocation) thay vì thay lẻ từng từ đơn bằng từ điển đồng nghĩa.'
  });

  // 2. Lexical diversity & repetition audit
  const repEv = [];
  for (const rep of repeatedContent.slice(0, 2)) {
    const matchingSents = paragraphs
      .flatMap((p) => p.sentences.map((s, idx) => ({ s, loc: formatLocation(p.index, idx) })))
      .filter(({ s }) => new RegExp(`\\b${rep.word}\\b`, 'i').test(s.text));
    if (matchingSents[0]) {
      repEv.push({
        location: `${matchingSents[0].loc} (Lặp "${rep.word}" ${rep.count} lần)`,
        quote: matchingSents[0].s.text,
        highlight: (matchingSents[0].s.text.match(new RegExp(`\\b${rep.word}\\b`, 'i')) || [''])[0]
      });
    }
  }
  items.push({
    aspect: 'Độ đa dạng từ vựng & Kiểm soát lặp từ (Lexical Variety)',
    tone: repeatedContent.some((r) => r.count >= 5) ? 'danger' : uniqueRatio >= 0.62 ? 'success' : 'warning',
    status: `Đa dạng ${Math.round(uniqueRatio * 100)}%${repeatedContent.length ? ` · ${repeatedContent.length} từ lặp >= 3x` : ''}`,
    evidence: repEv,
    analysis: repeatedContent.length > 0
      ? `Tỷ lệ từ không lặp đạt ${Math.round(uniqueRatio * 100)}%. Ghi nhận một số từ nội dung xuất hiện lặp lại nhiều lần: ${repeatedContent.map((r) => `"${r.word}" (${r.count}x)`).join(', ')}. Việc lặp lại từ khóa chủ đề ở mức dày làm giảm cảm giác linh hoạt từ vựng (flexibility) ở Band 7.5+.`
      : `Tỷ lệ từ không lặp đạt ${Math.round(uniqueRatio * 100)}% với ${academicCollocationHits} lượt từ học thuật; không có hiện tượng lặp từ nội dung nặng gây đơn điệu.`,
    whyOrAction: repeatedContent.length > 0
      ? 'Áp dụng chiến lược luân phiên từ đồng nghĩa theo ngữ cảnh (contextual synonymy) hoặc danh từ hóa ở các lần nhắc lại thứ 2–3 (xem chi tiết từng từ ở bảng gợi ý ngay bên dưới).'
      : 'Tiếp tục paraphrase linh hoạt các khái niệm trung tâm xuyên suốt mở bài, thân bài và kết bài.'
  });

  // 3. Register, Clichés, Forced Vocab & Word Accuracy
  const lexAnns = annotations.filter((a) => a.criterion === 'lexical');
  items.push({
    aspect: 'Văn phong học thuật (Register), Chống văn mẫu & Chính xác hình thái',
    tone: lexAnns.some((a) => a.severity === 'systemic') || clicheCount > 0 ? 'danger' : lexAnns.length > 0 ? 'warning' : 'success',
    status: lexAnns.length === 0 ? 'Văn phong trang trọng, sạch lỗi' : `Phát hiện ${lexAnns.length} điểm trừ LR`,
    evidence: lexAnns.slice(0, 3).map((a) => ({
      location: `${sentMetaMap.get(a.sentenceId)?.location || 'LR'} · ${a.categoryLabel}`,
      quote: a.sentenceText,
      highlight: a.spanText
    })),
    analysis: lexAnns.length > 0
      ? `Ghi nhận ${lexAnns.length} vấn đề ảnh hưởng trực tiếp điểm Lexical Resource (${clicheCount} cụm văn mẫu, ${forcedVocabCount} từ dùng ép sai ngữ cảnh, ${lexAnns.filter((a) => a.severity !== 'style').length} lỗi word form/collocation/chính tả). Các lỗi này khiến giám khảo đánh giá vốn từ thiếu kiểm soát tự nhiên.`
      : `Bài viết duy trì tốt văn phong học thuật trang trọng (không dùng từ viết tắt informal, không dính văn mẫu rập khuôn, không mắc lỗi chính tả hay word form cơ bản). ${wordUpgrades.length ? `Tuy nhiên vẫn còn ${wordUpgrades.length} cụm diễn đạt đang ở ngưỡng an toàn (Band 6.5–7.0) có thể nâng cấp sắc nét hơn ở bảng bên dưới.` : ''}`,
    whyOrAction: lexAnns.length > 0
      ? 'Ưu tiên thay thế các cụm văn mẫu/từ dùng ép bằng diễn đạt trực tiếp, tự nhiên trước khi cố gắng thêm từ hiếm.'
      : 'Tham khảo bảng "Gợi ý nâng cấp từ vựng & Lý do nên dùng từ này" ngay dưới đây để nâng độ chính xác sắc thái lên Band 8.0–8.5.'
  });

  return items;
}

/**
 * Deep evidence-backed analyzer for Grammatical Range & Accuracy (GRA).
 */
function buildGrammarDeepAnalysis({
  paragraphs,
  allSentences,
  sentMetaMap,
  complexCounts,
  distinctComplexTypes,
  avgSentLen,
  sentLenStd,
  gramSystemic,
  gramSlips
}) {
  const items = [];

  // 1. Concrete Evidence of Complex Structures Used
  const structCatalog = [
    { key: 'subordination', name: 'Mệnh đề phụ thuộc (Nhượng bộ / Nhân–quả / Thời gian)', regex: COMPLEX_PATTERNS.subordination },
    { key: 'relative', name: 'Mệnh đề quan hệ (which / who / whereby)', regex: COMPLEX_PATTERNS.relative },
    { key: 'participle', name: 'Cụm phân từ rút gọn (V-ing / V-ed clause)', regex: COMPLEX_PATTERNS.participle },
    { key: 'passive', name: 'Cấu trúc bị động học thuật', regex: COMPLEX_PATTERNS.passive },
    { key: 'conditional', name: 'Mệnh đề điều kiện (if / unless / provided)', regex: COMPLEX_PATTERNS.conditional }
  ];

  const usedStructs = [];
  const missingStructs = [];
  const structEv = [];

  for (const st of structCatalog) {
    if (complexCounts[st.key] > 0) {
      usedStructs.push(`${st.name.split(' (')[0]} (${complexCounts[st.key]}x)`);
      // Find a real sentence showcasing this structure
      for (const para of paragraphs) {
        let found = false;
        for (let sIdx = 0; sIdx < para.sentences.length; sIdx++) {
          const s = para.sentences[sIdx];
          st.regex.lastIndex = 0;
          const m = st.regex.exec(s.text);
          if (m && structEv.length < 4 && !structEv.some((e) => e.quote === s.text)) {
            structEv.push({
              location: `${formatLocation(para.index, sIdx)} · ${st.name.split(' (')[0]}`,
              quote: s.text,
              highlight: m[0].trim()
            });
            found = true;
            break;
          }
        }
        if (found) break;
      }
    } else {
      missingStructs.push(st.name);
    }
  }

  // Also check extra advanced constructions (so that, rather than, not only)
  const extraSent = allSentences.find((s) => /\b(so that|rather than|not only)\b/i.test(s.text));
  if (extraSent && structEv.length < 4 && !structEv.some((e) => e.quote === extraSent.text)) {
    const m = extraSent.text.match(/\b(so that|rather than|not only)\b/i);
    structEv.push({
      location: `${sentMetaMap.get(extraSent.id)?.location || 'Cấu trúc nâng cao'} · Cấu trúc mục đích / đối chiếu`,
      quote: extraSent.text,
      highlight: m ? m[0].trim() : ''
    });
  }

  items.push({
    aspect: 'Bằng chứng độ đa dạng cấu trúc câu phức (Syntactic Range)',
    tone: distinctComplexTypes >= 3 ? 'success' : distinctComplexTypes >= 2 ? 'warning' : 'danger',
    status: `${distinctComplexTypes}/5 nhóm cấu trúc chính`,
    evidence: structEv,
    analysis: usedStructs.length > 0
      ? `Bài viết đã vận dụng ${distinctComplexTypes}/5 nhóm cấu trúc phức gồm: ${usedStructs.join(', ')}. ${missingStructs.length ? `Các nhóm chưa xuất hiện: ${missingStructs.slice(0, 3).join('; ')}.` : 'Độ phủ đầy đủ cả 5 nhóm cấu trúc câu phức học thuật.'}`
      : 'Bài chủ yếu sử dụng câu đơn và câu ghép nối bằng "and / but / so", thiếu rõ rệt các cấu trúc mệnh đề phức cần thiết cho Band 6.5+ GRA.',
    whyOrAction: missingStructs.length > 0
      ? `Để bứt phá lên Band 8.0+ GRA, nên lồng ghép tự nhiên thêm 1–2 cấu trúc còn thiếu (như ${missingStructs[0]} hoặc đảo ngữ "Not only does... but it also...") vào đúng ý đã có thay vì lặp cùng một khuôn mẫu câu.`
      : 'Duy trì sự linh hoạt tự nhiên giữa câu phức dài và câu đơn khẳng định ngắn để tạo nhịp văn chắc tay.'
  });

  // 2. Sentence Length & Rhythm
  const sortedByLen = [...allSentences].sort((a, b) => countWords(a.text) - countWords(b.text));
  const shortest = sortedByLen[0];
  const longest = sortedByLen[sortedByLen.length - 1];
  const rhythmEv = [];
  if (shortest) {
    rhythmEv.push({
      location: `${sentMetaMap.get(shortest.id)?.location || ''} · Câu ngắn nhất (${countWords(shortest.text)} từ)`,
      quote: shortest.text,
      highlight: ''
    });
  }
  if (longest && longest.id !== shortest?.id) {
    rhythmEv.push({
      location: `${sentMetaMap.get(longest.id)?.location || ''} · Câu dài nhất (${countWords(longest.text)} từ)`,
      quote: longest.text,
      highlight: ''
    });
  }
  const goodRhythm = sentLenStd >= 4.0 && avgSentLen >= 14 && avgSentLen <= 28;
  items.push({
    aspect: 'Nhịp điệu & Biến thiên độ dài câu (Sentence Rhythm)',
    tone: goodRhythm ? 'success' : 'warning',
    status: `TB ${Math.round(avgSentLen)} từ/câu · Độ biến thiên ${sentLenStd.toFixed(1)}`,
    evidence: rhythmEv,
    analysis: goodRhythm
      ? `Độ dài câu trung bình đạt ${Math.round(avgSentLen)} từ với độ lệch chuẩn ${sentLenStd.toFixed(1)}, cho thấy sự đan xen nhịp nhàng giữa câu khẳng định ngắn gọn (${countWords(shortest?.text || '')} từ) và câu phức triển khai sâu (${countWords(longest?.text || '')} từ).`
      : avgSentLen < 13
        ? `Câu trung bình khá ngắn (${Math.round(avgSentLen)} từ), tạo nhịp đọc rời rạc kiểu liệt kê; cần gộp các ý liên quan bằng mệnh đề phụ thuộc hoặc cụm phân từ.`
        : `Độ dài câu tương đối đều hoặc hơi dài (TB ${Math.round(avgSentLen)} từ); cần xen kẽ câu chủ đề ngắn gọn (10–14 từ) với câu phân tích phức hợp (22–30 từ) để tăng độ mạch lạc.`,
    whyOrAction: 'Giám khảo Band 8+ đánh giá cao nhịp văn có chủ đích: mở đoạn bằng câu chủ đề sắc gọn rồi mở rộng bằng 1–2 câu phức đa tầng.'
  });

  // 3. Accuracy: Error-free sentence ratio + Systemic vs Slips
  const gramErrSentenceIds = new Set([...gramSystemic, ...gramSlips].map((a) => a.sentenceId));
  const errorFreeCount = Math.max(0, allSentences.length - gramErrSentenceIds.size);
  const errorFreePct = allSentences.length ? Math.round((errorFreeCount / allSentences.length) * 100) : 0;

  items.push({
    aspect: 'Độ chính xác ngữ pháp — Tỷ lệ câu sạch lỗi (Systemic vs Slips)',
    tone: gramSystemic.length >= 2 ? 'danger' : gramSystemic.length === 1 || gramSlips.length >= 2 ? 'warning' : 'success',
    status: `${errorFreeCount}/${allSentences.length} câu sạch lỗi (${errorFreePct}%)`,
    evidence: [...gramSystemic, ...gramSlips].slice(0, 3).map((a) => ({
      location: `${sentMetaMap.get(a.sentenceId)?.location || 'GRA'} · ${a.categoryLabel}`,
      quote: a.sentenceText,
      highlight: a.spanText
    })),
    analysis: gramSystemic.length > 0
      ? `Tỷ lệ câu sạch lỗi ngữ pháp đạt ${errorFreePct}% (${errorFreeCount}/${allSentences.length} câu). Tuy nhiên bài còn ${gramSystemic.length} lỗi hệ thống (systemic — như hòa hợp chủ–vị, fragment, cấu trúc động từ) và ${gramSlips.length} lỗi nhỏ (slips). Theo IELTS Band Descriptors, chỉ cần >= 2 lỗi hệ thống rõ rệt sẽ chặn trần GRA quanh Band 6.0.`
      : gramSlips.length > 0
        ? `Không có lỗi ngữ pháp hệ thống; ${errorFreePct}% câu hoàn toàn chính xác, chỉ còn ${gramSlips.length} lỗi nhỏ (slips — mạo từ/giới từ/chính tả) không cản trở việc hiểu nghĩa.`
        : `Đạt ${errorFreeCount}/${allSentences.length} câu sạch lỗi ngữ pháp cơ bản (${errorFreePct}%), kiểm soát chắc dấu câu và cấu trúc mệnh đề (đáp ứng điều kiện "majority of sentences are error-free" của Band 7.5–8.0+).`,
    whyOrAction: gramSystemic.length > 0
      ? 'Ưu tiên triệt tiêu 100% lỗi hệ thống (hòa hợp chủ–vị, ranh giới câu, động từ khuyết thiếu) trước khi thử các cấu trúc đảo ngữ phức tạp.'
      : 'Khi nền tảng chính xác đã vững, điểm khác biệt giữa Band 7.5 và 8.5–9.0 nằm ở khả năng sử dụng đa dạng cấu trúc khó (đảo ngữ, câu bị động tinh tế, mệnh đề phân từ, danh từ hóa) hoàn toàn tự nhiên.'
  });

  return items;
}

/**
 * Helper for Band 0.0 / 1.0 degenerate essays (empty, gibberish, pure non-English, < 15 words).
 */
function buildZeroOrMinimalEvaluation({ prompt, cleanEssay, taskType, minWords, wordCount, reason }) {
  const isZero = wordCount === 0 || wordCount < 5;
  const band = isZero ? 0.0 : 1.0;
  return {
    schemaVersion: 4,
    meta: {
      taskType,
      prompt: prompt.trim() || 'Chưa nhập đề bài',
      wordCount,
      effectiveWordCount: wordCount,
      minWords,
      copiedWordCount: 0,
      paragraphCount: cleanEssay ? 1 : 0,
      errPer100: 0,
      counts: { systemic: 0, slip: 0, style: 0, total: 0 },
      evaluatedAt: new Date().toISOString()
    },
    scores: {
      overall: band,
      taskAchievement: band,
      coherenceCohesion: band,
      lexicalResource: band,
      grammaticalRange: band,
      rawAverage: band,
      ceilingCapApplied: false,
      ceilingCapReason: ''
    },
    executiveSummary: {
      strengths: [],
      weaknesses: [reason],
      improvements: [
        {
          relatedTo: taskType === 'task1' ? 'Độ dài & Nội dung Task 1 (TA)' : 'Độ dài & Bố cục Task 2 (TR)',
          action:
            taskType === 'task1'
              ? `Viết tối thiểu ${minWords} từ tiếng Anh hoàn chỉnh gồm Mở bài paraphrase, đoạn Overview khái quát xu hướng chính và 2 đoạn thân bài so sánh số liệu.`
              : `Viết tối thiểu ${minWords} từ tiếng Anh hoàn chỉnh gồm Mở bài (nêu lập trường), 2 đoạn Thân bài giải thích kèm ví dụ cụ thể và Kết bài.`
        }
      ],
      hardPenalties: [`Bài viết chỉ có ${wordCount} từ (tối thiểu ${minWords} từ theo chuẩn IELTS).`]
    },
    paragraphs: splitParagraphsAndSentences(cleanEssay),
    annotations: [],
    criteria: {
      task: {
        score: band,
        label: taskType === 'task1' ? 'Task Achievement' : 'Task Response',
        descriptorBand: isZero ? 'Band 0 — Không có bài làm hợp lệ' : 'Band 1 — Không truyền đạt được nội dung',
        summary: reason,
        metrics: [{ label: 'Số từ hợp lệ', value: `${wordCount} / ${minWords}` }],
        outline: [],
        deepAnalysis: []
      },
      cohesion: {
        score: band,
        label: 'Coherence & Cohesion',
        descriptorBand: isZero ? 'Band 0' : 'Band 1 — Không có tổ chức thông tin',
        summary: 'Không đủ văn bản để đánh giá mạch lạc và liên kết đoạn văn.',
        metrics: [],
        deepAnalysis: []
      },
      lexical: {
        score: band,
        label: 'Lexical Resource',
        descriptorBand: isZero ? 'Band 0' : 'Band 1 — Chỉ có vài từ rời rạc',
        summary: 'Không đủ vốn từ tiếng Anh để đánh giá khả năng diễn đạt.',
        metrics: [],
        deepAnalysis: [],
        wordUpgrades: []
      },
      grammar: {
        score: band,
        label: 'Grammatical Range & Accuracy',
        descriptorBand: isZero ? 'Band 0' : 'Band 1 — Không có cấu trúc câu hợp lệ',
        summary: 'Chưa hình thành cấu trúc mệnh đề tiếng Anh hoàn chỉnh.',
        metrics: [],
        deepAnalysis: []
      }
    },
    refinedVersion: {
      paragraphs: [],
      keyChanges: []
    }
  };
}

function bandDescriptorLabel(band) {
  if (band >= 8.5) return `Band ${band.toFixed(1)} — Thành thạo xuất sắc, tự nhiên như người bản ngữ`;
  if (band >= 7.5) return `Band ${band.toFixed(1)} — Vận dụng linh hoạt, chính xác cao, rất ít sai sót`;
  if (band >= 6.5) return `Band ${band.toFixed(1)} — Xử lý tốt yêu cầu, còn một số lỗi hoặc điểm thiếu tự nhiên`;
  if (band >= 5.5) return `Band ${band.toFixed(1)} — Đáp ứng cơ bản nhưng còn hạn chế rõ rệt về độ sâu/chính xác`;
  if (band >= 4.5) return `Band ${band.toFixed(1)} — Đáp ứng một phần, nhiều lỗi lặp lại ảnh hưởng độ rõ`;
  if (band >= 3.5) return `Band ${band.toFixed(1)} — Hạn chế nghiêm trọng về độ dài, diễn đạt và ngữ pháp`;
  return `Band ${band.toFixed(1)} — Dưới chuẩn cơ bản, không truyền đạt được trọn vẹn yêu cầu`;
}

/**
 * Objective, strict, anti-inflation IELTS Writing Evaluation Engine (Band 0.0 – 9.0).
 */
function evaluateEssay({ prompt = '', essayText = '', taskType = 'task2', task1PromptId = '', task1SubType = '' }) {
  const cleanEssay = String(essayText || '').trim();
  const minWords = taskType === 'task1' ? 150 : 250;
  const wordCount = countWords(cleanEssay);

  // Detect Band 0.0 / 1.0 degenerate inputs (empty, gibberish, mostly non-English, < 15 words)
  const latinWords = cleanEssay.match(/\b[A-Za-z]{2,}\b/g) || [];
  const englishStopHits = (cleanEssay.toLowerCase().match(/\b(the|is|are|was|were|to|of|in|and|for|that|with|on|at|by|from|as|be|this|it|they|have|has|not|but|or|can|will)\b/g) || []).length;
  if (wordCount === 0 || latinWords.length < 5) {
    return buildZeroOrMinimalEvaluation({
      prompt,
      cleanEssay,
      taskType,
      minWords,
      wordCount,
      reason: 'Không có nội dung tiếng Anh hợp lệ để chấm bài (Band 0.0).'
    });
  }
  if (wordCount < 15 || (latinWords.length >= 15 && englishStopHits === 0)) {
    return buildZeroOrMinimalEvaluation({
      prompt,
      cleanEssay,
      taskType,
      minWords,
      wordCount,
      reason: 'Văn bản quá ngắn hoặc không phải bài viết tiếng Anh có nghĩa (Band 1.0).'
    });
  }

  const paragraphs = splitParagraphsAndSentences(cleanEssay);
  const allSentences = paragraphs.flatMap((p) => p.sentences);
  const fullLower = cleanEssay.toLowerCase();

  // Prompt copying & effective word count
  const copyCheck = detectPromptCopying(prompt, cleanEssay);
  const effectiveWordCount = Math.max(0, wordCount - copyCheck.copiedWordCount);

  if (effectiveWordCount < 12 && copyCheck.copiedWordCount >= 10) {
    return buildZeroOrMinimalEvaluation({
      prompt,
      cleanEssay,
      taskType,
      minWords,
      wordCount,
      reason: 'Bài viết chủ yếu sao chép nguyên văn đề bài, gần như không có nội dung tự viết (Band 1.0).'
    });
  }

  // Task 1 ground-truth lookup & factual verification
  const task1Meta = taskType === 'task1' ? findTask1PromptByIdOrText(task1PromptId, prompt) : null;
  const effectiveSubType = task1SubType || task1Meta?.subType || '';
  const task1FactCheck = taskType === 'task1' ? verifyTask1Facts(allSentences, task1Meta) : { checked: false, mismatchedFigures: [], hasUnit: true, entityCoverageRatio: 1, factsSummary: '' };

  // Detect all inline annotations
  const { annotations, mechanicalStarterCount, mechanicalRatio } = detectAllAnnotations({
    paragraphs,
    prompt,
    taskType,
    task1FactCheck,
    copyCheck
  });

  // Categorize annotations
  const systemicAnns = annotations.filter((a) => a.severity === 'systemic');
  const slipAnns = annotations.filter((a) => a.severity === 'slip');
  const styleAnns = annotations.filter((a) => a.severity === 'style');

  const gramSystemic = annotations.filter((a) => a.criterion === 'grammar' && a.severity === 'systemic');
  const gramSlips = annotations.filter((a) => a.criterion === 'grammar' && a.severity === 'slip');
  const lexSystemic = annotations.filter((a) => a.criterion === 'lexical' && a.severity === 'systemic');
  const lexSlips = annotations.filter((a) => a.criterion === 'lexical' && a.severity === 'slip');
  const lexStyle = annotations.filter((a) => a.criterion === 'lexical' && a.severity === 'style');
  const clicheCount = annotations.filter((a) => a.isCliche).length;
  const forcedVocabCount = annotations.filter((a) => a.isForcedVocab).length;
  const cohSystemic = annotations.filter((a) => a.criterion === 'cohesion' && a.severity === 'systemic');
  const taskSystemic = annotations.filter((a) => a.criterion === 'task' && a.severity === 'systemic');
  const absoluteClaims = annotations.filter((a) => a.criterion === 'task' && a.categoryLabel.includes('hedging'));

  // Quantitative linguistic analysis
  const words = fullLower.match(/[a-z']+/g) || [];
  const uniqueRatio = words.length ? new Set(words).size / words.length : 0;
  const academicCollocationHits = words.filter((w) => ACADEMIC_COLLOCATIONS.has(w)).length;
  const longWordHits = words.filter((w) => w.length >= 8).length;
  const overRepeated = findOverRepeatedWords(prompt, words);

  const hedgingCount = (cleanEssay.match(HEDGING_REGEX) || []).length;
  const referencingCount = (cleanEssay.match(REFERENCING_REGEX) || []).length;

  const complexCounts = {
    relative: (cleanEssay.match(COMPLEX_PATTERNS.relative) || []).length,
    subordination: (cleanEssay.match(COMPLEX_PATTERNS.subordination) || []).length,
    participle: (cleanEssay.match(COMPLEX_PATTERNS.participle) || []).length,
    passive: (cleanEssay.match(COMPLEX_PATTERNS.passive) || []).length,
    conditional: (cleanEssay.match(COMPLEX_PATTERNS.conditional) || []).length
  };
  const distinctComplexTypes = Object.values(complexCounts).filter((c) => c > 0).length;
  const totalComplexHits = Object.values(complexCounts).reduce((a, b) => a + b, 0);

  const sentLengths = allSentences.map((s) => countWords(s.text));
  const avgSentLen = sentLengths.length ? sentLengths.reduce((a, b) => a + b, 0) / sentLengths.length : 0;
  const sentLenStd = sentLengths.length > 1
    ? Math.sqrt(sentLengths.reduce((acc, l) => acc + (l - avgSentLen) ** 2, 0) / sentLengths.length)
    : 0;

  const totalErrorsForDensity = gramSystemic.length + gramSlips.length + lexSystemic.length + lexSlips.length + cohSystemic.length;
  const errPer100 = wordCount ? round2((totalErrorsForDensity / wordCount) * 100) : 0;

  // Topic coverage against prompt keywords
  const stopKw = new Set([
    'some', 'people', 'believe', 'that', 'today', 'than', 'what', 'extent', 'your', 'with', 'from',
    'this', 'these', 'those', 'below', 'shows', 'between', 'about', 'there', 'which', 'would', 'should',
    'could', 'many', 'more', 'most', 'main', 'make', 'where', 'relevant', 'information', 'selecting', 'reporting', 'comparisons', 'summarize'
  ]);
  const promptKw = [...new Set(
    String(prompt || '')
      .toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stopKw.has(w))
  )];
  const matchedKw = promptKw.filter((kw) => fullLower.includes(kw));
  const kwCoverage = promptKw.length ? matchedKw.length / promptKw.length : 1;

  // =========================================================================
  // 1. TASK ACHIEVEMENT (Task 1) / TASK RESPONSE (Task 2)
  // =========================================================================
  const hardPenalties = [];
  const taskIssues = [];
  const taskOutline = [];
  let taScore = 7.0;
  let task2Completeness = { complete: true, missingParts: [] };
  let task2HasThesis = false;

  if (taskType === 'task1') {
    const hasIntro = paragraphs.length >= 1 && /\b(illustrate|show|compare|give|present|depict|demonstrate|outline|chart|graph|table|diagram|map)\b/i.test(paragraphs[0].text);
    const hasOverview = /\b(overall|in general|broadly speaking|it is clear that|notably,|as an overview|in summary)\b/i.test(cleanEssay);
    const hasComparison =
      effectiveSubType === 'process'
        ? /\b(initial|first|next|then|once|subsequently|finally|stage|step|phase|culminating|completing)\b/i.test(cleanEssay) && complexCounts.passive >= 2
        : effectiveSubType === 'map'
          ? /\b(north|south|east|west|replaced|converted|demolished|constructed|built|expanded|remained|transformed)\b/i.test(cleanEssay)
          : /\b(whereas|while|by contrast|compared|higher|lower|ahead of|overtook|dominated|dominant|leading|respectively|peak|peaked|declined|rose|climbed)\b/i.test(cleanEssay);

    taskOutline.push({
      section: 'Mở bài (Paraphrase đề)',
      status: hasIntro && copyCheck.copiedWordCount < 8 ? 'Đạt' : 'Cần cải thiện',
      tone: hasIntro && copyCheck.copiedWordCount < 8 ? 'success' : 'warning',
      detail: copyCheck.copiedWordCount >= 8
        ? 'Mở bài còn sao chép nguyên cụm từ đề bài, cần paraphrase tốt hơn.'
        : hasIntro
          ? 'Giới thiệu đúng đối tượng, phạm vi và loại hình dữ liệu.'
          : 'Cần mở đầu rõ ràng giới thiệu đối tượng và khoảng thời gian/phạm vi của biểu đồ.'
    });

    taskOutline.push({
      section: 'Tổng quan (Overview)',
      status: hasOverview ? 'Có tổng quan rõ' : 'Thiếu Overview',
      tone: hasOverview ? 'success' : 'danger',
      detail: hasOverview
        ? 'Đã tóm lược được xu hướng/đặc điểm nổi bật nhất của dữ liệu.'
        : 'Thiếu đoạn Overview (theo IELTS Public Band Descriptors, không có Overview bị chặn trần TA <= 5.0).'
    });

    taskOutline.push({
      section: effectiveSubType === 'process' ? 'Trình tự & Câu bị động' : effectiveSubType === 'map' ? 'Mô tả biến đổi & Không gian' : 'So sánh & Nhóm số liệu',
      status: hasComparison && task1FactCheck.mismatchedFigures.length === 0 ? 'Chính xác' : 'Còn thiếu sót',
      tone: hasComparison && task1FactCheck.mismatchedFigures.length === 0 ? 'success' : 'warning',
      detail: task1FactCheck.mismatchedFigures.length > 0
        ? `Phát hiện ${task1FactCheck.mismatchedFigures.length} số liệu sai lệch so với dữ liệu gốc.`
        : hasComparison
          ? 'Có đối chiếu, nhóm đặc điểm hợp lý và nêu dữ liệu hỗ trợ.'
          : 'Bài mới liệt kê rời rạc, thiếu ngôn ngữ so sánh/nhóm dữ liệu hoặc trình tự nhân–quả.'
    });

    if (!hasComparison) {
      taskIssues.push('Thiếu chiến lược nhóm dữ liệu/so sánh hoặc trình tự biến đổi rõ ràng.');
    }

    taScore =
      4.8 +
      (hasIntro ? 0.5 : -0.4) +
      (hasOverview ? 1.1 : -1.0) +
      (hasComparison ? 0.9 : -0.3) +
      (task1FactCheck.entityCoverageRatio >= 0.75 ? 0.5 : task1FactCheck.entityCoverageRatio >= 0.5 ? 0.2 : -0.4) +
      (task1FactCheck.hasUnit ? 0.3 : -0.4) +
      (paragraphs.length >= 4 ? 0.4 : paragraphs.length === 3 ? 0.1 : -0.4) +
      (effectiveWordCount >= 180 && hasOverview && hasComparison ? 0.3 : 0) -
      Math.min(2.0, task1FactCheck.mismatchedFigures.length * 0.8) -
      Math.min(1.2, taskSystemic.filter((a) => a.categoryLabel.includes('Task 1')).length * 0.6);

    if (!hasOverview) {
      taScore = Math.min(taScore, 5.0);
      hardPenalties.push('Task 1 thiếu đoạn Overview rõ ràng (khống chế trần Task Achievement <= 5.0).');
      taskIssues.push('Thiếu đoạn Overview tổng quan xu hướng/đặc điểm nổi bật (trần TA <= 5.0).');
    }
    if (task1FactCheck.mismatchedFigures.length > 0) {
      taScore = Math.min(taScore, 5.5);
      hardPenalties.push(`Sai lệch ${task1FactCheck.mismatchedFigures.length} số liệu so với biểu đồ/bảng gốc.`);
      taskIssues.push(`Có ${task1FactCheck.mismatchedFigures.length} số liệu không khớp với dữ liệu gốc của biểu đồ/bảng.`);
    }
    if (!task1FactCheck.hasUnit && task1FactCheck.checked) {
      hardPenalties.push('Thiếu đơn vị đo lường chuẩn của biểu đồ/bảng.');
      taskIssues.push('Chưa ghi rõ đơn vị đo lường tương ứng với số liệu báo cáo.');
    }
  } else {
    // Task 2: Task Response
    const completeness = checkTask2PromptCompleteness(prompt, fullLower);
    task2Completeness = completeness;
    const introText = paragraphs.length >= 1 ? paragraphs[0].text : '';
    const hasThesis =
      paragraphs.length >= 1 &&
      /\b(agree|disagree|outweigh|my view|my opinion|this essay|i think|i believe|argue that|appear to|clearly|not avoiding|primary advantage|can be solved|both views|benefits and drawbacks|serious drawbacks|coordinated action|effective solutions|practical measures|address this|requires? action|positive or negative|causes? and)\b/i.test(
        introText
      );
    task2HasThesis = hasThesis;
    const introHasClicheOrCopy = copyCheck.copiedWordCount >= 6 || /\b(in this day and age|every coin|hotly debated|double-edged sword)\b/i.test(introText);
    const bodyParas = paragraphs.length >= 3 ? paragraphs.slice(1, -1) : paragraphs.slice(1);
    const deepBodies = bodyParas.filter(
      (bp) =>
        countWords(bp.text) >= 60 &&
        /\b(for example|for instance|when|because|particularly|from an|in addition|nevertheless|therefore|consequently|such as|this\s+[a-z]+)\b/i.test(
          bp.text
        )
    ).length;
    const hasConc =
      paragraphs.length >= 3 &&
      /\b(overall|in conclusion|to summarize|in summary|ultimately|provided|therefore)\b/i.test(
        paragraphs[paragraphs.length - 1].text
      );

    taskOutline.push({
      section: 'Mở bài & Lập trường',
      status: hasThesis && !introHasClicheOrCopy ? 'Rõ định hướng' : hasThesis ? 'Có lập trường (cần bỏ văn mẫu/chép đề)' : 'Chưa rõ lập trường',
      tone: hasThesis && !introHasClicheOrCopy ? 'success' : 'warning',
      detail: introHasClicheOrCopy
        ? 'Mở bài có nêu quan điểm nhưng chứa cụm văn mẫu hoặc sao chép nguyên văn đề bài.'
        : hasThesis
          ? 'Đã định vị vấn đề và thể hiện lập trường/hướng triển khai rõ ràng.'
          : 'Cần paraphrase đề bài và nêu lập trường (thesis statement) trực diện hơn.'
    });

    if (paragraphs.length === 1) {
      taskOutline.push({
        section: 'Thân bài & Kết bài',
        status: 'Chưa chia đoạn',
        tone: 'danger',
        detail: 'Bài viết đang gộp toàn bộ vào 1 đoạn duy nhất; cần tách rõ Mở bài, 2 đoạn Thân bài và Kết bài.'
      });
      taskIssues.push('Chưa tách đoạn thân bài và kết bài rõ ràng.');
    } else {
      bodyParas.forEach((bp, i) => {
        const wc = countWords(bp.text);
        const developed = wc >= 65;
        taskOutline.push({
          section: `Thân bài ${i + 1} (${wc} từ)`,
          status: developed ? 'Phát triển có chiều sâu' : wc >= 40 ? 'Mức trung bình' : 'Còn mỏng',
          tone: developed ? 'success' : wc >= 40 ? 'warning' : 'danger',
          detail: developed
            ? 'Luận điểm có giải thích cơ chế, hệ quả hoặc ví dụ hỗ trợ rõ ràng.'
            : 'Cần mở rộng phân tích chiều sâu (tại sao? tác động cụ thể?) thay vì nêu ý bề mặt.'
        });
        if (wc < 45) {
          taskIssues.push(`Đoạn thân bài ${i + 1} còn mỏng (${wc} từ), thiếu giải thích cơ chế và ví dụ cụ thể.`);
        }
      });

      if (paragraphs.length >= 3) {
        taskOutline.push({
          section: 'Kết bài',
          status: hasConc ? 'Nhất quán' : 'Chưa rõ kết luận',
          tone: hasConc ? 'success' : 'warning',
          detail: hasConc
            ? 'Tóm lược lại lập trường nhất quán với toàn bài.'
            : 'Thiếu câu chốt khẳng định lại lập trường tổng thể.'
        });
        if (!hasConc) taskIssues.push('Đoạn kết bài chưa thể hiện rõ tín hiệu chốt lại lập trường.');
      } else {
        taskOutline.push({
          section: 'Kết bài',
          status: 'Thiếu đoạn kết bài',
          tone: 'warning',
          detail: 'Bài viết mới có 2 đoạn, cần bổ sung đoạn kết luận tóm lược lại quan điểm.'
        });
        taskIssues.push('Thiếu đoạn kết bài riêng để khẳng định lại lập trường.');
      }
    }

    if (hedgingCount === 0) {
      taskIssues.push('Chưa sử dụng ngôn ngữ tiết chế lập luận (hedging như "tend to", "is likely to", "may") khiến giọng văn dễ bị cứng hoặc cực đoan.');
    }
    if (absoluteClaims.length > 0) {
      taskIssues.push(`Có ${absoluteClaims.length} cụm khẳng định tuyệt đối hóa (ví dụ: always / everyone) làm giảm tính khách quan học thuật.`);
    }

    taScore =
      4.9 +
      (kwCoverage >= 0.45 ? 0.9 : kwCoverage >= 0.25 ? 0.3 : -0.8) +
      (hasThesis ? 0.5 : -0.4) +
      Math.min(1.4, deepBodies * 0.7) +
      (hasConc ? 0.4 : -0.3) +
      (hedgingCount >= 2 && absoluteClaims.length === 0 ? 0.4 : hedgingCount >= 1 ? 0.15 : -0.2) +
      (effectiveWordCount >= 285 && deepBodies >= 2 && absoluteClaims.length === 0 ? 0.4 : 0) -
      Math.min(1.2, absoluteClaims.length * 0.35) -
      Math.min(1.0, clicheCount * 0.35);

    if (!completeness.complete) {
      taScore = Math.min(taScore, 5.5);
      hardPenalties.push(`Trả lời thiếu vế yêu cầu đề bài: ${completeness.missingParts.join('; ')} (trần TR <= 5.5).`);
      taskIssues.push(`Chưa trả lời đủ các vế của câu hỏi: ${completeness.missingParts.join('; ')}.`);
    }
    if (kwCoverage < 0.2 && promptKw.length >= 4) {
      taScore = Math.min(taScore, 4.0);
      hardPenalties.push('Bài viết có dấu hiệu lạc đề hoặc bám rất yếu từ khóa trọng tâm của đề bài.');
      taskIssues.push('Mức độ bám sát từ khóa đề bài quá thấp (nguy cơ lạc đề).');
    }
  }

  // Hard Penalty: Under Word Count (using effectiveWordCount after stripping copied text)
  const wordRatio = effectiveWordCount / minWords;
  if (effectiveWordCount < minWords * 0.2) {
    taScore = Math.min(taScore, 2.5);
    hardPenalties.push(`Độ dài quá thấp (${effectiveWordCount}/${minWords} từ hợp lệ) — bị phạt nặng trần TA/TR <= 2.5.`);
    taskIssues.push(`Bài quá ngắn (${effectiveWordCount}/${minWords} từ hợp lệ), không đủ triển khai yêu cầu đề.`);
  } else if (effectiveWordCount < minWords * 0.45) {
    taScore = Math.min(taScore, 3.5);
    hardPenalties.push(`Thiếu hơn 55% độ dài chuẩn (${effectiveWordCount}/${minWords} từ hợp lệ) — khống chế trần TA/TR <= 3.5.`);
    taskIssues.push(`Độ dài dưới chuẩn nặng (${effectiveWordCount}/${minWords} từ hợp lệ).`);
  } else if (effectiveWordCount < minWords * 0.7) {
    taScore = Math.min(taScore, 4.5);
    hardPenalties.push(`Dưới mức tối thiểu đáng kể (${effectiveWordCount}/${minWords} từ hợp lệ) — khống chế trần TA/TR <= 4.5.`);
    taskIssues.push(`Thiếu nhiều từ so với mốc ${minWords} từ (hiện có ${effectiveWordCount} từ hợp lệ).`);
  } else if (effectiveWordCount < minWords) {
    const cap = wordRatio >= 0.9 ? 6.5 : 6.0;
    taScore = Math.min(taScore - 0.5, cap);
    hardPenalties.push(`Chưa đạt mốc tối thiểu ${minWords} từ (hiện có ${effectiveWordCount} từ hợp lệ) — bị trừ điểm TA/TR.`);
    taskIssues.push(`Còn thiếu ${minWords - effectiveWordCount} từ so với chuẩn tối thiểu ${minWords} từ.`);
  }

  // Hard Penalty: Prompt Copying
  if (copyCheck.copiedWordCount >= 8) {
    taScore -= copyCheck.copiedRatio > 0.2 ? 0.75 : 0.4;
    hardPenalties.push(`Phát hiện sao chép nguyên văn ${copyCheck.copiedWordCount} từ từ đề bài (đã loại khỏi số từ hợp lệ).`);
    taskIssues.push(`Sao chép nguyên văn ${copyCheck.copiedWordCount} từ đề bài thay vì paraphrase.`);
  }

  // Hard Penalty: Memorized Clichés
  if (clicheCount > 0) {
    hardPenalties.push(`Sử dụng ${clicheCount} cụm văn mẫu rập khuôn (làm giảm tính tự nhiên và trừ điểm LR/TR).`);
  }

  // =========================================================================
  // 2. COHERENCE & COHESION (CC)
  // =========================================================================
  const bodyParasAll = paragraphs.length >= 3 ? paragraphs.slice(1, -1) : paragraphs.slice(1);
  const weakTopicSentences = bodyParasAll.filter(
    (bp) => bp.sentences.length > 0 && /^(For example|For instance|Such as|In 20\d\d,|Also,)/i.test(bp.sentences[0].text)
  ).length;

  const fragmentCount = annotations.filter((a) => a.categoryLabel.includes('Sentence fragment')).length;

  let ccScore =
    4.6 +
    (paragraphs.length >= 4 ? 1.5 : paragraphs.length === 3 ? 1.0 : paragraphs.length === 2 ? 0.3 : -0.8) +
    Math.min(1.2, referencingCount * 0.3) +
    (weakTopicSentences === 0 && bodyParasAll.length >= 1 ? 0.6 : -weakTopicSentences * 0.35) +
    (mechanicalStarterCount <= 1 && paragraphs.length >= 3 ? 0.5 : 0) -
    Math.min(1.6, cohSystemic.length * 0.55) -
    Math.min(1.0, annotations.filter((a) => a.criterion === 'cohesion' && a.severity === 'style').length * 0.25) -
    Math.min(1.2, fragmentCount * 0.35);

  if (mechanicalStarterCount >= 3 && (mechanicalRatio >= 0.3 || mechanicalStarterCount >= 4)) {
    ccScore = Math.min(ccScore, 5.5);
    hardPenalties.push(`Lạm dụng từ nối máy móc đầu câu (${mechanicalStarterCount}/${allSentences.length} câu) — khống chế trần CC <= 5.5.`);
  }
  if (paragraphs.length < 2 && effectiveWordCount >= 60) {
    ccScore = Math.min(ccScore, 4.5);
    hardPenalties.push('Không chia đoạn văn rõ ràng (khống chế trần CC <= 4.5).');
  }
  if (effectiveWordCount < minWords * 0.25) {
    ccScore = Math.min(ccScore, 3.0);
  } else if (effectiveWordCount < minWords * 0.5) {
    ccScore = Math.min(ccScore, 4.5);
  }

  // =========================================================================
  // 3. LEXICAL RESOURCE (LR)
  // =========================================================================
  const academicDensity = words.length ? academicCollocationHits / words.length : 0;
  const longWordRatio = words.length ? longWordHits / words.length : 0;
  const lexPenaltyTotal =
    Math.min(1.5, lexSystemic.length * 0.45) +
    Math.min(0.8, lexSlips.length * 0.3) +
    Math.min(1.0, lexStyle.length * 0.16) +
    Math.min(0.9, clicheCount * 0.4) +
    Math.min(1.0, forcedVocabCount * 0.35) +
    Math.min(0.6, overRepeated.length * 0.25) +
    (copyCheck.copiedWordCount >= 8 ? 0.4 : 0);

  let lrScore =
    5.0 +
    Math.min(2.1, academicDensity * 18) +
    Math.min(1.1, longWordRatio * 4.8) +
    (uniqueRatio >= 0.58 ? 0.7 : uniqueRatio >= 0.5 ? 0.35 : -0.25) -
    Math.min(2.6, lexPenaltyTotal);

  // Strict Band 7.5+ LR gates
  if (lexSystemic.length >= 2 || clicheCount >= 1) {
    lrScore = Math.min(lrScore, 6.0);
  }
  if (forcedVocabCount >= 2) {
    lrScore = Math.min(lrScore, 6.5);
  }
  if (effectiveWordCount < minWords * 0.25) {
    lrScore = Math.min(lrScore, 3.0);
  } else if (effectiveWordCount < minWords * 0.5) {
    lrScore = Math.min(lrScore, 4.5);
  }

  // =========================================================================
  // 4. GRAMMATICAL RANGE & ACCURACY (GRA)
  // =========================================================================
  const systemicDensity = allSentences.length ? gramSystemic.length / allSentences.length : 0;
  const slipDensity = allSentences.length ? gramSlips.length / allSentences.length : 0;

  let graScore =
    4.9 +
    Math.min(1.8, distinctComplexTypes * 0.42) +
    Math.min(1.0, (totalComplexHits / Math.max(4, allSentences.length)) * 1.4) +
    (sentLenStd >= 4.5 && avgSentLen >= 14 && avgSentLen <= 27 ? 0.7 : avgSentLen >= 12 ? 0.3 : -0.25) -
    Math.min(2.2, systemicDensity * 2.4 + gramSystemic.length * 0.12) -
    Math.min(0.9, slipDensity * 1.1 + gramSlips.length * 0.1);

  // Strict IELTS GRA accuracy ceilings (anti-inflation without collapsing readable Band 4 essays to Band 1!)
  if (gramSystemic.length >= 8) {
    graScore = Math.min(graScore, 4.5);
  } else if (gramSystemic.length >= 5) {
    graScore = Math.min(graScore, 5.0);
  } else if (gramSystemic.length >= 2) {
    graScore = Math.min(graScore, 6.0);
  } else if (gramSystemic.length === 1) {
    graScore = Math.min(graScore, 7.0);
  }
  if (distinctComplexTypes <= 1) {
    graScore = Math.min(graScore, 5.5);
  }
  if (effectiveWordCount < minWords * 0.25) {
    graScore = Math.min(graScore, 3.0);
  } else if (effectiveWordCount < minWords * 0.5) {
    graScore = Math.min(graScore, 4.5);
  }
  // Comprehensible essays with >= 60 valid words stay >= 3.0 per criterion unless catastrophic
  if (effectiveWordCount >= 60) {
    taScore = Math.max(3.0, taScore);
    ccScore = Math.max(3.0, ccScore);
    lrScore = Math.max(3.0, lrScore);
    graScore = Math.max(3.0, graScore);
  }

  const criterionScores = {
    taskAchievement: roundIeltsBand(taScore),
    coherenceCohesion: roundIeltsBand(ccScore),
    lexicalResource: roundIeltsBand(lrScore),
    grammaticalRange: roundIeltsBand(graScore)
  };

  const overallResult = computeOfficialOverall(criterionScores);

  // Deep evidence-backed analysis & lexical upgrades (computed before executive summary so improvements cite real essay examples)
  const sentMetaMap = getSentenceMetaMap(paragraphs);
  const repeatedContent = findRepeatedContentWords(prompt, words, 3);
  const strongLexis = extractStrongLexicalEvidence(paragraphs);
  const allPhdUpgrades = buildWordUpgrades({
    paragraphs,
    taskType,
    annotations,
    overRepeated: repeatedContent,
    sentMetaMap
  });
  const wordUpgrades = allPhdUpgrades.slice(0, 8);

  // =========================================================================
  // EXECUTIVE SUMMARY (Max 2 strengths, max 3 weaknesses + linked improvements)
  // =========================================================================
  const strengths = [];
  const weaknesses = [];
  const improvements = [];
  const pushWeaknessAndFix = (weaknessText, relatedTo, action) => {
    if (weaknesses.length < 3) {
      weaknesses.push(weaknessText);
      improvements.push({ relatedTo, action });
    }
  };

  if (criterionScores.taskAchievement >= 7.0) {
    strengths.push(
      taskType === 'task1'
        ? 'Hoàn thành tốt yêu cầu Task 1: có Overview rõ ràng, số liệu khớp biểu đồ gốc và so sánh hợp lý.'
        : 'Lập trường nhất quán, trả lời đầy đủ các vế câu hỏi và phát triển lập luận có chiều sâu.'
    );
  }
  if (criterionScores.lexicalResource >= 7.0) {
    strengths.push('Sử dụng vốn từ học thuật và collocation tự nhiên, giữ được văn phong trang trọng.');
  }
  if (criterionScores.grammaticalRange >= 7.0) {
    strengths.push(`Kiểm soát tốt độ chính xác ngữ pháp (${gramSystemic.length} lỗi hệ thống) và kết hợp đa dạng ${distinctComplexTypes} nhóm cấu trúc phức.`);
  }
  if (criterionScores.coherenceCohesion >= 7.0) {
    strengths.push(`Bố cục ${paragraphs.length} đoạn mạch lạc, sử dụng phép quy chiếu tự nhiên mà không lạm dụng từ nối máy móc.`);
  }
  if (strengths.length === 0 && overallResult.overall >= 4.5) {
    if (paragraphs.length >= 3) {
      strengths.push(`Bài viết có ý thức phân chia bố cục thành ${paragraphs.length} đoạn cơ bản.`);
    }
    if (kwCoverage >= 0.4) {
      strengths.push('Nội dung cơ bản bám đúng chủ đề chính của đề bài.');
    }
  }

  // Weaknesses paired 1-to-1 with concrete actionable improvements (ordered by band impact, max 3)
  if (effectiveWordCount < minWords) {
    const gap = minWords - effectiveWordCount;
    pushWeaknessAndFix(
      `Thiếu độ dài chuẩn IELTS (${effectiveWordCount}/${minWords} từ hợp lệ), trực tiếp kéo tụt điểm ${taskType === 'task1' ? 'Task Achievement' : 'Task Response'}.`,
      taskType === 'task1' ? 'Độ dài & Chi tiết dữ liệu (TA)' : 'Độ dài & Chiều sâu lập luận (TR)',
      taskType === 'task1'
        ? `Bổ sung thêm tối thiểu ${gap + 15} từ hợp lệ bằng cách đối chiếu chênh lệch giữa các nhóm số liệu, nêu điểm giao cắt/đỉnh–đáy hoặc làm rõ từng công đoạn còn lược bỏ.`
        : `Mở rộng thêm tối thiểu ${gap + 15} từ hợp lệ ở các đoạn thân bài bằng cách giải thích sâu cơ chế nhân–quả (vì sao xảy ra? tác động cụ thể ra sao?) và thêm 1 ví dụ thực tiễn.`
    );
  }
  if (taskType === 'task1' && !/\b(overall|in general|broadly speaking|it is clear that|notably,|as an overview|in summary)\b/i.test(cleanEssay)) {
    pushWeaknessAndFix(
      'Thiếu đoạn Overview tổng quan xu hướng chính — lỗi trọng yếu khiến Task Achievement không thể vượt Band 5.0.',
      'Đoạn Tổng quan (Task Achievement)',
      'Bổ sung ngay 2 câu Overview ngay sau mở bài (bắt đầu bằng "Overall, ...") khái quát xu hướng chủ đạo và đối tượng dẫn đầu/sự thay đổi thứ hạng lớn nhất mà không chèn số liệu chi tiết.'
    );
  }
  if (task1FactCheck.mismatchedFigures.length > 0) {
    const badNums = task1FactCheck.mismatchedFigures.slice(0, 3).map((m) => `"${m.spanText}"`).join(', ');
    pushWeaknessAndFix(
      `Báo cáo sai ${task1FactCheck.mismatchedFigures.length} số liệu so với biểu đồ gốc, làm giảm mạnh độ tin cậy dữ liệu.`,
      'Đối chiếu số liệu gốc (Task Achievement)',
      `Kiểm tra và sửa lại ngay các con số sai lệch (${badNums}) theo đúng dữ liệu chuẩn (${task1FactCheck.factsSummary}) kèm đầy đủ đơn vị đo.`
    );
  }
  if (gramSystemic.length >= 2) {
    const cats = [...new Set(gramSystemic.map((a) => a.categoryLabel.replace(/^Lỗi hệ thống · /, '')))].slice(0, 3).join(', ');
    pushWeaknessAndFix(
      `Tồn tại ${gramSystemic.length} lỗi ngữ pháp hệ thống (${cats}), chặn trần điểm GRA ở mức ${criterionScores.grammaticalRange.toFixed(1)}.`,
      'Độ chính xác ngữ pháp (GRA)',
      `Ưu tiên sửa triệt để ${gramSystemic.length} lỗi hệ thống (${cats}) trong tab Chi tiết lỗi trước khi viết câu phức dài; rà soát riêng hòa hợp chủ–vị và ranh giới mệnh đề ở từng câu.`
    );
  }
  if (forcedVocabCount > 0 || clicheCount > 0 || lexSystemic.length >= 1) {
    const parts = [];
    if (clicheCount > 0) parts.push(`${clicheCount} cụm văn mẫu`);
    if (forcedVocabCount > 0) parts.push(`${forcedVocabCount} cụm từ dùng ép thiếu tự nhiên`);
    if (lexSystemic.length > 0) parts.push(`${lexSystemic.length} lỗi word form/collocation`);
    const sampleFixes = wordUpgrades
      .slice(0, 2)
      .map((u) => `"${u.original}" → "${u.upgrade}"`)
      .join('; ');
    pushWeaknessAndFix(
      `Điểm Lexical Resource bị kéo xuống do ${parts.join(', ')}.`,
      'Chọn từ, Collocation & Văn phong (LR)',
      `Thay các cụm văn mẫu/từ ép bằng diễn đạt học thuật tự nhiên${sampleFixes ? ` (ví dụ: ${sampleFixes})` : ''}; kiểm tra lại danh từ không đếm được và lỗi chính tả.`
    );
  }
  if (mechanicalStarterCount >= 3 && mechanicalRatio >= 0.3) {
    pushWeaknessAndFix(
      `Mở đầu ${mechanicalStarterCount}/${allSentences.length} câu bằng từ nối máy móc, làm giảm độ mạch lạc tự nhiên.`,
      'Mạch liên kết tự nhiên (CC)',
      'Giảm từ nối công thức đầu câu ("Firstly / Secondly / Moreover / In conclusion"), thay bằng phép quy chiếu ("this trend", "these measures") và đặt trạng từ nối vào giữa câu ("..., however, ...").'
    );
  }
  if (taskType === 'task2' && absoluteClaims.length >= 1) {
    const absWords = [...new Set(absoluteClaims.map((a) => `"${a.spanText}"`))].slice(0, 3).join(', ');
    pushWeaknessAndFix(
      `Có ${absoluteClaims.length} lập luận mang tính tuyệt đối hóa (thiếu hedging học thuật như "tend to", "is likely to").`,
      'Tiết chế lập luận — Hedging (TR)',
      `Thay các cụm tuyệt đối hóa (${absWords}) bằng ngôn ngữ học thuật chừng mực hơn ("tend to", "are likely to", "frequently", "arguably") để tăng độ thuyết phục.`
    );
  }
  if (weaknesses.length === 0 && overallResult.overall < 9.0) {
    weaknesses.push('Để chạm Band 8.5–9.0 cần tăng thêm sắc thái diễn đạt tinh tế (nuanced collocations) và độ linh hoạt cấu trúc câu.');
    const upgSamples = wordUpgrades
      .slice(0, 2)
      .map((u) => `"${u.original}" → "${u.upgrade}"`)
      .join('; ');
    const missingStructLabels = [
      complexCounts.relative === 0 ? 'mệnh đề quan hệ (which/whereby)' : '',
      complexCounts.participle === 0 ? 'cụm phân từ rút gọn (V-ing/V-ed)' : '',
      complexCounts.passive === 0 ? 'thể bị động học thuật' : '',
      complexCounts.conditional === 0 ? 'cấu trúc điều kiện (Provided that / Unless)' : ''
    ].filter(Boolean);

    improvements.push({
      relatedTo: 'Sắc thái từ vựng & Collocation (LR)',
      action: upgSamples
        ? `Nâng cấp các cụm còn ở ngưỡng an toàn sang diễn đạt học thuật sắc nét hơn (ví dụ: ${upgSamples}) và đối chiếu lý do chọn từ trong mục Lexical Resource.`
        : 'Tăng mật độ collocation chuyên ngành tự nhiên và danh từ hóa (nominalization) theo Bài chỉnh đã qua chỉnh sửa (PhD style).'
    });
    improvements.push({
      relatedTo: 'Độ linh hoạt cấu trúc câu (GRA)',
      action: missingStructLabels.length
        ? `Bổ sung tự nhiên 1–2 nhóm cấu trúc phức bài chưa khai thác (${missingStructLabels.slice(0, 2).join(', ')}) và xen kẽ câu khẳng định ngắn với câu phức đa tầng.`
        : 'Đa dạng hóa nhịp câu bằng cấu trúc nhượng bộ/đảo ngữ nhẹ và cụm phân từ để đạt độ mượt chuẩn Band 8.5–9.0.'
    });
  }

  const taskDeep = buildTaskDeepAnalysis({
    taskType,
    effectiveSubType,
    task1Meta,
    prompt,
    paragraphs,
    allSentences,
    sentMetaMap,
    copyCheck,
    task1FactCheck,
    completeness: task2Completeness,
    hasThesis: task2HasThesis,
    hedgingCount,
    absoluteClaims,
    effectiveWordCount,
    minWords,
    kwCoverage
  });

  const cohesionDeep = buildCohesionDeepAnalysis({
    paragraphs,
    allSentences,
    sentMetaMap,
    referencingCount,
    mechanicalStarterCount,
    mechanicalRatio,
    annotations,
    fragmentCount
  });

  const lexicalDeep = buildLexicalDeepAnalysis({
    paragraphs,
    sentMetaMap,
    strongLexis,
    uniqueRatio,
    academicCollocationHits,
    repeatedContent,
    annotations,
    clicheCount,
    forcedVocabCount,
    wordUpgrades
  });

  const grammarDeep = buildGrammarDeepAnalysis({
    paragraphs,
    allSentences,
    sentMetaMap,
    complexCounts,
    distinctComplexTypes,
    avgSentLen,
    sentLenStd,
    gramSystemic,
    gramSlips
  });

  const refinedVersion = buildRefinedVersion(paragraphs, annotations, allPhdUpgrades);

  // Build an essay-specific local overview narrative grounded in this essay's actual content & profile
  const critList = [
    { name: taskType === 'task1' ? 'Task Achievement' : 'Task Response', score: criterionScores.taskAchievement },
    { name: 'Coherence & Cohesion', score: criterionScores.coherenceCohesion },
    { name: 'Lexical Resource', score: criterionScores.lexicalResource },
    { name: 'Grammatical Range & Accuracy', score: criterionScores.grammaticalRange }
  ].sort((a, b) => b.score - a.score);
  const topCrit = critList[0];
  const lowCrit = critList[critList.length - 1];
  const firstSentencePreview = allSentences[0]?.text
    ? allSentences[0].text.slice(0, 88).trim() + (allSentences[0].text.length > 88 ? '...' : '')
    : '';
  const sampleLexis = strongLexis.slice(0, 2).map((x) => `"${x.phrase}"`).join(', ');
  const overviewNarrative = [
    taskType === 'task1'
      ? `Bài viết Task 1 (${effectiveWordCount} từ hợp lệ, ${paragraphs.length} đoạn) khởi đầu bằng “${firstSentencePreview}”, đạt điểm nổi bật nhất ở ${topCrit.name} (${topCrit.score.toFixed(1)}) nhưng đang bị giữ nhịp bởi ${lowCrit.name} (${lowCrit.score.toFixed(1)}).`
      : `Bài luận Task 2 (${effectiveWordCount} từ hợp lệ, ${paragraphs.length} đoạn) mở đầu theo hướng “${firstSentencePreview}”, thể hiện tốt nhất ở ${topCrit.name} (${topCrit.score.toFixed(1)}) trong khi ${lowCrit.name} (${lowCrit.score.toFixed(1)}) là nút thắt chính.`,
    sampleLexis
      ? `Bài đã sử dụng được một số diễn đạt học thuật tự nhiên như ${sampleLexis}; để bứt phá lên band cao hơn cần xử lý trực tiếp ${weaknesses[0] ? weaknesses[0].toLowerCase() : 'độ sắc nét của collocation và cấu trúc câu'}.`
      : `Ưu tiên cải thiện trực tiếp cho bài này là ${weaknesses[0] ? weaknesses[0].toLowerCase() : 'tăng mật độ collocation học thuật tự nhiên và độ đa dạng cấu trúc câu'}.`
  ].join(' ');

  // Include schemaVersion so client always verifies fresh server payload
  return {
    schemaVersion: 4,
    meta: {
      taskType,
      task1SubType: effectiveSubType || null,
      prompt: prompt.trim() || 'Chưa nhập đề bài',
      wordCount,
      effectiveWordCount,
      minWords,
      copiedWordCount: copyCheck.copiedWordCount,
      paragraphCount: paragraphs.length,
      sentenceCount: allSentences.length,
      errPer100,
      counts: {
        systemic: systemicAnns.length,
        slip: slipAnns.length,
        style: styleAnns.length,
        total: annotations.length
      },
      engine: 'examiner-local',
      evaluatedAt: new Date().toISOString()
    },
    scores: {
      overall: overallResult.overall,
      ...criterionScores,
      rawAverage: overallResult.rawAverage,
      ceilingCapApplied: overallResult.ceilingCapApplied,
      ceilingCapReason: overallResult.ceilingCapReason
    },
    executiveSummary: {
      overviewNarrative,
      strengths: strengths.slice(0, 2),
      weaknesses: weaknesses.slice(0, 3),
      improvements: improvements.slice(0, 4),
      hardPenalties
    },
    paragraphs,
    annotations,
    criteria: {
      task: {
        score: criterionScores.taskAchievement,
        label: taskType === 'task1' ? 'Task Achievement' : 'Task Response',
        descriptorBand: bandDescriptorLabel(criterionScores.taskAchievement),
        summary:
          taskType === 'task1'
            ? `Đánh giá độ đầy đủ Overview, độ chính xác số liệu/đơn vị và chiến lược so sánh hoặc mô tả tiến trình. Độ dài hợp lệ: ${effectiveWordCount}/${minWords} từ.`
            : `Đánh giá mức độ trả lời trọn vẹn câu hỏi đề bài, tính nhất quán của lập trường, độ sâu dẫn chứng và tiết chế lập luận (hedging: ${hedgingCount}, khẳng định tuyệt đối: ${absoluteClaims.length}).`,
        metrics: [
          { label: 'Số từ hợp lệ', value: `${effectiveWordCount} / ${minWords}` },
          { label: 'Sao chép đề bài', value: `${copyCheck.copiedWordCount} từ (${Math.round(copyCheck.copiedRatio * 100)}%)` },
          taskType === 'task1'
            ? { label: 'Sai lệch số liệu', value: task1FactCheck.checked ? `${task1FactCheck.mismatchedFigures.length} điểm` : 'Chưa đối chiếu' }
            : { label: 'Hedging / Tuyệt đối', value: `${hedgingCount} / ${absoluteClaims.length}` }
        ],
        factsSummary: task1FactCheck.factsSummary,
        issues: taskIssues,
        outline: taskOutline,
        deepAnalysis: taskDeep
      },
      cohesion: {
        score: criterionScores.coherenceCohesion,
        label: 'Coherence & Cohesion',
        descriptorBand: bandDescriptorLabel(criterionScores.coherenceCohesion),
        summary: `Phân chia ${paragraphs.length} đoạn văn; phát hiện ${referencingCount} phép quy chiếu (this/these/such/their...), ${mechanicalStarterCount} câu mở đầu bằng từ nối máy móc và ${cohSystemic.length + fragmentCount} lỗi đứt mạch câu.`,
        metrics: [
          { label: 'Số đoạn văn', value: `${paragraphs.length} đoạn` },
          { label: 'Chuỗi quy chiếu', value: `${referencingCount} lượt` },
          { label: 'Từ nối máy móc đầu câu', value: `${mechanicalStarterCount} / ${allSentences.length} câu` }
        ],
        deepAnalysis: cohesionDeep
      },
      lexical: {
        score: criterionScores.lexicalResource,
        label: 'Lexical Resource',
        descriptorBand: bandDescriptorLabel(criterionScores.lexicalResource),
        summary: `Độ đa dạng từ vựng đạt ${Math.round(uniqueRatio * 100)}% với ${academicCollocationHits} lượt dùng từ/collocation học thuật tự nhiên (${strongLexis.length} cụm nổi bật). Ghi nhận ${forcedVocabCount} điểm dùng từ ép ngữ cảnh, ${clicheCount} cụm văn mẫu và ${lexSystemic.length + lexSlips.length} lỗi word form/collocation/chính tả.${
          repeatedContent.length ? ` Từ lặp >= 3 lần: ${repeatedContent.map((r) => `"${r.word}" (${r.count}x)`).join(', ')}.` : ''
        }`,
        metrics: [
          { label: 'Đa dạng từ vựng', value: `${Math.round(uniqueRatio * 100)}%` },
          { label: 'Collocation nổi bật', value: `${strongLexis.length} cụm` },
          { label: 'Gợi ý nâng cấp từ', value: `${wordUpgrades.length} mục` }
        ],
        deepAnalysis: lexicalDeep,
        wordUpgrades
      },
      grammar: {
        score: criterionScores.grammaticalRange,
        label: 'Grammatical Range & Accuracy',
        descriptorBand: bandDescriptorLabel(criterionScores.grammaticalRange),
        summary: `Kết hợp ${distinctComplexTypes}/5 nhóm cấu trúc phức (quan hệ: ${complexCounts.relative}, phụ thuộc: ${complexCounts.subordination}, phân từ: ${complexCounts.participle}, bị động: ${complexCounts.passive}, điều kiện: ${complexCounts.conditional}); độ dài câu TB ${Math.round(avgSentLen)} từ. Lỗi hệ thống: ${gramSystemic.length}, lỗi nhỏ (slips): ${gramSlips.length}.`,
        metrics: [
          { label: 'Lỗi hệ thống (Systemic)', value: `${gramSystemic.length}` },
          { label: 'Lỗi nhỏ (Slips)', value: `${gramSlips.length}` },
          { label: 'Mật độ lỗi / 100 từ', value: `${errPer100}` },
          { label: 'Nhóm câu phức', value: `${distinctComplexTypes} / 5 nhóm` }
        ],
        deepAnalysis: grammarDeep
      }
    },
    refinedVersion
  };
}

function buildExaminerUserPrompt({ prompt, essayText, taskType, task1PromptId = '' }) {
  const task1Meta = taskType === 'task1' ? findTask1PromptByIdOrText(task1PromptId, prompt) : null;
  const factsBlock = task1Meta?.groundTruth?.factsSummary
    ? `\nSOURCE DATA GROUND TRUTH (verify all numbers/units strictly against this):\n${task1Meta.groundTruth.factsSummary}\n`
    : '';

  return `Evaluate the following IELTS Academic Writing ${taskType === 'task1' ? 'Task 1' : 'Task 2'} submission and return ONLY valid JSON matching the schema.

TASK TYPE: ${taskType}
PROMPT: ${prompt}
${factsBlock}
CANDIDATE ESSAY (${countWords(essayText)} words):
${essayText}`;
}

function parseJsonFromModelText(text) {
  const cleaned = String(text || '').trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('Model did not return valid JSON.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

function sanitizeEnglishSuggestion(rawSuggestion, fallbackSpan) {
  const s = String(rawSuggestion || '').trim();
  if (!s) return { suggestion: fallbackSpan, isInstruction: true };
  const hasViChars = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(s);
  const looksInstructional = /^(thay|sửa|đổi|viết lại|bổ sung|xóa|cần|nên|replace|change|rewrite)\b/i.test(s);
  if (!hasViChars && !looksInstructional) {
    return { suggestion: s, isInstruction: false };
  }
  const arrowMatch = s.match(/(?:thành|to|->|→)\s*['"“‘]([^'"”’]+)['"”’]/i);
  if (arrowMatch && arrowMatch[1] && !/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(arrowMatch[1])) {
    return { suggestion: arrowMatch[1].trim(), isInstruction: false };
  }
  const singleQuoted = s.match(/^[^'"“‘]*['"“‘]([^'"”’]+)['"”’]\.?$/);
  if (singleQuoted && singleQuoted[1] && !/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(singleQuoted[1])) {
    return { suggestion: singleQuoted[1].trim(), isInstruction: false };
  }
  return { suggestion: s, isInstruction: true };
}

function mergeApiEvaluation({ apiJson, prompt, essayText, taskType, task1PromptId = '', task1SubType = '' }) {
  const base = evaluateEssay({ prompt, essayText, taskType, task1PromptId, task1SubType });
  if (!apiJson || typeof apiJson !== 'object') return base;

  const rawScores = apiJson.scores || {};
  const criterionScores = {
    taskAchievement: roundIeltsBand(Number(rawScores.taskAchievement ?? base.scores.taskAchievement)),
    coherenceCohesion: roundIeltsBand(Number(rawScores.coherenceCohesion ?? base.scores.coherenceCohesion)),
    lexicalResource: roundIeltsBand(Number(rawScores.lexicalResource ?? base.scores.lexicalResource)),
    grammaticalRange: roundIeltsBand(Number(rawScores.grammaticalRange ?? base.scores.grammaticalRange))
  };
  const overallRes = computeOfficialOverall(criterionScores);

  const paragraphs = base.paragraphs;
  const mappedAnnotations = [];
  let idx = 1;
  if (Array.isArray(apiJson.annotations)) {
    for (const raw of apiJson.annotations) {
      if (!raw || typeof raw.spanText !== 'string' || !raw.spanText.trim()) continue;
      let targetSent = null;
      for (const p of paragraphs) {
        for (const s of p.sentences) {
          if (s.text.includes(raw.spanText)) {
            targetSent = s;
            break;
          }
        }
        if (targetSent) break;
      }
      if (!targetSent) continue;
      const cleanFix = sanitizeEnglishSuggestion(raw.suggestion, raw.spanText);
      mappedAnnotations.push({
        id: `ann_${idx++}`,
        sentenceId: targetSent.id,
        paragraphIndex: targetSent.paragraphIndex,
        sentenceText: targetSent.text,
        criterion: ['task', 'cohesion', 'lexical', 'grammar'].includes(raw.criterion) ? raw.criterion : 'grammar',
        severity: ['systemic', 'slip', 'style'].includes(raw.severity) ? raw.severity : 'slip',
        categoryLabel: raw.categoryLabel || 'Nhận xét',
        spanText: raw.spanText,
        reason: raw.reason || '',
        suggestion: cleanFix.suggestion,
        isInstruction: cleanFix.isInstruction,
        fixedSentence: raw.fixedSentence || targetSent.text
      });
    }
  }

  // Preserve critical deterministic annotations (Task 1 wrong figures, prompt copying) alongside AI-detected issues
  const mergedAnns = [...mappedAnnotations];
  const seenSpanKey = new Set(mappedAnnotations.map((a) => `${a.sentenceId}::${a.spanText.toLowerCase()}`));
  for (const baseAnn of base.annotations || []) {
    const k = `${baseAnn.sentenceId}::${String(baseAnn.spanText || '').toLowerCase()}`;
    const isCritical =
      baseAnn.severity === 'systemic' ||
      String(baseAnn.categoryLabel || '').includes('Sai số liệu') ||
      String(baseAnn.categoryLabel || '').includes('Chép nguyên văn');
    if ((mappedAnnotations.length === 0 || isCritical) && !seenSpanKey.has(k)) {
      seenSpanKey.add(k);
      mergedAnns.push({ ...baseAnn, id: `ann_${idx++}` });
    }
  }
  const finalAnnotations = mergedAnns.length ? mergedAnns : base.annotations;

  const apiWordUpgrades =
    Array.isArray(apiJson.criteria?.lexical?.wordUpgrades) && apiJson.criteria.lexical.wordUpgrades.length
      ? apiJson.criteria.lexical.wordUpgrades
      : base.criteria.lexical.wordUpgrades;
  const refinedVersion =
    apiJson.refinedVersion && Array.isArray(apiJson.refinedVersion.paragraphs) && apiJson.refinedVersion.paragraphs.length
      ? apiJson.refinedVersion
      : buildRefinedVersion(paragraphs, finalAnnotations, apiWordUpgrades);

  const mergeCrit = (baseCrit, apiCrit, score) => ({
    ...baseCrit,
    ...(apiCrit || {}),
    score,
    descriptorBand: bandDescriptorLabel(score),
    deepAnalysis:
      Array.isArray(apiCrit?.deepAnalysis) && apiCrit.deepAnalysis.length
        ? apiCrit.deepAnalysis
        : baseCrit.deepAnalysis
  });

  const exec = apiJson.executiveSummary || {};
  return {
    ...base,
    meta: {
      ...base.meta,
      counts: {
        systemic: finalAnnotations.filter((a) => a.severity === 'systemic').length,
        slip: finalAnnotations.filter((a) => a.severity === 'slip').length,
        style: finalAnnotations.filter((a) => a.severity === 'style').length,
        total: finalAnnotations.length
      },
      engine: 'examiner-api'
    },
    scores: {
      ...criterionScores,
      overall: overallRes.overall,
      rawAverage: overallRes.rawAverage,
      ceilingCapApplied: overallRes.ceilingCapApplied,
      ceilingCapReason: rawScores.ceilingCapReason || overallRes.ceilingCapReason
    },
    executiveSummary: {
      overviewNarrative:
        typeof exec.overviewNarrative === 'string' && exec.overviewNarrative.trim().length > 20
          ? exec.overviewNarrative.trim()
          : base.executiveSummary.overviewNarrative || '',
      strengths: Array.isArray(exec.strengths) ? exec.strengths.slice(0, 2) : base.executiveSummary.strengths,
      weaknesses: Array.isArray(exec.weaknesses) ? exec.weaknesses.slice(0, 3) : base.executiveSummary.weaknesses,
      improvements: Array.isArray(exec.improvements) && exec.improvements.length
        ? exec.improvements.slice(0, 4)
        : base.executiveSummary.improvements,
      hardPenalties: Array.isArray(exec.hardPenalties) && exec.hardPenalties.length
        ? exec.hardPenalties
        : base.executiveSummary.hardPenalties
    },
    annotations: finalAnnotations,
    criteria: {
      task: mergeCrit(base.criteria.task, apiJson.criteria?.task, criterionScores.taskAchievement),
      cohesion: mergeCrit(base.criteria.cohesion, apiJson.criteria?.cohesion, criterionScores.coherenceCohesion),
      lexical: {
        ...mergeCrit(base.criteria.lexical, apiJson.criteria?.lexical, criterionScores.lexicalResource),
        wordUpgrades: apiWordUpgrades
      },
      grammar: mergeCrit(base.criteria.grammar, apiJson.criteria?.grammar, criterionScores.grammaticalRange)
    },
    refinedVersion
  };
}

return {
  EXAMINER_SYSTEM_PROMPT,
  EVALUATION_JSON_SCHEMA,
  SAMPLE_ESSAYS,
  countWords,
  roundIeltsBand,
  computeOfficialOverall,
  evaluateEssay,
  buildExaminerUserPrompt,
  parseJsonFromModelText,
  mergeApiEvaluation
};
});
