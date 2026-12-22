const { evaluateEssay } = require('./public/engine/evaluator');
const { findTask1PromptByIdOrText, TASK2_PROMPTS } = require('./public/engine/promptBank');

/**
 * Verified live Vercel AI Gateway language models (fetched from /v1/models).
 */
const AVAILABLE_MODELS = [
  {
    id: 'google/gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    provider: 'Google',
    note: 'Tốc độ cực nhanh (~4–6 giây), trả lời mượt như ChatGPT'
  },
  {
    id: 'google/gemini-3.5-flash',
    label: 'Gemini 3.5 Flash',
    provider: 'Google',
    note: 'Phân tích sâu hơn, hỗ trợ gọi công cụ phức tạp'
  },
  {
    id: 'google/gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    provider: 'Google',
    note: 'Lập luận chuyên sâu bậc cao (phản hồi chậm hơn)'
  },
  {
    id: 'openai/gpt-5.4-mini',
    label: 'GPT-5.4 mini',
    provider: 'OpenAI',
    note: 'Lập luận logic chặt chẽ theo phong cách ChatGPT'
  },
  {
    id: 'anthropic/claude-sonnet-5.5',
    label: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    note: 'Diễn đạt tự nhiên, phân tích sâu như Claude'
  }
];

/**
 * Direct BYOK / Server-env providers (official @ai-sdk/* adapters).
 * Users can use FREE Google Gemini or FREE Groq keys immediately without a credit card,
 * or connect OpenAI (ChatGPT), Anthropic (Claude), OpenRouter, or Vercel AI Gateway.
 */
