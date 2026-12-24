/*:
 * @target MZ
 * @plugindesc [v2.5] MMO Realtime Core (WebSockets + Visuals)
 * @author Vermilion Games
 * @orderAfter Vermilion_CloudSync
 * @orderAfter Vermilion_Visual_Equipment
 *
 * @help
 * Vermilion MMO Core v2.5 - MOTOR REALTIME
 * ----------------------------------------------------------------------------
 * Integración total: WebSockets, Nombres Flotantes, Fix Ratón, y 
 * renderizado de Visual Equipment para clones en red.
 */

(() => {
    "use strict";

    window.VermilionMMO = {
        players: {},
        channel: null
    };

    // 1. INICIAR CONEXIÓN REALTIME AL ENTRAR AL MAPA
    const _Scene_Map_start = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _Scene_Map_start.call(this);
        this.initRealtimeMMO();
    };

    Scene_Map.prototype.initRealtimeMMO = function() {
        if (!window.$supabase || !window.$currentUser || !$gameSystem._cloudCharId) return;

        console.log("Conectando al canal de Mundo Realtime...");

        this._mmoChannel = window.$supabase
            .channel('map-sync')
            .on('postgres_changes', { 
                event: '*', 
                schema: 'public', 
                table: 'characters',
                filter: `map_id=eq.${$gameMap.mapId()}` 
            }, payload => {
                this.handleNetworkChange(payload);
            })
            .subscribe();
            
        this.initialSync();
    };

    Scene_Map.prototype.initialSync = async function() {
        // Solo descarga a los que se hayan movido en los últimos 30 segundos
        const threshold = new Date(Date.now() - 30 * 1000).toISOString();
        const { data } = await window.$supabase
            .from('characters')
            .select('*')
            .eq('map_id', $gameMap.mapId())
            .neq('id', $gameSystem._cloudCharId)
            .gt('last_seen', threshold);

        if (data) data.forEach(p => this.updateNetworkPlayer(p));
    };

    // 2. GESTIONAR CAMBIOS INSTANTÁNEOS
    Scene_Map.prototype.handleNetworkChange = function(payload) {
        const newData = payload.new;
        if (newData.id === $gameSystem._cloudCharId) return;

        const threshold = new Date(Date.now() - 30 * 1000).toISOString();
        if (newData.map_id !== $gameMap.mapId() || newData.last_seen < threshold) {
            this.removeNetworkPlayer(newData.id);
            return;
        }

        if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
            this.updateNetworkPlayer(newData);
        }
    };

    Scene_Map.prototype.updateNetworkPlayer = function(pData) {
        if (!VermilionMMO.players[pData.id]) {
            this.spawnNetworkPlayer(pData.id, pData.name, pData.x, pData.y, pData.equipment);
        } else {
            const netEvent = VermilionMMO.players[pData.id];
            
            // Actualizar la ropa si el jugador se la cambió
            if (netEvent._networkActor && pData.equipment) {
                this.updateFakeActorEquip(netEvent._networkActor, pData.equipment);
            }

            // Movimiento fluido e interpolado
            if (netEvent.x !== pData.x || netEvent.y !== pData.y) {
                const dist = Math.abs(netEvent.x - pData.x) + Math.abs(netEvent.y - pData.y);
                if (dist > 4) {
                    netEvent.locate(pData.x, pData.y);
                } else {
                    netEvent.setMoveFrequency(5);
                    netEvent.setMoveSpeed(4);
                    const sx = netEvent.deltaXFrom(pData.x);
                    const sy = netEvent.deltaYFrom(pData.y);
                    if (Math.abs(sx) > Math.abs(sy)) netEvent.moveStraight(sx > 0 ? 4 : 6);
                    else if (sy !== 0) netEvent.moveStraight(sy > 0 ? 8 : 2);
                }
            }
        }
    };

    // 3. ENVIAR NUESTRO MOVIMIENTO
    const _Game_Player_updateNonmoving = Game_Player.prototype.updateNonmoving;
    Game_Player.prototype.updateNonmoving = function(wasMoving) {
        _Game_Player_updateNonmoving.call(this, wasMoving);
        if (wasMoving && window.$supabase && $gameSystem._cloudCharId) {
            window.$supabase.from('characters').update({
                x: this.x,
                y: this.y,
                last_seen: new Date().toISOString()
            }).eq('id', $gameSystem._cloudCharId).then();
        }
    };

    // 4. SPAWN DE CLONES Y MANIQUÍES
    Scene_Map.prototype.createFakeActor = function(equipment) {
        const fakeId = 9999 + Math.floor(Math.random() * 10000);
        const baseData = $dataActors[1] || { equips: [0,0,0,0,0] };
        $dataActors[fakeId] = JsonEx.makeDeepCopy(baseData);
        const fakeActor = new Game_Actor(fakeId);
        fakeActor.setup(fakeId);
        this.updateFakeActorEquip(fakeActor, equipment);
        return fakeActor;
    };

    Scene_Map.prototype.updateFakeActorEquip = function(actor, equipment) {
        actor.setCharacterImage(equipment.charName || "Base_Human", equipment.charIndex || 0);
        actor._skinTint = equipment.skinTint || null;
        actor._hairColorId = equipment.hairColorId || 0;
        actor.clearEquipments();
        if (equipment.equips) {
            equipment.equips.forEach(eq => {
                let item = eq.type === 'weapon' ? $dataWeapons[eq.id] : $dataArmors[eq.id];
                if (item) actor.forceChangeEquip(eq.slotId || 0, item);
            });
        }
    };

