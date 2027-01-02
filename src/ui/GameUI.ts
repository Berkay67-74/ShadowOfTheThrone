import {
  SHOP_HP_BONUS,
  SHOP_MELEE_BONUS,
  SHOP_MELEE_COST,
  SHOP_SKILL_COST,
  SHOP_SPEED_BONUS,
  SHOP_SPEED_COST,
  SHOP_INPUT_GRACE_S,
  SKILL_CD_RING_RADIUS_PX,
  SKILL_CD_RING_STROKE_PX,
  STORY_PREMISE,
} from "@/game/constants";
import type { Player } from "@/game/entities/Player";
import type { WaveManager } from "@/game/WaveManager";

export type GamePhase = "title" | "playing" | "victory" | "defeat";
export type ShopBuyId = "hp" | "melee" | "skill" | "speed";

export class GameUI {
  readonly root: HTMLElement;
  private hud: HTMLElement;
  private hpBar: HTMLElement;
  private hpText: HTMLElement;
  private waveText: HTMLElement;
  private killsText: HTMLElement;
  private goldText: HTMLElement;
  private skillEls: HTMLElement[];
  private skillRingProgress: SVGCircleElement[];
  private skillCdDims: HTMLElement[];
  private skillCdNums: HTMLElement[];
  private skillKeys: HTMLElement[];
  private readonly skillRingCirc: number;
  private overlay: HTMLElement;
  private charPanel: HTMLElement;
  private charList: HTMLElement;
  private toast: HTMLElement;
  private prepareBanner: HTMLElement;
  private prepareBannerSub: HTMLElement;
  private inventoryOpen = false;
  private pauseMenu: HTMLElement;
  private muteBtn: HTMLButtonElement;
  private musicVolumeSlider: HTMLInputElement;
  private musicVolumeValueLabel: HTMLElement;
  private sfxVolumeSlider: HTMLInputElement;
  private sfxVolumeValueLabel: HTMLElement;
  private onResumeCb: (() => void) | null = null;
  private onMuteCb: (() => void) | null = null;
  private onMusicVolumeCb: ((linear01: number) => void) | null = null;
  private onSfxVolumeCb: ((linear01: number) => void) | null = null;
  private onRestartCb: (() => void) | null = null;
  private onShopContinueCb: (() => void) | null = null;
  private onShopBuyCb: ((item: ShopBuyId, skillIndex: number) => boolean) | null = null;
  private goldShop: HTMLElement;
  private shopGoldLabel: HTMLElement;
  private shopSkillPick = 0;
  private shopSkillBtns: HTMLButtonElement[] = [];
  private shopBuyBtns: Record<ShopBuyId, HTMLButtonElement>;
  private shopUiOpen = false;
  private shopInputLocked = false;
  private shopInputUnlockHandle = 0;

