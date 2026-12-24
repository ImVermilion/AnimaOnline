/*:
 * @target MZ
 * @plugindesc (v3.0) Tienda con venta por arrastre y recompra.
 * @author Vermilion Games (ImVermilion)
 * @base Vermilion_AzerothBags
 *
 * @command openShop
 * @text Abrir Tienda Azeroth
 * @desc Abre la ventana de tienda visual avanzada.
 *
 * @arg shopId
 * @text ID de la Tienda
 * @desc Identificador único para guardar el dinero de este mercader (Ej: tendero_1).
 * @type string
 * @default mercader_1
 *
 * @arg shopName
 * @text Nombre de la Tienda
 * @desc Título que aparecerá en la parte superior.
 * @type string
 * @default Mercader
 *
 * @arg vendorFunds
 * @text Dinero del Vendedor (Cobre)
 * @desc Cantidad de fondos iniciales que tiene (Si usas Oro base, pon oro. Si usas objetos, pon en Cobre).
 * @type number
 * @default 50000
 *
 * @arg useItemCurrency
 * @text Usar Moneda de Objetos
 * @desc True: Usa 3 Monedas (Oro/Plata/Cobre). False: Usa oro estándar de RPG Maker.
 * @type boolean
 * @default true
 *
 * @arg sellMultiplier
 * @text Multiplicador de Venta
 * @desc Cuánto paga por tus objetos (0.50 = 50% de valor en rojo. 1.50 = 150% en verde).
 * @type number
 * @decimals 2
 * @default 0.50
 *
 * @arg goods
 * @text Inventario de la Tienda
 * @desc Selecciona qué quieres vender.
 * @type struct<ShopGood>[]
 * @default []
 *
 * @help
 * ============================================================================
 * VERMILION AZEROTH SHOP (v2.0)
 * ============================================================================
 * Se ha rediseñado por completo la interfaz para ofrecer una experiencia MMO.
 * 
 * CARACTERÍSTICAS:
 * - Panel de información inferior al hacer Hover.
 * - Fondos de vendedor persistentes (Guarda partida y recordará su dinero).
 * - Código de colores para saber si el vendedor paga bien o mal.
 * - Protección contra pérdida de objetos al arrastrar.
 */

/*~struct~ShopGood:
 * @param item
 * @text Objeto
 * @type item
 * @default 0
 * @param weapon
 * @text Arma
 * @type weapon
 * @default 0
 * @param armor
 * @text Armadura
 * @type armor
 * @default 0
 */

(() => {
    "use strict";
    const V = window.Vermilion;

    function open(id, name, goods, useItems, mult, startFunds) {
        const funds = $gameSystem._azerothShopFunds || ($gameSystem._azerothShopFunds = {});
        if (funds[id] === undefined) funds[id] = startFunds;
        const wallet = useItems ? V.money : {
            total: () => $gameParty.gold(),
            add: v => $gameParty.gainGold(v),
            pay: v => $gameParty.gold() >= v && ($gameParty.loseGold(v), true)
        };
        const price = item => useItems ? V.data.price(item) : item.price;
        const back = [];
        let tab = 0;
        const w = V.ui.win("shop", name, { width: 380, css: "left:35%;top:45%;transform:translate(-50%,-50%);",
            onClose: () => { V.ui.target = null; } });

        const buy = async (item, max, done) => {
            const unit = price(item);
            max = Math.min(max, V.data.room(item));
            if (max < 1) return V.ui.toast("No puedes llevar más de ese objeto.", true);
            const n = max > 1 ? await V.ui.number(`¿Cuántos ${item.name}?`, max) : 1;
            if (!n || !await V.ui.confirm(V.ui.h("span", null, `Comprar ${n} × ${item.name} por `, V.ui.money(unit * n)), "Comprar")) return;
            if (!$gameParty.hasWoWSpaceFor(item)) return V.ui.toast("Bolsas llenas.", true);
            if (!wallet.pay(unit * n)) return V.ui.toast("No tienes suficiente dinero.", true);
            $gameParty.gainItem(item, n);
            funds[id] += unit * n;
            SoundManager.playShop();
            if (done) done(n);
            render();
        };
        const sell = async (slotIndex, item, amount) => {
            if (!V.data.tradable(item)) return V.ui.toast("Ese objeto no se puede vender.", true);
            const unit = Math.floor(price(item) * mult);
            if (unit <= 0) return V.ui.toast("No vale nada.", true);
            const n = amount > 1 ? await V.ui.number(`¿Cuántos ${item.name} vendes?`, amount) : 1;
            if (!n || !await V.ui.confirm(V.ui.h("span", null, `Vender ${n} × ${item.name} por `, V.ui.money(unit * n)), "Vender")) return;
            if (funds[id] < unit * n) return V.ui.toast("El mercader no tiene fondos suficientes.", true);
            if ($gameParty.numItems(item) < n) return;
            $gameParty.loseItem(item, n);
            wallet.add(unit * n);
            funds[id] -= unit * n;
            back.unshift({ item, n, unit });
            back.length = Math.min(back.length, 12);
            SoundManager.playShop();
            render();
        };

        function render() {
            const { h, btn, slot, money } = V.ui;
            const row = (item, n, unit, action) => h("div", { cls: "vm-line" }, slot(item, n, { click: action }),
                h("span", { cls: "vm-grow", onclick: action }, item.name), money(unit));
            const list = tab === 0
                ? goods.map(g => V.data.item(g.type, g.id)).filter(Boolean)
                    .map(item => row(item, 1, price(item), () => buy(item, DataManager.isItem(item) ? 99 : 1)))
                : back.map(b => row(b.item, b.n, price(b.item), () => buy(b.item, b.n, n => {
                    b.n -= n;
                    if (!b.n) back.splice(back.indexOf(b), 1);
                })));
            const tabs = ["Comprar", "Recompra"].map((t, i) => btn(t, () => { tab = i; render(); }, { cls: "vm-btn" + (tab === i ? " vm-on" : "") }));
            w.render(h("div", { cls: "vm-row" }, tabs, h("span", { cls: "vm-grow", css: "text-align:right" }, "Fondos: ", money(funds[id]))),
                h("div", { css: "max-height:300px;overflow:auto" }, list.length ? list : "Nada por aquí."),
                h("div", { cls: "vm-row", css: `color:${mult < 1 ? "#ff8a7a" : "#7fe07f"}` },
                    `Arrastra o haz click en tu mochila para vender (paga ${Math.round(mult * 100)}%)`),
                h("div", { cls: "vm-row" }, "Tienes: ", money(wallet.total())));
        }
        w.body._drop = p => p.kind === "bag" && (sell(p.index, p.item, p.amount), true);
        V.ui.target = sell;
        render();
        V.bags.open();
    }

    PluginManager.registerCommand("Vermilion_AzerothShop", "openShop", args => {
        let goods = [];
        try {
            goods = JSON.parse(args.goods || "[]").map(s => JSON.parse(s)).map(o =>
                Number(o.item) > 0 ? { type: "item", id: Number(o.item) } :
                Number(o.weapon) > 0 ? { type: "weapon", id: Number(o.weapon) } : { type: "armor", id: Number(o.armor) });
        } catch (e) { console.error(e); }
        open(args.shopId || "mercader_1", args.shopName || "Mercader", goods, args.useItemCurrency === "true",
            Number(args.sellMultiplier || 0.5), Number(args.vendorFunds || 50000));
    });
})();
