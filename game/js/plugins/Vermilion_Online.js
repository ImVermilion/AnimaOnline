/*:
 * @target MZ
 * @plugindesc [v3.0] Vermilion Online - otros jugadores, chat y combate compartido (Firebase REST)
 * @author Vermilion Games
 * @orderAfter Vermilion_Core
 * @orderAfter Vermilion_Visual_Equipment
 * @orderAfter Vermilion_LoginScreen
 * @orderAfter Vermilion_WoWLog
 * @orderAfter Vermilion_DynamicChat
 * @orderAfter Vermilion_AccountAuth
 *
 * @help
 * Ponlo el ÚLTIMO de los plugins Vermilion.
 * - Enter: abrir el chat / enviar. Esc: cerrar.
 * - F6: panel de diagnóstico de eventos.
 * - Click en otro jugador: seleccionar; segundo clic o clic derecho: menú.
 * GLOBAL o PERSONAL (etiqueta en la nota o en un comentario del evento)
 * - Enemigos: globales por defecto. <personal> = cada jugador tiene el suyo.
 *   Los que usan <noErase> son personales salvo que pongas <global>.
 * - NPCs y demás eventos: personales por defecto. <global> = comparten
 *   posición, auto-interruptores y los demás ven su diálogo en bocadillos.
 * - Interruptores y variables: personales, salvo que su NOMBRE contenga [G].
 * - Un enemigo global ignora las condiciones de página personales.
 * - Sin conexión o sin sesión, el juego funciona como siempre.
 *
 * @param databaseUrl
 * @text URL de la base de datos
 * @desc Ej: https://tu-proyecto-default-rtdb.europe-west1.firebasedatabase.app
 *
 * @param apiKey
 * @text API Key web
 *
 * @param respawn
 * @text Reaparición de enemigos (seg)
 * @type number
 * @default 30
 *
 * @command logout
 * @text Cerrar sesión
 */
