# AimGODLabX — Complete Drills, Ranking & Coaching Reasoning Specification

> **Purpose:** Complete, code-verified technical specification of all **37 scenarios across 5 categories**, the **rating & rank calculation formulas**, the **6-axis skill profile engine**, and the **deterministic + AI Coach reasoning architecture**, written for external AI evaluation and upgrade design.
>
> **Primary Source Files Audited:**
> - `src/types/index.ts`
> - `src/engine/scenarios/types.ts`
> - `src/engine/scenarios/catalog.ts`
> - `src/engine/simulation.ts`
> - `src/config/analyticsConfig.ts`
> - `src/engine/rating/thresholds.ts`
> - `src/engine/rating/skillProfile.ts`
> - `src/engine/coach/insightEngine.ts`
> - `src/engine/coach/aiCoachContract.ts`
> - `supabase/functions/ai-coach/index.ts`

---

## 1. Arena Spatial Geometry & Target Size System

- **Camera:** Fixed at world `(0, 0, 7.5)` with `fov = 50°`.
- **Target Virtual Units (`MM_TO_SCENE`):** `1 mm = 0.003` Three.js scene units.
- **User Target Size Presets (`SIZE_PRESETS`):**
  - `Small`: `60mm` (`radius = 0.09`, `diameter = 0.18` units)
  - `Medium (Default)`: `120mm` (`radius = 0.18`, `diameter = 0.36` units)
  - `Large`: `200mm` (`radius = 0.30`, `diameter = 0.60` units)
  - `Custom`: `30mm – 400mm` (`radius = 0.045 – 0.60` units)
- **Effective In-Game Radius Formula (`src/engine/simulation.ts`):**
  $$\text{effectiveRadius} = \left(\frac{\text{userDiameterMm}}{2} \times 0.003\right) \times \text{scenario.radiusScale} \times \text{preset.sizeMult}$$
  - Effective default diameter on `Standard` preset (`120mm`): `Math.round(120 * scenario.radiusScale)`.
- **Default Difficulty Presets (`DEFAULT_PRESETS`):**
  - `easy`: `sizeMult = 1.20`, `speedMult = 0.80`, `countDelta = 0`, `ttlMult = 1.25`, `hpMult = 0.85`
  - `standard`: `sizeMult = 1.00`, `speedMult = 1.00`, `countDelta = 0`, `ttlMult = 1.00`, `hpMult = 1.00`
  - `hard`: `sizeMult = 0.78`, `speedMult = 1.25`, `countDelta = 0`, `ttlMult = 0.78`, `hpMult = 1.20`
  - *(Mode overrides noted explicitly in the tables below.)*
- **Minimum Spawn Separation (`minGap`):** `Math.max(0.55, effectiveRadius * (spawnBounds.minGapMult ?? 4.5))`

---

## 2. Complete Drill Catalog (37 Modes Across 5 Categories)

### 2.1 Category 01 — Flick Training (11 Drills)
*Rating basis: Fitts-adjusted Effective Hits/Sec.*

