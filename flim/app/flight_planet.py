import ctypes
import json
import math
import os
import sys
import time
from pathlib import Path
import numpy as np
import pymem
import offsets as O
import fastwrite
import keys
import animswap
import arsenal
import lookupcam as lookcam
import speedfx
import audio
import settings as _settings
HERE = Path(__file__).parent
SET = _settings.load()
import control as _control
try:
    VERSION = (HERE / "VERSION.txt").read_text().strip()
except OSError:
    VERSION = "dev"
_SCRIPT_MUTEX = _control.Mutex("Local\\IronManFlightScript")
if _SCRIPT_MUTEX.taken:
    print("the flight script is already running (one at a time): this copy stops", flush=True)
    sys.exit(3)
_OTHERS = _control.other_script_pids()
if _OTHERS:
    print(f"the flight script is already running (process {', '.join(map(str, _OTHERS))}): this copy stops", flush=True)
    sys.exit(3)
class _NullServer:
    def __getattr__(self, name):
        return lambda *a, **k: ([] if name == "poll" else False if name == "panel" else None)
try:
    CTRL = _control.Server(version=VERSION)
except Exception as _e:
    print(f"Suit Control channel unavailable ({_e!r}): flying without it", flush=True)
    CTRL = getattr(_control, "NullServer", _NullServer)()
try:
    sys.stdout = _control.Tee(sys.stdout, CTRL)
except Exception:
    pass
CONFIG, LOG = HERE / "config.json", HERE / "flight_log.csv"
sys.setswitchinterval(0.0005)
cfg = json.loads(CONFIG.read_text()) if CONFIG.exists() else {}
JETPACK_POSE = "--pose" in sys.argv
if JETPACK_POSE:
    sys.argv.remove("--pose")
CLASSIC = "--classic" in sys.argv
if CLASSIC:
    sys.argv.remove("--classic")
THRUST_FWD = 10.0
THRUST_UP = 19.5
DRAG_THRUST = 0.20
DRAG_THRUST_UP = 0.37
DRAG_COAST = 1.00
SPACE_BOOST = 1.0
VEL = int(sys.argv[1] if len(sys.argv) > 1 else cfg.get("vel", "2697E720090"), 16)
CAM = int(sys.argv[2] if len(sys.argv) > 2 else cfg.get("cam", "26D0D200170"), 16)
BODY = int(cfg["body"], 16) if "body" in cfg else None
CAM_SIGN = cfg.get("cam_sign", 1)
SAVED_UP = np.array(cfg["up"]) if "up" in cfg else None
MIN_SPEED, MAX_SPEED, START_SPEED = SET.flight["min_speed"], SET.flight["max_speed"], SET.flight["start_speed"]
SPEED = START_SPEED
if SET.flight["remember_speed"]:
    try:
        SPEED = min(max(float(cfg.get("speed", START_SPEED)), MIN_SPEED), MAX_SPEED)
    except (TypeError, ValueError):
        pass
SPEED = float(sys.argv[3]) if len(sys.argv) > 3 else SPEED
THROTTLE_MODE = True
THROTTLE_UP = 2.5
THROTTLE_DOWN = 1.5
THROTTLE_CURVE = 1.6
THROTTLE_DETENT = 0.5
THROTTLE_REVERSE_SPEED = 20.0
KICK_SPEED = START_SPEED if THROTTLE_MODE else None
HOVER_MOVE_SPEED = 10.0
HOVER_STRAFE_SPEED = 30.0
HOVER_STRAFE_MAX = 25.0
BOOST = 2.0
ACCEL_TIME = 0.45
BRAKE_TIME = 0.30
CAM_SMOOTH = 0.04
CAMERA_PITCH_STEERS = True
ENTRY_BRAKE_TIME = 4.0   # AeroPak: seconds after entering an atmosphere that the entry brake works
ENTRY_MAX_K = 1.5        # it bleeds speed down to this times the planet's top speed
ENTRY_BRAKE_TAU = 0.6
ENTRY_DESCENT = 60.0     # and holds the dive to this many m/s downwards
ENTRY_LEVEL_TAU = 0.35
TURN_GRIP = 9.0       # AeroPak: how quickly your motion follows a turn (was 4: it slid wide)
# AeroPak: ship-style speed. The game's ships (GcSpaceshipGlobals, the Light/fighter class, S-class bonuses,
# then +15%) push hard at a fixed thrust until near top speed and ease into it, and bleed extra speed off
# gently (OverspeedBrake) instead of FLIM's slow exponential creep. m/s^2: (thrust, boost thrust) per place.
SHIP_FEEL = True
SHIP_ACCEL = {"planet": (200.0, 430.0), "space": (300.0, 850.0)}  # m/s^2, measured on the user's ship (no bonus)
# m/s^2: letting go of boost in space, the ship sheds the extra speed fast (measured ~1000 m/s^2), not a glide
SHIP_DROP = {"space": 1100.0}
# AeroPak: seconds the ship's boost takes to build to its top and to fall back after letting go (measured
# 2026-12-07: planet 150 -> 1390 m/s in ~2.8 s, back in ~1.5 s; space 300 -> 3700 in ~4.5 s, back in ~3 s).
# AeroPak's boost covers its own speed range in the same times.
# Tuned by feel for the true speeds below (the measured times were for the HUD's inflated boost range):
# planet 206 -> 388 in ~1.5 s, back in ~1.2 s; space 206 -> 715 in ~2 s, back in ~1.5 s.
SHIP_BOOST_TIME = {"planet": (1.5, 1.2), "space": (2.0, 1.5)}
_SHIP_SHED = [0.0]      # m/s^2 the extra speed sheds at, set when it starts (0 = not shedding)
# AeroPak: the ship's speeds (measured 2026-12-07), m/s: (full thrust, boost top). These replace the
# [planet] / [space] top_speed and boost settings while SHIP_FEEL is on.
# Planet: the fastest ship in the timed atmosphere tests (NMS_Starship_Speed_Tests.xlsx: Sentinel Interceptor
# "Crow", power to Engines, timed over 37,218 u): 206 normal, 388 boost. The HUD is honest at normal thrust but
# inflates atmospheric boost (that ship's HUD reads 1095), and boost upgrades change only the readout.
# Space (not timed yet): the HUD reads space speeds x2 (GcSpaceshipGlobals readout multiplier; see the Honest
# HUD Speed mod), so the Dec 8 readout of 1430 boost is ~715 real. Cruise is held at the planet's 206, since no
# drag in space should not make the ship slower than in atmosphere (the Dec 8 210 cruise / 2 would give 105).
SHIP_SPEEDS = {"planet": (206.0, 388.0), "space": (206.0, 715.0)}
# AeroPak: the pulse drive: the game's MiniWarpSpeed (66 km/s; 69.5 measured with bonuses), held until it
# drops out this far above the planet, then straight down to the exit speed (the ship does it in a frame)
SHIP_PULSE_KMS = 66.0
SHIP_PULSE_DROP = 12000.0
# AeroPak: approaching a planet, pulse speed eases down (speed <= K * height left above the drop-out point)
# so you arrive near the exit speed instead of being cut from 66 km/s to it in one frame. K=1.5: ~3 s ease.
SHIP_PULSE_APPROACH_K = 1.5
SHIP_JERK_TIME = 0.0    # AeroPak: no engine to warm up: the full push from the first frame (the ship eases in ~0.3 s)
_SHIP_PUSH = [0.0]      # the push right now, m/s^2
SHIP_ARRIVE = 0.35      # seconds: the soft arrival at the throttle's speed (no lurch as you reach it)
SHIP_OVERSPEED = 0.9    # 1/s: how fast speed above the throttle's (a boost or boom you let go of) bleeds off
# Heading: the ship's follow is rate-limited and damped, not a snap to the camera. These make the body turn
# after the camera smoothly (the turn rate eases in and out) instead of jerking with every camera twitch.
HEAD_SMOOTH = 0.12
HEAD_RATE_SMOOTH = 0.2      # how fast a turn builds up at a hover
HEAD_RATE_SMOOTH_FAST = 0.65 # recorded: the ship's turn reaches full rate in ~2 s
HEAD_RATE_STOP = 0.4         # recorded: and settles in ~1-2 s
# Turn rate by speed (measured on the user's ship: ~42 deg/s at any speed). AeroPak turns tighter than the
# ship but never whips round at speed: the cap is TURN_LAT_ACC / speed, between these limits.
TURN_RATE_MIN = math.radians(60.0)   # your ship, recorded 2026-12-08: 58-62 deg/s full stick at ~220 m/s
TURN_RATE_MAX = math.radians(90.0)   # slow and hovering (was 200)
TURN_LAT_ACC = 300.0                 # m/s^2
def turn_cap(speed):
    return max(TURN_RATE_MIN, min(TURN_RATE_MAX, TURN_LAT_ACC / max(1.0, float(speed))))
def turn_ease(speed):
    k_ = min(1.0, max(0.0, (float(speed) - 30.0) / 170.0))
    return HEAD_RATE_SMOOTH + (HEAD_RATE_SMOOTH_FAST - HEAD_RATE_SMOOTH) * k_
CUR_ENV = "planet"
LEVEL_DEADZONE = math.radians(12)
LOOK_PITCH_FULL = math.radians(28)
YAW_RATE_MAX = math.radians(90)   # AeroPak 2026-12-08: ship-like (was 200)
STEER_YAW_RATE = math.radians(90)    # AeroPak 2026-12-08: ship-like (was 150)
STEER_PITCH_RATE = math.radians(115)
SHIP_CAM_DELAY = 0.0                  # AeroPak 2026-12-13: let go of the right stick and the camera swings back at once (ship)
SHIP_CAM_FREE_BELOW = 0.0             # m/s: the ship camera never stays where you left it, even at a stop (no camera lock)
PAD_CENTER_DELAY = 1.5                # and how soon the camera swings back behind you after a look around
PITCH_RATE_MAX = math.radians(90)  # AeroPak 2026-12-08: ship-like (was 160)
PITCH_LIMIT = math.radians(85)
STICK_PITCH = True                   # AeroPak 2026-12-08: pad steering: stick up / down tips the nose, like a ship
STEER_PITCH_RATE = math.radians(60)  # its rate at full tilt
CARVE_RATE_MAX = math.radians(240)
HEAD_HOLD = math.sin(math.radians(3))
SNAP_ANGLE = math.radians(60)
SNAP_CONFIRM = 0.05
FLIP_STRAFE = SET.flight["flip_strafe"]
AFTERBURNER = 2.4
DIVE_ENTER = math.radians(-58)
DIVE_EXIT = math.radians(-48)
DIVE_SPEED = 1.15
AB_FUEL_TIME = 10.0
AB_RECHARGE_TIME = 15.0
AB_RECHARGE_DELAY = 1.0
SONIC_KEY = "CAPS"  # AeroPak: now only the pad's warp button's internal name; the keyboard uses Space (held)
PULSE_HOLD = 0.25
SONIC_KICK = 60.0
SONIC_KICK_CURVE = 0.6
SONIC_BOOST = 6.0
SONIC_HOLD = 2.5
SONIC_FADE = 2.5
SONIC_DRAG = 0.4
SONIC_CHARGE_TIME = 1.2
SONIC_SECTIONS = 3
SONIC_BLAST_KICK = (30.0, 50.0, 80.0)
SONIC_BLAST_K = (0.55, 0.8, 1.0)
SONIC_BLAST_SHOCK = (0.85, 1.3, 1.9)
SONIC_BLAST_PUNCH = ((5.0, 0.5, 0.5), (8.0, 0.8, 0.7), (12.0, 1.3, 1.0))
SONIC_BLAST_RUMBLE = ((0.6, 0.4, 0.25), (0.8, 0.6, 0.35), (1.0, 0.9, 0.55))
SONIC_BLAST_SOUNDS = (("sonic_blast_1", "sonic_boom_mid"), ("sonic_blast_2", "sonic_boom"),
                      ("sonic_blast_3", "sonic_boom"))
SONIC_REARM = 0.25
SONIC_REARM_HOOK = 0.04
SONIC_GATE = 0.25
SONIC_REFUSED_SHOW = 0.5
SONIC_REFILL_TIME = 16.0
SONIC_REFILL_DELAY = 0.8
SONIC_RELEASE = 0.05
SONIC_TAP = 1.0 / SONIC_SECTIONS
SONIC_BIG = 0.7
SONIC_MID = 0.3
SONIC_COOLDOWN = SONIC_REFILL_TIME
# AeroPak: the automatic sonic boom ([boom] mode = auto): it fires once as you pass the threshold speed,
# kicks you forward, then holds a thrust boost and its speed effects until you slow below the re-arm speed
SB_AUTO, SB_THRESHOLD, SB_HOLD = True, 110.0, 1.0  # AeroPak: the boom is sound only, no extra speed
SB_REARM = 0.5   # another boom only after slowing to half the threshold speed
SB_END = 0.95    # the held boost and effects end just below the threshold
SB_FX = 0.6
MPS_LEVEL = 10.0 / 18.0 / 0.20
FIRST_Q = 0.25
PILOT_FLAME = 0.2
CRUISE_MAX = 200000.0
CRUISE_START = 2000.0
CRUISE_RAMP = 0.5
CRUISE_ACC = 1600.0
CRUISE_K = 1.0
CRUISE_MIN = 300.0
CRUISE_DOWN = 0.12
CRUISE_AHEAD = 0.05
CRUISE_MARGIN = (0.35, 20000.0)
CRUISE_FAR = (450000.0, 5.5)
CRUISE_FLOOR = 1500.0
CRUISE_TURN = 0.35
CRUISE_OUT = 1.0
CRUISE_OUT_SPEED = 600.0  # MiniWarpExitSpeed (the 950 "measured" was likely the HUD, which reads space x2)
CRUISE_OUT_ATMO = 0.3
CRUISE_COOLDOWN = 2.0  # MiniWarpCooldownTime
CRUISE_FILL = 3.0
CRUISE_SEG_FILL = (2.5, 2.0, 2.0)
IP_CHARGE_TIME = 1.1  # MiniWarpChargeTime
IP_HUM_VOLUME = 0.55
IP_HUM_FADE_IN, IP_HUM_FADE_OUT = 2.5, 1.5
IP_CHARGE_CUT = 0.25
IP_CAPS_GRACE = 0.2
IP_AUDIO_LATENCY = 0.04
IP_BOOM_SHOCK = (1.0, 1.7, 2.6)
IP_BOOM_PUNCH = ((15.0, 1.75, 1.2), (10.0, 1.1, 0.9), (16.0, 1.8, 1.3))  # AeroPak: pulse launch: +15 deg, 1.75 m back
IP_BOOM_RUMBLE = ((0.6, 0.4, 0.35), (0.85, 0.7, 0.5), (1.0, 1.0, 0.8))
IP_BOOM_SOUNDS = ((), ("ip_boom2", "sonic_boom"), ("ip_boom3", "sonic_boom"))
IP_HUM_PITCH = (1.0, 1.5, 2.52)
IP_HUM_LOUD_K = 0.3
IP_GROWL = False
IP_GROWL_VOLUME = 0.5
IP_GROWL_FADE_IN, IP_GROWL_FADE_OUT, IP_HUM_HANDOFF = 1.0, 1.2, 1.0
IP_HUM_DUCK = (0.4, 0.0, 0.5, 1.5)
CRUISE_DRAIN = 2.0
CRUISE_LOW = 1000.0
# AeroPak: warp speed eases in and out in log-speed space (a critically damped spring), so it starts gently,
# swells, and settles at the pulse drive's top speed instead of doubling every third of a second
WARP_W_UP = 6.0     # 1/s: after the charge, pulse speed swells in over ~0.8 s (was 12: a ~0.4 s jump)
WARP_W_DOWN = 4.0   # 1/s: slowing for a planet or a lower cap
WARP_W_EXIT = 15.0  # 1/s: the ship drops out of pulse in one frame (~0.3 s here, was ~1.3 s)
CRUISE_TIERS = ((1000.0, 200000.0),)  # AeroPak: one warp stage (was three: 6, 50, 200 km/s), separate from boost
CRUISE_DETENT = 0.4
DOCK_ON = False
DOCK_MOUTH = (300.0, 1100.0)
DOCK_RADIUS = 200.0
DOCK_IN_SPEED = 3.0
DOCK_TIMEOUT = 60.0
PULL_ON = True
PULL_MOUTH = (320.0, 1300.0)
PULL_RADIUS = 250.0
PULL_IN_SPEED = 3.0
PULL_MAX = 220.0
PULL_ACC = 140.0
PULL_CENTER = 2.0
PULL_CENTER_MAX = 60.0
PULL_WARP = 320.0
PULL_INSIDE = (0.0, -880.0, 1598.0)
PULL_INSIDE_OFF = (0.0, -1024.0, 0.0)
PULL_PATH = ((0.0, -890.0, 1200.0), (0.0, -900.0, 800.0), (0.0, -906.0, 470.0),
             (0.0, -912.0, 300.0), (0.0, -921.0, 190.0), (0.0, -927.0, 122.0))
PULL_WALL_Z = 390.7
PULL_HOP = 12.0
PULL_STALL = 1.5
PULL_INSIDE_BOX = ((-450.0, 450.0), (-1300.0, -500.0), (-700.0, 2300.0))
PULL_NEAR_TE = 2500.0
ANOMALY_UP = (0.0, 1.0, 0.0)
ST_CATCH = (60.0, 1100.0)
ST_RADIUS = 90.0
ST_TUBE = 40.0
ST_TUBE_FROM = 700.0
ST_HOP = 12.0
ST_OUT_END = 300.0
ST_IN_MAX = 160.0
FR_WALL = 4.2
FR_HOP = 12.0
FR_CATCH = 7.0
FR_DOOR_HALF = (18.0, 16.0)
FR_MIN_SPEED = 1.5
PULL_IN_MAX = 130.0
PULL_IN_SLOW = 0.9
PULL_TIMEOUT = 45.0
PULL_EXIT_ZONE = ((-70.0, 70.0), (-950.0, -840.0), (200.0, 1750.0))
PULL_EXIT_AXIS = ((0.0, -878.0), 1880.0)
PULL_EXIT_WARP = 1820.0
PULL_OUT_AT = 450.0
PULL_OUT_END = 1400.0
PULL_OUT_SPEED = 40.0
BRAKE_TAP = 0.3
BRAKE_TIME = 0.5
BRAKE_RATE = 1.6
BRAKE_COOLDOWN = 0.8
BRAKE_RELIGHT = 0.1
HANDS_IDLE_DELAY = 0.2
QUARTER_HANDS_HOLD = 0.45
BRAKE_DRAG = 1.0  # AeroPak: the ship's brake: speed halves every ~0.7 s (was 1.6, then 0.85)
BURNER_IDLE_DELAY = 1.0
BURNER_IDLE_SPEED = 6.0
HARD_LAND_SPEED = 10.0
DIVE_LANDS = SET.flight["dive_lands"]
CAM_CENTER_DELAY = SET.camera["recenter_delay"]
SPACE_DRAG_THRUST = 0.12
SPACE_DRAG_COAST = 0.06
SPACE_BRAKE_RATE = 3.0
ENTRY_PITCH_MAX = 50.0
SPACE_CAM_SETTLE = 4.0
SPACE_CAM_HOLD = 1.5
SET_HANDOFF_IN_SPACE = True
TAKEOFF_CHECK = (0.15, 0.5, 0.5)
WATER_RELIGHT = (0.3, 0.25)
WATER_OUT_HOLD = 2.5
WATER_OUT_HEIGHT = 2.0
WATER_STALE_QUIET = 120.0
WATER_MAX_SPEED = 19.0
SKIM = False
SKIM_DEPTH = 0.3
SKIM_GAIN, SKIM_MAX = 3.0, 6.0
SKIM_BAND = (-1.5, 1.5)
SKIM_LOOK = (-40.0, 25.0)
SKIM_FRESH = 60.0
SKIM_FAR = 60.0
SKIM_EMA = 0.35
SKIM_DIVE = 0.8
LAND_BLOCK_HOLD = 0.6
SPACE_ALIGN = False
SPACE_ALIGN_LOOK = 30.0
SPACE_ALIGN_RATE = math.radians(25)
SPACE_ALIGN_PITCH = 20.0
LEVEL_SLOW = False
LEVEL_RATE = math.radians(90)
FREEZE_KEEP_FACING = False
CROSS_HOLD_PLANET_ONLY = True
CROSS_PLANET_LIM = 70.0
CROSS_FREEZE = 2.0
ENTRY_CAM_HOLD = False
CROSS_ROWS_HOLD = True
CROSS_IN_GAME = True
CROSS_ROWS_MAX = 3.0
CROSS_UP_KEEP = 1.5
CROSS_PITCH_EASE = 60.0
CROSS_LEVEL_DONE = 1.0
CROSS_MIN_HOLD = 0.6
CROSS_LEAD = 0.025
SPACE_CAM_CENTER = O.cam(0x5043150 + 0x2CE0 + 0x3C)
SPACE_CAM_CENTER_SHIPPED = 2.2
CAM_PLANET_LIMIT = 59.0
PLANET_HOLD = 0.5
ENTRY_PITCH = 45.0
ENTRY_CAM_FIX = False
CAM_ANGLES = (0x21D0, 0x21E0, 0x2A10, 0x2A20)
CAM_YAW_BEHIND = 0.0
HANDOFF_PAIRS = (0x2A10, 0x2A20)
CAM_SAVED = (0x2A20,)
CAM_PITCH_LIMIT = 0x2650
SPACE_ROLL_RATE = math.radians(110)
SPACE_ROLL_ACC = math.radians(450)
PLAYER_SKYDIVE = 0x198
PLAYER_CAM_LOOK = 0x220
PLAYER_ORIENT = 0x1E0
FLY_CENTER_DELAY = 3600.0
VK = dict(F8=0x77, END=0x23, HOME=0x24, W=0x57, A=0x41, S=0x53, D=0x44, SPACE=0x20, CTRL=0x11,
          SHIFT=0x10, PGUP=0x21, PGDN=0x22, R=0x52, F=0x46, CAPS=0x14)
CLIMB, DESCEND =("R", "F") if JETPACK_POSE else ("SPACE", "CTRL")
KEYMAP = {VK[n]: SET.vk(a) for n, a in (("W", "forward"), ("S", "back"), ("A", "left"), ("D", "right"),
                                        ("R", "climb"), ("F", "descend"), ("SHIFT", "afterburner"),
                                        ("F8", "fly_toggle"), ("PGUP", "faster"), ("PGDN", "slower"),
                                        ("END", "quit"))}
KEYMAP = {d: b for d, b in KEYMAP.items() if b != d}
VK["ARM"] = SET.vk("arm_toggle") or 0x07
VK["ARSENAL"] = SET.vk("arsenal_toggle") or 0x07
IRONMAN_NO_WEAPONS = {15: "Animus Beam", 0: "Repulsors", 1: "Twin Repulsors", 2: "Wrist Cannon",
                      16: "Rocket Pods", 4: "Charged Blast", 11: "Terrain Manipulator"}
WEAPON_SEL, WEAPON_WHEEL = 0xF74, 0x51A0
WHEEL_LIST, WHEEL_N, WHEEL_CAP = 0x51B4, 0x5208, 21
WHEEL_RESTORE = [None]
RELOAD_TRIES = 2
PAD_FORWARD_THROTTLE = 0.02
VK["BRAKE"] = 0x07
VK["PANEL"] = SET.vk("panel") or 0x07
_gaks = ctypes.windll.user32.GetAsyncKeyState
_gaks.restype = ctypes.c_short
key = lambda vk: _gaks(KEYMAP.get(vk, vk))
FG = [True]
kbdown = lambda name: FG[0] and bool(key(VK[name]) & 0x8000)
import xpad
PAD = xpad.FlightPad(log=lambda m: print(m, flush=True))
PAD_SHARE = xpad.PadShare()
if THROTTLE_MODE:
    PAD.inert = {"faster", "slower"}
down = lambda name: FG[0] and (bool(key(VK[name]) & 0x8000) or name in PAD.keys)
class PadRoute:
    TAPS = {"R": xpad.PAD_ACT["reload"], "G": xpad.PAD_ACT["swap_weapon"]}
    TAP_SECS = 0.08
    MIN_EDGE = 0.07
    GAP = 0.3
    RETRY = 0.4
    KB_UP = 0.12
    BUTTONS = (0x01, 0x02, 0x04, 0x05, 0x06)
    def __init__(self):
        self.src = "kb"
        self.space = False
        self.kb_space = False
        self.jump, self.jump_t = False, -9.0
        self.pend_down = self.pend_up = False
        self.until = {}
        self.hold_off = 0.0
        self.kbm_t = -1e9
        self.btn_was = False
        self.switches, self.switch_t = 0, -9.0
        self.retry_t, self.retry_n, self.kb_again = 0.0, 3, 0.0
    def route(self, name, up):
        if name == "SPACE":
            if up and self.space:
                self.pend_up = True
            elif not up and not self.space:
                self.pend_down = True
            self.space = not up
            if up:
                if self.kb_space:
                    keys.raw_send("SPACE", True)
                    self.kb_space = False
            elif self.src == "kb" and not self.kb_space and time.perf_counter() >= max(self.hold_off, self.kb_again):
                keys.raw_send("SPACE", False)
                self.kb_space = True
            return True
        b = self.TAPS.get(name)
        if b and self.src == "pad":
            if not up:
                self.until[b] = time.perf_counter() + self.TAP_SECS
            return True
        return False
    def update(self, now, pad_t, key_t):
        btn_ = any(_gaks(b_) & 0x8000 for b_ in self.BUTTONS)
        if btn_ and not self.btn_was:
            self.kbm_t = now
        self.btn_was = btn_
        if key_t > self.kbm_t:
            self.kbm_t = key_t
        want = "pad" if pad_t > self.kbm_t else "kb"
        if want != self.src:
            print(f"input route {self.src} -> {want} (pad last used {now - pad_t:.2f} s ago, keyboard/mouse "
                  f"{now - self.kbm_t:.2f} s ago{', mouse button' if btn_ else ''})", flush=True)
            self.src, self.hold_off, self.switch_t = want, now + self.GAP, now
            self.switches += 1
            self.pend_down = self.pend_up = False
            self.retry_t, self.retry_n = now + self.GAP + self.RETRY, 0
            if self.kb_space:
                keys.raw_send("SPACE", True)
                self.kb_space = False
        if self.retry_n < 3 and now >= self.retry_t and self.space:
            b_ = jet_signals()[0]
            if b_ > 0.0 and now - b_ > 0.3:
                self.retry_n, self.retry_t = self.retry_n + 1, now + self.RETRY
                if self.src == "pad":
                    self.pend_up = self.pend_down = True
                elif self.kb_space:
                    keys.raw_send("SPACE", True)
                    self.kb_space, self.kb_again = False, now + self.KB_UP
            else:
                self.retry_n = 3
        if (self.src == "kb" and self.space and not self.kb_space and now >= self.hold_off
                and now >= self.kb_again):
            keys.raw_send("SPACE", False)
            self.kb_space = True
    def bits(self, now):
        if self.src == "pad" and now >= self.hold_off:
            if now - self.jump_t >= self.MIN_EDGE:
                if self.jump and (self.pend_up or not self.space):
                    self.jump, self.jump_t, self.pend_up = False, now, False
                elif not self.jump and (self.pend_down or self.space):
                    self.jump, self.jump_t, self.pend_down = True, now, False
        elif self.jump:
            self.jump, self.jump_t = False, now
        b = xpad.PAD_ACT["jump"] if self.jump else 0
        for bit, u in list(self.until.items()):
            if now < u:
                b |= bit
            else:
                del self.until[bit]
        return b
ROUTE = PadRoute()
keys.ROUTE[0] = ROUTE.route
TAG_UNTIL = [0.0]  # AeroPak: pressing the game's own tag (marker) action until then
BLAST = [False]  # AeroPak: Cross firing the blaster while flying (the game's own R2 fire is hidden then)
def fire_held():
    if bool(_gaks(0x01) & 0x8000) or BLAST[0]:
        return True
    return PAD.enabled and PAD.active and not PAD.flying and PAD.pad.rt > 0.5
def aeropull_btn():
    """AeroPak: the AeroPull / blaster button held: Cross on the pad, the left mouse button on keyboard."""
    if bool(_gaks(0x01) & 0x8000):
        return True
    return PAD.enabled and PAD.active and PAD._val(PAD.cfg.get("aeropull") or ()) > 0.5
LT_BRAKE = 2.2        # AeroPak: (old) 1/s exponential brake: speed fell to a third each half second - too abrupt
# AeroPak 2026-12-13: L2 brakes like a ship: a steady deceleration plus a share that grows with speed,
# dv/dt = -(LT_BRAKE_ACC + LT_BRAKE_K * speed) * L2. Full L2: ~2 s from cruise (206 m/s), ~2.9 s from planet boost (388), ~3.8 s from space boost (715 m/s).
LT_BRAKE_ACC = 50.0   # m/s^2
LT_BRAKE_K = 0.6      # 1/s
LT_THROTTLE_TIME = 2.0  # s: full L2 takes the throttle from full to none in this time
# AeroPak 2026-12-13: ground skim. Flying fast and hitting the ground (the game's controller stops your descent),
# the downward part of your flight turns into a glide along the surface at the same speed, with a little lift,
# instead of a crash or a landing. Slower than GSKIM_MIN_SPEED (or landing on purpose) it lands as before.
# (Water has FLIM's own skim; ground height isn't known ahead, so this works from the contact itself.)
GSKIM = True
GSKIM_MIN_SPEED = 40.0   # m/s along the ground
GSKIM_LIFT = 4.0         # m/s up at the moment of contact
GSKIM_SINK = 1.0         # m/s: for GSKIM_HOLD after a contact you can't sink faster than this (you hug the surface)
GSKIM_HOLD = 0.6         # s
LAND_NEAR = 300.0         # AeroPak: m above the planet's sea level: closer than this, holding Square lands gracefully
LAND_NEAR_SPACE = 25000.0  # m: in space this near a planet, holding Square brings you down onto it
LAND_DESCENT = (5.0, 45.0)  # m/s down: slowest near the ground, fastest high up (altitude / 2.5 between)
LAND_SIDE_TC = 0.6         # s: sideways drift dies away while landing
# AeroPak 2026-12-13: kinetic landing. Double-tap Square while diving or flying fast: a committed drop instead of the
# slow touchdown. Sideways speed dies fast, you come straight down at up to KL_DOWN_MAX and brake hard just above the
# ground (KL_DECEL), touching down at KL_TOUCH. The ground is exact where you last took off / landed on this planet;
# elsewhere only sea level is known, so the drop is capped at KL_DOWN_UNKNOWN there.
KL_MIN_SPEED = 60.0      # m/s: flying at least this fast ...
KL_MIN_DIVE = 20.0       # ... or coming down at least this fast, the landing is kinetic
KL_NEAR = 2000.0         # m above the ground: a kinetic landing can start from this high (a normal one: LAND_NEAR)
KL_DOWN_MAX = 120.0      # m/s down at most
KL_DOWN_UNKNOWN = 35.0   # m/s down at most where the ground height isn't known
KL_DECEL = 60.0          # m/s^2: the braking just above the ground
KL_TOUCH = 8.0           # m/s down at touchdown
KL_SIDE_TC = 0.25        # s: sideways speed dies away this fast
def sea_alt_at(p, me):
    """AeroPak: metres above the nearest planet's sea-level sphere of world point p (me = where you are)."""
    try:
        ob = obstacles()
        if ob is None or not ob[1]:
            return None
        return min(float(np.linalg.norm(p - (me + c))) - float(r) for c, r in ob[1])
    except Exception:
        return None
def planet_alt():
    """AeroPak: metres above the nearest planet's sea-level sphere, or None."""
    try:
        ob = obstacles()
        if ob is None or not ob[1]:
            return None
        return min(float(np.linalg.norm(c)) - float(r) for c, r in ob[1])
    except Exception:
        return None
FLY_HOLD_TIME = 0.5   # AeroPak: s Square is held to take off / land
FLY_HOLD_BURN = 0.35  # s since the jetpack last burned that still counts as hovering
pm = pymem.Pymem("NMS.exe")
def rd(addr):
    return np.frombuffer(pm.read_bytes(addr, 12), dtype=np.float32).astype(np.float64)
PHYS_LIMIT = 19968.0
def wr(v):
    sp_ = float(np.linalg.norm(v))
    if sp_ > PHYS_LIMIT:
        v = v * (PHYS_LIMIT / sp_)
    pm.write_bytes(VEL, v.astype(np.float32).tobytes(), 12)
try:
    import viewdir
except ImportError:
    try:
        import importlib.util
        _spec = importlib.util.spec_from_file_location(
            "viewdir", HERE / "exeanalysis" / "camera" / "camfind2" / "viewdir.py")
        viewdir = importlib.util.module_from_spec(_spec)
        _spec.loader.exec_module(viewdir)
    except Exception:
        viewdir = None
try:
    import pymem.process
    BASE = pymem.process.module_from_name(pm.process_handle, "NMS.exe").lpBaseOfDll
except Exception:
    BASE = None
try:
    import handglow
    HAND_GLOW = handglow.HandGlow(pm, BASE) if BASE is not None else None
    if HAND_GLOW is not None and not HAND_GLOW.ok:
        print("hand glow: the game's hand light isn't where expected; no glow", flush=True)
        HAND_GLOW = None
except Exception as e:
    print(f"hand glow unavailable ({e})", flush=True)
    HAND_GLOW = None
import watercam
water_cam = watercam.WaterCam(pm, BASE)
if water_cam.repaired:
    print("water cameras: put back the game's own (a crash had left them changed)", flush=True)
