/*:
 * @target MZ
 * @plugindesc (v2.0) Contenedores con botín persistente.
 * @author Vermilion Games (ImVermilion)
 * @base Vermilion_AzerothBags
 * 
 * @command openContainer
 * @text Abrir Contenedor
 * @desc Abre una ventana de loot persistente.
 * 
 * @arg containerId
 * @text ID del Contenedor
 * @desc Un identificador único (ej: cofre_casa_1). ¡No lo repitas!
 * @type string
 * 
 * @arg containerName
 * @text Nombre a Mostrar
 * @desc Nombre que aparecerá en la ventana.
 * @type string
 * @default Contenedor
 *
 * @arg slots
 * @text Capacidad (Huecos)
 * @desc Cantidad de casillas del contenedor.
 * @type number
 * @default 8
 * 
 * @arg randomLoot
 * @text Tabla de Botín
 * @desc Define los objetos que pueden aparecer la primera vez.
 * @type struct<LootItem>[]
 * @default []
 */

/*~struct~LootItem:
 * @param type
 * @text Tipo
 * @type select
 * @option Objeto (Item)
 * @value item
 * @option Arma (Weapon)
 * @value weapon
 * @option Armadura (Armor)
 * @value armor
 * @default item
 * 
 * @param id
 * @text ID en Base de Datos
 * @type number
 * @default 1
 * 
 * @param amount
 * @text Cantidad
 * @type number
 * @default 1
 * 
 * @param chance
 * @text Probabilidad (%)
 * @desc Probabilidad de que aparezca (0 a 100).
 * @type number
 * @default 100
 */

(() => {
    "use strict";
    const V = window.Vermilion;

    function open(id, name, size) {
        const loot = $gameSystem._vermilionLootContainers[id];
        const w = V.ui.win("loot", name, { css: "left:30%;top:45%;transform:translate(-50%,-50%);" });
        const entry = i => loot[i] && V.data.item(loot[i].type, loot[i].id);
        const changed = () => { render(); V.bags.refresh(); };
        const take = i => {
            const item = entry(i);
            if (!item) return;
            if (!$gameParty.hasWoWSpaceFor(item) || V.data.room(item) < loot[i].amount) return V.ui.toast("No te cabe.", true);
            $gameParty.gainItem(item, loot[i].amount);
            loot[i] = null;
            SoundManager.playEquip();
            changed();
        };
        const takeAll = () => loot.forEach((s, i) => s && take(i));
        const store = (p, i) => {
            if (p.kind === "loot") [loot[p.index], loot[i]] = [loot[i] || null, loot[p.index]];
            else if (p.kind === "bag") {
                if (!V.data.tradable(p.item)) return V.ui.toast("No puedes guardar ese objeto.", true), true;
                const old = loot[i], oldItem = entry(i);
                loot[i] = { type: V.data.type(p.item), id: p.item.id, amount: p.amount };
                $gameParty.loseItem(p.item, p.amount);
                if (old) $gameParty.gainItem(oldItem, old.amount);
            } else return false;
            changed();
            return true;
        };
        function render() {
            const cells = Array.from({ length: Math.max(size, loot.length) }, (_, i) => V.ui.slot(entry(i), loot[i] && loot[i].amount, {
                click: () => take(i),
                drag: entry(i) && { kind: "loot", index: i, icon: entry(i).iconIndex, toBag: () => take(i) },
                drop: p => store(p, i)
            }));
            w.render(V.ui.h("div", { cls: "vm-grid" }, cells),
                V.ui.h("div", { cls: "vm-row", css: "justify-content:center;margin-top:8px" }, V.ui.btn("Tomar todo (Shift)", takeAll)));
        }
        const key = e => { if (e.key === "Shift" && !e.repeat) takeAll(); };
        addEventListener("keydown", key);
        const close = w.close;
        w.close = () => { removeEventListener("keydown", key); close(); };
        render();
        V.bags.open();
    }

    PluginManager.registerCommand("Vermilion_AzerothLoot", "openContainer", args => {
        const id = args.containerId, size = Number(args.slots || 8);
        const all = $gameSystem._vermilionLootContainers || ($gameSystem._vermilionLootContainers = {});
        if (!all[id]) {
            let table = [];
            try { table = JSON.parse(args.randomLoot || "[]").map(s => JSON.parse(s)); } catch (e) { console.error(e); }
            const found = table.filter(t => Math.random() * 100 < Number(t.chance || 100)).slice(0, size)
                .map(t => ({ type: t.type, id: Number(t.id), amount: Number(t.amount) }));
            all[id] = Array.from({ length: size }, (_, i) => found[i] || null);
        }
        open(id, args.containerName || "Contenedor", size);
    });
})();