| ID | Name | Subcategory | Legacy / Bench | Default Dia @120mm (`radiusScale`) | Presets Override | Spawn Pattern & Bounds (`x`, `y`, `z`, `count`) | Motion / Respawn / Penalties | Rating Stops (`Casual / Avg / Good / Great / Elite` hits/s) & Speed Bonus Window |
|---|---|---|---|---|---|---|---|---|
| `gridshot` | Gridshot | `static_clicking` | Legacy / Bench | **120mm** (`1.00×`) | `DEFAULT` | `grid_cells` 4×4 (`x: ±2.2`, `y: -1.55..1.25`, `z: 0`, count **3**) | Static · Instant · Hit `100` + Speed `150`, Miss `0` | `1.15 / 1.60 / 2.15 / 2.75 / 3.35` · `210–820ms` |
| `sixshot` | Sixshot | `static_clicking` | Legacy / Bench | **70mm** (`0.58×`) | `easy: 1.22` size, `hard: 0.78` size (`speed/ttl=1`) | `random_region` (`x: ±3.9`, `y: -2.15..1.85`, `z: 0`, count **6**) | Static · Instant (`avoidLastKill`) · Hit `100` + Speed `150`, Miss **`-20`** | `0.78 / 1.12 / 1.50 / 1.95 / 2.40` · `240–1000ms` |
| `spidershot` | Spidershot | `static_clicking` | Legacy / Bench | **102mm** (`0.85×`) | `DEFAULT` | `spidershot_alternate`: `(0,-0.1,0)` ↔ `x: ±4.5`, `y: -2.15..1.85` (`dist ≥ 2.2`, count **1**) | Static · Instant · Hit `100` + Speed `150`, Miss `0` | `0.80 / 1.15 / 1.55 / 2.00 / 2.50` · `240–980ms` |
| `microshot` | Microshot | `static_clicking` | Legacy / Bench | **53mm** (`0.44×`) | `DEFAULT` | `random_region` (`x: ±1.9`, `y: -1.1..1.1`, `z: 0`, count **3**) | Static · Instant (`avoidLastKill`) · Hit `100` + Speed `150`, Miss **`-35`** | `0.80 / 1.15 / 1.55 / 2.00 / 2.45` · `240–1000ms` |
| `static_practice` | Static Practice | `static_clicking` | Legacy / Non-Bench | **120mm** (`1.00×`) | `DEFAULT` | `random_region` (`x: ±3.7`, `y: -1.9..1.85`, `z: 0`, count **3**) | Static · Instant (`avoidLastKill`) · Hit `100` + Speed `150`, Miss `0` | `1.00 / 1.40 / 1.85 / 2.35 / 2.85` · `220–850ms` |
| `snap_tiles` | Snap Tiles | `static_clicking` | New / Non-Bench | **94mm** (`0.78×`) | `DEFAULT` | `random_region` (`x: ±3.6`, `y: -1.85..1.65`, `z: 0`, `minGap 6.0×`, count **1**) | Static · Instant (`avoidLastKill`) · Hit `110` + Speed `150`, Miss **`-25`** | `0.82 / 1.18 / 1.60 / 2.05 / 2.55` · `220–850ms` |
| `reading_wall` | Reading Wall | `dynamic_clicking` | New / Bench | **82mm** (`0.68×`) | `easy`: size `1.2`, speed `0.75`, count `-1`; `hard`: size `0.78`, speed `1.28`, count `+1` | `random_region` (`x: ±3.8`, `y: -1.95..1.75`, `z: 0`, count **5** [4/5/6]) | `bounce_2d` `1.45–2.35 u/s` · Instant · Hit `120` + Speed `150`, Miss **`-20`** | `0.70 / 1.02 / 1.40 / 1.82 / 2.25` · `240–1020ms` |
| `wall_cluster` | Wall Cluster | `static_clicking` | New / Non-Bench | **86mm** (`0.72×`) | `DEFAULT` | `wall_cluster` (`x: ±2.15`, `y: -1.25..1.2`, `z: 0`, `minGap 3.3×`, count **6**) | Static · Instant (`avoidLastKill`) · Hit `100` + Speed `150`, Miss **`-15`** | `0.92 / 1.32 / 1.78 / 2.28 / 2.75` · `220–850ms` |
| `headshot_line` | Headshot Line | `static_clicking` | New / Non-Bench | **58mm** (`0.48×`) | `DEFAULT` | `headshot_line` (`x: ±3.7`, `y: -0.15..0.25`, `z: 0`, `minGap 4.8×`, count **4**) | Static · Instant (`avoidLastKill`) · Hit `115` + Speed `140`, Miss **`-40`** | `0.75 / 1.08 / 1.48 / 1.92 / 2.38` · `240–1020ms` |
| `long_range_micro` | Long-Range Micro | `static_clicking` | New / Non-Bench | **43mm** (`0.36×`) at `z = -2.6` *(cam dist 10.1 vs 7.5)* | `DEFAULT` | `random_region` (`x: ±3.1`, `y: ±1.35`, **`z: -2.6`**, `minGap 5.5×`, count **3**) | Static · Instant (`avoidLastKill`) · Hit `130` + Speed `150`, Miss **`-35`** | `0.65 / 0.95 / 1.30 / 1.70 / 2.10` · `260–1120ms` |
| `wide_flick` | Wide Flick (B180) | `dynamic_clicking` | New / Bench | **98mm** (`0.82×`) | `easy`: size `1.2`, speed `0.0`; `std`: speed `0.5`; `hard`: size `0.8`, speed `1.5` | `wide_opposite_edges` (`x: ±3.4..4.35` alt, `y: -1.6..1.4`, `z: 0`, count **1**) | `bounce_2d` `0.35–0.9 u/s` (`×0 / ×0.5 / ×1.5`) · Instant · Hit `125` + Speed `160`, Miss **`-15`** | `0.72 / 1.02 / 1.40 / 1.82 / 2.25` · `250–1050ms` |