  constructor(container: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "pointer-events-none absolute inset-0 z-10";
    container.appendChild(this.root);

    this.hud = document.createElement("div");
    this.hud.className = "absolute left-4 top-4 right-4 flex justify-between items-start gap-4 hidden";
    this.hud.innerHTML = `
      <div class="hud-panel px-4 py-3 min-w-[220px] pointer-events-auto">
        <h1 class="font-display text-throne-gold text-lg tracking-wide">Shadow of the Throne</h1>
        <p class="text-xs text-stone-400 mt-1">Veliaht Kaelen</p>
        <div class="mt-3 h-3 bg-stone-900 rounded-sm overflow-hidden border border-stone-700">
          <div id="hp-bar" class="h-full bg-gradient-to-r from-throne-blood to-red-500 transition-all duration-150" style="width:100%"></div>
        </div>
        <p id="hp-text" class="text-sm mt-1">100 / 100</p>
      </div>
      <div class="hud-panel px-4 py-3 text-right pointer-events-auto">
        <p id="wave-text" class="font-display text-throne-gold">Dalga 1 / 2</p>
        <p id="kills-text" class="text-sm text-stone-400 mt-1">İmha: 0</p>
        <p id="gold-text" class="text-sm text-amber-200/95 mt-1.5 font-display tracking-wide">Altın: 0</p>
      </div>
    `;
    this.root.appendChild(this.hud);
    this.hpBar = this.hud.querySelector("#hp-bar")!;
    this.hpText = this.hud.querySelector("#hp-text")!;
    this.waveText = this.hud.querySelector("#wave-text")!;
    this.killsText = this.hud.querySelector("#kills-text")!;
    this.goldText = this.hud.querySelector("#gold-text")!;

    this.skillRingCirc = 2 * Math.PI * SKILL_CD_RING_RADIUS_PX;
    const dash = `${this.skillRingCirc} ${this.skillRingCirc}`;
    const ringSvg = (idx: number) => `
      <svg class="skill-cd-ring absolute inset-0 h-full w-full pointer-events-none" viewBox="0 0 56 56" aria-hidden="true">
        <circle class="skill-cd-track" cx="28" cy="28" r="${SKILL_CD_RING_RADIUS_PX}" fill="none" stroke-width="${SKILL_CD_RING_STROKE_PX}" />
        <circle class="skill-cd-progress" cx="28" cy="28" r="${SKILL_CD_RING_RADIUS_PX}" fill="none" stroke-width="${SKILL_CD_RING_STROKE_PX}"
          stroke-dasharray="${dash}" stroke-dashoffset="${this.skillRingCirc}"
          transform="rotate(-90 28 28)" data-skill-ring="${idx}" />
      </svg>
      <div class="skill-cd-dim absolute inset-0 rounded-sm bg-stone-950/60 pointer-events-none opacity-0" data-skill-dim="${idx}"></div>
      <span class="skill-cd-num absolute left-0 right-0 top-2 z-[2] flex h-7 items-center justify-center font-display text-xl text-amber-100 drop-shadow pointer-events-none opacity-0" data-skill-num="${idx}"></span>
    `;

    const skills = document.createElement("div");
    skills.className =
      "absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-3 pointer-events-auto";
    skills.innerHTML = `
      <div class="skill-slot hud-panel w-14 h-14 flex flex-col items-center justify-center skill-ready" data-skill="0">
        ${ringSvg(0)}
        <span class="skill-key relative z-[1] h-7 flex items-center text-throne-gold font-display">1</span>
        <span class="relative z-[1] text-[10px] text-stone-400">Kesik</span>
      </div>
      <div class="skill-slot hud-panel w-14 h-14 flex flex-col items-center justify-center skill-ready" data-skill="1">
        ${ringSvg(1)}
        <span class="skill-key relative z-[1] h-7 flex items-center text-throne-gold font-display">2</span>
        <span class="relative z-[1] text-[10px] text-stone-400">Sıçra</span>
      </div>
      <div class="skill-slot hud-panel w-14 h-14 flex flex-col items-center justify-center skill-ready" data-skill="2">
        ${ringSvg(2)}
        <span class="skill-key relative z-[1] h-7 flex items-center text-throne-gold font-display">3</span>
        <span class="relative z-[1] text-[10px] text-stone-400">Kalkan</span>
      </div>
    `;
    this.root.appendChild(skills);
    this.skillEls = Array.from(skills.querySelectorAll(".skill-slot")) as HTMLElement[];
    this.skillRingProgress = Array.from(
      skills.querySelectorAll<SVGCircleElement>(".skill-cd-progress"),
    );
    this.skillCdDims = Array.from(
      skills.querySelectorAll<HTMLElement>(".skill-cd-dim"),
    );
    this.skillCdNums = Array.from(
      skills.querySelectorAll<HTMLElement>(".skill-cd-num"),
    );
    this.skillKeys = Array.from(skills.querySelectorAll<HTMLElement>(".skill-key"));

    const hints = document.createElement("p");
    hints.className =
      "absolute bottom-2 left-4 text-[11px] text-stone-500 max-w-md pointer-events-none";
    hints.innerHTML =
      "WASD / sağ tık: hareket · Fare: nişan · Sol tık / Space: saldır · 1-3: beceriler · I: karakter · Esc: duraklat";
    this.root.appendChild(hints);

    this.pauseMenu = document.createElement("div");
    this.pauseMenu.className =
      "hidden absolute inset-0 flex items-center justify-center bg-throne-shadow/75 pointer-events-auto z-20";
    this.pauseMenu.innerHTML = `
      <div class="hud-panel px-10 py-8 text-center max-w-md">
        <h2 class="font-display text-2xl text-throne-gold mb-2">Duraklatıldı</h2>
        <p class="text-stone-400 text-sm mb-6">Shadow of the Throne</p>
        <div class="flex flex-col gap-3 items-stretch text-left">
          <label class="text-stone-300 text-sm font-display">
            <span class="flex justify-between mb-1">
              <span>Müzik</span>
              <span id="pause-music-volume-value" class="text-throne-gold tabular-nums">100%</span>
            </span>
            <input id="pause-music-volume" type="range" min="0" max="100" value="100" step="1" class="w-full accent-throne-gold h-2 cursor-pointer" />
          </label>
          <label class="text-stone-300 text-sm font-display">
            <span class="flex justify-between mb-1">
              <span>Efektler</span>
              <span id="pause-sfx-volume-value" class="text-throne-gold tabular-nums">100%</span>
            </span>
            <input id="pause-sfx-volume" type="range" min="0" max="100" value="100" step="1" class="w-full accent-throne-gold h-2 cursor-pointer" />
          </label>
          <button id="btn-resume" class="px-6 py-2 border border-throne-gold text-throne-gold font-display hover:bg-throne-gold/10 text-center">Devam Et</button>
          <button id="btn-mute" class="px-6 py-2 border border-stone-600 text-stone-300 font-display hover:bg-stone-800/50 text-center">Ses: Açık</button>
        </div>
        <p class="text-xs text-stone-500 mt-6">Esc — devam</p>
      </div>
    `;
    this.root.appendChild(this.pauseMenu);
    this.muteBtn = this.pauseMenu.querySelector("#btn-mute")!;
    this.musicVolumeSlider = this.pauseMenu.querySelector("#pause-music-volume")!;
    this.musicVolumeValueLabel = this.pauseMenu.querySelector("#pause-music-volume-value")!;
    this.sfxVolumeSlider = this.pauseMenu.querySelector("#pause-sfx-volume")!;
    this.sfxVolumeValueLabel = this.pauseMenu.querySelector("#pause-sfx-volume-value")!;
    this.pauseMenu.querySelector("#btn-resume")!.addEventListener("click", () => this.onResumeCb?.());
    this.muteBtn.addEventListener("click", () => this.onMuteCb?.());
    this.musicVolumeSlider.addEventListener("input", () => {
      const v = Number(this.musicVolumeSlider.value) / 100;
      this.musicVolumeValueLabel.textContent = `${this.musicVolumeSlider.value}%`;
      this.onMusicVolumeCb?.(v);
    });
    this.sfxVolumeSlider.addEventListener("input", () => {
      const v = Number(this.sfxVolumeSlider.value) / 100;
      this.sfxVolumeValueLabel.textContent = `${this.sfxVolumeSlider.value}%`;
      this.onSfxVolumeCb?.(v);
    });

    this.charPanel = document.createElement("div");
    this.charPanel.className =
      "absolute right-4 top-20 hud-panel p-4 w-64 hidden pointer-events-auto";
    this.charPanel.innerHTML = `
      <h2 class="font-display text-throne-gold text-base">Karakter</h2>
      <p class="text-xs text-stone-400 mt-2">Çanta</p>
      <ul id="char-list" class="text-sm mt-1 space-y-1 list-disc pl-4"></ul>
      <p class="text-xs text-stone-500 mt-4 border-t border-stone-700 pt-2">Gölge Lord'un muhafızları taht avlusunda. İki dalgayı temizle.</p>
    `;
    this.root.appendChild(this.charPanel);
    this.charList = this.charPanel.querySelector("#char-list")!;

    this.toast = document.createElement("div");
    this.toast.id = "game-toast";
    this.toast.className =
      "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 hud-panel px-6 py-3 hidden text-center font-display text-throne-gold";
    this.root.appendChild(this.toast);

    this.prepareBanner = document.createElement("div");
    this.prepareBanner.id = "prepare-banner";
    this.prepareBanner.className =
      "hidden absolute top-[42%] left-1/2 z-[12] w-full max-w-md -translate-x-1/2 -translate-y-1/2 px-6 pointer-events-none";
    this.prepareBanner.innerHTML = `
      <div class="hud-panel border-2 border-amber-300/55 px-10 py-7 text-center shadow-[0_0_28px_rgba(251,191,36,0.4)]">
        <p class="font-display text-4xl text-amber-100 tracking-wide drop-shadow">Hazırlan</p>
        <p id="prepare-banner-sub" class="mt-2 text-base text-stone-200">Sonraki dalga geliyor…</p>
      </div>
    `;
    this.root.appendChild(this.prepareBanner);
    this.prepareBannerSub = this.prepareBanner.querySelector("#prepare-banner-sub")!;

    this.goldShop = document.createElement("div");
    this.goldShop.id = "gold-shop";
    this.goldShop.className =
      "hidden absolute top-[58%] left-1/2 z-[16] w-full max-w-lg -translate-x-1/2 -translate-y-1/2 px-4 pointer-events-auto";
    this.goldShop.innerHTML = `
      <div class="hud-panel p-5 text-left">
        <h3 class="font-display text-xl text-throne-gold text-center">Altın Dükkanı</h3>
        <p id="shop-gold-balance" class="text-center text-amber-200 mt-2 mb-4">Altın: 0</p>
        <div class="flex flex-col gap-2 text-sm">
          <button type="button" id="shop-buy-hp" class="shop-buy px-3 py-2 border border-stone-600 text-stone-200 hover:bg-stone-800/40 text-left"></button>
          <button type="button" id="shop-buy-melee" class="shop-buy px-3 py-2 border border-stone-600 text-stone-200 hover:bg-stone-800/40 text-left"></button>
          <div class="border border-stone-700 rounded-sm p-2">
            <p class="text-stone-400 text-xs mb-2">Beceri seç (1–3), sonra soğuma azalt:</p>
            <div class="flex gap-2 justify-center mb-2">
              <button type="button" data-skill-pick="0" class="shop-skill-pick px-3 py-1 border border-throne-gold/50 text-throne-gold text-sm">1 Kesik</button>
              <button type="button" data-skill-pick="1" class="shop-skill-pick px-3 py-1 border border-stone-600 text-stone-300 text-sm">2 Sıçra</button>
              <button type="button" data-skill-pick="2" class="shop-skill-pick px-3 py-1 border border-stone-600 text-stone-300 text-sm">3 Kalkan</button>
            </div>
            <button type="button" id="shop-buy-skill" class="shop-buy w-full px-3 py-2 border border-stone-600 text-stone-200 hover:bg-stone-800/40 text-left"></button>
          </div>
          <button type="button" id="shop-buy-speed" class="shop-buy px-3 py-2 border border-stone-600 text-stone-200 hover:bg-stone-800/40 text-left"></button>
        </div>
        <button type="button" id="shop-continue" class="mt-4 w-full px-6 py-2 border border-throne-gold text-throne-gold font-display hover:bg-throne-gold/10">Devam Et — Sonraki Dalga</button>
      </div>
    `;
    this.root.appendChild(this.goldShop);
    this.shopGoldLabel = this.goldShop.querySelector("#shop-gold-balance")!;
    this.shopBuyBtns = {
      hp: this.goldShop.querySelector("#shop-buy-hp")!,
      melee: this.goldShop.querySelector("#shop-buy-melee")!,
      skill: this.goldShop.querySelector("#shop-buy-skill")!,
      speed: this.goldShop.querySelector("#shop-buy-speed")!,
    };
    this.shopSkillBtns = Array.from(
      this.goldShop.querySelectorAll<HTMLButtonElement>(".shop-skill-pick"),
    );
    for (const btn of this.shopSkillBtns) {
      btn.addEventListener("click", () => {
        if (this.shopInputLocked) return;
        this.shopSkillPick = Number(btn.dataset.skillPick ?? 0);
        this.updateShopSkillPickUi();
      });
    }
    for (const key of Object.keys(this.shopBuyBtns) as ShopBuyId[]) {
      this.shopBuyBtns[key].addEventListener("click", () => {
        if (this.shopInputLocked) return;
        this.onShopBuyCb?.(key, this.shopSkillPick);
      });
    }
    this.goldShop.querySelector("#shop-continue")!.addEventListener("click", () => {
      if (this.shopInputLocked) return;
      this.onShopContinueCb?.();
    });

    this.overlay = document.createElement("div");
    this.overlay.className =
      "absolute inset-0 flex items-center justify-center bg-throne-shadow/90 pointer-events-auto";
    this.overlay.innerHTML = `
      <div class="max-w-lg text-center px-8">
        <h1 class="font-display text-4xl text-throne-gold mb-2">Shadow of the Throne</h1>
        <p class="text-stone-400 text-sm mb-6">Tahtın Gölgesi — Dikey Dilim v0.1</p>
        <p class="text-stone-300 text-base leading-relaxed mb-8 font-body">${STORY_PREMISE.replace(/\n/g, "<br/>")}</p>
        <button id="btn-start" class="px-8 py-3 border-2 border-throne-gold text-throne-gold font-display hover:bg-throne-gold/10 transition">Taht Avlusuna Gir</button>
        <p class="text-xs text-stone-500 mt-6">Ses için başlat düğmesine tıklayın (tarayıcı politikası)</p>
      </div>
    `;
    this.root.appendChild(this.overlay);
  }

