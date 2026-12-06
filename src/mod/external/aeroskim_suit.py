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
    ("cruise_speed", "Cruise speed (u/s)", 10, 1500),
    ("boost_speed", "Boost speed (u/s)", 20, 4000),
    ("space_speed", "Full boost speed, hold Shift+E (u/s)", 100, 19900),
    ("space_spool_time", "Seconds to spool up to full boost", 0.5, 20),
    ("accel", "Acceleration", 5, 2000),
    ("brake", "Brake strength", 0.5, 30),
    ("hover_drag", "Hover settle (higher = stops faster)", 0, 10),
    ("climb_speed", "Climb / descend speed (R/F)", 2, 500),
    ("strafe_speed", "Strafe speed (A/D at a hover)", 2, 200),
    ("sonic_threshold", "Sonic boom threshold (u/s)", 5, 3000),
    ("turn_grip", "Turn grip", 0.2, 10),
]
OPTIONS = [
    ("hold_space", "Hold Space while flying (keeps the game in jetpack mode)"),
    ("infinite_fuel", "Infinite jetpack fuel while flying"),
    ("invert_pitch", "Invert pitch (left stick / classic W-S)"),
    ("auto_land", "Land automatically when touching ground"),
    ("show_hud", "Ship HUD while flying (play NMS in Borderless / windowed)"),
    ("write_facing", "Turn the character with the flight (camera follows like a ship)"),
    ("block_pad_actions", "Controller: game ignores the flight buttons while flying"),
]
CONTROLS = {
    "ship": """CONTROLLER (like a ship): double-tap A in the air: fly on/off (hover)
Left stick: steer the nose (pitch / yaw)   Right stick: free look   RT: throttle up (speed holds)
LT: throttle down to a hover, then slow reverse   LB or L3: boost - keep holding to spool to full speed
B: brake   RT + B: drift, let go of B for a sonic boom   Y / X: up / down   R3: sonic boom
KEYBOARD + MOUSE: F8 / double-tap Space: fly on/off   Mouse: aim, the nose follows
W / S: throttle   A / D: yaw (strafe at a hover)   Shift: boost   R / F: up / down
C / Q: brake   W + C: drift into a sonic boom   Caps Lock: sonic boom   Shift+End: quit""",
    "classic": """F8 / double-tap Space in the air: fly on/off
Mouse: steer   E / RT: cruise   Shift / B / LB: boost (keep holding with E to spool to full speed)
W / S: pitch down / up   R / F: up / down   A / D: strafe at a hover
C / Q / LT: brake   Brake + cruise: drift, release for a sonic boom
Caps Lock: manual sonic boom   Shift+End: quit the flight process""",
}
SHIP_SLIDERS = [
    ("ship_turn_rate", "Ship turn rate (deg/s)", 20, 360),
    ("ship_yaw_rate", "A/D yaw rate (deg/s)", 10, 180),
    ("throttle_up_time", "Seconds to full throttle", 0.3, 6),
]


def _read(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def load():
    data, defaults = _read(SETTINGS), _read(DEFAULTS)
    if defaults and (data is None or data.get("version", 1) < defaults.get("version", 1)):
        if data is not None:
            defaults["options"] = dict(defaults.get("options", {}), **data.get("options", {}))
            if data.get("active_preset") in defaults.get("presets", {}):
                defaults["active_preset"] = data["active_preset"]
        data = defaults
    return data or {"active_preset": "custom", "presets": {"custom": {"name": "Custom"}}, "options": {}}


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

        o = self.cfg.setdefault("options", {})
        ctl = ttk.LabelFrame(self, text="Controls")
        ctl.grid(row=3, column=0, columnspan=2, sticky="ew", padx=8, pady=6)
        self.scheme_var = tk.StringVar(value=o.get("control_scheme", "ship"))
        ttk.Radiobutton(ctl, text="Ship controls", value="ship", variable=self.scheme_var,
                        command=self.on_scheme).grid(row=0, column=0, sticky="w", padx=6)
        ttk.Radiobutton(ctl, text="Classic AeroSkim", value="classic", variable=self.scheme_var,
                        command=self.on_scheme).grid(row=0, column=1, sticky="w", padx=6)
        self.ship_vars = {}
        defaults = {"ship_turn_rate": 110, "ship_yaw_rate": 70, "throttle_up_time": 2.0}
        for i, (k, label, lo, hi) in enumerate(SHIP_SLIDERS):
            ttk.Label(ctl, text=label).grid(row=i + 1, column=0, sticky="w", padx=6)
            var = tk.DoubleVar(value=float(o.get(k, defaults[k])))
            lbl = ttk.Label(ctl, width=7, text=f"{var.get():.1f}")
            ttk.Scale(ctl, from_=lo, to=hi, variable=var, length=220,
                      command=lambda _v, k=k, var=var, lbl=lbl: self.on_ship_slider(k, var, lbl)).grid(
                row=i + 1, column=1, padx=6)
            lbl.grid(row=i + 1, column=2)
            self.ship_vars[k] = var
        self.controls_var = tk.StringVar(value=CONTROLS.get(self.scheme_var.get(), CONTROLS["ship"]))
        ttk.Label(ctl, textvariable=self.controls_var, justify="left").grid(
            row=len(SHIP_SLIDERS) + 1, column=0, columnspan=3, sticky="w", padx=6, pady=6)
        self.saved_var = tk.StringVar(value="")
        ttk.Label(self, textvariable=self.saved_var, foreground="gray").grid(row=4, column=0, columnspan=2, sticky="e", padx=10)
        self.show_preset()
        self.after(200, self.poll)

    def on_scheme(self):
        self.cfg.setdefault("options", {})["control_scheme"] = self.scheme_var.get()
        self.controls_var.set(CONTROLS.get(self.scheme_var.get(), CONTROLS["ship"]))
        self.schedule_save()

    def on_ship_slider(self, k, var, lbl):
        v = round(float(var.get()), 1)
        lbl.configure(text=f"{v:.1f}")
        self.cfg.setdefault("options", {})[k] = v
        self.schedule_save()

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