Scene_Map.prototype.spawnNetworkPlayer = function(id, name, x, y, equipment) {
        let eventId = 1000; while ($dataMap.events[eventId]) eventId++;
        
        // El Fix del ratón incluido (meta y note)
        const eventData = {
            id: eventId, name: name, x: x, y: y, note: "", meta: {}, 
            pages: [{
                conditions: {}, directionFix: false,
                image: { characterName: equipment.charName || "Base_Human", characterIndex: equipment.charIndex || 0, direction: 2, pattern: 1 },
                list: [{ code: 0 }], moveFrequency: 5, moveRoute: { list: [{ code: 0 }], repeatable: true, skippable: false, wait: false },
                moveSpeed: 4, moveType: 0, priorityType: 1, stepAnime: false, walkAnime: true
            }]
        };
        $dataMap.events[eventId] = eventData;
        const gameEvent = new Game_Event($gameMap.mapId(), eventId);
        $gameMap._events[eventId] = gameEvent;
        
        gameEvent._isNetworkPlayer = true;
        gameEvent._networkActor = this.createFakeActor(equipment);

        // 👇 AÑADE ESTAS DOS LÍNEAS AQUÍ 👇
        // Esto hace que el clon deje de robarte las interacciones con los eventos
        gameEvent.isTriggerIn = function(triggers) { return false; };
        gameEvent.start = function() {}; 
        // 👆 ---------------------------- 👆
        
        if (equipment.vScale) {
            gameEvent.setVermilionScale(equipment.vScale.x, equipment.vScale.y);
        }

        VermilionMMO.players[id] = gameEvent;

        if (this._spriteset) {
            const sprite = new Sprite_Character(gameEvent);
            
            // NOMBRE FLOTANTE DEL JUGADOR
            const nameSprite = new Sprite(new Bitmap(160, 30));
            nameSprite.bitmap.fontSize = 16;
            nameSprite.bitmap.outlineColor = "rgba(0,0,0,0.8)";
            nameSprite.bitmap.outlineWidth = 3;
            nameSprite.bitmap.drawText(name, 0, 0, 160, 30, "center");
            nameSprite.anchor.set(0.5, 1);
            nameSprite.y = -65; 
            sprite.addChild(nameSprite);

            this._spriteset._characterSprites.push(sprite);
            this._spriteset._tilemap.addChild(sprite);
        }
    };

    Scene_Map.prototype.removeNetworkPlayer = function(id) {
        const gameEvent = VermilionMMO.players[id];
        if (!gameEvent) return;
        gameEvent.setTransparent(true);
        gameEvent.locate(0, 0);
        delete VermilionMMO.players[id];
    };

    const _Scene_Map_terminate = Scene_Map.prototype.terminate;
    Scene_Map.prototype.terminate = function() {
        if (this._mmoChannel) this._mmoChannel.unsubscribe();
        _Scene_Map_terminate.call(this);
    };

    // ==============================================================================
    // INYECCIÓN EN EL VISUAL EQUIPMENT (Asegurado y corregido)
    // ==============================================================================
    const _Sprite_Character_initialize = Sprite_Character.prototype.initialize;
    Sprite_Character.prototype.initialize = function(character) {
        _Sprite_Character_initialize.call(this, character);
        if (character instanceof Game_Player || character._isNetworkPlayer) { 
            this._visualLayers = []; 
            this._lastVisualData = null; 
            this._lastCharacterName = ""; 
            this._needsVisualSort = false; 
        }
    };

    const _Sprite_Character_update = Sprite_Character.prototype.update;
    Sprite_Character.prototype.update = function() {
        _Sprite_Character_update.call(this);
        if (this._character instanceof Game_Player || this._character._isNetworkPlayer) { 
            if (this.updateVisualLayers) this.updateVisualLayers(); 
        }
    };

    if (Sprite_Character.prototype.updateVisualLayers) {
        const _Sprite_Character_updateVisualLayers = Sprite_Character.prototype.updateVisualLayers;
        Sprite_Character.prototype.updateVisualLayers = function() {
            let originalLeader = $gameParty.leader;
            if (this._character && this._character._isNetworkPlayer) {
                $gameParty.leader = function() { return this._character._networkActor; }.bind(this);
            }
            _Sprite_Character_updateVisualLayers.call(this);
            $gameParty.leader = originalLeader;
        };
    }

    const _Sprite_prototype_render = Sprite.prototype.render;
    Sprite.prototype.render = function(renderer) {
        if (this instanceof Sprite_Character && this._character && this._character._isNetworkPlayer && this._visualLayers) {
            if (!this.visible || this.worldAlpha <= 0 || !this.renderable) return;
            const layersBelow = [], layersAbove = [];
            for (const child of this.children) { if (child.z < 0) layersBelow.push(child); else layersAbove.push(child); }
            layersBelow.sort((a, b) => a.z - b.z); layersAbove.sort((a, b) => a.z - b.z);
            for (const child of layersBelow) child.render(renderer);
            this._render(renderer);
            for (const child of layersAbove) child.render(renderer);
        } else {
            _Sprite_prototype_render.call(this, renderer);
        }
    };
