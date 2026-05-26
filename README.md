# MultiMango Typer

A simple Chrome extension that types pasted text into an input field, simulating real keystrokes (keydown / keypress / input / keyup events).

## Install (unpacked)

1. Unzip this folder somewhere on your computer.
2. Open Chrome and go to `chrome://extensions`.
3. Toggle **Developer mode** on (top right).
4. Click **Load unpacked** and pick the `multimango-typer` folder.
5. Pin the extension from the puzzle icon for easy access.

## Use

1. Open the website with the input field.
2. Click the extension icon.
3. Paste your text.
4. Choose:
   - **Speed (ms/char)** — delay between each keystroke. `50` ≈ ~20 chars/sec. Set to `0` for instant.
   - **Start delay (sec)** — gives you time to click into the input on the page before typing starts.
   - **Target selector** — CSS selector for the input (e.g. `#typing-area`). Leave blank to type into whichever element you focus on the page.
   - **Use Debugger API** — Uses Chrome's developer APIs to type with `isTrusted` keyboard events. Highly recommended if you are using the **Hubstaff Chrome Extension / Web Tracker**.
5. Click **Start Typing**, then click into the input on the page. Typing begins after the start delay.

## Hubstaff Activity Tracking (Desktop Client)

If you are using the **Hubstaff Desktop Application**, a browser extension cannot generate OS-level inputs, so synthetic keystrokes won't be counted by the desktop client.

Instead, use the included **Python Companion Script** (`native_typer.py`), which types text and moves the mouse at the OS level (100% tracked as real activity).

### How to use:
1. Copy the text you want to type to your clipboard (`Cmd + C`).
2. Open Terminal in this folder and run:
   ```bash
   ./native_typer.py
   ```
3. Enter your desired speed per character (in milliseconds) and start delay (in seconds).
4. Click inside your target input field on the screen.
5. The script will type out your clipboard contents natively and perform minor mouse micro-movements every few seconds to guarantee active tracking.

> **Note:** The first time you run this, macOS may ask you to grant **Accessibility** permissions to your Terminal application (Terminal/iTerm2/VS Code) under `System Settings > Privacy & Security > Accessibility`. This is required to let the script simulate keystrokes.

## Notes

- Uses the native `value` setter in standard mode so frameworks like React/Vue detect input properly.
- Dispatches full keyboard event sequence, so sites that listen for keystrokes (typing-test style) will register characters.
- Settings are remembered between sessions.
- Works on any site — narrow `host_permissions` in `manifest.json` to `https://*.multimango.com/*` if you want to lock it down.

