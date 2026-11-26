/**
 * Browser-only bedroom renderer built on PixiJS. React never touches Pixi
 * objects directly: it calls `setState` and listens to hotspot/layout events.
 *
 * The scene uses a fixed 480x270 logical coordinate system (src/art/data/scene.json),
 * scaled to fit the host element with its aspect ratio preserved, so hit areas
 * stay aligned with the artwork at any size.
 */
import { Application, Assets, Container, Rectangle, Sprite, Texture, TextureStyle, TilingSprite, type FederatedPointerEvent } from "pixi.js";
import scene from "@/art/data/scene.json";
import roomOptions from "@/art/data/room-options.json";
import { PixelCanvas } from "@/art/pixel";
import { renderCharacter } from "@/art/character/render";
import { POSES, type ActivityId } from "@/art/character/poses";
import { appearanceKey, type Appearance } from "@/art/character/appearance";
import type { RoomChoices } from "@/lib/room";

export type SceneState = { appearance: Appearance; room: RoomChoices; activity: ActivityId };
export type Hotspot = "desk" | "bed";
export type Layout = { scale: number; offsetX: number; offsetY: number; width: number; height: number };

type ManifestEntry = { file: string; x: number; y: number; w: number; h: number };
type Manifest = { width: number; height: number; textures: Record<string, ManifestEntry> };

const BASE = "/art/room/";

export function canvasFromPixels(pc: PixelCanvas): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = pc.w;
  el.height = pc.h;
  const ctx = el.getContext("2d")!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pc.data), pc.w, pc.h), 0, 0);
  return el;
}

export class RoomEngine {
  private app = new Application();
  private world = new Container();
  private layers = new Map<string, Sprite>();
  private textures: Record<string, Texture> = {};
  private manifest!: Manifest;
  private state: SceneState;
  private characterCache = new Map<string, { tex: Texture; x: number; y: number }>();
  private frame = 0;
  private frameElapsed = 0;
  private screenFrame = 0;
  private screenElapsed = 0;
  private blinkIn = 3000;
  private blinking = 0;
  private hover: Hotspot | null = null;
  private destroyed = false;
  private ready = false;
  private onVisibility = () => this.syncVisibility();
  private resizeObserver?: ResizeObserver;
  private floorBleed?: TilingSprite;
  private insetBottom = 0;
  // Camera: on portrait screens the room is zoomed in and pans to follow the character.
  private zoomed = false;
  private scale = 1;
  private panX = 0;
  private targetPanX: number | null = null;
  private drag: { startX: number; startPan: number; moved: boolean } | null = null;
  private suppressTap = false;

  onHotspot?: (spot: Hotspot, at: { x: number; y: number }) => void;
  onLayout?: (l: Layout) => void;
  /** Interactive scenes show hover outlines and accept taps. */
  interactive = true;

  constructor(
    private host: HTMLElement,
    initial: SceneState,
  ) {
    this.state = initial;
  }

  async init() {
    TextureStyle.defaultOptions.scaleMode = "nearest";
    await this.app.init({
      backgroundAlpha: 0,
      antialias: false,
      autoDensity: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      roundPixels: true,
      preference: "webgl",
    });
    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }
    this.app.canvas.setAttribute("aria-hidden", "true");
    this.app.canvas.style.display = "block";
    this.host.appendChild(this.app.canvas);
    this.app.stage.addChild(this.world);

    const res = await fetch(BASE + "manifest.json");
    this.manifest = (await res.json()) as Manifest;
    const urls = Object.values(this.manifest.textures).map((e) => BASE + e.file);
    const loaded = (await Assets.load(urls)) as Record<string, Texture>;
    for (const [key, e] of Object.entries(this.manifest.textures)) this.textures[key] = loaded[BASE + e.file];
    if (this.destroyed) {
      this.app.destroy(true, { children: true });
      return;
    }

