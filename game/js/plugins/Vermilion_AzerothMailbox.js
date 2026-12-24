/*:
 * @target MZ
 * @plugindesc (v4.0) Correo estilo WoW, local y entre jugadores.
 * @author Vermilion Games (ImVermilion)
 * @base Vermilion_AzerothBags
 * @orderAfter Vermilion_AzerothBags
 * @orderAfter Vermilion_AzerothAuctionHouse
 *
 * @param useDateSystem
 * @text Mostrar Fecha en Cartas
 * @desc Activa o desactiva la visualización de la fecha de envío en el pergamino.
 * @type boolean
 * @default true
 *
 * @param dateVariable
 * @text Variable de Día
 * @desc El ID de la variable de tu juego que cuenta el paso de los días.
 * @type variable
 * @default 1
 *
 * @param yearVariable
 * @text Variable de Año
 * @desc El ID de la variable de tu juego que cuenta los años.
 * @type variable
 * @default 2
 *
 * @param delay
 * @text Entrega de paquetes (min)
 * @desc Minutos que tarda en llegar un envío con objetos o dinero entre jugadores.
 * @type number
 * @default 60
 *
 * @param postage
 * @text Franqueo por adjunto (cobre)
 * @type number
 * @default 30
 *
 * @command openMailbox
 * @text Abrir Buzón
 * @desc Abre la interfaz principal del buzón.
 *
 * @command sendMail
 * @text Enviar Carta (NPC)
 * @desc Programa el envío de una carta al jugador.
 *
 * @arg sender
 * @text Remitente
 * @type string
 * @default Jefe de Correos
 *
 * @arg subject
 * @text Asunto
 * @type string
 * @default Paquete importante
 *
 * @arg text
 * @text Mensaje
 * @type multiline_string
 * @default Saludos. Te envío esto.
 *
 * @arg money
 * @text Dinero Adjunto (Cobre)
 * @type number
 * @default 0
 *
 * @arg itemType
 * @text Tipo de Objeto Adjunto
 * @type select
 * @option Ninguno
 * @value none
 * @option Objeto
 * @value item
 * @option Arma
 * @value weapon
 * @option Armadura
 * @value armor
 * @default none
 *
 * @arg itemId
 * @text ID del Objeto
 * @type number
 * @default 1
 *
 * @arg itemQty
 * @text Cantidad del Objeto
 * @type number
 * @default 1
 */

