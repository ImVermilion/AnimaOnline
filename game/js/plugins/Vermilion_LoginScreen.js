/*:
 * @target MZ
 * @plugindesc [v16.0] Selector de personajes (requiere Vermilion_UI)
 * @author Vermilion Games
 * @orderAfter Vermilion_CharacterCreation
 * @orderAfter Vermilion_Visual_Equipment
 * @orderAfter Vermilion_Core
 *
 * @help
 * Vermilion Login Screen - v14.0
 * ----------------------------------------------------------------------------
 * SOLUCIÓN BASADA EN NOMBRE DE ARCHIVO Y BORRADO FÍSICO.
 *
 * 1. DETECCIÓN DE RAZA POR NOMBRE DE ARCHIVO:
 * - Ya no dependemos de variables inyectadas.
 * - El plugin mira el nombre del gráfico del personaje (ej: "Base_Gouvlard").
 * - Extrae "Gouvlard" y lo usa como raza y para buscar el fondo.
 * - Funciona con partidas antiguas automáticamente.
 *
 * 2. BORRADO FÍSICO (NODE.JS):
 * - Se usa el sistema de archivos (fs) para eliminar el archivo .rmmzsave
 * directamente del disco duro, asegurando que no "reviva".
 *
 * @param UI Zoom Factor
 * @text Zoom Base de UI
 * @desc Cuánto agrandar el personaje en el menú.
 * @type number
 * @decimals 1
 * @default 3.8
 *
 * @param Max Slots
 * @text Ranuras de Personaje
 * @desc Cuántas partidas guardadas mostrar.
 * @type number
 * @default 10
 *
 * @param Empty Text
 * @text Texto Vacío
 * @desc Texto para ranura vacía.
 * @default < Nueva Ranura >
 *
 * @param Menu BGM
 * @text Música del Menú
 * @desc Nombre del archivo de audio (BGM).
 * @default Theme1
 * @type file
 * @dir audio/bgm
 */