import swimswap
swim_anims = swimswap.SwimSwaps()
import waterspeed
water_speed = waterspeed.WaterSpeed()
class HazardFx:
    """AeroPak: the game's hazard screen effects (frost, heat, toxic, radiation) off while flying, as in a ship.
    The game draws them at its own option, cGcUserSettingsData.HazardEffectsStrength (Options > hazard effects);
    that lives on the heap with no fixed pointer, so a background scan finds it once (by its neighbours'
    values from GCUSERSETTINGSDATA.MXML). In flight it goes to 0 (with GcUIGlobals' strength), back on landing."""
    US_AT, US_FIELDS = 0x6CB8, (("Filter", "i"), ("FireteamSessionCount", "i"), ("FlightSensitivityMode1", "i"),
                                ("FlightSensitivityMode2", "i"), ("FrontendZoom", "f"), ("HazardEffectsStrength", "f"),
                                ("HeadsetVibrationStrength", "i"))
    def __init__(self):
        rva = O.VALUES.get("hazard.UI_STRENGTH")
        self.addrs = [(BASE + rva)] if (BASE is not None and rva) else []
        self.orig, self.zeroed, self.dead = {}, False, False
        import threading
        threading.Thread(target=self._scan, daemon=True).start()
    def _scan(self):
        import re as _re
        import struct as _st
        try:
            exe = pymem.process.module_from_name(pm.process_handle, "NMS.exe").filename
            mx = Path(exe).parent / "SETTINGS" / "GCUSERSETTINGSDATA.MXML"
            txt = mx.read_text(encoding="utf-8", errors="replace")
            vals = []
            for name, kind in self.US_FIELDS:
                m = _re.search(r'name="%s" value="([^"]+)"' % name, txt)
                if not m:
                    raise ValueError(f"{name} isn't in {mx.name}")
                vals.append(int(m.group(1)) if kind == "i" else float(m.group(1)))
            pat = _st.pack("<" + "".join(k for _, k in self.US_FIELDS), *vals)
            hits = list(speedfx._scan(pm.process_handle, pat))  # skips regions it can't read (pymem's timed out)
            found = [h + 20 for h in hits]
            hz_ = vals[5]
            if hz_ != 0.0 and len(found) < 3:
                # a flight script stopped mid-flight leaves the option at 0: find those copies too, and put the
                # player's own value back
                vals0_ = list(vals)
                vals0_[5] = 0.0
                pat0_ = _st.pack("<" + "".join(k for _, k in self.US_FIELDS), *vals0_)
                stale_ = [h + 20 for h in speedfx._scan(pm.process_handle, pat0_)]
                for a_ in stale_:
                    try:
                        pm.write_float(a_, hz_)
                    except Exception:
                        pass
                if stale_:
                    print(f"hazard screen effects: put your setting back on {len(stale_)} cop"
                          f"{'y' if len(stale_) == 1 else 'ies'} a stopped flight left at 0", flush=True)
                found += stale_
            self.addrs = self.addrs + found
            print(f"hazard screen effects: found the game's option ({len(found)} cop{'y' if len(found) == 1 else 'ies'})"
                  + ("" if found else "; only the UI strength is turned down in flight"), flush=True)
        except Exception as e:
            print(f"hazard screen effects: couldn't find the game's option ({e!r})", flush=True)
    def update(self, flying):
        if self.dead:
            return
        want = flying and not SET.effects.get("hazard_effects_in_flight", False)
        try:
            for a_ in list(self.addrs):
                if want and a_ not in self.orig:
                    v = pm.read_float(a_)
                    if not (math.isfinite(v) and 0.0 <= v <= 100.0):
                        self.addrs.remove(a_)
                        continue
                    self.orig[a_] = v
                    pm.write_float(a_, 0.0)
                elif not want and a_ in self.orig:
                    pm.write_float(a_, self.orig.pop(a_))
            self.zeroed = want
        except Exception as e:
            print(f"hazard screen effects: couldn't change them ({e!r})", flush=True)
            self.dead = True
    def restore(self):
        for a_, v in list(self.orig.items()):
            try:
                pm.write_float(a_, v)
            except Exception:
                pass
        self.orig.clear()
        self.zeroed = False
hazard_fx = HazardFx()
class HazardShield:
    """AeroPak: no hazard damage (cold, heat, toxic, radiation) while you fly the AeroPak, unless
    [effects] hazard_damage_in_flight = yes. Zeroes GcPlayerGlobals' hazard damage / wound rates (hard and
    normal modes) while flying and puts them back when you land or quit."""
    OFFS = (0x1398, 0x139C, 0x168C, 0x1690)  # Hard/Normal ModeHazardDamageRateMultiplier, ...WoundRateMultiplier
    STOCK = (0.3, 0.5, 0.8, 0.8)  # the shipped values, in case a crash left them zeroed
    def __init__(self):
        self.saved = None
        self.told = False
    def _g(self):
        return BASE + O.rva("waterspeed.BLOCK") - 0x1A60 if BASE else None
    def update(self, flying):
        if not getattr(self, "repaired", False):
            self.repaired = True
            if not flying:
                self.repair()
        want = flying and not SET.effects.get("hazard_damage_in_flight", False)
        try:
            g_ = self._g()
            if g_ is None:
                return
            if want and self.saved is None:
                self.saved = [(v if v > 0.0 else s) for v, s in
                              zip((pm.read_float(g_ + o) for o in self.OFFS), self.STOCK)]
                for o in self.OFFS:
                    pm.write_float(g_ + o, 0.0)
                if not self.told:
                    self.told = True
                    print("hazard shield: no hazard damage while you fly", flush=True)
            elif not want and self.saved is not None:
                self.restore()
        except Exception as e:
            if not self.told:
                self.told = True
                print(f"hazard shield: couldn't change it ({e!r})", flush=True)
    def restore(self):
        if self.saved is None:
            return
        try:
            g_ = self._g()
            for o, v in zip(self.OFFS, self.saved):
                pm.write_float(g_ + o, v)
        except Exception:
            pass
        self.saved = None
    def repair(self):
        """Startup: a crash mid-flight left the rates at 0: put the shipped values back."""
        try:
            g_ = self._g()
            for o, s in zip(self.OFFS, self.STOCK):
                if pm.read_float(g_ + o) == 0.0:
                    pm.write_float(g_ + o, s)
        except Exception:
            pass
hazard_shield = HazardShield()
# AeroPak: the old AeroSkimJetpack game mod (GAMEDATA\MODS) sets the on-foot space jetpack / spacewalk to ship
# strength (force 320, top 650 m/s); with flight off in space that flung you round in ~300 m circles at
# ~500 m/s. These caps (tested in game 2026-12-07: the glitch went away) are written at every start; values
# already below them (a vanilla game) are left alone. They are not put back on quit.
SPACE_JET_CAPS = {0x1870: 15.0, 0x1874: 20.0, 0x1878: 30.0, 0x187C: 15.0,  # SpaceJetpack Force/Ignition/MaxSpeed/Up
                  0x188C: 15.0, 0x18A0: 30.0}                              # Spacewalk Force / MaxSpeed
def tame_space_jetpack():
    try:
        g_ = BASE + O.rva("waterspeed.BLOCK") - 0x1A60
        n_ = 0
        for o, cap in SPACE_JET_CAPS.items():
            if pm.read_float(g_ + o) > cap:
                pm.write_float(g_ + o, cap)
                n_ += 1
        if n_:
            print(f"space jetpack: {n_} over-strong value(s) from another mod tamed (no more flinging with flight off)",
                  flush=True)
    except Exception as e:
        print(f"space jetpack: couldn't check it ({e!r})", flush=True)
if BASE:
    tame_space_jetpack()
SHIP_FRAME = {}
SHIP_LOOK_T = [-99.0]
SHIP_FACE = [None, -99.0]
SHIP_FACE_RATE = math.radians(180.0)  # AeroPak 2026-12-13: the body turns back onto the heading quickly (damped, below), so
# the game's own ship-camera glide (its centring settings) is what you see; at 30 deg/s it was a slow crawl back
SHIP_DBG = [0.0, 0.0]
# AeroPak 2026-12-13: pulse (the warp in space) locks steering down to course corrections, like the ship's pulse
# engine: the left stick still turns you, but at most this fast. Not measured on a ship; tune here.
PULSE_TURN_RATE = math.radians(12.0)
def ship_steer_space(dt, cf, cu, speed, start_f=None, pulse=False):
    """AeroPak 2026-12-08: ship steering in space: your own heading, turned by the left stick at the ship's eased
    turn rates (yaw about your up, pitch about your right); the camera swings back behind it (PAD_CENTER_DELAY)."""
    fr = SHIP_FRAME
    if "f" not in fr:
        # AeroPak 2026-12-13: start from where you're actually going (velocity, or the body's facing at a hover),
        # never from the camera: the ship's camera follows the nose, the nose never jumps to the camera.
        f0_ = start_f if start_f is not None else cf
        fr["f"], fr["u"], fr["yr"], fr["pr"] = unit(f0_), unit(cu - f0_ * float(np.dot(cu, f0_))), 0.0, 0.0
        print(f"ship frame start: {'flight direction' if start_f is not None else 'camera (no direction known)'}", flush=True)
    yaw_, pitch_ = PAD.steer_axes()
    sp_ = PAD.cfg.get("steer_speed", 1.0)
    cap_ = turn_cap(speed)
    if pulse:
        cap_ = min(cap_, PULSE_TURN_RATE)
    for k_, want_ in (("yr", yaw_ * sp_ * min(STEER_YAW_RATE, cap_)), ("pr", pitch_ * sp_ * min(STEER_PITCH_RATE, cap_))):
        r_ = fr[k_]
        tc_ = turn_ease(speed) if abs(want_) > abs(r_) and want_ * r_ >= 0 else HEAD_RATE_STOP
        fr[k_] = r_ + (want_ - r_) * ease(dt, tc_)
    f, u = fr["f"], fr["u"]
    f_prev_ = f
    a_ = fr["yr"] * dt
    f = f * math.cos(a_) + np.cross(f, u) * math.sin(a_)
    b_ = fr["pr"] * dt
    f, u = f * math.cos(b_) + u * math.sin(b_), u * math.cos(b_) - f * math.sin(b_)
    f = unit(f)
    u = unit(u - f * float(np.dot(u, f)))
    fr["f"], fr["u"] = f, u
    if (abs(yaw_) > 0.05 or abs(pitch_) > 0.05) and time.perf_counter() - SHIP_DBG[1] > 0.5:
        SHIP_DBG[1] = time.perf_counter()
        print(f"ship stick: L/R {yaw_:+.2f} -> turn {math.degrees(fr['yr']):+.0f} deg/s, U/D {pitch_:+.2f} -> pitch "
              f"{math.degrees(fr['pr']):+.0f} deg/s (cap {math.degrees(turn_cap(speed)):.0f}, speed {speed:.0f})", flush=True)
    j_ = math.degrees(math.acos(max(-1.0, min(1.0, float(np.dot(f, f_prev_))))))
    if j_ > 10.0:
        print(f"ship heading jumped {j_:.0f} deg in one frame (stick {yaw_:+.2f} {pitch_:+.2f})", flush=True)
    return f, np.cross(f, u), u
# AeroPak 2026-12-08: the ship's own camera behaviour on the flight camera. GcCameraGlobals keeps every follow camera in
# one format (GcCameraFollowSettings, 0x... each); the ship's (SpaceshipFollowCam) sits at G + 0x4110, the jetpack's at
# G + 0x1250 (planet, CharacterAirborneCam) and G + 0x2790 (space, CharacterSpaceCam). Offsets inside a block were
# found by rebuilding the game's own GCCAMERAGLOBALS with one marked value at a time (MBINCompiler 7.15, build 187408).
SHIP_CAM_BLOCK = 0x4110
SHIP_CAM_TARGETS = (0x1250, 0x2790)
SHIP_CAM_FIELDS = {"CenterStartTime": 0x3C,  # centring speeds stay the jetpack camera's own (the ship's snapped it back)
                   "HorizRotationAngleMaxPerFrame": 0x50, "LookStickLimitAngle": 0x5C, "LookStickOffset": 0x60,
                   "MinMoveVelToTriggerSpring": 0x6C, "VertMaxSpring": 0xE0}  # SpringSpeed / VelocityAnticipate left out: the ship's are 0 (it uses ShipCam* instead)
SHIP_CAM_ORIG = {}
def ship_cam_apply(pm_, base_, on_):
    g_ = base_ + getattr(viewdir, "G", None) if False else None
    try:
        import offsets as O_
        g_ = base_ + O_.G
    except Exception:
        return
    try:
        if on_ and not SHIP_CAM_ORIG:
            for t_ in SHIP_CAM_TARGETS:
                for nm_, off_ in SHIP_CAM_FIELDS.items():
                    SHIP_CAM_ORIG[(t_, off_)] = pm_.read_float(g_ + t_ + off_)
            SHIP_CAM_ORIG["ship_center"] = pm_.read_float(g_ + SHIP_CAM_BLOCK + 0x3C)
            for t_ in SHIP_CAM_TARGETS:
                for nm_, off_ in SHIP_CAM_FIELDS.items():
                    pm_.write_float(g_ + t_ + off_, pm_.read_float(g_ + SHIP_CAM_BLOCK + off_))
            print("ship camera: the flight camera takes the ship camera's centring, look limit and spring "
                  f"(look limit {pm_.read_float(g_ + SHIP_CAM_BLOCK + 0x5C):g} deg, re-centre after {SHIP_CAM_ORIG['ship_center']:g} s)", flush=True)
        elif not on_ and SHIP_CAM_ORIG:
            for k_, v_ in list(SHIP_CAM_ORIG.items()):
                if isinstance(k_, tuple):
                    pm_.write_float(g_ + k_[0] + k_[1], v_)
            SHIP_CAM_ORIG.clear()
    except Exception as e_:
        print("ship camera failed:", e_, flush=True)
def cam_axes():
    r = viewdir.cam_axes(pm, BASE) if viewdir is not None and BASE is not None else None
    if r is None:
        return None, None, None
    f, u = clean_unit(np.array(r[2], dtype=np.float64)), clean_unit(np.array(r[1], dtype=np.float64))
    if f is None or u is None:
        return None, None, None
    rt = unit(np.cross(f, u))
    return f, rt, unit(np.cross(rt, f))
def view_dir():
    if viewdir is not None and BASE is not None:
        r = viewdir.view_dir(pm, BASE)
        look = clean_unit(r[0]) if r else None
        if look is not None:
            return look, True
    try:
        return clean_unit(rd(CAM) * CAM_SIGN), False
    except Exception:
        return None, False
def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-6 else v
def ease(dt, secs):
    return 1.0 - math.exp(-dt / secs)
def clean_unit(v, lo=0.5, hi=2.0):
    if v is None:
        return None
    v = np.asarray(v, dtype=np.float64)
    if v.shape != (3,) or not np.isfinite(v).all():
        return None
    n = float(np.linalg.norm(v))
    return v / n if lo < n < hi else None
def flat(v, up):
    h = v - up * float(np.dot(v, up))
    n = float(np.linalg.norm(h))
    return h / n if n > 1e-9 else None
def any_flat(up):
    h = flat(np.array([1.0, 0.0, 0.0]), up)
    return h if h is not None else flat(np.array([0.0, 1.0, 0.0]), up)
def yaw_about(a, b, up):
    return math.atan2(float(np.dot(np.cross(a, b), up)), float(np.dot(a, b)))
def turn_about(a, ang, up):
    return a * math.cos(ang) + np.cross(up, a) * math.sin(ang)
def slerp_toward(a, b, max_ang):
    c = float(np.clip(np.dot(a, b), -1.0, 1.0))
    ang = math.acos(c)
    if ang <= max_ang:
        return b.copy()
    perp = b - a * c
    n = float(np.linalg.norm(perp))
    if n < 1e-9:
        return a.copy()
    return a * math.cos(max_ang) + (perp / n) * math.sin(max_ang)
def learn_up():
    v0 = rd(VEL)
    if np.linalg.norm(v0) < 1.0:
        return None
    time.sleep(0.25)
    v1 = rd(VEL)
    fall = v1 - v0
    if np.linalg.norm(fall) < 0.5 or np.dot(v1, fall) <= 0 or np.linalg.norm(v1) <= np.linalg.norm(v0):
        return None
    return -unit(fall)
def hop_up():
    keys.hold(0.12, "SPACE")
    time.sleep(0.08)
    v1 = rd(VEL)
    time.sleep(0.15)
    fall = rd(VEL) - v1
    if np.linalg.norm(fall) < 0.5 or np.dot(-fall, v1) <= 0:
        return None
    return -unit(fall)
import mmap
import struct
_SHM = mmap.mmap(-1, 128, tagname="IronManFlightShared")
_SHM_FMT = "<Id3d3d3d3d"
SHM_LEGS = 112
_shm_seq = [0]
def _shm_vec(v, as_unit=False):
    z = (0.0, 0.0, 0.0)
    if v is None:
        return z
    v = clean_unit(v) if as_unit else np.asarray(v, dtype=np.float64)
    if v is None or v.shape != (3,) or not np.isfinite(v).all():
        return z
    return tuple(float(x) for x in v)
def share(flying, fwd=None, push=None, up=None, burner=False, vel=None, dive=False, space=False, cruise=False,
          water=False):
    _shm_seq[0] = (_shm_seq[0] + 1) & 0x01FFFFFF
    try:
        _SHM[:struct.calcsize(_SHM_FMT)] = struct.pack(
            _SHM_FMT, _shm_seq[0] | (0x80000000 if flying else 0) | (0x40000000 if flying and burner else 0)
            | (0x20000000 if vel is not None else 0) | (0x10000000 if flying and dive else 0)
            | (0x08000000 if flying and space else 0) | (0x04000000 if flying and cruise else 0)
            | (0x02000000 if flying and water else 0),
            time.perf_counter(),
            *_shm_vec(fwd, True), *_shm_vec(push), *_shm_vec(up, True), *_shm_vec(vel))
    except Exception:
        pass
_THR = mmap.mmap(-1, 64, tagname="IronManFlightThrottle")
THR_FMT = "<dffffIff"  # AeroPak: + the comet weight (0..1) and speed / top speed, read by limbjets_core
# AeroPak: the comet trail (backpack jets stretched back into a V) and the camera's extra pull-back follow one
# speed ramp: from COMET_FROM x top speed up to full boost speed; the warp is always full
COMET_FROM = 0.85
COMET_EASE = 0.35
def throttle_share(flying, throttle, speed, flags, comet=0.0, frac=0.0):
    try:
        _THR[0:struct.calcsize(THR_FMT)] = struct.pack(THR_FMT, time.perf_counter(), float(throttle), float(speed),
                                                        FIRST_Q, PILOT_FLAME, (flags & 0x77F) | (128 if flying else 0),
                                                        float(comet), float(frac))
    except Exception:
        pass
_NAV = mmap.mmap(-1, 128, tagname="IronManFlightNav2")
def nav():
    try:
        t_, h_, cx, cy, cz, r_ = struct.unpack("<6d", _NAV[0:48])
    except Exception:
        return None
    return (t_, h_, np.array([cx, cy, cz]), r_) if r_ > 0 and time.perf_counter() - t_ < 1.5 else None
_WARP = mmap.mmap(-1, 128, tagname="IronManFlightWarp")
_JET = mmap.mmap(-1, 32, tagname="IronManFlightJet")
_PLANETS = mmap.mmap(-1, 512, tagname="IronManFlightPlanets")
_WARPFX = mmap.mmap(-1, 128, tagname="IronManFlightWarpFX")
_PACK = mmap.mmap(-1, 32, tagname="IronManFlightPack")
BOOM_VFOV = 55.0
_warpfx_proc = [None]
def obstacles():
    try:
        t_, n_ = struct.unpack_from("<dI", _PLANETS, 0)
        if not 0 < n_ <= 12 or time.perf_counter() - t_ > 1.5:
            return None
        vals = struct.unpack_from("<" + "4d" * n_, _PLANETS, 16)
    except Exception:
        return None
    return t_, [(np.array(vals[4 * i:4 * i + 3]), vals[4 * i + 3]) for i in range(n_)]
# AeroPak: AeroPull. In space, hold Square (descend) AP_HOLD s while aiming at a planet, the space station's
# mouth, a freighter's hangar or the Space Anomaly's tunnel: a tractor beam from your hand pulls you in, like the
# game's tag drag (speed set by the distance left, up to the pulse drive's speed; near the end it halves about every
# 0.5 s while curving in), and lets go lined up at the entrance at docking speed (or 3 km above a planet at the
# pulse drive's exit speed), where the station / freighter / anomaly pulls take over. Brake (L2) cancels.
AP_ON = True
AP_HOLD = 0.25         # s of multitool fire held on a target before the pull takes you
AP_GUARD = True        # in flight, the multitool can't shoot what AeroPull is aimed at (planets, stations, freighters)
AP_PRESS_CONE = 25.0   # deg: what a Cross press still catches
AP_SIGHT_EVERY = 0.1   # s between checks for a pull target in your sights
AP_CONE = 15.0         # deg off your view to pick a target (a planet's whole disc counts)
AP_TAU = 3.0           # s: pull speed = distance left / this (halves every 0.5 s near the end)
AP_JUMPS = True        # AeroPak: above AP_JUMP_FROM the pull carries you in short jumps
AP_JUMP_FROM = 12000.0  # m/s
AP_JUMP_EVERY = 0.05    # s between jumps
AP_MAX = 33000.0       # m/s: the pulse drive's top speed
AP_W_UP = 2.0          # 1/s: the speed swells up smoothly (log-space spring, like the warp)
AP_TURN = math.radians(30.0)  # rad/s it curves you toward the target (the ship's tag drag: 15-25)
AP_PLANET_ALT = 3000.0  # m above the surface where a planet's pull lets go
AP_AROUND = 2200.0     # m out to the side when the entrance is on the far side
AP_LINEUP = 1500.0     # m out along an entrance's axis: the line-up point before the last stretch
AP_END = {"planet": 600.0, "station": 25.0, "freighter": 12.0, "anomaly": 25.0, "marker": 15.0}  # AeroPak: orbitals = a landing: ease in slow, like a ship pulled into a hangar  # m/s when it lets go
_AEROPULL = mmap.mmap(-1, 64, tagname="IronManFlightAeroPull")
def aeropull_share(d=None, w=0.0):
    try:
        if d is None:
            _AEROPULL[0:40] = struct.pack("<4dd", time.perf_counter(), 0.0, 0.0, 0.0, 0.0)
        else:
            _AEROPULL[0:40] = struct.pack("<4dd", time.perf_counter(), float(d[0]), float(d[1]), float(d[2]), float(w))
    except Exception:
        pass
# AeroPak: whatever the game has identified on your HUD (your orbital constructions, outposts, signals, ...):
# cGcApplication::Data.mHUDManager (0x733190) .mPlayerHUD (0xA0) .maMarkers (0x20FE0): 128 cGcHUDMarker
# of 0x1BB0, each with its cGcMarkerPoint at 0x10: position = local (0x20) + region offset (0x30), name 0x58,
# subtitle 0x98, type byte 0x291. Only what the game is marking now, so only the current system.
HUD_MARKERS = 0x733190 + 0xA0 + 0x20FE0
HUD_MARKER_SIZE = 0x1BB0
HUD_MARKER_RANGE = 5.0e6  # m: nothing farther (stale or out of the system)
HUD_MARKER_SIZE_M = 150.0  # m: aim cone size, and how far short of it the pull lets go (was 300)
HUD_MARKER_EVERY = 0.5
_hud_cache = [0.0, []]
# AeroPak: unnamed markers worth pulling to, by cGcMarkerType (the enum matches this build: 0x27 = your orbital
# construction, 0xB = a ship), with the name they get
HUD_MARKER_KINDS = {0x0B: "a starship", 0x0C: "a corvette", 0x0D: "a freighter", 0x12: "a damaged frigate",
                    0x17: "a space signal", 0x18: "the black hole", 0x2F: "a signal"}
def hud_markers():
    """AeroPak: [(name, world position, slot)] of the named markers on your HUD (and the unnamed ones of the kinds
    above), read at most every 0.5 s. The slot keeps a pull on the same marker (ships move, names repeat)."""
    now = time.perf_counter()
    if now - _hud_cache[0] < HUD_MARKER_EVERY:
        return _hud_cache[1]
    _hud_cache[0] = now
    out = []
    try:
        data = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0]
        arr = data + HUD_MARKERS
        for i in range(128):
            p = arr + i * HUD_MARKER_SIZE + 0x10
            nm = pm.read_bytes(p + 0x58, 0x40).split(b"\0")[0].decode("utf-8", "replace").strip()
            if nm.startswith("UI_"):
                continue  # AeroPak: untranslated text ids (UI_MARKER_TAG_WEST: the compass) are no places
            if not nm:
                nm = HUD_MARKER_KINDS.get(pm.read_bytes(p + 0x291, 1)[0], "")
                if not nm:
                    continue
            f = struct.unpack("<8f", pm.read_bytes(p + 0x20, 32))
            w = np.array(f[0:3]) + np.array(f[4:7])
            if np.isfinite(w).all():
                out.append((nm, w, i))
    except Exception:
        out = []
    _hud_cache[1] = out
    return out
def hud_tags():
    """AeroPak: how many of the game's own Tagged markers (type 0x8) are on your HUD."""
    try:
        data = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0]
        arr = data + HUD_MARKERS
        return sum(pm.read_bytes(arr + i * HUD_MARKER_SIZE + 0x10 + 0x291, 1)[0] == 0x8 for i in range(128))
    except Exception:
        return -1
def marker_targets(me):
    out = []
    sf, fr = station(), freighter()
    near_ = [np.asarray(x[0], dtype=float) for x in (sf, fr) if x is not None]
    for nm, w, slot in hud_markers():
        to = w - me
        d = float(np.linalg.norm(to))
        if d < 1.0 or d > HUD_MARKER_RANGE or any(float(np.linalg.norm(w - o)) < 3000.0 for o in near_):
            continue  # AeroPak: the station / a freighter have their own docking pulls
        stop = w - to / d * HUD_MARKER_SIZE_M
        out.append(dict(name=nm, kind="marker", aim=w, size=HUD_MARKER_SIZE_M, pts=[stop], axis=None, slot=slot))
    return out
def aeropull_targets(me, near_ok=False):
    """AeroPak: what AeroPull can take you to from here: dicts with name, kind, aim (world point to aim at),
    size (m, for the aim cone), pts (waypoints, last = where it lets go), axis (entry direction or None)."""
    out = []
    ob = obstacles()
    if ob is not None:
        for c, r in ob[1]:
            cw = me + c
            dc = float(np.linalg.norm(c))
            if dc - r < AP_PLANET_ALT * 1.5 and not near_ok:
                continue
            stop = cw - c / dc * (r + AP_PLANET_ALT)
            out.append(dict(name="planet", kind="planet", aim=cw, size=r, pts=[stop], axis=None))
    sf = station()
    if sf is not None:
        O_, R_, plug_, rel_ = sf
        ax = R_[2]  # the mouth faces +z: you go in along -z
        mouth = O_ + R_.T @ np.array(plug_)
        catch = mouth + ax * (0.5 * (ST_CATCH[0] + ST_CATCH[1]))
        pts_ = [mouth + ax * AP_LINEUP, catch]
        rel_s = me - O_
        if float(rel_s @ ax) < AP_LINEUP * 0.5:  # AeroPak: behind or beside it: go around, not through
            side_ = rel_s - ax * float(rel_s @ ax)
            sn_ = float(np.linalg.norm(side_))
            side_ = side_ / sn_ if sn_ > 1.0 else R_[0]
            pts_ = [O_ + side_ * AP_AROUND + ax * float(max(0.0, rel_s @ ax)), O_ + side_ * AP_AROUND + ax * AP_LINEUP] + pts_
        out.append(dict(name="the space station", kind="station", aim=mouth, look=np.asarray(O_, dtype=float), size=400.0,
                        pts=pts_, axis=-ax))
    fr = freighter()
    if fr is not None:
        O_, R_, dz_, dy_, xs_ = fr
        if xs_:
            x_ = min(xs_, key=lambda x0: abs(float((R_ @ (me - O_))[0]) - x0))
            door = O_ + R_.T @ np.array([x_, dy_, dz_ + FR_WALL])
            out.append(dict(name="the freighter's hangar", kind="freighter", aim=door, look=np.asarray(O_, dtype=float), size=700.0,
                            pts=[door - R_[2] * AP_LINEUP, door - R_[2] * 25.0], axis=R_[2]))
    dt_ = dock_tunnel()
    if dt_ is not None:
        te_, ax_ = dt_
        mouth = te_ - ax_ * (0.5 * (DOCK_MOUTH[0] + DOCK_MOUTH[1]))
        out.append(dict(name="the Space Anomaly", kind="anomaly", aim=mouth, size=400.0,
                        pts=[te_ - ax_ * (DOCK_MOUTH[1] + AP_LINEUP), mouth], axis=ax_))
    out += marker_targets(me)
    return out
# AeroPak: approach slowdown, like a starship. Heading at a body or an orbital construction, your speed is held to
# (distance to its surface) / APPROACH_T, never below that body's floor: you ease in, slowing exponentially, and a
# warp drops out on its own. kind: (seconds to arrive, floor m/s, surface radius m or None = the body's own)
APPROACH_ON = True
APPROACH = {"planet": (8.0, 450.0, None), "station": (4.0, 60.0, 260.0), "freighter": (4.0, 45.0, 0.0),
            "freighter_hull": (4.0, 120.0, 650.0), "anomaly": (4.0, 70.0, 0.0), "marker": (4.0, 60.0, 250.0)}
APPROACH_CONE = math.cos(math.radians(70.0))  # only what is within 70 deg of where you're going slows you
APPROACH_EVERY = 0.1
def approach_bodies(me):
    """AeroPak: (name, world centre, surface radius, seconds, floor) for everything that slows you on approach."""
    out = []
    ob = obstacles()
    if ob is not None:
        t_, f_, _ = APPROACH["planet"]
        for c, r in ob[1]:
            out.append(("planet", me + c, float(r), t_, f_))
    sf = station()
    if sf is not None:
        t_, f_, r_ = APPROACH["station"]
        out.append(("the space station", np.asarray(sf[0], dtype=float), r_, t_, f_))
    fr = freighter()
    if fr is not None:
        O_, R_, dz_, dy_, xs_ = fr
        t_, f_, r_ = APPROACH["freighter_hull"]
        out.append(("the freighter", np.asarray(O_, dtype=float), r_, t_, f_))
        t_, f_, r_ = APPROACH["freighter"]
        for x_ in xs_ or ():
            out.append(("the freighter's hangar", O_ + R_.T @ np.array([x_, dy_, dz_ + FR_WALL]), r_, t_, f_))
    dt_ = dock_tunnel()
    if dt_ is not None:
        t_, f_, r_ = APPROACH["anomaly"]
        out.append(("the Space Anomaly", dt_[0] - dt_[1] * (0.5 * (DOCK_MOUTH[0] + DOCK_MOUTH[1])), r_, t_, f_))
    t_, f_, r_ = APPROACH["marker"]
    for nm, w, _slot in hud_markers():  # AeroPak: orbital constructions and the like slow you too
        if float(np.linalg.norm(w - me)) < HUD_MARKER_RANGE:
            out.append((nm, w, r_, t_, f_))
    return out
def approach_cap(me, v, bodies):
    """AeroPak: (speed cap, name) from the bodies ahead, or (None, None)."""
    sp = float(np.linalg.norm(v))
    if sp < 1.0:
        return None, None
    d_ = v / sp
    best = (None, None)
    for name, c, r, t_, f_ in bodies:
        to = c - me
        dc = float(np.linalg.norm(to))
        if dc < 1e-3:
            continue
        if float(to @ d_) / dc < APPROACH_CONE:
            continue
        cap = max(f_, (dc - r) / t_)
        if best[0] is None or cap < best[0]:
            best = (cap, name)
    return best
_ap_guard = {}  # AeroPak: clip slot -> rounds, held at 0 while AeroPull has a target in your sights
def aeropull_guard(on):
    """AeroPak: the multitool is AeroPull while you fly. Aimed at a noncombatant (a pull target) its
    projectile weapon is held empty so it can't fire; aimed elsewhere it is a weapon again."""
    w_ = arsenal.state.weapon
    if on and AP_GUARD and w_:
        try:
            sel = struct.unpack("<i", pm.read_bytes(w_ + WEAPON_SEL, 4))[0]
            if 0 <= sel < 32:
                slot = w_ + arsenal.CLIP + 4 * sel
                v_ = struct.unpack("<i", pm.read_bytes(slot, 4))[0]
                if slot not in _ap_guard and 0 < v_ < 100000:
                    _ap_guard[slot] = v_
                if slot in _ap_guard and v_ != 0:
                    pm.write_bytes(slot, struct.pack("<i", 0), 4)
        except Exception:
            pass
    for slot in list(_ap_guard) if not (on and AP_GUARD) else ():
        try:
            pm.write_bytes(slot, struct.pack("<i", _ap_guard[slot]), 4)
        except Exception:
            pass
        del _ap_guard[slot]
# AeroPak: the gravity tool on a planet: pull to what the HUD has identified (bases, outposts, points of interest),
# in an arc up over the ground, then land there. On foot, L2 + Cross lifts you into flight for it.
AP_PLANET_RANGE = 30000.0  # m
AP_PLANET_MIN = 30.0
AP_PLANET_HOVER = 40.0     # m above the marker where the pull ends and the landing takes over
AP_ARC = (150.0, 0.2)      # the arc's top: at least this high, or this fraction of the distance
AP_MAX_PLANET = 350.0      # m/s
def planet_marker_targets(me, up):
    out = []
    for nm, w, slot in hud_markers():
        d = float(np.linalg.norm(w - me))
        if not AP_PLANET_MIN < d < AP_PLANET_RANGE:
            continue
        stop = w + up * AP_PLANET_HOVER
        mid = (me + stop) * 0.5 + up * max(AP_ARC[0], AP_ARC[1] * d)
        out.append(dict(name=nm, kind="marker", aim=w, size=60.0, pts=[mid, stop], axis=None, planet=True, slot=slot))
    return out
def aeropull_pick(me, look, cone=None, up=None):
    cone0 = AP_CONE if cone is None else cone
    best = None
    for t in (planet_marker_targets(me, up) if up is not None else aeropull_targets(me)):
        d = t.get("look", t["aim"]) - me
        n = float(np.linalg.norm(d))
        if n < 1.0:
            continue
        ang = math.degrees(math.acos(max(-1.0, min(1.0, float(look @ d) / n))))
        cone = max(cone0, math.degrees(math.atan2(t["size"], n)))
        if ang <= cone:
            # AeroPak: a station / freighter / the Anomaly in your sights wins over the planet behind it
            key_ = (0 if t["kind"] != "planet" else 1, ang)
            if best is None or key_ < best[0]:
                best = (key_, t)
    if best is not None and best[1]["kind"] == "planet":
        return planet_spot(best[1], me, look)
    return best[1] if best else None
