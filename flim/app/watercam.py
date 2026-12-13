import time
import offsets as O
AIRBORNE = O.cam(0x504441C)
WATER = (O.cam(0x5045D9C), O.cam(0x50460CC), O.cam(0x50463FC))
FIELDS = (0x1C - 0x7C, 0x110 - 0x7C)
EVERY = 0.02
SHIPPED = ((AIRBORNE, 0.8), (WATER[0], 0.55), (WATER[1], 0.55), (WATER[2], 0.55))
import os
SNAP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "watercam_stock.bin")  # AeroPak: stock water cams
class WaterCam:
    def __init__(self, pm, base):
        self.pm, self.base, self.saved, self.next = pm, base, None, 0.0
        self.repaired = False
        try:
            if base is not None and not self._stock() and abs(abs(pm.read_float(base + AIRBORNE)) - 0.8) < 1e-3:
                self._repair()  # AeroPak: a crash mid-flight left the airborne camera copied over the water ones
            if base is None or not self._stock():
                self.base = None
            else:
                self._snapshot()
        except Exception:
            self.base = None
    def _stock(self):
        return all(abs(abs(self.pm.read_float(self.base + r)) - v) < 1e-3 for r, v in SHIPPED)
    def _snapshot(self):
        try:
            data = b"".join(self.pm.read_bytes(*self._span(r)) for r in WATER)
            with open(SNAP, "wb") as f:
                f.write(data)
        except Exception:
            pass
    def _repair(self):
        try:
            with open(SNAP, "rb") as f:
                data = f.read()
            n = FIELDS[1] - FIELDS[0]
            if len(data) != n * len(WATER):
                return
            side = self.pm.read_float(self.base + AIRBORNE)
            for i, r in enumerate(WATER):
                self.pm.write_bytes(self._span(r)[0], data[i * n:(i + 1) * n], n)
                v = self.pm.read_float(self.base + r)
                if (v > 0) != (side > 0):
                    self.pm.write_float(self.base + r, -v)
            self.repaired = self._stock()
        except Exception:
            pass
    def ok(self):
        return self.base is not None
    def _span(self, rva):
        return self.base + rva + FIELDS[0], FIELDS[1] - FIELDS[0]
    def update(self, flying):
        if self.base is None:
            return
        if not flying:
            self.restore()
            return
        now = time.perf_counter()
        if now < self.next:
            return
        self.next = now + EVERY
        try:
            if self.saved is None:
                self.saved = [self.pm.read_bytes(*self._span(r)) for r in WATER]
            a, n = self._span(AIRBORNE)
            src = self.pm.read_bytes(a, n)
            for r in WATER:
                self.pm.write_bytes(self._span(r)[0], src, n)
        except Exception:
            pass
    def restore(self):
        if self.saved is None:
            return
        try:
            side = self.pm.read_float(self.base + AIRBORNE)
            for r, b in zip(WATER, self.saved):
                self.pm.write_bytes(self._span(r)[0], b, len(b))
                v = self.pm.read_float(self.base + r)
                if (v > 0) != (side > 0):
                    self.pm.write_float(self.base + r, -v)
        except Exception:
            pass
        self.saved = None
