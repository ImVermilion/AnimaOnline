//=============================================================================
// Vermilion_Minimap.js
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v1.0] Minimapa, mapa grande, guía entre mapas, salidas y piedra del hogar
 * @author Vermilion Games
 * @help
 * Orden: ... Vermilion_Combat, Vermilion_HUD, Vermilion_Minimap, Vermilion_Quests
 *
 * No hay que configurar nada: al arrancar lee todos los mapas y apunta
 *  - las SALIDAS: cualquier evento con el comando "Transferir jugador"
 *    (posición directa). Con eso calcula cómo llegar a otro mapa.
 *  - los NPC (<npc: id>), enemigos (<enemyId: n>) y objetos (<objeto: x>).
 *
 * Para crear una salida: evento sin gráfico, activador "Contacto del
 * jugador", prioridad "Debajo del personaje", con "Transferir jugador".
 * El plugin le dibuja un brillo y el nombre del destino.
 *
 * M  mapa grande (zona y continente; clic en la zona = chincheta)
 * + / -  zoom del minimapa (botones)
 */
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};
    const { h, btn, win, toast } = V.ui;
    const fx = V.fx;

    const opt = () => V.opt || {};
    const onMap = () => SceneManager._scene instanceof Scene_Map;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    // =====================================================================
    // ÍNDICE DEL MUNDO
    // =====================================================================
    const world = { ready: false, npcs: {}, enemies: {}, objects: {}, exits: [], interiors: {}, names: {}, sizes: {}, maps: {}, services: {}, graves: [], listeners: [] };
    V.World = world;

    const eventText = e => [e.note || ""].concat(...e.pages.map(p => p.list
        .filter(c => c.code === 108 || c.code === 408).map(c => c.parameters[0]))).join("\n");
    const tag = (text, name) => {
        const m = text.match(new RegExp("<\\s*" + name + "\\s*:\\s*([^<>]+?)\\s*>", "i"));
        return m ? m[1] : null;
    };
    world.tag = tag;
    world.eventText = eventText;
    world.name = id => world.names[id] || ($dataMapInfos[id] || {}).name || "Mapa " + id;

    // Posada, tienda, armería, subastas o buzón según lo que haga el evento
    function serviceOf(e, text) {
        if (tag(text, "posada")) return "inn";
        for (const page of e.pages) {
            for (const c of page.list) {
                if (c.code !== 357) continue;
                const [plugin, command, , args] = c.parameters;
                if (/AuctionHouse/.test(plugin)) return "auction";
                if (/Mailbox/.test(plugin)) return "mail";
                if (/AzerothShop/.test(plugin) && command === "openShop") return /^armas/.test(args && args.shopId) ? "arms" : "shop";
            }
        }
        return null;
    }
    const SERVICES = { inn: ["P", "#ff9d5c", "Posada"], shop: ["$", "#7ee07e", "Tienda"], arms: ["⚔", "#d8dde4", "Armas"],
        auction: ["S", "#ffd34d", "Subastas"], mail: ["✉", "#8fc8ff", "Buzón"] };

    function scan(id, data) {
        world.names[id] = data.displayName || $dataMapInfos[id].name;
        const m = /<\s*margen\s*:\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(data.note || "") || [0, 0, 0, 0, 0];
        const ml = +m[1], mt = +m[2];
        // Tamaño total y la parte jugable (sin el decorado del margen)
        world.sizes[id] = { w: data.width, h: data.height, x: ml, y: mt, pw: data.width - ml - +m[3], ph: data.height - mt - +m[4] };
        world.maps[id] = data;
        // Cuevas y mazmorras: no son una zona aparte, están dentro de otra
        const inner = /<\s*interior\s*:\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(data.note || "");
        if (inner) world.interiors[id] = { map: +inner[1], x: +inner[2], y: +inner[3] };
        world.services[id] = [];
        for (const e of data.events) {
            if (!e) continue;
            const text = eventText(e), at = { map: id, x: e.x, y: e.y, event: e.id };
            const npc = tag(text, "npc");
            if (npc) world.npcs[npc.toLowerCase()] = Object.assign({ name: e.name }, at);
            if (/<\s*cementerio\s*>/i.test(text)) world.graves.push(at);
            const kind = serviceOf(e, text);
            if (kind) world.services[id].push({ x: e.x, y: e.y, kind, label: e.name });
            const enemy = Number(tag(text, "enemyId"));
            if (enemy) (world.enemies[enemy] = world.enemies[enemy] || []).push(at);
            const object = tag(text, "objeto");
            if (object) {
                const key = object.split(",")[0].trim().toLowerCase();
                (world.objects[key] = world.objects[key] || []).push(at);
            }
            for (const page of e.pages) {
                const move = page.list.find(c => c.code === 201 && c.parameters[0] === 0 && c.parameters[1] !== id);
                if (move) {
                    world.exits.push({ map: id, x: e.x, y: e.y, event: e.id, to: move.parameters[1] });
                    break;
                }
            }
        }
    }

    function loadWorld() {
        const ids = $dataMapInfos.filter(Boolean).map(m => m.id);
        let left = ids.length;
        const done = () => {
            if (--left > 0) return;
            world.ready = true;
            world.listeners.forEach(f => f());
        };
        for (const id of ids) {
            const xhr = new XMLHttpRequest();
            xhr.open("GET", "data/Map%1.json".format(String(id).padZero(3)));
            xhr.overrideMimeType("application/json");
            xhr.onload = () => {
                try { if (xhr.status < 400) scan(id, JSON.parse(xhr.responseText)); }
                catch (e) { console.warn("[Mapa] No se pudo leer el mapa", id, e); }
                done();
            };
            xhr.onerror = done;
            xhr.send();
        }
    }
    const _boot = Scene_Boot.prototype.start;
    Scene_Boot.prototype.start = function() {
        _boot.call(this);
        loadWorld();
    };

    // Salida que hay que tomar en "from" para acercarse a "to" (búsqueda por saltos)
    world.route = (from, to) => {
        if (from === to) return null;
        const queue = [[from, null, 0]], seen = new Set([from]);
        while (queue.length) {
            const [map, first, hops] = queue.shift();
            for (const exit of world.exits.filter(e => e.map === map)) {
                if (seen.has(exit.to)) continue;
                seen.add(exit.to);
                const step = first || exit.to;
                if (exit.to === to) {
                    const doors = world.exits.filter(e => e.map === from && e.to === step);
                    const door = doors[Math.floor(doors.length / 2)];
                    return { next: step, x: door.x, y: door.y, hops: hops + 1 };
                }
                queue.push([exit.to, step, hops + 1]);
            }
        }
        return null;
    };

    // De entre varios puntos del mundo, el que antes se alcanza desde aquí
    world.nearest = points => {
        if (!points.length || !$gameMap) return null;
        const here = $gameMap.mapId();
        const local = points.filter(p => p.map === here).sort((a, b) => dist(a, $gamePlayer) - dist(b, $gamePlayer))[0];
        if (local) return local;
        const hops = p => { const r = world.route(here, p.map); return r ? r.hops : 99; };
        return points.slice().sort((a, b) => hops(a) - hops(b))[0];
    };

    const DIRS = ["este", "sureste", "sur", "suroeste", "oeste", "noroeste", "norte", "noreste"];
    const ARROWS = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"];
    const octant = (from, to) => (Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4)) + 8) % 8;

    // Texto e instrucciones para llegar a un punto
    world.directions = point => {
        if (!point) return null;
        const here = $gameMap.mapId();
        if (point.map === here) {
            const d = Math.round(dist(point, $gamePlayer)), o = octant($gamePlayer, point);
            return { x: point.x, y: point.y, text: d <= 2 ? "Aquí mismo" : `${ARROWS[o]} ${d} pasos al ${DIRS[o]}` };
        }
        const route = world.route(here, point.map);
        if (!route) return { text: `Está en ${world.name(point.map)} (no hay camino desde aquí)` };
        const o = octant($gamePlayer, route);
        const via = route.next === point.map ? "" : `, pasando por ${world.name(route.next)}`;
        return { x: route.x, y: route.y, exit: true, text: `${ARROWS[o]} Ve a ${world.name(point.map)}${via}` };
    };

    // =====================================================================
    // IMAGEN DEL TERRENO
    // =====================================================================
    const SCALE = 8; // píxeles por casilla
    const terrain = new Map();

    function paintTerrain(id = $gameMap.mapId()) {
        if (terrain.has(id)) return terrain.get(id);
        const data = world.maps[id];
        const tileset = data && $dataTilesets[data.tilesetId];
        if (!tileset) return null;
        const bitmaps = tileset.tilesetNames.map(name => ImageManager.loadTileset(name));
        if (bitmaps.some(b => b && !b.isReady() && !b.isError())) return null;
        const { width, height } = data;
        const canvas = document.createElement("canvas");
        canvas.width = width * SCALE;
        canvas.height = height * SCALE;
        const ctx = canvas.getContext("2d");
        const painter = Object.create(Tilemap.prototype);
        painter.tileWidth = 48;
        painter.tileHeight = 48;
        painter.flags = tileset.flags;
        painter.animationFrame = 0;
        const k = SCALE / 48;
        const layer = { addRect: (n, sx, sy, dx, dy, w, hh) => {
            const b = bitmaps[n];
            if (b && b.isReady()) ctx.drawImage(b._canvas || b._image, sx, sy, w, hh, dx * k, dy * k, w * k + 0.4, hh * k + 0.4);
        } };
        for (let z = 0; z < 4; z++) {
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) painter._addTile(layer, data.data[(z * height + y) * width + x], x * 48, y * 48);
            }
        }
        terrain.set(id, canvas);
        return canvas;
    }

    // =====================================================================
    // MARCAS
    // =====================================================================
    // Los demás plugins añaden funciones que devuelven [{x, y, kind, label}]
    V.markers = [];

    const exitMark = e => ({ x: e.x, y: e.y, kind: world.interiors[e.to] ? "cave" : "exit", label: world.name(e.to) });
    function caveIcon(ctx, x, y, k) {
        ctx.save();
        ctx.translate(x, y);
        ctx.beginPath();
        ctx.moveTo(-7 * k, 5 * k);
        ctx.lineTo(-7 * k, -1 * k);
        ctx.arc(0, -1 * k, 7 * k, Math.PI, 0);
        ctx.lineTo(7 * k, 5 * k);
        ctx.closePath();
        ctx.fillStyle = "#14101a";
        ctx.strokeStyle = "#c9a7ff";
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    function gather() {
        const list = [], here = $gameMap.mapId();
        for (const e of world.exits) if (e.map === here) list.push(exitMark(e));
        for (const ev of $gameMap.events()) {
            if (V.Combat && V.Combat.isEnemy(ev)) list.push({ x: ev._realX, y: ev._realY, kind: ev._cbInfo.boss ? "boss" : "enemy" });
        }
        if (V.Net && V.Net.room()) {
            const players = V.Net.tree().players || {};
            for (const uid in players) {
                const c = uid !== V.Net.uid() && V.Net.remote(uid);
                if (c) list.push({ x: c._realX, y: c._realY, kind: V.isGroupUid && V.isGroupUid(uid) ? "friend" : "player", label: players[uid].name });
            }
        }
        for (const f of V.markers) list.push(...f());
        // Los tenderos se ven con su símbolo (salvo que tengan una misión que enseñar)
        for (const sv of world.services[here] || []) {
            const same = list.find(m => m.x === sv.x && m.y === sv.y);
            if (!same) list.push(sv);
            else if (same.kind === "npc") Object.assign(same, sv);
        }
        const pin = pinned();
        if (pin && pin.map === here) list.push({ x: pin.x, y: pin.y, kind: "pin", label: "Tu marca" });
        return list;
    }

    function dot(ctx, x, y, r, color) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "#000";
        ctx.stroke();
    }
    function glyph(ctx, x, y, text, color, size) {
        ctx.font = `bold ${size}px Georgia`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#000";
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
    }
    function drawMarker(ctx, m, x, y, k) {
        if (m.kind === "enemy") dot(ctx, x, y, 2.6 * k, "#e8443a");
        else if (m.kind === "boss") glyph(ctx, x, y, "☠", "#ff6a4a", 14 * k);
        else if (m.kind === "target") { dot(ctx, x, y, 5 * k, "rgba(255,160,30,.45)"); dot(ctx, x, y, 2.6 * k, "#ff9a1a"); }
        else if (m.kind === "player") dot(ctx, x, y, 3.5 * k, "#4aa8ff");
        else if (m.kind === "friend") dot(ctx, x, y, 3.8 * k, "#40ff70");
        else if (m.kind === "npc") dot(ctx, x, y, 2.8 * k, "#ffffff");
        else if (SERVICES[m.kind]) { dot(ctx, x, y, 5.5 * k, "#14110e"); glyph(ctx, x, y + 0.5, SERVICES[m.kind][0], SERVICES[m.kind][1], 9 * k); }
        else if (m.kind === "pin") glyph(ctx, x, y - 5 * k, "📍", "#ff5a4a", 14 * k);
        else if (m.kind === "object") glyph(ctx, x, y, "✦", "#7fffee", 13 * k);
        else if (m.kind === "avail") glyph(ctx, x, y, "!", "#ffd21a", 18 * k);
        else if (m.kind === "low") glyph(ctx, x, y, "!", "#9a9a9a", 18 * k);
        else if (m.kind === "ready") glyph(ctx, x, y, "?", "#ffd21a", 18 * k);
        else if (m.kind === "waiting") glyph(ctx, x, y, "?", "#b0b0b0", 18 * k);
        else if (m.kind === "avail_r") glyph(ctx, x, y, "!", "#4aa8ff", 18 * k);
        else if (m.kind === "ready_r") glyph(ctx, x, y, "?", "#4aa8ff", 18 * k);
        else if (m.kind === "avail_d") glyph(ctx, x, y, "!", "#35e8c8", 18 * k);
        else if (m.kind === "ready_d") glyph(ctx, x, y, "?", "#35e8c8", 18 * k);
        else if (m.kind === "corpse") glyph(ctx, x, y, "✝", "#dbe6ff", 17 * k);
        else if (m.kind === "cave") caveIcon(ctx, x, y, k);
        else if (m.kind === "exit") {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.PI / 4);
            ctx.fillStyle = "#39f0c0";
            ctx.strokeStyle = "#000";
            ctx.lineWidth = 1;
            ctx.fillRect(-3.5 * k, -3.5 * k, 7 * k, 7 * k);
            ctx.strokeRect(-3.5 * k, -3.5 * k, 7 * k, 7 * k);
            ctx.restore();
        }
    }
    function drawSelf(ctx, x, y, k) {
        const d = $gamePlayer.direction();
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate({ 6: 0, 2: Math.PI / 2, 4: Math.PI, 8: -Math.PI / 2 }[d] || 0);
        ctx.beginPath();
        ctx.moveTo(7 * k, 0);
        ctx.lineTo(-5 * k, -5 * k);
        ctx.lineTo(-2 * k, 0);
        ctx.lineTo(-5 * k, 5 * k);
        ctx.closePath();
        ctx.fillStyle = "#fff6c0";
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1.2;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    // La chincheta que pongas manda sobre la misión seguida
    const pinned = () => $gameSystem._vmPin || null;
    const goal = () => {
        const body = V.death && V.death.ghost();
        if (body && world.ready) return world.directions(body);
        const pin = pinned();
        if (pin && world.ready) return world.directions(pin);
        return V.guide ? V.guide() : null;
    };

    // =====================================================================
    // MINIMAPA
    // =====================================================================
    const style = document.createElement("style");
    style.textContent = `
    .vm-mini{width:180px;height:196px}
    .vm-mini canvas{width:180px;height:180px;border-radius:50%;border:2px solid #b8933f;box-shadow:0 0 0 2px #000,0 4px 14px #000a;background:#0b0a0d;cursor:pointer;display:block}
    .vm-mini .vm-btn{position:absolute;width:24px;height:24px;padding:0;border-radius:50%;font-size:14px}
    .vm-arrowhint{font-size:11px;text-align:center;color:#ddd;text-shadow:0 0 4px #000,0 0 4px #000}
    .vm-bigmap{display:block;border:1px solid #8a6d3b;border-radius:6px;background:#0b0a0d}`;
    document.head.appendChild(style);

    let zoom = 1.5;
    const mini = h("canvas", { width: 180, height: 180 });
    const miniBox = h("div", { cls: "vm-mini" }, mini,
        btn("+", () => { zoom = Math.min(3, zoom * 1.3); }, { css: "right:2px;bottom:28px", title: "Acercar" }),
        btn("−", () => { zoom = Math.max(0.6, zoom / 1.3); }, { css: "right:20px;bottom:8px", title: "Alejar" }),
        btn("M", () => openMap(), { css: "left:6px;bottom:14px", title: "Mapa" }));
    V.layout.register("minimap", "Minimapa", miniBox, { ax: "r", ay: "t", x: 10, y: 52 });
    mini.onclick = () => openMap();

    function drawMini() {
        const ctx = mini.getContext("2d"), image = paintTerrain();
        ctx.clearRect(0, 0, 180, 180);
        ctx.save();
        ctx.beginPath();
        ctx.arc(90, 90, 90, 0, Math.PI * 2);
        ctx.clip();
        const s = SCALE * zoom;
        const cx = ($gamePlayer._realX + 0.5) * s, cy = ($gamePlayer._realY + 0.5) * s;
        const at = p => [90 + (p.x + 0.5) * s - cx, 90 + (p.y + 0.5) * s - cy];
        if (image) ctx.drawImage(image, 90 - cx, 90 - cy, image.width * zoom, image.height * zoom);
        for (const m of gather()) drawMarker(ctx, m, ...at(m), 1);
        drawSelf(ctx, 90, 90, 1);
        const target = goal();
        if (target && target.x !== undefined) {
            const [x, y] = at(target), dx = x - 90, dy = y - 90, d = Math.hypot(dx, dy);
            if (d > 78) {
                // Fuera del minimapa: flecha en el borde
                ctx.translate(90 + dx / d * 78, 90 + dy / d * 78);
                ctx.rotate(Math.atan2(dy, dx));
                ctx.beginPath();
                ctx.moveTo(10, 0);
                ctx.lineTo(-5, -8);
                ctx.lineTo(-5, 8);
                ctx.closePath();
                ctx.fillStyle = "#ffd21a";
                ctx.strokeStyle = "#000";
                ctx.lineWidth = 1.5;
                ctx.fill();
                ctx.stroke();
            } else {
                ctx.beginPath();
                ctx.arc(x, y, 10, 0, Math.PI * 2);
                ctx.strokeStyle = "#ffd21a";
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    // =====================================================================
    // MAPA GRANDE: zona y continente
    // =====================================================================
    const SIZE = 520;
    let big = null;   // { canvas, tab, zone, hits, info }
    const filters = { services: true, enemies: true, quests: true };
    const groupOf = kind => SERVICES[kind] ? "services" : ["enemy", "boss", "target"].includes(kind) ? "enemies"
        : ["avail", "low", "ready", "waiting", "avail_r", "ready_r", "avail_d", "ready_d", "object", "npc"].includes(kind) ? "quests" : "";

    // Niveles de los enemigos de una zona
    function levels(id) {
        const found = [];
        for (const enemy in world.enemies) {
            if (!$dataEnemies[enemy] || !world.enemies[enemy].some(p => p.map === id)) continue;
            const m = /<\s*nivel\s*:\s*(\d+)/i.exec($dataEnemies[enemy].note);
            if (m) found.push(Number(m[1]));
        }
        if (!found.length) return "";
        const min = Math.min(...found), max = Math.max(...found);
        return min === max ? `Nv ${min}` : `Nv ${min}-${max}`;
    }

    // Coloca las zonas según por qué borde se sale de una a otra
    function continent() {
        const zones = [...new Set(world.exits.reduce((all, e) => all.concat(e.map, e.to), []))].filter(id => !world.interiors[id]);
        if (!zones.length) return {};
        const links = id => world.exits.filter(e => e.map === id && !world.interiors[e.to]);
        const root = zones.slice().sort((a, b) => new Set(links(b).map(e => e.to)).size - new Set(links(a).map(e => e.to)).size)[0];
        const at = { [root]: [0, 0] }, used = new Set(["0,0"]), queue = [root];
        while (queue.length) {
            const id = queue.shift(), size = world.sizes[id];
            for (const e of links(id)) {
                if (at[e.to] || !world.sizes[e.to]) continue;
                const ex = e.x - size.x, ey = e.y - size.y;
                let [dx, dy] = ex <= 1 ? [-1, 0] : ex >= size.pw - 2 ? [1, 0] : ey <= 1 ? [0, -1] : ey >= size.ph - 2 ? [0, 1] : [1, 1];
                let x = at[id][0] + dx, y = at[id][1] + dy;
                while (used.has(`${x},${y}`)) { x += dx || 1; y += dy; }
                at[e.to] = [x, y];
                used.add(`${x},${y}`);
                queue.push(e.to);
            }
        }
        return at;
    }

    // Marcas de una zona en la que no estás
    function zoneMarks(id) {
        if (id === $gameMap.mapId()) return gather();
        const list = world.exits.filter(e => e.map === id).map(exitMark);
        for (const enemy in world.enemies) {
            for (const p of world.enemies[enemy]) if (p.map === id) list.push({ x: p.x, y: p.y, kind: "enemy", label: ($dataEnemies[enemy] || {}).name });
        }
        const services = world.services[id] || [];
        list.push(...services);
        for (const key in world.npcs) {
            const n = world.npcs[key];
            if (n.map !== id) continue;
            const mk = V.Quests && V.Quests.mark(key);
            if (mk) list.push({ x: n.x, y: n.y, kind: mk, label: n.name });
            else if (!services.some(s => s.x === n.x && s.y === n.y)) list.push({ x: n.x, y: n.y, kind: "npc", label: n.name });
        }
        const pin = pinned();
        if (pin && pin.map === id) list.push({ x: pin.x, y: pin.y, kind: "pin", label: "Tu marca" });
        return list;
    }

    function openMap() {
        if (V.ui.get("map")) return V.ui.get("map").close();
        const w = win("map", "Mapa", { width: 550, modal: false, onClose: () => { big = null; } });
        const canvas = h("canvas", { width: SIZE, height: SIZE, cls: "vm-bigmap", css: "width:min(470px,58vh);height:min(470px,58vh)" });
        big = { canvas, w, tab: "zone", zone: $gameMap.mapId(), hits: [] };
        const state = big;
        const point = e => {
            const r = canvas.getBoundingClientRect();
            return { x: (e.clientX - r.left) * SIZE / r.width, y: (e.clientY - r.top) * SIZE / r.height };
        };
        const under = p => state.hits.slice().reverse().find(i => Math.abs(i.x - p.x) <= i.w && Math.abs(i.y - p.y) <= i.h);
        canvas.onmousemove = e => {
            const p = point(e), hit = under(p);
            canvas.style.cursor = hit || state.tab === "zone" ? "pointer" : "default";
            let text = hit ? hit.label : "";
            if (state.tab === "zone" && state.view) {
                const x = Math.floor((p.x - state.view.ox) / state.view.cell), y = Math.floor((p.y - state.view.oy) / state.view.cell);
                const size = world.sizes[state.zone];
                if (x >= 0 && y >= 0 && x < size.pw && y < size.ph) text = `${text ? text + " · " : ""}${x}, ${y}`;
            }
            state.info.textContent = text || (state.tab === "zone" ? "Clic para poner o quitar tu marca" : "Clic en una zona para verla");
        };
        canvas.onclick = e => {
            const p = point(e);
            if (state.tab === "world") {
                const hit = under(p);
                if (hit) { state.tab = "zone"; state.zone = hit.zone; render(); }
                return;
            }
            const v = state.view;
            if (!v) return;
            const x = Math.floor((p.x - v.ox) / v.cell), y = Math.floor((p.y - v.oy) / v.cell), size = world.sizes[state.zone];
            if (x < 0 || y < 0 || x >= size.pw || y >= size.ph) return;
            const pin = pinned();
            $gameSystem._vmPin = pin && pin.map === state.zone && Math.hypot(pin.x - x - size.x, pin.y - y - size.y) <= 2 ? null : { map: state.zone, x: x + size.x, y: y + size.y };
            SoundManager.playCursor();
            drawBig();
        };
        const tab = (name, label) => btn(label, () => {
            state.tab = name;
            if (name === "zone") state.zone = $gameMap.mapId();
            render();
        }, { cls: "vm-btn" + (state.tab === name ? " vm-on" : "") });
        const check = (name, label) => h("label", { css: "cursor:pointer;font-size:12px" },
            h("input", { type: "checkbox", checked: filters[name], onchange: e => { filters[name] = e.target.checked; drawBig(); } }), " " + label);
        function render() {
            state.info = h("div", { css: "text-align:center;font-size:12px;color:#c9bb95;min-height:17px;margin-top:4px" });
            const home_ = home(), left = ($gameSystem._vmHearth || 0) - Date.now();
            const inner = world.interiors[state.zone];
            const title_ = state.tab === "world" ? "El continente" : `${world.name(state.zone)} ${levels(state.zone)}${inner ? ` · en ${world.name(inner.map)}` : ""}`;
            state.w.render(
                h("div", { cls: "vm-row", css: "justify-content:center;gap:8px" }, tab("zone", "Zona"), tab("world", "Continente"),
                    h("b", { css: "margin-left:10px;color:#ffd36b;font-family:Georgia" }, title_)),
                h("div", { css: "display:flex;justify-content:center;margin-top:6px" }, canvas),
                state.info,
                state.tab === "zone" ? h("div", { cls: "vm-row", css: "justify-content:center;gap:14px" },
                    check("services", "Servicios"), check("enemies", "Enemigos"), check("quests", "Misiones y gente")) : null,
                h("div", { cls: "vm-row", css: "justify-content:center;gap:8px;margin-top:6px" },
                    btn(`🏠 ${home_.name || "Piedra del hogar"}${left > 0 ? ` (${Math.ceil(left / 60000)} min)` : ""}`, hearth, { title: "Volver a tu hogar" }),
                    pinned() ? btn("Quitar marca", () => { $gameSystem._vmPin = null; render(); }) : null));
            state.canvas.onmousemove({ clientX: -1, clientY: -1 });
            drawBig();
        }
        render();
    }

    function drawZone(ctx, state) {
        const id = state.zone, image = paintTerrain(id);
        if (!image) return;
        const z = world.sizes[id], sw = z.pw * SCALE, sh = z.ph * SCALE;
        const k = Math.min(SIZE / sw, SIZE / sh);
        const ox = (SIZE - sw * k) / 2, oy = (SIZE - sh * k) / 2;
        state.view = { ox, oy, cell: SCALE * k };
        const at = p => [ox + (p.x - z.x + 0.5) * SCALE * k, oy + (p.y - z.y + 0.5) * SCALE * k];
        ctx.drawImage(image, z.x * SCALE, z.y * SCALE, sw, sh, ox, oy, sw * k, sh * k);
        const marks = zoneMarks(id).filter(m => filters[groupOf(m.kind)] !== false);
        for (const m of marks) {
            drawMarker(ctx, m, ...at(m), 1.25);
            const [x, y] = at(m);
            const text = m.label && (SERVICES[m.kind] ? `${SERVICES[m.kind][2]}: ${m.label}` : m.label);
            if (text) state.hits.push({ x, y, w: 9, h: 9, label: text });
        }
        // Nombres a la vista, sin repetir salidas ni pisarse unos a otros
        const placed = [], named = new Set();
        for (const m of marks) {
            if (!["exit", "avail", "ready", "avail_r", "avail_d", "ready_r", "ready_d", "corpse", "boss", "friend"].includes(m.kind) || !m.label || named.has(m.label)) continue;
            named.add(m.label);
            const [x, y] = at(m);
            ctx.font = "bold 12px Georgia";
            const half = ctx.measureText(m.label).width / 2 + 3;
            const lx = Math.max(half, Math.min(SIZE - half, x));
            let ly = y < 30 ? y + 16 : y - 15;
            for (let i = 0; i < 4 && placed.some(p => Math.abs(p.x - lx) < p.half + half && Math.abs(p.y - ly) < 13); i++) ly += i ? 14 : 30;
            placed.push({ x: lx, y: ly, half });
            glyph(ctx, lx, ly, m.label, "#fff", 12);
        }
        const target = goal();
        if (id === $gameMap.mapId()) {
            if (target && target.x !== undefined) {
                const [x, y] = at(target);
                ctx.beginPath();
                ctx.arc(x, y, 14 + Math.sin(Date.now() / 200) * 3, 0, Math.PI * 2);
                ctx.strokeStyle = "#ffd21a";
                ctx.lineWidth = 3;
                ctx.stroke();
            }
            drawSelf(ctx, ...at({ x: $gamePlayer._realX, y: $gamePlayer._realY }), 1.4);
        }
        // Estás dentro de una cueva de esta zona: se te ve en su entrada
        const cave = world.interiors[$gameMap.mapId()];
        if (cave && cave.map === id) drawSelf(ctx, ...at(cave), 1.4);
    }

    function drawWorld(ctx, state) {
        const at = continent(), ids = Object.keys(at).map(Number);
        if (!ids.length) return;
        const xs = ids.map(i => at[i][0]), ys = ids.map(i => at[i][1]);
        const x0 = Math.min(...xs), y0 = Math.min(...ys);
        const cols = Math.max(...xs) - x0 + 1, rows = Math.max(...ys) - y0 + 1;
        const cell = SIZE / Math.max(cols, rows), box = cell * 0.82;
        const ox = (SIZE - cols * cell) / 2, oy = (SIZE - rows * cell) / 2;
        const center = id => [ox + (at[id][0] - x0 + 0.5) * cell, oy + (at[id][1] - y0 + 0.5) * cell];
        ctx.strokeStyle = "#b8933f";
        ctx.lineWidth = 5;
        ctx.setLineDash([8, 6]);
        for (const e of world.exits) {
            if (!at[e.map] || !at[e.to]) continue;
            ctx.beginPath();
            ctx.moveTo(...center(e.map));
            ctx.lineTo(...center(e.to));
            ctx.stroke();
        }
        ctx.setLineDash([]);
        const target = V.guide && V.guide(), current = $gameMap.mapId();
        const inCave = world.interiors[current], here = inCave ? inCave.map : current;
        const q = V.Quests && V.Quests.state();
        for (const id of ids) {
            const [cx, cy] = center(id), image = paintTerrain(id);
            const left = cx - box / 2, top = cy - box / 2;
            ctx.fillStyle = "#1a1712";
            ctx.fillRect(left, top, box, box);
            if (image) ctx.drawImage(image, left, top, box, box);
            ctx.strokeStyle = id === here ? "#ffd21a" : "#6b5530";
            ctx.lineWidth = id === here ? 4 : 2;
            ctx.strokeRect(left, top, box, box);
            // El nombre se parte en dos líneas si no cabe en la casilla
            const words = world.name(id).replace(/\s*\(.*\)/, "").split(" "), lines = [words.shift()];
            ctx.font = "bold 11px Georgia";
            for (const word of words) {
                const joined = `${lines[lines.length - 1]} ${word}`;
                if (ctx.measureText(joined).width > box - 4) lines.push(word); else lines[lines.length - 1] = joined;
            }
            lines.forEach((line, i) => glyph(ctx, cx, top + 10 + i * 12, line, "#fff", 11));
            glyph(ctx, cx, top + box - 11, levels(id), "#ffd36b", 12);
            // ¿Hay algo que entregar o recoger allí?
            const marks = V.Quests ? Object.keys(world.npcs).filter(k => world.npcs[k].map === id).map(k => V.Quests.mark(k)) : [];
            const mk = marks.includes("ready") ? "?" : marks.includes("avail") ? "!" : "";
            if (mk) glyph(ctx, left + box - 12, top + 30, mk, "#ffd21a", 24);
            if (id === here) glyph(ctx, cx, cy, "★", "#fff6c0", 24);
            const pin = pinned();
            if (pin && pin.map === id) glyph(ctx, left + 14, top + 30, "📍", "#ff5a4a", 18);
            state.hits.push({ x: cx, y: cy, w: box / 2, h: box / 2, zone: id, label: `${world.name(id)} ${levels(id)}` });
        }
        // Las cuevas van encima de su zona, donde está la entrada
        for (const key in world.interiors) {
            const inner = world.interiors[key], size = world.sizes[inner.map], cell0 = at[inner.map];
            if (!cell0 || !size) continue;
            const [cx, cy] = center(inner.map);
            const x = cx + ((inner.x - size.x) / size.pw - 0.5) * box * 0.8;
            const y = cy + ((inner.y - size.y) / size.ph - 0.5) * box * 0.6;
            const mine = Number(key) === current;
            caveIcon(ctx, x, y, mine ? 1.5 : 1.1);
            if (mine) glyph(ctx, x, y - 16, "★", "#fff6c0", 20);
            state.hits.push({ x, y, w: 12, h: 12, zone: Number(key), label: `${world.name(Number(key))} ${levels(Number(key))} · cueva en ${world.name(inner.map)}` });
        }
    }

    function drawBig() {
        if (!big || !big.canvas.isConnected) return (big = null);
        const ctx = big.canvas.getContext("2d");
        ctx.clearRect(0, 0, SIZE, SIZE);
        big.hits = [];
        if (big.tab === "world") drawWorld(ctx, big);
        else drawZone(ctx, big);
    }

    // =====================================================================
    // PIEDRA DEL HOGAR
    // =====================================================================
    function home() {
        if ($gameSystem._vmHome) return $gameSystem._vmHome;
        const data = V.CC && V.CC.Data;
        const race = data && data.races[$gameVariables.value(data.raceVarId)];
        return (race && race.spawn) || { mapId: $dataSystem.startMapId, x: $dataSystem.startX, y: $dataSystem.startY };
    }
    function hearth() {
        if (!onMap() || !V.Combat || $gameMessage.isBusy() || $gameMap.isEventRunning()) return;
        const left = ($gameSystem._vmHearth || 0) - Date.now();
        if (left > 0) return toast(`La piedra del hogar estará lista en ${Math.ceil(left / 60000)} min.`, true);
        V.ui.closeAll();
        V.Combat.channel("Piedra del hogar", 6, 5, () => {
            const to = home();
            $gameSystem._vmHearth = Date.now() + 10 * 60000;
            fx.pillar($gamePlayer, 0x7fd4ff, 240);
            $gamePlayer.reserveTransfer(to.mapId, to.x, to.y, 2, 0);
        });
    }
    V.map = { open: openMap, hearth };

    // =====================================================================
    // SOBRE EL MAPA: salidas y flecha de guía
    // =====================================================================
    const signs = new Map();
    function sign(exit, tilemap) {
        let s = signs.get(exit.to);
        if (!s || s.parent !== tilemap) {
            s = new Sprite(new Bitmap(260, 24));
            s.anchor.set(0.5, 1);
            s.z = 7;
            const b = s.bitmap;
            b.fontSize = 15;
            b.fontBold = true;
            b.textColor = "#8fffe0";
            b.outlineWidth = 4;
            b.drawText(world.name(exit.to), 0, 0, 260, 24, "center");
            tilemap.addChild(s);
            signs.set(exit.to, s);
        }
        const x = $gameMap.adjustX(exit.x) * 48 + 24, y = $gameMap.adjustY(exit.y) * 48;
        // Solo cuando la salida está a la vista
        s.visible = x > -48 && x < Graphics.width + 48 && y > -96 && y < Graphics.height + 48;
        s.x = Math.max(130, Math.min(Graphics.width - 130, x));
        s.y = Math.max(24, y + (exit.y === 0 ? 70 : -4));
    }

    fx.frame.push(() => {
        const scene = SceneManager._scene, tilemap = scene._spriteset._tilemap, t = Graphics.frameCount;
        const here = $gameMap.mapId();
        const doors = world.exits.filter(e => e.map === here);
        for (const e of doors) {
            if (t % 6 === e.event % 6) fx.status({ x: e.x, y: e.y }, "slow", 9);
            fx.marker({ x: e.x, y: e.y - 0.25 }, 0x39f0c0, t);
        }
        for (const to of new Set(doors.map(e => e.to))) {
            const group = doors.filter(e => e.to === to);
            sign(group[Math.floor(group.length / 2)], tilemap);
        }
        // Flecha dorada junto al personaje señalando el destino
        const target = goal();
        if (opt().guideArrow !== false && target && target.x !== undefined && dist(target, $gamePlayer) > 6) {
            const a = Math.atan2(target.y - $gamePlayer._realY, target.x - $gamePlayer._realX);
            const push = Math.sin(t * 0.12) * 4;
            fx.arrow($gamePlayer, a, 46 + push, 0xffd21a);
        }
    });

    let tick = 0;
    const _update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _update.call(this);
        if (!this.isActive() || !$gameParty.leader()) return;
        const sheet = !!(this._vermilionSheet && this._vermilionSheet.visible);
        V.layout.show("minimap", !sheet);
        const pin = pinned();
        if (pin && pin.map === $gameMap.mapId() && dist(pin, $gamePlayer) <= 1.5) $gameSystem._vmPin = null;
        if (++tick % 6 === 0 && !sheet) {
            drawMini();
            if (big) drawBig();
        }
    };
    const _terminate = Scene_Map.prototype.terminate;
    Scene_Map.prototype.terminate = function() {
        _terminate.call(this);
        if (!SceneManager.isNextScene(Scene_Map)) V.layout.show("minimap", false);
    };
})();
