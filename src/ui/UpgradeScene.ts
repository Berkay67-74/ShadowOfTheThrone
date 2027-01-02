import {
  UPGRADE_HEAL_COST,
  UPGRADE_HEAL_FRAC,
  UPGRADE_HP_BONUS,
  UPGRADE_MELEE_BONUS,
  UPGRADE_SPEED_BONUS,
} from "@/game/constants";
import type { Player } from "@/game/entities/Player";

export type UpgradePurchaseId =
  | "maxHp"
  | "melee"
  | "speed"
  | "skill0"
  | "skill1"
  | "skill2"
  | "heal";

export class UpgradeScene {
  readonly root: HTMLElement;
  private goldEl: HTMLElement;
  private statHp: HTMLElement;
  private statMelee: HTMLElement;
  private statSpeed: HTMLElement;
  private statSkills: HTMLElement;
  private buttons: Record<UpgradePurchaseId, HTMLButtonElement>;
  private continueBtn: HTMLButtonElement;
  private onContinueCb: (() => void) | null = null;
  private onBuyCb: ((id: UpgradePurchaseId) => boolean) | null = null;

  constructor(container: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "upgrade-scene";
    this.root.className =
      "hidden absolute inset-0 z-[25] flex items-center justify-center pointer-events-auto bg-gradient-to-b from-[#0a0612] via-[#12081c] to-[#050308]";
    this.root.innerHTML = `
      <div class="w-full max-w-5xl px-6 py-8 flex flex-col lg:flex-row gap-8 items-start justify-center">
        <div class="flex-1 text-center lg:text-left">
          <h1 class="font-display text-5xl md:text-6xl text-throne-gold tracking-wide drop-shadow-lg">Yükseltme</h1>
          <p class="text-stone-400 mt-3 text-sm font-body max-w-md mx-auto lg:mx-0">Taht gölgesinden kazanılan güç — bir sonraki dalgaya hazırlan.</p>
          <p id="upgrade-gold" class="mt-6 text-2xl text-amber-200 font-display">Altın: 0</p>
        </div>
        <aside class="w-full lg:w-72 hud-panel p-4 shrink-0 border border-stone-700">
          <h2 class="font-display text-throne-gold text-lg mb-3 text-center">Özellikler</h2>
          <ul class="text-sm text-stone-300 space-y-2 font-body">
            <li><span class="text-stone-500">Can:</span> <span id="upgrade-stat-hp">—</span></li>
            <li><span class="text-stone-500">Yakın hasar:</span> <span id="upgrade-stat-melee">—</span></li>
            <li><span class="text-stone-500">Hareket:</span> <span id="upgrade-stat-speed">—</span></li>
            <li class="pt-2 border-t border-stone-700"><span class="text-stone-500">Beceri soğuma:</span>
              <ul id="upgrade-stat-skills" class="mt-1 text-xs text-stone-400 space-y-0.5"></ul>
            </li>
          </ul>
        </aside>
        <div class="w-full lg:max-w-md flex flex-col gap-2">
          <button type="button" data-upgrade="maxHp" class="upgrade-buy px-4 py-3 hud-panel border border-stone-600 text-left text-stone-200 hover:border-throne-gold/50 text-sm"></button>
          <button type="button" data-upgrade="melee" class="upgrade-buy px-4 py-3 hud-panel border border-stone-600 text-left text-stone-200 hover:border-throne-gold/50 text-sm"></button>
          <button type="button" data-upgrade="speed" class="upgrade-buy px-4 py-3 hud-panel border border-stone-600 text-left text-stone-200 hover:border-throne-gold/50 text-sm"></button>
          <button type="button" data-upgrade="skill0" class="upgrade-buy px-4 py-3 hud-panel border border-stone-600 text-left text-stone-200 hover:border-throne-gold/50 text-sm"></button>
          <button type="button" data-upgrade="skill1" class="upgrade-buy px-4 py-3 hud-panel border border-stone-600 text-left text-stone-200 hover:border-throne-gold/50 text-sm"></button>
          <button type="button" data-upgrade="skill2" class="upgrade-buy px-4 py-3 hud-panel border border-stone-600 text-left text-stone-200 hover:border-throne-gold/50 text-sm"></button>
          <button type="button" data-upgrade="heal" class="upgrade-buy px-4 py-3 hud-panel border border-stone-600 text-left text-stone-200 hover:border-throne-gold/50 text-sm"></button>
          <button type="button" id="upgrade-continue" class="mt-4 w-full px-6 py-3 border-2 border-throne-gold text-throne-gold font-display hover:bg-throne-gold/10">Devam Et — Sonraki Dalga</button>
        </div>
      </div>
    `;
    container.appendChild(this.root);

    this.goldEl = this.root.querySelector("#upgrade-gold")!;
    this.statHp = this.root.querySelector("#upgrade-stat-hp")!;
    this.statMelee = this.root.querySelector("#upgrade-stat-melee")!;
    this.statSpeed = this.root.querySelector("#upgrade-stat-speed")!;
    this.statSkills = this.root.querySelector("#upgrade-stat-skills")!;

    const ids: UpgradePurchaseId[] = [
      "maxHp",
      "melee",
      "speed",
      "skill0",
      "skill1",
      "skill2",
      "heal",
    ];
    this.buttons = {} as Record<UpgradePurchaseId, HTMLButtonElement>;
    for (const id of ids) {
      const btn = this.root.querySelector(`[data-upgrade="${id}"]`) as HTMLButtonElement;
      this.buttons[id] = btn;
      btn.addEventListener("click", () => {
        if (this.onBuyCb?.(id)) this.refresh(this.lastPlayer!);
      });
    }
    this.continueBtn = this.root.querySelector("#upgrade-continue")!;
    this.continueBtn.addEventListener("click", () => this.onContinueCb?.());
  }

