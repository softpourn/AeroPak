"""AeroPak: the hands glow with speed (the game's own hand-interaction light and edge glow, GcPlayerGlobals).
They bloom as you speed up; reaching top cruise speed, full boost or full warp they flash once, dip, and then
hold at their brightest. Stock values go back whenever you're not flying."""
import math
import struct
import offsets as O
PLAYER_G = O.rva("waterspeed.BLOCK") - 0x1A60   # GcPlayerGlobals (its underwater block sits 0x1A60 in)
FRESNEL, INTENSITY = 0x1328, 0x1330             # HandInteractionFresnel, HandInteractionLightIntensity
GLOW_ON = True
GLOW_INTENSITY = (0.25, 10.0)  # stock -> brightest
GLOW_FRESNEL = (-9.0, -2.0)    # stock -> brightest (the game's own interaction maximum)
BLOOM = (0.10, 0.97)           # speed / that mode's top speed across which the glow blooms
BLOOM_MAX = 0.7                # how bright the bloom gets before the pulse at top speed
EASE = 0.3                     # s
PULSE = ((0.0, None), (0.12, 1.0), (0.32, 0.5), (0.65, 1.0))  # (s, level): flash, dip, settle at full
AT_TOP = 0.97
class HandGlow:
    def __init__(self, pm, base):
        self.pm, self.addr = pm, base + PLAYER_G
        self.stock = None
        self.level = 0.0
        self.mode = None
        self.pulse_t = None
        self.p0 = 0.0
        try:
            f_, _, i_ = struct.unpack("<3f", pm.read_bytes(self.addr + FRESNEL, 12))
            if abs(i_ - GLOW_INTENSITY[0]) < 1e-3 and abs(f_ - GLOW_FRESNEL[0]) < 1e-3:
                self.stock = (f_, i_)
            elif 0.0 <= i_ <= GLOW_INTENSITY[1] + 0.01 and GLOW_FRESNEL[0] - 0.01 <= f_ <= 0.0:
                self.stock = (GLOW_FRESNEL[0], GLOW_INTENSITY[0])  # left glowing by an earlier run: stock is known
        except Exception:
            self.stock = None
        self.ok = self.stock is not None
    def _write(self, g):
        f_ = GLOW_FRESNEL[0] + (GLOW_FRESNEL[1] - GLOW_FRESNEL[0]) * g
        i_ = GLOW_INTENSITY[0] + (GLOW_INTENSITY[1] - GLOW_INTENSITY[0]) * g ** 1.5
        try:
            self.pm.write_bytes(self.addr + FRESNEL, struct.pack("<f", f_), 4)
            self.pm.write_bytes(self.addr + INTENSITY, struct.pack("<f", i_), 4)
        except Exception:
            pass
    def update(self, now, dt, flying, frac, mode):
        """frac = speed / the current mode's top speed; mode = 'cruise', 'boost' or 'warp'."""
        if not (self.ok and GLOW_ON):
            return
        if not flying:
            if self.level > 0.0 or self.mode is not None:
                self.restore()
            return
        top_ = mode if frac >= AT_TOP else None
        if top_ is not None and top_ != self.mode:
            self.pulse_t, self.p0 = now, self.level
        self.mode = top_
        u_ = min(1.0, max(0.0, (frac - BLOOM[0]) / (BLOOM[1] - BLOOM[0])))
        want = BLOOM_MAX * u_ * u_ * (3 - 2 * u_)
        if self.mode is not None:
            want = 1.0
        if self.pulse_t is not None:
            t_ = now - self.pulse_t
            if t_ >= PULSE[-1][0]:
                self.pulse_t = None
            else:
                for (ta, la), (tb, lb) in zip(PULSE, PULSE[1:]):
                    if ta <= t_ < tb:
                        la = self.p0 if la is None else la
                        k_ = (t_ - ta) / (tb - ta)
                        self.level = la + (lb - la) * (0.5 - 0.5 * math.cos(math.pi * k_))
                        break
                self._write(self.level)
                return
        self.level += (want - self.level) * (1.0 - math.exp(-dt / EASE))
        self._write(self.level)
    def restore(self):
        if self.ok:
            try:
                self.pm.write_bytes(self.addr + FRESNEL, struct.pack("<f", self.stock[0]), 4)
                self.pm.write_bytes(self.addr + INTENSITY, struct.pack("<f", self.stock[1]), 4)
            except Exception:
                pass
        self.level, self.mode, self.pulse_t = 0.0, None, None
