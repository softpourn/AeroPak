#!/usr/bin/env python3
"""AeroSkim flight HUD - a ship-style overlay drawn over No Man's Sky while the suit is flying.

A click-through, always-on-top transparent window laid over the game window (play in Borderless /
windowed mode; exclusive fullscreen hides every overlay). It only reads the shared memory the
flight process writes, so it can never affect the game. Hidden whenever you are not flying or the
game is not the active window.
"""
import ctypes
import json
import math
import mmap
import os
import struct
import time
import tkinter as tk
from ctypes import wintypes

HERE = os.path.dirname(os.path.abspath(__file__))
SETTINGS = os.path.join(HERE, "aeroskim_suit.json")

BRIDGE_TAG, BRIDGE_SIZE = "AeroSkimBridge_v1", 256
HEAD = struct.Struct("<4sIQdQQQii3f3f3f3f3f")
EXT = struct.Struct("<diiff")
EXT_OFF = 192
HUDB = struct.Struct("<Iiffff")  # pad_mask, mode, throttle, target_speed, spool, pitch_deg
HUDB_OFF = 216
MODES = ("HOVER", "CRUISE", "BOOST", "FULL BOOST", "DRIFT", "BRAKE", "REVERSE")

KEY = "#010203"  # transparent colour
CYAN, AMBER, RED, DIM, WHITE = "#5fe3ff", "#ffb02e", "#ff5a4a", "#2c6f80", "#e8f6fa"
FPS = 30

user32 = ctypes.windll.user32
GWL_EXSTYLE = -20
WS_EX_LAYERED, WS_EX_TRANSPARENT, WS_EX_TOOLWINDOW, WS_EX_NOACTIVATE = 0x80000, 0x20, 0x80, 0x08000000
user32.GetWindowLongW.restype = ctypes.c_long
user32.SetWindowLongW.restype = ctypes.c_long


def find_game_window():
    found = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def cb(hwnd, _):
        if user32.IsWindowVisible(hwnd):
            buf = ctypes.create_unicode_buffer(128)
            user32.GetWindowTextW(hwnd, buf, 128)
            if buf.value.startswith("No Man's Sky"):
                found.append(hwnd)
                return False
        return True

    user32.EnumWindows(cb, 0)
    return found[0] if found else None


def client_rect(hwnd):
    r = wintypes.RECT()
    if not user32.GetClientRect(hwnd, ctypes.byref(r)):
        return None
    pt = wintypes.POINT(0, 0)
    user32.ClientToScreen(hwnd, ctypes.byref(pt))
    return pt.x, pt.y, r.right - r.left, r.bottom - r.top


def show_hud_option():
    try:
        with open(SETTINGS, encoding="utf-8") as f:
            return bool(json.load(f).get("options", {}).get("show_hud", True))
    except (OSError, ValueError):
        return True