---

### 2.2 Category 02 — Tracking Training (8 Drills)
*Rating basis: Difficulty-adjusted On-Target Alignment % (`Master/Celestial <= 90%` of 60s theoretical score ceiling).*

| ID | Name | Subcategory | Legacy / Bench | Default Dia (`radiusScale`) | Spawn & Motion Bounds (`x`, `y`, `z`, `count=1`) | Motion Behavior, Speed (`u/s`), HP & Score Rules | Theoretical Max 60s Score (Std) | Rating Stops (`Casual / Avg / Good / Great / Elite` %) |
|---|---|---|---|---|---|---|---|---|
| `strafeshot` | Strafeshot | `reactive_tracking` | Legacy / Non-Bench | **138mm** (`1.15×`) | `center_track` (`x: ±3.9`, `y: -0.8..0.7`, `z: 0`) | `linear_strafe` `3.2–4.4` · `100 HP`, `55 HP/s` drain · `140 pts/s + 100 kill` | `11,700` | `28 / 42 / 56 / 68 / 79` |
| `motionshot` | Motionshot | `smooth_tracking` | Legacy / Non-Bench | **132mm** (`1.10×`) | `center_track` (`x: ±3.9`, `y: -2.15..1.85`, `z: 0`) | `lissajous` `2.8–3.8` · `100 HP`, `55 HP/s` drain · `140 pts/s + 100 kill` | `11,700` | `26 / 39 / 53 / 65 / 76` |
| `reactive_tracking` | Reactive Tracking | `reactive_tracking` | Legacy / Bench | **126mm** (`1.05×`) | `center_track` (`x: ±3.9`, `y: -2.15..1.85`, `z: 0`) | `reactive_juke` `3.4–4.8` · `100 HP`, `55 HP/s` drain · `140 pts/s + 100 kill` | `11,700` | `22 / 34 / 47 / 60 / 72` |
| `strafe_track` | Strafe Track | `reactive_tracking` | New / Bench | **110mm** (`0.92×`) | `center_track` (`x: ±3.8`, `y: -0.2..0.15`, `z: 0`) | `linear_strafe` `2.8–5.2` · Infinite HP (`165 pts/s` continuous) | `9,900` | `24 / 37 / 50 / 62 / 74` |
| `circle_track` | Circle / Orbit Track | `smooth_tracking` | New / Non-Bench | **114mm** (`0.95×`) | `center_track` (`x: ±3.4`, `y: -1.65..1.55`, `z: 0`) | `orbit_ellipse` `1.3–2.2` · Infinite HP (`155 pts/s`) | `9,300` | `30 / 45 / 60 / 72 / 81` |
| `smooth_precision_track` | Smooth Precision Track | `smooth_tracking` | New / Bench | **77mm** (`0.64×`) | `center_track` (`x: ±3.3`, `y: -1.5..1.45`, `z: 0`) | `lissajous` `1.5–2.3` · Infinite HP (`175 pts/s`) | `10,500` | `24 / 36 / 49 / 61 / 73` |
| `air_track` | Air / Vertical Track | `reactive_tracking` | New / Bench | **108mm** (`0.90×`) | `center_track` (`x: ±3.7`, `y: -2.0..1.85`, `z: 0`) | `air_arc` `2.4–4.1` (`GRAVITY = 7.4`) · Infinite HP (`170 pts/s`) | `10,200` | `22 / 33 / 46 / 58 / 70` |
| `healthbar_track` | Health-Bar Track | `smooth_tracking` | New / Non-Bench | **114mm** (`0.95×`) | `center_track` (`x: ±3.7`, `y: -1.85..1.65`, `z: 0`) | `reactive_juke` `2.6–4.0` · `300 HP`, `95/s` drain, **`22/s` regen off-target** · `130 pts/s + 250 kill` | `12,550` | `26 / 40 / 54 / 66 / 77` |

