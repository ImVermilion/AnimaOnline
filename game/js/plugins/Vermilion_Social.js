/*:
 * @target MZ
 * @plugindesc [v2.1] Social (O): amigos, conectados, grupos, susurros e intercambio
 * @author Vermilion Games
 * @help Debe ir DESPUÉS de Vermilion_Online (el último de todos).
 */
(() => {
    "use strict";
    const V = window.Vermilion;
    const N = () => V.Net;

    // ---------- Identidad: el nombre puede repetirse, la etiqueta distingue ----------
    const tagOf = key => {
        let n = 0;
        for (const c of key) n = (n * 31 + c.charCodeAt(0)) >>> 0;
        return String(n % 10000).padStart(4, "0");
    };
    const key = () => `${N().uid()}_${$gameSystem._vmoCharId}`;
    const label = () => `${$gameParty.leader().name()}#${tagOf(key())}`;
    const friends = () => $gameSystem._vmFriends || ($gameSystem._vmFriends = []);

    function register() {
        const a = $gameParty.leader();
        N().db("PUT", `directory/${key()}`, { n: a.name(), tag: tagOf(key()), lvl: a.level, uid: N().uid(), seen: { ".sv": "timestamp" } })
            .catch(e => console.warn("[Social]", e.message));
    }

    // Selector de destinatario: se elige de la lista, así no hay erratas
    async function pick() {
        let all = {};
        try { all = await N().db("GET", "directory") || {}; } catch (e) { V.ui.toast("No se pudo cargar la lista.", true); return null; }
        const { h, btn } = V.ui;
        return new Promise(resolve => {
            let done = false, text = "";
            const finish = who => { if (done) return; done = true; resolve(who); w.close(); };
            const w = V.ui.win("pick", "Destinatario", { width: 340, onClose: () => finish(null) });
            const list = h("div", { css: "height:300px;overflow:auto" });
            const fill = () => {
                const fav = friends();
                list.textContent = "";
                list.append(...Object.entries(all)
                    .filter(([k, p]) => k !== key() && `${p.n}#${p.tag}`.toLowerCase().includes(text))
                    .sort(([a, x], [b, y]) => fav.includes(b) - fav.includes(a) || y.seen - x.seen).slice(0, 50)
                    .map(([k, p]) => h("div", { cls: "vm-line" },
                        h("span", { onclick: () => { fav.includes(k) ? fav.splice(fav.indexOf(k), 1) : fav.push(k); fill(); } }, fav.includes(k) ? "★" : "☆"),
                        h("span", { cls: "vm-grow", onclick: () => finish({ key: k, uid: p.uid, label: `${p.n}#${p.tag}` }) },
                            `${p.n}#${p.tag}`), h("small", null, `Nv. ${p.lvl} · ${new Date(p.seen).toLocaleDateString()}`))));
            };
            const input = h("input", { cls: "vm-grow", placeholder: "Nombre o #1234", oninput: () => { text = input.value.toLowerCase(); fill(); } });
            fill();
            w.render(h("div", { cls: "vm-row" }, input), list);
        });
    }
    V.social = { key, label, register, pick };

    // ---------- Intercambio (mismo mapa, como en WoW) ----------
    let trade = null; // { id, room, side, money, items, escrow, done }
    const path = sub => `maps/${trade.room}/trades/${trade.id}${sub || ""}`;
    const node = () => (N().tree().trades || {})[trade.id];
    const parse = s => { try { return JSON.parse(s) || { items: [], money: 0 }; } catch (e) { return { items: [], money: 0 }; } };
    const offer = () => JSON.stringify({ items: trade.items, money: trade.money.value() });
    const write = (sub, body) => N().db("PATCH", path(sub), body).catch(e => console.warn("[Trade]", e.message));

    function move(o, sign) {
        o.items.forEach(([t, id, q]) => {
            const item = V.data.item(t, id);
            if (item) sign > 0 ? $gameParty.gainItem(item, q) : $gameParty.loseItem(item, q);
        });
        V.money.add(sign * o.money);
    }
    function refund() {
        if (!trade || !trade.escrow) return;
        move(trade.escrow, 1);
        trade.escrow = $gameTemp._vmEscrow = null;
    }
    function end(message) {
        if (!trade) return;
        refund();
        const t = trade;
        clearInterval(t.timer);
        trade = null;
        V.ui.target = null;
        if (V.ui.get("trade")) V.ui.get("trade").close();
        if (message) V.ui.toast(message);
    }
    function cancel() {
        if (!trade || trade.done) return;
        N().db("DELETE", path()).catch(() => {});
        end("Intercambio cancelado.");
    }

    async function start(uid, name) {
        if (trade) return;
        const id = "t" + Date.now() + Math.floor(Math.random() * 1000);
        const empty = JSON.stringify({ items: [], money: 0 });
        try {
            await N().db("PUT", `maps/${N().room()}/trades/${id}`, { t: N().now(),
                a: { u: N().uid(), n: $gameParty.leader().name(), offer: empty, ok: "" },
                b: { u: uid, n: name, offer: empty, ok: "" } });
            show(id, "a");
        } catch (e) { V.ui.toast("No se pudo iniciar el intercambio.", true); }
    }

    function show(id, side) {
        trade = { id, side, room: N().room(), items: [], money: V.ui.moneyInput(), escrow: null, done: false, seen: false, sig: "", since: Date.now() };
        V.ui.win("trade", "Intercambio", { width: 420, css: "left:35%;top:45%;transform:translate(-50%,-50%);",
            onClose: () => { if (trade) trade.done ? end() : cancel(); } });
        V.ui.get("trade").body._drop = p => p.kind === "bag" && (add(p.index, p.item, p.amount), true);
        V.ui.target = add;
        trade.money.el.addEventListener("change", publish);
        trade.timer = setInterval(tick, 300);
        V.bags.open();
        render();
    }

    function publish() {
        if (!trade || trade.escrow || trade.done) return;
        write("/" + trade.side, { offer: offer(), ok: "" });
    }

    async function add(index, item, amount) {
        if (!trade || trade.escrow || trade.done) return;
        if (!V.data.tradable(item)) return V.ui.toast("Ese objeto no se puede intercambiar.", true);
        const t = V.data.type(item);
        if (trade.items.length >= 6 || trade.items.some(x => x[0] === t && x[1] === item.id)) return;
        const q = amount > 1 ? await V.ui.number(`¿Cuántos ${item.name}?`, amount) : 1;
        if (!q || !trade) return;
        trade.items.push([t, item.id, q]);
        publish();
        render();
    }

    function accept() {
        if (trade.escrow) {
            refund();
            write("/" + trade.side, { ok: "" });
            return render();
        }
        const data = node();
        const mine = parse(offer());
        if (!data || data[trade.side].offer !== offer()) return publish();
        if (mine.money > V.money.total() || mine.items.some(([t, id, q]) => $gameParty.numItems(V.data.item(t, id)) < q)) {
            return V.ui.toast("No tienes lo que ofreces.", true);
        }
        move(mine, -1); // queda en depósito hasta que se cierre o se cancele
        trade.escrow = $gameTemp._vmEscrow = mine;
        write("/" + trade.side, { ok: data.a.offer + data.b.offer });
        render();
    }

    function tick() {
        if (!trade || trade.done) return;
        if (N().room() !== trade.room) return end("Intercambio cancelado: cambio de mapa.");
        const data = node();
        if (!data || !data.a || !data.b) {
            if (trade.seen || Date.now() - trade.since > 8000) end("El otro jugador ha cancelado.");
            return;
        }
        trade.seen = true;
        const other = trade.side === "a" ? "b" : "a", both = data.a.offer + data.b.offer;
        if (trade.escrow && data.a.ok === both && data.b.ok === both) {
            trade.done = true;
            move(parse(data[other].offer), 1);
            trade.escrow = $gameTemp._vmEscrow = null;
            V.Net.save();
            // end() vacía "trade": se guardan antes los datos para limpiar después
            const id = trade.id, ref = path();
            write("/" + trade.side, { done: true });
            setTimeout(() => {
                const last = (N().tree().trades || {})[id];
                if (last && last.a?.done && last.b?.done) N().db("DELETE", ref).catch(() => {});
            }, 3000);
            SoundManager.playShop();
            return end("Intercambio completado.");
        }
        if (both !== trade.sig) {
            // Si algo cambia después de aceptar, se deshace la aceptación
            if (trade.escrow) { refund(); write("/" + trade.side, { ok: "" }); }
            trade.sig = both;
            render();
        }
        const status = data[other].ok === both;
        if (status !== trade.otherOk) { trade.otherOk = status; render(); }
    }

    function render() {
        const w = V.ui.get("trade");
        if (!w || !trade) return;
        const { h, btn, slot, money } = V.ui;
        const data = node(), other = trade.side === "a" ? "b" : "a";
        const theirs = parse(data && data[other].offer);
        const grid = (items, click) => h("div", { cls: "vm-grid", css: "--c:3" }, Array.from({ length: 6 }, (_, i) => {
            const it = items[i];
            return slot(it && V.data.item(it[0], it[1]), it && it[2], {
                click: click && (() => click(i)), drop: click && (p => p.kind === "bag" && (add(p.index, p.item, p.amount), true)) });
        }));
        const column = (title, content, ok) => h("div", { cls: "vm-grow", css: `padding:6px;border-radius:6px;border:2px solid ${ok ? "#3fd35a" : "#4a4238"}` },
            h("div", { css: "color:#ffd36b;margin-bottom:6px" }, title), content);
        w.render(h("div", { cls: "vm-row", css: "align-items:stretch" },
            column("Tú ofreces", [grid(trade.items, i => {
                if (trade.escrow) return;
                trade.items.splice(i, 1);
                publish();
                render();
            }), trade.money.el], !!trade.escrow),
            column((data && data[other].n) || "...", [grid(theirs.items), h("div", { cls: "vm-row" }, money(theirs.money))], trade.otherOk)),
            h("div", { cls: "vm-row", css: "justify-content:center" }, btn(trade.escrow ? "Retirar aceptación" : "Aceptar", accept), btn("Cancelar", cancel)));
    }

    // Invitaciones entrantes
    const asked = new Set();
    setInterval(async () => {
        if (trade || !V.Net || !V.Net.online() || !V.Net.room() || !(SceneManager._scene instanceof Scene_Map)) return;
        for (const [id, t] of Object.entries(V.Net.tree().trades || {})) {
            if (!t.a || !t.b || t.b.u !== N().uid() || asked.has(id) || t.a.done || N().now() - t.t > 60000) continue;
            asked.add(id);
            const room = N().room();
            if (!(V.opt && V.opt.blockTrades) && await V.ui.confirm(`${t.a.n} quiere comerciar contigo.`, "Comerciar") && !trade && N().room() === room) show(id, "b");
            else N().db("DELETE", `maps/${room}/trades/${id}`).catch(() => {});
            break;
        }
    }, 1000);

    // =====================================================================
    // PRESENCIA, AMIGOS, SUSURROS Y GRUPOS
    // Se consulta por turnos (no con más conexiones abiertas) para no agotar
    // el límite de conexiones del navegador.
    // =====================================================================
    const STAMP = { ".sv": "timestamp" };
    const MAX_GROUP = 5, ONLINE_FOR = 45000, INVITE_FOR = 60000;
    const db = (method, path, body) => N().db(method, path, body);
    const quiet = p => Promise.resolve(p).catch(e => console.warn("[Social]", e.message));
    const inGame = () => !!(V.Net && V.Net.online() && V.Net.room() && $gameParty && $gameParty.leader() && $gameSystem._vmoCharId);
    const log = (text, speaker) => N().log(text, speaker);
    const notice = text => { log(text); V.ui.toast(text); };
    const clean = s => String(s || "").replace(/[<>\\]/g, "").slice(0, 200);
    const zone = () => ($dataMap && $gameMap.displayName()) || ($dataMapInfos[$gameMap.mapId()] || {}).name || "?";

    let people = {}, known = new Set(), firstLook = true, group = null, myKey = "", lastPresence = "", presenceAt = 0;
    let memberSent = "", memberAt = 0, lastWhisper = null;
    const seenGroupChat = new Set();
    let groupSince = 0;

    const gid = () => $gameSystem._vmGroup || "";
    const isOnline = k => !!people[k] && N().now() - people[k].t < ONLINE_FOR;
    const isLeader = () => !!group && group.leader === myKey;
    const members = () => Object.entries((group && group.members) || {});
    const nameOf = p => `${p.n}#${p.tag}`;

    V.isGroupUid = uid => members().some(([k, m]) => m.uid === uid && k !== myKey);

    function me() {
        const a = $gameParty.leader();
        return { n: a.name(), tag: tagOf(myKey), lvl: a.level, uid: N().uid() };
    }

    async function beatPresence() {
        const data = Object.assign(me(), { cls: $gameParty.leader().currentClass().name,
            map: $gameMap.mapId(), zone: zone(), g: gid() });
        const json = JSON.stringify(data);
        if (json === lastPresence && Date.now() - presenceAt < 15000) return;
        lastPresence = json;
        presenceAt = Date.now();
        await db("PUT", `presence/${myKey}`, Object.assign({ t: STAMP }, data));
    }

    async function lookAround() {
        const all = await db("GET", "presence") || {};
        people = all;
        for (const k of friends()) {
            const on = isOnline(k);
            if (on && !known.has(k)) { known.add(k); if (!firstLook && !(V.opt && !V.opt.friendNotices)) log(`${nameOf(all[k])} se ha conectado.`); }
            if (!on && known.delete(k) && all[k]) log(`${nameOf(all[k])} se ha desconectado.`);
        }
        firstLook = false;
        renderSocial();
    }

    // ---------- Buzón instantáneo: susurros, invitaciones y avisos ----------
    const send = (toKey, data) => db("POST", `inbox/${toKey}`,
        Object.assign({ from: myKey, fromUid: N().uid(), name: nameOf(me()), t: STAMP }, data));

    function whisper(to, text) {
        if (!text) return;
        if (!isOnline(to.key)) return log(`${to.label} no está conectado. Puedes enviarle una carta.`);
        quiet(send(to.key, { type: "w", text: text.slice(0, 200) }));
        log(text, `Para ${to.label}`);
    }
    const whisperTo = to => N().prompt(`Susurrar a ${to.label}...`, text => whisper(to, text));

    async function readInbox() {
        const box = await db("GET", `inbox/${myKey}`) || {};
        for (const [id, m] of Object.entries(box)) {
            await db("DELETE", `inbox/${myKey}/${id}`);
            const age = N().now() - m.t;
            if (age > 300000) continue;
            if (m.type === "w") {
                lastWhisper = { key: m.from, label: clean(m.name) };
                log(clean(m.text), `${clean(m.name)} susurra`);
                SoundManager.playCursor();
            } else if (m.type === "sys") {
                notice(clean(m.text));
            } else if (m.type === "lfg" && age < INVITE_FOR) {
                if (V.social.onLfg) V.social.onLfg(m);
            } else if (m.type === "invite" && age < INVITE_FOR) {
                invited(m);
            }
        }
    }

    // ---------- Grupos ----------
    async function invited(m) {
        const who = clean(m.name), path = `groups/${m.gid}`;
        const decline = why => {
            quiet(db("DELETE", `${path}/invites/${myKey}`));
            quiet(send(m.from, { type: "sys", text: `${nameOf(me())} ${why}` }));
        };
        if (group) return decline("ya está en un grupo.");
        if (V.opt && V.opt.blockInvites) return decline("no acepta invitaciones ahora.");
        const char = myKey;
        const yes = await V.ui.confirm(`${who} te invita a su grupo.`, "Unirme");
        if (char !== myKey) return;
        if (!yes) return decline("ha rechazado la invitación.");
        try {
            await db("PUT", `${path}/members/${myKey}`, Object.assign(memberState(), { t: STAMP }));
            await db("DELETE", `${path}/invites/${myKey}`);
            $gameSystem._vmGroup = m.gid;
            groupSince = N().now();
            notice(`Te has unido al grupo de ${who}.`);
            await readGroup();
        } catch (e) {
            V.ui.toast("Esa invitación ya no es válida.", true);
        }
    }

    async function invite(to) {
        if (!inGame()) return V.ui.toast("Necesitas estar conectado.", true);
        if (to.key === myKey) return;
        if (!isOnline(to.key)) return V.ui.toast(`${to.label} no está conectado.`, true);
        if (group && !isLeader()) return V.ui.toast("Solo el líder puede invitar.", true);
        if (group && group.members[to.key]) return V.ui.toast("Ya está en tu grupo.");
        if (members().length >= MAX_GROUP) return V.ui.toast("El grupo está lleno.", true);
        if (people[to.key].g && people[to.key].g !== gid()) return V.ui.toast(`${to.label} ya está en un grupo.`, true);
        try {
            if (!group) {
                const id = "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
                await db("PUT", `groups/${id}`, { leader: myKey, members: { [myKey]: Object.assign(memberState(), { t: STAMP }) },
                    invites: { [to.key]: STAMP } });
                $gameSystem._vmGroup = id;
                groupSince = N().now();
            } else {
                await db("PUT", `groups/${gid()}/invites/${to.key}`, STAMP);
            }
            await send(to.key, { type: "invite", gid: gid() });
            log(`Has invitado a ${to.label}.`);
            await readGroup();
        } catch (e) {
            console.warn("[Social]", e.message);
            V.ui.toast("No se pudo invitar. ¿Has publicado las reglas nuevas?", true);
        }
    }

    function memberState() {
        const a = $gameParty.leader();
        return Object.assign(me(), { hp: a.hp, mhp: a.mhp, map: $gameMap.mapId(), zone: zone() });
    }

    function forgetGroup(message) {
        group = null;
        $gameSystem._vmGroup = "";
        memberSent = "";
        lastPresence = "";
        if (message) notice(message);
        renderParty();
        renderSocial();
    }

    async function kick(k) {
        if (!isLeader()) return;
        const m = group.members[k];
        await db("DELETE", `groups/${gid()}/members/${k}`);
        await send(k, { type: "sys", text: `${nameOf(me())} te ha expulsado del grupo.` });
        V.ui.toast(`${nameOf(m)} ha sido expulsado del grupo.`);
        await readGroup();
    }

    async function promote(k) {
        if (!isLeader()) return;
        await db("PUT", `groups/${gid()}/leader`, k);
        await readGroup();
    }

    async function leave() {
        if (!group) return;
        const path = `groups/${gid()}`;
        const others = members().filter(([k]) => k !== myKey);
        if (isLeader()) {
            if (others.length > 1) {
                const next = others.find(([k]) => isOnline(k)) || others[0];
                await db("PUT", `${path}/leader`, next[0]);
                await db("DELETE", `${path}/members/${myKey}`);
            } else {
                await db("DELETE", path);
            }
        } else {
            await db("DELETE", `${path}/members/${myKey}`);
        }
        forgetGroup("Has abandonado el grupo.");
    }

    async function readGroup() {
        if (!gid()) { if (group) forgetGroup(); return; }
        const id = gid(), data = await db("GET", `groups/${id}`);
        if (gid() !== id) return; // cambió mientras llegaba la respuesta
        if (!data || !data.members || !data.members[myKey]) {
            return forgetGroup(group ? "Ya no estás en el grupo." : "");
        }
        const before = group;
        group = data;
        if (before) {
            for (const k in group.members) if (!before.members[k]) log(`${nameOf(group.members[k])} se ha unido al grupo.`);
            for (const k in before.members) if (!group.members[k]) log(`${nameOf(before.members[k])} ha salido del grupo.`);
            if (before.leader !== group.leader && group.members[group.leader]) log(`${nameOf(group.members[group.leader])} es ahora el líder.`);
        } else if (!groupSince) {
            groupSince = N().now();
        }
        for (const [id, m] of Object.entries(data.chat || {})) {
            if (seenGroupChat.has(id)) continue;
            seenGroupChat.add(id);
            if (m.t >= groupSince - 3000 && m.u !== N().uid()) log(clean(m.m), `[Grupo] ${clean(m.n)}`);
            if (isLeader() && N().now() - m.t > 120000) quiet(db("DELETE", `groups/${gid()}/chat/${id}`));
        }
        let pending = 0;
        for (const [k, t] of Object.entries(data.invites || {})) {
            if (N().now() - t < INVITE_FOR) pending++;
            else if (isLeader()) quiet(db("DELETE", `groups/${gid()}/invites/${k}`));
        }
        const boss = data.members[data.leader];
        if (isLeader()) {
            if (members().length < 2 && !pending) {
                await db("DELETE", `groups/${gid()}`);
                return forgetGroup("El grupo se ha disuelto.");
            }
        } else if (!boss || N().now() - boss.t > 60000) {
            // El líder se fue: hereda el primero de la lista que siga conectado
            const heir = members().filter(([k, m]) => k !== data.leader && N().now() - m.t < 30000).map(([k]) => k).sort()[0];
            if (heir === myKey) quiet(db("PUT", `groups/${gid()}/leader`, myKey));
        }
        renderParty();
        renderSocial();
    }

    async function beatMember() {
        if (!group) return;
        const state = memberState(), json = JSON.stringify(state);
        if (json === memberSent && Date.now() - memberAt < 10000) return;
        memberSent = json;
        memberAt = Date.now();
        await db("PATCH", `groups/${gid()}/members/${myKey}`, Object.assign(state, { t: STAMP }));
    }

    function groupSay(text) {
        if (!group) return log("No estás en ningún grupo.");
        quiet(db("POST", `groups/${gid()}/chat`, { u: N().uid(), n: $gameParty.leader().name(), m: text.slice(0, 200), t: STAMP }));
        log(text, `[Grupo] ${$gameParty.leader().name()}`);
    }

    // ---------- Para el buscador de mazmorra ----------
    async function formGroup(keys) {
        const invites = Object.fromEntries(keys.map(k => [k, STAMP]));
        const id = "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        await db("PUT", `groups/${id}`, { leader: myKey, members: { [myKey]: Object.assign(memberState(), { t: STAMP }) }, invites });
        $gameSystem._vmGroup = id;
        groupSince = N().now();
        await readGroup();
        return id;
    }
    async function joinGroup(id) {
        if (gid() === id) return;
        if (group) await leave();
        await db("PUT", `groups/${id}/members/${myKey}`, Object.assign(memberState(), { t: STAMP }));
        await db("DELETE", `groups/${id}/invites/${myKey}`);
        $gameSystem._vmGroup = id;
        groupSince = N().now();
        await readGroup();
    }
    Object.assign(V.social, { formGroup, joinGroup, send, myKey: () => myKey, groupId: gid,
        others: () => members().filter(([k]) => k !== myKey).map(([k]) => k), isLeader: () => isLeader() });

    // ---------- Comandos de chat ----------
    function findPerson(name) {
        const q = String(name || "").toLowerCase();
        const hit = Object.entries(people).find(([k, p]) => k !== myKey && isOnline(k) &&
            (nameOf(p).toLowerCase() === q || p.n.toLowerCase() === q));
        return hit && { key: hit[0], uid: hit[1].uid, label: nameOf(hit[1]) };
    }

    V.chatCommand = text => {
        if (text[0] !== "/") return false;
        const [cmd, ...rest] = text.slice(1).split(" ");
        const tail = rest.join(" ").trim();
        switch (cmd.toLowerCase()) {
            case "g": if (tail) groupSay(tail); break;
            case "r":
                if (!lastWhisper) log("Nadie te ha susurrado todavía.");
                else whisper(lastWhisper, tail);
                break;
            case "s": case "w": case "susurrar": {
                // El nombre puede tener espacios: se prueba de más largo a más corto
                let to = null, i = rest.length - 1;
                for (; i > 0 && !to; i--) to = findPerson(rest.slice(0, i).join(" "));
                if (to) whisper(to, rest.slice(i + 1).join(" "));
                else log("No encuentro a esa persona conectada.");
                break;
            }
            case "invitar": { const to = findPerson(tail); if (to) quiet(invite(to)); else log("No encuentro a esa persona conectada."); break; }
            case "salir": quiet(leave()); break;
            default: log("Comandos: /g mensaje (grupo), /s Nombre mensaje (susurro), /r mensaje (responder), /invitar Nombre, /salir. Tecla O: social.");
        }
        return true;
    };

    // ---------- Marcos de grupo (izquierda) ----------
    const style = document.createElement("style");
    style.textContent = `
    .vm-party{width:190px}
    .vm-member{margin-bottom:6px;padding:5px 8px;border:1px solid #8a6d3b;border-radius:7px;background:#0e0d0ce0;cursor:pointer;font-size:13px}
    .vm-member.vm-off{opacity:.45}
    .vm-member small{color:#a99a78}
    .vm-hp{height:7px;margin-top:3px;border-radius:4px;background:#400;overflow:hidden}
    .vm-hp b{display:block;height:7px;background:linear-gradient(#4be04b,#1f8a1f)}
    .vm-tabs{display:flex;gap:4px;margin-bottom:8px}.vm-tabs .vm-btn{flex:1}
    .vm-social-list{height:320px;overflow:auto}
    .vm-social-list .vm-line{cursor:default}
    .vm-social-list .vm-btn{padding:2px 7px;font-size:12px}
    .vm-dot{width:8px;height:8px;border-radius:50%;background:#555;flex:none}
    .vm-dot.vm-up{background:#3fd35a;box-shadow:0 0 6px #3fd35a}`;
    document.head.appendChild(style);
    const party = document.createElement("div");
    party.className = "vm-party";
    let partySig = "";

    function renderParty() {
        const show = !!group && SceneManager._scene instanceof Scene_Map;
        if (!show) { party.textContent = ""; partySig = ""; return; }
        const others = members().filter(([k]) => k !== myKey);
        const sig = JSON.stringify(others.map(([k, m]) => [k, m.hp, m.mhp, m.lvl, m.map, isOnline(k)])) + group.leader;
        if (sig === partySig) return;
        partySig = sig;
        const { h } = V.ui;
        party.textContent = "";
        party.append(...others.map(([k, m]) => h("div", { cls: "vm-member" + (isOnline(k) ? "" : " vm-off"), onclick: () => openSocial("group") },
            h("div", null, (group.leader === k ? "★ " : "") + m.n + " ", h("small", null, `Nv. ${m.lvl}`)),
            h("div", { cls: "vm-hp" }, h("b", { css: `width:${Math.max(0, Math.min(100, m.hp / m.mhp * 100))}%` })),
            m.map !== $gameMap.mapId() ? h("small", null, m.zone) : null)));
    }

    // ---------- Ventana social (tecla O) ----------
    let tab = "friends", search = "", here = false, directory = {}, listEl = null, socialSig = "";

    function openSocial(which) {
        if (!V.Net || !V.Net.online()) return V.ui.toast("Sin conexión: lo social no está disponible.", true);
        if (!inGame()) return V.ui.toast("Conectando...");
        if (which) tab = which;
        const w = V.ui.win("social", "Social", { width: 470, modal: false });
        socialSig = "";
        buildSocial(w);
        quiet(db("GET", "directory").then(d => { directory = d || {}; renderSocial(true); }));
        quiet(lookAround());
    }

    function buildSocial(w) {
        const { h, btn } = V.ui;
        const tabs = [["friends", "Amigos"], ["online", "Conectados"], ["group", "Grupo"]];
        const input = h("input", { cls: "vm-grow", value: search, spellcheck: false,
            placeholder: tab === "friends" ? "Buscar para añadir (nombre o #1234)" : "Buscar por nombre, clase o zona",
            oninput: () => { search = input.value.toLowerCase(); renderSocial(true); } });
        listEl = h("div", { cls: "vm-social-list" });
        w.render(
            h("div", { cls: "vm-tabs" }, tabs.map(([id, label]) =>
                btn(label, () => { tab = id; search = ""; buildSocial(w); }, { cls: "vm-btn" + (tab === id ? " vm-on" : "") }))),
            tab === "group" ? null : h("div", { cls: "vm-row" }, input,
                tab === "online" ? btn(here ? "Este mapa ✔" : "Este mapa", () => { here = !here; buildSocial(w); }) : null),
            listEl);
        renderSocial(true);
    }

    function personRow(k, p, extra) {
        const { h, btn } = V.ui;
        const on = isOnline(k), now = people[k] || p;
        const to = { key: k, uid: now.uid, label: nameOf(now) };
        const friend = friends().includes(k);
        const action = (label, title, fn) => btn(label, fn, { title });
        return h("div", { cls: "vm-line" },
            h("span", { cls: "vm-dot" + (on ? " vm-up" : "") }),
            h("div", { cls: "vm-grow" }, h("b", null, to.label), " ", h("small", null, `Nv. ${now.lvl} ${now.cls || ""}`),
                h("div", null, h("small", { css: "color:#a99a78" }, on ? now.zone : "Desconectado"))),
            extra || [
                on ? action("💬", "Susurrar", () => whisperTo(to)) : null,
                on && (!group || (isLeader() && !group.members[k])) ? action("➕", "Invitar al grupo", () => quiet(invite(to))) : null,
                action("✉", "Enviar carta", () => V.mail.open(to)),
                action(friend ? "★" : "☆", friend ? "Quitar de amigos" : "Añadir a amigos", () => {
                    if (friend) friends().splice(friends().indexOf(k), 1); else { friends().push(k); if (on) known.add(k); }
                    renderSocial(true);
                })
            ]);
    }

    function renderSocial(force) {
        if (!V.ui.get("social") || !listEl) return;
        const { h, btn } = V.ui;
        const matches = p => `${p.n}#${p.tag} ${p.cls || ""} ${p.zone || ""}`.toLowerCase().includes(search);
        const note = text => h("div", { css: "padding:14px;text-align:center;color:#a99a78" }, text);
        let rows = [], sig;
        if (tab === "friends") {
            const mine = friends().map(k => [k, people[k] || directory[k]]).filter(x => x[1])
                .sort((a, b) => isOnline(b[0]) - isOnline(a[0]) || a[1].n.localeCompare(b[1].n));
            rows = mine.filter(x => !search || matches(x[1])).map(([k, p]) => personRow(k, p));
            if (search) {
                const found = Object.entries(directory).filter(([k, p]) => k !== myKey && !friends().includes(k) && matches(p)).slice(0, 30);
                if (found.length) rows.push(note("Otros personajes"), ...found.map(([k, p]) => personRow(k, p)));
            }
            if (!rows.length) rows = [note(search ? "Nadie coincide." : "Todavía no tienes amigos. Búscalos arriba o pulsa ☆ en Conectados.")];
            sig = mine.map(([k]) => [k, isOnline(k), people[k] && people[k].zone, people[k] && people[k].lvl]);
        } else if (tab === "online") {
            const all = Object.entries(people).filter(([k]) => isOnline(k));
            const shown = all.filter(([k, p]) => k !== myKey && matches(p) && (!here || p.map === $gameMap.mapId()));
            const zones = {};
            shown.forEach(x => (zones[x[1].zone] = zones[x[1].zone] || []).push(x));
            rows = [note(`${all.length} ${all.length === 1 ? "personaje conectado (tú)" : "personajes conectados"}`)];
            for (const name of Object.keys(zones).sort()) {
                rows.push(h("div", { css: "color:#ffd36b;padding:4px" }, `${name} (${zones[name].length})`),
                    ...zones[name].map(([k, p]) => personRow(k, p)));
            }
            sig = [all.length, shown.map(([k, p]) => [k, p.zone, p.lvl, friends().includes(k)])];
        } else {
            if (!group) rows = [note("No estás en un grupo. Invita a alguien desde Amigos, Conectados o pulsando sobre su personaje.")];
            else {
                rows = members().map(([k, m]) => personRow(k, Object.assign({ cls: "" }, m), k === myKey ? [h("small", null, group.leader === k ? "★ Líder (tú)" : "Tú")] : [
                    group.leader === k ? h("small", null, "★ Líder") : null,
                    btn("💬", () => whisperTo({ key: k, uid: m.uid, label: nameOf(m) }), { title: "Susurrar" }),
                    isLeader() ? btn("★", () => quiet(promote(k)), { title: "Hacer líder" }) : null,
                    isLeader() ? btn("Echar", () => quiet(kick(k))) : null
                ]));
                rows.push(h("div", { cls: "vm-row", css: "justify-content:center;margin-top:10px" },
                    btn("Chat de grupo", () => N().prompt("Mensaje al grupo...", groupSay)),
                    btn("Abandonar grupo", () => quiet(leave()))));
            }
            sig = group && [group.leader, members().map(([k, m]) => [k, m.lvl, isOnline(k), people[k] && people[k].zone])];
        }
        const json = JSON.stringify(sig);
        if (!force && json === socialSig) return;
        socialSig = json;
        const top = listEl.scrollTop;
        listEl.textContent = "";
        listEl.append(...rows);
        listEl.scrollTop = top;
    }

    // ---------- Reloj social ----------
    const busy = {};
    const every = (name, ms, fn) => {
        const job = busy[name] || (busy[name] = { at: 0, running: false });
        if (job.running || Date.now() - job.at < ms) return;
        job.running = true;
        job.at = Date.now();
        quiet(fn()).then(() => { job.running = false; });
    };

    setInterval(() => {
        if (!V.Net) return;
        if (!inGame()) {
            // Al salir al selector de personajes se deja de aparecer conectado
            if (myKey && V.Net.online() && !(SceneManager._scene instanceof Scene_Map)) {
                quiet(db("DELETE", `presence/${myKey}`));
                myKey = "";
                group = null;
                renderParty();
            }
            return;
        }
        if (myKey !== key()) {
            myKey = key();
            group = null;
            known = new Set();
            firstLook = true;
            lastPresence = "";
            groupSince = 0;
            for (const k in busy) busy[k].at = 0;
        }
        every("presence", 1000, beatPresence);
        every("people", V.ui.get("social") ? 3000 : 6000, lookAround);
        every("inbox", 1200, readInbox);
        every("group", 1000, async () => { if (gid()) { await beatMember(); await readGroup(); } });
        renderParty();
    }, 250);

    window.addEventListener("beforeunload", () => {
        if (myKey && V.Net && V.Net.online()) quiet(N().db("DELETE", `presence/${myKey}`, undefined, true));
    });

    window.addEventListener("keydown", e => {
        if (!(V.keys ? V.keys.matches(e, "social") : e.code === "KeyO") || e.ctrlKey || e.altKey || e.repeat) return;
        if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
        if (!(SceneManager._scene instanceof Scene_Map) || $gameMessage.isBusy()) return;
        const open = V.ui.get("social");
        if (open) open.close(); else openSocial();
    });

    const _mapStart = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _mapStart.call(this);

    };

    Object.assign(V.social, { open: openSocial, invite, leave, kick, whisper, partyEl: party });

    const personOf = (uid, p) => ({ key: `${uid}_${p.cid}`, uid, label: `${p.name}#${tagOf(`${uid}_${p.cid}`)}` });
    V.playerActions = [
        { label: "Susurrar", run: (uid, p) => whisperTo(personOf(uid, p)) },
        { label: "Invitar a grupo", run: (uid, p) => quiet(invite(personOf(uid, p))) },
        { label: "Comerciar", run: (uid, p) => start(uid, p.name) },
        { label: "Enviar carta", run: (uid, p) => p.cid && V.mail.open(personOf(uid, p)) },
        { label: "Añadir amigo", run: (uid, p) => {
            const k = `${uid}_${p.cid}`;
            if (p.cid && !friends().includes(k)) { friends().push(k); known.add(k); }
            V.ui.toast(`${p.name} añadido a amigos (tecla O).`);
        } }
    ];
})();
