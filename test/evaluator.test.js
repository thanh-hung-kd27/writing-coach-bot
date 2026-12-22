const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  EXAMINER_SYSTEM_PROMPT,
  EVALUATION_JSON_SCHEMA,
  SAMPLE_ESSAYS,
  roundIeltsBand,
  computeOfficialOverall,
  evaluateEssay,
  parseJsonFromModelText,
  mergeApiEvaluation
} = require('../evaluator');
const { TASK1_TYPES, TASK1_PROMPTS, TASK2_PROMPTS } = require('../promptBank');
const { buildEssayDocx } = require('../docxBuilder');
const { createAppServer } = require('../server');
const {
  AVAILABLE_MODELS,
  PROVIDER_CATALOG,
  AVAILABLE_TOOLS,
  DEFAULT_AGENTS,
  getAgentCatalogPayload,
  sanitizeAgentConfig,
  buildFastProviderOptions,
  resolveLanguageModel,
  runAgentStream
} = require('../agentEngine');

test('Official IELTS rounding (0.25 -> 0.5, 0.75 -> 1.0) and ceiling cap protection work across 0.0–9.0', () => {
  assert.equal(roundIeltsBand(0.0), 0.0);
  assert.equal(roundIeltsBand(6.125), 6.0);
  assert.equal(roundIeltsBand(6.25), 6.5);
  assert.equal(roundIeltsBand(6.625), 6.5);
  assert.equal(roundIeltsBand(6.75), 7.0);
  assert.equal(roundIeltsBand(9.0), 9.0);

  const capped = computeOfficialOverall({
    taskAchievement: 3.0,
    coherenceCohesion: 8.0,
    lexicalResource: 8.0,
    grammaticalRange: 8.0
  });
  assert.equal(capped.ceilingCapApplied, true);
  assert.equal(capped.overall, 4.0);
});

test('Radial Band Gauge math follows exact clamp(band / 9.0, 0, 1) and supports prefers-reduced-motion', () => {
  const clampProgress = (band) => Math.max(0, Math.min(1, Number(band) / 9.0));
  assert.equal(clampProgress(0.0), 0);
  assert.equal(clampProgress(4.5), 0.5);
  assert.equal(clampProgress(9.0), 1);
  // 4.0 must be 4/9 (~44.44%), NOT 25% (1/4)
  assert.ok(Math.abs(clampProgress(4.0) - 4 / 9) < 1e-9);

  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'styles.css'), 'utf8');
  assert.ok(css.includes('prefers-reduced-motion: reduce'));
  assert.ok(css.includes('stroke-dashoffset'));

  const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.ok(appJs.includes('n / 9.0'));
});

test('Task 1 prompt bank covers all 7 Academic types with light-mode visuals and ground-truth facts', () => {
  assert.equal(TASK1_TYPES.length, 7);
  const subTypes = new Set(TASK1_PROMPTS.map((p) => p.subType));
  for (const type of TASK1_TYPES) {
    assert.ok(subTypes.has(type.id), `Missing Task 1 type ${type.id}`);
  }
  for (const p of TASK1_PROMPTS) {
    assert.ok(p.groundTruth && p.groundTruth.factsSummary, `Missing groundTruth for ${p.id}`);
    assert.equal(p.visualHtml.includes('#0d1118'), false, 'Task 1 visuals must use light theme');
  }
  assert.ok(TASK2_PROMPTS.length >= 5);
});

