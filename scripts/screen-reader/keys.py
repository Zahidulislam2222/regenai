"""Send real key presses, but only while the Playwright test browser is the front window.

Reads one command per line: "raise" or "key Tab", "key Ctrl+Home". Answers "ok", "front", "behind" or "blocked".
"""

import ctypes
import sys
import time
from ctypes import wintypes

user32 = ctypes.WinDLL("user32")
kernel32 = ctypes.WinDLL("kernel32")
user32.GetForegroundWindow.restype = wintypes.HWND
user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
for name in ("IsWindowVisible", "GetWindowTextLengthW", "BringWindowToTop", "SetForegroundWindow"):
    getattr(user32, name).argtypes = [wintypes.HWND]
user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
kernel32.OpenProcess.restype = wintypes.HANDLE
kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
kernel32.QueryFullProcessImageNameW.argtypes = [
    wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]

BROWSER_FOLDER = "ms-playwright"
KEYS = {"Tab": 0x09, "Enter": 0x0D, "Shift": 0x10, "Ctrl": 0x11, "Escape": 0x1B, "Space": 0x20,
        "Home": 0x24, "Left": 0x25, "Up": 0x26, "Right": 0x27, "Down": 0x28}
EXTENDED = {0x24, 0x25, 0x26, 0x27, 0x28}


def program(window: int) -> str:
    process = wintypes.DWORD()
    user32.GetWindowThreadProcessId(window, ctypes.byref(process))
    handle = kernel32.OpenProcess(0x1000, False, process.value)
    if not handle:
        return ""
    name, size = ctypes.create_unicode_buffer(600), wintypes.DWORD(600)
    kernel32.QueryFullProcessImageNameW(handle, 0, name, ctypes.byref(size))
    kernel32.CloseHandle(handle)
    return name.value


def in_front() -> bool:
    return BROWSER_FOLDER in program(user32.GetForegroundWindow())


def bring_to_front() -> None:
    windows = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def each(window, _):
        if (user32.IsWindowVisible(window) and user32.GetWindowTextLengthW(window)
                and BROWSER_FOLDER in program(window)):
            windows.append(window)
        return True

    user32.EnumWindows(each, 0)
    for _ in range(5):
        if in_front() or not windows:
            return
        mine = kernel32.GetCurrentThreadId()
        other = user32.GetWindowThreadProcessId(user32.GetForegroundWindow(), None)
        user32.AttachThreadInput(mine, other, True)
        user32.ShowWindow(windows[0], 5)
        user32.BringWindowToTop(windows[0])
        user32.SetForegroundWindow(windows[0])
        user32.AttachThreadInput(mine, other, False)
        time.sleep(0.4)


def press(text: str) -> None:
    codes = [KEYS.get(part) or ord(part.upper()) for part in text.split("+")]
    for code, up in [(code, 0) for code in codes] + [(code, 2) for code in reversed(codes)]:
        user32.keybd_event(code, user32.MapVirtualKeyW(code, 0), (code in EXTENDED) | up, 0)
        time.sleep(0.02)


for line in sys.stdin:
    command, _, argument = line.rstrip("\n").partition(" ")
    if command == "raise":
        bring_to_front()
        answer = "front" if in_front() else "behind"
    elif not in_front():
        answer = "blocked"
    else:
        press(argument)
        answer = "ok"
    print(answer, flush=True)
