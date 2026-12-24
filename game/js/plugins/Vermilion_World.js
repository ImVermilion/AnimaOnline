//=============================================================================
// Vermilion_World.js
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v1.0] Márgenes de mapa, desatascar, muerte con cementerio e instructores
 * @author Vermilion Games
 * @help
 * Orden: debajo de Vermilion_Quests.
 *
 * MARGEN DE MAPA (nota del mapa):   <margen: 14,9,14,9>
 *   izquierda, arriba, derecha, abajo. Nadie puede pisar esas casillas: son
 *   decorado, para que la cámara nunca llegue al borde y la interfaz no tape
 *   al personaje. Los eventos de salida van justo dentro del margen.
 *
 * CEMENTERIO: comentario <cementerio> en un evento. Al liberar el espíritu
 *   apareces junto al más cercano. Con <sanador> ese evento resucita.
 *
 * INSTRUCTOR: en el NPC, además de <npc: id>, el comentario <instructor>.
 *
 * DESATASCARSE: botón "Desatascar" del menú (Esc).
 */
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};
    const { h, btn, win, toast, icon } = V.ui;
    const fx = V.fx, world = V.World;

    const hero = () => $gameParty.leader();
    const onMap = () => SceneManager._scene instanceof Scene_Map;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const log = text => $gameSystem.addWoWLog && $gameSystem.addWoWLog({ speaker: "", text, isSystem: true });
    const tagged = (ev, re) => {
        const page = ev.page && ev.page();
        return !!page && page.list.some(c => (c.code === 108 || c.code === 408) && re.test(c.parameters[0]));
    };

    // Revisión de los mapas: si un personaje guardado es de antes, aparece en el pueblo de su zona
    const REVISION = 2;
    const SAFE = { 2: [37, 29], 3: [26, 21], 4: [26, 21], 5: [26, 21], 6: [26, 21], 7: [36, 10], 8: [15, 32], 9: [36, 10], 10: [15, 32],
        11: [32, 29], 12: [33, 29], 13: [34, 51], 14: [47, 30], 15: [36, 45], 16: [36, 45], 17: [36, 45] };

    // =====================================================================
    // MARGEN: casillas de decorado que no se pueden pisar
    // =====================================================================
    function margin() {
        const m = $dataMap && /<\s*margen\s*:\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec($dataMap.note || "");
        return m ? { l: +m[1], t: +m[2], r: +m[3], b: +m[4] } : null;
    }
    let cache = null, cacheFor = null;
    const limits = () => {
        if (cacheFor !== $dataMap) { cacheFor = $dataMap; cache = margin(); }
        return cache;
    };
    const outside = (x, y) => {
        const m = limits();
        return !!m && (x < m.l || y < m.t || x >= $dataMap.width - m.r || y >= $dataMap.height - m.b);
    };
    const _passable = Game_Map.prototype.isPassable;
    Game_Map.prototype.isPassable = function(x, y, d) {
        return !outside(x, y) && _passable.call(this, x, y, d);
    };

    // =====================================================================
    // DESATASCAR
    // =====================================================================
    const solidAt = (x, y) => $gameMap.eventsXyNt(x, y).some(e => e.isNormalPriority() && !(V.Combat && V.Combat.isEnemy(e)));
    const free = (x, y) => $gameMap.isValid(x, y) && !outside(x, y) && $gameMap.checkPassage(x, y, 0x0f) && !solidAt(x, y);
    // ¿Desde aquí se puede andar a algún sitio? (cuenta hasta "enough" casillas)
    function room(x, y, enough = 80) {
        const seen = new Set([x + "," + y]), queue = [[x, y]];
        while (queue.length && seen.size < enough) {
            const [cx, cy] = queue.shift();
            for (const d of [2, 4, 6, 8]) {
                const nx = $gameMap.roundXWithDirection(cx, d), ny = $gameMap.roundYWithDirection(cy, d);
                if (seen.has(nx + "," + ny) || !$gameMap.isValid(nx, ny)) continue;
                if (!$gameMap.isPassable(cx, cy, d) || !$gameMap.isPassable(nx, ny, 10 - d) || solidAt(nx, ny)) continue;
                seen.add(nx + "," + ny);
                queue.push([nx, ny]);
            }
        }
        return seen.size;
    }
    const stuck = () => !$gamePlayer.isThrough() && (!free($gamePlayer.x, $gamePlayer.y) || room($gamePlayer.x, $gamePlayer.y, 20) < 20);
    function nearestFree(x, y) {
        for (let r = 1; r < 40; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    if (free(x + dx, y + dy) && room(x + dx, y + dy) >= 80) return [x + dx, y + dy];
                }
            }
        }
        return null;
    }
    function rescue() {
        const to = nearestFree($gamePlayer.x, $gamePlayer.y);
        if (!to) return false;
        $gamePlayer.locate(to[0], to[1]);
        $gamePlayer.center(to[0], to[1]);
        toast("Te hemos movido a un sitio despejado.");
        return true;
    }
    // Botón del menú: si no estás atrapado de verdad, te lleva a un punto seguro (con espera)
    V.unstuck = () => {
        if (!onMap() || ghost() || hero().hp <= 0) return toast("Ahora no puedes.", true);
        if (stuck() && rescue()) return;
        const left = ($gameSystem._vmUnstuck || 0) - Date.now();
        if (left > 0) return toast(`Podrás volver a usarlo en ${Math.ceil(left / 60000)} min.`, true);
        const spot = SAFE[$gameMap.mapId()];
        if (!spot) return toast("No pareces estar atrapado.");
        V.ui.confirm("No pareces atrapado. ¿Quieres volver al punto seguro de esta zona? (cada 5 minutos)").then(yes => {
            if (!yes || !onMap()) return;
            $gameSystem._vmUnstuck = Date.now() + 300000;
            $gamePlayer.reserveTransfer($gameMap.mapId(), spot[0], spot[1], 2, 0);
        });
    };

    // =====================================================================
    // MUERTE: fantasma, cementerio y sanador
    // =====================================================================
    const ghost = () => ($gameSystem && $gameSystem._vmGhost) || null;
    const TINT = [-20, -10, 30, 210];

    function graveyardFor(at) {
        const graves = world.graves || [];
        const local = graves.filter(g => g.map === at.map).sort((a, b) => dist(a, at) - dist(b, at))[0];
        if (local) return local;
        const hops = g => { const r = world.route(at.map, g.map); return r ? r.hops : 99; };
        return graves.slice().sort((a, b) => hops(a) - hops(b))[0] || null;
    }
    function release() {
        const at = { map: $gameMap.mapId(), x: $gamePlayer.x, y: $gamePlayer.y };
        const g = graveyardFor(at);
        $gameSystem._vmGhost = at;
        $gameSystem._vmPin = null;
        $gameScreen.startTint(TINT, 30);
        $gamePlayer.setOpacity(120);
        if (g) $gamePlayer.reserveTransfer(g.map, g.x, g.y + 1, 2, 0);
        fx.sound("Darkness1", 60);
        log("Eres un espíritu. Vuelve a tu cuerpo o habla con la Sanadora espiritual.");
    }
    function resurrect(atHealer) {
        if (!ghost()) return;
        $gameSystem._vmGhost = null;
        hero().setHp(Math.ceil(hero().mhp / 2));
        $gameScreen.startTint([0, 0, 0, 0], 30);
        $gamePlayer.setOpacity(255);
        fx.sound("Recovery", 80);
        fx.heal($gamePlayer);
        if (atHealer && hero().level >= 3) {
            $gameSystem._vmSick = Date.now() + 120000;
            sickness();
            log("Sufres Mal de resurrección durante 2 minutos.");
        }
        V.ui.closeAll();
    }
    function sickness() {
        const left = (($gameSystem && $gameSystem._vmSick) || 0) - Date.now();
        if (left > 0 && V.Combat.debuff) V.Combat.debuff("malres", "Mal de resurrección", 5, left / 1000, { atk: 0.6, def: 0.6, mat: 0.6 });
    }
    V.death = { ghost, release, resurrect };

    function healer(ev) {
        const w = win("sanador", ev.event().name, { width: 360, modal: false });
        const dead = !!ghost();
        w.render(h("div", { css: "line-height:1.45;margin:6px 0" }, dead
            ? (hero().level >= 3 ? "Puedo devolverte la vida aquí mismo, pero tu cuerpo estará débil unos minutos (Mal de resurrección). O busca tu cadáver y vuelve sin castigo."
                : "Aún eres joven. Puedo devolverte la vida sin ningún coste.")
            : "Que sigas mucho tiempo sin necesitarme. Si caes, tu espíritu vendrá a mí."),
            h("div", { cls: "vm-row", css: "justify-content:center;gap:8px;margin-top:12px" },
                dead ? btn("Resucitar aquí", () => { w.close(); resurrect(true); }) : null,
                btn("Adiós", () => w.close())));
        fx.sound("Heal3", 50);
    }

    const _start = Game_Event.prototype.start;
    Game_Event.prototype.start = function() {
        if (tagged(this, /<\s*sanador\s*>/i)) { this.turnTowardPlayer(); return healer(this); }
        // Un espíritu solo puede cruzar salidas
        if (ghost() && this.list() && !this.list().some(c => c.code === 201)) {
            if (this._trigger === 0) toast("Los espíritus no pueden hacer eso.", true);
            return;
        }
        return _start.call(this);
    };

    // Botón para volver al cuerpo
    const bar = h("div", { css: "position:absolute;left:50%;top:22%;transform:translateX(-50%);text-align:center;display:none;pointer-events:auto;text-shadow:0 0 5px #000" });
    const barText = h("div", { css: "color:#bcd4ff;font:600 16px Georgia,serif;margin-bottom:6px" });
    const barButton = btn("Resucitar", () => resurrect(false));
    bar.append(barText, barButton);
    V.ui.root.appendChild(bar);

    const nearBody = () => { const g = ghost(); return !!g && g.map === $gameMap.mapId() && dist(g, $gamePlayer) <= 3; };
    V.markers.push(() => {
        const g = ghost();
        return g && g.map === $gameMap.mapId() ? [{ x: g.x, y: g.y, kind: "corpse", label: "Tu cadáver" }] : [];
    });

    // =====================================================================
    // INSTRUCTOR DE HABILIDADES
    // =====================================================================
    const price = ab => ab.level * ab.level * 6;
    function openTrainer(name) {
        const w = win("trainer", `Instructor: ${name}`, { width: 420, modal: false });
        const render = () => {
            const rows = V.Combat.classAbilities().filter(a => a.level > 1).map(ab => {
                const have = V.Combat.learned(ab.id), low = hero().level < ab.level, cost = price(ab);
                const can = !have && !low && V.money.total() >= cost;
                return h("div", { cls: "vm-line", css: have || low ? "opacity:.55" : "" },
                    h("span", { css: "width:34px;text-align:center" }, icon(ab.icon)),
                    h("div", { cls: "vm-grow" }, h("b", null, ab.name), h("div", null, h("small", { css: "color:#a99a78" }, ab.desc))),
                    have ? h("small", { css: "color:#7dff7d" }, "Aprendida")
                        : low ? h("small", { css: "color:#ff8a7a" }, `Nivel ${ab.level}`)
                            : h("div", { css: "text-align:right" }, V.ui.money(cost), btn("Aprender", () => {
                                if (V.money.total() < cost) return toast("No tienes suficiente dinero.", true);
                                V.money.add(-cost);
                                V.Combat.learn(ab.id);
                                fx.sound("Skill1", 80);
                                fx.pillar($gamePlayer, 0x8fc8ff, 150);
                                log(`Has aprendido: ${ab.name} (libro de habilidades: P).`);
                                render();
                            }, can ? null : { css: "opacity:.5" })));
            });
            w.render(h("div", { css: "max-height:400px;overflow:auto" }, rows),
                h("div", { cls: "vm-row", css: "justify-content:center;gap:8px;margin-top:8px" }, h("small", null, "Tienes:"), V.ui.money(V.money.total())));
        };
        render();
    }
    V.trainer = { open: openTrainer, price };

    // =====================================================================
    // ENGANCHES
    // =====================================================================
    const _newGame = DataManager.setupNewGame;
    DataManager.setupNewGame = function() {
        _newGame.call(this);
        $gameSystem._vmMapRev = REVISION;
    };

    // Dentro de una cueva (nota <interior: ...>) hay penumbra
    const CAVE = [-45, -45, -30, 20];
    function caveLight() {
        const inside = /<\s*interior\s*:/i.test($dataMap.note || "");
        if (inside && !ghost()) { $gameScreen.startTint(CAVE, 0); $gameSystem._vmCave = true; }
        else if ($gameSystem._vmCave) { $gameSystem._vmCave = false; if (!ghost()) $gameScreen.startTint([0, 0, 0, 0], 0); }
    }
    let check = 0;
    function migrate() {
        if ($gameSystem._vmMapRev === REVISION) return;
        $gameSystem._vmMapRev = REVISION;
        $gameSystem._vmHome = null;
        $gameSystem._vmPin = null;
        const a = hero();
        // Con la nueva curva de experiencia nadie pierde su nivel
        if (a && a.currentExp() < a.expForLevel(a.level)) a.changeExp(a.expForLevel(a.level), false);
        const spot = SAFE[$gameMap.mapId()];
        if (spot) $gamePlayer.reserveTransfer($gameMap.mapId(), spot[0], spot[1], 2, 0);
    }
    const _mapStart = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _mapStart.call(this);
        if (!hero()) return;
        migrate();
        caveLight();
        check = 20; // se comprueba cuando ya estén colocados los eventos
        if (ghost()) { $gamePlayer.setOpacity(120); $gameScreen.startTint(TINT, 0); }
        sickness();
    };
    const _update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _update.call(this);
        if (!this.isActive() || !hero()) return;
        if (check > 0 && !$gamePlayer.isTransferring() && --check === 0 && $gameMap.mapId() !== 1 && stuck()) rescue();
        const g = ghost();
        // Sea cual sea la causa de la muerte, sale el aviso para liberar el espíritu
        if (!g && hero().hp <= 0 && $gameMap.mapId() !== 1) SceneManager.goto(Scene_Gameover);
        bar.style.display = g ? "block" : "none";
        if (!g) return;
        $gamePlayer.setOpacity(120);
        const near = nearBody();
        barText.textContent = near ? "Tu cuerpo está aquí"
            : g.map === $gameMap.mapId() ? "Eres un espíritu: vuelve a tu cadáver" : `Tu cadáver está en ${world.name(g.map)}`;
        barButton.style.display = near ? "" : "none";
    };
    const _terminate = Scene_Map.prototype.terminate;
    Scene_Map.prototype.terminate = function() {
        _terminate.call(this);
        bar.style.display = "none";
    };
})();