---

### 2.3 Category 03 — Target Switching (6 Drills)

| ID | Name | Subcategory | Legacy / Bench | Default Dia (`radiusScale`) | Spawn & Bounds (`x`, `y`, `z`, `count`) | Mechanics, Speed & Scoring | Rating Stops (`Casual / Avg / Good / Great / Elite`) |
|---|---|---|---|---|---|---|---|
| `sequential_switching` | Sequential Switching | `speed_switching` | Legacy / Non-Bench | **114mm** (`0.95×`) | `random_region` (`x: ±3.6`, `y: -1.9..1.65`, `minGap 5.2×`, count **4**) | Static numbered `1→2→3→4`, `wave_clear` · Hit `100+150`, Miss `-20`, Wrong Order **`-50`** | `0.85 / 1.22 / 1.62 / 2.08 / 2.55` hits/s |
| `multi_target_switching` | Multi-Target Switching | `evasive_switching` | Legacy / Non-Bench | **108mm** (`0.90×`) | `random_region` (`x: ±3.8`, `y: -2.0..1.75`, count **5**) | `bounce_2d` `0.75–1.35 u/s` · Instant · Hit `100+150`, Miss `0` | `0.98 / 1.40 / 1.85 / 2.35 / 2.85` hits/s |
| `priority_switching` | Priority Target Switching | `speed_switching` | Legacy / Non-Bench | **114mm** (`0.95×`) | `random_region` (`x: ±3.6`, `y: -1.9..1.65`, `minGap 5.2×`, count **4**) | Static, shoot highlighted ★ mark only · Instant · Hit `100+150`, Miss `-20`, Wrong **`-50`** | `0.82 / 1.18 / 1.58 / 2.02 / 2.48` hits/s |
| `speed_switch` | Speed Switch | `speed_switching` | New / Bench | **96mm** (`0.80×`) | `random_region` (`x: ±3.9`, `y: -2.0..1.75`, count **6**) | Static · Instant · Hit `100+140`, Miss `-20`, **`+45` combo** if split `< 380ms` | `1.05 / 1.50 / 2.00 / 2.52 / 3.05` hits/s |
| `evasive_switch` | Evasive Switch | `evasive_switching` | New / Bench | **94mm** (`0.78×`) | `random_region` (`x: ±3.8`, `y: -1.95..1.7`, count **4**) | `bounce_2d` **`1.9–2.9 u/s`** · Instant · Hit `130+150`, Miss `-25` (`250–1080ms` bonus) | `0.68 / 0.98 / 1.32 / 1.72 / 2.15` hits/s |
| `track_then_switch` | Track-then-Switch | `evasive_switching` | New / Bench | **110mm** (`0.92×`) | `random_region` (`x: ±3.7`, `y: -1.85..1.65`, count **4**) | `isTracking: true`, `bounce_2d` `1.4–2.4 u/s`, `55 HP`, `100 HP/s` beam drain · `120 pts/s + 140 kill` | ⚠️ **Profile mismatch:** click table `0.42–1.28`, runtime fallback `25–75%` tracking! |

---

### 2.4 Category 04 — Reaction Training (6 Drills)

