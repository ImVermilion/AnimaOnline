/*:
 * @target MZ
 * @plugindesc (v2.0) Inventario estilo WoW (requiere Vermilion_UI).
 * @author Vermilion Games (ImVermilion)
 *
 * @param --- Structure ---
 *
 * @param Grid Cols
 * @text Grid Columns
 * @desc Width of the bag containers (in slots).
 * @default 4
 *
 * @param Backpack Rows
 * @text Backpack Rows
 * @desc Height of the main backpack (in slots). Default: 6.
 * @default 6
 *
 * @param Max Bag Slots
 * @text Extra Bag Slots
 * @desc How many extra bags can be equipped (Max 6).
 * @type number
 * @min 1
 * @max 6
 * @default 4
 *
 * @param --- Controls ---
 *
 * @param Toggle Key
 * @text Toggle Key Letter
 * @desc The letter to open/close inventory (e.g., I, B, M).
 * @type string
 * @default I
 *
 * @param --- Visuals ---
 *
 * @param UI Scale
 * @text UI Scale
 * @desc Scale factor for the entire bag interface (0.5 to 2.0).
 * @type number
 * @decimals 2
 * @min 0.50
 * @max 2.00
 * @default 1.00
 *
 * @param Window Skin
 * @text Window Skin File
 * @desc Filename in 'img/system' for the bag windows (exclude .png).
 * @default Window
 *
 * @param BagBar X
 * @text Bag Bar X
 * @desc X Offset of the Bag Bar (from the right edge).
 * @default 10
 *
 * @param BagBar Y
 * @text Bag Bar Y
 * @desc Y Offset of the Bag Bar (from the bottom edge).
 * @default 10
 *
 * @param BagSlot Size
 * @text Bag Icon Size
 * @desc Size in pixels of the circular bag slots (Default: 48).
 * @type number
 * @default 48
 *
 * @param --- Economy ---
 *
 * @param Show Gold
 * @text Show Gold
 * @type boolean
 * @default true
 *
 * @param Currency 1
 * @text Currency 1 (Left/Gold)
 * @desc Item ID (0 = Game Gold). Highest value currency.
 * @type number
 * @default 0
 *
 * @param Currency 2
 * @text Currency 2 (Mid/Silver)
 * @desc Item ID. Set to 0 to disable.
 * @type number
 * @default 0
 *
 * @param Currency 3
 * @text Currency 3 (Right/Copper)
 * @desc Item ID. Set to 0 to disable.
 * @type number
 * @default 0
 *
 * @param --- Audio ---
 *
 * @param Sound Item
 * @text SE: Regular Item
 * @type file
 * @dir audio/se
 * @default Item1
 *
 * @param Sound Weapon
 * @text SE: Weapon
 * @type file
 * @dir audio/se
 * @default Sword2
 *
 * @param Sound Armor
 * @text SE: Armor
 * @type file
 * @dir audio/se
 * @default Equip1
 *
 * @param Sound Trash
 * @text SE: Trash/Delete
 * @type file
 * @dir audio/se
 * @default Collapse2
 *
 * @param --- Categories ---
 *
 * @param Custom Categories
 * @text Custom Categories
 * @desc Define your own sorting categories here.
 * @type struct<CategoryStruct>[]
 * @default []
 *
 * @help
 * Requiere Vermilion_UI antes.
 * Click: usar/equipar (o enviar al hueco de tienda/correo/intercambio abierto).
 * Arrastrar: mover, equipar bolsa, depositar en otra ventana o fuera = destruir.
 * Notetags: <BagSlots: 8> <Category: Clave> <Quality: 0-5> <NoDrop> <HideFromBag> <NoSort>
 */

/*~struct~CategoryStruct:
 * @param Name
 * @text Display Name
 * @type string
 * @param Key
 * @text Key ID
 * @desc Unique identifier (used in Notetags <Category: Key>).
 * @type string
 * @param Icon
 * @text Icon ID
 * @type number
 * @default 0
 */

