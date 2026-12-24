/*:
 * @target MZ
 * @plugindesc [v2] Core 
 * @author Vermilion Games 
 * @help
 * Vermilion_Core.js - v6.2
 * ----------------------------------------------------------------------------
 * 
 * ----------------------------------------------------------------------------
 */
const _Scene_Map_createButtons = Scene_Map.prototype.createButtons;
    Scene_Map.prototype.createButtons = function() {
        _Scene_Map_createButtons.call(this);
        if (this._menuButton) {
            this._menuButton.hide();
            this._menuButton.visible = false;
        }
    };

    // 2. Bloquear por completo que el menú se abra con el teclado o clic derecho
    Scene_Map.prototype.isMenuCalled = function() {
        return false;
    };

    Scene_Map.prototype.isMenuEnabled = function() {
        return false;
    };
// ==============================================================================
//  FILTRO DE COLOR (GRADIENT MAP)
// ==============================================================================
class GradientMapFilter extends PIXI.Filter {
  constructor(shadowColor = [0, 0, 0], highlightColor = [255, 255, 255]) {
    const fragmentSrc = `
      varying vec2 vTextureCoord;
      uniform sampler2D uSampler;
      uniform vec3 uShadowColor;
      uniform vec3 uHighlightColor;

      void main(void) {
        vec4 originalColor = texture2D(uSampler, vTextureCoord);
        float luma = originalColor.r;
        vec3 finalColor = mix(uShadowColor, uHighlightColor, luma);
        gl_FragColor = vec4(finalColor * originalColor.a, originalColor.a);
      }
    `;
    super(null, fragmentSrc);
    this.uniforms.uShadowColor = shadowColor;
    this.uniforms.uHighlightColor = highlightColor;
  }
  get shadowColor() { return this.uniforms.uShadowColor; }
  set shadowColor(value) { this.uniforms.uShadowColor = value; }
  get highlightColor() { return this.uniforms.uHighlightColor; }
  set highlightColor(value) { this.uniforms.uHighlightColor = value; }
}
window.GradientMapFilter = GradientMapFilter;

var Vermilion = Vermilion || {};
Vermilion.Core = {};