  onPauseResume(handler: () => void): void {
    this.onResumeCb = handler;
  }

  onToggleMute(handler: () => void): void {
    this.onMuteCb = handler;
  }

  onMusicVolumeChange(handler: (linear01: number) => void): void {
    this.onMusicVolumeCb = handler;
  }

  onSfxVolumeChange(handler: (linear01: number) => void): void {
    this.onSfxVolumeCb = handler;
  }

  private setSliderPct(slider: HTMLInputElement, label: HTMLElement, linear01: number): void {
    const pct = Math.round(Math.min(1, Math.max(0, linear01)) * 100);
    slider.value = String(pct);
    label.textContent = `${pct}%`;
  }

  setPauseMusicVolume(linear01: number): void {
    this.setSliderPct(this.musicVolumeSlider, this.musicVolumeValueLabel, linear01);
  }

  setPauseSfxVolume(linear01: number): void {
    this.setSliderPct(this.sfxVolumeSlider, this.sfxVolumeValueLabel, linear01);
  }

  showPauseMenu(show: boolean, volumes?: { music: number; sfx: number }): void {
    this.pauseMenu.classList.toggle("hidden", !show);
    if (show && volumes) {
      this.setPauseMusicVolume(volumes.music);
      this.setPauseSfxVolume(volumes.sfx);
    }
  }

