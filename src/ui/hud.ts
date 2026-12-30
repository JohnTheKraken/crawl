import { InteractTarget } from '../engine/playerController';
import {
  canPlaceGridItem,
  getContainerWeight,
  getItemDims,
  getItemWeight,
  getUsedCellsCount,
  GRID_ITEM_SPECS,
  GridContainer,
} from '../game/inventory';
import { formatMaterialCost, GameSimulation } from '../game/simulation';
import {
  ARMOR_ORDER,
  ARMOR_SPECS,
  ArmorId,
  ControlMode,
  EnemyState,
  MODULE_DEFS,
  MODULE_ORDER,
  ModuleType,
  POI,
  QuestId,
  THROTTLE_SPECS,
  TRADE_ITEMS,
  WEAPON_ORDER,
  WEAPON_SPECS,
  WeaponId,
  WORLD_RADIUS,
} from '../game/types';

export interface HeldInventoryItem {
  sourceContainerId: string;
  itemId: string;
  rotated: boolean;
}

export interface HUDCallbacks {
  onStartGame(): void;
  onRestartGame(): void;
  onCloseModal(): void;
  onRequestPointerLock(): void;
  onSelectBuildSlot(col: number, row: number): void;
  onSelectBuildModule(type: ModuleType): void;
  onRotateBuildModule(): void;
  onBuildModule(): void;
  onDismantleModule(): void;
  onRepairAllModules(): void;
  onCraftWeapon(id: WeaponId): void;
  onCraftAmmo(): void;
  onCraftArmor(id: ArmorId): void;
  onForgeHullPlating(): void;
  onDeployBackpack(): void;
  onEquipBackpack(packId: string): void;
  onOffloadToCrawler(containerId: string): void;
  onGridItemClick(containerId: string, itemId: string, shiftKey: boolean): void;
  onGridCellClick(containerId: string, x: number, y: number): void;
  onRotateHeldItem(): void;
  onCancelHeldItem(): void;
  onUseGridItem(containerId: string, itemId: string): void;
  onUpgradeChassis(): void;
  onBuyItem(itemId: string): void;
  onSellItem(itemId: string): void;
  onClaimQuest(id: QuestId): void;
  onToggleMute(): void;
}

export class GameHUD {
  private lastModalSignature = '';
  private hitFlashTimer = 0;
  private damageFlashTimer = 0;

  constructor(private root: HTMLElement, private cb: HUDCallbacks) {}

  triggerHitMarker(): void {
    this.hitFlashTimer = 0.16;
  }

  triggerDamageFlash(): void {
    this.damageFlashTimer = 0.32;
  }

  render(opts: {
    sim: GameSimulation;
    mode: ControlMode;
    playerX: number;
    playerZ: number;
    playerYaw: number;
    pointerLocked: boolean;
    interactTarget: InteractTarget | null;
    activeOutpost: POI | null;
    activeLootNodeId: string | null;
    activeBackpackId: string | null;
    cargoLockerOpen: boolean;
    heldItem: HeldInventoryItem | null;
    enemies: EnemyState[];
    buildCol: number;
    buildRow: number;
    buildType: ModuleType;
    buildRotation: number;
    gameOverReason: string | null;
    muted: boolean;
    dt: number;
  }): void {
    const { sim, mode } = opts;
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - opts.dt);
    if (this.damageFlashTimer > 0) this.damageFlashTimer = Math.max(0, this.damageFlashTimer - opts.dt);

    if (mode !== 'foot' && mode !== 'helm' && mode !== 'cannon') {
      const packSig = sim.deployedBackpacks
        .map((d) => `${d.backpack.id}:${d.backpack.items.map((i) => `${i.id}@${i.x},${i.y},${i.rotated ? 1 : 0},${i.quantity}`).join(';')}`)
        .join('/');
      const lootContainer = opts.activeLootNodeId ? sim.openHarvestNodeContainer(opts.activeLootNodeId) : null;
      const lootSig = lootContainer
        ? lootContainer.items.map((i) => `${i.id}@${i.x},${i.y},${i.quantity}`).join(';')
        : '';

      const sig = [
        mode,
        opts.buildCol,
        opts.buildRow,
        opts.buildType,
        opts.buildRotation,
        Math.floor(sim.crawler.scrap),
        Math.floor(sim.crawler.timber),
        Math.floor(sim.crawler.alloy),
        Math.floor(sim.crawler.cloth),
        Math.floor(sim.crawler.credits),
        Math.floor(sim.crawler.fuel),
        Math.floor(sim.crawler.waterReserve),
        Math.floor(sim.crawler.hull),
        sim.crawler.relics,
        sim.crawler.tier,
        sim.crawler.modules.map((m) => `${m.id}:${Math.floor(m.hp)}`).join(','),
        sim.player.equippedWeapon,
        sim.player.unlockedWeapons.join(','),
        sim.player.equippedArmor,
        sim.player.unlockedArmors.join(','),
        sim.player.ammo,
        Math.floor(sim.player.health),
        Math.floor(sim.player.hydration),
        sim.pockets.items.map((i) => `${i.id}@${i.x},${i.y},${i.quantity}`).join(';'),
        sim.wornBackpack?.id ?? 'none',
        sim.wornBackpack?.items.length ?? 0,
        packSig,
        opts.activeLootNodeId ?? '',
        lootSig,
        opts.activeBackpackId ?? '',
        opts.cargoLockerOpen ? '1' : '0',
        opts.heldItem ? `${opts.heldItem.sourceContainerId}:${opts.heldItem.itemId}:${opts.heldItem.rotated ? 1 : 0}` : '',
        opts.activeOutpost?.id ?? '',
        sim.quests.map((q) => `${q.progress}:${q.completed}:${q.claimed}`).join(','),
        opts.muted ? '1' : '0',
        opts.gameOverReason ?? '',
      ].join('|');

      if (sig === this.lastModalSignature) {
        if (mode === 'ledger') {
          this.drawRadarCanvas(sim, opts.playerX, opts.playerZ, opts.enemies);
        }
        return;
      }
      this.lastModalSignature = sig;

      if (mode === 'title') {
        this.renderTitleScreen();
      } else if (mode === 'build') {
        this.renderBuildModal(sim, opts.buildCol, opts.buildRow, opts.buildType, opts.buildRotation);
      } else if (mode === 'armory') {
        this.renderArmoryModal(sim);
      } else if (mode === 'smithy') {
        this.renderSmithyModal(sim);
      } else if (mode === 'inventory') {
        this.renderInventoryModal(
          sim,
          opts.playerX,
          opts.playerZ,
          opts.activeLootNodeId,
          opts.activeBackpackId,
          opts.cargoLockerOpen,
          opts.heldItem,
        );
      } else if (mode === 'trade' && opts.activeOutpost) {
        this.renderTradeModal(sim, opts.activeOutpost);
      } else if (mode === 'ledger') {
        this.renderLedgerModal(sim, opts.playerX, opts.playerZ, opts.enemies);
      } else if (mode === 'paused') {
        this.renderPauseModal(opts.muted);
      } else if (mode === 'gameover') {
        this.renderGameOverModal(sim, opts.gameOverReason ?? 'Lost to the desert wastes.');
      }
      return;
    }

