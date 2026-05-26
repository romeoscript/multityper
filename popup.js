const startBtn   = document.getElementById('start');
const stopBtn    = document.getElementById('stop');
const statusEl   = document.getElementById('status');
const textEl     = document.getElementById('text');
const hoursEl    = document.getElementById('hours');
const minutesEl  = document.getElementById('minutes');
const delayEl    = document.getElementById('delay');
const paceHintEl = document.getElementById('paceHint');

function recomputeSpeedFromDuration() {
  const hours   = parseInt(hoursEl.value, 10)   || 0;
  const minutes = parseInt(minutesEl.value, 10) || 0;
  const totalMin = hours * 60 + minutes;
  const chars = textEl.value.length;

  if (totalMin <= 0) {
    paceHintEl.textContent = 'Leave duration blank to set speed manually.';
    return;
  }
  if (chars === 0) {
    paceHintEl.textContent = `${totalMin} min target — paste text to compute speed.`;
    return;
  }
  const msPerChar = Math.round((totalMin * 60 * 1000) / chars);
  delayEl.value = msPerChar;
  paceHintEl.textContent = `${chars} chars over ${totalMin} min → ${msPerChar} ms/char`;
}

hoursEl.addEventListener('input', recomputeSpeedFromDuration);
minutesEl.addEventListener('input', recomputeSpeedFromDuration);
textEl.addEventListener('input', recomputeSpeedFromDuration);

// Intercept paste: if the clipboard has HTML, convert it to Markdown.
textEl.addEventListener('paste', (e) => {
  const html = e.clipboardData?.getData('text/html');
  if (!html) return; // plain-text paste — let the browser handle it

  e.preventDefault();
  const md = htmlToMarkdown(html);

  // Insert at cursor, replacing any selection
  const start = textEl.selectionStart;
  const end   = textEl.selectionEnd;
  const before = textEl.value.slice(0, start);
  const after  = textEl.value.slice(end);
  textEl.value = before + md + after;
  const caret = start + md.length;
  textEl.setSelectionRange(caret, caret);
});

function htmlToMarkdown(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return walk(doc.body).replace(/\n{3,}/g, '\n\n').trim();
}

function walk(node, ctx = { listStack: [] }) {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent.replace(/\s+/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const tag = node.tagName.toLowerCase();
  const kids = () => Array.from(node.childNodes).map(c => walk(c, ctx)).join('');

  switch (tag) {
    case 'br':         return '\n';
    case 'hr':         return '\n\n---\n\n';
    case 'p':
    case 'div':
    case 'section':
    case 'article':    return '\n\n' + kids() + '\n\n';
    case 'h1':         return '\n\n# '      + kids() + '\n\n';
    case 'h2':         return '\n\n## '     + kids() + '\n\n';
    case 'h3':         return '\n\n### '    + kids() + '\n\n';
    case 'h4':         return '\n\n#### '   + kids() + '\n\n';
    case 'h5':         return '\n\n##### '  + kids() + '\n\n';
    case 'h6':         return '\n\n###### ' + kids() + '\n\n';
    case 'strong':
    case 'b':          return '**' + kids() + '**';
    case 'em':
    case 'i':          return '*'  + kids() + '*';
    case 'u':          return '__' + kids() + '__';
    case 's':
    case 'strike':
    case 'del':        return '~~' + kids() + '~~';
    case 'code':
      if (node.parentElement && node.parentElement.tagName.toLowerCase() === 'pre') return kids();
      return '`' + kids() + '`';
    case 'pre':        return '\n\n```\n' + node.textContent.replace(/\n+$/, '') + '\n```\n\n';
    case 'blockquote': return '\n\n' + kids().trim().split('\n').map(l => '> ' + l).join('\n') + '\n\n';
    case 'a': {
      const href = node.getAttribute('href') || '';
      const label = kids().trim();
      if (!href) return label;
      return '[' + label + '](' + href + ')';
    }
    case 'img': {
      const src = node.getAttribute('src') || '';
      const alt = node.getAttribute('alt') || '';
      return '![' + alt + '](' + src + ')';
    }
    case 'ul':
    case 'ol': {
      ctx.listStack.push({ type: tag, index: 1 });
      const out = Array.from(node.children)
        .filter(c => c.tagName.toLowerCase() === 'li')
        .map(li => renderListItem(li, ctx))
        .join('\n');
      ctx.listStack.pop();
      const wrap = ctx.listStack.length ? '\n' : '\n\n';
      return wrap + out + wrap;
    }
    case 'li':         return kids(); // handled by ul/ol
    default:           return kids();
  }
}

function renderListItem(li, ctx) {
  const frame = ctx.listStack[ctx.listStack.length - 1];
  const indent = '  '.repeat(ctx.listStack.length - 1);
  const marker = frame.type === 'ol' ? (frame.index++) + '. ' : '- ';
  // Render children but strip surrounding newlines so the bullet hugs its text.
  const body = Array.from(li.childNodes).map(c => walk(c, ctx)).join('').trim();
  // Indent any nested lines so nested lists align under the bullet.
  const indented = body.split('\n').map((l, i) => i === 0 ? l : indent + '  ' + l).join('\n');
  return indent + marker + indented;
}

// Restore saved settings
chrome.storage.local.get(['text', 'delay', 'startDelay', 'selector', 'beep', 'debuggerMode', 'hours', 'minutes'], (data) => {
  if (data.text)       textEl.value = data.text;
  if (data.delay)      delayEl.value = data.delay;
  if (data.startDelay !== undefined) document.getElementById('startDelay').value = data.startDelay;
  if (data.selector)   document.getElementById('selector').value = data.selector;
  if (data.beep !== undefined) document.getElementById('beep').checked = data.beep;
  if (data.debuggerMode !== undefined) document.getElementById('debuggerMode').checked = data.debuggerMode;
  if (data.hours)      hoursEl.value = data.hours;
  if (data.minutes)    minutesEl.value = data.minutes;
  recomputeSpeedFromDuration();
});

startBtn.addEventListener('click', async () => {
  const text         = textEl.value;
  const delay        = parseInt(delayEl.value, 10) || 0;
  const startDelay   = parseInt(document.getElementById('startDelay').value, 10) || 0;
  const selector     = document.getElementById('selector').value.trim();
  const beep         = document.getElementById('beep').checked;
  const debuggerMode = document.getElementById('debuggerMode').checked;
  const hours        = hoursEl.value;
  const minutes      = minutesEl.value;

  if (!text) {
    statusEl.textContent = 'Paste some text first.';
    return;
  }

  chrome.storage.local.set({ text, delay, startDelay, selector, beep, debuggerMode, hours, minutes });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (debuggerMode) {
    statusEl.textContent = `Starting in ${startDelay}s via Debugger API...`;
    chrome.runtime.sendMessage({
      action: 'startDebugger',
      text,
      delay,
      startDelay,
      selector,
      beep,
      tabId: tab.id
    }, () => {
      window.close();
    });
  } else {
    statusEl.textContent = `Starting in ${startDelay}s — switch focus to the page!`;

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: typeInPage,
      args: [text, delay, startDelay * 1000, selector, beep]
    });

    // Close the popup so focus returns to the page
    window.close();
  }
});

stopBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      document.documentElement.setAttribute('data-multimango-stop', '1');
      const btn = document.getElementById('__multimango_stop_btn');
      if (btn) btn.remove();
    }
  });
  statusEl.textContent = 'Stop signal sent.';
});

// This function is serialized and runs in the page context.
function typeInPage(text, delay, startDelayMs, selector, beep) {
  const STOP_ATTR = 'data-multimango-stop';
  const isStopped = () => document.documentElement.hasAttribute(STOP_ATTR);
  document.documentElement.removeAttribute(STOP_ATTR);
  const floatingStop = createFloatingStopButton();

  (async () => {
    if (startDelayMs > 0) {
      await new Promise(r => setTimeout(r, startDelayMs));
    }
    if (isStopped()) { floatingStop.remove(); return; }

    // Find target input
    let target = null;
    if (selector) {
      try { target = document.querySelector(selector); } catch (e) {}
    }
    if (!target) target = document.activeElement;
    if (!target || target === document.body) {
      target = document.querySelector('input[type=text], input:not([type]), textarea, [contenteditable=""], [contenteditable="true"]');
    }
    if (!target) {
      console.error('[MultiMango Typer] No input field found.');
      floatingStop.remove();
      return;
    }

    target.focus();

    const isEditable = target.isContentEditable;
    const proto = target.tagName === 'TEXTAREA'
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const nativeSetter = !isEditable
      ? Object.getOwnPropertyDescriptor(proto, 'value').set
      : null;

    try {
      target.setAttribute('spellcheck', 'false');
      target.setAttribute('autocorrect', 'off');
      target.setAttribute('autocapitalize', 'off');
    } catch (e) {}

    for (const char of text) {
      if (isStopped()) break;

      const init = {
        key: char,
        code: char === ' ' ? 'Space' : 'Key' + char.toUpperCase(),
        bubbles: true,
        cancelable: true
      };

      target.dispatchEvent(new KeyboardEvent('keydown', init));
      target.dispatchEvent(new KeyboardEvent('keypress', init));

      if (isEditable) {
        document.execCommand('insertText', false, char);
      } else {
        nativeSetter.call(target, target.value + char);
        target.dispatchEvent(new InputEvent('input', { bubbles: true, data: char, inputType: 'insertText' }));
      }

      target.dispatchEvent(new KeyboardEvent('keyup', init));

      if (delay > 0) await new Promise(r => setTimeout(r, delay));
    }

    target.dispatchEvent(new Event('change', { bubbles: true }));

    floatingStop.remove();
    if (beep && !isStopped()) playDoneChime();
  })();

  function createFloatingStopButton() {
    const existing = document.getElementById('__multimango_stop_btn');
    if (existing) existing.remove();
    const btn = document.createElement('div');
    btn.id = '__multimango_stop_btn';
    btn.textContent = '■ STOP TYPING';
    btn.style.cssText = [
      'position:fixed', 'top:12px', 'right:12px', 'z-index:2147483647',
      'background:#dc3545', 'color:#fff', 'padding:10px 16px',
      'font:bold 13px -apple-system,sans-serif', 'border-radius:6px',
      'cursor:pointer', 'box-shadow:0 2px 10px rgba(0,0,0,0.3)',
      'user-select:none'
    ].map(s => s + ' !important').join(';');
    btn.addEventListener('click', () => {
      document.documentElement.setAttribute(STOP_ATTR, '1');
      btn.remove();
    });
    document.body.appendChild(btn);
    return btn;
  }

  function playDoneChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      // Two-note chime: C5 then E5
      [[523.25, 0], [659.25, 0.12]].forEach(([freq, offset]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now + offset);
        gain.gain.linearRampToValueAtTime(0.2, now + offset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.35);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.4);
      });
      setTimeout(() => ctx.close(), 800);
    } catch (e) {
      console.warn('[MultiMango Typer] Could not play chime:', e);
    }
  }
}
