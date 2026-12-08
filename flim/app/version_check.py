"""Is the installed NMS.exe one this mod has addresses for?

FLIM 1.0.1 checked for the one exe it was built against (build 185034, by SHA-1 and code fingerprints).
AeroPak re-finds every address per build (tools/offsets/find_offsets.py -> offsets.json), so the
question is now whether offsets.json was made from this exact NMS.exe (PE timestamp and image size).
"""
import sys
from pathlib import Path
import flim_paths

FINDER = "AeroPak/tools/offsets/find_offsets.py"


def _offsets():
    """(module, None) or (None, error message)."""
    try:
        import offsets
        return offsets, None
    except Exception as e:
        return None, str(e)


def check(exe=None):
    exe = Path(exe) if exe else flim_paths.game_exe()
    if exe is None or not exe.is_file():
        return "nogame", ("No Man's Sky was not found. Open settings.ini (in the mod folder) and set\n"
                          "  [game]\n  path = <your No Man's Sky folder, the one with Binaries and GAMEDATA>")
    O, err = _offsets()
    if O is None:
        return "unsupported", (f"No usable offsets for this game ({err}).\n"
                               f"Run {FINDER} (with the game running and a save loaded) to make them.")
    ok, msg = O.matches_exe(exe)
    if not ok:
        return "unsupported", (msg + "\nThe in-game part (hand/foot jets, pose) would hook the wrong places "
                               "and could crash the game.")
    missing = sorted(k for k, v in O.REPORT.items() if v.get("status") == "missing")
    build = O.GAME.get("nms_build") or "?"
    if missing:
        return "compatible", (f"Game build {build}: offsets.json matches, but {len(missing)} entries are still "
                              f"missing ({', '.join(missing[:4])}{'...' if len(missing) > 4 else ''}). "
                              f"Re-run {FINDER} with the game running.")
    return "exact", f"Game version OK (build {build}, offsets.json made from this NMS.exe, {O._DATA.get('mode', '?')} pass)."


def launcher_verdict():
    d = flim_paths.game_dir()
    if d is None:
        return False, check()[1]
    st, msg = check(flim_paths.game_exe(d))
    if st in ("exact", "compatible"):
        return True, msg
    if st == "nogame":
        return True, f"Warning: couldn't check the game version ({msg.splitlines()[0]}). Continuing."
    return False, ("No Man's Sky doesn't match this mod's offsets.json (the game was probably updated).\n"
                   "Starting the game normally, without the mod.\n"
                   f"(Re-run {FINDER} to fix. Details: " + msg.splitlines()[0] + ")")


if __name__ == "__main__":
    st, msg = check(*(a for a in sys.argv[1:]))
    print(msg)
    sys.exit({"exact": 0, "compatible": 0, "unsupported": 1}.get(st, 2))
