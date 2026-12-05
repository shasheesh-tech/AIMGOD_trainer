import {
  SessionConfig,
  SessionResult,
  ModeMetrics,
} from '../types';
import { getModeDefinition } from './modes';

export interface EngineTarget {
  id: string;
  position: [number, number, number];
  velocity: [number, number, number];
  spawnTime: number;
  /** Optional relative radius multiplier for the target mesh */
  radiusScale: number;
  /** Grid cell index for Gridshot */
  cellIndex?: number;
  /** Sequential Switching index (1..4) */
  sequenceNumber?: number;
  /** Priority Switching highlight */
  isPriority?: boolean;
  /** Visual dim state for non-active/non-priority targets */
  isDimmed?: boolean;
  /** Reaction/Reflex/Pop-up auto-expiration timestamp (ms, performance.now scale) */
  expiresAt?: number;
  /** Total lifetime window in ms for progress/shrink cue */
  ttlMs?: number;
  /** Tracking target HP & alignment state */
  hp?: number;
  maxHp?: number;
  isTrackingAligned?: boolean;
  /** Internal motion parameters */
  motionPattern?: 'strafe' | 'lissajous' | 'juke' | 'drift' | 'approach_center' | 'fall' | 'incoming';
  phaseSeed: number;
  jukeTimer: number;
  targetVel: [number, number, number];
  baseSpeed: number;
  /** Pop-up emergence starting Y offset */
  popupOffsetY?: number;
}

export interface DyingTarget {
  id: string;
  position: [number, number, number];
  hitTime: number;
  radiusScale: number;
}

export interface SimulationHudSnapshot {
  score: number;
  hits: number;
  misses: number;
  accuracy: number;
  avgReactionMs: number;
  /** Mode-specific live HUD label & value */
  modeStatLabel?: string;
  modeStatValue?: string;
  /** Sequential Switching next target number */
  nextSequence?: number;
}

export interface SimulationCallbacks {
  onTargetsChanged: (targets: EngineTarget[]) => void;
  onTargetKilled: (dying: DyingTarget) => void;
  onFeedback: (type: 'hit' | 'miss' | 'wrong', timeMs: number) => void;
}

const ARENA_X_MAX = 3.9;
const ARENA_Y_MIN = -2.15;
const ARENA_Y_MAX = 1.85;
const DANGER_ZONE_RADIUS = 0.55;

