# StillWorks Music — Design Contract

## Brand & Visual Identity
- **Theme foundation:** Deep charcoal/obsidian (`#070709`, `#0d0d12`, `#14141c`) with subtle glass surfaces and artwork-extracted dynamic ambient gradients.
- **Accents:** StillWorks violet/purple (`#8b5cf6` / `#a855f7`) and restrained crimson/red (`#ef4444`) for destructive/favorite states.
- **Typography:** `Manrope` for headings, `Inter` for UI/body, clear 2-line max wrap for Now Playing titles, crisp `truncate` for dense track rows.
- **Touch & Interaction:**
  - Minimum 44×44px interactive hit targets on mobile controls.
  - Micro-scale press feedback (`active:scale-95`) on primary playback/like/shuffle controls.
  - Gesture isolation: horizontal track-swipe gestures bound strictly to the dedicated artwork card (`touch-action: pan-y`), never intercepting seek sliders, volume sliders, buttons, or lyrics scrolling.
  - Safe-area bottom padding (`env(safe-area-inset-bottom)`) above mobile bottom navigation and mini-player.
  - Respect `prefers-reduced-motion` and user reduced-motion / battery-saver toggles.