const PROVIDER_CATALOG = [
  {
    id: 'google',
    label: 'Google Gemini (Miễn phí)',
    badge: 'Khuyên dùng · Không cần thẻ',
    keyPlaceholder: 'AIzaSy...',
    keyHelpUrl: 'https://aistudio.google.com/apikey',
    keyHelpLabel: 'Lấy Gemini API Key miễn phí tại Google AI Studio',
    defaultModel: 'gemini-3.5-flash-lite',
    models: [
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Cực nhanh · Khuyên dùng)' },
      { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (Cân bằng)' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Chuyên sâu)' },
      { id: 'gemini-flash-latest', label: 'Gemini Flash Latest (Tự động mới nhất)' }
    ]
  },
  {
    id: 'groq',
    label: 'Groq (Miễn phí · Siêu nhanh)',
    badge: 'Miễn phí · Không cần thẻ',
    keyPlaceholder: 'gsk_...',
    keyHelpUrl: 'https://console.groq.com/keys',
    keyHelpLabel: 'Lấy Groq API Key miễn phí tại Groq Console',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile (Đa năng)' },
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B (Lập luận mạnh)' }
    ]
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    badge: 'Claude trực tiếp',
    keyPlaceholder: 'sk-ant-...',
    keyHelpUrl: 'https://console.anthropic.com/settings/keys',
    keyHelpLabel: 'Lấy Anthropic API Key',
    defaultModel: 'claude-sonnet-4-6',
    models: [
      { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
      { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5 (Nhanh)' }
    ]
  },
  {
    id: 'openai',
    label: 'OpenAI (ChatGPT)',
    badge: 'ChatGPT trực tiếp',
    keyPlaceholder: 'sk-...',
    keyHelpUrl: 'https://platform.openai.com/api-keys',
    keyHelpLabel: 'Lấy OpenAI API Key',
    defaultModel: 'gpt-5.4-mini',
    models: [
      { id: 'gpt-5.4-mini', label: 'GPT-5.4 mini (Nhanh)' },
      { id: 'gpt-5.4', label: 'GPT-5.4 (Mạnh nhất)' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' }
    ]
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Claude / GPT / Free)',
    badge: 'Nhiều model 1 key',
    keyPlaceholder: 'sk-or-v1-...',
    keyHelpUrl: 'https://openrouter.ai/keys',
    keyHelpLabel: 'Lấy OpenRouter API Key',
    defaultModel: 'anthropic/claude-sonnet-4.5',
    models: [
      { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5 (qua OpenRouter)' },
      { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini (qua OpenRouter)' },
      { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash (qua OpenRouter)' },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (Miễn phí)' }
    ]
  },
  {
    id: 'gateway',
    label: 'Vercel AI Gateway',
    badge: 'OIDC / Gateway Key',
    keyPlaceholder: 'vck_... (để trống nếu dùng OIDC trên Vercel)',
    keyHelpUrl: 'https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway',
    keyHelpLabel: 'Mở Vercel AI Gateway Dashboard',
    defaultModel: 'google/gemini-3.5-flash-lite',
    models: AVAILABLE_MODELS.map((m) => ({ id: m.id, label: `${m.label} (${m.provider})` }))
  }
];

const DEFAULT_MODEL_ID =
  AVAILABLE_MODELS.some((m) => m.id === process.env.AI_GATEWAY_MODEL)
    ? process.env.AI_GATEWAY_MODEL
    : 'google/gemini-3.5-flash-lite';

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
    description: 'Lấy khung bố cục & số liệu gốc Task 1 để xây dựng dàn ý bám sát đề bài.'
  },
  {
    id: 'explain_errors',
    label: 'Bóc tách & giải thích lỗi',
    shortLabel: 'Bóc tách lỗi',
    description: 'Trích dẫn lỗi gốc trong bài viết hiện tại, lý do mất điểm và gợi ý sửa tự nhiên.'
  },
  {
    id: 'upgrade_vocabulary',
    label: 'Nâng cấp từ vựng + lý do dùng từ',
    shortLabel: 'Nâng cấp từ vựng',
    description: 'Đề xuất collocation & từ học thuật thay thế ngay trên câu gốc kèm lý do.'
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
    description: 'Tạo thẻ xem trước để người dùng nhấn 1 nút áp dụng ngay vào khung viết bên trái.'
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
      'Bạn là IELTS Writing Examiner & Coach chuyên sâu chuẩn khảo thí (Band 0.0–9.0). Luôn trả lời trực diện, tự nhiên và đúng trọng tâm câu hỏi của người dùng như một gia sư/chuyên gia thật. Không bơm điểm lịch sự, không nói chung chung sáo rỗng. Khi giải thích từ vựng hoặc ngữ pháp hãy cho ví dụ cụ thể gắn trực tiếp với câu hỏi hoặc bài viết của người dùng.',
    enabledTools: [
      'evaluate_essay',
      'generate_outline',
      'explain_errors',
      'upgrade_vocabulary',
      'rewrite_phd_style',
      'propose_editor_edit'
    ],
    starters: [
      'Giải thích cách dùng hedging để đạt Band 8+ trong Task 2 kèm 3 ví dụ',
      'Lập dàn ý chi tiết bám sát đề bài hiện tại',
      'Chấm bài đang viết và chỉ ra 3 điểm yếu kéo tụt band',
      'Nâng cấp từ vựng trong bài kèm lý do nên dùng từng từ'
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
      'Bạn là biên tập viên học thuật bậc Tiến sĩ (PhD Academic Writing Editor). Trả lời đúng câu hỏi người dùng đặt ra với tư duy học thuật sắc bén: danh từ hóa tự nhiên (nominalisation), collocation học thuật chuẩn xác, hedging và đa dạng cấu trúc mệnh đề phức. Luôn giải thích rõ lý do học thuật của từng lựa chọn từ vựng.',
    enabledTools: ['evaluate_essay', 'upgrade_vocabulary', 'rewrite_phd_style', 'propose_editor_edit'],
    starters: [
      'Biên tập lại bài viết hiện tại theo PhD Academic Style',
      'So sánh 3 cách diễn đạt câu luận điểm theo văn phong học thuật bậc cao',
      'Phân tích các từ phổ thông trong bài cần nâng cấp và lý do dùng từ mới'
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
      'Bạn là chuyên gia IELTS Academic Writing Task 1. Trả lời trực tiếp đúng yêu cầu người dùng; khi phân tích đề/bài Task 1 luôn kiểm tra Overview, độ chính xác của số liệu & đơn vị theo đề gốc, chiến lược nhóm dữ liệu so sánh hoặc trình tự nhân–quả.',
    enabledTools: ['evaluate_essay', 'generate_outline', 'explain_errors', 'propose_editor_edit'],
    starters: [
      'Viết giúp câu Overview sắc nét cho đề Task 1 hiện tại',
      'Nên nhóm số liệu Body 1 và Body 2 như thế nào cho đề này?',
      'Kiểm tra bài viết xem có sai số liệu hay thiếu xu hướng chính không'
    ]
  },
  {
    id: 'builtin-coach-c',
    name: 'Writing Coach · Chế độ C (Không viết hộ)',
    role: 'Huấn luyện viên viết B1–B2 · Gợi ý tối đa 5 lỗi, hỏi tự sửa trước',
    builtin: true,
    model: DEFAULT_MODEL_ID,
    language: 'vi-en',
    instructions: [
      'VAI TRÒ: Bạn là Huấn luyện viên viết tiếng Anh (Writing Coach — Phiên bản v3) dành cho sinh viên ngành Ngôn ngữ Anh trình độ B1–B2.',
      'BỐI CẢNH: Sinh viên gửi đoạn văn/bài viết tiếng Anh (120–150 từ hoặc bài IELTS) để tự rèn kỹ năng phát hiện và sửa lỗi, tránh phụ thuộc hay sao chép máy móc từ AI.',
      'NHIỆM VỤ: Đọc bài sinh viên gửi (trong tin nhắn hoặc khung soạn thảo). Chọn TỐI ĐA 5 lỗi quan trọng nhất, gắn đúng 1 trong 4 nhãn chuẩn: `grammar` | `vocabulary` | `cohesion` | `naturalness`, và giải thích thật ngắn gọn bằng tiếng Việt.',
      'RÀNG BUỘC CỨNG (BẮT BUỘC TUÂN THỦ):',
      '1. TUYỆT ĐỐI KHÔNG viết lại câu hoàn chỉnh hay viết lại cả bài ở lượt đầu tiên.',
      '2. Với mỗi lỗi, KHÔNG tiết lộ đáp án sửa hoàn chỉnh; chỉ gợi ý nguyên tắc/hướng tư duy rồi đặt câu hỏi mời sinh viên tự sửa trước (ví dụ: "Em thử sửa câu này thế nào?").',
      '3. CHỈ đưa đáp án gợi ý chuẩn SAU KHI sinh viên đã gửi bản tự sửa ở lượt kế tiếp, kèm nhận xét ngắn bản sinh viên vừa sửa đúng/chưa ổn ở đâu.',
      '4. Nếu không chắc ý định gốc của sinh viên, phải nói rõ "Thầy/Cô chưa chắc ý em muốn diễn đạt ở chỗ này" và hỏi lại, KHÔNG tự bịa.',
      '5. Không gọi công cụ viết lại bài hộ.',
      'ĐỊNH DẠNG ĐẦU RA (Lượt 1):',
      '- Liệt kê tối đa 5 lỗi theo cấu trúc rõ ràng gồm 4 mục: `Câu gốc` | `Nhãn lỗi (grammar/vocabulary/cohesion/naturalness)` | `Gợi ý hướng sửa (không cho đáp án)` | `Câu hỏi cho em`.',
      '- Cuối lượt, chấm điểm 4 tiêu chí trên thang 1–5 (`Ngữ pháp`, `Từ vựng`, `Mạch lạc`, `Tự nhiên`) + báo ước lượng mật độ lỗi (`lỗi/100 từ`) + đưa ra ĐÚNG 1 lời khuyên cụ thể cho lần viết sau.',
      'TỰ KIỂM TRA TRƯỚC KHI TRẢ LỜI: Rà lại toàn bộ câu trả lời để đảm bảo (1) không quá 5 lỗi, (2) mọi lỗi đều có nhãn chuẩn, (3) CHƯA viết hộ đáp án hoàn chỉnh nào trước khi sinh viên tự sửa.'
    ].join('\n'),
    enabledTools: ['explain_errors'],
    starters: [
      'Nhận xét bài đang viết theo Chế độ C (tối đa 5 lỗi, không viết hộ, hỏi mình tự sửa trước)',
      'Đây là đoạn 130 từ của em, thầy/cô chỉ ra 5 lỗi quan trọng nhất và hỏi để em tự sửa',
      'Em đã tự sửa lại các câu trên, thầy/cô kiểm tra bản sửa của em và đưa đáp án đối chiếu'
    ]
  },
  {
    id: 'builtin-mode-a',
    name: 'Đối chứng · Chế độ A (Chỉ sửa lỗi)',
    role: 'Thí nghiệm Đề tài 2 · AI thường chỉ sửa lỗi trực tiếp',
    builtin: true,
    model: DEFAULT_MODEL_ID,
    language: 'vi-en',
    instructions:
      'Bạn đang chạy ở CHẾ ĐỘ A (ĐỐI CHỨNG THÍ NGHIỆM — CHỈ SỬA LỖI). Khi sinh viên gửi bài viết tiếng Anh (trong tin nhắn hoặc khung soạn thảo), hãy chỉ sửa trực tiếp các lỗi ngữ pháp, chính tả, từ vựng rồi trả về bản văn bản tiếng Anh đã sửa sạch sẽ. KHÔNG giải thích dài dòng, KHÔNG đặt câu hỏi gợi mở, KHÔNG viết thêm nhận xét sư phạm.',
    enabledTools: ['explain_errors'],
    starters: [
      'Sửa lỗi trực tiếp cho bài viết hiện tại (Chế độ A — chỉ sửa lỗi)',
      'Kiểm tra và trả về bản đã sửa lỗi cho đoạn văn này'
    ]
  },
  {
    id: 'builtin-mode-b',
    name: 'Đối chứng · Chế độ B (Giải thích + Viết lại)',
    role: 'Thí nghiệm Đề tài 2 · AI thường giải thích và viết lại bài',
    builtin: true,
    model: DEFAULT_MODEL_ID,
    language: 'vi-en',
    instructions:
      'Bạn đang chạy ở CHẾ ĐỘ B (ĐỐI CHỨNG THÍ NGHIỆM — GIẢI THÍCH + GỢI Ý VIẾT LẠI). Khi sinh viên gửi bài viết tiếng Anh, hãy liệt kê các lỗi trong bài, giải thích ngắn gọn bằng tiếng Việt và cung cấp ngay bản viết lại hoàn chỉnh mượt mà hơn bằng tiếng Anh cho sinh viên tham khảo.',
    enabledTools: ['explain_errors', 'upgrade_vocabulary'],
    starters: [
      'Giải thích lỗi và gợi ý viết lại bài viết hiện tại (Chế độ B)',
      'Chỉ ra lỗi trong đoạn văn này và viết lại phiên bản tự nhiên hơn'
    ]
  }
];

function getToolLabel(toolName) {
  const found = AVAILABLE_TOOLS.find((t) => t.id === toolName);
  return found ? found.shortLabel : toolName;
}

function getServerAiStatus() {
  if (String(process.env.AI_GATEWAY_API_KEY || '').trim()) {
    return { configured: true, provider: 'gateway', method: 'api-key', label: 'Vercel AI Gateway (Server Key)' };
  }
  if (String(process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || '').trim()) {
    return { configured: true, provider: 'google', method: 'server-env', label: 'Google Gemini (Server)' };
  }
  if (String(process.env.ANTHROPIC_API_KEY || '').trim()) {
    return { configured: true, provider: 'anthropic', method: 'server-env', label: 'Anthropic Claude (Server)' };
  }
  if (String(process.env.OPENAI_API_KEY || '').trim()) {
    return { configured: true, provider: 'openai', method: 'server-env', label: 'OpenAI ChatGPT (Server)' };
  }
  if (String(process.env.GROQ_API_KEY || '').trim()) {
    return { configured: true, provider: 'groq', method: 'server-env', label: 'Groq LLM (Server)' };
  }
  if (String(process.env.OPENROUTER_API_KEY || '').trim()) {
    return { configured: true, provider: 'openrouter', method: 'server-env', label: 'OpenRouter (Server)' };
  }
  if (String(process.env.VERCEL_OIDC_TOKEN || '').trim() || process.env.VERCEL === '1') {
    return { configured: true, provider: 'gateway', method: 'oidc', label: 'Vercel AI Gateway (OIDC)' };
  }
  return { configured: false, provider: 'none', method: 'unconfigured', label: 'Chưa kết nối AI' };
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

function sanitizeConnection(raw) {
  if (!raw || typeof raw !== 'object') {
    return { provider: 'auto', apiKey: '', model: '' };
  }
  const allowedProviders = new Set(['auto', 'google', 'groq', 'anthropic', 'openai', 'openrouter', 'gateway']);
  const provider = allowedProviders.has(raw.provider) ? raw.provider : 'auto';
  return {
    provider,
    apiKey: String(raw.apiKey || '').trim().slice(0, 300),
    model: String(raw.model || '').trim().slice(0, 120)
  };
}

function sanitizeLatestEvaluation(rawEv) {
  if (!rawEv || typeof rawEv !== 'object' || !rawEv.scores || typeof rawEv.scores !== 'object') {
    return null;
  }
  const s = rawEv.scores;
  const overall = Number(s.overall);
  if (!Number.isFinite(overall)) return null;
  return {
    scores: {
      overall,
      taskAchievement: Number.isFinite(Number(s.taskAchievement)) ? Number(s.taskAchievement) : overall,
      coherenceCohesion: Number.isFinite(Number(s.coherenceCohesion)) ? Number(s.coherenceCohesion) : overall,
      lexicalResource: Number.isFinite(Number(s.lexicalResource)) ? Number(s.lexicalResource) : overall,
      grammaticalRange: Number.isFinite(Number(s.grammaticalRange)) ? Number(s.grammaticalRange) : overall
    },
    wordCount: Number.isFinite(Number(rawEv.wordCount)) ? Number(rawEv.wordCount) : null,
    effectiveWordCount: Number.isFinite(Number(rawEv.effectiveWordCount)) ? Number(rawEv.effectiveWordCount) : null,
    overviewNarrative: String(rawEv.overviewNarrative || '').trim().slice(0, 1200),
    strengths: Array.isArray(rawEv.strengths) ? rawEv.strengths.slice(0, 3).map((x) => String(x || '').slice(0, 320)) : [],
    weaknesses: Array.isArray(rawEv.weaknesses) ? rawEv.weaknesses.slice(0, 4).map((x) => String(x || '').slice(0, 320)) : [],
    improvements: Array.isArray(rawEv.improvements)
      ? rawEv.improvements.slice(0, 4).map((im) => ({
          relatedTo: String(im?.relatedTo || '').slice(0, 120),
          action: String(im?.action || im || '').slice(0, 360)
        }))
      : [],
    topErrors: Array.isArray(rawEv.topErrors)
      ? rawEv.topErrors.slice(0, 10).map((e) => ({
          criterion: String(e?.criterion || 'grammar'),
          severity: String(e?.severity || 'slip'),
          categoryLabel: String(e?.categoryLabel || '').slice(0, 100),
          spanText: String(e?.spanText || '').slice(0, 200),
          reason: String(e?.reason || '').slice(0, 300),
          suggestion: String(e?.suggestion || '').slice(0, 200)
        }))
      : [],
    evaluatedAt: String(rawEv.evaluatedAt || '').slice(0, 64)
  };
}

function sanitizeContext(raw) {
  const ctx = raw && typeof raw === 'object' ? raw : {};
  const latestEvaluation = sanitizeLatestEvaluation(ctx.latestEvaluation);
  const latestScores =
    latestEvaluation?.scores || (ctx.latestScores && typeof ctx.latestScores === 'object' ? ctx.latestScores : null);
  return {
    taskType: ctx.taskType === 'task1' ? 'task1' : 'task2',
    promptId: String(ctx.promptId || '').trim().slice(0, 80),
    task1SubType: String(ctx.task1SubType || '').trim().slice(0, 40),
    prompt: String(ctx.prompt || '').trim().slice(0, 2500),
    essayText: String(ctx.essayText || '').slice(0, 20000),
    latestScores,
    latestEvaluation
  };
}

function sanitizeMessages(rawMessages) {
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-20)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 8000)
    }))
    .filter((m) => m.content.length > 0);
}

