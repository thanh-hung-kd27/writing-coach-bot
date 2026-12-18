const { evaluateEssay } = require('./public/engine/evaluator');
const { findTask1PromptByIdOrText, TASK2_PROMPTS } = require('./public/engine/promptBank');

/**
 * Verified live Vercel AI Gateway language models (fetched from /v1/models).
 * All support tool calling, reasoning, and structured responses.
 */
const AVAILABLE_MODELS = [
  {
    id: 'google/gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    provider: 'Google',
    note: 'Nhanh, ổn định, tối ưu chi phí cho hội thoại & gọi công cụ'
  },
  {
    id: 'google/gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    provider: 'Google',
    note: 'Thế hệ mới, phản hồi sắc bén và mạch lạc'
  },
  {
    id: 'openai/gpt-5.4-mini',
    label: 'GPT-5.4 mini',
    provider: 'OpenAI',
    note: 'Lập luận logic chặt chẽ, theo sát hướng dẫn hệ thống'
  },
  {
    id: 'anthropic/claude-sonnet-5.5',
    label: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    note: 'Văn phong học thuật tiếng Anh tự nhiên và tinh tế bậc cao'
  }
];

const DEFAULT_MODEL_ID =
  AVAILABLE_MODELS.some((m) => m.id === process.env.AI_GATEWAY_MODEL)
    ? process.env.AI_GATEWAY_MODEL
    : 'google/gemini-2.5-flash';

const AVAILABLE_TOOLS = [
  {
    id: 'evaluate_essay',
    label: 'Chấm bài 4 tiêu chí IELTS',
    shortLabel: 'Chấm bài IELTS',
    description: 'Chấm bài viết hiện tại trên thang 0.0–9.0 theo chuẩn Public Band Descriptors kèm phạt cứng & điểm yếu.'
  },
  {
    id: 'generate_outline',
    label: 'Lập dàn ý Task 1 / Task 2',
    shortLabel: 'Lập dàn ý',
    description: 'Xây dựng dàn ý chuẩn khảo thí bám sát đề bài (và số liệu gốc nếu là Task 1).'
  },
  {
    id: 'explain_errors',
    label: 'Bóc tách & giải thích lỗi',
    shortLabel: 'Bóc tách lỗi',
    description: 'Trích dẫn lỗi gốc trong bài, phân tích vì sao mất điểm và gợi ý cách sửa tự nhiên.'
  },
  {
    id: 'upgrade_vocabulary',
    label: 'Nâng cấp từ vựng + lý do dùng từ',
    shortLabel: 'Nâng cấp từ vựng',
    description: 'Đề xuất collocation & từ học thuật thay thế ngay trên câu gốc, giải thích rõ lý do nên dùng từ này.'
  },
  {
    id: 'rewrite_phd_style',
    label: 'Biên tập theo PhD Academic Style',
    shortLabel: 'Biên tập PhD Style',
    description: 'Nâng cấp đoạn hoặc toàn bài theo văn phong học thuật bậc Tiến sĩ, giữ nguyên lập luận & số liệu gốc.'
  },
  {
    id: 'propose_editor_edit',
    label: 'Đề xuất sửa trực tiếp vào khung viết',
    shortLabel: 'Đề xuất sửa bài',
    description: 'Tạo thẻ chỉnh sửa để người dùng duyệt và nhấn 1 nút áp dụng ngay vào khung soạn thảo bên trái.'
  }
];

const DEFAULT_AGENTS = [
  {
    id: 'builtin-coach',
    name: 'IELTS Writing Coach',
    role: 'Giám khảo & Cố vấn toàn diện Task 1 & Task 2',
    builtin: true,
    model: DEFAULT_MODEL_ID,
    language: 'vi-en',
    instructions:
      'Bạn là IELTS Writing Examiner & Coach chuyên sâu chuẩn khảo thí (Band 0.0–9.0). Luôn bám sát đề bài, bài viết thực tế của người học và các công cụ khảo thí. Không bơm điểm lịch sự, không viết văn mẫu sáo rỗng. Khi góp ý từ vựng luôn trích câu gốc và nêu rõ lý do nên dùng từ đó; khi sửa đoạn/bài hãy dùng công cụ propose_editor_edit để người học duyệt áp dụng trực tiếp.',
    enabledTools: [
      'evaluate_essay',
      'generate_outline',
      'explain_errors',
      'upgrade_vocabulary',
      'rewrite_phd_style',
      'propose_editor_edit'
    ],
    starters: [
      'Lập dàn ý chi tiết bám sát đề bài này',
      'Chấm và chỉ ra 3 điểm yếu đang kéo tụt band',
      'Nâng cấp từ vựng trong bài kèm lý do nên dùng từng từ',
      'Viết lại bài theo PhD Academic Style và đề xuất áp dụng'
    ]
  },
  {
    id: 'builtin-phd',
    name: 'PhD Academic Editor',
    role: 'Biên tập viên học thuật bậc Tiến sĩ',
    builtin: true,
    model: 'anthropic/claude-sonnet-5.5',
    language: 'vi-en',
    instructions:
      'Bạn là biên tập viên học thuật bậc Tiến sĩ (PhD Academic Writing Editor). Tập trung nâng tầm diễn đạt dựa trên đúng ý tưởng gốc: danh từ hóa tự nhiên (nominalisation), collocation học thuật chuẩn xác, hedging (tend to, is likely to, arguably), và đa dạng hóa cấu trúc mệnh đề phức. Luôn giải thích ngắn gọn lý do học thuật cho từng từ thay thế và tạo thẻ đề xuất sửa vào khung viết khi biên tập.',
    enabledTools: [
      'evaluate_essay',
      'upgrade_vocabulary',
      'rewrite_phd_style',
      'propose_editor_edit'
    ],
    starters: [
      'Biên tập lại bài viết hiện tại theo PhD Academic Style',
      'Phân tích các từ vựng phổ thông cần nâng cấp và lý do',
      'Cải thiện sắc thái lập luận (hedging) và đề xuất chèn vào bài'
    ]
  },
  {
    id: 'builtin-task1',
    name: 'Task 1 Data Strategist',
    role: 'Chuyên gia phân tích biểu đồ, bản đồ & quy trình',
    builtin: true,
    model: DEFAULT_MODEL_ID,
    language: 'vi-en',
    instructions:
      'Bạn là chuyên gia IELTS Academic Writing Task 1. Luôn kiểm tra Overview (xu hướng/đặc điểm nổi bật không chèn số liệu vụn), đối chiếu độ chính xác của số liệu & đơn vị theo đề gốc, tối ưu cách nhóm dữ liệu so sánh (hoặc trình tự nhân–quả cho Process/Map), và chỉ rõ lỗi diễn đạt ngôn ngữ miêu tả xu hướng.',
    enabledTools: [
      'evaluate_essay',
      'generate_outline',
      'explain_errors',
      'propose_editor_edit'
    ],
    starters: [
      'Lập dàn ý Overview + cách nhóm số liệu cho đề Task 1 này',
      'Kiểm tra xem bài viết đã đủ số liệu & xu hướng chính chưa',
      'Viết giúp câu Overview sắc nét và đề xuất chèn vào khung viết'
    ]
  }
];