def planet_spot(t, me, look):
    """AeroPak: a planet pull goes to the spot under your crosshair (an outpost, a base, anything you point at),
    not the nearest point of the planet. Aimed past the edge, the nearest point of the edge."""
    c = t["aim"] - me
    r = float(t["size"])
    tca = float(look @ c)
    d2 = float(c @ c) - tca * tca
    if tca > 0.0 and d2 <= r * r:
        hit = me + look * (tca - math.sqrt(max(0.0, r * r - d2)))
    else:
        q = me + look * max(0.0, tca) - t["aim"]
        hit = t["aim"] + q / max(1e-6, float(np.linalg.norm(q))) * r
    return spot_target(t, hit)
def spot_target(t, spot):
    n = (spot - t["aim"]) / max(1e-6, float(np.linalg.norm(spot - t["aim"])))
    return dict(t, spot=spot, aim=spot, look=t.get("look", t["aim"]), pts=[spot + n * AP_PLANET_ALT],
                name="that spot on the planet")
# AeroPak: the gravity tool's ground launch: hovering on a planet, hold Cross aimed at the ground to charge, let go
# and you're flung straight up and out of the atmosphere into space flight. Brake (L2 / stick back) stops it.
LAUNCH_ON = True
LAUNCH_LOOK = math.sin(math.radians(40.0))  # aimed at least this far down
LAUNCH_HOVER = 25.0     # m/s: only from a hover
LAUNCH_CHARGE = 0.8     # s held before it's ready
LAUNCH_V0 = 80.0        # m/s off the ground
LAUNCH_ACC = 450.0      # m/s per s
LAUNCH_SPEED = 1600.0   # m/s at most
LAUNCH_MAX_T = 30.0     # s: gives up if space never comes
TURN_BLEED_K = 0.06      # AeroPak: 1/s of speed lost at a full-rate turn (0 = off)
TURN_BLEED_FREE = 25.0   # deg/s of turning that costs nothing
TURN_BLEED_FULL = 70.0   # deg/s where the bleed is full
TURN_BLEED_FROM = 40.0   # m/s: slower than this, no bleed
ARRIVAL_CONE = math.cos(math.radians(25.0))
ARRIVAL_MIN_SPEED = 50.0
def arrival(v):
    """AeroPak: (seconds, surface distance) to the planet or station ahead along v, or (-1, -1).
    Ahead = within 25 degrees of the flight direction; the nearest such surface wins."""
    try:
        ob = obstacles()
        s = float(np.linalg.norm(v))
        if ob is None or s < ARRIVAL_MIN_SPEED:
            return -1.0, -1.0
        d = v / s
        best = None
        for c, r in ob[1]:
            dc = float(np.linalg.norm(c))
            surf = dc - r
            if surf <= 0.0 or dc <= 0.0:
                continue
            cos_ = float(d @ c) / dc
            if cos_ < ARRIVAL_CONE:
                continue
            if best is None or surf < best[1]:
                best = (surf / (s * cos_), surf)
        return best if best is not None else (-1.0, -1.0)
    except Exception:
        return -1.0, -1.0
def warpfx_share(strength, speed, vp=(0.5, 0.5), dist=-1.0):
    try:
        _WARPFX[0:48] = struct.pack("<6d", time.perf_counter(), strength, speed, vp[0], vp[1], dist)
        _JET[16:24] = struct.pack("<Q", VEL)
    except Exception:
        pass
def pack_screen(now):
    try:
        t_, x_, y_, z_ = struct.unpack_from("<4d", _PACK, 0)
        if not 0.0 <= time.perf_counter() - t_ < 0.3:
            return
        vd_ = viewdir.view_dir(pm, BASE)
        f_, r_, u_ = cam_axes()
        if vd_ is None or f_ is None:
            return
        d_ = np.array([x_, y_, z_]) - np.array(vd_[1])
        z = float(d_ @ f_)
        if z < 0.3:
            return
        tv_ = math.tan(math.radians(0.5 * (BOOM_VFOV + speedfx.extra_fov())))
        asp_ = 16.0 / 9.0
        sx_ = 0.5 + 0.5 * float(d_ @ r_) / z / (tv_ * asp_)
        sy_ = 0.5 - 0.5 * float(d_ @ u_) / z / tv_
        if 0.0 < sx_ < 1.0 and 0.0 < sy_ < 1.0:
            _WARPFX[64:88] = struct.pack("<3d", time.perf_counter(), sx_, sy_)
            _WARPFX[96:104] = struct.pack("<d", 1.0 / (z * tv_))
    except Exception:
        pass
def warpfx_blast(i):
    try:
        _WARPFX[104:120] = struct.pack("<dd", time.perf_counter(), float(i))
    except Exception:
        pass
def warpfx_boom(size):
    try:
        _WARPFX[48:64] = struct.pack("<dd", time.perf_counter(), float(size))
    except Exception:
        pass
def warpfx_start():
    _warpfx_proc[0] = None
    try:
        if not SET.effects.get("warp_effects", True):
            return
        import subprocess
        _warpfx_proc[0] = subprocess.Popen([sys.executable, "-u", str(HERE / "warpfx.py"), str(os.getpid())],
                                           cwd=HERE, creationflags=0x08000000)
        keys._OURS.add(_warpfx_proc[0].pid)
    except Exception as e:
        print(f"warp effects unavailable ({e})", flush=True)
UNIBEAM_TOOL = 5
UNIBEAM_SOUNDS = ("unibeam_start", "unibeam_hum", "unibeam_down")
UNIBEAM_VOLUME = 0.6
UNIBEAM_CUT = 0.08
_unibeam = dict(firing=False, t0=0.0, hum=False)
def unibeam_sound(now, live):
    u_ = _unibeam
    firing = False
    if live and arsenal.state.weapon:
        try:
            firing = (struct.unpack("<i", pm.read_bytes(arsenal.state.weapon + WEAPON_SEL, 4))[0] == UNIBEAM_TOOL
                      and fire_held())
        except Exception:
            firing = False
    if firing and not u_["firing"]:
        audio.track_stop("unibeam_down")
        audio.track_play("unibeam_start", 0.0, volume=UNIBEAM_VOLUME)
        audio.track_play("unibeam_hum", 0.0, loop=True, volume=UNIBEAM_VOLUME)
        u_.update(firing=True, t0=now, hum=True)
    elif not firing and u_["firing"]:
        audio.track_stop("unibeam_start", UNIBEAM_CUT)
        audio.track_stop("unibeam_hum", UNIBEAM_CUT)
        audio.track_play("unibeam_down", 0.0, volume=1.0)
        u_.update(firing=False, hum=False)
WRIST_TOOL = 3
WRIST_SOUNDS = ("wristlaser_charge", "wristlaser_hold", "wristlaser_shot", "wristlaser_extra",
                "wristlaser_wub")
WRIST_WUB_VOLUME = 0.85
WRIST_CHARGE_LEN = 3.50
WRIST_HOLD_IN = 0.02
WRIST_CUT = 0.05
_wrist = dict(held=False, t0=0.0, hold=False)
def wrist_sound(now, live):
    w_ = _wrist
    held = tool = False
    if live and arsenal.state.weapon:
        try:
            tool = struct.unpack("<i", pm.read_bytes(arsenal.state.weapon + WEAPON_SEL, 4))[0] == WRIST_TOOL
            held = tool and fire_held()
        except Exception:
            held = tool = False
    if held and not w_["held"]:
        audio.track_stop("wristlaser_hold")
        audio.track_play("wristlaser_charge", 0.0, volume=1.0)
        w_.update(held=True, t0=now, hold=False)
    elif held and not w_["hold"] and now - w_["t0"] >= WRIST_CHARGE_LEN - WRIST_HOLD_IN:
        audio.track_play("wristlaser_hold", 0.0, loop=True, volume=1.0, fade=WRIST_HOLD_IN)
        w_["hold"] = True
    elif not held and w_["held"]:
        audio.track_stop("wristlaser_charge", WRIST_CUT)
        audio.track_stop("wristlaser_hold", WRIST_CUT)
        if tool:
            audio.track_play("wristlaser_shot", 0.0, volume=1.0)
            audio.track_play("wristlaser_extra", 0.0, volume=1.0)
            audio.track_play("wristlaser_wub", 0.0, volume=WRIST_WUB_VOLUME)
        w_.update(held=False, hold=False)
def jet_signals():
    try:
        return struct.unpack("<2d", _JET[0:16])
    except Exception:
        return 0.0, 0.0
def in_anomaly(p_, te_=None):
    b_ = PULL_INSIDE_BOX
    if p_ is None or not (b_[0][0] < p_[0] < b_[0][1] and b_[1][0] < p_[1] < b_[1][1] and b_[2][0] < p_[2] < b_[2][1]):
        return False
    return te_ is None or float(np.linalg.norm(np.asarray(p_) - np.asarray(te_))) > PULL_NEAR_TE
def _centre(radial):
    c_ = -radial * PULL_CENTER
    n_ = float(np.linalg.norm(c_))
    return c_ * (PULL_CENTER_MAX / n_) if n_ > PULL_CENTER_MAX else c_
_ROLL = mmap.mmap(-1, 64, tagname="IronManFlightRoll")
def roll_share(rate, axis):
    now_ = time.perf_counter()
    a_ = (0.0, 0.0, 0.0) if axis is None else tuple(float(x) for x in axis)
    try:
        _ROLL[0:40] = struct.pack("<5d", now_, float(rate), *a_)
        ack_ = struct.unpack_from("<d", _ROLL, 40)[0]
    except Exception:
        return False
    return now_ - ack_ < 0.3
def warp_to(world, offset, vel, look):
    n_ = (struct.unpack_from("<I", _WARP, 0)[0] + 1) & 0xFFFFFFFF
    _WARP[8:104] = struct.pack("<12d", *world, *offset, *vel, *look)
    _WARP[0:4] = struct.pack("<I", n_)
    return n_
def warp_done(n_):
    return struct.unpack_from("<I", _WARP, 4)[0] == n_
_STATION = mmap.mmap(-1, 192, tagname="IronManFlightStation")
def station():
    try:
        v_ = struct.unpack("<19d", _STATION[0:152])
    except Exception:
        return None
    if time.perf_counter() - v_[0] > 1.5:
        return None
    return (np.array(v_[1:4]), np.array(v_[4:13]).reshape(3, 3), np.array(v_[13:16]), np.array(v_[16:19]))
_FREIGHTER = mmap.mmap(-1, 192, tagname="IronManFlightFreighter")
def cruise_cap(level):
    lv_ = max(0.0, min(1.0, level)) * len(CRUISE_TIERS)
    i_ = min(len(CRUISE_TIERS) - 1, int(lv_))
    lo_, hi_ = CRUISE_TIERS[i_]
    return lo_ * (hi_ / lo_) ** (lv_ - i_)
def cruise_fill_rate(level):
    n_ = len(CRUISE_TIERS)
    seg_ = min(n_ - 1, int(level * n_ + 1e-9))
    return 1.0 / n_ / CRUISE_SEG_FILL[seg_]
def cruise_mark(level):
    n_ = len(CRUISE_TIERS)
    return min(n_, int(level * n_ + 1e-9))
def cruise_tier(level):
    if level <= 0.0:
        return 0
    return min(len(CRUISE_TIERS), int(level * len(CRUISE_TIERS) + 1e-9) + 1)
def cruise_level_step(lvl, rate, dt, now, lock):
    if rate == 0:
        return lvl, lock
    d_ = 1 if rate > 0 else -1
    n_ = len(CRUISE_TIERS)
    if lock is not None and lock[1] == d_ and now < lock[0]:
        return lvl, lock
    l2 = max(0.0, min(1.0, lvl + rate * dt))
    for j_ in range(1, n_):
        b_ = j_ / n_
        if (lvl < b_ <= l2) or (lvl > b_ >= l2):
            return b_, (now + CRUISE_DETENT, d_)
    return l2, lock
def ip_auto_origin(now, level):
    return now + IP_AUDIO_LATENCY - max(0.0, level) * len(CRUISE_TIERS) * IP_CHARGE_TIME
def ip_hum_volume(rate):
    return IP_HUM_VOLUME * max(0.25, rate) ** IP_HUM_LOUD_K
def ip_hum_rate(level):
    x_ = max(0.0, min(1.0, level)) * len(CRUISE_TIERS) - 1.0
    if x_ <= 0.0:
        return IP_HUM_PITCH[0]
    lo_, hi_, u_ = (IP_HUM_PITCH[0], IP_HUM_PITCH[1], x_) if x_ <= 1.0 else (IP_HUM_PITCH[1], IP_HUM_PITCH[2], x_ - 1.0)
    return lo_ * (hi_ / lo_) ** min(1.0, u_)
def ip_auto_level(now, origin):
    return min(1.0, max(0.0, (now - origin) / IP_CHARGE_TIME)) / len(CRUISE_TIERS)
def throttle_speed(t):
    if t < 0:
        return THROTTLE_REVERSE_SPEED
    return MIN_SPEED + (MAX_SPEED - MIN_SPEED) * min(1.0, t) ** THROTTLE_CURVE
def throttle_for(speed):
    """AeroPak: the throttle position that flies at this speed (the inverse of throttle_speed)."""
    if MAX_SPEED <= MIN_SPEED:
        return 1.0
    x = (float(speed) - MIN_SPEED) / (MAX_SPEED - MIN_SPEED)
    return max(0.01, min(1.0, max(0.0, x) ** (1.0 / max(1e-3, THROTTLE_CURVE))))
PROFILE_ENVS = ("planet", "space", "water")
def apply_profile(env):
    """AeroPak: the [planet] / [space] / [water] profile's speeds for where you are ([profiles] auto = yes).
    Returns False (and changes nothing) when profiles are off."""
    global MIN_SPEED, MAX_SPEED, AFTERBURNER, THROTTLE_UP, WATER_MAX_SPEED
    if not SET.profiles.get("auto", True) or env not in PROFILE_ENVS:
        return False
    global CUR_ENV
    CUR_ENV = env
    p = getattr(SET, env)
    MAX_SPEED = float(p["top_speed"])
    AFTERBURNER = float(p["boost"])
    if SHIP_FEEL and env in SHIP_SPEEDS:  # AeroPak: the ship's speeds (m/s -> throttle units)
        mps_ = THRUST_FWD / 18.0 / (SPACE_DRAG_THRUST if env == "space" else DRAG_THRUST)
        MAX_SPEED = SHIP_SPEEDS[env][0] / mps_
        AFTERBURNER = SHIP_SPEEDS[env][1] / SHIP_SPEEDS[env][0]
    MIN_SPEED = min(float(SET.flight["min_speed"]), MAX_SPEED * 0.5)
    THROTTLE_UP = float(p["acceleration"])
    if env == "water":
        WATER_MAX_SPEED = MAX_SPEED
    return True
def coast_time(env):
    """AeroPak: seconds the throttle takes from full back to a hover with the accelerator let go (0 = never)."""
    if env == "space" or not SET.profiles.get("auto", True):
        return 0.0
    return float(getattr(SET, env).get("coast_time", 0.0))
def throttle_step(t, fin, dt, now, lock):
    if fin > 0:
        return min(1.0, t + fin * dt / THROTTLE_UP), None, False
    if fin < 0:
        if t > 0.0:
            t2 = t + fin * dt / THROTTLE_DOWN
            if t2 <= 0.0:
                return 0.0, now + THROTTLE_DETENT, False
            return t2, lock, False
        if lock is not None and now < lock:
            return 0.0, lock, False
        return 0.0, lock, True
    return t, lock, False
def freighter():
    try:
        v_ = struct.unpack("<19d", _FREIGHTER[0:152])
    except Exception:
        return None
    if time.perf_counter() - v_[0] > 1.5 or v_[15] < 1:
        return None
    return (np.array(v_[1:4]), np.array(v_[4:13]).reshape(3, 3), v_[13], v_[14], list(v_[16:16 + int(min(3, v_[15]))]))
def freighter_hop(l_, vl_, dz_, dy_, xs_):
    door_ = min(xs_, key=lambda x_: abs(l_[0] - x_))
    if abs(l_[0] - door_) > FR_DOOR_HALF[0] or abs(l_[1] - dy_) > FR_DOOR_HALF[1]:
        return None
    wall_ = dz_ + FR_WALL
    if wall_ - FR_CATCH < l_[2] < wall_ + 0.5 and vl_[2] > FR_MIN_SPEED:
        return wall_ + FR_HOP
    if wall_ - 0.5 < l_[2] < wall_ + FR_CATCH and vl_[2] < -FR_MIN_SPEED:
        return wall_ - FR_HOP
    return None
def dock_tunnel():
    try:
        t_, *v_ = struct.unpack("<7d", _NAV[48:104])
    except Exception:
        return None
    return (np.array(v_[0:3]), np.array(v_[3:6])) if time.perf_counter() - t_ < 1.5 else None
_GAME = mmap.mmap(-1, 16, tagname="IronManFlightGame")
def game_component():
    try:
        return struct.unpack_from("<Q", _GAME, 8)[0]
    except Exception:
        return 0
class CrawlWatch:
    JUMP = (1.5, 3.5)
    NEED = 4
    def __init__(self):
        self.last, self.jumps, self.fixed_t, self.busy = 0.0, [], -1e9, False
    def step(self, now, fg, menu_up):
        try:
            t = struct.unpack_from("<d", _GAME, 0)[0]
        except Exception:
            return False
        if t <= 0.0 or t == self.last:
            return False
        gap, self.last = t - self.last, t
        if not fg or menu_up or not (self.JUMP[0] <= gap <= self.JUMP[1]):
            self.jumps = []
            return False
        self.jumps.append(gap)
        if len(self.jumps) >= self.NEED and now - self.fixed_t > 60.0 and not self.busy:
            self.jumps, self.fixed_t, self.busy = [], now, True
            import threading
            threading.Thread(target=self._wake, daemon=True, name="crawl-fix").start()
            return True
        return False
    def _wake(self):
        try:
            u_ = ctypes.windll.user32
            hw_ = keys.game_window()
            u_.ShowWindow(hw_, 6)
            time.sleep(1.5)
            u_.ShowWindow(hw_, 9)
            keys.focus()
        except BaseException:
            pass
        finally:
            self.busy = False
def game_stalled(now):
    try:
        t = struct.unpack_from("<d", _GAME, 0)[0]
    except Exception:
        return False
    return t > 0.0 and now - t > 0.3
_HUD = mmap.mmap(-1, 128, tagname="IronManFlightHUD")
_ARMS = mmap.mmap(-1, 64, tagname="IronManFlightArms2")
_ARMS_FMT = "<dQI6f"
_HUD_FMT = "<dIddddIdddddId"
_hud_proc = [None]
_HUD_BOOT = [0, 0.0, 0.0]
def hud(flying, burning=False, fuel=1.0, locked=False, charge=1.0, sonic=0.0, speed=0.0, right=False, brake=False,
        cruising=False, build=-1.0, throttle=0.0, cruise_level=0.0, shock_n=0, shock_size=1.0, gated=False,
        refused=False, eta=-1.0, eta_dist=-1.0):
    try:
        _HUD[:struct.calcsize(_HUD_FMT)] = struct.pack(
            _HUD_FMT, time.perf_counter(), (1 if flying else 0) | (2 if burning else 0) | (4 if locked else 0)
            | (8 if sonic > 0 else 0) | (16 if right else 0) | (32 if brake else 0)
            | (64 if arsenal.state.on else 0) | (128 if cruising else 0)
            | (256 if charge < SONIC_TAP and build < 0 else 0)
            | (1024 if gated else 0) | (2048 if refused else 0), fuel, charge, sonic, speed,
            *_HUD_BOOT, build, throttle, cruise_level, shock_n & 0xFFFFFFFF, shock_size)
        _HUD[104:120] = struct.pack("<dd", eta, eta_dist)  # AeroPak: time to arrival
    except Exception:
        pass
def hud_start():
    _hud_proc[0] = None
    try:
        import subprocess
        _hud_proc[0] = subprocess.Popen([sys.executable, "-u", str(HERE / "hud.py"), str(os.getpid())],
                                        cwd=HERE, creationflags=0x08000000)
        keys._OURS.add(_hud_proc[0].pid)
    except Exception as e:
        print(f"HUD unavailable ({e})", flush=True)
def sfx(name):
    rumble = {"flight_on": (0.5, 0.2, 0.18), "flight_off": (0.3, 0.0, 0.12),
              "afterburner_on": (0.9, 0.6, 0.3)}.get(name)
    if rumble:
        PAD.buzz(*rumble)
    audio.play(name)
_SFX_HAVE = {}
def sfx_any(*names):
    for n_ in names:
        if n_ not in _SFX_HAVE:
            _SFX_HAVE[n_] = (HERE / "sounds" / f"{n_}.wav").exists()
        if _SFX_HAVE[n_]:
            sfx(n_)
            return n_
    return None
cue = audio.cue
def status(text, cue_name=None):
    print(text, flush=True)
    try:
        CTRL.line(text)
    except Exception:
        pass
    audio.title(text)
    if cue_name:
        cue(cue_name)
_KEY_ACTIONS = (("W", "forward"), ("S", "back"), ("A", "left"), ("D", "right"), ("R", "climb"), ("F", "descend"),
                ("SHIFT", "afterburner"), ("F8", "fly_toggle"), ("PGUP", "faster"), ("PGDN", "slower"),
                ("END", "quit"))
def rebuild_keymap(S):
    km_ = {VK[n]: S.vk(a) for n, a in _KEY_ACTIONS}
    KEYMAP.clear()
    KEYMAP.update({d: b for d, b in km_.items() if b and b != d})
    VK["ARM"] = S.vk("arm_toggle") or 0x07
    VK["ARSENAL"] = S.vk("arsenal_toggle") or 0x07
    VK["PANEL"] = S.vk("panel") or 0x07
    share_keymap()
def apply_fx_settings(S):
    try:
        cm_ = S.camera
        if hasattr(speedfx, "set_effects"):
            speedfx.set_effects(bool(cm_["speed_effects"]))
        if hasattr(speedfx, "set_blur"):
            speedfx.set_blur(bool(cm_["motion_blur"]))
        if hasattr(speedfx, "set_strength"):
            speedfx.set_strength(float(cm_.get("effects_strength", 1.0)))
        speedfx._fx.punch_on = (bool(cm_["speed_effects"]) and bool(cm_.get("camera_kicks", True))
                                and str(S.effects.get("style", "minimal")).lower() != "minimal")
    except Exception as e_:
        print(f"speed effects settings: {e_!r}", flush=True)
def share_keymap():
    try:
        vks = [KEYMAP.get(VK[n], 0) for n in ("W", "A", "S", "D", "R", "F")]
        flags = 1
        _SHM[120:128] = bytes([v & 0xFF for v in vks] + [flags, int(round(SET.flight["double_tap_window"] * 100))])
    except Exception:
        pass
class ShoulderCam:
    CAMS = (
        (O.cam(0x5043ECC), 0.4),
        (O.cam(0x50440EC), 0.55),
        (O.cam(0x50441FC), 0.65),
        (O.cam(0x504430C), 0.65),
        (O.cam(0x504441C), 0.8),
        (O.cam(0x504452C), 0.6),
        (O.cam(0x504463C), 0.7),
        (O.cam(0x504474C), 0.8),
        (O.cam(0x504485C), 0.2),
        (O.cam(0x504496C), 0.8),
        (O.cam(0x5044A7C), 1.0),
        (O.cam(0x5044C9C), 0.8),
        (O.cam(0x5044DAC), 0.6),
        (O.cam(0x5044EBC), 0.65),
        (O.cam(0x5044FCC), 0.4),
        (O.cam(0x504551C), 0.6),
        (O.cam(0x504562C), 0.8),
        (O.cam(0x504573C), 0.6),
        (O.cam(0x504584C), 0.4),
        (O.cam(0x504595C), 0.2),
        (O.cam(0x5045A6C), 1.5),
        (O.cam(0x5045B7C), 1.0),
        (O.cam(0x5045C8C), 0.4),
        (O.cam(0x5045D9C), 0.55),
        (O.cam(0x5045EAC), 0.8),
        (O.cam(0x5045FBC), 0.7),
        (O.cam(0x50460CC), 0.55),
        (O.cam(0x50461DC), 0.7),
        (O.cam(0x50463FC), 0.55),
    )
    DATA_PTR = O.DATA_PTR
    CAM_OBJ = O.layout("flight_planet.CAM_OBJ", 0x92ECC0)  # guarded by the CAM_VTABLE check
    CAM_VTABLE = O.rva("flight_planet.CAM_VTABLE")
    RETARGET = O.layout("flight_planet.RETARGET", 0x81C)
    def __init__(self):
        self.addrs, self.side = [], 1.0
        try:
            import pymem.process
            self.base = pymem.process.module_from_name(pm.process_handle, "NMS.exe").lpBaseOfDll
            addrs = [self.base + rva for rva, _ in self.CAMS]
            vals = [pm.read_float(a) for a in addrs]
            # AeroPak: the addresses come from offsets.json now, so a few cameras changed by other mods
            # (e.g. AeroSkimJetpack zeroes CharacterRocketBootsCam) no longer disable the feature. Each
            # camera keeps its current magnitude when mirrored, so those mods' values survive.
            same = sum(abs(abs(v) - abs(d)) < 1e-3 for v, (_, d) in zip(vals, self.CAMS))
            if same >= len(self.CAMS) - 3 and all(math.isfinite(v) and abs(v) < 10.0 for v in vals):
                self.addrs = addrs
                self.mags = [abs(v) for v in vals]
                self.side = 1.0 if vals[-1] * self.CAMS[-1][1] >= 0 else -1.0
                if same < len(self.CAMS):
                    print(f"shoulder camera: {len(self.CAMS) - same} camera(s) changed by another mod; kept as they are",
                          flush=True)
        except Exception:
            pass
    def ok(self):
        return bool(self.addrs)
    def _nudge(self):
        try:
            data = pm.read_ulonglong(self.base + self.DATA_PTR)
            cam = data + self.CAM_OBJ
            if data and pm.read_ulonglong(cam) == self.base + self.CAM_VTABLE:
                b = pm.read_uchar(cam + self.RETARGET)
                pm.write_uchar(cam + self.RETARGET, b ^ 1)
        except Exception:
            pass
    def set(self, side):
        if self.addrs:
            self.side = side
            for a, m in zip(self.addrs, self.mags):
                pm.write_float(a, m * side)
            self._nudge()
    def swap(self, now=None):
        self.set(-self.side)
    def update(self, now):
        pass
BODY_STALE = [cfg.get("verified") is False]
def addresses_ok():
    if BODY_STALE[0]:
        return False
    if BODY is None:
        return False
    from locate import still_valid
    return still_valid(BODY, VEL)
def character_ok():
    for _ in range(4):
        if addresses_ok():
            return True
        time.sleep(0.25)
    return relocate()
DECK_MSG = ("on a Corvette deck: Iron Man mode stays off there (the deck moves you in the ship's own frame). "
            "Step off it and double-tap Space")
def ctl_busy(text=None):
    try:
        CTRL.publish(flags=int(CTRL.tel.get("flags", 0)) | _control.FL["busy"])
        if text:
            CTRL.line(text)
    except Exception:
        pass
def relocate():
    import locate
    ctl_busy("re-finding your character ...")
    print("re-finding your character...", flush=True)
    keys.release("SPACE")
    time.sleep(0.6)
    obj, vel, _ = locate.locate(log=lambda m: print(m, flush=True) if SET.debug["verbose"] else None)
    if vel is None:
        return False
    adopt(obj, vel)
    return True
def adopt(obj, vel):
    global VEL, BODY
    BODY, VEL = obj, vel
    BODY_STALE[0] = False
    try:
        c = json.loads(CONFIG.read_text()) if CONFIG.exists() else {}
        c.update(body=f"{obj:X}", vel=f"{vel:X}", verified=True)
        CONFIG.write_text(json.dumps(c, indent=2))
    except (OSError, ValueError):
        pass
STUB_HOLD = math.sin(math.radians(25))
CAM_RATE_MAX = math.radians(1500)
def within(a, b, ang):
    return ang >= math.pi or float(np.dot(a, b)) > math.cos(ang)
class Steer:
    def __init__(self, up, pitch_steers=True):
        self.up = unit(np.asarray(up, dtype=np.float64))
        self.pitch_steers = pitch_steers
        self.head, self.head_known = None, False
        self.pitch = 0.0
        self.view, self.view_t = None, 0.0
        self.cand, self.cand_since, self.cand_t = None, 0.0, 0.0
        self.yaw_sign = 1.0
        self.stick_was = False
    def set_up(self, up):
        self.up = unit(np.asarray(up, dtype=np.float64))
        if self.head is not None:
            self.head = flat(self.head, self.up)
            if self.head is None:
                self.head, self.head_known = any_flat(self.up), False
    def _accept(self, view, now):
        view = clean_unit(view)
        if view is None:
            return self.view
        if self.view is None or within(view, self.view, SNAP_ANGLE + CAM_RATE_MAX * (now - self.view_t)):
            self.view, self.view_t, self.cand = view, now, None
        elif self.cand is None or not within(view, self.cand, SNAP_ANGLE / 3 + CAM_RATE_MAX * (now - self.cand_t)):
            self.cand, self.cand_since, self.cand_t = view, now, now
        else:
            self.cand, self.cand_t = view, now
            if now - self.cand_since >= SNAP_CONFIRM:
                self.view, self.view_t, self.cand = view, now, None
        return self.view
    def update(self, dt, view, now, true_view=True, stick=None):
        up = self.up
        hold = HEAD_HOLD if true_view else STUB_HOLD
        view = self._accept(view, now)
        if stick is not None and (self.head is not None or view is not None):
            # AeroPak: ship-style steering: the left stick turns the heading and tilts the nose; the camera
            # (the right stick) only looks around and swings back behind you
            if self.head is None:
                self.head = flat(view, up) if flat(view, up) is not None else any_flat(up)
                self.pitch = 0.0
            self.head_known = True
            yaw_, pitch_ = stick
            # AeroPak 2026-12-08: ship-style: eased turn rate (gentler with speed); the stick's up / down tips the nose
            spd_s = getattr(self, "speed", 0.0)
            self.yaw_rate = getattr(self, "yaw_rate", 0.0)
            want_y = yaw_ * min(STEER_YAW_RATE, turn_cap(spd_s))
            tc_y = turn_ease(spd_s) if abs(want_y) > abs(self.yaw_rate) and want_y * self.yaw_rate >= 0 else HEAD_RATE_STOP
            self.yaw_rate += (want_y - self.yaw_rate) * ease(dt, tc_y)
            a_ = self.yaw_rate * dt
            self.head = unit(self.head * math.cos(a_) + np.cross(self.head, up) * math.sin(a_))
            if STICK_PITCH:
                self.pitch_rate = getattr(self, "pitch_rate", 0.0)
                want_p = pitch_ * min(STEER_PITCH_RATE, turn_cap(spd_s))
                tc_p = turn_ease(spd_s) if abs(want_p) > abs(self.pitch_rate) and want_p * self.pitch_rate >= 0 else HEAD_RATE_STOP
                self.pitch_rate += (want_p - self.pitch_rate) * ease(dt, tc_p)
                self.pitch = max(-PITCH_LIMIT, min(PITCH_LIMIT, self.pitch + self.pitch_rate * dt))
            elif view is not None and true_view:
                # the nose follows the camera's tilt (the right stick), as in camera flight
                d_ = float(np.clip(np.dot(view, up), -1.0, 1.0))
                pt_ = max(-PITCH_LIMIT, min(PITCH_LIMIT, math.atan2(d_, math.sqrt(max(0.0, 1.0 - d_ * d_)))))
                gap_ = (pt_ - self.pitch) * ease(dt, CAM_SMOOTH)
                self.pitch += max(-PITCH_RATE_MAX * dt, min(PITCH_RATE_MAX * dt, gap_))
            head = flat(self.head, up)
            self.head = head if head is not None else any_flat(up)
            # AeroPak 2026-12-13: the stick's pitch is used as is: dead_zone() is for camera-led flight (a small camera
            # tilt stays level) and made the first 12 deg of stick pitch do nothing, then jump
            head, p = self.head, self.pitch
            self.stick_was = True
            return (head * math.cos(p) + up * math.sin(p), np.cross(head, up), up * math.cos(p) - head * math.sin(p))
        if self.stick_was:
            self.stick_was, self.head_known = False, False  # back on the camera: pick its heading up again
        if view is not None:
            d = float(np.clip(np.dot(view, up), -1.0, 1.0))
            s = math.sqrt(max(0.0, 1.0 - d * d))
            h = flat(view, up)
            if h is not None and s > hold and not self.head_known:
                self.head, self.head_known = h, True
            elif h is not None and self.head_known:
                x = min(max((s - hold) / max(min(hold, 0.08), 1e-6), 0.0), 1.0)
                err = yaw_about(self.head, h, up)
                if abs(err) > math.pi - 0.05 and math.copysign(1.0, err) != self.yaw_sign:
                    err = self.yaw_sign * (2 * math.pi - abs(err))
                if SHIP_FEEL and dt > 1e-4:
                    # AeroPak: a damped turn rate (eases in and out), capped at the fighter's turn rate
                    spd_ = getattr(self, "speed", 0.0)
                    cap_ = min(YAW_RATE_MAX, turn_cap(spd_))
                    want_r = err * ease(dt, HEAD_SMOOTH) * x * x * (3 - 2 * x) / dt
                    want_r = max(-cap_, min(cap_, want_r))
                    self.yaw_rate = getattr(self, "yaw_rate", 0.0)
                    up_ = abs(want_r) > abs(self.yaw_rate) and want_r * self.yaw_rate >= 0.0
                    self.yaw_rate += (want_r - self.yaw_rate) * ease(dt, turn_ease(spd_) if up_ else HEAD_RATE_STOP)
                    step = self.yaw_rate * dt
                    if step * err < 0.0 or abs(step) > abs(err):
                        step = err if step * err > 0.0 else 0.0
                        self.yaw_rate = step / dt
                else:
                    step = err * ease(dt, CAM_SMOOTH) * x * x * (3 - 2 * x)
                    step = max(-YAW_RATE_MAX * dt, min(YAW_RATE_MAX * dt, step))
                if abs(step) > 1e-6:
                    self.yaw_sign = math.copysign(1.0, step)
                self.head = turn_about(self.head, step, up)
            pt = max(-PITCH_LIMIT, min(PITCH_LIMIT, math.atan2(d, s))) if true_view else 0.0
            if SHIP_FEEL and dt > 1e-4:
                err_p = pt - self.pitch
                spd_ = getattr(self, "speed", 0.0)
                cap_ = min(PITCH_RATE_MAX, turn_cap(spd_) * 0.85)
                want_r = max(-cap_, min(cap_, err_p * ease(dt, HEAD_SMOOTH) / dt))
                self.pitch_rate = getattr(self, "pitch_rate", 0.0)
                up_ = abs(want_r) > abs(self.pitch_rate) and want_r * self.pitch_rate >= 0.0
                self.pitch_rate += (want_r - self.pitch_rate) * ease(dt, turn_ease(spd_) if up_ else HEAD_RATE_STOP)
                gap = self.pitch_rate * dt
                if gap * err_p < 0.0 or abs(gap) > abs(err_p):
                    gap = err_p if gap * err_p > 0.0 else 0.0
                    self.pitch_rate = gap / dt
                self.pitch += gap
            else:
                gap = (pt - self.pitch) * ease(dt, CAM_SMOOTH)
                self.pitch += max(-PITCH_RATE_MAX * dt, min(PITCH_RATE_MAX * dt, gap))
        if self.head is None:
            if view is None:
                return None, None, None
            self.head = any_flat(up)
        head = flat(self.head, up)
        self.head = head if head is not None else any_flat(up)
        head = self.head
        p = dead_zone(self.pitch) if self.pitch_steers else 0.0
        fwd = head * math.cos(p) + up * math.sin(p)
        right = np.cross(head, up)
        cam_up = up * math.cos(p) - head * math.sin(p)
        return fwd, right, cam_up