// ==============================================================================
    // PARCHE DEFINITIVO: CLIC Y ENTER A CORTA DISTANCIA (MZ)
    // ==============================================================================

    // 1. Tecla ENTER: Solo activa la casilla de enfrente o debajo
    const _Game_Player_triggerButtonAction = Game_Player.prototype.triggerButtonAction;
    Game_Player.prototype.triggerButtonAction = function() {
        if (Input.isTriggered("ok")) {
            const dir = this.direction();
            const xFront = $gameMap.roundXWithDirection(this.x, dir);
            const yFront = $gameMap.roundYWithDirection(this.y, dir);
            
            // Intenta interactuar enfrente
            this.startMapEvent(xFront, yFront, [0], true);
            if ($gameMap.setupStartingEvent()) return true;

            // Intenta interactuar debajo
            this.startMapEvent(this.x, this.y, [0], false);
            if ($gameMap.setupStartingEvent()) return true;
        }
        return _Game_Player_triggerButtonAction.call(this);
    };

    // 2. Ratón / Clic: Marca el objetivo al que queremos ir
    const _Scene_Map_onMapTouch = Scene_Map.prototype.onMapTouch;
    Scene_Map.prototype.onMapTouch = function() {
        _Scene_Map_onMapTouch.call(this); // Deja que el motor calcule la ruta normal
        
        const x = $gameMap.canvasToMapX(TouchInput.x);
        const y = $gameMap.canvasToMapY(TouchInput.y);
        
        // Si hemos hecho clic en un evento, guardamos sus coordenadas
        if ($gameMap.eventsXy(x, y).length > 0) {
            $gamePlayer._mmoTargetEventX = x;
            $gamePlayer._mmoTargetEventY = y;
        } else {
            $gamePlayer._mmoTargetEventX = null;
            $gamePlayer._mmoTargetEventY = null;
        }
    };

    // 3. Ratón / Clic: Cuando termina de caminar y está al lado, interactúa
    const _Game_Player_update = Game_Player.prototype.update;
    Game_Player.prototype.update = function(sceneActive) {
        _Game_Player_update.call(this, sceneActive);
        
        // Si hay un objetivo marcado con el ratón
        if (this._mmoTargetEventX !== null) {
            const distance = Math.abs(this.x - this._mmoTargetEventX) + Math.abs(this.y - this._mmoTargetEventY);
            
            // Si ya estamos a 1 casilla de distancia (o encima) y el jugador se ha detenido
            if (distance <= 1 && !this.isMoving()) {
                
                // Lo mira fijamente a los ojos
                if (distance === 1) {
                    if (this._mmoTargetEventX > this.x) this.setDirection(6);
                    else if (this._mmoTargetEventX < this.x) this.setDirection(4);
                    else if (this._mmoTargetEventY > this.y) this.setDirection(2);
                    else if (this._mmoTargetEventY < this.y) this.setDirection(8);
                }
                
                // Activa el evento
                this.startMapEvent(this._mmoTargetEventX, this._mmoTargetEventY, [0], true);
                
                // Borra el objetivo para no volver a activarlo sin querer
                this._mmoTargetEventX = null;
                this._mmoTargetEventY = null;
                
            } else if (!this.isMoving() && $gameTemp.destinationX() === null) {
                // Si el jugador se ha detenido lejos (por una pared) y no hay ruta, cancela el clic
                this._mmoTargetEventX = null;
                this._mmoTargetEventY = null;
            }
        }
    };
})();