  onRestart(handler: () => void): void {
    this.onRestartCb = handler;
  }

  onShopContinue(handler: () => void): void {
    this.onShopContinueCb = handler;
  }

  onShopBuy(handler: (item: ShopBuyId, skillIndex: number) => boolean): void {
    this.onShopBuyCb = handler;
  }

  isShopOpen(): boolean {
    return this.shopUiOpen;
  }

  showShop(show: boolean, player?: Player): void {
    if (show) {
      if (!player) return;
      this.shopUiOpen = true;
      this.prepareBanner.classList.add("hidden");
      this.goldShop.classList.remove("hidden");
      this.armShopInputGrace(player);
      this.updateShopSkillPickUi();
    } else {
      this.shopUiOpen = false;
      this.prepareBanner.classList.add("hidden");
      this.clearShopInputGrace();
      this.goldShop.classList.add("hidden");
    }
  }

  /** @deprecated Use showShop(true, player) */
  openGoldShop(player: Player): void {
    this.showShop(true, player);
  }

  /** @deprecated Use showShop(false) */
  closeGoldShop(): void {
    this.showShop(false);
  }

  isShopInputLocked(): boolean {
    return this.shopInputLocked;
  }

  private armShopInputGrace(player: Player): void {
    this.clearShopInputGrace();
    this.shopInputLocked = true;
    this.goldShop.classList.add("pointer-events-none");
    this.setShopButtonsDisabled(true);
    this.shopInputUnlockHandle = window.setTimeout(() => {
      this.shopInputLocked = false;
      this.goldShop.classList.remove("pointer-events-none");
      this.setShopButtonsDisabled(false);
      this.refreshGoldShop(player);
      this.shopInputUnlockHandle = 0;
    }, SHOP_INPUT_GRACE_S * 1000);
  }