| ID | Name | Subcategory | Legacy / Bench | Default Dia (`radiusScale`) | Spawn Bounds (`x`, `y`, `count`) | Respawn Delay, Lifetime TTL & Scoring | Rating Stops (`Casual..Elite` hits/s) & Speed Window |
|---|---|---|---|---|---|---|---|
| `reactionshot` | Reactionshot | `reflex_timing` | Legacy / Bench | **114mm** (`0.95×`) | `random_region` (`x: ±3.5`, `y: -1.9..1.65`, **1**) | Static · Delay `550–1550ms` · No TTL · Hit `100+150`, Miss `0` | `0.35 / 0.50 / 0.62 / 0.72 / 0.80` · `190–700ms` |
| `reflexshot` | Reflexshot | `reflex_timing` | Legacy / Non-Bench | **82mm** (`0.68×`) | `random_region` (`x: ±3.5`, `y: -1.9..1.65`, **1**) | Static · Delay `220–550ms` · **TTL `950ms` (`-30ms/hit` down to `520ms`)** · Hit `100+150`, Miss `0` | `0.55 / 0.80 / 1.05 / 1.28 / 1.48` · `190–680ms` |
| `popup_reaction` | Pop-up Reaction | `reflex_timing` | Legacy / Non-Bench | **102mm** (`0.85×`) | `random_region` (`x: ±3.5`, `y: -1.9..1.65`, **1**) | Static · Delay `280–850ms` · **Fixed TTL `1150ms`** · Hit `100+150`, Miss `0` | `0.45 / 0.68 / 0.88 / 1.05 / 1.22` · `190–700ms` |
| `decision_shot` | Decision Shot (Go/No-Go) | `visual_cognition` | New / Bench | **106mm** (`0.88×`) | `random_region` (`x: ±3.4`, `y: -1.7..1.5`, **2**) | Static · Delay `280–750ms` · TTL `1400ms` · **`42%` Rose Decoys** · Hit `120+140`, Miss `-15`, Decoy **`-120`** | `0.45 / 0.66 / 0.85 / 1.02 / 1.18` · `220–820ms` |
| `peripheral_detection` | Peripheral Detection | `peripheral_awareness` | New / Bench | **96mm** (`0.80×`) | `peripheral_edges` outer bands only (`|x|: 3.25..4.35` or `y > 1.42` / `y < -1.55`, **1**) | Static · Delay `320–920ms` · **TTL `950ms`** · Hit `140+160`, Miss `0` | `0.40 / 0.58 / 0.76 / 0.92 / 1.08` · `220–800ms` |
| `flash_target` | Flash Target | `reflex_timing` | New / Non-Bench | **94mm** (`0.78×`) | `random_region` (`x: ±3.6`, `y: -1.8..1.6`, **1**) | Static · Delay `350–1250ms` · **Fixed TTL `640ms`** · Hit `150+160`, Miss `0` | `0.34 / 0.52 / 0.68 / 0.84 / 0.98` · `180–600ms` |

---

### 2.5 Category 05 — Survival Challenges (6 Drills)