class Hud(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("AeroSkim HUD")
        self.overrideredirect(True)
        self.attributes("-topmost", True)
        self.configure(bg=KEY)
        self.attributes("-transparentcolor", KEY)
        self.cv = tk.Canvas(self, bg=KEY, highlightthickness=0)
        self.cv.pack(fill="both", expand=True)
        self.geometry("10x10+-100+-100")
        self.update_idletasks()
        hwnd = user32.GetParent(self.winfo_id()) or self.winfo_id()
        ex = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        user32.SetWindowLongW(hwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW
                              | WS_EX_NOACTIVATE)
        self.mm = None
        self.game = None
        self.game_t = 0.0
        self.rect = None
        self.visible = False
        self.opt_t = 0.0
        self.opt_show = True
        self.max_seen = 1.0
        self.after(100, self.tick)

    def hide(self):
        if self.visible:
            self.visible = False
            self.cv.delete("all")
            self.geometry("10x10+-100+-100")

    def read(self):
        if self.mm is None:
            self.mm = mmap.mmap(-1, BRIDGE_SIZE, tagname=BRIDGE_TAG)
        head = HEAD.unpack_from(self.mm, 0)
        ext = EXT.unpack_from(self.mm, EXT_OFF)
        hud = HUDB.unpack_from(self.mm, HUDB_OFF)
        return head, ext, hud

    def tick(self):
        try:
            self.frame()
        except Exception:
            self.hide()
        self.after(int(1000 / FPS), self.tick)

    def frame(self):
        now = time.time()
        if now - self.opt_t > 1.0:
            self.opt_t = now
            self.opt_show = show_hud_option()
        head, ext, hud = self.read()
        flying = ext[0] > 0 and abs(now - ext[0]) < 1.0 and ext[1]
        paused = head[0] == b"AERO" and bool(head[8] & 2)
        if not (self.opt_show and flying and not paused):
            self.hide()
            return
        if self.game is None or now - self.game_t > 2.0 or not user32.IsWindow(self.game):
            self.game_t = now
            self.game = find_game_window()
        fg = user32.GetForegroundWindow()
        if not self.game or fg != self.game:
            self.hide()
            return
        rect = client_rect(self.game)
        if not rect or rect[2] < 200:
            self.hide()
            return
        if rect != self.rect or not self.visible:
            self.rect = rect
            self.geometry(f"{rect[2]}x{rect[3]}+{rect[0]}+{rect[1]}")
        self.visible = True
        self.draw(rect[2], rect[3], ext[3], hud)

    def draw(self, w, h, speed, hud):
        _mask, mode, throttle, target, spool, pitch = hud
        mode_name = MODES[mode] if 0 <= mode < len(MODES) else "?"
        col = AMBER if mode in (2, 3) else (RED if mode in (4, 5) else CYAN)
        cv = self.cv
        cv.delete("all")
        s = max(0.6, min(1.6, h / 1080.0))
        cx, cy = w / 2, h / 2

        # Centre reticle with a pitch ladder.
        r = 26 * s
        cv.create_oval(cx - r, cy - r, cx + r, cy + r, outline=col, width=2)
        for a in (0, 90, 180, 270):
            x1, y1 = cx + math.cos(math.radians(a)) * r, cy + math.sin(math.radians(a)) * r
            x2, y2 = cx + math.cos(math.radians(a)) * (r + 10 * s), cy + math.sin(math.radians(a)) * (r + 10 * s)
            cv.create_line(x1, y1, x2, y2, fill=col, width=2)
        cv.create_oval(cx - 2, cy - 2, cx + 2, cy + 2, fill=col, outline=col)
        ph = 3.0 * s  # pixels per degree
        for deg in range(-80, 90, 10):
            y = cy + (pitch - deg) * ph
            if abs(y - cy) > 160 * s:
                continue
            half = (90 if deg == 0 else 46) * s
            gap = 58 * s
            c = WHITE if deg == 0 else DIM
            cv.create_line(cx - gap - half, y, cx - gap, y, fill=c, width=2 if deg == 0 else 1)
            cv.create_line(cx + gap, y, cx + gap + half, y, fill=c, width=2 if deg == 0 else 1)
            if deg:
                cv.create_text(cx + gap + half + 14 * s, y, text=f"{deg:+d}", fill=c,
                               font=("Bahnschrift", int(9 * s)))

        # Bottom-centre speed block.
        by = h - 150 * s
        self.max_seen = max(self.max_seen, speed, target)
        cv.create_text(cx, by, text=f"{speed:,.0f}", fill=col, font=("Bahnschrift SemiBold", int(40 * s)))
        cv.create_text(cx, by + 34 * s, text="u/s", fill=DIM, font=("Bahnschrift", int(11 * s)))
        cv.create_text(cx, by - 42 * s, text=mode_name, fill=col, font=("Bahnschrift SemiBold", int(15 * s)))
        if target > 1.0 and abs(target - speed) > max(5.0, 0.02 * target):
            cv.create_text(cx, by + 54 * s, text=f"target {target:,.0f}", fill=DIM, font=("Bahnschrift", int(10 * s)))

        # Throttle bar (left of the speed) and boost spool bar (right).
        bw, bh = 14 * s, 110 * s
        x0 = cx - 150 * s
        y0 = by - bh / 2 + 6 * s
        cv.create_rectangle(x0, y0, x0 + bw, y0 + bh, outline=DIM, width=1)
        thr = max(-0.2, min(1.0, throttle))
        if thr >= 0:
            cv.create_rectangle(x0 + 2, y0 + bh * (1 - thr), x0 + bw - 2, y0 + bh - 2, fill=col, outline="")
        else:
            cv.create_rectangle(x0 + 2, y0 + bh - 2, x0 + bw - 2, y0 + bh * (1 + -thr * 0.5), fill=RED, outline="")
        cv.create_text(x0 + bw / 2, y0 + bh + 14 * s, text="THR", fill=DIM, font=("Bahnschrift", int(9 * s)))
        x1 = cx + 150 * s - bw
        cv.create_rectangle(x1, y0, x1 + bw, y0 + bh, outline=DIM, width=1)
        if mode in (2, 3):
            fill = max(0.04, min(1.0, spool))
            cv.create_rectangle(x1 + 2, y0 + bh * (1 - fill), x1 + bw - 2, y0 + bh - 2, fill=AMBER, outline="")
        cv.create_text(x1 + bw / 2, y0 + bh + 14 * s, text="BOOST", fill=DIM, font=("Bahnschrift", int(9 * s)))


if __name__ == "__main__":
    Hud().mainloop()
