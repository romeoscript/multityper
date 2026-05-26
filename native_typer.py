#!/usr/bin/env python3
import sys
import time
import subprocess
import threading
import ctypes
import random

# Load Quartz/CoreGraphics for mouse and keyboard movement
cg_enabled = False
try:
    cg = ctypes.CDLL('/System/Library/Frameworks/ApplicationServices.framework/Versions/A/ApplicationServices')
    
    class CGPoint(ctypes.Structure):
        _fields_ = [("x", ctypes.c_double), ("y", ctypes.c_double)]
        
    cg.CGEventCreate.restype = ctypes.c_void_p
    cg.CGEventCreate.argtypes = [ctypes.c_void_p]
    
    cg.CGEventGetLocation.restype = CGPoint
    cg.CGEventGetLocation.argtypes = [ctypes.c_void_p]
    
    cg.CGEventCreateMouseEvent.restype = ctypes.c_void_p
    cg.CGEventCreateMouseEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint32, CGPoint, ctypes.c_uint32]
    
    cg.CGEventCreateKeyboardEvent.restype = ctypes.c_void_p
    cg.CGEventCreateKeyboardEvent.argtypes = [ctypes.c_void_p, ctypes.c_ushort, ctypes.c_bool]
    
    cg.CGEventKeyboardSetUnicodeString.restype = None
    cg.CGEventKeyboardSetUnicodeString.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(ctypes.c_ushort)]
    
    cg.CGEventPost.restype = None
    cg.CGEventPost.argtypes = [ctypes.c_uint32, ctypes.c_void_p]
    
    cg.CFRelease.restype = None
    cg.CFRelease.argtypes = [ctypes.c_void_p]
    
    cg_enabled = True
except Exception as e:
    print(f"[-] Failed to load CoreGraphics: {e}")

def get_clipboard_text():
    """Reads the current system clipboard using macOS pbpaste."""
    try:
        return subprocess.check_output('pbpaste', shell=True).decode('utf-8')
    except Exception as e:
        print(f"[-] Error reading clipboard: {e}")
        return ""

def move_mouse_slightly():
    """Moves the mouse 1 pixel to the right and back to simulate activity."""
    if not cg_enabled:
        return
    try:
        # Get current location
        event = cg.CGEventCreate(None)
        if not event:
            return
        loc = cg.CGEventGetLocation(event)
        cg.CFRelease(event)
        
        # Move right
        loc.x += 1
        move_event = cg.CGEventCreateMouseEvent(None, 5, loc, 0) # 5 = kCGEventMouseMoved
        if move_event:
            cg.CGEventPost(0, move_event) # 0 = kCGHIDEventTap
            cg.CFRelease(move_event)
            
        time.sleep(0.05)
        
        # Move back
        loc.x -= 1
        move_event = cg.CGEventCreateMouseEvent(None, 5, loc, 0)
        if move_event:
            cg.CGEventPost(0, move_event)
            cg.CFRelease(move_event)
    except Exception:
        pass

def type_unicode_char(char):
    """Types a single character natively using CoreGraphics."""
    if not cg_enabled:
        return
    try:
        # Key down event
        event_down = cg.CGEventCreateKeyboardEvent(None, 0, True)
        if event_down:
            utf16_bytes = char.encode('utf-16-le')
            unichars = (ctypes.c_ushort * (len(utf16_bytes) // 2))(*[
                int.from_bytes(utf16_bytes[i:i+2], byteorder='little')
                for i in range(0, len(utf16_bytes), 2)
            ])
            cg.CGEventKeyboardSetUnicodeString(event_down, len(unichars), unichars)
            cg.CGEventPost(0, event_down)
            cg.CFRelease(event_down)
            
        # Key up event
        event_up = cg.CGEventCreateKeyboardEvent(None, 0, False)
        if event_up:
            cg.CGEventPost(0, event_up)
            cg.CFRelease(event_up)
    except Exception as e:
        print(f"[-] Error typing character: {e}")

def type_backspace():
    """Simulates a backspace keypress (Virtual Key Code 51)."""
    if not cg_enabled:
        return
    try:
        # Delete down
        event_down = cg.CGEventCreateKeyboardEvent(None, 51, True)
        if event_down:
            cg.CGEventPost(0, event_down)
            cg.CFRelease(event_down)
        # Delete up
        event_up = cg.CGEventCreateKeyboardEvent(None, 51, False)
        if event_up:
            cg.CGEventPost(0, event_up)
            cg.CFRelease(event_up)
    except Exception:
        pass

