# DESIGN.md — EPL Quant Hub

Adapted from the **Linear dark-craft design system** (`awesome-design-md`) tuned for Premier League quant analytics and live scouting.

## Palette
- **Canvas**: `#050608` (deep near-black with subtle ambient radial indigo/emerald glow)
- **Surface 1 (Panel)**: `#0f1011` with `1px solid #23252a` hairline border
- **Surface 2 (Elevated)**: `#141516` / `#18191a` with `#34343a` hover hairline
- **Ink Primary**: `#f7f8f8` · **Muted**: `#d0d6e0` · **Subtle**: `#8a8f98`
- **Primary Accent (Player B / Active Focus)**: `#5e6ad2` (Linear indigo) / hover `#828fff`
- **Pitch Success (Player A / Positive Edge)**: `#27a644` / `#10b981`

## Motion & 3D Depth
- Reusable `TiltCard` component applies real-time `perspective(900px) rotateX/rotateY` tilt and a cursor-following radial spotlight glare.
- View transitions use subtle `fadeLift` (`cubic-bezier(0.22, 1, 0.36, 1)`).
- Radar overlays smoothly animate polygon vertices and strokes.