  private clearShopInputGrace(): void {
    if (this.shopInputUnlockHandle) {
      window.clearTimeout(this.shopInputUnlockHandle);
      this.shopInputUnlockHandle = 0;
    }
    this.shopInputLocked = false;
    this.goldShop.classList.remove("pointer-events-none");
  }

  private setShopButtonsDisabled(disabled: boolean): void {
    for (const key of Object.keys(this.shopBuyBtns) as ShopBuyId[]) {
      this.shopBuyBtns[key].disabled = disabled;
    }
    for (const btn of this.shopSkillBtns) {
      btn.disabled = disabled;
    }
    (this.goldShop.querySelector("#shop-continue") as HTMLButtonElement).disabled = disabled;
  }

  private updateShopSkillPickUi(): void {
    for (let i = 0; i < this.shopSkillBtns.length; i++) {
      const btn = this.shopSkillBtns[i]!;
      const on = i === this.shopSkillPick;
      btn.className = on
        ? "shop-skill-pick px-3 py-1 border border-throne-gold text-throne-gold text-sm ring-1 ring-throne-gold/60"
        : "shop-skill-pick px-3 py-1 border border-stone-600 text-stone-300 text-sm";
    }
  }

  refreshGoldShop(player: Player): void {
    this.shopGoldLabel.textContent = `Altın: ${player.gold}`;
    this.shopBuyBtns.hp.textContent = `Can ↑ +${SHOP_HP_BONUS} (maliyet: ${player.getHpShopCost()} altın)`;
    this.shopBuyBtns.melee.textContent = `Yakın hasar +${SHOP_MELEE_BONUS} (${SHOP_MELEE_COST} altın)`;
    this.shopBuyBtns.skill.textContent = `Seçili beceri soğuma −%15 (${SHOP_SKILL_COST} altın)`;
    this.shopBuyBtns.speed.textContent = `Hareket hızı +${SHOP_SPEED_BONUS} (${SHOP_SPEED_COST} altın)`;

    const setDisabled = (btn: HTMLButtonElement, afford: boolean) => {
      btn.disabled = !afford;
      btn.classList.toggle("opacity-40", !afford);
      btn.classList.toggle("cursor-not-allowed", !afford);
    };
    setDisabled(this.shopBuyBtns.hp, player.gold >= player.getHpShopCost());
    setDisabled(this.shopBuyBtns.melee, player.gold >= SHOP_MELEE_COST);
    setDisabled(this.shopBuyBtns.skill, player.gold >= SHOP_SKILL_COST);
    setDisabled(this.shopBuyBtns.speed, player.gold >= SHOP_SPEED_COST);
  }

