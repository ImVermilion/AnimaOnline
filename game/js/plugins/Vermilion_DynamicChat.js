/*:
 * @target MZ
 * @plugindesc [v8.6] Píxel Perfecto, Sin Contornos, Auto-línea, variables y Mensajes Normales (<title>).
 * @author Vermilion_
 *
 * @param talkSound
 * @text Talk Sound (SE)
 * @desc Name of the sound effect to play when typing text in the bubble. (ex: Cursor1, Cursor2, etc.)
 * @default Cursor1
 *
 * @param soundPitch
 * @text Sound Pitch
 * @desc  Sound pitch for the typing sound effect (50-150)
 * @default 100
 *
 * @param soundInterval
 * @text Sound Interval
 * @desc How many characters to type before playing the sound effect (1-10)
 * @default 3
 *
 * @help
 * ============================================================================
 * Vermilion_DynamicChat.js - INSTRUCCIONES
 * ============================================================================
 * * ETIQUETA <title> (Mensajes normales)
 * ----------------------------------------------------------------------------
 * Si escribes <title> en la caja de Nombre en el comando Mostrar Mensaje,
 * el plugin NO creará una burbuja. Usará la ventana nativa de RPG Maker MZ,
 * respetando el fondo oscurecido, transparente y la posición.
 * * CÓDIGOS DE TEXTO SOPORTADOS EN BURBUJAS
 * ----------------------------------------------------------------------------
 * - \V[n], \N[n], \P[n], \G : Variables, Nombres de actor, Oro, etc.
 * - \C[n] : Cambia el color del texto. \C[0] vuelve al color oscuro por defecto.
 * - \{ y \} : Aumenta o disminuye el tamaño de la letra.
 * - \. y \| : Añade una espera de 15 o 60 frames respectivamente.
 * * CONDICIONES EN ELECCIONES ORBITALES
 * ----------------------------------------------------------------------------
 * 1. INTERRUPTORES: <sw:ID> (Ej: <sw:5> Robar el banco)
 * 2. VARIABLES: <var:ID,OPERADOR,VALOR> (Ej: <var:2,>=,100> Pagar)
 */

