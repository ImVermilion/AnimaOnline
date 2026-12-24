/*:
 * @target MZ
 * @plugindesc [v1.0] Vermilion UI - ventanas, huecos, arrastre, avisos y dinero comunes
 * @author Vermilion Games
 * @help Debe ir ANTES de Bags, Loot, Shop, Mailbox, AuctionHouse y Social.
 */
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};
    const bag = () => PluginManager.parameters("Vermilion_AzerothBags");
    const curId = n => Number(bag()["Currency " + n] || 0);

    // ---------- Datos ----------
    // Fuera del editor, RPG Maker no estira el juego a la ventana por defecto
    Graphics._defaultStretchMode = () => true;

    // Sin bordes negros: el ancho del juego sigue la forma de la ventana
    const _resizeScreen = Scene_Boot.prototype.resizeScreen;
    Scene_Boot.prototype.resizeScreen = function() {
        const adv = $dataSystem.advanced;
        const aspect = window.innerWidth / window.innerHeight;
        if (aspect > 0 && Math.abs(aspect - adv.screenWidth / adv.screenHeight) > 0.02) {
            adv.screenWidth = adv.uiAreaWidth = Math.round(adv.screenHeight * aspect / 2) * 2;
        }
        _resizeScreen.call(this);
    };

    V.data = {
        room: i => Math.max(0, $gameParty.maxItems(i) - $gameParty.numItems(i)),
        item: (t, id) => ({ item: $dataItems, weapon: $dataWeapons, armor: $dataArmors })[t]?.[id] || null,
        type: i => DataManager.isWeapon(i) ? "weapon" : DataManager.isArmor(i) ? "armor" : "item",
        tradable: i => !!i && i.itypeId !== 2 && !i.meta.NoDrop,
        price: i => Number(i.meta.PriceGold || 0) * 10000 + Number(i.meta.PriceSilver || 0) * 100 +
            Number(i.meta.PriceCopper || 0) || i.price || 0
    };

    // ---------- Dinero (siempre en cobre) ----------
    const coins = () => [curId(1), curId(2), curId(3)].map(id => id > 0 && $dataItems[id]);
    V.money = {
        total() {
            const [g, s, c] = coins();
            if (!(g && s && c)) return $gameParty.gold();
            return $gameParty.numItems(g) * 10000 + $gameParty.numItems(s) * 100 + $gameParty.numItems(c);
        },
        set(value) {
            const [g, s, c] = coins();
            if (!(g && s && c)) return $gameParty.gainGold(value - $gameParty.gold());
            [[g, Math.floor(value / 10000)], [s, Math.floor(value / 100) % 100], [c, value % 100]]
                .forEach(([it, n]) => $gameParty.gainItem(it, n - $gameParty.numItems(it)));
        },
        add(v) { this.set(this.total() + v); },
        text(v) {
            const parts = [[Math.floor(v / 10000), "de oro"], [Math.floor(v / 100) % 100, "de plata"], [v % 100, "de bronce"]]
                .filter(p => p[0] > 0).map(p => p.join(" "));
            return parts.length > 1 ? parts.slice(0, -1).join(", ") + " y " + parts[parts.length - 1] : parts[0] || "0 de bronce";
        },
        isCoin: item => !!item && DataManager.isItem(item) && [1, 2, 3].some(n => curId(n) === item.id),
        // Dinero que se hubiera quedado en el contador interno de RPG Maker (no se veía)
        adopt() {
            const [g, s, c] = coins(), hidden = $gameParty.gold();
            if (!(g && s && c) || hidden <= 0) return;
            $gameParty.loseGold(hidden);
            this.add(hidden);
        },
        pay(v) { if (this.total() < v) return false; this.set(this.total() - v); return true; }
    };
    const _max = Game_Party.prototype.maxItems;
    Game_Party.prototype.maxItems = function(item) {
        return DataManager.isItem(item) && item.id === curId(1) ? 999999 : _max.call(this, item);
    };

    const _onMapLoaded = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _onMapLoaded.call(this);
        V.money.adopt();
    };

    // ---------- DOM ----------
    const css = `
    #vm-root{position:fixed;top:0;left:0;right:0;bottom:0;pointer-events:none;z-index:900;font:14px 'Segoe UI',sans-serif;color:#e8dcc0;user-select:none}
    .vm-win,.vm-pop,.vm-hud{pointer-events:auto;position:absolute;background:linear-gradient(#1d1a17f2,#0e0d0cf2);
      border:1px solid #8a6d3b;border-radius:8px;box-shadow:0 8px 30px #000c,inset 0 0 0 1px #000,inset 0 0 40px #0008}
    .vm-head{display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-bottom:1px solid #5c4a2a;
      font:600 16px Georgia,serif;color:#ffd36b;text-shadow:0 1px 2px #000}
    .vm-body{padding:10px;max-height:68vh;overflow:auto}
    .vm-row{display:flex;gap:8px;align-items:center;margin:4px 0;flex-wrap:wrap}
    .vm-grow{flex:1;min-width:0}
    .vm-grid{display:grid;grid-template-columns:repeat(var(--c,4),42px);gap:4px}
    .vm-slot{position:relative;width:42px;height:42px;border:1px solid #4a4238;border-radius:5px;background:#000a;cursor:pointer;touch-action:none}
    .vm-slot:hover{border-color:#ffd36b;box-shadow:0 0 8px #ffd36b66}
    .vm-slot canvas{position:absolute;left:4px;top:4px;width:32px;height:32px;pointer-events:none}
    .vm-slot b{position:absolute;right:2px;bottom:0;font-size:12px;text-shadow:0 0 3px #000,0 0 3px #000;pointer-events:none}
    .vm-dim{opacity:.25}
    .vm-btn{background:linear-gradient(#6b1d14,#3a0d08);color:#ffd36b;border:1px solid #a4813f;border-radius:4px;padding:4px 10px;cursor:pointer}
    .vm-btn:hover{filter:brightness(1.3)} .vm-btn:disabled{filter:grayscale(1);opacity:.5}
    .vm-on{outline:2px solid #ffd36b}
    .vm-win input,.vm-win select,.vm-win textarea,.vm-pop input{background:#000b;color:#fff;border:1px solid #5c4a2a;border-radius:4px;padding:4px}
    .vm-line{display:flex;gap:8px;align-items:center;padding:4px;border-bottom:1px solid #ffffff14;cursor:pointer}
    .vm-line:hover{background:#ffffff10}
    .vm-coin{display:inline-block;width:9px;height:9px;border-radius:50%;margin:0 6px 0 2px}
    .vm-tip{position:fixed;max-width:260px;padding:8px 10px;pointer-events:none;background:#08070af5;border:1px solid #8a6d3b;border-radius:6px;z-index:5}
    .vm-hud{display:flex;gap:4px;padding:5px;right:10px;bottom:10px}`;

    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
    const root = document.createElement("div");
    root.id = "vm-root";
    document.body.appendChild(root);
    ["mousedown", "touchstart", "touchend", "wheel", "click", "contextmenu"].forEach(t =>
        root.addEventListener(t, e => { e.stopPropagation(); if (t === "contextmenu") e.preventDefault(); }));
    root.addEventListener("keydown", e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) e.stopPropagation(); });

    function h(tag, attrs, ...kids) {
        const el = document.createElement(tag);
        for (const k in attrs || {}) {
            if (k.startsWith("on")) el[k] = attrs[k];
            else if (k === "cls") el.className = attrs[k];
            else if (k === "css") el.style.cssText = attrs[k];
            else el[k] = attrs[k];
        }
        el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
        return el;
    }
    const btn = (label, fn, attrs) => h("button", Object.assign({ cls: "vm-btn", onclick: () => { SoundManager.playCursor(); fn(); } }, attrs), label);

    function money(v) {
        const parts = [[Math.floor(v / 10000), "#ffcc33"], [Math.floor(v / 100) % 100, "#cfd6dd"], [v % 100, "#c9763b"]];
        return h("span", null, parts.filter((p, i) => p[0] > 0 || i === 2)
            .map(([n, c]) => h("span", null, String(n), h("span", { cls: "vm-coin", css: "background:" + c }))));
    }

    function icon(index) {
        const canvas = h("canvas", { width: 32, height: 32 });
        const set = ImageManager.loadSystem("IconSet");
        set.addLoadListener(() => {
            const w = ImageManager.iconWidth, hh = ImageManager.iconHeight;
            canvas.getContext("2d").drawImage(set._canvas || set._image,
                (index % 16) * w, Math.floor(index / 16) * hh, w, hh, 0, 0, 32, 32);
        });
        return canvas;
    }

    // ---------- Descripción emergente ----------
    let tip = null;
    const hideTip = () => { if (tip) tip.remove(); tip = null; };
    const QUALITY = ["#9d9d9d", "#ffffff", "#1eff00", "#3b9bff", "#b45cff", "#ff8000"];
    const color = item => QUALITY[Number(item.meta.Quality ?? 1)] || "#fff";
    function showTip(item, e) {
        hideTip();
        const kind = DataManager.isWeapon(item) ? $dataSystem.weaponTypes[item.wtypeId] :
            DataManager.isArmor(item) ? $dataSystem.armorTypes[item.atypeId] : "Objeto";
        const stats = (item.params || []).map((v, i) => v ? `${v > 0 ? "+" : ""}${v} ${TextManager.param(i)}` : "").filter(Boolean);
        tip = h("div", { cls: "vm-tip" },
            h("div", { css: `font-weight:700;color:${color(item)}` }, item.name),
            h("div", { css: "color:#999" }, kind || ""),
            stats.map(s => h("div", { css: "color:#7fe07f" }, s)),
            h("div", null, item.description.replace(/\x1b?\\[A-Z]+\[\d+\]/gi, "")),
            V.data.price(item) ? h("div", null, "Valor: ", money(V.data.price(item))) : null);
        root.appendChild(tip);
        tip.style.left = Math.max(4, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 4)) + "px";
        tip.style.top = Math.max(4, Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 4)) + "px";
    }

    // ---------- Arrastre: un solo sistema para todas las ventanas ----------
    function draggable(el, payload) {
        el.onpointerdown = e => {
            if (e.button !== 0) return;
            const sx = e.clientX, sy = e.clientY;
            let ghost = null;
            const move = ev => {
                if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) {
                    hideTip();
                    ghost = h("div", { cls: "vm-slot", css: "position:fixed;pointer-events:none;opacity:.85;z-index:9" }, icon(payload.icon));
                    root.appendChild(ghost);
                }
                if (ghost) { ghost.style.left = ev.clientX - 21 + "px"; ghost.style.top = ev.clientY - 21 + "px"; }
            };
            const up = ev => {
                removeEventListener("pointermove", move, true);
                removeEventListener("pointerup", up, true);
                if (!ghost) return;
                ghost.remove();
                el._dragged = true;
                setTimeout(() => el._dragged = false, 50);
                let n = document.elementFromPoint(ev.clientX, ev.clientY), inside = false;
                for (; n && n !== document.body; n = n.parentNode) {
                    if (n._drop && n._drop(payload)) return;
                    if (n.parentNode === root) inside = true;
                }
                if (!inside && payload.outside) payload.outside();
            };
            addEventListener("pointermove", move, true);
            addEventListener("pointerup", up, true);
        };
    }

    function slot(item, qty, opts = {}) {
        const el = h("div", { cls: "vm-slot" + (opts.dim ? " vm-dim" : "") });
        if (item) {
            el.append(icon(item.iconIndex));
            if (qty > 1) el.append(h("b", null, String(qty)));
            el.style.borderColor = Number(item.meta.Quality ?? 1) > 1 ? color(item) : "";
            el.onmouseenter = e => showTip(item, e);
            el.onmouseleave = hideTip;
        }
        if (opts.click) el.onclick = () => { if (!el._dragged) { hideTip(); opts.click(); } };
        if (opts.drag) draggable(el, opts.drag);
        if (opts.drop) el._drop = opts.drop;
        return el;
    }

    // ---------- Ventanas ----------
    const open = new Map();
    function win(id, title, opts = {}) {
        if (open.has(id)) open.get(id).close();
        const body = h("div", { cls: "vm-body" });
        const el = h("div", { cls: "vm-win", css: opts.css || "left:50%;top:50%;transform:translate(-50%,-50%);" },
            h("div", { cls: "vm-head" }, h("span", null, title), btn("✕", () => w.close())), body);
        if (opts.width) el.style.width = opts.width + "px";
        const w = {
            el, body, modal: opts.modal !== false,
            close() {
                if (!open.has(id)) return;
                open.delete(id);
                el.remove();
                hideTip();
                if (opts.onClose) opts.onClose();
            },
            render(...nodes) {
                const top = body.scrollTop;
                hideTip();
                body.textContent = "";
                body.append(...nodes.flat(Infinity).filter(Boolean));
                body.scrollTop = top;
            }
        };
        open.set(id, w);
        root.appendChild(el);
        return w;
    }

    function popup(text, extra, yes) {
        return new Promise(resolve => {
            const done = v => { p.remove(); resolve(v); };
            const p = h("div", { cls: "vm-pop", css: "left:50%;top:40%;transform:translate(-50%,-50%);padding:14px;min-width:260px;text-align:center;z-index:4" },
                h("div", { css: "margin-bottom:8px" }, text), extra,
                h("div", { cls: "vm-row", css: "justify-content:center" }, btn(yes || "Aceptar", () => done(true)), btn("Cancelar", () => done(false))));
            root.appendChild(p);
        });
    }
    const confirmBox = (text, yes) => popup(text, null, yes);
    async function askNumber(text, max) {
        const input = h("input", { type: "number", min: 1, max, value: max, css: "width:80px" });
        const ok = await popup(text, input);
        return ok ? Math.max(1, Math.min(max, Math.floor(Number(input.value) || 0))) : 0;
    }
    function toast(text, error) {
        const t = h("div", { cls: "vm-pop", css: `left:50%;top:12%;transform:translateX(-50%);padding:8px 16px;z-index:6;color:${error ? "#ff7b6b" : "#ffd36b"}` }, text);
        root.appendChild(t);
        setTimeout(() => t.remove(), 2600);
        if (error) SoundManager.playBuzzer();
    }

    function moneyInput(value = 0) {
        const make = (v, c) => h("input", { type: "number", min: 0, value: v, css: "width:62px;border-color:" + c });
        const g = make(Math.floor(value / 10000), "#ffcc33"), s = make(Math.floor(value / 100) % 100, "#cfd6dd"), c = make(value % 100, "#c9763b");
        const n = i => Math.max(0, Math.floor(Number(i.value) || 0));
        return { el: h("span", { cls: "vm-row" }, g, "o", s, "p", c, "c"), value: () => n(g) * 10000 + n(s) * 100 + n(c) };
    }

    V.ui = {
        moneyInput,
        h, btn, money, icon, slot, win, confirm: confirmBox, number: askNumber, toast, root,
        get: id => open.get(id),
        closeAll: () => [...open.values()].forEach(w => w.close()),
        blocking: () => [...open.values()].some(w => w.modal),
        anyOpen: () => open.size > 0,
        // Ventana que recibe los clics sobre objetos de la mochila (tienda, correo...)
        target: null
    };

    addEventListener("keydown", e => {
        if (e.key !== "Escape" || !open.size) return;
        e.stopImmediatePropagation();
        [...open.values()].pop().close();
        Input.clear();
    }, true);

    const _canMove = Game_Player.prototype.canMove;
    Game_Player.prototype.canMove = function() { return !V.ui.blocking() && _canMove.call(this); };
    const _button = Game_Player.prototype.triggerButtonAction;
    Game_Player.prototype.triggerButtonAction = function() { return !V.ui.blocking() && _button.call(this); };
    const _mapTouch = Scene_Map.prototype.processMapTouch;
    Scene_Map.prototype.processMapTouch = function() { if (!V.ui.blocking()) _mapTouch.call(this); };
    const _terminate = Scene_Map.prototype.terminate;
    Scene_Map.prototype.terminate = function() {
        _terminate.call(this);
        V.ui.closeAll();
        root.querySelectorAll(".vm-pop,.vm-hud,.vm-tip").forEach(n => n.remove());
    };
})();