function getToolLabel(toolName) {
  const found = AVAILABLE_TOOLS.find((t) => t.id === toolName);
  return found ? found.shortLabel : toolName;
}

function getGatewayAuthStatus() {
  if (String(process.env.AI_GATEWAY_API_KEY || '').trim()) {
    return { configured: true, method: 'api-key', label: 'AI Gateway (API Key)' };
  }
  if (String(process.env.VERCEL_OIDC_TOKEN || '').trim() || process.env.VERCEL === '1') {
    return { configured: true, method: 'oidc', label: 'Vercel AI Gateway (OIDC)' };
  }
  return { configured: false, method: 'local-only', label: 'Chế độ cục bộ miễn phí' };
}

function resolveModelId(requested) {
  const id = String(requested || '').trim();
  if (AVAILABLE_MODELS.some((m) => m.id === id)) return id;
  return DEFAULT_MODEL_ID;
}

function sanitizeAgentConfig(raw) {
  const cfg = raw && typeof raw === 'object' ? raw : {};
  const validToolIds = new Set(AVAILABLE_TOOLS.map((t) => t.id));
  const rawTools = Array.isArray(cfg.enabledTools) ? cfg.enabledTools : DEFAULT_AGENTS[0].enabledTools;
  const enabledTools = rawTools.filter((id) => validToolIds.has(id));
  const language = ['vi-en', 'en', 'bilingual'].includes(cfg.language) ? cfg.language : 'vi-en';

  return {
    id: String(cfg.id || 'builtin-coach').slice(0, 64),
    name: String(cfg.name || 'IELTS Writing Coach').trim().slice(0, 80) || 'IELTS Writing Coach',
    role: String(cfg.role || 'Cố vấn IELTS Writing').trim().slice(0, 140),
    model: resolveModelId(cfg.model),
    language,
    instructions: String(cfg.instructions || DEFAULT_AGENTS[0].instructions).trim().slice(0, 3000),
    enabledTools: enabledTools.length ? enabledTools : ['evaluate_essay', 'generate_outline']
  };
}

function sanitizeContext(raw) {
  const ctx = raw && typeof raw === 'object' ? raw : {};
  return {
    taskType: ctx.taskType === 'task1' ? 'task1' : 'task2',
    promptId: String(ctx.promptId || '').trim().slice(0, 80),
    task1SubType: String(ctx.task1SubType || '').trim().slice(0, 40),
    prompt: String(ctx.prompt || '').trim().slice(0, 2500),
    essayText: String(ctx.essayText || '').slice(0, 20000),
    latestScores: ctx.latestScores && typeof ctx.latestScores === 'object' ? ctx.latestScores : null
  };
}

function sanitizeMessages(rawMessages) {
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-16)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 6000)
    }))
    .filter((m) => m.content.length > 0);
}

function detectTask2Type(promptText, promptId) {
  const found = TASK2_PROMPTS.find((p) => p.id === promptId);
  if (found && found.questionType) return found.questionType;
  const lower = String(promptText || '').toLowerCase();
  if (/discuss both|both views/.test(lower)) return 'Discussion';
  if (/problems?.*solv|causes?.*solutions?|measures/.test(lower)) return 'Problem & Solution';
  if (/advantages?.*disadvantages?|outweigh/.test(lower)) return 'Advantages & Disadvantages';
  if (/agree or disagree|to what extent/.test(lower)) return 'Opinion (Agree/Disagree)';
  return 'Two-Part / Direct Question';
}

