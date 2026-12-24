/*:
 * @target MZ
 * @plugindesc [v9.0] Hoja de Personaje (Posición Ajustada + Visual Fix)
 * @author Vermilion Games
 * @orderAfter Vermilion_Visual_Equipment
 * @orderAfter Vermilion_CharacterCreation
 * @orderAfter Vermilion_AzerothBags
 *
 * @help
 * Vermilion Character Sheet - v9.0
 * ----------------------------------------------------------------------------
 * HUD de personaje flotante.
 *
 * CORRECCIONES v9.0:
 * - POSICIÓN: Se ha subido el sprite del personaje y las flechas de rotación
 * para que queden más centrados verticalmente en el hueco del menú.
 * - Mantiene todas las correcciones anteriores (Escala, Click, Visual).
 * ----------------------------------------------------------------------------
 *
 * @param Panel X
 * @desc Posición X del panel.
 * @default 30
 *
 * @param Panel Y
 * @desc Posición Y del panel.
 * @default 30
 *
 * @param Character Scale
 * @text Escala Personaje
 * @desc Tamaño del sprite.
 * @default 3.5
 */

(() => {
    "use strict";

    const pluginName = "Vermilion_CharacterSheet";
    const parameters = PluginManager.parameters(pluginName);
    
    const panelX = Number(parameters['Panel X']) || 30;
    const panelY = Number(parameters['Panel Y']) || 30;
    const CHAR_SCALE = Number(parameters['Character Scale']) || 3.5;
    
    const P_WIDTH = 380; 
    const P_HEIGHT = 580;

    Input.keyMapper[67] = 'charSheet'; // Tecla C

    // ==============================================================================
    //  HOOKS SCENE MAP
    // ==============================================================================
    const _Scene_Map_createAllWindows = Scene_Map.prototype.createAllWindows;
    Scene_Map.prototype.createAllWindows = function() {
        _Scene_Map_createAllWindows.call(this);
        this.createVermilionCharSheet();
    };

    Scene_Map.prototype.createVermilionCharSheet = function() {
        this._vermilionSheet = new Sprite_VermilionSheet();
        this.addWindow(this._vermilionSheet);
    };

    const _Scene_Map_update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _Scene_Map_update.call(this);
        if (!SceneManager.isSceneChanging() && Input.isTriggered('charSheet')) {
            if ($gameSystem.isMenuEnabled() && !$gameMap.isEventRunning()) {
                SoundManager.playOk();
                this._vermilionSheet.toggle();
            }
        }
    };

    // ==============================================================================
    //  CLASE DUMMY (Base lógica para engañar al plugin de ropa)
    // ==============================================================================
    class Game_VisualDummy extends Game_Player {
        constructor(actor) {
            super();
            this._visualActor = actor;
            this.setTransparent(false);
            this.setDirection(2);
        }
        actor() { return this._visualActor; }
        moveByInput() { return; }
        updateMove() { return; }
        updateScroll() { return; }
        update() { this.updateAnimation(); }
    }

    // ==============================================================================
    //  SPRITE AVATAR CORREGIDO (Ignora coordenadas de mapa)
    // ==============================================================================
    class Sprite_MenuAvatar extends Sprite_Character {
        constructor(character) {
            super(character);
            this._fixedX = 0;
            this._fixedY = 0;
        }

        setFixedPosition(x, y) {
            this._fixedX = x;
            this._fixedY = y;
            this.x = x;
            this.y = y;
        }

        updatePosition() {
            this.x = this._fixedX;
            this.y = this._fixedY;
            this.z = 10; 
        }

        update() {
            super.update();
            if (this.scale.x !== CHAR_SCALE) {
                this.scale.set(CHAR_SCALE, CHAR_SCALE);
            }
            this.visible = true;
            this.opacity = 255;
        }
    }

    // ==============================================================================
    //  CONTENEDOR PRINCIPAL
    // ==============================================================================
    class Sprite_VermilionSheet extends Sprite {
        constructor() {
            super();
            this.visible = false;
            this.x = panelX;
            this.y = panelY;
            this._actor = $gameParty.leader();
            this._lastEquipHash = "";

            this.createBackground();
            this.createBigAvatar();
            this.createStats();
            this.createControls();
            this.createSlots();
        }

        toggle() {
            this.visible = !this.visible;
            if (this.visible) {
                this.refreshAll();
            }
        }

        update() {
            super.update();
            if (!this.visible) return;
            this.checkExternalChanges();
            this.updateInput();
        }

        updateInput() {
            if (TouchInput.isTriggered()) {
                for (const slot of this._slotSprites) {
                    if (slot.isBeingTouched()) {
                        slot.onClick();
                        this.refreshAll();
                        return;
                    }
                }
                if (this._btnLeft.isBeingTouched()) { this.rotate(-1); return; }
                if (this._btnRight.isBeingTouched()) { this.rotate(1); return; }
            }
        }

        checkExternalChanges() {
            if (!this._actor) return;
            const currentHash = JSON.stringify(this._actor.equips().map(e => e ? e.id : 0));
            if (currentHash !== this._lastEquipHash) {
                this._lastEquipHash = currentHash;
                this.refreshAll();
            }
        }

        refreshAll() {
            this._actor = $gameParty.leader();
            if (this._dummyChar) {
                this._dummyChar._visualActor = this._actor;
                const name = this._actor.characterName();
                const index = this._actor.characterIndex();
                this._dummyChar.setImage(name, index);
            }
            
            this.refreshBackground();
            this.refreshStats();
            this._slotSprites.forEach(s => s.setup(this._actor));
        }

        createBackground() {
            this._bgBitmap = new Bitmap(P_WIDTH, P_HEIGHT);
            this.bitmap = this._bgBitmap;
        }

        refreshBackground() {
            const ctx = this._bgBitmap.context;
            const w = P_WIDTH, h = P_HEIGHT;
            this._bgBitmap.clear();

            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, "rgba(39, 12, 6, 0.95)");
            grad.addColorStop(1, "rgba(10, 10, 15, 0.98)");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            ctx.lineWidth = 2;
            ctx.strokeStyle = "#555"; 
            ctx.strokeRect(0, 0, w, h);

            if (this._actor) {
                this._bgBitmap.fontSize = 26;
                this._bgBitmap.textColor = "#fff";
                this._bgBitmap.drawText(this._actor.name(), 0, 15, w, 30, 'center');
                
                this._bgBitmap.fontSize = 16;
                this._bgBitmap.textColor = "#aaa";
                const sub = `Nivel ${this._actor.level} ${this._actor.currentClass().name}`;
                this._bgBitmap.drawText(sub, 0, 45, w, 20, 'center');
            }
        }

        createBigAvatar() {
            this._dummyChar = new Game_VisualDummy(this._actor);

            this._avatarSprite = new Sprite_MenuAvatar(this._dummyChar);
            
            // --- AJUSTE DE POSICIÓN ---
            const cx = P_WIDTH / 2;
            const cy = 300; // ANTES: 380 -> Subido 30px
            
            this._avatarSprite.setFixedPosition(cx, cy);
            this._avatarSprite.anchor.set(0.5, 1.0);
            
            this.addChild(this._avatarSprite);
        }

        createControls() {
            // --- AJUSTE DE POSICIÓN FLECHAS ---
            const y = 400; // ANTES: 400 -> Subido 30px para acompañar al personaje
            const cx = P_WIDTH / 2;
            this._btnLeft = new Sprite_SheetBtn("left");
            this._btnLeft.x = cx - 60; this._btnLeft.y = y;
            this.addChild(this._btnLeft);

            this._btnRight = new Sprite_SheetBtn("right");
            this._btnRight.x = cx + 60; this._btnRight.y = y;
            this.addChild(this._btnRight);
        }

        createSlots() {
            this._slotSprites = [];
            const cX = P_WIDTH / 2;
            const leftX = 50;
            const rightX = P_WIDTH - 50;
            const topY = 100;
            const gap = 50;
            const botY = 320; 

            const definitions = [
                { etype: 3, x: leftX, y: topY },           // Head
                { etype: 4, x: leftX, y: topY + gap },     // Body
                { etype: 5, x: rightX, y: topY },          // Acc 1
                { etype: 6, x: rightX, y: topY + gap },    // Acc 2
                { etype: 1, x: cX - 80, y: botY },         // Weapon
                { etype: 2, x: cX + 80, y: botY }          // Shield
            ];

            for (const def of definitions) {
                const s = new Sprite_SheetSlot(def.etype);
                s.x = def.x;
                s.y = def.y;
                this.addChild(s);
                this._slotSprites.push(s);
            }
        }

        createStats() {
            this._statsSprite = new Sprite(new Bitmap(P_WIDTH - 40, 200));
            this._statsSprite.x = 20;
            this._statsSprite.y = 440;
            this.addChild(this._statsSprite);
        }

        refreshStats() {
            const b = this._statsSprite.bitmap;
            b.clear();
            if (!this._actor) return;

            b.fillRect(0, 0, b.width, 2, "rgba(255,255,255,0.2)");
            
            const params = [2, 3, 4, 5, 6, 7];
            let y = 15;
            b.fontSize = 18;

            params.forEach((pid, i) => {
                const col = i % 2; 
                const row = Math.floor(i / 2);
                const x = col === 0 ? 10 : b.width/2 + 10;
                const dy = y + row * 26;

                b.textColor = "#aaa";
                b.drawText(TextManager.param(pid), x, dy, 100, 24, 'left');
                b.textColor = "#fff";
                b.drawText(this._actor.param(pid), x + 90, dy, 50, 24, 'right');
            });
        }

        rotate(dir) {
            const d = this._dummyChar.direction();
            let newD = d;
            if (dir === -1) { 
                if (d === 2) newD = 4;
                else if (d === 4) newD = 8;
                else if (d === 8) newD = 6;
                else if (d === 6) newD = 2;
            } else {
                if (d === 2) newD = 6;
                else if (d === 6) newD = 8;
                else if (d === 8) newD = 4;
                else if (d === 4) newD = 2;
            }
            this._dummyChar.setDirection(newD);
            SoundManager.playCursor();
        }
    }

    // ==============================================================================
    //  SPRITE SLOT & BOTONES
    // ==============================================================================
    class Sprite_SheetSlot extends Sprite {
        constructor(etypeId) {
            super();
            this._etypeId = etypeId;
            this._slotIndex = -1;
            this.bitmap = new Bitmap(44, 44);
            this.anchor.set(0.5);
            this._actor = null;
        }
        setup(actor) {
            this._actor = actor;
            if (actor) {
                const slots = actor.equipSlots();
                this._slotIndex = slots.indexOf(this._etypeId);
            }
            this.refresh();
        }
        refresh() {
            this.bitmap.clear();
            const ctx = this.bitmap.context;
            ctx.fillStyle = "rgba(0,0,0,0.6)";
            ctx.fillRect(0,0,44,44);
            ctx.strokeStyle = "#888"; 
            ctx.lineWidth = 2;
            ctx.strokeRect(0,0,44,44);
            if (this._actor && this._slotIndex > -1) {
                const item = this._actor.equips()[this._slotIndex];
                if (item) this.drawIcon(item.iconIndex);
            }
        }
        drawIcon(index) {
            const iconSet = ImageManager.loadSystem("IconSet");
            const pw = ImageManager.iconWidth, ph = ImageManager.iconHeight;
            const sx = (index % 16) * pw, sy = Math.floor(index / 16) * ph;
            const dx = (44 - pw) / 2, dy = (44 - ph) / 2;
            const loader = () => this.bitmap.blt(iconSet, sx, sy, pw, ph, dx, dy);
            if (iconSet.isReady()) loader(); else iconSet.addLoadListener(loader);
        }
        isBeingTouched() {
            const x = TouchInput.x, y = TouchInput.y;
            const gx = this.parent.x + this.x, gy = this.parent.y + this.y;
            return (x >= gx - 25 && x <= gx + 25 && y >= gy - 25 && y <= gy + 25);
        }
        onClick() {
            if (this._slotIndex > -1 && this._actor) {
                this._actor.changeEquip(this._slotIndex, null);
                SoundManager.playEquip();
                this.scale.set(0.9, 0.9);
                setTimeout(() => this.scale.set(1.0, 1.0), 100);
            }
        }
    }

    class Sprite_SheetBtn extends Sprite {
        constructor(type) {
            super();
            this.bitmap = new Bitmap(40, 40);
            this.anchor.set(0.5);
            this._type = type;
            this.draw();
        }
        draw() {
            const ctx = this.bitmap.context;
            ctx.fillStyle = "rgba(0,0,0,0.6)";
            ctx.beginPath(); ctx.arc(20,20,18,0,Math.PI*2); ctx.fill();
            ctx.strokeStyle = "#aaa"; ctx.stroke();
            ctx.fillStyle = "#fff";
            ctx.beginPath();
            if (this._type === 'left') { ctx.moveTo(26,12); ctx.lineTo(14,20); ctx.lineTo(26,28); } 
            else { ctx.moveTo(14,12); ctx.lineTo(26,20); ctx.lineTo(14,28); }
            ctx.fill();
        }
        isBeingTouched() {
            const x = TouchInput.x, y = TouchInput.y;
            const gx = this.parent.x + this.x, gy = this.parent.y + this.y;
            return (x >= gx - 25 && x <= gx + 25 && y >= gy - 25 && y <= gy + 25);
        }
    }
})();