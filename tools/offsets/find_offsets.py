"""AeroSkim offset finder: re-finds Fly Like Iron Man's build-specific RVAs on the local NMS build.

FLIM (built for NMS 185034) hard-codes ~40 offsets. This script finds each one again and writes
offsets.json. Every entry carries a status:

  verified   found and checked against live game memory (vtable, value or matrix test passed)
  found      found by a structural rule (RTTI, signature, code pattern) but not value-checked
  predicted  computed from FLIM's 185034 layout shifted by a nearby verified anchor; check in game
  missing    could not be found

Two phases:
  static  reads NMS.exe from disk: RTTI vtables, GcCameraGlobals address, NMS.py byte signatures.
  live    attaches to the running game with pymem (load a save and stand on foot first):
          the Data pointer, player layout, camera manager, module globals, camera-globals values.

Usage (Python 3.13, pymem installed):
  py -3.13 find_offsets.py                 # live if NMS.exe is running, otherwise static only
  py -3.13 find_offsets.py --static        # disk only
  py -3.13 find_offsets.py --exe PATH --out PATH

Read-only: this script never writes to game memory.
"""

from __future__ import annotations

import argparse
import datetime as _dt
import importlib.util
import json
import math
import os
import re
import struct
import time
from array import array

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_EXE = r"C:\Program Files (x86)\Steam\steamapps\common\No Man's Sky\Binaries\NMS.exe"
STEAM_MANIFEST = r"C:\Program Files (x86)\Steam\steamapps\appmanifest_275850.acf"

# ----------------------------------------------------------------------------------------------
# FLIM 185034 reference values (old RVAs/offsets), keyed "<flim module>.<constant>".
# ----------------------------------------------------------------------------------------------
OLD = {
    "lookup.VT.cGcPlayer": 0x4B1A9A8,
    "lookup.VT.cGcPlayerWeapon": 0x4B1AA58,
    "lookup.VT.cGcPlayerCharacterComponent": 0x4B9A4D8,
    "lookup.VT.cTkCharacterRigidBody": 0x35DEEC0,
    "lookup.VT.cTkHavokCharacterController": 0x35DE020,
    "lookup.PLAYER_CTRL": 0x160,
    "lookup.CTRL_BODY": 0x200,
    "lookup.CTRL_RB": 0xC0,
    "lookup.RB_CRB": 0x320,
    "lookup.BODY_HAVOK": 0x90,
    "lookup.HAVOK_VEL": 0x60,
    "lookup.PLAYER_WEAPON": 0x3E0,
    "lookup.PLAYER_COMP": 0x5610,
    "lookup.RES_MGR": 0x6EFE870,
    "lookup.GFX_SETTINGS": 0x6EF2A90,
    "viewdir.DATA_PTR": 0x6F6C288,
    "viewdir.PLAYER_OFF": 0x72CDE0,
    "viewdir.MGR_OFF": 0x92CD50,
    "viewdir.MGR_VTABLE": 0x4B19AD0,
    "viewdir.CAM_MAT": 0x130,
    "viewdir.PLAYER_UP": 0x320,
    "flight_planet.CAM_OBJ": 0x92ECC0,
    "flight_planet.CAM_VTABLE": 0x4B1A1F0,
    "lookupcam.G": 0x5043150,
    "charstate.OFFSET": 0x214,
    "charstate.SPAWN_STATE": 0xE70 + 0xD5070 + 0xD0,
    "limbjets_core.THRUSTERS_TBL": 0xD5EC8,
    "limbjets_core.NODE_MGR": 0x6EFE830,
    "limbjets_core.SIM_SOLAR": 0x4CD580 + 0x25E090,
    "limbjets_core._PM_OFF": 0x4DED20,
    "limbjets_core.QA_MENU": 0x86FCA0,
    "limbjets_core.QA_VTABLE": 0x4B1D1C0,
    "limbjets_core.RVA_LANGUAGE": 0x6EF2CF0,
    # code addresses
    "limbjets_core.RVA_SET_TO_POSITION": 0x1495CF0,
    "limbjets_core.RVA_TRANSLATE": 0x2C45F70,
    "limbjets_core.RVA_QA_TRIGGER": 0x1562220,
    "limbjets_mod.RefreshJetpackEffect": 0x1156F10,
    "limbjets_mod.QuickMenuAddAction": 0x156F300,
    "limbjets_mod.JetLocatorBuilder": 0x1157260,
    "limbjets_core.RVA_FIND_BY_HASH": 0x2C4FE50,
    "limbjets_core.RVA_FIND_BY_NAME": 0x2C4FF20,
    "limbjets_core.RVA_GET_NAME": 0x1889700,
    "limbjets_core.RVA_MENU_ACTION": 0x1469150,
    "limbjets_core.PM_ADD": 0x221770,
    "limbjets_core.PM_RETIRE": 0x141BE20,
    "limbjets_core.NODE_WORLD": 0x2C533C0,
    "limbjets_core.SET_LOCAL": 0x18804C0,
    "limbjets_core.TP_FACE": 0x2B2450,
    "limbjets_core.RVA_CAN_SUMMON_NEXUS": 0x167F020,
    "limbjets_core.TP_REGION": 0x2D5CA60,
    "limbjets_core.TP_REGION_DEF": 0x2D5CA90,
    "limbjets_core.TP_TO_LOCAL": 0x2D5C070,
    "limbjets_core.TP_PLAYER_POS": 0x14B3860,
    "limbjets_core.TP_BODY_POS": 0x2D18EA0,
    "limbjets_core.TP_BODY_VEL": 0x29A0C0,
    "limbjets_core.TP_BODY_RB": 0x2D144D0,
    "limbjets_core.TP_RB_VEL": 0x2D3A2C0,
    "limbjets_core.TP_AFTER": 0x154DD30,
    "limbjets_core.TP_CTRL_TM": 0x575AD0,
    "limbjets_core.TP_REGION_GLOBAL": 0x5371260,
    "limbjets_core.TP_DATA_REGION": 0x72D088,
    # small struct offsets that moved (cTkGraphicsSettings gained a field before the FoV block)
    "speedfx.GFX_FOV_BLOCK": 0xAC,   # cTkGraphicsSettings.FoVInShip
    "speedfx.GFX_BLUR": 0xC8,        # cTkGraphicsSettings.MotionBlurStrength
}
OLD_EXE_SHA1 = "fcb981a89e58656936556f097948aade7d14983c"  # build 185034, as FLIM's version_check.py records
DEFAULT_OLD_EXE = r"C:\Modding\NMS_185034\NMS_185034.exe"
# Module globals FLIM reads: found again through the RIP-relative code that references them.
OLD_GLOBALS = ["viewdir.DATA_PTR", "limbjets_core.NODE_MGR", "lookup.RES_MGR", "lookup.GFX_SETTINGS",
               "limbjets_core.RVA_LANGUAGE", "lookupcam.G", "limbjets_core.TP_REGION_GLOBAL"]
# Large struct offsets FLIM uses: found again as [reg+disp32] displacements in the same code.
OLD_DISPLACEMENTS = ["viewdir.PLAYER_OFF", "viewdir.MGR_OFF", "limbjets_core.QA_MENU", "limbjets_core.THRUSTERS_TBL",
                     "limbjets_core._PM_OFF", "limbjets_core.TP_DATA_REGION", "limbjets_core.SIM_SOLAR",
                     "charstate.SPAWN_STATE", "lookup.PLAYER_COMP"]
CODE_KEYS = {k for k, v in OLD.items() if k.startswith("limbjets_mod.") or ".RVA_" in k and k != "limbjets_core.RVA_LANGUAGE"
             or k.split(".")[-1] in ("PM_ADD", "PM_RETIRE", "NODE_WORLD", "SET_LOCAL") or ".TP_" in k}
CODE_KEYS -= {"limbjets_core.TP_REGION_GLOBAL", "limbjets_core.TP_DATA_REGION"}  # data, not code
# FLIM's own version_check.py fingerprints: the first 24 bytes of these functions in 185034.
FLIM_FINGERPRINTS = {
    "limbjets_mod.RefreshJetpackEffect": "40554156488d6c24b14881ec880000004c8bf1488b492848",
    "limbjets_mod.JetLocatorBuilder": "40555641544157488dac2438fdffff4881ecc80300004c8b",
    "limbjets_core.RVA_FIND_BY_HASH": "4c8bdc49895b0849896b1049897318574881eca0000000c7",
    "limbjets_core.RVA_FIND_BY_NAME": "48895c240848897424104c89442418574881eca000000041",
    "limbjets_core.RVA_GET_NAME": "448bc141c1e8134585c07469448bc94181e1ffff07004181",
    "limbjets_core.SET_LOCAL": "448bc94c8bd241c1e9134585c9745a448bc14181e0ffff07",
    "limbjets_mod.QuickMenuAddAction": "48895c2408574881ecb0000000488b7908488bd98b49044c",
}
# FLIM's lambda hook: cGcPlayerCharacterComponent::RefreshJetpackEffect's std::function lambdas (bool(TkHandle)).
JET_LAMBDA_RTTI = ("cGcPlayerCharacterComponent::", "RefreshJetpackEffect::")

