#!/usr/bin/env python3
"""AeroSkim Suit - external flight process.

Runs next to No Man's Sky (like Fly Like Iron Man's flight script). The in-game AeroSkimFlight.py
mod finds the player, velocity, state and camera and publishes them in shared memory; this
process reads that, handles the controls and writes the player's velocity many times a frame.

Settings live in aeroskim_suit.json next to this file (edited by aeroskim_suit.py) and are
reloaded automatically when the file changes.
"""
import ctypes
import json
import math
import mmap
import os
import struct
import sys
import time
from ctypes import wintypes

HERE = os.path.dirname(os.path.abspath(__file__))
SETTINGS = os.path.join(HERE, "aeroskim_suit.json")
DEFAULTS = os.path.join(HERE, "aeroskim_suit.default.json")
LOG = os.path.join(HERE, "aeroskim_flight_log.txt")

BRIDGE_TAG, BRIDGE_SIZE = "AeroSkimBridge_v1", 256
HEAD = struct.Struct("<4sIQdQQQii3f3f3f3f3f")
EXT = struct.Struct("<diiff")
EXT_OFF = 192
# Flight -> game mod + HUD: pad buttons the game must ignore while flying, and HUD readouts.
HUDB = struct.Struct("<Iiffff")  # pad_mask, mode, throttle, target_speed, spool, pitch_deg
HUDB_OFF = 216
MODES = ("HOVER", "CRUISE", "BOOST", "FULL BOOST", "DRIFT", "BRAKE", "REVERSE")
FACING_OFF = 0x3480  # NMS.py cGcPlayer.mFacingDir

GROUND_STATES = {0, 2, 7}
SPACE_STATE = 16
PHYS_LIMIT = 19968.0
TANK_OFF = 0x3524
TICK = 0.004

FALLBACK_SETTINGS = {
    "active_preset": "cruiser",
    "presets": {
        "cruiser": {"name": "Cruiser", "cruise_speed": 180, "boost_speed": 500, "space_speed": 6000,
                    "space_spool_time": 4, "accel": 162, "brake": 8.5, "hover_drag": 2.5, "climb_speed": 63,
                    "strafe_speed": 20, "sonic_threshold": 144, "turn_grip": 3.0},
    },
    "options": {"hold_space": True, "infinite_fuel": True, "invert_pitch": False, "double_tap_window": 0.35,
                "pitch_angle_deg": 30, "sonic_kick": 40, "auto_land": True, "control_scheme": "ship",
                "ship_turn_rate": 110, "ship_yaw_rate": 70, "throttle_up_time": 2.0, "throttle_down_time": 1.2,
                "write_facing": True, "show_hud": True, "block_pad_actions": True},
}

_log_f = None


def log(msg):
    global _log_f
    line = time.strftime("%H:%M:%S ") + msg
    print(line, flush=True)
    try:
        if _log_f is None:
            _log_f = open(LOG, "a", encoding="utf-8")
        _log_f.write(line + "\n")
        _log_f.flush()
    except OSError:
        pass


# ----------------------------------------------------------------------------- vectors
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def mul(a, k): return (a[0] * k, a[1] * k, a[2] * k)
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def length(a): return math.sqrt(dot(a, a))
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def unit(a, fallback=(0.0, 0.0, 0.0)):
    n = length(a)
    return mul(a, 1.0 / n) if n > 1e-6 else fallback


def rotate(v, axis, ang):
    """Rodrigues rotation of v about unit axis."""
    c, s = math.cos(ang), math.sin(ang)
    return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1.0 - c)))


def slerp_dir(a, b, max_ang, fallback_axis=(0.0, 1.0, 0.0)):
    ang = math.acos(max(-1.0, min(1.0, dot(a, b))))
    if ang < 1e-5:
        return b
    t = min(1.0, max_ang / ang)
    axis = unit(cross(a, b))
    if axis == (0.0, 0.0, 0.0):
        # Exactly opposite: turn around gradually about a perpendicular axis instead of snapping.
        axis = unit(cross(a, fallback_axis), unit(cross(a, (1.0, 0.0, 0.0)), (0.0, 0.0, 1.0)))
    return unit(rotate(a, axis, ang * t), b)


# ----------------------------------------------------------------------------- Windows input
user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32
try:
    ctypes.windll.winmm.timeBeginPeriod(1)
except Exception:
    pass