(() => {
    const pluginName = "Vermilion_DynamicChat";
    const parameters = PluginManager.parameters(pluginName);
    
    const SE_NAME = parameters['talkSound'] || 'Cursor1';
    const SE_PITCH = Number(parameters['soundPitch'] || 100);
    const SE_INTERVAL = Number(parameters['soundInterval'] || 3);

    // ========================================================================
    // OCULTAR O MOSTRAR VENTANAS NATIVAS
    // ========================================================================
    const _Window_Message_update = Window_Message.prototype.update;
    Window_Message.prototype.update = function() {
        _Window_Message_update.call(this);
        // Solo mostramos la ventana nativa si estamos explícitamente en modo <title>
        if (this._isVermilionBubbleMode === false) {
            this.alpha = 1;
        } else {
            this.alpha = 0; 
        }
    };

    const _Window_ChoiceList_update = Window_ChoiceList.prototype.update;
    Window_ChoiceList.prototype.update = function() {
        _Window_ChoiceList_update.call(this);
        // Las elecciones de RPG Maker SIEMPRE ocultas (siempre usamos las orbitales)
        this.alpha = 0; 
        // Fuera de pantalla: si no, con efectos activos asomaba como un recuadro blanco
        this.x = -10000;
    };

    const _Window_NameBox_update = Window_NameBox.prototype.update;
    Window_NameBox.prototype.update = function() {
        _Window_NameBox_update.call(this);
        if (this._messageWindow && this._messageWindow._isVermilionBubbleMode === false) {
            this.alpha = 1;
        } else {
            this.alpha = 0;
        }
    };

    Window_ChoiceList.prototype.processTouch = function() {};

    // ========================================================================
    // MANAGER DE CONDICIONES EN ELECCIONES
    // ========================================================================
    const _Window_ChoiceList_makeCommandList = Window_ChoiceList.prototype.makeCommandList;
    Window_ChoiceList.prototype.makeCommandList = function() {
        const choices = $gameMessage.choices();
        for (let i = 0; i < choices.length; i++) {
            let choiceText = choices[i];
            let isVisible = true;
            
            const swMatch = choiceText.match(/<sw:(\d+)>/i);
            if (swMatch) {
                if (!$gameSwitches.value(Number(swMatch[1]))) isVisible = false;
                choiceText = choiceText.replace(/<sw:\d+>\s*/i, '');
            }

            const varMatch = choiceText.match(/<var:(\d+)\s*([><=!]+)\s*(-?\d+)>/i);
            if (varMatch) {
                const vId = Number(varMatch[1]);
                const op = varMatch[2];
                const val = Number(varMatch[3]);
                const actualVal = $gameVariables.value(vId);
                let pass = false;
                
                if (op === '>' && actualVal > val) pass = true;
                if (op === '<' && actualVal < val) pass = true;
                if (op === '>=' && actualVal >= val) pass = true;
                if (op === '<=' && actualVal <= val) pass = true;
                if ((op === '==' || op === '=') && actualVal === val) pass = true;
                if (op === '!=' && actualVal !== val) pass = true;
                
                if (!pass) isVisible = false;
                choiceText = choiceText.replace(/<var:\d+\s*[><=!]+\s*-?\d+>\s*/i, '');
            }
            if (isVisible) this.addCommand(choiceText, 'choice', true, i); 
        }
    };

    Window_ChoiceList.prototype.callOkHandler = function() {
        $gameMessage.onChoice(this.currentExt());
        this._messageWindow.terminateMessage();
        this.close();
    };

    // ========================================================================
    // ENLACE DE EVENTOS AL SCENE_MAP
    // ========================================================================
    const _Window_Message_startMessage = Window_Message.prototype.startMessage;
    Window_Message.prototype.startMessage = function() {
        let speakerName = $gameMessage.speakerName() || "";

        // EVALUAR ETIQUETA <TITLE>
        if (speakerName.match(/<title>/i)) {
            this._isVermilionBubbleMode = false; // Desactivar burbuja
            $gameMessage.setSpeakerName(speakerName.replace(/<title>/i, '').trim());
            _Window_Message_startMessage.call(this);
            return;
        }

        this._isVermilionBubbleMode = true; // Activar burbuja
        _Window_Message_startMessage.call(this);

        // Convertir variables y nombres nativos de MZ (\N, \V, etc.)
        let text = this.convertEscapeCharacters($gameMessage.allText());

        let customTarget = null;
        const targetMatch = text.match(/<target:(-?\d+)>/i);

        if (targetMatch) {
            customTarget = Number(targetMatch[1]);
            text = text.replace(/<target:-?\d+>\s*/gi, '');
        }

        if (SceneManager._scene && SceneManager._scene.createVermilionBubble) {
            SceneManager._scene.createVermilionBubble(
                text,
                $gameMessage.speakerName(),
                customTarget
            );
        }
    };

    const _Window_Message_terminateMessage = Window_Message.prototype.terminateMessage;
    Window_Message.prototype.terminateMessage = function() {
        _Window_Message_terminateMessage.call(this);
        if (this._isVermilionBubbleMode) {
            if (SceneManager._scene && SceneManager._scene.closeVermilionBubble) {
                SceneManager._scene.closeVermilionBubble();
            }
        }
        // Reseteamos el modo al terminar para que no afecte a futuros comandos sin texto previo
        this._isVermilionBubbleMode = undefined; 
    };

    const _Window_ChoiceList_start = Window_ChoiceList.prototype.start;
    Window_ChoiceList.prototype.start = function() {
        _Window_ChoiceList_start.call(this);
        // SIEMPRE generamos las elecciones orbitales sin importar si el texto era <title> o no
        if (SceneManager._scene && SceneManager._scene.createVermilionChoices) {
            SceneManager._scene.createVermilionChoices(this);
        }
    };

    const _Window_ChoiceList_select = Window_ChoiceList.prototype.select;
    Window_ChoiceList.prototype.select = function(index) {
        _Window_ChoiceList_select.call(this, index);
        // SIEMPRE actualizamos las orbitales
        if (SceneManager._scene && SceneManager._scene.updateVermilionChoicesSelection) {
            SceneManager._scene.updateVermilionChoicesSelection(index);
        }
    };

    const _Window_ChoiceList_close = Window_ChoiceList.prototype.close;
    Window_ChoiceList.prototype.close = function() {
        _Window_ChoiceList_close.call(this);
        if (SceneManager._scene && SceneManager._scene.clearVermilionChoices) {
            SceneManager._scene.clearVermilionChoices();
        }
    };

    // ========================================================================
    // CLASE: BURBUJA PRINCIPAL
    // ========================================================================
    class Sprite_VermilionBubble extends Sprite {
        initialize(text, speakerName, customTarget) {
            super.initialize();
            this.fullText = text;
            this.speakerName = speakerName || "";
            this.charIndex = 0;
            this.textTimer = 0;
            this.waitTimer = 0;
            this.currentFontSize = 20;
            
            this.targetCharacter = this.findTargetCharacter(customTarget);
            this.calculateDynamicSize();
            
            this.createGraphics();
            this.createTextSprites();
            
            this.scale.set(0);
            this.anchor.set(0.5, 1);
            this.animPhase = 'in';
            this.bounceTimer = 0;
        }
        
        findTargetCharacter(customTarget) {
            if (customTarget !== null && customTarget !== undefined) {
                if (customTarget === 0) return $gamePlayer;
                if (customTarget > 0) return $gameMap.event(customTarget);
            }
            if ($gameMap.isEventRunning() && $gameMap._interpreter.eventId() > 0) {
                return $gameMap.event($gameMap._interpreter.eventId());
            }
            return $gamePlayer;
        }

        calculateDynamicSize() {
            let cleanText = this.fullText
                .replace(/\x1b[A-Z](\[\d+\])?/gi, '')
                .replace(/\x1b[\.\|\{\}\^!\$<>]/gi, '');
                
            let lines = cleanText.split('\n');
            const tempBitmap = new Bitmap(1, 1);
            tempBitmap.fontSize = 20;
            let maxWidth = 0;
            
            for (let line of lines) {
                let w = tempBitmap.measureTextWidth(line);
                if (w > maxWidth) maxWidth = w;
            }
            
            this.padding = 20;
            let rawWidth = Math.max(maxWidth + (this.padding * 2) + 20, 60);
            let rawHeight = (lines.length * 28) + (this.padding * 2);

            this.bWidth = Math.ceil(rawWidth / 2) * 2;
            this.bHeight = Math.ceil(rawHeight / 2) * 2;
        }

        createGraphics() {
            this.bg = new PIXI.Graphics();
            this.addChild(this.bg);
            this.drawBubbleShape();
        }

        drawBubbleShape() {
            this.bg.clear();
            const w = this.bWidth;
            const h = this.bHeight;
            const radius = Math.min(20, h / 2); 
            
            this.bg.beginFill(0x000000, 0.15);
            this.bg.drawRoundedRect(-w/2 + 4, -h - 15 + 4, w, h, radius);
            this.bg.moveTo(4, -15 + 4);
            this.bg.lineTo(14, -30 + 4);
            this.bg.lineTo(24, -15 + 4);
            this.bg.endFill();

            this.bg.beginFill(0xFFFFFF, 0.98);
            this.bg.lineStyle(2, 0x111111, 1);
            this.bg.drawRoundedRect(-w/2, -h - 15, w, h, radius);
            
            this.bg.moveTo(-10, -15);
            this.bg.lineTo(0, 0); 
            this.bg.lineTo(10, -15);
            this.bg.endFill();

            if (this.speakerName !== "") {
                const tempBmp = new Bitmap(1,1);
                tempBmp.fontSize = 18;
                let rawNameW = Math.max(tempBmp.measureTextWidth(this.speakerName) + 24, 60);
                this.nameW = Math.ceil(rawNameW / 2) * 2; 
                
                this.bg.beginFill(0x111111, 1); 
                this.bg.lineStyle(2, 0xFFFFFF, 1); 
                this.bg.drawRoundedRect(-w/2 + 10, -h - 30, this.nameW, 28, 14);
                this.bg.endFill();
            }
        }

        createTextSprites() {
            this.textSprite = new Sprite(new Bitmap(this.bWidth, this.bHeight));
            this.textSprite.bitmap.fontSize = this.currentFontSize;
            this.textSprite.bitmap.textColor = "#111111"; 
            this.textSprite.bitmap.outlineWidth = 0; 
            
            this.textSprite.x = (-this.bWidth / 2) + this.padding;
            this.textSprite.y = -this.bHeight - 15 + this.padding - 2;
            this.addChild(this.textSprite);

            this.cursorX = 0;
            this.cursorY = 0;

            if (this.speakerName !== "") {
                this.nameSprite = new Sprite(new Bitmap(this.nameW, 28));
                this.nameSprite.bitmap.fontSize = 17;
                this.nameSprite.bitmap.textColor = "#FFFFFF";
                this.nameSprite.bitmap.outlineWidth = 0;
                this.nameSprite.bitmap.drawText(this.speakerName, 0, 0, this.nameW, 28, "center");
                
                this.nameSprite.x = (-this.bWidth / 2) + 10;
                this.nameSprite.y = -this.bHeight - 30;
                this.addChild(this.nameSprite);
            }
        }

        update() {
            super.update();
            this.updatePosition();
            this.updateAnimation();
            this.updateTyping();
        }

        updatePosition() {
            if (!this.targetCharacter) return;
            this.x = Math.round(this.targetCharacter.screenX());
            this.y = Math.round(this.targetCharacter.screenY() - $gameMap.tileHeight());
        }

        updateAnimation() {
            if (this.animPhase === 'in') {
                this.bounceTimer += 0.15;
                const scale = 1 + Math.sin(this.bounceTimer * Math.PI) * Math.exp(-this.bounceTimer) * 0.4;
                this.scale.set(Math.min(scale, 1.2));
                if (this.bounceTimer >= 3) {
                    this.scale.set(1.0); 
                    this.animPhase = 'idle';
                }
            } else if (this.animPhase === 'idle') {
                this.scale.set(1.0); 
            } else if (this.animPhase === 'out') {
                this.scale.x -= 0.15;
                this.scale.y -= 0.15;
                if (this.scale.x <= 0) this.destroy();
            }
        }

        updateTyping() {
            if (this.waitTimer > 0) {
                this.waitTimer--;
                return;
            }

            while (this.charIndex < this.fullText.length && this.animPhase !== 'out') {
                // Un emoji ocupa dos posiciones: se coge entero para que no salga roto
                let char = String.fromCodePoint(this.fullText.codePointAt(this.charIndex));
                
                if (char === '\x1b') {
                    this.processEscapeCode();
                    if (this.waitTimer > 0) return; 
                    continue; 
                }
                
                this.textTimer++;
                if (this.textTimer >= 1) { 
                    this.textTimer = 0;
                    
                    if (char === '\n') {
                        this.cursorX = 0;
                        this.cursorY += this.currentFontSize + 8;
                    } else {
                        let cw = this.textSprite.bitmap.measureTextWidth(char);
                        this.textSprite.bitmap.drawText(char, this.cursorX, this.cursorY, cw + 4, this.currentFontSize + 8, "left");
                        this.cursorX += cw;
                        
                        if (this.charIndex % SE_INTERVAL === 0 && char !== ' ') {
                            AudioManager.playSe({ name: SE_NAME, volume: 70, pitch: SE_PITCH, pan: 0 });
                        }
                    }
                    this.charIndex += char.length;
                    break; 
                }
                break;
            }
        }

        processEscapeCode() {
            this.charIndex++; 
            let char = this.fullText[this.charIndex];
            if (!char) return;

            let singleCode = char;
            if (['.', '|', '{', '}', '^', '!', '<', '>'].includes(singleCode)) {
                this.charIndex++;
                switch (singleCode) {
                    case '.': this.waitTimer = 15; break;
                    case '|': this.waitTimer = 60; break;
                    case '{': 
                        this.currentFontSize = Math.min(this.currentFontSize + 6, 48); 
                        this.textSprite.bitmap.fontSize = this.currentFontSize;
                        break;
                    case '}': 
                        this.currentFontSize = Math.max(this.currentFontSize - 6, 12); 
                        this.textSprite.bitmap.fontSize = this.currentFontSize;
                        break;
                }
                return;
            }

            let codeMatch = this.fullText.substring(this.charIndex).match(/^([A-Z]+)(\[\d+\])?/i);
            if (codeMatch) {
                let code = codeMatch[1].toUpperCase();
                let param = codeMatch[2] ? parseInt(codeMatch[2].replace(/[\[\]]/g, '')) : 0;
                this.charIndex += codeMatch[0].length;
                
                switch (code) {
                    case 'C':
                        if (param === 0) {
                            this.textSprite.bitmap.textColor = "#111111"; 
                        } else {
                            this.textSprite.bitmap.textColor = ColorManager.textColor(param);
                        }
                        break;
                }
            } else {
                this.charIndex++;
            }
        }

        closeBubble() {
            this.animPhase = 'out';
        }
    }

    // ========================================================================
    // CLASE: BURBUJAS DE ELECCIÓN (WORD-WRAP & EXPANSION ORBITAL)
    // ========================================================================
    class Sprite_VermilionChoice extends Sprite {
        initialize(text, index, total, targetChar, avoidHeight) {
            super.initialize();
            this.text = text;
            this.index = index;
            this.total = total;
            this.targetChar = targetChar;
            this.avoidHeight = avoidHeight; 
            this.isSelected = false;
            this._isDying = false;
            
            this.calculateSize();
            this.createGraphics();
            
            this.anchor.set(0.5, 0.5);
            this.scale.set(0);
            this.animPhase = 'in';
            this.bounceTimer = 0 + (index * 0.1);
            
            this.calculateTargetPosition();
        }

        calculateSize() {
            const tempBitmap = new Bitmap(1,1);
            tempBitmap.fontSize = 18;
            
            const MAX_WIDTH = 180;
            const words = this.text.split(' ');
            this.lines = [];
            
            if (words.length > 0) {
                let currentLine = words[0];
                for (let i = 1; i < words.length; i++) {
                    const word = words[i];
                    if (tempBitmap.measureTextWidth(currentLine + " " + word) < MAX_WIDTH) {
                        currentLine += " " + word;
                    } else {
                        this.lines.push(currentLine);
                        currentLine = word;
                    }
                }
                this.lines.push(currentLine);
            } else {
                this.lines.push(this.text);
            }

            let maxLineWidth = 0;
            for (let line of this.lines) {
                maxLineWidth = Math.max(maxLineWidth, tempBitmap.measureTextWidth(line));
            }

            let rawWidth = Math.max(maxLineWidth + 40, 80);
            let rawHeight = Math.max((this.lines.length * 22) + 20, 44);

            this.bWidth = Math.ceil(rawWidth / 2) * 2;
            this.bHeight = Math.ceil(rawHeight / 2) * 2; 
        }

        createGraphics() {
            this.bg = new PIXI.Graphics();
            this.addChild(this.bg);

            this.textSprite = new Sprite(new Bitmap(this.bWidth, this.bHeight));
            this.textSprite.bitmap.fontSize = 18;
            this.textSprite.bitmap.outlineWidth = 0; 
            this.textSprite.anchor.set(0.5, 0.5);
            this.addChild(this.textSprite);
            
            this.refreshDraw();
        }

        refreshDraw() {
            this.bg.clear();
            
            const mainColor = this.isSelected ? 0xFFEAA7 : 0xFFFFFF;
            const lineColor = this.isSelected ? 0xFDA7DF : 0x111111; 
            const radius = Math.min(22, this.bHeight / 2);
            
            this.bg.beginFill(0x000000, 0.15);
            this.bg.drawRoundedRect(-this.bWidth/2 + 3, -this.bHeight/2 + 3, this.bWidth, this.bHeight, radius);
            this.bg.endFill();

            this.bg.beginFill(mainColor, 0.95);
            this.bg.lineStyle(2, lineColor, 1);
            this.bg.drawRoundedRect(-this.bWidth/2, -this.bHeight/2, this.bWidth, this.bHeight, radius);
            this.bg.endFill();

            this.textSprite.bitmap.clear();
            this.textSprite.bitmap.textColor = "#111111";
            
            const lineHeight = 22;
            const totalTextHeight = this.lines.length * lineHeight;
            const startY = Math.round((this.bHeight - totalTextHeight) / 2);

            for (let i = 0; i < this.lines.length; i++) {
                this.textSprite.bitmap.drawText(this.lines[i], 0, startY + (i * lineHeight), this.bWidth, lineHeight, "center");
            }
        }

        setSelected(selected) {
            if (this.isSelected !== selected) {
                this.isSelected = selected;
                if (selected) AudioManager.playSe({ name: "Cursor2", volume: 60, pitch: 110 });
                this.refreshDraw();
            }
        }

        calculateTargetPosition() {
            const radiusX = 160 + (this.total * 25); 
            const radiusY = 110 + (this.avoidHeight * 0.5); 
            
            const startAngle = Math.PI * 1.05; 
            const endAngle = Math.PI * 1.95;   
            
            const angle = (this.total === 1) ? 
                          (Math.PI * 1.5) : 
                          startAngle + (endAngle - startAngle) * (this.index / (this.total - 1));

            this.targetOffsetX = Math.round(Math.cos(angle) * radiusX);
            this.targetOffsetY = Math.round(Math.sin(angle) * radiusY - (this.avoidHeight * 0.5) - 20);
        }

        update() {
            super.update();
            if (this._isDying) return;

            this.updatePosition();
            this.updateAnimation();
            
            if (!this._isDying) {
                this.updateMouse();
            }
        }

        updatePosition() {
            if (this.targetChar) {
                this.x = Math.round(this.targetChar.screenX() + this.targetOffsetX);
                this.y = Math.round(this.targetChar.screenY() - $gameMap.tileHeight() + this.targetOffsetY);
            }
        }

        updateAnimation() {
            if (this.animPhase === 'in') {
                this.bounceTimer += 0.1;
                if (this.bounceTimer > 0) {
                    const targetScale = this.isSelected ? 1.1 : 1.0;
                    const scale = targetScale + Math.sin(this.bounceTimer * Math.PI) * Math.exp(-this.bounceTimer) * 0.3;
                    this.scale.set(Math.min(scale, targetScale + 0.3));
                    if (this.bounceTimer >= 3) {
                        this.scale.set(targetScale);
                        this.animPhase = 'idle';
                    }
                }
            } else if (this.animPhase === 'idle') {
                const targetScale = this.isSelected ? 1.1 : 1.0;
                this.scale.x += (targetScale - this.scale.x) * 0.2;
                this.scale.y += (targetScale - this.scale.y) * 0.2;
                
                if (Math.abs(this.scale.x - targetScale) < 0.005) {
                    this.scale.set(targetScale);
                }
            } else if (this.animPhase === 'out') {
                this.scale.x -= 0.2;
                this.scale.y -= 0.2;
                if (this.scale.x <= 0) {
                    this._isDying = true;
                    this.destroy();
                }
            }
        }

        updateMouse() {
            const mx = TouchInput.x;
            const my = TouchInput.y;
            
            const halfW = this.bWidth / 2;
            const halfH = this.bHeight / 2;
            
            const isHovering = (
                mx >= this.x - halfW && mx <= this.x + halfW &&
                my >= this.y - halfH && my <= this.y + halfH
            );

            if (isHovering) {
                const win = SceneManager._scene._messageWindow._choiceListWindow;
                if (win && win.active) {
                    if (win.index() !== this.index) {
                        win.select(this.index);
                    }
                    if (TouchInput.isTriggered()) {
                        win.processOk();
                    }
                }
            }
        }

        closeChoice() {
            this.animPhase = 'out';
        }
    }

    // ========================================================================
    // INTEGRACIÓN CON LA ESCENA DEL MAPA
    // ========================================================================
    const _Scene_Map_createAllWindows = Scene_Map.prototype.createAllWindows;
    Scene_Map.prototype.createAllWindows = function() {
        this._vermilionChoices = []; 
        _Scene_Map_createAllWindows.call(this);
    };

    Scene_Map.prototype.createVermilionBubble = function(text, speakerName, customTarget) {
        if (this._currentBubble) this._currentBubble.closeBubble();

        const bubble = new Sprite_VermilionBubble(
            text,
            speakerName,
            customTarget
        );

        this.addChild(bubble);
        this._currentBubble = bubble;
    };

    Scene_Map.prototype.closeVermilionBubble = function() {
        if (this._currentBubble) {
            this._currentBubble.closeBubble();
            this._currentBubble = null;
        }
    };

    // Las elecciones salen en la misma ventana que el resto de diálogos
    const clean = text => String(text)
        .replace(/\\V\[(\d+)\]/gi, (m, id) => $gameVariables.value(Number(id)))
        .replace(/\\N\[(\d+)\]/gi, (m, id) => $gameActors.actor(Number(id))?.name() || "")
        .replace(/\\[A-Za-z]+(\[[^\]]*\])?|\\[{}.|!><^$]/g, "");
    let choiceBox = null;

    Scene_Map.prototype.createVermilionChoices = function(choiceWindow) {
        const V = window.Vermilion;
        if (!V || !V.ui) return;
        this.clearVermilionChoices();
        const { h, win } = V.ui;
        const event = $gameMap._interpreter.eventId() > 0 && $gameMap.event($gameMap._interpreter.eventId());
        const name = clean($gameMessage.speakerName() || "").replace(/<[^>]*>/g, "") || (event && event.event().name) || "Elige";
        let done = false;
        const choose = action => {
            if (done || !choiceWindow.active) return;
            done = true;
            SoundManager.playOk();
            action();
        };
        const w = win("choices", name, { width: 380, modal: false, css: "left:50%;bottom:90px;transform:translateX(-50%)", onClose: () => {
            // Cerrar con la X cuenta como cancelar, si el evento lo permite
            if (choiceBox && !done && choiceWindow.isCancelEnabled()) choose(() => choiceWindow.processCancel());
            else if (choiceBox && !done) setTimeout(() => choiceWindow.active && this.createVermilionChoices(choiceWindow));
            choiceBox = null;
        } });
        const rows = choiceWindow._list.map((command, i) => h("div", {
            cls: "vm-line", css: "padding:8px 10px",
            onmouseenter: () => choiceWindow.select(i),
            onclick: () => choose(() => { choiceWindow.select(i); choiceWindow.processOk(); })
        }, h("b", { css: "color:#ffd36b;margin-right:8px" }, "▸"), h("div", { cls: "vm-grow" }, clean(command.name))));
        w.render(rows);
        choiceBox = { w, rows };
        this.updateVermilionChoicesSelection(Math.max(0, choiceWindow.index()));
    };

    Scene_Map.prototype.updateVermilionChoicesSelection = function(index) {
        if (!choiceBox) return;
        choiceBox.rows.forEach((row, i) => { row.style.background = i === index ? "#ffd36b2e" : ""; });
    };

    Scene_Map.prototype.clearVermilionChoices = function() {
        const box = choiceBox;
        choiceBox = null;
        if (box) box.w.close();
    };
})();