(() => {
    "use strict";

    Vermilion.Core.hairColorMap = {};
    Vermilion.Core.getActiveHairColorSwitch = function() { return null; };
    
    // ==============================================================================
    //  ESCALADO (GAME CHARACTER BASE)
    // ==============================================================================
    
    const _Game_CharacterBase_initMembers = Game_CharacterBase.prototype.initMembers;
    Game_CharacterBase.prototype.initMembers = function() {
    _Game_CharacterBase_initMembers.call(this);

    this._vermilionScale = {
        x: 1.0,
        y: 1.0
    };

    this._vermilionOffset = {
        x: 0,
        y: 0
    };
    this._vermilionHitbox = {
    left: 0,
    right: 0,
    up: 0,
    down: 0,
    mode: "center"
};
};

    Game_CharacterBase.prototype.setVermilionScale = function(x, y) {
        this._vermilionScale.x = x;
        this._vermilionScale.y = (y !== undefined) ? y : x;
    };

    Game_CharacterBase.prototype.setVermilionOffset = function(x, y) {
        this._vermilionOffset.x = x;
        this._vermilionOffset.y = (y !== undefined) ? y : x;
    };

    // ==============================================================================
    //  ESCALADO (EVENTOS - PARSEO DE COMENTARIOS)
    // ==============================================================================
    const _Game_Event_setupPage = Game_Event.prototype.setupPage;
    Game_Event.prototype.setupPage = function() {
        _Game_Event_setupPage.call(this);
        this.setupVermilionScale();
    };

    Game_Event.prototype.setupVermilionScale = function() {
    if (!this.page()) return;

    this._vermilionScale = { x: 1.0, y: 1.0 };
    this._vermilionOffset = { x: 0, y: 0 };
    this._vermilionHitbox = { left: 0, right: 0, up: 0, down: 0, mode: "center" };

    const list = this.list();
    if (!list) return;

    for (const command of list) {

        if (command.code === 108 || command.code === 408) {

            const note = command.parameters[0];

            // SCALE
            const scaleMatch = note.match(
                /<Scale:\s*([\d\.]+)(?:\s*,\s*([\d\.]+))?>/i
            );

            if (scaleMatch) {
                const sx = parseFloat(scaleMatch[1]);
                const sy = scaleMatch[2] ? parseFloat(scaleMatch[2]) : sx;
                this.setVermilionScale(sx, sy);
            }

            // OFFSET
            const offsetMatch = note.match(
                /<Offset:\s*(-?\d+)\s*,\s*(-?\d+)>/i
            );

            if (offsetMatch) {
                this.setVermilionOffset(
                    Number(offsetMatch[1]),
                    Number(offsetMatch[2])
                );
            }

            // HITBOX
            const hitboxMatch = note.match(
                /<Hitbox:\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(any|center)?\s*>/i
            );

            if (hitboxMatch) {
                this._vermilionHitbox = {
                    left: Number(hitboxMatch[1]),
                    right: Number(hitboxMatch[2]),
                    up: Number(hitboxMatch[3]),
                    down: Number(hitboxMatch[4]),
                    mode: hitboxMatch[5] ? hitboxMatch[5].toLowerCase() : "center"
                };
            }
        }
    }
};
   Game_Event.prototype.isPlayerInVermilionHitbox = function() {
    const hb = this.getScaledVermilionHitbox();
    if (!hb) return false;

    const px = $gamePlayer.x;
    const py = $gamePlayer.y;

    const minX = this.x - hb.left;
    const maxX = this.x + hb.right;
    const minY = this.y - hb.up;
    const maxY = this.y + hb.down;

    return px >= minX && px <= maxX && py >= minY && py <= maxY;
};
Game_Event.prototype.getScaledVermilionHitbox = function() {
    const hb = this._vermilionHitbox || {
        left: 0,
        right: 0,
        up: 0,
        down: 0,
        mode: "center"
    };

    const scale = this._vermilionScale || { x: 1, y: 1 };

    return {
        left: Math.round(hb.left * scale.x),
        right: Math.round(hb.right * scale.x),
        up: Math.round(hb.up * scale.y),
        down: Math.round(hb.down * scale.y),
        mode: hb.mode
    };
};
Game_Player.prototype.getScaledPlayerHitbox = function() {
    const s = this._vermilionScale || { x: 1, y: 1 };

    return {
        left: 0.5 * s.x,
        right: 0.5 * s.x,
        up: 0.5 * s.y,
        down: 0.5 * s.y
    };
};
const _Game_Player_checkEventTriggerTouch =
    Game_Player.prototype.checkEventTriggerTouch;

Game_Player.prototype.checkEventTriggerTouch = function(x, y) {
    let triggered = false;

    for (const ev of $gameMap.events()) {
        const hb = ev.getScaledVermilionHitbox();
        if (!hb) continue;

        const dx = x - ev.x;
        const dy = y - ev.y;

        const inHitbox =
            dx >= -hb.left &&
            dx <= hb.right &&
            dy >= -hb.up &&
            dy <= hb.down;

        if (hb.mode === "any" && inHitbox && ev.isTriggerIn([1, 2])) {
            ev.start();
            triggered = true;
        }
    }

    if (!triggered) {
        _Game_Player_checkEventTriggerTouch.call(this, x, y);
    }
};
const _Game_Player_checkEventTriggerHere =
    Game_Player.prototype.checkEventTriggerHere;

Game_Player.prototype.checkEventTriggerHere = function(triggers) {
    const px = this.x;
    const py = this.y;

    for (const ev of $gameMap.events()) {
        const hb = ev.getScaledVermilionHitbox();
        if (!hb) continue;

        const inHitbox =
            px >= ev.x - hb.left &&
            px <= ev.x + hb.right &&
            py >= ev.y - hb.up &&
            py <= ev.y + hb.down;

        if (hb.mode === "any" && inHitbox && ev.isTriggerIn(triggers)) {
            ev.start();
            return true;
        }
    }

    return _Game_Player_checkEventTriggerHere.call(this, triggers);
};
const _Game_Player_triggerAction = Game_Player.prototype.triggerAction;

Game_Player.prototype.triggerAction = function() {

    const targetX = $gameMap.roundXWithDirection(this.x, this.direction());
    const targetY = $gameMap.roundYWithDirection(this.y, this.direction());

    let foundEvent = false;

    for (const ev of $gameMap.events()) {
        const hb = ev.getScaledVermilionHitbox();
        if (!hb) continue;

        const inHitbox =
            targetX >= ev.x - hb.left &&
            targetX <= ev.x + hb.right &&
            targetY >= ev.y - hb.up &&
            targetY <= ev.y + hb.down;

        if (hb.mode === "any" && inHitbox && ev._trigger === 0) {
            ev.start();
            foundEvent = true;
            break;
        }
    }

    if (!foundEvent) {
        _Game_Player_triggerAction.call(this);
    }
};

const _Game_Event_start = Game_Event.prototype.start;

Game_Event.prototype.start = function() {
    
    if (this._vermilionHitbox && this._vermilionHitbox.mode === "any") {
        
        if (this._trigger === 0 && !$gamePlayer.isMoving()) {
            
            if (!Input.isPressed('ok')) {
                return; 
            }
        }
    }
      _Game_Event_start.call(this);
};
    // ==============================================================================
    //  SPRITE CHARACTER (RENDERIZADO)
    // ==============================================================================

    const _Sprite_Character_updateBitmap = Sprite_Character.prototype.updateBitmap;
    Sprite_Character.prototype.updateBitmap = function() {
        _Sprite_Character_updateBitmap.call(this);
        if (this.bitmap) {
            this.bitmap.smooth = false;
            if (this._visualLayers) {
                this._visualLayers.forEach(layer => {
                    if (layer.bitmap) layer.bitmap.smooth = false;
                });
            }
        }
    };

    const _Sprite_Character_updateOther =
    Sprite_Character.prototype.updateOther;

Sprite_Character.prototype.updateOther = function() {
    _Sprite_Character_updateOther.call(this);

    // ESCALADO
    if (this._character && this._character._vermilionScale) {
        const vs = this._character._vermilionScale;

        const sign = this.scale.x < 0 ? -1 : 1;

        this.scale.x = vs.x * sign;
        this.scale.y = vs.y;
    }

    // OFFSET VISUAL
    if (this._character && this._character._vermilionOffset) {
        this.x += this._character._vermilionOffset.x;
        this.y += this._character._vermilionOffset.y;
    }
};
})();