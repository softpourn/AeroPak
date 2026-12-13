"""AeroPak: PlayStation DualSense / DualShock 4 support for xpad.

FLIM only read XInput (Xbox) pads. A DualSense on Bluetooth or USB is a plain HID device, so this reads its
input reports straight from Windows (shared with the game, which keeps reading it too) and hands xpad an
XInput-shaped state: Cross = A, Circle = B, Square = X, Triangle = Y, L1 / R1 = LB / RB, L2 / R2 = LT / RT,
L3 / R3 = LS / RS, Create / Share = BACK, Options = START, the d-pad as the d-pad.
"""
import ctypes
import ctypes.wintypes as wt
import threading
import time

SONY = 0x054C
PIDS = {0x0CE6: "DualSense", 0x0DF2: "DualSense Edge", 0x05C4: "DualShock 4", 0x09CC: "DualShock 4"}
XB = dict(UP=0x0001, DOWN=0x0002, LEFT=0x0004, RIGHT=0x0008, START=0x0010, BACK=0x0020,
          LS=0x0040, RS=0x0080, LB=0x0100, RB=0x0200, A=0x1000, B=0x2000, X=0x4000, Y=0x8000)
HAT = {0: XB["UP"], 1: XB["UP"] | XB["RIGHT"], 2: XB["RIGHT"], 3: XB["DOWN"] | XB["RIGHT"], 4: XB["DOWN"],
       5: XB["DOWN"] | XB["LEFT"], 6: XB["LEFT"], 7: XB["UP"] | XB["LEFT"]}

_setup = ctypes.WinDLL("setupapi", use_last_error=True)
_hid = ctypes.WinDLL("hid", use_last_error=True)
_k32 = ctypes.WinDLL("kernel32", use_last_error=True)


class GUID(ctypes.Structure):
    _fields_ = [("d1", wt.DWORD), ("d2", wt.WORD), ("d3", wt.WORD), ("d4", ctypes.c_ubyte * 8)]


class SP_DEVICE_INTERFACE_DATA(ctypes.Structure):
    _fields_ = [("cbSize", wt.DWORD), ("guid", GUID), ("flags", wt.DWORD), ("reserved", ctypes.c_void_p)]


class HIDD_ATTRIBUTES(ctypes.Structure):
    _fields_ = [("Size", wt.ULONG), ("VendorID", wt.USHORT), ("ProductID", wt.USHORT), ("Version", wt.USHORT)]


class HIDP_CAPS(ctypes.Structure):
    _fields_ = [("Usage", wt.USHORT), ("UsagePage", wt.USHORT), ("InputReportByteLength", wt.USHORT),
                ("OutputReportByteLength", wt.USHORT), ("FeatureReportByteLength", wt.USHORT),
                ("Reserved", wt.USHORT * 17), ("rest", wt.USHORT * 10)]


_setup.SetupDiGetClassDevsW.restype = ctypes.c_void_p
_setup.SetupDiGetClassDevsW.argtypes = [ctypes.POINTER(GUID), wt.LPCWSTR, wt.HWND, wt.DWORD]
_setup.SetupDiEnumDeviceInterfaces.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.POINTER(GUID), wt.DWORD,
                                               ctypes.POINTER(SP_DEVICE_INTERFACE_DATA)]
_setup.SetupDiGetDeviceInterfaceDetailW.argtypes = [ctypes.c_void_p, ctypes.POINTER(SP_DEVICE_INTERFACE_DATA),
                                                    ctypes.c_void_p, wt.DWORD, ctypes.POINTER(wt.DWORD),
                                                    ctypes.c_void_p]