function executeGenerateOutline(ctx, focusNote = '') {
  const promptText = ctx.prompt || '(Chưa nhập đề bài cụ thể)';
  if (ctx.taskType === 'task1') {
    const task1Obj = findTask1PromptByIdOrText(ctx.promptId, ctx.prompt);
    const subType = task1Obj?.subType || ctx.task1SubType || 'chart';
    const isProcessOrMap = subType === 'process' || subType === 'map';
    const factsSummary = task1Obj?.groundTruth?.factsSummary || '';

    const sections = [
      {
        part: '1. Introduction (1–2 câu)',
        goal: 'Paraphrase lại đề bài (đổi động từ/cụm danh từ, giữ chính xác đối tượng, đơn vị và mốc thời gian). Tuyệt đối không chép nguyên văn đề.'
      },
      {
        part: '2. Overview (2 câu — Bắt buộc để vượt Band 5.0 TA)',
        goal: isProcessOrMap
          ? 'Nêu tổng số bước/giai đoạn (hoặc chuyển biến tổng thể rõ rệt nhất trên bản đồ), điểm khởi đầu và kết quả cuối cùng — KHÔNG đưa chi tiết vụn.'
          : 'Tóm tắt 2–3 xu hướng lớn nhất (tăng/giảm mạnh nhất, nhóm dẫn đầu vs. thấp nhất, điểm giao nhau đáng chú ý) — KHÔNG liệt kê con số chi tiết.'
      },
      {
        part: '3. Body Paragraph 1 (~60–70 từ)',
        goal: isProcessOrMap
          ? 'Mô tả nửa đầu của quy trình theo trình tự nhân–quả (hoặc khu vực/mốc thời gian thứ nhất trên bản đồ), dùng đúng thì và thể bị động học thuật.'
          : 'Nhóm các hạng mục có xu hướng nổi bật/dẫn đầu để so sánh đối chiếu trực tiếp (gấp đôi, vượt mốc, thu hẹp khoảng cách), đính kèm số liệu & đơn vị chuẩn.'
      },
      {
        part: '4. Body Paragraph 2 (~60–70 từ)',
        goal: isProcessOrMap
          ? 'Mô tả giai đoạn tiếp theo đến thành phẩm (hoặc các thay đổi đối lập/mới xây thêm ở mốc sau), dùng từ nối trình tự tự nhiên thay vì liệt kê máy móc.'
          : 'Nhóm các hạng mục còn lại hoặc nhóm xu hướng ngược chiều, nhấn mạnh sự tương phản và con số chốt cuối kỳ.'
      }
    ];

    return {
      taskType: 'task1',
      subType,
      title: task1Obj?.title || 'Dàn ý IELTS Writing Task 1 Academic',
      prompt: promptText,
      focusNote,
      groundTruthFacts: factsSummary,
      minWords: 150,
      recommendedWords: '170–195 từ',
      sections,
      sampleStarter: isProcessOrMap
        ? 'Overall, the process comprises several sequential stages, transforming raw inputs into the final output through mechanical and thermal treatment.'
        : 'Overall, the most pronounced upward trajectory was observed in the leading category, whereas the lowest-ranked segment remained comparatively subdued throughout the period.'
    };
  }

  const qType = detectTask2Type(promptText, ctx.promptId);
  const bodyPlan =
    qType === 'Problem & Solution'
      ? [
          {
            part: '2. Body Paragraph 1 — Phân tích hệ quả/vấn đề chính (90–110 từ)',
            goal: 'Câu chủ đề bao quát 2 vấn đề cốt lõi → Giải thích cơ chế tác động (cause → effect) → Ví dụ thực tế cụ thể + tiết chế lập luận (tend to / is likely to).'
          },
          {
            part: '3. Body Paragraph 2 — Giải pháp đa tầng khả thi (90–110 từ)',
            goal: 'Câu chủ đề gắn giải pháp tương ứng với từng vấn đề ở Body 1 → Kết hợp trách nhiệm cá nhân + chính sách/tổ chức → Nêu kết quả kỳ vọng.'
          }
        ]
      : qType === 'Discussion'
        ? [
            {
              part: '2. Body Paragraph 1 — Phân tích quan điểm thứ nhất (90–110 từ)',
              goal: 'Trình bày công bằng lý lẽ cốt lõi của phía A (dùng cấu trúc khách quan: Proponents argue that...) → Giải thích + ví dụ ngắn → Có thể nêu giới hạn của góc nhìn này.'
            },
            {
              part: '3. Body Paragraph 2 — Quan điểm thứ hai & lập trường của bạn (95–115 từ)',
              goal: 'Trình bày lý lẽ thuyết phục hơn của phía B (nhất quán với Thesis ở Mở bài) → Chứng minh vì sao yếu tố này mang tính quyết định hơn về dài hạn.'
            }
          ]
        : qType === 'Advantages & Disadvantages'
          ? [
              {
                part: '2. Body Paragraph 1 — Mặt hạn chế / lợi ích thứ yếu (90–105 từ)',
                goal: 'Thừa nhận rõ 1–2 điểm nổi bật của phía yếu thế hơn, phân tích điều kiện phát sinh và phạm vi ảnh hưởng (hedging).'
              },
              {
                part: '3. Body Paragraph 2 — Phía chiếm ưu thế (95–115 từ)',
                goal: 'Phân tích 2 luận điểm có sức nặng lớn hơn và chỉ rõ vì sao chúng vượt trội (outweigh) so với các hạn chế đã nêu.'
              }
            ]
          : [
              {
                part: '2. Body Paragraph 1 — Luận điểm trụ cột 1 (95–110 từ)',
                goal: 'Topic sentence rõ ràng → Giải thích sâu bản chất vấn đề → Ví dụ cụ thể (tránh ví dụ chung chung kiểu "for example, many people...") → Câu chốt liên kết lại luận điểm.'
              },
              {
                part: '3. Body Paragraph 2 — Luận điểm trụ cột 2 hoặc Phản biện–Nhượng bộ (95–110 từ)',
                goal: 'Mở rộng góc nhìn khác (hoặc thừa nhận ý kiến đối lập rồi bác bỏ có chừng mực bằng While/Although) để đạt chiều sâu Band 7.5+.'
              }
            ];

  return {
    taskType: 'task2',
    questionType: qType,
    prompt: promptText,
    focusNote,
    minWords: 250,
    recommendedWords: '275–315 từ',
    sections: [
      {
        part: '1. Introduction (2 câu — 40–55 từ)',
        goal: 'Câu 1: Paraphrase bối cảnh đề bài (không chép cụm từ nguyên văn). Câu 2: Thesis statement nêu trực diện lập trường và định hướng 2 nhánh lập luận.'
      },
      ...bodyPlan,
      {
        part: '4. Conclusion (2 câu — 35–45 từ)',
        goal: 'Tổng hợp lại hai trụ cột đã chứng minh bằng cách diễn đạt mới và khẳng định lập trường nhất quán với Mở bài. Không thêm ý mới.'
      }
    ],
    academicChecklist: [
      'Dùng hedging tự nhiên (is likely to, tends to, arguably, to a considerable extent) thay cho từ tuyệt đối (always, all, prove 100%).',
      'Tránh mở đầu mọi đoạn bằng chuỗi máy móc Firstly / Secondly / Moreover / In conclusion; thay bằng liên kết quy chiếu (This shift, Such measures, Beyond individual habits).'
    ]
  };
}

function runEvaluationSnapshot(ctx) {
  if (!ctx.essayText || !ctx.essayText.trim()) {
    return null;
  }
  return evaluateEssay({
    prompt: ctx.prompt,
    essayText: ctx.essayText,
    taskType: ctx.taskType,
    task1PromptId: ctx.taskType === 'task1' ? ctx.promptId : '',
    task1SubType: ctx.task1SubType
  });
}

function compactEvaluationForModel(ev) {
  if (!ev) {
    return {
      hasEssay: false,
      message: 'Khung soạn thảo hiện đang trống. Người học chưa nhập bài viết tiếng Anh.'
    };
  }
  return {
    hasEssay: true,
    taskType: ev.meta.taskType,
    wordCount: ev.meta.wordCount,
    minWords: ev.meta.minWords,
    copiedWordCount: ev.meta.copiedWordCount || 0,
    scores: ev.scores,
    executiveSummary: ev.executiveSummary,
    criteriaSummaries: {
      task: {
        label: ev.criteria.task.label,
        score: ev.criteria.task.score,
        summary: ev.criteria.task.summary,
        issues: ev.criteria.task.issues || [],
        factsSummary: ev.criteria.task.factsSummary || ''
      },
      cohesion: {
        label: ev.criteria.cohesion.label,
        score: ev.criteria.cohesion.score,
        summary: ev.criteria.cohesion.summary
      },
      lexical: {
        label: ev.criteria.lexical.label,
        score: ev.criteria.lexical.score,
        summary: ev.criteria.lexical.summary
      },
      grammar: {
        label: ev.criteria.grammar.label,
        score: ev.criteria.grammar.score,
        summary: ev.criteria.grammar.summary
      }
    },
    errorCount: ev.annotations.length,
    topErrors: ev.annotations.slice(0, 6).map((a) => ({
      criterion: a.criterion,
      severity: a.severity,
      categoryLabel: a.categoryLabel,
      spanText: a.spanText,
      reason: a.reason,
      suggestion: a.suggestion
    }))
  };
}

