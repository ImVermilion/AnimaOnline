/*:
 * @target MZ
 * @plugindesc (v12.0) Subasta compartida entre jugadores, en tiempo real.
 * @author Vermilion Games (ImVermilion)
 *
 * @command openAH
 * @text Abrir Casa de Subastas
 * @desc Abre la interfaz avanzada de la Casa de Subastas.
 *
 * @command addAuction
 * @text Añadir Subasta Manual
 * @desc Añade un objeto específico a la Casa de Subastas mediante un evento.
 *
 * @arg itemType
 * @text Tipo de Objeto
 * @type select
 * @option Objeto
 * @value item
 * @option Arma
 * @value weapon
 * @option Armadura
 * @value armor
 * @default item
 *
 * @arg itemId
 * @text ID del Objeto
 * @type number
 * @default 1
 *
 * @arg seller
 * @text Nombre del Vendedor
 * @type string
 * @default Evento
 *
 * @arg price
 * @text Precio Unitario (Cobre)
 * @type number
 * @default 100
 *
 * @arg qty
 * @text Cantidad
 * @type number
 * @default 1
 *
 * @arg timeLeft
 * @text Duración (1=12h, 2=24h, 3=48h)
 * @type number
 * @default 3
 *
 * @param minNpcAuctions
 * @text Subastas Mínimas NPC
 * @desc Cantidad mínima de objetos generados en la Casa de Subastas.
 * @type number
 * @default 15
 *
 * @param maxNpcAuctions
 * @text Subastas Máximas NPC
 * @desc Cantidad máxima de objetos generados en la Casa de Subastas.
 * @type number
 * @default 35
 *
 * @param npcNames
 * @text Nombres de NPCs
 * @desc Lista de nombres para los vendedores separados por comas.
 * @type string
 * @default Arthas, Thrall, Jaina, Sylvanas, Illidan, Kaelthas, Rexxar, Uther, Varian
 *
 * @param ahPool
 * @text Pool de Objetos (NPC)
 * @desc Objetos que pueden aparecer aleatoriamente en la Casa de Subastas.
 * @type struct<AHPool>[]
 * @default []
 *
 * @help
 * ============================================================================
 * VERMILION AZEROTH AUCTION HOUSE (v11.1 - MMO Economy Edition)
 * ============================================================================
 * * ETIQUETAS DE NOTAS PARA OBJETOS:
 * <Category: Llaves>  -> Agrupa el objeto en una categoría.
 * <MaxAH: 5>          -> Límite máximo de unidades por stack (NPCs).
 * (Armas y Armaduras siempre se generarán de 1 en 1).
 */

/*~struct~AHPool:
 * @param item
 * @type item
 * @default 0
 * @param weapon
 * @type weapon
 * @default 0
 * @param armor
 * @type armor
 * @default 0
 * @param weight
 * @type number
 * @default 100
 */

