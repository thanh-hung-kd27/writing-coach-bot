/* ============================================================================
 * IELTS Writing Examiner — Web AI Agent Studio & Chat Module
 * - Built-in Coach / PhD Editor / Task 1 Strategist + Custom Web Agent Builder
 * - Vercel AI SDK + AI Gateway NDJSON streaming with seamless local fallback
 * - Live tool execution traces & 1-click Editor Proposal application
 * ============================================================================ */
(function initAgentModule(global) {
  const CUSTOM_AGENTS_KEY = 'ielts_examiner_custom_agents_v1';
  const ACTIVE_AGENT_KEY = 'ielts_examiner_active_agent_v1';

  const FALLBACK_MODELS = [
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
      model: 'google/gemini-2.5-flash',
      language: 'vi-en',
      instructions:
        'Bạn là IELTS Writing Examiner & Coach chuyên sâu chuẩn khảo thí (Band 0.0–9.0). Luôn bám sát đề bài, bài viết thực tế của người học và các công cụ khảo thí. Không bơm điểm lịch sự, không viết văn mẫu sáo rỗng.',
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
        'Bạn là biên tập viên học thuật bậc Tiến sĩ (PhD Academic Writing Editor). Tập trung danh từ hóa tự nhiên, collocation học thuật chuẩn xác, hedging và cấu trúc câu đa tầng dựa trên đúng ý tưởng gốc.',
      enabledTools: ['evaluate_essay', 'upgrade_vocabulary', 'rewrite_phd_style', 'propose_editor_edit'],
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
      model: 'google/gemini-2.5-flash',
      language: 'vi-en',
      instructions:
        'Bạn là chuyên gia IELTS Academic Writing Task 1. Luôn kiểm tra Overview, đối chiếu độ chính xác số liệu & đơn vị theo đề gốc, tối ưu cách nhóm dữ liệu so sánh hoặc trình tự nhân–quả.',
      enabledTools: ['evaluate_essay', 'generate_outline', 'explain_errors', 'propose_editor_edit'],
      starters: [
        'Lập dàn ý Overview + cách nhóm số liệu cho đề Task 1 này',
        'Kiểm tra xem bài viết đã đủ số liệu & xu hướng chính chưa',
        'Viết giúp câu Overview sắc nét và đề xuất chèn vào khung viết'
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
        'Bạn là giám khảo IELTS cực kỳ nghiêm khắc, chuyên phát hiện lỗi lệch trọng tâm, lập luận thiếu chiều sâu, từ nối máy móc và lỗi ngữ pháp hệ thống. Luôn chấm trước bằng evaluate_essay và explain_errors, trích dẫn đúng câu sai trong bài và chỉ ra bước sửa ưu tiên số 1 để tăng band thực chất.',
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
        'Bạn là chuyên gia từ vựng học thuật IELTS & văn phong PhD. Luôn dùng upgrade_vocabulary và rewrite_phd_style trước khi trả lời. Với mỗi từ/cụm thay thế, phải trích câu gốc và giải thích ngắn gọn lý do vì sao từ mới tự nhiên, chính xác hơn trong ngữ cảnh học thuật (tránh từ đao to búa lớn dùng ép).',
      enabledTools: ['upgrade_vocabulary', 'rewrite_phd_style', 'propose_editor_edit'],
      starters: [
        'Nâng cấp các từ vựng phổ thông trong bài và giải thích lý do dùng từ',
        'Biên tập bài viết sang PhD Academic Style và tạo nút áp dụng',
        'Kiểm tra các từ bị lặp quá nhiều và gợi ý cách paraphrase tự nhiên'
      ]
    },
    tutor: {
      name: 'Gia sư dẫn dắt từng bước',
      role: 'Hướng dẫn lập dàn ý, triển khai ý và luyện từng đoạn',
      model: 'google/gemini-2.5-flash',
      language: 'vi-en',
      instructions:
        'Bạn là gia sư IELTS Writing tận tâm, hướng dẫn từng bước rõ ràng. Trước khi viết thay người học, hãy lập dàn ý chặt chẽ theo đúng dạng đề, giải thích cấu trúc đoạn (Topic sentence → Explanation → Example → Hedging), rồi đề xuất từng đoạn nhỏ để người học duyệt đưa vào khung viết.',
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

  /**
   * Safe minimalist Markdown renderer for Agent messages.
   * Always HTML-escapes raw text first before transforming headings, bold, code, quotes, and lists.
   */
  function renderSafeMarkdown(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    if (!text.trim()) return '<p class="muted-copy">Đang xử lý...</p>';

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
      agentCreateBtn: document.getElementById('agentCreateBtn'),
      agentEditBtn: document.getElementById('agentEditBtn'),
      agentResetChatBtn: document.getElementById('agentResetChatBtn'),
      agentContextStrip: document.getElementById('agentContextStrip'),

      chatPanel: document.getElementById('agentChatPanel'),
      thread: document.getElementById('agentThread'),
      input: document.getElementById('agentInput'),
      toolHint: document.getElementById('agentToolHint'),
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
      abSaveBtn: document.getElementById('abSaveBtn')
    };

    const st = {
      models: [...FALLBACK_MODELS],
      tools: [...FALLBACK_TOOLS],
      defaultAgents: [...FALLBACK_DEFAULT_AGENTS],
      customAgents: [],
      gateway: { configured: false, method: 'local-only', label: 'Chế độ cục bộ miễn phí' },

      activeAgentId: 'builtin-coach',
      viewMode: 'chat', // 'chat' | 'builder'
      editingAgentId: null, // null when creating new

      // threads[agentId] = [{ id, role, content, tools: [], proposals: [], notice, streaming }]
      threads: {},
      streaming: false,
      abortController: null
    };

    function loadCustomAgents() {
      try {
        const raw = localStorage.getItem(CUSTOM_AGENTS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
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
        // Ignore storage read errors
      }
    }

    function saveCustomAgents() {
      try {
        localStorage.setItem(CUSTOM_AGENTS_KEY, JSON.stringify(st.customAgents));
        localStorage.setItem(ACTIVE_AGENT_KEY, st.activeAgentId);
      } catch {
        // Ignore storage quota errors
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

    function getModelLabel(modelId) {
      const m = st.models.find((item) => item.id === modelId);
      return m ? m.label : modelId;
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
        dom.agentEditBtn.textContent = active.builtin ? 'Nhân bản & sửa' : 'Sửa';
      }

      if (dom.agentRuntimeMeta) {
        const modeText = st.gateway.configured ? st.gateway.label : 'Cục bộ miễn phí · Sẵn sàng AI Gateway';
        dom.agentRuntimeMeta.textContent = `${getModelLabel(active.model)} · ${modeText}`;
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

    function renderThread() {
      if (!dom.thread) return;
      const active = getActiveAgent();
      const thread = getThread(active.id);

      if (!thread.length) {
        const starters = Array.isArray(active.starters) && active.starters.length
          ? active.starters
          : ['Lập dàn ý theo đề bài này', 'Chấm điểm & chỉ ra điểm yếu trong bài viết'];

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

      dom.thread.innerHTML = thread
        .map((msg) => {
          if (msg.role === 'user') {
            return `
              <div class="agent-msg agent-msg-user">
                <div class="agent-msg-head">
                  <span class="agent-msg-author">Bạn</span>
                </div>
                <div class="agent-msg-body">${esc(msg.content)}</div>
              </div>
            `;
          }

          const toolsHtml =
            Array.isArray(msg.tools) && msg.tools.length
              ? `<div class="agent-tool-list">
                  ${msg.tools
                    .map(
                      (t) => `
                    <div class="agent-tool-item">
                      <span class="agent-tool-left">
                        <span class="status-dot ${t.done ? 'dot-ok' : 'dot-warn'}"></span>
                        <span class="agent-tool-name">${esc(t.label || t.toolName)}</span>
                      </span>
                      <span class="agent-tool-summary">${esc(t.summary || (t.done ? 'Hoàn thành' : 'Đang chạy...'))}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : '';

          const proposalsHtml =
            Array.isArray(msg.proposals) && msg.proposals.length
              ? msg.proposals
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
                  .join('')
              : '';

          const noticeHtml = msg.notice ? `<div class="agent-notice-bar">${esc(msg.notice)}</div>` : '';

          return `
            <div class="agent-msg agent-msg-assistant">
              <div class="agent-msg-head">
                <span class="agent-msg-author">${esc(msg.agentName || active.name)}</span>
                <span class="agent-msg-mode">${msg.streaming ? 'Đang phản hồi...' : esc(msg.modeLabel || '')}</span>
              </div>
              ${toolsHtml}
              <div class="agent-msg-body">${renderSafeMarkdown(msg.content)}</div>
              ${proposalsHtml}
              ${noticeHtml}
            </div>
          `;
        })
        .join('');

      dom.thread.querySelectorAll('.apply-proposal-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const msg = thread.find((m) => m.id === btn.dataset.msgId);
          const prop = msg?.proposals?.find((p) => p.id === btn.dataset.propId);
          if (!prop) return;
          const appliedOk = host.applyEditorProposal(prop);
          if (appliedOk) {
            prop.applied = true;
            renderContextStrip();
            renderThread();
          }
        });
      });

      dom.thread.scrollTop = dom.thread.scrollHeight;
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

      if (dom.input) {
        dom.input.value = '';
      }

      const historyPayload = thread
        .filter((m) => m.role === 'user' || (m.role === 'assistant' && m.content))
        .slice(-14)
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
        tools: [],
        proposals: [],
        notice: '',
        modeLabel: '',
        streaming: true
      };
      thread.push(assistantMsg);

      renderThread();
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

        if (!res.body) {
          throw new Error('Trình duyệt không hỗ trợ luồng phản hồi.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const handleEvent = (evt) => {
          if (!evt || typeof evt !== 'object') return;
          if (evt.type === 'meta') {
            assistantMsg.modeLabel = evt.mode === 'gateway' ? 'AI Gateway' : 'Cục bộ miễn phí';
            if (evt.mode === 'local-fallback' && evt.notice) {
              assistantMsg.notice = evt.notice;
            }
          } else if (evt.type === 'tool-call') {
            assistantMsg.tools.push({
              toolName: evt.toolName,
              label: evt.label || evt.toolName,
              done: false,
              summary: 'Đang chạy...'
            });
          } else if (evt.type === 'tool-result') {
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
          } else if (evt.type === 'text-delta' && typeof evt.text === 'string') {
            assistantMsg.content += evt.text;
          } else if (evt.type === 'editor-proposal' && evt.proposal) {
            assistantMsg.proposals.push({ ...evt.proposal, applied: false });
          } else if (evt.type === 'evaluation-sync' && evt.evaluation) {
            host.onAgentEvaluation(evt.evaluation);
            renderContextStrip();
          } else if (evt.type === 'error') {
            assistantMsg.content += `\n\n**Lỗi:** ${evt.message || 'Không thể xử lý yêu cầu.'}`;
          } else if (evt.type === 'done') {
            assistantMsg.streaming = false;
          }
          renderThread();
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
            // Ignore trailing incomplete fragment
          }
        }
      } catch (err) {
        if (err.name === 'AbortError') {
          assistantMsg.notice = 'Đã dừng phản hồi theo yêu cầu.';
        } else {
          assistantMsg.content =
            assistantMsg.content || `Không thể kết nối AI Agent: ${err.message || 'Lỗi mạng'}.`;
        }
      } finally {
        assistantMsg.streaming = false;
        st.abortController = null;
        setStreamingUI(false);
        renderThread();
        if (dom.input) dom.input.focus();
      }
    }

    /* ---------------- AGENT BUILDER / STUDIO ---------------- */

    function renderBuilderModelOptions(selectedModel) {
      if (!dom.abModel) return;
      dom.abModel.innerHTML = st.models
        .map(
          (m) =>
            `<option value="${esc(m.id)}">${esc(m.label)} (${esc(m.provider)}) — ${esc(m.note)}</option>`
        )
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

    function showView(mode) {
      st.viewMode = mode;
      if (dom.chatPanel) dom.chatPanel.classList.toggle('hidden', mode !== 'chat');
      if (dom.builderPanel) dom.builderPanel.classList.toggle('hidden', mode !== 'builder');
    }

    function openCreateBuilder() {
      st.editingAgentId = null;
      dom.builderTitle.textContent = 'Tạo AI Agent mới trên web';
      dom.builderSub.textContent =
        'Tự thiết lập tên, vai trò, System Prompt, mô hình AI Gateway và bộ công cụ được phép tự gọi.';
      dom.abDeleteBtn.classList.add('hidden');
      populateBuilderForm({
        name: '',
        role: '',
        model: st.models[0].id,
        language: 'vi-en',
        instructions:
          'Bạn là AI Agent hỗ trợ luyện IELTS Writing. Luôn bám sát đề bài và bài viết thực tế của người học, trả lời ngắn gọn, sắc bén và đề xuất cải thiện cụ thể.',
        enabledTools: ['evaluate_essay', 'generate_outline', 'explain_errors', 'upgrade_vocabulary', 'propose_editor_edit'],
        starters: [
          'Lập dàn ý chuẩn cho đề bài hiện tại',
          'Chấm và chỉ ra điểm yếu cần sửa trước tiên',
          'Nâng cấp từ vựng kèm lý do nên dùng từng từ'
        ]
      });
      showView('builder');
      dom.abName.focus();
    }

    function openEditBuilder() {
      const active = getActiveAgent();
      if (active.builtin) {
        // Clone built-in agent into a fresh customizable agent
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
        dom.builderError.textContent = 'Vui lòng nhập Chỉ dẫn hệ thống (System Prompt) để định hướng cách Agent hoạt động.';
        dom.builderError.classList.remove('hidden');
        dom.abInstructions.focus();
        return;
      }
      if (!enabledTools.length) {
        dom.builderError.textContent = 'Hãy chọn ít nhất 1 công cụ để AI Agent có thể thao tác với bài viết.';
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
        st.activeAgentId = dom.agentSelect.value;
        saveCustomAgents();
        showView('chat');
        renderAgentSelector();
        renderContextStrip();
        renderThread();
      });

      dom.agentCreateBtn?.addEventListener('click', openCreateBuilder);
      dom.agentEditBtn?.addEventListener('click', openEditBuilder);
      dom.agentResetChatBtn?.addEventListener('click', () => {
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
    }

    async function hydrateCatalog() {
      try {
        const res = await fetch('/api/agent');
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.models) && data.models.length) st.models = data.models;
        if (Array.isArray(data.tools) && data.tools.length) st.tools = data.tools;
        if (Array.isArray(data.defaultAgents) && data.defaultAgents.length) st.defaultAgents = data.defaultAgents;
        if (data.gateway && typeof data.gateway === 'object') st.gateway = data.gateway;
      } catch {
        // Keep built-in defaults seamlessly
      }
      renderAgentSelector();
      renderContextStrip();
      renderThread();
    }

    loadCustomAgents();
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
        if (st.viewMode === 'chat' && dom.input) {
          dom.input.focus();
        }
      }
    };
  }

  global.IeltsAgentUI = { createAgentController };
})(window);