function buildPhdRewriteResult(ev, paragraphIndex = null) {
  if (!ev || !ev.refinedVersion || !Array.isArray(ev.refinedVersion.paragraphs) || !ev.refinedVersion.paragraphs.length) {
    return {
      hasEssay: false,
      message: 'Chưa có bài viết trong khung soạn thảo để biên tập theo PhD Academic Style.'
    };
  }

  const allParas = ev.refinedVersion.paragraphs.map((p) => ({
    paragraphIndex: p.paragraphIndex,
    text: (p.segments || []).map((s) => s.text).join(''),
    originalText: ev.paragraphs?.[p.paragraphIndex]?.text || ''
  }));

  let selected = allParas;
  if (Number.isInteger(paragraphIndex) && paragraphIndex >= 1 && paragraphIndex <= allParas.length) {
    selected = [allParas[paragraphIndex - 1]];
  }

  return {
    hasEssay: true,
    style: 'PhD Academic Writing Style',
    paragraphs: selected,
    fullRewrittenText: selected.map((p) => p.text).join('\n\n'),
    keyChanges: (ev.refinedVersion.keyChanges || []).slice(0, 10)
  };
}

function buildSystemInstructions(agentConfig, ctx) {
  const langRule =
    agentConfig.language === 'en'
      ? 'Respond completely in crisp, natural academic English.'
      : agentConfig.language === 'bilingual'
        ? 'Respond bilingually: concise Vietnamese explanation paired with high-band English academic phrasing and examples.'
        : 'Trả lời bằng tiếng Việt rõ ràng, mạch lạc, sắc bén; giữ nguyên các câu/cụm tiếng Anh ví dụ, trích dẫn từ bài viết và bản sửa tiếng Anh.';

  const taskLabel = ctx.taskType === 'task1' ? 'IELTS Writing Task 1 (Academic)' : 'IELTS Writing Task 2';
  const wordCount = (ctx.essayText.trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
  const task1Obj = ctx.taskType === 'task1' ? findTask1PromptByIdOrText(ctx.promptId, ctx.prompt) : null;

  return [
    `Bạn đang vận hành với danh tính AI Agent: "${agentConfig.name}" (${agentConfig.role || 'IELTS Writing Agent'}).`,
    '',
    '### Chỉ dẫn cốt lõi của Agent',
    agentConfig.instructions,
    '',
    '### Quy chuẩn trình bày & hành vi',
    `- ${langRule}`,
    '- Phong cách gọn gàng, thực tế, không dùng văn mẫu sáo rỗng, không dùng emoji trang trí.',
    '- Khi có công cụ phù hợp với yêu cầu của người dùng, hãy chủ động gọi công cụ trước khi trả lời để số liệu, trích dẫn lỗi và gợi ý nâng cấp bám sát 100% bài viết thực tế.',
    '- Khi người dùng yêu cầu viết lại/chỉnh sửa một đoạn hoặc cả bài để đưa vào khung viết, hãy gọi công cụ `propose_editor_edit` (nếu được bật) để giao diện hiển thị nút "Áp dụng vào khung viết".',
    '- Nếu người dùng chưa nhập bài viết mà hỏi phân tích bài, hãy thông báo ngắn gọn và đề xuất lập dàn ý hoặc viết đoạn mở bài mẫu.',
    '',
    '### Ngữ cảnh bài làm hiện tại trên web',
    `- Loại bài: ${taskLabel}`,
    `- Đề bài: ${ctx.prompt || '(Chưa chọn đề bài)'}`,
    task1Obj?.groundTruth?.factsSummary ? `- Dữ liệu chuẩn Task 1 để đối chiếu: ${task1Obj.groundTruth.factsSummary}` : '',
    `- Số từ hiện tại trong khung viết: ${wordCount} từ`,
    ctx.latestScores && Number.isFinite(Number(ctx.latestScores.overall))
      ? `- Điểm lần chấm gần nhất: Overall ${Number(ctx.latestScores.overall).toFixed(1)} (TA/TR ${Number(ctx.latestScores.taskAchievement || 0).toFixed(1)}, CC ${Number(ctx.latestScores.coherenceCohesion || 0).toFixed(1)}, LR ${Number(ctx.latestScores.lexicalResource || 0).toFixed(1)}, GRA ${Number(ctx.latestScores.grammaticalRange || 0).toFixed(1)})`
      : '- Trạng thái chấm: Chưa chấm hoặc đã chỉnh sửa mới.',
    ctx.essayText.trim()
      ? `\n--- BÀI VIẾT HIỆN TẠI TRONG KHUNG SOẠN THẢO ---\n${ctx.essayText.trim()}\n--- HẾT BÀI VIẾT ---`
      : '- Khung soạn thảo hiện đang trống.'
  ]
    .filter(Boolean)
    .join('\n');
}

function buildToolSet({ aiMod, z, agentConfig, ctx, onSideEffect }) {
  const { tool } = aiMod;
  const enabled = new Set(agentConfig.enabledTools);
  let cachedEval = null;
  const getEval = () => {
    if (!cachedEval) cachedEval = runEvaluationSnapshot(ctx);
    return cachedEval;
  };

  const allTools = {};

  if (enabled.has('evaluate_essay')) {
    allTools.evaluate_essay = tool({
      description:
        'Chấm bài viết tiếng Anh hiện tại theo 4 tiêu chí IELTS Public Band Descriptors (0.0–9.0), trả về điểm Overall, 4 tiêu chí, phạt cứng, điểm mạnh, điểm yếu và định hướng cải thiện.',
      inputSchema: z.object({
        syncDashboard: z
          .boolean()
          .optional()
          .describe('Có đồng bộ điểm mới lên bảng vòng điểm phía trên hay không (mặc định true).')
      }),
      execute: async ({ syncDashboard = true }) => {
        const ev = getEval();
        if (ev && syncDashboard && onSideEffect) {
          onSideEffect({ type: 'evaluation-sync', evaluation: ev });
        }
        return compactEvaluationForModel(ev);
      }
    });
  }

  if (enabled.has('generate_outline')) {
    allTools.generate_outline = tool({
      description:
        'Lập dàn ý chuẩn khảo thí IELTS (Task 1 gồm Paraphrase, Overview và chiến lược nhóm số liệu/quy trình; Task 2 gồm Thesis, 2 Body có lập luận + hedging và Conclusion).',
      inputSchema: z.object({
        focusNote: z
          .string()
          .optional()
          .describe('Trọng tâm hoặc lập trường cụ thể mà người dùng muốn nhấn mạnh trong dàn ý.')
      }),
      execute: async ({ focusNote }) => executeGenerateOutline(ctx, focusNote || '')
    });
  }

  if (enabled.has('explain_errors')) {
    allTools.explain_errors = tool({
      description:
        'Bóc tách các lỗi ngữ pháp, từ vựng, liên kết hoặc đáp ứng đề bài từ bài viết hiện tại (gồm câu gốc, phân loại lỗi, lý do mất điểm và cách sửa tự nhiên).',
      inputSchema: z.object({
        criterion: z
          .enum(['all', 'task', 'cohesion', 'lexical', 'grammar'])
          .optional()
          .describe('Nhóm tiêu chí cần lọc (mặc định all).')
      }),
      execute: async ({ criterion = 'all' }) => {
        const ev = getEval();
        if (!ev) {
          return { hasEssay: false, message: 'Khung soạn thảo đang trống, chưa có lỗi để bóc tách.' };
        }
        const filtered =
          criterion === 'all' ? ev.annotations : ev.annotations.filter((a) => a.criterion === criterion);
        return {
          hasEssay: true,
          criterion,
          totalErrors: filtered.length,
          annotations: filtered.slice(0, 12).map((a) => ({
            criterion: a.criterion,
            severity: a.severity,
            categoryLabel: a.categoryLabel,
            sentenceText: a.sentenceText,
            spanText: a.spanText,
            reason: a.reason,
            suggestion: a.suggestion
          })),
          taskIssues: criterion === 'all' || criterion === 'task' ? ev.criteria?.task?.issues || [] : []
        };
      }
    });
  }

  if (enabled.has('upgrade_vocabulary')) {
    allTools.upgrade_vocabulary = tool({
      description:
        'Tìm các từ/cụm từ cần nâng cấp trong bài viết hiện tại, trích dẫn bằng chứng câu gốc và nêu rõ lý do học thuật nên dùng từ thay thế.',
      inputSchema: z.object({
        maxItems: z.number().int().min(1).max(12).optional().describe('Số lượng gợi ý tối đa (mặc định 8).')
      }),
      execute: async ({ maxItems = 8 }) => {
        const ev = getEval();
        if (!ev) {
          return { hasEssay: false, message: 'Khung soạn thảo đang trống, chưa có câu gốc để nâng cấp từ vựng.' };
        }
        const upgrades = (ev.criteria?.lexical?.wordUpgrades || []).slice(0, maxItems);
        return {
          hasEssay: true,
          lexicalScore: ev.scores.lexicalResource,
          count: upgrades.length,
          upgrades
        };
      }
    });
  }

  if (enabled.has('rewrite_phd_style')) {
    allTools.rewrite_phd_style = tool({
      description:
        'Biên tập lại một đoạn cụ thể hoặc toàn bộ bài viết sang văn phong PhD Academic Writing Style dựa trên chính lập luận và số liệu gốc.',
      inputSchema: z.object({
        paragraphNumber: z
          .number()
          .int()
          .min(1)
          .max(12)
          .optional()
          .describe('Số thứ tự đoạn cần viết lại (1 là đoạn đầu). Bỏ trống để biên tập toàn bài.')
      }),
      execute: async ({ paragraphNumber }) => {
        const ev = getEval();
        return buildPhdRewriteResult(ev, paragraphNumber || null);
      }
    });
  }

  if (enabled.has('propose_editor_edit')) {
    allTools.propose_editor_edit = tool({
      description:
        'Gửi đề xuất chỉnh sửa trực tiếp vào khung viết bài bên trái để người dùng xem trước và nhấn 1 nút "Áp dụng vào khung viết". Luôn giữ nguyên ý định lập luận của người học.',
      inputSchema: z.object({
        mode: z
          .enum(['replace_snippet', 'replace_essay', 'append_paragraph'])
          .describe(
            'replace_snippet: thay thế đúng đoạn targetText trong bài; replace_essay: cập nhật toàn bộ nội dung khung viết; append_paragraph: chèn thêm đoạn mới vào cuối bài.'
          ),
        title: z.string().describe('Tiêu đề ngắn gọn cho đề xuất chỉnh sửa (ví dụ: Nâng cấp đoạn Mở bài theo PhD Style).'),
        targetText: z
          .string()
          .optional()
          .describe('Đoạn văn bản gốc khớp chính xác trong bài viết (bắt buộc khi mode = replace_snippet).'),
        newText: z.string().describe('Nội dung tiếng Anh mới đề xuất đưa vào khung viết.'),
        rationale: z.string().describe('Giải thích ngắn gọn lý do chỉnh sửa và tác động lên điểm IELTS.')
      }),
      execute: async ({ mode, title, targetText, newText, rationale }) => {
        const proposal = {
          id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          mode,
          title: String(title || 'Đề xuất chỉnh sửa bài viết').trim(),
          targetText: String(targetText || ''),
          newText: String(newText || '').trim(),
          rationale: String(rationale || '').trim()
        };
        if (onSideEffect) {
          onSideEffect({ type: 'editor-proposal', proposal });
        }
        return {
          status: 'proposed_to_user',
          proposalId: proposal.id,
          mode: proposal.mode,
          title: proposal.title
        };
      }
    });
  }

  return allTools;
}

function summarizeToolResult(toolName, output) {
  if (!output || typeof output !== 'object') return 'Đã hoàn thành';
  if (output.hasEssay === false) return 'Khung viết đang trống';
  if (toolName === 'evaluate_essay' && output.scores) {
    return `Overall ${Number(output.scores.overall).toFixed(1)} · ${output.errorCount || 0} lỗi`;
  }
  if (toolName === 'generate_outline') {
    return `${(output.sections || []).length} phần · ${output.recommendedWords || ''}`.trim();
  }
  if (toolName === 'explain_errors') {
    return `${output.totalErrors || 0} lỗi được trích xuất`;
  }
  if (toolName === 'upgrade_vocabulary') {
    return `${output.count || 0} gợi ý nâng cấp từ`;
  }
  if (toolName === 'rewrite_phd_style') {
    return `${(output.paragraphs || []).length} đoạn PhD Style`;
  }
  if (toolName === 'propose_editor_edit') {
    return output.title || 'Đã tạo thẻ áp dụng vào khung viết';
  }
  return 'Đã hoàn thành';
}

function formatLocalFallbackReason(err) {
  const msg = String(err?.message || '').toLowerCase();
  const status = Number(err?.statusCode || err?.status || 0);
  if (status === 402 || msg.includes('insufficient_funds') || msg.includes('credit') || msg.includes('quota')) {
    return 'AI Gateway chưa có credit hoạt động — đang chạy Agent cục bộ miễn phí.';
  }
  if (status === 403 || msg.includes('customer_verification')) {
    return 'AI Gateway cần xác minh thanh toán trên Vercel — đang chạy Agent cục bộ miễn phí.';
  }
  if (status === 401 || msg.includes('authentication') || msg.includes('api key') || msg.includes('oidc')) {
    return 'Chưa gắn AI Gateway OIDC / API Key — đang chạy Agent cục bộ miễn phí.';
  }
  return 'Tạm chuyển sang Agent cục bộ miễn phí (AI Gateway chưa sẵn sàng).';
}

/**
 * Deterministic multi-tool Local Agent fallback so the web Agent Tab, Custom Agents,
 * Tool Traces, and 1-click Editor Proposals work cleanly even with zero API keys / credits.
 */
async function runLocalFallbackAgent({ agentConfig, ctx, messages, emit, fallbackReason }) {
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const q = lastUserMsg.toLowerCase();
  const enabled = new Set(agentConfig.enabledTools);
  const hasEssay = Boolean(ctx.essayText && ctx.essayText.trim());
  const isEn = agentConfig.language === 'en';

  emit({
    type: 'meta',
    mode: 'local-fallback',
    model: agentConfig.model,
    agentName: agentConfig.name,
    notice: fallbackReason || 'Chế độ cục bộ miễn phí · Tự động nâng cấp khi kích hoạt Vercel AI Gateway'
  });

  const wantsOutline = /(dàn ý|outline|plan|brainstorm|ý tưởng|mở bài|overview|bố cục|viết mẫu|khởi đầu)/i.test(q);
  const wantsPhd = /(phd|viết lại|rewrite|biên tập|nâng cấp cả bài|chỉnh sửa toàn bài|sửa lại bài|nâng band đoạn|hedging)/i.test(q);
  const wantsVocab = /(từ vựng|vocab|collocation|paraphrase|lý do.*từ|nên dùng từ|word|lexical)/i.test(q);
  const wantsErrors = /(lỗi|error|mistake|grammar|ngữ pháp|sai ở đâu|mất điểm|chỉ lỗi|sửa lỗi)/i.test(q);
  const wantsApply = /(áp dụng|chèn vào|đưa vào khung|sửa trực tiếp|replace|apply|insert|đề xuất sửa)/i.test(q);
  const wantsGrade = /(chấm|score|band|đánh giá|điểm yếu|nhận xét|check bài|kiểm tra)/i.test(q);

  const sections = [];

  if (agentConfig.role) {
    sections.push(
      isEn
        ? `**${agentConfig.name}** — ${agentConfig.role}`
        : `**${agentConfig.name}** (${agentConfig.role})`
    );
  }

  // Case 1: Empty essay OR explicit outline request
  if ((wantsOutline || !hasEssay) && enabled.has('generate_outline')) {
    emit({ type: 'tool-call', toolName: 'generate_outline', label: getToolLabel('generate_outline') });
    const outline = executeGenerateOutline(ctx, lastUserMsg);
    emit({
      type: 'tool-result',
      toolName: 'generate_outline',
      label: getToolLabel('generate_outline'),
      summary: summarizeToolResult('generate_outline', outline)
    });

    if (!hasEssay && !wantsOutline) {
      sections.push(
        isEn
          ? 'The essay editor on the left is currently empty, so I prepared a task-aligned IELTS outline for your current prompt first:'
          : 'Khung viết bên trái hiện đang trống nên mình lập trước **dàn ý chuẩn khảo thí** bám sát đề bài hiện tại để bạn bắt đầu ngay:'
      );
    }

    sections.push(
      `### Dàn ý gợi ý (${ctx.taskType === 'task1' ? 'Task 1 Academic' : `Task 2 · ${outline.questionType}`})`,
      ...outline.sections.map((s) => `- **${s.part}:** ${s.goal}`)
    );

    if (outline.groundTruthFacts) {
      sections.push(`> **Dữ liệu gốc cần đối chiếu:** ${outline.groundTruthFacts}`);
    }
    if (outline.academicChecklist) {
      sections.push('**Lưu ý ăn điểm khảo thí:**', ...outline.academicChecklist.map((c) => `- ${c}`));
    }

    if ((wantsApply || !hasEssay) && enabled.has('propose_editor_edit') && outline.sampleStarter) {
      const proposal = {
        id: `prop_${Date.now()}_ov`,
        mode: hasEssay ? 'append_paragraph' : 'replace_essay',
        title: 'Chèn câu Overview mẫu vào khung viết',
        targetText: '',
        newText: outline.sampleStarter,
        rationale: 'Câu Overview chuẩn Task 1 nêu rõ xu hướng tổng thể mà không liệt kê số liệu vụn.'
      };
      emit({ type: 'tool-call', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit') });
      emit({
        type: 'tool-result',
        toolName: 'propose_editor_edit',
        label: getToolLabel('propose_editor_edit'),
        summary: proposal.title
      });
      emit({ type: 'editor-proposal', proposal });
    }
  }

  let ev = null;
  if (hasEssay) {
    // Evaluate when requested or when needed by downstream tools
    const shouldEval =
      wantsGrade ||
      (!wantsOutline && !wantsPhd && !wantsVocab && !wantsErrors) ||
      (!enabled.has('explain_errors') && !enabled.has('upgrade_vocabulary') && !enabled.has('rewrite_phd_style'));

    if (shouldEval && enabled.has('evaluate_essay')) {
      emit({ type: 'tool-call', toolName: 'evaluate_essay', label: getToolLabel('evaluate_essay') });
      ev = runEvaluationSnapshot(ctx);
      const compact = compactEvaluationForModel(ev);
      emit({
        type: 'tool-result',
        toolName: 'evaluate_essay',
        label: getToolLabel('evaluate_essay'),
        summary: summarizeToolResult('evaluate_essay', compact)
      });
      if (ev) {
        emit({ type: 'evaluation-sync', evaluation: ev });
        const taskLabel = ev.meta.taskType === 'task1' ? 'Task Achievement' : 'Task Response';
        sections.push(
          `### Chẩn đoán nhanh: **Band ${Number(ev.scores.overall).toFixed(1)} / 9.0** (${ev.meta.wordCount} từ)`,
          `- ${taskLabel}: **${Number(ev.scores.taskAchievement).toFixed(1)}** · CC: **${Number(ev.scores.coherenceCohesion).toFixed(1)}** · LR: **${Number(ev.scores.lexicalResource).toFixed(1)}** · GRA: **${Number(ev.scores.grammaticalRange).toFixed(1)}**`
        );
        if (ev.scores.ceilingCapApplied && ev.scores.ceilingCapReason) {
          sections.push(`> **Giới hạn trần điểm:** ${ev.scores.ceilingCapReason}`);
        }
        if ((ev.executiveSummary?.weaknesses || []).length) {
          sections.push(
            '**Điểm yếu đang kéo tụt band:**',
            ...ev.executiveSummary.weaknesses.map((w) => `- ${w}`)
          );
        }
        if ((ev.executiveSummary?.improvements || []).length) {
          sections.push(
            '**Nên cải thiện (gắn trực tiếp với điểm yếu):**',
            ...ev.executiveSummary.improvements.map((im) => `- **${im.relatedTo}:** ${im.action}`)
          );
        }
      }
    }

    if (wantsErrors && enabled.has('explain_errors')) {
      emit({ type: 'tool-call', toolName: 'explain_errors', label: getToolLabel('explain_errors') });
      if (!ev) ev = runEvaluationSnapshot(ctx);
      const anns = ev?.annotations || [];
      emit({
        type: 'tool-result',
        toolName: 'explain_errors',
        label: getToolLabel('explain_errors'),
        summary: `${anns.length} lỗi được trích xuất`
      });
      if (anns.length) {
        sections.push(
          `### Bóc tách lỗi trực tiếp (${anns.length} lỗi)`,
          ...anns.slice(0, 6).map(
            (a, i) =>
              `${i + 1}. **[${a.categoryLabel}]** \`${a.spanText}\` → \`${a.suggestion}\`\n   - Lý do mất điểm: ${a.reason}`
          )
        );
        const firstFixable = anns.find((a) => !a.isInstruction && !a.mergeWithPrevious && ctx.essayText.includes(a.spanText));
        if (firstFixable && wantsApply && enabled.has('propose_editor_edit')) {
          const proposal = {
            id: `prop_${Date.now()}_fix`,
            mode: 'replace_snippet',
            title: `Sửa lỗi: ${firstFixable.categoryLabel}`,
            targetText: firstFixable.spanText,
            newText: firstFixable.suggestion,
            rationale: firstFixable.reason
          };
          emit({ type: 'tool-call', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit') });
          emit({ type: 'tool-result', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit'), summary: proposal.title });
          emit({ type: 'editor-proposal', proposal });
        }
      } else {
        sections.push('Không phát hiện lỗi câu/từ trực tiếp nào nổi bật. Bạn có thể chuyển sang nâng cấp collocation hoặc biên tập PhD Academic Style.');
      }
    }

    if (wantsVocab && enabled.has('upgrade_vocabulary')) {
      emit({ type: 'tool-call', toolName: 'upgrade_vocabulary', label: getToolLabel('upgrade_vocabulary') });
      if (!ev) ev = runEvaluationSnapshot(ctx);
      const upgrades = ev?.criteria?.lexical?.wordUpgrades || [];
      emit({
        type: 'tool-result',
        toolName: 'upgrade_vocabulary',
        label: getToolLabel('upgrade_vocabulary'),
        summary: `${upgrades.length} gợi ý nâng cấp từ`
      });
      if (upgrades.length) {
        sections.push(
          `### Gợi ý nâng cấp từ vựng & Lý do nên dùng từ này (${upgrades.length})`,
          ...upgrades.slice(0, 6).map(
            (u, i) =>
              `${i + 1}. \`${u.original}\` → **${u.upgrade}** (${u.bandImpact || 'Nâng LR'})\n   - Câu gốc: “${u.sentence}”\n   - Lý do nên dùng từ này: ${u.whyUse}`
          )
        );
        const firstUp = upgrades.find((u) => !u.isMultiOption && u.original && ctx.essayText.includes(u.original));
        if (firstUp && enabled.has('propose_editor_edit')) {
          const proposal = {
            id: `prop_${Date.now()}_lex`,
            mode: 'replace_snippet',
            title: `Nâng cấp từ vựng: ${firstUp.original} → ${firstUp.upgrade}`,
            targetText: firstUp.original,
            newText: firstUp.upgrade,
            rationale: firstUp.whyUse
          };
          emit({ type: 'tool-call', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit') });
          emit({ type: 'tool-result', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit'), summary: proposal.title });
          emit({ type: 'editor-proposal', proposal });
        }
      } else {
        sections.push('Vốn từ hiện tại chưa phát hiện cụm từ phổ thông cần thay thế gấp; bạn có thể yêu cầu biên tập PhD Academic Style để nâng độ tinh tế học thuật.');
      }
    }

    if ((wantsPhd || (wantsApply && !wantsErrors && !wantsVocab)) && enabled.has('rewrite_phd_style')) {
      emit({ type: 'tool-call', toolName: 'rewrite_phd_style', label: getToolLabel('rewrite_phd_style') });
      if (!ev) ev = runEvaluationSnapshot(ctx);
      const phd = buildPhdRewriteResult(ev, null);
      emit({
        type: 'tool-result',
        toolName: 'rewrite_phd_style',
        label: getToolLabel('rewrite_phd_style'),
        summary: summarizeToolResult('rewrite_phd_style', phd)
      });

      if (phd.hasEssay) {
        sections.push(
          '### Bản biên tập theo PhD Academic Writing Style',
          ...phd.paragraphs.slice(0, 2).map((p) => `> ${p.text}`),
          phd.paragraphs.length > 2 ? `*(Hiển thị 2 đoạn đầu — toàn bộ ${phd.paragraphs.length} đoạn đã sẵn sàng trong thẻ Áp dụng phía dưới.)*` : ''
        );
        if ((phd.keyChanges || []).length) {
          sections.push(
            '**Lý do chọn từ & cấu trúc học thuật:**',
            ...phd.keyChanges.slice(0, 5).map(
              (ch) => `- \`${ch.original}\` → **${ch.replacement}**: ${ch.whyUse || ch.reason}`
            )
          );
        }
        if (enabled.has('propose_editor_edit') && phd.fullRewrittenText) {
          const proposal = {
            id: `prop_${Date.now()}_phd`,
            mode: 'replace_essay',
            title: 'Áp dụng bản biên tập PhD Academic Style vào khung viết',
            targetText: '',
            newText: phd.fullRewrittenText,
            rationale:
              'Nâng cấp trực tiếp trên ý tưởng & số liệu gốc của bài viết theo văn phong học thuật bậc Tiến sĩ (danh từ hóa, collocation chuyên sâu, hedging).'
          };
          emit({ type: 'tool-call', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit') });
          emit({ type: 'tool-result', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit'), summary: proposal.title });
          emit({ type: 'editor-proposal', proposal });
        }
      }
    }
  }

  if (!sections.length) {
    sections.push(
      `Tôi là **${agentConfig.name}**. Bạn có thể chọn đề bài, nhập bài viết ở cột trái rồi yêu cầu tôi lập dàn ý, chấm điểm 4 tiêu chí, bóc tách lỗi, giải thích lý do chọn từ hoặc biên tập theo PhD Academic Style.`
    );
  }

  const finalText = sections.filter(Boolean).join('\n\n');
  // Emit smoothly in small readable chunks
  const chunkSize = 180;
  for (let i = 0; i < finalText.length; i += chunkSize) {
    emit({ type: 'text-delta', text: finalText.slice(i, i + chunkSize) });
  }
  emit({ type: 'done', mode: 'local-fallback', model: agentConfig.model });
}

/**
 * Executes an AI Agent turn via Vercel AI SDK v7 ToolLoopAgent + AI Gateway,
 * with automatic zero-crash fallback to Local Coach Agent if AI Gateway credentials/credits
 * are not yet active.
 */
async function runAgentStream({ agent: rawAgent, context: rawContext, messages: rawMessages, emit }) {
  const agentConfig = sanitizeAgentConfig(rawAgent);
  const ctx = sanitizeContext(rawContext);
  const messages = sanitizeMessages(rawMessages);

  if (!messages.length) {
    emit({ type: 'error', message: 'Vui lòng nhập nội dung yêu cầu cho AI Agent.' });
    return;
  }

  const authStatus = getGatewayAuthStatus();
  if (!authStatus.configured) {
    await runLocalFallbackAgent({
      agentConfig,
      ctx,
      messages,
      emit,
      fallbackReason: 'Đang chạy Agent cục bộ miễn phí · Tự động kết nối Vercel AI Gateway khi triển khai có OIDC/API Key'
    });
    return;
  }

  let emittedAnyText = false;
  let emittedMeta = false;

  try {
    const aiMod = await import('ai');
    const zodMod = await import('zod');
    const z = zodMod.z || zodMod.default;
    const { ToolLoopAgent, isStepCount } = aiMod;

    const sideEffects = [];
    const tools = buildToolSet({
      aiMod,
      z,
      agentConfig,
      ctx,
      onSideEffect: (evt) => {
        sideEffects.push(evt);
        emit(evt);
      }
    });

    const instructions = buildSystemInstructions(agentConfig, ctx);

    let streamError = null;
    const loopAgent = new ToolLoopAgent({
      model: agentConfig.model,
      instructions,
      tools,
      stopWhen: isStepCount(6),
      onError: ({ error }) => {
        streamError = error;
      }
    });

    const streamResult = await loopAgent.stream({ messages });

    for await (const part of streamResult.stream) {
      if (part.type === 'text-delta' && part.text) {
        if (!emittedMeta) {
          emittedMeta = true;
          emit({
            type: 'meta',
            mode: 'gateway',
            model: agentConfig.model,
            agentName: agentConfig.name,
            notice: `${AVAILABLE_MODELS.find((m) => m.id === agentConfig.model)?.label || agentConfig.model} · Vercel AI Gateway`
          });
        }
        emittedAnyText = true;
        emit({ type: 'text-delta', text: part.text });
      } else if (part.type === 'tool-call') {
        if (!emittedMeta) {
          emittedMeta = true;
          emit({
            type: 'meta',
            mode: 'gateway',
            model: agentConfig.model,
            agentName: agentConfig.name,
            notice: `${AVAILABLE_MODELS.find((m) => m.id === agentConfig.model)?.label || agentConfig.model} · Vercel AI Gateway`
          });
        }
        emit({
          type: 'tool-call',
          toolName: part.toolName,
          label: getToolLabel(part.toolName)
        });
      } else if (part.type === 'tool-result') {
        emit({
          type: 'tool-result',
          toolName: part.toolName,
          label: getToolLabel(part.toolName),
          summary: summarizeToolResult(part.toolName, part.output)
        });
      } else if (part.type === 'error') {
        throw part.error || streamError || new Error('AI Gateway stream error');
      }
    }

    if (streamError && !emittedAnyText) {
      throw streamError;
    }

    if (!emittedAnyText && sideEffects.length === 0) {
      throw new Error('Empty response from AI Gateway');
    }

    emit({ type: 'done', mode: 'gateway', model: agentConfig.model });
  } catch (err) {
    if (!emittedAnyText) {
      await runLocalFallbackAgent({
        agentConfig,
        ctx,
        messages,
        emit,
        fallbackReason: formatLocalFallbackReason(err)
      });
    } else {
      emit({
        type: 'done',
        mode: 'gateway',
        model: agentConfig.model
      });
    }
  }
}

function getAgentCatalogPayload() {
  return {
    models: AVAILABLE_MODELS,
    defaultModel: DEFAULT_MODEL_ID,
    tools: AVAILABLE_TOOLS,
    defaultAgents: DEFAULT_AGENTS,
    gateway: getGatewayAuthStatus()
  };
}

module.exports = {
  AVAILABLE_MODELS,
  AVAILABLE_TOOLS,
  DEFAULT_AGENTS,
  DEFAULT_MODEL_ID,
  getGatewayAuthStatus,
  getAgentCatalogPayload,
  sanitizeAgentConfig,
  executeGenerateOutline,
  runAgentStream
};