VK = {"SPACE": 0x20, "SHIFT": 0x10, "E": 0x45, "C": 0x43, "Q": 0x51, "W": 0x57, "S": 0x53, "A": 0x41,
      "D": 0x44, "B": 0x42, "R": 0x52, "F": 0x46, "F8": 0x77, "CAPS": 0x14, "END": 0x23}


def key(name):
    return bool(user32.GetAsyncKeyState(VK[name]) & 0x8000)


class _XState(ctypes.Structure):
    _fields_ = [("dwPacketNumber", wintypes.DWORD), ("wButtons", wintypes.WORD), ("bLeftTrigger", ctypes.c_ubyte),
                ("bRightTrigger", ctypes.c_ubyte), ("sThumbLX", ctypes.c_short), ("sThumbLY", ctypes.c_short),
                ("sThumbRX", ctypes.c_short), ("sThumbRY", ctypes.c_short)]


_xinput = None
for _dll in ("xinput1_4", "xinput1_3", "xinput9_1_0"):
    try:
        _xinput = getattr(ctypes.windll, _dll)
        break
    except OSError:
        continue


BTN = dict(UP=0x0001, DOWN=0x0002, LEFT=0x0004, RIGHT=0x0008, START=0x0010, BACK=0x0020, LS=0x0040, RS=0x0080,
           LB=0x0100, RB=0x0200, A=0x1000, B=0x2000, X=0x4000, Y=0x8000)
TRIGGER_BITS = dict(LT=0x10000, RT=0x20000)
DEAD_L, DEAD_R, DEAD_T = 0.24, 0.27, 0.12


def _stick(x, y, dead):
    x, y = x / 32767.0, y / 32767.0
    m = math.hypot(x, y)
    if m <= dead:
        return 0.0, 0.0
    k = min(1.0, (m - dead) / (1.0 - dead)) / m
    return max(-1.0, min(1.0, x * k)), max(-1.0, min(1.0, y * k))


def _trig(v):
    v = v / 255.0
    return 0.0 if v <= DEAD_T else min(1.0, (v - DEAD_T) / (1.0 - DEAD_T))


class Pad:
    """Any XInput pad in any of the 4 slots (Fly Like Iron Man's xpad approach), with dead zones."""

    def __init__(self):
        self.connected = set()
        self.next_scan = 0.0
        self.buttons = 0
        self.lx = self.ly = self.rx = self.ry = self.lt = self.rt = 0.0

    def poll(self, now):
        buttons, l, r, lt, rt = 0, (0.0, 0.0), (0.0, 0.0), 0.0, 0.0
        scan = now >= self.next_scan
        if scan:
            self.next_scan = now + 1.0
        for i in range(4):
            if _xinput is None or (not scan and i not in self.connected):
                continue
            st = _XState()
            try:
                ok = _xinput.XInputGetState(i, ctypes.byref(st)) == 0
            except Exception:
                ok = False
            if not ok:
                if i in self.connected:
                    self.connected.discard(i)
                    log(f"controller {i + 1} disconnected")
                continue
            if i not in self.connected:
                self.connected.add(i)
                log(f"controller {i + 1} connected")
            buttons |= st.wButtons
            sl, sr = _stick(st.sThumbLX, st.sThumbLY, DEAD_L), _stick(st.sThumbRX, st.sThumbRY, DEAD_R)
            if math.hypot(*sl) > math.hypot(*l):
                l = sl
            if math.hypot(*sr) > math.hypot(*r):
                r = sr
            lt, rt = max(lt, _trig(st.bLeftTrigger)), max(rt, _trig(st.bRightTrigger))
        self.buttons = buttons
        (self.lx, self.ly), (self.rx, self.ry), self.lt, self.rt = l, r, lt, rt
        return self

    def down(self, name):
        return bool(self.buttons & BTN[name])


PAD = Pad()
# Pad buttons the flight uses; the in-game mod hides these game actions (Steam Input) while flying.
PAD_FLIGHT_MASK = (BTN["A"] | BTN["B"] | BTN["X"] | BTN["Y"] | BTN["LB"] | BTN["LS"] | BTN["RS"]
                   | TRIGGER_BITS["LT"] | TRIGGER_BITS["RT"])


class _KI(ctypes.Structure):
    _fields_ = [("wVk", ctypes.c_ushort), ("wScan", ctypes.c_ushort), ("dwFlags", ctypes.c_ulong),
                ("time", ctypes.c_ulong), ("dwExtraInfo", ctypes.c_size_t)]


