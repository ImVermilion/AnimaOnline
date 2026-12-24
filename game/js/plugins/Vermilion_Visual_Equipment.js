/*:
 * @target MZ
 * @plugindesc [v3.0] Visual Equipment (cualquier base, sin imágenes rotas)
 * @author Vermilion Games (Editado)
 * @orderAfter Vermilion_Core
 * @version 2.8
 *
 * @help
 * Vermilion Visual Equipment - v2.8
 * ----------------------------------------------------------------------------
 * BASES DE CUERPO (v3.0): sirve cualquier gráfico, sin lista fija.
 * Para cada pieza se busca <NombreDelGráfico>_<Pieza>.png y, si no existe,
 * <Base por defecto>_<Pieza>.png. Si tampoco existe, se omite con un aviso.
 * La lista de imágenes se guarda en data/VermilionVE.json al probar el juego
 * en RPG Maker: haz un playtest después de añadir imágenes y antes de publicar.
 *
 * NOVEDADES v2.8:
 * - Corrección de compatibilidad con Vermilion_Core.js.
 * - Los colores RGB copiados del visualizador ahora se normalizan
 * automáticamente (se dividen entre 255) para que el WebGL de PixiJS
 * no explote y los vuelva blancos.
 *
 * Etiquetas soportadas en items o eventos (requiere <Colorable: true>):
 * <Shadow: rgb(48, 43, 88)>
 * <Highlight: rgb(186, 125, 93)>
 * <Shadow: #302b58>
 * ----------------------------------------------------------------------------
 *
 * @param imageFolder
 * @text Equipment Image Folder
 * @type string
 * @default img/Vermilion_VE/
 * @desc Path to the folder where the equipment images are stored.
 *
 * @param defaultBase
 * @text Base por defecto
 * @type string
 * @default BasePJ
 */
