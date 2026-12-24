/*:
 * @target MZ
 * @plugindesc Borde NÍTIDO (estilo Pixel Perfect) con corrección de Z-Index.
 * @author Vermilion Games (Fix: Depth Sort)
 *
 * @help
 * Coloca el comentario <highlight> en un evento para activarlo.
 */

(() => {
  const HIGHLIGHT_RANGE = 1;

  const COLOR_PALETTE = {
    'white': [1.0, 1.0, 1.0],
    'red': [1.0, 0.0, 0.0],
    'green': [0.0, 1.0, 0.0],
    'blue': [0.0, 0.6, 1.0],
    'yellow': [1.0, 1.0, 0.0],
    'purple': [1.0, 0.0, 1.0],
    'enemy': [1.0, 0.0, 0.0],
    'friendly': [0.0, 1.0, 0.0],
    'neutral': [1.0, 1.0, 0.0],
    'item': [0.0, 0.6, 1.0]
  };

  class CrispOutlineFilter extends PIXI.Filter {
    constructor(color = [1.0, 1.0, 1.0]) {
      const vert = `
        attribute vec2 aVertexPosition;
        attribute vec2 aTextureCoord;
        uniform mat3 projectionMatrix;
        varying vec2 vTextureCoord;
        void main(void) {
            gl_Position = vec4((projectionMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
            vTextureCoord = aTextureCoord;
        }
      `;
      const frag = `
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler;
        uniform vec3 outlineColor;
        uniform float alpha;
        uniform vec2 dimensions;
        void main(void) {
            vec4 currentColor = texture2D(uSampler, vTextureCoord);
            if (currentColor.a > 0.5) {
                gl_FragColor = currentColor;
            } else {
                vec2 onePixel = vec2(1.2 / dimensions.x, 1.2 / dimensions.y);
                float a1 = texture2D(uSampler, vTextureCoord + vec2(onePixel.x, 0.0)).a;
                float a2 = texture2D(uSampler, vTextureCoord + vec2(-onePixel.x, 0.0)).a;
                float a3 = texture2D(uSampler, vTextureCoord + vec2(0.0, onePixel.y)).a;
                float a4 = texture2D(uSampler, vTextureCoord + vec2(0.0, -onePixel.y)).a;
                float maxAlpha = max(a1, max(a2, max(a3, a4)));
                if (maxAlpha > 0.5) {
                    gl_FragColor = vec4(outlineColor, alpha); 
                } else {
                    gl_FragColor = vec4(0.0);
                }
            }
        }
      `;
      super(vert, frag);
      this.uniforms.outlineColor = new Float32Array(color);
      this.uniforms.dimensions = new Float32Array([0, 0]);
      this.uniforms.alpha = 1.0;
      this.padding = 10;
    }
    apply(filterManager, input, output, clear) {
      this.uniforms.dimensions[0] = input.sourceFrame.width;
      this.uniforms.dimensions[1] = input.sourceFrame.height;
      filterManager.applyFilter(this, input, output, clear);
    }
  }

  const _Game_Event_setupPage = Game_Event.prototype.setupPage;
  Game_Event.prototype.setupPage = function () {
    _Game_Event_setupPage.call(this);
    this._highlightData = null;
    if (this.page()) {
      for (const command of this.list()) {
        if (command.code === 108 || command.code === 408) {
          const comment = command.parameters[0];
          const match = comment.match(/<highlight(?::\s*(\w+))?>/i);
          if (match) {
            const colorKey = match[1] ? match[1].toLowerCase() : 'white';
            const rgbColor = COLOR_PALETTE[colorKey] || [1.0, 1.0, 1.0];
            const hexColor = (rgbColor[0]*255 << 16) + (rgbColor[1]*255 << 8) + (rgbColor[2]*255);
            this._highlightData = { active: true, rgb: rgbColor, hex: hexColor };
            break;
          }
        }
      }
    }
  };

  const _Sprite_Character_update = Sprite_Character.prototype.update;
  Sprite_Character.prototype.update = function () {
    _Sprite_Character_update.call(this);
    if (this._character instanceof Game_Event && this._character._highlightData) {
      this.updateHighlight(this._character._highlightData);
    } else {
      this.removeHighlight();
    }
  };

  Sprite_Character.prototype.updateHighlight = function (data) {
    const isNear = this.isNearPlayer();
    const isHover = this.isMouseOver();
    const GlowClass = (PIXI.filters && PIXI.filters.GlowFilter) ? PIXI.filters.GlowFilter : null;

    if (isNear || isHover) {
      // --- CORRECCIÓN DE Z-INDEX ---
      // Se ha eliminado el "this.z = 9".
      // Ahora el evento mantiene su Z natural (calculado por RPG Maker según su Y).
      
      if (!this._highlightFilter) {
        if (GlowClass) {
          this._highlightFilter = new GlowClass({
            distance: 10, outerStrength: 1.5, innerStrength: 0,
            color: data.hex, quality: 0.5
          });
        } else {
          this._highlightFilter = new CrispOutlineFilter(data.rgb);
        }
        this.filters = [this._highlightFilter];
        this._highlightTime = 0;
      }

      this._highlightTime += 0.12; 
      const sineWave = Math.sin(this._highlightTime);

      if (this._highlightFilter instanceof CrispOutlineFilter) {
          this._highlightFilter.uniforms.alpha = 0.8 + (sineWave * 0.2);
          this._highlightFilter.uniforms.outlineColor = new Float32Array(data.rgb);
      } else {
          this._highlightFilter.outerStrength = 1.5 + (sineWave * 0.5);
          this._highlightFilter.color = data.hex;
      }
    } else {
      this.removeHighlight();
    }
  };

  Sprite_Character.prototype.isNearPlayer = function () {
    const dx = Math.abs($gamePlayer.x - this._character.x);
    const dy = Math.abs($gamePlayer.y - this._character.y);
    return dx <= HIGHLIGHT_RANGE && dy <= HIGHLIGHT_RANGE;
  };

  Sprite_Character.prototype.isMouseOver = function () {
    const tw = $gameMap.tileWidth();
    const th = $gameMap.tileHeight();
    const x = this._character.screenX();
    const y = this._character.screenY() - this.height / 2;
    const mx = TouchInput.x;
    const my = TouchInput.y;
    return mx >= x - tw / 2 && mx <= x + tw / 2 && my >= y - th && my <= y;
  };

  Sprite_Character.prototype.removeHighlight = function () {
    if (this._highlightFilter) {
      this.filters = null;
      this._highlightFilter = null;
      this._highlightTime = 0;
    }
  };
})();