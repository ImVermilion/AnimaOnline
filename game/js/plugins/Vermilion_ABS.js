/*:
 * @target MZ
 * @plugindesc Vermilion_ABS v1.7 - Fix: El Jugador siempre visible (Arcade Z-Order).
 * @author Vermilion
 *
 * @help
 * ============================================================================
 * ETIQUETAS (Funcionan en NOTAS del evento o COMENTARIOS de la página)
 * ============================================================================
 * <enemyId: X>      -> ID del enemigo en la Base de Datos.
 * <absSight: X>     -> Rango visión (Def: 5).
 * <absRange: X>     -> Rango ataque (Def: 1.2).
 * <absReset: X>     -> Rango persecución (Def: 10).
 *
 * --- AL MORIR ---
 * <dieVar: ID, VAL> -> Suma VAL a la Variable ID. (Ej: <dieVar:5,1>)
 * <dieSwitch: ID>   -> Enciende el Interruptor ID.
 * <dieSelfSw: L>    -> Enciende Auto-Interruptor (A,B,C,D).
 * <noErase: true>   -> El evento NO se borra al morir.
 */

(() => {
    // --- CONFIGURACIÓN ---
    const AUTO_ATTACK_COOLDOWN = 60; 
    const ENEMY_ATTACK_COOLDOWN = 90; 
    const ENEMY_RETURN_SPEED = 3.5; 
    const PLAYER_LUNGE_DISTANCE = 12; // Píxeles que avanza al atacar

    // --- UTILIDAD: Distancia Real ---
    function getRealDistance(x1, y1, x2, y2) {
        return Math.hypot(x1 - x2, y1 - y2);
    }

    // --- UTILIDAD: Leer Meta ---
    function getEventMeta(event) {
        let meta = { ...event.event().meta };
        if (event.page() && event.page().list) {
            const list = event.page().list;
            for (const cmd of list) {
                if (cmd.code === 108 || cmd.code === 408) {
                    const comment = cmd.parameters[0];
                    const match = comment.match(/<([^<>:]+)(?::\s*([^>]+))?>/);
                    if (match) {
                        const key = match[1];
                        const value = match[2] || true;
                        meta[key] = value;
                    }
                }
            }
        }
        return meta;
    }

    // ========================================================================
    // 1. LÓGICA JUGADOR
    // ========================================================================
    const _Game_Player_initMembers = Game_Player.prototype.initMembers;
    Game_Player.prototype.initMembers = function() {
        _Game_Player_initMembers.call(this);
        this._absTarget = null;      
        this._autoAttackTimer = 0;
        this._absWeaponPlaying = false; 
        this._absWeaponIndex = 0;
        this._absWeaponImg = "Weapons1";
        this._absLungeTimer = 0;
    };

    const _Scene_Map_processMapTouch = Scene_Map.prototype.processMapTouch;
    Scene_Map.prototype.processMapTouch = function() {
        if (TouchInput.isTriggered()) {
            const x = $gameMap.canvasToMapX(TouchInput.x);
            const y = $gameMap.canvasToMapY(TouchInput.y);
            const eventId = $gameMap.eventIdXy(x, y);
            
            if (eventId > 0) {
                const event = $gameMap.event(eventId);
                if (!event._vermilionMeta) event.refreshAbsMeta();
                
                if (event._vermilionMeta && event._vermilionMeta.enemyId) {
                    $gamePlayer.setAbsTarget(event);
                    $gameTemp.clearDestination(); 
                    return; 
                }
            }
            $gamePlayer.clearAbsTarget();
        }
        _Scene_Map_processMapTouch.call(this);
    };

    Game_Player.prototype.setAbsTarget = function(event) {
        this._absTarget = event;
        if (!event._absAggro) $gameTemp.requestBalloon(event, 1); 
    };

    Game_Player.prototype.clearAbsTarget = function() {
        this._absTarget = null;
    };

    const _Game_Player_update = Game_Player.prototype.update;
    Game_Player.prototype.update = function(sceneActive) {
        _Game_Player_update.call(this, sceneActive);
        
        // --- GESTIÓN DEL LUNGE (PASO DE ATAQUE) ---
        if (this._absLungeTimer > 0) {
            this._absLungeTimer--;
            // Forzamos animacion de caminar para que mueva los pies
            if (!this.isMoving()) this._pattern = 0; 
        }

        if (sceneActive) this.updateAbsLogic();
    };

    // Boost de Z para el jugador al atacar (por seguridad)
    const _Game_Player_screenZ = Game_Player.prototype.screenZ;
    Game_Player.prototype.screenZ = function() {
        if (this._absLungeTimer > 0) return 13; 
        return _Game_Player_screenZ.call(this);
    };

    Game_Player.prototype.updateAbsLogic = function() {
        if ($gameTemp.isDestinationValid()) {
            this.clearAbsTarget();
            return;
        }

        const target = this._absTarget;
        if (!target) return;
        
        if (target._erased || (target._hp !== undefined && target._hp <= 0)) {
            this.clearAbsTarget();
            return;
        }

        const skillId = $gameParty.leader().attackSkillId(); 
        const skill = $dataSkills[skillId];
        const requiredRange = skill.meta.absRange ? Number(skill.meta.absRange) : 1.2;
        const dist = getRealDistance(this.x, this.y, target.x, target.y);

        if (dist <= requiredRange) {
            this.turnTowardCharacter(target);
            this.processAutoAttack(target);
        } else {
            if (!this.isMoving()) this.moveTowardCharacter(target);
        }
    };

    Game_Player.prototype.processAutoAttack = function(target) {
        if (this._autoAttackTimer > 0) {
            this._autoAttackTimer--;
            return;
        }
        this._autoAttackTimer = AUTO_ATTACK_COOLDOWN;
        const attacker = $gameParty.leader(); 
        
        // Lunge
        this._absLungeTimer = 12; 
        this.triggerWeaponAnimation();
        
        setTimeout(() => {
             $gameTemp.requestAnimation([target], attacker.attackAnimationId1()); 
             
             let damage = Math.max(1, attacker.atk); 
             if (target._hp === undefined) target._hp = 100; 
             target._hp -= damage;
             
             SceneManager._scene.createAbsPopup(target, damage, false);
     
             if (!target._absAggro) {
                 target._absAggro = true;
                 $gameTemp.requestBalloon(target, 1);
             }
     
             if (target._hp <= 0) this.processEnemyDeath(target);
        }, 200);
    };

    Game_Player.prototype.processEnemyDeath = function(target) {
        if (!target._vermilionMeta) target.refreshAbsMeta();
        const meta = target._vermilionMeta;
        
        const dieAnim = Number(meta.dieAnim || 1);
        $gameTemp.requestAnimation([target], dieAnim);
        
        $gameParty.gainGold(10); 

        if (meta.dieVar) {
            const cleanStr = String(meta.dieVar).replace(/\s/g, ''); 
            const data = cleanStr.split(',');
            const varId = Number(data[0]);
            const val = data.length > 1 ? Number(data[1]) : 1;
            
            if (varId > 0) {
                const currentVal = $gameVariables.value(varId);
                $gameVariables.setValue(varId, currentVal + val);
            }
        }

        if (meta.dieSwitch) {
            $gameSwitches.setValue(Number(meta.dieSwitch), true);
        }

        if (meta.dieSelfSw) {
            const key = [$gameMap.mapId(), target.eventId(), meta.dieSelfSw.toUpperCase()];
            $gameSelfSwitches.setValue(key, true);
        }

        if (meta.noErase) {
            this.clearAbsTarget();
        } else {
            target.erase();
            this.clearAbsTarget();
        }
    };

    Game_Player.prototype.triggerWeaponAnimation = function() {
        const weapons = $gameParty.leader().weapons();
        if (weapons.length > 0) {
            const weapon = weapons[0];
            this._absWeaponImg = weapon.meta.svImg || "Weapons1";
            this._absWeaponIndex = (weapon.meta.svIndex !== undefined) ? Number(weapon.meta.svIndex) : (weapon.wtypeId || 1) - 1;
            this._absWeaponPlaying = true;
        }
    };

    // ========================================================================
    // 2. IA ENEMIGO
    // ========================================================================
    const _Game_Event_initialize = Game_Event.prototype.initialize;
    Game_Event.prototype.initialize = function(mapId, eventId) {
        _Game_Event_initialize.call(this, mapId, eventId);
        this._spawnX = null; 
        this._spawnY = null;
        this._absAggro = false; 
        this._absReturning = false; 
        this._absAttackTimer = 0;
        this._absHpMax = 0; 
        this._vermilionMeta = null;
    };

    const _Game_Event_setupPage = Game_Event.prototype.setupPage;
    Game_Event.prototype.setupPage = function() {
        _Game_Event_setupPage.call(this);
        this.refreshAbsMeta(); 
    };

    Game_Event.prototype.refreshAbsMeta = function() {
        this._vermilionMeta = getEventMeta(this);
        const meta = this._vermilionMeta;

        if (meta.enemyId) {
             const enemyData = $dataEnemies[Number(meta.enemyId)];
             const maxHp = enemyData.params[0];
             if (this._hp === undefined) {
                 this._hp = maxHp; 
             }
             this._absHpMax = maxHp;
             
             // PRIORIDAD FÍSICA: Normal para colisiones
             this.setPriorityType(1);
        }
    };

    // ========================================================================
    // FIX VISUAL (Z-ORDER): "Modo Arcade"
    // ========================================================================
    const _Game_Event_screenZ = Game_Event.prototype.screenZ;
    Game_Event.prototype.screenZ = function() {
        if (this._absHpMax > 0) {
            // Devolvemos 2. (Normal es 3, Suelo es 1).
            // Esto asegura que el jugador (3) siempre se dibuje ENCIMA del enemigo (2).
            return 2; 
        }
        return _Game_Event_screenZ.call(this);
    };

    const _Game_Event_update = Game_Event.prototype.update;
    Game_Event.prototype.update = function() {
        _Game_Event_update.call(this);
        if (!this._vermilionMeta) {
             this.refreshAbsMeta();
        }
        if (this._absHpMax > 0 && !this._erased) this.updateAbsAI();
    };

    Game_Event.prototype.updateAbsAI = function() {
        if (this._spawnX == null) { this._spawnX = this.x; this._spawnY = this.y; }

        const meta = this._vermilionMeta;
        const sightRange = Number(meta.absSight || 5);
        const resetRange = Number(meta.absReset || 10);
        const attackRange = Number(meta.absRange || 1.2); 

        const distToPlayer = getRealDistance(this.x, this.y, $gamePlayer.x, $gamePlayer.y);
        const distToSpawn = getRealDistance(this.x, this.y, this._spawnX, this._spawnY);

        if (this._absReturning) {
            if (this._hp < this._absHpMax) this._hp += (this._absHpMax * 0.05);
            this.setMoveSpeed(ENEMY_RETURN_SPEED);
            if (!this.isMoving()) this.moveTowardCharacter({x: this._spawnX, y: this._spawnY});
            
            if (distToSpawn <= 1.0) { 
                this._absReturning = false;
                this._absAggro = false;
                this._hp = this._absHpMax;
                this.setMoveSpeed(3);
            }
            return;
        }

        if (this._absAggro) {
            if (distToSpawn > resetRange) {
                this._absReturning = true;
                $gameTemp.requestBalloon(this, 2); 
                return;
            }

            if (distToPlayer <= attackRange) {
                this.turnTowardCharacter($gamePlayer);
                this.performAbsEnemyAttack(meta);
            } else {
                if (!this.isMoving()) this.moveTowardCharacter($gamePlayer);
            }
        } else {
            if (distToPlayer <= sightRange) {
                this._absAggro = true;
                $gameTemp.requestBalloon(this, 1); 
            }
        }
    };

    Game_Event.prototype.performAbsEnemyAttack = function(meta) {
        if (this._absAttackTimer > 0) {
            this._absAttackTimer--;
            return;
        }
        this._absAttackTimer = ENEMY_ATTACK_COOLDOWN;
        const enemyData = $dataEnemies[Number(meta.enemyId)];
        const atk = enemyData.params[2]; 
        
        $gameTemp.requestAnimation([$gamePlayer], 1);
        const playerDef = $gameParty.leader().def;
        const dmg = Math.max(1, Math.round(atk - (playerDef / 2)));

        $gameParty.leader().gainHp(-dmg);
        SceneManager._scene.createAbsPopup($gamePlayer, dmg, true);

        if ($gameParty.leader().hp <= 0) {
            $gamePlayer.refresh(); 
            SceneManager.goto(Scene_Gameover);
        }
    };

    // ========================================================================
    // VISUALES
    // ========================================================================
    const _Sprite_Character_update = Sprite_Character.prototype.update;
    Sprite_Character.prototype.update = function() {
        _Sprite_Character_update.call(this);
        this.updateAbsWeapon();
    };

    // MOVEDOR VISUAL
    const _Sprite_Character_updatePosition = Sprite_Character.prototype.updatePosition;
    Sprite_Character.prototype.updatePosition = function() {
        _Sprite_Character_updatePosition.call(this);
        
        // Si el jugador está atacando, desplazamos el sprite
        if (this._character === $gamePlayer && $gamePlayer._absLungeTimer > 0) {
            const d = $gamePlayer.direction();
            let offX = 0; let offY = 0;
            switch(d) {
                case 2: offY = PLAYER_LUNGE_DISTANCE; break; 
                case 4: offX = -PLAYER_LUNGE_DISTANCE; break; 
                case 6: offX = PLAYER_LUNGE_DISTANCE; break; 
                case 8: offY = -PLAYER_LUNGE_DISTANCE; break; 
            }
            this.x += offX;
            this.y += offY;
        }
    };
    
    Sprite_Character.prototype.updateAbsWeapon = function() {
        if (!this._character || this._character !== $gamePlayer) return;
        if (this._character._absWeaponPlaying) {
            if (!this._weaponSprite) this.createAbsWeaponSprite();
            this._character._absWeaponPlaying = false; 
            this._weaponMotionCount = 0; 
        }
        if (this._weaponSprite) this.animateAbsWeapon();
    };

    Sprite_Character.prototype.createAbsWeaponSprite = function() {
        this._weaponSprite = new Sprite();
        this._weaponSprite.anchor.x = 0.5; 
        this._weaponSprite.anchor.y = 1.0; 
        
        const filename = this._character._absWeaponImg;
        this._weaponSprite.bitmap = ImageManager.loadBitmap("img/sv_weapons/", filename);
        
        const safeIndex = (this._character._absWeaponIndex >= 0) ? this._character._absWeaponIndex : 0;
        const pw = 96; const ph = 64;
        this._weaponSprite.setFrame((safeIndex % 12) * pw, Math.floor(safeIndex / 12) * ph, pw, ph);
        this.addChild(this._weaponSprite);
    };

    Sprite_Character.prototype.animateAbsWeapon = function() {
        this._weaponMotionCount++;
        const duration = 12; 
        const t = this._weaponMotionCount / duration; 
        const d = this._character.direction();
        
        let rotStart = -45; 
        let rotEnd = 100;
        let zIndex = 20; 
        let offX = 0;
        let offY = -20;
        let scaleX = 1;

        switch (d) {
            case 2: // ABAJO
                offX = -8; offY = -15;
                rotStart = -60; rotEnd = 60;
                break;
            case 4: // IZQUIERDA
                offX = -6; offY = -20;
                zIndex = 20;
                scaleX = -1; 
                rotStart = 60; rotEnd = -60; 
                break;
            case 6: // DERECHA
                offX = 6; offY = -20;
                zIndex = 20;
                scaleX = 1;
                rotStart = -60; rotEnd = 60;
                break;
            case 8: // ARRIBA
                offX = 8; offY = -25;
                zIndex = -10; 
                scaleX = -1; 
                rotStart = -45; rotEnd = 80;
                break;
        }

        this._weaponSprite.x = offX;
        this._weaponSprite.y = offY;
        this._weaponSprite.z = zIndex; 
        this._weaponSprite.scale.x = scaleX;

        const currentRot = rotStart + (rotEnd - rotStart) * t;
        this._weaponSprite.rotation = (currentRot * Math.PI) / 180;

        if (this._weaponMotionCount >= duration) {
            this.removeChild(this._weaponSprite);
            this._weaponSprite = null;
        }
    };
    
    Scene_Map.prototype.createAbsPopup = function(target, value, isRed) {
        if (!this._spriteset) return;
        this._spriteset._tilemap.addChild(new Sprite_AbsPopup(target, value, isRed));
    };

    class Sprite_AbsPopup extends Sprite {
        constructor(target, value, isRed) {
            super();
            this._target = target;
            this._value = value;
            this._isRed = isRed;
            this._duration = 60;
            this.createBitmap();
            this.updatePosition();
        }
        createBitmap() {
            this.bitmap = new Bitmap(100, 48);
            this.bitmap.fontSize = 24;
            this.bitmap.fontFace = $gameSystem.mainFontFace();
            this.bitmap.textColor = this._isRed ? "#ff0000" : "#ffff00"; 
            this.bitmap.outlineColor = "black";
            this.bitmap.outlineWidth = 4;
            this.bitmap.drawText(String(this._value), 0, 0, 100, 48, "center");
            this.anchor.x = 0.5; this.anchor.y = 1;
        }
        update() {
            super.update();
            if (this._duration > 0) {
                this._duration--;
                this.y -= 1;
                if (this._duration < 20) this.opacity = (this._duration / 20) * 255;
            } else { if (this.parent) this.parent.removeChild(this); }
        }
        updatePosition() {
            this.x = this._target.screenX();
            this.y = this._target.screenY() - 40;
        }
    }
})();