_setup.SetupDiDestroyDeviceInfoList.argtypes = [ctypes.c_void_p]
_hid.HidD_GetHidGuid.argtypes = [ctypes.POINTER(GUID)]
_hid.HidD_GetAttributes.argtypes = [wt.HANDLE, ctypes.POINTER(HIDD_ATTRIBUTES)]
_hid.HidD_GetPreparsedData.argtypes = [wt.HANDLE, ctypes.POINTER(ctypes.c_void_p)]
_hid.HidD_FreePreparsedData.argtypes = [ctypes.c_void_p]
_hid.HidP_GetCaps.argtypes = [ctypes.c_void_p, ctypes.POINTER(HIDP_CAPS)]
_hid.HidD_GetFeature.argtypes = [wt.HANDLE, ctypes.c_void_p, wt.ULONG]
_k32.CreateFileW.restype = wt.HANDLE
_k32.CreateFileW.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD, ctypes.c_void_p, wt.DWORD, wt.DWORD, wt.HANDLE]
_k32.ReadFile.argtypes = [wt.HANDLE, ctypes.c_void_p, wt.DWORD, ctypes.POINTER(wt.DWORD), ctypes.c_void_p]
_k32.CloseHandle.argtypes = [wt.HANDLE]
_k32.CancelIoEx.argtypes = [wt.HANDLE, ctypes.c_void_p]
INVALID = ctypes.c_void_p(-1).value


def _paths():
    g = GUID()
    _hid.HidD_GetHidGuid(ctypes.byref(g))
    info = _setup.SetupDiGetClassDevsW(ctypes.byref(g), None, None, 0x12)  # PRESENT | DEVICEINTERFACE
    if not info or info == INVALID:
        return []
    out = []
    try:
        i = 0
        while True:
            d = SP_DEVICE_INTERFACE_DATA(cbSize=ctypes.sizeof(SP_DEVICE_INTERFACE_DATA))
            if not _setup.SetupDiEnumDeviceInterfaces(info, None, ctypes.byref(g), i, ctypes.byref(d)):
                break
            i += 1
            need = wt.DWORD()
            _setup.SetupDiGetDeviceInterfaceDetailW(info, ctypes.byref(d), None, 0, ctypes.byref(need), None)
            if not need.value:
                continue
            buf = ctypes.create_string_buffer(need.value)
            ctypes.cast(buf, ctypes.POINTER(wt.DWORD))[0] = 8  # cbSize of the detail struct on x64
            if _setup.SetupDiGetDeviceInterfaceDetailW(info, ctypes.byref(d), buf, need, None, None):
                out.append(ctypes.wstring_at(ctypes.addressof(buf) + 4))
    finally:
        _setup.SetupDiDestroyDeviceInfoList(info)
    return out


def find():
    """[(path, name)] of the PlayStation pads Windows has connected now."""
    out = []
    for p in _paths():
        lp = p.lower()
        if "vid_054c" not in lp and "vid&0002054c" not in lp and "054c" not in lp:
            continue
        h = _k32.CreateFileW(p, 0, 3, None, 3, 0, None)
        if not h or h == INVALID:
            continue
        try:
            a = HIDD_ATTRIBUTES(Size=ctypes.sizeof(HIDD_ATTRIBUTES))
            if _hid.HidD_GetAttributes(h, ctypes.byref(a)) and a.VendorID == SONY and a.ProductID in PIDS:
                out.append((p, PIDS[a.ProductID]))
        finally:
            _k32.CloseHandle(h)
    return out


def parse(r, n):
    """An input report -> (buttons, lt, rt, lx, ly, rx, ry) in XInput's units, or None."""
    if n < 10:
        return None
    rid = r[0]
    if rid == 0x31 and n >= 12:      # DualSense, Bluetooth, full report
        b = 2
        lx, ly, rx, ry, l2, r2, b0, b1 = r[b], r[b + 1], r[b + 2], r[b + 3], r[b + 4], r[b + 5], r[b + 7], r[b + 8]
    elif rid == 0x11 and n >= 12:    # DualShock 4, Bluetooth, full report
        b = 3
        lx, ly, rx, ry, b0, b1, l2, r2 = r[b], r[b + 1], r[b + 2], r[b + 3], r[b + 4], r[b + 5], r[b + 7], r[b + 8]
    elif rid == 0x01 and n >= 32:    # DualSense on USB (the DualShock 4's USB report has the DS4 order)
        lx, ly, rx, ry, l2, r2, b0, b1 = r[1], r[2], r[3], r[4], r[5], r[6], r[8], r[9]
    elif rid == 0x01:                # Bluetooth, simple report (before the pad is switched to full reports)
        lx, ly, rx, ry, b0, b1, l2, r2 = r[1], r[2], r[3], r[4], r[5], r[6], r[8], r[9]
    else:
        return None
    btn = HAT.get(b0 & 0x0F, 0)
    btn |= (XB["X"] if b0 & 0x10 else 0) | (XB["A"] if b0 & 0x20 else 0) | (XB["B"] if b0 & 0x40 else 0) \
        | (XB["Y"] if b0 & 0x80 else 0)
    btn |= (XB["LB"] if b1 & 0x01 else 0) | (XB["RB"] if b1 & 0x02 else 0) | (XB["BACK"] if b1 & 0x10 else 0) \
        | (XB["START"] if b1 & 0x20 else 0) | (XB["LS"] if b1 & 0x40 else 0) | (XB["RS"] if b1 & 0x80 else 0)
    ax = lambda v: max(-32767, min(32767, (v - 128) * 258))
    return btn, l2, r2, ax(lx), -ax(ly), ax(rx), -ax(ry)


