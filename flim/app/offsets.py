"""Build-specific addresses for Fly Like Iron Man, read from offsets.json.

FLIM 1.0.1 hard-coded addresses for NMS build 185034. AeroPak's tools/offsets/find_offsets.py
re-finds every one of them on the installed build and writes offsets.json; this module serves them.

Two kinds of lookup:
  rva(key)          game code addresses, globals and large Data offsets. Must be "found" or
                    "verified" in offsets.json. No fallback: a wrong address crashes the game.
  layout(key, old)  small struct offsets (e.g. player->controller at +0x160). Uses offsets.json
                    when it has the key, otherwise FLIM's 185034 value, with a warning.
  cam(old_rva)      a FLIM GcCameraGlobals address, rebased onto this build's GcCameraGlobals.
"""
import json
import logging
import struct
from pathlib import Path

APP = Path(__file__).resolve().parent
CANDIDATES = (APP / "offsets.json", APP.parents[1] / "tools" / "offsets" / "offsets.json")
OLD_G = 0x5043150  # GcCameraGlobals in 185034
log = logging.getLogger("flim.offsets")


class OffsetsError(RuntimeError):
    pass


def _load():
    for p in CANDIDATES:
        if p.is_file():
            with open(p, encoding="utf-8") as fh:
                return p, json.load(fh)
    raise OffsetsError("offsets.json not found. Run AeroPak/tools/offsets/find_offsets.py first "
                       f"(looked in: {', '.join(str(c) for c in CANDIDATES)})")


PATH, _DATA = _load()
VALUES = _DATA.get("values", {})
REPORT = _DATA.get("report", {})
GAME = _DATA.get("game", {})
_warned = set()


def status(key):
    return (REPORT.get(key) or {}).get("status", "missing")


def rva(key):
    v = VALUES.get(key)
    if v is None or status(key) not in ("found", "verified"):
        raise OffsetsError(f"{key} is {status(key)} in {PATH}; re-run find_offsets.py (with the game running)")
    return v


def layout(key, old):
    v = VALUES.get(key)
    if v is None:
        if key not in _warned:
            _warned.add(key)
            log.warning(f"{key} not in offsets.json; using FLIM's 185034 value 0x{old:X}")
        return old
    if v != old and key not in _warned:
        _warned.add(key)
        log.info(f"{key}: 0x{old:X} -> 0x{v:X}")
    return v


def cam(old_rva):
    return G + (old_rva - OLD_G)


def matches_exe(exe):
    """(ok, message): does offsets.json describe this NMS.exe (PE timestamp and image size)?"""
    try:
        with open(exe, "rb") as fh:
            hdr = fh.read(0x400)
        pe = struct.unpack_from("<I", hdr, 0x3C)[0]
        ts = struct.unpack_from("<I", hdr, pe + 8)[0]
        size = struct.unpack_from("<I", hdr, pe + 24 + 56)[0]
    except Exception as e:
        return False, f"could not read {exe}: {e}"
    want_ts = int(GAME.get("pe_timestamp", "0"), 16)
    want_size = GAME.get("size_of_image")
    if ts == want_ts and size == want_size:
        return True, f"offsets.json matches this NMS.exe (PE timestamp 0x{ts:08X})"
    return False, (f"offsets.json was made for a different NMS.exe (PE timestamp 0x{want_ts:08X}, this one "
                   f"0x{ts:08X}). The game was probably updated: re-run find_offsets.py.")


G = rva("lookupcam.G")
DATA_PTR = rva("viewdir.DATA_PTR")