(() => {
    "use strict";

    const pluginName = "Vermilion_LoginScreen";
    const parameters = PluginManager.parameters(pluginName);
    const MAX_SLOTS = Number(parameters["Max Slots"] || 10);
    const EMPTY_TEXT = parameters["Empty Text"] || "< Nueva Ranura >";
    const UI_BASE_ZOOM = Number(parameters["UI Zoom Factor"] || 3.8);
    const MENU_BGM_NAME = parameters["Menu BGM"] || "";

    // ==============================================================================
    //  HELPER: DETECTAR RAZA POR FILENAME
    // ==============================================================================
    function detectRaceFromFilename(charName) {
        if (!charName) return "Human";
        
        // Limpiamos el nombre
        let cleanName = charName;
        
        // Si empieza por "Base_", lo quitamos (ej: "Base_Gouvlard" -> "Gouvlard")
        if (cleanName.startsWith("Base_")) {
            cleanName = cleanName.replace("Base_", "");
        }
        
        // Si tiene guiones bajos extra, nos quedamos con la primera parte
        // Ej: "Gouvlard_Male_01" -> "Gouvlard"
        if (cleanName.includes("_")) {
            cleanName = cleanName.split("_")[0];
        }

        // Devolvemos el nombre limpio (Capitalizado)
        return cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
    }

    // ==============================================================================
    //  EXTENSIÓN DEL SISTEMA DE GUARDADO
    // ==============================================================================
    const _DataManager_makeSavefileInfo = DataManager.makeSavefileInfo;
    DataManager.makeSavefileInfo = function() {
        const info = _DataManager_makeSavefileInfo.call(this);
        const leader = $gameParty.leader();
        
        if (leader) {
            info.actorName = leader.name();
            info.charName = leader.characterName(); // IMPORTANTE: Esto es lo que usaremos
            info.charIndex = leader.characterIndex();
            info.level = leader.level;
            
            const classObj = $dataClasses[leader._classId];
            info.className = classObj ? classObj.name : "Aventurero";

            if ($gamePlayer._vermilionScale) {
                info.vScale = JsonEx.makeDeepCopy($gamePlayer._vermilionScale);
            } else {
                info.vScale = { x: 1, y: 1 };
            }

            // Ya no guardamos raceId aquí, lo deducimos dinámicamente

            info.equips = leader._equips.map(item => {
                const obj = item.object();
                if (!obj) return { type: 'none', id: 0 };
                return { type: item.isWeapon() ? 'weapon' : 'armor', id: item.itemId() };
            });
            
            info.skinTint = leader._skinTint ? JsonEx.makeDeepCopy(leader._skinTint) : null;
            info.hairColorId = leader._hairColorId || 0;
        }
        return info;
    };

    // ==============================================================================
    //  INTERFAZ
    // ==============================================================================
    const style = document.createElement("style");
    style.textContent = `
    .vm-sel{position:absolute;top:0;left:0;right:0;bottom:0}
    .vm-sel>*{position:absolute;pointer-events:auto}
    .vm-sel-panel{top:2vh;bottom:2vh;right:1.5vw;width:clamp(240px,28vw,380px);display:flex;flex-direction:column;
      background:linear-gradient(#17131cee,#0a090dee);border:1px solid #8a6d3b;border-radius:10px;box-shadow:0 10px 40px #000c}
    .vm-sel-title{padding:1.6vh 14px;font:600 clamp(15px,2.6vh,22px) Georgia,serif;color:#ffd36b;border-bottom:1px solid #5c4a2a}
    .vm-sel-list{flex:1;overflow:auto;padding:8px}
    .vm-card{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:clamp(6px,1.4vh,14px) 12px;margin-bottom:6px;
      border:1px solid #ffffff1c;border-radius:8px;background:#ffffff08;cursor:pointer}
    .vm-card:hover{background:#ffffff14}
    .vm-card.vm-active{border-color:#ffd36b;background:linear-gradient(90deg,#5a431566,#ffffff0a);box-shadow:0 0 12px #ffd36b44}
    .vm-card b{display:block;font-size:clamp(14px,2.4vh,20px);color:#fff}
    .vm-card small{color:#a99f8d}
    .vm-card i{font-style:normal;color:#ffd36b;font-size:clamp(11px,1.8vh,14px)}
    .vm-card.vm-empty{justify-content:center;color:#6f685c;border-style:dashed}
    .vm-sel-bar{left:0;right:clamp(250px,30vw,400px);bottom:3vh;display:flex;justify-content:center;flex-wrap:wrap;gap:10px}
    .vm-sel .vm-btn{font-size:clamp(13px,2.3vh,18px);padding:1.2vh 18px}
    .vm-sel .vm-main{background:linear-gradient(#2f8f22,#145012);color:#fff}
    .vm-sel-account{left:1.5vw;top:2vh}`;
    document.head.appendChild(style);

    // ==============================================================================
    //  SCENE: LOGIN
    // ==============================================================================
    class Scene_WoWLogin extends Scene_Base {
        create() {
            super.create();
            if (!$gameParty) { $gameParty = new Game_Party(); $gameParty._actors = []; }
            if (!$gameActors) { $gameActors = new Game_Actors(); }

            this.playMenuMusic();
            this.loadSaveFiles();
            this.createBackground();
            this.createWindowLayer();
            this.createInterface();
            this.refreshCharacters();
        }

        // Centro de la zona libre, a la izquierda de la lista
        stageX() {
            const panel = Math.min(380, Math.max(240, window.innerWidth * 0.28)) + window.innerWidth * 0.015;
            return Math.round(Graphics.width * (1 - panel / window.innerWidth) / 2);
        }

        createInterface() {
            const { h, btn } = Vermilion.ui;
            const ready = fn => () => { if (!this._syncing) fn(); };
            this._enterBtn = btn("Entrar al Mundo", ready(() => this.commandEnterWorld()), { cls: "vm-btn vm-main" });
            this._createBtn = btn("Crear Personaje", ready(() => this.commandCreateNew()), { cls: "vm-btn vm-main" });
            this._deleteBtn = btn("Borrar", ready(() => this.commandDelete()));
            this._list = h("div", { cls: "vm-sel-list" });
            this._dom = h("div", { cls: "vm-sel" },
                h("div", { cls: "vm-sel-account" }, btn("Cambiar cuenta", () => SceneManager.goto(window.Scene_AccountAuth))),
                h("div", { cls: "vm-sel-panel" }, h("div", { cls: "vm-sel-title" }, "Personajes"), this._list),
                h("div", { cls: "vm-sel-bar" }, btn("⟲", () => this.rotateCharacter("left")), this._enterBtn, this._createBtn,
                    this._deleteBtn, btn("⟳", () => this.rotateCharacter("right"))));
            Vermilion.ui.root.appendChild(this._dom);
        }

        terminate() {
            super.terminate();
            if (this._dom) this._dom.remove();
        }

        async refreshCharacters() {
            this._syncing = true;
            this._enterBtn.disabled = this._createBtn.disabled = this._deleteBtn.disabled = true;
            this._list.textContent = "Cargando personajes...";
            if (window.Vermilion && Vermilion.Chars) await Vermilion.Chars.sync(MAX_SLOTS);
            if (SceneManager._scene !== this) return;
            this.loadSaveFiles();
            this.createSlotList();
            this._syncing = false;
            const lastId = DataManager.latestSavefileId();
            this.selectSlot(lastId > 0 && lastId <= MAX_SLOTS ? lastId - 1 : 0);
        }

        raceName(info) {
            const race = detectRaceFromFilename(info.charName);
            const races = window.Vermilion && Vermilion.CC && Vermilion.CC.Data.races;
            const key = races && Object.keys(races).find(k => k.toLowerCase() === race.toLowerCase());
            return key ? races[key].name : race;
        }

        createSlotList() {
            const { h } = Vermilion.ui;
            this._list.textContent = "";
            this._cards = this._saveFiles.map((info, i) => {
                const card = h("div", { cls: "vm-card" + (info ? "" : " vm-empty"), onclick: () => this.onSlotClicked(i) },
                    info ? [h("div", null, h("b", null, info.actorName || "Aventurero"),
                        h("small", null, `Nv. ${info.level || 1} ${info.className || ""}`)), h("i", null, this.raceName(info))] : EMPTY_TEXT);
                this._list.appendChild(card);
                return card;
            });
        }

        playMenuMusic() {
            let bgmName = MENU_BGM_NAME;
            if (!bgmName && window.Vermilion && Vermilion.CC && Vermilion.CC.Data && Vermilion.CC.Data.creationBgm) {
                bgmName = Vermilion.CC.Data.creationBgm.name;
            }
            if (bgmName) {
                AudioManager.playBgm({ name: bgmName, volume: 90, pitch: 100, pan: 0 });
            }
        }
        
        loadSaveFiles() {
            this._saveFiles = [];
            for (let i = 1; i <= MAX_SLOTS; i++) {
                this._saveFiles.push(DataManager.savefileInfo(i));
            }
        }

        createBackground() {
            this._backgroundSprite = new Sprite();
            this._backgroundSprite.anchor.set(0.5);
            this._backgroundSprite.x = Graphics.width / 2;
            this._backgroundSprite.y = Graphics.height / 2;
            this.addChild(this._backgroundSprite);
        }

        // --- ACTUALIZAR FONDO (USANDO CHARNAME) ---
        updateBackground(charName) {
            let bgName = null;
            const raceId = detectRaceFromFilename(charName); // Detectamos por nombre de archivo

            if (window.Vermilion && window.Vermilion.CC && window.Vermilion.CC.Data) {
                let rData = null;
                // Búsqueda case-insensitive
                const keys = Object.keys(Vermilion.CC.Data.races);
                const match = keys.find(k => k.toLowerCase() === raceId.toLowerCase());
                if (match) rData = Vermilion.CC.Data.races[match];
                
                // Fallback
                if (!rData) rData = Vermilion.CC.Data.races["human"];
                if (rData && rData.background) bgName = rData.background;
            }

            this._backgroundSprite.bitmap = null;
            if (bgName) {
                const bgBitmap = ImageManager.loadPicture(bgName);
                this._backgroundSprite.bitmap = bgBitmap;
                bgBitmap.addLoadListener(() => {
                    if (this._backgroundSprite.bitmap !== bgBitmap) return;
                    const scaleX = Graphics.width / bgBitmap.width;
                    const scaleY = Graphics.height / bgBitmap.height;
                    const scale = Math.max(scaleX, scaleY);
                    this._backgroundSprite.scale.set(scale, scale);
                });
            } else {
                 this._backgroundSprite.bitmap = ImageManager.loadTitle1($dataSystem.title1Name);
                 const title = this._backgroundSprite.bitmap;
                 title.addLoadListener(() => {
                     const s = Math.max(Graphics.width / title.width, Graphics.height / title.height);
                     this._backgroundSprite.scale.set(s, s);
                 });
            }
        }

        spawnCharacterSprite(info, slotIndex) {
            if (this._actorSprite) {
                this.removeChild(this._actorSprite);
                this._actorSprite = null;
            }

            if (!info) {
                $gameParty = new Game_Party(); 
                return;
            }

            // GLOBAL HIJACK
            const uniqueActorId = 5000 + slotIndex; 
            if ($dataActors[uniqueActorId]) delete $dataActors[uniqueActorId];
            
            const baseData = $dataActors[1] || { 
                id: 1, name: "T", classId: 1, initialLevel: 1, 
                characterName: "", characterIndex: 0, faceName: "", faceIndex: 0,
                traits: [], equips: [0,0,0,0,0] 
            };
            $dataActors[uniqueActorId] = JsonEx.makeDeepCopy(baseData);
            $dataActors[uniqueActorId].id = uniqueActorId;
            $dataActors[uniqueActorId].equips = [0,0,0,0,0]; 

            const newActor = new Game_Actor(uniqueActorId);
            newActor.setup(uniqueActorId);
            newActor._name = info.actorName || "Aventurero";
            
            // Fallback de seguridad para partidas antiguas
            let cName = info.charName;
            let cIndex = info.charIndex;
            
            if (cName === undefined) {
                // Si es un save antiguo, RPG Maker guarda esto por defecto
                if (info.characters && info.characters.length > 0) {
                    cName = info.characters[0][0];
                    cIndex = info.characters[0][1];
                } else {
                    cName = "";
                    cIndex = 0;
                }
            }
            
            newActor.setCharacterImage(cName, cIndex);
            newActor._skinTint = info.skinTint ? JsonEx.makeDeepCopy(info.skinTint) : null;
            newActor._hairColorId = info.hairColorId || 0;

            newActor.clearEquipments();
            newActor.initEquips([0,0,0,0,0]);
            if (info.equips) {
                for (let i = 0; i < info.equips.length; i++) {
                    const eq = info.equips[i];
                    if (eq && eq.id > 0) {
                        let itemObj = null;
                        if (eq.type === 'weapon') itemObj = $dataWeapons[eq.id];
                        else if (eq.type === 'armor') itemObj = $dataArmors[eq.id];
                        if (itemObj) newActor.forceChangeEquip(i, itemObj);
                    }
                }
            }
            newActor.refresh();

            if (!$gameActors._data) $gameActors._data = [];
            $gameActors._data[uniqueActorId] = newActor;

            $gameParty = new Game_Party();
            $gameParty._actors = [uniqueActorId]; 

            const newPlayer = new Game_Player();
            newPlayer.scrolledX = () => 0;
            newPlayer.scrolledY = () => 0;
            newPlayer.canMove = () => false;
            newPlayer.isMapPassable = () => true;
            newPlayer.update = function() { Game_Character.prototype.update.call(this); };
            
            newPlayer.setDirection(2);
            newPlayer.setStepAnime(true);
            
            if (info.vScale) {
                newPlayer.setVermilionScale(info.vScale.x, info.vScale.y);
            } else {
                newPlayer.setVermilionScale(1, 1);
            }
            newPlayer.refresh(); 

            $gamePlayer = newPlayer;

            const zoom = UI_BASE_ZOOM * Graphics.height / 624;
            this._actorSprite = new Sprite_Character($gamePlayer);
            this._actorSprite.updateOther = function() {
                Sprite_Character.prototype.updateOther.call(this);
                let raceX = 1; let raceY = 1;
                if (this._character && this._character._vermilionScale) {
                    raceX = this._character._vermilionScale.x;
                    raceY = this._character._vermilionScale.y;
                }
                const currentSign = this.scale.x < 0 ? -1 : 1;
                this.scale.x = Math.abs(raceX) * zoom * currentSign;
                this.scale.y = Math.abs(raceY) * zoom;
            };
            this._actorSprite.updatePosition = function() { this.z = 10; };
            
            const _updateBitmap = this._actorSprite.updateBitmap;
            this._actorSprite.updateBitmap = function() { 
                _updateBitmap.call(this); 
                
                // 1. Quitamos el suavizado al cuerpo base
                if (this.bitmap) { 
                    this.bitmap.smooth = false; 
                } 
                
                // 2. SACAMOS ESTO FUERA DEL IF ANTERIOR
                // Quitamos el suavizado a todas las capas visuales (ropa, pelo, etc)
                if (this._visualLayers) {
                    this._visualLayers.forEach(l => { 
                        if (l) {
                            if (l.bitmap) {
                                l.bitmap.smooth = false;
                            }
                            // Forzamos la textura interna de PIXI por si el plugin de equipo carga asíncronamente
                            if (l.texture && l.texture.baseTexture) {
                                l.texture.baseTexture.scaleMode = PIXI.SCALE_MODES.NEAREST;
                            }
                        }
                    });
                }
            };

            this._actorSprite.anchor.set(0.5, 1);
            this._actorSprite.x = this.stageX();
            this._actorSprite.y = Math.round(Graphics.height * 0.7);

            this.addChild(this._actorSprite);
        }
        
        rotateCharacter(dir) {
            if (!$gamePlayer) return;
            const current = $gamePlayer.direction();
            let next = 2;
            if (dir === "left") {
                if (current === 2) next = 4;
                else if (current === 4) next = 8;
                else if (current === 8) next = 6;
                else next = 2;
            } else {
                if (current === 2) next = 6;
                else if (current === 6) next = 8;
                else if (current === 8) next = 4;
                else next = 2;
            }
            $gamePlayer.setDirection(next);
            SoundManager.playCursor();
        }

        selectSlot(index) {
            this._selectedSlotIndex = index;
            const info = this._selectedSaveInfo = this._saveFiles[index];
            this._cards.forEach((c, i) => c.classList.toggle("vm-active", i === index));
            this._cards[index].scrollIntoView({ block: "nearest" });
            this.spawnCharacterSprite(info, index);
            this.updateBackground(info ? info.charName : null);
            this._enterBtn.disabled = this._deleteBtn.disabled = !info;
            this._createBtn.disabled = !!info;
            this._enterBtn.style.display = this._deleteBtn.style.display = info ? "" : "none";
            this._createBtn.style.display = info ? "none" : "";
        }

        onSlotClicked(index) {
            if (!this._syncing && this._selectedSlotIndex !== index) {
                SoundManager.playCursor();
                this.selectSlot(index);
            }
        }

        commandEnterWorld() {
            if (!this._selectedSaveInfo) { SoundManager.playBuzzer(); return; }
            SoundManager.playOk();
            this.fadeOutAll();
            const saveId = this._selectedSlotIndex + 1;
            DataManager.loadGame(saveId)
                .then(() => this.onLoadSuccess())
                .catch(() => this.onLoadFailure());
        }

        commandCreateNew() {
            if (this._selectedSaveInfo) { SoundManager.playBuzzer(); return; }
            SoundManager.playOk();
            this.fadeOutAll();
            DataManager.setupNewGame();
            $gameSystem._vmoSlot = this._selectedSlotIndex + 1;
            $gameVariables.setValue(1, this._selectedSlotIndex + 1);
            if (window.Vermilion && window.Vermilion.CC) {
                Vermilion.CC.start();
            } else { SceneManager.goto(Scene_Map); }
        }

        async commandDelete() {
            if (this._syncing || !this._selectedSaveInfo) return;
            const name = this._selectedSaveInfo.actorName;
            if (!await Vermilion.ui.confirm(`¿Borrar a ${name} para siempre?`, "Borrar")) {
                SoundManager.playCancel();
                return;
            }
            SoundManager.playOk();
            await Vermilion.Chars.remove(this._selectedSlotIndex + 1);
            this.loadSaveFiles();
            this.createSlotList();
            this.selectSlot(this._selectedSlotIndex);
        }
        
        onLoadSuccess() {
            $gameSystem._vmoSlot = this._selectedSlotIndex + 1;
            const mapId = $gameMap.mapId();
            const x = $gamePlayer.x;
            const y = $gamePlayer.y;
            const d = $gamePlayer.direction();
            $gamePlayer.reserveTransfer(mapId, x, y, d, 0);
            $gamePlayer.requestMapReload();

            if ($gameSystem.versionId() !== $dataSystem.versionId) {
         
                $gameSystem.onAfterLoad();
            }

            SceneManager.goto(Scene_Map);
        }
        
        onLoadFailure() { SoundManager.playBuzzer(); this.startFadeIn(this.fadeSpeed()); }
    }

    Scene_Title.prototype.create = function() { DataManager.loadGlobalInfo(); SceneManager.goto(Scene_WoWLogin); };
    Scene_Title.prototype.start = function() {};
    Scene_Title.prototype.update = function() { Scene_Base.prototype.update.call(this); };
    Scene_Title.prototype.isBusy = function() { return false; };
})();