class Reader(threading.Thread):
    """Reads one pad's reports in the background; .state is the latest parsed one (None once it's gone)."""

    def __init__(self, path, name):
        super().__init__(daemon=True)
        self.path, self.name = path, name
        self.state, self.alive, self.t = None, True, 0.0
        self.h = _k32.CreateFileW(path, 0xC0000000, 3, None, 3, 0, None)
        if not self.h or self.h == INVALID:
            self.h = _k32.CreateFileW(path, 0x80000000, 3, None, 3, 0, None)
        if not self.h or self.h == INVALID:
            self.alive, self.h = False, None
            return
        self.size = 78
        pp = ctypes.c_void_p()
        if _hid.HidD_GetPreparsedData(self.h, ctypes.byref(pp)):
            caps = HIDP_CAPS()
            if _hid.HidP_GetCaps(pp, ctypes.byref(caps)) == 0x110000:
                self.size = max(10, caps.InputReportByteLength)
            _hid.HidD_FreePreparsedData(pp)
        if "DualSense" in name and self.size > 64:  # Bluetooth: ask for full reports (reading calibration does it)
            fb = (ctypes.c_ubyte * 41)(0x05)
            _hid.HidD_GetFeature(self.h, fb, 41)

    def run(self):
        if not self.h:
            return
        buf = (ctypes.c_ubyte * self.size)()
        got = wt.DWORD()
        while self.alive:
            if not _k32.ReadFile(self.h, buf, self.size, ctypes.byref(got), None):
                break
            s = parse(buf, got.value)
            if s is not None:
                self.state, self.t = s, time.perf_counter()
        self.alive, self.state = False, None
        try:
            _k32.CloseHandle(self.h)
        except Exception:
            pass

    def stop(self):
        self.alive = False
        if self.h:
            _k32.CancelIoEx(self.h, None)


class Pads:
    """Every connected PlayStation pad; rescans every few seconds."""
    RESCAN = 3.0

    def __init__(self):
        self.readers, self.next_scan = {}, 0.0

    def poll(self, now):
        if now >= self.next_scan:
            self.next_scan = now + self.RESCAN
            for k in [k for k, r in self.readers.items() if not r.alive]:
                del self.readers[k]
            try:
                for path, name in find():
                    if path not in self.readers:
                        r = Reader(path, name)
                        if r.alive:
                            r.start()
                            self.readers[path] = r
            except Exception:
                pass
        return [(path, r.name, r.state) for path, r in self.readers.items()
                if r.alive and r.state is not None and now - r.t < 2.0]


if __name__ == "__main__":
    import sys
    print("PlayStation pads:", find())
    p = Pads()
    end = time.perf_counter() + float(sys.argv[1] if len(sys.argv) > 1 else 8)
    while time.perf_counter() < end:
        for path, name, s in p.poll(time.perf_counter()):
            names = [k for k, v in XB.items() if s[0] & v]
            print(f"\r{name}: L {s[3]:+6d} {s[4]:+6d} R {s[5]:+6d} {s[6]:+6d} LT {s[1]:3d} RT {s[2]:3d} {names}      ",
                  end="", flush=True)
        time.sleep(0.05)
    print()