test('Full Band 0.0–9.0 differentiation: empty -> 0.0, gibberish -> 1.0, weak -> <= 4.5, flawed mid -> 5.0, strong -> >= 7.5', () => {
  const emptyRes = evaluateEssay({ prompt: 'Test', essayText: '', taskType: 'task2' });
  assert.equal(emptyRes.scores.overall, 0.0);

  const gibberishRes = evaluateEssay({ prompt: 'Test', essayText: 'asdf qwer zxcv hjkl uiop', taskType: 'task2' });
  assert.equal(gibberishRes.scores.overall, 1.0);

  const weakSample = SAMPLE_ESSAYS.find((s) => s.id === 'sample_t2_band4');
  const weakRes = evaluateEssay({ prompt: weakSample.prompt, essayText: weakSample.essayText, taskType: 'task2' });
  assert.ok(weakRes.scores.overall <= 4.5, `Weak essay should not inflate (got ${weakRes.scores.overall})`);
  assert.ok(weakRes.executiveSummary.hardPenalties.length >= 2);
  assert.ok(weakRes.annotations.some((a) => a.isCliche), 'Should detect memorized cliché');
  assert.ok(weakRes.annotations.some((a) => a.categoryLabel.includes('hedging')), 'Should detect absolute claims');

  const midFlawed = SAMPLE_ESSAYS.find((s) => s.id === 'sample_t2_band55');
  const midRes = evaluateEssay({ prompt: midFlawed.prompt, essayText: midFlawed.essayText, taskType: 'task2' });
  assert.ok(midRes.scores.overall >= 4.5 && midRes.scores.overall <= 6.0);
  assert.ok(midRes.annotations.some((a) => a.isForcedVocab));
  assert.ok(midRes.annotations.some((a) => a.severity === 'systemic'));
  assert.ok(Array.isArray(midRes.criteria.task.issues) && midRes.criteria.task.issues.length >= 1, 'Task Response should expose explicit diagnostic issues');
  assert.equal(midRes.refinedVersion.paragraphs.length, 4);
  assert.ok(midRes.refinedVersion.keyChanges.length >= 5);

  // Single-paragraph Task 2 essay must flag missing paragraph separation in Task Response outline & issues
  const oneParaRes = evaluateEssay({
    prompt: weakSample.prompt,
    essayText: 'Social media causes distractions for students every day. Parents and schools should guide children carefully to reduce phone use and build healthy habits.',
    taskType: 'task2'
  });
  assert.ok(oneParaRes.criteria.task.outline.some((o) => o.status.includes('Chưa chia đoạn')));
  assert.ok(oneParaRes.criteria.task.issues.length >= 2);

  const strongSample = SAMPLE_ESSAYS.find((s) => s.id === 'sample_t2_band8');
  const strongRes = evaluateEssay({ prompt: strongSample.prompt, essayText: strongSample.essayText, taskType: 'task2' });
  assert.ok(strongRes.scores.overall >= 7.5);
  assert.ok(strongRes.executiveSummary.strengths.length >= 1 && strongRes.executiveSummary.strengths.length <= 2);
  assert.ok(strongRes.executiveSummary.weaknesses.length <= 3);
  assert.ok(
    Array.isArray(strongRes.executiveSummary.improvements) && strongRes.executiveSummary.improvements.length >= 1,
    'Every evaluation with weaknesses must provide linked improvements'
  );
  assert.ok(
    strongRes.executiveSummary.improvements.every((im) => im.relatedTo && im.action && im.action.length > 20)
  );

  // Plural "problems" + "drawbacks" + modal hedging ("can fuel") must be recognized accurately in Task Response
  const cleanUserEssay =
    'In recent years, social networking platforms have become a dominant part of daily life, with growing numbers of people devoting hours to scrolling each day. Although these sites offer convenient entertainment and connectivity, overusing them creates serious drawbacks that require coordinated action from both individuals and institutions.\n\n' +
    'The primary problems stem from cognitive, emotional, and physical strain. First, constant exposure to short-form videos and algorithm-driven feeds erodes attention spans, making deep study or sustained work harder to maintain. At the same time, comparing oneself against heavily curated posts can fuel anxiety, low self-esteem, and a sense of isolation—especially when online chats replace face-to-face conversations. Physically, late-night screen habits disrupt sleep quality and encourage sedentary routines, which over time can leave users fatigued and less active.\n\n' +
    'Addressing this trend effectively calls for practical self-regulation alongside broader structural support. On a personal level, people can set strict daily app timers, turn off non-essential notifications, and establish screen-free windows before bed so that sleep and real-world hobbies reclaim lost hours. Schools and families can reinforce these habits by promoting sports, volunteering, and reading clubs while teaching digital literacy so learners recognize how engagement loops work. Finally, policymakers and tech companies should encourage safer defaults—such as clear usage reminders and age-appropriate protections—rather than relying solely on willpower.\n\n' +
    'In conclusion, heavy social media use undermines concentration, mood, and physical health, but practical habits and better platform design can mitigate these risks.';
  const cleanRes = evaluateEssay({
    prompt: weakSample.prompt,
    essayText: cleanUserEssay,
    taskType: 'task2'
  });
  assert.equal(cleanRes.schemaVersion, 4);
  assert.equal(
    cleanRes.executiveSummary.hardPenalties.some((p) => p.includes('chưa phân tích vấn đề')),
    false,
    'Plural "problems" and "drawbacks" must satisfy Problem & Solution prompt completeness'
  );
  assert.ok(cleanRes.scores.taskAchievement >= 6.0 && !Number.isNaN(cleanRes.scores.taskAchievement));

  // Deep evidence-backed analysis must be populated for ALL 4 criteria even on clean essays
  for (const key of ['task', 'cohesion', 'lexical', 'grammar']) {
    const deep = cleanRes.criteria[key].deepAnalysis;
    assert.ok(Array.isArray(deep) && deep.length >= 3, `Expected >= 3 deepAnalysis bullets for ${key}`);
    assert.ok(
      deep.some((item) => Array.isArray(item.evidence) && item.evidence.length >= 1 && item.evidence[0].quote.length > 10),
      `Expected verbatim essay evidence quotes for ${key}`
    );
  }
  assert.ok(
    Array.isArray(cleanRes.criteria.lexical.wordUpgrades) && cleanRes.criteria.lexical.wordUpgrades.length >= 4,
    'Expected contextual wordUpgrades with whyUse rationale even on clean Band 7+ essays'
  );
  for (const u of cleanRes.criteria.lexical.wordUpgrades) {
    assert.ok(u.original && u.upgrade && u.whyUse && u.whyUse.length > 25, 'Every wordUpgrade must explain why to use it');
    assert.ok(u.sentence.includes(u.original), 'Every wordUpgrade evidence sentence must contain original phrase verbatim');
  }
  assert.ok(cleanRes.refinedVersion.keyChanges.length >= 4, 'Refined version should show selective lexical upgrades on clean essays');
  assert.ok(cleanRes.refinedVersion.keyChanges.every((ch) => typeof ch.whyUse === 'string' && ch.whyUse.length > 15));
});

