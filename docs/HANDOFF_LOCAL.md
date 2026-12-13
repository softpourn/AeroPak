# AeroSkim: handoff for a local session (on the gaming PC)

Branch: `claude/festive-cerf-cd59v8` (PR #2). Game: No Man's Sky Steam build 187408.
Runtime: pyMHF 0.2.5 + NMS.py, Python 3.13 (`py -3.13 -m pymhf run nmspy`), mod dir `%APPDATA%\pymhf\Mods`.

## Goal
A jetpack "suit" with the player's real character: vanilla jetpack until an airborne double-tap, then
hover, then ship-style flight at ship speeds (planet -> space), ship-like controls on controller and
keyboard, a ship-style HUD. Reference that works (on old build 185034): https://github.com/softpourn/FlyLikeIronMan

## Decided plan (next steps)
1. **Offset finder for build 187408.** FlyLikeIronMan's power comes from ~15 build-specific RVAs, all
   hard-coded for 185034. Write a script that re-finds them on the running game (use RTTI class
   names like FLIM `app/rtti.py`, plus value checks) and writes `offsets.json`:
   - `app/lookup.py` VT: cGcPlayer, cGcPlayerWeapon, cGcPlayerCharacterComponent,
     cTkCharacterRigidBody, cTkHavokCharacterController; PLAYER_COMP, RES_MGR, GFX_SETTINGS
   - `app/viewdir.py`: DATA_PTR 0x6F6C288, PLAYER_OFF 0x72CDE0, MGR_OFF 0x92CD50 (+ MGR_VTABLE), CAM_MAT 0x130
   - `app/lookupcam.py`: GcCameraGlobals G 0x5043150 (CLOSE_DIST/CLOSE_X, CENTER_START +0x1250+0x3C, PAN_FAR)
   - `app/charstate.py`: DATA_PTR / SPAWN_STATE
   - `app/limbjets_core.py`: NODE_MGR; `app/mods/limbjets_mod.py` function hooks
     (RefreshJetpackEffect 0x1156F10, QuickMenuAddAction 0x156F300, JetLocatorBuilder 0x1157260) -
     code addresses, need signature scans of the local NMS.exe; do these last.
2. **Make FLIM read offsets.json** instead of its constants, and get it flying on 187408
   (real character, animswap Iron Man poses, position-warp cruise past the ~20k u/s physics cap,
   camera recenter control, Steam Input action blocking, its HUD).
3. **Port AeroSkim's additions onto that base**: ship controls (below), hover/double-tap flow, presets.

## What exists in this repo (current AeroSkim Suit)
- `src/mod/nmsFlightMod.ts` generates the in-game pyMHF mod + deployer. In-game side finds pointers and
  publishes them to shared memory `AeroSkimBridge_v1` (layout `<4sIQdQQQii3f3f3f3f3f`, ext block at 192,
  pad-mask/HUD block `<Iiffff` at 216); hooks Steam Input (`_SteamInputBlock`, ported from FLIM).
- `src/mod/external/aeroskim_flight.py`: external flight process (pymem, ~250 Hz velocity writes,
  holds Space via SendInput, ship-style `ship_step`: left stick steers nose, RT/LT throttle,
  LB/L3 boost, B brake/drift, Y/X up/down; keyboard+mouse follows camera aim). Writes facing (+0x3480).
- `src/mod/external/aeroskim_suit.py`: tkinter Suit Control (presets, sliders, options).
- `src/mod/external/aeroskim_hud.py`: click-through HUD overlay (needs Borderless/windowed).
- After editing external scripts: `npm run embed`, `npx tsx --test src/mod/nmsFlightMod.test.ts`,
  regenerate `deploy/AeroSkimJetpack_Deploy.bat`.

## Known state from in-game logs
- Works: frames run, player + velocity pointer found (player+0x160 chain), Suit links, hover holds, reached space.
- Camera: the old finder locked onto an identity matrix at the main menu (fixed: needs player, revalidates).
  Unverified in game since. FLIM's Data+0x92CD50 shifted by the player offset delta was found at Data+0x930c80+0x100 region.
- Character state component never verified (in-space detection / auto-land off).
- Velocity is capped near 19,968 u/s by physics; FLIM moves position for faster cruise.