| ID | Name | Subcategory | Legacy / Bench | Default Dia (`radiusScale`) | Spawn Pattern & Bounds (`x`, `y`, `z`, `count`) | Motion / Respawn / Penalties | Rating Stops (`Casual..Elite` hits/s) & Speed Window |
|---|---|---|---|---|---|---|---|
| `survivalshot` | Survivalshot | `pressure_defense` | Legacy / Non-Bench | **114mm** (`0.95×`) | `perimeter_approach` (`x: ±4.4`, `y: -2.3..2.05`, `z: 0`, count **6**) | `approach_center` `0.9–1.35 u/s` · `950ms` delay · Hit `100+150`, Escape **`-50`** | `0.80 / 1.15 / 1.55 / 1.98 / 2.40` · `220–850ms` |
| `falling_targets` | Falling Targets | `pressure_defense` | Legacy / Non-Bench | **114mm** (`0.95×`) | `upper_drop` (`x: ±3.7`, `y: 1.9..2.25`, `z: 0`, count **6**) | `fall` `1.05–1.75 u/s` · `950ms` delay · Hit `100+150`, Escape **`-40`** | `0.78 / 1.12 / 1.50 / 1.92 / 2.35` · `220–850ms` |
| `incoming_targets` | Incoming Targets | `pressure_defense` | Legacy / Non-Bench | **114mm** (`0.95×`) | `deep_corridor` (`x: ±5.5`, `y: -3.0..2.5`, **`z: -12.5`**, count **5**) | `incoming` toward cam `3.1–4.4 u/s` · `1150ms` delay · Hit `100+150`, Escape **`-60`** | `0.72 / 1.05 / 1.42 / 1.82 / 2.25` · `220–850ms` |
| `shrinking_time` | Shrinking Time | `pressure_defense` | New / Non-Bench | **102mm** (`0.85×`) | `random_region` (`x: ±3.7`, `y: -1.9..1.7`, `z: 0`, count **2**) | Static · Instant · TTL decays `1550ms → 540ms` (`-16ms/s`) · Hit `110+140`, Miss `-15`, Escape `-40` | `0.72 / 1.04 / 1.40 / 1.80 / 2.20` · `220–850ms` |
| `streak_mode` | Streak Mode | `streak_consistency` | New / Bench | **94mm** (`0.78×`) | `random_region` (`x: ±3.6`, `y: -1.85..1.65`, `z: 0`, count **3**) | `bounce_2d` `0.55–1.05 u/s` · Instant · `100+80`, Miss `-30`, `+1×` multiplier per 5 streak up to `5×` | `0.85 / 1.22 / 1.62 / 2.08 / 2.52` · `220–850ms` |
| `bot_peek` | Bot Peek (Cover Duel) | `pressure_defense` | New / Non-Bench | **94mm** (`0.78×`) | `cover_peek` (`x: ±2.55 → ±1.3..1.75`, `y: -0.65..0.55`, `z: 0`, count **1**) | `peek_cover` `2.8–4.2 u/s` (hold `0.88/speedMult` s) · `320–880ms` delay · Hit `150+150`, Miss `-20`, Escape `-35` | `0.42 / 0.62 / 0.82 / 1.00 / 1.16` · `220–850ms` |

---

## 3. Score, Rank & Skill Profile Architecture

### 3.1 Session Arcade Score (`scoring_version = 2`)
- **Speed Bonus Clock (`simulation.ts`):** For discrete hit modes, reaction interval starts at $\max(\text{target.spawnTime},\; \text{lastHitTimeMs})$ (changed in v2 from target age so multi-target modes are not penalized by idle screen time). Linearly interpolates `[fastMs, slowMs]` → `[speedBonusMax, 0]`.
- **Note:** Raw arcade `score` is **not** used to compute the 0–100 Rank or Tier.

### 3.2 Rank / 0–100 Rating Formula (`src/engine/rating/thresholds.ts`)
1. **Fitts Index of Difficulty & Preset Adjustment (`computeDifficultyAdjustments`):**
   $$\text{typicalD} = \min\!\Bigl(4.5,\; \max\bigl(1.4,\; 0.9\sqrt{x_{\text{bound}}^2 + (0.5(y_{\max}-y_{\min}))^2}\bigr)\Bigr)$$
   $$w_{\text{ref}} = \max(0.03,\; 120 \times 0.003 \times \text{radiusScale}), \quad w_{\text{actual}} = \max(0.02,\; \text{userMm} \times 0.003 \times \text{radiusScale} \times \text{preset.sizeMult})$$
   $$\text{sizeDiffMult} = \text{clamp}\!\left(\frac{\log_2(\text{typicalD}/w_{\text{actual}} + 1)}{\log_2(\text{typicalD}/w_{\text{ref}} + 1)},\; 0.72,\; 1.48\right)$$
   $$\text{speedDiffMult} = \text{hasMotion} \;?\; \max(0.75,\; 1 + 0.25(\text{preset.speedMult} - 1)) : 1$$
   $$\text{ttlDiffMult} = \text{hasTtl} \;?\; \max\bigl(0.75,\; 1 + 0.22(\tfrac{1}{\max(0.35,\text{preset.ttlMult})} - 1)\bigr) : 1$$
   $$\text{difficultyMultiplier} = \text{sizeDiffMult} \times \text{speedDiffMult} \times \text{ttlDiffMult}$$