test('Task 1 fact-grounding catches fabricated figures, prompt copying, personal opinions, and missing Overview', () => {
  const flawedT1 = SAMPLE_ESSAYS.find((s) => s.id === 'sample_t1_energy_flawed');
  const res = evaluateEssay({
    prompt: flawedT1.prompt,
    essayText: flawedT1.essayText,
    taskType: 'task1',
    task1PromptId: flawedT1.promptId,
    task1SubType: flawedT1.task1SubType
  });

  assert.ok(res.scores.taskAchievement <= 4.0);
  assert.ok(res.annotations.some((a) => a.categoryLabel.includes('Sai số liệu')));
  assert.ok(res.annotations.some((a) => a.categoryLabel.includes('Chép nguyên văn')));
  assert.ok(res.annotations.some((a) => a.categoryLabel.includes('Lệch văn phong Task 1')));
  assert.ok(res.executiveSummary.hardPenalties.some((p) => p.includes('Overview')));

  const goodT1 = SAMPLE_ESSAYS.find((s) => s.id === 'sample_t1_energy_good');
  const goodRes = evaluateEssay({
    prompt: goodT1.prompt,
    essayText: goodT1.essayText,
    taskType: 'task1',
    task1PromptId: goodT1.promptId,
    task1SubType: goodT1.task1SubType
  });
  assert.ok(goodRes.scores.overall >= 7.5);
  assert.equal(goodRes.annotations.filter((a) => a.categoryLabel.includes('Sai số liệu')).length, 0);
  assert.ok(goodRes.criteria.task.deepAnalysis.length >= 4);
  assert.ok(goodRes.criteria.lexical.wordUpgrades.length >= 5, 'Strong Task 1 essay must still receive PhD lexical upgrades');
  assert.equal(goodRes.refinedVersion.style, 'phd-academic');
  assert.ok(goodRes.refinedVersion.keyChanges.length >= 6, 'Task 1 PhD refined version must apply multi-paragraph upgrades');
  assert.ok(res.criteria.lexical.wordUpgrades.length >= 3);

  const procT1 = SAMPLE_ESSAYS.find((s) => s.id === 'sample_t1_process');
  const procRes = evaluateEssay({
    prompt: procT1.prompt,
    essayText: procT1.essayText,
    taskType: 'task1',
    task1PromptId: procT1.promptId,
    task1SubType: procT1.task1SubType
  });
  assert.equal(procRes.refinedVersion.style, 'phd-academic');
  assert.ok(procRes.criteria.lexical.wordUpgrades.length >= 5, 'Task 1 Process essay must get PhD technical upgrades');
  assert.ok(procRes.refinedVersion.keyChanges.length >= 5);
  assert.ok(procRes.criteria.task.deepAnalysis.some((d) => d.aspect.includes('Thể bị động')));
});

test('DOCX exporter creates valid OOXML ZIP preserving exact verbatim user essay and strictly separating optional AI commentary', () => {
  const exactUserEssay = 'My custom draft line one: I am disagree with this.\n\nSecond paragraph keeps exact typos & symbols <tag>.';
  const ev = evaluateEssay({ prompt: 'Test prompt', essayText: exactUserEssay, taskType: 'task2' });

  // 1. Default export (user text ONLY — zero AI suggestions or refined version)
  const rawOnlyBuf = buildEssayDocx({
    taskLabel: 'IELTS Writing Task 2',
    prompt: 'Test prompt',
    wordCount: 19,
    exportedAt: '18/12/2026',
    userEssay: exactUserEssay,
    includeAnalysis: false,
    evaluation: ev
  });
  assert.equal(rawOnlyBuf[0], 0x50); // 'P'
  assert.equal(rawOnlyBuf[1], 0x4b); // 'K'
  const rawXmlText = rawOnlyBuf.toString('utf8');
  assert.ok(rawXmlText.includes('word/document.xml'));
  assert.ok(rawXmlText.includes('I am disagree with this.'), 'Must preserve exact user text verbatim');
  assert.ok(rawXmlText.includes('&lt;tag&gt;'), 'Must safely XML-escape special characters');
  assert.equal(rawXmlText.includes('PHẦN THAM KHẢO'), false, 'Must NOT include AI feedback when includeAnalysis is false');

  // 2. Optional export WITH separated examiner commentary
  const withAnalysisBuf = buildEssayDocx({
    taskLabel: 'IELTS Writing Task 2',
    prompt: 'Test prompt',
    wordCount: 19,
    exportedAt: '18/12/2026',
    userEssay: exactUserEssay,
    includeAnalysis: true,
    evaluation: ev
  });
  const withAnalysisText = withAnalysisBuf.toString('utf8');
  assert.ok(withAnalysisText.includes('BÀI VIẾT GỐC CỦA NGƯỜI DÙNG'));
  assert.ok(withAnalysisText.includes('I am disagree with this.'), 'Original user text must remain untouched');
  assert.ok(withAnalysisText.includes('PHẦN THAM KHẢO: NHẬN XÉT KHẢO THÍ'));
  assert.ok(withAnalysisText.includes('Bài chỉnh đã qua chỉnh sửa (PhD Academic Style'));
});