# GcCameraGlobals fields FLIM touches, by NMS.py field name (old G-relative offset in 185034).
# FLIM's 185034 offsets match NMS.py's (187080) named layout exactly, so names are reliable.
CAM_FIELDS = {
    "lookupcam.CLOSE_DIST": ("ThirdPersonCloseDistance", None, 0x5060, [0.5, 4.0]),
    "lookupcam.CLOSE_X": ("ThirdPersonCloseDistanceX", None, 0x5064, [0.5, -0.5]),
    "lookupcam.CENTER_START": ("CharacterAirborneCam", "CenterStartTime", 0x1250 + 0x3C, [0.4]),
    "lookupcam.PAN_FAR": ("CharacterAirborneCam", "PanFar", 0x1250 + 0x98, [10.0, 0.0]),
    "lookupcam.PAN_NEAR": ("CharacterAirborneCam", "PanNear", 0x1250 + 0x9C, [0.0]),
    "flight_planet.SPACE_CAM_CENTER": ("CharacterUnarmedCam", "CenterStartTime", 0x2CE0 + 0x3C, [2.2]),
}
# flight_planet.ShoulderCam.CAMS: OffsetX of these follow cams, with FLIM's shipped |value|.
SHOULDER_CAMS = [
    ("BuildingIndoorsCam", 0.4), ("BuildingUnderwaterCam", 0.55), ("CharacterAbandCam", 0.65),
    ("CharacterAbandCombatCam", 0.65), ("CharacterAirborneCam", 0.8), ("CharacterAirborneCombatCam", 0.6),
    ("CharacterCombatCam", 0.7), ("CharacterCorvetteBuildCam", 0.8), ("CharacterCorvetteCam", 0.2),
    ("CharacterFallingCam", 0.8), ("CharacterFishingCam", 1.0), ("CharacterIndoorCam", 0.8),
    ("CharacterMeleeBoostCam", 0.6), ("CharacterMiningCam", 0.65), ("CharacterNexusCam", 0.4),
    ("CharacterRocketBootsCam", 0.6), ("CharacterRocketBootsChargeCam", 0.8), ("CharacterRunCam", 0.6),
    ("CharacterSitCam", 0.4), ("CharacterSpaceCam", 0.2), ("CharacterSpacewalkCombatCam", 1.5),
    ("CharacterSpacewalkCombatCamTight", 1.0), ("CharacterSteepSlopeCam", 0.4),
    ("CharacterSurfaceWaterCam", 0.55), ("CharacterUnarmedCam", 0.8), ("CharacterUndergroundCam", 0.7),
    ("CharacterUnderwaterCam", 0.55), ("CharacterUnderwaterCombatCam", 0.7),
    ("CharacterUnderwaterJetpackCam", 0.55),
]
FOLLOW_OFFSET_X = 0x7C
FOLLOW_SIZE = 0x110

# Functions with a byte signature in NMS.py (class, method).
# Each match was made by comparing FLIM's ctypes prototype with NMS.py's argument list.
NMSPY_SIGS = {
    "limbjets_core.RVA_SET_TO_POSITION": ("cGcPlayer", "SetToPosition"),        # (player, bigpos, dir, vel)
    "limbjets_core.RVA_TRANSLATE": ("cTkLanguageManagerBase", "Translate_internal"),  # (lang, text, default)
    "limbjets_core.RVA_QA_TRIGGER": ("cGcQuickActionMenu", "TriggerAction"),    # (menu, action, as_menu)->bool
    "limbjets_core.RVA_MENU_ACTION": ("MenuAction", "MenuAction"),              # ctor (buf, icon, action, b, b)
    "limbjets_core.RVA_GET_NAME": ("Engine", "GetNodeName"),                    # (handle)->char*
    "limbjets_core.PM_ADD": ("cGcParticleManager", "AddPermanentEffect"),       # (mgr, result, id, mat)->u64
    "limbjets_core.PM_RETIRE": ("cGcParticleManager", "RetireEffect"),          # (mgr, effect)->bool
    "limbjets_core.TP_FACE": ("cGcPlayer", "SetFacing"),                        # (player, dir)
}
# Not found yet. Notes say what to do instead where there is a better route.
UNRESOLVED_CODE = {
    "limbjets_core.NODE_WORLD": "same job as NMS.py Engine.GetNodeAbsoluteTransMatrix(node, mat34*); use that",
    "limbjets_core.RVA_CAN_SUMMON_NEXUS": "cGcSolarSystem check; several candidates",
    **{f"limbjets_core.{n}": "part of FLIM's hand-built teleport (player_to); NMS.py cGcPlayer.SetToPosition "
                             "does the whole teleport, so prefer that"
       for n in ("TP_REGION", "TP_REGION_DEF", "TP_TO_LOCAL", "TP_PLAYER_POS", "TP_BODY_POS", "TP_BODY_VEL",
                 "TP_BODY_RB", "TP_RB_VEL", "TP_AFTER", "TP_CTRL_TM")},
}

# FLIM's other small struct offsets (player, weapon, jetpack component, camera manager/behaviour,
# quick menu, solar system/planet, projectile data) were checked against the 185034 exe: vtable
# functions paired slot by slot, and [reg+disp] use counts compared. All unchanged in 187408, so
# FLIM's values stand. Only these moved:
GFX_FIELDS = {"speedfx.GFX_FOV_BLOCK": "FoVInShip", "speedfx.GFX_BLUR": "MotionBlurStrength"}

APP_MPDATA = 0x38          # cGcApplication::mpData (NMS.py)
PLAYER_ROOT_NODE = 0xE0    # cGcPlayer::mRootNode (NMS.py), a TkHandle
SIM_PLAYER_TO_SOLAR = 0x25F860 - 0x25E090  # mPlayer - mpSolarSystem inside cGcSimulation (same in 185034 and 187080)
CHAR_STATES = {0, 2, 7, 8, 12, 13, 16, 17}  # charstate.py values FLIM knows


# ----------------------------------------------------------------------------------------------
# Results
# ----------------------------------------------------------------------------------------------
class Results:
    def __init__(self):
        self.items: dict[str, dict] = {}

    def set(self, key, value, status, how, note=None, **extra):
        prev = self.items.get(key)
        rank = {"missing": 0, "predicted": 1, "found": 2, "verified": 3}
        if prev and rank[prev["status"]] > rank[status]:
            return
        if prev and prev["value"] is not None and value is not None and prev["value"] != value:
            note = (note + "; " if note else "") + f"DISAGREES with {hx(prev['value'])} from: {prev['how']}"
        d = {"value": value, "status": status, "how": how}
        if key in OLD:
            d["old_185034"] = OLD[key]
        if note:
            d["note"] = note
        d.update(extra)
        self.items[key] = d

    def get(self, key, min_status="found"):
        rank = {"missing": 0, "predicted": 1, "found": 2, "verified": 3}
        d = self.items.get(key)
        if d and d["value"] is not None and rank[d["status"]] >= rank[min_status]:
            return d["value"]
        return None

    def missing(self, key, how, note=None):
        if key not in self.items:
            self.set(key, None, "missing", how, note)


def log(msg):
    print(msg, flush=True)


def hx(v):
    return "None" if v is None else f"0x{v:X}"


# ----------------------------------------------------------------------------------------------
# PE image from disk
# ----------------------------------------------------------------------------------------------
class PEImage:
    def __init__(self, path):
        self.path = path
        raw = open(path, "rb").read()
        pe = struct.unpack_from("<I", raw, 0x3C)[0]
        if raw[pe:pe + 4] != b"PE\0\0":
            raise ValueError("not a PE file")
        nsec = struct.unpack_from("<H", raw, pe + 6)[0]
        self.timestamp = struct.unpack_from("<I", raw, pe + 8)[0]
        opt = pe + 24
        osz = struct.unpack_from("<H", raw, pe + 20)[0]
        self.image_base = struct.unpack_from("<Q", raw, opt + 24)[0]
        self.size_of_image = struct.unpack_from("<I", raw, opt + 56)[0]
        self.sections = {}
        self.mem = bytearray(self.size_of_image)
        sh = opt + osz
        self.mem[0:0x1000] = raw[0:0x1000]
        for i in range(nsec):
            name, vsize, va, rsize, rptr = struct.unpack_from("<8sIIII", raw, sh + i * 40)
            name = name.rstrip(b"\0").decode("ascii", "replace")
            n = min(rsize, vsize)
            self.mem[va:va + n] = raw[rptr:rptr + n]
            self.sections.setdefault(name, (va, vsize, rsize))

    def sec(self, name):
        va, vsize, _ = self.sections[name]
        return va, vsize

    def u32(self, rva):
        return struct.unpack_from("<I", self.mem, rva)[0]

    def cstr(self, rva, n=256):
        end = self.mem.find(b"\0", rva, rva + n)
        return bytes(self.mem[rva:end if end > 0 else rva + n]).decode("ascii", "replace")