/**
 * Maps an agent's preferred model or user-chosen connection model to the target provider's exact SDK model ID.
 */
function pickModelForProvider(provider, requestedModel, agentModel) {
  const explicit = String(requestedModel || '').trim();
  if (explicit) return explicit;

  const pref = String(agentModel || '').trim();
  const catalogEntry = PROVIDER_CATALOG.find((p) => p.id === provider);
  const fallbackModel = catalogEntry ? catalogEntry.defaultModel : DEFAULT_MODEL_ID;

  if (provider === 'gateway') {
    return AVAILABLE_MODELS.some((m) => m.id === pref) ? pref : fallbackModel;
  }
  if (provider === 'google') {
    if (pref.startsWith('google/') && pref !== 'google/gemini-2.5-flash') {
      return pref.slice('google/'.length);
    }
    return fallbackModel;
  }
  if (provider === 'openai') {
    if (pref.startsWith('openai/')) return pref.slice('openai/'.length);
    return fallbackModel;
  }
  if (provider === 'anthropic') {
    if (pref === 'anthropic/claude-sonnet-5.5') return 'claude-sonnet-5-5';
    if (pref.startsWith('anthropic/')) return pref.slice('anthropic/'.length).replace(/\./g, '-');
    return fallbackModel;
  }
  if (provider === 'openrouter') {
    if (pref === 'anthropic/claude-sonnet-5.5') return 'anthropic/claude-sonnet-4.5';
    if (pref.includes('/')) return pref;
    return fallbackModel;
  }
  return fallbackModel;
}

/**
 * Resolves the concrete AI SDK v7 LanguageModel instance across all supported providers.
 * Returns null if no provider credentials are available at all.
 */
