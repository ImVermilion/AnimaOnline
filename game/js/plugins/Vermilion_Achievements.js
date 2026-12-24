/*:
 * @target MZ
 * @plugindescription [v1.4] Sistema de Logros con Banner Custom e Integración de Diario.
 * @author Vermilion Games (Editado por IA)
 *
 * @help Vermilion_Achievements.js
 * 
 * --- FUNCIONAMIENTO BÁSICO ---
 * Este plugin evalúa constantemente (cada vez que cambia un interruptor 
 * o variable) si has cumplido los requisitos de un logro.
 * 
 * Si lo cumples, mostrará un Banner en el mapa con la imagen que hayas
 * puesto en img/system/AchievementBanner.png y reproducirá un sonido.
 * 
 * --- ICONOS ---
 * Si configuras el "Índice del Icono" en 0, el logro no mostrará ninguna
 * imagen (ni siquiera un candado cuando esté bloqueado) y el texto
 * se alineará a la izquierda automáticamente.
 * 
 * --- INTEGRACIÓN CON EL DIARIO ---
 * En los botones de tu Diario, simplemente añade un botón con el 
 * "Destino" configurado como: native_achievements
 * 
 * --- COMANDOS DE PLUGIN ---
 * openAchievements -> Abre la escena nativa de logros.
 * unlockManual -> Desbloquea un logro directamente por su ID.
 * 
 * @param bannerSettings
 * @text --- CONFIG. DEL BANNER ---
 * 
 * @param bannerImage
 * @parent bannerSettings
 * @text Imagen del Marco
 * @desc La imagen a usar como fondo (debe estar en img/system/)
 * @type string
 * @default AchievementBanner
 * 
 * @param unlockSound
 * @parent bannerSettings
 * @text Sonido de Desbloqueo
 * @desc Archivo de audio en audio/se/
 * @type file
 * @dir audio/se/
 * @default Item3
 * 
 * @param achievementList
 * @text --- LISTA DE LOGROS ---
 * @type struct<Achievement>[]
 * @default []
 * 
 * @command openAchievements
 * @text Abrir Menú de Logros
 * @desc Abre la escena nativa de logros (si no usas el Diario).
 * 
 * @command unlockManual
 * @text Desbloquear Manualmente
 * @desc Desbloquea un logro directamente ignorando sus condiciones.
 * @arg id
 * @text ID del Logro
 * @type number
 * @default 1
 */

/*~struct~Achievement:
 * @param id
 * @text ID Único
 * @desc Número para identificar este logro (ej: 1).
 * @type number
 * @default 1
 * 
 * @param name
 * @text Nombre del Logro
 * @type string
 * @default Primera Sangre
 * 
 * @param desc
 * @text Descripción
 * @type string
 * @default Has derrotado a tu primer enemigo.
 * 
 * @param icon
 * @text Índice del Icono
 * @desc Pon 0 si no quieres que este logro tenga icono.
 * @type number
 * @default 0
 * 
 * @param isHidden
 * @text ¿Es Secreto?
 * @desc Si es true, el nombre y descripción estarán ocultos.
 * @type boolean
 * @default false
 * 
 * @param condSwitch
 * @text Interruptor Necesario
 * @desc ID del interruptor que debe estar ON (0 si no aplica).
 * @type switch
 * @default 0
 * 
 * @param condVarId
 * @text Variable Necesaria
 * @desc ID de la variable a comprobar (0 si no aplica).
 * @type variable
 * @default 0
 * 
 * @param condVarValue
 * @text Valor de la Variable
 * @desc Valor que debe alcanzar la variable.
 * @type number
 * @default 0
 */