def demangle(name):
    core = name[4:] if name[:4] in (".?AV", ".?AU") else name
    core = core[:-2] if core.endswith("@@") else core
    parts = [p for p in core.split("@") if p]
    return "::".join(reversed(parts))


class Rtti:
    """All vtables with RTTI in the image: vtable RVA -> (class name, COL offset)."""

    def __init__(self, img: PEImage):
        t0 = time.perf_counter()
        va, size = img.sec(".rdata")
        size -= size % 8
        rd = bytes(img.mem[va:va + size])
        dw = array("I")
        dw.frombytes(rd)
        cols = {}
        for i in (i for i, v in enumerate(dw) if v == 1):
            if i + 5 < len(dw) and dw[i + 5] == va + 4 * i:
                td = dw[i + 3]
                if 0 < td < img.size_of_image - 32:
                    nm = img.cstr(td + 16)
                    if nm.startswith(".?A"):
                        cols[img.image_base + va + 4 * i] = (demangle(nm), dw[i + 1])
        qw = array("Q")
        qw.frombytes(rd)
        self.by_vt = {}
        for i, v in enumerate(qw):
            c = cols.get(v)
            if c:
                self.by_vt[va + 8 * i + 8] = c
        self.by_name: dict[str, list] = {}
        for vt, (nm, off) in self.by_vt.items():
            self.by_name.setdefault(nm, []).append((vt, off))
        log(f"[static] RTTI: {len(cols)} COLs, {len(self.by_vt)} vtables ({time.perf_counter() - t0:.1f}s)")

    def primary(self, name):
        """The complete-object vtable (COL offset 0) of a class, or None if absent/ambiguous."""
        vts = [vt for vt, off in self.by_name.get(name, []) if off == 0]
        return vts[0] if len(vts) == 1 else (min(vts) if vts else None)

    def name_of(self, vt_rva):
        c = self.by_vt.get(vt_rva)
        return c[0] if c else None


def find_globals(img: PEImage):
    """NMS.py's globals finder: '<name>.global.mbin' string -> .data pointer -> mov rdx/lea rcx in .text."""
    rva_r, sz_r = img.sec(".rdata")
    rva_d, _ = img.sec(".data")
    rsz_d = img.sections[".data"][2]
    rva_t, sz_t = img.sec(".text")
    rdata = bytes(img.mem[rva_r:rva_r + sz_r])
    data = bytes(img.mem[rva_d:rva_d + rsz_d])
    text = bytes(img.mem[rva_t:rva_t + sz_t])
    names = {}
    for pat in (rb"/(\w+)\.global\.mbin\x00", rb"/(\w+)\.globals\.mbin\x00", rb"/(\w+Globals).mbin\x00"):
        for m in re.finditer(pat, rdata, flags=re.IGNORECASE):
            addr = img.image_base + rva_r + m.start()
            p = data.find(struct.pack("<Q", addr))
            while p >= 0 and p % 8:
                p = data.find(struct.pack("<Q", addr), p + 1)
            if p >= 0:
                names[rva_d + p] = m.group(1).decode()
    out = {}
    for m in re.finditer(rb"\x48\x8B\x15", text):
        a = m.start()
        tgt = rva_t + a + 7 + struct.unpack_from("<i", text, a + 3)[0]
        nm = names.get(tgt)
        if nm and text[a + 7:a + 10] == b"\x48\x8D\x0D":
            out[nm] = rva_t + a + 14 + struct.unpack_from("<i", text, a + 10)[0]
    return out


def nmspy_types_src():
    spec = importlib.util.find_spec("nmspy")
    if not spec or not spec.submodule_search_locations:
        return None, None
    root = list(spec.submodule_search_locations)[0]
    out = []
    for f in ("types.py", "exported_types.py"):
        try:
            out.append(open(os.path.join(root, "data", f), encoding="utf-8").read())
        except OSError:
            out.append("")
    return out[0], out[1]


def class_block(src, cls):
    m = re.search(rf"^class {cls}[(:].*?(?=^class |\Z)", src, re.S | re.M)
    return m.group(0) if m else ""


def nmspy_sig(types_src, cls, method):
    blk = class_block(types_src, cls)
    m = re.search(r'@(?:static_)?function_hook\(\s*((?:"[^"]*"\s*)+)\)\s*(?:@staticmethod\s*)?def '
                  + re.escape(method) + r"\(", blk)
    return "".join(re.findall(r'"([^"]*)"', m.group(1))) if m else None


def nmspy_struct_offsets(src, cls):
    """{field: offset} from an NMS.py Structure body (direct fields only)."""
    blk = class_block(src, cls)
    out = {}
    for name, off in re.findall(r"^    (\w+): Annotated\[.*?(0x[0-9A-Fa-f]+)\)?\]\s*$", blk, re.M):
        out[name] = int(off, 16)
    return out


def sig_scan(img: PEImage, sig):
    rva_t, sz_t = img.sec(".text")
    pat = b"".join(b"." if t == "?" else re.escape(bytes([int(t, 16)])) for t in sig.split())
    text = bytes(img.mem[rva_t:rva_t + sz_t])
    hits = [rva_t + m.start() for m in re.finditer(pat, text, re.S)]
    return hits


# ----------------------------------------------------------------------------------------------
# Static phase
# ----------------------------------------------------------------------------------------------
def static_phase(img: PEImage, res: Results, old_exe=None):
    rtti = Rtti(img)
    for cls in ("cGcPlayer", "cGcPlayerWeapon", "cGcPlayerCharacterComponent", "cTkCharacterRigidBody",
                "cTkHavokCharacterController"):
        key = f"lookup.VT.{cls}"
        all_vts = rtti.by_name.get(cls, [])
        vt = rtti.primary(cls)
        if vt:
            res.set(key, vt, "found", "RTTI complete-object vtable",
                    note=None if len(all_vts) == 1 else f"{len(all_vts)} vtables (secondary bases too)")
        else:
            res.missing(key, "RTTI", "class name not in RTTI")

    # FLIM used these by raw RVA; the 185034 exe's RTTI names them.
    for key, cls in (("viewdir.MGR_VTABLE", "cGcCameraManager"),
                     ("flight_planet.CAM_VTABLE", "cGcCameraBehaviourPlayerThirdPerson"),
                     ("limbjets_core.QA_VTABLE", "cGcQuickActionMenu")):
        vt = rtti.primary(cls)
        if vt:
            res.set(key, vt, "found", f"RTTI {cls} (the class of FLIM's vtable in 185034)", cls=cls)
        else:
            res.missing(key, "RTTI", f"no {cls} vtable")

    globs = find_globals(img)
    log(f"[static] globals table: {len(globs)} entries")
    g = globs.get("GcCameraGlobals")
    if g:
        res.set("lookupcam.G", g, "found", "NMS.py globals pattern (GcCameraGlobals)")
    else:
        res.missing("lookupcam.G", "NMS.py globals pattern")
    pg = globs.get("GcPlayerGlobals")
    nsrc = "\n".join(s or "" for s in nmspy_types_src())
    pg_off = (nmspy_struct_offsets(nsrc, "cGcPlayerGlobals") or nmspy_struct_offsets(nsrc, "GcPlayerGlobals")).get(
        "UnderwaterFluidDensity")
    if pg and pg_off is not None:
        # waterspeed.py: FLIM found this block by scanning for stock values, which other mods change
        res.set("waterspeed.BLOCK", pg + pg_off, "found", "NMS.py globals pattern GcPlayerGlobals + UnderwaterFluidDensity")
    else:
        res.missing("waterspeed.BLOCK", "NMS.py GcPlayerGlobals.UnderwaterFluidDensity")
    ui = globs.get("GcUIGlobals")
    ui_off = nmspy_struct_offsets(nsrc, "cGcUIGlobals").get("HazardScreenEffectStrength")
    if ui and ui_off is not None:
        # AeroPak: hazard screen effects off while flying, as in a ship
        res.set("hazard.UI_STRENGTH", ui + ui_off, "found", "NMS.py globals pattern GcUIGlobals + HazardScreenEffectStrength")
    else:
        res.missing("hazard.UI_STRENGTH", "NMS.py GcUIGlobals.HazardScreenEffectStrength")

    types_src, exported_src = nmspy_types_src()
    if types_src is None:
        log("[static] NMS.py not importable: skipping its signatures and field names")
    else:
        for key, (cls, meth) in NMSPY_SIGS.items():
            sig = nmspy_sig(types_src, cls, meth)
            if not sig:
                res.missing(key, f"NMS.py sig {cls}.{meth}", "signature not in NMS.py")
                continue
            hits = sig_scan(img, sig)
            if len(hits) == 1:
                res.set(key, hits[0], "found", f"NMS.py signature {cls}.{meth}")
            else:
                res.missing(key, f"NMS.py sig {cls}.{meth}", f"{len(hits)} matches")
        gfx = nmspy_struct_offsets(exported_src + "\n" + types_src, "cTkGraphicsSettings")
        for key, field in GFX_FIELDS.items():
            if field in gfx:
                res.set(key, gfx[field], "found", f"NMS.py cTkGraphicsSettings.{field}")
            else:
                res.missing(key, "NMS.py cTkGraphicsSettings", f"no field {field}")
    code = CodeIndex(img)
    find_jetpack_hooks(img, rtti, code, res)
    find_quick_menu_add(img, code, res)
    apply_fingerprints(code, res)
    for key, note in UNRESOLVED_CODE.items():
        res.missing(key, "none yet", note)
    if old_exe:
        old = PEImage(old_exe)
        import hashlib
        sha = hashlib.sha1(open(old_exe, "rb").read()).hexdigest()
        if sha != OLD_EXE_SHA1:
            log(f"[old-exe] {old_exe} is not build 185034 (sha1 {sha}); skipping")
        else:
            log(f"[old-exe] using {old_exe} (build 185034)")
            OldExeDiff(old, img, code).run(res)
    check_code_shifts(res)
    return rtti, exported_src