(() => {
    "use strict";
    const P = PluginManager.parameters("Vermilion_Online");
    const DB = String(P.databaseUrl || "").trim().replace(/\/+$/, "");
    const KEY = String(P.apiKey || "").trim();
    const RESPAWN = Number(P.respawn || 30) * 1000;
    const STORE = "vermilion_session";

    window.Vermilion = window.Vermilion || {};

    // =====================================================================
    // SESIÓN
    // =====================================================================
    let ping = 0;
    let session = null;   // { uid, refresh, token, expires }
    try { session = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}

    const saveSession = () => {
        try {
            if (session) localStorage.setItem(STORE, JSON.stringify(session));
            else localStorage.removeItem(STORE);
        } catch (e) {}
    };

    async function authCall(action, email, password) {
        const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${KEY}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password, returnSecureToken: true })
        });
        const d = await res.json();
        if (!res.ok) throw new Error((d.error && d.error.message) || "ERROR");
        session = { uid: d.localId, refresh: d.refreshToken, token: d.idToken,
                    expires: Date.now() + (Number(d.expiresIn) - 120) * 1000 };
        session.email = email;
        saveSession();
    }

    async function token() {
        if (!session) return null;
        if (session.token && Date.now() < session.expires) return session.token;
        const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${KEY}`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(session.refresh)
        });
        if (res.status === 400) { session = null; saveSession(); return null; } // sesión caducada
        if (!res.ok) throw new Error("TOKEN");
        const d = await res.json();
        session.token = d.id_token;
        session.refresh = d.refresh_token;
        session.expires = Date.now() + (Number(d.expires_in) - 120) * 1000;
        saveSession();
        return session.token;
    }

    // Todo lo que escribe va como POST de texto: así el navegador no hace una
    // petición previa (preflight) antes de cada envío y la latencia baja a la mitad.
    function request(method, path, t, body, extra, keepalive) {
        const override = method === "PUT" || method === "PATCH" || method === "DELETE";
        return fetch(`${DB}/${path}.json?auth=${t}${override ? "&x-http-method-override=" + method : ""}${extra || ""}`,
            { method: override ? "POST" : method, keepalive: !!keepalive, body });
    }

    async function db(method, path, body, keepalive) {
        const t = keepalive ? session && session.token : await token();
        if (!t) return null;
        const sent = Date.now();
        const res = await request(method, path, t, body === undefined ? undefined : JSON.stringify(body), "", keepalive);
        if (method !== "GET") ping = Date.now() - sent;
        if (!res.ok) throw new Error("DB " + res.status);
        lastOk = Date.now();
        return res.json();
    }
    const quiet = p => p.catch(e => console.warn("[Online]", e.message));
    const STAMP = { ".sv": "timestamp" };

    // =====================================================================
    // ESTADO DE LA SALA (un mapa = una sala)
    // =====================================================================
    let offline = false, lastOk = Date.now();
    let ready = false, hostBeat = 0, mobBeat = 0, mobSent = {};
    let inWorld = false, room = null, stream = null, tree = {}, offset = 0;
    let joinedAt = 0, retryAt = 0, joining = false, lastSent = {}, lastFull = 0, lastBeat = 0, busy = false;
    const seenChat = new Set();
    const remotes = new Map(); // uid -> { char, sprite, spriteset }
    const serverNow = () => Date.now() + offset;

    const log = (text, speaker) => {
        if ($gameSystem && $gameSystem.addWoWLog) {
            $gameSystem.addWoWLog({ speaker: speaker || "", text, isNarration: false, isSystem: !speaker });
        }
    };

    function myState() {
        const a = $gameParty.leader(), p = $gamePlayer;
        const s = p._vermilionScale || { x: 1, y: 1 };
        return {
            pos: { x: p.x, y: p.y, d: p.direction(), s: p.realMoveSpeed(), fx: Vermilion.Combat ? Vermilion.Combat.outFx() : [], hp: a.hp, mhp: a.mhp,
                   away: !(SceneManager._scene instanceof Scene_Map) || $gameMessage.isBusy() || document.hidden || a.hp <= 0 || !!(Vermilion.Combat && Vermilion.Combat.hidden()) },
            look: {
                name: a.name(), level: a.level, cl: a.currentClass().id, hid: a._hairColorId || 0, cid: $gameSystem._vmoCharId || "",
                chr: p.characterName(), idx: p.characterIndex(),
                sx: s.x, sy: s.y,
                eq: a.equips().map(i => i ? (DataManager.isWeapon(i) ? "w" : "a") + i.id : "0").join(","),
                skin: a._skinTint || false, eyes: a._eyesTint || false, hair: a._hairTint || false
            }
        };
    }

    async function join(mapKey) {
        joining = true;
        room = mapKey; tree = {}; lastSent = {}; lastFull = 0; ready = false; mobSent = {};
        try {
            await sendState(true);
            const t = await token();
            if (!t || room !== mapKey || !inWorld) return;
            joinedAt = serverNow();
            stream = new EventSource(`${DB}/maps/${mapKey}.json?auth=${t}`);
            stream.addEventListener("put", e => onData(e, false));
            stream.addEventListener("patch", e => onData(e, true));
            const fail = () => { leave(false); retryAt = Date.now() + 5000; };
            stream.addEventListener("auth_revoked", () => { if (session) session.expires = 0; fail(); });
            stream.addEventListener("cancel", fail);
            stream.onerror = fail;
            linkCharacter();
            quiet(pullWorld());
        } catch (e) {
            room = null;
            retryAt = Date.now() + 10000;
        } finally {
            joining = false;
        }
    }

    function leave(removeMe) {
        if (stream) stream.close();
        stream = null;
        if (removeMe && room && session && tree.host && tree.host.u === session.uid) quiet(db("DELETE", `maps/${room}/host`, undefined, true));
        if (removeMe && room && session) quiet(db("DELETE", `maps/${room}/players/${session.uid}`, undefined, true));
        room = null; tree = {};
    }

    function setPath(path, value) {
        const keys = path.split("/").filter(Boolean);
        if (!keys.length) { tree = value || {}; return; }
        let node = tree;
        for (let i = 0; i < keys.length - 1; i++) node = node[keys[i]] = node[keys[i]] || {};
        const last = keys[keys.length - 1];
        if (value === null) delete node[last]; else node[last] = value;
    }

    function onData(event, isPatch) {
        const msg = JSON.parse(event.data);
        if (!msg) return;
        if (isPatch) {
            for (const k in msg.data) setPath(msg.path + "/" + k, msg.data[k]);
        } else {
            setPath(msg.path, msg.data);
        }
        if (!isPatch && msg.path === "/") ready = true;
        readChat();
    }

    function readChat() {
        for (const id in (tree.chat || {})) {
            const m = tree.chat[id];
            if (!m || seenChat.has(id)) continue;
            seenChat.add(id);
            if (m.t < serverNow() - 600000) { quiet(db("DELETE", `maps/${room}/chat/${id}`)); continue; }
            if (m.t < joinedAt - 3000) continue;
            if (m.to && m.to !== session.uid && m.u !== session.uid) continue;
            const clean = s => String(s).replace(/[<>\\]/g, "").slice(0, 200);
            if (m.ev && m.u === session.uid) continue;
            log(clean(m.m), clean(m.n) + (m.to ? " (susurro)" : ""));
            const who = showBubble(m.u, clean(m.m), m.ev && $gameMap.event(m.ev));
            if (m.b && who) $gameTemp.requestBalloon(who, Number(m.b));
        }
    }

    // Bocadillo sobre quien habla (lo dibuja el chat)
    function showBubble(uid, text, npc) {
        if (!(SceneManager._scene instanceof Scene_Map) || !Vermilion.bubble) return;
        const remote = remotes.get(uid);
        const who = npc || (uid === session.uid ? $gamePlayer : remote && remote.char);
        if (who) Vermilion.bubble(who, text);
        return who;
    }

    // Vincula la partida local con la cuenta
    function linkCharacter() {
        if (!$gameSystem._vmoCharId) {
            $gameSystem._vmoCharId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        }
        const a = $gameParty.leader();
        if (Vermilion.social) Vermilion.social.register();
        quiet(db("PATCH", `characters/${session.uid}/${$gameSystem._vmoCharId}`,
            { name: a.name(), level: a.level, chr: a.characterName(), seen: STAMP }));
    }

    let again = false;
    async function sendState(force) {
        if (!room || !session || !$gameParty.leader()) return;
        if (busy) { again = true; return; } // se envía en cuanto termine la anterior
        const now = Date.now();
        const st = myState();
        const full = force || now - lastFull > 30000 || JSON.stringify(st.look) !== lastSent.look;
        const pos = JSON.stringify(st.pos);
        if (!full && pos === lastSent.pos && now - lastBeat < 4000) return;
        busy = true;
        try {
            const body = Object.assign({ ts: STAMP }, st.pos, full ? st.look : {});
            const res = await db(full ? "PUT" : "PATCH", `maps/${room}/players/${session.uid}`, body);
            if (res && res.ts) offset = res.ts - Date.now();
            lastSent = { pos, look: JSON.stringify(st.look) };
            lastBeat = now;
            if (full) lastFull = now;
        } finally {
            busy = false;
            if (again) { again = false; setTimeout(sendSoon, 0); }
        }
    }
    const sendSoon = () => { if (stream && inWorld && !offline) quiet(sendState(false)); };

    // Cada paso, giro o golpe se envía al momento
    for (const name of ["moveStraight", "moveDiagonally"]) {
        const original = Game_Player.prototype[name];
        Game_Player.prototype[name] = function(a, b) {
            original.call(this, a, b);
            setTimeout(sendSoon, 0);
        };
    }

    // Temporizador propio: sigue latiendo aunque la ventana pierda el foco
    setInterval(() => {
        if (!DB || !KEY || !session || offline) return;
        if (!inWorld || !$gameMap || !$gameMap.mapId()) return;
        const id = $gameMap.mapId();
        // Las mazmorras tienen una sala aparte por grupo (Vermilion_Anima)
        const key = "m" + id + (Vermilion.roomSuffix ? Vermilion.roomSuffix(id) : "");
        if (room && room !== key) { leave(true); clearRemotes(); }
        if (!room) {
            if (!joining && Date.now() >= retryAt) join(key);
        } else if (stream) {
            quiet(sendState(false));
        }
    }, 100);

    window.addEventListener("beforeunload", () => leave(true));
    window.addEventListener("offline", () => { leave(false); clearRemotes(); });

    function exitWorld() {
        inWorld = false;
        leave(true);
        clearRemotes();
        closeChat();
        closeMenu();
    }

    const _mapStart = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() { _mapStart.call(this); inWorld = true; };
    const _titleCreate = Scene_Title.prototype.create;
    Scene_Title.prototype.create = function() { exitWorld(); _titleCreate.call(this); };
    const _overCreate = Scene_Gameover.prototype.create;
    Scene_Gameover.prototype.create = function() { exitWorld(); _overCreate.call(this); };

    PluginManager.registerCommand("Vermilion_Online", "logout", () => Vermilion.Net.logout());

    // =====================================================================
    // JUGADORES REMOTOS
    // =====================================================================
    const catchUp = (dx, dy) => (Math.abs(dx) + Math.abs(dy) > 1 ? 0.5 : 0);

    class Game_RemotePlayer extends Game_Character {
        apply(data) {
            this._data = data;
            this.setImage(data.chr, data.idx);
            this.setVermilionScale(data.sx, data.sy);
            this.setThrough(true);
            this._skinTint = data.skin || null;
            this._eyesTint = data.eyes || null;
            this._hairTint = data.hair || null;
            this._hairColorId = data.hid || 0;
        }
        update() {
            const d = this._data;
            if (!this.isMoving()) {
                const dx = d.x - this.x, dy = d.y - this.y;
                this.setMoveSpeed(d.s + catchUp(dx, dy));
                if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                    this.locate(d.x, d.y);
                } else if (dx) {
                    this.setDirection(dx > 0 ? 6 : 4);
                    this._x += Math.sign(dx);
                } else if (dy) {
                    this.setDirection(dy > 0 ? 2 : 8);
                    this._y += Math.sign(dy);
                } else {
                    this.setDirection(d.d);
                }
            }
            super.update();
        }
        items() {
            return String(this._data.eq || "").split(",").map(c =>
                c[0] === "w" ? $dataWeapons[+c.slice(1)] : c[0] === "a" ? $dataArmors[+c.slice(1)] : null
            ).filter(Boolean);
        }
    }

    // Equipamiento visual para remotos
    const VE = () => window.VisualEquipmentManager;
    const _scInit = Sprite_Character.prototype.initialize;
    Sprite_Character.prototype.initialize = function(character) {
        _scInit.call(this, character);
        if (character instanceof Game_RemotePlayer) {
            this._visualLayers = [];
            this._lastVisualData = null;
            this._lastCharacterName = "";
        }
    };
    const _scUpdate = Sprite_Character.prototype.update;
    Sprite_Character.prototype.update = function() {
        _scUpdate.call(this);
        const c = this._character;
        if (!(c instanceof Game_RemotePlayer)) return;
        if (VE()) this.updateVisualLayers();
    };
    if (Sprite_Character.prototype.collectEquippedData) {
        const _collect = Sprite_Character.prototype.collectEquippedData;
        Sprite_Character.prototype.collectEquippedData = function() {
            if (!(this._character instanceof Game_RemotePlayer)) return _collect.call(this);
            const items = this._character.items();
            const hide = VE().getHideSet({ equips: () => items });
            return items.map(i => VE().parseItemNotetags(i))
                .filter(v => v && !(v.displayId && hide.has(v.displayId)))
                .sort((a, b) => a.z - b.z);
        };
    }
    const _render = Sprite.prototype.render;
    Sprite.prototype.render = function(renderer) {
        if (this instanceof Sprite_Character && this._character instanceof Game_RemotePlayer) {
            if (!this.visible || this.worldAlpha <= 0 || !this.renderable) return;
            const kids = this.children.slice().sort((a, b) => (a.z || 0) - (b.z || 0));
            for (const c of kids) if (c.z < 0) c.render(renderer);
            this._render(renderer);
            for (const c of kids) if (!(c.z < 0)) c.render(renderer);
        } else {
            _render.call(this, renderer);
        }
    };

    function addSprite(entry, spriteset) {
        const sprite = new Sprite_Character(entry.char);
        const tag = new Sprite(new Bitmap(200, 24));
        tag.bitmap.fontSize = 16;
        tag.bitmap.textColor = "#40ff70";
        tag.bitmap.outlineWidth = 4;
        tag.bitmap.drawText(entry.char._data.name, 0, 0, 200, 24, "center");
        tag.anchor.set(0.5, 1);
        tag.visible = !Vermilion.opt || Vermilion.opt.names;
        tag.z = 1000;
        sprite.addChild(tag);
        sprite._vmoTag = tag;
        spriteset._characterSprites.push(sprite);
        spriteset._tilemap.addChild(sprite);
        entry.sprite = sprite;
        entry.spriteset = spriteset;
    }

    function removeRemote(uid) {
        const e = remotes.get(uid);
        if (e && e.sprite && e.sprite.parent) {
            const list = e.spriteset._characterSprites;
            const i = list.indexOf(e.sprite);
            if (i >= 0) list.splice(i, 1);
            e.sprite.parent.removeChild(e.sprite);
        }
        remotes.delete(uid);
    }
    const clearRemotes = () => [...remotes.keys()].forEach(removeRemote);

    function updateRemotes(spriteset) {
        const players = tree.players || {};
        const alive = uid => session && uid !== session.uid && players[uid] &&
            players[uid].chr !== undefined && serverNow() - players[uid].ts < 12000;
        for (const uid of [...remotes.keys()]) if (!alive(uid)) removeRemote(uid);
        for (const uid in players) {
            if (!alive(uid)) continue;
            const data = players[uid];
            let e = remotes.get(uid);
            if (!e) {
                e = { char: new Game_RemotePlayer() };
                e.char.apply(data);
                e.char.locate(data.x, data.y);
                e.char.setDirection(data.d);
                remotes.set(uid, e);
            }
            e.char.apply(data);
            e.char.update();
            if (e.spriteset !== spriteset) addSprite(e, spriteset);
            const s = e.sprite, sx = data.sx || 1, sy = data.sy || 1;
            s._vmoTag.visible = !Vermilion.opt || Vermilion.opt.names;
            s._vmoTag.scale.set(1 / sx, 1 / sy);
            s._vmoTag.y = -(s.bitmap && s.bitmap.isReady() ? s.patternHeight() : 48) - 2;
        }
    }

    // =====================================================================
    // EVENTOS GLOBALES (el combate está en Vermilion_Combat)
    // =====================================================================
    const tagCache = new WeakMap();
    const comments = page => page.list.filter(c => c.code === 108 || c.code === 408)
        .map(c => c.parameters[0]).join("\n");

    function tags(ev) {
        const data = ev.event();
        let t = tagCache.get(data);
        if (!t) {
            const all = data.note + "\n" + data.pages.map(comments).join("\n");
            const noteEnemy = /<enemyId:/i.test(data.note);
            const enemyPages = data.pages.map(pg => noteEnemy || /<enemyId:/i.test(comments(pg)));
            const forced = /<global>/i.test(all);
            const personal = /<personal>|<online:\s*false>/i.test(all);
            const enemy = enemyPages.includes(true);
            t = { enemy, enemyPages, forced, global: !personal && (forced || (enemy && !/<noErase/i.test(all))) };
            tagCache.set(data, t);
        }
        return t;
    }

    const isShared = ev => { const t = tags(ev); return t.enemy && t.global; };
    const isSynced = ev => tags(ev).global;
    const globalName = (list, id) => String(list[id] || "").includes("[G]");

    // Página de un enemigo global: la misma para todos, sin mirar el progreso personal
    const _findPage = Game_Event.prototype.findProperPageIndex;
    Game_Event.prototype.findProperPageIndex = function() {
        if (!online() || !isShared(this)) return _findPage.call(this);
        const t = tags(this), pages = this.event().pages;
        let fallback = -1;
        for (let i = pages.length - 1; i >= 0; i--) {
            if (!t.enemyPages[i]) continue;
            const c = pages[i].conditions;
            let personal = c.itemValid || c.actorValid || (c.selfSwitchValid && !t.forced);
            let met = true;
            const check = (valid, names, id, ok) => {
                if (!valid) return;
                if (!globalName(names, id)) personal = true;
                else if (!ok()) met = false;
            };
            check(c.switch1Valid, $dataSystem.switches, c.switch1Id, () => $gameSwitches.value(c.switch1Id));
            check(c.switch2Valid, $dataSystem.switches, c.switch2Id, () => $gameSwitches.value(c.switch2Id));
            check(c.variableValid, $dataSystem.variables, c.variableId,
                () => $gameVariables.value(c.variableId) >= c.variableValue);
            if (c.selfSwitchValid && t.forced &&
                !$gameSelfSwitches.value([this._mapId, this._eventId, c.selfSwitchCh])) met = false;
            if (!met) continue;
            if (!personal) return i;
            fallback = i;
        }
        return fallback;
    };

    // ---------- Estado global del mundo: [G] y auto-interruptores <global> ----------
    const pending = {};
    function pushWorld(path, value) {
        pending[path] = Date.now();
        quiet(db("PUT", "world/" + path, value));
    }

    async function pullWorld() {
        if (!inWorld || !online()) return;
        const world = await db("GET", "world");
        if (!world || !inWorld) return;
        let changed = false;
        const apply = (group, key, store, index) => {
            if (Date.now() - (pending[group + "/" + key] || 0) < 6000) return;
            const value = world[group][key];
            if (store._data[index] !== value) { store._data[index] = value; changed = true; }
        };
        for (const k in world.switches || {}) apply("switches", k, $gameSwitches, Number(k.slice(1)));
        for (const k in world.vars || {}) apply("vars", k, $gameVariables, Number(k.slice(1)));
        for (const k in world.self || {}) apply("self", k, $gameSelfSwitches, k.split("_").join(","));
        if (changed) $gameMap.requestRefresh();
    }
    setInterval(() => quiet(pullWorld()), 3000);

    const share = (proto, group, names) => {
        const original = proto.setValue;
        proto.setValue = function(id, value) {
            const before = this.value(id);
            original.call(this, id, value);
            if (inWorld && online() && globalName($dataSystem[names], id) && this.value(id) !== before) {
                pushWorld(`${group}/${group[0]}${id}`, this.value(id));
            }
        };
    };
    share(Game_Switches.prototype, "switches", "switches");
    share(Game_Variables.prototype, "vars", "variables");

    const _setSelf = Game_SelfSwitches.prototype.setValue;
    Game_SelfSwitches.prototype.setValue = function(key, value) {
        const before = this.value(key);
        _setSelf.call(this, key, value);
        if (!inWorld || !online() || key[0] !== $gameMap.mapId() || this.value(key) === before) return;
        const ev = $gameMap.event(key[1]);
        if (ev && tags(ev).forced && tags(ev).global) pushWorld("self/" + key.join("_"), !!value);
    };

    // ---------- NPCs <global>: posición del anfitrión y diálogo visible ----------
    const _eventUpdate = Game_Event.prototype.update;
    Game_Event.prototype.update = function() {
        _eventUpdate.call(this);
        if (stream && !this._erased && !this._locked && isSynced(this) && !tags(this).enemy && !isHost()) {
            followHost(this);
        }
    };

    const _startMessage = Window_Message.prototype.startMessage;
    Window_Message.prototype.startMessage = function() {
        const id = $gameMap.isEventRunning() ? $gameMap._interpreter.eventId() : 0;
        const ev = id > 0 && $gameMap.event(id);
        const raw = $gameMessage.allText();
        const speaker = $gameMessage.speakerName().replace(/<title>/i, "").trim();
        _startMessage.call(this);
        if (!stream || !ev || !tags(ev).forced || !tags(ev).global) return;
        const text = this.convertEscapeCharacters(raw).replace(/<[^>]*>/g, "")
            .replace(/\x1b([A-Z]+(\[[^\]]*\])?|.)/gi, "").replace(/\s+/g, " ").trim();
        if (text) quiet(db("POST", `maps/${room}/chat`,
            { u: session.uid, n: speaker || ev.event().name, m: text.slice(0, 200), t: STAMP, ev: id }));
    };

    // =====================================================================
    // ANFITRIÓN: un solo jugador por mapa mueve a los enemigos
    // =====================================================================
    function isHost() {
        const h = tree.host;
        return !!(stream && session && h && h.u === session.uid && serverNow() - h.t < 4000);
    }

    function updateHost() {
        if (!stream || !ready || !SceneManager.isGameActive() || Date.now() - hostBeat < 1000) return;
        const h = tree.host;
        if (h && h.u !== session.uid && serverNow() - h.t < 4500) return;
        hostBeat = Date.now();
        quiet(db("PUT", `maps/${room}/host`, { u: session.uid, t: STAMP }));
    }

    const mobNode = ev => (tree.mobs || {})["e" + ev.eventId()];

    function followHost(ev) {
        if (ev._spawnX == null) { ev._spawnX = ev.x; ev._spawnY = ev.y; }
        const m = mobNode(ev);
        if (!m || ev.isMoving()) return;
        const dx = m.x - ev.x, dy = m.y - ev.y;
        ev.setMoveSpeed(m.s + catchUp(dx, dy));
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) ev.locate(m.x, m.y);
        else if (dx) { ev.setDirection(dx > 0 ? 6 : 4); ev._x += Math.sign(dx); }
        else if (dy) { ev.setDirection(dy > 0 ? 2 : 8); ev._y += Math.sign(dy); }
        else ev.setDirection(m.d);
    }

    function publishMobs() {
        if (!isHost() || Date.now() - mobBeat < 100) return;
        const changed = {};
        for (const ev of $gameMap.events()) {
            if (ev._erased || !isSynced(ev) || tags(ev).enemy) continue;
            const key = "e" + ev.eventId();
            const m = { x: ev.x, y: ev.y, d: ev.direction(), s: ev.moveSpeed() };
            const json = JSON.stringify(m);
            if (json !== mobSent[key] || !mobNode(ev)) { changed[key] = m; mobSent[key] = json; }
        }
        if (!Object.keys(changed).length) return;
        mobBeat = Date.now();
        quiet(db("PATCH", `maps/${room}/mobs`, changed));
    }

    const warned = new Set();
    function warnHidden() {
        if (!stream || isHost()) return;
        for (const key in (tree.mobs || {})) {
            const ev = $gameMap.event(Number(key.slice(1)));
            const id = room + key;
            if (!ev || !ev.event().pages[0].image.characterName || warned.has(id) || (ev.characterName() && !ev._erased) || (ev._cb && ev._cb.netDead)) continue;
            warned.add(id);
            console.warn(`[Online] El anfitrión ve el enemigo ${ev.eventId()} pero aquí está oculto ` +
                `(página ${ev._pageIndex + 1}, borrado: ${!!ev._erased}, gráfico: "${ev.characterName()}")`);
        }
    }

    const _selfMove = Game_Event.prototype.updateSelfMovement;
    Game_Event.prototype.updateSelfMovement = function() {
        if (stream && isSynced(this) && !tags(this).enemy && !isHost()) return;
        _selfMove.call(this);
    };

    const _mapUpdate = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _mapUpdate.call(this);
        if (this._spriteset && this.isActive()) {
            updateRemotes(this._spriteset);
            updateHost();
            publishMobs();
            warnHidden();
        }
    };

    // =====================================================================
    // CHAT E INTERACCIÓN
    // =====================================================================

    function say(text, to, extra) {
        const msg = Object.assign({ u: session.uid, n: $gameParty.leader().name(), m: text.slice(0, 200), t: STAMP }, extra);
        if (to) msg.to = to;
        quiet(db("POST", `maps/${room}/chat`, msg));
    }

    function openChat(placeholder, send) {
        if (Vermilion.chat) Vermilion.chat.open(placeholder, send);
    }
    const closeChat = () => { if (Vermilion.chat) Vermilion.chat.el.querySelector("input").blur(); };

    window.addEventListener("keydown", e => {
        if (e.key !== "Enter" || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
        if (!(SceneManager._scene instanceof Scene_Map) || $gameMessage.isBusy()) return;
        e.preventDefault();
        e.stopPropagation();
        openChat();
    }, true);

    function closeMenu() {
        const w = Vermilion.ui.get("player");
        if (w) w.close();
    }

    function openMenu(uid, data) {
        const { h, btn, win } = Vermilion.ui;
        const w = win("player", data.name, { width: 220, modal: false });
        const option = (label, fn) => btn(label, () => { w.close(); fn(); }, { css: "display:block;width:100%;margin-top:6px" });
        w.render(h("div", { css: "text-align:center" },
            h("small", null, `Nivel ${data.level}`),
            option("Saludar", () => stream && say(`**saluda a ${data.name}**`)),
            (Vermilion.playerActions || []).map(a => option(a.label, () => a.run(uid, data))),
            option("Cerrar", () => {})));
    }

    // =====================================================================
    // PERSONAJES: lista por cuenta, guardado automático y copia en la nube
    // =====================================================================
    // El juego sigue aunque la ventana no tenga el foco (necesario online)
    SceneManager.isGameActive = () => true;

    const prefix = () => session ? `u_${session.uid}_` : "";
    DataManager.makeSavename = id => prefix() + "file" + id;
    DataManager.loadGlobalInfo = function() {
        return StorageManager.loadObject(prefix() + "global")
            .then(g => { this._globalInfo = g || []; this.removeInvalidGlobalInfo(); })
            .catch(() => { this._globalInfo = []; });
    };
    DataManager.saveGlobalInfo = function() {
        return StorageManager.saveObject(prefix() + "global", this._globalInfo);
    };
    Scene_Base.prototype.isAutosaveEnabled = () => false;

    const _info = DataManager.makeSavefileInfo;
    DataManager.makeSavefileInfo = function() {
        const info = _info.call(this);
        info.vmoTime = Date.now();
        info.vmoCharId = $gameSystem._vmoCharId;
        return info;
    };

    const online = () => !!(session && !offline && DB && KEY);
    const delKey = () => "vmo_del_" + (session ? session.uid : "local");
    const deleted = () => { try { return JSON.parse(localStorage.getItem(delKey())) || {}; } catch (e) { return {}; } };

    async function cloudPut(path, body) {
        const t = await token();
        if (!t) return;
        const res = await request("PUT", path, t, JSON.stringify(body), "&print=silent");
        if (!res.ok) throw new Error("DB " + res.status);
    }

    async function upload(id) {
        const info = DataManager.savefileInfo(id);
        if (!online() || !info) return;
        const uid = session.uid;
        const json = await StorageManager.zipToJson(await StorageManager.loadZip(DataManager.makeSavename(id)));
        await cloudPut(`saves/${uid}/data/s${id}`, json);
        await cloudPut(`saves/${uid}/info/s${id}`, { t: info.vmoTime || 1, info: JSON.stringify(info) });
    }

    async function writeLocal(name, json) {
        await StorageManager.saveZip(name, await StorageManager.jsonToZip(json));
    }

    // Los personajes creados sin cuenta pasan (una sola vez) a la primera cuenta vacía
    async function claimGuest(max) {
        if (localStorage.getItem("vmo_guest_claimed")) return;
        const guest = await StorageManager.loadObject("global").catch(() => null);
        if (!guest) return;
        for (let id = 1; id <= max; id++) {
            if (!guest[id]) continue;
            try {
                const zip = await StorageManager.loadZip("file" + id);
                await StorageManager.saveZip(DataManager.makeSavename(id), zip);
                DataManager._globalInfo[id] = Object.assign(guest[id], { vmoTime: Date.now() });
                localStorage.setItem("vmo_guest_claimed", "1");
            } catch (e) { console.warn("[Online] No se pudo importar el personaje", id); }
        }
        await DataManager.saveGlobalInfo();
    }

    async function sync(max) {
        await DataManager.loadGlobalInfo();
        if (!online()) return;
        try {
            const uid = session.uid;
            const cloud = (await db("GET", `saves/${uid}/info`)) || {};
            const local = DataManager._globalInfo;
            if (!Object.keys(cloud).length && !local.some(Boolean)) await claimGuest(max);
            const dels = deleted();
            for (let id = 1; id <= max; id++) {
                const c = cloud["s" + id], l = DataManager._globalInfo[id];
                const localTime = l ? l.vmoTime || l.timestamp || 1 : dels[id] || 0;
                const cloudTime = c ? c.t : 0;
                if (cloudTime > localTime) {
                    if (c.deleted) {
                        delete DataManager._globalInfo[id];
                        await StorageManager.remove(DataManager.makeSavename(id));
                    } else {
                        const json = await db("GET", `saves/${uid}/data/s${id}`);
                        if (!json) continue;
                        await writeLocal(DataManager.makeSavename(id), json);
                        DataManager._globalInfo[id] = JSON.parse(c.info);
                    }
                } else if (localTime > cloudTime) {
                    if (l) await upload(id);
                    else await cloudPut(`saves/${uid}/info/s${id}`, { t: localTime, deleted: true });
                }
            }
            await DataManager.saveGlobalInfo();
        } catch (e) {
            console.warn("[Online] Sin copia en la nube:", e.message);
        }
    }

    async function removeChar(id) {
        const gone = DataManager._globalInfo[id];
        if (online() && gone && gone.vmoCharId) quiet(db("DELETE", `directory/${session.uid}_${gone.vmoCharId}`));
        delete DataManager._globalInfo[id];
        try { await StorageManager.remove(DataManager.makeSavename(id)); } catch (e) {}
        await DataManager.saveGlobalInfo();
        const dels = deleted();
        dels[id] = Date.now();
        try { localStorage.setItem(delKey(), JSON.stringify(dels)); } catch (e) {}
        if (online()) quiet(cloudPut(`saves/${session.uid}/info/s${id}`, { t: dels[id], deleted: true }));
    }

    let saving = false, lastUpload = 0;
    async function saveChar(forceUpload) {
        if (saving || $gameTemp?._vmEscrow || !inWorld || !(SceneManager._scene instanceof Scene_Map)) return;
        const id = $gameSystem._vmoSlot || $gameVariables.value(1);
        const actor = $gameParty.leader();
        if (!id || !actor || actor.hp <= 0 || $gameMap.isEventRunning()) return;
        saving = true;
        try {
            $gameSystem._vmoSlot = id;
            $gameSystem.onBeforeSave();
            await DataManager.saveGame(id);
            if (online() && (forceUpload || Date.now() - lastUpload > 60000)) {
                lastUpload = Date.now();
                await upload(id);
            }
        } catch (e) {
            console.warn("[Online] Autoguardado:", e.message || e);
        } finally {
            saving = false;
        }
    }
    setInterval(() => saveChar(false), 10000);
    window.addEventListener("beforeunload", () => saveChar(false));

    const _startSave = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _startSave.call(this);
        setTimeout(() => saveChar(true), 1000);
    };

    Vermilion.Chars = { sync, remove: removeChar };
    const netApi = { online, db, uid: () => session && session.uid, now: serverNow, room: () => stream && room,
        tree: () => tree, save: () => saveChar(true), prompt: openChat, say: (text, extra) => stream && say(text, null, extra), log,
        ping: () => ping, lastOk: () => lastOk, check: () => db("GET", "world"), remote: uid => remotes.has(uid) && remotes.get(uid).char,
        menu: uid => { const e = remotes.get(uid); if (e) openMenu(uid, e.char._data); },
        isHost, shared: isShared, respawnTime: () => RESPAWN, soon: () => setTimeout(sendSoon, 0) };

    // =====================================================================
    // DIAGNÓSTICO (F6): estado de cada evento en ESTA pantalla
    // =====================================================================
    let panel = null, panelTimer = 0;

    function report() {
        if (!(SceneManager._scene instanceof Scene_Map) || !$dataMap) return "Entra en un mapa.";
        const sprites = SceneManager._scene._spriteset ? SceneManager._scene._spriteset._characterSprites : [];
        const lines = [
            `Mapa ${$gameMap.mapId()} | jugador ${$gamePlayer.x},${$gamePlayer.y} | eventos en el archivo: ${$dataMap.events.filter(Boolean).length}`,
            `sesión: ${!!session} | modo sin conexión: ${offline} | conectado: ${!!stream} | anfitrión: ${isHost()}`
        ];
        for (const data of $dataMap.events.filter(Boolean)) {
            const ev = $gameMap.event(data.id);
            if (!ev) { lines.push(`#${data.id} ${data.name}: NO CREADO`); continue; }
            const sp = sprites.find(c => c._character === ev);
            const t = tags(ev);
            const key = "e" + data.id;
            lines.push(`#${data.id} ${data.name} en ${ev.x},${ev.y} | página ${ev._pageIndex + 1} | borrado ${!!ev._erased}` +
                ` | gráfico "${ev.characterName()}" | opacidad ${ev.opacity()} | transparente ${ev.isTransparent()}` +
                ` | sprite ${sp ? (sp.visible ? "visible" : "oculto") : "no hay"}` +
                (t.enemy ? ` | ENEMIGO ${t.global ? "global" : "personal"} vida ${ev._hp}` : "") +
                (tree.enemies && tree.enemies[key] ? ` | servidor ${JSON.stringify(tree.enemies[key])}` : "") +
                (tree.mobs && tree.mobs[key] ? ` | anfitrión ${tree.mobs[key].x},${tree.mobs[key].y}` : ""));
        }
        return lines.join("\n");
    }

    window.addEventListener("keydown", e => {
        if (e.key !== "F6") return;
        e.preventDefault();
        if (panel) {
            clearInterval(panelTimer);
            panel.remove();
            panel = null;
            return;
        }
        panel = document.createElement("pre");
        panel.style.cssText = "position:fixed;left:5px;top:5px;right:5px;max-height:60%;overflow:auto;z-index:2000;" +
            "background:#000d;color:#0f0;font:12px monospace;padding:8px;white-space:pre-wrap;user-select:text;";
        ["mousedown", "mouseup", "click", "touchstart", "touchend", "wheel"]
            .forEach(t => panel.addEventListener(t, ev => ev.stopPropagation()));
        document.body.appendChild(panel);
        const paint = () => {
            if (!String(window.getSelection())) panel.textContent = report();
        };
        paint();
        panelTimer = setInterval(paint, 1000);
    }, true);

    // API para la pantalla de cuenta
    Vermilion.Net = {
        ...netApi,
        isConfigured: () => !!(DB && KEY),
        hasSession: () => !!session,
        remembered: () => session && session.email,
        setOffline: value => { offline = !!value; },
        login: (email, pass) => authCall("signInWithPassword", email, pass),
        register: (email, pass) => authCall("signUp", email, pass),
        logout: () => {
            leave(true);
            clearRemotes();
            session = null;
            saveSession();
        }
    };
})();