(() => {
    const pluginName = "Vermilion_Achievements";
    const parameters = PluginManager.parameters(pluginName);
    
    const bannerImage = parameters['bannerImage'] || "AchievementBanner";
    const unlockSound = parameters['unlockSound'] || "Item3";
    
    let achievements = [];
    try {
        if (parameters['achievementList'] && parameters['achievementList'] !== "[]") {
            achievements = JSON.parse(parameters['achievementList']).map(a => JSON.parse(a));
        }
    } catch(e) {}

    //-----------------------------------------------------------------------------
    // Sistema de Almacenamiento
    //-----------------------------------------------------------------------------
    const _Game_System_initialize = Game_System.prototype.initialize;
    Game_System.prototype.initialize = function() {
        _Game_System_initialize.call(this);
        this._unlockedAchievements = [];
        this._achievementQueue = [];
    };

    Game_System.prototype.unlockAchievement = function(id) {
        id = Number(id);
        if (!this._unlockedAchievements) this._unlockedAchievements = [];
        if (!this._achievementQueue) this._achievementQueue = [];
        
        if (!this._unlockedAchievements.includes(id)) {
            this._unlockedAchievements.push(id);
            this._achievementQueue.push(id);
        }
    };

    //-----------------------------------------------------------------------------
    // Comprobación Automática
    //-----------------------------------------------------------------------------
    const checkAchievements = () => {
        if (!$gameSystem) return;
        achievements.forEach(ach => {
            const id = Number(ach.id);
            if ($gameSystem._unlockedAchievements && $gameSystem._unlockedAchievements.includes(id)) return;

            let conditionsMet = false;
            const swId = Number(ach.condSwitch) || 0;
            const varId = Number(ach.condVarId) || 0;
            const varVal = Number(ach.condVarValue) || 0;

            if (swId > 0 && $gameSwitches.value(swId)) conditionsMet = true;
            if (varId > 0 && $gameVariables.value(varId) >= varVal) conditionsMet = true;

            if (conditionsMet) $gameSystem.unlockAchievement(id);
        });
    };

    const _Game_Switches_setValue = Game_Switches.prototype.setValue;
    Game_Switches.prototype.setValue = function(switchId, value) {
        _Game_Switches_setValue.call(this, switchId, value);
        if (value) checkAchievements();
    };

    const _Game_Variables_setValue = Game_Variables.prototype.setValue;
    Game_Variables.prototype.setValue = function(variableId, value) {
        _Game_Variables_setValue.call(this, variableId, value);
        checkAchievements();
    };

    //-----------------------------------------------------------------------------
    // Banner UI en el Mapa
    //-----------------------------------------------------------------------------
    function Sprite_AchievementBanner() { this.initialize(...arguments); }
    Sprite_AchievementBanner.prototype = Object.create(Sprite.prototype);
    Sprite_AchievementBanner.prototype.constructor = Sprite_AchievementBanner;

    Sprite_AchievementBanner.prototype.initialize = function() {
        Sprite.prototype.initialize.call(this);
        this.bitmap = new Bitmap(Graphics.width, 150);
        this._bannerBmp = ImageManager.loadSystem(bannerImage);
        this.y = -150;
        this.z = 150;
        this._timer = 0;
        this._showing = false;
    };

    Sprite_AchievementBanner.prototype.update = function() {
        Sprite.prototype.update.call(this);
        
        if (!this._showing && $gameSystem._achievementQueue && $gameSystem._achievementQueue.length > 0) {
            this.startBanner($gameSystem._achievementQueue.shift());
        }

        if (this._showing) {
            if (this._timer > 0) {
                this._timer--;
                if (this._timer > 180) { this.y += 5; }
                else if (this._timer < 20) { this.y -= 5; }
                if (this._timer === 0) this._showing = false;
            }
        }
    };

    Sprite_AchievementBanner.prototype.startBanner = function(id) {
        const ach = achievements.find(a => Number(a.id) === id);
        if (!ach) return;

        AudioManager.playSe({ name: unlockSound, volume: 90, pitch: 100, pan: 0 });
        this.bitmap.clear();
        
        const bw = this._bannerBmp.width;
        const bh = this._bannerBmp.height;
        const startX = (Graphics.width - bw) / 2;
        
        this.bitmap.blt(this._bannerBmp, 0, 0, bw, bh, startX, 0);

        const paddingLateral = 40; 
        const baseIcon = Number(ach.icon) || 0;
        
        let textX = startX + paddingLateral;
        let textWidth = bw - (paddingLateral * 2);

        // Solo dibujar icono y dejar espacio si existe un icono configurado
        if (baseIcon > 0) {
            const iconSet = ImageManager.loadSystem("IconSet");
            const pw = ImageManager.iconWidth;
            const ph = ImageManager.iconHeight;
            const sx = (baseIcon % 16) * pw;
            const sy = Math.floor(baseIcon / 16) * ph;
            
            this.bitmap.blt(iconSet, sx, sy, pw, ph, startX + paddingLateral, (bh - ph) / 2);
            textX += pw + 15;
            textWidth -= (pw + 15);
        }

        this.bitmap.fontSize = 16;
        this.bitmap.textColor = "#f4d068"; 
        this.bitmap.drawText("¡Logro Desbloqueado!", textX, (bh / 2) - 26, textWidth, 24, "center");
        
        this.bitmap.fontSize = 20;
        this.bitmap.textColor = "#ffffff";
        this.bitmap.drawText(ach.name, textX, (bh / 2) + 2, textWidth, 24, "center");

        this._showing = true;
        this._timer = 200; 
        this.y = -bh; 
    };

    const _Scene_Map_createAllWindows = Scene_Map.prototype.createAllWindows;
    Scene_Map.prototype.createAllWindows = function() {
        _Scene_Map_createAllWindows.call(this);
        this._achievementBanner = new Sprite_AchievementBanner();
        this.addChild(this._achievementBanner);
    };

    //-----------------------------------------------------------------------------
    // Comandos de Plugin
    //-----------------------------------------------------------------------------
    PluginManager.registerCommand(pluginName, "openAchievements", args => {
        SceneManager.push(Scene_VermilionAchievements);
    });

    PluginManager.registerCommand(pluginName, "unlockManual", args => {
        $gameSystem.unlockAchievement(args.id);
    });

    //-----------------------------------------------------------------------------
    // INTEGRACIÓN CON VERMILION DIARY BOOK
    //-----------------------------------------------------------------------------
    const achOffset = 100000;

    const _SceneManager_push = SceneManager.push;
    SceneManager.push = function(sceneClass) {
        if (sceneClass && sceneClass.prototype && sceneClass.prototype.getPageData && !sceneClass._achievementsPatched) {
            sceneClass._achievementsPatched = true;

            const _getPageData = sceneClass.prototype.getPageData;
            sceneClass.prototype.getPageData = function(pageId) {
                if (pageId === "native_achievements") {
                    const backBtn = [{ label: "← Volver", targetPage: "main_0", conditionSwitch: "0" }];
                    return {
                        left: this.generateSideHtml({ type: 'functional_achievements_list', title: 'Registro de Hazañas', choices: backBtn }),
                        right: this.generateSideHtml({ type: 'functional_achievements_info', title: 'Detalles' })
                    };
                }
                return _getPageData.call(this, pageId);
            };

            const _generateSideHtml = sceneClass.prototype.generateSideHtml;
            sceneClass.prototype.generateSideHtml = function(sideData) {
                if (!sideData) return '';
                let html = _generateSideHtml.call(this, sideData);
                
                if (sideData.type === 'functional_achievements_list') {
                    html = `<h1 class="v-title">${sideData.title}</h1>`;
                    html += `<div class="v-text" style="font-size:13px; margin-bottom:10px;">Hazañas completadas:</div><ul class="v-bestiary-list">`;
                    
                    achievements.forEach(ach => {
                        const id = Number(ach.id);
                        const isUnlocked = $gameSystem._unlockedAchievements && $gameSystem._unlockedAchievements.includes(id);
                        const isHidden = ach.isHidden === "true";
                        
                        let displayName = isUnlocked ? ach.name : (isHidden ? "???" : ach.name);
                        let colorStyle = isUnlocked ? "color: #5c2d0a;" : "color: #999; opacity: 0.7;";
                        
                        const isSelected = (this._selectedEnemyId === (id + achOffset)) ? 'selected' : '';

                        html += `<li class="v-bestiary-item ${isSelected}" data-enemy-id="${id + achOffset}" style="${colorStyle}">${displayName}</li>`;
                    });

                    html += `</ul>`;
                    html += `<div class="v-pagination"><button class="v-btn" data-target="main_0">← Volver al Menú</button></div>`;
                }

                if (sideData.type === 'functional_achievements_info') {
                    html = `<h1 class="v-title">${sideData.title}</h1>`;
                    if (!this._selectedEnemyId || this._selectedEnemyId < achOffset) {
                        html += `<div class="v-text" style="text-align:center; margin-top:50px; font-style:italic; color:#777;">Selecciona un logro en la página izquierda.</div>`;
                    } else {
                        const id = this._selectedEnemyId - achOffset;
                        const ach = achievements.find(a => Number(a.id) === id);
                        
                        if (ach) {
                            const isUnlocked = $gameSystem._unlockedAchievements && $gameSystem._unlockedAchievements.includes(id);
                            const isHidden = ach.isHidden === "true";

                            let displayName = isUnlocked ? ach.name : (isHidden ? "Logro Secreto" : ach.name);
                            let displayDesc = isUnlocked ? ach.desc : (isHidden ? "Sigue jugando para descubrir cómo desbloquear esta hazaña." : ach.desc);
                            
                            // Lógica de Icono Dinámico para el Diario
                            const baseIcon = Number(ach.icon) || 0;
                            let iconHtml = '';
                            
                            if (baseIcon > 0) {
                                let iconIdx = isUnlocked ? baseIcon : 16;
                                const iX = (iconIdx % 16) * 32, iY = Math.floor(iconIdx / 16) * 32;
                                iconHtml = `<div class="v-icon" style="background-position: -${iX}px -${iY}px; transform: scale(1.5); margin-right: 20px;"></div>`;
                            }

                            html += `<div style="display:flex; align-items:center; margin-bottom: 20px;">
                                        ${iconHtml}
                                        <h2 style="font-family:Georgia, serif; color:#3b220e; margin:0;">${displayName}</h2>
                                     </div>`;
                            
                            html += `<div class="v-text" style="background: rgba(0,0,0,0.05); padding:15px; border-radius:5px; border-left: 4px solid ${isUnlocked ? '#8b4513' : '#999'}">${displayDesc}</div>`;
                            
                            if (!isUnlocked) {
                                html += `<div class="v-text" style="text-align:center; margin-top:20px; font-weight:bold; color:#a32626;">Aún bloqueado</div>`;
                            } else {
                                html += `<div class="v-text" style="text-align:center; margin-top:20px; font-weight:bold; color:#2e7d32;">¡Completado!</div>`;
                            }
                        }
                    }
                }
                return html;
            };
        }
        _SceneManager_push.call(this, sceneClass);
    };

    //-----------------------------------------------------------------------------
    // Escena Standalone (Menú Propio Independiente)
    //-----------------------------------------------------------------------------
    function Scene_VermilionAchievements() { this.initialize(...arguments); }
    Scene_VermilionAchievements.prototype = Object.create(Scene_MenuBase.prototype);
    Scene_VermilionAchievements.prototype.constructor = Scene_VermilionAchievements;

    Scene_VermilionAchievements.prototype.create = function() {
        Scene_MenuBase.prototype.create.call(this);
        this.createListWindow();
        this.createDetailWindow();
        
        // Enlazar de forma nativa para que el motor actualice el panel derecho automáticamente
        this._listWindow.setHelpWindow(this._detailWindow);
        this._listWindow.activate();
        this._listWindow.select(0);
    };

    Scene_VermilionAchievements.prototype.createListWindow = function() {
        const rect = new Rectangle(0, 0, Math.floor(Graphics.boxWidth * 0.4), Graphics.boxHeight);
        this._listWindow = new Window_AchList(rect);
        this._listWindow.setHandler("cancel", this.popScene.bind(this));
        this.addWindow(this._listWindow);
    };

    Scene_VermilionAchievements.prototype.createDetailWindow = function() {
        const x = this._listWindow.width;
        const rect = new Rectangle(x, 0, Graphics.boxWidth - x, Graphics.boxHeight);
        this._detailWindow = new Window_AchDetail(rect);
        this.addWindow(this._detailWindow);
    };

    // --- Ventana de Lista (Izquierda) ---
    function Window_AchList() { this.initialize(...arguments); }
    Window_AchList.prototype = Object.create(Window_Selectable.prototype);
    Window_AchList.prototype.constructor = Window_AchList;

    Window_AchList.prototype.initialize = function(rect) {
        Window_Selectable.prototype.initialize.call(this, rect);
        this._data = [];
        this.refresh();
    };

    Window_AchList.prototype.maxItems = function() { return this._data ? this._data.length : 0; };
    Window_AchList.prototype.item = function() { return this._data[this.index()]; };

    Window_AchList.prototype.makeItemList = function() { this._data = achievements; };

    Window_AchList.prototype.refresh = function() {
        this.makeItemList();
        Window_Selectable.prototype.refresh.call(this);
    };

    Window_AchList.prototype.drawItem = function(index) {
        const ach = this._data[index];
        const rect = this.itemLineRect(index);
        const id = Number(ach.id);
        const isUnlocked = $gameSystem._unlockedAchievements && $gameSystem._unlockedAchievements.includes(id);
        const isHidden = ach.isHidden === "true";
        
        this.changePaintOpacity(isUnlocked);
        
        let name = isUnlocked ? ach.name : (isHidden ? "???" : ach.name);
        let baseIcon = Number(ach.icon) || 0;
        let icon = isUnlocked ? baseIcon : 16;
        
        let textX = rect.x + 4;
        
        if (baseIcon > 0) {
            this.drawIcon(icon, rect.x + 2, rect.y + 2);
            textX = rect.x + 40;
        }
        
        this.drawText(name, textX, rect.y, rect.width - textX);
        this.changePaintOpacity(1);
    };

    Window_AchList.prototype.updateHelp = function() {
        if (this._helpWindow) {
            this._helpWindow.setItem(this.item());
        }
    };

    // --- Ventana de Detalle (Derecha) ---
    function Window_AchDetail() { this.initialize(...arguments); }
    Window_AchDetail.prototype = Object.create(Window_Base.prototype);
    Window_AchDetail.prototype.constructor = Window_AchDetail;

    Window_AchDetail.prototype.initialize = function(rect) {
        Window_Base.prototype.initialize.call(this, rect);
        this._ach = null;
    };

    Window_AchDetail.prototype.setItem = function(ach) {
        if (this._ach !== ach) {
            this._ach = ach;
            this.refresh();
        }
    };

    Window_AchDetail.prototype.refresh = function() {
        this.contents.clear();
        if (!this._ach) return;

        const ach = this._ach;
        const id = Number(ach.id);
        const isUnlocked = $gameSystem._unlockedAchievements && $gameSystem._unlockedAchievements.includes(id);
        const isHidden = ach.isHidden === "true";

        let name = isUnlocked ? ach.name : (isHidden ? "Logro Secreto" : ach.name);
        let desc = isUnlocked ? ach.desc : (isHidden ? "Sigue explorando para descubrir cómo obtener esta hazaña." : ach.desc);
        let baseIcon = Number(ach.icon) || 0;
        let icon = isUnlocked ? baseIcon : 16;

        this.changePaintOpacity(isUnlocked);
        
        let textX = 0;
        if (baseIcon > 0) {
            this.drawIcon(icon, 0, 0);
            textX = 40;
        }

        this.contents.fontSize = 28;
        this.changeTextColor(ColorManager.systemColor());
        this.drawText(name, textX, 0, this.innerWidth - textX);
        
        this.resetTextColor();
        
        // Forzamos el tamaño de fuente usando el comando nativo de RPG Maker \FS
        this.drawTextEx("\\FS[22]" + desc, 0, 50);

        let statusText = isUnlocked ? "¡Logro Completado!" : "Aún Bloqueado";
        let statusColor = isUnlocked ? ColorManager.textColor(3) : ColorManager.textColor(7); 
        
        this.contents.fontSize = 24;
        this.changeTextColor(statusColor);
        this.drawText(statusText, 0, this.innerHeight - 36, this.innerWidth, "center");
        
        this.changePaintOpacity(1);
        this.resetFontSettings();
    };
})();