function makeId(prefix = 'tgt'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Reusable frame-rate-independent simulation engine supporting all 5 training
 * categories and 17 shooting modes on top of AimGODLabX's 3D raycast arena.
 */
export class AimSimulation {
  private config: SessionConfig;
  private effectiveRadius: number;
  private callbacks: SimulationCallbacks;

  public targets: EngineTarget[] = [];
  public positions = new Map<string, [number, number, number]>();

  public score = 0;
  public hits = 0;
  public misses = 0;
  public reactionTimes: number[] = [];
  public hitIntervals: number[] = [];
  public wrongSelections = 0;
  public targetsEscaped = 0;
  public missedOpportunities = 0;
  public trackingAlignedSec = 0;
  public trackingTotalSec = 0;
  public peakDifficulty = 1;

  private lastHitTimeMs: number | null = null;
  private spidershotAtCenter = true;
  private lastKillPos: [number, number, number] | null = null;
  private gridCells: [number, number, number][] = [];

  // Sequential / Priority state
  private nextSequenceNum = 1;

  // Reaction / Pop-up state
  private reactionWaitTimer = 0;
  private adaptiveReflexWindowMs = 950;

  // Survival spawner state
  private survivalSpawnTimer = 0;
  private elapsedSec = 0;
  private trackingScoreAccum = 0;

  constructor(
    config: SessionConfig,
    baseRadius: number,
    callbacks: SimulationCallbacks
  ) {
    this.config = config;
    const def = getModeDefinition(config.mode);
    this.effectiveRadius = baseRadius * def.radiusScale;
    this.callbacks = callbacks;
  }

  public getEffectiveRadius(): number {
    return this.effectiveRadius;
  }

  public init(nowMs: number): void {
    this.targets = [];
    this.positions.clear();
    this.score = 0;
    this.hits = 0;
    this.misses = 0;
    this.reactionTimes = [];
    this.hitIntervals = [];
    this.wrongSelections = 0;
    this.targetsEscaped = 0;
    this.missedOpportunities = 0;
    this.trackingAlignedSec = 0;
    this.trackingTotalSec = 0;
    this.peakDifficulty = 1;
    this.lastHitTimeMs = null;
    this.spidershotAtCenter = true;
    this.lastKillPos = null;
    this.nextSequenceNum = 1;
    this.reactionWaitTimer = 0;
    this.adaptiveReflexWindowMs = 950;
    this.survivalSpawnTimer = 0;
    this.elapsedSec = 0;
    this.trackingScoreAccum = 0;

    const mode = this.config.mode;

    if (mode === 'gridshot') {
      this.initGridCells(4, 4, 1.45, 0.92);
      for (let i = 0; i < 3; i++) this.spawnGridTarget(nowMs);
    } else if (mode === 'static_practice') {
      for (let i = 0; i < 3; i++) this.spawnStaticTarget(nowMs, 1, ARENA_X_MAX - 0.2, ARENA_Y_MIN + 0.25, ARENA_Y_MAX);
    } else if (mode === 'sixshot') {
      for (let i = 0; i < 6; i++) this.spawnStaticTarget(nowMs, 1, ARENA_X_MAX, ARENA_Y_MIN, ARENA_Y_MAX);
    } else if (mode === 'microshot') {
      for (let i = 0; i < 3; i++) this.spawnStaticTarget(nowMs, 1, 1.9, -1.1, 1.1);
    } else if (mode === 'spidershot') {
      this.spawnSpidershotTarget(nowMs);
    } else if (mode === 'strafeshot' || mode === 'motionshot' || mode === 'reactive_tracking') {
      this.spawnTrackingTarget(nowMs);
    } else if (mode === 'sequential_switching') {
      this.spawnSequentialWave(nowMs);
    } else if (mode === 'multi_target_switching') {
      for (let i = 0; i < 5; i++) this.spawnDriftingTarget(nowMs);
    } else if (mode === 'priority_switching') {
      this.spawnPriorityWave(nowMs);
    } else if (mode === 'reactionshot') {
      this.reactionWaitTimer = randRange(0.65, 1.55);
    } else if (mode === 'reflexshot') {
      this.reactionWaitTimer = 0.25;
    } else if (mode === 'popup_reaction') {
      this.reactionWaitTimer = 0.2;
    } else if (mode === 'survivalshot' || mode === 'falling_targets' || mode === 'incoming_targets') {
      this.spawnSurvivalTarget(nowMs);
      this.survivalSpawnTimer = 0.75;
    }

    this.syncPositions();
    this.callbacks.onTargetsChanged([...this.targets]);
  }

  private initGridCells(cols: number, rows: number, stepX: number, stepY: number): void {
    this.gridCells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * stepX;
        const y = ((rows - 1) / 2 - r) * stepY - 0.15;
        this.gridCells.push([Number(x.toFixed(3)), Number(y.toFixed(3)), 0]);
      }
    }
  }

  private minGap(): number {
    return Math.max(0.7, this.effectiveRadius * 4.5);
  }

  private randomFreePosition(
    avoid: [number, number, number][],
    xBound: number,
    yMin: number,
    yMax: number,
    customGap?: number
  ): [number, number, number] {
    const gap = customGap ?? this.minGap();
    for (let i = 0; i < 60; i++) {
      const x = Number(randRange(-xBound, xBound).toFixed(3));
      const y = Number(randRange(yMin, yMax).toFixed(3));
      const collides = avoid.some(([ax, ay]) => Math.hypot(ax - x, ay - y) < gap);
      if (!collides) return [x, y, 0];
    }
    return [
      Number(randRange(-xBound, xBound).toFixed(3)),
      Number(randRange(yMin, yMax).toFixed(3)),
      0,
    ];
  }

  private createBaseTarget(
    pos: [number, number, number],
    nowMs: number,
    overrides: Partial<EngineTarget> = {}
  ): EngineTarget {
    return {
      id: makeId(),
      position: [...pos],
      velocity: [0, 0, 0],
      spawnTime: nowMs,
      radiusScale: 1,
      phaseSeed: Math.random() * Math.PI * 2,
      jukeTimer: 0,
      targetVel: [0, 0, 0],
      baseSpeed: 0,
      ...overrides,
    };
  }

  private spawnGridTarget(nowMs: number): void {
    const used = new Set(this.targets.map((t) => t.cellIndex));
    const free = this.gridCells
      .map((_, idx) => idx)
      .filter((idx) => !used.has(idx));
    if (free.length === 0) return;
    const cellIndex = free[Math.floor(Math.random() * free.length)];
    const t = this.createBaseTarget(this.gridCells[cellIndex], nowMs, { cellIndex });
    this.targets.push(t);
  }

  private spawnStaticTarget(
    nowMs: number,
    radiusScale: number,
    xBound: number,
    yMin: number,
    yMax: number,
    extraAvoid: [number, number, number][] = []
  ): void {
    const avoid = [...this.targets.map((t) => t.position), ...extraAvoid];
    const pos = this.randomFreePosition(avoid, xBound, yMin, yMax);
    this.targets.push(this.createBaseTarget(pos, nowMs, { radiusScale }));
  }

  private spawnSpidershotTarget(nowMs: number): void {
    let pos: [number, number, number];
    if (this.spidershotAtCenter) {
      pos = [0, -0.1, 0];
    } else {
      // Wide outer position far from center
      for (let i = 0; i < 40; i++) {
        const x = randRange(-4.5, 4.5);
        const y = randRange(-2.15, 1.85);
        if (Math.hypot(x, y + 0.1) >= 2.2) {
          pos = [Number(x.toFixed(3)), Number(y.toFixed(3)), 0];
          break;
        }
      }
      pos ??= [3.4, 1.4, 0];
    }
    this.spidershotAtCenter = !this.spidershotAtCenter;
    this.targets.push(this.createBaseTarget(pos, nowMs));
  }

  private spawnTrackingTarget(nowMs: number): void {
    const mode = this.config.mode;
    const speed =
      mode === 'strafeshot'
        ? randRange(3.2, 4.4)
        : mode === 'motionshot'
          ? randRange(2.8, 3.8)
          : randRange(3.4, 4.8);
    const dir = Math.random() < 0.5 ? -1 : 1;
    const yStart = mode === 'strafeshot' ? randRange(-0.8, 0.7) : 0;

    const pattern: EngineTarget['motionPattern'] =
      mode === 'strafeshot'
        ? 'strafe'
        : mode === 'motionshot'
          ? 'lissajous'
          : 'juke';

    const t = this.createBaseTarget([randRange(-1.2, 1.2), yStart, 0], nowMs, {
      velocity: [dir * speed, 0, 0],
      targetVel: [dir * speed, 0, 0],
      baseSpeed: speed,
      motionPattern: pattern,
      jukeTimer: randRange(0.35, 0.75),
      hp: 100,
      maxHp: 100,
    });
    this.targets.push(t);
  }

  private spawnSequentialWave(nowMs: number): void {
    this.nextSequenceNum = 1;
    for (let seq = 1; seq <= 4; seq++) {
      const avoid = this.targets.map((t) => t.position);
      const pos = this.randomFreePosition(avoid, 3.6, -1.9, 1.65, Math.max(0.95, this.effectiveRadius * 5.2));
      this.targets.push(
        this.createBaseTarget(pos, nowMs, {
          sequenceNumber: seq,
          isDimmed: seq !== 1,
          isPriority: seq === 1,
        })
      );
    }
  }

  private spawnDriftingTarget(nowMs: number, extraAvoid: [number, number, number][] = []): void {
    const avoid = [...this.targets.map((t) => t.position), ...extraAvoid];
    const pos = this.randomFreePosition(avoid, 3.8, -2.0, 1.75);
    const angle = Math.random() * Math.PI * 2;
    const speed = randRange(0.75, 1.35);
    this.targets.push(
      this.createBaseTarget(pos, nowMs, {
        velocity: [Math.cos(angle) * speed, Math.sin(angle) * speed * 0.65, 0],
        motionPattern: 'drift',
        baseSpeed: speed,
      })
    );
  }

  private spawnPriorityWave(nowMs: number): void {
    for (let i = 0; i < 4; i++) {
      const avoid = this.targets.map((t) => t.position);
      const pos = this.randomFreePosition(avoid, 3.6, -1.9, 1.65, Math.max(0.95, this.effectiveRadius * 5.2));
      const isPriority = i === 0;
      this.targets.push(
        this.createBaseTarget(pos, nowMs, {
          isPriority,
          isDimmed: !isPriority,
        })
      );
    }
  }

  private spawnReactionSingle(nowMs: number, ttlMs?: number, isPopup = false): void {
    const avoid = this.lastKillPos ? [this.lastKillPos] : [];
    const pos = this.randomFreePosition(avoid, 3.5, -1.9, 1.65, 1.5);
    this.targets.push(
      this.createBaseTarget(pos, nowMs, {
        expiresAt: ttlMs !== undefined ? nowMs + ttlMs : undefined,
        ttlMs,
        popupOffsetY: isPopup ? -0.35 : undefined,
      })
    );
  }

  private spawnSurvivalTarget(nowMs: number): void {
    const mode = this.config.mode;
    const diff = 1 + Math.min(1.6, this.elapsedSec / 22);
    this.peakDifficulty = Math.max(this.peakDifficulty, Number(diff.toFixed(2)));

    if (mode === 'survivalshot') {
      // Spawn along outer perimeter & move straight toward central danger zone (0, -0.1, 0)
      const side = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) {
        x = randRange(-4.2, 4.2);
        y = 2.05;
      } else if (side === 1) {
        x = randRange(-4.2, 4.2);
        y = -2.3;
      } else if (side === 2) {
        x = -4.4;
        y = randRange(-2.1, 1.9);
      } else {
        x = 4.4;
        y = randRange(-2.1, 1.9);
      }
      const dx = 0 - x;
      const dy = -0.1 - y;
      const dist = Math.max(0.01, Math.hypot(dx, dy));
      const speed = randRange(0.9, 1.35) * diff;
      this.targets.push(
        this.createBaseTarget([x, y, 0], nowMs, {
          velocity: [(dx / dist) * speed, (dy / dist) * speed, 0],
          motionPattern: 'approach_center',
          baseSpeed: speed,
        })
      );
    } else if (mode === 'falling_targets') {
      const avoid = this.targets.map((t) => t.position);
      const pos = this.randomFreePosition(avoid, 3.7, 1.9, 2.25);
      const fallSpeed = randRange(1.05, 1.75) * diff;
      const driftX = randRange(-0.45, 0.45);
      this.targets.push(
        this.createBaseTarget(pos, nowMs, {
          velocity: [driftX, -fallSpeed, 0],
          motionPattern: 'fall',
          baseSpeed: fallSpeed,
        })
      );
    } else if (mode === 'incoming_targets') {
      // Spawn deep in 3D space and rush forward toward camera
      const zStart = randRange(-12.5, -10.0);
      const xStart = randRange(-5.5, 5.5);
      const yStart = randRange(-3.0, 2.5);
      // Aim toward a slightly tight frontal corridor near camera [0, 0, 4]
      const xEnd = randRange(-1.8, 1.8);
      const yEnd = randRange(-1.1, 0.9);
      const zEnd = 3.2;
      const dx = xEnd - xStart;
      const dy = yEnd - yStart;
      const dz = zEnd - zStart;
      const len = Math.max(0.01, Math.hypot(dx, dy, dz));
      const speed = randRange(3.1, 4.4) * diff;
      this.targets.push(
        this.createBaseTarget([xStart, yStart, zStart], nowMs, {
          velocity: [(dx / len) * speed, (dy / len) * speed, (dz / len) * speed],
          motionPattern: 'incoming',
          baseSpeed: speed,
        })
      );
    }
  }

  private syncPositions(): void {
    const aliveIds = new Set<string>();
    for (const t of this.targets) {
      aliveIds.add(t.id);
      this.positions.set(t.id, t.position);
    }
    for (const key of this.positions.keys()) {
      if (!aliveIds.has(key)) this.positions.delete(key);
    }
  }

  /**
   * Frame-rate-independent simulation update (called from useFrame with clamped dt).
   */
  public tick(dtRaw: number, elapsedSec: number, nowMs: number): void {
    const dt = Math.min(0.05, Math.max(0, dtRaw));
    this.elapsedSec = elapsedSec;
    const mode = this.config.mode;
    let structureChanged = false;

    // 1. Reaction / Reflex / Pop-up spawn timers & expiration windows
    if (mode === 'reactionshot' || mode === 'reflexshot' || mode === 'popup_reaction') {
      // Check expiration
      for (let i = this.targets.length - 1; i >= 0; i--) {
        const t = this.targets[i];
        if (t.expiresAt !== undefined && nowMs >= t.expiresAt) {
          this.targets.splice(i, 1);
          this.missedOpportunities++;
          this.misses++;
          this.callbacks.onFeedback('miss', nowMs);
          this.reactionWaitTimer =
            mode === 'reflexshot' ? randRange(0.2, 0.45) : randRange(0.3, 0.85);
          structureChanged = true;
        }
      }

      if (this.targets.length === 0) {
        this.reactionWaitTimer -= dt;
        if (this.reactionWaitTimer <= 0) {
          if (mode === 'reactionshot') {
            this.spawnReactionSingle(nowMs);
          } else if (mode === 'reflexshot') {
            this.spawnReactionSingle(nowMs, this.adaptiveReflexWindowMs);
          } else {
            this.spawnReactionSingle(nowMs, 1150, true);
          }
          structureChanged = true;
        }
      }
    }

    // 2. Survival continuous spawning
    if (mode === 'survivalshot' || mode === 'falling_targets' || mode === 'incoming_targets') {
      const diff = 1 + Math.min(1.6, this.elapsedSec / 22);
      this.peakDifficulty = Math.max(this.peakDifficulty, Number(diff.toFixed(2)));
      const maxSimultaneous = mode === 'incoming_targets' ? 5 : 6;
      this.survivalSpawnTimer -= dt;
      if (this.survivalSpawnTimer <= 0 && this.targets.length < maxSimultaneous) {
        this.spawnSurvivalTarget(nowMs);
        const baseInterval = mode === 'incoming_targets' ? 1.15 : 0.95;
        this.survivalSpawnTimer = Math.max(0.36, baseInterval / diff) * randRange(0.8, 1.15);
        structureChanged = true;
      }
    }

    // 3. Target motion & boundary / escape checks
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      const pat = t.motionPattern;
      if (!pat) continue;

      if (pat === 'strafe') {
        t.jukeTimer -= dt;
        if (t.jukeTimer <= 0) {
          const speed = randRange(3.0, 5.2);
          const dir = t.velocity[0] >= 0 ? -1 : 1;
          t.velocity[0] = dir * speed;
          t.jukeTimer = randRange(0.55, 1.35);
        }
        t.position[0] += t.velocity[0] * dt;
        if (t.position[0] > ARENA_X_MAX) {
          t.position[0] = ARENA_X_MAX;
          t.velocity[0] = -Math.abs(t.velocity[0]);
        } else if (t.position[0] < -ARENA_X_MAX) {
          t.position[0] = -ARENA_X_MAX;
          t.velocity[0] = Math.abs(t.velocity[0]);
        }
      } else if (pat === 'lissajous') {
        const s = elapsedSec * 1.15 + t.phaseSeed;
        const speedMod = 0.85 + 0.35 * Math.sin(elapsedSec * 0.7 + t.phaseSeed);
        t.position[0] = Math.sin(s * 1.05) * 3.45 * speedMod;
        t.position[1] = Math.sin(s * 1.65 + 0.8) * 1.65;
        t.position[0] = clamp(t.position[0], -ARENA_X_MAX, ARENA_X_MAX);
        t.position[1] = clamp(t.position[1], ARENA_Y_MIN, ARENA_Y_MAX);
      } else if (pat === 'juke') {
        t.jukeTimer -= dt;
        if (t.jukeTimer <= 0) {
          const burstSpeed = randRange(2.6, 5.8);
          const ang = Math.random() * Math.PI * 2;
          t.targetVel = [
            Math.cos(ang) * burstSpeed,
            Math.sin(ang) * burstSpeed * 0.55,
            0,
          ];
          t.jukeTimer = randRange(0.25, 0.68);
        }
        const lerpAlpha = Math.min(1, dt * 8.5);
        t.velocity[0] += (t.targetVel[0] - t.velocity[0]) * lerpAlpha;
        t.velocity[1] += (t.targetVel[1] - t.velocity[1]) * lerpAlpha;

        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;

        if (t.position[0] > ARENA_X_MAX) {
          t.position[0] = ARENA_X_MAX;
          t.velocity[0] = -Math.abs(t.velocity[0]);
          t.targetVel[0] = -Math.abs(t.targetVel[0]);
        } else if (t.position[0] < -ARENA_X_MAX) {
          t.position[0] = -ARENA_X_MAX;
          t.velocity[0] = Math.abs(t.velocity[0]);
          t.targetVel[0] = Math.abs(t.targetVel[0]);
        }
        if (t.position[1] > ARENA_Y_MAX) {
          t.position[1] = ARENA_Y_MAX;
          t.velocity[1] = -Math.abs(t.velocity[1]);
          t.targetVel[1] = -Math.abs(t.targetVel[1]);
        } else if (t.position[1] < ARENA_Y_MIN) {
          t.position[1] = ARENA_Y_MIN;
          t.velocity[1] = Math.abs(t.velocity[1]);
          t.targetVel[1] = Math.abs(t.targetVel[1]);
        }
      } else if (pat === 'drift') {
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        if (t.position[0] > ARENA_X_MAX) {
          t.position[0] = ARENA_X_MAX;
          t.velocity[0] = -Math.abs(t.velocity[0]);
        } else if (t.position[0] < -ARENA_X_MAX) {
          t.position[0] = -ARENA_X_MAX;
          t.velocity[0] = Math.abs(t.velocity[0]);
        }
        if (t.position[1] > ARENA_Y_MAX) {
          t.position[1] = ARENA_Y_MAX;
          t.velocity[1] = -Math.abs(t.velocity[1]);
        } else if (t.position[1] < ARENA_Y_MIN) {
          t.position[1] = ARENA_Y_MIN;
          t.velocity[1] = Math.abs(t.velocity[1]);
        }
      } else if (pat === 'approach_center') {
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        if (Math.hypot(t.position[0], t.position[1] + 0.1) <= DANGER_ZONE_RADIUS) {
          this.targets.splice(i, 1);
          this.targetsEscaped++;
          this.misses++;
          this.score = Math.max(0, this.score - 50);
          this.callbacks.onFeedback('miss', nowMs);
          structureChanged = true;
        }
      } else if (pat === 'fall') {
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        if (t.position[0] > ARENA_X_MAX || t.position[0] < -ARENA_X_MAX) {
          t.velocity[0] *= -1;
          t.position[0] = clamp(t.position[0], -ARENA_X_MAX, ARENA_X_MAX);
        }
        if (t.position[1] < -2.45) {
          this.targets.splice(i, 1);
          this.targetsEscaped++;
          this.misses++;
          this.score = Math.max(0, this.score - 40);
          this.callbacks.onFeedback('miss', nowMs);
          structureChanged = true;
        }
      } else if (pat === 'incoming') {
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        t.position[2] += t.velocity[2] * dt;
        if (t.position[2] >= 3.2) {
          this.targets.splice(i, 1);
          this.targetsEscaped++;
          this.misses++;
          this.score = Math.max(0, this.score - 60);
          this.callbacks.onFeedback('miss', nowMs);
          structureChanged = true;
        }
      }
    }

    this.syncPositions();
    if (structureChanged) {
      this.callbacks.onTargetsChanged([...this.targets]);
    }
  }

  /**
   * Continuous tracking update (called every frame in Tracking modes).
   */
  public handleTrackingFrame(alignedTargetId: string | null, dtRaw: number, nowMs: number): void {
    const dt = Math.min(0.05, Math.max(0, dtRaw));
    const mode = this.config.mode;
    if (mode !== 'strafeshot' && mode !== 'motionshot' && mode !== 'reactive_tracking') {
      return;
    }

    this.trackingTotalSec += dt;
    let structureChanged = false;

    for (const t of this.targets) {
      const aligned = alignedTargetId === t.id;
      t.isTrackingAligned = aligned;
    }

    if (alignedTargetId) {
      this.trackingAlignedSec += dt;
      this.trackingScoreAccum += dt * 140;
      const pts = Math.floor(this.trackingScoreAccum);
      if (pts > 0) {
        this.score += pts;
        this.trackingScoreAccum -= pts;
      }

      const target = this.targets.find((t) => t.id === alignedTargetId);
      if (target && target.hp !== undefined) {
        target.hp -= dt * 55; // ~1.8s continuous tracking per elimination
        if (target.hp <= 0) {
          this.hits++;
          this.score += 100;
          this.callbacks.onTargetKilled({
            id: `${target.id}_hit_${Math.random().toString(36).slice(2, 5)}`,
            position: [...target.position],
            hitTime: nowMs,
            radiusScale: target.radiusScale,
          });
          this.targets = this.targets.filter((t) => t.id !== target.id);
          this.spawnTrackingTarget(nowMs);
          this.callbacks.onFeedback('hit', nowMs);
          structureChanged = true;
        }
      }
    }

    if (structureChanged) {
      this.syncPositions();
      this.callbacks.onTargetsChanged([...this.targets]);
    }
  }

  /**
   * Handles a click hit on an active target mesh.
   */
  public handleHit(hitId: string, nowMs: number): void {
    const mode = this.config.mode;
    // Tracking modes score via continuous alignment rather than single-click kills
    if (mode === 'strafeshot' || mode === 'motionshot' || mode === 'reactive_tracking') {
      return;
    }

    const idx = this.targets.findIndex((t) => t.id === hitId);
    if (idx === -1) return;
    const hitTarget = this.targets[idx];

    // Switching discipline checks (Sequential & Priority)
    if (mode === 'sequential_switching' && hitTarget.sequenceNumber !== this.nextSequenceNum) {
      this.wrongSelections++;
      this.misses++;
      this.score = Math.max(0, this.score - 50);
      this.callbacks.onFeedback('wrong', nowMs);
      return;
    }
    if (mode === 'priority_switching' && !hitTarget.isPriority) {
      this.wrongSelections++;
      this.misses++;
      this.score = Math.max(0, this.score - 50);
      this.callbacks.onFeedback('wrong', nowMs);
      return;
    }

    // Valid hit
    const reactionMs = Math.max(1, Math.round(nowMs - hitTarget.spawnTime));
    this.reactionTimes.push(reactionMs);

    if (this.lastHitTimeMs !== null) {
      this.hitIntervals.push(Math.round(nowMs - this.lastHitTimeMs));
    }
    this.lastHitTimeMs = nowMs;
    this.lastKillPos = [...hitTarget.position];

    const speedBonus = Math.max(0, Math.min(150, Math.round((600 - reactionMs) * 0.4)));
    this.score += 100 + speedBonus;
    this.hits++;

    this.callbacks.onTargetKilled({
      id: `${hitTarget.id}_hit_${Math.random().toString(36).slice(2, 5)}`,
      position: [...hitTarget.position],
      hitTime: nowMs,
      radiusScale: hitTarget.radiusScale,
    });

    // Remove hit target
    this.targets.splice(idx, 1);

    // Spawn replacement according to scenario rules
    if (mode === 'gridshot') {
      this.spawnGridTarget(nowMs);
    } else if (mode === 'static_practice') {
      this.spawnStaticTarget(nowMs, 1, ARENA_X_MAX - 0.2, ARENA_Y_MIN + 0.25, ARENA_Y_MAX, [hitTarget.position]);
    } else if (mode === 'sixshot') {
      this.spawnStaticTarget(nowMs, 1, ARENA_X_MAX, ARENA_Y_MIN, ARENA_Y_MAX, [hitTarget.position]);
    } else if (mode === 'microshot') {
      this.spawnStaticTarget(nowMs, 1, 1.9, -1.1, 1.1, [hitTarget.position]);
    } else if (mode === 'spidershot') {
      this.spawnSpidershotTarget(nowMs);
    } else if (mode === 'sequential_switching') {
      this.nextSequenceNum++;
      if (this.targets.length === 0) {
        this.spawnSequentialWave(nowMs);
      } else {
        for (const t of this.targets) {
          const isNext = t.sequenceNumber === this.nextSequenceNum;
          t.isPriority = isNext;
          t.isDimmed = !isNext;
          if (isNext) t.spawnTime = nowMs;
        }
      }
    } else if (mode === 'multi_target_switching') {
      this.spawnDriftingTarget(nowMs, [hitTarget.position]);
    } else if (mode === 'priority_switching') {
      // Replace hit target with a non-priority target, then promote another target to priority
      const avoid = [...this.targets.map((t) => t.position), hitTarget.position];
      const pos = this.randomFreePosition(avoid, 3.6, -1.9, 1.65, Math.max(0.95, this.effectiveRadius * 5.2));
      this.targets.push(this.createBaseTarget(pos, nowMs, { isPriority: false, isDimmed: true }));
      const nextIdx = Math.floor(Math.random() * Math.max(1, this.targets.length - 1));
      this.targets.forEach((t, i) => {
        t.isPriority = i === nextIdx;
        t.isDimmed = i !== nextIdx;
        if (t.isPriority) t.spawnTime = nowMs;
      });
    } else if (mode === 'reactionshot') {
      this.reactionWaitTimer = randRange(0.55, 1.55);
    } else if (mode === 'reflexshot') {
      // Tighten reaction window smoothly down to 520ms on consecutive hits
      this.adaptiveReflexWindowMs = Math.max(520, this.adaptiveReflexWindowMs - 30);
      this.reactionWaitTimer = randRange(0.22, 0.55);
    } else if (mode === 'popup_reaction') {
      this.reactionWaitTimer = randRange(0.28, 0.85);
    } else if (mode === 'survivalshot' || mode === 'falling_targets' || mode === 'incoming_targets') {
      if (this.targets.length === 0) {
        this.spawnSurvivalTarget(nowMs);
      }
    }

    this.syncPositions();
    this.callbacks.onTargetsChanged([...this.targets]);
    this.callbacks.onFeedback('hit', nowMs);
  }

  public handleMiss(nowMs: number): void {
    const mode = this.config.mode;
    if (mode === 'strafeshot' || mode === 'motionshot' || mode === 'reactive_tracking') {
      return;
    }

    this.misses++;
    if (mode === 'microshot') {
      this.score = Math.max(0, this.score - 35);
    } else if (mode === 'sixshot' || mode === 'sequential_switching' || mode === 'priority_switching') {
      this.score = Math.max(0, this.score - 20);
    }
    this.callbacks.onFeedback('miss', nowMs);
  }

  public getHudSnapshot(): SimulationHudSnapshot {
    const mode = this.config.mode;
    const def = getModeDefinition(mode);

    const avgReactionMs =
      this.reactionTimes.length > 0
        ? Math.round(this.reactionTimes.reduce((a, b) => a + b, 0) / this.reactionTimes.length)
        : 0;

    if (def.isTracking) {
      const trackAcc =
        this.trackingTotalSec > 0
          ? (this.trackingAlignedSec / this.trackingTotalSec) * 100
          : 100;
      return {
        score: Math.round(this.score),
        hits: this.hits,
        misses: this.misses,
        accuracy: Number(trackAcc.toFixed(1)),
        avgReactionMs: 0,
        modeStatLabel: 'ON TARGET',
        modeStatValue: `${this.trackingAlignedSec.toFixed(1)}s`,
      };
    }

    const totalClicks = this.hits + this.misses;
    const accuracy = totalClicks > 0 ? (this.hits / totalClicks) * 100 : 100;

    let modeStatLabel: string | undefined;
    let modeStatValue: string | undefined;
    if (def.category === 'switching') {
      modeStatLabel = mode === 'sequential_switching' ? 'NEXT / WRONG' : 'WRONG';
      modeStatValue =
        mode === 'sequential_switching'
          ? `#${this.nextSequenceNum} / ${this.wrongSelections}`
          : String(this.wrongSelections);
    } else if (def.category === 'survival') {
      modeStatLabel = 'ESCAPED';
      modeStatValue = String(this.targetsEscaped);
    } else if (def.category === 'reaction') {
      const fastest = this.reactionTimes.length > 0 ? Math.min(...this.reactionTimes) : 0;
      modeStatLabel = 'FASTEST';
      modeStatValue = fastest > 0 ? `${fastest}ms` : '---';
    } else if (this.hitIntervals.length > 0) {
      const avgSwitch = Math.round(
        this.hitIntervals.reduce((a, b) => a + b, 0) / this.hitIntervals.length
      );
      modeStatLabel = 'SPLIT';
      modeStatValue = `${avgSwitch}ms`;
    }

    return {
      score: Math.round(this.score),
      hits: this.hits,
      misses: this.misses,
      accuracy,
      avgReactionMs,
      modeStatLabel,
      modeStatValue,
      nextSequence: mode === 'sequential_switching' ? this.nextSequenceNum : undefined,
    };
  }

  public buildResult(): SessionResult {
    const def = getModeDefinition(this.config.mode);
    const totalShots = this.hits + this.misses;
    const avgReaction =
      this.reactionTimes.length > 0
        ? Math.round(this.reactionTimes.reduce((a, b) => a + b, 0) / this.reactionTimes.length)
        : 0;
    const avgSplit =
      this.hitIntervals.length > 0
        ? Math.round(this.hitIntervals.reduce((a, b) => a + b, 0) / this.hitIntervals.length)
        : 0;

    let accuracy = totalShots > 0 ? Number(((this.hits / totalShots) * 100).toFixed(1)) : 0;
    if (def.isTracking) {
      accuracy =
        this.trackingTotalSec > 0
          ? Number(((this.trackingAlignedSec / this.trackingTotalSec) * 100).toFixed(1))
          : 0;
    }

    const modeMetrics: ModeMetrics = {};
    if (def.category === 'flick' && avgSplit > 0) {
      modeMetrics.avgTimeBetweenHitsMs = avgSplit;
    } else if (def.category === 'tracking') {
      modeMetrics.trackingAccuracy = accuracy;
      modeMetrics.trackingTimeSec = Number(this.trackingAlignedSec.toFixed(1));
    } else if (def.category === 'switching') {
      if (avgSplit > 0) modeMetrics.avgTimeBetweenHitsMs = avgSplit;
      modeMetrics.wrongSelections = this.wrongSelections;
    } else if (def.category === 'reaction') {
      modeMetrics.fastestReactionMs =
        this.reactionTimes.length > 0 ? Math.min(...this.reactionTimes) : 0;
      modeMetrics.missedOpportunities = this.missedOpportunities;
    } else if (def.category === 'survival') {
      modeMetrics.targetsEliminated = this.hits;
      modeMetrics.targetsEscaped = this.targetsEscaped;
      modeMetrics.peakDifficulty = this.peakDifficulty;
    }

    return {
      id: 'drill_' + Date.now().toString(36),
      createdAt: new Date().toISOString(),
      config: this.config,
      category: def.category,
      score: Math.round(this.score),
      accuracy,
      hits: this.hits,
      misses: this.misses,
      totalShots,
      avgReactionTimeMs: avgReaction,
      modeMetrics,
    };
  }
}
