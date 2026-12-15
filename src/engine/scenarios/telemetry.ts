import type { TelemetrySessionSummary } from '../../types';

export type TelemetryEvent =
  | { type: 'spawn'; timeMs: number; targetId: string; position: [number, number, number]; variant: 'standard' | 'decoy' }
  | {
      type: 'hit';
      timeMs: number;
      targetId: string;
      reactionMs: number;
      errorUnits: number;
      overflickDot: number; // > 0 overflick, < 0 underflick
      position: [number, number, number];
    }
  | {
      type: 'miss';
      timeMs: number;
      errorUnits: number;
      overflickDot: number;
    }
  | { type: 'expiry'; timeMs: number; targetId: string }
  | { type: 'decoy_hit'; timeMs: number; targetId: string }
  | { type: 'wrong_selection'; timeMs: number; targetId: string };

const MAX_EVENTS = 2048;

/**
 * Lightweight ring-buffer telemetry recorder designed so the future AI Coach
 * receives structured per-event signals without adding React state churn per frame.
 */
export class TelemetryRecorder {
  private events: TelemetryEvent[] = [];
  private errorSamples: number[] = [];
  private overflickCount = 0;
  private underflickCount = 0;
  private trackingDistSum = 0;
  private trackingSampleCount = 0;
  private trackingBreaks = 0;
  private wasAlignedLastSample = false;
  private decoyHits = 0;
  private peakStreak = 0;
  private currentStreak = 0;
  private maxComboMultiplier = 1;
  private seedUsed = 0;

  public reset(seedUsed: number): void {
    this.events = [];
    this.errorSamples = [];
    this.overflickCount = 0;
    this.underflickCount = 0;
    this.trackingDistSum = 0;
    this.trackingSampleCount = 0;
    this.trackingBreaks = 0;
    this.wasAlignedLastSample = false;
    this.decoyHits = 0;
    this.peakStreak = 0;
    this.currentStreak = 0;
    this.maxComboMultiplier = 1;
    this.seedUsed = seedUsed;
  }

  private pushEvent(ev: TelemetryEvent): void {
    if (this.events.length >= MAX_EVENTS) {
      this.events.shift();
    }
    this.events.push(ev);
  }

  public recordSpawn(timeMs: number, targetId: string, position: [number, number, number], variant: 'standard' | 'decoy'): void {
    this.pushEvent({ type: 'spawn', timeMs, targetId, position: [...position], variant });
  }

  public recordHit(
    timeMs: number,
    targetId: string,
    reactionMs: number,
    position: [number, number, number],
    errorUnits = 0,
    overflickDot = 0,
    comboMultiplier = 1
  ): void {
    this.currentStreak++;
    if (this.currentStreak > this.peakStreak) this.peakStreak = this.currentStreak;
    if (comboMultiplier > this.maxComboMultiplier) this.maxComboMultiplier = comboMultiplier;
    if (errorUnits > 0) this.errorSamples.push(errorUnits);
    if (overflickDot > 0.05) this.overflickCount++;
    else if (overflickDot < -0.05) this.underflickCount++;

    this.pushEvent({
      type: 'hit',
      timeMs,
      targetId,
      reactionMs,
      errorUnits,
      overflickDot,
      position: [...position],
    });
  }

  public recordMiss(timeMs: number, errorUnits = 0, overflickDot = 0): void {
    this.currentStreak = 0;
    if (errorUnits > 0) this.errorSamples.push(errorUnits);
    if (overflickDot > 0.05) this.overflickCount++;
    else if (overflickDot < -0.05) this.underflickCount++;
    this.pushEvent({ type: 'miss', timeMs, errorUnits, overflickDot });
  }

  public recordExpiry(timeMs: number, targetId: string): void {
    this.currentStreak = 0;
    this.pushEvent({ type: 'expiry', timeMs, targetId });
  }

  public recordDecoyHit(timeMs: number, targetId: string): void {
    this.currentStreak = 0;
    this.decoyHits++;
    this.pushEvent({ type: 'decoy_hit', timeMs, targetId });
  }

  public recordWrongSelection(timeMs: number, targetId: string): void {
    this.currentStreak = 0;
    this.pushEvent({ type: 'wrong_selection', timeMs, targetId });
  }

  public recordTrackingSample(aligned: boolean, distanceFromTarget: number | null): void {
    if (distanceFromTarget !== null && Number.isFinite(distanceFromTarget)) {
      this.trackingDistSum += distanceFromTarget;
      this.trackingSampleCount++;
    }
    if (this.wasAlignedLastSample && !aligned) {
      this.trackingBreaks++;
    }
    this.wasAlignedLastSample = aligned;
  }

  public getEvents(): readonly TelemetryEvent[] {
    return this.events;
  }

  public buildSummary(): TelemetrySessionSummary {
    const meanErrorUnits =
      this.errorSamples.length > 0
        ? Number(
            (
              this.errorSamples.reduce((a, b) => a + b, 0) / this.errorSamples.length
            ).toFixed(3)
          )
        : 0;

    const totalFlickClassify = this.overflickCount + this.underflickCount;
    const overflickRatio =
      totalFlickClassify > 0
        ? Number((this.overflickCount / totalFlickClassify).toFixed(2))
        : 0;
    const underflickRatio =
      totalFlickClassify > 0
        ? Number((this.underflickCount / totalFlickClassify).toFixed(2))
        : 0;

    return {
      meanErrorUnits,
      overflickRatio,
      underflickRatio,
      trackingMeanDeviation:
        this.trackingSampleCount > 0
          ? Number((this.trackingDistSum / this.trackingSampleCount).toFixed(3))
          : undefined,
      trackingBreaks: this.trackingSampleCount > 0 ? this.trackingBreaks : undefined,
      decoyHits: this.decoyHits,
      peakStreak: this.peakStreak,
      maxComboMultiplier: this.maxComboMultiplier,
      seedUsed: this.seedUsed,
    };
  }
}
