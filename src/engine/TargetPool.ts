export interface EngineTarget {
  id: string;
  /** Stable slot index 0..N-1 for React/Three.js object reuse */
  slotIndex?: number;
  position: [number, number, number];
  velocity: [number, number, number];
  spawnTime: number;
  /** Optional relative radius multiplier for the target mesh */
  radiusScale: number;
  /** Go / No-Go visual target variant ('standard' = cyan/hit, 'decoy' = rose/avoid) */
  variant?: 'standard' | 'decoy';
  /** Grid cell index for Gridshot */
  cellIndex?: number;
  /** Sequential Switching index (1..4) */
  sequenceNumber?: number;
  /** Priority Switching highlight */
  isPriority?: boolean;
  /** Visual dim state for non-active/non-priority targets */
  isDimmed?: boolean;
  /** Reaction/Reflex/Pop-up auto-expiration timestamp (ms, simulation activeTimeMs scale) */
  expiresAt?: number;
  /** Total lifetime window in ms for progress/shrink cue */
  ttlMs?: number;
  /** Tracking target HP & alignment state */
  hp?: number;
  maxHp?: number;
  isTrackingAligned?: boolean;
  /** Peek cover phase timers for bot_peek */
  peekHomeX?: number;
  peekExposeX?: number;
  peekPhase?: 'emerge' | 'hold' | 'retreat';
  peekTimer?: number;
  /** Internal motion parameters */
  motionPattern?:
    | 'strafe'
    | 'lissajous'
    | 'juke'
    | 'drift'
    | 'approach_center'
    | 'fall'
    | 'incoming'
    | 'orbit'
    | 'air_arc'
    | 'peek';
  phaseSeed: number;
  jukeTimer: number;
  targetVel: [number, number, number];
  baseSpeed: number;
  /** Pop-up emergence starting Y offset */
  popupOffsetY?: number;
}

/**
 * Fixed-capacity target object pool preventing GC spikes during intense
 * multi-target drills (wall_cluster, speed_switch, survival waves).
 */
export class TargetPool {
  private pool: EngineTarget[] = [];
  private freeSlots: number[] = [];
  private activeSlotSet = new Set<number>();

  constructor(initialCapacity = 24) {
    for (let i = 0; i < initialCapacity; i++) {
      this.pool.push(this.createBlankSlot(i));
    }
    this.releaseAll();
  }

  private createBlankSlot(slotIndex: number): EngineTarget {
    return {
      id: `slot_${slotIndex}`,
      slotIndex,
      position: [0, 0, 0],
      velocity: [0, 0, 0],
      spawnTime: 0,
      radiusScale: 1,
      variant: 'standard',
      phaseSeed: 0,
      jukeTimer: 0,
      targetVel: [0, 0, 0],
      baseSpeed: 0,
    };
  }

  public acquire(
    id: string,
    pos: [number, number, number],
    spawnTime: number,
    overrides: Partial<EngineTarget> = {}
  ): EngineTarget {
    let slotIdx = this.freeSlots.pop();
    if (slotIdx === undefined) {
      slotIdx = this.pool.length;
      this.pool.push(this.createBlankSlot(slotIdx));
    }
    this.activeSlotSet.add(slotIdx);
    const slot = this.pool[slotIdx];

    slot.id = id;
    slot.position[0] = pos[0];
    slot.position[1] = pos[1];
    slot.position[2] = pos[2];
    slot.velocity[0] = 0;
    slot.velocity[1] = 0;
    slot.velocity[2] = 0;
    slot.spawnTime = spawnTime;
    slot.radiusScale = 1;
    slot.variant = 'standard';
    slot.cellIndex = undefined;
    slot.sequenceNumber = undefined;
    slot.isPriority = undefined;
    slot.isDimmed = undefined;
    slot.expiresAt = undefined;
    slot.ttlMs = undefined;
    slot.hp = undefined;
    slot.maxHp = undefined;
    slot.isTrackingAligned = undefined;
    slot.peekHomeX = undefined;
    slot.peekExposeX = undefined;
    slot.peekPhase = undefined;
    slot.peekTimer = undefined;
    slot.motionPattern = undefined;
    slot.phaseSeed = 0;
    slot.jukeTimer = 0;
    slot.targetVel[0] = 0;
    slot.targetVel[1] = 0;
    slot.targetVel[2] = 0;
    slot.baseSpeed = 0;
    slot.popupOffsetY = undefined;

    Object.assign(slot, overrides);
    // Ensure position/velocity arrays are freshly mutated not shared
    if (overrides.position) {
      slot.position = [overrides.position[0], overrides.position[1], overrides.position[2]];
    }
    if (overrides.velocity) {
      slot.velocity = [overrides.velocity[0], overrides.velocity[1], overrides.velocity[2]];
    }
    if (overrides.targetVel) {
      slot.targetVel = [overrides.targetVel[0], overrides.targetVel[1], overrides.targetVel[2]];
    }

    return slot;
  }

  public release(target: EngineTarget | undefined | null): void {
    const idx = target?.slotIndex;
    if (idx === undefined || !this.activeSlotSet.has(idx)) return;
    this.activeSlotSet.delete(idx);
    this.freeSlots.push(idx);
  }

  public releaseAll(): void {
    this.activeSlotSet.clear();
    this.freeSlots = [];
    // Push in reverse order so slotIndex 0, 1, 2... are popped deterministically first
    for (let i = this.pool.length - 1; i >= 0; i -= 1) {
      this.freeSlots.push(i);
    }
  }
}
