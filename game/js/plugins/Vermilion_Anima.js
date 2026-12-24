//=============================================================================
// Vermilion_Anima.js
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v1.0] Anima Online: solo conectado, mazmorras por grupo y buscador de mazmorra
 * @author Vermilion Games
 * @help
 * Orden: el último, después de Vermilion_World.
 *
 * SOLO ONLINE: si se corta internet el juego se para y reconecta solo.
 *
 * MAZMORRAS: se configuran con la NOTA del mapa:
 *   <interior: mapa,x,y>   cueva dentro de otro mapa (x,y = su entrada).
 *                          En el mapa del continente sale como una cueva.
 *   <instancia>            cada grupo (o jugador suelto) tiene su propia copia.
 *   <mazmorra: 5-7>        aparece en el buscador (tecla J) con esos niveles.
 * La mazmorra necesita un evento de salida con "Transferir jugador".
 */
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};
    const { h, btn, win, toast, confirm } = V.ui;
    const SIZE = 3;          // jugadores que junta el buscador
    const SMALL_AFTER = 30;  // segundos: pasado esto basta con 2
    const ROLES = ["Tanque", "Sanador", "Daño"];

    const onMap = () => SceneManager._scene instanceof Scene_Map;
    const hero = () => $gameParty && $gameParty.leader();
    const world = () => V.World;
    const quiet = p => Promise.resolve(p).catch(e => console.warn("[Anima]", e.message));
    const log = text => $gameSystem.addWoWLog && $gameSystem.addWoWLog({ speaker: "", text, isSystem: true });
    const mapNote = id => ((world().maps[id] || {}).note) || "";

    // Sala propia en las mazmorras
    V.roomSuffix = id => {
        if (!world().maps[id] || !/<\s*instancia\s*>/i.test(mapNote(id))) return "";
        return "_" + ($gameSystem._vmGroup || V.Net.uid());
    };

    // =====================================================================
    // SOLO ONLINE: aviso y pausa si se pierde la conexión
    // =====================================================================
    const style = document.createElement("style");
    style.textContent = `
    .vm-lost{position:fixed;left:0;top:0;right:0;bottom:0;background:#000c;z-index:3000;display:flex;align-items:center;justify-content:center;text-align:center}
    .vm-dg{display:flex;gap:8px;align-items:center;padding:7px 9px;margin:5px 0;border:1px solid #5a4a2a;border-radius:6px;cursor:pointer}
    .vm-dg.on{border-color:#ffd21a;background:#ffd21a18}`;
    document.head.appendChild(style);

    let badSince = 0, overlay = null;
    function setLost(lost) {
        V.lost = lost;
        if (lost && !overlay) {
            overlay = h("div", { cls: "vm-lost" }, h("div", null,
                h("div", { css: "font:600 24px Georgia,serif;color:#ffd36b;margin-bottom:8px" }, "Conexión perdida"),
                h("div", { css: "margin-bottom:14px;color:#ddd" }, "Reconectando…"),
                btn("Volver a los personajes", () => { setLost(false); badSince = 0; V.ui.closeAll(); SceneManager.goto(Scene_Title); })));
            ["mousedown", "mouseup", "click", "touchstart", "wheel"].forEach(t => overlay.addEventListener(t, e => e.stopPropagation()));
            document.body.appendChild(overlay);
            Input.clear();
        } else if (!lost && overlay) {
            overlay.remove();
            overlay = null;
            Input.clear();
        }
    }
    setInterval(() => {
        const N = V.Net;
        if (!N || !N.isConfigured() || !N.hasSession() || !onMap() || !$gameMap || $gameMap.mapId() === 1) {
            badSince = 0;
            return setLost(false);
        }
        const offline = navigator.onLine === false;
        const bad = offline || !N.room() || Date.now() - N.lastOk() > 12000;
        if (!bad) { badSince = 0; return setLost(false); }
        badSince = badSince || Date.now();
        if (Date.now() - badSince > (offline ? 1500 : 9000)) setLost(true);
    }, 500);

    const _updateMain = Scene_Map.prototype.updateMain;
    Scene_Map.prototype.updateMain = function() {
        if (!V.lost) _updateMain.call(this);
    };
    window.addEventListener("keydown", e => { if (V.lost) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

    // Sin cuenta abierta no hay juego
    const _titleStart = Scene_Title.prototype.start;
    Scene_Title.prototype.start = function() {
        _titleStart.call(this);
        if (V.Net && V.Net.isConfigured() && !V.Net.hasSession() && window.Scene_AccountAuth) SceneManager.goto(window.Scene_AccountAuth);
    };

    // =====================================================================
    // BUSCADOR DE MAZMORRA
    // =====================================================================
    function dungeons() {
        const list = [];
        for (const key in world().maps) {
            const m = /<\s*mazmorra\s*:\s*(\d+)\s*-\s*(\d+)/i.exec(mapNote(key));
            if (m) list.push({ id: Number(key), name: world().name(Number(key)), min: +m[1], max: +m[2] });
        }
        return list.sort((a, b) => a.min - b.min);
    }
    // Se entra unos pasos por delante de la salida
    function spawn(id) {
        const door = world().exits.find(e => e.map === id);
        return door ? [door.x, door.y - 3] : [1, 1];
    }
    function canTravel() {
        return onMap() && !V.lost && hero() && hero().hp > 0 && !(V.death && V.death.ghost()) && !$gameMap.isEventRunning() && !$gameMessage.isBusy();
    }
    function enter(id) {
        if (!canTravel()) return toast("Ahora no puedes entrar.", true);
        V.ui.closeAll();
        const [x, y] = spawn(id);
        if (V.Combat) V.Combat.clear();
        $gameTemp.clearDestination();
        $gamePlayer.reserveTransfer(id, x, y, 8, 0);
    }

    let queue = null; // { id, since, busy, count, char }
    let choice = 0, role = localStorage.getItem("vermilion_role") || "Daño", panel = null;
    const me = () => V.social.myKey();

    function joinQueue(id) {
        if (!V.Net.online() || !V.social || !me()) return toast("Aún no hay conexión.", true);
        if (V.social.groupId() && !V.social.isLeader()) return toast("Solo el líder del grupo puede usar el buscador.", true);
        queue = { id, since: V.Net.now(), busy: false, count: 1, char: me() };
        log(`Buscando grupo para ${world().name(id)}…`);
        step();
        paint();
    }
    function leaveQueue(silent) {
        if (!queue) return;
        const key = queue.char;
        queue = null;
        quiet(V.Net.db("DELETE", `lfg/${key}`));
        if (!silent) log("Has salido de la cola.");
        paint();
    }

    // El que lleva más tiempo esperando es quien forma el grupo
    async function step() {
        const q = queue;
        if (!q || q.busy) return;
        if (!V.Net.online() || me() !== q.char) return leaveQueue();
        q.busy = true;
        try {
            const a = hero();
            await V.Net.db("PUT", `lfg/${q.char}`, { d: q.id, n: a.name(), l: a.level, c: a.currentClass().name, r: role,
                since: q.since, t: { ".sv": "timestamp" } });
            const all = await V.Net.db("GET", "lfg") || {};
            if (queue !== q) return void quiet(V.Net.db("DELETE", `lfg/${q.char}`));
            const list = Object.entries(all).filter(([, p]) => p && p.d === q.id && V.Net.now() - p.t < 8000)
                .sort(([a1, x], [b1, y]) => x.since - y.since || a1.localeCompare(b1));
            q.count = list.length;
            paint();
            const waited = (V.Net.now() - q.since) / 1000;
            if (!list.length || list[0][0] !== q.char) return;
            if (list.length >= SIZE || (list.length >= 2 && waited > SMALL_AFTER)) await form(q, list.slice(0, SIZE));
        } catch (e) {
            console.warn("[Anima] buscador", e.message);
            if (queue === q && /401|403/.test(e.message)) {
                queue = null;
                toast("El buscador necesita las reglas nuevas de Firebase.", true);
                paint();
            }
        } finally {
            q.busy = false;
        }
    }
    setInterval(() => { if (queue) step(); }, 2000);

    async function form(q, list) {
        const others = list.slice(1);
        const names = list.map(([, p]) => `${p.n} (${p.r})`).join(", ");
        leaveQueue(true);
        let gid = V.social.groupId();
        if (!gid) gid = await V.social.formGroup(others.map(([k]) => k));
        for (const [k] of others) {
            if (V.social.groupId() && !V.social.others().includes(k)) await V.Net.db("PUT", `groups/${gid}/invites/${k}`, { ".sv": "timestamp" });
            await V.social.send(k, { type: "lfg", gid, d: q.id, names });
        }
        ask(q.id, `¡Grupo encontrado! ${names}`);
    }

    async function ask(id, text) {
        SoundManager.playRecovery();
        log(text);
        const yes = await confirm(`${text} · ¿Entrar en ${world().name(id)}?`, "Entrar");
        if (yes) enter(id);
    }

    function hookSocial() {
        if (!V.social) return;
        V.social.onLfg = async m => {
            const id = Number(m.d);
            if (!world().maps[id]) return;
            const names = String(m.names || "").replace(/[<>\\]/g, "").slice(0, 120);
            const queued = queue && queue.id === id;
            const mate = V.social.groupId() === m.gid;
            if (!queued && !mate) return;
            leaveQueue(true);
            SoundManager.playRecovery();
            const yes = await confirm(mate ? `${String(m.name).replace(/[<>\\]/g, "")} entra en ${world().name(id)}. ¿Vas?`
                : `¡Grupo encontrado! ${names} · ¿Entrar en ${world().name(id)}?`, "Entrar");
            if (!yes) {
                if (!mate) {
                    quiet(V.Net.db("DELETE", `groups/${m.gid}/invites/${me()}`));
                    quiet(V.social.send(m.from, { type: "sys", text: `${hero().name()} ha rechazado la mazmorra.` }));
                }
                return;
            }
            try {
                await V.social.joinGroup(m.gid);
                enter(id);
            } catch (e) {
                toast("Ese grupo ya no existe.", true);
            }
        };
    }
    hookSocial();

    // Líder con grupo: entra y avisa a los suyos
    async function enterWithGroup(id) {
        const gid = V.social.groupId();
        for (const k of V.social.others()) await quiet(V.social.send(k, { type: "lfg", gid, d: id, names: "" }));
        enter(id);
    }

    function paint() {
        if (!panel) return;
        const a = hero(), list = dungeons();
        if (!list.some(d => d.id === choice)) choice = (list.find(d => a.level <= d.max) || list[0] || {}).id;
        const rows = list.map(d => h("div", { cls: "vm-dg" + (d.id === choice ? " on" : ""), onclick: () => { if (!queue) { choice = d.id; paint(); } } },
            h("span", { cls: "vm-grow" }, h("b", null, d.name), h("br"),
                h("small", null, `Entrada en ${world().name((world().interiors[d.id] || {}).map)}`)),
            h("small", { css: a.level >= d.min - 1 ? "color:#7ee07e" : "color:#ff7a6a" }, `Nv. ${d.min}-${d.max}`)));
        const roles = h("div", { cls: "vm-row" }, h("span", null, "Tu función:"), ...ROLES.map(r => btn((r === role ? "● " : "○ ") + r, () => {
            role = r;
            localStorage.setItem("vermilion_role", r);
            paint();
        })));
        const target = list.find(d => d.id === choice);
        const tooLow = target && a.level < target.min - 2;
        const grouped = !!(V.social && V.social.groupId() && V.social.others().length);
        const actions = queue
            ? h("div", { cls: "vm-col" }, h("div", null, `En cola para ${world().name(queue.id)} · ${queue.count} de ${SIZE} · ${Math.floor((V.Net.now() - queue.since) / 1000)} s`),
                h("small", null, `Si en ${SMALL_AFTER} s sois al menos 2, el grupo se forma igual.`),
                btn("Salir de la cola", () => leaveQueue()))
            : tooLow ? h("div", { css: "color:#ff7a6a" }, `Necesitas nivel ${target.min - 2} para entrar.`)
                : h("div", { cls: "vm-row" },
                    btn("Buscar grupo", () => joinQueue(choice)),
                    grouped && V.social.isLeader() ? btn("Entrar con mi grupo", () => enterWithGroup(choice)) : null,
                    btn("Entrar solo", async () => {
                        if (await confirm("Son mazmorras pensadas para grupo. ¿Entrar igualmente?", "Entrar")) enter(choice);
                    }));
        panel.render(...rows, roles, actions);
    }

    V.dungeons = {
        list: dungeons,
        toggle() {
            if (V.ui.get("dungeons")) return V.ui.get("dungeons").close();
            if (!onMap() || !V.social) return;
            SoundManager.playOk();
            panel = win("dungeons", "Buscador de mazmorra", { width: 420, modal: false, onClose: () => { panel = null; } });
            paint();
        }
    };
    let paintAt = 0;
    setInterval(() => { if (panel && queue && Date.now() - paintAt > 900) { paintAt = Date.now(); paint(); } }, 1000);

    // Al salir al selector de personajes se abandona la cola
    const _exit = Scene_Title.prototype.create;
    Scene_Title.prototype.create = function() {
        leaveQueue(true);
        _exit.call(this);
    };
})();