    this.lastModalSignature = '';
    this.renderLiveHUD(opts);
  }

  private renderTitleScreen(): void {
    this.root.innerHTML = `
      <div class="title-overlay">
        <div>
          <span class="title-badge">DESERT MOBILE-BASE SURVIVAL · v0.3</span>
        </div>
        <div class="title-hero">
          <div class="title-logo">CRAWL</div>
          <p class="title-sub">
            Command a colossal tracked fortress grinding slowly across an unforgiving desert basin.
            Deploy your tactical backpack onto the sand to scavenge and pack multi-cell loot grids, haul it back to your
            Crawler, and construct Cannons, blocking Bulwark Walls, Crew Houses, Armories, and Smithies on your deck plots.
          </p>
          <div class="title-pillars">
            <div class="pillar-card">
              <strong>DEPLOYABLE TARKOV BACKPACK</strong>
              Drop your 3D rucksack on the ground [G], rotate &amp; pack scavenged loot grids, put it back on [E], and offload at deck.
            </div>
            <div class="pillar-card">
              <strong>BUILD ON DECK PLOTS</strong>
              Walk onto any open plot [E] or press [B] to construct Cannons, Bulwark Walls, Houses, Armories &amp; Smithies.
            </div>
            <div class="pillar-card">
              <strong>ARMORY &amp; SMITHY CRAFTING</strong>
              Craft Scatterguns, Rail Lances, Plasma Repeaters, and 4 tiers of forged Armor from scavenged loot.
            </div>
            <div class="pillar-card">
              <strong>SLOW CRAWL STRATEGY</strong>
              Set throttle at the Helm and step off—scavenge wrecks on foot while your massive base rolls forward.
            </div>
          </div>
          <button id="btn-start-crawl" class="btn-primary">BOARD THE CRAWLER</button>
        </div>
        <div style="font-family:var(--font-mono);font-size:12px;color:var(--text-dim);">
          WASD Move · G Deploy Backpack · I Rig/Inventory · E Search/Equip/Build · B Deck Plots · TAB Map &amp; Upgrades · H Foghorn
        </div>
      </div>
    `;
    this.root.querySelector('#btn-start-crawl')?.addEventListener('click', () => this.cb.onStartGame());
  }

  private renderLiveHUD(opts: {
    sim: GameSimulation;
    mode: ControlMode;
    playerX: number;
    playerZ: number;
    playerYaw: number;
    pointerLocked: boolean;
    interactTarget: InteractTarget | null;
    muted: boolean;
  }): void {
    const { sim, mode, playerX, playerZ, playerYaw, interactTarget, pointerLocked } = opts;
    const c = sim.crawler;
    const p = sim.player;
    const w = sim.weather;
    const weaponSpec = WEAPON_SPECS[p.equippedWeapon];
    const armorSpec = ARMOR_SPECS[p.equippedArmor];

    const compassMarkers: Array<{ label: string; angle: number; color: string }> = [
      { label: 'N', angle: 0, color: '#f5ebd8' },
      { label: 'E', angle: -Math.PI / 2, color: '#b4a38a' },
      { label: 'S', angle: Math.PI, color: '#b4a38a' },
      { label: 'W', angle: Math.PI / 2, color: '#b4a38a' },
    ];

    if (!p.onCrawler) {
      const angToCrawler = Math.atan2(-(c.x - playerX), -(c.z - playerZ));
      compassMarkers.push({
        label: `▲ CRAWLER ${Math.round(p.distanceFromCrawler)}m`,
        angle: angToCrawler,
        color: '#ffb703',
      });
    }

    // Compass beacon for deployed backpacks (your dropped pack always visible, nearby drifter packs within 90m)
    for (const dp of sim.deployedBackpacks) {
      const dPack = Math.hypot(dp.x - playerX, dp.z - playerZ);
      const isYours = dp.backpack.ownerLabel === 'Your Pack';
      if (isYours || dPack < 95) {
        const ang = Math.atan2(-(dp.x - playerX), -(dp.z - playerZ));
        compassMarkers.push({
          label: `${isYours ? '▣ YOUR PACK' : '▣ PACK'} ${Math.round(dPack)}m`,
          angle: ang,
          color: isYours ? '#ffe066' : '#38e2b5',
        });
      }
    }

    for (const poi of sim.pois) {
      if (!poi.discovered) continue;
      const dist = Math.hypot(poi.x - playerX, poi.z - playerZ);
      const ang = Math.atan2(-(poi.x - playerX), -(poi.z - playerZ));
      const tag =
        poi.kind === 'outpost'
          ? `◆ ${poi.name.split(' ')[0]} ${Math.round(dist)}m`
          : poi.kind === 'wreck'
            ? `✦ Wreck ${Math.round(dist)}m`
            : poi.kind === 'oasis'
              ? `● Oasis ${Math.round(dist)}m`
              : `☠ Camp ${Math.round(dist)}m`;
      const color =
        poi.kind === 'outpost'
          ? '#38e2b5'
          : poi.kind === 'oasis'
            ? '#46b6ff'
            : poi.kind === 'raider_camp'
              ? '#ff6b57'
              : '#f0a43b';
      compassMarkers.push({ label: tag, angle: ang, color });
    }

    const compassHtml = compassMarkers
      .map((m) => {
        let diff = m.angle - playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 1.3) return '';
        const pct = 50 - (diff / 1.3) * 48;
        return `<span class="compass-marker" style="left:${pct.toFixed(1)}%;color:${m.color}">${m.label}</span>`;
      })
      .join('');

    const activeQuest = sim.quests.find((q) => !q.claimed) ?? sim.quests[sim.quests.length - 1];
    const weatherClass =
      w.phase === 'storm' ? 'weather-storm' : w.phase === 'warning' ? 'weather-warning' : 'weather-clear';
    const weatherLabel =
      w.phase === 'storm'
        ? 'HABOOB SANDSTORM'
        : w.phase === 'warning'
          ? 'STORM APPROACHING'
          : w.phase === 'clearing'
            ? 'STORM CLEARING'
            : 'CLEAR SKIES';

    const hullPct = Math.round((c.hull / c.maxHull) * 100);
    const fuelPct = Math.round((c.fuel / c.maxFuel) * 100);
    const hpPct = Math.round((p.health / p.maxHealth) * 100);
    const hydPct = Math.round((p.hydration / p.maxHydration) * 100);

    const restedMins = Math.floor(p.restedBonusTimer / 60);
    const restedSecs = Math.floor(p.restedBonusTimer % 60)
      .toString()
      .padStart(2, '0');

    const packHudHtml = sim.wornBackpack
      ? `<div class="pack-hud-pill hud-box">
          <span style="color:${sim.wornBackpack.accentHex};font-weight:700;">PACK WORN · ${sim.wornBackpack.cols}×${sim.wornBackpack.rows}</span>
          <span>${getUsedCellsCount(sim.wornBackpack)}/${sim.wornBackpack.cols * sim.wornBackpack.rows} · ${getContainerWeight(sim.wornBackpack).toFixed(1)}kg</span>
        </div>`
      : `<div class="pack-hud-pill hud-box" style="border-color:rgba(56,226,181,0.65);color:#ccffef;">
          <span>PACK DEPLOYED ON GROUND</span>
          <span>+5% AGILITY</span>
        </div>`;

    const vignetteAlpha = Math.max(this.damageFlashTimer * 1.4, p.hydration < 18 ? 0.35 : 0);
    const stormEdge = w.intensity * 0.45;
    const vignetteStyle =
      vignetteAlpha > 0.01
        ? `box-shadow: inset 0 0 110px rgba(220, 42, 24, ${vignetteAlpha.toFixed(2)});`
        : stormEdge > 0.05
          ? `box-shadow: inset 0 0 130px rgba(196, 102, 34, ${stormEdge.toFixed(2)});`
          : '';

    const stationBanner =
      mode === 'helm'
        ? `<div class="station-banner">HELM CONTROL — [W/S] Throttle (${THROTTLE_SPECS[c.throttle].label}) · [A/D] Steer Tracks · [H] Foghorn · [E] Step Off (Rig Keeps Crawling!)</div>`
        : mode === 'cannon'
          ? `<div class="station-banner">DECK ARTILLERY — Aim with Mouse · [LMB] Fire Heavy Shell · [E] Dismount Cannon</div>`
          : '';

    const notifsHtml = sim.notifications
      .map((n) => `<div class="notif-item notif-${n.kind}">${n.text}</div>`)
      .join('');

    this.root.innerHTML = `
      <div class="hud-layer">
        <div class="screen-vignette" style="${vignetteStyle}"></div>

        <div class="compass-wrap hud-box">
          <div class="compass-strip">${compassHtml}</div>
          <div class="compass-meta">
            <span>${p.onCrawler ? 'ABOARD CRAWLER DECK' : `ON FOOT · ${Math.round(p.distanceFromCrawler)}m FROM RIG`}</span>
            <span>DAY ${sim.stats.daysElapsed} · ${c.cols}×${c.rows} PLOTS (${c.modules.length}/${c.cols * c.rows})</span>
          </div>
        </div>

        <div class="top-left-hud">
          <div class="weather-card hud-box">
            <span class="weather-pill ${weatherClass}">${weatherLabel}</span>
            <span>${p.sheltered ? 'SHELTERED' : 'EXPOSED'}</span>
          </div>
          ${packHudHtml}
          ${
            p.restedBonusTimer > 0
              ? `<div class="weather-card hud-box" style="border-color:rgba(232,185,106,0.65);color:#ffe4a3;">
                  <span>★ WELL-RESTED BUFF</span>
                  <span>${restedMins}:${restedSecs}</span>
                </div>`
              : ''
          }
          ${
            activeQuest
              ? `<div class="quest-tracker hud-box">
                  <div class="quest-tracker-label">${activeQuest.completed ? '★ QUEST READY [TAB]' : 'ACTIVE CONTRACT'}</div>
                  <div class="quest-tracker-title">${activeQuest.title}</div>
                  <div class="quest-tracker-obj">${activeQuest.objectiveText} (${activeQuest.progress}/${activeQuest.target})</div>
                </div>`
              : ''
          }
        </div>

        <div class="top-right-hud hud-box">
          <div class="crawler-header-row">
            <span style="font-family:var(--font-mono);font-size:12px;font-weight:800;color:var(--accent-amber);">CRAWLER STORES</span>
            <span class="throttle-badge">${THROTTLE_SPECS[c.throttle].label} · ${Math.abs(c.speed).toFixed(1)} m/s</span>
          </div>
          <div class="res-grid">
            <div class="res-cell"><span>SCRAP</span><strong>${Math.floor(c.scrap)}</strong></div>
            <div class="res-cell"><span>TIMBER</span><strong style="color:#d9a066">${Math.floor(c.timber)}</strong></div>
            <div class="res-cell"><span>ALLOY</span><strong style="color:#9ad1f5">${Math.floor(c.alloy)}</strong></div>
            <div class="res-cell"><span>CLOTH</span><strong style="color:#f0dfc4">${Math.floor(c.cloth)}</strong></div>
            <div class="res-cell"><span>FUEL</span><strong>${Math.floor(c.fuel)}/${c.maxFuel}L</strong></div>
            <div class="res-cell"><span>WATER</span><strong>${Math.floor(c.waterReserve)}/${c.maxWaterReserve}L</strong></div>
            <div class="res-cell"><span>CREDITS</span><strong style="color:var(--accent-amber)">${Math.floor(c.credits)}</strong></div>
            <div class="res-cell"><span>RELICS</span><strong style="color:#ffd75e">${c.relics}</strong></div>
          </div>
        </div>

        <div class="notif-feed">${notifsHtml}</div>

        <div class="reticle ${mode === 'cannon' ? 'cannon-mode' : ''} ${this.hitFlashTimer > 0 ? 'hit' : ''}"></div>

        ${
          interactTarget && mode === 'foot'
            ? `<div class="interact-prompt">${interactTarget.label}</div>`
            : ''
        }

        ${stationBanner}

        <div class="bottom-left-hud hud-box">
          <div class="vital-row">
            <div class="vital-head"><span>HEALTH</span><span>${Math.ceil(p.health)}/${p.maxHealth}</span></div>
            <div class="vital-track"><div class="vital-fill" style="width:${hpPct}%;background:#e85342"></div></div>
          </div>
          <div class="vital-row">
            <div class="vital-head"><span>HYDRATION (WATER)</span><span>${hydPct}%</span></div>
            <div class="vital-track"><div class="vital-fill" style="width:${hydPct}%;background:#3db6ff"></div></div>
          </div>
          <div class="vital-row">
            <div class="vital-head"><span>CRAWLER HULL</span><span>${Math.floor(c.hull)}/${c.maxHull}</span></div>
            <div class="vital-track"><div class="vital-fill" style="width:${hullPct}%;background:#f0a43b"></div></div>
          </div>
          <div class="vital-row">
            <div class="vital-head"><span>DIESEL TANK</span><span>${fuelPct}%</span></div>
            <div class="vital-track"><div class="vital-fill" style="width:${fuelPct}%;background:#d4c73b"></div></div>
          </div>
          <div class="shelter-tag">
            <span style="color:${armorSpec.accentHex}">${armorSpec.name} (${Math.round(armorSpec.damageReduction * 100)}% ARMOR)</span>
            <span>MEDKITS: ${p.medkits} [X]</span>
          </div>
        </div>

        <div class="bottom-right-hud hud-box">
          <div class="weapon-row">
            <span style="font-size:12px;color:${mode === 'cannon' ? '#f0a43b' : weaponSpec.accentHex};font-weight:700;">
              ${mode === 'cannon' ? 'TWIN DECK CANNON' : weaponSpec.name.toUpperCase()}
            </span>
            <span>
              <span class="ammo-big">${mode === 'cannon' ? '∞' : p.magAmmo}</span>
              <span style="font-size:12px;color:var(--text-dim);">/${mode === 'cannon' ? 'HE' : p.ammo}</span>
            </span>
          </div>
          <div class="controls-mini">
            <span class="key-chip">[G] Drop Pack</span>
            <span class="key-chip">[I] Rig/Pack</span>
            <span class="key-chip">[E] Loot/Use</span>
            <span class="key-chip">[B] Build Deck</span>
            <span class="key-chip">[Q] Drink</span>
            <span class="key-chip">[TAB] Map</span>
          </div>
        </div>

        ${
          !pointerLocked
            ? `<div id="btn-relock" class="pointer-hint">CLICK VIEWPORT TO LOCK MOUSE &amp; LOOK AROUND · [ESC] PAUSE</div>`
            : ''
        }
      </div>
    `;

    this.root.querySelector('#btn-relock')?.addEventListener('click', () => this.cb.onRequestPointerLock());
  }

  private renderBuildModal(
    sim: GameSimulation,
    selCol: number,
    selRow: number,
    selType: ModuleType,
    rotation: number,
  ): void {
    const c = sim.crawler;
    const occupied = sim.getModuleAt(selCol, selRow);
    const canBuild = sim.canPlaceModule(selType, selCol, selRow);
    const anyDamaged = c.modules.some((m) => m.hp < m.maxHp - 0.5);

    let gridButtons = '';
    for (let r = 0; r < c.rows; r++) {
      for (let col = 0; col < c.cols; col++) {
        const mod = sim.getModuleAt(col, r);
        const isSel = col === selCol && r === selRow;
        const hpTag = mod ? `<br><span style="font-size:9.5px;color:var(--text-dim)">${Math.ceil(mod.hp)}/${mod.maxHp} HP</span>` : '';
        const label = mod ? `${MODULE_DEFS[mod.type].shortName}${hpTag}` : `PLOT ${col + 1},${r + 1}<br><span style="font-size:9.5px;color:var(--accent-teal)">OPEN</span>`;
        gridButtons += `
          <button
            class="deck-slot-btn ${isSel ? 'selected' : ''} ${mod ? 'occupied' : ''}"
            data-slot-col="${col}"
            data-slot-row="${r}"
          >${label}</button>
        `;
      }
    }

    const moduleCards = MODULE_ORDER.map((type) => {
      const def = MODULE_DEFS[type];
      const active = type === selType;
      const affordable = sim.canAfford(def.cost).ok;
      return `
        <div class="module-card ${active ? 'selected' : ''}" data-mod-type="${type}">
          <div class="module-card-top">
            <span style="color:${def.accentHex}">${def.name}</span>
            <span style="color:${affordable ? '#d5f7e8' : '#ff9c8f'};font-size:11px;">${formatMaterialCost(def.cost)}</span>
          </div>
          <div class="module-card-desc">${def.description}</div>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="build-sidebar-wrap">
        <div class="build-panel">
          <div class="modal-head">
            <h2>DECK PLOTS (${c.cols}×${c.rows})</h2>
            <button id="btn-close-build" class="btn-secondary">CLOSE [B]</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;font-family:var(--font-mono);font-size:11px;padding:7px 8px;background:rgba(0,0,0,0.35);border-radius:4px;">
            <span>SCRAP <strong>${Math.floor(c.scrap)}</strong></span>
            <span>TIMBER <strong style="color:#d9a066">${Math.floor(c.timber)}</strong></span>
            <span>ALLOY <strong style="color:#9ad1f5">${Math.floor(c.alloy)}</strong></span>
            <span>CLOTH <strong style="color:#f0dfc4">${Math.floor(c.cloth)}</strong></span>
          </div>
          <div style="font-size:11px;color:var(--text-dim);font-family:var(--font-mono);display:flex;justify-content:space-between;">
            <span>▲ FRONT HELM BRIDGE</span>
            <span>FACING: <strong style="color:var(--accent-amber)">${rotation * 90}°</strong></span>
          </div>
          <div class="deck-grid-ui" style="grid-template-columns: repeat(${c.cols}, 1fr);">
            ${gridButtons}
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${
              occupied
                ? `<button id="btn-dismantle" class="btn-secondary btn-danger" style="flex:1">DISMANTLE ${MODULE_DEFS[occupied.type].shortName} (+65% LOOT)</button>`
                : `<button id="btn-construct" class="btn-primary" style="flex:1;padding:10px 14px;font-size:13px;" ${canBuild.ok ? '' : 'disabled'}>BUILD ${MODULE_DEFS[selType].shortName}</button>
                   <button id="btn-rotate" class="btn-secondary">ROTATE</button>`
            }
          </div>
          ${
            anyDamaged
              ? `<button id="btn-repair-mods" class="btn-secondary" style="border-color:var(--accent-teal);color:#ccffef;">REPAIR ALL DAMAGED WALLS &amp; BUILDINGS</button>`
              : ''
          }
          ${!occupied && !canBuild.ok ? `<div style="font-size:12px;color:#ff9c8f;font-family:var(--font-mono);">${canBuild.message}</div>` : ''}

          <div class="module-list">${moduleCards}</div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-build')?.addEventListener('click', () => this.cb.onCloseModal());
    this.root.querySelector('#btn-construct')?.addEventListener('click', () => this.cb.onBuildModule());
    this.root.querySelector('#btn-dismantle')?.addEventListener('click', () => this.cb.onDismantleModule());
    this.root.querySelector('#btn-rotate')?.addEventListener('click', () => this.cb.onRotateBuildModule());
    this.root.querySelector('#btn-repair-mods')?.addEventListener('click', () => this.cb.onRepairAllModules());

    this.root.querySelectorAll<HTMLButtonElement>('[data-slot-col]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectBuildSlot(Number(btn.dataset.slotCol), Number(btn.dataset.slotRow));
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-mod-type]').forEach((card) => {
      card.addEventListener('click', () => {
        this.cb.onSelectBuildModule(card.dataset.modType as ModuleType);
      });
    });
  }

  private renderArmoryModal(sim: GameSimulation): void {
    const c = sim.crawler;
    const p = sim.player;
    const ammoOk = sim.canAfford({ scrap: 10, alloy: 4 }).ok;

    const weaponRows = WEAPON_ORDER.map((id) => {
      const spec = WEAPON_SPECS[id];
      const unlocked = p.unlockedWeapons.includes(id);
      const equipped = p.equippedWeapon === id;
      const canCraft = sim.canAfford(spec.cost).ok;
      const btnText = equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `CRAFT (${formatMaterialCost(spec.cost)})`;
      return `
        <div class="trade-row" style="${equipped ? 'border-color:var(--accent-teal);background:rgba(56,226,181,0.1);' : ''}">
          <div>
            <div style="font-family:var(--font-mono);font-size:14px;font-weight:800;color:${spec.accentHex};">${spec.name}</div>
            <div style="font-size:12px;color:var(--text-dim);margin-top:2px;">${spec.description}</div>
            <div style="font-family:var(--font-mono);font-size:11px;color:#e8d8be;margin-top:5px;">
              DMG: ${spec.damage}${spec.pellets > 1 ? ` × ${spec.pellets} pellets` : ''} · MAG: ${spec.magSize} · FIRE RATE: ${(1 / spec.fireRate).toFixed(1)}/s${spec.splashRadius > 0 ? ` · SPLASH ${spec.splashRadius}m` : ''}
            </div>
          </div>
          <button
            class="${unlocked ? 'btn-secondary' : 'btn-primary'}"
            style="padding:9px 14px;font-size:11.5px;flex-shrink:0;"
            data-craft-weapon="${id}"
            ${equipped || (!unlocked && !canCraft) ? 'disabled' : ''}
          >${btnText}</button>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2>ARMORY — WEAPONS &amp; ORDNANCE BENCH</h2>
            <button id="btn-close-armory" class="btn-secondary">LEAVE [ESC]</button>
          </div>
          <div style="display:flex;gap:16px;flex-wrap:wrap;font-family:var(--font-mono);font-size:12px;padding:8px 12px;background:rgba(0,0,0,0.32);border-radius:4px;">
            <span>SCRAP: <strong>${Math.floor(c.scrap)}</strong></span>
            <span>TIMBER: <strong style="color:#d9a066">${Math.floor(c.timber)}</strong></span>
            <span>ALLOY: <strong style="color:#9ad1f5">${Math.floor(c.alloy)}</strong></span>
            <span>RELICS: <strong style="color:#ffd75e">${c.relics}</strong></span>
            <span>RESERVE AMMO: <strong style="color:var(--accent-amber)">${p.ammo}</strong></span>
          </div>
          <div class="trade-table">
            ${weaponRows}
            <div class="trade-row">
              <div>
                <div style="font-family:var(--font-mono);font-size:13.5px;font-weight:700;color:var(--accent-amber);">Press Ammunition Batch (+24 Rounds)</div>
                <div style="font-size:12px;color:var(--text-dim);">Craft fresh desert ordnance cartridges for all personal weapons.</div>
              </div>
              <button id="btn-craft-ammo" class="btn-secondary" ${ammoOk ? '' : 'disabled'}>CRAFT (10 Scrap · 4 Alloy)</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-armory')?.addEventListener('click', () => this.cb.onCloseModal());
    this.root.querySelector('#btn-craft-ammo')?.addEventListener('click', () => this.cb.onCraftAmmo());
    this.root.querySelectorAll<HTMLButtonElement>('[data-craft-weapon]').forEach((b) => {
      b.addEventListener('click', () => this.cb.onCraftWeapon(b.dataset.craftWeapon as WeaponId));
    });
  }

  private renderSmithyModal(sim: GameSimulation): void {
    const c = sim.crawler;
    const p = sim.player;
    const hullForgeOk = c.hull < c.maxHull - 0.5 && sim.canAfford({ scrap: 14, alloy: 5 }).ok;
    const anyDamagedMods = c.modules.some((m) => m.hp < m.maxHp - 0.5);

    const armorRows = ARMOR_ORDER.map((id) => {
      const spec = ARMOR_SPECS[id];
      const unlocked = p.unlockedArmors.includes(id);
      const equipped = p.equippedArmor === id;
      const canCraft = sim.canAfford(spec.cost).ok;
      const btnText = equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `FORGE (${formatMaterialCost(spec.cost)})`;
      return `
        <div class="trade-row" style="${equipped ? 'border-color:var(--accent-teal);background:rgba(56,226,181,0.1);' : ''}">
          <div>
            <div style="font-family:var(--font-mono);font-size:14px;font-weight:800;color:${spec.accentHex};">${spec.name}</div>
            <div style="font-size:12px;color:var(--text-dim);margin-top:2px;">${spec.description}</div>
            <div style="font-family:var(--font-mono);font-size:11px;color:#e8d8be;margin-top:5px;">
              DAMAGE REDUCTION: ${Math.round(spec.damageReduction * 100)}% · MAX HP: +${spec.maxHealthBonus} · STORM RESIST: ${Math.round(spec.stormResist * 100)}%
            </div>
          </div>
          <button
            class="${unlocked ? 'btn-secondary' : 'btn-primary'}"
            style="padding:9px 14px;font-size:11.5px;flex-shrink:0;"
            data-craft-armor="${id}"
            ${equipped || (!unlocked && !canCraft) ? 'disabled' : ''}
          >${btnText}</button>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2>SMITHY FORGE — ARMOR &amp; HULL REINFORCEMENT</h2>
            <button id="btn-close-smithy" class="btn-secondary">LEAVE [ESC]</button>
          </div>
          <div style="display:flex;gap:16px;flex-wrap:wrap;font-family:var(--font-mono);font-size:12px;padding:8px 12px;background:rgba(0,0,0,0.32);border-radius:4px;">
            <span>SCRAP: <strong>${Math.floor(c.scrap)}</strong></span>
            <span>ALLOY: <strong style="color:#9ad1f5">${Math.floor(c.alloy)}</strong></span>
            <span>CLOTH: <strong style="color:#f0dfc4">${Math.floor(c.cloth)}</strong></span>
            <span>RELICS: <strong style="color:#ffd75e">${c.relics}</strong></span>
            <span>HULL: <strong style="color:var(--accent-amber)">${Math.floor(c.hull)}/${c.maxHull}</strong></span>
          </div>
          <div class="trade-table">
            ${armorRows}
            <div class="trade-row">
              <div>
                <div style="font-family:var(--font-mono);font-size:13.5px;font-weight:700;color:var(--accent-amber);">Forge Reinforced Hull Plating (+95 Hull)</div>
                <div style="font-size:12px;color:var(--text-dim);">Hammer fresh desert-alloy plates onto the Crawler's main chassis.</div>
              </div>
              <button id="btn-forge-hull" class="btn-secondary" ${hullForgeOk ? '' : 'disabled'}>FORGE (14 Scrap · 5 Alloy)</button>
            </div>
            <div class="trade-row">
              <div>
                <div style="font-family:var(--font-mono);font-size:13.5px;font-weight:700;color:var(--accent-teal);">Repair All Deck Bulwark Walls &amp; Buildings</div>
                <div style="font-size:12px;color:var(--text-dim);">Restore full HP to every wall and structure on your Crawler deck.</div>
              </div>
              <button id="btn-smithy-repair-mods" class="btn-secondary" ${anyDamagedMods ? '' : 'disabled'}>${anyDamagedMods ? 'REPAIR ALL' : 'ALL 100% HP'}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-smithy')?.addEventListener('click', () => this.cb.onCloseModal());
    this.root.querySelector('#btn-forge-hull')?.addEventListener('click', () => this.cb.onForgeHullPlating());
    this.root.querySelector('#btn-smithy-repair-mods')?.addEventListener('click', () => this.cb.onRepairAllModules());
    this.root.querySelectorAll<HTMLButtonElement>('[data-craft-armor]').forEach((b) => {
      b.addEventListener('click', () => this.cb.onCraftArmor(b.dataset.craftArmor as ArmorId));
    });
  }

  private renderGridHtml(container: GridContainer, heldItem: HeldInventoryItem | null, sim: GameSimulation): string {
    const cellPx = 54;
    const gapPx = 2;
    const padPx = 3;

    // Resolve the actual item being held (if any) so we can highlight valid drop cells!
    let heldKind: GridContainer['items'][number]['kind'] | null = null;
    if (heldItem) {
      const findIn = (c: GridContainer | null | undefined) => c?.items.find((i) => i.id === heldItem.itemId);
      const found =
        findIn(sim.pockets) ??
        findIn(sim.wornBackpack) ??
        sim.deployedBackpacks.map((d) => findIn(d.backpack)).find(Boolean) ??
        Array.from(sim.nodeContainers.values()).map((c) => findIn(c)).find(Boolean);
      heldKind = found?.kind ?? null;
    }

    let cellsHtml = '';
    for (let y = 0; y < container.rows; y++) {
      for (let x = 0; x < container.cols; x++) {
        const canDrop =
          heldItem && heldKind
            ? canPlaceGridItem(
                container,
                heldKind,
                x,
                y,
                heldItem.rotated,
                heldItem.sourceContainerId === container.id ? heldItem.itemId : undefined,
              )
            : false;
        cellsHtml += `<div class="tarkov-cell ${canDrop ? 'can-drop' : ''}" data-grid-cell="${container.id}" data-cx="${x}" data-cy="${y}"></div>`;
      }
    }

    const itemsHtml = container.items
      .map((item) => {
        const spec = GRID_ITEM_SPECS[item.kind];
        const dims = getItemDims(item);
        const left = padPx + item.x * (cellPx + gapPx);
        const top = padPx + item.y * (cellPx + gapPx);
        const width = dims.w * cellPx + (dims.w - 1) * gapPx;
        const height = dims.h * cellPx + (dims.h - 1) * gapPx;
        const isHeld = heldItem?.itemId === item.id;
        return `
          <div
            class="tarkov-item ${isHeld ? 'held' : ''}"
            data-grid-item="${container.id}"
            data-item-id="${item.id}"
            title="${spec.name} (${dims.w}×${dims.h}, ${getItemWeight(item)}kg) — Click to pick up, Shift+Click to quick-transfer"
            style="left:${left}px;top:${top}px;width:${width}px;height:${height}px;border-color:${spec.accentHex};background:${spec.bgHex};"
          >
            <div class="tarkov-item-top">
              <span style="color:${spec.accentHex}">${spec.shortName}</span>
              ${dims.w >= 2 ? `<span style="color:var(--text-dim)">${dims.w}×${dims.h}</span>` : ''}
            </div>
            <div class="tarkov-item-bottom">
              <span>×${item.quantity}</span>
              ${
                spec.usable
                  ? `<button class="tarkov-use-btn" data-use-container="${container.id}" data-use-item="${item.id}">USE</button>`
                  : `<span style="font-size:9px;color:var(--text-dim)">${getItemWeight(item)}kg</span>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="tarkov-grid-wrap" style="grid-template-columns: repeat(${container.cols}, ${cellPx}px);">
        ${cellsHtml}
        ${itemsHtml}
      </div>
    `;
  }

  private renderInventoryModal(
    sim: GameSimulation,
    playerX: number,
    playerZ: number,
    activeLootNodeId: string | null,
    activeBackpackId: string | null,
    cargoLockerOpen: boolean,
    heldItem: HeldInventoryItem | null,
  ): void {
    const lootCache = activeLootNodeId ? sim.openHarvestNodeContainer(activeLootNodeId) : null;
    const focusedDeployed = activeBackpackId ? sim.getDeployedBackpackById(activeBackpackId) : null;
    const nearbyDeployed = focusedDeployed ?? sim.getNearbyDeployedBackpack(playerX, playerZ, 7.0);

    // Also allow looting a second nearby deployed backpack (e.g. your dropped pack beside a Fallen Drifter's pack!)
    const secondaryDeployed =
      nearbyDeployed
        ? sim.deployedBackpacks.find(
            (d) =>
              d.backpack.id !== nearbyDeployed.backpack.id &&
              Math.hypot(playerX - d.x, playerZ - d.z) < 7.0,
          ) ?? null
        : null;

    // Resolve held item info for top guidance bar
    let heldBanner = '';
    if (heldItem) {
      const findIn = (c: GridContainer | null | undefined) => c?.items.find((i) => i.id === heldItem.itemId);
      const found =
        findIn(sim.pockets) ??
        findIn(sim.wornBackpack) ??
        sim.deployedBackpacks.map((d) => findIn(d.backpack)).find(Boolean) ??
        Array.from(sim.nodeContainers.values()).map((c) => findIn(c)).find(Boolean);
      if (found) {
        const spec = GRID_ITEM_SPECS[found.kind];
        const dims = getItemDims({ kind: found.kind, rotated: heldItem.rotated });
        heldBanner = `
          <div class="tarkov-held-banner">
            <span>HOLDING: <strong>${spec.name} ×${found.quantity}</strong> (${dims.w}×${dims.h}) — Click any highlighted cell to place</span>
            <div style="display:flex;gap:8px;">
              <button id="btn-rotate-item" class="btn-secondary">ROTATE [R]</button>
              <button id="btn-cancel-held" class="btn-secondary btn-danger">CANCEL</button>
            </div>
          </div>
        `;
      }
    }

    // Left column: Pockets + Worn Backpack status
    const wornPackSection = sim.wornBackpack
      ? `
        <div class="tarkov-section">
          <div class="tarkov-section-head">
            <span class="tarkov-section-title" style="color:${sim.wornBackpack.accentHex}">
              WORN: ${sim.wornBackpack.name.toUpperCase()} (${sim.wornBackpack.cols}×${sim.wornBackpack.rows})
            </span>
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);">
              ${getUsedCellsCount(sim.wornBackpack)}/${sim.wornBackpack.cols * sim.wornBackpack.rows} cells · ${getContainerWeight(sim.wornBackpack).toFixed(1)}/${sim.wornBackpack.maxWeightKg}kg
            </span>
          </div>
          <div class="tarkov-locked-box">
            <div>
              <strong>Backpack is strapped to your back.</strong> Deploy it onto the ground to open its grid, pack scavenged items, or drop weight before a fight.
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button id="btn-deploy-pack" class="btn-primary" style="padding:9px 16px;font-size:12px;">
                DEPLOY BACKPACK ON GROUND [G]
              </button>
              ${
                sim.player.onCrawler || cargoLockerOpen
                  ? `<button id="btn-offload-worn" class="btn-secondary" style="border-color:var(--accent-teal);color:#ccffef;">
                      OFFLOAD PACK TO CRAWLER STORES
                    </button>`
                  : ''
              }
            </div>
          </div>
        </div>
      `
      : `
        <div class="tarkov-section" style="border-color:rgba(56,226,181,0.5);">
          <div class="tarkov-section-head">
            <span class="tarkov-section-title" style="color:var(--accent-teal);">BACK SLOT EMPTY (+5% AGILITY)</span>
            ${
              nearbyDeployed
                ? `<button class="btn-primary" style="padding:8px 14px;font-size:11.5px;" data-equip-pack="${nearbyDeployed.backpack.id}">
                    PUT ON ${nearbyDeployed.backpack.name.toUpperCase()}
                  </button>`
                : ''
            }
          </div>
          <div style="font-size:12px;color:var(--text-dim);">
            ${
              nearbyDeployed
                ? 'Your deployed backpack is open on the ground in the right pane. Pack your loot, then click Put On to strap it back onto your back!'
                : 'No backpack is currently worn or within reach. Follow the yellow PACK marker on your compass to retrieve your dropped rucksack.'
            }
          </div>
        </div>
      `;

    // Right column sections: World Loot Cache, Deployed Ground Backpack(s), and/or Crawler Cargo Hold!
    const rightSections: string[] = [];

    if (cargoLockerOpen || sim.player.onCrawler) {
      const c = sim.crawler;
      rightSections.push(`
        <div class="tarkov-section" style="border-color:rgba(56,226,181,0.55);background:rgba(16,28,24,0.75);">
          <div class="tarkov-section-head">
            <span class="tarkov-section-title" style="color:var(--accent-teal);">CRAWLER CARGO LOCKER (ABOARD DECK)</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button id="btn-offload-pockets" class="btn-secondary">OFFLOAD POCKETS</button>
              ${
                nearbyDeployed
                  ? `<button class="btn-primary" style="padding:7px 14px;font-size:11.5px;" data-offload-id="${nearbyDeployed.backpack.id}">OFFLOAD GROUND PACK → CRAWLER</button>`
                  : ''
              }
            </div>
          </div>
          <div style="display:flex;gap:12px;flex-wrap:wrap;font-family:var(--font-mono);font-size:11.5px;color:var(--text-dim);">
            <span>SCRAP <strong style="color:var(--text-main)">${Math.floor(c.scrap)}/${c.maxScrap}</strong></span>
            <span>TIMBER <strong style="color:#d9a066">${Math.floor(c.timber)}</strong></span>
            <span>ALLOY <strong style="color:#9ad1f5">${Math.floor(c.alloy)}</strong></span>
            <span>CLOTH <strong style="color:#f0dfc4">${Math.floor(c.cloth)}</strong></span>
            <span>FUEL <strong>${Math.floor(c.fuel)}/${c.maxFuel}L</strong></span>
            <span>WATER <strong>${Math.floor(c.waterReserve)}/${c.maxWaterReserve}L</strong></span>
            <span>RELICS <strong style="color:#ffd75e">${c.relics}</strong></span>
          </div>
        </div>
      `);
    }

    if (lootCache) {
      rightSections.push(`
        <div class="tarkov-section" style="border-color:rgba(240,164,59,0.6);">
          <div class="tarkov-section-head">
            <span class="tarkov-section-title">SCAVENGE CACHE: ${lootCache.name.toUpperCase()}</span>
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);">
              Shift+Click to pack into ${nearbyDeployed ? nearbyDeployed.backpack.name : 'Belt Pockets'}
            </span>
          </div>
          ${
            lootCache.items.length > 0
              ? this.renderGridHtml(lootCache, heldItem, sim)
              : `<div style="font-family:var(--font-mono);font-size:12px;color:var(--accent-teal);padding:12px 0;">CACHE COMPLETELY LOOTED!</div>`
          }
        </div>
      `);
    }

    if (nearbyDeployed) {
      const bp = nearbyDeployed.backpack;
      const isSwapping = Boolean(sim.wornBackpack);
      rightSections.push(`
        <div class="tarkov-section" style="border-color:${bp.accentHex};">
          <div class="tarkov-section-head">
            <div>
              <span class="tarkov-section-title" style="color:${bp.accentHex}">
                GROUND PACK: ${bp.name.toUpperCase()} (${bp.cols}×${bp.rows})
              </span>
              <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-dim);">
                Owner: ${bp.ownerLabel} · ${getUsedCellsCount(bp)}/${bp.cols * bp.rows} cells · ${getContainerWeight(bp).toFixed(1)}/${bp.maxWeightKg}kg
              </div>
            </div>
            <button class="btn-primary" style="padding:8px 14px;font-size:11.5px;" data-equip-pack="${bp.id}">
              ${isSwapping ? 'SWAP BACKPACKS' : 'PUT BACKPACK ON'}
            </button>
          </div>
          ${this.renderGridHtml(bp, heldItem, sim)}
        </div>
      `);
    }

    if (secondaryDeployed) {
      const bp2 = secondaryDeployed.backpack;
      rightSections.push(`
        <div class="tarkov-section" style="border-color:${bp2.accentHex};">
          <div class="tarkov-section-head">
            <div>
              <span class="tarkov-section-title" style="color:${bp2.accentHex}">
                NEARBY PACK: ${bp2.ownerLabel.toUpperCase()} (${bp2.cols}×${bp2.rows})
              </span>
              <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-dim);">
                ${bp2.name} · ${getContainerWeight(bp2).toFixed(1)}/${bp2.maxWeightKg}kg
              </div>
            </div>
            <button class="btn-secondary" data-equip-pack="${bp2.id}">
              ${sim.wornBackpack ? 'SWAP TO THIS PACK' : 'PUT ON'}
            </button>
          </div>
          ${this.renderGridHtml(bp2, heldItem, sim)}
        </div>
      `);
    }

    if (!lootCache && !nearbyDeployed && !cargoLockerOpen && !sim.player.onCrawler) {
      rightSections.push(`
        <div class="tarkov-section">
          <div class="tarkov-section-title">GROUND SPACE EMPTY</div>
          <div style="font-size:12.5px;color:var(--text-dim);line-height:1.5;">
            Deploy your backpack on the ground <strong>[G]</strong> to organize your rucksack, or walk up to a desert Salvage Cache or Fallen Drifter's Pack and press <strong>[E]</strong> to scavenge.
          </div>
        </div>
      `);
    }

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="tarkov-modal">
          <div class="modal-head">
            <h2>TACTICAL RIG &amp; DEPLOYABLE BACKPACK</h2>
            <div style="display:flex;gap:8px;align-items:center;">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);">Click Pick/Place · [R] Rotate · Shift+Click Quick-Pack</span>
              <button id="btn-close-inv" class="btn-secondary">CLOSE [I / ESC]</button>
            </div>
          </div>

          ${heldBanner}

          <div class="tarkov-columns">
            <div class="tarkov-pane">
              <div class="tarkov-section">
                <div class="tarkov-section-head">
                  <span class="tarkov-section-title">BELT POCKETS (4×1)</span>
                  <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);">
                    Always worn · ${getContainerWeight(sim.pockets).toFixed(1)}kg
                  </span>
                </div>
                ${this.renderGridHtml(sim.pockets, heldItem, sim)}
              </div>
              ${wornPackSection}
            </div>

            <div class="tarkov-pane">
              ${rightSections.join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-inv')?.addEventListener('click', () => this.cb.onCloseModal());
    this.root.querySelector('#btn-deploy-pack')?.addEventListener('click', () => this.cb.onDeployBackpack());
    this.root.querySelector('#btn-rotate-item')?.addEventListener('click', () => this.cb.onRotateHeldItem());
    this.root.querySelector('#btn-cancel-held')?.addEventListener('click', () => this.cb.onCancelHeldItem());
    this.root.querySelector('#btn-offload-worn')?.addEventListener('click', () => {
      if (sim.wornBackpack) this.cb.onOffloadToCrawler(sim.wornBackpack.id);
    });
    this.root.querySelector('#btn-offload-pockets')?.addEventListener('click', () => {
      this.cb.onOffloadToCrawler(sim.pockets.id);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-offload-id]').forEach((b) => {
      b.addEventListener('click', () => this.cb.onOffloadToCrawler(b.dataset.offloadId!));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-equip-pack]').forEach((b) => {
      b.addEventListener('click', () => this.cb.onEquipBackpack(b.dataset.equipPack!));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-use-item]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.cb.onUseGridItem(b.dataset.useContainer!, b.dataset.useItem!);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-grid-item]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.cb.onGridItemClick(el.dataset.gridItem!, el.dataset.itemId!, ev.shiftKey);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-grid-cell]').forEach((el) => {
      el.addEventListener('click', () => {
        this.cb.onGridCellClick(el.dataset.gridCell!, Number(el.dataset.cx), Number(el.dataset.cy));
      });
    });
  }

  private renderTradeModal(sim: GameSimulation, outpost: POI): void {
    const c = sim.crawler;
    const rows = TRADE_ITEMS.map((item) => {
      return `
        <div class="trade-row">
          <div>
            <div style="font-family:var(--font-mono);font-size:13px;font-weight:700;">${item.label}</div>
            <div style="font-size:12px;color:var(--text-dim);margin-top:2px;">${item.description}</div>
          </div>
          <div style="display:flex;gap:8px;flex-shrink:0;">
            <button class="btn-secondary" data-buy="${item.id}" ${c.credits >= item.buyPrice ? '' : 'disabled'}>
              BUY (${item.buyPrice} Cr)
            </button>
            ${
              item.sellPrice > 0
                ? `<button class="btn-secondary" data-sell="${item.id}">SELL (+${item.sellPrice} Cr)</button>`
                : ''
            }
          </div>
        </div>
      `;
    }).join('');

    const readyQuests = sim.quests.filter((q) => q.completed && !q.claimed);

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2>${outpost.name} — FRONTIER BROKER</h2>
            <button id="btn-close-trade" class="btn-secondary">LEAVE [ESC]</button>
          </div>
          <div style="font-size:13px;color:var(--text-dim);">${outpost.description}</div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;font-family:var(--font-mono);font-size:12px;padding:8px 12px;background:rgba(0,0,0,0.3);border-radius:4px;">
            <span>CREDITS: <strong style="color:var(--accent-amber)">${Math.floor(c.credits)}</strong></span>
            <span>SCRAP: <strong>${Math.floor(c.scrap)}</strong></span>
            <span>TIMBER: <strong style="color:#d9a066">${Math.floor(c.timber)}</strong></span>
            <span>ALLOY: <strong style="color:#9ad1f5">${Math.floor(c.alloy)}</strong></span>
            <span>CLOTH: <strong style="color:#f0dfc4">${Math.floor(c.cloth)}</strong></span>
            <span>FUEL: <strong>${Math.floor(c.fuel)}L</strong></span>
            <span>WATER: <strong>${Math.floor(c.waterReserve)}L</strong></span>
            <span>RELICS: <strong style="color:#ffd75e">${c.relics}</strong></span>
          </div>

          ${
            readyQuests.length > 0
              ? readyQuests
                  .map(
                    (q) => `
                  <div class="quest-card ready">
                    <div>
                      <div style="font-family:var(--font-mono);font-size:12px;color:var(--accent-teal);">CONTRACT COMPLETE</div>
                      <strong>${q.title}</strong>
                    </div>
                    <button class="btn-primary" style="padding:8px 14px;font-size:12px;" data-claim="${q.id}">CLAIM REWARD</button>
                  </div>
                `,
                  )
                  .join('')
              : ''
          }

          <div class="trade-table">${rows}</div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-trade')?.addEventListener('click', () => this.cb.onCloseModal());
    this.root.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.addEventListener('click', () => this.cb.onBuyItem(b.dataset.buy!));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => {
      b.addEventListener('click', () => this.cb.onSellItem(b.dataset.sell!));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((b) => {
      b.addEventListener('click', () => this.cb.onClaimQuest(b.dataset.claim as QuestId));
    });
  }

  private renderLedgerModal(sim: GameSimulation, playerX: number, playerZ: number, enemies: EnemyState[]): void {
    const c = sim.crawler;
    const currentSpec = sim.getChassisSpec();
    const nextSpec = sim.getNextChassisSpec();
    const upgradeCheck = sim.canUpgradeChassis();

    const questsHtml = sim.quests
      .map((q) => {
        const cls = q.claimed ? 'claimed' : q.completed ? 'ready' : '';
        return `
          <div class="quest-card ${cls}">
            <div>
              <div style="font-family:var(--font-mono);font-size:12.5px;font-weight:700;">
                ${q.title} <span style="color:var(--text-dim);">(${q.progress}/${q.target})</span>
              </div>
              <div style="font-size:12px;color:var(--text-dim);margin-top:2px;">${q.objectiveText}</div>
              <div style="font-family:var(--font-mono);font-size:11px;color:var(--accent-amber);margin-top:4px;">
                Reward: ${q.rewardCredits} Cr · ${q.rewardScrap} Scrap · ${q.rewardFuel}L Fuel${q.rewardRelics ? ` · ${q.rewardRelics} Relic` : ''}
              </div>
            </div>
            ${
              q.completed && !q.claimed
                ? `<button class="btn-primary" style="padding:8px 14px;font-size:11px;" data-claim="${q.id}">CLAIM</button>`
                : `<span style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);">${q.claimed ? 'CLAIMED' : 'ACTIVE'}</span>`
            }
          </div>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2>DESERT BASIN MAP · CHASSIS UPGRADES · CONTRACTS</h2>
            <button id="btn-close-ledger" class="btn-secondary">CLOSE [TAB]</button>
          </div>
          <div class="ledger-cols">
            <div style="display:flex;flex-direction:column;gap:10px;align-items:center;">
              <canvas id="basin-radar" class="radar-canvas" width="300" height="300"></canvas>
              <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);text-align:center;">
                <span style="color:#ffb703">▲ Crawler</span> ·
                <span style="color:#ffffff">● You</span> ·
                <span style="color:#38e2b5">◆ Outpost</span> ·
                <span style="color:#f0a43b">✦ Wreck</span> ·
                <span style="color:#46b6ff">● Oasis</span> ·
                <span style="color:#ff5442">× Threat</span>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;">
              <div style="padding:12px;border:1px solid var(--border-amber);border-radius:5px;background:rgba(240,164,59,0.08);">
                <div style="font-family:var(--font-mono);font-size:11px;color:var(--accent-amber);">CURRENT CHASSIS TIER ${c.tier}/5</div>
                <div style="font-size:16px;font-weight:800;margin-top:2px;">${currentSpec.name}</div>
                <div style="font-size:12px;color:var(--text-dim);margin-top:3px;">${currentSpec.description}</div>
                ${
                  nextSpec
                    ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.12);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                        <div>
                          <div style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:var(--accent-teal);">NEXT: ${nextSpec.name}</div>
                          <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);">
                            Cost: ${nextSpec.scrapCost} Scrap · ${nextSpec.creditCost} Credits · ${nextSpec.relicCost} Relic(s)
                          </div>
                        </div>
                        <button id="btn-upgrade-chassis" class="btn-primary" style="padding:9px 16px;font-size:12px;" ${upgradeCheck.ok ? '' : 'disabled'}>
                          EXPAND CHASSIS
                        </button>
                      </div>`
                    : `<div style="margin-top:8px;font-family:var(--font-mono);font-size:12px;color:var(--accent-teal);">MAXIMUM LEVIATHAN SOVEREIGN CHASSIS REACHED!</div>`
                }
              </div>

              <div style="font-family:var(--font-mono);font-size:12px;color:var(--accent-amber);letter-spacing:0.08em;">DESERT CONTRACTS &amp; QUESTS</div>
              <div style="display:flex;flex-direction:column;gap:8px;">${questsHtml}</div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.drawRadarCanvas(sim, playerX, playerZ, enemies);

    this.root.querySelector('#btn-close-ledger')?.addEventListener('click', () => this.cb.onCloseModal());
    this.root.querySelector('#btn-upgrade-chassis')?.addEventListener('click', () => this.cb.onUpgradeChassis());
    this.root.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((b) => {
      b.addEventListener('click', () => this.cb.onClaimQuest(b.dataset.claim as QuestId));
    });
  }

  private drawRadarCanvas(sim: GameSimulation, playerX: number, playerZ: number, enemies: EnemyState[]): void {
    const canvas = this.root.querySelector<HTMLCanvasElement>('#basin-radar');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = (w * 0.45) / WORLD_RADIUS;

    ctx.fillStyle = '#18120c';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(240, 164, 59, 0.2)';
    ctx.lineWidth = 1;
    for (const r of [0.33, 0.66, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, WORLD_RADIUS * scale * r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const poi of sim.pois) {
      const px = cx + poi.x * scale;
      const py = cy + poi.z * scale;
      ctx.fillStyle = !poi.discovered
        ? 'rgba(180, 163, 138, 0.32)'
        : poi.kind === 'outpost'
          ? '#38e2b5'
          : poi.kind === 'oasis'
            ? '#46b6ff'
            : poi.kind === 'raider_camp'
              ? '#ff5442'
              : '#f0a43b';
      ctx.beginPath();
      ctx.arc(px, py, poi.kind === 'outpost' ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (poi.discovered) {
        ctx.fillStyle = '#e8d7bc';
        ctx.font = '9px monospace';
        ctx.fillText(poi.name.split(' ')[0], px + 6, py + 3);
      }
    }

    ctx.fillStyle = '#ff5442';
    for (const e of enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.x - sim.crawler.x, e.z - sim.crawler.z) > 260) continue;
      ctx.fillRect(cx + e.x * scale - 1.5, cy + e.z * scale - 1.5, 3, 3);
    }

    const crx = cx + sim.crawler.x * scale;
    const cry = cy + sim.crawler.z * scale;
    ctx.save();
    ctx.translate(crx, cry);
    ctx.rotate(-sim.crawler.yaw);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5, 6);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + playerX * scale, cy + playerZ * scale, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderPauseModal(muted: boolean): void {
    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card" style="max-width:440px;text-align:center;">
          <div class="modal-head">
            <h2>EXPEDITION PAUSED</h2>
          </div>
          <p style="font-size:13px;color:var(--text-dim);">
            Your Crawler engines idle while paused. Click Resume to re-enter the desert.
          </p>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button id="btn-resume" class="btn-primary">RESUME CRAWL</button>
            <button id="btn-mute" class="btn-secondary">${muted ? 'UNMUTE AUDIO' : 'MUTE AUDIO'}</button>
            <button id="btn-restart" class="btn-secondary btn-danger">NEW EXPEDITION</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#btn-resume')?.addEventListener('click', () => this.cb.onCloseModal());
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => this.cb.onToggleMute());
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => this.cb.onRestartGame());
  }

  private renderGameOverModal(sim: GameSimulation, reason: string): void {
    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card" style="max-width:520px;text-align:center;">
          <div class="modal-head">
            <h2 style="color:var(--accent-red);">CLAIMED BY THE SANDS</h2>
          </div>
          <p style="font-size:15px;color:#ffd0c8;line-height:1.5;">${reason}</p>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;font-family:var(--font-mono);font-size:12px;background:rgba(0,0,0,0.3);padding:12px;border-radius:5px;">
            <div>DAYS SURVIVED: <strong>${sim.stats.daysElapsed}</strong></div>
            <div>DISTANCE CRAWLED: <strong>${Math.round(sim.stats.distanceCrawled)}m</strong></div>
            <div>CACHES SALVAGED: <strong>${sim.stats.nodesHarvested}</strong></div>
            <div>THREATS DEFEATED: <strong>${sim.stats.enemiesDefeated}</strong></div>
            <div>BUILDINGS BUILT: <strong>${sim.stats.modulesBuilt}</strong></div>
            <div>ITEMS CRAFTED: <strong>${sim.stats.itemsCrafted}</strong></div>
            <div>SHOTS BLOCKED BY WALLS: <strong>${sim.stats.shotsBlockedByWalls}</strong></div>
            <div>CHASSIS TIER: <strong>Mk ${sim.crawler.tier} (${sim.crawler.cols}×${sim.crawler.rows})</strong></div>
          </div>
          <button id="btn-gameover-restart" class="btn-primary">LAUNCH NEW CRAWLER</button>
        </div>
      </div>
    `;
    this.root.querySelector('#btn-gameover-restart')?.addEventListener('click', () => this.cb.onRestartGame());
  }
}