  setMuteLabel(muted: boolean): void {
    this.muteBtn.textContent = muted ? "Ses: Kapalı" : "Ses: Açık";
  }

  onStart(handler: () => void): void {
    this.overlay.querySelector("#btn-start")!.addEventListener("click", () => {
      handler();
    });
  }

  setPhase(phase: GamePhase, player?: Player, waves?: WaveManager): void {
    if (phase === "title") {
      this.overlay.classList.remove("hidden");
      this.hud.classList.add("hidden");
    } else {
      this.overlay.classList.add("hidden");
      this.hud.classList.remove("hidden");
    }
    if (phase === "victory" || phase === "defeat") {
      if (player && waves) this.updateHud(player, waves);
      this.showEndScreen(phase, player);
    }
  }

  private showEndScreen(phase: "victory" | "defeat", player?: Player): void {
    this.overlay.classList.remove("hidden");
    this.overlay.className =
      "absolute inset-0 flex items-center justify-center bg-throne-shadow/72 pointer-events-auto";
    const inner = this.overlay.querySelector("div")!;
    if (phase === "victory") {
      const kills = player?.kills ?? 0;
      const gold = player?.gold ?? 0;
      inner.innerHTML = `
        <h1 class="font-display text-3xl text-throne-gold mb-4">Avlu Temizlendi</h1>
        <p class="text-stone-300 font-body mb-4">Muhafızlar düştü. Tahtın gölgesi inceldi — saray kapıları sana açılıyor. Bu dilim burada sona eriyor; yol devam edecek.</p>
        <p class="text-amber-200/95 font-display text-lg mb-6">İmha: ${kills} · Altın: ${gold}</p>
        <button id="btn-restart" class="px-6 py-2 border border-throne-gold text-throne-gold font-display">Yeniden Dene</button>
      `;
    } else {
      inner.innerHTML = `
        <h1 class="font-display text-3xl text-throne-blood mb-4">Gölge Seni Yuttu</h1>
        <p class="text-stone-300 font-body mb-6">Kaelen düştü. Taht hâlâ usurpatorun elinde — bir kez daha dene.</p>
        <button id="btn-restart" class="px-6 py-2 border border-throne-gold text-throne-gold font-display">Yeniden Dene</button>
      `;
    }
    inner.querySelector("#btn-restart")!.addEventListener("click", () => this.onRestartCb?.());
  }