2. **Effective Rate / Effective Alignment:**
   - **Discrete modes:**
     $$\text{accFactor} = \min\!\left(1.03,\; \left(\frac{\text{accuracyPct}}{92}\right)^{0.65}\right), \qquad \text{effectiveHps} = \frac{\text{hits}}{\text{durationSec}} \times \text{accFactor} \times \text{difficultyMultiplier}$$
   - **Tracking modes:**
     $$\text{effectiveAlign} = \min\!\Bigl(100,\; \text{onTargetPct} \times \bigl(1 + 0.15(\text{tightness} - 0.5)\bigr) \times \text{difficultyMultiplier}\Bigr)$$

3. **Tier Mapping (`TIER_LADDER_STOPS`, PROVISIONAL):**
   - `Iron = 10` (`0.55× casual`)
   - `Bronze = 22` (`0.85× casual`)
   - `Silver = 35` (`casual`)
   - `Gold = 50` (`average`)
   - `Platinum = 65` (`good`)
   - `Diamond = 78` (`great`)
   - `Master = 90` (`elite`; tracking capped `≤ ceilingRatio - 3`, i.e., `87%`)
   - `Celestial = 100` (`1.14× elite`; tracking capped `≤ 90%` of 60s ceiling)
   - Values between stops are piecewise-linearly interpolated into `0..100`.

### 3.3 6-Axis Skill Profile (`src/engine/rating/skillProfile.ts`)
- Axes: `precision`, `speed`, `reaction`, `tracking`, `switching`, `consistency` over a **14-day window** (excluding interrupted/paused runs).
- Each mode maps to weighted axes via `MODE_SKILL_MATRIX` (each row sums to `1.00`).
- Takes each mode's **personal best rating** in the 14-day window.
- **Aggregation per Axis:** Weighted Harmonic Mean when `distinctContributingModes >= 2` (`HARMONIC_FLOOR_RATING = 5`); arithmetic weighted mean when only 1 mode contributes.
- **Overall Aim Rating Gate:** Requires `activeAxes >= 3` AND `distinctModes >= 4`; otherwise reports *"Not enough data yet"*.

---

## 4. Reasoning Architecture & Difficulty-Awareness Audit

### 4.1 Deterministic Insight Engine (`src/engine/coach/insightEngine.ts`)
**Current Verdict: Driven almost exclusively by fixed numeric cutoffs, NOT drill-specific difficulty.**

| Rule / Insight | Current Trigger Logic | Difficulty / Drill Context Gap |
|---|---|---|
| Overshoot Tendency | `overflickRatePct >= 42` | Same cutoff for static `gridshot` (`120mm`) and fast/wide drills (`wide_flick`, `spidershot`, `evasive_switch`) |
| Short-Stop Pattern | `underflickRatePct >= 42` | Same cutoff across wide sweeps and tiny micro drills |
| Strong Core Precision | `centerHitRatePct >= 48 && accuracy >= 92` | `92%` bar applies equally to `gridshot` (`120mm`), `long_range_micro` (`43mm` at `z=-2.6`), `flash_target` (`640ms`), and `decision_shot` (`42%` decoys) |
| Edge-Heavy Contacts | `meanCenterOffsetPct > 56` | Same normalized-offset cutoff regardless of `43mm` vs `120mm` hitbox margin |
| Curved / Corrective Flicks | `pathEfficiency < 78 \|\| directionReversalsPerKill >= 1.8` | Penalizes dynamic-read/bouncing drills (`reading_wall`, `evasive_switch`) where path curving/re-reading is expected |
| Uneven Target Cadence | `interHitCv >= 0.28` | Triggers on **random-delay** Reaction/Peek drills (`reactionshot` `550–1550ms`, `flash_target` `350–1250ms`, `bot_peek` `320–880ms`), mistaking random spawn intervals for poor rhythm |
| Early / Decoy Impulsivity | `anticipationCount >= 2 \|\| decoyHits > 0` | Does not distinguish accidental clicks during rapid flick transitions from true Go/No-Go decoy errors |
| Personal 30d Baseline | Needs `>= 3` runs sharing exact `comparabilityKey` (`mode::duration::shape::userMm::preset::scoringVersion`) | Fair within identical settings; shows descriptive-only notice below `3` runs |