(function () {
    "use strict";
     if (typeof Vermilion === 'undefined' || !Vermilion.Core) {
        throw new Error("Vermilion_Visual_Equipment.js requiere Vermilion_Core.js.");
    }

    const pluginName = "Vermilion_Visual_Equipment";
    window.VisualEquipmentManager = {
        parameters: PluginManager.parameters(pluginName),
        getImageFolder: function() {
            const path = this.parameters['imageFolder'] || 'img/Vermilion_VE/';
            return path.endsWith('/') ? path : path + '/';
        },
        rgbToHex: function(r, g, b) { return (r << 16) | (g << 8) | b; },
        toneToHex: function(tone) {
            if (!Array.isArray(tone)) return 0xFFFFFF;
            const r = Math.max(0, Math.min(255, tone[0]));
            const g = Math.max(0, Math.min(255, tone[1]));
            const b = Math.max(0, Math.min(255, tone[2]));
            return (r << 16) | (g << 8) | b;
        },
        hexStringToHex: function(hexStr) {
            if (!hexStr.startsWith("#")) return 0xFFFFFF;
            return parseInt(hexStr.replace("#", ""), 16);
        },
        
        parseColorString: function(str) {
            if (!str) return null;
            if (str.includes("#")) {
                const hexMatch = str.match(/#([0-9a-fA-F]{6})/);
                if (hexMatch) {
                    const hex = hexMatch[1];
                    return [parseInt(hex.substring(0, 2), 16), parseInt(hex.substring(2, 4), 16), parseInt(hex.substring(4, 6), 16)];
                }
            }
            const rgbMatch = str.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
            if (rgbMatch) {
                return [parseInt(rgbMatch[1], 10), parseInt(rgbMatch[2], 10), parseInt(rgbMatch[3], 10)];
            }
            return null;
        },

        // Función nueva para evitar el pelo blanco normalizando colores WebGL
        normalizeWebGLColor: function(colorArray) {
            if (!colorArray) return [0, 0, 0];
            const needsNormalization = colorArray.some(v => v > 1);
            if (needsNormalization) {
                return [colorArray[0] / 255, colorArray[1] / 255, colorArray[2] / 255];
            }
            return [colorArray[0], colorArray[1], colorArray[2]];
        },

        parseItemNotetags: function(item) {
            if (!item || !item.meta || !item.meta['equipment image']) return null;
            
            const note = item.note || "";
            const isColorable = !!note.match(/<Colorable:\s*true>/i) || item.meta['equipment image'].toLowerCase().includes("pelo");

            let tintTarget = null;
            if (item.meta.Tint) tintTarget = String(item.meta.Tint).trim();

            let forcedIndex = null;
            if (item.meta.index !== undefined) {
                forcedIndex = Number(item.meta.index);
            } else if (note.match(/<index:\s*(\d+)>/i)) {
                forcedIndex = Number(note.match(/<index:\s*(\d+)>/i)[1]);
            }

            const matchSkin = !!note.match(/<matchSkin:\s*true>/i) || item.meta.matchSkin === "true" || item.meta.matchSkin === true;

            let customShadow = null, customHighlight = null;
            const shadowMatch = note.match(/<Shadow:\s*([^>]+)>/i);
            if (shadowMatch) customShadow = VisualEquipmentManager.parseColorString(shadowMatch[1]);
            
            const highlightMatch = note.match(/<Highlight:\s*([^>]+)>/i);
            if (highlightMatch) customHighlight = VisualEquipmentManager.parseColorString(highlightMatch[1]);

            const data = { 
                identifier: item.meta['equipment image'].trim(), 
                offsetX: 0, offsetY: 0, z: 0, 
                identifierB: null, offsetXB: null, offsetYB: null, zB: null, 
                displayId: null, colorable: isColorable, tintTarget: tintTarget,
                forcedIndex: forcedIndex, matchSkin: matchSkin,
                customShadow: customShadow, customHighlight: customHighlight
            };
            
            if (item.meta['equipment offset']) { const match = item.meta['equipment offset'].match(/(-?\d+)\s*,\s*(-?\d+)/); if (match) { data.offsetX = Number(match[1]); data.offsetY = Number(match[2]); } }
            if (item.meta['equipment z']) { data.z = Number(item.meta['equipment z']); }
            
            const imageBMatch = note.match(/<equipment imageB:\s*([^>]+)>/i); if (imageBMatch) data.identifierB = imageBMatch[1].trim();
            const offsetBMatch = note.match(/<equipment offsetB:\s*(-?\d+)\s*,\s*(-?\d+)>/i); if (offsetBMatch) { data.offsetXB = Number(offsetBMatch[1]); data.offsetYB = Number(offsetBMatch[2]); }
            const zBMatch = note.match(/<equipment zB:\s*(-?\d+)>/i); if (zBMatch) data.zB = Number(zBMatch[1]);
            
            if (data.identifierB) { if (data.offsetXB === null) data.offsetXB = data.offsetX; if (data.offsetYB === null) data.offsetYB = data.offsetY; if (data.zB === null) data.zB = data.z; }
            
            const idMatch = note.match(/<DisplayId:\s*([\w\s]+)>/i); if (idMatch) data.displayId = idMatch[1].trim();
            
            return data;
        },

        parseEventComments: function(event) {
            if (!event || !event.page()) return [];
            const list = event.page().list;
            let currentNote = "";

            for (const cmd of list) {
                if (cmd.code === 108 || cmd.code === 408) {
                    currentNote += cmd.parameters[0] + "\n";
                }
            }

            const equipmentData = [];
            const blocks = currentNote.split(/<equipment image:/i);

            for (let i = 1; i < blocks.length; i++) {
                const block = "<equipment image:" + blocks[i];
                
                const identifierMatch = block.match(/<equipment image:\s*([^>]+)>/i);
                if (!identifierMatch) continue;

                const identifier = identifierMatch[1].trim();
                const isColorable = !!block.match(/<Colorable:\s*true>/i) || identifier.toLowerCase().includes("pelo");

                let tintTarget = null;
                const tintMatch = block.match(/<Tint:\s*([^>]+)>/i);
                if (tintMatch) tintTarget = tintMatch[1].trim();

                let forcedIndex = null;
                const indexMatch = block.match(/<index:\s*(\d+)>/i);
                if (indexMatch) forcedIndex = Number(indexMatch[1]);

                const matchSkin = !!block.match(/<matchSkin:\s*true>/i);

                let customShadow = null, customHighlight = null;
                const shadowMatch = block.match(/<Shadow:\s*([^>]+)>/i);
                if (shadowMatch) customShadow = VisualEquipmentManager.parseColorString(shadowMatch[1]);
                
                const highlightMatch = block.match(/<Highlight:\s*([^>]+)>/i);
                if (highlightMatch) customHighlight = VisualEquipmentManager.parseColorString(highlightMatch[1]);

                let data = { 
                    identifier: identifier, 
                    offsetX: 0, offsetY: 0, z: 0, 
                    identifierB: null, offsetXB: null, offsetYB: null, zB: null, 
                    displayId: null, colorable: isColorable, tintTarget: tintTarget,
                    forcedIndex: forcedIndex, matchSkin: matchSkin,
                    customShadow: customShadow, customHighlight: customHighlight
                };
                
                const offsetMatch = block.match(/<equipment offset:\s*(-?\d+)\s*,\s*(-?\d+)>/i); 
                if (offsetMatch) { data.offsetX = Number(offsetMatch[1]); data.offsetY = Number(offsetMatch[2]); }
                
                const zMatch = block.match(/<equipment z:\s*(-?\d+)>/i); 
                if (zMatch) { data.z = Number(zMatch[1]); }
                
                const imageBMatch = block.match(/<equipment imageB:\s*([^>]+)>/i); 
                if (imageBMatch) data.identifierB = imageBMatch[1].trim();
                
                const offsetBMatch = block.match(/<equipment offsetB:\s*(-?\d+)\s*,\s*(-?\d+)>/i); 
                if (offsetBMatch) { data.offsetXB = Number(offsetBMatch[1]); data.offsetYB = Number(offsetBMatch[2]); }
                
                const zBMatch = block.match(/<equipment zB:\s*(-?\d+)>/i); 
                if (zBMatch) data.zB = Number(zBMatch[1]);
                
                if (data.identifierB) { 
                    if (data.offsetXB === null) data.offsetXB = data.offsetX; 
                    if (data.offsetYB === null) data.offsetYB = data.offsetY; 
                    if (data.zB === null) data.zB = data.z; 
                }
                
                const idMatch = block.match(/<DisplayId:\s*([\w\s]+)>/i); 
                if (idMatch) data.displayId = idMatch[1].trim();
                
                equipmentData.push(data);
            }
            
            return equipmentData.sort((a, b) => a.z - b.z);
        },

        getHideSet: function(actor) {
            const hideIds = new Set();
            if (!actor) return hideIds;
            actor.equips().filter(Boolean).forEach(item => {
                if (!item.note) return;
                const matches = item.note.match(/<Hide:\s*([\w\s]+)>/gi);
                if (matches) { matches.forEach(match => { const tag = match.match(/<Hide:\s*([\w\s]+)>/i)[1].trim(); hideIds.add(tag); }); }
            });
            return hideIds;
        }
    };

    const VEM = window.VisualEquipmentManager;
    const DEFAULT_BASE = VEM.parameters.defaultBase || "BasePJ";
    const MANIFEST = "data/VermilionVE.json";

    // ---------- Qué imágenes existen (así nunca se pide una que falte) ----------
    let files;                       // undefined = cargando, null = sin lista
    const index = list => new Map(list.map(n => [n.toLowerCase(), n]));
    if (Utils.isNwjs()) {
        try {
            const fs = require("fs"), path = require("path");
            const root = path.dirname(process.mainModule.filename);
            const list = fs.readdirSync(path.join(root, VEM.getImageFolder()))
                .filter(n => /\.png_?$/i.test(n)).map(n => n.replace(/\.png_?$/i, "")).sort();
            files = index(list);
            if (Utils.isOptionValid("test")) fs.writeFileSync(path.join(root, MANIFEST), JSON.stringify(list));
        } catch (e) {
            console.warn("[VisualEquipment] No se pudo leer la carpeta:", e.message);
            files = null;
        }
    } else {
        fetch(MANIFEST, { cache: "no-store" }).then(r => r.ok ? r.json() : Promise.reject())
            .then(list => { files = index(list); }).catch(() => { files = null; });
    }

    const warned = new Set(), bitmaps = new Map();
    VEM.resolveImage = function(characterName, piece) {
        const base = characterName.replace(/^[$!]+/, "");
        if (!files) return `${DEFAULT_BASE}_${piece}`;
        const found = files.get(`${base}_${piece}`.toLowerCase()) || files.get(`${DEFAULT_BASE}_${piece}`.toLowerCase());
        if (!found && !warned.has(piece)) {
            warned.add(piece);
            console.warn(`[VisualEquipment] Falta la imagen ${DEFAULT_BASE}_${piece}.png`);
        }
        return found || null;
    };
    const loadImage = name => {
        if (!bitmaps.has(name)) {
            // Carga directa: un fallo no detiene el juego
            const bitmap = Bitmap.load(VEM.getImageFolder() + Utils.encodeURI(name) + ".png");
            bitmap.smooth = false;
            bitmaps.set(name, bitmap);
        }
        return bitmaps.get(name);
    };

    // ---------- Capas sobre el personaje ----------
    const byZ = list => list.sort((a, b) => a.z - b.z);
    const eventCache = new WeakMap();

    Sprite_Character.prototype.collectEquippedData = function() {
        const c = this._character;
        if (c instanceof Game_Player) {
            const actor = $gameParty.leader();
            return actor ? byZ(actor.equips().map(i => VEM.parseItemNotetags(i)).filter(Boolean)) : [];
        }
        if (c instanceof Game_Event && c.page()) {
            const page = c.page();
            if (!eventCache.has(page)) eventCache.set(page, VEM.parseEventComments(c));
            return eventCache.get(page);
        }
        return [];
    };

    Sprite_Character.prototype.clearVisualLayers = function() {
        (this._visualLayers || []).forEach(layer => this.removeChild(layer));
        this._visualLayers = [];
        this._lastVisualData = null;
    };

    Sprite_Character.prototype.updateVisualLayers = function() {
        const name = this._character.characterName();
        const equipped = name ? this.collectEquippedData() : [];
        const signature = name + JSON.stringify(equipped);
        if (!this._visualLayers) this._visualLayers = [];
        if (signature !== this._lastVisualData) {
            this.clearVisualLayers();
            this._lastVisualData = signature;
            this._visualLayers = equipped.map(data => {
                const layer = new Sprite();
                layer.anchor.set(0.5, 1);
                layer.visualData = data;
                layer.visible = false;
                if (data.colorable && window.GradientMapFilter) {
                    layer.gradientFilter = new GradientMapFilter();
                    layer.filters = [layer.gradientFilter];
                }
                this.addChild(layer);
                return layer;
            });
        }
        if (this._visualLayers.length) this.updateAllLayerFrames();
    };

    // Cada personaje usa SU color de pelo (también los jugadores remotos)
    function hairColorOf(character) {
        let id = character._hairColorId;
        if (id === undefined) id = Vermilion.Core.getActiveHairColorSwitch();
        return Vermilion.Core.hairColorMap[id] || null;
    }

    Sprite_Character.prototype.updateAllLayerFrames = function() {
        const character = this._character;
        const actor = character instanceof Game_Player ? $gameParty.leader() : null;
        const hidden = actor ? VEM.getHideSet(actor) : new Set();
        const hair = hairColorOf(character);
        const tints = {
            skin: (actor && actor._skinTint) || character._skinTint,
            eyes: (actor && actor._eyesTint) || character._eyesTint,
            hair: (actor && actor._hairTint) || character._hairTint
        };
        let resort = false;

        for (const layer of this._visualLayers) {
            const data = layer.visualData;
            const back = character.direction() === 8 && data.identifierB;
            const piece = back ? data.identifierB : data.identifier;
            const z = back ? data.zB : data.z;
            if (layer.z !== z) { layer.z = z; resort = true; }

            const key = character.characterName() + "|" + piece;
            if (layer._key !== key && files !== undefined) {
                layer._key = key;
                const file = VEM.resolveImage(character.characterName(), piece);
                layer._image = file && loadImage(file);
                if (layer._image) layer.bitmap = layer._image;
            }

            if (layer.gradientFilter) {
                const base = hair || { shadow: [0, 0, 0], highlight: [255, 255, 255] };
                layer.gradientFilter.shadowColor = VEM.normalizeWebGLColor(data.customShadow || base.shadow);
                layer.gradientFilter.highlightColor = VEM.normalizeWebGLColor(data.customHighlight || base.highlight);
            }
            if (data.tintTarget) {
                const type = data.tintTarget.toLowerCase();
                layer.tint = type.startsWith("#") ? VEM.hexStringToHex(type) :
                    tints[type] ? VEM.toneToHex(tints[type]) : 0xFFFFFF;
            }

            const hide = data.displayId && hidden.has(data.displayId);
            layer.visible = !hide && !!layer._image && layer._image.isReady();
            if (layer.visible) this.updateLayerFrame(layer, back ? data.offsetXB : data.offsetX, back ? data.offsetYB : data.offsetY);
        }
        if (resort) this.children.sort((a, b) => (a.z || 0) - (b.z || 0));
    };

    Sprite_Character.prototype.updateLayerFrame = function(sprite, offsetX, offsetY) {
        sprite.x = offsetX;
        sprite.y = offsetY;
        const pw = this.patternWidth(), ph = this.patternHeight(), data = sprite.visualData;
        let index = 0;
        if (!this._isBigCharacter) {
            index = data.matchSkin ? this._character.characterIndex() : data.forcedIndex || 0;
        }
        const blockX = this._isBigCharacter ? 0 : (index % 4) * 3;
        const blockY = this._isBigCharacter ? 0 : Math.floor(index / 4) * 4;
        sprite.setFrame((blockX + this.characterPatternX()) * pw, (blockY + this.characterPatternY()) * ph, pw, ph);
    };

    const _update = Sprite_Character.prototype.update;
    Sprite_Character.prototype.update = function() {
        _update.call(this);
        const c = this._character;
        if (c instanceof Game_Player || c instanceof Game_Event) this.updateVisualLayers();
    };

    const _render = Sprite.prototype.render;
    Sprite.prototype.render = function(renderer) {
        if (this instanceof Sprite_Character && this._visualLayers && this._visualLayers.length) {
            if (!this.visible || this.worldAlpha <= 0 || !this.renderable) return;
            const children = this.children.slice().sort((a, b) => (a.z || 0) - (b.z || 0));
            for (const child of children) if (child.z < 0) child.render(renderer);
            this._render(renderer);
            for (const child of children) if (!(child.z < 0)) child.render(renderer);
        } else {
            _render.call(this, renderer);
        }
    };
})();
