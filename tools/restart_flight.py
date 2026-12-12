"""Restart the AeroPak flight script (after a code change) without leaving you grounded.

    py -3.13 restart_flight.py

Reads whether you're flying from the script's status block, stops start_flight / flight_planet / hud, starts
"Start AeroPak.bat" hidden (no window over the game), waits for it to find your character, and if you were
flying sends Suit Control's "fly" command so you're back in the air (and under the hazard shield) at once.
"""
import os
import subprocess
import sys
import time

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "flim", "app")
FLIM = os.path.normpath(os.path.join(APP, ".."))
sys.path.insert(0, os.path.normpath(APP))
import control  # noqa: E402

SCRIPTS = ("start_flight", "flight_planet", "hud.py")


def script_pids():
    out = subprocess.run(["powershell", "-NoProfile", "-Command",
                          "Get-CimInstance Win32_Process -Filter \"Name like 'py%'\" | "
                          "ForEach-Object { \"$($_.ProcessId)`t$($_.CommandLine)\" }"],
                         capture_output=True, text=True).stdout
    pids = []
    for line in out.splitlines():
        pid, _, cmd = line.partition("\t")
        if (any(s in cmd for s in SCRIPTS) and "restart_flight" not in cmd  # (its own name holds "start_flight")
                and pid.strip().isdigit() and int(pid) != os.getpid()):
            pids.append(int(pid))
    return pids


def main():
    c = control.Client()
    st = c.status()
    was_flying = bool(st.get("alive") and st.get("flying"))
    print(f"was flying: {was_flying}", flush=True)
    for pid in script_pids():
        subprocess.run(["taskkill", "/F", "/PID", str(pid)], capture_output=True)
    time.sleep(0.5)
    bat = os.path.join(FLIM, "Start AeroPak.bat")
    # hidden, and broken away from the caller's job: a tool shell that kills its whole process tree when this script
    # exits took the new flight script down with it (2026-12-07, twice)
    try:
        subprocess.Popen(["cmd", "/c", bat], cwd=FLIM, creationflags=0x01000000 | subprocess.CREATE_NO_WINDOW
                         | subprocess.CREATE_NEW_PROCESS_GROUP)
    except OSError:
        subprocess.Popen(["cmd", "/c", bat], cwd=FLIM, creationflags=subprocess.CREATE_NO_WINDOW)
    end = time.time() + 90
    while time.time() < end:
        st = c.status()
        if st.get("alive") and st.get("responding") and st.get("character_ok"):
            break
        time.sleep(0.5)
    else:
        print("the new flight script didn't report your character within 90 s")
        return 1
    print("flight script up")
    if was_flying and not st.get("flying"):
        seq = c.send("fly", (1.0,))
        print("fly:", c.wait(seq, timeout=25.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())