def type_text_humanized(text, base_delay_ms, enable_typos=True):
    """Types text with natural human variation, punctuation pauses, simulated typos, and reading breaks."""
    i = 0
    length = len(text)
    
    while i < length:
        char = text[i]
        
        # 1. Typos Simulation: 1.5% chance to make a typo on letters
        if enable_typos and char.isalpha() and random.random() < 0.015:
            # Generate a typo (usually an adjacent or random lowercase letter)
            typo = random.choice("abcdefghijklmnopqrstuvwxyz")
            if typo == char.lower():
                typo = chr((ord(typo) - ord('a') + 1) % 26 + ord('a'))
                
            # Type typo
            type_unicode_char(typo)
            time.sleep(random.uniform(0.12, 0.25))
            
            # Pause in realization
            time.sleep(random.uniform(0.2, 0.4))
            
            # Press Backspace to correct
            type_backspace()
            time.sleep(random.uniform(0.15, 0.3))
            
        # 2. Type the correct character
        type_unicode_char(char)
        
        # 3. Dynamic delays (human speed fluctuation: 75% to 135% of base delay)
        delay = random.uniform(base_delay_ms * 0.75, base_delay_ms * 1.35) / 1000.0
        
        # Punctuation pauses (simulating ending clauses/sentences)
        if char in ['.', '!', '?']:
            delay += random.uniform(0.8, 1.6)
        elif char in [',', ';', ':']:
            delay += random.uniform(0.4, 0.8)
        elif char == ' ':
            delay += random.uniform(0.08, 0.2)
            
        # 4. Reading/Thinking Pause: Every 60-110 characters, take a 3-8s break
        if i > 0 and i % random.randint(60, 110) == 0:
            print(f"\n[*] Taking a natural reading pause (char {i}/{length})...")
            # Occasional mouse movement during pause
            if random.random() < 0.5:
                move_mouse_slightly()
            time.sleep(random.uniform(3.0, 7.5))
            print("[+] Resuming typing...")
            
        time.sleep(delay)
        i += 1

def main():
    print("=" * 50)
    print("      🥭 MultiMango Native Human Typer 🥭")
    print("=" * 50)
    print("[*] Generates OS-level events via CoreGraphics.")
    print("[*] Features Human Simulation Mode: randomized delays,")
    print("    punctuation pauses, typos/corrections, and reading breaks.")
    print("[*] This prevents Hubstaff from flagging automated activity.")
    print("-" * 50)
    
    if not cg_enabled:
        print("[-] Error: macOS CoreGraphics API is not accessible.")
        print("    Ensure your terminal has Accessibility permissions.")
        sys.exit(1)
        
    text = get_clipboard_text()
    if not text:
        print("[-] Clipboard is empty. Please copy some text first.")
        sys.exit(1)
        
    print(f"[+] Loaded clipboard text ({len(text)} characters).")
    print(f"[+] Text preview: {repr(text[:65])}...")
    print("-" * 50)
    
    # Inputs
    try:
        mode_input = input("Use Human Mode? (Y/n, default: Y): ").strip().lower()
        human_mode = mode_input != 'n'
        
        delay_input = input("Speed per character (ms, default 100): ").strip()
        delay_ms = int(delay_input) if delay_input else 100
        
        start_input = input("Start delay (seconds, default 5): ").strip()
        start_delay = int(start_input) if start_input else 5
    except KeyboardInterrupt:
        print("\n[!] Aborted.")
        sys.exit(0)
    except ValueError:
        print("[-] Invalid input. Using defaults.")
        human_mode = True
        delay_ms = 100
        start_delay = 5
        
    print("-" * 50)
    print(f"[*] Starting in {start_delay} seconds...")
    print("[!] Click inside your target input field now!")
    print("-" * 50)
    
    for i in range(start_delay, 0, -1):
        print(f"[{i}]...")
        time.sleep(1)
        
    print("[+] Typing started!")
    
    # Start typing
    try:
        # Run mouse movements in a background thread while typing
        typing_active = True
        def mouse_mover():
            while typing_active:
                time.sleep(random.randint(6, 12))
                if typing_active:
                    move_mouse_slightly()
                    
        mover_thread = threading.Thread(target=mouse_mover)
        mover_thread.daemon = True
        mover_thread.start()
        
        if human_mode:
            type_text_humanized(text, delay_ms, enable_typos=True)
        else:
            # Simple mechanical mode (fixed delay)
            for char in text:
                type_unicode_char(char)
                time.sleep(delay_ms / 1000.0)
                
        typing_active = False
    except KeyboardInterrupt:
        typing_active = False
        print("\n[!] Typing interrupted by user.")
        sys.exit(0)
        
    print("\n[+] Done!")

if __name__ == "__main__":
    main()