class CodeIndex:
    """.text bytes plus .pdata function starts (chained unwind entries resolved to their parent)."""

    def __init__(self, img: PEImage):
        import bisect
        self._bisect = bisect
        self.img = img
        self.tva, tsz = img.sec(".text")
        self.text = bytes(img.mem[self.tva:self.tva + tsz])
        pva, psz = img.sec(".pdata")
        ents = []
        for i in range(0, psz - 11, 12):
            b, e, u = struct.unpack_from("<III", img.mem, pva + i)
            if b:
                ents.append((b, e, u))
        ents.sort()
        self.ents = ents
        self.begins = [x[0] for x in ents]

    def func_of(self, rva):
        i = self._bisect.bisect_right(self.begins, rva) - 1
        if i < 0:
            return None
        b, e, u = self.ents[i]
        if not b <= rva < e:
            return None
        for _ in range(8):
            if not (self.img.mem[u] >> 3) & 4:  # UNW_FLAG_CHAININFO
                return b
            n = self.img.mem[u + 2]
            b, e, u = struct.unpack_from("<III", self.img.mem, u + 4 + ((n + 1) & ~1) * 2)
        return b

    def lea_refs(self, target):
        out = []
        for m in re.finditer(rb"[\x48\x4C]\x8D[\x05\x0D\x15\x1D\x25\x2D\x35\x3D]", self.text):
            a = m.start()
            if self.tva + a + 7 + struct.unpack_from("<i", self.text, a + 3)[0] == target:
                out.append(self.tva + a)
        return out

    def call_sites(self, target):
        out = []
        t = self.text
        for m in re.finditer(rb"\xE8", t):
            a = m.start()
            if a + 5 <= len(t) and self.tva + a + 5 + struct.unpack_from("<i", t, a + 1)[0] == target:
                out.append(self.tva + a)
        return out

    def first_call_after(self, rva, span=0x60):
        t, a0 = self.text, rva - self.tva
        for b in range(a0 + 5, min(len(t) - 5, a0 + span)):
            if t[b] == 0xE8:
                tgt = self.tva + b + 5 + struct.unpack_from("<i", t, b + 1)[0]
                if self.tva <= tgt < self.tva + len(t):
                    return tgt
        return None


def find_jetpack_hooks(img, rtti, code: CodeIndex, res):
    """RefreshJetpackEffect = the function that installs its lambdas' std::function vtables.
    JetLocatorBuilder = lambda operator()(cap, TkHandle)->bool, reached from _Do_call (vtable slot 2),
    which in this build is `mov edx,[rdx]; add rcx,8; jmp <operator()>`."""
    refresh, builders = set(), []
    for vt, (nm, off) in rtti.by_vt.items():
        if not all(s in nm for s in JET_LAMBDA_RTTI) or "::???R" in nm:  # skip lambdas nested in a lambda
            continue
        for r in code.lea_refs(vt):
            f = code.func_of(r)
            if f:
                refresh.add(f)
        do_call = struct.unpack_from("<Q", img.mem, vt + 16)[0] - img.image_base
        c = bytes(img.mem[do_call:do_call + 16])
        if c[:6] == b"\x8b\x12\x48\x83\xc1\x08" and c[6] == 0xE9:
            builders.append(do_call + 11 + struct.unpack_from("<i", c, 7)[0])
    if len(refresh) == 1:
        res.set("limbjets_mod.RefreshJetpackEffect", refresh.pop(), "found",
                "function installing the RefreshJetpackEffect lambda std::function vtables (RTTI)")
    else:
        res.missing("limbjets_mod.RefreshJetpackEffect", "RTTI lambdas", f"{len(refresh)} candidate functions")
    if len(set(builders)) == 1:
        res.set("limbjets_mod.JetLocatorBuilder", builders[0], "found",
                "RefreshJetpackEffect lambda operator()(cap, TkHandle)->bool via _Do_call thunk (RTTI)")
    else:
        res.missing("limbjets_mod.JetLocatorBuilder", "RTTI lambdas", f"{len(set(builders))} candidates")


def find_quick_menu_add(img, code: CodeIndex, res):
    """QuickMenuAddAction(actions, action) = the push_back called right after MenuAction's constructor.
    Several such push_backs exist; take the one whose shift equals TriggerAction's (same source file)."""
    ctor = res.get("limbjets_core.RVA_MENU_ACTION")
    trig = res.get("limbjets_core.RVA_QA_TRIGGER")
    if not ctor or not trig:
        res.missing("limbjets_mod.QuickMenuAddAction", "MenuAction callers", "MenuAction/TriggerAction not found")
        return
    nxt = {}
    for site in code.call_sites(ctor):
        t = code.first_call_after(site)
        if t:
            nxt[t] = nxt.get(t, 0) + 1
    want = OLD["limbjets_mod.QuickMenuAddAction"] + (trig - OLD["limbjets_core.RVA_QA_TRIGGER"])
    if want in nxt:
        res.set("limbjets_mod.QuickMenuAddAction", want, "found",
                "push_back called after MenuAction ctor, shifted exactly like TriggerAction",
                note=f"called after the ctor at {nxt[want]} sites")
    else:
        top = sorted(nxt.items(), key=lambda kv: -kv[1])[:4]
        res.missing("limbjets_mod.QuickMenuAddAction", "MenuAction callers",
                    "candidates " + ", ".join(f"{hx(k)}x{v}" for k, v in top))


def apply_fingerprints(code: CodeIndex, res):
    """Old function bytes found again: a unique match, or a match that agrees with another rule,
    is verified. (Small leaf functions have no .pdata entry, so this also finds those.)"""
    for key, h in FLIM_FINGERPRINTS.items():
        fp = bytes.fromhex(h)
        hits = [code.tva + m.start() for m in re.finditer(re.escape(fp), code.text)]
        prev = res.get(key)
        if prev is not None and prev in hits:
            res.set(key, prev, "verified", res.items[key]["how"] + " + FLIM 185034 fingerprint")
        elif len(hits) == 1 and prev is None:
            res.set(key, hits[0], "verified", "FLIM 185034 fingerprint (24 bytes, unique)")
        elif prev is not None:
            res.items[key]["note"] = f"FLIM fingerprint does not match here ({len(hits)} matches elsewhere)"
        else:
            res.missing(key, "FLIM fingerprint", f"{len(hits)} matches")