(() => {
    "use strict";
    const V = window.Vermilion;
    const P = PluginManager.parameters("Vermilion_AzerothAuctionHouse");
    const MIN = Number(P.minNpcAuctions || 15), MAX = Number(P.maxNpcAuctions || 35);
    const NAMES = String(P.npcNames || "Vendedor").split(",").map(s => s.trim());
    const HOUR = 36e5, TIMES = [12, 24, 48];
    let POOL = [];
    try {
        POOL = JSON.parse(P.ahPool || "[]").map(s => JSON.parse(s)).map(o => ({ weight: Number(o.weight) || 100,
            type: Number(o.item) > 0 ? "item" : Number(o.weapon) > 0 ? "weapon" : "armor", id: Number(o.item) || Number(o.weapon) || Number(o.armor) }));
    } catch (e) {}

    const online = () => !!(V.Net && V.Net.online && V.Net.online() && V.social);
    const now = () => online() ? V.Net.now() : Date.now();
    const rand = n => Math.floor(Math.random() * n);
    let remote = {};

    function data() {
        const ah = $gameSystem._azerothAH || ($gameSystem._azerothAH = {});
        ah.npc = ah.npc || [];
        ah.local = ah.local || [];
        // Partidas de la versión anterior: se devuelve todo por correo
        (ah.playerAuctions || []).splice(0).forEach(a => giveBack(a.itemData.type, a.itemData.id, a.qty || 1, "Subasta devuelta"));
        (ah.mailbox || []).splice(0).forEach(m => m.type === "money" ? pay(m.amount, m.name) :
            giveBack(m.itemData.type, m.itemData.id, m.qty || 1, m.info));
        return ah;
    }
    const giveBack = (type, id, qty, subject) => V.mail.add({ sender: "Casa de Subastas", subject, attachments: [{ type, id, qty }] });
    const pay = (money, name) => V.mail.add({ sender: "Casa de Subastas", subject: "Vendido: " + name, money });

    function refreshNpc() {
        const ah = data();
        ah.npc = ah.npc.filter(a => a.exp > Date.now());
        if (ah.npc.length >= MIN || !POOL.length) return;
        const target = MIN + rand(MAX - MIN + 1), total = POOL.reduce((n, p) => n + p.weight, 0);
        while (ah.npc.length < target) {
            let roll = Math.random() * total;
            const p = POOL.find(x => (roll -= x.weight) <= 0) || POOL[0];
            const item = V.data.item(p.type, p.id);
            if (!item) break;
            ah.npc.push({ npc: true, id: "n" + Date.now() + rand(1e6), seller: NAMES[rand(NAMES.length)], t: p.type, item: p.id,
                q: p.type === "item" ? 1 + rand(Math.min(5, Number(item.meta.MaxAH || 20))) : 1,
                price: Math.max(1, Math.floor(V.data.price(item) * (0.8 + Math.random() * 0.7))), exp: Date.now() + TIMES[rand(3)] * HOUR });
        }
    }

    // Subastas hechas sin conexión: se resuelven al caducar, como antes
    function settleLocal() {
        const ah = data();
        ah.local = ah.local.filter(a => {
            if (a.exp > Date.now()) return true;
            const item = V.data.item(a.t, a.item), ratio = a.price / Math.max(1, V.data.price(item));
            const chance = ratio <= 0.6 ? 1 : ratio <= 0.9 ? 0.8 : ratio <= 1.2 ? 0.4 : ratio <= 1.5 ? 0.2 : 0.05;
            if (Math.random() < chance) pay(Math.floor(a.price * a.q * 0.95), item.name);
            else giveBack(a.t, a.item, a.q, "Subasta caducada");
            return false;
        });
    }

    // Reserva atómica: las reglas solo dejan que el primero escriba "buyer"
    const claim = id => V.Net.db("PUT", `ah/${id}/buyer`, { u: V.Net.uid() });

    async function pull() {
        if (!online()) { remote = {}; return; }
        remote = await V.Net.db("GET", "ah") || {};
        for (const [id, a] of Object.entries(remote)) {
            if (a.key !== V.social.key() || a.buyer || a.exp > now()) continue;
            try {
                await claim(id);
                await V.Net.db("DELETE", `ah/${id}`);
                giveBack(a.t, a.item, a.q, "Subasta caducada");
                delete remote[id];
                V.Net.save();
            } catch (e) {}
        }
    }

    let tab = 0, search = "", form = null, busy = false;
    function auctions() {
        const ah = data(), shared = Object.entries(remote).filter(([, a]) => !a.buyer && a.exp > now())
            .map(([id, a]) => Object.assign({ id, shared: true }, a));
        const me = online() ? V.social.key() : "";
        return shared.concat(ah.local, ah.npc).map(a => Object.assign(a, { own: !a.npc && (!a.shared || a.key === me) }));
    }

    async function buy(a, haggle) {
        const item = V.data.item(a.t, a.item), total = Math.floor(a.price * a.q * (haggle ? 0.8 : 1));
        if (busy || !await V.ui.confirm(V.ui.h("span", null, `${haggle ? "Ofrecer" : "Comprar"} ${a.q} × ${item.name} por `, V.ui.money(total)))) return;
        if (V.money.total() < total) return V.ui.toast("No tienes suficiente dinero.", true);
        busy = true;
        try {
            if (a.npc) {
                const ah = data(), i = ah.npc.findIndex(x => x.id === a.id);
                if (i < 0) return;
                ah.npc.splice(i, 1);
                if (haggle && Math.random() < 0.5) return V.ui.toast("El vendedor se ha ofendido y retira la subasta.", true);
            } else {
                await claim(a.id);
                await V.mail.deliver(a.key, { subject: "Vendido: " + item.name, money: Math.floor(total * 0.95),
                    from: "Casa de Subastas", fromKey: null, instant: true });
                await V.Net.db("DELETE", `ah/${a.id}`);
                delete remote[a.id];
            }
            V.money.pay(total);
            giveBack(a.t, a.item, a.q, "Compra: " + item.name);
            SoundManager.playShop();
            if (V.Net && V.Net.save) V.Net.save();
        } catch (e) {
            V.ui.toast("Esa subasta ya no está disponible.", true);
        } finally {
            busy = false;
            render();
        }
    }

    async function cancel(a) {
        if (busy || !await V.ui.confirm("¿Cancelar la subasta? No se devuelve la fianza.")) return;
        busy = true;
        try {
            if (a.shared) {
                await claim(a.id);
                await V.Net.db("DELETE", `ah/${a.id}`);
                delete remote[a.id];
            } else {
                const list = data().local, i = list.findIndex(x => x.id === a.id);
                if (i < 0) return;
                list.splice(i, 1);
            }
            giveBack(a.t, a.item, a.q, "Subasta cancelada");
        } catch (e) {
            V.ui.toast("Ya se había vendido.", true);
        } finally {
            busy = false;
            render();
        }
    }

    async function choose(index, item, amount) {
        if (!V.data.tradable(item)) return V.ui.toast("Ese objeto no se puede subastar.", true);
        tab = 1;
        form = { item, max: $gameParty.numItems(item), qty: amount, price: V.ui.moneyInput(Math.max(1, V.data.price(item))), hours: 24 };
        render();
    }

    async function publish() {
        const f = form, price = f.price.value(), qty = Math.floor(Number(f.qty));
        if (busy) return;
        if (!(qty >= 1 && qty <= $gameParty.numItems(f.item)) || price < 1) return V.ui.toast("Revisa la cantidad y el precio.", true);
        const deposit = Math.max(1, Math.floor(V.data.price(f.item) * qty * 0.05));
        if (V.money.total() < deposit) return V.ui.toast("No tienes dinero para la fianza.", true);
        busy = true;
        V.money.pay(deposit);
        $gameParty.loseItem(f.item, qty);
        const a = { t: V.data.type(f.item), item: f.item.id, q: qty, price, exp: now() + f.hours * HOUR };
        try {
            if (online()) await V.Net.db("POST", "ah", Object.assign(a, { uid: V.Net.uid(), key: V.social.key(), seller: V.social.label() }));
            else data().local.push(Object.assign(a, { id: "l" + Date.now(), seller: $gameParty.leader().name() }));
            form = null;
            SoundManager.playShop();
            V.Net && V.Net.save && V.Net.save();
            await pull();
        } catch (e) {
            V.money.add(deposit);
            $gameParty.gainItem(f.item, qty);
            V.ui.toast("No se pudo publicar.", true);
        } finally {
            busy = false;
            render();
        }
    }

    const left = a => { const m = Math.max(0, (a.exp - now()) / 60000); return m > 60 ? Math.floor(m / 60) + " h" : Math.ceil(m) + " min"; };

    function render() {
        const w = V.ui.get("ah");
        if (!w) return;
        const { h, btn, slot, money } = V.ui;
        const tabs = h("div", { cls: "vm-row" }, ["Comprar", "Vender", "Mis subastas"].map((t, i) =>
            btn(t, () => { tab = i; render(); }, { cls: "vm-btn" + (tab === i ? " vm-on" : "") })),
            h("span", { cls: "vm-grow", css: "text-align:right" }, money(V.money.total())));
        if (tab === 1) {
            if (!form) return w.render(tabs, h("div", { css: "padding:20px;text-align:center" }, "Haz click o arrastra aquí un objeto de tu mochila."));
            const f = form;
            const qty = h("input", { type: "number", min: 1, max: f.max, value: f.qty, css: "width:70px", oninput: () => f.qty = qty.value });
            const hours = h("select", { onchange: () => f.hours = Number(hours.value) }, TIMES.map(t => h("option", { value: t }, t + " horas")));
            hours.value = f.hours;
            return w.render(tabs, h("div", { cls: "vm-row" }, slot(f.item, 1), f.item.name), h("div", { cls: "vm-row" }, "Cantidad:", qty),
                h("div", { cls: "vm-row" }, "Precio por unidad:", f.price.el), h("div", { cls: "vm-row" }, "Duración:", hours),
                h("div", { cls: "vm-row" }, "Fianza: 5% del valor. Comisión de venta: 5%.", h("span", { cls: "vm-grow" }), btn("Publicar", publish)));
        }
        const box = h("div", { css: "height:380px;overflow:auto" });
        const fill = () => {
            const rows = auctions().filter(a => V.data.item(a.t, a.item) && (tab === 2 ? a.own : true) &&
                V.data.item(a.t, a.item).name.toLowerCase().includes(search))
                .sort((a, b) => V.data.item(a.t, a.item).name.localeCompare(V.data.item(b.t, b.item).name) || a.price - b.price);
            box.textContent = "";
            box.append(...rows.map(a => {
                const item = V.data.item(a.t, a.item);
                return h("div", { cls: "vm-line" }, slot(item, a.q),
                    h("div", { cls: "vm-grow" }, h("div", null, item.name), h("div", { css: "font-size:12px;color:#c9a96a" }, `${a.seller} · ${left(a)}`)),
                    money(a.price * a.q),
                    a.own ? btn("Cancelar", () => cancel(a)) : [btn("Comprar", () => buy(a)), a.npc ? btn("Regatear", () => buy(a, true)) : null]);
            }));
            if (!rows.length) box.textContent = "No hay subastas.";
        };
        const input = h("input", { cls: "vm-grow", placeholder: "Buscar...", value: search, oninput: () => { search = input.value.toLowerCase(); fill(); } });
        const top = box.scrollTop;
        fill();
        w.render(tabs, h("div", { cls: "vm-row" }, input), online() ? null : h("div", { css: "color:#ff8a7a" }, "Sin conexión: solo mercaderes y tus subastas locales."), box);
        box.scrollTop = top;
    }

    function open() {
        refreshNpc();
        settleLocal();
        tab = 0;
        form = null;
        search = "";
        // Repinta solo si cambian las subastas, para no molestar al escribir
        let last = "";
        const timer = setInterval(async () => {
            try { await pull(); } catch (e) { return; }
            const sig = JSON.stringify(remote);
            if (sig !== last && tab !== 1) { last = sig; render(); }
        }, 5000);
        const w = V.ui.win("ah", "Casa de Subastas", { width: 520, onClose: () => { V.ui.target = null; clearInterval(timer); },
            css: "left:38%;top:45%;transform:translate(-50%,-50%);" });
        w.body._drop = p => p.kind === "bag" && (choose(p.index, p.item, p.amount), true);
        V.ui.target = choose;
        render();
        V.bags.open();
        pull().then(render).catch(e => console.warn("[AH]", e.message));
    }

    PluginManager.registerCommand("Vermilion_AzerothAuctionHouse", "openAH", open);
    PluginManager.registerCommand("Vermilion_AzerothAuctionHouse", "addAuction", args => {
        const item = V.data.item(args.itemType, Number(args.itemId || 1));
        if (item) data().npc.push({ npc: true, id: "n" + Date.now() + rand(1e6), seller: args.seller || "Evento", t: args.itemType, item: item.id,
            q: Number(args.qty || 1), price: Number(args.price || 100), exp: Date.now() + TIMES[Number(args.timeLeft || 3) - 1] * HOUR });
    });
})();