    this.build();
    this.ready = true;
    this.apply();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.app.ticker.add((t) => this.tick(t.deltaMS));
    this.syncVisibility();
  }

  private sprite(id: string, blend?: string) {
    const s = new Sprite(Texture.EMPTY);
    s.label = id;
    if (blend) s.blendMode = blend as Sprite["blendMode"];
    this.layers.set(id, s);
    this.world.addChild(s);
    return s;
  }

  private build() {
    // Floorboards continue below the room when the host is taller than 16:9,
    // so phones and narrow windows don't show an empty band under the scene.
    this.floorBleed = new TilingSprite({ texture: this.textures["floor-tile"], width: scene.width, height: 1 });
    this.floorBleed.position.set(0, scene.height);
    this.floorBleed.visible = false;
    this.world.addChild(this.floorBleed);
    for (const l of scene.layers) this.sprite(l.id, (l as { blend?: string }).blend);
    // Hotspots: invisible hit rectangles in scene coordinates.
    for (const [id, r] of Object.entries(scene.hotspots)) {
      const hit = new Container();
      hit.label = `hotspot-${id}`;
      hit.hitArea = new Rectangle(r.x, r.y, r.w, r.h);
      hit.eventMode = "static";
      hit.cursor = "pointer";
      hit.on("pointerover", () => this.setHover(id as Hotspot));
      hit.on("pointerout", () => this.setHover(null));
      hit.on("pointertap", (e: FederatedPointerEvent) => {
        if (!this.interactive || this.suppressTap) return;
        const rect = this.app.canvas.getBoundingClientRect();
        this.onHotspot?.(id as Hotspot, { x: rect.left + e.global.x, y: rect.top + e.global.y });
      });
      this.world.addChild(hit);
    }
    // Drag to look around when zoomed in (phones).
    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = this.app.screen;
    this.app.stage.on("pointerdown", (e: FederatedPointerEvent) => {
      this.suppressTap = false;
      if (this.zoomed && this.interactive) this.drag = { startX: e.global.x, startPan: this.panX, moved: false };
    });
    this.app.stage.on("pointermove", (e: FederatedPointerEvent) => {
      if (!this.drag) return;
      const dx = e.global.x - this.drag.startX;
      if (Math.abs(dx) > 6) this.drag.moved = true;
      if (this.drag.moved) {
        this.targetPanX = null;
        this.setPan(this.drag.startPan + dx);
      }
    });
    const end = () => {
      if (this.drag?.moved) this.suppressTap = true;
      this.drag = null;
    };
    this.app.stage.on("pointerup", end);
    this.app.stage.on("pointerupoutside", end);
  }

  private focusX(spot: Hotspot) {
    const r = scene.hotspots[spot];
    return r.x + r.w / 2;
  }

  private clampPan(x: number) {
    const w = this.host.clientWidth;
    return Math.min(0, Math.max(w - scene.width * this.scale, x));
  }

  private setPan(x: number) {
    this.panX = Math.round(this.clampPan(x));
    this.world.x = this.panX;
    this.emitLayout();
  }

  /** Smoothly bring a part of the room into view (no-op when the whole room fits). */
  lookAt(spot: Hotspot) {
    if (!this.zoomed) return;
    this.targetPanX = this.clampPan(this.host.clientWidth / 2 - this.focusX(spot) * this.scale);
  }

  private emitLayout() {
    this.onLayout?.({ scale: this.scale, offsetX: this.world.x, offsetY: this.world.y, width: this.host.clientWidth, height: this.host.clientHeight });
  }

  private setHover(h: Hotspot | null) {
    this.hover = this.interactive ? h : null;
    this.applyHover();
  }

  /** Highlight a hotspot from outside (e.g. keyboard focus on its HTML button). */
  setFocusHighlight(h: Hotspot | null) {
    this.hover = h;
    if (h) this.lookAt(h);
    this.applyHover();
  }

  private applyHover() {
    if (!this.ready) return;
    const s = this.layers.get("hover")!;
    if (!this.hover) {
      s.visible = false;
      return;
    }
    this.place(s, `hover-${this.hover}`);
    s.visible = true;
    s.alpha = 0.85;
  }

  private place(s: Sprite, key: string) {
    const e = this.manifest.textures[key];
    const tex = this.textures[key];
    if (!e || !tex) {
      s.visible = false;
      return;
    }
    s.texture = tex;
    s.position.set(e.x, e.y);
    s.visible = true;
  }

  setState(next: SceneState) {
    const prev = this.state;
    this.state = next;
    if (!this.ready) return;
    if (prev.activity !== next.activity) {
      this.frame = 0;
      this.frameElapsed = 0;
      this.lookAt(POSES[next.activity].place);
    }
    if (appearanceKey(prev.appearance) !== appearanceKey(next.appearance) || prev.room.lamp !== next.room.lamp) this.clearCharacterCache();
    this.apply();
  }

  private clearCharacterCache() {
    for (const v of this.characterCache.values()) v.tex.destroy(true);
    this.characterCache.clear();
  }

  private characterTexture(frame: number, blink: boolean) {
    const { appearance, activity, room } = this.state;
    const key = `${activity}|${frame}|${blink ? 1 : 0}`;
    let hit = this.characterCache.get(key);
    if (!hit) {
      const f = renderCharacter(appearance, activity, frame, { lampOn: room.lamp, blink });
      hit = { tex: Texture.from(canvasFromPixels(f.canvas)), x: f.x, y: f.y };
      this.characterCache.set(key, hit);
    }
    return hit;
  }

  /** Apply the full state to all layers (cheap: only swaps textures). */
  private apply() {
    const { room, activity } = this.state;
    const pose = POSES[activity];
    const sleeping = activity === "sleep";
    const windowOpt = roomOptions.window.find((w) => w.id === room.window) ?? roomOptions.window[0];
    for (const l of scene.layers) {
      const s = this.layers.get(l.id)!;
      switch (l.id) {
        case "sky":
          this.place(s, `sky@${room.window}`);
          break;
        case "prints":
          this.place(s, `prints@${room.prints}`);
          break;
        case "string-lights":
          this.place(s, `string-lights@${room.stringLights ? "on" : "off"}`);
          break;
        case "lamp":
          this.place(s, `lamp@${room.lamp ? "on" : "off"}`);
          break;
        case "desk-back":
        case "desk-front":
          this.place(s, `${l.id}@${room.desk}`);
          break;
        case "quilt-flat":
          if (sleeping) s.visible = false;
          else this.place(s, `quilt-flat@${room.bedding}`);
          break;
        case "quilt-sleep":
          if (!sleeping) s.visible = false;
          else this.place(s, `quilt-sleep@${room.bedding}-0`);
          break;
        case "lamp-rim":
        case "lamp-glow":
          if (room.lamp) this.place(s, `${l.id}@on`);
          else s.visible = false;
          break;
        case "string-glow":
          if (room.stringLights) this.place(s, "string-glow@on");
          else s.visible = false;
          break;
        case "window-glow":
          this.place(s, `window-glow@${room.window}`);
          break;
        case "ambient":
          this.place(s, "ambient");
          s.tint = room.lamp ? windowOpt.ambient : windowOpt.ambientLampOff;
          // the extended floor sits a little darker, like the room fading away from the lamp
          if (this.floorBleed) this.floorBleed.tint = windowOpt.ambientLampOff;
          break;
        case "screen":
          this.place(s, pose.screen === "code" ? `screen@code-${this.screenFrame % 6}` : `screen@${pose.screen}`);
          break;
        case "screen-glow":
          if (pose.screen === "code") {
            this.place(s, "screen-glow");
            s.alpha = room.lamp ? 0.7 : 1;
          } else s.visible = false;
          break;
        case "character":
        case "hover":
          break;
        default:
          this.place(s, l.id);
      }
    }
    this.applyCharacter();
    this.applyHover();
  }

  private applyCharacter() {
    const s = this.layers.get("character")!;
    const c = this.characterTexture(this.frame, this.blinking > 0);
    s.texture = c.tex;
    s.position.set(c.x, c.y);
    s.visible = true;
    if (this.state.activity === "sleep") {
      const breath = POSES.sleep.frames[this.frame % POSES.sleep.frames.length].breath ?? 0;
      this.place(this.layers.get("quilt-sleep")!, `quilt-sleep@${this.state.room.bedding}-${breath}`);
    }
  }

  private tick(dt: number) {
    if (!this.ready) return;
    if (this.targetPanX !== null) {
      const d = this.targetPanX - this.panX;
      if (Math.abs(d) < 1) {
        this.setPan(this.targetPanX);
        this.targetPanX = null;
      } else this.setPan(this.panX + d * Math.min(1, dt / 120));
    }
    const pose = POSES[this.state.activity];
    // Clamp long gaps (e.g. returning to a hidden tab) to a single step.
    dt = Math.min(dt, 250);
    let dirty = false;
    this.frameElapsed += dt;
    const dur = pose.frames[this.frame % pose.frames.length].dur;
    if (this.frameElapsed >= dur) {
      this.frameElapsed -= dur;
      this.frame = (this.frame + 1) % pose.frames.length;
      dirty = true;
    }
    if (this.state.activity !== "sleep") {
      if (this.blinking > 0) {
        this.blinking -= dt;
        if (this.blinking <= 0) dirty = true;
      } else {
        this.blinkIn -= dt;
        if (this.blinkIn <= 0) {
          this.blinking = 140;
          this.blinkIn = 2600 + Math.random() * 4200;
          dirty = true;
        }
      }
    }
    if (pose.screen === "code") {
      this.screenElapsed += dt;
      if (this.screenElapsed > 420) {
        this.screenElapsed = 0;
        this.screenFrame++;
        this.place(this.layers.get("screen")!, `screen@code-${this.screenFrame % 6}`);
      }
    }
    if (dirty) this.applyCharacter();
  }

  /** Reserve space at the bottom (e.g. for a floating toolbar); the floor still extends under it. */
  setInsetBottom(px: number) {
    if (px === this.insetBottom) return;
    this.insetBottom = px;
    this.resize();
  }

  /**
   * Fit the logical scene into the host element, preserving aspect ratio. On
   * portrait screens the room is shown larger than "contain" and the camera
   * pans to the character; everywhere else the whole room is visible.
   */
  resize() {
    if (!this.ready) return;
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.app.renderer.resize(w, h);
    const usableH = Math.max(1, h - this.insetBottom);
    const contain = Math.min(w / scene.width, usableH / scene.height);
    const portrait = w / usableH < 0.9;
    const scale = portrait ? Math.min(usableH / scene.height, (w / scene.width) * 2.2) : contain;
    this.scale = scale;
    this.zoomed = scene.width * scale > w + 1;
    const spare = usableH - scene.height * scale;
    // Sit a little above centre: the ceiling band stays slim, the floor carries on below.
    const offsetY = Math.round(spare > 0 ? spare * (portrait ? 0.22 : 0.35) : 0);
    this.world.scale.set(scale);
    this.world.y = offsetY;
    if (this.zoomed) {
      this.targetPanX = null;
      this.panX = this.clampPan(w / 2 - this.focusX(POSES[this.state.activity].place) * scale);
    } else this.panX = Math.round((w - scene.width * scale) / 2);
    this.world.x = Math.round(this.panX);
    if (this.floorBleed) {
      const below = (h - offsetY) / scale - scene.height;
      this.floorBleed.visible = below > 0.5;
      this.floorBleed.height = Math.ceil(Math.max(1, below)) + 1;
    }
    this.emitLayout();
  }

  private syncVisibility() {
    // Rendering pauses while hidden; the focus timer is timestamp-based and unaffected.
    if (document.hidden) this.app.ticker.stop();
    else this.app.ticker.start();
  }

  /** Expose a snapshot for tests / screenshots. */
  debug() {
    return { activity: this.state.activity, frame: this.frame, running: this.app.ticker?.started };
  }

  destroy() {
    this.destroyed = true;
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.resizeObserver?.disconnect();
    if (this.ready) {
      this.clearCharacterCache();
      this.app.destroy(true, { children: true });
    }
  }
}