(() => {
    "use strict";
    const V = window.Vermilion;
    const P = PluginManager.parameters("Vermilion_AzerothMailbox");
    const DELAY = Number(P.delay ?? 60) * 60000, POSTAGE = Number(P.postage ?? 30), MONTH = 30 * 864e5;

    const box = () => $gameSystem._azerothMailbox || ($gameSystem._azerothMailbox = []);
    const date = t => typeof t === "number" ? new Date(t).toLocaleDateString() : "";
    const online = () => !!(V.Net && V.Net.online && V.Net.online() && V.social);

    function add(mail) {
        box().unshift(Object.assign({ id: Date.now() + Math.random(), money: 0, attachments: [], text: "", time: Date.now(), isRead: false }, mail));
        V.ui.toast("Tienes correo nuevo.");
    }
    V.onBagOverflow = (item, qty) => add({ sender: "El Postmaster", subject: "Objeto recuperado",
        text: "Tus bolsas estaban llenas. Te lo guardo hasta que tengas sitio.",
        attachments: [{ type: V.data.type(item), id: item.id, qty }] });

    let fetching = false;
    async function fetchMail() {
        if (fetching || !online() || !(SceneManager._scene instanceof Scene_Map)) return;
        fetching = true;
        try {
            const key = V.social.key(), incoming = await V.Net.db("GET", `mail/${key}`) || {};
            let got = false;
            for (const [id, m] of Object.entries(incoming)) {
                if (m.deliver > V.Net.now() || V.social.key() !== key) continue;
                await V.Net.db("DELETE", `mail/${key}/${id}`); // primero se borra: así nunca se duplica
                if (V.Net.now() - m.deliver > MONTH && m.fromKey && !m.returned) {
                    await V.Net.db("POST", `mail/${m.fromKey}`, Object.assign({}, m,
                        { fromUid: V.Net.uid(), fromKey: key, returned: true, subject: "Devuelto: " + m.subject, deliver: V.Net.now() }));
                    continue;
                }
                add({ sender: m.from, fromKey: m.fromKey, subject: m.subject, text: m.text || "", money: m.money || 0,
                    attachments: m.items || [], time: m.deliver });
                got = true;
            }
            if (got) { V.Net.save(); render(); }
        } catch (e) {
            console.warn("[Correo]", e.message);
        } finally {
            fetching = false;
        }
    }
    setInterval(fetchMail, 20000);

    // Envía a otro jugador. Lanza error si no llega al servidor.
    async function deliver(toKey, mail) {
        const loaded = mail.money > 0 || (mail.items || []).length;
        await V.Net.db("POST", `mail/${toKey}`, Object.assign({
            fromUid: V.Net.uid(), fromKey: V.social.key(), from: V.social.label()
        }, mail, { deliver: V.Net.now() + (mail.instant || !loaded ? 0 : DELAY) }));
    }

    // ---------- Ventana ----------
    let tab = 0, selected = null, draft = null;
    const fresh = to => ({ to: to || null, subject: "", text: "", items: [], money: V.ui.moneyInput() });

    function take(mail) {
        const items = mail.attachments.map(a => [V.data.item(a.type, a.id), a.qty]).filter(x => x[0]);
        const newSlots = items.filter(([i]) => !$gameParty._wowSlots.some(s => s && s.type === V.data.type(i) && s.id === i.id)).length;
        if (items.some(([i, n]) => V.data.room(i) < n) || newSlots > $gameParty._wowSlots.filter(s => !s).length) return V.ui.toast("¡Bolsas llenas! Libera espacio.", true);
        items.forEach(([i, n]) => $gameParty.gainItem(i, n));
        if (mail.money) V.money.add(mail.money);
        mail.money = 0;
        mail.attachments = [];
        SoundManager.playShop();
        if (V.Net && V.Net.save) V.Net.save();
        render();
    }

    async function send() {
        const d = draft, money = d.money.value(), cost = POSTAGE * Math.max(1, d.items.length);
        if (!online()) return V.ui.toast("Necesitas conexión para enviar cartas.", true);
        if (!d.to) return V.ui.toast("Elige un destinatario.", true);
        if (d.items.some(a => $gameParty.numItems(V.data.item(a.type, a.id)) < a.qty)) return V.ui.toast("Ya no tienes esos objetos.", true);
        if (V.money.total() < money + cost) return V.ui.toast("No tienes suficiente dinero.", true);
        if (d.sending) return;
        d.sending = true;
        V.money.pay(money + cost);
        d.items.forEach(a => $gameParty.loseItem(V.data.item(a.type, a.id), a.qty));
        try {
            await deliver(d.to.key, { subject: d.subject || "(sin asunto)", text: d.text.slice(0, 500), money, items: d.items });
            V.ui.toast(`Enviado a ${d.to.label}.`);
            V.Net.save();
            draft = fresh();
        } catch (e) {
            V.money.add(money + cost);
            d.items.forEach(a => $gameParty.gainItem(V.data.item(a.type, a.id), a.qty));
            d.sending = false;
            V.ui.toast("No se pudo enviar.", true);
        }
        render();
    }

    async function attach(index, item, amount) {
        if (tab !== 1) return;
        if (!V.data.tradable(item)) return V.ui.toast("Ese objeto no se puede enviar.", true);
        if (draft.items.length >= 12 || draft.items.some(a => a.type === V.data.type(item) && a.id === item.id)) return;
        const n = amount > 1 ? await V.ui.number(`¿Cuántos ${item.name}?`, amount) : 1;
        if (n) draft.items.push({ type: V.data.type(item), id: item.id, qty: n });
        render();
    }

    function render() {
        const w = V.ui.get("mail");
        if (!w) return;
        const { h, btn, slot, money } = V.ui;
        const tabs = h("div", { cls: "vm-row" }, ["Entrada", "Enviar"].map((t, i) =>
            btn(t, () => { tab = i; selected = null; render(); }, { cls: "vm-btn" + (tab === i ? " vm-on" : "") })));
        if (tab === 1) {
            const d = draft;
            const to = btn(d.to ? d.to.label : "Elegir destinatario...", async () => {
                if (!online()) return V.ui.toast("Necesitas conexión.", true);
                const who = await V.social.pick();
                if (who) d.to = who;
                render();
            });
            const subject = h("input", { placeholder: "Asunto", value: d.subject, maxLength: 60, oninput: () => d.subject = subject.value });
            const text = h("textarea", { placeholder: "Mensaje", value: d.text, rows: 4, maxLength: 500, oninput: () => d.text = text.value });
            const cells = Array.from({ length: 12 }, (_, i) => {
                const a = d.items[i];
                return slot(a && V.data.item(a.type, a.id), a && a.qty, {
                    click: () => { d.items.splice(i, 1); render(); },
                    drop: p => p.kind === "bag" && (attach(p.index, p.item, p.amount), true)
                });
            });
            w.render(tabs, h("div", { cls: "vm-row" }, "Para:", to), h("div", { cls: "vm-row" }, subject), text,
                h("div", { cls: "vm-grid", css: "--c:6;margin:8px 0" }, cells),
                h("div", { cls: "vm-row" }, "Dinero:", d.money.el),
                h("div", { cls: "vm-row" }, "Franqueo: ", money(POSTAGE * Math.max(1, d.items.length)), h("span", { cls: "vm-grow" }), btn("Enviar", send)));
            return;
        }
        const list = box().map(m => h("div", { cls: "vm-line" + (selected === m ? " vm-on" : ""), onclick: () => { selected = m; m.isRead = true; render(); } },
            h("div", { cls: "vm-grow" }, h("div", { css: m.isRead ? "color:#8a8378" : "color:#fff" }, m.subject),
                h("div", { css: "color:#c9a96a;font-size:12px" }, m.sender)), h("span", { css: "font-size:12px;color:#8a8378" }, date(m.time))));
        const m = box().includes(selected) ? selected : null;
        const detail = m && h("div", { css: "background:#e9d8a6;color:#2b1c10;border-radius:6px;padding:10px;margin-top:8px" },
            h("b", null, m.subject), h("div", null, "De: " + m.sender),
            h("div", { css: "white-space:pre-wrap;margin:8px 0" }, m.text.replace(/\\n/g, "\n")),
            h("div", { cls: "vm-row" }, m.attachments.map(a => slot(V.data.item(a.type, a.id), a.qty)), m.money ? money(m.money) : null),
            h("div", { cls: "vm-row" },
                (m.money || m.attachments.length) ? btn("Recoger", () => take(m)) : null,
                m.fromKey && (m.money || m.attachments.length) ? btn("Devolver", async () => {
                    if (!online()) return V.ui.toast("Necesitas conexión.", true);
                    box().splice(box().indexOf(m), 1);
                    render();
                    try {
                        await deliver(m.fromKey, { subject: "Devuelto: " + m.subject, money: m.money, items: m.attachments, instant: true });
                        V.Net.save();
                    } catch (e) { box().unshift(m); render(); }
                }) : null,
                btn("Borrar", async () => {
                    if ((m.money || m.attachments.length) && !await V.ui.confirm("Tiene adjuntos. ¿Borrar igualmente?", "Borrar")) return;
                    box().splice(box().indexOf(m), 1);
                    render();
                })));
        w.render(tabs, h("div", { css: "max-height:220px;overflow:auto" }, list.length ? list : "No hay correo."), detail);
    }

    function open(to) {
        tab = to ? 1 : 0;
        selected = null;
        draft = fresh(to);
        const w = V.ui.win("mail", "Buzón", { width: 420, css: "left:35%;top:45%;transform:translate(-50%,-50%);",
            onClose: () => { V.ui.target = null; } });
        w.body._drop = p => p.kind === "bag" && tab === 1 && (attach(p.index, p.item, p.amount), true);
        V.ui.target = attach;
        render();
        V.bags.open();
        fetchMail();
    }
    V.mail = { open, add, deliver };

    PluginManager.registerCommand("Vermilion_AzerothMailbox", "openMailbox", () => open());
    PluginManager.registerCommand("Vermilion_AzerothMailbox", "sendMail", args => {
        const item = args.itemType !== "none" && V.data.item(args.itemType, Number(args.itemId || 1));
        add({ sender: args.sender, subject: args.subject, text: args.text, money: Number(args.money || 0),
            attachments: item ? [{ type: args.itemType, id: item.id, qty: Number(args.itemQty || 1) }] : [] });
    });
})();
