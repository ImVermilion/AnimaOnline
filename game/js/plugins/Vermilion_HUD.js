/*:
 * @target MZ
 * @plugindesc [v1.0] Interfaz estilo WoW: marcos de unidad, barra de acción, menú, opciones, controles y edición
 * @author Vermilion Games
 * @help
 * Debe ser el ÚLTIMO plugin Vermilion (después de Online, Social y Combat).
 *
 * ESC  menú del juego (o cerrar ventana / quitar objetivo)
 * P    habilidades (arrástralas a la barra)   1-0  usar la barra
 * TAB  seleccionar enemigo cercano
 * Clic sobre un enemigo lo selecciona; clic derecho (o segundo clic) ataca.
 * Las teclas se cambian en ESC > Opciones > Controles.
 * ESC > Editar interfaz: arrastra los elementos, rueda del ratón para el tamaño.
 */
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};
    const { h, btn, toast } = V.ui;

    const load = (name, fallback) => {
        try { return Object.assign({}, fallback, JSON.parse(localStorage.getItem(name))); } catch (e) { return Object.assign({}, fallback); }
    };
    const store = (name, value) => { try { localStorage.setItem(name, JSON.stringify(value)); } catch (e) {} };
    const onMap = () => SceneManager._scene instanceof Scene_Map;
    const actor = () => $gameParty && $gameParty.leader();
    const isDead = () => !!actor() && actor().hp <= 0;
    const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);

    // =====================================================================
    // OPCIONES
    // =====================================================================
    const DEFAULTS = {
        master: 100, brightness: 100, pixel: true, info: true, fps: false,
        names: true, bubbles: true, damage: true, uiScale: 100, clickMove: false, autoLoot: false, enemyBars: true,
        blockInvites: false, blockTrades: false, friendNotices: true,
        chatTime: false, chatSize: 14, chatAlpha: 70, chatFade: true, guideArrow: true
    };
    const opt = V.opt = load("vermilion_options", DEFAULTS);

    function applyOptions() {
        store("vermilion_options", opt);
        WebAudio.setMasterVolume(opt.master / 100);
        const canvas = Graphics._canvas;
        if (canvas) {
            canvas.style.filter = opt.brightness === 100 ? "" : `brightness(${opt.brightness}%)`;
            canvas.style.imageRendering = opt.pixel ? "pixelated" : "auto";
        }
        layoutAll();
        if (V.chat) V.chat.restyle();
    }
    const _sceneStart = Scene_Boot.prototype.start;
    Scene_Boot.prototype.start = function() { _sceneStart.call(this); applyOptions(); };

    // =====================================================================
    // CONTROLES
    // =====================================================================
    const ACTIONS = [
        ["up", "Avanzar", 87, "up"], ["left", "Izquierda", 65, "left"], ["down", "Retroceder", 83, "down"], ["right", "Derecha", 68, "right"],
        ["interact", "Interactuar", 69, "ok"], ["dash", "Correr", 16, "shift"],
        ["target", "Seleccionar enemigo", 9], ["char", "Personaje", 67, "charSheet"], ["skills", "Habilidades", 80],
        ["bags", "Bolsas", 73], ["social", "Social", 79], ["rep", "Reputación", 82, "vermilionRep"],
        ["quests", "Misiones", 76], ["map", "Mapa", 77], ["dungeons", "Buscador de mazmorra", 74]
    ];
    for (let i = 1; i <= 10; i++) ACTIONS.push(["bar" + i, "Barra: botón " + i, i === 10 ? 48 : 48 + i]);
    const binds = load("vermilion_keys", Object.fromEntries(ACTIONS.map(a => [a[0], a[2]])));
    const baseMapper = Object.assign({}, Input.keyMapper);
    const keyName = code => !code ? "—" : ({ 9: "Tab", 16: "Shift", 17: "Ctrl", 18: "Alt", 32: "Espacio", 37: "←", 38: "↑", 39: "→", 40: "↓" })[code] ||
        (code >= 96 && code <= 105 ? "Num " + (code - 96) : code >= 112 && code <= 123 ? "F" + (code - 111) : String.fromCharCode(code));

    function applyKeys() {
        for (const k in Input.keyMapper) delete Input.keyMapper[k];
        for (const k in baseMapper) if (!["charSheet", "vermilionRep"].includes(baseMapper[k])) Input.keyMapper[k] = baseMapper[k];
        for (const [id, , , input] of ACTIONS) if (input && binds[id]) Input.keyMapper[binds[id]] = input;
        store("vermilion_keys", binds);
    }
    applyKeys();
    V.keys = { matches: (e, id) => !!binds[id] && e.keyCode === binds[id], name: id => keyName(binds[id]) };

    // =====================================================================
    // ESTILOS
    // =====================================================================
    const style = document.createElement("style");
    style.textContent = `
    .vm-el{position:absolute;pointer-events:auto}
    .vm-unit{display:flex;align-items:center;width:230px;cursor:pointer}
    .vm-face{position:relative;z-index:1;width:62px;height:62px;flex:none;border-radius:50%;border:2px solid #b8933f;
      background:radial-gradient(#3a3440,#0c0a10);box-shadow:0 0 0 2px #000,0 2px 8px #000a;overflow:visible}
    .vm-face canvas{width:58px;height:58px;border-radius:50%;display:block}
    .vm-face b{position:absolute;right:-4px;bottom:-3px;min-width:20px;height:20px;line-height:20px;text-align:center;
      border-radius:10px;background:#111;border:1px solid #b8933f;color:#ffd36b;font-size:12px}
    .vm-bars{flex:1;min-width:0;margin-left:-8px;padding:3px 6px 5px 12px;background:#0b0a0de0;border:1px solid #6d5630;border-radius:0 8px 8px 0}
    .vm-uname{font:600 13px Georgia,serif;color:#ffd36b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .vm-uname small{font:11px 'Segoe UI',sans-serif;color:#a99a78;margin-left:6px}
    .vm-bar{position:relative;height:13px;margin-top:2px;background:#000;border:1px solid #000;border-radius:3px;overflow:hidden}
    .vm-bar i{position:absolute;left:0;top:0;bottom:0;transition:width .18s}
    .vm-bar span{position:absolute;left:0;right:0;top:-2px;text-align:center;font-size:10.5px;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000}
    .vm-hpc i{background:linear-gradient(#4fe04a,#1c7d19)} .vm-mpc i{background:linear-gradient(#4a8cff,#1b3f9c)}
    .vm-foe i{background:linear-gradient(#ff5a4a,#9c1b12)}
    .vm-res-rage i{background:linear-gradient(#ff6a4a,#8c1a10)} .vm-res-energy i{background:linear-gradient(#ffe35a,#a88a12)}
    .vm-res-focus i{background:linear-gradient(#ffac4a,#9c5412)}
    .vm-cast{width:230px;height:18px}.vm-cast i{background:linear-gradient(#ffd36b,#a8761a);transition:none}.vm-cast span{top:1px;font-size:12px}
    .vm-act em{position:absolute;left:0;right:0;top:11px;text-align:center;font:700 16px 'Segoe UI',sans-serif;font-style:normal;color:#fff;text-shadow:0 0 4px #000,0 0 4px #000;pointer-events:none}
    .vm-foe-face{border-color:#c0392b}
    .vm-states{display:flex;flex-wrap:wrap;gap:2px;margin-top:2px;min-height:0}.vm-states canvas{width:18px;height:18px}
    .vm-actionbar{padding:5px 6px 6px;background:linear-gradient(#211c18f0,#0e0c0bf0);border:1px solid #8a6d3b;border-radius:9px;box-shadow:0 4px 18px #000b}
    .vm-slots{display:flex;gap:4px}
    .vm-act{position:relative;width:42px;height:42px;border:1px solid #5a4d38;border-radius:6px;background:#000c;cursor:pointer;overflow:hidden}
    .vm-act:hover{border-color:#ffd36b}
    .vm-act canvas{position:absolute;left:4px;top:4px;width:34px;height:34px;pointer-events:none}
    .vm-act kbd{position:absolute;left:2px;top:0;font:700 10px 'Segoe UI',sans-serif;color:#ddd;text-shadow:0 0 3px #000,0 0 3px #000;pointer-events:none}
    .vm-act b{position:absolute;right:2px;bottom:0;font-size:11px;text-shadow:0 0 3px #000;pointer-events:none}
    .vm-act u{position:absolute;left:0;right:0;bottom:0;height:0;background:#000a;pointer-events:none}
    .vm-act.vm-no canvas{filter:grayscale(1);opacity:.45}
    .vm-xp{height:8px;margin-top:5px}.vm-xp i{background:linear-gradient(#b36bff,#5a249c)}
    .vm-micro{display:flex;gap:3px;padding:4px;background:#0e0c0be8;border:1px solid #8a6d3b;border-radius:8px}
    .vm-micro .vm-btn{width:34px;height:34px;padding:0;font-size:17px}
    .vm-info{text-align:right;text-shadow:0 0 4px #000,0 0 4px #000;line-height:1.35}
    .vm-info div:first-child{font:600 15px Georgia,serif;color:#ffd36b}
    .vm-info small{color:#ddd}
    .vm-edit{position:absolute;top:0;left:0;right:0;bottom:0;pointer-events:auto;background:#0006;z-index:20}
    .vm-box{position:absolute;border:2px dashed #ffd36b;background:#ffd36b26;cursor:move;border-radius:6px;min-width:60px;min-height:24px}
    .vm-box span{position:absolute;left:0;top:0;padding:1px 6px;background:#000c;color:#ffd36b;font-size:11px;white-space:nowrap}
    .vm-box.vm-hidden{border-color:#888;background:#0008}
    .vm-box em{position:absolute;right:0;bottom:0;font-style:normal;background:#000c;padding:0 5px;cursor:pointer}
    .vm-editbar{position:absolute;left:50%;top:38%;white-space:nowrap;z-index:1;transform:translateX(-50%);display:flex;gap:10px;align-items:center;
      padding:8px 14px;background:#141110f5;border:1px solid #8a6d3b;border-radius:8px}
    .vm-menu .vm-btn{display:block;width:100%;margin:5px 0;padding:8px;font-size:15px}
    .vm-opt{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 4px;border-bottom:1px solid #ffffff12}
    .vm-opt input[type=range]{width:160px}
    .vm-opt input[type=checkbox]{width:18px;height:18px;cursor:pointer}
    .vm-opt .vm-btn{min-width:90px}
    .vm-optbody{height:340px;overflow:auto;padding-right:6px}
    .vm-death{position:absolute;top:0;left:0;right:0;bottom:0;pointer-events:none;background:radial-gradient(transparent 30%,#000c);z-index:2}
    .vm-death>div{pointer-events:auto;position:absolute;left:50%;top:22%;transform:translateX(-50%);text-align:center;padding:16px 26px;
      background:#160b0bf0;border:1px solid #8a3b3b;border-radius:10px}`;
    document.head.appendChild(style);

    // =====================================================================
    // DISPOSICIÓN (posición y tamaño de cada elemento)
    // =====================================================================
    // ax: l(izquierda) c(centro) r(derecha) · ay: t(arriba) m(medio) b(abajo)
    const elements = {};
    let layout = load("vermilion_layout", {});
    let editing = false;

    const scaleOf = () => (window.innerHeight / 720) * (opt.uiScale / 100);
    function place(id) {
        const e = elements[id];
        if (!e) return;
        const c = Object.assign({ s: 1, off: false }, e.def, layout[id]), k = scaleOf(), s = k * c.s, el = e.el.style;
        el.left = el.right = el.top = el.bottom = "auto";
        const shift = [];
        if (c.ax === "l") el.left = c.x * k + "px";
        else if (c.ax === "r") el.right = c.x * k + "px";
        else { el.left = `calc(50% + ${c.x * k}px)`; shift.push("translateX(-50%)"); }
        if (c.ay === "t") el.top = c.y * k + "px";
        else if (c.ay === "b") el.bottom = c.y * k + "px";
        else { el.top = `calc(50% + ${c.y * k}px)`; shift.push("translateY(-50%)"); }
        el.transformOrigin = `${{ l: "left", c: "center", r: "right" }[c.ax]} ${{ t: "top", m: "center", b: "bottom" }[c.ay]}`;
        el.transform = `${shift.join(" ")} scale(${s})`;
    }
    const layoutAll = () => Object.keys(elements).forEach(place);
    function register(id, label, el, def) {
        el.classList.add("vm-el");
        elements[id] = { el, label, def };
        V.ui.root.appendChild(el);
        place(id);
        show(id, false);
    }
    const hidden = id => !!(layout[id] && layout[id].off);
    function show(id, visible) {
        const e = elements[id];
        if (e) e.el.style.display = visible && !hidden(id) ? "" : "none";
    }
    V.layout = { register, show, place };
    addEventListener("resize", () => setTimeout(layoutAll, 50));

    function editUI() {
        V.ui.closeAll();
        editing = true;
        const overlay = h("div", { cls: "vm-edit" });
        const stop = () => { overlay.remove(); editing = false; store("vermilion_layout", layout); refresh(true); };
        const draw = () => {
            overlay.textContent = "";
            overlay.append(h("div", { cls: "vm-editbar" }, h("span", null, "Arrastra para mover · rueda para el tamaño · 👁 mostrar u ocultar"),
                btn("Restablecer", () => { layout = {}; layoutAll(); draw(); }), btn("Listo", stop)));
            for (const id in elements) {
                const e = elements[id];
                e.el.style.display = "";
                const r = e.el.getBoundingClientRect();
                const conf = () => (layout[id] = Object.assign({ s: 1, off: false }, e.def, layout[id]));
                const box = h("div", { cls: "vm-box" + (hidden(id) ? " vm-hidden" : ""), css: `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px` },
                    h("span", null, `${e.label} ${Math.round(((layout[id] && layout[id].s) || 1) * 100)}%`),
                    h("em", { onpointerdown: ev => ev.stopPropagation(), onclick: () => { const c = conf(); c.off = !c.off; draw(); } }, "👁"));
                box.onwheel = ev => {
                    ev.preventDefault();
                    const c = conf();
                    c.s = Math.max(0.6, Math.min(1.8, c.s + (ev.deltaY < 0 ? 0.05 : -0.05)));
                    place(id);
                    draw();
                };
                box.onpointerdown = ev => {
                    const dx = ev.clientX - box.offsetLeft, dy = ev.clientY - box.offsetTop;
                    const move = m => {
                        box.style.left = Math.max(0, Math.min(innerWidth - box.offsetWidth, m.clientX - dx)) + "px";
                        box.style.top = Math.max(0, Math.min(innerHeight - box.offsetHeight, m.clientY - dy)) + "px";
                    };
                    const up = () => {
                        removeEventListener("pointermove", move, true);
                        removeEventListener("pointerup", up, true);
                        const c = conf(), k = scaleOf(), x = box.offsetLeft, y = box.offsetTop, w = box.offsetWidth, hh = box.offsetHeight;
                        const cx = x + w / 2, cy = y + hh / 2;
                        c.ax = cx < innerWidth / 3 ? "l" : cx > innerWidth * 2 / 3 ? "r" : "c";
                        c.ay = cy < innerHeight / 3 ? "t" : cy > innerHeight * 2 / 3 ? "b" : "m";
                        c.x = (c.ax === "l" ? x : c.ax === "r" ? innerWidth - x - w : cx - innerWidth / 2) / k;
                        c.y = (c.ay === "t" ? y : c.ay === "b" ? innerHeight - y - hh : cy - innerHeight / 2) / k;
                        place(id);
                        draw();
                    };
                    addEventListener("pointermove", move, true);
                    addEventListener("pointerup", up, true);
                };
                overlay.appendChild(box);
            }
        };
        V.ui.root.appendChild(overlay);
        refresh(true);
        draw();
    }

    // =====================================================================
    // MARCOS DE UNIDAD
    // =====================================================================
    function unitFrame(foe) {
        const face = h("canvas", { width: 58, height: 58 }), level = h("b"), name = h("div", { cls: "vm-uname" });
        const bar = cls => { const fill = h("i"), text = h("span"); return { el: h("div", { cls: "vm-bar " + cls }, fill, text), fill, text }; };
        const hp = bar("vm-hpc"), mp = bar("vm-mpc"), states = h("div", { cls: "vm-states" });
        const faceBox = h("div", { cls: "vm-face" }, face, level);
        const el = h("div", { cls: "vm-unit" }, faceBox, h("div", { cls: "vm-bars" }, name, hp.el, mp.el, states));
        let sig = "";
        return {
            el, face,
            set(d) {
                const next = JSON.stringify(d);
                if (next === sig) return;
                sig = next;
                name.textContent = d.name;
                if (d.sub) name.appendChild(h("small", null, d.sub));
                level.textContent = d.level || "?";
                hp.el.className = "vm-bar " + (d.foe ? "vm-foe" : "vm-hpc");
                faceBox.className = "vm-face" + (d.foe ? " vm-foe-face" : "");
                const pct = (v, m) => m > 0 ? Math.max(0, Math.min(100, v / m * 100)) + "%" : "0%";
                hp.el.style.display = d.mhp ? "" : "none";
                hp.fill.style.width = pct(d.hp, d.mhp);
                hp.text.textContent = `${Math.max(0, Math.ceil(d.hp))} / ${d.mhp}`;
                mp.el.style.display = d.mmp ? "" : "none";
                mp.el.className = "vm-bar " + ({ rage: "vm-res-rage", energy: "vm-res-energy", focus: "vm-res-focus" }[d.res] || "vm-mpc");
                mp.fill.style.width = pct(d.mp, d.mmp);
                mp.text.textContent = `${d.mp} / ${d.mmp}`;
                states.textContent = "";
                states.append(...(d.icons || []).map(i => V.ui.icon(i)));
            }
        };
    }

    // Retrato a partir del sprite del mapa (con ropa y color de pelo)
    function paintFace(canvas, source, sx, sy, sw, sh) {
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, 58, 58);
        ctx.imageSmoothingEnabled = false;
        const side = Math.min(sw, sh * 0.68);
        ctx.drawImage(source, sx + (sw - side) / 2, sy + sh * 0.04, side, side, 0, 0, 58, 58);
    }
    function baseFace(canvas, file, index) {
        if (!file) return;
        const bitmap = ImageManager.loadCharacter(file);
        bitmap.addLoadListener(() => {
            const big = ImageManager.isBigCharacter(file);
            const pw = bitmap.width / (big ? 3 : 12), ph = bitmap.height / (big ? 4 : 8);
            paintFace(canvas, bitmap._canvas || bitmap._image, ((big ? 0 : (index % 4) * 3) + 1) * pw,
                (big ? 0 : Math.floor(index / 4) * 4) * ph, pw, ph);
        });
    }
    // Una capa del personaje con su color (tinte o degradado del pelo)
    function paintLayer(sprite) {
        const f = sprite._frame;
        const out = document.createElement("canvas");
        out.width = f.width;
        out.height = f.height;
        const ctx = out.getContext("2d");
        const draw = () => ctx.drawImage(sprite.bitmap.canvas, f.x, f.y, f.width, f.height, 0, 0, f.width, f.height);
        draw();
        const gradient = sprite.gradientFilter;
        const tint = sprite.tint === undefined ? 0xffffff : sprite.tint;
        if (gradient) {
            const low = gradient.shadowColor, high = gradient.highlightColor;
            const image = ctx.getImageData(0, 0, out.width, out.height), d = image.data;
            for (let i = 0; i < d.length; i += 4) {
                const light = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
                for (let c = 0; c < 3; c++) d[i + c] = (low[c] + (high[c] - low[c]) * light) * 255;
            }
            ctx.putImageData(image, 0, 0);
        } else if (tint !== 0xffffff) {
            ctx.globalCompositeOperation = "multiply";
            ctx.fillStyle = "#" + tint.toString(16).padStart(6, "0");
            ctx.fillRect(0, 0, out.width, out.height);
            ctx.globalCompositeOperation = "destination-in";
            draw();
        }
        return out;
    }
    function spriteFace(canvas, character) {
        const scene = SceneManager._scene;
        const sprite = scene._spriteset && scene._spriteset._characterSprites.find(s => s._character === character);
        if (!sprite || !sprite.bitmap || !sprite.bitmap.isReady()) return false;
        // Se le pone de frente solo durante la foto (no llega a verse en pantalla)
        const direction = character._direction, pattern = character._pattern;
        try {
            character._direction = 2;
            character._pattern = 1;
            sprite.update();
            const layers = (sprite._visualLayers || []).filter(l => l.bitmap);
            if (layers.some(l => !l.bitmap.isReady() && !l.bitmap.isError())) return false;
            const w = sprite._frame.width, h2 = sprite._frame.height;
            const shot = document.createElement("canvas");
            shot.width = w;
            shot.height = h2;
            const ctx = shot.getContext("2d");
            const z = l => (l === sprite ? 0 : l.z || 0);
            const parts = layers.filter(l => l.visible).concat(sprite).sort((a, b) => z(a) - z(b) || (a === sprite ? -1 : 1));
            for (const part of parts) {
                const image = paintLayer(part), own = part === sprite;
                ctx.drawImage(image, (w - image.width) / 2 + (own ? 0 : part.x), h2 - image.height + (own ? 0 : part.y));
            }
            paintFace(canvas, shot, 0, 0, w, h2);
            return true;
        } catch (e) {
            console.warn("[HUD] Retrato:", e);
            return false;
        } finally {
            character._direction = direction;
            character._pattern = pattern;
            sprite.update();
        }
    }
    const faceState = new WeakMap();
    function updateFace(canvas, key, character, file, index) {
        let st = faceState.get(canvas);
        if (!st || st.key !== key) {
            st = { key, done: false, since: Graphics.frameCount };
            faceState.set(canvas, st);
            baseFace(canvas, file, index);
        }
        // Se espera un momento a que las capas de ropa terminen de cargar
        if (!st.done && character && Graphics.frameCount - st.since > 30) st.done = spriteFace(canvas, character);
    }

    const self = unitFrame(), other = unitFrame();
    register("player", "Tu personaje", self.el, { ax: "l", ay: "t", x: 10, y: 10 });
    register("target", "Objetivo", other.el, { ax: "l", ay: "t", x: 258, y: 10 });
    self.el.onclick = () => openCharacter();

    // Objetivo seleccionado (lo decide el combate): un enemigo o un jugador
    const DEBUFF_ICONS = { stun: 9, slow: 82, weak: 58, poison: 2, burn: 64, shadow: 71 };
    function targetData() {
        const selected = V.Combat.target();
        if (!selected) return null;
        if (selected.uid) {
            const players = (V.Net && V.Net.tree().players) || {}, p = players[selected.uid];
            if (!p || p.chr === undefined) return null;
            const remote = V.Net.remote && V.Net.remote(selected.uid);
            updateFace(other.face, "p" + selected.uid + p.eq + p.hid, remote, p.chr, p.idx);
            return { name: p.name, level: p.level, hp: p.hp || 0, mhp: p.mhp || 0 };
        }
        const ev = selected.ev, info = ev._cbInfo;
        updateFace(other.face, "e" + ev.characterName() + ev.characterIndex(), null, ev.characterName(), ev.characterIndex());
        return { name: info.name, sub: info.boss ? "Jefe" : "", level: info.level, hp: ev._hp, mhp: ev._absHpMax, foe: true,
            icons: V.Combat.debuffs(ev).map(k => DEBUFF_ICONS[k]) };
    }
    other.el.onclick = other.el.oncontextmenu = () => {
        const selected = V.Combat.target();
        if (selected && selected.uid && V.Net.menu) V.Net.menu(selected.uid);
    };

    // =====================================================================
    // BARRA DE ACCIÓN
    // =====================================================================
    // Cada hueco guarda una habilidad {t:"ab"} o un objeto {t:"item"}
    function actionBar() {
        const bar = $gameSystem._vmBar || ($gameSystem._vmBar = Array(10).fill(null));
        for (let i = 0; i < bar.length; i++) {
            const a = bar[i];
            if (a && a.t === "skill") bar[i] = a.id === actor().attackSkillId() ? { t: "ab", id: "auto" } : null;
        }
        return bar;
    }
    const entry = a => {
        if (!a) return null;
        if (a.t === "item") {
            const item = $dataItems[a.id];
            return item && { name: item.name, description: item.description, iconIndex: item.iconIndex, item };
        }
        const ab = V.Combat.ability(a.id);
        return ab && { name: ab.name, description: describe(ab), iconIndex: ab.icon };
    };
    function describe(ab) {
        const info = [];
        if (ab.cost) info.push(`Coste: ${ab.cost} de ${V.Combat.resource().name.toLowerCase()}`);
        if (ab.cd) info.push(`Reutilización: ${ab.cd / 60} s`);
        if (ab.cast) info.push(`Lanzamiento: ${(ab.cast / 60).toFixed(1)} s`);
        if (ab.range) info.push(ab.range > 2 ? `Alcance: ${Math.round(ab.range)}` : "Cuerpo a cuerpo");
        return ab.desc + (info.length ? "\n" + info.join(" · ") : "");
    }
    // Las habilidades recién aprendidas se colocan solas en la barra
    function placeNew() {
        const seen = $gameSystem._vmSeen || ($gameSystem._vmSeen = []);
        for (const ab of V.Combat.known()) {
            if (seen.includes(ab.id)) continue;
            seen.push(ab.id);
            const bar = actionBar(), free = bar.indexOf(null);
            if (free >= 0 && !bar.some(a => a && a.id === ab.id)) bar[free] = { t: "ab", id: ab.id };
        }
    }
    let cooldown = 0, barSig = "";

    const slots = Array.from({ length: 10 }, (_, i) => h("div", { cls: "vm-act" }));
    const xp = { fill: h("i") };
    const xpBar = h("div", { cls: "vm-bar vm-xp" }, xp.fill);
    register("bar", "Barra de acción", h("div", { cls: "vm-actionbar" }, h("div", { cls: "vm-slots" }, slots), xpBar), { ax: "c", ay: "b", x: 0, y: 8 });

    slots.forEach((el, i) => {
        el.onclick = () => use(i);
        el.oncontextmenu = () => { actionBar()[i] = null; barSig = ""; };
        el._drop = p => {
            if (p.kind === "ability") actionBar()[i] = { t: "ab", id: p.id };
            else if (p.kind === "bag" && DataManager.isItem(p.item)) actionBar()[i] = { t: "item", id: p.item.id };
            else if (p.kind === "action") { const bar = actionBar(); [bar[p.from], bar[i]] = [bar[i], bar[p.from]]; }
            else return false;
            barSig = "";
            return true;
        };
        // Arrastrar un botón a otro los intercambia
        el.onpointerdown = e => {
            const a = actionBar()[i];
            if (e.button !== 0 || !a) return;
            const up = ev => {
                removeEventListener("pointerup", up, true);
                const to = slots.indexOf(document.elementFromPoint(ev.clientX, ev.clientY));
                if (to >= 0 && to !== i) { slots[to]._drop({ kind: "action", from: i }); el._moved = true; setTimeout(() => { el._moved = false; }, 50); }
            };
            addEventListener("pointerup", up, true);
        };
    });

    function use(i) {
        if (slots[i]._moved || !onMap() || isDead() || $gameMessage.isBusy()) return;
        const a = actionBar()[i], data = entry(a), who = actor();
        if (!data) return;
        if (a.t === "ab") return V.Combat.use(a.id);
        const item = data.item;
        if (cooldown > 0) return;
        if (![7, 8, 9, 10, 11, 12, 13, 14].includes(item.scope)) return toast("Ese objeto no se puede usar desde aquí.");
        if (!who.canUse(item)) return SoundManager.playBuzzer();
        const action = new Game_Action(who);
        action.setItemObject(item);
        who.useItem(item);
        action.apply(who);
        action.applyGlobal();
        V.fx.heal($gamePlayer);
        cooldown = 90;
        barSig = "";
    }

    function renderBar() {
        placeNew();
        const bar = actionBar();
        const state = bar.map(a => {
            const data = entry(a);
            if (!data) return 0;
            const count = a.t === "item" ? $gameParty.numItems(data.item) : 0;
            return [a.t, a.id, count, a.t === "item" ? count > 0 : V.Combat.usable(a.id), data.iconIndex, data.description];
        });
        const sig = JSON.stringify([state, bar.map((_, i) => V.keys.name("bar" + (i + 1)))]);
        if (sig !== barSig) {
            barSig = sig;
            slots.forEach((el, i) => {
                const data = entry(bar[i]), s = state[i];
                el.textContent = "";
                el.className = "vm-act" + (s && !s[3] ? " vm-no" : "");
                el.title = data ? `${data.name}\n${data.description}\n(clic derecho para quitar)` : "Arrastra aquí una habilidad (P) o un objeto";
                if (data) el.append(V.ui.icon(data.iconIndex));
                el.append(h("kbd", null, V.keys.name("bar" + (i + 1))));
                if (s && s[0] === "item") el.append(h("b", null, String(s[2])));
                el.append(h("u"), h("em"));
            });
        }
        slots.forEach((el, i) => {
            const a = bar[i], shade = el.querySelector("u"), secs = el.querySelector("em");
            if (!shade) return;
            const cd = !a ? { k: 0, secs: 0 } : a.t === "ab" ? V.Combat.cooldown(a.id) : { k: cooldown / 90, secs: 0 };
            shade.style.height = Math.max(0, Math.min(1, cd.k)) * 100 + "%";
            secs.textContent = cd.secs > 1 ? cd.secs : "";
        });
        const who = actor();
        const level = who.level, base = who.expForLevel(level), next = who.isMaxLevel() ? 0 : who.expForLevel(level + 1) - base;
        const have = who.currentExp() - base;
        xp.fill.style.width = next ? Math.max(0, Math.min(100, have / next * 100)) + "%" : "100%";
        xpBar.title = next ? `Experiencia: ${have} / ${next}` : "Nivel máximo";
    }

    // ---------- Barra de lanzamiento ----------
    const castFill = h("i"), castText = h("span");
    register("cast", "Barra de lanzamiento", h("div", { cls: "vm-bar vm-cast" }, castFill, castText), { ax: "c", ay: "b", x: 0, y: 96 });
    function renderCast() {
        const c = V.Combat.casting();
        castFill.style.width = (c ? c.k : editing ? 0.6 : 0) * 100 + "%";
        castText.textContent = c ? c.name : editing ? "Lanzamiento" : "";
        show("cast", !!c || editing);
    }

    // ---------- Libro de habilidades ----------
    function openSkills() {
        if (V.ui.get("skills")) return V.ui.get("skills").close();
        const w = V.ui.win("skills", "Habilidades", { width: 360, modal: false });
        const level = actor().level;
        w.render(h("small", null, "Arrastra a la barra, o haz clic para ponerla en el primer hueco."),
            h("div", { css: "max-height:420px;overflow:auto" }, V.Combat.classAbilities().map(ab => {
                const locked = ab.level > level || !V.Combat.learned(ab.id);
                const icon = V.ui.slot(null, 0, { drag: locked ? null : { kind: "ability", id: ab.id, icon: ab.icon } });
                icon.append(V.ui.icon(ab.icon));
                return h("div", { cls: "vm-line", css: locked ? "opacity:.45" : "", onclick: e => {
                    if (locked || icon._dragged || e.target === icon) return;
                    const free = actionBar().indexOf(null);
                    if (free < 0) return toast("La barra está llena.", true);
                    actionBar()[free] = { t: "ab", id: ab.id };
                    barSig = "";
                } }, icon, h("div", { cls: "vm-grow" },
                    h("b", null, ab.name + (ab.level > level ? ` (nivel ${ab.level})` : locked ? " (ve al instructor)" : "")),
                    h("div", { css: "white-space:pre-line" }, h("small", { css: "color:#a99a78" }, describe(ab)))));
            })));
    }

    // =====================================================================
    // MICRO MENÚ, INFORMACIÓN Y MENÚ DEL JUEGO
    // =====================================================================
    function openCharacter() {
        const sheet = SceneManager._scene._vermilionSheet;
        if (sheet) { SoundManager.playOk(); sheet.toggle(); }
    }
    const openSocial = () => { const w = V.ui.get("social"); if (w) w.close(); else if (V.social) V.social.open(); };
    const openRep = () => { if (window.Scene_Reputation) SceneManager.push(window.Scene_Reputation); };

    const micro = h("div", { cls: "vm-micro" });
    register("micro", "Menú rápido", micro, { ax: "r", ay: "b", x: 10, y: 8 });
    function renderMicro() {
        const items = [["👤", "Personaje", openCharacter, "char"], ["📖", "Habilidades", openSkills, "skills"],
            ["🎒", "Bolsas", () => V.bags.toggle(), "bags"], ["📜", "Misiones", () => V.Quests && V.Quests.openLog(), "quests"],
            ["🗺", "Mapa", () => V.map && V.map.open(), "map"], ["👥", "Social", openSocial, "social"], ["⚔", "Buscador de mazmorra", () => V.dungeons && V.dungeons.toggle(), "dungeons"],
            ["🏅", "Reputación", openRep, "rep"], ["⚙", "Menú del juego", gameMenu]];
        micro.textContent = "";
        micro.append(...items.map(([icon, label, fn, key]) => btn(icon, fn, { title: key ? `${label} (${V.keys.name(key)})` : `${label} (Esc)` })));
    }
    renderMicro();

    const infoZone = h("div"), infoLine = h("small");
    register("info", "Zona y hora", h("div", { cls: "vm-info" }, infoZone, infoLine), { ax: "r", ay: "t", x: 12, y: 8 });
    let frames = 0, fpsAt = 0, fps = 0;
    function renderInfo() {
        frames++;
        const now = Date.now();
        if (now - fpsAt < 1000) return;
        fps = Math.round(frames * 1000 / (now - fpsAt));
        frames = 0;
        fpsAt = now;
        infoZone.textContent = ($dataMap && $gameMap.displayName()) || ($dataMapInfos[$gameMap.mapId()] || {}).name || "";
        const parts = [new Date().toTimeString().slice(0, 5)];
        if (V.Net && V.Net.room()) parts.push(`${V.Net.ping()} ms`);
        else parts.push("conectando…");
        if (opt.fps) parts.push(`${fps} fps`);
        infoLine.textContent = parts.join(" · ");
    }

    function gameMenu() {
        if (V.ui.get("menu")) return V.ui.get("menu").close();
        V.ui.closeAll();
        SoundManager.playOk();
        const w = V.ui.win("menu", "Menú del juego", { width: 260 });
        const go = fn => () => { w.close(); fn(); };
        const desktop = Utils.isNwjs() || /Electron/.test(navigator.userAgent);
        w.render(h("div", { cls: "vm-menu" },
            btn("Volver al juego", () => w.close()),
            V.unstuck ? btn("Desatascar", go(V.unstuck)) : null,
            btn("Opciones", go(() => options("sound"))),
            btn("Editar interfaz", go(editUI)),
            btn("Personaje", go(openCharacter)),
            btn("Social", go(openSocial)),
            btn("Lista de personajes", go(async () => {
                if ($gameMap.isEventRunning()) return;
                if (V.Net) await V.Net.save();
                SceneManager.goto(Scene_Title);
            })),
            desktop ? btn("Salir del juego", go(async () => { if (V.Net) await V.Net.save(); SceneManager.exit(); window.close(); })) : null));
    }

    // ---------- Ventana de opciones ----------
    let capturing = null;
    function options(tab) {
        const w = V.ui.win("options", "Opciones", { width: 440 });
        const row = (label, control) => h("div", { cls: "vm-opt" }, h("span", null, label), control);
        const slider = (label, value, min, max, set, unit = "%") => {
            const out = h("small", { css: "display:inline-block;width:44px;text-align:right" }, value + unit);
            const input = h("input", { type: "range", min, max, value, oninput: () => {
                set(Number(input.value));
                out.textContent = input.value + unit;
                applyOptions();
            } });
            return row(label, h("span", { css: "display:flex;align-items:center;gap:6px" }, input, out));
        };
        const check = (label, value, set) => {
            const input = h("input", { type: "checkbox", checked: value, onchange: () => { set(input.checked); applyOptions(); } });
            return row(label, input);
        };
        const flag = (label, key) => check(label, opt[key], v => { opt[key] = v; });
        const volume = (label, key) => slider(label, ConfigManager[key], 0, 100, v => { ConfigManager[key] = v; ConfigManager.save(); });
        const pages = {
            sound: ["Sonido", () => [
                slider("Volumen general", opt.master, 0, 100, v => { opt.master = v; }),
                volume("Música", "bgmVolume"), volume("Ambiente", "bgsVolume"),
                volume("Efectos", "seVolume"), volume("Fanfarrias", "meVolume")]],
            video: ["Gráficos", () => [
                check("Pantalla completa", Graphics._isFullScreen(), () => Graphics._switchFullScreen()),
                slider("Brillo", opt.brightness, 60, 150, v => { opt.brightness = v; }),
                flag("Píxeles nítidos", "pixel"), flag("Mostrar FPS", "fps"),
                flag("Nombres sobre los jugadores", "names"), flag("Bocadillos", "bubbles"), flag("Números de daño", "damage"), flag("Barras de vida de enemigos", "enemyBars"), flag("Flecha de guía de la misión", "guideArrow")]],
            game: ["Juego", () => [
                check("Correr siempre", ConfigManager.alwaysDash, v => { ConfigManager.alwaysDash = v; ConfigManager.save(); }),
                flag("Moverse haciendo clic en el suelo", "clickMove"), flag("Recoger el botín automáticamente", "autoLoot"),
                flag("Rechazar invitaciones a grupo", "blockInvites"), flag("Rechazar intercambios", "blockTrades"),
                flag("Avisar cuando se conecta un amigo", "friendNotices"),
                flag("Hora en los mensajes del chat", "chatTime"), flag("Atenuar el chat sin actividad", "chatFade"),
                slider("Tamaño de letra del chat", opt.chatSize, 11, 20, v => { opt.chatSize = v; }, "px"),
                slider("Fondo del chat", opt.chatAlpha, 0, 95, v => { opt.chatAlpha = v; })]],
            keys: ["Controles", () => [
                h("small", null, "Pulsa un botón y después la tecla nueva. Supr la deja sin asignar. Las flechas siempre mueven."),
                ACTIONS.map(([id, label]) => row(label, btn(capturing === id ? "Pulsa una tecla..." : keyName(binds[id]), () => { capturing = id; options("keys"); }))),
                h("div", { cls: "vm-row", css: "justify-content:center" }, btn("Teclas por defecto", () => {
                    ACTIONS.forEach(a => { binds[a[0]] = a[2]; });
                    applyKeys(); renderMicro(); options("keys");
                }))]],
            ui: ["Interfaz", () => [
                slider("Tamaño general", opt.uiScale, 70, 140, v => { opt.uiScale = v; }),
                h("div", { cls: "vm-row", css: "justify-content:center;margin-top:12px" }, btn("Mover elementos", editUI),
                    btn("Restablecer disposición", () => { layout = {}; store("vermilion_layout", layout); layoutAll(); }))]]
        };
        const body = h("div", { cls: "vm-optbody" }, pages[tab][1]());
        w.render(h("div", { cls: "vm-tabs" }, Object.keys(pages).map(id =>
            btn(pages[id][0], () => { capturing = null; options(id); }, { cls: "vm-btn" + (id === tab ? " vm-on" : "") }))), body);
        if (tab === "keys") body.scrollTop = options.scroll || 0;
        body.onscroll = () => { if (tab === "keys") options.scroll = body.scrollTop; };
    }

    addEventListener("keydown", e => {
        if (!capturing) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const id = capturing;
        capturing = null;
        if (e.keyCode !== 27) {
            const code = e.keyCode === 46 ? 0 : e.keyCode;
            if (code === 13) toast("Intro está reservada para el chat.", true);
            else {
                for (const k in binds) if (code && k !== id && binds[k] === code) binds[k] = 0;
                binds[id] = code;
                applyKeys();
                renderMicro();
            }
        }
        Input.clear();
        options("keys");
    }, true);

    // Un botón no se queda con el foco (si no, Espacio o Intro volverían a pulsarlo)
    V.ui.root.addEventListener("click", e => { const b = e.target.closest("button"); if (b) b.blur(); });

    // ---------- Teclado en el mapa ----------
    addEventListener("keydown", e => {
        if (!onMap() || typing(e) || editing) return;
        if (e.key === "Escape") {
            // Con ventanas abiertas, ESC las cierra (lo hace la base de la interfaz)
            if ($gameMessage.isBusy() || V.ui.anyOpen()) return;
            const sheet = SceneManager._scene._vermilionSheet;
            e.stopImmediatePropagation();
            if (sheet && sheet.visible) sheet.toggle();
            else if (!V.Combat.clear()) gameMenu();
            Input.clear();
            return;
        }
        if (e.repeat || e.ctrlKey || e.altKey || $gameMessage.isBusy()) return;
        if (V.keys.matches(e, "target")) { e.preventDefault(); V.Combat.cycle(); }
        else if (V.keys.matches(e, "skills")) openSkills();
        else if (V.keys.matches(e, "quests") && V.Quests) V.Quests.openLog();
        else if (V.keys.matches(e, "map") && V.map) V.map.open();
        else if (V.keys.matches(e, "dungeons") && V.dungeons) V.dungeons.toggle();
        else for (let i = 0; i < 10; i++) if (V.keys.matches(e, "bar" + (i + 1))) { use(i); break; }
    }, true);

    // =====================================================================
    // MUERTE: liberar el espíritu en vez de "Game Over"
    // =====================================================================
    let death = null;
    function die() {
        if (death || (V.death && V.death.ghost())) return;
        V.Combat.clear();
        $gameTemp.clearDestination();
        V.ui.closeAll();
        $gamePlayer.setOpacity(110);
        death = h("div", { cls: "vm-death" }, h("div", null,
            h("div", { css: "font:600 24px Georgia,serif;color:#ff6b5e;margin-bottom:10px" }, "Has muerto"),
            btn("Liberar espíritu", release)));
        V.ui.root.appendChild(death);
    }
    function revive() {
        if (death) death.remove();
        death = null;
        if ($gamePlayer) $gamePlayer.setOpacity(255);
    }
    function release() {
        if (V.death) { revive(); return V.death.release(); }
        const who = actor(), data = V.CC && V.CC.Data;
        const race = data && data.races[$gameVariables.value(data.raceVarId)];
        const to = (race && race.spawn) || { mapId: $dataSystem.startMapId, x: $dataSystem.startX, y: $dataSystem.startY };
        who.setHp(Math.ceil(who.mhp / 2));
        revive();
        $gamePlayer.reserveTransfer(to.mapId, to.x, to.y, 2, 0);
    }
    const _goto = SceneManager.goto;
    SceneManager.goto = function(sceneClass) {
        if (sceneClass === Scene_Gameover && isDead() && onMap()) return die();
        _goto.apply(this, arguments);
    };
    const _canMove = Game_Player.prototype.canMove;
    Game_Player.prototype.canMove = function() { return (!isDead() || !!(V.death && V.death.ghost())) && !editing && _canMove.call(this); };
    // Los números de daño se pueden ocultar (el daño se sigue sincronizando)
    const _popup = Scene_Map.prototype.createAbsPopup;
    Scene_Map.prototype.createAbsPopup = function(target, value, isRed, style) {
        const layer = this._spriteset && this._spriteset._tilemap, before = layer ? layer.children.length : 0;
        _popup.call(this, target, value, isRed, style);
        if (!opt.damage && layer && layer.children.length > before) layer.removeChild(layer.children[layer.children.length - 1]);
    };

    // =====================================================================
    // ACTUALIZACIÓN
    // =====================================================================
    const ids = ["player", "target", "party", "bar", "cast", "micro", "chat", "info"];
    function refresh(force) {
        if (!onMap() || !actor() || !$dataMap) return;
        const scene = SceneManager._scene, who = actor();
        const sheet = !!(scene._vermilionSheet && scene._vermilionSheet.visible);
        updateFace(self.face, who.characterName() + who.characterIndex() + who.equips().map(i => i ? i.id : 0) + who._hairColorId,
            $gamePlayer, who.characterName(), who.characterIndex());
        const res = V.Combat.resource();
        self.set({ name: who.name(), sub: who.currentClass().name, level: who.level, hp: who.hp, mhp: who.mhp, mp: res.cur, mmp: res.max,
            res: res.color, icons: V.Combat.buffs().map(b => b.icon).concat(who.allIcons()).slice(0, 10) });
        const target = targetData();
        if (target) other.set(target);
        else if (editing) other.set({ name: "Objetivo", level: 1, hp: 60, mhp: 100, foe: true });
        renderBar();
        renderCast();
        renderInfo();
        if (editing && !force) return;
        show("player", !sheet);
        show("target", !sheet && (!!target || editing));
        show("party", !sheet);
        show("bar", true);
        show("micro", true);
        show("chat", !sheet);
        show("info", opt.info);
    }

    const _mapUpdate = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _mapUpdate.call(this);
        if (cooldown > 0) cooldown--;
        if (death && !isDead()) revive();
        refresh();
    };
    const _mapStart = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        // Chat y grupo viven en otros plugins: se añaden a la disposición una vez
        if (V.chat && !elements.chat) register("chat", "Chat", V.chat.el, { ax: "l", ay: "b", x: 10, y: 8 });
        if (V.social && V.social.partyEl && !elements.party) register("party", "Grupo", V.social.partyEl, { ax: "l", ay: "t", x: 10, y: 92 });
        _mapStart.call(this);
        layoutAll();
        refresh();
        if (isDead()) die();
    };
    const _mapTerminate = Scene_Map.prototype.terminate;
    Scene_Map.prototype.terminate = function() {
        _mapTerminate.call(this);
        // Entre mapas la interfaz se queda; al salir del juego se esconde
        if (!SceneManager.isNextScene(Scene_Map)) {
            ids.forEach(id => show(id, false));
            revive();
        }
    };
    V.hudApi = { options, editUI, gameMenu, openSkills };
})();