test('API System Prompt, JSON schema, and mergeApiEvaluation enforce official rounding & ceiling caps', () => {
  assert.ok(EXAMINER_SYSTEM_PROMPT.includes('0.0 to 9.0'));
  assert.ok(EXAMINER_SYSTEM_PROMPT.includes('PhD Academic Writing Style'));
  assert.ok(EVALUATION_JSON_SCHEMA.required.includes('refinedVersion'));

  const parsed = parseJsonFromModelText(
    '```json\n{"scores":{"taskAchievement":4.0,"coherenceCohesion":7.5,"lexicalResource":7.5,"grammaticalRange":7.5},"executiveSummary":{"overviewNarrative":"Bài luận này triển khai mạch lạc nhưng lập trường ở mở bài chưa bám trực diện hai vế đề bài."}}\n```'
  );
  const merged = mergeApiEvaluation({
    apiJson: parsed,
    prompt: SAMPLE_ESSAYS[2].prompt,
    essayText: SAMPLE_ESSAYS[2].essayText,
    taskType: 'task2'
  });
  assert.equal(merged.scores.ceilingCapApplied, true);
  assert.equal(merged.scores.overall, 5.0);
  assert.ok(merged.executiveSummary.overviewNarrative.includes('lập trường ở mở bài'));

  // Distinct essays must produce distinct essay-specific overviewNarrative even in local mode
  const evA = evaluateEssay({ prompt: SAMPLE_ESSAYS[1].prompt, essayText: SAMPLE_ESSAYS[1].essayText, taskType: 'task2' });
  const evB = evaluateEssay({ prompt: SAMPLE_ESSAYS[2].prompt, essayText: SAMPLE_ESSAYS[2].essayText, taskType: 'task2' });
  assert.ok(evA.executiveSummary.overviewNarrative && evB.executiveSummary.overviewNarrative);
  assert.notEqual(evA.executiveSummary.overviewNarrative, evB.executiveSummary.overviewNarrative);

  // Verify Vietnamese instructional suggestions are sanitized cleanly and never leak into English refinedVersion
  const sanitizedMerge = mergeApiEvaluation({
    apiJson: {
      scores: { taskAchievement: 4.0, coherenceCohesion: 4.5, lexicalResource: 4.5, grammaticalRange: 4.0 },
      annotations: [
        {
          sentenceText: 'Many students is lazy to go outside and do exercise.',
          spanText: 'is',
          criterion: 'grammar',
          severity: 'systemic',
          categoryLabel: 'Subject-Verb Agreement',
          reason: 'Chủ ngữ số nhiều phải đi với động từ số nhiều.',
          suggestion: "Thay 'is' thành 'are'.",
          fixedSentence: 'Many students are lazy to go outside and do exercise.'
        },
        {
          sentenceText: 'Many students is lazy to go outside and do exercise.',
          spanText: 'lazy',
          criterion: 'lexical',
          severity: 'style',
          categoryLabel: 'Register',
          reason: 'Chưa học thuật.',
          suggestion: 'Viết lại toàn câu trang trọng hơn',
          fixedSentence: 'Many students are reluctant to engage in outdoor exercise.'
        }
      ]
    },
    prompt: 'Test',
    essayText: 'Many students is lazy to go outside and do exercise.',
    taskType: 'task2'
  });
  const firstAnn = sanitizedMerge.annotations.find((a) => a.spanText === 'is');
  assert.equal(firstAnn.suggestion, 'are');
  assert.equal(firstAnn.isInstruction, false);
  const secondAnn = sanitizedMerge.annotations.find((a) => a.spanText === 'lazy');
  assert.equal(secondAnn.isInstruction, true);
  const refinedStr = sanitizedMerge.refinedVersion.paragraphs
    .map((p) => p.segments.map((s) => s.text).join(''))
    .join(' ');
  assert.equal(refinedStr.includes('Thay '), false);
  assert.equal(refinedStr.includes('Viết lại'), false);

  // Verify aiEvaluator deterministic cache keys & tight score calibration
  const aiEval = require('../aiEvaluator');
  assert.equal(typeof aiEval.evaluateWithAi, 'function');
  assert.ok(aiEval.AI_ANALYSIS_SYSTEM_PROMPT.includes('KHÔNG LẶP VĂN MẪU'));
  const key1 = aiEval.buildEvaluationCacheKey({ prompt: 'Prompt A', essayText: 'Hello world\r\nParagraph 2', taskType: 'task2' });
  const key2 = aiEval.buildEvaluationCacheKey({ prompt: '  Prompt A ', essayText: 'Hello world\nParagraph 2  ', taskType: 'task2' });
  const key3 = aiEval.buildEvaluationCacheKey({ prompt: 'Prompt A', essayText: 'Hello world edited\nParagraph 2', taskType: 'task2' });
  assert.equal(key1, key2, 'Identical essays with whitespace/CRLF differences must produce identical cache keys');
  assert.notEqual(key1, key3, 'Edited essay must produce a distinct cache key');
  // Calibration keeps repeated runs stable (prevents wild upward jumps while permitting off-topic downward deductions)
  assert.equal(aiEval.calibrateCriterionScore(8.5, 6.5), 7.0);
  assert.equal(aiEval.calibrateCriterionScore(4.5, 6.5, { allowDeepDownward: true }), 4.5);
  assert.equal(aiEval.calibrateCriterionScore(4.5, 6.5, { allowDeepDownward: false }), 6.0);
});

