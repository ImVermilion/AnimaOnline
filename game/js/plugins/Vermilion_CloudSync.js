/*:
 * @target MZ
 * @plugindesc [v1.2] WoW Cloud Sync (Auto-Save MMO) - Multi-Character Fix
 * @author Vermilion Games
 * @orderAfter Vermilion_LoginScreen
 *
 * @help
 * Vermilion Cloud Sync - v1.2
 * ----------------------------------------------------------------------------
 * Convierte RPG Maker en un MMO real:
 * - Elimina el comando "Guardar" del menú (ya no hace falta).
 * - Guarda automáticamente al cambiar de equipo, subir de nivel, 
 * o de forma periódica.
 */

(() => {
    "use strict";

    // 1. BLOQUEAR EL BOTÓN DE GUARDAR DEL MENÚ
    Scene_Menu.prototype.commandSave = function() {
        SoundManager.playSave();
        VermilionCloud.saveToCloud();
        this.popScene(); 
    };

    // 2. LA FUNCIÓN MÁGICA DE GUARDADO EN LA NUBE
    window.VermilionCloud = {};
    window.VermilionCloud.saveToCloud = async function() {
        if (!window.$supabase || !window.$currentUser || !$gameSystem._cloudCharId) return;

        // FIX: Usamos el líder actual en lugar del Actor 1
        const actor = $gameParty.leader(); 
        if (!actor) return;
        
        const charId = $gameSystem._cloudCharId;

        // Reconstruimos tu Visual Equipment actual
        const equipsList = [];
        actor.equips().forEach((item, index) => {
            if (item) equipsList.push({ slotId: index, type: item.wtypeId ? 'weapon' : 'armor', id: item.id });
        });

        const equipmentJSON = {
            charName: actor.characterName(),
            charIndex: actor.characterIndex(),
            className: $dataClasses[actor._classId] ? $dataClasses[actor._classId].name : "Aventurero",
            skinTint: actor._skinTint || null,
            hairColorId: actor._hairColorId || 0,
            vScale: { x: $gamePlayer._vermilionScale?.x || 1, y: $gamePlayer._vermilionScale?.y || 1 },
            equips: equipsList
        };

        const inventoryJSON = {
            gold: $gameParty.gold(),
            items: $gameParty.items().map(i => ({ id: i.id, quantity: $gameParty.numItems(i) })),
            weapons: $gameParty.weapons().map(w => ({ id: w.id, quantity: $gameParty.numItems(w) })),
            armors: $gameParty.armors().map(a => ({ id: a.id, quantity: $gameParty.numItems(a) }))
        };

        // Lanzamos el UPDATE a Supabase en segundo plano
        window.$supabase.from('characters').update({
            level: actor.level,
            hp: actor.hp,
            mp: actor.mp,
            map_id: $gameMap.mapId(),
            x: $gamePlayer.x,
            y: $gamePlayer.y,
            gold: $gameParty.gold(),
            equipment: equipmentJSON,
            inventory: inventoryJSON
        }).eq('id', charId).then(({ error }) => {
            if (error) console.error("Error al Auto-Guardar:", error.message);
        });
    };

    // ==============================================================================
    // 3. TRIGGERS DE AUTO-GUARDADO (LA MAGIA DEL MMO)
    // ==============================================================================

    // Auto-Guardar al cambiar equipo normal
    const _Game_Actor_changeEquip = Game_Actor.prototype.changeEquip;
    Game_Actor.prototype.changeEquip = function(slotId, item) {
        _Game_Actor_changeEquip.call(this, slotId, item);
        // FIX: Comprobamos si es el líder actual
        if (this === $gameParty.leader()) VermilionCloud.saveToCloud();
    };

    // Auto-Guardar al forzar equipo (Eventos o creador)
    const _Game_Actor_forceChangeEquip = Game_Actor.prototype.forceChangeEquip;
    Game_Actor.prototype.forceChangeEquip = function(slotId, item) {
        _Game_Actor_forceChangeEquip.call(this, slotId, item);
        if (this === $gameParty.leader()) VermilionCloud.saveToCloud();
    };

    // Auto-Guardar al subir de nivel
    const _Game_Actor_levelUp = Game_Actor.prototype.levelUp;
    Game_Actor.prototype.levelUp = function() {
        _Game_Actor_levelUp.call(this);
        if (this === $gameParty.leader()) VermilionCloud.saveToCloud();
    };

    // Auto-Guardar al cambiar de Mapa
    const _Game_Player_reserveTransfer = Game_Player.prototype.reserveTransfer;
    Game_Player.prototype.reserveTransfer = function(mapId, x, y, d, fadeType) {

        if ($gameMap.mapId() > 0) {
            VermilionCloud.saveToCloud();
        }
        _Game_Player_reserveTransfer.call(this, mapId, x, y, d, fadeType);
    };

})();