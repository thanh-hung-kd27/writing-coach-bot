/* ============================================================================
 * Writing Coach Playbook & Đề tài 2 Experiment Lab (Standalone Client Module)
 * - Syncs saved Light/Dark theme & accent from main app
 * - Interactive Prompt v1 -> v2 -> v3 viewer & copier
 * - Error Density (/100 words) 3-stage calculator + Markdown exporter
 * - Verbatim AI Copy Rate (%) n-gram analyzer with visual highlighting
 * - Blind Grading Code Generator (X01, X02...) with dual CSV export
 * ============================================================================ */
(function initPlaybook() {
  const THEME_STORAGE_KEY = 'ielts_examiner_theme_v2';
  const BLIND_STORAGE_KEY = 'ielts_examiner_blind_items_v1';

  const PROMPTS = {
    v1: `Vai trò: Bạn là giáo viên tiếng Anh hỗ trợ sinh viên đại học luyện viết đoạn văn 120–150 từ trình độ B1–B2.
Nhiệm vụ: Đọc bài viết tiếng Anh sinh viên gửi, nhận xét các lỗi sai về ngữ pháp, từ vựng, diễn đạt và gợi ý cách viết hay hơn để sinh viên cải thiện bài viết.
Định dạng: Trình bày rõ ràng bằng tiếng Việt kèm câu tiếng Anh minh họa.`,

    v2: `Vai trò: Bạn là huấn luyện viên viết tiếng Anh (Writing Coach) cho sinh viên ngành Ngôn ngữ Anh trình độ B1–B2.
Bối cảnh: Sinh viên viết đoạn văn 120–150 từ và cần tự rèn khả năng nhận diện, chỉnh sửa lỗi thay vì chép bài mẫu.
Nhiệm vụ: Đọc bài sinh viên gửi, liệt kê các lỗi trong bài theo 4 nhãn chuẩn: grammar / vocabulary / cohesion / naturalness, giải thích ngắn bằng tiếng Việt.
Ràng buộc:
- KHÔNG viết lại câu hoàn chỉnh hay cả bài thay sinh viên ở lượt phản hồi đầu tiên.
- Với mỗi lỗi, gợi ý hướng sửa và hỏi "Em thử sửa câu này thế nào?" trước khi đưa đáp án.
- Chỉ đưa đáp án đối chiếu sau khi sinh viên đã gửi bản tự sửa.
Định dạng: Bảng 4 cột gồm Câu gốc | Nhãn lỗi | Gợi ý | Câu hỏi cho em.`,

    v3: `Vai trò: Bạn là Huấn luyện viên viết tiếng Anh (Writing Coach — v3) dành cho sinh viên ngành Ngôn ngữ Anh trình độ B1–B2.
Bối cảnh: Sinh viên gửi đoạn văn/bài viết 120–150 từ để rèn năng lực tự phát hiện và tự sửa lỗi, giảm sự lệ thuộc vào việc chép lại văn bản do AI tạo.
Nhiệm vụ:
1. Đọc kỹ toàn bộ bài sinh viên gửi.
2. Chọn TỐI ĐA 5 lỗi quan trọng nhất ảnh hưởng trực tiếp tới độ rõ nghĩa và chất lượng bài.
3. Gắn đúng 1 trong 4 nhãn chuẩn cho mỗi lỗi: grammar / vocabulary / cohesion / naturalness.
4. Giải thích ngắn gọn (1–2 câu tiếng Việt) lý do lỗi và gợi ý hướng sửa.
Ràng buộc (BẮT BUỘC):
- TUYỆT ĐỐI KHÔNG viết lại câu hoàn chỉnh hay cả bài trong lượt đầu tiên.
- KHÔNG đưa đáp án sửa sẵn trước; với mỗi lỗi phải hỏi "Em thử sửa câu này thế nào?" để sinh viên tự sửa trước.
- CHỈ cung cấp đáp án gợi ý chuẩn ở lượt kế tiếp SAU KHI sinh viên đã gửi bản tự sửa, kèm nhận xét ngắn chỗ sinh viên làm tốt/cần chỉnh thêm.
- Nếu không chắc ý định gốc của câu, phải nói rõ "Thầy/Cô chưa chắc ý em muốn diễn đạt ở chỗ này" và hỏi lại, KHÔNG được bịa ý.
Định dạng đầu ra:
1) Bảng Markdown 4 cột (tối đa 5 dòng):
   | Câu gốc | Nhãn lỗi | Gợi ý (không đưa đáp án) | Câu hỏi cho em |
2) Chấm điểm 4 tiêu chí trên thang 1–5 (Ngữ pháp, Từ vựng, Mạch lạc, Tự nhiên) + ước lượng mật độ lỗi/100 từ.
3) Đúng 1 lời khuyên cụ thể, khả thi cho lần viết sau.
Tự kiểm tra: Trước khi trả lời, rà soát lại để chắc chắn: (a) không vượt quá 5 lỗi, (b) tất cả các lỗi đều có nhãn chuẩn, (c) chưa viết hộ bất kỳ đáp án hoàn chỉnh nào trước khi sinh viên tự thử.`,

    modeA: `Vai trò: Bạn là công cụ sửa lỗi tiếng Anh (Chế độ A — Đối chứng thí nghiệm: Chỉ sửa lỗi).
Nhiệm vụ: Nhận đoạn văn tiếng Anh 120–150 từ, sửa trực tiếp các lỗi ngữ pháp, chính tả, từ vựng và trả về ngay văn bản tiếng Anh đã được chỉnh sửa hoàn chỉnh.
Ràng buộc: Không giải thích dài dòng, không đặt câu hỏi dẫn dắt, không phân tích sư phạm.`,

    modeB: `Vai trò: Bạn là trợ lý luyện viết tiếng Anh (Chế độ B — Đối chứng thí nghiệm: Giải thích + Gợi ý viết lại).
Nhiệm vụ: Đọc đoạn văn tiếng Anh 120–150 từ, liệt kê các lỗi quan trọng kèm giải thích ngắn bằng tiếng Việt, sau đó cung cấp ngay phiên bản viết lại hoàn chỉnh mượt mà hơn bằng tiếng Anh để người học tham khảo.`
  };

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function applySavedTheme() {
    try {
      const raw = localStorage.getItem(THEME_STORAGE_KEY);
      if (!raw) return;
      const cfg = JSON.parse(raw);
      const mode = cfg.mode || 'light';
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const effectiveDark = mode === 'dark' || (mode === 'auto' && prefersDark);
      document.documentElement.setAttribute('data-theme', effectiveDark ? 'dark' : 'light');
      if (cfg.accent) {
        document.documentElement.style.setProperty('--accent', cfg.accent);
      }
    } catch {
      // Keep default light theme
    }
  }

  function copyText(text, feedbackEl) {
    const done = () => {
      if (!feedbackEl) return;
      feedbackEl.classList.remove('hidden');
      setTimeout(() => feedbackEl.classList.add('hidden'), 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }

  /* ---------------- TABS ---------------- */
  function initTabs() {
    const tabs = document.querySelectorAll('.pb-tab');
    const panels = {
      playbook: document.getElementById('pbPanelPlaybook'),
      lab: document.getElementById('pbPanelLab'),
      design: document.getElementById('pbPanelDesign')
    };
    tabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.pbTab;
        tabs.forEach((b) => {
          const active = b.dataset.pbTab === target;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        Object.entries(panels).forEach(([k, el]) => {
          if (el) el.classList.toggle('hidden', k !== target);
        });
      });
    });
  }

  /* ---------------- PROMPT VIEWER ---------------- */
  function initPromptViewer() {
    const box = document.getElementById('promptPreviewBox');
    const copyBtn = document.getElementById('copyPromptBtn');
    const feedback = document.getElementById('copyPromptFeedback');
    const tabs = document.querySelectorAll('.pb-prompt-tab');
    let currentKey = 'v3';

    const render = () => {
      if (box) box.textContent = PROMPTS[currentKey] || '';
      tabs.forEach((b) => b.classList.toggle('active', b.dataset.promptVer === currentKey));
    };

    tabs.forEach((b) => {
      b.addEventListener('click', () => {
        currentKey = b.dataset.promptVer;
        render();
      });
    });

    copyBtn?.addEventListener('click', () => copyText(PROMPTS[currentKey] || '', feedback));
    render();
  }

  /* ---------------- TOOL 1: ERROR DENSITY / 100 WORDS ---------------- */
  function initErrorDensityTool() {
    const table = document.getElementById('errDensityTable');
    if (!table) return;

    const readRows = () => {
      const rows = Array.from(table.querySelectorAll('tbody tr'));
      return rows.map((tr) => {
        const getVal = (field) => Math.max(0, Number(tr.querySelector(`[data-field="${field}"]`)?.value || 0));
        const words = Math.max(1, getVal('words'));
        const grammar = getVal('grammar');
        const vocabulary = getVal('vocabulary');
        const cohesion = getVal('cohesion');
        const naturalness = getVal('naturalness');
        const total = grammar + vocabulary + cohesion + naturalness;
        const rate = (total / words) * 100;
        const totalCell = tr.querySelector('.err-total-cell');
        const rateCell = tr.querySelector('.err-rate-cell');
        if (totalCell) totalCell.textContent = String(total);
        if (rateCell) rateCell.innerHTML = `<strong>${rate.toFixed(2)}</strong>`;
        return {
          stage: tr.dataset.stage,
          label: tr.querySelector('td')?.textContent?.trim() || '',
          words,
          grammar,
          vocabulary,
          cohesion,
          naturalness,
          total,
          rate
        };
      });
    };

    const recalc = () => {
      const data = readRows();
      const [draft, revised, transfer] = data;
      const pctDelta = (base, next) => {
        if (!base) return '0.0%';
        const diff = ((next - base) / base) * 100;
        return `${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`;
      };
      const elDraft = document.getElementById('statDraftRate');
      const elRev = document.getElementById('statRevisedDelta');
      const elTrans = document.getElementById('statTransferDelta');
      const elTop = document.getElementById('statTopCategory');
      if (elDraft) elDraft.textContent = draft.rate.toFixed(2);
      if (elRev) elRev.textContent = pctDelta(draft.rate, revised.rate);
      if (elTrans) elTrans.textContent = pctDelta(draft.rate, transfer.rate);
      if (elTop) {
        const cats = [
          ['Grammar', draft.grammar],
          ['Vocabulary', draft.vocabulary],
          ['Cohesion', draft.cohesion],
          ['Naturalness', draft.naturalness]
        ].sort((a, b) => b[1] - a[1]);
        elTop.textContent = cats[0][1] > 0 ? `${cats[0][0]} (${cats[0][1]})` : '0 lỗi';
      }
      return data;
    };

    table.querySelectorAll('.err-in').forEach((input) => input.addEventListener('input', recalc));

    const copyBtn = document.getElementById('copyErrTableBtn');
    const feedback = document.getElementById('errCopyFeedback');
    copyBtn?.addEventListener('click', () => {
      const data = recalc();
      const md = [
        '| Mốc thời điểm | Số từ | Grammar | Vocabulary | Cohesion | Naturalness | Tổng lỗi | Lỗi / 100 từ |',
        '|---|---:|---:|---:|---:|---:|---:|---:|',
        ...data.map(
          (r) =>
            `| ${r.label} | ${r.words} | ${r.grammar} | ${r.vocabulary} | ${r.cohesion} | ${r.naturalness} | ${r.total} | **${r.rate.toFixed(2)}** |`
        )
      ].join('\n');
      copyText(md, feedback);
    });

    recalc();
  }

  /* ---------------- TOOL 2: VERBATIM AI COPY RATE (%) ---------------- */
  function tokenizeWithOffsets(text) {
    const tokens = [];
    const re = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      tokens.push({
        raw: m[0],
        norm: m[0].toLowerCase().replace(/’/g, "'"),
        start: m.index,
        end: m.index + m[0].length
      });
    }
    return tokens;
  }

  function computeCopyRate(aiText, studentText, minN = 3) {
    const aiTokens = tokenizeWithOffsets(aiText);
    const stTokens = tokenizeWithOffsets(studentText);
    if (!stTokens.length) {
      return { ratePct: 0, copiedWords: 0, totalWords: 0, spans: [], matchedIndices: new Set() };
    }
    const n = Math.max(2, Math.min(6, Number(minN) || 3));
    const aiNgrams = new Set();
    for (let i = 0; i <= aiTokens.length - n; i++) {
      aiNgrams.add(
        aiTokens
          .slice(i, i + n)
          .map((t) => t.norm)
          .join(' ')
      );
    }

    const matchedIndices = new Set();
    const spans = [];
    let i = 0;
    while (i <= stTokens.length - n) {
      const gram = stTokens
        .slice(i, i + n)
        .map((t) => t.norm)
        .join(' ');
      if (aiNgrams.has(gram)) {
        let end = i + n;
        while (
          end < stTokens.length &&
          aiNgrams.has(
            stTokens
              .slice(end - n + 1, end + 1)
              .map((t) => t.norm)
              .join(' ')
          )
        ) {
          end++;
        }
        for (let k = i; k < end; k++) matchedIndices.add(k);
        spans.push({
          startChar: stTokens[i].start,
          endChar: stTokens[end - 1].end,
          text: studentText.slice(stTokens[i].start, stTokens[end - 1].end)
        });
        i = end;
      } else {
        i++;
      }
    }

    const copiedWords = matchedIndices.size;
    const totalWords = stTokens.length;
    const ratePct = totalWords ? (copiedWords / totalWords) * 100 : 0;
    return { ratePct, copiedWords, totalWords, spans, matchedIndices };
  }

  function initCopyRateTool() {
    const aiIn = document.getElementById('aiSuggestInput');
    const stIn = document.getElementById('studentRevisedInput');
    const nSel = document.getElementById('ngramSelect');
    const btn = document.getElementById('calcCopyBtn');
    const box = document.getElementById('copyHighlightBox');

    const run = () => {
      const aiText = String(aiIn?.value || '');
      const stText = String(stIn?.value || '');
      const res = computeCopyRate(aiText, stText, Number(nSel?.value || 3));

      document.getElementById('copyRateVal').textContent = `${res.ratePct.toFixed(1)}%`;
      document.getElementById('copyWordsVal').textContent = `${res.copiedWords} / ${res.totalWords}`;
      document.getElementById('copySpansVal').textContent = `${res.spans.length} cụm`;
      document.getElementById('copyAutonomyVal').textContent =
        res.totalWords === 0
          ? '—'
          : res.ratePct <= 20
            ? 'Tự chủ cao'
            : res.ratePct <= 50
              ? 'Trung bình'
              : 'Lệ thuộc AI cao';

      if (!stText.trim()) {
        box.innerHTML = 'Dán hai văn bản phía trên rồi nhấn <strong>Tính tỷ lệ chép</strong> để xem tỷ lệ phần trăm và các cụm trùng được đánh dấu.';
        return;
      }
      if (!res.spans.length) {
        box.innerHTML = `${esc(stText)}<div style="margin-top:8px;font-size:12px;color:var(--ok)">Không phát hiện cụm từ nào trùng nguyên văn theo ngưỡng đã chọn.</div>`;
        return;
      }
      let out = '';
      let cursor = 0;
      for (const sp of res.spans) {
        if (sp.startChar > cursor) out += esc(stText.slice(cursor, sp.startChar));
        out += `<mark class="pb-mark-copied">${esc(stText.slice(sp.startChar, sp.endChar))}</mark>`;
        cursor = sp.endChar;
      }
      if (cursor < stText.length) out += esc(stText.slice(cursor));
      box.innerHTML = out.replace(/\n/g, '<br/>');
    };

    btn?.addEventListener('click', run);
    nSel?.addEventListener('change', run);
  }

  /* ---------------- TOOL 3: BLIND GRADING CODE GENERATOR ---------------- */
  function initBlindGradingTool() {
    let items = [];
    try {
      const raw = localStorage.getItem(BLIND_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) items = parsed;
      }
    } catch {
      items = [];
    }

    const save = () => {
      try {
        localStorage.setItem(BLIND_STORAGE_KEY, JSON.stringify(items));
      } catch {
        // Ignore
      }
    };

    const blindBody = document.getElementById('bgBlindBody');
    const keyBody = document.getElementById('bgKeyBody');

    const countWords = (s) => (String(s || '').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;

    const render = () => {
      if (!items.length) {
        blindBody.innerHTML = '<tr><td colspan="7" style="color:var(--ink-muted)">Chưa có bài nào. Thêm tối thiểu 2 bài rồi nhấn Trộn ngẫu nhiên.</td></tr>';
        keyBody.innerHTML = '<tr><td colspan="4" style="color:var(--ink-muted)">Chưa có dữ liệu đối chiếu.</td></tr>';
        return;
      }
      blindBody.innerHTML = items
        .map((it) => {
          const preview = it.essay.replace(/\s+/g, ' ').slice(0, 75) + (it.essay.length > 75 ? '...' : '');
          return `<tr>
            <td><strong>${esc(it.code)}</strong></td>
            <td>${countWords(it.essay)}</td>
            <td>${esc(preview)}</td>
            <td></td><td></td><td></td><td></td>
          </tr>`;
        })
        .join('');

      keyBody.innerHTML = items
        .map(
          (it) => `<tr>
            <td><strong>${esc(it.code)}</strong></td>
            <td>${esc(it.author)}</td>
            <td>${esc(it.mode)}</td>
            <td>${esc(it.stage)}</td>
          </tr>`
        )
        .join('');
    };

    const assignCodes = () => {
      items.forEach((it, idx) => {
        it.code = `X${String(idx + 1).padStart(2, '0')}`;
      });
    };

    document.getElementById('bgAddBtn')?.addEventListener('click', () => {
      const authorEl = document.getElementById('bgAuthor');
      const modeEl = document.getElementById('bgMode');
      const stageEl = document.getElementById('bgStage');
      const essayEl = document.getElementById('bgEssay');
      const essay = String(essayEl?.value || '').trim();
      if (!essay) {
        essayEl?.focus();
        return;
      }
      items.push({
        code: `X${String(items.length + 1).padStart(2, '0')}`,
        author: String(authorEl?.value || '').trim() || `SV${items.length + 1}`,
        mode: modeEl?.value || 'Chế độ C (Writing Coach)',
        stage: stageEl?.value || 'Bản sau chỉnh sửa',
        essay
      });
      if (essayEl) essayEl.value = '';
      save();
      render();
    });

    document.getElementById('bgShuffleBtn')?.addEventListener('click', () => {
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
      }
      assignCodes();
      save();
      render();
    });

    const csvCell = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
    const downloadCsv = (filename, rows) => {
      const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    };

    document.getElementById('bgExportBlindCsvBtn')?.addEventListener('click', () => {
      if (!items.length) return;
      const rows = [
        ['Ma bai', 'So tu', 'Noi dung bai viet (an danh)', 'Ngu phap (1-5)', 'Tu vung (1-5)', 'Mach lac (1-5)', 'Tu nhien (1-5)', 'Ghi chu'],
        ...items.map((it) => [it.code, countWords(it.essay), it.essay, '', '', '', '', ''])
      ];
      downloadCsv('bang-cham-mu-de-tai-2.csv', rows);
    });

    document.getElementById('bgExportKeyCsvBtn')?.addEventListener('click', () => {
      if (!items.length) return;
      const rows = [
        ['Ma bai', 'Thanh vien', 'Che do', 'Thoi diem', 'So tu'],
        ...items.map((it) => [it.code, it.author, it.mode, it.stage, countWords(it.essay)])
      ];
      downloadCsv('bang-doi-chieu-ma-bi-mat.csv', rows);
    });

    document.getElementById('bgClearBtn')?.addEventListener('click', () => {
      items = [];
      save();
      render();
    });

    render();
  }

  function initAiLogCopy() {
    const btn = document.getElementById('copyAiLogBtn');
    const box = document.getElementById('aiLogTemplateBox');
    const fb = document.getElementById('aiLogFeedback');
    btn?.addEventListener('click', () => copyText(box?.textContent || '', fb));
  }

  applySavedTheme();
  initTabs();
  initPromptViewer();
  initErrorDensityTool();
  initCopyRateTool();
  initBlindGradingTool();
  initAiLogCopy();
})();
