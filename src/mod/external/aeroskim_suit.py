#!/usr/bin/env python3
"""AeroSkim Suit Control - settings and status window (tkinter).

Edits aeroskim_suit.json next to this file; the flight process (aeroskim_flight.py) reloads it
automatically. The status panel reads the same shared memory the in-game mod and the flight
process use, so it shows whether everything is linked up.
"""
import json
import mmap
import os
import struct
import time
import tkinter as tk
from tkinter import ttk

HERE = os.path.dirname(os.path.abspath(__file__))
SETTINGS = os.path.join(HERE, "aeroskim_suit.json")
DEFAULTS = os.path.join(HERE, "aeroskim_suit.default.json")

BRIDGE_TAG, BRIDGE_SIZE = "AeroSkimBridge_v1", 256
HEAD = struct.Struct("<4sIQdQQQii3f3f3f3f3f")
EXT = struct.Struct("<diiff")
EXT_OFF = 192

SLIDERS = [
    ("cruise_speed", "Cruise speed (u/s)", 5, 300),
    ("boost_speed", "Boost speed (u/s)", 10, 600),
    ("space_speed", "Space boost speed (u/s)", 50, 5000),
    ("accel", "Acceleration", 5, 600),
    ("brake", "Brake strength", 0.5, 30),
    ("hover_drag", "Hover settle (higher = stops faster)", 0, 10),
    ("climb_speed", "Climb / descend speed (R/F)", 2, 120),
    ("strafe_speed", "Strafe speed (A/D at a hover)", 2, 80),
    ("sonic_threshold", "Sonic boom threshold (u/s)", 5, 400),
    ("turn_grip", "Turn grip", 0.2, 10),
]
OPTIONS = [
    ("hold_space", "Hold Space while flying (keeps the game in jetpack mode)"),
    ("infinite_fuel", "Infinite jetpack fuel while flying"),
    ("invert_pitch", "Invert W/S pitch"),
    ("auto_land", "Land automatically when touching ground"),
]
CONTROLS = """F8 / double-tap Space in the air: fly on/off
Mouse: steer   E / RT: cruise   Shift / B / LB: boost
W / S: pitch down / up   R / F: up / down   A / D: strafe at a hover
C / Q / LT: brake   Brake + cruise: drift, release for a sonic boom
Caps Lock: manual sonic boom   Shift+End: quit the flight process"""


def load():
    for path in (SETTINGS, DEFAULTS):
        try:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            continue
    return {"active_preset": "custom", "presets": {"custom": {"name": "Custom"}}, "options": {}}