class _U(ctypes.Union):
    _fields_ = [("ki", _KI), ("pad", ctypes.c_byte * 32)]


class _IN(ctypes.Structure):
    _fields_ = [("type", ctypes.c_ulong), ("u", _U)]


def send_space(up):
    inp = _IN(type=1)
    inp.u.ki = _KI(0, 0x39, 0x0008 | (0x0002 if up else 0), 0, 0)
    user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(_IN))


def foreground_pid():
    hwnd = user32.GetForegroundWindow()
    pid = wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    return pid.value


# ----------------------------------------------------------------------------- settings
def _read_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def load_settings():
    """aeroskim_suit.json, created from (and upgraded to) the shipped defaults' version."""
    defaults = _read_json(DEFAULTS)
    data = _read_json(SETTINGS)
    if defaults and (data is None or data.get("version", 1) < defaults.get("version", 1)):
        if data is not None:
            # New preset scale shipped: take the new presets, keep the player's options.
            defaults["options"] = dict(defaults.get("options", {}), **data.get("options", {}))
            if data.get("active_preset") in defaults.get("presets", {}):
                defaults["active_preset"] = data["active_preset"]
            log("settings upgraded to the new preset speeds")
        data = defaults
        try:
            with open(SETTINGS, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except OSError:
            pass
    return data or json.loads(json.dumps(FALLBACK_SETTINGS))


def settings_mtime():
    try:
        return os.path.getmtime(SETTINGS)
    except OSError:
        return 0.0


# ----------------------------------------------------------------------------- game link
class Game:
    def __init__(self):
        self.pm = None
        self.mm = mmap.mmap(-1, BRIDGE_SIZE, tagname=BRIDGE_TAG)

    def attach(self):
        if self.pm is not None:
            return True
        try:
            import pymem
            self.pm = pymem.Pymem("NMS.exe")
            log(f"attached to NMS.exe (pid {self.pm.process_id})")
            return True
        except Exception:
            self.pm = None
            return False

    def head(self):
        vals = HEAD.unpack_from(self.mm, 0)
        if vals[0] != b"AERO":
            return None
        d = {"seq": vals[2], "t": vals[3], "player": vals[4], "vel": vals[5], "comp": vals[6],
             "state": vals[7], "flags": vals[8]}
        f = vals[9:]
        d["up"], d["fwd"], d["right"], d["cam_up"], d["pos"] = f[0:3], f[3:6], f[6:9], f[9:12], f[12:15]
        return d

    def beat(self, flying, preset_idx, speed, hud=(0, 0, 0.0, 0.0, 0.0, 0.0)):
        EXT.pack_into(self.mm, EXT_OFF, time.time(), 1 if flying else 0, preset_idx, float(speed), 0.0)
        HUDB.pack_into(self.mm, HUDB_OFF, *hud)

    def read_vec(self, addr):
        return struct.unpack("<3f", self.pm.read_bytes(addr, 12))

    def write_vec(self, addr, v):
        self.pm.write_bytes(addr, struct.pack("<3f", *v), 12)

    def read_f32(self, addr):
        return struct.unpack("<f", self.pm.read_bytes(addr, 4))[0]

    def write_f32(self, addr, val):
        self.pm.write_bytes(addr, struct.pack("<f", val), 4)


# ----------------------------------------------------------------------------- flight
class Flight:
    def __init__(self, game):
        self.g = game
        self.cfg = load_settings()
        self.cfg_t = settings_mtime()
        self.flying = False
        self.on_since = 0.0
        self.v = (0.0, 0.0, 0.0)
        self.fwd = (0.0, 0.0, 1.0)
        self.holding = False
        self.hold_t = 0.0
        self.tap_t = 0.0
        self.prev_space = False
        self.last_space_down = 0.0
        self.prev_f8 = False
        self.prev_caps = False
        self.vert_t = 0.0
        self.grounded_since = 0.0
        self.drifting = False
        self.drift_speed = 0.0
        self.sonic_armed = True
        self.tank_full = 0.0
        self.warned_cam = False
        self.boost_since = 0.0
        self.throttle = 0.0
        self.hdg = (0.0, 0.0, 1.0)
        self.yaw_off = 0.0
        self.cam_prev = None
        self.aim = None
        self.aim_jump_t = 0.0
        self.pad_mode = False
        self.r_ax = (1.0, 0.0, 0.0)
        self.facing_ok = None
        self.mode = 0
        self.target = 0.0
        self.spool = 0.0
        self.pitch_deg = 0.0

    def hud(self):
        mask = PAD_FLIGHT_MASK if (self.flying and self.opt("block_pad_actions")) else 0
        return (mask, self.mode if self.flying else 0, self.throttle, self.target, self.spool, self.pitch_deg)

    # -- settings
    def preset(self):
        presets = self.cfg.get("presets") or FALLBACK_SETTINGS["presets"]
        p = presets.get(self.cfg.get("active_preset")) or next(iter(presets.values()))
        merged = dict(FALLBACK_SETTINGS["presets"]["cruiser"])
        merged.update(p)
        return merged

    def opt(self, name):
        o = self.cfg.get("options") or {}
        return o.get(name, FALLBACK_SETTINGS["options"][name])

    def preset_idx(self):
        keys = list((self.cfg.get("presets") or {}).keys())
        a = self.cfg.get("active_preset")
        return keys.index(a) if a in keys else 0

    def maybe_reload(self):
        t = settings_mtime()
        if t and t != self.cfg_t:
            self.cfg_t = t
            self.cfg = load_settings()
            log(f"settings reloaded (preset: {self.preset().get('name')})")

    # -- space hold
    def hold(self, now):
        send_space(False)
        self.holding, self.hold_t = True, now

    def release(self):
        if self.holding:
            send_space(True)
        self.holding = False

    # -- engage / disengage
    def engage(self, h, now, airborne):
        self.flying, self.on_since = True, now
        self.grounded_since = 0.0
        self.drifting = False
        self.tap_t = 0.0
        try:
            self.v = self.g.read_vec(h["vel"])
        except Exception:
            self.v = (0.0, 0.0, 0.0)
        up = unit(h["up"], (0.0, 1.0, 0.0))
        if not airborne or length(self.v) < 1.0:
            self.v = add(self.v, mul(up, 6.0))
        self.throttle, self.yaw_off, self.boost_since = 0.0, 0.0, 0.0
        self.aim, self.aim_jump_t = None, 0.0
        self.mode, self.target, self.spool = 0, 0.0, 0.0
        cam = unit(h["fwd"]) if h["flags"] & 16 else ()
        self.hdg = cam if cam else (unit(self.v) if length(self.v) > 1.0 else self.fwd)
        if self.opt("hold_space"):
            self.hold(now)
        log(f"flight ON ({self.opt('control_scheme')} controls)")
        if not cam:
            log("WARNING: no camera from the game mod - steering will not follow the mouse")

    def disengage(self, why=""):
        if self.flying:
            log(f"flight OFF {why}".rstrip())
        self.flying = False
        self.release()

    # -- per tick
    def airborne(self, h, now, vel_now):
        if h["flags"] & 1 and h["state"] >= 0:
            return h["state"] not in GROUND_STATES
        up = unit(h["up"], (0.0, 1.0, 0.0))
        if abs(dot(vel_now, up)) > 0.35:
            self.vert_t = now
        return now - self.vert_t < 0.3

    def step(self, h, now, dt, focused):
        try:
            vel_now = self.g.read_vec(h["vel"])
        except Exception:
            return
        p = PAD.poll(now)
        if not focused or not PAD.connected:
            p = None
        lt = (p.lt if p else 0.0) > 0.5
        rt = (p.rt if p else 0.0) > 0.5
        btn = p.buttons if p else 0
        space = focused and (key("SPACE") or bool(btn & 0x1000))
        f8 = focused and key("F8")
        air = self.airborne(h, now, vel_now)

        # toggles
        if f8 and not self.prev_f8:
            log("F8 pressed")
            if self.flying:
                self.disengage("(F8)")
            else:
                self.engage(h, now, air)
        self.prev_f8 = f8

        if self.flying and self.holding:
            # We hold Space ourselves, so a player tap shows up as the key going UP.
            if focused and not key("SPACE") and now - self.hold_t > 0.12:
                if self.tap_t and now - self.tap_t <= self.opt("double_tap_window"):
                    self.disengage("(double-tap)")
                else:
                    self.tap_t = now
                    self.hold(now)
            self.prev_space = True
        else:
            if space and not self.prev_space:
                log(f"jump press ({'key' if key('SPACE') else 'pad'}) airborne={air} "
                    f"gap={now - self.last_space_down:.2f}s")
                if air and now - self.last_space_down <= self.opt("double_tap_window"):
                    self.last_space_down = 0.0
                    if self.flying:
                        self.disengage("(double-tap)")
                    else:
                        self.engage(h, now, air)
                else:
                    self.last_space_down = now
            self.prev_space = space

        if not self.flying:
            return
        if not focused:
            # Keep the flight state, let go of Space and stop writing until the game is back.
            self.release()
            return
        if not self.holding and self.opt("hold_space"):
            self.hold(now)

        pr = self.preset()
        up = unit(h["up"], (0.0, 1.0, 0.0))
        cam_ok = bool(h["flags"] & 16)
        if cam_ok:
            self.fwd = unit(h["fwd"], self.fwd)
            right = unit(h["right"], unit(cross(self.fwd, up), (1.0, 0.0, 0.0)))
            cam_up = unit(h["cam_up"], up)
        else:
            if not self.warned_cam:
                self.warned_cam = True
                log("camera not found yet: flying along your current direction")
            if length(vel_now) > 2.0:
                self.fwd = unit(vel_now)
            right = unit(cross(self.fwd, up), (1.0, 0.0, 0.0))
            cam_up = up
        in_space = bool(h["flags"] & 1) and h["state"] == SPACE_STATE

        climb = (1.0 if key("R") else 0.0) - (1.0 if key("F") else 0.0)
        if btn & BTN["X"]:
            climb = -1.0
        if btn & BTN["Y"]:
            climb = 1.0
        if self.opt("control_scheme") == "ship":
            v, direction, cruise = self.ship_step(h, now, dt, p, btn, up, right, in_space, pr, climb)
        else:
            v, direction, cruise = self.classic_step(now, dt, p, btn, lt, rt, up, right, cam_up, in_space, pr, climb)

        caps = key("CAPS") or bool(btn & BTN["RS"])
        if caps and not self.prev_caps:
            v = add(v, mul(direction, max(self.opt("sonic_kick"), 0.5 * pr["cruise_speed"])))
            log("SONIC BOOM (manual)")
        self.prev_caps = caps

        spd = length(v)
        if spd >= pr["sonic_threshold"] and self.sonic_armed:
            self.sonic_armed = False
            log(f"sonic threshold crossed ({spd:.0f} u/s)")
        elif spd < pr["sonic_threshold"] * 0.8:
            self.sonic_armed = True
        if spd > PHYS_LIMIT:
            v = mul(v, PHYS_LIMIT / spd)
        if not all(math.isfinite(c) for c in v):
            v = (0.0, 0.0, 0.0)
        self.v = v
        try:
            self.g.write_vec(h["vel"], v)
        except Exception:
            pass
        self.write_facing(h, direction)

        if self.opt("infinite_fuel") and h["player"]:
            try:
                tank = self.g.read_f32(h["player"] + TANK_OFF)
                if math.isfinite(tank) and 0.0 <= tank <= 10000.0:
                    self.tank_full = max(self.tank_full, tank)
                    if self.tank_full > 0.0 and tank < self.tank_full:
                        self.g.write_f32(h["player"] + TANK_OFF, self.tank_full)
            except Exception:
                pass

        # Auto-land only when the game's character state is trusted.
        if (self.opt("auto_land") and h["flags"] & 1 and h["state"] in GROUND_STATES
                and now - self.on_since > 1.8 and dot(v, up) <= 1.2 and climb <= 0):
            if not self.grounded_since:
                self.grounded_since = now
            elif now - self.grounded_since > 0.25:
                self.disengage("(landed)")
        else:
            self.grounded_since = 0.0

    def classic_step(self, now, dt, p, btn, lt, rt, up, right, cam_up, in_space, pr, climb):
        """Original AeroSkim scheme: E cruise, W/S pitch, C brake, flies where the camera looks."""
        cruise = key("E") or rt
        boost = key("SHIFT") or key("B") or bool(btn & 0x0100)
        brake = key("C") or key("Q") or lt
        pitch = (1.0 if key("S") else 0.0) - (1.0 if key("W") else 0.0)
        if self.opt("invert_pitch"):
            pitch = -pitch
        strafe = (1.0 if key("D") else 0.0) - (1.0 if key("A") else 0.0)
        if p:
            if p.lx:
                strafe = p.lx
            if p.ly:
                pitch = p.ly

        # S = nose up, W = nose down; tilt toward camera up so it doesn't depend on axis handedness.
        a = math.radians(self.opt("pitch_angle_deg")) * pitch
        direction = unit(add(mul(self.fwd, math.cos(a)), mul(cam_up, math.sin(a))), self.fwd)
        # Boost: boost_speed at once; keep holding it (with cruise) and it spools up to space_speed
        # over space_spool_time seconds - ship-style, on a planet or in space.
        target = pr["cruise_speed"]
        if boost and cruise:
            if not self.boost_since:
                self.boost_since = now
            spool = 1.0 if in_space else max(0.0, (now - self.boost_since - 1.5) / max(0.5, pr["space_spool_time"]))
            spool = min(1.0, spool)
            target = pr["boost_speed"] + (pr["space_speed"] - pr["boost_speed"]) * spool * spool
        elif boost:
            target = pr["boost_speed"]
        if not (boost and cruise):
            self.boost_since = 0.0
        v = self.v
        spd = length(v)

        if cruise and brake:
            # Drift: keep momentum and heading, slide while the camera turns.
            if not self.drifting:
                self.drifting, self.drift_speed = True, spd
            v = mul(v, math.exp(-0.15 * dt))
        else:
            if self.drifting and cruise and self.drift_speed >= pr["sonic_threshold"]:
                v = mul(direction, max(spd, self.drift_speed) * 1.25)
                spd = length(v)
                log("SONIC BOOM (drift release)")
            self.drifting = False
            if cruise:
                # Speed above target (boost released, sonic boom) bleeds off gently.
                # Accelerate harder the further below target (ship-like); bleed extra speed gently.
                rate = max(pr["accel"], (target - spd) * 0.8) if spd < target else pr["accel"] * 0.35
                new_spd = spd + max(-rate * dt, min(rate * dt, target - spd))
                vdir = unit(v, direction) if spd > 1.0 else direction
                vdir = slerp_dir(vdir, direction, pr["turn_grip"] * dt * math.pi)
                v = mul(vdir, new_spd)
            elif brake:
                v = mul(v, math.exp(-pr["brake"] * dt))
            else:
                v = mul(v, math.exp(-pr["hover_drag"] * dt))

        if climb:
            vz = dot(v, up)
            v = add(v, mul(up, (climb * pr["climb_speed"] - vz) * min(1.0, 6.0 * dt)))
        if strafe and not cruise:
            vs = dot(v, right)
            v = add(v, mul(right, (strafe * pr["strafe_speed"] - vs) * min(1.0, 6.0 * dt)))

        return v, direction, cruise

    def write_facing(self, h, direction):
        """Turn the character with the flight direction (as the in-game mod's facing write did) so
        the game's own camera swings in behind you like a ship's chase camera."""
        if not self.opt("write_facing") or not h["player"] or length(direction) < 0.5:
            return
        addr = h["player"] + FACING_OFF
        try:
            if self.facing_ok is None:
                cur = self.g.read_vec(addr)
                self.facing_ok = all(math.isfinite(c) for c in cur) and 0.95 <= length(cur) <= 1.05
                log(f"facing write {'ON' if self.facing_ok else 'OFF (unexpected value there)'}")
            if self.facing_ok:
                up = unit(h["up"], (0.0, 1.0, 0.0))
                flat = sub(direction, mul(up, dot(direction, up)))
                if length(flat) > 0.15:  # near straight up/down: keep the last facing
                    self.g.write_vec(addr, unit(flat))
        except Exception:
            self.facing_ok = False

    def ship_step(self, h, now, dt, p, btn, up, right, in_space, pr, climb):
        """NMS ship-style flight.
        Controller (like a ship): left stick steers the nose (pitch / yaw), RT throttle up, LT throttle
        down to a hover then slow reverse (speed holds when you let go), LB or L3 boost (keep holding
        to spool up to full speed), B brake, RT + B drift into a sonic boom, Y / X up / down, R3 boom.
        Keyboard + mouse: the nose turns toward where you aim the camera; W/S throttle, A/D yaw."""
        rt_v = p.rt if p else 0.0
        lt_v = p.lt if p else 0.0
        kb = key("W") or key("S") or key("A") or key("D")
        if kb:
            self.pad_mode = False
        elif p and (p.lx or p.ly or rt_v or lt_v):
            if not self.pad_mode:
                log("controller steering (left stick flies the nose)")
            self.pad_mode = True
        up_in = 1.0 if key("W") else rt_v
        down_in = 1.0 if key("S") else lt_v
        hard_brake = key("C") or key("Q") or bool(btn & BTN["B"])
        boost = key("SHIFT") or bool(btn & (BTN["LB"] | BTN["LS"]))
        yaw_in = (1.0 if key("D") else 0.0) - (1.0 if key("A") else 0.0)
        drifting = hard_brake and up_in > 0.0

        self.throttle += (up_in / max(0.2, self.opt("throttle_up_time"))
                          - down_in / max(0.2, self.opt("throttle_down_time"))) * dt
        if hard_brake and not drifting:
            self.throttle *= math.exp(-6.0 * dt)
        self.throttle = max(-0.2, min(1.0, self.throttle))
        cruise = self.throttle > 0.05 or boost

        spd = length(self.v)
        rate = math.radians(self.opt("ship_turn_rate")) * max(0.35, 1.0 - spd / max(1.0, pr["space_speed"] * 1.2))
        if self.pad_mode:
            # Stick flies the nose directly; the camera (right stick) is free look and follows behind.
            pitch_in = -p.ly if p else 0.0
            if self.opt("invert_pitch"):
                pitch_in = -pitch_in
            yaw_pad = p.lx if p else 0.0
            self.r_ax = unit(cross(self.hdg, up), self.r_ax)
            if yaw_pad:
                # rotate(v, up, +a) swings v toward cross(up, v); pick the sign that turns toward
                # the camera's right so it holds in either axis handedness.
                side = 1.0 if dot(cross(up, self.hdg), right) >= 0.0 else -1.0
                self.hdg = unit(rotate(self.hdg, up, yaw_pad * side * rate * dt), self.hdg)
            if pitch_in:
                # About cross(hdg, up) a positive angle lifts the nose toward up.
                nh = unit(rotate(self.hdg, self.r_ax, pitch_in * rate * dt), self.hdg)
                if abs(dot(nh, up)) < 0.985:  # stop just short of straight up/down so yaw stays defined
                    self.hdg = nh
            self.aim, self.cam_prev, self.yaw_off = None, None, 0.0
        else:
            # Steering: the nose chases where you aim (the camera) at a limited, speed-dependent rate.
            cam = unit(h["fwd"]) if h["flags"] & 16 else ()
            if cam:
                # At extreme speed the chase camera can fall behind and end up facing back at you; a
                # >60 degree aim jump inside one tick isn't a mouse move, so hold the old aim through it.
                if self.aim is not None and dot(cam, self.aim) < 0.5:
                    if not self.aim_jump_t:
                        self.aim_jump_t = now
                        log("camera flipped: holding heading")
                    if now - self.aim_jump_t < 1.0:
                        cam = self.aim
                    else:
                        self.aim_jump_t = 0.0
                else:
                    self.aim_jump_t = 0.0
                self.aim = cam
                if self.cam_prev is not None and dot(cam, self.cam_prev) < math.cos(math.radians(0.3)):
                    self.yaw_off *= math.exp(-4.0 * dt)  # aiming with the mouse takes over from A/D yaw
                self.cam_prev = cam
            if yaw_in and self.throttle > 0.05:
                side = 1.0 if dot(cross(up, self.hdg), right) >= 0.0 else -1.0
                self.yaw_off += yaw_in * side * math.radians(self.opt("ship_yaw_rate")) * dt
            aim = rotate(cam, up, self.yaw_off) if cam else self.hdg
            self.hdg = slerp_dir(self.hdg, unit(aim, self.hdg), rate * dt, up)
        self.pitch_deg = math.degrees(math.asin(max(-1.0, min(1.0, dot(self.hdg, up)))))

        # Target speed from the throttle; boost overrides it and spools toward full speed.
        if boost and self.throttle >= 0.0:
            if not self.boost_since:
                self.boost_since = now
            spool = 1.0 if in_space else max(0.0, (now - self.boost_since - 1.5) / max(0.5, pr["space_spool_time"]))
            spool = min(1.0, spool)
            target = pr["boost_speed"] + (pr["space_speed"] - pr["boost_speed"]) * spool * spool
            self.spool, self.mode = spool, (3 if spool >= 0.999 else 2)
        else:
            self.boost_since = 0.0
            target = self.throttle * pr["cruise_speed"]
            self.spool = 0.0
            self.mode = 6 if self.throttle < -0.02 else (1 if self.throttle > 0.05 else 0)
        if drifting:
            self.mode = 4
        elif hard_brake:
            self.mode = 5
        self.target = target

        v = self.v
        along = dot(v, self.hdg)
        lateral = sub(v, mul(self.hdg, along))
        if drifting:
            if not self.drifting:
                self.drifting, self.drift_speed = True, spd
            along *= math.exp(-0.1 * dt)
            lateral = mul(lateral, math.exp(-0.15 * dt))  # slide: momentum keeps its old heading
        else:
            if self.drifting and self.drift_speed >= pr["sonic_threshold"]:
                along = max(along, self.drift_speed) * 1.25
                lateral = (0.0, 0.0, 0.0)
                log("SONIC BOOM (drift release)")
            self.drifting = False
            if hard_brake:
                along *= math.exp(-pr["brake"] * dt)
                lateral = mul(lateral, math.exp(-pr["brake"] * dt))
            else:
                if along < target:
                    rate_a = max(pr["accel"], (target - along) * 0.8)
                else:
                    # Hovering: settle quickly. Coming off boost: coast down gradually like a ship.
                    if target <= 1.0:
                        rate_a = pr["accel"] + pr["hover_drag"] * abs(along) * 0.5
                    else:
                        rate_a = pr["accel"] * 0.35 + 0.15 * abs(along)
                along += max(-rate_a * dt, min(rate_a * dt, target - along))
                lateral = mul(lateral, math.exp(-pr["turn_grip"] * dt))
        v = add(mul(self.hdg, along), lateral)

        if climb:
            vz = dot(v, up)
            v = add(v, mul(up, (climb * pr["climb_speed"] - vz) * min(1.0, 6.0 * dt)))
        if yaw_in and self.throttle <= 0.05:
            vs = dot(v, right)
            v = add(v, mul(right, (yaw_in * pr["strafe_speed"] - vs) * min(1.0, 6.0 * dt)))
        return v, self.hdg, cruise


def main():
    log("AeroSkim Suit flight process starting")
    game = Game()
    flight = Flight(game)
    log(f"preset: {flight.preset().get('name')} | F8 or airborne double-tap Space to fly, End to quit")
    last = time.perf_counter()
    status_t = 0.0
    waiting_logged = None
    while True:
        now = time.perf_counter()
        dt = min(0.05, max(0.0005, now - last))
        last = now
        if key("END") and key("SHIFT"):
            flight.disengage("(Shift+End quit)")
            break
        flight.maybe_reload()
        if not game.attach():
            if waiting_logged != "game":
                waiting_logged = "game"
                log("waiting for No Man's Sky (start it with Start_AeroSkim_Flight.bat)...")
            time.sleep(1.0)
            continue
        try:
            game.pm.read_bytes(game.pm.base_address, 2)
        except Exception:
            log("NMS.exe closed")
            flight.disengage()
            game.pm = None
            continue
        h = game.head()
        live = h is not None and abs(time.time() - h["t"]) < 0.5 and h["vel"] and h["player"]
        game.beat(flight.flying, flight.preset_idx(), length(flight.v), flight.hud())
        if not live:
            if waiting_logged != "mod":
                waiting_logged = "mod"
                log("waiting for the in-game AeroSkim mod to find the player (load your save)...")
            if flight.flying:
                flight.release()
            time.sleep(0.05)
            continue
        if waiting_logged != "live":
            waiting_logged = "live"
            log(f"linked: player {h['player']:#x}, velocity {h['vel']:#x}, camera {'OK' if h['flags'] & 16 else 'not yet'}")
        paused = bool(h["flags"] & 2) or bool(h["flags"] & 8)
        focused = not paused and foreground_pid() == game.pm.process_id
        flight.step(h, now, dt, focused)
        if now - status_t > 5.0:
            status_t = now
            log(f"status flying={flight.flying} speed={length(flight.v):.1f} state={h['state']} "
                f"trusted={bool(h['flags'] & 1)} cam={bool(h['flags'] & 16)} focus={focused}")
        time.sleep(TICK)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception:
        import traceback
        log("CRASH:\n" + traceback.format_exc())
        try:
            send_space(True)
        except Exception:
            pass
        if sys.stdin and sys.stdin.isatty():
            input("Press Enter to close")
