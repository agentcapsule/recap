import { paintBirdMask } from './BirdShape';
import { AH, AW, LETTERS, clamp, easeIO, hash, lerp, strokeBeat } from './AsciiEffects';

export interface BirdState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  angle: number;
  /** Monotonically advancing wing phase (never resets across scenes). */
  wingPhase: number;
  alpha: number;
  /** 0 = electric blue (#244FFF), 1 = paper white (#FAFAF6). */
  colorMix: number;
  flipY: boolean;
}

export interface BirdAnchor {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  scale: number;
  angle: number;
  alpha?: number;
  colorMix?: number;
}

export interface WingCell {
  x: number;
  y: number;
  key: number;
  band: number;
  a: number;
  ink: number;
}

export interface BirdDiagnostics {
  instanceId: string;
  atlasReady: boolean;
  frameId: number;
  rendersThisFrame: number;
  maxRendersPerFrame: number;
  lastHandoffJumpPx: number;
  handoffCount: number;
  state: Readonly<BirdState>;
}

interface FlightBridge {
  from: BirdState;
  to: Required<BirdAnchor>;
  elapsed: number;
  duration: number;
  arcLift: number;
  slipstream: boolean;
  onComplete?: () => void;
}

function unwrapAngle(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + d;
}

function makeTintedAtlas(src: HTMLImageElement, hex: string): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = src.naturalWidth || src.width;
  cv.height = src.naturalHeight || src.height;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalCompositeOperation = 'source-over';
  }
  return cv;
}

/** Handles the flight between scenes, using the same silhouette as the scene renderers. */
export class BirdActor {
  readonly instanceId = `swallow-singleton-${Math.random().toString(36).slice(2, 8)}`;

  blueAtlas: HTMLCanvasElement | HTMLImageElement | null = null;
  whiteAtlas: HTMLCanvasElement | null = null;
  inkAtlas: HTMLCanvasElement | null = null;
  atlasReady = false;

  readonly state: BirdState = {
    x: 195,
    y: 340,
    vx: 0,
    vy: 0,
    scale: 0.44,
    angle: -0.32,
    wingPhase: 0.4,
    alpha: 0,
    colorMix: 1,
    flipY: false,
  };

  private maskCanvas: HTMLCanvasElement;
  private pen: CanvasRenderingContext2D;
  private frameId = 0;
  private rendersThisFrame = 0;
  private maxRendersPerFrame = 0;
  private lastHandoffJumpPx = 0;
  private handoffCount = 0;
  private flight: FlightBridge | null = null;
  private trailHistory: Array<{ x: number; y: number; age: number }> = [];
  private logicalH = 844;
  private loadPromise: Promise<void> | null = null;

  constructor() {
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = 160;
    this.maskCanvas.height = 160;
    const ctx = this.maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D context unavailable for BirdActor');
    this.pen = ctx;
  }