def dead_zone(p):
    a = abs(p)
    if a <= LEVEL_DEADZONE:
        return 0.0
    if a < LOOK_PITCH_FULL:
        a = (a - LEVEL_DEADZONE) * LOOK_PITCH_FULL / (LOOK_PITCH_FULL - LEVEL_DEADZONE)
    return math.copysign(min(a, PITCH_LIMIT), p)
class SonicBlast:
    def __init__(self):
        self.meter = 1.0
        self.up_t = -9.0
        self.armed = True
        self.poured = -9.0
        self.fired = -9.0
        self.refused_t = -9.0
        self.chain = 0
        self.rearm = SONIC_REARM
        self.build = None
    def key(self, now, raw):
        if raw:
            fresh, self.armed, self.up_t = self.armed, False, None
            return fresh
        if self.up_t is None:
            self.up_t = now
        if now - self.up_t >= self.rearm:
            self.armed = True
        return False
    def sections(self):
        return int(self.meter * SONIC_SECTIONS + 1e-6)
    def fire(self, now):
        n_ = self.sections()
        if n_ < 1:
            return None
        self.chain = max(1, min(SONIC_SECTIONS, SONIC_SECTIONS + 1 - n_))
        self.meter = max(0.0, self.meter - 1.0 / SONIC_SECTIONS)
        if self.meter < 1e-6:
            self.meter = 0.0
        self.poured = self.fired = now
        return self.chain
    def refuse(self, now):
        self.refused_t = now
    def cancel(self):
        pass
    def refill(self, now, dt):
        if now - self.poured >= SONIC_REFILL_DELAY and self.meter < 1.0:
            self.meter = min(1.0, self.meter + dt / SONIC_REFILL_TIME)
def water_flag(raw, was, now, seen, pos, wpos, up):
    if raw:
        return True
    if not was or now - seen >= WATER_OUT_HOLD:
        return False
    if pos is None or wpos is None or up is None:
        return True
    try:
        return float(np.dot(np.asarray(pos) - np.asarray(wpos), np.asarray(up))) <= WATER_OUT_HEIGHT
    except Exception:
        return True
def surf_update(surf, surf_t, p, now, up):
    p = np.asarray(p, dtype=float)
    if surf is None or now - surf_t > SKIM_FRESH:
        return p.copy(), now
    d = p - surf
    h = float(np.dot(d, up))
    if float(np.linalg.norm(d - up * h)) > SKIM_FAR:
        return p.copy(), now
    return p - up * ((1.0 - SKIM_EMA) * h), now
def skim_vz(h, el):
    if not (SKIM_BAND[0] < h < SKIM_BAND[1]) or not (SKIM_LOOK[0] < el < SKIM_LOOK[1]):
        return None
    return max(-SKIM_MAX, min(SKIM_MAX, SKIM_GAIN * (-SKIM_DEPTH - h)))
class PhysicalKey:
    PHYS_STUCK = 0.5
    PHYS_DEAD = 2.0
    def __init__(self, vk):
        self.vk, self.async_up_t = vk, None
        try:
            import spacetap
            self.tap = spacetap.DoubleTap(window=0.0, vk=vk)
        except Exception:
            self.tap = None
    def seen(self):
        t = self.tap
        return t is not None and (t.physically_down or t.last_release > 0.0)
    def ok(self, now):
        t = self.tap
        if t is None or not getattr(t, "hooked", False):
            return False
        if now - getattr(t, "last_any", 0.0) > self.PHYS_DEAD:
            inj_ = getattr(t, "injected_down", ())
            if any(_gaks(vk_) & 0x8000 and vk_ not in inj_ for vk_ in (0x57, 0x41, 0x53, 0x44, 0x20)):
                return False
        return True
    def down(self, now):
        if self.tap is None or not self.tap.physically_down:
            self.async_up_t = None
            return False
        if _gaks(self.vk) & 0x8000:
            self.async_up_t = None
        elif self.async_up_t is None:
            self.async_up_t = now
        elif now - self.async_up_t > self.PHYS_STUCK:
            self.tap.physically_down, self.async_up_t = False, None
            return False
        return True
def fly_step(v, dt, fwd, right, cam_up, up, fw, st, cl, boost, drag_k=1.0, drags=None, side_level=None):
    if fwd is None:
        fwd, right, cam_up, fw, st = np.zeros(3), np.zeros(3), up, 0, 0
    if CLASSIC:
        want = unit(fwd * fw + right * st + up * cl) * SPEED * boost
        speeding_up = np.linalg.norm(want) > np.linalg.norm(v)
        nv = v + (want - v) * ease(dt, ACCEL_TIME if speeding_up else BRAKE_TIME)
    else:
        k_ = (SPEED / 18.0) * boost
        ks_ = (max(SPEED, side_level) / 18.0) * boost if side_level else k_
        kst_ = ((max(SPEED, HOVER_STRAFE_SPEED) / 18.0) * boost if side_level and fw == 0 else ks_)
        want = fwd * fw * THRUST_FWD * k_ + right * st * THRUST_FWD * kst_ + cam_up * cl * THRUST_UP * ks_
        planar, vert = math.hypot(fw, st), abs(cl)
        if drags is not None:
            drag = drags[0] if planar or vert else drags[1]
        elif planar or vert:
            drag = (DRAG_THRUST * planar + DRAG_THRUST_UP * vert) / (planar + vert)
        else:
            drag = DRAG_COAST
        a0_ = float(np.dot(v, fwd))
        nv = v * math.exp(-drag * drag_k * dt)
        ahead = float(np.dot(nv, fwd))
        if fw < 0 and ahead > 2.0 and drags is None:
            nv = nv + fwd * ahead * (math.exp(-(BRAKE_DRAG - drag) * dt) - 1.0)
        nv = nv + want * dt
        acc_ = SHIP_ACCEL.get(CUR_ENV) if SHIP_FEEL else None
        if not (acc_ and fw > 0):
            _SHIP_PUSH[0] = _SHIP_SHED[0] = 0.0
        if acc_ and fw > 0 and CUR_ENV != "water":
            # AeroPak: ship-style speed along your heading: the same top speed as before (thrust / drag),
            # reached at the ship's thrust with a soft arrival, and extra speed bled off at OverspeedBrake
            vt_ = THRUST_FWD * k_ * fw / max(1e-3, drag * drag_k)
            if a0_ < vt_:
                _SHIP_SHED[0] = 0.0
                full_ = acc_[1] if boost > 1.01 else acc_[0]
                bt_ = SHIP_BOOST_TIME.get(CUR_ENV)
                if bt_ and boost > 1.01:
                    full_ = max(acc_[0], vt_ * (1.0 - 1.0 / boost) / bt_[0])
                _SHIP_PUSH[0] = (min(full_, _SHIP_PUSH[0] + full_ * dt / SHIP_JERK_TIME) if SHIP_JERK_TIME > 0
                                 else full_)
                a1_ = a0_ + min(_SHIP_PUSH[0] * dt, (vt_ - a0_) * ease(dt, SHIP_ARRIVE))
            else:
                _SHIP_PUSH[0] = 0.0
                a1_ = vt_ + (a0_ - vt_) * math.exp(-SHIP_OVERSPEED * drag_k * dt)
                drop_ = SHIP_DROP.get(CUR_ENV)
                bt_ = SHIP_BOOST_TIME.get(CUR_ENV)
                if bt_:
                    # AeroPak: the extra speed goes in the ship's time, however much (the rate set as it starts)
                    _SHIP_SHED[0] = max(_SHIP_SHED[0], 1.0, (a0_ - vt_) / bt_[1])
                    drop_ = _SHIP_SHED[0]
                if drop_:
                    a1_ = min(a1_, max(vt_, a0_ - drop_ * drag_k * dt))
            nv = nv + fwd * (a1_ - float(np.dot(nv, fwd)))
        if side_level and fw == 0 and st:
            sv_ = float(np.dot(nv, right))
            if sv_ * st > HOVER_STRAFE_MAX:
                nv = nv - right * (sv_ - math.copysign(HOVER_STRAFE_MAX, sv_))
        spd = float(np.linalg.norm(nv))
        if fw > 0 and spd > 2.0:
            vd = nv / spd
            ang = math.acos(float(np.clip(np.dot(vd, fwd), -1.0, 1.0)))
            if ang < math.radians(100):
                vd = slerp_toward(vd, fwd, min(ang * ease(dt, 1.0 / TURN_GRIP),
                                               min(CARVE_RATE_MAX, turn_cap(spd) * 1.25) * dt))
                nv = vd * spd
    if not np.isfinite(nv).all():
        nv = v if np.isfinite(v).all() else np.zeros(3)
    return nv, want
_CRUISE_TIERS0 = CRUISE_TIERS
_CRUISE_FAR0 = CRUISE_FAR
_SOUND_GROUPS = {"suit_sounds": ("flight_on", "flight_off", "afterburner_on", "land_hard", "land_soft",
                                 "brake_boom", "suit_online", "power_down", "brake_wub"),
                 "boom_sounds": ("sonic_boom", "sonic_boom_mid", "sonic_burst", "sonic_blast_1", "sonic_blast_2",
                                 "sonic_blast_3", "boom_denied", "ip_boom1", "ip_boom2", "ip_boom3")}
IP_MODE = "mine"
_IP_MUTE = {"mine": (),
            "off": ("ip_stage1", "ip_charge", "ip_hum", "ip_boom1", "ip_boom2", "ip_boom3",
                    "ip_growl",
                    "ip_stage1_rev")}
SONIC_KICK_SCALE = 1.0
RESTART_ONLY = {("flight", "remember_speed"), ("debug", "flight_log"), ("camera", "speed_effects"),
                ("camera", "motion_blur")}
HUD_SETTINGS = {("hud", "hud"), ("hud", "space_map"), ("hud", "shock_waves"), ("cruise", "top_speed_kms")}
def apply_settings(S):
    global MIN_SPEED, MAX_SPEED, START_SPEED, KICK_SPEED, THROTTLE_UP, THROTTLE_DOWN, THROTTLE_CURVE, THROTTLE_DETENT
    global THROTTLE_REVERSE_SPEED, AFTERBURNER, AB_FUEL_TIME, AB_RECHARGE_TIME, DIVE_SPEED, BRAKE_TAP
    global SONIC_BOOST, SONIC_CHARGE_TIME, SONIC_REFILL_TIME, SONIC_KICK_SCALE, CRUISE_SEG_FILL, CRUISE_DRAIN
    global CRUISE_TIERS, CRUISE_MAX, IP_HUM_VOLUME, FLIP_STRAFE, DIVE_LANDS, CAM_CENTER_DELAY, CRUISE_FAR, PILOT_FLAME
    global HOVER_MOVE_SPEED
    f = S.flight
    MIN_SPEED, MAX_SPEED = f["min_speed"], f["max_speed"]
    START_SPEED = f["start_speed"]
    KICK_SPEED = START_SPEED if THROTTLE_MODE else None
    THROTTLE_UP, THROTTLE_DOWN = f["throttle_up_time"], f["throttle_down_time"]
    THROTTLE_CURVE, THROTTLE_DETENT, THROTTLE_REVERSE_SPEED = f["throttle_curve"], f["hover_detent"], f["reverse_speed"]
    AFTERBURNER, AB_FUEL_TIME, AB_RECHARGE_TIME = f["afterburner_power"], f["afterburner_time"], f["afterburner_recharge"]
    DIVE_SPEED, BRAKE_TAP = f["dive_boost"], f["hard_brake_window"]
    FLIP_STRAFE, DIVE_LANDS = f["flip_strafe"], f["dive_lands"]
    PILOT_FLAME = max(0.05, min(1.0, float(f.get("pilot_flame", PILOT_FLAME))))
    HOVER_MOVE_SPEED = max(1.0, min(60.0, float(f.get("hover_move_speed", HOVER_MOVE_SPEED))))
    b = S.boom
    global SB_AUTO, SB_THRESHOLD, SB_HOLD
    SB_AUTO = b.get("mode", "auto") == "auto"
    SB_THRESHOLD, SB_HOLD = float(b.get("threshold", SB_THRESHOLD)), float(b.get("hold_boost", SB_HOLD))
    SONIC_BOOST, SONIC_CHARGE_TIME, SONIC_REFILL_TIME, SONIC_KICK_SCALE = (b["boost"], b["charge_time"],
                                                                          b["refill_time"], b["kick_scale"])
    c = S.cruise
    kms_ = SHIP_PULSE_KMS if SHIP_FEEL else c["top_speed_kms"]  # AeroPak: the ship's pulse speed
    k_ = kms_ * 1000.0 / 200000.0
    CRUISE_TIERS = tuple((lo * k_, hi * k_) for lo, hi in _CRUISE_TIERS0)
    CRUISE_TIERS = ((max(_CRUISE_TIERS0[0][0], CRUISE_TIERS[0][0]), max(CRUISE_START * 1.5, CRUISE_TIERS[0][1])),
                    ) + CRUISE_TIERS[1:]
    CRUISE_MAX = kms_ * 1000.0
    CRUISE_FAR = (_CRUISE_FAR0[0] * k_, _CRUISE_FAR0[1])
    CRUISE_SEG_FILL = (IP_CHARGE_TIME, c["tier_fill_time"], c["tier_fill_time"])
    CRUISE_DRAIN = c["drain_time"]
    CAM_CENTER_DELAY = S.camera["recenter_delay"]
    IP_HUM_VOLUME = S.sound["hum_volume"]
    try:
        audio._state["cues"] = bool(S.sound["cues"])
        audio.muted = {n for g, names in _SOUND_GROUPS.items() if not S.sound[g] for n in names}
    except Exception:
        pass
    global IP_MODE
    IP_MODE = "mine" if S.sound.get("interplanetary", True) else "off"
    try:
        audio.muted = set(audio.muted) | set(_IP_MUTE[IP_MODE])
    except Exception:
        pass
apply_settings(SET)
FOCUS_CMDS = {"fly", "refind", "relight"}
def _settings_diff(a, b):
    out = set()
    for sec in _settings.DEFAULTS:
        for k in _settings.DEFAULTS[sec]:
            if getattr(a, sec).get(k) != getattr(b, sec).get(k):
                out.add((sec, k))
    return out
def _start_panel():
    import subprocess
    exe = Path(sys.executable)
    w = exe.with_name("pythonw.exe")
    try:
        subprocess.Popen([str(w if w.exists() else exe), str(HERE / "control_panel.py")], cwd=HERE,
                         creationflags=0x00000008 | 0x00000200)
        return True
    except Exception as e:
        print(f"couldn't open Suit Control ({e})", flush=True)
        return False
