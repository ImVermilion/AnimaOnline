/*:
 * @target MZ
 * @plugindesc [v3.0] Cuenta online (Firebase)
 * @author Vermilion Games
 *
 * @help
 * Vermilion Account Auth - Pantalla de Login (requiere Vermilion_Online)
 * ----------------------------------------------------------------------------
 * IMPORTANTE: Asegúrate de que en Vermilion_LoginScreen.js NO esté
 * comentada la línea de Scene_Title.prototype.create.
 *
 * @param Media
 * @text [2] Gráficos y Sonido
 *
 * @param Login BGM
 * @parent Media
 * @text Música de Fondo (BGM)
 * @type file
 * @dir audio/bgm/
 *
 * @param Background Bottom
 * @parent Media
 * @text Fondo Base (Capa 1)
 * @type file
 * @dir img/titles1/
 * * @param Background Middle
 * @parent Media
 * @text Fondo Medio (Capa 2)
 * @type file
 * @dir img/titles1/
 * * @param Background Top
 * @parent Media
 * @text Fondo Superior (Capa 3)
 * @type file
 * @dir img/titles2/
 */

(() => {
    "use strict";

    const pluginName = "Vermilion_AccountAuth";
    const parameters = PluginManager.parameters(pluginName);
    
    const BG_BOTTOM = parameters["Background Bottom"] || "";
    const BG_MIDDLE = parameters["Background Middle"] || "";
    const BG_TOP = parameters["Background Top"] || "";
    const BGM_NAME = parameters["Login BGM"] || "";
    
    // Intercepción en el arranque
    const _Scene_Boot_startNormalGame = Scene_Boot.prototype.startNormalGame;
    Scene_Boot.prototype.startNormalGame = function() {
        _Scene_Boot_startNormalGame.call(this);
        const net = window.Vermilion && Vermilion.Net;
        if (net) {
            SceneManager.goto(Scene_AccountAuth);
        }
    };

    const SAVED = "••••••••"; // la contraseña real nunca se guarda

    class Sprite_AuthButton extends Sprite_Clickable {
        initialize(text, color, width, height, fontSize, handler) {
            super.initialize();
            this._text = text;
            this._color = color || "#AA0000";
            this._btnWidth = width || 230;
            this._btnHeight = height || 50;
            this._fontSize = fontSize || 20;
            this._handler = handler;
            this.createBitmap();
        }
        createBitmap() {
            this.bitmap = new Bitmap(this._btnWidth, this._btnHeight); 
            this.refresh();
        }
        onClick() { 
            if (this.visible && this._handler) {
                SoundManager.playCursor();
                this._handler(); 
            }
        }
        refresh() {
            const ctx = this.bitmap.context;
            const w = this.bitmap.width;
            const h = this.bitmap.height;
            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, this._color);
            grad.addColorStop(1, "#1a0505"); 
            ctx.fillStyle = grad;
            ctx.fillRect(2, 2, w-4, h-4);
            ctx.strokeStyle = "#CCCCCC";
            ctx.lineWidth = 2;
            ctx.strokeRect(1, 1, w-2, h-2);
            this.bitmap.fontSize = this._fontSize;
            this.bitmap.textColor = "#FFFFFF";
            this.bitmap.outlineWidth = 3;
            this.bitmap.drawText(this._text, 0, 0, w, h, "center");
        }
        setText(newText) {
            this._text = newText;
            this.bitmap.clear();
            this.refresh();
        }
    }

    class Scene_AccountAuth extends Scene_Base {
        create() {
            super.create();
            this.createBackgrounds();
            this.createUI();
            this.createHTMLUI(); // Cajas y etiquetas HTML
            
            this._resizeListener = this.updateHTMLPositions.bind(this);
            window.addEventListener('resize', this._resizeListener);
        }

        start() {
            super.start();
            if (BGM_NAME) {
                AudioManager.playBgm({ name: BGM_NAME, volume: 90, pitch: 100, pan: 0 });
            } else {
                AudioManager.stopBgm();
            }
        }

        createBackgrounds() {
            const cx = Graphics.width / 2;
            const cy = Graphics.height / 2;

            const setupBg = (paramName, isTitle2 = false) => {
                const sprite = new Sprite();
                if (paramName) {
                    const bmp = isTitle2 ? ImageManager.loadTitle2(paramName) : ImageManager.loadTitle1(paramName);
                    sprite.bitmap = bmp;
                    sprite.anchor.set(0.5); // Centro
                    sprite.x = cx;
                    sprite.y = cy;
                    // Auto-escalado al cargar la imagen
                    bmp.addLoadListener(() => {
                        const scaleX = Graphics.width / bmp.width;
                        const scaleY = Graphics.height / bmp.height;
                        const scale = Math.max(scaleX, scaleY);
                        sprite.scale.set(scale, scale);
                    });
                }
                this.addChild(sprite);
                return sprite;
            };

            this._bgBottom = setupBg(BG_BOTTOM, false);
            this._bgMiddle = setupBg(BG_MIDDLE, false);
            this._bgTop = setupBg(BG_TOP, true);
        }

        createUI() {
            const cx = Graphics.width / 2;
            const cy = Graphics.height / 2;

            // Botón Entrar
            this._btnLogin = new Sprite_AuthButton("Entrar", "#5C0000", 200, 45, 22, this.attemptLogin.bind(this));
            this._btnLogin.x = cx - 100;
            this._btnLogin.y = cy + 90;
            this.addChild(this._btnLogin);

            // Botón Crear Cuenta
            this._btnRegister = new Sprite_AuthButton("Crear Cuenta", "#002D5C", 160, 35, 16, this.attemptRegister.bind(this));
            this._btnRegister.x = cx - 80;
            this._btnRegister.y = cy + 150;
            this.addChild(this._btnRegister);

            this._statusText = new Sprite(new Bitmap(Graphics.width, 40));
            this._statusText.y = cy + 240;
            this._statusText.bitmap.fontSize = 18;
            this._statusText.bitmap.outlineWidth = 4;
            this.addChild(this._statusText);
        }

        createHTMLUI() {
            const inputStyle = `
                position: absolute;
                width: 260px;
                height: 30px;
                background: rgba(5, 5, 5, 0.9);
                border: 2px solid #555555;
                color: #FFFFFF;
                font-family: 'Times New Roman', serif;
                font-size: 18px;
                padding: 4px;
                z-index: 1000;
                outline: none;
                text-align: center;
                box-shadow: inset 0px 0px 10px #000;
                transform: translate(-50%, -50%);
            `;

            const labelStyle = `
                position: absolute;
                color: #F4D03F;
                font-family: 'Arial', sans-serif;
                font-size: 20px;
                font-weight: bold;
                text-shadow: 2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
                z-index: 1000;
                text-align: center;
                transform: translate(-50%, -50%);
                pointer-events: none; /* Para que no estorben si haces clic en ellos */
            `;

            const stopPropagation = (e) => e.stopPropagation();

            // Etiqueta Usuario
            this._labelUser = document.createElement('div');
            this._labelUser.innerText = "Nombre de Cuenta";
            this._labelUser.style.cssText = labelStyle;
            document.body.appendChild(this._labelUser);

            // Input Usuario
            this._userEmailInput = document.createElement('input');
            this._userEmailInput.type = 'text';
            this._userEmailInput.style.cssText = inputStyle;
            this._setupInputEvents(this._userEmailInput, stopPropagation);
            document.body.appendChild(this._userEmailInput);

            // Etiqueta Contraseña
            this._labelPass = document.createElement('div');
            this._labelPass.innerText = "Contraseña";
            this._labelPass.style.cssText = labelStyle;
            document.body.appendChild(this._labelPass);

            // Input Contraseña
            this._passwordInput = document.createElement('input');
            this._passwordInput.type = 'password';
            this._passwordInput.style.cssText = inputStyle;
            this._setupInputEvents(this._passwordInput, stopPropagation);
            document.body.appendChild(this._passwordInput);

            const email = Vermilion.Net.remembered();
            if (email) {
                this._userEmailInput.value = email;
                this._passwordInput.value = SAVED;
            }
            this.updateHTMLPositions();
        }

        _setupInputEvents(element, handler) {
            ['keydown', 'keyup', 'keypress', 'mousedown', 'mouseup', 'click'].forEach(eventType => {
                element.addEventListener(eventType, handler);
            });
        }

        updateHTMLPositions() {
            const canvas = Graphics._canvas;
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            
            const centerX = rect.left + (rect.width / 2);
            const centerY = rect.top + (rect.height / 2);
            
            if (this._labelUser) {
                this._labelUser.style.left = centerX + 'px';
                this._labelUser.style.top = (centerY - 100) + 'px'; 
            }
            if (this._userEmailInput) {
                this._userEmailInput.style.left = centerX + 'px';
                this._userEmailInput.style.top = (centerY - 65) + 'px'; 
            }
            if (this._labelPass) {
                this._labelPass.style.left = centerX + 'px';
                this._labelPass.style.top = (centerY - 10) + 'px'; 
            }
            if (this._passwordInput) {
                this._passwordInput.style.left = centerX + 'px';
                this._passwordInput.style.top = (centerY + 25) + 'px'; 
            }
        }

        setStatus(text, color = "#FFFFFF") {
            this._statusText.bitmap.clear();
            this._statusText.bitmap.textColor = color;
            this._statusText.bitmap.drawText(text, 0, 0, Graphics.width, 40, "center");
        }

        async attemptLogin() {
            await this.authenticate("login", this._btnLogin, "Entrar");
        }

        async attemptRegister() {
            await this.authenticate("register", this._btnRegister, "Crear Cuenta");
        }

        async authenticate(action, button, label) {
            if (this._busy) return;
            const email = this._userEmailInput.value.trim();
            const password = this._passwordInput.value;
            if (!email || !password) {
                SoundManager.playBuzzer();
                return this.setStatus("Introduce tu correo y contraseña.", "#FF8800");
            }
            if (action === "register" && password.length < 6) {
                SoundManager.playBuzzer();
                return this.setStatus("La contraseña es muy corta (mínimo 6).", "#FF8800");
            }
            Vermilion.Net.setOffline(false);
            if (password === SAVED) {
                if (action !== "login" || email !== Vermilion.Net.remembered()) return this.setStatus("Escribe la contraseña.", "#FF8800");
                // El juego es solo online: se comprueba que hay conexión antes de entrar
                this._busy = true;
                this.setStatus("Conectando...", "#FFFF00");
                try {
                    await Vermilion.Net.check();
                    return this.onAuthSuccess();
                } catch (e) {
                    SoundManager.playBuzzer();
                    this._busy = false;
                    return this.setStatus("No se pudo conectar. Revisa tu internet o escribe la contraseña.", "#FF0000");
                }
            }
            this._busy = true;
            this.setStatus("Conectando...", "#FFFF00");
            button.setText("...");
            try {
                await Vermilion.Net[action](email, password);
                SoundManager.playRecovery();
                this.setStatus("¡Éxito!", "#00FF00");
                setTimeout(() => this.onAuthSuccess(), 800);
            } catch (e) {
                SoundManager.playBuzzer();
                const messages = {
                    INVALID_LOGIN_CREDENTIALS: "Datos incorrectos. Inténtalo de nuevo.",
                    EMAIL_EXISTS: "Ese correo ya tiene cuenta.",
                    INVALID_EMAIL: "El correo no es válido."
                };
                this.setStatus(messages[e.message] || "No se pudo conectar. Revisa tu conexión a internet.", "#FF0000");
                this._busy = false;
            }
            button.setText(label);
        }

        onAuthSuccess() {
            this.removeHTML();
            this.fadeOutAll();
            // Llama a la ruta original que intercepta tu otro plugin
            SceneManager.goto(Scene_Title);
        }

        removeHTML() {
            [this._labelUser, this._userEmailInput, this._labelPass, this._passwordInput].forEach(el => {
                if (el && el.parentNode) el.parentNode.removeChild(el);
            });
            window.removeEventListener('resize', this._resizeListener);
        }

        terminate() {
            super.terminate();
            this.removeHTML();
        }
    }
    window.Scene_AccountAuth = Scene_AccountAuth;
})();