  loadAtlas(url = './assets/bird-atlas.png'): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = new Promise<void>(resolve => {
      const img = new Image();
      img.onload = () => {
        this.blueAtlas = img;
        this.whiteAtlas = makeTintedAtlas(img, '#fafaf6');
        this.inkAtlas = makeTintedAtlas(img, '#181a20');
        this.atlasReady = true;
        resolve();
      };
      img.onerror = () => {
        console.warn('[BirdActor] Failed to load atlas:', url);
        resolve();
      };
      img.src = url;
    });
    return this.loadPromise;
  }

  setLogicalH(h: number): void {
    this.logicalH = h;
  }

  beginFrame(dt: number): void {
    this.frameId++;
    this.rendersThisFrame = 0;
    this.state.wingPhase += Math.max(0, Math.min(0.08, dt));

    // Decay slipstream trail
    for (let i = this.trailHistory.length - 1; i >= 0; i--) {
      this.trailHistory[i].age += dt;
      if (this.trailHistory[i].age > 0.55) {
        this.trailHistory.splice(i, 1);
      }
    }
  }

  isFlyingBridge(): boolean {
    return this.flight !== null;
  }

  getFlightProgress(): number {
    if (!this.flight) return 1;
    return clamp(this.flight.elapsed / Math.max(0.001, this.flight.duration));
  }

  snapshot(): BirdState {
    return { ...this.state };
  }

  /** Instantaneous pose set (only for initial boot, reduced-motion, or QA seek). */
  snapTo(anchor: BirdAnchor): void {
    this.flight = null;
    this.state.x = anchor.x;
    this.state.y = anchor.y;
    this.state.vx = anchor.vx ?? 0;
    this.state.vy = anchor.vy ?? 0;
    this.state.scale = anchor.scale;
    this.state.angle = anchor.angle;
    if (anchor.alpha !== undefined) this.state.alpha = anchor.alpha;
    if (anchor.colorMix !== undefined) this.state.colorMix = anchor.colorMix;
    this.state.flipY = false;
  }

  /** Smooth C¹ Hermite bridge from the bird's exact LIVE state to any scene anchor. */
  startFlightBridge(
    target: BirdAnchor,
    duration = 0.88,
    opts: { arcLift?: number; slipstream?: boolean; onComplete?: () => void } = {}
  ): void {
    const from = this.snapshot();
    // Ensure alpha becomes visible if flying from a hidden state
    if (from.alpha < 0.25) from.alpha = Math.max(from.alpha, 0.35);

    const toAngleUnwrapped = unwrapAngle(from.angle, target.angle);
    const to: Required<BirdAnchor> = {
      x: target.x,
      y: target.y,
      vx: target.vx ?? 0,
      vy: target.vy ?? 0,
      scale: target.scale,
      angle: toAngleUnwrapped,
      alpha: target.alpha ?? 1,
      colorMix: target.colorMix ?? 0,
    };

    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const arcLift = opts.arcLift ?? (dist < 180 ? -52 : -36);
    this.flight = {
      from,
      to,
      elapsed: 0,
      duration: Math.max(0.18, duration),
      arcLift,
      slipstream: opts.slipstream ?? true,
      onComplete: opts.onComplete,
    };
  }

  cancelFlight(): void {
    this.flight = null;
  }

  /** Advance active C¹ flight bridge and return normalized progress u ∈ [0,1]. */
  updateFlight(dt: number): { active: boolean; u: number; finished: boolean } {
    if (!this.flight) return { active: false, u: 1, finished: false };
    const f = this.flight;
    f.elapsed += Math.max(0, Math.min(0.06, dt));
    const uRaw = clamp(f.elapsed / f.duration);
    const u = easeIO(uRaw);
    const w = 1 - u;

    // Cubic Hermite interpolation for smooth velocity continuity
    const h00 = (1 + 2 * u) * w * w;
    const h10 = u * w * w;
    const h01 = u * u * (3 - 2 * u);
    const h11 = u * u * (u - 1);

    const m0x = clamp(f.from.vx * 0.45, -240, 240);
    const m0y = clamp(f.from.vy * 0.45, -240, 240);
    const m1x = clamp(f.to.vx * 0.45, -240, 240);
    const m1y = clamp(f.to.vy * 0.45, -240, 240);

    const nx = h00 * f.from.x + h10 * m0x + h01 * f.to.x + h11 * m1x;
    const ny =
      h00 * f.from.y +
      h10 * m0y +
      h01 * f.to.y +
      h11 * m1y +
      Math.sin(Math.PI * u) * f.arcLift;

    const invDt = dt > 0.001 ? 1 / dt : 60;
    this.state.vx = (nx - this.state.x) * invDt;
    this.state.vy = (ny - this.state.y) * invDt;
    this.state.x = nx;
    this.state.y = ny;

    // Blend heading gently toward flight tangent during mid-flight, landing at exact target angle
    const tangentAng = Math.hypot(this.state.vx, this.state.vy) > 12
      ? Math.atan2(this.state.vy, this.state.vx)
      : f.to.angle;
    const blendHeading = Math.sin(Math.PI * u) * 0.65;
    const baseAng = lerp(f.from.angle, f.to.angle, u);
    this.state.angle = lerp(baseAng, unwrapAngle(baseAng, tangentAng), blendHeading);

    // Subtle heroic lift in scale mid-flight
    const midScaleBoost = Math.sin(Math.PI * u) * 0.08 * Math.min(1, Math.abs(f.to.scale - f.from.scale) + 0.6);
    this.state.scale = clamp(lerp(f.from.scale, f.to.scale, u) + midScaleBoost, 0.065, 1.15);
    this.state.alpha = lerp(f.from.alpha, f.to.alpha, clamp(uRaw * 2.4));
    this.state.colorMix = lerp(f.from.colorMix, f.to.colorMix, easeIO(uRaw));
    this.state.flipY = false;

    if (f.slipstream && uRaw > 0.02 && uRaw < 0.96) {
      this.trailHistory.push({ x: nx, y: ny, age: 0 });
    }

    if (uRaw >= 1) {
      const doneCb = f.onComplete;
      this.flight = null;
      this.state.x = f.to.x;
      this.state.y = f.to.y;
      this.state.vx = f.to.vx;
      this.state.vy = f.to.vy;
      this.state.scale = f.to.scale;
      this.state.angle = f.to.angle;
      this.state.alpha = f.to.alpha;
      this.state.colorMix = f.to.colorMix;
      this.handoffCount++;
      doneCb?.();
      return { active: false, u: 1, finished: true };
    }
    return { active: true, u: uRaw, finished: false };
  }

  recordHandoffJump(expectedX: number, expectedY: number): void {
    const jump = Math.hypot(this.state.x - expectedX, this.state.y - expectedY);
    this.lastHandoffJumpPx = Math.max(this.lastHandoffJumpPx, jump);
  }

  /** Set target smoothly for scene-internal tracking (keeps vx/vy continuous). */
  steerTo(x: number, y: number, scale: number, angle: number, opts?: { alpha?: number; colorMix?: number; flipY?: boolean; dt?: number }): void {
    const dt = opts?.dt && opts.dt > 0.001 ? opts.dt : 1 / 60;
    this.state.vx = clamp((x - this.state.x) / dt, -900, 900);
    this.state.vy = clamp((y - this.state.y) / dt, -900, 900);
    this.state.x = x;
    this.state.y = y;
    this.state.scale = scale;
    this.state.angle = angle;
    if (opts?.alpha !== undefined) this.state.alpha = opts.alpha;
    if (opts?.colorMix !== undefined) this.state.colorMix = opts.colorMix;
    if (opts?.flipY !== undefined) this.state.flipY = opts.flipY;
  }

  /** Draw trailing ASCII slipstream onto the FX canvas behind the singleton bird. */
  renderSlipstream(fxCtx: CanvasRenderingContext2D): void {
    if (!this.atlasReady || !this.blueAtlas || this.trailHistory.length === 0) return;
    const pool = [5, 7, 10, 12, 13, 14, 17, 19, 21];
    fxCtx.save();
    for (let i = 0; i < this.trailHistory.length; i++) {
      const pt = this.trailHistory[i];
      const life = 1 - pt.age / 0.55;
      if (life <= 0.02) continue;
      const jitterX = (hash(i * 41 + Math.floor(this.state.wingPhase * 10)) - 0.5) * 14 * (1 - life);
      const jitterY = (hash(i * 59 + Math.floor(this.state.wingPhase * 10)) - 0.5) * 14 * (1 - life);
      const g = pool[Math.abs(i + Math.floor(this.state.wingPhase * 8)) % pool.length];
      fxCtx.globalAlpha = life * 0.42;
      fxCtx.drawImage(
        this.blueAtlas,
        g * AW,
        (i % 2 === 0 ? 2 : 1) * AH,
        AW,
        AH,
        pt.x + jitterX - 3.6,
        pt.y + jitterY - 4.6,
        7.2,
        9.2
      );
    }
    fxCtx.restore();
  }

  /** Render the bird strictly into a scene's clipped interior (e.g., 01/10 glass capsule). */
  renderOccludedInto(targetCtx: CanvasRenderingContext2D, overrides?: Partial<BirdState>): boolean {
    if (!this.atlasReady || this.rendersThisFrame >= 1) return false;
    this.drawInternal(targetCtx, { ...this.state, ...overrides });
    this.rendersThisFrame++;
    this.maxRendersPerFrame = Math.max(this.maxRendersPerFrame, this.rendersThisFrame);
    return true;
  }

  /** Render the bird onto the top global `#bird-layer` canvas if not already rendered this frame. */
  renderGlobal(birdCtx: CanvasRenderingContext2D): void {
    birdCtx.clearRect(0, 0, 390, this.logicalH);
    if (!this.atlasReady || this.rendersThisFrame >= 1 || this.state.alpha <= 0.02) return;
    this.drawInternal(birdCtx, this.state);
    this.rendersThisFrame++;
    this.maxRendersPerFrame = Math.max(this.maxRendersPerFrame, this.rendersThisFrame);
  }

  /** Sample real rasterized wing/body pixels at an arbitrary pose for feather-peel effects (02/03/05/06). */
  sampleWingCells(cx: number, cy: number, scale: number, angle: number, wingPhase: number): WingCell[] {
    const out: WingCell[] = [];
    const sc = clamp(scale, 0.08, 1.35);
    const { pixels, size, gw, sz, sy } = this.rasterizeMask(sc, angle, wingPhase, false);
    for (let j = -gw; j < gw; j++) {
      for (let i = -gw; i < gw; i++) {
        const off = ((j + gw) * size + i + gw) * 4;
        const a = pixels[off + 3] / 255;
        const shade = pixels[off] / 255;
        if (a < 0.08 || shade < 0.14) continue;
        const seed = hash(i * 431 + j * 18911);
        const ink = shade * (0.82 + 0.18 * seed);
        const key = Math.min(LETTERS.length - 1, Math.max(0, Math.floor((ink * 0.73 + 0.32 * seed) * LETTERS.length)));
        const band = ink > 0.73 ? 2 : ink < 0.45 ? 1 : 0;
        out.push({
          x: cx + (i + 0.5) * sz,
          y: cy + (j + 0.5) * sy,
          key,
          band,
          a,
          ink,
        });
      }
    }
    return out;
  }

  getDiagnostics(): BirdDiagnostics {
    return {
      instanceId: this.instanceId,
      atlasReady: this.atlasReady,
      frameId: this.frameId,
      rendersThisFrame: this.rendersThisFrame,
      maxRendersPerFrame: this.maxRendersPerFrame,
      lastHandoffJumpPx: this.lastHandoffJumpPx,
      handoffCount: this.handoffCount,
      state: this.snapshot(),
    };
  }

  resetDiagnostics(): void {
    this.maxRendersPerFrame = 0;
    this.lastHandoffJumpPx = 0;
    this.handoffCount = 0;
  }

  private drawInternal(ctx: CanvasRenderingContext2D, st: BirdState): void {
    if (!this.blueAtlas || !this.whiteAtlas) return;
    const sc = clamp(st.scale, 0.06, 1.35);
    const { pixels, size, gw, sz, sy } = this.rasterizeMask(sc, st.angle, st.wingPhase, st.flipY);
    const blueW = 1 - clamp(st.colorMix);
    const whiteW = clamp(st.colorMix);

    ctx.save();
    for (let j = -gw; j < gw; j++) {
      const y = st.y + (j + 0.5) * sy;
      if (y < -sy * 2 || y > this.logicalH + sy * 2) continue;
      for (let i = -gw; i < gw; i++) {
        const off = ((j + gw) * size + i + gw) * 4;
        const a = pixels[off + 3] / 255;
        const shade = pixels[off] / 255;
        if (a < 0.055 || shade < 0.1) continue;
        const x = st.x + (i + 0.5) * sz;
        if (x < -sz * 2 || x > 390 + sz * 2) continue;
        const seed = hash(i * 431 + j * 18911);
        const ink = shade * (0.82 + 0.18 * seed) + 0.09 * Math.cos(0.31 * i + 0.08 * j - 2 * st.wingPhase);
        const key = Math.min(LETTERS.length - 1, Math.max(0, Math.floor((ink * 0.73 + 0.32 * seed) * LETTERS.length)));
        const band = ink > 0.73 ? 2 : ink < 0.45 ? 1 : 0;
        const cellAlpha = a * st.alpha * Math.min(1, 0.1 + ink * 1.32);
        if (cellAlpha <= 0.015) continue;
        if (blueW > 0.02) {
          ctx.globalAlpha = Math.min(1, cellAlpha * blueW);
          ctx.drawImage(this.blueAtlas, key * AW, band * AH, AW, AH, x - sz * 0.625, y - sy * 0.67, sz * 1.25, sy * 1.34);
        }
        if (whiteW > 0.02) {
          ctx.globalAlpha = Math.min(1, cellAlpha * whiteW);
          ctx.drawImage(this.whiteAtlas, key * AW, band * AH, AW, AH, x - sz * 0.625, y - sy * 0.67, sz * 1.25, sy * 1.34);
        }
      }
    }
    ctx.restore();
  }

  private rasterizeMask(scale: number, angle: number, wingPhase: number, flipY: boolean) {
    const pen = this.pen;
    const side = Math.cos(angle);
    const turn = Math.sin(angle);
    const beat = strokeBeat(wingPhase);
    const flex = 0.055 + (0.59 - 0.28 * turn * turn) * Math.cos(beat);
    const tipFlex = 0.075 + (0.72 - 0.28 * turn * turn) * Math.cos(beat - 0.64);
    const bank = 0.61 * side + 0.27 * turn + 0.07 * Math.cos(beat - 0.5);
    const sz = 0.94 + 2.1 * scale;
    const sy = sz * 1.16;
    const gw = Math.max(4, Math.ceil((196 * scale) / sz));
    const size = gw * 2;
    if (this.maskCanvas.width !== size || this.maskCanvas.height !== size) {
      this.maskCanvas.width = size;
      this.maskCanvas.height = size;
    } else {
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, size, size);
    }
    pen.setTransform(scale / sz, 0, 0, scale / sy, gw, gw);
    pen.rotate(angle);
    pen.scale(1 - 0.36 * turn * turn, flipY ? -1 : 1);

    paintBirdMask(pen, flex, tipFlex, bank, 6 * Math.sin(beat - 0.5), 7 * Math.cos(wingPhase * 1.4));

    return {
      pixels: pen.getImageData(0, 0, size, size).data,
      size,
      gw,
      sz,
      sy,
    };
  }
}