  private lastPlayer: Player | null = null;

  onContinue(handler: () => void): void {
    this.onContinueCb = handler;
  }

  onBuy(handler: (id: UpgradePurchaseId) => boolean): void {
    this.onBuyCb = handler;
  }

  isOpen(): boolean {
    return !this.root.classList.contains("hidden");
  }

  open(player: Player): void {
    this.lastPlayer = player;
    player.beginUpgradeScene();
    this.root.classList.remove("hidden");
    this.refresh(player);
  }

  close(): void {
    this.root.classList.add("hidden");
    this.lastPlayer = null;
  }

  refresh(player: Player): void {
    this.lastPlayer = player;
    this.goldEl.textContent = `Altın: ${player.gold}`;
    this.statHp.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    this.statMelee.textContent = String(player.getMeleeDamage());
    this.statSpeed.textContent = player.getMoveSpeed().toFixed(1);

    const skillNames = ["Kesik", "Sıçra", "Kalkan"];
    this.statSkills.innerHTML = skillNames
      .map((name, i) => `<li>${name}: ${player.getSkillBaseCooldown(i).toFixed(1)} sn</li>`)
      .join("");

    const afford = (cost: number) => player.gold >= cost;
    const setBtn = (id: UpgradePurchaseId, label: string, cost: number, enabled: boolean) => {
      const btn = this.buttons[id];
      btn.textContent = `${label} — ${cost} altın`;
      const ok = enabled && afford(cost);
      btn.disabled = !ok;
      btn.classList.toggle("opacity-40", !ok);
      btn.classList.toggle("cursor-not-allowed", !ok);
    };

    setBtn(
      "maxHp",
      `Maks can +${UPGRADE_HP_BONUS}`,
      player.getMaxHpUpgradeCost(),
      true,
    );
    setBtn(
      "melee",
      `Yakın hasar +${UPGRADE_MELEE_BONUS}`,
      player.getMeleeUpgradeCost(),
      true,
    );
    setBtn(
      "speed",
      `Hız +${UPGRADE_SPEED_BONUS}`,
      player.getSpeedUpgradeCost(),
      true,
    );
    setBtn(
      "skill0",
      `Kesik soğuma −%12`,
      player.getSkillUpgradeCost(0),
      true,
    );
    setBtn(
      "skill1",
      `Sıçra soğuma −%13`,
      player.getSkillUpgradeCost(1),
      true,
    );
    setBtn(
      "skill2",
      `Kalkan soğuma −%15`,
      player.getSkillUpgradeCost(2),
      true,
    );

    const healOk = player.canBuyHealUpgrade();
    setBtn(
      "heal",
      `Can yenile +%${Math.round(UPGRADE_HEAL_FRAC * 100)} (tek sefer)`,
      UPGRADE_HEAL_COST,
      healOk,
    );
    if (!healOk) {
      this.buttons.heal.textContent = player.isHealBoughtThisScene()
        ? "İyileşme — bu mola için alındı"
        : "İyileşme — can dolu";
      this.buttons.heal.disabled = true;
      this.buttons.heal.classList.add("opacity-40", "cursor-not-allowed");
    }
  }
}