(() => {
    "use strict";
    const V = window.Vermilion;
    const P = PluginManager.parameters("Vermilion_AzerothBags");
    const COLS = Number(P["Grid Cols"] || 4), BASE = COLS * Number(P["Backpack Rows"] || 6);
    const BAGS = Number(P["Max Bag Slots"] || 4);
    const KEY = String(P["Toggle Key"] || "I").toUpperCase();
    const se = name => AudioManager.playSe({ name, volume: 90, pitch: 100, pan: 0 });
    const soundFor = i => se(DataManager.isWeapon(i) ? P["Sound Weapon"] || "Sword2" :
        DataManager.isArmor(i) ? P["Sound Armor"] || "Equip1" : P["Sound Item"] || "Item1");

    const CATS = [["All", "Todo"], ["Weapon", "Armas"], ["Armor", "Armaduras"], ["Consumable", "Consumibles"],
        ["Material", "Materiales"], ["KeyItem", "Misión"], ["Trash", "Basura"]];
    try {
        JSON.parse(P["Custom Categories"] || "[]").map(s => JSON.parse(s)).forEach(c => CATS.push([c.Key, c.Name]));
    } catch (e) {}

    const P_ = Game_Party.prototype;
    const CURRENCIES = [1, 2, 3].map(n => Number(P["Currency " + n] || 0)).filter(id => id > 0);
    P_.isWoWHidden = item => !!item && (!!item.meta?.HideFromBag || (DataManager.isItem(item) && CURRENCIES.includes(item.id)));
    P_.getItemTypeStr = item => V.data.type(item);
    P_.getWoWItemObject = s => s ? V.data.item(s.type, s.id) : null;
    P_.getItemCategoryKey = function(i) {
        if (i.meta.Category && CATS.some(c => c[0] === i.meta.Category.trim())) return i.meta.Category.trim();
        if (DataManager.isWeapon(i)) return "Weapon";
        if (DataManager.isArmor(i)) return "Armor";
        return i.itypeId === 2 ? "KeyItem" : i.consumable ? "Consumable" : "Material";
    };
    P_.bagLayout = function() {
        this.verifyWoWData();
        const list = [{ slot: -1, start: 0, size: BASE, name: "Mochila" }];
        let start = BASE;
        this._equippedBags.forEach((b, i) => {
            if (!b) return;
            const size = Number(b.meta.BagSlots) || 0;
            list.push({ slot: i, start, size, name: b.name });
            start += size;
        });
        return list;
    };
    P_.wowCapacity = function() { const l = this.bagLayout(); const b = l[l.length - 1]; return b.start + b.size; };

    P_.verifyWoWData = function() {
        if (!this._equippedBags) this._equippedBags = new Array(BAGS).fill(null);
        if (!this._bagCategories) this._bagCategories = {};
        if (this._wowSlots && this._wowSlots.length && !(this._questOverflow || []).length) {
            const cap = BASE + this._equippedBags.reduce((n, b) => n + (b ? Number(b.meta.BagSlots) || 0 : 0), 0);
            while (this._wowSlots.length < cap) this._wowSlots.push(null);
            this._wowSlots.forEach((s, i) => { if (s && s.type === "item" && CURRENCIES.includes(s.id)) this._wowSlots[i] = null; });
            return;
        }
        const first = !this._wowSlots || !this._wowSlots.length;
        this._wowSlots = this._wowSlots || [];
        const cap = BASE + this._equippedBags.reduce((n, b) => n + (b ? Number(b.meta.BagSlots) || 0 : 0), 0);
        while (this._wowSlots.length < cap) this._wowSlots.push(null);
        if (first) this.allItems().filter(i => !this.isWoWHidden(i)).forEach(i => this.addToSlots(i, this.numItems(i)));
        (this._questOverflow || []).splice(0).forEach(s => this.addToSlots(this.getWoWItemObject(s), s.amount));
    };
    P_.getWoWSlot = function(i) { this.verifyWoWData(); return this._wowSlots[i] || null; };
    P_.addToSlots = function(item, n) {
        const type = V.data.type(item);
        const same = this._wowSlots.find(s => s && s.type === type && s.id === item.id);
        if (same) return same.amount += n;
        const free = this._wowSlots.indexOf(null);
        const entry = { type, id: item.id, amount: n };
        if (free >= 0) this._wowSlots[free] = entry; else this._wowSlots.push(entry);
    };
    P_.removeFromSlots = function(item, n) {
        const type = V.data.type(item);
        for (let i = this._wowSlots.length - 1; i >= 0 && n > 0; i--) {
            const s = this._wowSlots[i];
            if (!s || s.type !== type || s.id !== item.id) continue;
            const take = Math.min(n, s.amount);
            s.amount -= take;
            n -= take;
            if (!s.amount) this._wowSlots[i] = null;
        }
    };
    P_.hasWoWSpaceFor = function(item) {
        if (!item || this.isWoWHidden(item) || item.itypeId === 2 || item.meta.NoDrop) return true;
        this.verifyWoWData();
        const type = V.data.type(item);
        return this._wowSlots.includes(null) || this._wowSlots.some(s => s && s.type === type && s.id === item.id);
    };

    // La mochila sigue exactamente lo que cambia el inventario real
    const _gain = P_.gainItem;
    P_.gainItem = function(item, amount, includeEquip) {
        if (!item || this.isWoWHidden(item)) return _gain.call(this, item, amount, includeEquip);
        this.verifyWoWData();
        if (amount > 0 && !this.hasWoWSpaceFor(item)) {
            if (V.onBagOverflow) return V.onBagOverflow(item, amount);
            return SoundManager.playBuzzer();
        }
        const before = this.numItems(item);
        _gain.call(this, item, amount, includeEquip);
        const diff = this.numItems(item) - before;
        if (diff > 0) this.addToSlots(item, diff);
        if (diff < 0) this.removeFromSlots(item, -diff);
        if (diff) V.bags.refresh();
    };
    // Al cambiar de equipo, primero se libera el hueco y luego se guarda lo anterior
    Game_Actor.prototype.tradeItemWithParty = function(newItem, oldItem) {
        if (newItem && !$gameParty.hasItem(newItem)) return false;
        $gameParty.loseItem(newItem, 1);
        $gameParty.gainItem(oldItem, 1);
        return true;
    };

    function equipBag(index, bagSlot) {
        const item = $gameParty.getWoWItemObject($gameParty.getWoWSlot(index));
        if (!item || !item.meta.BagSlots || $gameParty._equippedBags[bagSlot]) return false;
        $gameParty.loseItem(item, 1);
        $gameParty._equippedBags[bagSlot] = item;
        const layout = $gameParty.bagLayout(), b = layout.find(x => x.slot === bagSlot);
        $gameParty._wowSlots.splice(b.start, 0, ...new Array(b.size).fill(null));
        soundFor(item);
        V.bags.refresh();
        return true;
    }
    function unequipBag(bagSlot) {
        const b = $gameParty.bagLayout().find(x => x.slot === bagSlot);
        if (!b) return;
        if ($gameParty._wowSlots.slice(b.start, b.start + b.size).some(Boolean)) return V.ui.toast("Vacía la bolsa primero.", true);
        const item = $gameParty._equippedBags[bagSlot];
        $gameParty._wowSlots.splice(b.start, b.size);
        $gameParty._equippedBags[bagSlot] = null;
        // Al cargar partida el objeto guardado es una copia: se busca el original
        const real = [$dataArmors, $dataItems, $dataWeapons].map(d => d[item.id]).find(x => x && x.name === item.name);
        if (real) $gameParty.gainItem(real, 1);
        V.bags.refresh();
    }
    function sort() {
        const slots = $gameParty._wowSlots, layout = $gameParty.bagLayout();
        const locked = i => slots[i] && $gameParty.getWoWItemObject(slots[i])?.meta.NoSort;
        const moving = [];
        slots.forEach((s, i) => { if (s && !locked(i)) { moving.push(s); slots[i] = null; } });
        moving.sort((a, b) => a.type.localeCompare(b.type) || a.id - b.id);
        for (const s of moving) {
            const cat = $gameParty.getItemCategoryKey($gameParty.getWoWItemObject(s));
            const rank = b => { const c = $gameParty._bagCategories[b.slot] || "All"; return c === cat ? 0 : c === "All" ? 1 : 2; };
            let placed = false;
            for (const b of [...layout].sort((x, y) => rank(x) - rank(y))) {
                for (let i = b.start; i < b.start + b.size && !placed; i++) if (!slots[i]) { slots[i] = s; placed = true; }
                if (placed) break;
            }
            if (!placed) slots.push(s);
        }
        soundFor(null);
        V.bags.refresh();
    }

    async function destroy(index) {
        const s = $gameParty.getWoWSlot(index), item = $gameParty.getWoWItemObject(s);
        if (!item) return;
        if (!V.data.tradable(item)) return V.ui.toast(`No puedes tirar ${item.name}.`, true);
        const n = s.amount > 1 ? await V.ui.number(`¿Cuántos ${item.name} quieres destruir?`, s.amount) : 1;
        if (n && await V.ui.confirm(`¿Destruir ${n} × ${item.name}?`, "Destruir")) {
            $gameParty.loseItem(item, n);
            se(P["Sound Trash"] || "Collapse2");
        }
    }

    function use(index) {
        const s = $gameParty.getWoWSlot(index), item = $gameParty.getWoWItemObject(s);
        if (!item) return;
        if (V.ui.target) return V.ui.target(index, item, s.amount);
        const actor = $gameParty.leader();
        if (item.meta.BagSlots) {
            const free = $gameParty._equippedBags.findIndex(b => !b);
            return free >= 0 ? equipBag(index, free) : V.ui.toast("No quedan huecos de bolsa.", true);
        }
        if (DataManager.isItem(item)) {
            if (!actor.canUse(item)) return SoundManager.playBuzzer();
            actor.useItem(item);
            const action = new Game_Action(actor);
            action.setItemObject(item);
            action.apply(actor);
            action.applyGlobal();
            if (item.animationId > 0) $gameTemp.requestAnimation([$gamePlayer], item.animationId);
        } else {
            const at = actor.equipSlots().indexOf(item.etypeId);
            if (at < 0 || !actor.canEquip(item)) return SoundManager.playBuzzer();
            actor.changeEquip(at, item);
            $gamePlayer.refresh();
        }
        soundFor(item);
        V.bags.refresh();
    }

    // ---------- Ventana ----------
    let filter = "";
    function render() {
        const w = V.ui.get("bags");
        if (!w || !$gameParty) return;
        const { h, slot, btn, money } = V.ui;
        const actor = $gameParty.leader();
        const cell = i => {
            const s = $gameParty.getWoWSlot(i), item = $gameParty.getWoWItemObject(s);
            const dim = item && ((filter && !item.name.toLowerCase().includes(filter)) ||
                ((DataManager.isWeapon(item) || DataManager.isArmor(item)) && !item.meta.BagSlots && !actor.canEquip(item)));
            return slot(item, s && s.amount, {
                dim, click: () => use(i),
                drag: item && { kind: "bag", index: i, item, amount: s.amount, icon: item.iconIndex, outside: () => destroy(i) },
                drop: p => {
                    if (p.kind !== "bag") return p.toBag ? (p.toBag(), true) : false;
                    const a = $gameParty._wowSlots;
                    [a[p.index], a[i]] = [a[i] || null, a[p.index]];
                    soundFor(p.item);
                    V.bags.refresh();
                    return true;
                }
            });
        };
        const sections = $gameParty.bagLayout().map((b, n, all) => {
            const select = h("select", { onchange: () => { $gameParty._bagCategories[b.slot] = select.value; } },
                CATS.map(([k, name]) => h("option", { value: k }, name)));
            select.value = $gameParty._bagCategories[b.slot] || "All";
            const end = n === all.length - 1 ? Math.max(b.start + b.size, $gameParty._wowSlots.length) : b.start + b.size;
            return [h("div", { cls: "vm-row" }, h("span", { cls: "vm-grow", css: "color:#c9a96a" }, b.name), select),
                h("div", { cls: "vm-grid", css: "--c:" + COLS }, Array.from({ length: end - b.start }, (_, i) => cell(b.start + i)))];
        });
        const search = h("input", { cls: "vm-grow", placeholder: "Buscar...", value: filter, oninput: () => {
            filter = search.value.toLowerCase();
            const pos = search.selectionStart;
            render();
            const next = w.body.querySelector("input");
            next.focus();
            next.setSelectionRange(pos, pos);
        } });
        const bar = $gameParty._equippedBags.map((b, i) => slot(b, 1, {
            click: () => b && unequipBag(i),
            drop: p => p.kind === "bag" && equipBag(p.index, i)
        }));
        const free = $gameParty._wowSlots.filter(s => !s).length;
        w.render(h("div", { cls: "vm-row" }, search, btn("Ordenar", sort)), sections,
            h("div", { cls: "vm-row", css: "margin-top:8px" }, bar),
            h("div", { cls: "vm-row" }, h("span", { cls: "vm-grow" }, `Libres: ${free}`), money(V.money.total())));
    }

    let queued = false;
    V.bags = {
        open() {
            if (V.ui.get("bags")) return;
            V.ui.win("bags", "Inventario", { modal: false, css: "right:10px;bottom:68px;" });
            render();
        },
        toggle() { V.ui.get("bags") ? V.ui.get("bags").close() : this.open(); SoundManager.playOk(); },
        // Agrupa varios cambios seguidos en un solo repintado
        refresh() {
            if (queued) return;
            queued = true;
            setTimeout(() => { queued = false; render(); }, 0);
        }
    };
    Scene_Map.prototype.refreshAllBags = () => V.bags.refresh();

    V.hud = () => V.ui.root.querySelector(".vm-hud") || V.ui.root.appendChild(V.ui.h("div", { cls: "vm-hud" }));
    const _start = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _start.call(this);
    };
    addEventListener("keydown", e => {
        if (!(V.keys ? V.keys.matches(e, "bags") : e.key.toUpperCase() === KEY) || e.repeat || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
        if (SceneManager._scene instanceof Scene_Map && !$gameMessage.isBusy()) V.bags.toggle();
    });
})();
