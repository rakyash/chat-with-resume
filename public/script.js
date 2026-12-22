(() => {
  'use strict';

  const MAX_LEN = 500;
  const THINKING_STEPS = [
    'Searching resume vectors…',
    'Reading matching sections…',
    'Drafting a grounded answer…',
  ];

  // DOM references
  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const openSidebarBtn = document.getElementById('openSidebarBtn');
  const closeSidebarBtn = document.getElementById('closeSidebarBtn');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const healthStatus = document.getElementById('healthStatus');
  const copyEmailBtn = document.getElementById('copyEmailBtn');
  const newChatBtn = document.getElementById('newChatBtn');

  const chatScroll = document.getElementById('chatScroll');
  const welcomeState = document.getElementById('welcomeState');
  const messagesEl = document.getElementById('messages');

  const chatForm = document.getElementById('chatForm');
  const questionInput = document.getElementById('questionInput');
  const sendBtn = document.getElementById('sendBtn');
  const charCount = document.getElementById('charCount');

  const previewResumeBtn = document.getElementById('previewResumeBtn');
  const pdfModal = document.getElementById('pdfModal');
  const pdfFrame = document.getElementById('pdfFrame');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const toastEl = document.getElementById('toast');

  let isSending = false;
  let toastTimer = null;
  let thinkingTimer = null;
  let pdfLoaded = false;

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInlineMarkdown(text) {
    let out = escapeHtml(text);
    // Inline code first
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Bold
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic (avoid matching inside words)
    out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s.,;:!?)])/g, '$1<em>$2</em>');
    return out;
  }

  function renderMarkdown(rawText) {
    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    const html = [];
    let listType = null;
    let paragraph = [];

    const flushParagraph = () => {
      if (paragraph.length) {
        html.push(`<p>${paragraph.map(formatInlineMarkdown).join('<br>')}</p>`);
        paragraph = [];
      }
    };

    const flushList = () => {
      if (listType) {
        html.push(`</${listType}>`);
        listType = null;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushParagraph();
        flushList();
        continue;
      }

      const ulMatch = line.match(/^[-*•]\s+(.*)$/);
      const olMatch = line.match(/^\d+[.)]\s+(.*)$/);

      if (ulMatch) {
        flushParagraph();
        if (listType !== 'ul') {
          flushList();
          html.push('<ul>');
          listType = 'ul';
        }
        html.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
      } else if (olMatch) {
        flushParagraph();
        if (listType !== 'ol') {
          flushList();
          html.push('<ol>');
          listType = 'ol';
        }
        html.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
      } else {
        flushList();
        paragraph.push(line);
      }
    }

    flushParagraph();
    flushList();
    return html.join('') || '<p></p>';
  }

  function formatSectionLabel(section) {
    const cleaned = String(section || 'Resume').trim();
    if (cleaned.length <= 36) return cleaned;
    // Shorten role titles cleanly (e.g., "Python Backend Developer at G10X, Kochi Feb ,2025 - Present")
    const short = cleaned.split(',')[0].trim();
    return short.length <= 42 ? short : short.slice(0, 39) + '…';
  }

  function cleanSnippet(snippet, section) {
    let text = String(snippet || '').trim();
    const sec = String(section || '').trim();
    if (sec && text.startsWith(sec)) {
      text = text.slice(sec.length).trim();
    }
    return text.length > 0 ? text + (snippet.length >= 200 ? '…' : '') : snippet;
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2200);
  }

  async function copyToClipboard(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showToast(successMsg);
        return true;
      } catch {
        showToast('Could not copy');
        return false;
      } finally {
        document.body.removeChild(ta);
      }
    }
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      chatScroll.scrollTop = chatScroll.scrollHeight;
    });
  }

  // ---------------------------------------------------------------------------
  // Theme & Sidebar
  // ---------------------------------------------------------------------------

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('resume-chat-theme', next);
    } catch {
      // Ignore storage errors
    }
  }

  function openSidebar() {
    sidebar.classList.add('open');
    sidebarBackdrop.classList.add('open');
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    sidebarBackdrop.classList.remove('open');
  }

  // ---------------------------------------------------------------------------
  // PDF Modal
  // ---------------------------------------------------------------------------

  function openPdfModal() {
    if (!pdfLoaded) {
      pdfFrame.src = '/resume_public.pdf#view=FitH';
      pdfLoaded = true;
    }
    pdfModal.hidden = false;
    document.body.style.overflow = 'hidden';
    closeModalBtn.focus();
  }

  function closePdfModal() {
    pdfModal.hidden = true;
    document.body.style.overflow = '';
  }

  // ---------------------------------------------------------------------------
  // Health Check
  // ---------------------------------------------------------------------------

  async function checkHealth() {
    const label = healthStatus.querySelector('.status-text');
    try {
      const res = await fetch('/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('Unhealthy');
      const data = await res.json();
      if (data && data.status === 'ok') {
        healthStatus.classList.remove('offline');
        healthStatus.classList.add('online');
        label.textContent = 'Online';
        return;
      }
      throw new Error('Unexpected response');
    } catch {
      healthStatus.classList.remove('online');
      healthStatus.classList.add('offline');
      label.textContent = 'Offline';
    }
  }

  // ---------------------------------------------------------------------------
  // Composer Controls
  // ---------------------------------------------------------------------------

  function autoResizeInput() {
    questionInput.style.height = 'auto';
    questionInput.style.height = Math.min(questionInput.scrollHeight, 140) + 'px';
  }

  function updateComposerState() {
    const val = questionInput.value;
    const len = val.length;
    charCount.textContent = `${len} / ${MAX_LEN}`;
    charCount.classList.toggle('warn', len >= 420 && len < MAX_LEN);
    charCount.classList.toggle('limit', len >= MAX_LEN);

    const hasText = val.trim().length > 0;
    sendBtn.disabled = isSending || !hasText;
  }

  function setLoading(loading) {
    isSending = loading;
    sendBtn.classList.toggle('loading', loading);
    questionInput.disabled = loading;
    updateComposerState();
  }

  // ---------------------------------------------------------------------------
  // Message Rendering
  // ---------------------------------------------------------------------------

  function sparkSvg() {
    return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/>
    </svg>`;
  }

  function ensureConversationStarted() {
    if (!welcomeState.hidden) {
      welcomeState.hidden = true;
      newChatBtn.hidden = false;
    }
  }

  function appendUserMessage(text) {
    ensureConversationStarted();
    const row = document.createElement('div');
    row.className = 'message message-user';

    const bubble = document.createElement('div');
    bubble.className = 'user-bubble';
    bubble.textContent = text;

    row.appendChild(bubble);
    messagesEl.appendChild(row);
    scrollToBottom();
  }

  function appendThinkingMessage() {
    const row = document.createElement('div');
    row.className = 'message message-assistant';

    row.innerHTML = `
      <div class="assistant-avatar">${sparkSvg()}</div>
      <div class="assistant-content">
        <div class="thinking-card">
          <div class="typing-dots" aria-hidden="true">
            <span></span><span></span><span></span>
          </div>
          <span class="thinking-label">${THINKING_STEPS[0]}</span>
        </div>
      </div>
    `;

    messagesEl.appendChild(row);
    scrollToBottom();

    const labelEl = row.querySelector('.thinking-label');
    let step = 0;
    clearInterval(thinkingTimer);
    thinkingTimer = setInterval(() => {
      step = (step + 1) % THINKING_STEPS.length;
      if (labelEl) labelEl.textContent = THINKING_STEPS[step];
    }, 1800);

    return row;
  }

  function replaceWithAssistantMessage(placeholderRow, replyText, sources = []) {
    clearInterval(thinkingTimer);

    const isMissing = /isn['’]t in the resume/i.test(replyText);
    const hasSources = Array.isArray(sources) && sources.length > 0;
    const panelId = `sources-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const row = document.createElement('div');
    row.className = 'message message-assistant';

    const avatar = document.createElement('div');
    avatar.className = 'assistant-avatar';
    avatar.innerHTML = sparkSvg();

    const content = document.createElement('div');
    content.className = 'assistant-content';

    const card = document.createElement('div');
    card.className = `assistant-card${isMissing ? ' is-missing' : ''}`;

    const textDiv = document.createElement('div');
    textDiv.className = 'assistant-text';
    textDiv.innerHTML = renderMarkdown(replyText);
    card.appendChild(textDiv);
    content.appendChild(card);

    // Meta bar: copy button + sources toggle
    const meta = document.createElement('div');
    meta.className = 'message-meta';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'meta-btn';
    copyBtn.innerHTML = `
      <svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
      </svg>
      <span>Copy</span>
    `;
    copyBtn.addEventListener('click', async () => {
      const ok = await copyToClipboard(replyText, 'Answer copied');
      if (ok) {
        copyBtn.classList.add('copied');
        const span = copyBtn.querySelector('span');
        if (span) span.textContent = 'Copied';
        setTimeout(() => {
          copyBtn.classList.remove('copied');
          if (span) span.textContent = 'Copy';
        }, 1600);
      }
    });
    meta.appendChild(copyBtn);

    let sourcesPanel = null;
    if (hasSources && !isMissing) {
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'sources-toggle';
      toggleBtn.setAttribute('aria-expanded', 'false');
      toggleBtn.setAttribute('aria-controls', panelId);
      const countLabel = sources.length === 1 ? '1 source excerpt' : `${sources.length} source excerpts`;
      toggleBtn.innerHTML = `
        <svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
        </svg>
        <span>${countLabel}</span>
        <svg class="chevron" width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      `;

      sourcesPanel = document.createElement('div');
      sourcesPanel.className = 'sources-panel';
      sourcesPanel.id = panelId;
      sourcesPanel.hidden = true;

      sources.forEach((src) => {
        const item = document.createElement('div');
        item.className = 'source-item';

        const header = document.createElement('div');
        header.className = 'source-header';

        const tag = document.createElement('span');
        tag.className = 'source-tag';
        tag.textContent = formatSectionLabel(src.section);
        tag.title = src.section || '';

        const pdfBtn = document.createElement('button');
        pdfBtn.type = 'button';
        pdfBtn.className = 'source-pdf-link';
        pdfBtn.textContent = 'View PDF ↗';
        pdfBtn.addEventListener('click', openPdfModal);

        header.appendChild(tag);
        header.appendChild(pdfBtn);

        const snippet = document.createElement('p');
        snippet.className = 'source-snippet';
        snippet.textContent = cleanSnippet(src.snippet, src.section);

        item.appendChild(header);
        item.appendChild(snippet);
        sourcesPanel.appendChild(item);
      });

      toggleBtn.addEventListener('click', () => {
        const expanded = toggleBtn.getAttribute('aria-expanded') === 'true';
        toggleBtn.setAttribute('aria-expanded', String(!expanded));
        sourcesPanel.hidden = expanded;
        if (!expanded) scrollToBottom();
      });

      meta.appendChild(toggleBtn);
    }

    content.appendChild(meta);
    if (sourcesPanel) content.appendChild(sourcesPanel);

    row.appendChild(avatar);
    row.appendChild(content);

    placeholderRow.replaceWith(row);
    scrollToBottom();
  }

  function replaceWithErrorMessage(placeholderRow, errorMsg, originalQuestion) {
    clearInterval(thinkingTimer);

    const row = document.createElement('div');
    row.className = 'message message-assistant';

    row.innerHTML = `
      <div class="assistant-avatar">${sparkSvg()}</div>
      <div class="assistant-content">
        <div class="assistant-card is-error">
          <div class="error-row">
            <p class="error-message">${escapeHtml(errorMsg)}</p>
            <button type="button" class="retry-btn">
              <svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>
              </svg>
              Retry
            </button>
          </div>
        </div>
      </div>
    `;

    row.querySelector('.retry-btn').addEventListener('click', () => {
      if (isSending) return;
      row.remove();
      sendQuestion(originalQuestion, true);
    });

    placeholderRow.replaceWith(row);
    scrollToBottom();
  }

  // ---------------------------------------------------------------------------
  // Chat API Flow
  // ---------------------------------------------------------------------------

  async function sendQuestion(rawQuestion, isRetry = false) {
    const question = rawQuestion.trim();
    if (!question || isSending) return;

    if (question.length > MAX_LEN) {
      showToast(`Please keep questions under ${MAX_LEN} characters`);
      return;
    }

    closeSidebar();
    setLoading(true);

    if (!isRetry) {
      appendUserMessage(question);
      questionInput.value = '';
      autoResizeInput();
      updateComposerState();
    }

    const placeholder = appendThinkingMessage();

    try {
      const response = await fetch('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });

      if (!response.ok) {
        let detail = 'The assistant is busy. Please try again.';
        try {
          const errData = await response.json();
          if (errData && typeof errData.detail === 'string') {
            detail = errData.detail;
          } else if (response.status === 422) {
            detail = 'Please enter a valid question (1–500 characters).';
          }
        } catch {
          // Keep default error message
        }
        replaceWithErrorMessage(placeholder, detail, question);
        return;
      }

      const data = await response.json();
      replaceWithAssistantMessage(placeholder, data.answer, data.sources);
    } catch {
      replaceWithErrorMessage(
        placeholder,
        'Unable to reach the server. Please check if the app is running and try again.',
        question
      );
    } finally {
      setLoading(false);
      questionInput.focus();
    }
  }

  function resetChat() {
    clearInterval(thinkingTimer);
    messagesEl.innerHTML = '';
    welcomeState.hidden = false;
    newChatBtn.hidden = true;
    questionInput.value = '';
    autoResizeInput();
    updateComposerState();
    questionInput.focus();
  }

  // ---------------------------------------------------------------------------
  // Event Bindings
  // ---------------------------------------------------------------------------

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendQuestion(questionInput.value);
  });

  questionInput.addEventListener('input', () => {
    autoResizeInput();
    updateComposerState();
  });

  questionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!sendBtn.disabled) {
        sendQuestion(questionInput.value);
      }
    }
  });

  // Suggestion cards & sidebar quick topics
  document.querySelectorAll('[data-question]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-question');
      if (q) sendQuestion(q);
    });
  });

  copyEmailBtn.addEventListener('click', () => {
    copyToClipboard('rakeshgshivareddy@gmail.com', 'Email copied to clipboard');
  });

  themeToggleBtn.addEventListener('click', toggleTheme);
  newChatBtn.addEventListener('click', resetChat);

  openSidebarBtn.addEventListener('click', openSidebar);
  closeSidebarBtn.addEventListener('click', closeSidebar);
  sidebarBackdrop.addEventListener('click', closeSidebar);

  previewResumeBtn.addEventListener('click', () => {
    closeSidebar();
    openPdfModal();
  });
  closeModalBtn.addEventListener('click', closePdfModal);
  pdfModal.addEventListener('click', (e) => {
    if (e.target === pdfModal) closePdfModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!pdfModal.hidden) closePdfModal();
      else closeSidebar();
    }
  });

  // Init
  updateComposerState();
  checkHealth();
})();
