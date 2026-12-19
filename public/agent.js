/* ============================================================================
 * IELTS Writing Examiner — Web AI Agent Studio, Multi-Provider Connection & Chat
 * - Real conversational LLM chat (Claude / ChatGPT / Gemini / Groq / OpenRouter / Gateway)
 * - Built-in Coach / PhD Editor / Task 1 Strategist + Custom Web Agent Builder
 * - Live tool execution traces & 1-click Editor Proposal application
 * ============================================================================ */
(function initAgentModule(global) {
  const CUSTOM_AGENTS_KEY = 'ielts_examiner_custom_agents_v1';
  const ACTIVE_AGENT_KEY = 'ielts_examiner_active_agent_v1';
  const AI_CONNECTION_KEY = 'ielts_examiner_ai_conn_v1';

  const FALLBACK_MODELS = [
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

  const FALLBACK_PROVIDERS = [
    {
      id: 'google',
      label: 'Google Gemini (Miễn phí · Không cần thẻ)',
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
      keyPlaceholder: 'vck_... (để trống nếu dùng OIDC trên Vercel)',
      keyHelpUrl: 'https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway',
      keyHelpLabel: 'Mở Vercel AI Gateway Dashboard',
      defaultModel: 'google/gemini-3.5-flash-lite',
      models: FALLBACK_MODELS.map((m) => ({ id: m.id, label: `${m.label} (${m.provider})` }))
    }
  ];

  const FALLBACK_TOOLS = [
    {
      id: 'evaluate_essay',
      label: 'Chấm bài 4 tiêu chí IELTS',
      shortLabel: 'Chấm bài IELTS',
      description: 'Chấm bài trên thang 0.0–9.0 kèm điểm 4 tiêu chí và điểm yếu.'
    },
    {
      id: 'generate_outline',
      label: 'Lập dàn ý Task 1 / Task 2',
      shortLabel: 'Lập dàn ý',
      description: 'Tạo dàn ý chuẩn khảo thí bám sát đề bài và dữ liệu gốc.'
    },
    {
      id: 'explain_errors',
      label: 'Bóc tách & giải thích lỗi',
      shortLabel: 'Bóc tách lỗi',
      description: 'Trích lỗi gốc trong bài, nêu lý do mất điểm và gợi ý sửa.'
    },
    {
      id: 'upgrade_vocabulary',
      label: 'Nâng cấp từ vựng + lý do dùng từ',
      shortLabel: 'Nâng cấp từ vựng',
      description: 'Gợi ý từ/collocation nâng cấp ngay trên câu gốc kèm lý do.'
    },
    {
      id: 'rewrite_phd_style',
      label: 'Biên tập theo PhD Academic Style',
      shortLabel: 'Biên tập PhD Style',
      description: 'Viết lại đoạn hoặc cả bài theo văn phong học thuật bậc Tiến sĩ.'
    },
    {
      id: 'propose_editor_edit',
      label: 'Đề xuất sửa trực tiếp vào khung viết',
      shortLabel: 'Đề xuất sửa bài',
      description: 'Tạo thẻ xem trước để nhấn 1 nút áp dụng ngay vào khung viết.'
    }
  ];

  const FALLBACK_DEFAULT_AGENTS = [
    {
      id: 'builtin-coach',
      name: 'IELTS Writing Coach',
      role: 'Giám khảo & Cố vấn toàn diện Task 1 & Task 2',
      builtin: true,
      model: 'google/gemini-3.5-flash-lite',
      language: 'vi-en',
      instructions:
        'Bạn là IELTS Writing Examiner & Coach chuyên sâu chuẩn khảo thí (Band 0.0–9.0). Luôn trả lời trực diện, tự nhiên và đúng trọng tâm câu hỏi của người dùng như một gia sư/chuyên gia thật.',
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
        'Bạn là biên tập viên học thuật bậc Tiến sĩ (PhD Academic Writing Editor). Trả lời đúng câu hỏi người dùng đặt ra với tư duy học thuật sắc bén: danh từ hóa tự nhiên, collocation chuẩn xác và hedging.',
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
      model: 'google/gemini-3.5-flash-lite',
      language: 'vi-en',
      instructions:
        'Bạn là chuyên gia IELTS Academic Writing Task 1. Trả lời trực tiếp đúng yêu cầu người dùng; luôn kiểm tra Overview, độ chính xác của số liệu & đơn vị theo đề gốc.',
      enabledTools: ['evaluate_essay', 'generate_outline', 'explain_errors', 'propose_editor_edit'],
      starters: [
        'Viết giúp câu Overview sắc nét cho đề Task 1 hiện tại',
        'Nên nhóm số liệu Body 1 và Body 2 như thế nào cho đề này?',
        'Kiểm tra bài viết xem có sai số liệu hay thiếu xu hướng chính không'
      ]
    }
  ];

  const BUILDER_BLUEPRINTS = {
    strict: {
      name: 'Giám khảo chấm gắt Band 8.5',
      role: 'Kiểm tra phạt cứng, lệch đề và lỗi hệ thống',
      model: 'openai/gpt-5.4-mini',
      language: 'vi-en',
      instructions:
        'Bạn là giám khảo IELTS nghiêm khắc, trả lời thẳng thắn và đúng trọng tâm câu hỏi. Khi đánh giá bài viết luôn phát hiện lỗi lệch trọng tâm, lập luận thiếu chiều sâu, từ nối máy móc và lỗi ngữ pháp hệ thống, kèm bước sửa ưu tiên số 1.',
      enabledTools: ['evaluate_essay', 'explain_errors', 'propose_editor_edit'],
      starters: [
        'Chấm gắt bài này và chỉ ra các điểm kéo tụt band nặng nhất',
        'Bóc tách toàn bộ lỗi ngữ pháp hệ thống trong bài',
        'Đề xuất sửa câu yếu nhất để đưa thẳng vào khung viết'
      ]
    },
    vocab: {
      name: 'Chuyên gia Collocation & PhD',
      role: 'Nâng cấp từ vựng học thuật kèm giải thích sắc thái',
      model: 'anthropic/claude-sonnet-5.5',
      language: 'vi-en',
      instructions:
        'Bạn là chuyên gia từ vựng học thuật IELTS & văn phong PhD. Với mỗi từ/cụm thay thế, luôn giải thích ngắn gọn lý do vì sao từ mới tự nhiên, chính xác hơn trong ngữ cảnh học thuật (tránh từ dùng ép).',
      enabledTools: ['upgrade_vocabulary', 'rewrite_phd_style', 'propose_editor_edit'],
      starters: [
        'Nâng cấp các từ vựng phổ thông trong bài và giải thích lý do dùng từ',
        'Biên tập bài viết sang PhD Academic Style và tạo nút áp dụng',
        'Phân biệt sắc thái của các từ đồng nghĩa học thuật trong chủ đề này'
      ]
    },
    tutor: {
      name: 'Gia sư dẫn dắt từng bước',
      role: 'Hướng dẫn lập dàn ý, triển khai ý và luyện từng đoạn',
      model: 'google/gemini-3.5-flash-lite',
      language: 'vi-en',
      instructions:
        'Bạn là gia sư IELTS Writing tận tâm, trả lời dễ hiểu theo từng bước rõ ràng. Khi người học hỏi ý tưởng hoặc cách viết đoạn, hướng dẫn theo cấu trúc Topic sentence → Explanation → Example → Hedging kèm ví dụ cụ thể.',
      enabledTools: ['generate_outline', 'evaluate_essay', 'explain_errors', 'propose_editor_edit'],
      starters: [
        'Lập dàn ý từng đoạn cho đề bài hiện tại',
        'Hướng dẫn mình cách viết Mở bài không chép đề',
        'Đọc đoạn đang viết và gợi ý cách triển khai sâu hơn'
      ]
    }
  };

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSafeMarkdown(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    if (!text.trim()) return '<p class="muted-copy">Đang phản hồi...</p>';

    const inlineFormat = (line) => {
      let s = esc(line);
      s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return s;
    };

    const lines = text.split('\n');
    const out = [];
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeLists();
        continue;
      }

      if (/^#{1,4}\s+/.test(line)) {
        closeLists();
        out.push(`<h4>${inlineFormat(line.replace(/^#{1,4}\s+/, ''))}</h4>`);
        continue;
      }

      if (/^>\s?/.test(line)) {
        closeLists();
        out.push(`<blockquote>${inlineFormat(line.replace(/^>\s?/, ''))}</blockquote>`);
        continue;
      }

      if (/^[-*•]\s+/.test(line)) {
        if (inOl) {
          out.push('</ol>');
          inOl = false;
        }
        if (!inUl) {
          out.push('<ul>');
          inUl = true;
        }
        out.push(`<li>${inlineFormat(line.replace(/^[-*•]\s+/, ''))}</li>`);
        continue;
      }

      if (/^\d+\.\s+/.test(line)) {
        if (inUl) {
          out.push('</ul>');
          inUl = false;
        }
        if (!inOl) {
          out.push('<ol>');
          inOl = true;
        }
        out.push(`<li>${inlineFormat(line.replace(/^\d+\.\s+/, ''))}</li>`);
        continue;
      }

      closeLists();
      out.push(`<p>${inlineFormat(line)}</p>`);
    }

    closeLists();
    return out.join('');
  }

  function createAgentController(host) {
    const dom = {
      tabCountAgents: document.getElementById('tabCountAgents'),
      agentSelect: document.getElementById('agentSelect'),
      agentRuntimeMeta: document.getElementById('agentRuntimeMeta'),
      agentConnectBtn: document.getElementById('agentConnectBtn'),
      agentConnDot: document.getElementById('agentConnDot'),
      agentCreateBtn: document.getElementById('agentCreateBtn'),
      agentEditBtn: document.getElementById('agentEditBtn'),
      agentResetChatBtn: document.getElementById('agentResetChatBtn'),
      agentContextStrip: document.getElementById('agentContextStrip'),

      chatPanel: document.getElementById('agentChatPanel'),
      thread: document.getElementById('agentThread'),
      input: document.getElementById('agentInput'),
      sendBtn: document.getElementById('agentSendBtn'),
      stopBtn: document.getElementById('agentStopBtn'),

      builderPanel: document.getElementById('agentBuilderPanel'),
      builderTitle: document.getElementById('agentBuilderTitle'),
      builderSub: document.getElementById('agentBuilderSub'),
      builderCancelTop: document.getElementById('agentBuilderCancelTop'),
      abName: document.getElementById('abName'),
      abRole: document.getElementById('abRole'),
      abModel: document.getElementById('abModel'),
      abLanguage: document.getElementById('abLanguage'),
      abInstructions: document.getElementById('abInstructions'),
      abToolsGrid: document.getElementById('abToolsGrid'),
      abStarters: document.getElementById('abStarters'),
      builderError: document.getElementById('agentBuilderError'),
      abDeleteBtn: document.getElementById('abDeleteBtn'),
      abCancelBtn: document.getElementById('abCancelBtn'),

      connectPanel: document.getElementById('agentConnectPanel'),
      acBackBtn: document.getElementById('acBackBtn'),
      acProvider: document.getElementById('acProvider'),
      acModel: document.getElementById('acModel'),
      acKeyFieldWrap: document.getElementById('acKeyFieldWrap'),
      acApiKey: document.getElementById('acApiKey'),
      acToggleKeyBtn: document.getElementById('acToggleKeyBtn'),
      acKeyHelpLink: document.getElementById('acKeyHelpLink'),
      acStatusBox: document.getElementById('acStatusBox'),
      acClearBtn: document.getElementById('acClearBtn'),
      acSaveDirectBtn: document.getElementById('acSaveDirectBtn'),
      acTestSaveBtn: document.getElementById('acTestSaveBtn')
    };

    const st = {
      models: [...FALLBACK_MODELS],
      providers: [...FALLBACK_PROVIDERS],
      tools: [...FALLBACK_TOOLS],
      defaultAgents: [...FALLBACK_DEFAULT_AGENTS],
      customAgents: [],
      serverGateway: { configured: false, provider: 'none', method: 'unconfigured', label: 'Chưa kết nối AI' },

      // User's browser-saved AI provider connection (never stored on server)
      connection: {
        provider: 'auto', // 'auto' | 'google' | 'groq' | 'anthropic' | 'openai' | 'openrouter' | 'gateway'
        apiKey: '',
        model: ''
      },

      activeAgentId: 'builtin-coach',
      viewMode: 'chat', // 'chat' | 'builder' | 'connect'
      editingAgentId: null,
      threads: {},
      streaming: false,
      abortController: null
    };

    function loadPersistedState() {
      try {
        const rawAgents = localStorage.getItem(CUSTOM_AGENTS_KEY);
        const parsed = rawAgents ? JSON.parse(rawAgents) : [];
        if (Array.isArray(parsed)) {
          st.customAgents = parsed.filter((a) => a && typeof a === 'object' && a.id && a.name);
        }
      } catch {
        st.customAgents = [];
      }

      try {
        const savedId = localStorage.getItem(ACTIVE_AGENT_KEY);
        if (savedId) st.activeAgentId = savedId;
      } catch {
        // Ignore
      }

      try {
        const rawConn = localStorage.getItem(AI_CONNECTION_KEY);
        if (rawConn) {
          const parsedConn = JSON.parse(rawConn);
          if (parsedConn && typeof parsedConn === 'object') {
            st.connection = {
              provider: parsedConn.provider || 'auto',
              apiKey: String(parsedConn.apiKey || ''),
              model: String(parsedConn.model || '')
            };
          }
        }
      } catch {
        // Ignore
      }
    }

    function saveCustomAgents() {
      try {
        localStorage.setItem(CUSTOM_AGENTS_KEY, JSON.stringify(st.customAgents));
        localStorage.setItem(ACTIVE_AGENT_KEY, st.activeAgentId);
      } catch {
        // Ignore
      }
    }

    function saveConnection() {
      try {
        localStorage.setItem(AI_CONNECTION_KEY, JSON.stringify(st.connection));
      } catch {
        // Ignore
      }
    }

    function getAllAgents() {
      return [...st.defaultAgents, ...st.customAgents];
    }

    function getActiveAgent() {
      const all = getAllAgents();
      const found = all.find((a) => a.id === st.activeAgentId);
      if (found) return found;
      st.activeAgentId = all[0]?.id || 'builtin-coach';
      return all[0];
    }

    function getThread(agentId) {
      if (!st.threads[agentId]) st.threads[agentId] = [];
      return st.threads[agentId];
    }

    function getProviderInfo(providerId) {
      return st.providers.find((p) => p.id === providerId) || null;
    }

    function hasActiveUserConnection() {
      return Boolean(st.connection.provider !== 'auto' && st.connection.apiKey.trim());
    }

    function hasDirectServerKey() {
      return Boolean(
        st.serverGateway.configured &&
          st.serverGateway.method &&
          st.serverGateway.method !== 'oidc' &&
          st.serverGateway.method !== 'unconfigured'
      );
    }

    function getActiveRuntimeSummary() {
      const active = getActiveAgent();
      if (hasActiveUserConnection() || hasDirectServerKey()) {
        return {
          connected: true,
          label: active?.role || 'Sẵn sàng hỗ trợ IELTS Writing'
        };
      }
      return {
        connected: false,
        label: 'Chưa kết nối AI · Nhấn Kết nối AI để trả lời tự do'
      };
    }

    function renderAgentSelector() {
      if (!dom.agentSelect) return;
      const builtins = st.defaultAgents
        .map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`)
        .join('');
      const customs = st.customAgents.length
        ? `<optgroup label="AI Agent do bạn tạo (${st.customAgents.length})">${st.customAgents
            .map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`)
            .join('')}</optgroup>`
        : '';

      dom.agentSelect.innerHTML = `<optgroup label="Agent tích hợp sẵn">${builtins}</optgroup>${customs}`;
      const active = getActiveAgent();
      dom.agentSelect.value = active.id;

      if (dom.tabCountAgents) {
        dom.tabCountAgents.textContent = String(getAllAgents().length);
      }

      if (dom.agentEditBtn) {
        dom.agentEditBtn.textContent = active.builtin ? 'Nhân bản' : 'Sửa';
      }

      const rt = getActiveRuntimeSummary();
      if (dom.agentRuntimeMeta) {
        dom.agentRuntimeMeta.textContent = rt.label;
      }
      if (dom.agentConnDot) {
        dom.agentConnDot.className = `status-dot ${rt.connected ? 'dot-ok' : 'dot-warn'}`;
      }
    }

    function renderContextStrip() {
      if (!dom.agentContextStrip) return;
      const ctx = host.getContext();
      const active = getActiveAgent();
      const taskLabel = ctx.taskType === 'task1' ? 'Task 1' : 'Task 2';
      const wc = ctx.wordCount || 0;
      const scoreStr =
        ctx.latestScores && Number.isFinite(Number(ctx.latestScores.overall))
          ? `Band ${Number(ctx.latestScores.overall).toFixed(1)}`
          : 'Chưa chấm';
      const toolCount = (active.enabledTools || []).length;

      dom.agentContextStrip.innerHTML = `
        <span>Ngữ cảnh: <strong>${esc(taskLabel)}</strong> · ${wc} từ · ${esc(scoreStr)}</span>
        <span>${toolCount} công cụ đang bật</span>
      `;
    }

    function proposalModeLabel(mode) {
      if (mode === 'replace_snippet') return 'Thay thế đoạn trong bài';
      if (mode === 'append_paragraph') return 'Chèn thêm đoạn cuối bài';
      return 'Cập nhật toàn bộ bài viết';
    }

    function showView(mode) {
      st.viewMode = mode;
      if (dom.chatPanel) dom.chatPanel.classList.toggle('hidden', mode !== 'chat');
      if (dom.builderPanel) dom.builderPanel.classList.toggle('hidden', mode !== 'builder');
      if (dom.connectPanel) dom.connectPanel.classList.toggle('hidden', mode !== 'connect');
    }

    function prefersReducedMotion() {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function isNearBottom(el, threshold = 72) {
      if (!el) return true;
      return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
    }

    function scrollThreadToBottom(force = false) {
      if (!dom.thread) return;
      if (force || isNearBottom(dom.thread)) {
        dom.thread.scrollTop = dom.thread.scrollHeight;
      }
    }

    function appendCaretToBodyHtml(html) {
      if (!html) return html;
      const closingMatch = html.match(/(<\/(?:p|li|blockquote|h4)>)\s*$/);
      if (closingMatch) {
        const idx = html.lastIndexOf(closingMatch[1]);
        return `${html.slice(0, idx)}<span class="agent-caret" aria-hidden="true"></span>${html.slice(idx)}`;
      }
      return `${html}<span class="agent-caret" aria-hidden="true"></span>`;
    }

    function buildToolsHtml(msg) {
      if (!Array.isArray(msg.tools) || !msg.tools.length) return '';
      return `<div class="agent-tool-list">
        ${msg.tools
          .map(
            (t) => `
          <div class="agent-tool-item ${t.done ? '' : 'is-running'}">
            <span class="agent-tool-left">
              <span class="status-dot ${t.done ? 'dot-ok' : 'dot-warn'}"></span>
              <span class="agent-tool-name">${esc(t.label || t.toolName)}</span>
            </span>
            <span class="agent-tool-summary">${esc(t.summary || (t.done ? 'Hoàn thành' : 'Đang chạy...'))}</span>
          </div>
        `
          )
          .join('')}
      </div>`;
    }

    function buildProposalsHtml(msg) {
      if (!Array.isArray(msg.proposals) || !msg.proposals.length) return '';
      return msg.proposals
        .map(
          (p) => `
        <div class="agent-proposal-card" data-proposal-id="${esc(p.id)}">
          <div class="agent-proposal-head">
            <span class="agent-proposal-title">${esc(p.title)}</span>
            <span class="agent-proposal-mode">${esc(proposalModeLabel(p.mode))}</span>
          </div>
          ${p.rationale ? `<p class="agent-proposal-rationale">${esc(p.rationale)}</p>` : ''}
          <div class="agent-proposal-diff">
            ${p.targetText ? `<div class="agent-proposal-old">${esc(p.targetText)}</div>` : ''}
            <div class="agent-proposal-new">${esc(p.newText)}</div>
          </div>
          <div class="agent-proposal-actions">
            ${
              p.applied
                ? '<span class="agent-proposal-status">Đã áp dụng vào khung viết</span>'
                : `<button class="btn btn-primary btn-sm apply-proposal-btn" data-msg-id="${esc(msg.id)}" data-prop-id="${esc(p.id)}" type="button">Áp dụng vào khung viết</button>`
            }
          </div>
        </div>
      `
        )
        .join('');
    }

    function buildAssistantBodyHtml(msg) {
      const visibleText =
        typeof msg.displayedLen === 'number' && msg.displayedLen < msg.content.length
          ? msg.content.slice(0, msg.displayedLen)
          : msg.content;
      const isActivelyAnimating = Boolean(msg.streaming || (typeof msg.displayedLen === 'number' && msg.displayedLen < msg.content.length));

      if (!visibleText.trim()) {
        return `<div class="agent-typing-row">
          <span class="agent-typing-dots" aria-hidden="true"><span></span><span></span><span></span></span>
          <span>${esc(msg.statusText || 'Đang suy nghĩ...')}</span>
        </div>`;
      }

      const rendered = renderSafeMarkdown(visibleText);
      return isActivelyAnimating ? appendCaretToBodyHtml(rendered) : rendered;
    }

    function bindProposalButtonsIn(container, thread) {
      container.querySelectorAll('.apply-proposal-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const msg = thread.find((m) => m.id === btn.dataset.msgId);
          const prop = msg?.proposals?.find((p) => p.id === btn.dataset.propId);
          if (!prop) return;
          const appliedOk = host.applyEditorProposal(prop);
          if (appliedOk) {
            prop.applied = true;
            renderContextStrip();
            updateAssistantMessageDom(msg, thread);
          }
        });
      });

      container.querySelectorAll('.open-connect-cta-btn').forEach((btn) => {
        btn.addEventListener('click', openConnectPanel);
      });
    }

    function updateAssistantMessageDom(msg, thread) {
      if (!dom.thread || !msg) return false;
      const msgEl = dom.thread.querySelector(`[data-msg-id="${msg.id}"]`);
      if (!msgEl) return false;

      const isBusy = Boolean(msg.streaming || (typeof msg.displayedLen === 'number' && msg.displayedLen < msg.content.length));
      msgEl.classList.toggle('is-streaming', isBusy);

      const modeEl = msgEl.querySelector('.agent-msg-mode');
      if (modeEl) {
        modeEl.textContent = isBusy ? msg.statusText || 'Đang trả lời...' : msg.needsAiSetup ? 'Cần kết nối AI' : '';
      }

      const toolsSlot = msgEl.querySelector('.agent-tools-slot');
      if (toolsSlot) {
        const nextTools = buildToolsHtml(msg);
        if (toolsSlot.dataset.sig !== `${msg.tools.length}:${msg.tools.map((t) => `${t.done}:${t.summary}`).join('|')}`) {
          toolsSlot.dataset.sig = `${msg.tools.length}:${msg.tools.map((t) => `${t.done}:${t.summary}`).join('|')}`;
          toolsSlot.innerHTML = nextTools;
        }
      }

      const bodyEl = msgEl.querySelector('.agent-msg-body');
      if (bodyEl) {
        bodyEl.innerHTML = buildAssistantBodyHtml(msg);
      }

      const extrasSlot = msgEl.querySelector('.agent-extras-slot');
      if (extrasSlot) {
        const extrasSig = `${msg.proposals.map((p) => `${p.id}:${p.applied}`).join('|')}|${msg.needsAiSetup}|${msg.notice}`;
        if (extrasSlot.dataset.sig !== extrasSig) {
          extrasSlot.dataset.sig = extrasSig;
          const setupCtaHtml = msg.needsAiSetup
            ? `<div class="agent-setup-cta-row">
                 <button class="btn btn-primary btn-sm open-connect-cta-btn" type="button">Kết nối AI ngay (Gemini / Groq miễn phí)</button>
               </div>`
            : '';
          const noticeHtml =
            msg.notice && !msg.needsAiSetup ? `<div class="agent-notice-bar">${esc(msg.notice)}</div>` : '';
          extrasSlot.innerHTML = `${buildProposalsHtml(msg)}${setupCtaHtml}${noticeHtml}`;
          bindProposalButtonsIn(extrasSlot, thread);
        }
      }

      scrollThreadToBottom(false);
      return true;
    }

    let revealRafId = null;

    function cancelSmoothReveal() {
      if (revealRafId !== null) {
        cancelAnimationFrame(revealRafId);
        revealRafId = null;
      }
    }

    function startSmoothReveal(msg, thread) {
      if (prefersReducedMotion()) {
        msg.displayedLen = msg.content.length;
        updateAssistantMessageDom(msg, thread);
        return;
      }
      if (revealRafId !== null) return;

      const tick = () => {
        revealRafId = null;
        const active = getActiveAgent();
        if (getThread(active.id) !== thread) return;

        const remaining = msg.content.length - (msg.displayedLen || 0);
        if (remaining > 0) {
          // Adaptive smooth cadence: glides smoothly at 60fps without falling behind fast chunks
          const step = msg.streaming
            ? Math.max(2, Math.min(14, Math.ceil(remaining * 0.22)))
            : Math.max(5, Math.min(28, Math.ceil(remaining * 0.35)));
          msg.displayedLen = Math.min(msg.content.length, (msg.displayedLen || 0) + step);
          updateAssistantMessageDom(msg, thread);
          revealRafId = requestAnimationFrame(tick);
          return;
        }

        // Caught up completely — update final caret/streaming state once
        updateAssistantMessageDom(msg, thread);
        if (msg.streaming) {
          // Wait until next chunk triggers startSmoothReveal again
          return;
        }
      };

      revealRafId = requestAnimationFrame(tick);
    }

    function createMessageElement(msg, active, thread) {
      const wrap = document.createElement('div');
      wrap.setAttribute('data-msg-id', msg.id);

      if (msg.role === 'user') {
        wrap.className = 'agent-msg agent-msg-user';
        wrap.innerHTML = `
          <div class="agent-msg-head">
            <span class="agent-msg-author">Bạn</span>
          </div>
          <div class="agent-msg-body">${esc(msg.content)}</div>
        `;
        return wrap;
      }

      const isBusy = Boolean(msg.streaming || (typeof msg.displayedLen === 'number' && msg.displayedLen < msg.content.length));
      wrap.className = `agent-msg agent-msg-assistant${isBusy ? ' is-streaming' : ''}`;
      wrap.innerHTML = `
        <div class="agent-msg-head">
          <span class="agent-msg-author">${esc(msg.agentName || active.name)}</span>
          <span class="agent-msg-mode">${isBusy ? esc(msg.statusText || 'Đang trả lời...') : msg.needsAiSetup ? 'Cần kết nối AI' : ''}</span>
        </div>
        <div class="agent-tools-slot"></div>
        <div class="agent-msg-body"></div>
        <div class="agent-extras-slot"></div>
      `;
      return wrap;
    }

    function renderThread(forceScroll = false) {
      if (!dom.thread) return;
      const active = getActiveAgent();
      const thread = getThread(active.id);

      if (!thread.length) {
        const starters =
          Array.isArray(active.starters) && active.starters.length
            ? active.starters
            : ['Giải thích cách dùng hedging trong Task 2 kèm 3 ví dụ', 'Lập dàn ý chi tiết bám sát đề bài này'];

        dom.thread.innerHTML = `
          <div class="agent-empty">
            <div class="agent-empty-head">
              <h4 class="agent-empty-title">${esc(active.name)}</h4>
              <p class="agent-empty-role">${esc(active.role || 'AI Agent chuyên sâu cho IELTS Writing')}</p>
            </div>
            <div class="agent-starter-list">
              ${starters
                .map(
                  (s, idx) => `
                <button class="agent-starter-btn" data-starter-idx="${idx}" type="button">
                  <span>${esc(s)}</span>
                  <span class="agent-starter-arrow" aria-hidden="true">→</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        `;

        dom.thread.querySelectorAll('.agent-starter-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const text = starters[Number(btn.dataset.starterIdx)];
            if (text) sendMessage(text);
          });
        });
        return;
      }

      // Clear empty state if transitioning to active messages
      if (dom.thread.querySelector('.agent-empty')) {
        dom.thread.innerHTML = '';
      }

      // Remove stale elements if switched agents
      const validIds = new Set(thread.map((m) => m.id));
      Array.from(dom.thread.children).forEach((child) => {
        if (!validIds.has(child.getAttribute('data-msg-id'))) {
          child.remove();
        }
      });

      for (const msg of thread) {
        let el = dom.thread.querySelector(`[data-msg-id="${msg.id}"]`);
        if (!el) {
          el = createMessageElement(msg, active, thread);
          dom.thread.appendChild(el);
        }
        if (msg.role === 'assistant') {
          updateAssistantMessageDom(msg, thread);
        }
      }

      scrollThreadToBottom(forceScroll);
    }

    function setStreamingUI(isStreaming) {
      st.streaming = isStreaming;
      if (dom.sendBtn) dom.sendBtn.disabled = isStreaming;
      if (dom.stopBtn) dom.stopBtn.classList.toggle('hidden', !isStreaming);
      if (dom.input) dom.input.disabled = isStreaming;
    }

    async function sendMessage(rawText) {
      const text = String(rawText !== undefined ? rawText : dom.input?.value || '').trim();
      if (!text || st.streaming) return;

      const active = getActiveAgent();
      const thread = getThread(active.id);

      if (dom.input) dom.input.value = '';

      const historyPayload = thread
        .filter((m) => (m.role === 'user' || (m.role === 'assistant' && m.content && !m.needsAiSetup)))
        .slice(-16)
        .map((m) => ({ role: m.role, content: m.content }));
      historyPayload.push({ role: 'user', content: text });

      thread.push({
        id: `u_${Date.now()}`,
        role: 'user',
        content: text
      });

      const assistantMsg = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        agentName: active.name,
        content: '',
        displayedLen: 0,
        statusText: 'Đang suy nghĩ...',
        tools: [],
        proposals: [],
        notice: '',
        needsAiSetup: false,
        streaming: true
      };
      thread.push(assistantMsg);

      renderThread(true);
      setStreamingUI(true);

      const controller = new AbortController();
      st.abortController = controller;

      try {
        const ctx = host.getContext();
        const res = await fetch('/api/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            agent: {
              id: active.id,
              name: active.name,
              role: active.role,
              model: active.model,
              language: active.language,
              instructions: active.instructions,
              enabledTools: active.enabledTools
            },
            connection: st.connection,
            context: {
              taskType: ctx.taskType,
              promptId: ctx.promptId,
              task1SubType: ctx.task1SubType,
              prompt: ctx.prompt,
              essayText: ctx.essayText,
              latestScores: ctx.latestScores
            },
            messages: historyPayload
          })
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Lỗi máy chủ AI Agent (${res.status})`);
        }

        if (!res.body) throw new Error('Trình duyệt không hỗ trợ luồng phản hồi.');

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const handleEvent = (evt) => {
          if (!evt || typeof evt !== 'object') return;
          if (evt.type === 'status' && typeof evt.text === 'string') {
            assistantMsg.statusText = evt.text;
            updateAssistantMessageDom(assistantMsg, thread);
          } else if (evt.type === 'meta') {
            if (evt.notice) assistantMsg.notice = evt.notice;
            updateAssistantMessageDom(assistantMsg, thread);
          } else if (evt.type === 'tool-call') {
            assistantMsg.statusText = `Đang chạy: ${evt.label || evt.toolName}...`;
            assistantMsg.tools.push({
              toolName: evt.toolName,
              label: evt.label || evt.toolName,
              done: false,
              summary: 'Đang chạy...'
            });
            updateAssistantMessageDom(assistantMsg, thread);
          } else if (evt.type === 'tool-result') {
            assistantMsg.statusText = 'Đang tổng hợp câu trả lời...';
            const pending = [...assistantMsg.tools].reverse().find((t) => t.toolName === evt.toolName && !t.done);
            if (pending) {
              pending.done = true;
              pending.summary = evt.summary || 'Hoàn thành';
            } else {
              assistantMsg.tools.push({
                toolName: evt.toolName,
                label: evt.label || evt.toolName,
                done: true,
                summary: evt.summary || 'Hoàn thành'
              });
            }
            updateAssistantMessageDom(assistantMsg, thread);
          } else if (evt.type === 'text-delta' && typeof evt.text === 'string') {
            assistantMsg.statusText = 'Đang trả lời...';
            assistantMsg.content += evt.text;
            startSmoothReveal(assistantMsg, thread);
          } else if (evt.type === 'editor-proposal' && evt.proposal) {
            assistantMsg.proposals.push({ ...evt.proposal, applied: false });
            updateAssistantMessageDom(assistantMsg, thread);
          } else if (evt.type === 'evaluation-sync' && evt.evaluation) {
            host.onAgentEvaluation(evt.evaluation);
            renderContextStrip();
          } else if (evt.type === 'needs-ai-setup') {
            assistantMsg.needsAiSetup = true;
            updateAssistantMessageDom(assistantMsg, thread);
          } else if (evt.type === 'error') {
            assistantMsg.content += `\n\n**Lỗi:** ${evt.message || 'Không thể xử lý yêu cầu.'}`;
            assistantMsg.displayedLen = assistantMsg.content.length;
            updateAssistantMessageDom(assistantMsg, thread);
          } else if (evt.type === 'done') {
            assistantMsg.streaming = false;
            startSmoothReveal(assistantMsg, thread);
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              handleEvent(JSON.parse(trimmed));
            } catch {
              // Ignore malformed partial chunk
            }
          }
        }

        if (buffer.trim()) {
          try {
            handleEvent(JSON.parse(buffer.trim()));
          } catch {
            // Ignore trailing fragment
          }
        }
      } catch (err) {
        if (err.name === 'AbortError') {
          assistantMsg.notice = 'Đã dừng phản hồi theo yêu cầu.';
        } else {
          assistantMsg.content = assistantMsg.content || `Không thể kết nối AI Agent: ${err.message || 'Lỗi mạng'}.`;
        }
      } finally {
        assistantMsg.streaming = false;
        st.abortController = null;
        setStreamingUI(false);
        startSmoothReveal(assistantMsg, thread);
        if (dom.input) dom.input.focus();
      }
    }

    /* ---------------- AI CONNECTION PANEL ---------------- */

    function syncConnectModelsForProvider(providerId, preferredModel) {
      const p = getProviderInfo(providerId);
      if (!dom.acModel) return;

      if (providerId === 'auto') {
        dom.acModel.innerHTML = '<option value="">Tự động theo cấu hình máy chủ (Vercel Env / OIDC)</option>';
        dom.acKeyFieldWrap?.classList.add('hidden');
        return;
      }

      dom.acKeyFieldWrap?.classList.remove('hidden');
      const models = p?.models || [];
      dom.acModel.innerHTML = models.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
      dom.acModel.value = models.some((m) => m.id === preferredModel) ? preferredModel : p?.defaultModel || '';

      if (dom.acApiKey) {
        dom.acApiKey.placeholder = p?.keyPlaceholder || 'Dán API Key tại đây...';
      }
      if (dom.acKeyHelpLink && p?.keyHelpUrl) {
        dom.acKeyHelpLink.href = p.keyHelpUrl;
        dom.acKeyHelpLink.textContent = `${p.keyHelpLabel || 'Lấy API Key'} ↗`;
      }
    }

    function showConnectFeedback(text, kind) {
      if (!dom.acStatusBox) return;
      dom.acStatusBox.textContent = text;
      dom.acStatusBox.className = `agent-conn-feedback ${kind === 'ok' ? 'is-ok' : kind === 'err' ? 'is-err' : ''}`;
      dom.acStatusBox.classList.remove('hidden');
    }

    function openConnectPanel() {
      if (!dom.acProvider) return;
      dom.acProvider.innerHTML =
        st.providers.map((p) => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('') +
        '<option value="auto">Tự động theo máy chủ (Vercel Env / OIDC)</option>';

      const initProvider = st.connection.provider === 'auto' ? 'google' : st.connection.provider;
      dom.acProvider.value = initProvider;
      syncConnectModelsForProvider(initProvider, st.connection.model);

      if (dom.acApiKey) {
        dom.acApiKey.value = st.connection.apiKey || '';
        dom.acApiKey.type = 'password';
      }
      if (dom.acToggleKeyBtn) dom.acToggleKeyBtn.textContent = 'Hiện key';
      dom.acStatusBox?.classList.add('hidden');
      dom.acClearBtn?.classList.toggle('hidden', !hasActiveUserConnection());

      showView('connect');
      if (dom.acApiKey && initProvider !== 'auto') dom.acApiKey.focus();
    }

    function readConnectDraft() {
      const provider = dom.acProvider.value || 'google';
      return {
        provider,
        apiKey: provider === 'auto' ? '' : dom.acApiKey.value.trim(),
        model: provider === 'auto' ? '' : dom.acModel.value.trim()
      };
    }

    async function handleTestAndSaveConnection(e) {
      e.preventDefault();
      const draft = readConnectDraft();
      if (draft.provider !== 'auto' && draft.provider !== 'gateway' && !draft.apiKey) {
        showConnectFeedback('Vui lòng dán API Key của nhà cung cấp đã chọn trước khi kiểm tra.', 'err');
        dom.acApiKey?.focus();
        return;
      }

      if (dom.acTestSaveBtn) {
        dom.acTestSaveBtn.disabled = true;
        dom.acTestSaveBtn.textContent = 'Đang kiểm tra...';
      }
      showConnectFeedback('Đang gửi yêu cầu kiểm tra kết nối tới mô hình AI...', 'info');

      try {
        const res = await fetch('/api/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'test-connection',
            connection: draft
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          showConnectFeedback(data.error || 'Kết nối thất bại. Hãy kiểm tra lại API Key.', 'err');
          return;
        }

        st.connection = draft;
        saveConnection();
        renderAgentSelector();
        showConnectFeedback(
          `Kết nối thành công: ${data.providerLabel} · ${data.modelId}. Đang quay lại khung chat...`,
          'ok'
        );
        setTimeout(() => {
          showView('chat');
          dom.input?.focus();
        }, 700);
      } catch (err) {
        showConnectFeedback(`Lỗi kiểm tra kết nối: ${err.message || 'Không thể kết nối máy chủ'}.`, 'err');
      } finally {
        if (dom.acTestSaveBtn) {
          dom.acTestSaveBtn.disabled = false;
          dom.acTestSaveBtn.textContent = 'Kiểm tra & Lưu';
        }
      }
    }

    function handleSaveConnectionDirect() {
      const draft = readConnectDraft();
      if (draft.provider !== 'auto' && draft.provider !== 'gateway' && !draft.apiKey) {
        showConnectFeedback('Vui lòng dán API Key trước khi lưu.', 'err');
        dom.acApiKey?.focus();
        return;
      }
      st.connection = draft;
      saveConnection();
      renderAgentSelector();
      showView('chat');
      dom.input?.focus();
    }

    function handleClearConnection() {
      st.connection = { provider: 'auto', apiKey: '', model: '' };
      saveConnection();
      renderAgentSelector();
      showView('chat');
    }

    /* ---------------- AGENT BUILDER / STUDIO ---------------- */

    function renderBuilderModelOptions(selectedModel) {
      if (!dom.abModel) return;
      dom.abModel.innerHTML = st.models
        .map((m) => `<option value="${esc(m.id)}">${esc(m.label)} (${esc(m.provider)}) — ${esc(m.note)}</option>`)
        .join('');
      dom.abModel.value = st.models.some((m) => m.id === selectedModel) ? selectedModel : st.models[0].id;
    }

    function renderBuilderToolsGrid(selectedToolIds) {
      if (!dom.abToolsGrid) return;
      const set = new Set(selectedToolIds || []);
      dom.abToolsGrid.innerHTML = st.tools
        .map(
          (t) => `
        <label class="agent-tool-check">
          <input type="checkbox" value="${esc(t.id)}" ${set.has(t.id) ? 'checked' : ''} />
          <span class="agent-tool-check-body">
            <span class="agent-tool-check-title">${esc(t.label)}</span>
            <span class="agent-tool-check-desc">${esc(t.description)}</span>
          </span>
        </label>
      `
        )
        .join('');
    }

    function populateBuilderForm(agentDraft) {
      dom.abName.value = agentDraft.name || '';
      dom.abRole.value = agentDraft.role || '';
      renderBuilderModelOptions(agentDraft.model || st.models[0].id);
      dom.abLanguage.value = agentDraft.language || 'vi-en';
      dom.abInstructions.value = agentDraft.instructions || '';
      renderBuilderToolsGrid(agentDraft.enabledTools || st.tools.map((t) => t.id));
      dom.abStarters.value = Array.isArray(agentDraft.starters) ? agentDraft.starters.join('\n') : '';
      dom.builderError.classList.add('hidden');
      dom.builderError.textContent = '';
    }

    function openCreateBuilder() {
      st.editingAgentId = null;
      dom.builderTitle.textContent = 'Tạo AI Agent mới trên web';
      dom.builderSub.textContent =
        'Tự thiết lập tên, vai trò, System Prompt, mô hình ưu tiên và bộ công cụ được phép tự gọi.';
      dom.abDeleteBtn.classList.add('hidden');
      populateBuilderForm({
        name: '',
        role: '',
        model: st.models[0].id,
        language: 'vi-en',
        instructions:
          'Bạn là AI Agent hỗ trợ luyện IELTS Writing. Luôn trả lời trực diện đúng câu hỏi của người học như một chuyên gia thực thụ, đưa ví dụ tiếng Anh tự nhiên và cụ thể.',
        enabledTools: ['evaluate_essay', 'generate_outline', 'explain_errors', 'upgrade_vocabulary', 'propose_editor_edit'],
        starters: [
          'Giải thích lỗi ngữ pháp phổ biến nhất ở Band 6.5 → 7.5',
          'Lập dàn ý chi tiết bám sát đề bài hiện tại',
          'Chấm bài viết và chỉ ra điểm yếu cần ưu tiên sửa'
        ]
      });
      showView('builder');
      dom.abName.focus();
    }

    function openEditBuilder() {
      const active = getActiveAgent();
      if (active.builtin) {
        st.editingAgentId = null;
        dom.builderTitle.textContent = `Tạo bản tùy biến từ "${active.name}"`;
        dom.builderSub.textContent = 'Agent mặc định được giữ nguyên; bản tùy biến mới sẽ được lưu riêng trên trình duyệt của bạn.';
        dom.abDeleteBtn.classList.add('hidden');
        populateBuilderForm({
          ...active,
          name: `${active.name} (Tùy biến)`
        });
      } else {
        st.editingAgentId = active.id;
        dom.builderTitle.textContent = `Chỉnh sửa "${active.name}"`;
        dom.builderSub.textContent = 'Cập nhật cấu hình, System Prompt, mô hình hoặc công cụ của AI Agent này.';
        dom.abDeleteBtn.classList.remove('hidden');
        populateBuilderForm(active);
      }
      showView('builder');
      dom.abName.focus();
    }

    function handleSaveAgent(e) {
      e.preventDefault();
      const name = dom.abName.value.trim();
      const role = dom.abRole.value.trim();
      const model = dom.abModel.value;
      const language = dom.abLanguage.value;
      const instructions = dom.abInstructions.value.trim();
      const enabledTools = Array.from(dom.abToolsGrid.querySelectorAll('input[type="checkbox"]:checked')).map(
        (cb) => cb.value
      );
      const starters = dom.abStarters.value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 5);

      if (!name) {
        dom.builderError.textContent = 'Vui lòng đặt tên cho AI Agent.';
        dom.builderError.classList.remove('hidden');
        dom.abName.focus();
        return;
      }
      if (!instructions) {
        dom.builderError.textContent = 'Vui lòng nhập Chỉ dẫn hệ thống (System Prompt).';
        dom.builderError.classList.remove('hidden');
        dom.abInstructions.focus();
        return;
      }
      if (!enabledTools.length) {
        dom.builderError.textContent = 'Hãy chọn ít nhất 1 công cụ cho AI Agent.';
        dom.builderError.classList.remove('hidden');
        return;
      }

      if (st.editingAgentId) {
        const idx = st.customAgents.findIndex((a) => a.id === st.editingAgentId);
        if (idx !== -1) {
          st.customAgents[idx] = {
            ...st.customAgents[idx],
            name,
            role,
            model,
            language,
            instructions,
            enabledTools,
            starters
          };
          st.activeAgentId = st.customAgents[idx].id;
        }
      } else {
        const created = {
          id: `custom_${Date.now().toString(36)}`,
          builtin: false,
          name,
          role,
          model,
          language,
          instructions,
          enabledTools,
          starters: starters.length ? starters : ['Phân tích bài viết hiện tại', 'Lập dàn ý theo đề bài này']
        };
        st.customAgents.unshift(created);
        st.activeAgentId = created.id;
      }

      saveCustomAgents();
      renderAgentSelector();
      renderContextStrip();
      renderThread();
      showView('chat');
    }

    function handleDeleteAgent() {
      if (!st.editingAgentId) return;
      const targetId = st.editingAgentId;
      st.customAgents = st.customAgents.filter((a) => a.id !== targetId);
      delete st.threads[targetId];
      st.activeAgentId = st.defaultAgents[0]?.id || 'builtin-coach';
      st.editingAgentId = null;
      saveCustomAgents();
      renderAgentSelector();
      renderContextStrip();
      renderThread();
      showView('chat');
    }

    function bindAgentEvents() {
      dom.agentSelect?.addEventListener('change', () => {
        cancelSmoothReveal();
        st.activeAgentId = dom.agentSelect.value;
        saveCustomAgents();
        showView('chat');
        renderAgentSelector();
        renderContextStrip();
        renderThread(true);
      });

      dom.agentConnectBtn?.addEventListener('click', () => {
        if (st.viewMode === 'connect') {
          showView('chat');
        } else {
          openConnectPanel();
        }
      });

      dom.agentCreateBtn?.addEventListener('click', openCreateBuilder);
      dom.agentEditBtn?.addEventListener('click', openEditBuilder);
      dom.agentResetChatBtn?.addEventListener('click', () => {
        cancelSmoothReveal();
        if (st.streaming && st.abortController) st.abortController.abort();
        const active = getActiveAgent();
        st.threads[active.id] = [];
        showView('chat');
        renderThread();
      });

      dom.sendBtn?.addEventListener('click', () => sendMessage());
      dom.stopBtn?.addEventListener('click', () => {
        if (st.abortController) st.abortController.abort();
      });

      dom.input?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendMessage();
        }
      });

      // Builder events
      dom.builderPanel?.addEventListener('submit', handleSaveAgent);
      dom.abCancelBtn?.addEventListener('click', () => showView('chat'));
      dom.builderCancelTop?.addEventListener('click', () => showView('chat'));
      dom.abDeleteBtn?.addEventListener('click', handleDeleteAgent);

      document.querySelectorAll('.agent-blueprint-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const bp = BUILDER_BLUEPRINTS[btn.dataset.blueprint];
          if (bp) populateBuilderForm(bp);
        });
      });

      // Connection events
      dom.acBackBtn?.addEventListener('click', () => showView('chat'));
      dom.acProvider?.addEventListener('change', () => {
        syncConnectModelsForProvider(dom.acProvider.value, '');
        dom.acStatusBox?.classList.add('hidden');
      });
      dom.acToggleKeyBtn?.addEventListener('click', () => {
        if (!dom.acApiKey) return;
        const hidden = dom.acApiKey.type === 'password';
        dom.acApiKey.type = hidden ? 'text' : 'password';
        dom.acToggleKeyBtn.textContent = hidden ? 'Ẩn key' : 'Hiện key';
      });
      dom.connectPanel?.addEventListener('submit', handleTestAndSaveConnection);
      dom.acSaveDirectBtn?.addEventListener('click', handleSaveConnectionDirect);
      dom.acClearBtn?.addEventListener('click', handleClearConnection);
    }

    async function hydrateCatalog() {
      try {
        const res = await fetch('/api/agent');
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.models) && data.models.length) st.models = data.models;
        if (Array.isArray(data.providers) && data.providers.length) st.providers = data.providers;
        if (Array.isArray(data.tools) && data.tools.length) st.tools = data.tools;
        if (Array.isArray(data.defaultAgents) && data.defaultAgents.length) st.defaultAgents = data.defaultAgents;
        if (data.gateway && typeof data.gateway === 'object') st.serverGateway = data.gateway;
      } catch {
        // Keep built-in defaults
      }
      renderAgentSelector();
      renderContextStrip();
      renderThread();
    }

    loadPersistedState();
    bindAgentEvents();
    renderAgentSelector();
    renderContextStrip();
    renderThread();
    hydrateCatalog();

    return {
      syncContext() {
        renderContextStrip();
      },
      focusComposer() {
        if (st.viewMode === 'chat' && dom.input) dom.input.focus();
      }
    };
  }

  global.IeltsAgentUI = { createAgentController };
})(window);