class OldExeDiff:
    """Uses the 185034 exe FLIM was written against: every FLIM address is found again by comparing
    the old code with the new code, so nothing is guessed."""

    FN_BYTES = 160

    def __init__(self, old: PEImage, new: PEImage, new_code: CodeIndex):
        self.old, self.new = old, new
        self.co, self.cn = CodeIndex(old), new_code
        self.pairs = []  # (old fn, new fn) matched so far, used to predict where the next one is

    def _pred(self, o):
        import bisect
        ps = self.pairs
        if not ps:
            return o
        po = [a for a, _ in ps]
        i = bisect.bisect(po, o)
        if i == 0:
            return o + ps[0][1] - ps[0][0]
        if i == len(ps):
            return o + ps[-1][1] - ps[-1][0]
        (a0, b0), (a1, b1) = ps[i - 1], ps[i]
        s0, s1 = b0 - a0, b1 - a1
        return o + s0 + int((s1 - s0) * (o - a0) / (a1 - a0))

    def _fn_len(self, o):
        """Bytes to compare: up to the old function's int3 padding, at most FN_BYTES."""
        b = bytes(self.old.mem[o:o + self.FN_BYTES])
        cut = b.find(b"\xcc\xcc")
        return max(8, cut) if cut >= 0 else self.FN_BYTES

    def match_fn(self, o, span=0x6000):
        """(new rva, score, runner-up score) for the old function at o."""
        n_bytes = self._fn_len(o)
        a = self.old.mem[o:o + n_bytes]
        p = self._pred(o)
        scored = []
        for n in range(((p - span) & ~15) | (o & 15), p + span, 16):
            s = sum(x == y for x, y in zip(a, self.new.mem[n:n + n_bytes])) / n_bytes
            scored.append((s, -abs(n - p), n))
        scored.sort(reverse=True)
        (s1, _, n1), (s2, _, _) = scored[0], scored[1]
        return n1, s1, s2, n_bytes

    def _has_rel(self, o, nb):
        """Rough check for call/jmp rel32 or RIP-relative operands in a short old function."""
        b = bytes(self.old.mem[o:o + nb])
        return any(c in (0xE8, 0xE9) for c in b) or any((c & 0xC7) == 0x05 and b[i - 1] in (0x8B, 0x8D, 0x89)
                                                        for i, c in enumerate(b) if i)

    def add_pair(self, o, n):
        self.pairs.append((o, n))
        self.pairs.sort()

    def _rip_refs(self, targets):
        out = {}
        code = self.co
        for a in range(4):
            buf = code.text[a:]
            arr = array("i")
            arr.frombytes(buf[:len(buf) // 4 * 4])
            cs = {t - (code.tva + a + 4): t for t in targets}
            for i, v in enumerate(arr):
                t = cs.get(v + 4 * i)
                if t is not None:
                    out.setdefault(t, []).append(code.tva + a + 4 * i)
        return out

    def _map_operand(self, p_old, rip):
        fo = self.co.func_of(p_old)
        if fo is None:
            return None
        fn, s1, _, _ = self.match_fn(fo, span=0x3000)
        if s1 < 0.6:
            return None
        d, ctx = p_old - fo, bytes(self.old.mem[p_old - 3:p_old])
        for dd in sorted(range(-0x80, 0x81), key=abs):
            q = fn + d + dd
            if bytes(self.new.mem[q - 3:q]) == ctx:
                v = struct.unpack_from("<i", self.new.mem, q)[0]
                return q + 4 + v if rip else v
        return None

    def _vote(self, sites, rip, limit=40):
        votes = {}
        for p in sites[:limit]:
            m = self._map_operand(p, rip)
            if m is not None:
                votes[m] = votes.get(m, 0) + 1
        if not votes:
            return None, 0, 0
        best = max(votes, key=votes.get)
        return best, votes[best], sum(votes.values())

    def run(self, res):
        t0 = time.perf_counter()
        # 1) functions. Seed the shift model with what the static rules already found.
        keys = sorted((k for k in CODE_KEYS if k in OLD), key=lambda k: OLD[k])
        for k in keys:
            if res.get(k) is not None:
                self.add_pair(OLD[k], res.get(k))
        for k in keys:
            n, s1, s2, nb = self.match_fn(OLD[k])
            # tiny thunks (few bytes before padding) can't be told apart by score alone:
            # accept them only at the shift predicted from their matched neighbours
            ok = (s1 >= 0.8 and s1 - s2 >= 0.15) or (nb < 32 and s1 >= 0.6 and n == self._pred(OLD[k]))
            if not ok and nb < 32 and s1 == 1.0 and not self._has_rel(OLD[k], nb):
                ok = True  # tiny getter with no relative operands: every identical copy behaves the same
            if ok:
                self.add_pair(OLD[k], n)
                prev = res.get(k)
                st = "verified" if prev == n else "found"
                if prev is not None and prev != n:
                    note = f"old-exe match disagrees with {hx(prev)} from {res.items[k]['how']}"
                    res.items[k] = {"value": n, "status": "found", "how": "old-exe code match", "note": note,
                                    "old_185034": OLD[k]}
                    continue
                res.set(k, n, st, (res.items[k]["how"] + " + " if prev == n else "") +
                        f"old-exe code match ({s1:.2f} vs next {s2:.2f}, {nb} bytes)")
            elif res.get(k) is None:
                res.missing(k, "old-exe code match", f"best {s1:.2f} vs next {s2:.2f}")
        log(f"[old-exe] functions matched ({time.perf_counter() - t0:.0f}s)")
        # 2) module globals via RIP-relative references
        refs = self._rip_refs({OLD[k] for k in OLD_GLOBALS})
        for k in OLD_GLOBALS:
            v, n, tot = self._vote(refs.get(OLD[k], []), rip=True)
            self._set_data(res, k, v, n, tot, "RIP-relative references")
        # 3) struct displacements
        for k in OLD_DISPLACEMENTS:
            nd = struct.pack("<I", OLD[k])
            sites = [self.co.tva + m.start() for m in re.finditer(re.escape(nd), self.co.text)]
            v, n, tot = self._vote(sites, rip=False, limit=60)
            self._set_data(res, k, v, n, tot, "[reg+disp32] uses")
        log(f"[old-exe] done ({time.perf_counter() - t0:.0f}s)")

    @staticmethod
    def _set_data(res, k, v, n, tot, what):
        if v is None or n < 3 or n < 0.8 * tot:
            res.missing(k, f"old-exe {what}", f"no clear vote ({n}/{tot})")
            return
        prev = res.get(k)
        if prev is not None and prev != v:
            res.items[k]["note"] = f"old-exe {what} vote says {hx(v)} ({n}/{tot}); keeping {hx(prev)}"
            return
        res.set(k, v, "verified" if prev == v else "found", f"old-exe {what}, {n}/{tot} agree")


def check_code_shifts(res):
    """Code moves forward by an amount that grows smoothly with address. A match whose shift lies
    outside the range its neighbours span (with 0x1000 slack) is a wrong match: drop it."""
    pts = sorted((OLD[k], res.items[k]["value"] - OLD[k], k) for k in CODE_KEYS
                 if k in res.items and res.items[k]["value"] is not None and res.items[k]["status"] != "missing")
    for i, (old, sh, k) in enumerate(pts):
        nb = [p[1] for j, p in enumerate(pts) if j != i and abs(j - i) <= 2]
        if nb and not (min(nb) - 0x1000 <= sh <= max(nb) + 0x1000):
            note = f"rejected: shift {sh:+#x} vs neighbours {[hex(s) for s in nb]}"
            res.items[k] = {"value": None, "status": "missing", "how": res.items[k]["how"], "note": note,
                            "old_185034": OLD[k]}


# ----------------------------------------------------------------------------------------------
# Live phase
# ----------------------------------------------------------------------------------------------
class Live:
    def __init__(self, pm, base, size):
        self.pm, self.base, self.end = pm, base, base + size

    def read(self, addr, n):
        try:
            return self.pm.read_bytes(addr, n)
        except Exception:
            return None

    def read_safe(self, addr, size):
        out = bytearray(size)
        ch = 1 << 20
        for pos in range(0, size, ch):
            n = min(ch, size - pos)
            b = self.read(addr + pos, n)
            if b is not None:
                out[pos:pos + n] = b
                continue
            for p in range(0, n, 0x1000):
                m = min(0x1000, n - p)
                b = self.read(addr + pos + p, m)
                if b is not None:
                    out[pos + p:pos + p + m] = b
        return bytes(out)

    def q(self, a):
        b = self.read(a, 8)
        return struct.unpack("<Q", b)[0] if b else 0

    def u32(self, a):
        b = self.read(a, 4)
        return struct.unpack("<I", b)[0] if b else None

    def i32(self, a):
        b = self.read(a, 4)
        return struct.unpack("<i", b)[0] if b else None

    def f32(self, a):
        b = self.read(a, 4)
        return struct.unpack("<f", b)[0] if b else None

    def heap(self, v):
        return 0x10000 < v < 0x7FFFFFFFFFFF and not (self.base <= v < self.end) and v % 8 == 0


def matrix_ok(raw, need_pos=True):
    if not raw or len(raw) < 64:
        return False
    f = struct.unpack("<16f", raw[:64])
    r, u, b, p = f[0:3], f[4:7], f[8:11], f[12:15]
    if not all(math.isfinite(x) for x in r + u + b + p):
        return False
    dot = lambda a, c: a[0] * c[0] + a[1] * c[1] + a[2] * c[2]
    if abs(dot(b, b) - 1) > 0.01 or abs(dot(r, r) - 1) > 0.01 or abs(dot(u, u) - 1) > 0.01:
        return False
    if abs(dot(r, b)) > 0.01 or abs(dot(u, b)) > 0.01 or abs(dot(r, u)) > 0.01:
        return False
    if need_pos and abs(p[0]) + abs(p[1]) + abs(p[2]) < 1.0:
        return False  # identity-at-origin matrices (menus) don't count
    return True


def embedded_objects(buf, base_addr, live: Live, rtti: Rtti):
    """[(offset, class, vtable_rva)] for every 8-aligned qword in buf that is a named vtable."""
    qw = array("Q")
    qw.frombytes(buf[:len(buf) - len(buf) % 8])
    lo, hi = live.base, live.end
    out = []
    for i, v in enumerate(qw):
        if lo <= v < hi:
            c = rtti.by_vt.get(v - lo)
            if c:
                out.append((8 * i, c[0], v - lo))
    return out


def ident16(b):
    s = b.split(b"\0")[0]
    return s.decode() if re.fullmatch(rb"[A-Z][A-Z0-9_]{2,15}", s or b"-") else None


def live_phase(live: Live, img: PEImage, rtti: Rtti, exported_src, res: Results):
    base = live.base
    vt_abs = lambda name: (base + rtti.primary(name)) if rtti.primary(name) else None

    # Module .data, read live (most of it is .bss in the file).
    d_rva, d_size = img.sec(".data")
    log(f"[live] reading module .data ({d_size / 1e6:.0f} MB)")
    mdata = live.read_safe(base + d_rva, d_size)

    # --- DATA_PTR: cGcApplication static object + mpData ---
    app_vt = vt_abs("cGcApplication")
    data = 0
    if app_vt:
        needle = struct.pack("<Q", app_vt)
        hits = [m.start() for m in re.finditer(re.escape(needle), mdata) if m.start() % 8 == 0]
        for h in hits:
            cand = d_rva + h + APP_MPDATA
            ptr = live.q(base + cand)
            if live.heap(ptr):
                res.set("viewdir.DATA_PTR", cand, "verified",
                        "cGcApplication vtable in .data + mpData(0x38) -> heap pointer",
                        note=f"cGcApplication at RVA {hx(d_rva + h)}")
                data = ptr
                break
        if not data:
            res.missing("viewdir.DATA_PTR", "cGcApplication in .data",
                        f"{len(hits)} vtable hits, none with a heap mpData")
    else:
        res.missing("viewdir.DATA_PTR", "cGcApplication RTTI", "no cGcApplication vtable")
    if not data:
        log("[live] no Data pointer; cannot do the Data-relative offsets")
        return

    data_size = 0x9A0000
    log(f"[live] Data at {hx(data)}; reading {data_size / 1e6:.0f} MB")
    dbuf = live.read_safe(data, data_size)
    objs = embedded_objects(dbuf, data, live, rtti)
    log(f"[live] {len(objs)} embedded RTTI objects in Data")
    by_cls: dict[str, list] = {}
    for off, cls, vt in objs:
        by_cls.setdefault(cls, []).append((off, vt))

    def nearest(pred, pred_cls=None, window=0x20000, filt=None):
        best = None
        for off, cls, vt in objs:
            if abs(off - pred) > window:
                continue
            if pred_cls and cls != pred_cls:
                continue
            if filt and not filt(off, cls, vt):
                continue
            if best is None or abs(off - pred) < abs(best[0] - pred):
                best = (off, cls, vt)
        return best

    # --- PLAYER_OFF ---
    p_vt = rtti.primary("cGcPlayer")
    players = [off for off, vt in by_cls.get("cGcPlayer", []) if vt == p_vt]
    player_off = None
    if len(players) == 1:
        player_off = players[0]
        res.set("viewdir.PLAYER_OFF", player_off, "verified", "embedded cGcPlayer in Data")
    elif players:
        player_off = min(players, key=lambda o: abs(o - OLD["viewdir.PLAYER_OFF"]))
        res.set("viewdir.PLAYER_OFF", player_off, "found", "embedded cGcPlayer in Data, closest to old",
                note=f"{len(players)} candidates: {[hx(o) for o in players]}")
    else:
        res.missing("viewdir.PLAYER_OFF", "embedded cGcPlayer", "no cGcPlayer in Data (load a save?)")
    shift = (player_off - OLD["viewdir.PLAYER_OFF"]) if player_off is not None else 0
    player = data + player_off if player_off is not None else 0

    # --- SIM_SOLAR: cGcSimulation::mpSolarSystem ---
    if player_off is not None:
        pred = player_off - SIM_PLAYER_TO_SOLAR
        ss_vt = vt_abs("cGcSolarSystem")
        hit = None
        for d in sorted(range(-0x400, 0x408, 8), key=abs):
            o = pred + d
            ptr = struct.unpack_from("<Q", dbuf, o)[0]
            if live.heap(ptr) and ss_vt and live.q(ptr) == ss_vt:
                hit = o
                break
        if hit is not None:
            res.set("limbjets_core.SIM_SOLAR", hit, "verified", "Data qword -> object with cGcSolarSystem vtable",
                    note="value is the Data offset (FLIM writes it as mSimulation + mpSolarSystem)")
        elif not ss_vt and live.heap(struct.unpack_from("<Q", dbuf, pred)[0]):
            # cGcSolarSystem has no RTTI in this build: accept a heap pointer at the predicted slot.
            res.set("limbjets_core.SIM_SOLAR", pred, "found", "PLAYER_OFF - (mPlayer - mpSolarSystem), heap ptr",
                    note="value is the Data offset; cGcSolarSystem has no vtable to check")
        else:
            res.set("limbjets_core.SIM_SOLAR", pred, "predicted", "PLAYER_OFF - (mPlayer - mpSolarSystem)",
                    note="cGcSolarSystem vtable check failed")

    # --- Player layout ---
    if player:
        pbuf = live.read_safe(player, 0x8000)

        def ptr_to(cls, lo, hi, first=None):
            want = vt_abs(cls)
            order = ([first] if first is not None else []) + list(range(lo, hi, 8))
            for o in order:
                v = struct.unpack_from("<Q", pbuf, o)[0]
                if live.heap(v) and live.q(v) == want:
                    return o, v
            return None, 0

        o, ctrl = ptr_to("cTkHavokCharacterController", 0, 0x800, OLD["lookup.PLAYER_CTRL"])
        if o is not None:
            res.set("lookup.PLAYER_CTRL", o, "verified", "player qword -> cTkHavokCharacterController")
        else:
            res.missing("lookup.PLAYER_CTRL", "player scan")
        o, comp = ptr_to("cGcPlayerCharacterComponent", 0, 0x8000, OLD["lookup.PLAYER_COMP"])
        if o is not None:
            res.set("lookup.PLAYER_COMP", o, "verified", "player qword -> cGcPlayerCharacterComponent")
        else:
            res.missing("lookup.PLAYER_COMP", "player scan")
        w_vt = rtti.primary("cGcPlayerWeapon")
        ws = [off - player_off for off, vt in by_cls.get("cGcPlayerWeapon", [])
              if vt == w_vt and 0 < off - player_off < 0x8000]
        if ws:
            res.set("lookup.PLAYER_WEAPON", ws[0], "verified", "embedded cGcPlayerWeapon inside cGcPlayer")
        else:
            res.missing("lookup.PLAYER_WEAPON", "embedded cGcPlayerWeapon")
        up = struct.unpack_from("<3f", pbuf, OLD["viewdir.PLAYER_UP"])
        n = math.sqrt(sum(x * x for x in up))
        res.set("viewdir.PLAYER_UP", OLD["viewdir.PLAYER_UP"], "verified" if 0.9 < n < 1.1 else "predicted",
                "mGraphicsMatrix(0x310) up row", note=f"|up|={n:.3f}")

        # Body / Havok velocity chain
        if ctrl:
            cbuf = live.read_safe(ctrl, 0x800)
            rb_vt = vt_abs("cTkCharacterRigidBody")
            emb = [o for o in range(0, 0x800, 8) if struct.unpack_from("<Q", cbuf, o)[0] == rb_vt]
            body = 0
            if emb:
                o = OLD["lookup.CTRL_BODY"] if OLD["lookup.CTRL_BODY"] in emb else emb[0]
                res.set("lookup.CTRL_BODY", o, "verified", "embedded cTkCharacterRigidBody in controller")
                body = ctrl + o
            else:
                res.missing("lookup.CTRL_BODY", "controller scan")
            rb = struct.unpack_from("<Q", cbuf, OLD["lookup.CTRL_RB"])[0]
            if live.heap(rb) and live.q(live.q(rb + OLD["lookup.RB_CRB"])) == rb_vt:
                res.set("lookup.CTRL_RB", OLD["lookup.CTRL_RB"], "verified", "ctrl->rb->crb is cTkCharacterRigidBody")
                res.set("lookup.RB_CRB", OLD["lookup.RB_CRB"], "verified", "ctrl->rb->crb is cTkCharacterRigidBody")
            else:
                res.set("lookup.CTRL_RB", OLD["lookup.CTRL_RB"], "predicted", "old value; chain check failed")
                res.set("lookup.RB_CRB", OLD["lookup.RB_CRB"], "predicted", "old value; chain check failed")
            if body:
                hv = live.q(body + OLD["lookup.BODY_HAVOK"])
                vel = live.read(hv + OLD["lookup.HAVOK_VEL"], 12) if live.heap(hv) else None
                ok = vel and all(math.isfinite(x) and abs(x) < 1e6 for x in struct.unpack("<3f", vel))
                st = "verified" if ok else "predicted"
                res.set("lookup.BODY_HAVOK", OLD["lookup.BODY_HAVOK"], st, "body->havok heap ptr, finite vel",
                        note=f"vel={struct.unpack('<3f', vel) if vel else None}")
                res.set("lookup.HAVOK_VEL", OLD["lookup.HAVOK_VEL"], st, "body->havok heap ptr, finite vel")

        # Character state int inside the component (charstate.OFFSET)
        if comp:
            v = live.i32(comp + OLD["charstate.OFFSET"])
            st = "verified" if v in CHAR_STATES else "predicted"
            res.set("charstate.OFFSET", OLD["charstate.OFFSET"], st, "component int is a known state",
                    note=f"reads {v} now (0/2/7 ground, 8 air, 16 space); re-check while jetpacking")

    # --- Camera manager (viewdir MGR_OFF / MGR_VTABLE / CAM_MAT) ---
    cam_cands = []
    for off, cls, vt in objs:
        if "Camera" not in cls:
            continue
        for mo in range(0x80, 0x400, 0x10):
            if matrix_ok(dbuf[off + mo:off + mo + 64]):
                cam_cands.append((off, cls, vt, mo))
                break
    pred_mgr = OLD["viewdir.MGR_OFF"] + shift
    if cam_cands:
        exact = [c for c in cam_cands if c[3] == OLD["viewdir.CAM_MAT"]]
        named = [c for c in (exact or cam_cands) if c[1] == "cGcCameraManager"]
        pick = min(named or exact or cam_cands, key=lambda c: abs(c[0] - pred_mgr))
        off, cls, vt, mo = pick
        st = "verified" if mo == OLD["viewdir.CAM_MAT"] else "found"
        res.set("viewdir.MGR_OFF", off, st, f"embedded {cls} with orthonormal matrix", cls=cls)
        res.set("viewdir.MGR_VTABLE", vt, st, f"vtable of {cls}", cls=cls)
        res.set("viewdir.CAM_MAT", mo, st, f"matrix offset inside {cls}")
        others = [f"{hx(c[0])} {c[1]} +{hx(c[3])}" for c in cam_cands if c is not pick][:8]
        if others:
            res.items["viewdir.MGR_OFF"]["note"] = "other candidates: " + "; ".join(others)
        mgr_shift = off - OLD["viewdir.MGR_OFF"]
    elif by_cls.get("cGcCameraManager"):
        off, vt = min(by_cls["cGcCameraManager"], key=lambda x: abs(x[0] - pred_mgr))
        res.set("viewdir.MGR_OFF", off, "found", "embedded cGcCameraManager (no live matrix seen)",
                note="be in game with the camera active to verify CAM_MAT")
        res.set("viewdir.MGR_VTABLE", vt, "found", "vtable of cGcCameraManager")
        res.set("viewdir.CAM_MAT", OLD["viewdir.CAM_MAT"], "predicted", "old value")
        mgr_shift = off - OLD["viewdir.MGR_OFF"]
    else:
        res.set("viewdir.MGR_OFF", pred_mgr, "predicted", "old + player shift; no camera matrix seen",
                note="be in game with the camera active")
        mgr_shift = shift

    # --- flight_planet CAM_OBJ / CAM_VTABLE (camera object with the retarget byte) ---
    # In 185034 FLIM's CAM_VTABLE is cGcCameraBehaviourPlayerThirdPerson (read from the old exe's RTTI).
    pred = OLD["flight_planet.CAM_OBJ"] + mgr_shift
    hit = nearest(pred, window=0x2000, pred_cls="cGcCameraBehaviourPlayerThirdPerson")
    if hit:
        res.set("flight_planet.CAM_OBJ", hit[0], "verified", "embedded cGcCameraBehaviourPlayerThirdPerson in Data",
                note="RETARGET byte at +0x81C is still the 185034 offset; check it in game")
        res.set("flight_planet.CAM_VTABLE", hit[2], "verified", "vtable of cGcCameraBehaviourPlayerThirdPerson")
    else:
        res.set("flight_planet.CAM_OBJ", pred, "predicted", "old + camera-manager shift")

    # --- QA menu ---
    qa = by_cls.get("cGcQuickActionMenu")
    if qa:
        off, vt = min(qa, key=lambda x: abs(x[0] - (OLD["limbjets_core.QA_MENU"] + shift)))
        res.set("limbjets_core.QA_MENU", off, "verified", "embedded cGcQuickActionMenu in Data")
        res.set("limbjets_core.QA_VTABLE", vt, "verified", "vtable of cGcQuickActionMenu")
    else:
        res.set("limbjets_core.QA_MENU", OLD["limbjets_core.QA_MENU"] + shift, "predicted", "old + player shift")

    # --- _PM_OFF (inside cGcSimulation) ---
    pred = OLD["limbjets_core._PM_OFF"] + shift
    hit = nearest(pred, window=0x400)
    res.set("limbjets_core._PM_OFF", (hit[0] if hit else pred), "predicted",
            f"old + player shift; nearest object {hit[1] if hit else '?'}",
            note="a pool/manager passed to PM_ADD/PM_RETIRE; confirm once those functions are found")

    # --- Thruster table and spawn state (cGcGameState) ---
    old_thr = OLD["limbjets_core.THRUSTERS_TBL"]
    thr = None
    for d in sorted(range(-0x4000, 0x4008, 8), key=abs):
        o = old_thr + d
        tbl = struct.unpack_from("<Q", dbuf, o)[0]
        if not live.heap(tbl):
            continue
        arr, n = live.q(tbl + 0x20), live.u32(tbl + 0x28)
        if not live.heap(arr) or not n or not 0 < n < 200:
            continue
        ents = live.read(arr, min(n, 8) * 0x70)
        if not ents:
            continue
        names = [ident16(ents[k * 0x70 + 0x20:k * 0x70 + 0x30]) for k in range(min(n, 8))]
        if sum(1 for x in names if x) >= max(1, len(names) // 2):
            thr = o
            res.set("limbjets_core.THRUSTERS_TBL", o, "verified", "Data qword -> table of 0x70 jetpack entries",
                    note=f"{n} entries, e.g. {[x for x in names if x][:4]}")
            break
    if thr is None:
        res.missing("limbjets_core.THRUSTERS_TBL", "scan around old", "jetpack effect table not seen")
    old_sp = OLD["charstate.SPAWN_STATE"]
    sp_pred = thr + (old_sp - old_thr) if thr is not None else old_sp + 0x40
    v = struct.unpack_from("<i", dbuf, sp_pred)[0]
    res.set("charstate.SPAWN_STATE", sp_pred, "found" if 0 <= v < 16 and thr is not None else "predicted",
            "thruster table + 0xE8 (same cGcGameState neighbourhood as 185034)",
            note=f"reads {v} now (0/8/9 on foot, 1/6 ship, 7 exocraft); check in a ship")

    # --- Module globals: NODE_MGR, RES_MGR, GFX_SETTINGS, RVA_LANGUAGE ---
    gshift = (res.get("viewdir.DATA_PTR") or OLD["viewdir.DATA_PTR"]) - OLD["viewdir.DATA_PTR"]

    def scan_globals(old_rva, test, window=0x40000, key=None):
        known = res.get(key) if key else None
        if known is not None:
            v = live.q(base + known)
            if live.heap(v) and test(v):
                return known
        pred = old_rva + gshift
        for d in sorted(range(-window, window + 8, 8), key=abs):
            r = pred + d
            o = r - d_rva
            if not 0 <= o < len(mdata) - 8:
                continue
            v = struct.unpack_from("<Q", mdata, o)[0]
            if live.heap(v) and test(v):
                return r
        return None

    root = live.u32(player + PLAYER_ROOT_NODE) if player else None

    def node_mgr_ok(m):
        if not all(live.heap(live.q(m + k)) for k in (0x48, 0x90, 0xA0, 0xE8, 0xF0)):
            return False
        if root:
            slot, gen = root & 0x7FFFF, root >> 19
            if not gen or slot == 0x7FFFF:
                return False
            g = live.read(live.q(m + 0xF0) + 2 * slot, 2)
            idx = live.i32(live.q(m + 0xE8) + 4 * slot)
            return bool(g) and struct.unpack("<H", g)[0] == (gen & 0xFFFF) and idx is not None and idx >= 0
        return True

    r = scan_globals(OLD["limbjets_core.NODE_MGR"], node_mgr_ok, key="limbjets_core.NODE_MGR")
    if r:
        res.set("limbjets_core.NODE_MGR", r, "verified" if root else "found",
                "global -> node manager whose generation/index tables resolve the player root node")
    else:
        res.missing("limbjets_core.NODE_MGR", "global scan")

    def res_mgr_ok(m):
        n = live.i32(m + 0x5C)
        lst = live.q(m + 0x60)
        if n is None or not 50 < n < 1000000 or not live.heap(lst):
            return False
        ptrs = live.read(lst, min(n, 64) * 8)
        if not ptrs:
            return False
        good = 0
        for (rp,) in struct.iter_unpack("<Q", ptrs):
            hdr = live.read(rp + 8, 0x58) if live.heap(rp) else None
            if not hdr:
                continue
            t = struct.unpack_from("<i", hdr, 0)[0]
            nm = hdr[4:].split(b"\0")[0]
            if 0 <= t < 64 and len(nm) >= 4 and all(32 <= c < 127 for c in nm):
                good += 1
        return good >= 16

    r = scan_globals(OLD["lookup.RES_MGR"], res_mgr_ok, key="lookup.RES_MGR")
    if r:
        res.set("lookup.RES_MGR", r, "verified", "global -> resource manager (count, list of named resources)")
    else:
        res.missing("lookup.RES_MGR", "global scan")

    # FLIM's own test: the object holds FoVInShip, FoVInShipFP, FoVOnFoot, FoVOnFootFP at the FoV
    # block (+0xAC in 185034, +0xB0 now), as saved in SETTINGS/TKGRAPHICSSETTINGS.MXML next to NMS.exe.
    fov_off = res.get("speedfx.GFX_FOV_BLOCK") or OLD["speedfx.GFX_FOV_BLOCK"]
    fov = None
    try:
        txt = open(os.path.join(os.path.dirname(img.path), "SETTINGS", "TKGRAPHICSSETTINGS.MXML"),
                   encoding="utf-8", errors="replace").read()
        get = lambda n: float(re.search(rf'name="{n}" value="([-\d.]+)"', txt).group(1))
        fov = struct.pack("<4f", get("FoVInShip"), get("FoVInShipFP"), get("FoVOnFoot"), get("FoVOnFootFP"))
    except Exception:
        pass
    r = scan_globals(OLD["lookup.GFX_SETTINGS"], lambda m: live.read(m + fov_off, 16) == fov, key="lookup.GFX_SETTINGS") if fov else None
    if r:
        res.set("lookup.GFX_SETTINGS", r, "verified", f"global -> object with the settings-file FoV block at +{fov_off:#x}")
        res.set("speedfx.GFX_FOV_BLOCK", fov_off, "verified", "settings-file FoV values found there live")
    else:
        res.set("lookup.GFX_SETTINGS", OLD["lookup.GFX_SETTINGS"] + gshift, "predicted",
                "old + DATA_PTR shift (no RTTI-named graphics object found nearby)")

    lang = None
    for vt, (nm, off) in rtti.by_vt.items():
        if "LanguageManager" in nm and off == 0:
            needle = struct.pack("<Q", base + vt)
            for m in re.finditer(re.escape(needle), mdata):
                if m.start() % 8 == 0:
                    lang = (d_rva + m.start(), nm)
                    break
        if lang:
            break
    if lang:
        res.set("limbjets_core.RVA_LANGUAGE", lang[0], "verified", f"static {lang[1]} object in .data", cls=lang[1])
    else:
        res.set("limbjets_core.RVA_LANGUAGE", OLD["limbjets_core.RVA_LANGUAGE"] + gshift, "predicted",
                "old + DATA_PTR shift")

    # --- waterspeed block: the fields waterspeed.py checks that mods leave alone ---
    wb = res.get("waterspeed.BLOCK")
    if wb:
        dens, pitch, radius = live.f32(base + wb), live.f32(base + wb + 0x40), live.f32(base + wb + 0x48)
        if abs(dens - 1025.0) < 1e-3 and abs(pitch + 20.0) < 1e-3 and abs(radius - 0.3) < 1e-3:
            res.set("waterspeed.BLOCK", wb, "verified", "GcPlayerGlobals underwater block reads 1025 / -20 / 0.3 live",
                    note=f"UnderwaterForce reads {live.f32(base + wb + 4):g} (stock 15; mods change it)")

    # --- GcCameraGlobals field values ---
    g = res.get("lookupcam.G")
    if g:
        cam_offs = nmspy_struct_offsets(exported_src or "", "cGcCameraGlobals")
        follow = nmspy_struct_offsets(exported_src or "", "cGcCameraFollowSettings")
        gbuf = live.read_safe(base + g, 0x6000)
        f = lambda o: struct.unpack_from("<f", gbuf, o)[0]
        for key, (field, sub, old_off, shipped) in CAM_FIELDS.items():
            off = cam_offs.get(field, None)
            if off is not None and sub:
                off = off + follow.get(sub, 0) if sub in follow else None
            if off is None:
                off = old_off
            v = f(off)
            ok = any(abs(v - s) < 1e-3 for s in shipped)
            res.set(key, off, "verified" if ok else "predicted",
                    f"G + NMS.py {field}{'.' + sub if sub else ''}", note=f"reads {v:.3f}, FLIM expects {shipped}")
        good, offs = 0, []
        for name, want in SHOULDER_CAMS:
            o = cam_offs.get(name)
            o = (o + FOLLOW_OFFSET_X) if o is not None else None
            offs.append(o)
            if o is not None and abs(abs(f(o)) - want) < 1e-3:
                good += 1
        st = "verified" if good == len(SHOULDER_CAMS) else ("found" if good else "predicted")
        res.set("flight_planet.ShoulderCam.CAMS", [None if o is None else g + o for o in offs], st,
                "G + NMS.py <cam>.OffsetX", note=f"{good}/{len(SHOULDER_CAMS)} shipped values match")
        # Live G check overall
        res.set("lookupcam.G", g, "verified" if good >= len(SHOULDER_CAMS) // 2 else "found",
                "NMS.py globals pattern (GcCameraGlobals)")


# ----------------------------------------------------------------------------------------------
def attach():
    try:
        import pymem
        import pymem.process
    except ImportError:
        log("[live] pymem not installed; static only")
        return None
    try:
        pm = pymem.Pymem("NMS.exe")
    except Exception:
        return None
    mod = pymem.process.module_from_name(pm.process_handle, "NMS.exe")
    path = None
    try:
        path = mod.filename
    except Exception:
        pass
    return pm, mod.lpBaseOfDll, mod.SizeOfImage, path


def nms_build(img: PEImage):
    """The game's own build number: the one 6-digit build string in the exe (e.g. "187408")."""
    found = set(re.findall(rb"\x00(1[5-9]\d{4})\x00", bytes(img.mem)))
    return found.pop().decode() if len(found) == 1 else None


def steam_build():
    try:
        txt = open(STEAM_MANIFEST, encoding="utf-8", errors="replace").read()
        m = re.search(r'"buildid"\s+"(\d+)"', txt)
        return m.group(1) if m else None
    except OSError:
        return None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--exe", help="path to NMS.exe (default: the running game's, else the Steam default)")
    ap.add_argument("--out", default=os.path.join(HERE, "offsets.json"))
    ap.add_argument("--static", action="store_true", help="do not attach to the game")
    ap.add_argument("--old-exe", default=DEFAULT_OLD_EXE if os.path.isfile(DEFAULT_OLD_EXE) else None,
                    help="the 185034 NMS.exe FLIM was written for (enables exact code/data matching)")
    args = ap.parse_args()

    att = None if args.static else attach()
    exe = args.exe or (att[3] if att and att[3] else DEFAULT_EXE)
    log(f"[static] NMS.exe: {exe}")
    img = PEImage(exe)
    res = Results()
    rtti, exported_src = static_phase(img, res, args.old_exe)

    mode = "static"
    if att:
        pm, base, size, _ = att
        live = Live(pm, base, size)
        hdr = bytearray(live.read(base, 0x400) or b"")
        disk = bytearray(img.mem[:0x200])
        ib = struct.unpack_from("<I", disk, 0x3C)[0] + 24 + 24  # OptionalHeader.ImageBase
        for b in (hdr, disk):  # the loader rewrites ImageBase to the real base when it relocates the exe
            if len(b) >= ib + 8:
                b[ib:ib + 8] = bytes(8)
        if size != img.size_of_image or not hdr or hdr[:0x200] != disk:
            log("[live] running NMS.exe does not match the exe on disk; skipping live phase")
        else:
            mode = "live"
            log(f"[live] attached: NMS.exe at {hx(base)}")
            live_phase(live, img, rtti, exported_src, res)
    elif not args.static:
        log("[live] NMS.exe not running: static only (start the game, load a save, run again)")

    out = {
        "generated": _dt.datetime.now().isoformat(timespec="seconds"),
        "mode": mode,
        "game": {"exe": exe, "pe_timestamp": f"0x{img.timestamp:08X}", "size_of_image": img.size_of_image,
                 "steam_buildid": steam_build(), "nms_build": nms_build(img), "flim_reference_build": "185034"},
        "values": {k: v["value"] for k, v in sorted(res.items.items())},
        "report": {k: {kk: (hx(vv) if isinstance(vv, int) and not isinstance(vv, bool) else vv)
                       for kk, vv in v.items()} for k, v in sorted(res.items.items())},
    }
    for k, v in out["report"].items():
        if isinstance(res.items[k]["value"], list):
            v["value"] = [hx(x) for x in res.items[k]["value"]]
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=2)

    counts = {}
    for k, v in sorted(res.items.items()):
        counts[v["status"]] = counts.get(v["status"], 0) + 1
        val = v["value"]
        sval = f"[{len(val)} addrs]" if isinstance(val, list) else hx(val)
        log(f"  {v['status']:<9} {k:<40} {sval:<12} old {hx(OLD.get(k)):<10} {v.get('note') or ''}")
    log(f"\n{counts}  ->  {args.out}")


if __name__ == "__main__":
    main()
