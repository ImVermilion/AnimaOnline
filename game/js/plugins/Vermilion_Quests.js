//=============================================================================
// Vermilion_Quests.js
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v1.0] Misiones estilo WoW: NPC, seguimiento, diario y marcas en el mapa
 * @author Vermilion Games
 * @help
 * ============================================================================
 * Orden: ... Vermilion_HUD, Vermilion_Minimap, Vermilion_Quests
 * ============================================================================
 * CREAR UNA MISIÓN
 *  1. Pon en el evento del NPC un comentario:   <npc: elena>
 *     (el nombre del evento es el que se muestra).
 *     Opcional:  <saludo: Buen día, viajero.>
 *  2. En los parámetros de este plugin, "Misiones", añade una entrada y en
 *     "La da" escribe  elena.
 *
 * TIPOS DE OBJETIVO
 *  matar     elige el Enemigo y la cantidad
 *  recoger   elige el Objeto y la cantidad (se entrega al terminar)
 *  hablar    escribe el id del NPC
 *  ir        mapa, X e Y del sitio que hay que visitar
 *  objeto    cosas para recoger del suelo. Crea eventos SIN gráfico con el
 *            comentario  <objeto: seta, Seta de Solbruma>  y escribe  seta.
 *            Solo se ven mientras la misión las pide.
 *
 * Encadenar: pon en "Requiere" el id de la misión anterior.
 * L: diario de misiones.
 *
 * POSADAS Y TENDEROS (comentarios en el evento del NPC, junto a <npc: id>)
 *   <posada: Solbruma>     permite fijar aquí la piedra del hogar
 *   <accion: Comerciar>    texto del botón que ejecuta el resto del evento
 * OBJETOS DEL SUELO: <objeto: id, Nombre, estilo>  (seta, flor, cristal, chatarra)
 *
 * @param misiones
 * @text Misiones
 * @type struct<Mision>[]
 * @default []
 */
/*~struct~Mision:
 * @param id
 * @text Id (único, sin espacios)
 * @param nombre
 * @text Título
 * @param da
 * @text La da (id del NPC)
 * @param entrega
 * @text Se entrega a (vacío = el mismo)
 * @param requiere
 * @text Requiere (id de misión)
 * @param nivel
 * @text Nivel mínimo
 * @type number
 * @default 1
 * @param nivelMision
 * @text Nivel de la misión (se muestra y colorea; vacío = el mínimo)
 * @type number
 * @default 0
 * @param texto
 * @text Lo que dice al ofrecerla
 * @type multiline_string
 * @param textoFin
 * @text Lo que dice al entregarla
 * @type multiline_string
 * @param objetivos
 * @text Objetivos
 * @type struct<Objetivo>[]
 * @param xp
 * @text Experiencia
 * @type number
 * @default 50
 * @param oro
 * @text Dinero en bronce (100 = 1 plata, 10000 = 1 oro)
 * @type number
 * @default 0
 * @param armaClase
 * @text Arma según la clase (0 ninguna, 1 básica, 2 buena)
 * @type number
 * @max 2
 * @default 0
 * @param premios
 * @text Objetos de premio
 * @type struct<Premio>[]
 * @param reputacion
 * @text Reputación (id de la entrada)
 * @param repValor
 * @text Puntos de reputación
 * @type number
 * @default 0
 * @param repetible
 * @text Se puede repetir (icono azul)
 * @type boolean
 * @default false
 * @param diaria
 * @text Diaria: una vez al día (icono turquesa)
 * @type boolean
 * @default false
 */
/*~struct~Objetivo:
 * @param tipo
 * @type select
 * @option matar
 * @option recoger
 * @option hablar
 * @option ir
 * @option objeto
 * @default matar
 * @param enemigo
 * @text Enemigo (matar)
 * @type enemy
 * @param item
 * @text Objeto (recoger)
 * @type item
 * @param clave
 * @text Id del NPC (hablar) u objeto del suelo
 * @param cantidad
 * @type number
 * @default 1
 * @param mapa
 * @text Mapa (ir)
 * @type number
 * @param x
 * @type number
 * @param y
 * @type number
 * @param texto
 * @text Texto propio (opcional)
 */