class Suit(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("AeroSkim Suit Control")
        self.resizable(False, False)
        self.cfg = load()
        try:
            with open(DEFAULTS, encoding="utf-8") as f:
                self.defaults = json.load(f)
        except (OSError, ValueError):
            self.defaults = json.loads(json.dumps(self.cfg))
        self.mm = None
        self._save_job = None
        self._loading = False

        status = ttk.LabelFrame(self, text="Status")
        status.grid(row=0, column=0, columnspan=2, sticky="ew", padx=8, pady=6)
        self.status_vars = {}
        for i, name in enumerate(["Game mod", "Player", "Velocity", "Camera", "State", "Flight", "Speed"]):
            ttk.Label(status, text=name + ":").grid(row=i // 4 * 2, column=i % 4, sticky="w", padx=6)
            var = tk.StringVar(value="-")
            ttk.Label(status, textvariable=var, width=16).grid(row=i // 4 * 2 + 1, column=i % 4, sticky="w", padx=6)
            self.status_vars[name] = var

        presets = ttk.LabelFrame(self, text="Preset")
        presets.grid(row=1, column=0, sticky="nsew", padx=8, pady=6)
        self.preset_var = tk.StringVar(value=self.cfg.get("active_preset", ""))
        for key_, p in self.cfg.get("presets", {}).items():
            ttk.Radiobutton(presets, text=p.get("name", key_), value=key_, variable=self.preset_var,
                            command=self.on_preset).pack(anchor="w", padx=6)
        ttk.Button(presets, text="Reset this preset", command=self.reset_preset).pack(anchor="w", padx=6, pady=6)

        tune = ttk.LabelFrame(self, text="Tuning (active preset)")
        tune.grid(row=1, column=1, sticky="nsew", padx=8, pady=6)
        self.slider_vars = {}
        for i, (k, label, lo, hi) in enumerate(SLIDERS):
            ttk.Label(tune, text=label).grid(row=i, column=0, sticky="w", padx=6)
            var = tk.DoubleVar()
            ttk.Scale(tune, from_=lo, to=hi, variable=var, length=220,
                      command=lambda _v, k=k: self.on_slider(k)).grid(row=i, column=1, padx=6)
            val = ttk.Label(tune, width=7)
            val.grid(row=i, column=2)
            self.slider_vars[k] = (var, val)

        opts = ttk.LabelFrame(self, text="Options")
        opts.grid(row=2, column=0, columnspan=2, sticky="ew", padx=8, pady=6)
        self.opt_vars = {}
        for i, (k, label) in enumerate(OPTIONS):
            var = tk.BooleanVar(value=bool(self.cfg.get("options", {}).get(k, k != "invert_pitch")))
            ttk.Checkbutton(opts, text=label, variable=var, command=self.schedule_save).grid(
                row=i // 2, column=i % 2, sticky="w", padx=6)
            self.opt_vars[k] = var

        ttk.Label(self, text=CONTROLS, justify="left").grid(row=3, column=0, columnspan=2, sticky="w", padx=10, pady=6)
        self.saved_var = tk.StringVar(value="")
        ttk.Label(self, textvariable=self.saved_var, foreground="gray").grid(row=4, column=0, columnspan=2, sticky="e", padx=10)

        self.show_preset()
        self.after(200, self.poll)

    # -- settings
    def active(self):
        return self.cfg.setdefault("presets", {}).setdefault(self.preset_var.get(), {})

    def show_preset(self):
        self._loading = True
        p = self.active()
        for k, (var, lbl) in self.slider_vars.items():
            v = float(p.get(k, 0.0))
            var.set(v)
            lbl.configure(text=f"{v:.1f}")
        self._loading = False

    def on_preset(self):
        self.cfg["active_preset"] = self.preset_var.get()
        self.show_preset()
        self.schedule_save()

    def on_slider(self, k):
        var, lbl = self.slider_vars[k]
        v = round(float(var.get()), 1)
        lbl.configure(text=f"{v:.1f}")
        if not self._loading:
            self.active()[k] = v
            self.schedule_save()

    def reset_preset(self):
        key_ = self.preset_var.get()
        d = self.defaults.get("presets", {}).get(key_)
        if d:
            self.cfg["presets"][key_] = json.loads(json.dumps(d))
            self.show_preset()
            self.schedule_save()

    def schedule_save(self):
        if self._save_job:
            self.after_cancel(self._save_job)
        self._save_job = self.after(300, self.save)

    def save(self):
        self._save_job = None
        opts = self.cfg.setdefault("options", {})
        for k, var in self.opt_vars.items():
            opts[k] = bool(var.get())
        tmp = SETTINGS + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(self.cfg, f, indent=2)
        os.replace(tmp, SETTINGS)
        self.saved_var.set("saved " + time.strftime("%H:%M:%S"))

    # -- status
    def poll(self):
        try:
            if self.mm is None:
                self.mm = mmap.mmap(-1, BRIDGE_SIZE, tagname=BRIDGE_TAG)
            vals = HEAD.unpack_from(self.mm, 0)
            ext = EXT.unpack_from(self.mm, EXT_OFF)
            sv = self.status_vars
            live = vals[0] == b"AERO" and abs(time.time() - vals[3]) < 1.0
            sv["Game mod"].set("linked" if live else ("stale" if vals[0] == b"AERO" else "not running"))
            sv["Player"].set(hex(vals[4]) if vals[4] else "not found")
            sv["Velocity"].set("found" if vals[5] else "not found")
            sv["Camera"].set("found" if vals[8] & 16 else "not found")
            sv["State"].set(f"{vals[7]} ({'trusted' if vals[8] & 1 else 'guessing'})")
            flight_live = ext[0] > 0 and abs(time.time() - ext[0]) < 1.0
            sv["Flight"].set(("ON" if ext[1] else "ready") if flight_live else "process not running")
            sv["Speed"].set(f"{ext[3]:.1f} u/s" if flight_live else "-")
        except Exception as exc:
            self.status_vars["Game mod"].set(f"error: {exc}")
        self.after(200, self.poll)


if __name__ == "__main__":
    Suit().mainloop()