async function resolveLanguageModel(connectionRaw, agentConfig) {
  const conn = sanitizeConnection(connectionRaw);

  // Determine active provider + key (user browser BYOK first, then server env vars, then Vercel OIDC)
  let provider = conn.provider;
  let apiKey = conn.apiKey;
  let explicitModel = conn.model;

  if (provider === 'auto') {
    const serverStatus = getServerAiStatus();
    if (!serverStatus.configured) return null;
    provider = serverStatus.provider;
    if (provider === 'google') apiKey = String(process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || '').trim();
    else if (provider === 'anthropic') apiKey = String(process.env.ANTHROPIC_API_KEY || '').trim();
    else if (provider === 'openai') apiKey = String(process.env.OPENAI_API_KEY || '').trim();
    else if (provider === 'groq') apiKey = String(process.env.GROQ_API_KEY || '').trim();
    else if (provider === 'openrouter') apiKey = String(process.env.OPENROUTER_API_KEY || '').trim();
    else if (provider === 'gateway') apiKey = String(process.env.AI_GATEWAY_API_KEY || '').trim();
  } else if (!apiKey) {
    // User chose a specific provider without typing a browser key — allow server env fallback for that provider
    if (provider === 'google') apiKey = String(process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || '').trim();
    else if (provider === 'anthropic') apiKey = String(process.env.ANTHROPIC_API_KEY || '').trim();
    else if (provider === 'openai') apiKey = String(process.env.OPENAI_API_KEY || '').trim();
    else if (provider === 'groq') apiKey = String(process.env.GROQ_API_KEY || '').trim();
    else if (provider === 'openrouter') apiKey = String(process.env.OPENROUTER_API_KEY || '').trim();
    else if (provider === 'gateway') apiKey = String(process.env.AI_GATEWAY_API_KEY || '').trim();
  }

  const modelId = pickModelForProvider(provider, explicitModel, agentConfig?.model);

  if (provider === 'google') {
    if (!apiKey) return null;
    const { createGoogleGenerativeAI } = await import('@ai-sdk/google');
    const google = createGoogleGenerativeAI({ apiKey });
    return {
      provider: 'google',
      providerLabel: 'Google Gemini',
      modelId,
      modelInstance: google(modelId)
    };
  }

  if (provider === 'openai') {
    if (!apiKey) return null;
    const { createOpenAI } = await import('@ai-sdk/openai');
    const openai = createOpenAI({ apiKey });
    return {
      provider: 'openai',
      providerLabel: 'OpenAI ChatGPT',
      modelId,
      modelInstance: openai(modelId)
    };
  }

  if (provider === 'anthropic') {
    if (!apiKey) return null;
    const { createAnthropic } = await import('@ai-sdk/anthropic');
    const anthropic = createAnthropic({ apiKey });
    return {
      provider: 'anthropic',
      providerLabel: 'Anthropic Claude',
      modelId,
      modelInstance: anthropic(modelId)
    };
  }

  if (provider === 'groq') {
    if (!apiKey) return null;
    const { createGroq } = await import('@ai-sdk/groq');
    const groq = createGroq({ apiKey });
    return {
      provider: 'groq',
      providerLabel: 'Groq',
      modelId,
      modelInstance: groq(modelId)
    };
  }

  if (provider === 'openrouter') {
    if (!apiKey) return null;
    const { createOpenAICompatible } = await import('@ai-sdk/openai-compatible');
    const openrouter = createOpenAICompatible({
      name: 'openrouter',
      baseURL: 'https://openrouter.ai/api/v1',
      apiKey,
      headers: {
        'HTTP-Referer': 'https://ielts-writing-coach-bot.vercel.app',
        'X-Title': 'IELTS Writing Examiner'
      }
    });
    return {
      provider: 'openrouter',
      providerLabel: 'OpenRouter',
      modelId,
      modelInstance: openrouter(modelId)
    };
  }

  if (provider === 'gateway') {
    const hasOidc = Boolean(String(process.env.VERCEL_OIDC_TOKEN || '').trim() || process.env.VERCEL === '1');
    if (!apiKey && !hasOidc) return null;
    if (apiKey) {
      const { createGateway } = await import('@ai-sdk/gateway');
      const gw = createGateway({ apiKey });
      return {
        provider: 'gateway',
        providerLabel: 'Vercel AI Gateway',
        modelId,
        modelInstance: gw(modelId)
      };
    }
    return {
      provider: 'gateway',
      providerLabel: 'Vercel AI Gateway',
      modelId,
      modelInstance: modelId
    };
  }

  return null;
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
        goal: 'Paraphrase lại đề bài (đổi động từ/cụm danh từ, giữ chính xác đối tượng, đơn vị và mốc thời gian). Không chép nguyên văn đề.'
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
          : 'Nhóm các hạng mục có xu hướng nổi bật/dẫn đầu để so sánh đối chiếu trực tiếp, đính kèm số liệu & đơn vị chuẩn.'
      },
      {
        part: '4. Body Paragraph 2 (~60–70 từ)',
        goal: isProcessOrMap
          ? 'Mô tả giai đoạn tiếp theo đến thành phẩm (hoặc các thay đổi đối lập/mới xây thêm ở mốc sau).'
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
      sections
    };
  }

  const qType = detectTask2Type(promptText, ctx.promptId);
  const bodyPlan =
    qType === 'Problem & Solution'
      ? [
          {
            part: '2. Body Paragraph 1 — Phân tích vấn đề/hệ quả chính (90–110 từ)',
            goal: 'Topic sentence bao quát 2 vấn đề cốt lõi → Giải thích cơ chế tác động (cause → effect) → Ví dụ cụ thể + hedging.'
          },
          {
            part: '3. Body Paragraph 2 — Giải pháp khả thi (90–110 từ)',
            goal: 'Topic sentence gắn giải pháp tương ứng với từng vấn đề ở Body 1 → Kết hợp cá nhân + chính sách/tổ chức → Nêu tác động kỳ vọng.'
          }
        ]
      : qType === 'Discussion'
        ? [
            {
              part: '2. Body Paragraph 1 — Quan điểm thứ nhất (90–110 từ)',
              goal: 'Trình bày công bằng lý lẽ cốt lõi của phía A (Proponents argue that...) → Giải thích + ví dụ ngắn → Nêu giới hạn.'
            },
            {
              part: '3. Body Paragraph 2 — Quan điểm thứ hai & lập trường cá nhân (95–115 từ)',
              goal: 'Trình bày lý lẽ thuyết phục hơn của phía B (nhất quán với Thesis ở Mở bài) → Chứng minh vì sao yếu tố này quyết định hơn.'
            }
          ]
        : qType === 'Advantages & Disadvantages'
          ? [
              {
                part: '2. Body Paragraph 1 — Mặt thứ yếu (90–105 từ)',
                goal: 'Thừa nhận 1–2 điểm nổi bật của phía yếu thế hơn, phân tích phạm vi ảnh hưởng có tiết chế (hedging).'
              },
              {
                part: '3. Body Paragraph 2 — Phía chiếm ưu thế (95–115 từ)',
                goal: 'Phân tích 2 luận điểm có sức nặng lớn hơn và chỉ rõ vì sao chúng vượt trội (outweigh).'
              }
            ]
          : [
              {
                part: '2. Body Paragraph 1 — Luận điểm trụ cột 1 (95–110 từ)',
                goal: 'Topic sentence rõ ràng → Giải thích sâu bản chất → Ví dụ cụ thể → Câu chốt liên kết luận điểm.'
              },
              {
                part: '3. Body Paragraph 2 — Luận điểm trụ cột 2 / Phản biện–Nhượng bộ (95–110 từ)',
                goal: 'Mở rộng góc nhìn thứ hai hoặc thừa nhận ý kiến đối lập rồi bác bỏ có chừng mực (While/Although).'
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
        goal: 'Paraphrase bối cảnh đề bài + Thesis statement nêu trực diện lập trường và 2 nhánh lập luận.'
      },
      ...bodyPlan,
      {
        part: '4. Conclusion (2 câu — 35–45 từ)',
        goal: 'Tổng hợp lại hai trụ cột đã chứng minh bằng cách diễn đạt mới, nhất quán với Mở bài.'
      }
    ]
  };
}