def main():
    global SPEED, SET
    import charstate
    import jetfuel
    def own_slot():
        try:
            with open(HERE / "limbjets_log.txt", "rb") as f_:
                f_.seek(0, 2)
                f_.seek(max(0, f_.tell() - 262144))
                txt = f_.read().decode(errors="replace")
            i = txt.rfind("refresh on 0x")
            if i >= 0:
                a_ = int(txt[i + 11:].split(":")[0], 16) + charstate.OFFSET
                if charstate.alive(a_):
                    return a_
        except Exception:
            pass
        return None
    states = charstate.candidates()
    if own_slot():
        states = [own_slot()]
    def keep_states_fresh():
        import threading
        logf = HERE / "limbjets_log.txt"
        def rebuilds():
            try:
                size = logf.stat().st_size
                if size < pos_[0]:
                    pos_[0], count_[0] = 0, 0
                if size > pos_[0]:
                    with open(logf, "rb") as f_:
                        f_.seek(pos_[0])
                        count_[0] += f_.read().count(b"refresh on ")
                    pos_[0] = size
                return count_[0]
            except OSError:
                return count_[0]
        pos_, count_ = [0], [0]
        def run():
            seen = rebuilds()
            while True:
                time.sleep(2.0)
                n = rebuilds()
                if n == seen and not charstate.any_dead(list(states)):
                    continue
                seen = n
                time.sleep(1.0)
                try:
                    new = [own_slot()] if own_slot() else charstate.candidates()
                except Exception:
                    continue
                if new and set(new) != set(states):
                    states[:] = new
                    print(f"character rebuilt: {len(new)} state slots re-found", flush=True)
        threading.Thread(target=run, daemon=True).start()
    keep_states_fresh()
    tank = jetfuel.locate()
    tank_full = max(jetfuel.read(tank), 1.0) if tank else None
    player = tank - jetfuel.OFFSET if tank else None
    import refind
    refinder = refind.Refinder(player, addresses_ok)
    def view_pitch(up_ref):
        ax_ = viewdir.cam_axes(pm, BASE) if viewdir is not None and BASE is not None else None
        if ax_ is None or up_ref is None:
            return None
        return math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(np.array(ax_[2]), up_ref))))))
    XG = [None, 0.0]
    def game_up():
        if XG[0] is not None and time.perf_counter() < XG[1]:
            return XG[0]
        if player is None:
            return None
        try:
            u = rd(player + 0x320)
        except Exception:
            return None
        return unit(u) if 0.9 < np.linalg.norm(u) < 1.1 else None
    if SET.debug["verbose"]:
        print(f"jetpack tank {'0x%X, full = %.1f s' % (tank, tank_full) if tank else 'not found'}", flush=True)
    elif not tank:
        print("jetpack fuel couldn't be found: while flying, the jetpack may run dry after ~12 s "
              "(restart the launcher if it does)", flush=True)
    my_state, grounded_since, last_blocked = None, None, -1.0
    on, was = False, {}
    next_fill = 0.0
    up, steer, want = None, None, np.zeros(3)
    space, sp_axes = False, (None, None, None)
    roll_v = 0.0
    next_zone, settle_up, relight = 0.0, 0.0, False
    zone_t = (0.0, None)
    zone_dbg_t = 0.0
    space_since = 0.0
    space_cam_t = 0.0
    freeze_cmd = freeze_fh = freeze_look = freeze_face = None
    level_rows = None
    freeze, freeze_next = None, 0.0
    handoff_orig = None
    xrows = None
    xhold = None
    entry_pitch = -ENTRY_PITCH
    center_on = (False, False)
    planet_pitch, space_cam = 0.0, (0.0, 0.0)
    entry_aim, fix_cam, next_fix = None, (0.0, 0.0), 0.0
    cam_angles_until, cam_pitch_in = 0.0, None
    v = np.zeros(3)
    last = time.perf_counter()
    next_log, next_title = 0.0, 0.0
    log = None
    if SET.debug["flight_log"]:
        new_log = not LOG.exists()
        log = LOG.open("a", encoding="utf-8")
        if new_log:
            log.write("time,on,speed_setting,speed,want,climb,boost\n")
    audio.start(HERE / "sounds", volume=SET.sound["sound_volume"], cues=SET.sound["cues"])
    audio.track_open("ip_charge")
    audio.track_open("ip_hum")
    for n_ in UNIBEAM_SOUNDS + WRIST_SOUNDS:
        audio.track_open(n_)
    if IP_GROWL:
        audio.track_open("ip_growl")
    share_keymap()
    if not SET.camera["motion_blur"]:
        speedfx.DIVE, speedfx.BURNER = speedfx.DIVE[:2] + (0.0,), speedfx.BURNER[:2] + (0.0,)
    import collections
    import spacetap
    fall_hist = collections.deque(maxlen=1024)
    armed = True
    next_block = 0.0
    taps = spacetap.DoubleTap(window=SET.flight["double_tap_window"] + 0.05)
    history = collections.deque(maxlen=400)
    next_sample = 0.0
    last_up = None
    def up_between(t0, t1):
        pts = [(t, vv) for t, vv in history if t0 <= t <= t1]
        if len(pts) < 4 or pts[-1][0] - pts[0][0] < 0.06:
            return None
        ts = np.array([p[0] for p in pts])
        vs = np.array([p[1] for p in pts])
        acc = np.polyfit(ts - ts[0], vs, 1)[0]
        vel = vs.mean(axis=0)
        g = np.linalg.norm(acc)
        if 3.0 < g < 40.0 and np.dot(-acc, vel) > 0:
            return -unit(acc)
        if np.linalg.norm(vel) > 2.0:
            return unit(vel)
        return None
    beat = [0]
    def limb_flag(on_):
        beat[0] += 1
        text = f"1 {player:X} {CAM:X} {CAM_SIGN} {beat[0]}" if on_ and player else ("1" if on_ else f"0 {beat[0]}")
        tmp = HERE / "limbjets.flag.tmp"
        for _ in range(20):
            try:
                tmp.write_text(text)
                tmp.replace(HERE / "limbjets.flag")
                return
            except OSError:
                time.sleep(0.005)
    limb_flag(False)
    sys.setswitchinterval(0.0005)
    import gc
    gc.collect()
    gc.freeze()
    if viewdir is None or BASE is None or viewdir.view_dir(pm, BASE) is None:
        print("the game's camera can't be read right now: you'll fly level (aiming up/down won't climb or dive)"
              " until it can", flush=True)
    try:
        import modsguard
        if modsguard.disabled():
            print("WARNING: the game has all mods switched off (it does that after a crash) -- no hand / foot "
                  "jets or poses this session. Quit the game; starting it from Steam switches them back on "
                  "(modsguard.py), or set DisableAllMods to false in its GCMODSETTINGS.MXML", flush=True)
    except Exception:
        pass
    seeded = False
    try:
        c_ = json.loads(CONFIG.read_text())
        if c_.get("cands") and time.time() - float(c_.get("cands_t", 0)) < 1800:
            seeded = refinder.seed([(int(o, 16), int(va, 16)) for o, va in c_["cands"]])
    except (OSError, ValueError, TypeError):
        pass
    if not addresses_ok():
        try:
            import lookup
            b_, v_ = lookup.body(pm)
            if b_:
                adopt(b_, v_)
        except Exception:
            pass
    startup = refind.Startup(refinder, known=addresses_ok(), seeded=seeded)
    try:
        import lookup
        wvt_ = lookup.vtable(pm, "cGcPlayerWeapon")
        if lookup.weapon(pm):
            arsenal.state.weapon = lookup.weapon(pm)
        try:
            w_ = struct.unpack_from("<Q", _ARMS, 8)[0]
            if w_ and struct.unpack("<Q", pm.read_bytes(w_, 8))[0] == wvt_:
                arsenal.state.weapon = w_
        except Exception:
            pass
        arsenal.start(pm, wvt_)
    except Exception as e:
        print(f"ship arsenal unavailable ({e.__class__.__name__})", flush=True)
    ship_arms, arsenal_note, reload_tap, reload_tries, reload_sel = True, "", 0.0, 0, None
    print("suit starting up (the HUD shows it)" + ("" if addresses_ok() else
          ": take a few steps and it syncs to you -- no jump needed"), flush=True)
    audio.title("starting up")
    if PAD.enabled:
        print(PAD.card(), flush=True)
    def pressed(name):
        now_down = down(name)
        hit = now_down and not was.get(name, False)
        was[name] = now_down if FG[0] else bool(key(VK[name]) & 0x8000)
        return hit
    next_beat, next_check = 0.0, 0.0
    speed_key_t, speed_before = {}, SPEED
    pip_due = None
    burner = False
    burner_on_t = -9.0
    burn_was = False
    burning = False
    ab_fuel, ab_locked, ab_last = 1.0, False, -9.0
    sonic_t = -99.0
    sonic_k = 1.0
    boom = SonicBlast()
    caps_phys = PhysicalKey(0x20)
    pulse_since = [None]
    def caps_key_down(now_):
        """AeroPak: the warp key is the game's pulse drive -- Space held (PULSE_HOLD s, so a double-tap of
        Space to stop flying never charges it), or the pad's warp button. Caps Lock is no longer used."""
        if not FG[0]:
            pulse_since[0] = None
            return False
        kb_ = caps_phys.down(now_) if caps_phys.ok(now_) else kbdown("SPACE")
        if kb_:
            pulse_since[0] = pulse_since[0] or now_
        else:
            pulse_since[0] = None
        return (kb_ and now_ - pulse_since[0] >= PULSE_HOLD) or SONIC_KEY in PAD.keys
    sonic_carry = False
    sb_on, sb_armed = False, True
    entry_brake_until = 0.0
    sonic_fx = 0.0
    ip_boomed = 0
    brake_t, brake_tap = -9.0, -9.0
    sonic = 0.0
    cruise = False
    cruise_lvl = 0.0
    throttle = 0.0
    thr_lock = None
    reversing = False
    shock_seq, shock_k = 0, 1.0
    brake_fx_t = -9.0
    lvl_lock = None
    fin_ = 0.0
    cruise_prev = False
    ip_charge = ip_hum = False
    ip_caps_t = -9.0
    ip_auto = None
    ip_raise_ok = False
    ip_duck_t = None
    ip_growl = False
    ip_hum_rate_now, ip_pitch_t = 1.0, -9.0
    cruise_spd, cruise_end, cruise_out = 0.0, -CRUISE_COOLDOWN, None
    comet_w = 0.0  # AeroPak: the comet trail / camera pull-back weight
    speed_frac = 0.0  # AeroPak: speed / top speed (the hands' stardust reads it)
    ap_sight, ap_sight_t, ap_seen, ap_told = None, 0.0, None, False  # AeroPak: pull target in your sights
    tag_chk = None  # AeroPak: (check time, Tagged markers before) after a beacon presses the game's tag
    appr_t, appr_bodies, appr_say = 0.0, [], None  # AeroPak: approach slowdown
    fly_hold_lock, landing = False, False  # AeroPak: Square down last loop; take-off / landing
    kinetic = False  # AeroPak: the landing in progress is a kinetic one
    ground_ref = None  # AeroPak: sea-level height of the ground where you last took off / landed / are landing
    auto_land = False  # AeroPak: the landing a planet pull ends in: lands you by itself (thrust can't call it off)
    fly_hold_t, ap_beacon, ap_btn_was = None, None, False  # AeroPak: R2 hold start, placed beacon, Cross last loop
    ap, ap_hold_t, ap_say = None, None, 0.0  # AeroPak: AeroPull state, when fire went down, next countdown line
    ap_pending, foot_ap_was = None, False  # AeroPak: an on-foot pull waiting for the take-off; L2 + Cross last loop
    turn_dir = None  # AeroPak: last loop's flight direction (the turn bleed)
    launch, launch_c, launch_bz = None, None, 0.0  # AeroPak: the ground launch: running, charging since, next rumble
    warp_lr = 0.0  # AeroPak: warp speed's rate of change in log space (1/s)
    cruise_fx = 0.0
    cruise_h = None
    cruise_t0 = -9.0
    dock = None
    force_toggle = False
    ctl_next = sts_next = 0.0
    pub_slow_t, mods_off_, pmode_ = 0.0, False, None
    ctl_pending, ctl_track_stop = [], []
    settings_gen, raise_req, panel_launch_t, sts_err = 0, 0, -9.0, False
    panel_flag_t = 0.0
    loop_n_, loop_t0_ = 0, time.perf_counter()
    dock_check = 0.0
    pull = None
    pull_out_check = 0.0
    st_check = 0.0
    fr_hop_until = 0.0
    hud_start()
    warpfx_start()
    dive = False
    water = False
    prof_env = None
    jet_relight = None
    cruise_seen = False
    stale_now, verify_t = False, 0.0
    water_stale_quiet = 0.0
    water_last = -9.0
    water_seen, water_pos = -9.0, None
    surf_pt, surf_t, raw_w_prev = None, -9.0, None
    skim_ok, skimming = True, False
    gskim_until, gskim_t0 = 0.0, 0.0  # AeroPak: ground skim
    verify = None
    verify_miss = 0
    import waterhold
    depth_hold = waterhold.DepthHold()
    hold_pos = None
    jet_repress = None
    idle_since = None
    q_hands_until = 0.0
    g_skip_t = 0.0
    wheel_orig = None
    on_t = -9.0
    unfocused_since = None
    suspended = False
    stalled_was = False
    space_ok_t = 0.0
    end_since, end_told = None, False
    fuel_seen, fuel_dry, fuel_tries = False, 0, 0
    route_seen, route_said = "kb", -99.0
    resume_t = None
    menu_up = False
    fg_since = 0.0
    crawl = CrawlWatch()
    stalled = False
    try:
        n_stale_ = speedfx.reset_stale(pm, BASE)
        if n_stale_:
            print(f"camera: put back {n_stale_} value(s) a stopped flight left behind", flush=True)
    except Exception:
        pass
    shoulder = ShoulderCam()
    if shoulder.ok():
        if lookcam.apply(pm, shoulder.base, shoulder.side):
            print("look-up camera: kept back", flush=True)
        animswap.start(pm)
        speedfx._fx.punch_on = bool(SET.camera["speed_effects"])
        if not SET.camera["speed_effects"] and not hasattr(speedfx, "set_effects"):
            print("speed effects off (settings.ini)", flush=True)
        elif speedfx.start(pm, shoulder.base):
            apply_fx_settings(SET)
            print("speed effects ready (dive / afterburner: camera eases back, wider view, motion blur)"
                  if SET.camera["speed_effects"] else "speed effects off (settings)", flush=True)
        if lookcam.center_delay(pm, shoulder.base, CAM_CENTER_DELAY):
            print(f"camera holds your aim {CAM_CENTER_DELAY:g} s before re-centering", flush=True)
    else:
        print("camera settings not found for this game version: no look-up camera or speed effects", flush=True)
    swim_anims.start(pm)
    if not water_speed.start(pm):
        print("underwater speed limit not found: underwater stays at 19 m/s", flush=True)
    pad_keymap = dict(forward="W", back="S", left="A", right="D", climb=CLIMB, descend=DESCEND,
                      afterburner="SHIFT", faster="PGUP", slower="PGDN", quit="END",
                      sonic_boom=SONIC_KEY, hard_brake="BRAKE")
    game_check = 0.0
    while not _QUIT[0]:
        now = time.perf_counter()
        if now >= game_check:
            game_check = now + 1.0
            code_ = ctypes.c_ulong(0)
            if (ctypes.windll.kernel32.GetExitCodeProcess(ctypes.c_void_p(pm.process_handle), ctypes.byref(code_))
                    and code_.value != 259):
                keys.release_all()
                print("the game closed: flight script stopping", flush=True)
                return
        fg = keys.focused()
        if fg != FG[0]:
            FG[0] = fg
            taps.reset()
            if fg:
                fg_since = now
                space_ok_t = max(space_ok_t, now + 0.1)
                if suspended:
                    suspended = False
                    if on:
                        status("resumed (game focused again)")
        if down("END"):
            end_since = end_since or now
            if now - end_since >= 1.0:
                if on:
                    sfx("flight_off")
                try:
                    CTRL.publish(phase=2)
                except Exception:
                    pass
                break
        else:
            if end_since is not None:
                status("hold End for 1 s to quit the flight script")
            end_since = None
        if now >= ctl_next:
            ctl_next = now + 0.02
            ctl_pending.extend(CTRL.poll(now))
        ctl_quit = None
        for c_ in list(ctl_pending):
            if ((c_["name"] in FOCUS_CMDS or c_["flags"] & _control.F_WAIT_FOCUS)
                    and not (fg and now - fg_since >= 0.4 and not stalled and not menu_up)):
                if now - c_["issued"] > c_["ttl"]:
                    CTRL.ack(c_["seq"], _control.EXPIRED, 0, "the game never came to the front")
                    ctl_pending.remove(c_)
                elif not c_.get("waiting"):
                    c_["waiting"] = True
                    CTRL.ack(c_["seq"], 2, 0, "waiting for the game window")
                continue
            ctl_pending.remove(c_)
            nm_, a_ = c_["name"], c_["a"]
            res_ = (_control.DONE, 0, "")
            try:
                if nm_ == "ping":
                    res_ = (_control.DONE, 0, "pong")
                elif nm_ == "reload":
                    new_ = _settings.load(quiet=True)
                    if getattr(new_, "unreadable", False):
                        CTRL.ack(c_["seq"], _control.FAILED, 0, "settings.ini was busy: try again")
                        continue
                    diff_ = _settings_diff(SET, new_)
                    SET = new_
                    apply_settings(SET)
                    settings_gen += 1
                    try:
                        PAD.cfg = xpad.load_pad_settings()
                        xpad.STICK_DEAD_L, xpad.TRIGGER_DEAD = PAD.cfg["stick_deadzone"], PAD.cfg["trigger_deadzone"]
                    except Exception:
                        pass
                    rebuild_keymap(SET)
                    taps.window = SET.flight["double_tap_window"] + 0.05
                    apply_fx_settings(SET)
                    restart_only_ = set(RESTART_ONLY)
                    if hasattr(speedfx, "set_effects") and hasattr(speedfx, "set_blur"):
                        restart_only_ -= {("camera", "speed_effects"), ("camera", "motion_blur")}
                    if ("sound", "sound_volume") in diff_:
                        if hasattr(audio, "set_volume"):
                            audio.set_volume(SET.sound["sound_volume"])
                        else:
                            restart_only_.add(("sound", "sound_volume"))
                    later_ = sorted(f"{s_}.{k_}" for s_, k_ in diff_ & restart_only_)
                    if ("effects", "warp_effects") in diff_:
                        try:
                            if _warpfx_proc[0] is not None:
                                keys._OURS.discard(_warpfx_proc[0].pid)
                                _warpfx_proc[0].terminate()
                        except Exception:
                            pass
                        warpfx_start()
                    print(f"settings reloaded from Suit Control ({len(diff_)} changed)", flush=True)
                    res_ = (_control.DONE, len(later_), ("restart for: " + ", ".join(later_))[:47] if later_
                            else f"{len(diff_)} applied")
                elif nm_ == "fly":
                    want_ = a_[0]
                    if want_ < 0 or (want_ > 0) != bool(on):
                        force_toggle = True
                elif nm_ == "quit":
                    ctl_quit = 75 if a_[0] >= 1 else 0
                elif nm_ == "refind":
                    if on:
                        res_ = (_control.REFUSED, 0, "land first")
                    else:
                        refinder.forget()
                        res_ = (_control.DONE, 0, "found") if relocate() else (_control.FAILED, 0, "not found")
                elif nm_ == "reset_fx":
                    speedfx.restore()
                    lookcam.center_delay(pm, shoulder.base, FLY_CENTER_DELAY if on else CAM_CENTER_DELAY)
                elif nm_ == "play_sound":
                    if c_["text"] in ("ip_charge", "ip_hum"):
                        audio.track_play(c_["text"], 0.0, volume=1.0 if c_["text"] == "ip_charge" else IP_HUM_VOLUME)
                        ctl_track_stop.append((now + (a_[1] or 3.0), c_["text"]))
                    else:
                        audio.play(c_["text"])
                elif nm_ == "restart_hud":
                    try:
                        if _hud_proc[0] is not None:
                            keys._OURS.discard(_hud_proc[0].pid)
                            _hud_proc[0].terminate()
                    except Exception:
                        pass
                    hud_start()
                elif nm_ == "restart_effects":
                    try:
                        if _warpfx_proc[0] is not None:
                            keys._OURS.discard(_warpfx_proc[0].pid)
                            _warpfx_proc[0].terminate()
                    except Exception:
                        pass
                    warpfx_start()
                elif nm_ == "relight":
                    if on:
                        resume_t = now
                        res_ = (_control.DONE, 0, "jets relit")
                    else:
                        res_ = (_control.REFUSED, 0, "not flying")
                elif nm_ == "refill":
                    ab_fuel, ab_locked, boom.meter = 1.0, False, 1.0
                else:
                    res_ = (_control.REFUSED, 0, f"unknown command {c_['cmd']}")
            except Exception as e_:
                res_ = (_control.FAILED, 0, f"{e_.__class__.__name__}: {e_}"[:47])
            if res_ is not None:
                CTRL.ack(c_["seq"], *res_)
        for t_, n_ in list(ctl_track_stop):
            if now >= t_:
                audio.track_stop(n_, 0.5)
                ctl_track_stop.remove((t_, n_))
        if ctl_quit is not None:
            if on:
                sfx("flight_off")
            EXIT_CODE[0] = ctl_quit
            print("quit from Suit Control" + (" (restarting)" if ctl_quit == 75 else ""), flush=True)
            try:
                CTRL.publish(phase=2)
            except Exception:
                pass
            break
        panel_q_ = False
        if now >= panel_flag_t:  # AeroPak: the quick menu's Suit Control entry (limbjets_core writes the flag)
            panel_flag_t = now + 0.25
            try:
                (HERE / "panel_open.flag").unlink()
                panel_q_ = True
            except OSError:
                pass
        if pressed("PANEL") or panel_q_:
            pid_, alive_, _ = CTRL.panel()
            try:
                hk_ = bool(struct.unpack_from(_control.CTL_BEAT_FMT, CTRL.ctl, _control.CTL_BEAT_OFF)[1] & 4)
            except Exception:
                hk_ = False
            if alive_ and hk_ and not panel_q_:
                pass  # F7: Suit Control's own hotkey shows it
            elif alive_:
                raise_req += 1  # (the quick menu always brings it to the front)
            elif now - panel_launch_t > 3.0:
                panel_launch_t = now
                if _start_panel():
                    status("opening Suit Control")
        if now >= sts_next:
            sts_next = now + 0.1
            try:
                fl_ = ((_control.FL["flying"] if on else 0) | (_control.FL["suspended"] if suspended else 0)
                       | (_control.FL["space"] if space else 0) | (_control.FL["water"] if water else 0)
                       | (_control.FL["cruise"] if cruise else 0) | (_control.FL["dive"] if dive else 0)
                       | (_control.FL["burning"] if burning else 0) | (_control.FL["ab_cooling"] if ab_locked else 0)
                       | (_control.FL["reversing"] if reversing else 0) | (_control.FL["focused"] if fg else 0)
                       | (_control.FL["character_ok"] if addresses_ok() else 0)
                       | (_control.FL["right_shoulder"] if shoulder.ok() and shoulder.side > 0 else 0)
                       | (_control.FL["hud_alive"] if _hud_proc[0] is not None and _hud_proc[0].poll() is None else 0)
                       | (_control.FL["pull"] if pull is not None else 0)
                       | (_control.FL["ship_arms"] if ship_arms else 0)
                       | (_control.FL.get("menu_up", 0) if menu_up else 0))
                try:
                    import locate as locate_p
                    if locate_p.ON_DECK:
                        fl_ |= _control.FL.get("on_deck", 0)
                except Exception:
                    pass
                if now >= pub_slow_t:
                    pub_slow_t = now + 5.0
                    try:
                        import modsguard
                        mods_off_ = bool(modsguard.disabled())
                    except Exception:
                        mods_off_ = False
                    try:
                        pmode_ = charstate.player_mode()
                    except Exception:
                        pmode_ = None
                fl2_ = ((_control.FL2.get("mods_disabled", 0) if mods_off_ else 0)
                        | (_control.FL2.get("no_shoulder", 0) if not shoulder.ok() else 0)
                        | (_control.FL2.get("speedfx_refused", 0) if not getattr(speedfx._fx, "ok", True) else 0))
                gt_ = struct.unpack_from("<d", _GAME, 0)[0]
                if gt_ > 0.0 and now - gt_ < 0.5:
                    fl_ |= _control.FL["mod_live"]
                loop_hz_ = loop_n_ / max(1e-3, now - loop_t0_)
                loop_n_, loop_t0_ = 0, now
                CTRL.publish(flags=fl_, startup_stage=startup.state, startup_progress=startup.progress,
                             speed=float(np.linalg.norm(v)) if on else 0.0, throttle=-1.0 if reversing else throttle,
                             cruise_level=cruise_lvl, ab_fuel=ab_fuel, sonic_meter=boom.meter, speed_level=SPEED,
                             min_speed=MIN_SPEED, max_speed=MAX_SPEED, height=-1.0, loop_hz=loop_hz_,
                             mod_age=(now - gt_) if gt_ > 0.0 else -1.0, settings_gen=settings_gen,
                             raise_req=raise_req, flags2=fl2_, player_mode=255 if pmode_ is None else pmode_,
                             settings_warnings=len(getattr(SET, "warnings", []) or []),
                             away_s=(now - unfocused_since) if (on and suspended) else -1.0)
            except Exception as e_:
                if not sts_err:
                    sts_err = True
                    print(f"control status failed ({e_!r})", flush=True)
        loop_n_ += 1
        PAD.forward = bool(on and THROTTLE_MODE and throttle > PAD_FORWARD_THROTTLE)
        PAD.update(now, pad_keymap, fg, flying=on)
        ROUTE.update(now, PAD.last_use, taps.last_key)
        if ROUTE.src != route_seen:
            route_seen = ROUTE.src
            if now - route_said > 10.0:
                route_said = now
                print(f"controls: {'controller' if route_seen == 'pad' else 'keyboard / mouse'} "
                      "(the game's jetpack and weapon keys follow it)", flush=True)
        shoulder.update(now)
        if not on:
            throttle, cruise_lvl, reversing = 0.0, 0.0, False
            ip_auto, ip_raise_ok = None, False
            if ip_charge or ip_hum or ip_growl:
                audio.track_stop("ip_charge", IP_CHARGE_CUT)
                audio.track_stop("ip_hum", IP_HUM_FADE_OUT)
                audio.track_stop("ip_growl", IP_GROWL_FADE_OUT)
                ip_charge = ip_hum = ip_growl = False
        if not on or throttle != 0.0 or any(down(k_) for k_ in ("W", "A", "S", "D", CLIMB, DESCEND)):
            idle_since = None
        elif idle_since is None:
            idle_since = now
        if on:
            on_t = now
        try:
            legs_ = struct.unpack_from("<d", _SHM, SHM_LEGS)[0] if on or now - on_t < 1.0 else 0.0
        except Exception:
            legs_ = 0.0
        kw_, ks_, ka_, kd_ = down("W"), down("S"), down("A"), down("D")
        carried_ = on and THROTTLE_MODE and throttle > 0.0 and not reversing
        quarter_ = carried_ and not space and not water and throttle <= FIRST_Q and fin_ >= 0
        side_ = ka_ != kd_ and not kw_ and (not carried_ or quarter_)
        if quarter_:
            q_hands_until = now + QUARTER_HANDS_HOLD
        im_ = SET.effects.get("pose", "jetpack") == "ironman"  # AeroPak: jetpack look = no hand / palm poses
        animswap.update(im_ and ((idle_since is not None and now - idle_since >= HANDS_IDLE_DELAY) or quarter_
                                 or (on and now < q_hands_until)),
                        legs_ if math.isfinite(legs_) else 0.0,
                        {} if not im_ else
                        {"brake": 1.0 if on and ks_ and not (kw_ or ka_ or kd_) else 0.0,
                         "left": 1.0 if on and side_ and ka_ and not ks_ else 0.0,
                         "right": 1.0 if on and side_ and kd_ and not ks_ else 0.0,
                         "brake_left": 1.0 if on and side_ and ka_ and ks_ else 0.0,
                         "brake_right": 1.0 if on and side_ and kd_ and ks_ else 0.0})
        water_speed.update(on)
        hazard_fx.update(on and not suspended)
        hazard_shield.update(on)
        swim_anims.update(on and water, (kw_ or carried_) and not quarter_, ks_ or (on and THROTTLE_MODE and reversing),
                          ka_ and side_, kd_ and side_)
        dt, last = min(now - last, 0.05), now
        if not (on and burning) and now - ab_last >= AB_RECHARGE_DELAY and ab_fuel < 1.0:
            ab_fuel = min(1.0, ab_fuel + dt / AB_RECHARGE_TIME)
            if ab_fuel >= 1.0 and ab_locked:
                ab_locked = False
                print("afterburner recharged", flush=True)
        sa = now - sonic_t
        hold_, fade_ = SONIC_HOLD * sonic_k, SONIC_FADE * max(sonic_k, 0.2)
        sonic = 1.0 if sa < hold_ else max(0.0, 1.0 - (sa - hold_) / fade_)
        sonic = sonic_k * sonic * sonic * (3 - 2 * sonic) if on else 0.0
        if not on or space or cruise:
            boom.cancel()
        boom.refill(now, dt)
        if startup.state == refind.SYNC and addresses_ok():
            startup.finish()
        if startup.result is not None and not startup.adopted:
            startup.adopted = True
            if not addresses_ok():
                adopt(*startup.result)
                print("found your character (from your own movement)", flush=True)
        if startup.state == refind.READY and not startup.chimed:
            startup.chimed = True
            sfx("suit_online")
            status("suit online: double-tap Space (or F8) to fly, W / S throttle (it stays where you leave it), "
                   "hold End to quit." if THROTTLE_MODE else
                   f"suit online (speed {SPEED:.0f}): double-tap Space (or F8) to fly, PgUp/PgDn speed, hold End to quit.")
            audio.title("ready")
        if arsenal.state.note != arsenal_note:
            arsenal_note = arsenal.state.note
            print(arsenal_note, flush=True)
        if pressed("ARSENAL"):
            ship_arms = not ship_arms
            status("weapons: " + ("your STARSHIP's (Photon Cannon, Positron, Infraknife, Cyclotron, Rockets, "
                                  "Phase Beam) while flying" if ship_arms else "your multi-tool as it is"),
                   "speed_up" if ship_arms else "speed_down")
        if (on and ship_arms) != arsenal.state.on and arsenal.state.ready:
            arsenal.set_ship(on and ship_arms)
        if not on:
            BLAST[0], ap_beacon, ap_btn_was = False, None, False
            if HAND_GLOW is not None:
                HAND_GLOW.update(now, 0.0, False, 0.0, None)
        if _ap_guard and (not on or not FG[0]):
            aeropull_guard(False)  # AeroPak: give the multitool its rounds back
        kl_ = arsenal.state.keep_loaded() if not _ap_guard else None
        if not kl_ or getattr(arsenal.state, "clip_sel", None) != reload_sel:
            reload_tries, reload_sel = 0, getattr(arsenal.state, "clip_sel", None)
        firing_ = fire_held()
        if kl_ and firing_ and reload_tries < RELOAD_TRIES and now - reload_tap > 2.0 and FG[0]:
            reload_tap, reload_tries = now, reload_tries + 1
            keys.press("R")
            time.sleep(0.04)
            keys.release("R")
        if arsenal.state.weapon:
            try:
                w_ = arsenal.state.weapon
                n_ = struct.unpack("<i", pm.read_bytes(w_ + WHEEL_N, 4))[0]
                if 0 < n_ <= WHEEL_CAP:
                    lst_ = list(struct.unpack(f"<{n_}i", pm.read_bytes(w_ + WHEEL_LIST, 4 * n_)))
                    if all(0 <= x < 32 for x in lst_):
                        if on:
                            keep_ = [x for x in lst_ if x not in IRONMAN_NO_WEAPONS]
                            if keep_ != lst_ and keep_:
                                wheel_orig = lst_
                                WHEEL_RESTORE[0] = (w_, lst_)
                                pm.write_bytes(w_ + WHEEL_LIST, struct.pack(f"<{n_}i", *(keep_ + [0] * (n_ - len(keep_)))),
                                               4 * n_)
                                pm.write_bytes(w_ + WHEEL_N, struct.pack("<i", len(keep_)), 4)
                        elif wheel_orig and set(lst_) <= set(wheel_orig):
                            o_ = wheel_orig
                            pm.write_bytes(w_ + WHEEL_LIST, struct.pack(f"<{len(o_)}i", *o_), 4 * len(o_))
                            pm.write_bytes(w_ + WHEEL_N, struct.pack("<i", len(o_)), 4)
                            wheel_orig = WHEEL_RESTORE[0] = None
            except Exception:
                pass
        unibeam_sound(now, on and FG[0])
        wrist_sound(now, on and FG[0])
        if on and FG[0] and arsenal.state.weapon and now - g_skip_t > 0.25:
            try:
                sel_ = struct.unpack("<i", pm.read_bytes(arsenal.state.weapon + WEAPON_SEL, 4))[0]
                whl_ = struct.unpack("<i", pm.read_bytes(arsenal.state.weapon + WEAPON_WHEEL, 4))[0]
                if sel_ in IRONMAN_NO_WEAPONS and whl_ != 2:
                    g_skip_t = now
                    keys.press("G")
                    time.sleep(0.03)
                    keys.release("G")
            except Exception:
                pass
        try:
            _ARMS[:struct.calcsize(_ARMS_FMT)] = struct.pack(_ARMS_FMT, time.perf_counter(), arsenal.state.weapon or 0,
                                                              (1 if arsenal.state.on else 0) | (2 if on else 0), *(0.0,) * 6)  # AeroPak: 2 = flying (AeroPull hand)
        except Exception:
            pass
        _HUD_BOOT[:] = [startup.state, startup.progress,
                        (now - startup.ready_t) if startup.ready_t is not None else 0.0]
        if not on:
            refinder.poll(now)
            share(False)
            dive = False
            burn_was = burning = False
            speedfx.update(dt, 0.0, 0.0)
            speedfx.level_cam(False)
            speedfx.shake_speed(dt, None)
            comet_w = 0.0
            water_cam.update(False)
        hud(on, burning or sonic > 0 or cruise, ab_fuel, ab_locked, boom.meter,
            max(sonic, cruise_fx),
            float(np.linalg.norm(v)) if on else 0.0, shoulder.ok() and shoulder.side > 0,
            on and (now - brake_t < 0.3 or now - brake_fx_t < 0.3),
            cruise_fx > 0.0, -1.0 if boom.build is None else boom.build, -1.0 if reversing else throttle, cruise_lvl,
            shock_seq, shock_k,
            gated=on and THROTTLE_MODE and not (space or cruise) and (reversing or fin_ < 0 or throttle <= SONIC_GATE),
            refused=on and now - boom.refused_t < SONIC_REFUSED_SHOW,
            **(dict(zip(("eta", "eta_dist"), arrival(v))) if on and space else {}))
        cwant_ = (on, bool(on and PAD.steering() and ROUTE.src == "pad" and ap is None))  # AeroPak: free look while pulled
        if cwant_[1]:
            # AeroPak 2026-12-08: ship camera: moving, it stays behind you (swings back at once, with the game's own drag,
            # and springs back if you push it round); stopped, it looks around freely
            cwant_ = (on, True, float(np.linalg.norm(v)) >= SHIP_CAM_FREE_BELOW)
        if cwant_ != center_on and shoulder.ok():
            center_on = cwant_
            # AeroPak: steering with the left stick, the camera swings back behind you like a ship's
            ship_cam_apply(pm, shoulder.base, bool(on and cwant_[1]))
            dl_ = ((SHIP_CAM_DELAY if len(cwant_) > 2 and cwant_[2] else FLY_CENTER_DELAY) if cwant_[1] else FLY_CENTER_DELAY)
            if on and cwant_[1] and SHIP_CAM_ORIG:
                dl_ = SHIP_CAM_ORIG.get("ship_center", dl_) if len(cwant_) > 2 and cwant_[2] else FLY_CENTER_DELAY
            lookcam.center_delay(pm, shoulder.base, dl_ if on else CAM_CENTER_DELAY)
            try:
                pm.write_float(shoulder.base + SPACE_CAM_CENTER, dl_ if on else SPACE_CAM_CENTER_SHIPPED)
            except Exception:
                pass
        if now >= next_beat:
            next_beat = now + (0.3 if on else 1.0)
            limb_flag(on)
        if on and now >= next_check:
            next_check = now + 0.5
            lost = not addresses_ok()
            if lost:
                on, burner = False, False
                limb_flag(False)
                if JETPACK_POSE:
                    keys.release("SPACE")
                sfx("flight_off")
                if lost:
                    cue("error")
                print("flight OFF (the game rebuilt your character: double-tap Space again)", flush=True)
        for k_, other_, f_ in (("PGUP", "PGDN", 1.2), ("PGDN", "PGUP", 1 / 1.2)):
            if not pressed(k_) or THROTTLE_MODE:
                continue
            old_ = SPEED
            if down(other_) and now - speed_key_t.get(other_, -9.0) < 0.15:
                SPEED = START_SPEED
                pip_due = None
                status(f"speed {SPEED:.0f} (back to the start speed)", "speed_up" if SPEED > speed_before else "speed_down")
            else:
                speed_before = SPEED
                SPEED = min(max(SPEED * f_, MIN_SPEED), MAX_SPEED)
                if abs(SPEED - old_) < 1e-6:
                    status(f"speed {SPEED:.0f} (that's the {'top' if f_ > 1 else 'lowest'} speed: "
                           "max_speed / min_speed in settings.ini)", "speed_limit")
                else:
                    status(f"speed {SPEED:.0f}")
                    pip_due = (now + 0.15, "speed_up" if f_ > 1 else "speed_down")
            speed_key_t[k_] = now
        if pip_due and now >= pip_due[0]:
            cue(pip_due[1])
            pip_due = None
            if SET.flight["remember_speed"] and abs(SPEED - old_) > 1e-6:
                try:
                    c = json.loads(CONFIG.read_text()) if CONFIG.exists() else {}
                    c["speed"] = round(SPEED, 2)
                    CONFIG.write_text(json.dumps(c, indent=2))
                except (OSError, ValueError):
                    pass
        if now >= next_sample:
            next_sample = now + 0.01
            try:
                history.append((now, rd(VEL)))
            except Exception:
                pass
        if dock is not None:
            st_ = dock["state"]
            if st_ == "call" and not on:
                keys.press("X")
                dock.update(state="menu", t=now)
            elif st_ == "menu" and now - dock["t"] > 0.1 and not dock.get("up"):
                keys.release("X")
                dock["up"] = True
            elif st_ == "menu" and now - dock["t"] > 0.7:
                n_ = (struct.unpack_from("<I", _NAV, 112)[0] + 1) & 0xFFFFFFFF
                _NAV[112:116] = struct.pack("<I", n_)
                dock.update(state="ack", req=n_, t=now)
            elif st_ == "ack":
                done_, ok_ = struct.unpack("<Ii", _NAV[116:124])
                if done_ == dock["req"]:
                    if ok_:
                        dock.update(state="docking", t=now, last=None, still=0)
                    else:
                        keys.press("X"); time.sleep(0.08); keys.release("X")
                        status("couldn't call your starship to dock you", "error")
                        dock, force_toggle = None, True
                elif now - dock["t"] > 3.0:
                    status("the in-game half didn't answer: no docking", "error")
                    dock, force_toggle = None, True
            elif st_ == "docking" and now - dock["t"] > 1.0:
                if now >= dock.get("next", 0.0):
                    dock["next"] = now + 0.5
                    try:
                        p_ = rd(player + 0x360) if player else None
                    except Exception:
                        p_ = None
                    inside = charstate.player_mode() == 4 or in_anomaly(p_)
                    if inside and dock.get("in_t") is None:
                        dock["in_t"] = now
                    if inside and p_ is not None and dock["last"] is not None \
                            and float(np.linalg.norm(p_ - dock["last"])) < 0.08:
                        dock["still"] += 1
                    else:
                        dock["still"] = 0
                    dock["last"] = p_
                    if dock["still"] >= 6 and now - dock["in_t"] >= 6.0:
                        keys.press("E")
                        dock.update(state="exit", t=now, tries=dock.get("tries", 0) + 1)
                if dock["state"] == "docking" and now - dock["t"] > DOCK_TIMEOUT:
                    status("the docking didn't finish: you're in your starship", "error")
                    dock = None
            elif st_ == "exit" and now - dock["t"] > 1.4:
                keys.release("E")
                dock.update(state="out", t=now)
            elif st_ == "out":
                if charstate.player_mode() == 4 and now - dock["t"] > 1.5:
                    dock, force_toggle = None, True
                    print("inside the Space Anomaly: Iron Man mode back on", flush=True)
                elif now - dock["t"] > 4.0:
                    if dock["tries"] < 3:
                        keys.press("E")
                        dock.update(state="exit", t=now, tries=dock["tries"] + 1)
                    else:
                        status("inside the Space Anomaly, but still in your starship: hold E to get out", "error")
                        dock = None
        f8 = pressed("F8")
        tapped = taps.fired() and fg
        if dock is not None:
            f8 = tapped = False
        f8 = f8 or force_toggle
        force_toggle = False
        if not SET.keys["double_tap_space"]:
            tapped = False
        if VK["ARM"] != 0x07:
            if VK["ARM"] == 0x91:
                now_armed = bool(ctypes.windll.user32.GetKeyState(0x91) & 1)
            else:
                now_armed = (not armed) if pressed("ARM") else armed
            if now_armed != armed:
                armed = now_armed
                status("take-off " + ("ARMED: double-tap Space to fly" if armed else
                                      "disarmed: double-tap Space won't lift you off")
                       + (" (once you've landed)" if on and not armed else ""), "ready" if armed else "speed_down")
        pad_tap = PAD.take_tap()
        if pad_tap and not tapped and dock is None and on:  # AeroPak: double-tap Circle only stops flying
            taps.tap_gap, tapped = pad_tap, True
        # AeroPak: double-tap Square to take off, double-tap it again to land / stop flying
        fh_ = PAD.cfg.get("fly_hold") or ()
        sq_ = bool(fg and dock is None and PAD.enabled and PAD.active and fh_ and PAD._val(fh_) > 0.5)
        if sq_ and not fly_hold_lock:  # a press
            if (fly_hold_t is not None and now - fly_hold_t < PAD.cfg.get("double_tap_window", 0.35)
                    and not tapped and not f8):
                fly_hold_t = None
                if True:
                    alt_ = planet_alt()
                    if not on or landing:
                        f8 = True  # take off (or, held again while landing, drop now)
                        landing = False
                    elif not space and alt_ is not None and (
                            alt_ < LAND_NEAR or (alt_ - (ground_ref or 0.0) < KL_NEAR and (
                                float(np.linalg.norm(v)) >= KL_MIN_SPEED
                                or (up is not None and -float(np.dot(v, up)) >= KL_MIN_DIVE)))):
                        landing, throttle = True, 0.0  # AeroPak: the throttle left forward no longer calls it off
                        kinetic = (float(np.linalg.norm(v)) >= KL_MIN_SPEED
                                   or (up is not None and -float(np.dot(v, up)) >= KL_MIN_DIVE))
                        status("kinetic landing" if kinetic else "landing", "speed_down")
                    else:
                        f8 = True  # high up, or in space: flight off (in space it used to start a landing on the
                        # planet below, which the throttle called off at once, so the double-tap did nothing)
            else:
                fly_hold_t = now
        fly_hold_lock = sq_
        # AeroPak: on foot, L2 + Cross aimed at something the HUD has identified lifts you off and pulls you there
        foot_ap_ = bool(not on and AP_ON and fg and dock is None and PAD.enabled and PAD.active and player
                        and PAD._val(PAD.cfg.get("throttle_down") or ()) > 0.5
                        and PAD._val(PAD.cfg.get("aeropull") or ()) > 0.5)
        if foot_ap_ and not foot_ap_was and not f8:
            try:
                lk_f_, _ = view_dir()
                tg_f_ = aeropull_pick(rd(player + 0x360), unit(np.asarray(lk_f_, dtype=float)), AP_PRESS_CONE,
                                      unit(rd(player + PLAYER_ORIENT)))
            except Exception:
                tg_f_ = None
            if tg_f_ is not None:
                ap_pending, f8 = tg_f_, True
                status(f"gravity tool: lifting you to {tg_f_['name']}", "ready")
            else:
                status("gravity tool: nothing identified in your sights")
        foot_ap_was = foot_ap_
        if f8 or tapped:
            if not on and refinder.cands and not addresses_ok():
                m_ = refinder.match()
                if m_:
                    adopt(*m_)
                    print("found your character again", flush=True)
                refinder.forget()
            if on:
                on, burner = False, False
                limb_flag(False)
                if JETPACK_POSE:
                    keys.release("SPACE")
                sfx("flight_off")
                print("flight OFF", flush=True)
                pull = None
            elif not armed:
                status(f"take-off is disarmed: press {_settings.key_name(VK['ARM'])} to arm it", "error")
            elif charstate.blocked(states, my_state):
                status("can't fly from here: " + ("you're in a vehicle, get out first"
                                                 if charstate.blocked(states, my_state) == "vehicle"
                                                 else "you're in water, get out first"), "error")
            elif not addresses_ok() and charstate.wait_blocked(states, 3.0):
                status("can't fly from here: you're in a vehicle, get out first", "error")
            elif startup.state == refind.SCAN and not addresses_ok():
                status("the suit is still starting up: one moment (the bar on the HUD shows it)", "error")
            elif not character_ok():
                refinder.forget()
                import locate as locate_
                if locate_.ON_DECK:
                    status(DECK_MSG, "error")
                else:
                    status("couldn't find your character: land, let go of every key, stand still for a second, "
                           "then double-tap Space again (it jumps once to find you)", "error")
            elif charstate.in_space(states):
                f_, r_, u_ = cam_axes()
                up = u_ if u_ is not None else (game_up() if game_up() is not None else np.array([0.0, 0.0, 1.0]))
                space, sp_axes, space_since = True, (f_, r_, u_), time.perf_counter()
                try:
                    v = rd(VEL)
                except Exception:
                    v = np.zeros(3)
                if not np.isfinite(v).all():
                    v = np.zeros(3)
                on, grounded_since = True, None
                steer = Steer(up, pitch_steers=CAMERA_PITCH_STEERS)
                on_since = time.perf_counter()
                verify, hold_pos = None, None
                suspended, fuel_dry, fuel_tries, resume_t, fuel_seen = False, 0, 0, None, False
                limb_flag(True)
                time.sleep(0.03)
                if JETPACK_POSE:
                    keys.press("SPACE")
                sfx("flight_on")
                print("flight ON  (SPACE: 6-axis, you drift -- double-tap S to stop)", flush=True)
            else:
                space = False
                up = game_up()
                if up is None and tapped and taps.tap_gap:
                    r, p = taps.tap_gap
                    up = up_between(r + 0.03, p - 0.01)
                if up is None and not tapped:
                    up = learn_up()
                    if up is None:
                        up = hop_up()
                if up is None:
                    up = last_up if last_up is not None else (unit(SAVED_UP) if SAVED_UP is not None else None)
                if up is None:
                    status("couldn't feel gravity: jump first, let go of all keys, then press F8", "error")
                else:
                    last_up = up
                    on, v, grounded_since = True, up * 6.0, None
                    ground_ref = planet_alt()  # AeroPak: the ground you took off from
                    if charstate.in_water(states):
                        v = np.zeros(3)
                    steer = Steer(up, pitch_steers=CAMERA_PITCH_STEERS)
                    on_since = time.perf_counter()
                    suspended, fuel_dry, fuel_tries, resume_t = False, 0, 0, None
                    fuel_seen = False
                    verify, verify_t, verify_miss = [], on_since, 0
                    hold_pos = None
                    limb_flag(True)
                    time.sleep(0.03)
                    if JETPACK_POSE:
                        keys.press("SPACE")
                    comp_ = game_component()
                    if comp_ and charstate.read(comp_ + charstate.OFFSET) is not None:
                        my_state = comp_ + charstate.OFFSET
                    elif my_state is None or charstate.read(my_state) is None:
                        my_state = charstate.pick_airborne(states)
                    if my_state is None:
                        my_state = own_slot()
                    sfx("flight_on")
                    charstate.calibrate()
                    if SET.debug["verbose"]:
                        print(f"flight ON  (up = {up[0]:.2f} {up[1]:.2f} {up[2]:.2f}, "
                              f"auto-landing {'on' if my_state else 'off: state not found'}, "
                              f"player state {charstate.player_mode()})", flush=True)   
                    else:
                        print("flight ON" + ("" if my_state else "  (auto-landing off this time: land with F,"
                                             " then double-tap Space to stop)"), flush=True)
            last = time.perf_counter()
        stalled = game_stalled(now)
        if crawl.step(now, fg, menu_up):
            status("the game was stuck at a crawl after a window change: woke it (minimized and restored it)", "error")
        if stalled != stalled_was:
            stalled_was = stalled
            if not stalled:
                resume_t = now + 0.6
        if on:
            if not fg and not suspended:
                suspended, unfocused_since, burner = True, now, False
                if JETPACK_POSE:
                    keys.release("SPACE")
                status("paused (game not focused): hovering until you come back")
            if (JETPACK_POSE and fg and now >= space_ok_t and not taps.physically_down
                    and not bool(key(VK["SPACE"]) & 0x8000) and not jet_repress):
                keys.press("SPACE")
            burn_t, menu_t = jet_signals()
            if menu_t > 0.0 and now - menu_t < 0.25:
                menu_up = True
            elif menu_up and now - menu_t > 0.4:
                menu_up = False
                resume_t = now + 0.3
            if resume_t is not None and now >= resume_t and now - on_since > 1.0:
                resume_t = None
                if JETPACK_POSE and fg:
                    keys.release("SPACE")
                    space_ok_t = now + 0.12
                    print("back from a pause: pressing Space for the game's jetpack again", flush=True)
            if tank and now >= next_fill:
                next_fill = now + 0.25
                try:
                    if burn_t > 0.0:
                        draining = now - burn_t < 0.5
                    else:
                        draining = jetfuel.read(tank) < tank_full - 0.02
                    if draining:
                        fuel_seen, fuel_dry, fuel_tries = True, 0, 0
                    elif JETPACK_POSE and fg and not stalled and not space and not menu_up \
                            and (fuel_seen or fuel_tries < 2) \
                            and now - on_since > 1.0 \
                            and now - ROUTE.switch_t > 1.8 \
                            and now >= space_ok_t:
                        fuel_dry += 1
                        if fuel_dry >= (3 if fuel_tries < 4 else 12):
                            fuel_dry, fuel_tries = 0, fuel_tries + 1
                            keys.release("SPACE")
                            space_ok_t = now + 0.1
                            if fuel_tries <= 1:
                                print("the game's jetpack had stopped: pressing Space for it again", flush=True)
                    if jetfuel.read(tank) < tank_full - 1.0:
                        jetfuel.fill(tank, tank_full)
                except Exception:
                    tank = None
            actual = rd(VEL)
            if cruise_seen and not cruise and JETPACK_POSE and on:
                jet_relight = now + WATER_RELIGHT[0]
                print("re-lighting the jetpack after the cruise (its sound)", flush=True)
            cruise_seen = cruise
            if jet_relight and now >= jet_relight and JETPACK_POSE and fg:
                jet_relight, jet_repress = None, now + WATER_RELIGHT[1]
                keys.release("SPACE")
            if jet_repress and now >= jet_repress and fg:
                jet_repress = None
                if on and JETPACK_POSE:
                    keys.press("SPACE")
            if relight and fg:
                relight = False
                if JETPACK_POSE:
                    keys.release("SPACE")
                    time.sleep(0.06)
                    keys.press("SPACE")
            if CROSS_ROWS_HOLD and player and BASE is not None:
                try:
                    if xhold is None and space:
                        sr_ = [(charstate.read(a_), charstate.alive(a_)) for a_ in list(states)]
                        if any(s_ == charstate.SPACE and al_ for s_, al_ in sr_):
                            xrows = pm.read_bytes(player + PLAYER_ORIENT, 32)
                        elif xrows is not None and any(s_ in (charstate.ATMO, charstate.AIR) and al_ for s_, al_ in sr_):
                            U_ = unit(rd(player + PLAYER_ORIENT))
                            if float(np.dot(U_, unit(np.array(struct.unpack("<3f", xrows[:12]))))) < math.cos(math.radians(2.0)):
                                f_, r_, u_ = cam_axes()
                                if f_ is not None:
                                    mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                                    h_ = flat(f_ + u_ * abs(float(np.dot(f_, U_))), U_)
                                    p0_ = math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(f_, U_))))))
                                    xhold = [now, {o_: pm.read_bytes(mgr_ + o_, 8) for o_ in CAM_ANGLES}, U_, (f_, u_, h_, p0_),
                                             0.0, 0, None, None, None]
                                    XG[0], XG[1] = U_, now + CROSS_ROWS_MAX + CROSS_UP_KEEP
                                    print(f"coming down: keeping your view through the hand-over (pitch {p0_:+.0f})", flush=True)
                    elif xhold is not None:
                        mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                        back_ = space and any(charstate.read(a_) == charstate.SPACE and charstate.alive(a_)
                                              for a_ in list(states))
                        G_, (f0_, u0_, h0_, p0_) = xhold[2], xhold[3]
                        bU_ = unit(rd(player + 0x320))
                        bA_ = unit(rd(player + 0x330))
                        lev_ = math.degrees(math.acos(max(-1.0, min(1.0, float(np.dot(bU_, G_))))))
                        if back_:
                            for o_, b_ in xhold[1].items():
                                pm.write_bytes(mgr_ + o_, b_, 8)
                            print("coming down: only a blip, still in space", flush=True)
                            xhold, XG[0] = None, None
                        else:
                            lo_ = -(CAM_PLANET_LIMIT - 2.0)
                            pt_ = max(p0_, min(lo_, p0_ + CROSS_PITCH_EASE * (now - xhold[0])))
                            L_ = (unit(h0_ * math.cos(math.radians(pt_)) + G_ * math.sin(math.radians(pt_)))
                                  if h0_ is not None else f0_)
                            bR_ = unit(np.cross(bU_, bA_))
                            yp_of = lambda v: (math.degrees(math.atan2(-float(np.dot(v, bR_)), -float(np.dot(v, bA_)))),
                                               math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(v, bU_)))))))
                            y_, p_ = yp_of(L_)
                            if xhold[7] is not None and now - xhold[7][0] > 1e-3:
                                k_ = CROSS_LEAD / (now - xhold[7][0])
                                dy_ = (y_ - xhold[7][1] + 180.0) % 360.0 - 180.0
                                y_c, p_c = y_ + dy_ * min(k_, 8.0), p_ + (p_ - xhold[7][2]) * min(k_, 8.0)
                            else:
                                y_c, p_c = y_, p_
                            xhold[7] = (now, y_, p_)
                            rF_ = flat(-rd(player + PLAYER_ORIENT + 0x10), bU_)
                            Lh_ = flat(L_, bU_)
                            yP_ = (math.degrees(math.atan2(float(np.dot(np.cross(rF_, Lh_), bU_)), float(np.dot(rF_, Lh_))))
                                   if rF_ is not None and Lh_ is not None else None)
                            pP_ = math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(L_, bU_))))))
                            if yP_ is not None:
                                if xhold[8] is not None and now - xhold[8][0] > 1e-3:
                                    k2_ = min(CROSS_LEAD / (now - xhold[8][0]), 8.0)
                                    yPc_ = yP_ + ((yP_ - xhold[8][1] + 180.0) % 360.0 - 180.0) * k2_
                                    pPc_ = pP_ + (pP_ - xhold[8][2]) * k2_
                                else:
                                    yPc_, pPc_ = yP_, pP_
                                xhold[8] = (now, yP_, pP_)
                                yP_, pP_ = (yPc_ + 180.0) % 360.0 - 180.0, max(-85.0, min(85.0, pPc_))
                            live_ = struct.unpack("<f", pm.read_bytes(mgr_ + CAM_ANGLES[0], 4))[0]
                            if (lev_ < CROSS_LEVEL_DONE and now - xhold[0] > CROSS_MIN_HOLD)                                     or (not CROSS_IN_GAME and xhold[6] is not None
                                        and abs((live_ - xhold[6] + 180.0) % 360.0 - 180.0) > 8.0)                                     or now - xhold[0] > CROSS_ROWS_MAX:
                                print(f"hand-over: the planet camera took over after {now - xhold[0]:.2f} s ({xhold[5]} "
                                      f"writes, body {lev_:.1f} deg off the planet's up, its yaw {live_:+.0f})", flush=True)
                                XG[1] = now + CROSS_UP_KEEP
                                xhold = None
                            elif not CROSS_IN_GAME:
                                yp_ = struct.pack("<2f", y_c, max(-85.0, min(85.0, p_c)))
                                for off_ in HANDOFF_PAIRS:
                                    pm.write_bytes(mgr_ + off_, yp_, 8)
                                if yP_ is not None:
                                    pm.write_bytes(mgr_ + CAM_ANGLES[0], struct.pack("<2f", yP_, pP_), 8)
                                    pm.write_bytes(mgr_ + CAM_ANGLES[1], struct.pack("<2f", yP_, pP_), 8)
                                    xhold[6] = yP_
                                xhold[5] += 1
                except Exception as e_:
                    if now >= zone_dbg_t:
                        zone_dbg_t = now + 0.5
                        print(f"crossing hold failed: {e_!r}", flush=True)
            if now >= next_zone and player:
                next_zone = now + 0.05
                if my_state is None or my_state not in states:
                    my_state = charstate.pick_airborne(list(states))
                if not any(charstate.alive(a) for a in list(states)):
                    s_ = own_slot()
                    if s_:
                        states[:] = [s_]
                        my_state = s_
                blind_ = not any(charstate.alive(a) for a in list(states))
                if space:
                    rs_ = [(charstate.read(a), charstate.alive(a)) for a in list(states)]
                    if not any(r_[0] == charstate.SPACE and r_[1] for r_ in rs_) and now >= zone_dbg_t:
                        zone_dbg_t = now + 0.2
                        print(f"ZONE blip in space: slots={rs_} blind={blind_}", flush=True)
                atmo_ = charstate.any_reads(states, charstate.ATMO)
                raw_w_ = charstate.in_water(states)
                if raw_w_:
                    water_seen = now
                    try:
                        water_pos = rd(player + 0x360)
                    except Exception:
                        pass
                try:
                    pos_w_ = rd(player + 0x360)
                except Exception:
                    pos_w_ = None
                if raw_w_prev is not None and raw_w_ != raw_w_prev and pos_w_ is not None:
                    surf_pt, surf_t = surf_update(surf_pt, surf_t, pos_w_, now, up)
                    skim_ok = True
                raw_w_prev = raw_w_
                water_ = water_flag(raw_w_, water, now, water_seen, pos_w_, water_pos, up)
                if water_ != water:
                    water = water_
                    jet_relight = None if water else now + WATER_RELIGHT[0]
                    print("into the water: underwater flight" if water else "out of the water", flush=True)
                    if not water and on and not space:
                        verify, verify_t = [], now
                spc_ = not atmo_ and charstate.any_reads(states, charstate.SPACE)
                planet_ = atmo_ or (not spc_ and any(charstate.read(a) in (charstate.AIR, *charstate.GROUND)
                                                     and charstate.alive(a) for a in list(states)))
                if blind_ and BASE is not None:
                    try:
                        mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                        lim_ = struct.unpack("<f", pm.read_bytes(mgr_ + CAM_PITCH_LIMIT, 4))[0]
                        spc_, planet_ = abs(lim_ - 85.0) < 1.0, abs(lim_ - 60.0) < 1.0
                    except Exception:
                        pass
                if not space:
                    handoff_orig = None
                elif SET_HANDOFF_IN_SPACE and BASE is not None:
                    try:
                        mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                        if planet_ and handoff_orig is None:
                            handoff_orig = (now, [pm.read_bytes(mgr_ + o_, 8) for o_ in HANDOFF_PAIRS])
                            f5, r5, u5 = cam_axes()
                            if f5 is not None and not CROSS_ROWS_HOLD:
                                freeze = (now, f5, u5)
                                print("coming down: holding the view", flush=True)
                                freeze_cmd = freeze_fh = freeze_look = freeze_face = level_rows = None
                        elif not planet_ and handoff_orig is not None and now - handoff_orig[0] > PLANET_HOLD + 0.3:
                            for o_, b_ in zip(HANDOFF_PAIRS, handoff_orig[1]):
                                pm.write_bytes(mgr_ + o_, b_, 8)
                            handoff_orig, freeze = None, None
                    except Exception:
                        pass
                zone_t = (zone_t[0] if zone_t[1] == (planet_, spc_) else now, (planet_, spc_))
                held_ = now - zone_t[0] >= (PLANET_HOLD if planet_ and space else 0.25)
                if planet_:
                    if atmo_:
                        try:
                            pm.write_bytes(player + PLAYER_SKYDIVE, b"\x00", 1)
                        except Exception:
                            pass
                    if space and held_:
                        settle_up = now + 1.5
                        space, roll_v = False, 0.0
                        fix_cam = (now, now + 2.5) if ENTRY_CAM_FIX else (0.0, 0.0)
                        cam_angles_until, cam_pitch_in = now + 2.0, None
                        gu_ = game_up()
                        f_, r_, u_ = cam_axes()
                        if "f" in SHIP_FRAME and PAD.steering():
                            # AeroPak 2026-12-13: ship steering: the nose carries over into the atmosphere, not the camera
                            f_, u_ = SHIP_FRAME["f"], SHIP_FRAME["u"]
                        SHIP_FRAME.clear()  # back in space it starts again from your flight direction
                        if gu_ is not None and f_ is not None:
                            steer = Steer(gu_, pitch_steers=CAMERA_PITCH_STEERS)
                            h_ = flat(f_ + u_ * abs(float(np.dot(f_, gu_))), gu_)
                            if h_ is not None:
                                steer.head, steer.head_known = h_, True
                                try:
                                    if freeze is None and xhold is None:
                                        pm.write_bytes(player + PLAYER_ORIENT, struct.pack("<3f", *gu_), 12)
                                        pm.write_bytes(player + PLAYER_ORIENT + 0x10, struct.pack("<3f", *(-h_)), 12)
                                    if freeze is not None:
                                        freeze_face = -h_
                                    elif xhold is None:
                                        pm.write_bytes(player + 0x3480, struct.pack("<3f", *(-h_)), 12)
                                except Exception:
                                    pass
                            up = last_up = gu_
                        relight = True
                        entry_brake_until = now + ENTRY_BRAKE_TIME
                        sb_armed = False  # AeroPak: no boom just for arriving fast; slow to half to arm it
                        print("entered the atmosphere: planet flight", flush=True)
                elif not space and spc_ and held_:
                    space, sp_axes, space_since = True, cam_axes(), now
                    space_cam = (now + SPACE_CAM_HOLD, planet_pitch)
                    relight = True
                    print("left the atmosphere: SPACE 6-axis flight", flush=True)
                    ground_ref = None  # AeroPak: the next planet's ground is unknown
            if not space and BASE is not None and viewdir is not None:
                gu4 = game_up()
                ax4 = viewdir.cam_axes(pm, BASE)
                if gu4 is not None:
                    last_up = gu4
                if gu4 is not None and ax4 is not None:
                    planet_pitch = math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(np.array(ax4[2]), gu4))))))
            if not space and now < settle_up:
                gu = game_up()
                if gu is not None:
                    up = last_up = gu
                    steer.set_up(up)
            if not space and fix_cam[0] <= now < fix_cam[1] and entry_aim is not None and now >= next_fix:
                next_fix = now + 0.03
                try:
                    mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                    planet_cam = abs(struct.unpack("<f", pm.read_bytes(mgr_ + CAM_PITCH_LIMIT, 4))[0] - 60.0) < 1.0
                except Exception:
                    planet_cam = True
                if not planet_cam and now - fix_cam[0] < 1.5:
                    ax_ = None
                else:
                    next_fix = now + 0.45
                    ax_ = viewdir.cam_axes(pm, BASE) if viewdir is not None and BASE is not None else None
                gu2 = game_up()
                hh2 = flat(entry_aim[0], gu2) if gu2 is not None else None
                if ax_ is not None and hh2 is not None:
                    r2, u2, l2 = (np.array(x, dtype=np.float64) for x in ax_)
                    pc = math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(l2, gu2))))))
                    hc = flat(l2 - u2 * float(np.dot(l2, gu2)), gu2)
                    if hc is not None:
                        yl = math.degrees(math.atan2(float(np.dot(np.cross(hc, hh2), gu2)), float(np.dot(hc, hh2))))
                        dp = pc - entry_aim[1]
                        if abs(yl) < 4.0 and abs(dp) < 4.0:
                            fix_cam = (0.0, 0.0)
                        else:
                            pxd = cfg.get("mouse_px_per_deg", [2.0, 6.9])
                            keys.mouse_move(int(round(-yl * pxd[0])), int(round(dp * pxd[1])))
            if freeze is not None and now - freeze[0] > CROSS_FREEZE:
                freeze = None
                if freeze_face is not None and player:
                    try:
                        pm.write_bytes(player + 0x3480, struct.pack("<3f", *freeze_face), 12)
                    except Exception:
                        pass
                    freeze_face = None
            if freeze is not None and now >= freeze_next and player and BASE is not None:
                freeze_next = now + 0.004
                try:
                    U5, B5 = unit(rd(player + PLAYER_ORIENT)), rd(player + PLAYER_ORIENT + 0x10)
                    if LEVEL_SLOW and level_rows is not None:
                        t5, Up5, Bp5 = level_rows
                        a5 = math.acos(max(-1.0, min(1.0, float(np.dot(Up5, U5)))))
                        lim5 = LEVEL_RATE * max(0.0, now - t5)
                        if a5 > lim5 + 1e-4:
                            ax5 = np.cross(Up5, U5)
                            n5 = float(np.linalg.norm(ax5))
                            if n5 > 1e-6:
                                ax5 /= n5
                                c5, s5 = math.cos(lim5), math.sin(lim5)
                                rt5 = lambda r: r * c5 + np.cross(ax5, r) * s5 + ax5 * np.dot(ax5, r) * (1 - c5)
                                U5, B5 = rt5(Up5), rt5(Bp5)
                                pm.write_bytes(player + PLAYER_ORIENT, struct.pack("<3f", *U5), 12)
                                pm.write_bytes(player + PLAYER_ORIENT + 0x10, struct.pack("<3f", *B5), 12)
                    level_rows = (now, U5, B5)
                    gu4 = game_up()
                    f4, r4, u4 = cam_axes()
                    if gu4 is not None and f4 is not None:
                        L0, U0 = freeze[1], freeze[2]
                        mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                        lim4 = struct.unpack("<f", pm.read_bytes(mgr_ + CAM_PITCH_LIMIT, 4))[0] - 1.0
                        th4 = flat(L0 + U0 * abs(float(np.dot(L0, gu4))), gu4)
                        ch4 = flat(f4 + u4 * abs(float(np.dot(f4, gu4))), gu4)
                        if CROSS_HOLD_PLANET_ONLY and lim4 >= CROSS_PLANET_LIM:
                            freeze_cmd = freeze_look = freeze_fh = None
                        elif th4 is not None and ch4 is not None and 30.0 < lim4 < 89.0:
                            asn = lambda x: math.degrees(math.asin(max(-1.0, min(1.0, x))))
                            cl4 = min(lim4, max(CAM_PLANET_LIMIT - 1.0, 84.0 - 50.0 * (now - freeze[0])))
                            tp4 = max(-cl4, min(cl4, asn(float(np.dot(L0, gu4)))))
                            sg4 = lambda a, b: math.degrees(math.atan2(float(np.dot(np.cross(a, b), gu4)), float(np.dot(a, b))))
                            if freeze_cmd is None:
                                freeze_cmd = list(struct.unpack("<2f", pm.read_bytes(mgr_ + CAM_ANGLES[0], 8)))
                            if freeze_face is not None:
                                cf4, tf4 = flat(rd(player + 0x3480), gu4), flat(freeze_face, gu4)
                                if cf4 is not None and tf4 is not None:
                                    a4 = sg4(cf4, tf4)
                                    if abs(a4) <= 1.2:
                                        nf4, freeze_face = tf4, None
                                    else:
                                        st4 = math.radians(math.copysign(1.2, a4))
                                        nf4 = cf4 * math.cos(st4) + np.cross(gu4, cf4) * math.sin(st4)
                                    pm.write_bytes(player + 0x3480, struct.pack("<3f", *nf4), 12)
                            fh4 = flat(-rd(player + 0x3480), gu4)
                            if fh4 is not None and freeze_fh is not None:
                                fp4 = flat(freeze_fh, gu4)
                                if fp4 is not None:
                                    freeze_cmd[0] -= sg4(fp4, fh4)
                            freeze_fh = fh4
                            if freeze_look is None or not np.array_equal(f4, freeze_look):
                                freeze_look = f4
                                freeze_cmd[0] += 0.5 * sg4(ch4, th4)
                                freeze_cmd[1] += 0.5 * (tp4 - asn(float(np.dot(f4, gu4))))
                            freeze_cmd[0] = (freeze_cmd[0] + 180.0) % 360.0 - 180.0
                            freeze_cmd[1] = max(-lim4, min(lim4, freeze_cmd[1]))
                            yp_ = struct.pack("<2f", *freeze_cmd)
                            for off_ in CAM_ANGLES:
                                pm.write_bytes(mgr_ + off_, yp_, 8)
                except Exception as e_:
                    if now >= zone_dbg_t:
                        zone_dbg_t = now + 0.5
                        print(f"crossing view hold failed: {e_!r}", flush=True)
            if ENTRY_CAM_HOLD and not space and now < cam_angles_until and player and BASE is not None:
                try:
                    gu3 = game_up()
                    if cam_pitch_in is None and gu3 is not None:
                        lk3 = viewdir.cam_axes(pm, BASE)
                        if lk3 is not None:
                            pin_ = math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(np.array(lk3[2]), gu3))))))
                            cam_pitch_in = entry_pitch
                    if cam_pitch_in is not None:
                        mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                        yp_ = struct.pack("<2f", CAM_YAW_BEHIND, cam_pitch_in)
                        for off_ in CAM_ANGLES:
                            pm.write_bytes(mgr_ + off_, yp_, 8)
                except Exception:
                    pass
            if space and now < space_cam[0] and player and BASE is not None:
                try:
                    mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                    yp_ = struct.pack("<2f", 0.0, space_cam[1])
                    for off_ in CAM_ANGLES[:2]:
                        pm.write_bytes(mgr_ + off_, yp_, 8)
                except Exception:
                    pass
            if space:
                f_, r_, u_ = cam_axes()
                if f_ is not None:
                    sp_axes = (f_, r_, u_)
                fwd, right, cam_up = sp_axes
                if on and PAD.steering() and ROUTE.src == "pad" and fwd is not None and cam_up is not None:
                    cf_dbg_ = fwd
                    sf_ = None
                    if "f" not in SHIP_FRAME:
                        try:
                            if float(np.linalg.norm(v)) > 5.0:
                                sf_ = unit(v)
                            elif player:
                                sf_ = clean_unit(-rd(player + PLAYER_ORIENT + 0x10))
                        except Exception:
                            sf_ = None
                    fwd, right, cam_up = ship_steer_space(dt, fwd, cam_up, float(np.linalg.norm(v)), sf_, pulse=bool(cruise))
                    try:
                        if math.hypot(PAD.pad.rx, PAD.pad.ry) > 0.15:
                            SHIP_LOOK_T[0] = now  # the right stick is looking around: the camera is free
                    except Exception:
                        pass
                    moving_ = float(np.linalg.norm(v)) >= SHIP_CAM_FREE_BELOW
                    if player and freeze is None and xhold is None and now - SHIP_LOOK_T[0] > (SHIP_CAM_DELAY if moving_ else PAD_CENTER_DELAY):  # never fights the right stick
                        try:  # AeroPak: the game's own facing eases onto your heading (~30 deg/s, the ship's return), so
                            # its camera drifts back behind you instead of snapping
                            if SHIP_FACE[0] is None or now - SHIP_FACE[1] > 0.3:
                                gb_ = clean_unit(-rd(player + PLAYER_ORIENT + 0x10))
                                SHIP_FACE[0] = gb_ if gb_ is not None else fwd
                            fc_ = SHIP_FACE[0]
                            a_f = math.acos(max(-1.0, min(1.0, float(np.dot(fc_, fwd)))))
                            st_f = min(a_f, SHIP_FACE_RATE * dt, a_f * ease(dt, 0.2))
                            if a_f > 1e-4:
                                ax_f = np.cross(fc_, fwd)
                                nf_ = float(np.linalg.norm(ax_f))
                                if nf_ > 1e-6:
                                    ax_f /= nf_
                                    fc_ = unit(fc_ * math.cos(st_f) + np.cross(ax_f, fc_) * math.sin(st_f)
                                               + ax_f * float(np.dot(ax_f, fc_)) * (1 - math.cos(st_f)))
                                else:
                                    fc_ = fwd
                            SHIP_FACE[0], SHIP_FACE[1] = fc_, now
                            pm.write_bytes(player + PLAYER_ORIENT, struct.pack("<3f", *cam_up), 12)
                            pm.write_bytes(player + PLAYER_ORIENT + 0x10, struct.pack("<3f", *(-fc_)), 12)
                            pm.write_bytes(player + 0x3480, struct.pack("<3f", *(-fc_)), 12)
                        except Exception:
                            pass
                    if now - SHIP_DBG[0] > 2.0:
                        SHIP_DBG[0] = now
                        print(f"ship steer: stick {PAD.steer_axes()[0]:+.2f} {PAD.steer_axes()[1]:+.2f} heading vs camera "
                              f"{math.degrees(math.acos(max(-1.0, min(1.0, float(np.dot(fwd, cf_dbg_)))))):.0f} deg", flush=True)
                else:
                    if SHIP_FRAME:
                        print(f"ship frame reset: on {on} steering {PAD.steering()} route {ROUTE.src} fwd {fwd is not None} up {cam_up is not None}", flush=True)
                    SHIP_FRAME.clear()
                if cam_up is not None:
                    up = cam_up
                if player and BASE is not None:
                    try:
                        mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                        if abs(struct.unpack("<f", pm.read_bytes(mgr_ + CAM_PITCH_LIMIT, 4))[0] - 85.0) < 1.0:
                            space_cam_t = space_cam_t or now
                        else:
                            space_cam_t = 0.0
                        diving_ = fwd is not None and last_up is not None and                             float(np.dot(fwd, last_up)) < -math.sin(math.radians(30))
                        if diving_ and SET_HANDOFF_IN_SPACE:
                            vp_ = view_pitch(last_up)
                            entry_pitch = max(-CAM_PLANET_LIMIT, min(CAM_PLANET_LIMIT, vp_ if vp_ is not None else -ENTRY_PITCH))
                    except Exception:
                        pass
                if fwd is not None and cam_up is not None and player:
                    try:
                        pu_ = unit(rd(player + PLAYER_ORIENT))
                        h_ = flat(fwd - cam_up * float(np.dot(fwd, pu_)), pu_)
                        if h_ is not None:
                            entry_aim = (h_, max(-ENTRY_PITCH_MAX, min(ENTRY_PITCH_MAX, math.degrees(
                                math.asin(max(-1.0, min(1.0, float(np.dot(fwd, pu_)))))))))
                            cl_ = h_ * math.cos(math.radians(30)) - pu_ * math.sin(math.radians(30))
                            pass
                    except Exception:
                        pass
            else:
                look, true_view = view_dir()
                pad_steer_ = PAD.steering() and ROUTE.src == "pad"
                stk_ = PAD.steer_axes() if pad_steer_ else None
                if stk_ is not None:
                    sp_ = PAD.cfg.get("steer_speed", 1.0)
                    stk_ = (stk_[0] * sp_, stk_[1] * sp_)
                steer.speed = float(np.linalg.norm(v)) if on else 0.0
                fwd, right, cam_up = steer.update(dt, look, now, true_view, stick=stk_)
            if right is not None and FLIP_STRAFE:
                right = -right
            fw, st, cl = down("W") - down("S"), down("D") - down("A"), down(CLIMB) - down(DESCEND)
            kb_ = lambda a, b: (kbdown(a) - kbdown(b)) if kbdown(a) or kbdown(b) else None
            fw, st, cl = PAD.axes(fw, st, cl, kb_("W", "S"), kb_("D", "A"),
                                  kb_(CLIMB, DESCEND))
            fin_ = fw
            # AeroPak: L2 is a brake to a stop, never reverse (pull the stick back or turn around for that)
            lt_ = (PAD._val(PAD.cfg.get("throttle_down") or ()) if (PAD.enabled and PAD.active and on
                                                                     and not kb_("W", "S")) else 0.0)
            if lt_ <= 0.05 and fw < -0.05 and PAD.enabled and PAD.active and on and not kb_("W", "S"):
                # AeroPak: the stick pulled back brakes while you're moving forward; it reverses only once stopped
                try:
                    cf_ = cam_axes()[0]
                    if cf_ is not None and float(np.dot(v, cf_)) > 3.0:
                        lt_ = min(1.0, -fw)
                except Exception:
                    pass
            if lt_ > 0.05:
                fw = max(fw, 0.0) if PAD._val(PAD.cfg.get("throttle_up") or ()) > 0.05 else (0.0 if fw < 0 else fw)
                sp_b = float(np.linalg.norm(v))
                if sp_b > 1e-6:
                    sp_n = max(0.0, sp_b - (LT_BRAKE_ACC + LT_BRAKE_K * sp_b) * lt_ * dt)
                    v = v * (sp_n / sp_b)
                if float(np.linalg.norm(v)) < 1.5:
                    v = np.zeros(3)
            env_ = "space" if space else ("water" if water else "planet")
            if apply_profile(env_) and env_ != prof_env:
                if prof_env is not None:
                    print(f"flight profile: {env_.upper()} (top {MAX_SPEED:g}, boost x{AFTERBURNER:g})", flush=True)
                    if on and THROTTLE_MODE and not cruise and "space" in (env_, prof_env):
                        # planet <-> space only: skimming water flips water <-> planet too often for this
                        throttle = throttle_for(getattr(SET, env_)["default_speed"])
            prof_env = env_
            if THROTTLE_MODE:
                throttle, thr_lock, reversing = throttle_step(throttle, fin_, dt, now, thr_lock)
                if lt_ > 0.05:
                    reversing = False  # AeroPak 2026-12-08: L2 brakes to a hover (upright), never into reverse
                    if PAD._val(PAD.cfg.get("throttle_up") or ()) <= 0.05:
                        # AeroPak 2026-12-13: L2 also winds the throttle down (like a ship's brake), so the engines
                        # stop pushing against the gentler brake; letting go leaves it where the brake took it
                        throttle = max(0.0, throttle - lt_ * dt / LT_THROTTLE_TIME)
                coast_ = coast_time(env_)
                if (coast_ > 0.0 and fin_ == 0 and throttle > 0.0 and not cruise and not suspended
                        and not (SET.flight["afterburner_mode"] == "hold" and down("SHIFT"))):
                    # AeroPak: in an atmosphere (or water) the throttle eases back to a hover when you leave
                    # the accelerator alone; in space it stays where you leave it
                    throttle = max(0.0, throttle - dt / coast_)
                if suspended:
                    throttle, reversing = 0.0, False
                    thr_lock = now + THROTTLE_DETENT
                if reversing:
                    SPEED, fw = throttle_speed(-1.0), -1.0
                elif fin_ < 0:
                    ahead_ = float(np.dot(v, fwd)) if fwd is not None else 0.0
                    SPEED, fw = throttle_speed(-1.0), (-1.0 if ahead_ > 2.0 else 0.0)
                else:
                    SPEED = throttle_speed(throttle)
                    fw = 1.0 if throttle > 0.0 else 0.0
                if (fin_ >= 0 and not reversing and not ab_locked and down("SHIFT") and not cruise
                        and SET.flight["afterburner_mode"] == "hold"):
                    # AeroPak: holding boost flies at full boost speed from any throttle (a hover included),
                    # like a ship's boost; letting go eases back to the throttle's speed
                    # (boost goes the way you're moving: climbing or descending with no forward throttle
                    # boosts straight up or down; otherwise forward)
                    SPEED, fw = MAX_SPEED, (fw if (cl != 0 and fw <= 0) else 1.0)
            if space:
                rk, st = st, 0
                roll_v += max(-SPACE_ROLL_ACC * dt, min(SPACE_ROLL_ACC * dt, rk * SPACE_ROLL_RATE - roll_v))
                roll_ax_ = None
                if abs(roll_v) > 1e-4 and player and fwd is not None and right is not None and cam_up is not None:
                    roll_ax_ = np.cross(cam_up, right)
                    if float(np.linalg.norm(roll_ax_)) < 0.5:
                        roll_ax_ = None
                roll_game_ = roll_share(roll_v if roll_ax_ is not None else 0.0, roll_ax_)
                if abs(roll_v) > 1e-4 and player and roll_ax_ is not None and not roll_game_:
                    ax = np.cross(cam_up, right)
                    n_ = np.linalg.norm(ax)
                    if n_ > 0.5:
                        ax, a_ = ax / n_, roll_v * dt
                        c_, s_ = math.cos(a_), math.sin(a_)
                        try:
                            for off in (PLAYER_ORIENT, PLAYER_ORIENT + 0x10):
                                r_ = rd(player + off)
                                r_ = r_ * c_ + np.cross(ax, r_) * s_ + ax * np.dot(ax, r_) * (1 - c_)
                                if np.isfinite(r_).all():
                                    pm.write_bytes(player + off, struct.pack("<3f", *r_), 12)
                        except Exception:
                            pass
                if (SPACE_ALIGN and player and fwd is not None and last_up is not None and BASE is not None
                        and float(np.dot(fwd, last_up)) < -math.sin(math.radians(SPACE_ALIGN_LOOK))):
                    try:
                        U0, B0, F0 = (rd(player + o_) for o_ in (PLAYER_ORIENT, PLAYER_ORIENT + 0x10, 0x3480))
                        U0 = unit(U0)
                        ang_ = math.acos(max(-1.0, min(1.0, float(np.dot(U0, last_up)))))
                        mgr_ = struct.unpack("<Q", pm.read_bytes(BASE + viewdir.DATA_PTR, 8))[0] + viewdir.MGR_OFF
                        def yp_of(U, B):
                            fh, lh = flat(B, U), flat(fwd, U)
                            p_ = math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(fwd, U))))))
                            y_ = (math.degrees(math.atan2(float(np.dot(np.cross(fh, lh), U)), float(np.dot(fh, lh))))
                                  if fh is not None and lh is not None else None)
                            return y_, p_
                        U1, B1, F1 = U0, B0, F0
                        if ang_ > math.radians(0.05):
                            ax_ = np.cross(U0, last_up)
                            n_ = float(np.linalg.norm(ax_))
                            ax_ = ax_ / n_ if n_ > 1e-6 else right
                            a_ = min(ang_, SPACE_ALIGN_RATE * dt)
                            c_, s_ = math.cos(a_), math.sin(a_)
                            rot_ = lambda r: r * c_ + np.cross(ax_, r) * s_ + ax_ * np.dot(ax_, r) * (1 - c_)
                            U1, B1, F1 = rot_(U0), rot_(B0), rot_(F0)
                        y0_, p0_ = yp_of(U0, B0)
                        y1_, p1_ = yp_of(U1, B1)
                        dy_ = ((y1_ - y0_ + 180.0) % 360.0 - 180.0) if y0_ is not None and y1_ is not None else 0.0
                        dp_ = p1_ - p0_
                        lo_ = -(CAM_PLANET_LIMIT - 2.0)
                        if p1_ < lo_:
                            dp_ += min(lo_ - p1_, SPACE_ALIGN_PITCH * dt)
                        if (dy_ or dp_) and np.isfinite([*U1, *B1, *F1]).all():
                            pm.write_bytes(player + PLAYER_ORIENT, struct.pack("<3f", *U1), 12)
                            pm.write_bytes(player + PLAYER_ORIENT + 0x10, struct.pack("<3f", *B1), 12)
                            pm.write_bytes(player + 0x3480, struct.pack("<3f", *F1), 12)
                            yc_, pc_ = struct.unpack("<2f", pm.read_bytes(mgr_ + CAM_ANGLES[0], 8))
                            yp_ = struct.pack("<2f", (yc_ + dy_ + 180.0) % 360.0 - 180.0, max(-84.0, min(84.0, pc_ + dp_)))
                            for off_ in CAM_ANGLES[:2]:
                                pm.write_bytes(mgr_ + off_, yp_, 8)
                    except Exception:
                        pass
            else:
                if roll_v:
                    roll_share(0.0, None)
                roll_v = 0.0
            pad_brake_ = pressed("BRAKE")
            if pressed("S") or pad_brake_:
                if (pad_brake_ or now - brake_tap < BRAKE_TAP) and now - brake_t > BRAKE_COOLDOWN:
                    brake_t, brake_tap, throttle = now, -9.0, 0.0
                    thr_lock = now + THROTTLE_DETENT + BRAKE_TIME
                    if JETPACK_POSE:
                        jet_relight = now + BRAKE_TIME + BRAKE_RELIGHT
                    if space:
                        sfx_any("power_down", "brake_boom")
                    else:
                        sfx_any("brake_wub", "power_down", "brake_boom")
                    print("HARD BRAKE", flush=True)
                else:
                    brake_tap = now
            hold_mode = SET.flight["afterburner_mode"] == "hold"
            if hold_mode:
                burner = down("SHIFT") and not ab_locked
            elif pressed("SHIFT"):
                if ab_locked:
                    print("afterburner cooling down", flush=True)
                else:
                    burner = not burner
                    burner_on_t = now
                    print("afterburner " + ("ON" if burner else "off"), flush=True)
            if (burner and not hold_mode and idle_since is not None
                    and now - max(idle_since, burner_on_t) >= BURNER_IDLE_DELAY
                    and float(np.linalg.norm(v)) < BURNER_IDLE_SPEED):
                burner = False
                status("afterburner off (you came to a stop)", "burner_off")
            burning = (burner or (cl > 0 and not space and SET.flight["climb_fires_afterburner"])) and not ab_locked
            if burning:
                ab_last = now
                if AB_FUEL_TIME > 0.0:  # AeroPak: 0 = never overheats (holds like ship boost)
                    ab_fuel -= dt / AB_FUEL_TIME
                if ab_fuel <= 0.0:
                    ab_fuel, ab_locked, burner, burning = 0.0, True, False, False
                    print("afterburner overheated: cooling down", flush=True)
            if burning and not burn_was:
                sfx("afterburner_on")
            burn_was = burning
            raw_caps_ = caps_key_down(now) and (space or cruise)
            if space and SET.cruise.get("boost_cruise", False) and down("SHIFT"):
                raw_caps_ = True  # AeroPak: in space, holding boost charges and raises the interplanetary cruise
            boom.rearm = SONIC_REARM_HOOK if caps_phys.ok(now) else SONIC_REARM
            caps_press_ = boom.key(now, raw_caps_)
            if cruise_prev and not cruise:
                cruise_lvl, ip_auto = 0.0, None
                if ip_charge:
                    audio.track_stop("ip_charge", IP_CHARGE_CUT)
                    ip_charge = False
            if space or cruise:
                n_tiers_ = len(CRUISE_TIERS)
                if not raw_caps_ and boom.armed:
                    ip_raise_ok = False
                if caps_press_ and fwd is not None and fin_ >= 0:
                    if cruise_mark(cruise_lvl) < 1 and ip_auto is None:
                        ip_auto, ip_raise_ok = ip_auto_origin(now, cruise_lvl), False
                        if IP_MODE == "mine":
                            audio.track_play("ip_charge", cruise_lvl * n_tiers_ * IP_CHARGE_TIME, volume=1.0, fade=0.03)
                            ip_charge = True
                        print(f"interplanetary charge-up: stage 1 in {(1.0 - cruise_lvl * n_tiers_) * IP_CHARGE_TIME:.2f} s",
                              flush=True)
                    else:
                        ip_raise_ok = True
                lvl0_ = cruise_lvl
                mark0_ = cruise_mark(cruise_lvl)
                if ip_auto is not None:
                    if fin_ < 0 or fwd is None:
                        ip_auto = None
                        if ip_charge:
                            audio.track_stop("ip_charge", IP_CHARGE_CUT)
                            ip_charge = False
                    else:
                        a_ = ip_auto_level(now, ip_auto)
                        cruise_lvl = max(cruise_lvl, a_)
                        if a_ >= 1.0 / n_tiers_ - 1e-9:
                            cruise_lvl, ip_auto = max(cruise_lvl, 1.0 / n_tiers_), None
                            lvl_lock = (now + CRUISE_DETENT, 1)
                hold_up_ = (raw_caps_ and ip_raise_ok and ip_auto is None and fwd is not None
                            and cruise_mark(cruise_lvl) >= 1)
                rate_ = (cruise_fill_rate(cruise_lvl) if hold_up_ else 0.0) + (fin_ / CRUISE_DRAIN if fin_ < 0 else 0.0)
                cruise_lvl, lvl_lock = cruise_level_step(cruise_lvl, rate_, dt, now, lvl_lock)
                mark1_ = cruise_mark(cruise_lvl)
                if mark1_ == 0:
                    ip_boomed = 0
                if mark1_ > mark0_ and mark1_ <= ip_boomed:
                    print(f"interplanetary threshold {mark0_} -> {mark1_} (boomed already this cruise)", flush=True)
                elif mark1_ > mark0_:
                    ip_boomed = mark1_
                    j_ = min(mark1_, len(IP_BOOM_SHOCK)) - 1
                    shock_seq, shock_k = shock_seq + 1, IP_BOOM_SHOCK[j_]
                    speedfx.punch(*IP_BOOM_PUNCH[j_])
                    warpfx_boom(IP_BOOM_SHOCK[j_])
                    PAD.buzz(*IP_BOOM_RUMBLE[j_])
                    if mark1_ == 1:
                        sfx("ip_stage1")
                        sfx("ip_boom1")
                    else:
                        sfx_any(*IP_BOOM_SOUNDS[j_])
                        if ip_hum and (mark1_ < n_tiers_ or not IP_GROWL):
                            audio.track_fade("ip_hum", ip_hum_volume(ip_hum_rate_now) * IP_HUM_DUCK[0], IP_HUM_DUCK[1])
                            ip_duck_t = now
                        elif ip_hum:
                            audio.track_fade("ip_hum", ip_hum_volume(ip_hum_rate_now) * IP_HUM_DUCK[0], 0.0)
                    print(f"interplanetary threshold {mark1_}: {cruise_cap(cruise_lvl) / 1000:.0f} km/s "
                          f"(boom {IP_BOOM_SHOCK[j_]:.1f})", flush=True)
                elif mark1_ < mark0_:
                    brake_fx_t = now
                    if mark1_ == 0 and IP_MODE == "mine":
                        sfx_any("ip_stage1_rev", "brake_boom")
                    else:
                        sfx("brake_boom")
                    print(f"interplanetary threshold {mark0_} -> {mark1_}", flush=True)
                if ip_charge and ip_auto is None and mark1_ == 0 and cruise_lvl < lvl0_:
                    audio.track_stop("ip_charge", IP_CHARGE_CUT)
                    ip_charge = False
                elif ip_charge and ip_auto is None and mark1_ >= 1:
                    ip_charge = False
                if cruise and cruise_lvl <= 0.0:
                    cruise, cruise_end, cruise_out = False, now, CRUISE_OUT
                    print("interplanetary cruise off (its level down to none)", flush=True)
                elif (not cruise and cruise_lvl > 0.0 and fwd is not None and now - cruise_end >= CRUISE_COOLDOWN
                      and (not SHIP_FEEL or cruise_mark(cruise_lvl) >= 1)):  # AeroPak: the jump comes after the charge
                    cruise, cruise_out, cruise_t0 = True, None, now
                    cruise_spd, warp_lr = max(float(np.linalg.norm(v)), CRUISE_MIN), 0.0
                    print(f"INTERPLANETARY CRUISE (level {cruise_lvl * 100:.0f} %)", flush=True)
            else:
                cruise_lvl, ip_auto = 0.0, None
            mk_ = cruise_mark(cruise_lvl)
            want_hum_ = cruise and IP_MODE == "mine" and mk_ >= 1 and (mk_ < len(CRUISE_TIERS) or not IP_GROWL)
            want_growl_ = IP_GROWL and cruise and IP_MODE == "mine" and mk_ >= len(CRUISE_TIERS)
            if want_hum_ and not ip_hum:
                audio.track_play("ip_hum", 0.0, loop=True, volume=IP_HUM_VOLUME,
                                 fade=IP_HUM_FADE_IN if not ip_growl else IP_HUM_HANDOFF)
                ip_hum, ip_hum_rate_now = True, 1.0
            elif ip_hum and not want_hum_:
                audio.track_stop("ip_hum", IP_HUM_HANDOFF if want_growl_ else IP_HUM_FADE_OUT)
                ip_hum, ip_duck_t = False, None
            if want_growl_ and not ip_growl:
                audio.track_play("ip_growl", 0.0, loop=True, volume=IP_GROWL_VOLUME, fade=IP_GROWL_FADE_IN)
                ip_growl = True
            elif ip_growl and not want_growl_:
                audio.track_stop("ip_growl", IP_GROWL_FADE_OUT)
                ip_growl = False
            if ip_hum:
                r_ = ip_hum_rate(cruise_lvl)
                if abs(r_ - ip_hum_rate_now) > 0.006 and now - ip_pitch_t >= 0.04:
                    audio.track_speed("ip_hum", r_)
                    if ip_duck_t is None:
                        audio.track_fade("ip_hum", ip_hum_volume(r_), 0.1)
                    ip_hum_rate_now, ip_pitch_t = r_, now
            if ip_duck_t is not None and (not ip_hum or now - ip_duck_t >= IP_HUM_DUCK[2]):
                if ip_hum:
                    audio.track_fade("ip_hum", ip_hum_volume(ip_hum_rate_now), IP_HUM_DUCK[3])
                ip_duck_t = None
            if ip_charge and not (space or cruise):
                audio.track_stop("ip_charge", IP_CHARGE_CUT)
                ip_charge = False
            cruise_prev = cruise
            if caps_press_ and not (space or cruise) and SB_AUTO:
                print(f"sonic boom: automatic -- it fires as you pass {SB_THRESHOLD * MPS_LEVEL:.0f} m/s "
                      "(settings.ini [boom] mode = manual for the pad's blasts)", flush=True)
            elif caps_press_ and not (space or cruise):
                gate_ = THROTTLE_MODE and (reversing or fin_ < 0 or throttle <= SONIC_GATE)
                if fwd is None:
                    pass
                elif gate_ or boom.sections() < 1:
                    boom.refuse(now)
                    sfx_any("boom_denied")
                    why_ = ("not while reversing" if reversing else "not while braking (S held)" if fin_ < 0 else
                            f"needs more than a quarter throttle (throttle {max(0.0, throttle) * 100:.0f} %)")
                    print("sonic boom: " + (why_ if gate_ else f"recharging ({boom.meter * 100:.0f} %)"), flush=True)
                else:
                    i_ = boom.fire(now)
                    aim_ = fwd * (fin_ if fin_ else fw)
                    if right is not None:
                        aim_ = aim_ + right * st
                    if cam_up is not None:
                        aim_ = aim_ + cam_up * cl
                    n_ = float(np.linalg.norm(aim_))
                    aim_ = aim_ / n_ if n_ > 0.3 else fwd
                    kick_ = SONIC_BLAST_KICK[i_ - 1] * SONIC_KICK_SCALE * ((KICK_SPEED or SPEED) / 18.0)
                    v = v + aim_ * kick_
                    sonic_t, sonic_k = now, SONIC_BLAST_K[i_ - 1]
                    sonic_carry = float(np.dot(aim_, fwd)) > 0.7
                    sonic = sonic_k
                    shock_seq, shock_k = shock_seq + 1, SONIC_BLAST_SHOCK[i_ - 1]
                    speedfx.punch(*SONIC_BLAST_PUNCH[i_ - 1])
                    warpfx_blast(i_)
                    if i_ >= SONIC_SECTIONS:
                        warpfx_boom(SONIC_BLAST_SHOCK[i_ - 1])
                    PAD.buzz(*SONIC_BLAST_RUMBLE[i_ - 1])
                    sfx_any(*SONIC_BLAST_SOUNDS[i_ - 1])
                    print(f"SONIC BOOM {i_}/{SONIC_SECTIONS} (+{kick_:.0f} m/s"
                          + ("" if sonic_carry else f", keys fw {fw:+.1f} st {st:+.1f} cl {cl:+.1f}")
                          + f"; meter {boom.meter * 100:.0f} %)", flush=True)
            vn_sb_ = float(np.linalg.norm(v)) / MPS_LEVEL
            if SB_AUTO and on and not (space or cruise or water) and fwd is not None:
                if (sb_armed and not sb_on and vn_sb_ >= SB_THRESHOLD
                        and not (THROTTLE_MODE and (reversing or fin_ < 0))):
                    sb_on, sb_armed = True, False
                    u_sb_ = v / max(1e-6, float(np.linalg.norm(v)))
                    kick_ = 0.0  # AeroPak: like a ship, passing the boom speed adds no kick or thrust
                    sonic_t, sonic_k, sonic_carry, sonic = now, 0.0, False, 0.0
                    shock_seq, shock_k = shock_seq + 1, SONIC_BLAST_SHOCK[-1]
                    speedfx.punch(*SONIC_BLAST_PUNCH[-1])
                    warpfx_blast(SONIC_SECTIONS)
                    warpfx_boom(SONIC_BLAST_SHOCK[-1])
                    PAD.buzz(*SONIC_BLAST_RUMBLE[-1])
                    sfx_any(*SONIC_BLAST_SOUNDS[-1])
                    print(f"SONIC BOOM at {vn_sb_ * MPS_LEVEL:.0f} m/s (+{kick_:.0f} m/s; its boost holds above "
                          f"{SB_THRESHOLD * SB_END * MPS_LEVEL:.0f} m/s)", flush=True)
                if sb_on and vn_sb_ < SB_THRESHOLD * SB_END:
                    sb_on = False
                    print(f"sonic boom over (slow below {SB_THRESHOLD * SB_REARM * MPS_LEVEL:.0f} m/s to re-arm it)",
                          flush=True)
                if not sb_armed and not sb_on and vn_sb_ < SB_THRESHOLD * SB_REARM:
                    sb_armed = True
                    print("sonic boom re-armed", flush=True)
            else:
                sb_on = False
                if not on:
                    sb_armed = True  # landing re-arms it
            if sonic > 0.0 and sonic_carry and fw <= 0:
                fw = 1
            if fw < 0 and now - brake_t < BRAKE_TIME:
                fw = 0
            was_dive = dive
            dive = not space and fw > 0 and steer.pitch <= (DIVE_EXIT if dive else DIVE_ENTER)
            if dive != was_dive:
                print("dive mode " + ("ON" if dive else "off"), flush=True)
                if dive:
                    cue("dive_on")
            boost = (AFTERBURNER if burning else 1.0) * (DIVE_SPEED if dive else 1.0) * (1.0 + (SONIC_BOOST - 1.0) * sonic)
            if sb_on:
                boost *= SB_HOLD
            sonic_fx = max(sonic, SB_FX) if sb_on else sonic
            v, want = fly_step(v, dt, fwd, right, cam_up, up, fw, st, cl, boost, 1.0 - (1.0 - SONIC_DRAG) * sonic,
                               (SPACE_DRAG_THRUST, SPACE_DRAG_COAST) if space else None,
                               None if space or not THROTTLE_MODE else HOVER_MOVE_SPEED)
            # AeroPak: like a ship, a hard turn bleeds a little speed (about 12% over a long hard turn); gentle ones don't
            sp_tb_ = float(np.linalg.norm(v))
            if (TURN_BLEED_K > 0.0 and turn_dir is not None and sp_tb_ > TURN_BLEED_FROM and ap is None
                    and launch is None and not cruise and pull is None and dt > 0.0):
                rate_ = math.degrees(math.acos(max(-1.0, min(1.0, float(np.dot(v / sp_tb_, turn_dir)))))) / dt
                x_ = min(1.0, max(0.0, (rate_ - TURN_BLEED_FREE) / (TURN_BLEED_FULL - TURN_BLEED_FREE)))
                if x_ > 0.0:
                    v = v * math.exp(-TURN_BLEED_K * x_ * dt)
            turn_dir = v / sp_tb_ if sp_tb_ > 1.0 else None
            if not space and now < entry_brake_until and up is not None:
                # AeroPak: arriving from space you can be doing 1 km/s+ a kilometre up: the atmosphere bleeds
                # the speed off and holds the dive back for a few seconds so you don't slam into the ground
                vn_e = float(np.linalg.norm(v))
                vmax_e = MAX_SPEED * MPS_LEVEL * ENTRY_MAX_K
                if vn_e > vmax_e:
                    v = v * max(vmax_e / vn_e, math.exp(-dt / ENTRY_BRAKE_TAU))
                vd_e = -float(np.dot(v, up))
                if vd_e > ENTRY_DESCENT:
                    v = v + up * ((vd_e - ENTRY_DESCENT) * (1.0 - math.exp(-dt / ENTRY_LEVEL_TAU)))
            if water and not space and not water_speed.lifted:
                vn_w = float(np.linalg.norm(v))
                if vn_w > WATER_MAX_SPEED:
                    v = v * (WATER_MAX_SPEED / vn_w)
            if cruise and (not space or (fw <= 0 and not THROTTLE_MODE) or now - brake_t < BRAKE_TIME or suspended
                           or fwd is None):
                cruise, cruise_end = False, now
                cruise_out = CRUISE_OUT if space else CRUISE_OUT_ATMO
                print("interplanetary cruise off" + ("" if space else ": into the atmosphere"), flush=True)
            cruise_h = None
            if cruise:
                cap = cruise_cap(cruise_lvl) if THROTTLE_MODE else CRUISE_MAX
                ob_ = obstacles()
                sp_ = float(np.linalg.norm(v))
                u_ = v / sp_ if sp_ > 1.0 else (fwd if fwd is not None else np.array([0.0, 0.0, 1.0]))
                if ob_ is not None:
                    shift_ = v * min(1.0, max(0.0, now - ob_[0]))
                    for rel0_, r_ in ob_[1]:
                        rel_ = rel0_ - shift_
                        dist_ = float(np.linalg.norm(rel_))
                        s_ = float(rel_ @ u_)
                        if s_ <= 0.0 or math.sqrt(max(0.0, dist_ * dist_ - s_ * s_)) > \
                                r_ + max(CRUISE_MARGIN[0] * r_, CRUISE_MARGIN[1]):
                            continue
                        h_ = dist_ - r_
                        cruise_h = h_ if cruise_h is None else min(cruise_h, h_)
                else:
                    nv_ = nav()
                    try:
                        if nv_ is not None and float((nv_[2] - rd(player + 0x360)) @ v) > 0.0:
                            cruise_h = nv_[1]
                    except Exception:
                        pass
                if cruise_h is not None and SHIP_FEEL:
                    if cruise_h < max(CRUISE_FLOOR, SHIP_PULSE_DROP):  # AeroPak: full pulse speed, then out
                        cruise, cruise_end, cruise_out = False, now, CRUISE_OUT_ATMO
                        cruise_spd = CRUISE_OUT_SPEED
                        sp_ = float(np.linalg.norm(v))
                        if sp_ > CRUISE_OUT_SPEED:
                            v = v * (CRUISE_OUT_SPEED / sp_)
                        print(f"pulse drops out: {cruise_h / 1000:.1f} km above the planet", flush=True)
                elif cruise_h is not None:
                    top_ = max(CRUISE_MAX, min(CRUISE_FAR[0], cruise_h / CRUISE_FAR[1])) * cap / CRUISE_MAX
                    cap = min(top_, max(CRUISE_MIN, CRUISE_K * cruise_h))
                    if cruise_h < CRUISE_FLOOR:
                        cruise, cruise_end, cruise_out = False, now, CRUISE_OUT_ATMO
                        print(f"interplanetary cruise off: {cruise_h:.0f} m above the ground", flush=True)
            if cruise:
                x_ = math.log(max(1.0, cruise_spd))
                gap_ = math.log(max(1.0, cap)) - x_
                w_ = WARP_W_UP if gap_ > 0 else WARP_W_DOWN
                warp_lr += (w_ * w_ * gap_ - 2.0 * w_ * warp_lr) * dt
                cruise_spd = math.exp(x_ + warp_lr * dt)
                if cruise_h is not None:
                    lim_ = max(CRUISE_MIN, (cruise_h - 0.5 * CRUISE_FLOOR) / CRUISE_AHEAD)
                    if SHIP_FEEL:  # AeroPak: ease down on the way in, arriving at the exit speed as it drops out
                        lim_ = min(lim_, max(CRUISE_OUT_SPEED, SHIP_PULSE_APPROACH_K * (cruise_h - SHIP_PULSE_DROP)))
                    if cruise_spd > lim_:
                        cruise_spd, warp_lr = lim_, min(0.0, warp_lr)
                sp_ = float(np.linalg.norm(v))
                d_ = v / sp_ if sp_ > 1.0 else fwd
                d_ = d_ + (fwd - d_) * ease(dt, CRUISE_TURN)
                n_ = float(np.linalg.norm(d_))
                v = (d_ / n_ if n_ > 1e-6 else fwd) * cruise_spd
            elif cruise_out is not None:
                sp_ = float(np.linalg.norm(v))
                if sp_ <= CRUISE_OUT_SPEED * 1.02:
                    cruise_out, warp_lr = None, 0.0
                elif cruise_out == CRUISE_OUT:
                    # AeroPak: in space, drop out of warp smoothly to the pulse drive's exit speed
                    if warp_lr > 0.0:
                        warp_lr = 0.0
                    gap_ = math.log(CRUISE_OUT_SPEED) - math.log(sp_)
                    warp_lr += (WARP_W_EXIT ** 2 * gap_ - 2.0 * WARP_W_EXIT * warp_lr) * dt
                    v = v * max(CRUISE_OUT_SPEED / sp_, math.exp(warp_lr * dt))
                else:
                    v = v * max(CRUISE_OUT_SPEED / sp_, math.exp(-dt / cruise_out))
            cruise_fx += ((1.0 if cruise else 0.0) - cruise_fx) * ease(dt, 0.2 if cruise else 0.8)
            # AeroPak: AeroPull
            # AeroPak: Cross is AeroPull while flying in space. Aimed at a noncombatant (planet, station, freighter,
            # the Anomaly) a press places an invisible beacon on it; the next press pulls you to the beacon. Aimed
            # at nothing it pulls to, Cross is the blaster (the game's own fire, while held).
            btn_ = on and aeropull_btn()
            press_ = btn_ and not ap_btn_was
            ap_btn_was = btn_
            if ap is None and ap_pending is not None and on and player and now - on_since > 0.3:
                tg_ = ap_pending  # AeroPak: the on-foot pull, now that you're up
                ap_pending, cruise, cruise_lvl, ip_auto = None, False, 0.0, None
                ap = dict(t=tg_, i=0, spd=max(float(np.linalg.norm(v)), CRUISE_MIN), lr=0.0, t0=now, planet=not space)
                ap_say = now
                status(f"AeroPull: pulling you to {tg_['name']}", "ready")
            elif not on:
                ap_pending = None
            ld_aim_ = bool(LAUNCH_ON and on and not space and not water and fwd is not None and up is not None
                           and float(np.dot(fwd, up)) < -LAUNCH_LOOK and float(np.linalg.norm(v)) < LAUNCH_HOVER)
            if AP_ON and on and player and fwd is not None and pull is None and (space or not water) and launch is None:
                ap_up_ = None if space else up
                if now >= ap_sight_t and ap is None:
                    ap_sight_t = now + AP_SIGHT_EVERY
                    try:
                        ap_sight = aeropull_pick(rd(player + 0x360), fwd, None, ap_up_)
                    except Exception:
                        ap_sight = None
                    if ap_sight is not None and (ap_seen is None or ap_seen != ap_sight["name"]):
                        print(f"AeroPull: {ap_sight['name']} in your sights (Cross: place a beacon)", flush=True)
                        try:
                            PAD.buzz(0.15, 0.0, 0.08, now)  # AeroPak: a light tick: something to pull is in your sights
                        except Exception:
                            pass
                    ap_seen = ap_sight["name"] if ap_sight is not None else None
                if press_ and ap is None and ap_sight is None:
                    try:  # AeroPak: a fresh, more forgiving look at the moment you press
                        ap_sight = aeropull_pick(rd(player + 0x360), fwd, AP_PRESS_CONE, ap_up_)
                    except Exception:
                        ap_sight = None
                if press_ and ap is not None:
                    status("AeroPull let go")
                    ap, BLAST[0] = None, False
                elif press_ and ap_beacon is not None and (ap_sight is None or ap_sight["name"] == ap_beacon["name"]):
                    tg_ = ap_beacon
                    cruise, cruise_lvl, ip_auto = False, 0.0, None
                    ap = dict(t=tg_, i=0, spd=max(float(np.linalg.norm(v)), CRUISE_MIN), lr=0.0, t0=now,
                              planet=bool(tg_.get("planet")))
                    ap_say, ap_beacon = now, None
                    landing = auto_land = tg_["kind"] == "planet"  # AeroPak: a pull to a planet ends as a landing on it
                    status(f"AeroPull: pulling you to {tg_['name']}", "ready")
                elif press_ and ap_sight is not None:
                    ap_beacon = ap_sight
                    TAG_UNTIL[0] = now + 0.25  # AeroPak: the game's own tag marks it
                    tag_chk = (now + 1.5, hud_tags())
                    status(f"AeroPull beacon on {ap_beacon['name']}: press Cross again to be pulled there", "speed_up")
                BLAST[0] = bool(btn_ and ap is None and ap_sight is None and ap_beacon is None and launch_c is None
                                and not ld_aim_)
                if BLAST[0] and press_ and not ap_told:
                    ap_told = True
                    print("blaster (nothing to pull in your sights)", flush=True)
                if not btn_:
                    ap_told = False
            else:
                ap_sight, ap_seen = (ap_sight if ap is not None else None), None
                BLAST[0] = bool(btn_ and launch_c is None and not ld_aim_)
                if not on or (ap_beacon is not None and bool(ap_beacon.get("planet")) == space):
                    ap_beacon = None
            if tag_chk is not None and now >= tag_chk[0]:
                n_ = hud_tags()
                print("AeroPull beacon: the game's tag " + ("shows on your HUD" if n_ > tag_chk[1] >= 0 else
                      f"did not show (Tagged markers {tag_chk[1]} -> {n_})"), flush=True)
                tag_chk = None
            aeropull_guard(ap is not None or ap_sight is not None)
            if ap is not None and ((space if ap.get("planet") else not space) or not on or fin_ < 0 or now - brake_t < BRAKE_TIME or not player):
                status("AeroPull let go" + (" (braked)" if fin_ < 0 or now - brake_t < BRAKE_TIME else ""))
                ap = None
                landing = False  # AeroPak: braking out of a pull calls off the landing too (no restart every frame)
            if ap is not None:
                try:
                    me_ap = rd(player + 0x360)
                    tg_ = ap["t"] if ap.get("planet") else next((t for t in aeropull_targets(me_ap, True) if t["kind"] == ap["t"]["kind"]
                                and (t["kind"] != "planet" or abs(t["size"] - ap["t"]["size"]) < 0.01 * ap["t"]["size"])
                                and (t["kind"] != "marker" or t.get("slot") == ap["t"].get("slot"))),
                               None)
                except Exception:
                    me_ap, tg_ = None, None
                if tg_ is None or me_ap is None:
                    status("AeroPull let go (lost the target)")
                    ap = None
                else:
                    if ap["t"].get("spot") is not None and tg_["kind"] == "planet":
                        tg_ = spot_target(tg_, ap["t"]["spot"])
                    n_old_, n_new_ = len(ap["t"]["pts"]), len(tg_["pts"])
                    if n_new_ != n_old_:  # AeroPak: the path changed shape (around the station): keep the place from the end
                        ap["i"] = max(0, n_new_ - (n_old_ - ap["i"]))
                    ap["t"] = tg_
                    cruise_lvl, ip_auto = 0.0, None
                    pts_ = tg_["pts"]
                    i_ = min(ap["i"], len(pts_) - 1)
                    if i_ < len(pts_) - 1 and float(np.linalg.norm(pts_[i_] - me_ap)) < max(200.0, ap["spd"] * 1.0):
                        i_ = ap["i"] = i_ + 1
                    end_ = AP_END[tg_["kind"]]
                    last_ = i_ == len(pts_) - 1
                    to_ = pts_[i_] - me_ap
                    dist_ = float(np.linalg.norm(to_))
                    left_ = dist_ + sum(float(np.linalg.norm(pts_[k + 1] - pts_[k])) for k in range(i_, len(pts_) - 1))
                    want_ = min(AP_MAX_PLANET if ap.get("planet") else AP_MAX, max(end_, left_ / AP_TAU))
                    if want_ > ap["spd"]:
                        x_ = math.log(max(1.0, ap["spd"]))
                        g_ = math.log(want_) - x_
                        ap["lr"] += (AP_W_UP * AP_W_UP * g_ - 2.0 * AP_W_UP * ap["lr"]) * dt
                        ap["spd"] = min(want_, math.exp(x_ + max(0.0, ap["lr"]) * dt))
                    else:
                        ap["spd"], ap["lr"] = want_, 0.0
                    sp_ = float(np.linalg.norm(v))
                    # AeroPak: the pull keeps its own heading: the camera (and the stick) can look anywhere
                    d0_ = ap.get("d")
                    if d0_ is None:
                        d0_ = v / sp_ if sp_ > 1.0 else fwd
                    dt_ = to_ / max(dist_, 1e-3)
                    ang_ = math.acos(max(-1.0, min(1.0, float(d0_ @ dt_))))
                    if ang_ > 1e-4:
                        k_ = min(1.0, AP_TURN * dt / ang_) if dist_ > ap["spd"] * 2.0 else min(1.0, 4.0 * dt)
                        d1_ = d0_ + (dt_ - d0_) * k_
                        d1_ = d1_ / max(1e-6, float(np.linalg.norm(d1_)))
                    else:
                        d1_ = dt_
                    ap["d"] = d1_
                    v = d1_ * ap["spd"]
                    # AeroPak: past what the game lets a body move (~20 km/s, and it fights you near a planet),
                    # carry you in quick short jumps along the path (like the station / freighter hops)
                    if AP_JUMPS and ap["spd"] > AP_JUMP_FROM:
                        lj_ = ap.get("jt", now - dt)
                        if (ap.get("jreq") is None or warp_done(ap["jreq"]) or now - lj_ > 0.25) and now - lj_ >= AP_JUMP_EVERY:
                            step_ = min(ap["spd"] * (now - lj_), max(0.0, left_ - end_ * AP_TAU))
                            if step_ > 1.0:
                                w_ = me_ap + d1_ * step_
                                ap["jreq"] = warp_to(tuple(w_), tuple(float(round(x / 1024.0) * 1024.0) for x in w_),
                                                     tuple(d1_ * min(ap["spd"], AP_JUMP_FROM)), tuple(d1_))
                            ap["jt"] = now
                        v = d1_ * min(ap["spd"], AP_JUMP_FROM)
                    if now >= ap_say:
                        ap_say = now + 1.0
                        eta_ = AP_TAU * math.log(max(1.0, left_ / max(1.0, end_ * AP_TAU))) + 1.0
                        print(f"AeroPull: {tg_['name']} in {eta_:.0f} s ({left_ / 1000:.1f} km, {ap['spd']:.0f} m/s)",
                              flush=True)
                    if last_ and (dist_ < max(15.0, ap["spd"] * dt * 2.0) or ap["spd"] <= end_ * 1.02 and dist_ < end_ * 1.5):
                        ax_ = tg_["axis"]
                        v = (ax_ if ax_ is not None else d1_) * end_
                        status(f"AeroPull: at {tg_['name']}", "ready")
                        if ap.get("planet"):
                            landing = auto_land = True  # AeroPak: on a planet the pull ends in a landing there
                            ground_ref = sea_alt_at(tg_["aim"], me_ap)  # the marker sits on the ground there
                        ap = None
            try:
                tgt_ = ap["t"] if ap is not None else ap_beacon  # AeroPak: the hand reaches for the beacon too
                aeropull_share((tgt_["aim"] - rd(player + 0x360)) if (tgt_ is not None and player) else None,
                               1.0 if tgt_ is not None else 0.0)
            except Exception:
                aeropull_share(None)
            if not cruise and cruise_fx < 0.01:
                cruise_fx = 0.0
            if PULL_ON and space and pull is None and player and now >= dock_check:
                dock_check = now + 0.1
                dt_ = dock_tunnel()
                if dt_ is not None:
                    try:
                        rel_ = rd(player + 0x360) - dt_[0]
                    except Exception:
                        rel_ = None
                    if rel_ is not None and not in_anomaly(rel_ + dt_[0], dt_[0]):
                        s_ = -float(rel_ @ dt_[1])
                        r_ = float(np.linalg.norm(rel_ + dt_[1] * s_))
                        if PULL_MOUTH[0] < s_ < PULL_MOUTH[1] and r_ < PULL_RADIUS and float(v @ dt_[1]) > PULL_IN_SPEED:
                            cruise = False
                            pull = {"phase": "out", "t": now, "te": dt_[0], "ax": dt_[1],
                                    "spd": max(float(v @ dt_[1]), 20.0)}
                            status("the Space Anomaly's pull has you", "ready")
            if PULL_ON and pull is None and player and now >= pull_out_check:
                pull_out_check = now + 0.1
                try:
                    me_ = rd(player + 0x360)
                except Exception:
                    me_ = None
                z_ = PULL_EXIT_ZONE
                if (me_ is not None and float(v[2]) > 5.0
                        and z_[0][0] < me_[0] < z_[0][1] and z_[1][0] < me_[1] < z_[1][1] and z_[2][0] < me_[2] < z_[2][1]):
                    dt_ = dock_tunnel()
                    if dt_ is not None and in_anomaly(me_, dt_[0]):
                        pull = {"phase": "exit", "t": now, "te": dt_[0], "ax": dt_[1], "spd": max(float(v[2]), 20.0)}
                        status("the Space Anomaly takes you out", "ready")
            if PULL_ON and pull is None and player and now >= st_check:
                st_check = now + 0.1
                sf_ = station()
                if sf_ is not None:
                    O_, R_, plug_, rel_ = sf_
                    try:
                        l_ = R_ @ (rd(player + 0x360) - O_)
                    except Exception:
                        l_ = None
                    if l_ is not None:
                        rad_ = float(np.hypot(l_[0] - plug_[0], l_[1] - plug_[1]))
                        vz_ = float(R_[2] @ v)
                        if (space and ST_CATCH[0] < l_[2] - plug_[2] < ST_CATCH[1] and rad_ < ST_RADIUS
                                and vz_ < -PULL_IN_SPEED):
                            cruise = False
                            pull = {"phase": "st_in", "t": now, "st": sf_, "spd": max(-vz_, 20.0)}
                            status("the space station's pull has you", "ready")
                        elif (-ST_TUBE_FROM < l_[2] - plug_[2] < -ST_HOP * 0.5 and rad_ < ST_TUBE and vz_ > 5.0):
                            pull = {"phase": "st_out", "t": now, "st": sf_, "spd": max(vz_, 20.0)}
                            status("the space station takes you out", "ready")
            if PULL_ON and pull is None and player and now >= fr_hop_until:
                fr_ = freighter()
                if fr_ is not None:
                    O_, R_, dz_, dy_, xs_ = fr_
                    try:
                        l_ = R_ @ (rd(player + 0x360) - O_)
                    except Exception:
                        l_ = None
                    z2_ = freighter_hop(l_, R_ @ v, dz_, dy_, xs_) if l_ is not None else None
                    if z2_ is not None:
                        w_ = O_ + R_.T @ np.array([l_[0], l_[1], z2_])
                        vn_ = float(np.linalg.norm(v))
                        warp_to(tuple(w_), tuple(float(round(x / 1024.0) * 1024.0) for x in w_), tuple(v),
                                tuple(v / vn_) if vn_ > 1e-3 else (0.0, 0.0, -1.0))
                        fr_hop_until = now + 0.6
                        cruise = False
                        print(f"freighter: hopped {'in through' if z2_ > dz_ + FR_WALL else 'out through'} the hangar's "
                              f"wall (at {l_[0]:.0f} {l_[1]:.0f} {l_[2]:.0f}, {vn_:.0f} m/s)", flush=True)
            if DOCK_ON and space and dock is None and player and now >= dock_check:
                dock_check = now + 0.1
                dt_ = dock_tunnel()
                if dt_ is not None:
                    try:
                        rel_ = rd(player + 0x360) - dt_[0]
                    except Exception:
                        rel_ = None
                    if rel_ is not None:
                        s_ = -float(rel_ @ dt_[1])
                        r_ = float(np.linalg.norm(rel_ + dt_[1] * s_))
                        if DOCK_MOUTH[0] < s_ < DOCK_MOUTH[1] and r_ < DOCK_RADIUS and float(v @ dt_[1]) > DOCK_IN_SPEED:
                            cruise = False
                            dock, force_toggle = {"state": "call", "t": now}, True
                            status("into the Space Anomaly: your starship docks you", "ready")
            if suspended and space:
                v = v * math.exp(-DRAG_COAST * dt)
            elif suspended and now - unfocused_since > 60.0:
                v = v + up * ((-4.0 - float(np.dot(v, up))) * ease(dt, 0.5))
            if now - brake_t < BRAKE_TIME:
                v = v * math.exp(-(SPACE_BRAKE_RATE if space else BRAKE_RATE)
                                 * math.sin(math.pi * (now - brake_t) / BRAKE_TIME) * dt)
            if water and not space and player and fw == 0 and cl == 0 and not stalled:
                try:
                    p_ = rd(player + 0x360)
                    if hold_pos is None:
                        hold_pos = p_
                        depth_hold.reset()
                    vt_, stale_ = depth_hold.step(float(np.dot(p_ - hold_pos, up)), now, dt)
                    if stale_ and now >= water_stale_quiet:
                        stale_now = True
                    elif stale_:
                        hold_pos = None
                    v = v + up * (vt_ - float(np.dot(v, up)))
                except Exception:
                    hold_pos = None
            else:
                hold_pos = None
            skimming = False
            if water and cl < 0 and surf_pt is not None:
                try:
                    if float(np.dot(rd(player + 0x360) - surf_pt, up)) < -SKIM_DIVE:
                        skim_ok = False
                except Exception:
                    pass
            if (SKIM and water and not space and player and fw != 0 and cl == 0 and skim_ok and surf_pt is not None
                    and now - surf_t < SKIM_FRESH and not stalled and pull is None and fwd is not None):
                try:
                    h_ = float(np.dot(rd(player + 0x360) - surf_pt, up))
                    el_ = math.degrees(math.asin(max(-1.0, min(1.0, float(np.dot(fwd, up))))))
                    vz_ = skim_vz(h_, el_)
                    if vz_ is not None:
                        v = v + up * (vz_ - float(np.dot(v, up)))
                        skimming = True
                except Exception:
                    pass
            if GSKIM and on and not space and not water and pull is None and not landing and not stalled:
                # AeroPak 2026-12-13: ground skim (see GSKIM)
                vd_g = float(np.dot(v, up))
                vh_g = v - up * vd_g
                hs_g = float(np.linalg.norm(vh_g))
                if hs_g >= GSKIM_MIN_SPEED and now - last_blocked < 0.05 and vd_g < 0.0:
                    if now > gskim_until:
                        gskim_t0 = now
                        print(f"surface skim: {hs_g:.0f} m/s along the ground", flush=True)
                    gskim_until = now + GSKIM_HOLD
                    want_vd = GSKIM_LIFT
                elif now < gskim_until and vd_g < -GSKIM_SINK:
                    want_vd = -GSKIM_SINK
                else:
                    want_vd = None
                if want_vd is not None and hs_g > 1e-3:
                    sp_g = float(np.linalg.norm(v))  # same speed: what went down now goes along
                    k_g = math.sqrt(max(0.0, sp_g * sp_g - want_vd * want_vd)) / hs_g
                    v = vh_g * k_g + up * want_vd
            if pull is not None:
                pd_ = None
                try:
                    me_ = rd(player + 0x360)
                except Exception:
                    me_ = None
                if me_ is not None and pull["phase"] in ("out", "in", "exit", "away", "st_in", "st_out"):
                    if pull.get("sp") is None or pull.get("sph") != pull["phase"]:
                        pull.update(sp=me_, spt=now, sph=pull["phase"])
                    elif float(np.linalg.norm(me_ - pull["sp"])) > 3.0:
                        pull.update(sp=me_, spt=now)
                    elif now - pull["spt"] > PULL_STALL:
                        status("something's in the way: the pull lets you go", "error")
                        pull, me_ = None, None
                        v = np.zeros(3)
                if pull is None:
                    pass
                elif me_ is None or now - pull["t"] > PULL_TIMEOUT:
                    status("the pull lost you: flying on", "error")
                    pull = None
                elif pull["phase"] == "out":
                    dt2_ = dock_tunnel()
                    if dt2_ is not None:
                        pull["te"], pull["ax"] = dt2_
                    te_, ax_ = pull["te"], pull["ax"]
                    rel_ = me_ - te_
                    s_ = -float(rel_ @ ax_)
                    pull["spd"] = min(PULL_MAX, pull["spd"] + PULL_ACC * dt)
                    v = ax_ * pull["spd"] + _centre(rel_ + ax_ * s_)
                    pd_ = ax_
                    if s_ < PULL_WARP:
                        pull.update(phase="warp", req=warp_to(PULL_INSIDE, PULL_INSIDE_OFF, (0.0, 0.0, -pull["spd"] * 0.6),
                                                              (0.0, 0.0, -1.0)), wt=now)
                elif pull["phase"] == "warp":
                    v = np.array([0.0, 0.0, -pull["spd"] * 0.6])
                    pd_ = np.array([0.0, 0.0, -1.0])
                    if warp_done(pull["req"]) and in_anomaly(me_, pull["te"]):
                        pull.update(phase="in", k=0, spd=pull["spd"] * 0.6)
                    elif now - pull["wt"] > 3.0:
                        status("the pull couldn't take you through: flying on", "error")
                        pull = None
                elif pull["phase"] in ("st_in", "st_out", "st_hop"):
                    O_, R_, plug_, rel_ = pull["st"]
                    l_ = R_ @ (me_ - O_)
                    dz_ = l_[2] - plug_[2]
                    if pull["phase"] == "st_hop":
                        pd_ = pull["dir"]
                        v = pd_ * pull["spd"]
                        if warp_done(pull["req"]) and (dz_ * pull["side"]) > 1.0:
                            pull.update(phase=pull["back"])
                            pull.pop("sp", None)
                        elif now - pull["wt"] > 2.0:
                            status("the pull couldn't get you past the station's wall: flying on", "error")
                            pull = None
                    else:
                        inward_ = pull["phase"] == "st_in"
                        if inward_ and dz_ < -ST_HOP * 0.5:
                            tgt_ = rel_ if l_[2] < rel_[2] + 80.0 else np.array([plug_[0], plug_[1], rel_[2] + 60.0])
                            if l_[2] > rel_[2] + 80.0:
                                tgt_ = np.array([plug_[0], plug_[1], l_[2] - 60.0])
                            left_ = float(np.linalg.norm(rel_ - l_))
                            want_ = min(ST_IN_MAX, PULL_IN_SLOW * left_ + 1.0)
                        else:
                            tgt_ = np.array([plug_[0], plug_[1], l_[2] + (-60.0 if inward_ else 60.0)])
                            want_ = ST_IN_MAX if inward_ else (PULL_MAX if dz_ < ST_OUT_END - 80.0 else PULL_OUT_SPEED)
                        pull["spd"] += max(-PULL_ACC * dt, min(PULL_ACC * dt, want_ - pull["spd"]))
                        d_ = tgt_ - l_
                        dn_ = float(np.linalg.norm(d_))
                        dl_ = d_ / dn_ if dn_ > 1e-3 else np.array([0.0, 0.0, -1.0 if inward_ else 1.0])
                        side_ = np.array([d_[0], d_[1], 0.0])
                        v_l = dl_ * pull["spd"]
                        if not (inward_ and dz_ < -ST_HOP * 0.5):
                            v_l = np.array([0.0, 0.0, (-1.0 if inward_ else 1.0) * pull["spd"]]) + _centre(-side_)
                        v = R_.T @ v_l
                        pd_ = v / max(1e-3, float(np.linalg.norm(v)))
                        hop_ = (inward_ and 0.0 < dz_ < ST_HOP * 0.7) or (not inward_ and -ST_HOP * 0.7 < dz_ < 0.0)
                        if hop_:
                            l2_ = np.array([plug_[0], plug_[1], plug_[2] + (-ST_HOP if inward_ else ST_HOP)])
                            w_ = O_ + R_.T @ l2_
                            pull.update(phase="st_hop", back=pull["phase"], side=(-1.0 if inward_ else 1.0), wt=now,
                                        dir=pd_, req=warp_to(tuple(w_), tuple(float(round(x / 1024.0) * 1024.0) for x in w_),
                                                             tuple(v), tuple(pd_)))
                        elif inward_ and dz_ < 0.0 and float(np.linalg.norm(rel_ - l_)) < 2.5:
                            v = np.zeros(3)
                            pull = None
                            su_ = unit(R_[1])
                            if su_ is not None:
                                up = last_up = su_
                                if steer is not None:
                                    steer.set_up(up)
                            status("inside the space station: the pull lets you go", "ready")
                        elif not inward_ and dz_ > ST_OUT_END:
                            v = R_[2] * PULL_OUT_SPEED
                            pull = None
                            status("out of the space station: the pull lets you go", "ready")
                elif pull["phase"] == "hop":
                    pd_ = pull["dir"]
                    v = pd_ * pull["spd"]
                    if warp_done(pull["req"]) and (me_[2] - PULL_WALL_Z) * pull["side"] > 1.0:
                        pull.update(phase=pull["back"])
                        pull.pop("sp", None)
                    elif now - pull["wt"] > 2.0:
                        status("the pull couldn't get you past its wall: flying on", "error")
                        pull = None
                elif pull["phase"] == "exit":
                    (cx_, cy_), _ = PULL_EXIT_AXIS
                    pull["spd"] = min(PULL_MAX if me_[2] > PULL_WALL_Z else 40.0, pull["spd"] + PULL_ACC * dt)
                    pd_ = np.array([0.0, 0.0, 1.0])
                    v = pd_ * pull["spd"] + _centre(np.array([me_[0] - cx_, me_[1] - cy_, 0.0]))
                    if PULL_WALL_Z - PULL_HOP < me_[2] < PULL_WALL_Z:
                        w_ = (float(me_[0]), float(me_[1]), PULL_WALL_Z + PULL_HOP)
                        pull.update(phase="hop", back="exit", side=1.0, wt=now, dir=pd_,
                                    req=warp_to(w_, PULL_INSIDE_OFF, tuple(v), (0.0, 0.0, 1.0)))
                    if me_[2] > PULL_EXIT_WARP:
                        dt2_ = dock_tunnel()
                        if dt2_ is not None:
                            pull["te"], pull["ax"] = dt2_
                        te_, ax_ = pull["te"], pull["ax"]
                        w_ = te_ - ax_ * PULL_OUT_AT
                        pull.update(phase="exitwarp", wt=now, req=warp_to(
                            tuple(w_), tuple(float(round(x / 1024.0) * 1024.0) for x in w_),
                            tuple(-ax_ * pull["spd"] * 0.7), tuple(-ax_)))
                elif pull["phase"] == "exitwarp":
                    pd_ = np.array([0.0, 0.0, 1.0])
                    v = pd_ * pull["spd"] * 0.7
                    if warp_done(pull["req"]) and not in_anomaly(me_, pull["te"]):
                        pull.update(phase="away", spd=pull["spd"] * 0.7)
                    elif now - pull["wt"] > 3.0:
                        status("the Space Anomaly couldn't put you out: flying on", "error")
                        pull = None
                elif pull["phase"] == "away":
                    dt2_ = dock_tunnel()
                    if dt2_ is not None:
                        pull["te"], pull["ax"] = dt2_
                    te_, ax_ = pull["te"], pull["ax"]
                    rel_ = me_ - te_
                    s_ = -float(rel_ @ ax_)
                    want_ = PULL_OUT_SPEED + max(0.0, PULL_OUT_END - s_) * 0.5
                    pull["spd"] += max(-PULL_ACC * dt, min(PULL_ACC * dt, min(PULL_MAX, want_) - pull["spd"]))
                    pd_ = -ax_
                    v = pd_ * pull["spd"] + _centre(rel_ + ax_ * s_)
                    if s_ > PULL_OUT_END:
                        v = pd_ * PULL_OUT_SPEED
                        pull = None
                        status("out of the Space Anomaly: the pull lets you go", "ready")
                if pull is not None and pull["phase"] == "in" and PULL_WALL_Z < me_[2] < PULL_WALL_Z + PULL_HOP:
                    w_ = (float(me_[0]), float(me_[1]), PULL_WALL_Z - PULL_HOP)
                    d_ = np.array(w_) - me_
                    pull.update(phase="hop", back="in", side=-1.0, wt=now, dir=d_ / max(1e-3, float(np.linalg.norm(d_))),
                                req=warp_to(w_, PULL_INSIDE_OFF, tuple(v), (0.0, 0.0, -1.0)))
                    while pull["k"] < len(PULL_PATH) - 1 and PULL_PATH[pull["k"]][2] > PULL_WALL_Z - PULL_HOP:
                        pull["k"] += 1
                if pull is not None and pull["phase"] == "in":
                    end_ = np.array(PULL_PATH[-1])
                    while pull["k"] < len(PULL_PATH) - 1 and float(np.linalg.norm(np.array(PULL_PATH[pull["k"]]) - me_)) < 30.0:
                        pull["k"] += 1
                    tgt_ = np.array(PULL_PATH[pull["k"]])
                    left_ = float(np.linalg.norm(tgt_ - me_)) + sum(
                        float(np.linalg.norm(np.array(PULL_PATH[i + 1]) - np.array(PULL_PATH[i])))
                        for i in range(pull["k"], len(PULL_PATH) - 1))
                    want_ = min(PULL_IN_MAX, PULL_IN_SLOW * left_ + 1.0)
                    pull["spd"] += max(-PULL_ACC * dt, min(PULL_ACC * dt, want_ - pull["spd"]))
                    d_ = tgt_ - me_
                    dn_ = float(np.linalg.norm(d_))
                    pd_ = d_ / dn_ if dn_ > 1e-3 else np.array([0.0, 0.0, -1.0])
                    v = pd_ * pull["spd"]
                    if float(np.linalg.norm(end_ - me_)) < 2.5:
                        v = np.zeros(3)
                        pull = None
                        up = last_up = np.array(ANOMALY_UP)
                        if steer is not None:
                            steer.set_up(up)
                        status("inside the Space Anomaly: the pull lets you go", "ready")
                if pull is not None and pd_ is not None:
                    pull["dir"] = pd_
            # AeroPak: the ground launch (charge with Cross aimed down at a hover, let go to fly up into space)
            if LAUNCH_ON and on and not space and not water and ap is None and launch is None and player:
                aim_dn_ = fwd is not None and up is not None and float(np.dot(fwd, up)) < -LAUNCH_LOOK
                if btn_ and aim_dn_ and (launch_c is not None or (press_ and float(np.linalg.norm(v)) < LAUNCH_HOVER
                                                                  and ap_sight is None)):
                    if launch_c is None:
                        launch_c, launch_bz = now, now
                        status("gravity tool: charging (let go to launch)", "speed_up")
                    k_l_ = min(1.0, (now - launch_c) / LAUNCH_CHARGE)
                    if now >= launch_bz:
                        launch_bz = now + 0.12
                        try:
                            PAD.buzz(0.1 + 0.5 * k_l_, 0.4 * k_l_, 0.1, now)
                        except Exception:
                            pass
                elif launch_c is not None:
                    if not btn_ and now - launch_c >= LAUNCH_CHARGE:
                        launch = dict(t=now)
                        landing = False
                        status("gravity tool: LAUNCH", "speed_up")
                        try:
                            PAD.buzz(0.9, 0.9, 0.35, now)
                        except Exception:
                            pass
                    elif not btn_:
                        status("gravity tool: not charged long enough")
                    launch_c = None
            else:
                launch_c = None
            if launch is not None:
                if space:
                    status("gravity tool: out of the atmosphere", "ready")
                    launch = None
                elif not on or fin_ < 0 or now - brake_t < BRAKE_TIME or now - launch["t"] > LAUNCH_MAX_T or up is None:
                    status("gravity tool: launch stopped")
                    launch = None
                else:
                    v = up * min(LAUNCH_SPEED, LAUNCH_V0 + LAUNCH_ACC * (now - launch["t"]))
            # AeroPak: a graceful landing (Square held near the ground or a planet)
            if not landing:
                auto_land = False
                kinetic = False
            if landing and on:
                # AeroPak: thrust during a pull, or the landing after one, doesn't call it off; boosting does
                if (cl > 0 or burning or (fw > 0.05 and not auto_land)) and ap is None:
                    landing = False
                    status("landing called off")
                elif space:
                    if ap is None and player:
                        try:
                            me_l = rd(player + 0x360)
                            pl_ = [t for t in aeropull_targets(me_l) if t["kind"] == "planet"]
                            tg_ = min(pl_, key=lambda t: float(np.linalg.norm(t["aim"] - me_l)) - t["size"]) if pl_ else None
                        except Exception:
                            tg_ = None
                        if tg_ is None:
                            landing = False
                        else:
                            cruise, cruise_lvl, ip_auto = False, 0.0, None
                            ap = dict(t=tg_, i=0, spd=max(float(np.linalg.norm(v)), CRUISE_MIN), lr=0.0, t0=now)
                            ap_say = now
                else:
                    alt_ = planet_alt()
                    if alt_ is not None and ground_ref is not None:
                        alt_ -= ground_ref  # AeroPak: above the ground we know, not sea level
                    if kinetic:
                        # AeroPak: kinetic landing: fast drop, hard brake just above the ground
                        if alt_ is not None and alt_ <= 0.0:
                            want_ = -2.0 * LAND_DESCENT[0]
                        else:
                            a_k = max(0.0, (alt_ if alt_ is not None else 30.0) - 2.0)
                            cap_k = KL_DOWN_MAX if ground_ref is not None else KL_DOWN_UNKNOWN
                            want_ = -min(cap_k, math.sqrt(KL_TOUCH * KL_TOUCH + 2.0 * KL_DECEL * a_k))
                        vu_ = float(np.dot(v, up))
                        vh_ = (v - up * vu_) * math.exp(-dt / KL_SIDE_TC)
                        vu_ += (want_ - vu_) * ease(dt, 0.12)
                        v = vh_ + up * vu_
                    else:
                        if alt_ is not None and alt_ <= 0.0:
                            want_ = -2.0 * LAND_DESCENT[0]  # the ground is lower than we knew: keep coming down gently
                        else:
                            want_ = -max(LAND_DESCENT[0], min(LAND_DESCENT[1], (alt_ if alt_ is not None else 30.0) / 2.5))
                        vu_ = float(np.dot(v, up))
                        vh_ = (v - up * vu_) * math.exp(-dt / LAND_SIDE_TC)
                        vu_ += (want_ - vu_) * ease(dt, 0.4)
                        v = vh_ + up * vu_
            elif landing:
                landing = False
            if APPROACH_ON and space and player and pull is None and ap is None and not (SHIP_FEEL and cruise):
                if now >= appr_t:
                    appr_t = now + APPROACH_EVERY
                    try:
                        appr_me = rd(player + 0x360)
                        appr_bodies = approach_bodies(appr_me)
                    except Exception:
                        appr_bodies = []
                try:
                    cap_, cname_ = approach_cap(rd(player + 0x360), v, appr_bodies)
                except Exception:
                    cap_, cname_ = None, None
                sp_ = float(np.linalg.norm(v))
                if cap_ is not None and sp_ > cap_:
                    v = v * (cap_ / sp_)
                    if cruise and cap_ < CRUISE_OUT_SPEED * 2.0:
                        cruise, cruise_lvl, ip_auto = False, 0.0, None
                        status(f"approaching {cname_}: the warp drops out", "speed_down")
                    if appr_say != cname_:
                        appr_say = cname_
                        print(f"approach: slowing for {cname_}", flush=True)
                elif cap_ is None or sp_ < cap_ * 0.7:
                    appr_say = None
            if not (water and not space and water_speed.lifted):
                wr(v)
            if verify is not None and water:
                verify = None
            if verify is not None and stalled:
                verify, verify_t = [], now
            if verify is not None and player and now - verify_t >= TAKEOFF_CHECK[0]:
                try:
                    if not verify:
                        verify = [now, rd(player + 0x360), np.zeros(3), 0]
                    else:
                        verify[2] = verify[2] + v
                        verify[3] += 1
                        if now - verify[0] >= TAKEOFF_CHECK[1] - TAKEOFF_CHECK[0]:
                            moved = (rd(player + 0x360) - verify[1]) / (now - verify[0])
                            want_ = verify[2] / max(1, verify[3])
                            sp_ = float(np.linalg.norm(want_))
                            miss_ = float(np.linalg.norm(moved - want_))
                            verify = None
                            if sp_ > 2.0 and miss_ > TAKEOFF_CHECK[2] * sp_ and float(np.linalg.norm(moved)) > 1.0:
                                verify_miss += 1
                                if verify_miss < 2:
                                    verify = []
                                    if SET.debug["verbose"]:
                                        print(f"take-off check: off by {miss_:.1f} of {sp_:.1f} m/s -- looking again",
                                              flush=True)
                                else:
                                    print(f"the body steered isn't moving you (off by {miss_:.1f} of {sp_:.1f} m/s)",
                                          flush=True)
                                    stale_now, verify_miss = True, 0
                            else:
                                verify_miss = 0
                except Exception:
                    verify = None
            if stale_now and fg and not stalled:
                stale_now, verify = False, None
                BODY_STALE[0] = True
                print("re-finding your body mid-flight...", flush=True)
                if relocate():
                    v, hold_pos = np.zeros(3), None
                    water_stale_quiet = now + WATER_STALE_QUIET
                    limb_flag(True)
                    if JETPACK_POSE:
                        keys.press("SPACE")
                    print("found you: flying on", flush=True)
                else:
                    on, burner = False, False
                    limb_flag(False)
                    if JETPACK_POSE:
                        keys.release("SPACE")
                    sfx("flight_off")
                    import locate as locate_
                    print("flight OFF (" + (DECK_MSG if locate_.ON_DECK else "couldn't find your character: "
                                            "land and double-tap Space again") + ")", flush=True)
                continue
            warp_amt_ = cruise_fx * min(1.0, (float(np.linalg.norm(v)) / CRUISE_MAX) ** 0.35) if cruise_fx > 0 else 0.0
            speedfx.level_cam(bool(SET.camera.get("level_camera", True)) and not water)
            top_c_ = max(1.0, MAX_SPEED * (THRUST_FWD / 18.0 / SPACE_DRAG_THRUST if space else MPS_LEVEL))
            vn_c_ = float(np.linalg.norm(v))
            u_c_ = 1.0 if cruise else min(1.0, max(0.0, (vn_c_ - COMET_FROM * top_c_)
                                                    / max(1.0, top_c_ * max(1.0, AFTERBURNER) - COMET_FROM * top_c_)))
            comet_w += (u_c_ * u_c_ * (3 - 2 * u_c_) - comet_w) * ease(dt, COMET_EASE)
            speed_frac = 1.6 if cruise else vn_c_ / top_c_
            top_s_ = max(1.0, MAX_SPEED * (THRUST_FWD / 18.0 / SPACE_DRAG_THRUST if space else MPS_LEVEL))
            speedfx.shake_speed(dt, 1.6 if cruise else float(np.linalg.norm(v)) / top_s_)
            speedfx.set_charge(ip_auto_level(now, ip_auto) * len(CRUISE_TIERS) if ip_auto is not None else 0.0)
            if str(SET.effects.get("style", "minimal")).lower() == "minimal":
                # AeroPak: the minimal style: only the camera easing back with speed, and a light blur
                top_ = max(1.0, MAX_SPEED * (THRUST_FWD / 18.0 / SPACE_DRAG_THRUST if space else MPS_LEVEL))
                speedfx.update_speed(dt, 1.6 if cruise else float(np.linalg.norm(v)) / top_, comet_w, warp=cruise, space=bool(space))
            else:
                speedfx.update(dt, 1.0 if dive else 0.0, 1.0 if burning else 0.0, sonic_fx, max(cruise_fx * 0.5, warp_amt_))
            if HAND_GLOW is not None:  # AeroPak: the hands glow with speed
                vn_g_ = float(np.linalg.norm(v))
                if cruise:
                    HAND_GLOW.update(now, dt, True, vn_g_ / max(1.0, CRUISE_MAX), "warp")
                elif vn_g_ > top_c_ * 1.05:
                    HAND_GLOW.update(now, dt, True, vn_g_ / max(1.0, top_c_ * max(1.0, AFTERBURNER)), "boost")
                else:
                    HAND_GLOW.update(now, dt, True, vn_g_ / top_c_, "cruise")
            vp_ = (0.5, 0.5)
            if warp_amt_ > 0.0:
                try:
                    f_, r_, u2_ = cam_axes()
                    d_ = v / max(1e-3, float(np.linalg.norm(v)))
                    z_ = float(d_ @ f_)
                    if z_ > 0.3:
                        tv_ = math.tan(math.radians(0.5 * (70.0 + speedfx.extra_fov())))
                        vp_ = (min(0.85, max(0.15, 0.5 + 0.5 * float(d_ @ r_) / z_ / (tv_ * 16.0 / 9.0))),
                               min(0.85, max(0.15, 0.5 - 0.5 * float(d_ @ u2_) / z_ / tv_)))
                except Exception:
                    pass
            pack_screen(now)
            try:
                _WARPFX[88:96] = struct.pack("<d", cruise_lvl if cruise else 0.0)
            except Exception:
                pass
            warpfx_share(warp_amt_, float(np.linalg.norm(v)) if cruise_fx > 0 else 0.0, vp_,
                         cruise_h if (cruise and cruise_h is not None) else -1.0)
            water_cam.update(True)
            ap_d_ = ap.get("d") if ap is not None else None  # AeroPak: pulled: the body faces the pull, not the camera
            if ap_d_ is not None:
                want = ap_d_
            share(True, ap_d_ if ap_d_ is not None else
                  (pull["dir"] if pull is not None and pull.get("dir") is not None else fwd), want, up,
                  burning or sonic_fx > 0 or cruise, v, dive, space, cruise,
                  water and not space and water_speed.lifted)
            sinking = float(np.dot(v, up)) < -1.0
            if sinking and not stalled and float(np.dot(actual, up)) > 0.3 * float(np.dot(v, up)):
                last_blocked = now
            if water:
                water_last = now
            fall_hist.append((now, -float(np.dot(v, up))))
            vn = float(np.linalg.norm(v))
            steep = DIVE_LANDS and cl <= 0 and vn > 1.0 and float(np.dot(v, up)) < -0.87 * vn
            if stalled:
                grounded_since = None
            elif (pull is None and not space and not water and now - water_last > 1.5 and now - on_since > 3.0
                  and (not (fw or st or cl > 0) or steep or (landing and cl <= 0))):  # AeroPak: a landing touches down
                on_ground_ = my_state is not None and my_state in states and charstate.read(my_state) in charstate.GROUND
                grounded = now - last_blocked < 0.1 or on_ground_
                if grounded and GSKIM and now < gskim_until + 0.3 and not landing:
                    grounded = False  # AeroPak: skimming the ground at speed, not landing
                if grounded:
                    grounded_since = grounded_since or now
                    if now - grounded_since > (0.25 if on_ground_ else LAND_BLOCK_HOLD):
                        on, burner = False, False
                        limb_flag(False)
                        if JETPACK_POSE:
                            keys.release("SPACE")
                        peak = max((d for t, d in fall_hist if t >= grounded_since - 0.3), default=0.0)
                        hard = peak > HARD_LAND_SPEED
                        sfx("land_hard" if hard else "land_soft")
                        if hard:
                            speedfx.punch(0.0, -0.3, 0.4)
                        status(f"landed{' hard' if hard else ''}: flight OFF")
                        ground_ref = planet_alt()
                else:
                    grounded_since = None
            else:
                grounded_since = None
            if on and now >= next_block:
                next_block = now + 0.5
                kind = charstate.blocked(states, my_state)
                if kind == "vehicle":
                    on, burner = False, False
                    wr(v * min(1.0, 2.0 / max(vn, 1e-6)))
                    limb_flag(False)
                    if JETPACK_POSE:
                        keys.release("SPACE")
                    sfx("flight_off")
                    status("flight OFF (you got into a vehicle)")
            if on and now >= next_title:
                next_title = now + 0.25
                audio.title(f"FLYING {vn:.0f} m/s" + (" AB" if burning else "") + (" DIVE" if dive else ""))
            if log is not None and now >= next_log:
                next_log = now + 0.1
                log.write(f"{time.time():.2f},1,{SPEED:.1f},{np.linalg.norm(v):.2f},"
                          f"{np.linalg.norm(want):.2f},{cl},{int(burner)}\n")
                log.flush()
        if on and THROTTLE_MODE:
            if fin_ < 0 or reversing:
                force_, supp_ = 4, 1
            elif throttle > 0.0:
                force_, supp_ = 1 | 0x200, 4
            else:
                force_, supp_ = 0, 5
        else:
            force_, supp_ = 0, 0
        if suspended:
            force_, supp_ = 0, 0x3F
        PAD_SHARE.write(PAD, 0, force=force_, suppress=supp_, act=ROUTE.bits(now) | (xpad.PAD_ACT["fire"] if BLAST[0] else 0)
                         | (xpad.PAD_ACT["tagmarker"] if now < TAG_UNTIL[0] else 0))
        thr_fl_ = ((8 if space else 0) | (16 if cruise else 0) | (64 if suspended else 0)
                   | (256 if on and skimming else 0)
                   | (32 if on and (ip_charge or (down("SHIFT") and not cruise and fw > 0)) else 0)  # AeroPak: charging: lean in
                   | (512 if on and (ap is not None or launch is not None or cruise or pull is not None
                                      or (speed_frac > 1.05 and not landing)) else 0)
                   | (1024 if on and ap is not None else 0))  # AeroPak: flight pose
        if on and THROTTLE_MODE:
            if reversing:
                thr_fl_ |= 2
            elif fin_ < 0:
                thr_fl_ |= 4
            elif throttle > 0.0:
                thr_fl_ |= 1
        throttle_share(on, -1.0 if reversing else throttle, float(np.linalg.norm(v)) if on else 0.0, thr_fl_,
                       comet_w if on else 0.0, speed_frac if on else 0.0)
        time.sleep(0.001)
    if JETPACK_POSE:
        keys.release("SPACE")
    if log is not None:
        log.close()
    limb_flag(False)
    print("quit", flush=True)