  updateHud(player: Player, waves: WaveManager): void {
    const pct = (player.hp / player.maxHp) * 100;
    this.hpBar.style.width = `${pct}%`;
    this.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    if (waves.isCampaignVictory()) {
      this.prepareBanner.classList.add("hidden");
      this.waveText.textContent = `Dalga ${waves.totalWaves} / ${waves.totalWaves} — Temizlendi`;
      this.waveText.className = "font-display text-throne-gold";
    } else if (waves.betweenWaves) {
      this.waveText.textContent = `Dalga ${waves.defeatedWaves} / ${waves.totalWaves}`;
      this.waveText.className = "font-display text-throne-gold";
      if (this.shopUiOpen) {
        this.prepareBanner.classList.add("hidden");
      } else {
        this.prepareBanner.classList.remove("hidden");
        this.prepareBannerSub.textContent = `Dalga ${waves.defeatedWaves} / ${waves.totalWaves} temizlendi — sonraki dalga geliyor`;
      }
    } else {
      this.waveText.textContent = `Dalga ${Math.min(waves.wave, waves.totalWaves)} / ${waves.totalWaves}`;
      this.waveText.className = "font-display text-throne-gold";
      this.prepareBanner.classList.add("hidden");
    }
    this.killsText.textContent = `İmha: ${player.kills}`;
    this.goldText.textContent = `Altın: ${player.gold}`;

    for (let i = 0; i < 3; i++) {
      const cd = player.skillCooldowns[i]!;
      const el = this.skillEls[i]!;
      const ring = this.skillRingProgress[i]!;
      const dim = this.skillCdDims[i]!;
      const num = this.skillCdNums[i]!;
      const key = this.skillKeys[i]!;
      const maxCd = player.getSkillBaseCooldown(i);

      if (cd > 0) {
        el.classList.add("skill-cooldown");
        el.classList.remove("skill-ready");
        const frac = cd / maxCd;
        ring.style.strokeDashoffset = String(this.skillRingCirc * (1 - frac));
        ring.style.opacity = "1";
        dim.style.opacity = "1";
        key.style.visibility = "hidden";
        num.style.opacity = "1";
        num.textContent = cd >= 1 ? String(Math.ceil(cd)) : cd.toFixed(1);
        el.title = `${cd.toFixed(1)} sn bekleme`;
      } else {
        el.classList.remove("skill-cooldown");
        el.classList.add("skill-ready");
        ring.style.strokeDashoffset = String(0);
        ring.style.opacity = "0";
        dim.style.opacity = "0";
        key.style.visibility = "visible";
        num.style.opacity = "0";
        num.textContent = "";
        el.title = "Hazır";
      }
    }

    this.charList.innerHTML = player.inventory.map((i) => `<li>${i}</li>`).join("");
  }

  toggleInventory(open: boolean): void {
    this.inventoryOpen = open;
    this.charPanel.classList.toggle("hidden", !open);
  }

  isInventoryOpen(): boolean {
    return this.inventoryOpen;
  }

  flashToast(msg: string, ms = 2000): void {
    this.toast.textContent = msg;
    this.toast.classList.remove("hidden");
    window.setTimeout(() => this.toast.classList.add("hidden"), ms);
  }

  hideToast(): void {
    this.toast.classList.add("hidden");
  }

  waveAnnouncement(wave: number): void {
    if (wave <= 2) this.flashToast(`Dalga ${wave}`, 1500);
  }
}