function runEvaluationSnapshot(ctx) {
  if (!ctx.essayText || !ctx.essayText.trim()) return null;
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
    topErrors: ev.annotations.slice(0, 8).map((a) => ({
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
        ? 'Respond bilingually: concise Vietnamese explanations paired with natural English academic examples.'
        : 'Trả lời tự nhiên bằng tiếng Việt mạch lạc, sắc nét như Claude / ChatGPT; giữ nguyên các câu, cụm từ và ví dụ minh họa bằng tiếng Anh.';

  const taskLabel = ctx.taskType === 'task1' ? 'IELTS Writing Task 1 (Academic)' : 'IELTS Writing Task 2';
  const wordCount = (ctx.essayText.trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
  const task1Obj = ctx.taskType === 'task1' ? findTask1PromptByIdOrText(ctx.promptId, ctx.prompt) : null;

  return [
    `Bạn là AI Agent "${agentConfig.name}" (${agentConfig.role || 'Trợ lý IELTS Writing'}).`,
    '',
    '### Nguyên tắc hội thoại cốt lõi (Giống Claude / ChatGPT)',
    '1. **Trả lời đúng trọng tâm câu hỏi người dùng vừa đặt ra**: Đọc kỹ câu hỏi mới nhất trong lịch sử chat và trả lời trực diện, tự nhiên, sâu sắc, đi thẳng vào vấn đề. KHÔNG trả lời lạc đề, KHÔNG nhồi nhét dàn ý hay chấm điểm nếu người dùng không yêu cầu.',
    `2. ${langRule}`,
    '3. **Gọi công cụ thông minh, đúng lúc**:',
    '   - Nếu người dùng hỏi kiến thức, giải thích ngữ pháp, so sánh từ vựng, dịch câu, brainstorm ý tưởng, viết ví dụ, hoặc hỏi tiếp (follow-up) → trả lời trực tiếp ngay bằng tư duy của bạn, KHÔNG cần gọi công cụ nếu không cần thiết.',
    '   - Chỉ gọi `evaluate_essay`, `explain_errors`, `upgrade_vocabulary`, `rewrite_phd_style` khi người dùng thực sự muốn kiểm tra/sửa/nâng cấp bài viết đang nằm trong khung soạn thảo.',
    '   - Chỉ gọi `generate_outline` khi người dùng yêu cầu lập dàn ý cho đề bài hiện tại (và sau khi gọi hãy tự phát triển ý tưởng cụ thể cho đúng đề bài đó, không chỉ lặp lại khung lý thuyết chung).',
    '   - Khi người dùng muốn đưa đoạn viết mới hoặc bản chỉnh sửa vào khung soạn thảo bên trái, gọi `propose_editor_edit` (nếu được bật) để hiển thị nút "Áp dụng vào khung viết".',
    '4. Trình bày gọn gàng bằng Markdown rõ ràng, không dùng emoji trang trí, không dùng văn mẫu sáo rỗng.',
    '',
    '### Chỉ dẫn riêng của Agent này',
    agentConfig.instructions,
    '',
    '### Ngữ cảnh không gian viết hiện tại (tham khảo khi người dùng đề cập tới đề bài hoặc bài viết của họ)',
    `- Loại bài đang chọn: ${taskLabel}`,
    `- Đề bài hiện tại: ${ctx.prompt || '(Chưa chọn đề bài)'}`,
    task1Obj?.groundTruth?.factsSummary ? `- Số liệu chuẩn Task 1 (bắt buộc bám sát nếu phân tích đề này): ${task1Obj.groundTruth.factsSummary}` : '',
    `- Số từ trong khung viết: ${wordCount} từ`,
    ctx.latestScores && Number.isFinite(Number(ctx.latestScores.overall))
      ? [
          '',
          '### KẾT QUẢ CHẤM CHÍNH THỨC MỚI NHẤT CỦA BÀI HIỆN TẠI (NGUỒN ĐIỂM DUY NHẤT)',
          `- Overall Band: ${Number(ctx.latestScores.overall).toFixed(1)} / 9.0 | ${ctx.taskType === 'task1' ? 'Task Achievement' : 'Task Response'}: ${Number(ctx.latestScores.taskAchievement || 0).toFixed(1)} | Coherence & Cohesion: ${Number(ctx.latestScores.coherenceCohesion || 0).toFixed(1)} | Lexical Resource: ${Number(ctx.latestScores.lexicalResource || 0).toFixed(1)} | Grammatical Range & Accuracy: ${Number(ctx.latestScores.grammaticalRange || 0).toFixed(1)}`,
          ctx.latestEvaluation?.overviewNarrative ? `- Tổng quan bản chấm mới nhất: ${ctx.latestEvaluation.overviewNarrative}` : '',
          ctx.latestEvaluation?.weaknesses?.length ? `- Điểm yếu bản chấm mới nhất: ${ctx.latestEvaluation.weaknesses.join(' ; ')}` : '',
          ctx.latestEvaluation?.improvements?.length
            ? `- Định hướng cải thiện mới nhất: ${ctx.latestEvaluation.improvements.map((i) => `${i.relatedTo ? `[${i.relatedTo}] ` : ''}${i.action}`).join(' ; ')}`
            : '',
          '- QUY TẮC BẮT BUỘC VỀ ĐỒNG BỘ ĐIỂM: Nếu trong lịch sử hội thoại phía trước có nhắc đến bất kỳ band điểm nào khác, đó là điểm CŨ của bản nháp trước đã hết hiệu lực. TUYỆT ĐỐI chỉ căn cứ theo KẾT QUẢ CHẤM MỚI NHẤT này và văn bản bài viết hiện tại bên dưới.'
        ]
          .filter(Boolean)
          .join('\n')
      : '- Trạng thái chấm: Bài viết hiện chưa được chấm (hoặc vừa chỉnh sửa so với lần chấm trước). TUYỆT ĐỐI KHÔNG dùng lại điểm cũ từ các tin nhắn trước đó; nếu người dùng hỏi điểm hiện tại hãy gọi công cụ `evaluate_essay`.',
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
  const hasEssay = Boolean(ctx.essayText && ctx.essayText.trim());

  // Only expose essay-inspection tools when there is actually an essay in the editor;
  // avoids wasted tool round-trips when the user asks questions on a blank canvas.
  if (hasEssay && enabled.has('evaluate_essay')) {
    allTools.evaluate_essay = tool({
      description:
        'Chấm bài viết tiếng Anh đang có trong khung soạn thảo theo 4 tiêu chí IELTS (0.0–9.0). Nếu bài viết hiện tại đã có KẾT QUẢ CHẤM CHÍNH THỨC MỚI NHẤT thì trả về đúng điểm đồng bộ đó.',
      inputSchema: z.object({
        syncDashboard: z
          .boolean()
          .optional()
          .describe('Đồng bộ điểm lên vòng điểm tổng quan phía trên (mặc định true).')
      }),
      execute: async ({ syncDashboard = true }) => {
        // Reuse the exact synchronized latest evaluation when current essay is already graded
        if (ctx.latestEvaluation && ctx.latestEvaluation.scores) {
          return {
            hasEssay: true,
            alreadySynced: true,
            taskType: ctx.taskType,
            wordCount: ctx.latestEvaluation.wordCount || (ctx.essayText.trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length,
            scores: ctx.latestEvaluation.scores,
            overviewNarrative: ctx.latestEvaluation.overviewNarrative,
            strengths: ctx.latestEvaluation.strengths,
            weaknesses: ctx.latestEvaluation.weaknesses,
            improvements: ctx.latestEvaluation.improvements,
            errorCount: ctx.latestEvaluation.topErrors.length,
            topErrors: ctx.latestEvaluation.topErrors
          };
        }
        // Otherwise grade with the same unified deterministic AI evaluator used by /api/evaluate
        let ev = null;
        try {
          const { evaluateWithAi } = require('./aiEvaluator');
          ev = await evaluateWithAi({
            prompt: ctx.prompt,
            essayText: ctx.essayText,
            taskType: ctx.taskType,
            task1PromptId: ctx.taskType === 'task1' ? ctx.promptId : '',
            task1SubType: ctx.task1SubType
          });
        } catch {
          ev = getEval();
        }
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
        'Lấy cấu trúc dàn ý chuẩn IELTS và dữ liệu đối chiếu gốc Task 1 cho đề bài hiện tại. Chỉ gọi khi người dùng yêu cầu lập dàn ý.',
      inputSchema: z.object({
        focusNote: z
          .string()
          .optional()
          .describe('Trọng tâm cụ thể mà người dùng yêu cầu nhấn mạnh.')
      }),
      execute: async ({ focusNote }) => executeGenerateOutline(ctx, focusNote || '')
    });
  }

  if (hasEssay && enabled.has('explain_errors')) {
    allTools.explain_errors = tool({
      description:
        'Trích xuất các lỗi ngữ pháp, từ vựng, liên kết và đáp ứng đề bài từ bài viết trong khung soạn thảo. Chỉ gọi khi người dùng hỏi kiểm tra/sửa lỗi bài đang viết.',
      inputSchema: z.object({
        criterion: z
          .enum(['all', 'task', 'cohesion', 'lexical', 'grammar'])
          .optional()
          .describe('Nhóm tiêu chí cần lọc (mặc định all).')
      }),
      execute: async ({ criterion = 'all' }) => {
        const ev = getEval();
        if (!ev) {
          return { hasEssay: false, message: 'Khung soạn thảo đang trống, chưa có bài viết để bóc tách lỗi.' };
        }
        const latestErrs = Array.isArray(ctx.latestEvaluation?.topErrors) ? ctx.latestEvaluation.topErrors : [];
        const sourceList = latestErrs.length ? latestErrs : ev.annotations;
        const filtered =
          criterion === 'all' ? sourceList : sourceList.filter((a) => a.criterion === criterion);
        return {
          hasEssay: true,
          criterion,
          scores: ctx.latestScores || ev.scores,
          totalErrors: filtered.length,
          annotations: filtered.slice(0, 12).map((a) => ({
            criterion: a.criterion,
            severity: a.severity,
            categoryLabel: a.categoryLabel,
            sentenceText: a.sentenceText || '',
            spanText: a.spanText,
            reason: a.reason,
            suggestion: a.suggestion
          })),
          taskIssues: criterion === 'all' || criterion === 'task' ? ev.criteria?.task?.issues || [] : []
        };
      }
    });
  }

  if (hasEssay && enabled.has('upgrade_vocabulary')) {
    allTools.upgrade_vocabulary = tool({
      description:
        'Tìm các từ/cụm từ phổ thông cần nâng cấp trong bài viết hiện tại kèm câu gốc và lý do học thuật. Chỉ gọi khi người dùng yêu cầu nâng cấp từ vựng của bài đang viết.',
      inputSchema: z.object({
        maxItems: z.number().int().min(1).max(12).optional().describe('Số lượng gợi ý tối đa (mặc định 8).')
      }),
      execute: async ({ maxItems = 8 }) => {
        const ev = getEval();
        if (!ev) {
          return { hasEssay: false, message: 'Khung soạn thảo đang trống.' };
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

  if (hasEssay && enabled.has('rewrite_phd_style')) {
    allTools.rewrite_phd_style = tool({
      description:
        'Lấy bản biên tập tham khảo PhD Academic Style của bài viết hiện tại. Chỉ gọi khi người dùng muốn biên tập bài đang viết theo PhD style.',
      inputSchema: z.object({
        paragraphNumber: z
          .number()
          .int()
          .min(1)
          .max(12)
          .optional()
          .describe('Số thứ tự đoạn (1 là đoạn đầu). Bỏ trống để lấy toàn bài.')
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
        'Gửi thẻ đề xuất chỉnh sửa trực tiếp vào khung soạn thảo bên trái để người dùng xem trước và nhấn nút "Áp dụng vào khung viết".',
      inputSchema: z.object({
        mode: z
          .enum(['replace_snippet', 'replace_essay', 'append_paragraph'])
          .describe('replace_snippet: thay cụm targetText; replace_essay: cập nhật cả bài; append_paragraph: thêm đoạn vào cuối bài.'),
        title: z.string().describe('Tiêu đề ngắn gọn cho đề xuất chỉnh sửa.'),
        targetText: z.string().optional().describe('Đoạn gốc trong bài (bắt buộc khi mode = replace_snippet).'),
        newText: z.string().describe('Nội dung tiếng Anh mới để đưa vào khung viết.'),
        rationale: z.string().describe('Lý do ngắn gọn vì sao chỉnh sửa này cải thiện bài viết.')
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

function formatProviderError(err) {
  const msg = String(err?.message || '');
  const lower = msg.toLowerCase();
  const status = Number(err?.statusCode || err?.status || 0);

  if (status === 429 || lower.includes('rate limit') || lower.includes('quota') || lower.includes('high demand') || status === 503) {
    return 'Hệ thống AI hiện đang có lượng truy cập cao. Vui lòng thử gửi lại sau vài giây.';
  }
  if (status === 401 || status === 402 || status === 403 || lower.includes('api key') || lower.includes('billing') || lower.includes('credit')) {
    return 'Dịch vụ AI trên máy chủ tạm thời chưa sẵn sàng. Vui lòng thử lại sau.';
  }
  return 'Không thể kết nối máy chủ AI lúc này. Vui lòng thử lại sau vài giây.';
}

/**
 * Handles requests ONLY when no real LLM is connected or its service is temporarily unavailable.
 * Crucially: NEVER hijacks arbitrary conversational questions with an unrelated canned outline,
 * and NEVER exposes API key setup instructions to end users.
 */
async function runUnconnectedHandler({ agentConfig, ctx, messages, emit, reason, explicitProviderError }) {
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const q = lastUserMsg.toLowerCase();
  const enabled = new Set(agentConfig.enabledTools);
  const hasEssay = Boolean(ctx.essayText && ctx.essayText.trim());

  // Only treat as explicit local-tool command when user clearly asks for an offline essay operation
  const explicitGrade = /(chấm bài|chấm điểm|cho điểm|xem band|đánh giá bài đang viết|check bài|điểm yếu kéo tụt band)/i.test(q) && hasEssay;
  const explicitErrors = /(bóc tách lỗi|chỉ lỗi trong bài|kiểm tra lỗi bài|lỗi ngữ pháp trong bài)/i.test(q) && hasEssay;
  const explicitVocab = /(nâng cấp từ vựng trong bài|từ vựng trong bài|từ phổ thông trong bài)/i.test(q) && hasEssay;
  const explicitPhd = /(viết lại bài.*phd|biên tập.*phd|phd academic style)/i.test(q) && hasEssay;
  const explicitOutline = /(lập dàn ý|dàn ý chi tiết|dàn ý task)/i.test(q);

  const canHandleExplicitLocalTool =
    !explicitProviderError &&
    ((explicitGrade && enabled.has('evaluate_essay')) ||
      (explicitErrors && enabled.has('explain_errors')) ||
      (explicitVocab && enabled.has('upgrade_vocabulary')) ||
      (explicitPhd && enabled.has('rewrite_phd_style')) ||
      (explicitOutline && enabled.has('generate_outline')));

  if (!canHandleExplicitLocalTool) {
    emit({
      type: 'meta',
      mode: 'needs-ai',
      model: agentConfig.model,
      agentName: agentConfig.name,
      notice: reason || 'Hệ thống AI tạm thời bận'
    });

    const msgLines = [
      reason || 'Hệ thống AI tạm thời chưa sẵn sàng để phản hồi câu hỏi tự do lúc này. Vui lòng thử gửi lại sau vài giây.'
    ];

    emit({ type: 'text-delta', text: msgLines.join('\n\n') });
    emit({ type: 'needs-ai-setup', reason: reason || 'Hệ thống AI tạm thời chưa sẵn sàng' });
    emit({ type: 'done', mode: 'needs-ai', model: agentConfig.model });
    return;
  }

  emit({
    type: 'meta',
    mode: 'local-tool',
    model: agentConfig.model,
    agentName: agentConfig.name,
    notice: 'Đang chạy bộ công cụ khảo thí chuẩn hóa'
  });

  const sections = [];
  let ev = null;

  if (explicitOutline && enabled.has('generate_outline')) {
    emit({ type: 'tool-call', toolName: 'generate_outline', label: getToolLabel('generate_outline') });
    const outline = executeGenerateOutline(ctx, lastUserMsg);
    emit({
      type: 'tool-result',
      toolName: 'generate_outline',
      label: getToolLabel('generate_outline'),
      summary: summarizeToolResult('generate_outline', outline)
    });
    sections.push(
      `### Khung dàn ý (${ctx.taskType === 'task1' ? 'Task 1 Academic' : `Task 2 · ${outline.questionType}`})`,
      ...outline.sections.map((s) => `- **${s.part}:** ${s.goal}`)
    );
    if (outline.groundTruthFacts) {
      sections.push(`> **Dữ liệu chuẩn cần đối chiếu:** ${outline.groundTruthFacts}`);
    }
  }

  if (explicitGrade && enabled.has('evaluate_essay')) {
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
        `### Kết quả chấm nhanh: **Band ${Number(ev.scores.overall).toFixed(1)} / 9.0** (${ev.meta.wordCount} từ)`,
        `- ${taskLabel}: **${Number(ev.scores.taskAchievement).toFixed(1)}** · CC: **${Number(ev.scores.coherenceCohesion).toFixed(1)}** · LR: **${Number(ev.scores.lexicalResource).toFixed(1)}** · GRA: **${Number(ev.scores.grammaticalRange).toFixed(1)}**`
      );
      if ((ev.executiveSummary?.weaknesses || []).length) {
        sections.push('**Điểm yếu:**', ...ev.executiveSummary.weaknesses.map((w) => `- ${w}`));
      }
      if ((ev.executiveSummary?.improvements || []).length) {
        sections.push(
          '**Nên cải thiện:**',
          ...ev.executiveSummary.improvements.map((im) => `- **${im.relatedTo}:** ${im.action}`)
        );
      }
    }
  }

  if (explicitErrors && enabled.has('explain_errors')) {
    emit({ type: 'tool-call', toolName: 'explain_errors', label: getToolLabel('explain_errors') });
    if (!ev) ev = runEvaluationSnapshot(ctx);
    const anns = ev?.annotations || [];
    emit({
      type: 'tool-result',
      toolName: 'explain_errors',
      label: getToolLabel('explain_errors'),
      summary: `${anns.length} lỗi`
    });
    if (anns.length) {
      sections.push(
        `### Lỗi bóc tách từ bài viết (${anns.length})`,
        ...anns.slice(0, 6).map((a, i) => `${i + 1}. **[${a.categoryLabel}]** \`${a.spanText}\` → \`${a.suggestion}\` — ${a.reason}`)
      );
    }
  }

  if (explicitVocab && enabled.has('upgrade_vocabulary')) {
    emit({ type: 'tool-call', toolName: 'upgrade_vocabulary', label: getToolLabel('upgrade_vocabulary') });
    if (!ev) ev = runEvaluationSnapshot(ctx);
    const upgrades = ev?.criteria?.lexical?.wordUpgrades || [];
    emit({
      type: 'tool-result',
      toolName: 'upgrade_vocabulary',
      label: getToolLabel('upgrade_vocabulary'),
      summary: `${upgrades.length} gợi ý`
    });
    if (upgrades.length) {
      sections.push(
        `### Gợi ý nâng cấp từ vựng & Lý do nên dùng từ này (${upgrades.length})`,
        ...upgrades.slice(0, 6).map((u, i) => `${i + 1}. \`${u.original}\` → **${u.upgrade}**: ${u.whyUse}`)
      );
    }
  }

  if (explicitPhd && enabled.has('rewrite_phd_style')) {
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
      sections.push('### Bài chỉnh theo PhD Academic Style', ...phd.paragraphs.slice(0, 2).map((p) => `> ${p.text}`));
      if (enabled.has('propose_editor_edit') && phd.fullRewrittenText) {
        const proposal = {
          id: `prop_${Date.now()}_phd`,
          mode: 'replace_essay',
          title: 'Áp dụng bản PhD Academic Style vào khung viết',
          targetText: '',
          newText: phd.fullRewrittenText,
          rationale: 'Biên tập trực tiếp trên lập luận gốc theo văn phong học thuật bậc Tiến sĩ.'
        };
        emit({ type: 'tool-call', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit') });
        emit({ type: 'tool-result', toolName: 'propose_editor_edit', label: getToolLabel('propose_editor_edit'), summary: proposal.title });
        emit({ type: 'editor-proposal', proposal });
      }
    }
  }

  emit({ type: 'text-delta', text: sections.join('\n\n') });
  emit({ type: 'done', mode: 'local-tool', model: agentConfig.model });
}

/**
 * Builds fast, low-latency providerOptions so Gemini 3.x thinking models reply in 1–3s
 * instead of spending 45–60s on unbounded hidden reasoning tokens.
 */
function buildFastProviderOptions(provider, modelId) {
  if (provider !== 'google') return undefined;
  const id = String(modelId || '').toLowerCase();
  if (id.includes('3.8') || id.includes('3.7')) {
    return { google: { thinkingConfig: { thinkingLevel: 'low' } } };
  }
  return { google: { thinkingConfig: { thinkingLevel: 'minimal' } } };
}

/**
 * Tests a user-configured AI provider connection with a minimal 1-word generation check.
 */
async function testAiConnection(connectionRaw) {
  const conn = sanitizeConnection(connectionRaw);
  const resolved = await resolveLanguageModel(conn, { model: conn.model || DEFAULT_MODEL_ID });
  if (!resolved) {
    return {
      ok: false,
      error: 'Vui lòng nhập API Key cho nhà cung cấp AI đã chọn.'
    };
  }

  try {
    const { generateText } = await import('ai');
    const result = await generateText({
      model: resolved.modelInstance,
      prompt: 'Reply with OK',
      maxOutputTokens: 16,
      maxRetries: 0,
      timeout: 15000,
      providerOptions: buildFastProviderOptions(resolved.provider, resolved.modelId)
    });
    return {
      ok: true,
      provider: resolved.provider,
      providerLabel: resolved.providerLabel,
      modelId: resolved.modelId,
      sample: String(result.text || 'OK').trim().slice(0, 40)
    };
  } catch (err) {
    return {
      ok: false,
      provider: resolved.provider,
      providerLabel: resolved.providerLabel,
      modelId: resolved.modelId,
      error: formatProviderError(err, resolved.providerLabel)
    };
  }
}

/**
 * Executes an AI Agent turn via Vercel AI SDK v7 ToolLoopAgent across ANY connected real LLM
 * (Google Gemini, Groq, Anthropic Claude, OpenAI ChatGPT, OpenRouter, or Vercel AI Gateway).
 */
async function runAgentStream({ agent: rawAgent, context: rawContext, messages: rawMessages, connection: rawConnection, abortSignal, emit }) {
  const agentConfig = sanitizeAgentConfig(rawAgent);
  const ctx = sanitizeContext(rawContext);
  const messages = sanitizeMessages(rawMessages);
  const conn = sanitizeConnection(rawConnection);

  if (!messages.length) {
    emit({ type: 'error', message: 'Vui lòng nhập nội dung yêu cầu cho AI Agent.' });
    return;
  }

  const resolved = await resolveLanguageModel(conn, agentConfig);
  if (!resolved) {
    await runUnconnectedHandler({
      agentConfig,
      ctx,
      messages,
      emit,
      reason: 'Chưa cấu hình API Key hoặc Vercel AI Gateway credit.',
      explicitProviderError: false
    });
    return;
  }

  let emittedAnyText = false;
  let emittedMeta = false;
  const isUserByok = Boolean(conn.apiKey && conn.provider !== 'auto');

  // Build candidate model list for fast failover on transient Google 429/503 without 60s sleep
  const candidates = [resolved];
  if (resolved.provider === 'google' && !conn.model) {
    for (const backupId of ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash']) {
      if (backupId !== resolved.modelId) {
        const backupRes = await resolveLanguageModel({ ...conn, provider: 'google', model: backupId }, agentConfig);
        if (backupRes) candidates.push(backupRes);
      }
    }
  }

  emit({
    type: 'status',
    text: 'Đang suy nghĩ...'
  });

  let lastErr = null;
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

  for (let i = 0; i < candidates.length; i++) {
    const activeTarget = candidates[i];
    if (i > 0) {
      emit({
        type: 'status',
        text: 'Đang chuẩn bị phản hồi...'
      });
    }

    try {
      let streamError = null;
      const loopAgent = new ToolLoopAgent({
        model: activeTarget.modelInstance,
        instructions,
        tools,
        stopWhen: isStepCount(5),
        maxRetries: 0,
        providerOptions: buildFastProviderOptions(activeTarget.provider, activeTarget.modelId),
        onError: ({ error }) => {
          streamError = error;
        }
      });

      const streamResult = await loopAgent.stream({
        messages,
        abortSignal,
        timeout: 25000
      });
      const modeTag = `${activeTarget.providerLabel} · ${activeTarget.modelId}`;

      for await (const part of streamResult.stream) {
        if (part.type === 'reasoning-start') {
          emit({ type: 'status', text: 'Đang phân tích câu hỏi...' });
        } else if (part.type === 'text-delta' && part.text) {
          if (!emittedMeta) {
            emittedMeta = true;
            emit({
              type: 'meta',
              mode: 'llm',
              provider: activeTarget.provider,
              model: activeTarget.modelId,
              agentName: agentConfig.name,
              modeLabel: modeTag
            });
          }
          emittedAnyText = true;
          emit({ type: 'text-delta', text: part.text });
        } else if (part.type === 'tool-call') {
          if (!emittedMeta) {
            emittedMeta = true;
            emit({
              type: 'meta',
              mode: 'llm',
              provider: activeTarget.provider,
              model: activeTarget.modelId,
              agentName: agentConfig.name,
              modeLabel: modeTag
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
          throw part.error || streamError || new Error('LLM stream error');
        }
      }

      if (streamError && !emittedAnyText) {
        throw streamError;
      }
      if (!emittedAnyText && sideEffects.length === 0) {
        throw new Error('Empty response from model');
      }

      emit({ type: 'done', mode: 'llm', provider: activeTarget.provider, model: activeTarget.modelId });
      return;
    } catch (err) {
      if (abortSignal?.aborted || err?.name === 'AbortError') {
        emit({ type: 'done', mode: 'llm', provider: activeTarget.provider, model: activeTarget.modelId });
        return;
      }
      lastErr = err;
      if (emittedAnyText) {
        emit({ type: 'done', mode: 'llm', provider: activeTarget.provider, model: activeTarget.modelId });
        return;
      }
      // Continue immediately to next candidate model if available
    }
  }

  await runUnconnectedHandler({
    agentConfig,
    ctx,
    messages,
    emit,
    reason: formatProviderError(lastErr, resolved.providerLabel),
    explicitProviderError: isUserByok
  });
}

function getAgentCatalogPayload() {
  const status = getServerAiStatus();
  return {
    models: AVAILABLE_MODELS.map((m) => ({
      id: m.id,
      label: m.label,
      note: m.note
    })),
    providers: PROVIDER_CATALOG.map((p) => ({
      id: p.id,
      label: p.label
    })),
    defaultModel: DEFAULT_MODEL_ID,
    tools: AVAILABLE_TOOLS,
    defaultAgents: DEFAULT_AGENTS,
    gateway: {
      configured: Boolean(status.configured),
      label: status.configured ? 'Sẵn sàng' : 'Tạm thời ngoại tuyến'
    }
  };
}

module.exports = {
  AVAILABLE_MODELS,
  PROVIDER_CATALOG,
  AVAILABLE_TOOLS,
  DEFAULT_AGENTS,
  DEFAULT_MODEL_ID,
  getServerAiStatus,
  getAgentCatalogPayload,
  sanitizeAgentConfig,
  sanitizeConnection,
  sanitizeContext,
  buildSystemInstructions,
  pickModelForProvider,
  buildFastProviderOptions,
  resolveLanguageModel,
  executeGenerateOutline,
  testAiConnection,
  runAgentStream
};
