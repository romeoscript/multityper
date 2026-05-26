// background.js

// Map to track active typing tasks by tabId
const activeDebuggerTabs = new Set();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'startDebugger') {
    const { text, delay, startDelay, selector, beep, tabId } = message;
    
    startDebuggerTyping(tabId, text, delay, startDelay, selector, beep);
    sendResponse({ status: 'started' });
  }
  return true;
});

// Clean up if debugger is detached externally
chrome.debugger.onDetach.addListener((source) => {
  activeDebuggerTabs.delete(source.tabId);
});

async function startDebuggerTyping(tabId, text, delay, startDelay, selector, beep) {
  // Attach debugger
  chrome.debugger.attach({ tabId }, "1.3", async () => {
    if (chrome.runtime.lastError) {
      console.error("[MultiMango Typer] Debugger attach failed:", chrome.runtime.lastError.message);
      return;
    }

    activeDebuggerTabs.add(tabId);

    try {
      // Start delay
      if (startDelay > 0) {
        await new Promise(r => setTimeout(r, startDelay * 1000));
      }

      if (!activeDebuggerTabs.has(tabId)) return;

      // 1. Initialize page: remove stop attribute, show stop button, focus element
      const initExpr = `(() => {
        const STOP_ATTR = 'data-multimango-stop';
        if (document.documentElement.hasAttribute(STOP_ATTR)) {
          return false;
        }
        
        const existing = document.getElementById('__multimango_stop_btn');
        if (existing) existing.remove();
        
        const btn = document.createElement('div');
        btn.id = '__multimango_stop_btn';
        btn.textContent = '■ STOP TYPING (DEBUGGER)';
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

        let target = null;
        const selector = ${JSON.stringify(selector)};
        if (selector) {
          try { target = document.querySelector(selector); } catch (e) {}
        }
        if (!target) target = document.activeElement;
        if (!target || target === document.body) {
          target = document.querySelector('input[type=text], input:not([type]), textarea, [contenteditable=""], [contenteditable="true"]');
        }
        
        if (target) {
          target.focus();
          try {
            target.setAttribute('spellcheck', 'false');
            target.setAttribute('autocorrect', 'off');
            target.setAttribute('autocapitalize', 'off');
          } catch (e) {}
          return true;
        }
        return false;
      })()`;

      const initResult = await evaluateInPage(tabId, initExpr);
      if (!initResult || !initResult.value) {
        console.error("[MultiMango Typer] Target input field not found or could not be focused.");
        cleanup(tabId);
        return;
      }

      // 2. Typing loop
      for (const char of text) {
        if (!activeDebuggerTabs.has(tabId)) break;

        // Check for stop signal
        const isStopped = await evaluateInPage(tabId, "document.documentElement.hasAttribute('data-multimango-stop')");
        if (isStopped && isStopped.value) {
          break;
        }

        // Dispatch key events
        const keyInfo = getKeyInfo(char);
        
        await sendDebuggerCommand(tabId, "Input.dispatchKeyEvent", {
          type: "keyDown",
          key: keyInfo.key,
          code: keyInfo.code,
          windowsVirtualKeyCode: keyInfo.keyCode,
          nativeVirtualKeyCode: keyInfo.keyCode
        });

        await sendDebuggerCommand(tabId, "Input.dispatchKeyEvent", {
          type: "char",
          text: char
        });

        await sendDebuggerCommand(tabId, "Input.dispatchKeyEvent", {
          type: "keyUp",
          key: keyInfo.key,
          code: keyInfo.code,
          windowsVirtualKeyCode: keyInfo.keyCode,
          nativeVirtualKeyCode: keyInfo.keyCode
        });

        if (delay > 0) {
          await new Promise(r => setTimeout(r, delay));
        }
      }

      // 3. Play chime if finished and not stopped
      const isStoppedAtEnd = await evaluateInPage(tabId, "document.documentElement.hasAttribute('data-multimango-stop')");
      if (beep && (!isStoppedAtEnd || !isStoppedAtEnd.value)) {
        await evaluateInPage(tabId, `(${playDoneChime.toString()})()`);
      }

    } catch (err) {
      console.error("[MultiMango Typer] Error in debugger typing loop:", err);
    } finally {
      cleanup(tabId);
    }
  });
}

function evaluateInPage(tabId, expression) {
  return new Promise((resolve) => {
    if (!activeDebuggerTabs.has(tabId)) {
      resolve(null);
      return;
    }
    chrome.debugger.sendCommand({ tabId }, "Runtime.evaluate", { expression, returnByValue: true }, (result) => {
      if (chrome.runtime.lastError) {
        console.warn("[MultiMango Typer] Runtime.evaluate error:", chrome.runtime.lastError.message);
        resolve(null);
      } else {
        resolve(result?.result);
      }
    });
  });
}

function sendDebuggerCommand(tabId, method, params) {
  return new Promise((resolve) => {
    if (!activeDebuggerTabs.has(tabId)) {
      resolve();
      return;
    }
    chrome.debugger.sendCommand({ tabId }, method, params, () => {
      if (chrome.runtime.lastError) {
        console.warn(`[MultiMango Typer] command ${method} error:`, chrome.runtime.lastError.message);
      }
      resolve();
    });
  });
}

async function cleanup(tabId) {
  if (activeDebuggerTabs.has(tabId)) {
    activeDebuggerTabs.delete(tabId);
    // Remove stop button
    await evaluateInPage(tabId, "const btn = document.getElementById('__multimango_stop_btn'); if (btn) btn.remove();");
    chrome.debugger.detach({ tabId }, () => {
      // Ignore errors from already detached debugger
      const err = chrome.runtime.lastError;
    });
  }
}

function getKeyInfo(char) {
  let key = char;
  let code = "";
  let keyCode = 0;

  if (/[a-zA-Z]/.test(char)) {
    const upper = char.toUpperCase();
    key = char;
    code = "Key" + upper;
    keyCode = upper.charCodeAt(0);
  } else if (/[0-9]/.test(char)) {
    key = char;
    code = "Digit" + char;
    keyCode = char.charCodeAt(0);
  } else if (char === ' ') {
    key = " ";
    code = "Space";
    keyCode = 32;
  } else if (char === '\n' || char === '\r') {
    key = "Enter";
    code = "Enter";
    keyCode = 13;
  } else {
    key = char;
    keyCode = char.charCodeAt(0) || 0;
  }

  return { key, code, keyCode };
}

function playDoneChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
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