/*~struct~Premio:
 * @param item
 * @text Objeto
 * @type item
 * @param arma
 * @text o Arma
 * @type weapon
 * @param armadura
 * @text o Armadura
 * @type armor
 * @param cantidad
 * @type number
 * @default 1
 */
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};
    const { h, btn, win, toast, icon } = V.ui;
    const fx = V.fx, world = V.World;

    const parse = (text, fallback) => { try { return JSON.parse(text); } catch (e) { return fallback; } };
    const list = text => parse(text || "[]", []).map(s => parse(s, {}));
    const num = (v, fallback = 0) => (v === undefined || v === "" ? fallback : Number(v));
    const key = v => String(v || "").trim().toLowerCase();
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const log = text => $gameSystem.addWoWLog && $gameSystem.addWoWLog({ speaker: "", text, isSystem: true });
    const hero = () => $gameParty.leader();

    // =====================================================================
    // DATOS
    // =====================================================================
    const QUESTS = {};
    for (const q of list(PluginManager.parameters("Vermilion_Quests").misiones)) {
        if (!q.id) continue;
        QUESTS[key(q.id)] = {
            id: key(q.id), name: q.nombre || q.id, giver: key(q.da), taker: key(q.entrega) || key(q.da),
            requires: key(q.requiere), level: num(q.nivel, 1), rank: num(q.nivelMision) || num(q.nivel, 1), classWeapon: num(q.armaClase), text: q.texto || "", endText: q.textoFin || "¡Buen trabajo!",
            xp: num(q.xp), gold: num(q.oro), rep: q.reputacion || "", repValue: num(q.repValor), daily: q.diaria === "true", repeat: q.repetible === "true" || q.diaria === "true",
            goals: list(q.objetivos).map(o => ({ type: o.tipo || "matar", enemy: num(o.enemigo), item: num(o.item), key: key(o.clave),
                count: Math.max(1, num(o.cantidad, 1)), map: num(o.mapa), x: num(o.x), y: num(o.y), text: o.texto || "" })),
            rewards: list(q.premios).map(p => ({ item: num(p.item), weapon: num(p.arma), armor: num(p.armadura), count: num(p.cantidad, 1) }))
        };
    }
    // Arma de premio para cada clase: [básica, buena]
    const CLASS_WEAPONS = { 1: [1, 8], 2: [2, 10], 3: [3, 12], 4: [4, 11], 5: [6, 14], 6: [2, 10], 7: [2, 10], 8: [7, 17] };
    const rewardsOf = q => {
        const tier = q.classWeapon, cls = $gameParty.leader() && $gameParty.leader()._classId;
        return tier && CLASS_WEAPONS[cls] ? q.rewards.concat({ weapon: CLASS_WEAPONS[cls][tier - 1], count: 1 }) : q.rewards;
    };
    // Color del nivel como en el WoW, según lo difícil que te resulte
    const rankColor = rank => {
        const d = rank - $gameParty.leader().level;
        return d >= 3 ? "#ff5a4a" : d >= 1 ? "#ff9a3a" : d >= -1 ? "#ffd21a" : d >= -4 ? "#5fe05f" : "#9a9a9a";
    };
    const title = q => h("span", null, h("span", { css: `color:${rankColor(q.rank)};margin-right:5px` }, `[${q.rank}]`), q.name, q.repeat ? h("small", { css: `color:${KIND_COLOR[kindOf(q)]};margin-left:5px` }, q.daily ? "(diaria)" : "(repetible)") : null);
    const rewardItem = r => (r.weapon ? $dataWeapons[r.weapon] : r.armor ? $dataArmors[r.armor] : $dataItems[r.item]);

    // =====================================================================
    // ESTADO (se guarda con el personaje)
    // =====================================================================
    function state() {
        const s = $gameSystem._vmq || ($gameSystem._vmq = { active: {}, done: {}, tracked: [], focus: "" });
        // Misiones borradas del plugin: se olvidan
        for (const id in s.active) if (!QUESTS[id]) delete s.active[id];
        return s;
    }
    const isActive = id => !!state().active[id];
    // Las diarias vuelven a estar disponibles a medianoche
    const today = () => new Date().toDateString();
    const doneToday = q => q.daily && (state().daily || {})[q.id] === today();
    const available = q => !isActive(q.id) && !doneToday(q) && (q.repeat || !state().done[q.id]) && (!q.requires || state().done[q.requires]);
    const kindOf = q => (q.daily ? "_d" : q.repeat ? "_r" : "");
    const KIND_COLOR = { "": "#ffd21a", "_r": "#4aa8ff", "_d": "#35e8c8" };

    function progress(q, i) {
        const g = q.goals[i];
        if (g.type === "recoger") return Math.min(g.count, $dataItems[g.item] ? $gameParty.numItems($dataItems[g.item]) : 0);
        return Math.min(g.count, (state().active[q.id] || [])[i] || 0);
    }
    const complete = q => q.goals.every((g, i) => progress(q, i) >= g.count);

    // Listo para entregar (hablar con quien la recibe cuenta como hecho)
    const deliverable = q => q.goals.every((g, i) => progress(q, i) >= g.count || (g.type === "hablar" && g.key === q.taker));
    const npcName = id => (world.npcs[id] ? world.npcs[id].name : id);
    function goalText(q, i) {
        const g = q.goals[i];
        const count = g.count > 1 ? `: ${progress(q, i)}/${g.count}` : progress(q, i) >= g.count ? " ✔" : "";
        if (g.text) return g.text + count;
        if (g.type === "matar") return `${($dataEnemies[g.enemy] || {}).name || "Enemigo"} eliminados${count}`;
        if (g.type === "recoger") return `${($dataItems[g.item] || {}).name || "Objeto"}${count}`;
        if (g.type === "hablar") return `Habla con ${npcName(g.key)}${count}`;
        if (g.type === "ir") return `Ve a ${world.name(g.map)}${count}`;
        return `${g.key}${count}`;
    }

    function advance(match, amount = 1) {
        const s = state();
        for (const id in s.active) {
            const q = QUESTS[id];
            q.goals.forEach((g, i) => {
                if (!match(g, q) || progress(q, i) >= g.count) return;
                s.active[id][i] = progress(q, i) + amount;
                toast(`${q.name}: ${goalText(q, i)}`);
                fx.sound("Item1", 50, 130);
                if (complete(q)) finished(q);
            });
        }
    }
    function finished(q) {
        toast(`Objetivos cumplidos: vuelve con ${npcName(q.taker)}.`);
        log(`Misión lista para entregar: ${q.name}.`);
        fx.sound("Chime2", 70);
    }

    function accept(q) {
        const s = state();
        s.active[q.id] = q.goals.map(() => 0);
        if (!s.tracked.includes(q.id)) s.tracked.push(q.id);
        s.focus = q.id;
        log(`Misión aceptada: [${q.rank}] ${q.name}.`);
        fx.sound("Book1", 80);
        if (complete(q)) finished(q);
        refresh();
    }
    function abandon(q) {
        const s = state();
        delete s.active[q.id];
        s.tracked = s.tracked.filter(id => id !== q.id);
        if (s.focus === q.id) s.focus = s.tracked[0] || "";
        log(`Has abandonado: ${q.name}.`);
        refresh();
    }
    function turnIn(q) {
        if (!isActive(q.id) || !complete(q)) return false;
        const gives = rewardsOf(q).filter(r => rewardItem(r));
        if ($gameParty.hasWoWSpaceFor && gives.some(r => !$gameParty.hasWoWSpaceFor(rewardItem(r)))) {
            toast("Haz hueco en las bolsas para recibir el premio.", true);
            return false;
        }
        for (const g of q.goals) if (g.type === "recoger" && $dataItems[g.item]) $gameParty.loseItem($dataItems[g.item], g.count);
        for (const r of gives) $gameParty.gainItem(rewardItem(r), r.count);
        if (q.gold) { V.money.add(q.gold); log(`Has obtenido: ${V.money.text(q.gold)}`); }
        if (q.rep && V.Reputation) V.Reputation.add(q.rep, q.repValue);
        const s = state();
        abandonSilently(s, q.id);
        s.done[q.id] = true;
        if (q.daily) (s.daily || (s.daily = {}))[q.id] = today();
        log(`Misión completada: ${q.name}.`);
        fx.sound("Applause1", 60);
        fx.pillar($gamePlayer, 0xffd34d, 200);
        if (q.xp && V.Combat) V.Combat.gainExp(q.xp);
        refresh();
        return true;
    }
    function abandonSilently(s, id) {
        delete s.active[id];
        s.tracked = s.tracked.filter(x => x !== id);
        if (s.focus === id) s.focus = s.tracked[0] || "";
    }

    V.Combat.onKill.push(enemyId => advance(g => g.type === "matar" && g.enemy === enemyId));

    // =====================================================================
    // DESTINOS
    // =====================================================================
    // Enemigos que sueltan un objeto (base de datos o etiqueta <loot>)
    function droppers(itemId) {
        const item = $dataItems[itemId];
        if (!item) return [];
        const names = [item.name.toLowerCase(), "objeto " + itemId, "item " + itemId];
        return $dataEnemies.filter(e => e && (e.dropItems.some(d => d.kind === 1 && d.dataId === itemId) ||
            [...(e.note || "").matchAll(/<\s*loot\s*:\s*([^,<>]+)/gi)].some(m => names.includes(m[1].trim().toLowerCase())))).map(e => e.id);
    }
    function goalPoints(q) {
        if (complete(q)) return world.npcs[q.taker] ? [world.npcs[q.taker]] : [];
        const i = q.goals.findIndex((g, n) => progress(q, n) < g.count), g = q.goals[i];
        if (g.type === "matar") return world.enemies[g.enemy] || [];
        if (g.type === "recoger") return [].concat(...droppers(g.item).map(id => world.enemies[id] || []));
        if (g.type === "hablar") return world.npcs[g.key] ? [world.npcs[g.key]] : [];
        if (g.type === "ir") return [{ map: g.map, x: g.x, y: g.y }];
        return (world.objects[g.key] || []).filter(o => !collected(o));
    }

    V.guide = () => {
        if (!world.ready || !$gameSystem) return null;
        const q = QUESTS[state().focus];
        if (!q || !isActive(q.id)) return null;
        return world.directions(world.nearest(goalPoints(q)));
    };

    // =====================================================================
    // NPC
    // =====================================================================
    const npcOf = ev => {
        if (ev._vmqPage !== ev._pageIndex || ev._vmqData !== ev.event()) {
            ev._vmqPage = ev._pageIndex;
            ev._vmqData = ev.event();
            const page = ev.page();
            const text = page ? [ev.event().note].concat(page.list.filter(c => c.code === 108 || c.code === 408).map(c => c.parameters[0])).join("\n") : "";
            const id = world.tag(text, "npc"), object = world.tag(text, "objeto");
            ev._vmqNpc = id ? { id: id.toLowerCase(), hello: world.tag(text, "saludo") || "",
                inn: world.tag(text, "posada"), action: world.tag(text, "accion") } : null;
            const parts = object ? object.split(",") : null;
            ev._vmqObject = parts ? { key: key(parts[0]), name: (parts[1] || parts[0]).trim(), style: (parts[2] || "seta").trim() } : null;
            ev._vmqTalks = !!page && page.list.some(c => ![0, 108, 408].includes(c.code));
            ev._vmqTrainer = /<\s*instructor\s*>/i.test(text);
        }
        return ev._vmqNpc;
    };

    // Estado de la marca que lleva un NPC sobre la cabeza
    function mark(id) {
        const all = Object.values(QUESTS);
        // Primero el color dorado (historia), luego diarias y repetibles
        const order = q => ["", "_d", "_r"].indexOf(kindOf(q));
        const best = list => list.sort((a, b) => order(a) - order(b))[0];
        const ready = best(all.filter(q => q.taker === id && isActive(q.id) && deliverable(q)));
        if (ready) return "ready" + kindOf(ready);
        const offer = all.filter(q => q.giver === id && available(q));
        const can = best(offer.filter(q => hero().level >= q.level));
        if (can) return "avail" + kindOf(can);
        if (all.some(q => q.taker === id && isActive(q.id))) return "waiting";
        return offer.length ? "low" : null;
    }

    let talking = null;
    const _start = Game_Event.prototype.start;
    Game_Event.prototype.start = function() {
        const npc = npcOf(this);
        if (!npc || this._vmqPass) return _start.call(this);
        this.turnTowardPlayer();
        advance(g => g.type === "hablar" && g.key === npc.id);
        const all = Object.values(QUESTS);
        const relevant = all.some(q => (q.giver === npc.id && available(q)) || (q.taker === npc.id && isActive(q.id)));
        if (!relevant && this._vmqTalks && !npc.inn) return _start.call(this);
        openNpc(this, npc);
    };

    const paragraph = text => h("div", { css: "white-space:pre-line;margin:6px 0 10px;line-height:1.45" }, text);
    const heading = text => h("div", { css: "font:600 14px Georgia,serif;color:#ffd36b;margin-top:8px" }, text);

    function rewardsView(q) {
        const parts = [];
        if (q.xp) parts.push(h("span", { css: "color:#c58bff" }, `${q.xp} de experiencia`));
        if (q.gold) parts.push(V.ui.money(q.gold));
        for (const r of rewardsOf(q)) {
            const item = rewardItem(r);
            if (item) parts.push(h("span", { css: "display:inline-flex;align-items:center;gap:4px" }, icon(item.iconIndex), `${item.name}${r.count > 1 ? " x" + r.count : ""}`));
        }
        return h("div", { css: "display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:4px" }, parts);
    }

    function openNpc(ev, npc) {
        const name = ev.event().name;
        const w = win("npc", name, { width: 400, modal: false, onClose: () => { talking = null; } });
        talking = { ev, w };
        const all = Object.values(QUESTS);
        const back = () => home();
        const detail = q => {
            const ready = isActive(q.id) && complete(q);
            const body = [heading(title(q))];
            if (ready) body.push(paragraph(q.endText), heading("Recompensa"), rewardsView(q));
            else if (isActive(q.id)) body.push(paragraph("¿Cómo va eso?"), q.goals.map((g, i) => h("div", null, "• " + goalText(q, i))));
            else body.push(paragraph(q.text), heading("Objetivos"), q.goals.map((g, i) => h("div", null, "• " + goalText(q, i))), heading("Recompensa"), rewardsView(q));
            const actions = [];
            if (ready) actions.push(btn("Completar misión", () => { if (turnIn(q)) home(); }));
            else if (!isActive(q.id)) {
                if (hero().level >= q.level) actions.push(btn("Aceptar", () => { accept(q); home(); }));
                else body.push(h("div", { css: "color:#ff8a7a;margin-top:6px" }, `Necesitas nivel ${q.level}.`));
            }
            actions.push(btn(isActive(q.id) ? "Volver" : "Rechazar", back));
            w.render(body, h("div", { cls: "vm-row", css: "justify-content:center;gap:8px;margin-top:12px" }, actions));
        };
        const line = (mk, color, q) => h("div", { cls: "vm-line", onclick: () => detail(q) },
            h("b", { css: `color:${color};font:bold 20px Georgia;width:16px;text-align:center` }, mk), h("div", { cls: "vm-grow" }, title(q)));
        function home() {
            const lines = [];
            for (const q of all) if (q.taker === npc.id && isActive(q.id) && complete(q)) lines.push(line("?", KIND_COLOR[kindOf(q)], q));
            for (const q of all) if (q.giver === npc.id && available(q)) lines.push(line("!", hero().level >= q.level ? KIND_COLOR[kindOf(q)] : "#888", q));
            for (const q of all) if (q.taker === npc.id && isActive(q.id) && !complete(q)) lines.push(line("?", "#999", q));
            const actions = [];
            if (npc.inn) actions.push(btn("🏠 Hacer de este tu hogar", () => {
                $gameSystem._vmHome = { mapId: $gameMap.mapId(), x: $gamePlayer.x, y: $gamePlayer.y, name: npc.inn };
                fx.sound("Recovery", 70);
                toast(`${npc.inn} es ahora tu hogar.`);
                log(`Tu piedra del hogar apunta ahora a ${npc.inn}.`);
            }));
            if (ev._vmqTalks) actions.push(btn(npc.action || "Hablar", () => { w.close(); ev._vmqPass = true; ev.start(); ev._vmqPass = false; }));
            if (ev._vmqTrainer && V.trainer) actions.push(btn("📘 Entrenar", () => { w.close(); V.trainer.open(name); }));
            actions.push(btn("Adiós", () => w.close()));
            w.render(paragraph(npc.hello || (lines.length ? "¿Me echas una mano?" : "No tengo nada más para ti. ¡Buen viaje!")),
                lines, h("div", { cls: "vm-row", css: "justify-content:center;gap:8px;margin-top:12px" }, actions));
        }
        fx.sound("Book2", 60);
        home();
    }

    // =====================================================================
    // OBJETOS DEL SUELO
    // =====================================================================
    const taken = new Map(); // "mapa,evento" -> vuelve a aparecer a esta hora
    const spot = o => `${o.map},${o.event}`;
    const collected = o => (taken.get(spot(o)) || 0) > Date.now();
    const needed = k => Object.keys(state().active).some(id => QUESTS[id].goals.some((g, i) => g.type === "objeto" && g.key === k && progress(QUESTS[id], i) < g.count));
    const objects = () => $gameMap.events().filter(ev => {
        npcOf(ev);
        return ev._vmqObject && !ev._erased && needed(ev._vmqObject.key) && !collected({ map: $gameMap.mapId(), event: ev.eventId() });
    });
    function collect(ev) {
        taken.set(spot({ map: $gameMap.mapId(), event: ev.eventId() }), Date.now() + 30000);
        $gamePlayer.turnTowardCharacter(ev);
        fx.hit(ev, 0x7fffee, false);
        advance(g => g.type === "objeto" && g.key === ev._vmqObject.key);
    }
    const _action = Game_Player.prototype.triggerButtonAction;
    Game_Player.prototype.triggerButtonAction = function() {
        if (Input.isTriggered("ok")) {
            const ev = objects().find(e => dist(e, this) <= 1.2);
            if (ev) { collect(ev); return true; }
        }
        return _action.call(this);
    };

    // =====================================================================
    // MARCAS EN EL MINIMAPA Y SOBRE LOS NPC
    // =====================================================================
    V.markers.push(() => {
        const out = [];
        for (const ev of $gameMap.events()) {
            const npc = npcOf(ev);
            if (npc && !ev._erased) out.push({ x: ev.x, y: ev.y, kind: mark(npc.id) || "npc", label: ev.event().name });
        }
        for (const ev of objects()) out.push({ x: ev.x, y: ev.y, kind: "object" });
        // Enemigos que pide alguna misión
        const wanted = new Set();
        for (const id in state().active) {
            QUESTS[id].goals.forEach((g, i) => {
                if (progress(QUESTS[id], i) >= g.count) return;
                if (g.type === "matar") wanted.add(g.enemy);
                if (g.type === "recoger") droppers(g.item).forEach(e => wanted.add(e));
            });
        }
        for (const ev of $gameMap.events()) {
            if (V.Combat.isEnemy(ev) && wanted.has(ev._cbInfo.id)) out.push({ x: ev._realX, y: ev._realY, kind: "target" });
        }
        return out;
    });

    const MARKS = { avail_r: ["!", "#4aa8ff"], ready_r: ["?", "#4aa8ff"], avail_d: ["!", "#35e8c8"], ready_d: ["?", "#35e8c8"], avail: ["!", "#ffd21a"], low: ["!", "#9a9a9a"], ready: ["?", "#ffd21a"], waiting: ["?", "#b8b8b8"] };
    const overhead = new Map();
    fx.frame.push(() => {
        const tilemap = SceneManager._scene._spriteset._tilemap, t = Graphics.frameCount;
        for (const ev of $gameMap.events()) {
            const npc = npcOf(ev);
            const mk = npc && !ev._erased ? mark(npc.id) : null;
            let s = overhead.get(ev);
            if (!mk) { if (s) s.visible = false; continue; }
            if (!s || s.parent !== tilemap) {
                s = new Sprite(new Bitmap(40, 48));
                s.anchor.set(0.5, 1);
                s.z = 7;
                tilemap.addChild(s);
                overhead.set(ev, s);
            }
            if (s._mk !== mk) {
                s._mk = mk;
                const b = s.bitmap;
                b.clear();
                b.fontSize = 40;
                b.fontBold = true;
                b.outlineWidth = 5;
                b.textColor = MARKS[mk][1];
                b.drawText(MARKS[mk][0], 0, 0, 40, 48, "center");
            }
            s.visible = true;
            s.x = ev.screenX();
            s.y = ev.screenY() - 48 + Math.sin(t * 0.09) * 4;
        }
        // Setas y demás cosas que hay que recoger
        for (const ev of objects()) {
            if (ev.characterName()) fx.marker(ev, 0x7fffee, t);
            else fx.pickup({ x: ev.x, y: ev.y }, t, ev._vmqObject.style);
        }
    });

    // =====================================================================
    // SEGUIMIENTO Y DIARIO
    // =====================================================================
    const style = document.createElement("style");
    style.textContent = `
    .vm-track{width:230px;text-shadow:0 0 3px #000,0 0 3px #000;line-height:1.35;font-size:12.5px}
    .vm-track h4{margin:0;font:600 14px Georgia,serif;color:#ffd36b;border-bottom:1px solid #8a6d3b88;cursor:pointer}
    .vm-track .vm-q{margin-top:7px;cursor:pointer}
    .vm-track .vm-q b{color:#ffe9a8;font-weight:600}
    .vm-track .vm-q div{color:#eee;padding-left:10px}
    .vm-track .vm-q div.vm-ok{color:#7dff7d}
    .vm-track .vm-q div.vm-way{color:#ffd21a}`;
    document.head.appendChild(style);

    const tracker = h("div", { cls: "vm-track" });
    V.layout.register("quests", "Seguimiento de misiones", tracker, { ax: "r", ay: "t", x: 10, y: 256 });
    let signature = "";
    function refresh() {
        const s = state();
        const tracked = s.tracked.filter(isActive).slice(0, 5);
        const way = V.guide();
        const data = tracked.map(id => {
            const q = QUESTS[id];
            return [id, q.name, id === s.focus, hero().level, complete(q), q.goals.map((g, i) => [goalText(q, i), progress(q, i) >= g.count]), id === s.focus && way ? way.text : ""];
        });
        const next = JSON.stringify(data);
        if (next === signature) return;
        signature = next;
        tracker.textContent = "";
        if (!data.length) return;
        tracker.append(h("h4", { onclick: () => openLog() }, "Misiones"));
        for (const [id, , focus, , done, goals, wayText] of data) {
            tracker.append(h("div", { cls: "vm-q", title: "Clic para que la flecha guíe a esta misión", onclick: () => { state().focus = id; refresh(); } },
                h("b", null, focus ? "▶ " : "", title(QUESTS[id])),
                done ? h("div", { cls: "vm-ok" }, `✔ Entrega a ${npcName(QUESTS[id].taker)}`)
                    : goals.map(([text, ok]) => h("div", { cls: ok ? "vm-ok" : "" }, "• " + text)),
                wayText ? h("div", { cls: "vm-way" }, wayText) : null));
        }
    }

    function openLog(selected) {
        if (V.ui.get("questlog") && selected === undefined) return V.ui.get("questlog").close();
        const w = win("questlog", "Diario de misiones", { width: 560, modal: false });
        const s = state(), ids = Object.keys(s.active);
        const current = QUESTS[selected && s.active[selected] ? selected : ids.includes(s.focus) ? s.focus : ids[0]];
        const left = h("div", { css: "width:200px;border-right:1px solid #ffffff18;padding-right:8px" },
            ids.length ? ids.map(id => h("div", { cls: "vm-line", css: current && current.id === id ? "background:#ffffff18" : "", onclick: () => openLog(id) },
                title(QUESTS[id]), complete(QUESTS[id]) ? " ✔" : "")) : h("small", null, "No tienes misiones. Busca personajes con un ! sobre la cabeza."),
            h("div", { css: "margin-top:10px;color:#a99a78;font-size:12px" }, `Completadas: ${Object.keys(s.done).length}`));
        let right = h("div", { css: "flex:1" });
        if (current) {
            const q = current, tracking = s.tracked.includes(q.id);
            const point = world.nearest(goalPoints(q)), way = world.directions(point);
            right = h("div", { css: "flex:1;min-width:0;max-height:420px;overflow:auto" }, heading(title(q)), paragraph(q.text),
                heading("Objetivos"), q.goals.map((g, i) => h("div", null, "• " + goalText(q, i))),
                complete(q) ? h("div", { css: "color:#7dff7d" }, `Entrega a ${npcName(q.taker)}`) : null,
                way ? h("div", { css: "color:#ffd21a;margin-top:4px" }, way.text) : null,
                heading("Recompensa"), rewardsView(q),
                h("div", { cls: "vm-row", css: "gap:6px;margin-top:12px;flex-wrap:wrap" },
                    btn("Guiarme", () => { s.focus = q.id; if (!s.tracked.includes(q.id)) s.tracked.push(q.id); refresh(); openLog(q.id); }),
                    btn(tracking ? "Dejar de seguir" : "Seguir", () => {
                        if (tracking) { s.tracked = s.tracked.filter(x => x !== q.id); if (s.focus === q.id) s.focus = s.tracked[0] || ""; }
                        else s.tracked.push(q.id);
                        refresh(); openLog(q.id);
                    }),
                    btn("Abandonar", () => V.ui.confirm(`¿Abandonar "${q.name}"?`).then(yes => { if (yes) { abandon(q); openLog(""); } }))));
        }
        w.render(h("div", { css: "display:flex;gap:12px" }, left, right));
    }

    V.Quests = { all: QUESTS, state, accept, abandon, turnIn, complete, progress, openLog, mark };

    let tick = 0;
    const _update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _update.call(this);
        if (!this.isActive() || !hero()) return;
        const sheet = !!(this._vermilionSheet && this._vermilionSheet.visible);
        V.layout.show("quests", !sheet);
        // Si te alejas del NPC se cierra la conversación
        if (talking && (talking.ev._mapId !== $gameMap.mapId() || dist(talking.ev, $gamePlayer) > 3)) talking.w.close();
        if (++tick % 15 !== 0) return;
        advance(g => g.type === "ir" && g.map === $gameMap.mapId() && dist(g, $gamePlayer) <= 3);
        refresh();
    };
    const _terminate = Scene_Map.prototype.terminate;
    Scene_Map.prototype.terminate = function() {
        _terminate.call(this);
        overhead.clear();
        if (!SceneManager.isNextScene(Scene_Map)) V.layout.show("quests", false);
    };
})();