### 4.2 AI Coach LLM Layer (`aiCoachContract.ts` + `supabase/functions/ai-coach/index.ts`)
- **What IS sent in `<telemetry_data>`:** `mode`, `category`, `durationSec`, `targetDiameterMm` *(raw user slider value e.g. `120`, **not** `effectiveDiameterMm` scaled by `radiusScale`)*, `difficulty` (`easy`/`standard`/`hard`), `scoringVersion`, `score`, `accuracyPct`, `hits`, `misses`, `hitsPerSec`, `effectiveRate`, `rating0to100`, `tier`, `comparableCount`, `metrics` map, `baseline30d`, `skillProfileSummary`, up to 3 `retrievedRules`, and `deterministicInsights`.
- **What is MISSING from `<telemetry_data>`:**
  - `effectiveDiameterMm` (`radiusScale` × slider × preset)
  - `z` depth (`-2.6` on `long_range_micro`, `-12.5` on `incoming_targets`)
  - Target `behavior` (`static` vs `bounce_2d` vs `reactive_juke` vs `peek_cover`), `speedRange`, `lifetimeMs`, `decoyChance`, and `missPenalty` / `escapePenalty`.
- As a result, the LLM sees a `long_range_micro` run as having `targetDiameterMm: 120` (unless overridden), sees `interHitCv` variance warnings on randomized reaction drills, and relies on unadjusted deterministic insights.

---

## 5. Summary of Key Flaws & Upgrade Targets for Evaluation

1. **Structural Bug in `computeDifficultyAdjustments` (`radiusScale` cancellation):** Both `wRef` and `wActual` multiply by `scenario.radiusScale`, so tiny drills (`long_range_micro` `0.36×`, `microshot` `0.44×`, `headshot_line` `0.48×`, `sixshot` `0.58×`) report **`sizeDiffMult = 1.00`** instead of reflecting higher Fitts difficulty, leaving inherent difficulty entirely dependent on hand-tuned profile numbers.
2. **Missing Distance (`z` depth), Motion, TTL & Penalty Factors in Difficulty Multipliers:** `typicalD` ignores target `z` depth, `speedDiffMult` ignores baseline mode velocity (reacting only to Easy/Hard multipliers), `ttlDiffMult` ignores baseline TTL tightness, and high miss/decoy/HP penalties are unmodeled.
3. **Harsh Accuracy Scaling on High-Difficulty / Precision / Evasive Modes:** `accFactor = (accuracyPct / 92)^0.65` disproportionately drags down `effectiveHps` when accuracy naturally sits in the `75–88%` band on tiny, fast-bouncing, Go/No-Go, or strobe-TTL drills (`reading_wall`, `evasive_switch`, `flash_target`, `long_range_micro`, `bot_peek`), placing decent human runs lower on the ladder than warranted.
4. **`track_then_switch` Classification Contradiction:** `catalog.ts` sets `isTracking: true`, `analyticsConfig.ts` defines it inside `PROVISIONAL_CLICK_PROFILES` (`0.42..1.28`), and `thresholds.ts` evaluates it via `tracking_alignment` fallback (`25..75%`).
5. **Context-Blind Coach Reasoning:** `insightEngine.ts` applies fixed thresholds regardless of scenario difficulty/randomization, and `buildCompactCoachPayload` passes the unscaled slider `targetDiameterMm` rather than true `effectiveDiameterMm` plus scenario mechanics metadata.
6. **Catalog Curation Opportunity:** Several modes overlap mechanically (e.g., `static_practice` vs `snap_tiles` / `gridshot`, `strafeshot` vs `strafe_track`, `popup_reaction` vs `reflexshot`) while modern benchmark staples (e.g. Multi-angle Pasu variants, Smoothsphere / Popcorn / Controlsphere / PGTI / Wide Wall / Micro-Tracking / Strafing Bot Peek variants) can be streamlined into a sharper, industry-grade playlist.