_QUIT = [False]
EXIT_CODE = [0]
def _cleanup():
    try:  # AeroPak: a second Ctrl-C mid-cleanup used to cut it short and leave the game's values written
        import signal as _sig
        _sig.signal(_sig.SIGINT, _sig.SIG_IGN)
    except Exception:
        pass
    if not _QUIT[0]:
        _QUIT[0] = True
        time.sleep(0.05)
    try:
        if HAND_GLOW is not None:
            HAND_GLOW.restore()
    except Exception:
        pass
    try:
        aeropull_guard(False)
    except Exception:
        pass
    try:
        audio.stop()
    except Exception:
        pass
    try:
        PAD.stop()
        PAD_SHARE.write()
    except Exception:
        pass
    try:
        water_cam.restore()
    except Exception:
        pass
    try:
        swim_anims.restore()
    except Exception:
        pass
    try:
        water_speed.restore()
    except Exception:
        pass
    try:
        hazard_fx.restore()
        hazard_shield.restore()
    except Exception:
        pass
    try:
        lookcam.restore(pm)
    except Exception:
        pass
    try:
        if BASE is not None:
            pm.write_float(BASE + SPACE_CAM_CENTER, SPACE_CAM_CENTER_SHIPPED)
    except Exception:
        pass
    try:
        arsenal.set_ship(False)
    except Exception:
        pass
    try:
        if WHEEL_RESTORE[0]:
            w_, o_ = WHEEL_RESTORE[0]
            pm.write_bytes(w_ + WHEEL_LIST, struct.pack(f"<{len(o_)}i", *o_), 4 * len(o_))
            pm.write_bytes(w_ + WHEEL_N, struct.pack("<i", len(o_)), 4)
            WHEEL_RESTORE[0] = None
    except Exception:
        pass
    try:
        animswap.restore()
    except Exception:
        pass
    try:
        speedfx.restore()
    except Exception:
        pass
    try:
        hud(False)
        if _hud_proc[0] is not None:
            _hud_proc[0].terminate()
    except Exception:
        pass
    try:
        keys.release("SPACE")
    except Exception:
        pass
    try:
        (HERE / "limbjets.flag").write_text("0")
    except Exception:
        pass
@ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_uint)
def _on_console_close(event):
    _cleanup()
    return False
if __name__ == "__main__":
    ctypes.windll.kernel32.SetConsoleCtrlHandler(_on_console_close, True)
    try:
        main()
    except pymem.exception.MemoryReadError:
        print("lost the game's data (game restarted or loaded elsewhere): start the launcher again", flush=True)
    except SystemExit:
        raise
    except BaseException as e:
        import traceback
        traceback.print_exc()
        EXIT_CODE[0] = 1
        try:
            CTRL.line(f"crashed: {e.__class__.__name__}: {e}")
        except Exception:
            pass
    finally:
        _cleanup()
        try:
            CTRL.exited(EXIT_CODE[0])
        except Exception:
            pass
    sys.exit(EXIT_CODE[0])