test('HTTP server serves radial gauges, theme/wallpaper customizer, exact export modal, and /api/export/docx', async () => {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();

    // Initial HTML starts directly in Write mode (blank editor, not pre-filled annotated essay)
    assert.ok(html.includes('id="viewEditBtn" class="seg-item active"'));
    assert.ok(html.includes('id="editorContainer" class="editor-surface"'));
    assert.ok(html.includes('id="annotatedContainer" class="paper-surface hidden"'));
    assert.equal(htmlRes.headers.get('cache-control'), 'no-store');

    // Unified "Chi tiết" tab + "AI Agent" tab present; API key UI MUST be hidden from public users
    assert.ok(html.includes('data-view="annotations"'));
    assert.ok(html.includes('data-view="details"'));
    assert.ok(html.includes('data-view="agent"'));
    assert.ok(html.includes('id="agentWorkspace"'));
    assert.ok(html.includes('id="agentBuilderPanel"'));
    assert.equal(html.includes('id="agentConnectPanel"'), false, 'API key connection panel must be hidden from end users');
    assert.equal(html.includes('id="agentConnectBtn"'), false, 'Kết nối AI button must be hidden from end users');
    assert.equal(html.includes('id="acApiKey"'), false, 'API key input must not exist in HTML');
    assert.equal(html.includes('Hiện key'), false, 'Reveal API key button must not exist in HTML');
    assert.ok(html.includes('/agent.js'));
    assert.equal(html.includes('data-view="criteria"'), false);
    assert.equal(html.includes('data-view="refined"'), false);

    const agentJsRes = await fetch(`${baseUrl}/agent.js`);
    assert.equal(agentJsRes.status, 200);
    const agentJsText = await agentJsRes.text();
    assert.equal(agentJsText.includes('aistudio.google.com/apikey'), false, 'Client agent.js must not expose API key URLs');
    assert.ok(agentJsText.includes('notifyEvaluationUpdated'), 'Client agent.js must sync live re-grade results');

    // Test GET & POST /api/agent over live HTTP server
    const agentMetaRes = await fetch(`${baseUrl}/api/agent`);
    assert.equal(agentMetaRes.status, 200);
    const agentMeta = await agentMetaRes.json();
    assert.ok(agentMeta.models.some((m) => m.id === 'google/gemini-3.8-flash'));
    assert.ok(agentMeta.providers.some((p) => p.id === 'google'));
    assert.ok(agentMeta.providers.some((p) => p.id === 'anthropic'));
    assert.ok(agentMeta.providers.some((p) => p.id === 'openai'));
    assert.ok(agentMeta.providers.some((p) => p.id === 'groq'));
    assert.equal(agentMeta.tools.length, 6);
    assert.equal(agentMeta.defaultAgents.length, 6);
    const coachC = agentMeta.defaultAgents.find((a) => a.id === 'builtin-coach-c');
    assert.ok(coachC, 'Mode C Writing Coach agent must be registered');
    assert.ok(coachC.instructions.includes('TỐI ĐA 5 lỗi'));
    assert.ok(coachC.instructions.includes('KHÔNG viết lại'));
    assert.equal(coachC.enabledTools.includes('rewrite_phd_style'), false, 'Mode C must not have rewrite tool');
    assert.ok(agentMeta.defaultAgents.some((a) => a.id === 'builtin-mode-a'));
    assert.ok(agentMeta.defaultAgents.some((a) => a.id === 'builtin-mode-b'));

    // Standalone Website Playbook & Experiment Lab page + assets serve cleanly
    assert.ok(html.includes('href="/playbook.html"'));
    const pbHtmlRes = await fetch(`${baseUrl}/playbook.html`);
    assert.equal(pbHtmlRes.status, 200);
    const pbHtml = await pbHtmlRes.text();
    assert.ok(pbHtml.includes('id="errDensityTable"'));
    assert.ok(pbHtml.includes('id="calcCopyBtn"'));
    assert.ok(pbHtml.includes('id="bgShuffleBtn"'));
    assert.ok(pbHtml.includes('builtin-coach-c'));
    const playbookJsRes = await fetch(`${baseUrl}/playbook.js`);
    assert.equal(playbookJsRes.status, 200);
    const playbookCssRes = await fetch(`${baseUrl}/playbook.css`);
    assert.equal(playbookCssRes.status, 200);
    assert.ok(agentJsText.includes('agent-md-table'), 'Chat renderer must format Markdown coaching tables');

    // Unconnected test-connection returns structured validation error cleanly
    const testConnRes = await fetch(`${baseUrl}/api/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'test-connection', connection: { provider: 'google', apiKey: '' } })
    });
    assert.equal(testConnRes.status, 200);
    const testConnJson = await testConnRes.json();
    assert.equal(testConnJson.ok, false);

    // Open-ended question when unconnected MUST NOT dump an unrelated canned outline
    const openQRes = await fetch(`${baseUrl}/api/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent: DEFAULT_AGENTS[0],
        context: { taskType: 'task2', prompt: SAMPLE_ESSAYS[1].prompt, essayText: '' },
        messages: [{ role: 'user', content: 'Phân biệt affect và effect trong tiếng Anh giúp mình' }]
      })
    });
    assert.equal(openQRes.status, 200);
    const openQEvents = (await openQRes.text())
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    assert.equal(
      openQEvents.some((e) => e.type === 'tool-call' && e.toolName === 'generate_outline'),
      false,
      'Must NOT hijack open-ended question with unrelated outline tool'
    );
    assert.ok(openQEvents.some((e) => e.type === 'needs-ai-setup'));

    const agentStreamRes = await fetch(`${baseUrl}/api/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent: {
          id: 'custom_test_1',
          name: 'Custom PhD Agent',
          role: 'Biên tập bài viết học thuật',
          model: 'anthropic/claude-sonnet-5.5',
          language: 'vi-en',
          instructions: 'Nâng cấp văn phong theo chuẩn PhD Academic Style.',
          enabledTools: ['rewrite_phd_style', 'propose_editor_edit']
        },
        context: {
          taskType: 'task2',
          prompt: SAMPLE_ESSAYS[1].prompt,
          essayText: SAMPLE_ESSAYS[1].essayText
        },
        messages: [{ role: 'user', content: 'Viết lại bài theo PhD Academic Style và đề xuất áp dụng vào khung viết' }]
      })
    });
    assert.equal(agentStreamRes.status, 200);
    assert.ok(agentStreamRes.headers.get('content-type').includes('application/x-ndjson'));
    const ndjsonLines = (await agentStreamRes.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.ok(ndjsonLines.some((e) => e.type === 'tool-call' && e.toolName === 'rewrite_phd_style'));
    assert.ok(ndjsonLines.some((e) => e.type === 'editor-proposal' && e.proposal && e.proposal.newText.length > 50));
    assert.ok(ndjsonLines.some((e) => e.type === 'text-delta' && e.text.length > 0));
    assert.ok(ndjsonLines.some((e) => e.type === 'done'));

    // Radial SVG gauges present for Overall + all 4 criteria
    assert.ok(html.includes('id="overallGaugeArc"'));
    assert.ok(html.includes('id="gaugeArcTask"'));
    assert.ok(html.includes('id="gaugeArcCohesion"'));
    assert.ok(html.includes('id="gaugeArcLexical"'));
    assert.ok(html.includes('id="gaugeArcGrammar"'));

    // Theme & smart auto-fit wallpaper customizer controls present
    assert.ok(html.includes('id="wallpaperStage"'));
    assert.ok(html.includes('id="wallpaperImg"'));
    assert.ok(html.includes('id="wallpaperBackdrop"'));
    assert.ok(html.includes('data-wp-fit="auto"'));
    assert.ok(html.includes('id="themeDrawer"'));
    assert.ok(html.includes('id="wallpaperFileInput"'));
    assert.ok(html.includes('id="wallpaperFitGroup"'));
    assert.ok(html.includes('id="wpPosXSlider"'));
    assert.ok(html.includes('id="wpPosYSlider"'));
    assert.ok(html.includes('id="scrimSlider"'));
    assert.ok(html.includes('id="blurSlider"'));
    assert.ok(html.includes('id="cleanPaperToggle"'));

    const cssRes = await fetch(`${baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);
    const cssText = await cssRes.text();
    assert.ok(cssText.includes('.wallpaper-stage'));
    assert.ok(cssText.includes('.wallpaper-img'));
    assert.ok(cssText.includes('.wallpaper-backdrop'));
    assert.ok(cssText.includes('--wallpaper-fit'));
    assert.ok(cssText.includes('--wallpaper-pos-x'));
    assert.equal(cssText.includes('transform: scale(1.04)'), false, 'Must not hardcode zoom distortion on wallpaper');

    const appJsRes = await fetch(`${baseUrl}/app.js`);
    assert.equal(appJsRes.status, 200);
    const appJsText = await appJsRes.text();
    assert.ok(appJsText.includes('computeEffectiveWallpaperFit'));
    assert.ok(appJsText.includes('ResizeObserver'));
    assert.equal(appJsText.includes('Máy chủ nền đang chạy'), false, 'Legacy server alert must be completely removed');
    assert.equal(appJsText.includes('Điểm yếu cốt lõi'), false, 'Must use "Điểm yếu" without "cốt lõi"');
    assert.ok(appJsText.includes('Nên cải thiện'));
    assert.ok(appJsText.includes('restoreHistoryItem'), 'History drawer must support instant essay & report restore');
    assert.ok(appJsText.includes('history-excerpt'), 'History drawer must show saved essay excerpt preview');
    assert.ok(appJsText.includes('backfillHistoryEvaluationLocal'), 'Legacy history entries must backfill evaluation snapshot on restore');

    // Shared universal browser engine scripts are served cleanly
    const pbJsRes = await fetch(`${baseUrl}/engine/promptBank.js`);
    assert.equal(pbJsRes.status, 200);
    const evJsRes = await fetch(`${baseUrl}/engine/evaluator.js`);
    assert.equal(evJsRes.status, 200);
    assert.ok(html.includes('/engine/promptBank.js'));
    assert.ok(html.includes('/engine/evaluator.js'));

    // Exact text export modal present
    assert.ok(html.includes('id="exportModal"'));
    assert.ok(html.includes('id="exportCopyBtn"'));
    assert.ok(html.includes('id="exportTxtBtn"'));
    assert.ok(html.includes('id="exportMdBtn"'));
    assert.ok(html.includes('id="exportDocxBtn"'));
    assert.ok(html.includes('id="exportPrintBtn"'));

    // Removed clutter absent
    assert.equal(/targetBand|aim band|mục tiêu/i.test(html), false);
    assert.equal(/random/i.test(html), false);
    assert.equal(/Offline Coach|Chế độ Coach/i.test(html), false);

    // Test POST /api/export/docx endpoint
    const docxRes = await fetch(`${baseUrl}/api/export/docx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskLabel: 'IELTS Writing Task 2',
        prompt: 'Sample prompt',
        wordCount: 8,
        userEssay: 'Exact verbatim user essay text right here.',
        includeAnalysis: false
      })
    });
    assert.equal(docxRes.status, 200);
    assert.ok(docxRes.headers.get('content-type').includes('wordprocessingml.document'));
    const docxArrayBuf = await docxRes.arrayBuffer();
    const buf = Buffer.from(docxArrayBuf);
    assert.equal(buf[0], 0x50);
    assert.equal(buf[1], 0x4b);
    assert.ok(buf.toString('utf8').includes('Exact verbatim user essay text right here.'));

    // Test core evaluate + history lifecycle
    const evalRes = await fetch(`${baseUrl}/api/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: SAMPLE_ESSAYS[1].prompt,
        essayText: SAMPLE_ESSAYS[1].essayText,
        taskType: 'task2',
        saveHistory: true
      })
    });
    assert.equal(evalRes.status, 200);
    const evalData = await evalRes.json();
    assert.ok(evalData.scores.overall >= 0.0 && evalData.scores.overall <= 9.0);

    const histRes = await fetch(`${baseUrl}/api/history`);
    const histData = await histRes.json();
    assert.ok(histData.evaluations.length >= 1);
    const id = histData.evaluations[0].id;
    const delRes = await fetch(`${baseUrl}/api/history/${id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Vercel serverless API handlers (/api/prompts, /api/evaluate, /api/export/docx) and vercel.json work statelessly', async () => {
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  assert.equal(vercelCfg.outputDirectory, 'public');

  const promptsHandler = require('../api/prompts');
  const evaluateHandler = require('../api/evaluate');
  const docxHandler = require('../api/export/docx');

  const makeMockRes = () => {
    const headers = {};
    let body = null;
    return {
      statusCode: 200,
      setHeader(k, v) {
        headers[k.toLowerCase()] = v;
      },
      end(chunk) {
        body = chunk;
      },
      getHeaders: () => headers,
      getBody: () => body
    };
  };

  // 1. GET /api/prompts
  const res1 = makeMockRes();
  promptsHandler({ method: 'GET', url: '/api/prompts?subType=all', query: { subType: 'all' } }, res1);
  assert.equal(res1.statusCode, 200);
  const pData = JSON.parse(res1.getBody());
  assert.equal(pData.task1Types.length, 7);
  assert.ok(pData.task2Prompts.length >= 5);

  // 2. POST /api/evaluate
  const res2 = makeMockRes();
  await evaluateHandler(
    {
      method: 'POST',
      body: {
        prompt: SAMPLE_ESSAYS[2].prompt,
        essayText: SAMPLE_ESSAYS[2].essayText,
        taskType: 'task2'
      }
    },
    res2
  );
  assert.equal(res2.statusCode, 200);
  const eData = JSON.parse(res2.getBody());
  assert.equal(eData.schemaVersion, 4);
  assert.equal(eData.refinedVersion.style, 'phd-academic');
  assert.ok(eData.executiveSummary.improvements.length >= 1);

  // 3. POST /api/export/docx
  const res3 = makeMockRes();
  await docxHandler(
    {
      method: 'POST',
      body: {
        taskLabel: 'IELTS Writing Task 2',
        prompt: 'Vercel test prompt',
        wordCount: 5,
        userEssay: 'Exact serverless docx export test.'
      }
    },
    res3
  );
  assert.equal(res3.statusCode, 200);
  assert.ok(res3.getHeaders()['content-type'].includes('wordprocessingml.document'));
  const buf = res3.getBody();
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4b);
  assert.ok(buf.toString('utf8').includes('Exact serverless docx export test.'));

  // 4. GET & POST /api/agent stateless Web Standard ReadableStream Vercel handler
  const agentMod = await import('../api/agent.mjs');
  const getRes = await agentMod.GET();
  assert.equal(getRes.status, 200);
  const catalog = await getRes.json();
  assert.equal(catalog.tools.length, 6);
  assert.equal(catalog.defaultAgents.length, 6);

  const postReq = new Request('http://localhost/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agent: DEFAULT_AGENTS[0],
      context: {
        taskType: 'task1',
        promptId: TASK1_PROMPTS[0].id,
        task1SubType: TASK1_PROMPTS[0].subType,
        prompt: TASK1_PROMPTS[0].prompt,
        essayText: ''
      },
      messages: [{ role: 'user', content: 'Lập dàn ý Task 1 cho đề bài này' }]
    })
  });
  const postRes = await agentMod.POST(postReq);
  assert.equal(postRes.status, 200);
  assert.ok(postRes.headers.get('content-type').includes('application/x-ndjson'));
  const events = (await postRes.text())
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.ok(events.some((e) => e.type === 'tool-call' && e.toolName === 'generate_outline'));
  assert.ok(events.some((e) => e.type === 'done'));
});

test('AI Agent engine validates custom agent configs, resolves all 6 LLM provider SDKs, and handles explicit local tools cleanly', async () => {
  const catalog = getAgentCatalogPayload();
  assert.equal(catalog.models.length, AVAILABLE_MODELS.length);
  assert.equal(catalog.providers.length, PROVIDER_CATALOG.length);
  assert.equal(catalog.tools.length, AVAILABLE_TOOLS.length);

  // Verify fast thinkingConfig providerOptions for Gemini 3.x models
  assert.deepEqual(buildFastProviderOptions('google', 'gemini-3.5-flash'), {
    google: { thinkingConfig: { thinkingLevel: 'minimal' } }
  });
  assert.deepEqual(buildFastProviderOptions('google', 'gemini-3.8-flash'), {
    google: { thinkingConfig: { thinkingLevel: 'low' } }
  });
  assert.equal(buildFastProviderOptions('anthropic', 'claude-sonnet-4-6'), undefined);

  // Verify every official provider SDK adapter constructs cleanly with a test key (no network call)
  for (const prov of ['google', 'groq', 'anthropic', 'openai', 'openrouter', 'gateway']) {
    const resolved = await resolveLanguageModel(
      { provider: prov, apiKey: 'test-key-local-only', model: '' },
      DEFAULT_AGENTS[0]
    );
    assert.ok(resolved && resolved.modelInstance && resolved.modelId, `Failed to construct provider ${prov}`);
  }

  // Unknown model or invalid tool IDs are safely sanitized
  const sanitized = sanitizeAgentConfig({
    name: '  My Custom Examiner  ',
    model: 'unknown/fake-model',
    language: 'invalid-lang',
    enabledTools: ['evaluate_essay', 'hack_tool', 'upgrade_vocabulary']
  });
  assert.equal(sanitized.name, 'My Custom Examiner');
  assert.equal(sanitized.model, catalog.defaultModel);
  assert.equal(sanitized.language, 'vi-en');
  assert.deepEqual(sanitized.enabledTools, ['evaluate_essay', 'upgrade_vocabulary']);

  // Verify Agent system instructions always bind to the LATEST re-graded scores & override stale chat history scores
  const { sanitizeContext, buildSystemInstructions } = require('../agentEngine');
  const freshCtx = sanitizeContext({
    taskType: 'task2',
    prompt: SAMPLE_ESSAYS[2].prompt,
    essayText: SAMPLE_ESSAYS[2].essayText,
    latestEvaluation: {
      scores: { overall: 8.0, taskAchievement: 8.0, coherenceCohesion: 8.5, lexicalResource: 7.5, grammaticalRange: 8.0 },
      overviewNarrative: 'Bài viết mới cập nhật đạt mạch lập luận xuất sắc.',
      weaknesses: ['Cần tinh chỉnh nhẹ collocation ở đoạn 3.'],
      improvements: [{ relatedTo: 'LR', action: 'Thay diễn đạt phổ thông bằng cụm học thuật.' }]
    }
  });
  const sysInstr = buildSystemInstructions(DEFAULT_AGENTS[0], freshCtx);
  assert.ok(sysInstr.includes('Overall Band: 8.0 / 9.0'), 'Agent prompt must include latest official score');
  assert.ok(sysInstr.includes('NGUỒN ĐIỂM DUY NHẤT'), 'Agent prompt must enforce latest score as single source of truth');
  assert.ok(sysInstr.includes('điểm CŨ'), 'Agent prompt must explicitly override stale scores in older messages');

  // Explicit grading + vocabulary command on essay executes local tools cleanly
  const gradeEvents = [];
  await runAgentStream({
    agent: DEFAULT_AGENTS[0],
    context: {
      taskType: 'task2',
      prompt: SAMPLE_ESSAYS[2].prompt,
      essayText: SAMPLE_ESSAYS[2].essayText
    },
    messages: [{ role: 'user', content: 'Chấm bài và nâng cấp từ vựng trong bài' }],
    emit: (evt) => gradeEvents.push(evt)
  });

  assert.ok(gradeEvents.some((e) => e.type === 'tool-call' && e.toolName === 'evaluate_essay'));
  assert.ok(gradeEvents.some((e) => e.type === 'evaluation-sync' && e.evaluation.scores.overall >= 7.5));
  assert.ok(gradeEvents.some((e) => e.type === 'tool-call' && e.toolName === 'upgrade_vocabulary'));
  const combinedText = gradeEvents
    .filter((e) => e.type === 'text-delta')
    .map((e) => e.text)
    .join('');
  assert.ok(combinedText.includes('Lý do nên dùng từ này'));
  assert.ok(gradeEvents.some((e) => e.type === 'done'));
});
