/*:
 * @target MZ
 * @plugindesc [v4.0] Chat estilo WoW: pestañas, canales, emotes y bocadillos (debe ir después de Vermilion_UI)
 * @author Vermilion
 *
 * @param logConfig
 * @text ⚙️ Configuración de Interfaz
 *
 * @param marginX
 * @parent logConfig
 * @text Margen Izquierdo
 * @type number
 * @default 10
 *
 * @param marginY
 * @parent logConfig
 * @text Margen Inferior
 * @type number
 * @default 15
 *
 * @param width
 * @parent logConfig
 * @text Ancho del Log
 * @type number
 * @default 450
 *
 * @param height
 * @parent logConfig
 * @text Alto Normal
 * @type number
 * @default 180
 *
 * @param heightLarge
 * @parent logConfig
 * @text Alto Expandido
 * @type number
 * @default 350
 *
 * @param fontSize
 * @parent logConfig
 * @text Tamaño de Fuente
 * @type number
 * @default 16
 *
 * @param colorsConfig
 * @text 🎨 Configuración de Colores
 *
 * @param colorName
 * @parent colorsConfig
 * @text Color Nombre (Personaje)
 * @type text
 * @default #00c8ff
 *
 * @param colorDialog
 * @parent colorsConfig
 * @text Color Diálogo Normal
 * @type text
 * @default #ffffff
 *
 * @param colorNarration
 * @parent colorsConfig
 * @text Color Narración (<title>)
 * @type text
 * @default #ffd100
 *
 * @param colorEmote
 * @parent colorsConfig
 * @text Color Emote (**acción**)
 * @type text
 * @default #ff8000
 *
 * @param colorSystem
 * @parent colorsConfig
 * @text Color Sistema/Objetos
 * @type text
 * @default #1eff00
 *
 * @command show
 * @text Mostrar Log
 * @desc Muestra la ventana del Log en el mapa.
 *
 * @command hide
 * @text Ocultar Log
 * @desc Oculta temporalmente la ventana del Log.
 */

var Vermilion = Vermilion || {};
Vermilion.WoWLog = {};
Vermilion.WoWLog.Parameters = PluginManager.parameters('Vermilion_WoWLog');

Vermilion.WoWLog.MarginX = Number(Vermilion.WoWLog.Parameters['marginX'] || 10);
Vermilion.WoWLog.MarginY = Number(Vermilion.WoWLog.Parameters['marginY'] || 15);
Vermilion.WoWLog.Width = Number(Vermilion.WoWLog.Parameters['width'] || 450);
Vermilion.WoWLog.Height = Number(Vermilion.WoWLog.Parameters['height'] || 180);
Vermilion.WoWLog.HeightLarge = Number(Vermilion.WoWLog.Parameters['heightLarge'] || 350);
Vermilion.WoWLog.FontSize = Number(Vermilion.WoWLog.Parameters['fontSize'] || 16);

Vermilion.WoWLog.ColorName = String(Vermilion.WoWLog.Parameters['colorName'] || '#00c8ff');
Vermilion.WoWLog.ColorDialog = String(Vermilion.WoWLog.Parameters['colorDialog'] || '#ffffff');
Vermilion.WoWLog.ColorNarration = String(Vermilion.WoWLog.Parameters['colorNarration'] || '#ffd100');
Vermilion.WoWLog.ColorEmote = String(Vermilion.WoWLog.Parameters['colorEmote'] || '#ff8000');
Vermilion.WoWLog.ColorSystem = String(Vermilion.WoWLog.Parameters['colorSystem'] || '#1eff00');

//=============================================================================
// Game_System
//=============================================================================
Game_System.prototype.getWoWLogMessages = function() {
    if (!this._wowLogMessages) this._wowLogMessages = [];
    return this._wowLogMessages;
};

Game_System.prototype.getWoWLogMode = function() {
    // 0: Cerrado (Muestra icono), 1: Normal, 2: Minimizado (Solo pestaña)
    if (this._wowLogMode === undefined) this._wowLogMode = 1; 
    return this._wowLogMode;
};

Game_System.prototype.setWoWLogMode = function(mode) {
    this._wowLogMode = mode;
};

Game_System.prototype.getWoWLogTotalCount = function() {
    if (this._wowLogTotalCount === undefined) this._wowLogTotalCount = 0;
    return this._wowLogTotalCount;
};

Game_System.prototype.addWoWLog = function(messageData) {
    const messages = this.getWoWLogMessages();
    messageData.time = messageData.time || Date.now();
    messages.push(messageData);
    if (this._wowLogTotalCount === undefined) this._wowLogTotalCount = 0;
    this._wowLogTotalCount++;
    if (messages.length > 80) messages.shift(); // Historial ampliado
};

//=============================================================================
// Plugin Commands
//=============================================================================
PluginManager.registerCommand("Vermilion_WoWLog", "show", () => {
    $gameSystem.setWoWLogMode(1);
});

PluginManager.registerCommand("Vermilion_WoWLog", "hide", () => {
    $gameSystem.setWoWLogMode(0);
});

//=============================================================================
// Intercepting Messages and Items
//=============================================================================
const _Window_Message_startMessage = Window_Message.prototype.startMessage;
Window_Message.prototype.startMessage = function() {
    _Window_Message_startMessage.call(this);
    
    let speaker = $gameMessage.speakerName();
    let rawText = $gameMessage.allText();

    // 1. Limpiar tags ocultos del usuario (ej: <target:x>)
    rawText = rawText.replace(/<[^>]*>/g, '').trim();
    // 2. Limpiar tags de sistema, comandos de RM (\!, \C[1], \>) y saltos de linea
    rawText = rawText.replace(/\n/g, ' ');
    rawText = rawText.replace(/\\[A-Za-z]+(\[[^\]]*\])?/g, ''); // Quita \C[x], \I[x], \N[x] etc.
    rawText = rawText.replace(/\\[!><|^.$]/g, ''); // Quita \!, \>, \<, \|, \^, \.
    
    let isNarration = false;
    let cleanSpeaker = "";

    if (speaker) {
        let speakerLower = speaker.toLowerCase().trim();
        
        // Comprobar narración (ahora mucho más permisivo buscando solo "title")
        if (speakerLower.includes("title")) {
            isNarration = true;
            cleanSpeaker = speaker.replace(/<?title>?/ig, "").trim(); 
        } else {
            cleanSpeaker = speaker.trim();
        }
    }

    // Guardar los datos puros. El renderizador se encargará de cortarlo y colorearlo.
    $gameSystem.addWoWLog({
        speaker: cleanSpeaker,
        text: rawText,
        isNarration: isNarration,
        isSystem: false
    });
};

const _Game_Party_gainItem = Game_Party.prototype.gainItem;
Game_Party.prototype.gainItem = function(item, amount, includeEquip) {
    _Game_Party_gainItem.call(this, item, amount, includeEquip);
    if (item && amount > 0 && !window.Vermilion?.money?.isCoin(item)) {
        $gameSystem.addWoWLog({
            speaker: "",
            text: `Has obtenido: ${item.name} x${amount}`,
            isNarration: false,
            isSystem: true
        });
    }
};

//=============================================================================
// Ventana de chat y bocadillos (DOM)
//=============================================================================
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};
    V.WoWLog = Vermilion.WoWLog;
    const { h } = V.ui;
    const P = Vermilion.WoWLog;
    const opt = () => V.opt || { chatSize: 14, chatAlpha: 70, chatFade: true, chatTime: false, bubbles: true };

    const EMOTICONS = [[":D", "😄"], ["xD", "😆"], [":)", "🙂"], [";)", "😉"], [":(", "🙁"], [":'(", "😢"], [":P", "😛"],
        [":o", "😮"], ["<3", "❤️"], [">:(", "😠"], ["^^", "😊"]];
    const EMOJI = "🙂 😄 😆 😉 😊 😍 😎 🤔 😅 😂 🙁 😢 😭 😠 😮 😴 👍 👎 👋 👏 🙏 💪 ❤️ 💔 ⭐ 🔥 ⚔️ 🛡️ 🏹 🧪 💰 🎉".split(" ");
    // nombre: [texto, emoji, globo de RPG Maker]
    const EMOTES = {
        saludar: ["saluda", "👋", 3], adios: ["se despide", "👋", 8], reir: ["se ríe", "😂", 14], llorar: ["llora", "😢", 8],
        gracias: ["da las gracias", "🙏", 4], bailar: ["se pone a bailar", "💃", 3], enfado: ["se enfada", "😠", 7],
        amor: ["muestra su cariño", "❤️", 4], dormir: ["se echa a dormir", "😴", 10], si: ["asiente", "👍", 9],
        no: ["niega con la cabeza", "👎", 5], duda: ["no entiende nada", "🤔", 2], aplaudir: ["aplaude", "👏", 9]
    };
    const emoticons = text => EMOTICONS.reduce((out, [from, to]) =>
        out.split(" ").map(word => (word === from ? to : word)).join(" "), text);

    // ---------- Canales ----------
    function channelOf(m) {
        const who = m.speaker || "";
        if (who.startsWith("[Grupo]")) return "group";
        if (who.endsWith(" susurra") || who.startsWith("Para ")) return "whisper";
        if (m.isSystem) return (m.text || "").startsWith("Has obtenido") ? "loot" : "system";
        if (m.isNarration) return "npc";
        return "say";
    }
    const TABS = [["all", "General", null], ["talk", "Charla", ["say", "group", "whisper", "npc"]], ["group", "Grupo", ["group"]],
        ["whisper", "Susurros", ["whisper"]], ["system", "Sistema", ["system", "loot"]]];
    const COLORS = { say: P.ColorDialog, group: "#8fb4ff", whisper: "#ff7ee0", system: "#ffd100", loot: P.ColorSystem, npc: "#ffe7a8" };

    const style = document.createElement("style");
    style.textContent = `
    .vm-chat{width:370px;border-radius:8px;transition:background .4s;--a:.7;background:rgba(8,7,10,var(--a));border:1px solid #ffffff1a}
    .vm-chat.vm-idle{background:rgba(8,7,10,.12);border-color:transparent}
    .vm-chat.vm-idle .vm-chattabs,.vm-chat.vm-idle .vm-chatinput{opacity:0}
    .vm-chattabs{display:flex;gap:2px;padding:3px 4px 0;transition:opacity .4s}
    .vm-chattabs span{padding:2px 8px;font-size:12px;color:#a99a78;cursor:pointer;border-radius:5px 5px 0 0;position:relative}
    .vm-chattabs span.vm-active{background:#ffffff14;color:#ffd36b}
    .vm-chattabs span.vm-new::after{content:"";position:absolute;right:1px;top:2px;width:6px;height:6px;border-radius:50%;background:#ff7ee0}
    .vm-chatlog{height:150px;overflow-y:auto;padding:4px 8px;line-height:1.35;text-shadow:0 0 2px #000,0 1px 2px #000;word-wrap:break-word;user-select:text}
    .vm-chatlog::-webkit-scrollbar{width:5px}.vm-chatlog::-webkit-scrollbar-thumb{background:#ffffff30;border-radius:3px}
    .vm-chatlog time{color:#777;margin-right:5px;font-size:.85em}
    .vm-chatlog a{cursor:pointer}.vm-chatlog a:hover{text-decoration:underline}
    .vm-chatlog i{color:${P.ColorEmote}}
    .vm-chatinput{display:flex;gap:4px;align-items:center;padding:4px;transition:opacity .4s;position:relative}
    .vm-chatinput label{font-size:12px;color:#ffd36b;white-space:nowrap;max-width:110px;overflow:hidden;text-overflow:ellipsis}
    .vm-chatinput input{flex:1;min-width:0;background:#000b;color:#fff;border:1px solid #5c4a2a;border-radius:4px;padding:4px 6px;outline:none;font-size:13px}
    .vm-chatinput input:focus{border-color:#ffd36b}
    .vm-chatinput button{background:none;border:0;cursor:pointer;font-size:16px;padding:0 3px}
    .vm-emoji{position:absolute;right:0;bottom:34px;width:240px;display:flex;flex-wrap:wrap;gap:2px;padding:6px;background:#141110f8;border:1px solid #8a6d3b;border-radius:8px}
    .vm-bubbles{position:absolute;top:0;left:0;right:0;bottom:0;overflow:hidden;pointer-events:none}
    .vm-bubble{position:absolute;max-width:240px;width:max-content;transform:translate(-50%,-100%);padding:6px 11px;border-radius:13px;
      background:#fffdf6;color:#1b1612;font:500 14px 'Segoe UI','Segoe UI Emoji',sans-serif;line-height:1.3;text-align:center;
      border:2px solid #2a2118;box-shadow:0 3px 8px #0007;word-wrap:break-word;animation:vm-pop .18s ease-out}
    .vm-bubble::after{content:"";position:absolute;left:50%;bottom:-8px;width:10px;height:10px;margin-left:-6px;background:inherit;
      border-right:2px solid #2a2118;border-bottom:2px solid #2a2118;transform:rotate(45deg)}
    .vm-bubble.vm-emote{background:#2b1a0cf2;color:#ffb257;border-color:#ff8000;font-style:italic}
    .vm-bubble.vm-emote::after{border-color:#ff8000}
    .vm-bubble.vm-big{font-size:28px;padding:3px 10px}
    @keyframes vm-pop{from{opacity:0;margin-top:8px}to{opacity:1;margin-top:0}}`;
    document.head.appendChild(style);

    // ---------- Ventana ----------
    let tab = "all", sticky = "", custom = null, history = [], cursor = 0, drawn = -1, system = null, lastActivity = 0, hover = false;
    const unread = {};
    const tabs = h("div", { cls: "vm-chattabs" }), log = h("div", { cls: "vm-chatlog" });
    const channel = h("label"), input = h("input", { maxLength: 200, spellcheck: false });
    const picker = h("div", { cls: "vm-emoji" }, EMOJI.map(e => h("button", { onclick: () => {
        input.value += e;
        picker.style.display = "none";
        input.focus();
    } }, e)));
    picker.style.display = "none";
    const chat = h("div", { cls: "vm-chat", onmouseenter: () => { hover = true; }, onmouseleave: () => { hover = false; lastActivity = Date.now(); } },
        tabs, log, h("div", { cls: "vm-chatinput" }, channel, input,
            h("button", { title: "Emoticonos", onclick: () => { picker.style.display = picker.style.display ? "" : "none"; } }, "😊"), picker));
    chat.addEventListener("mouseup", e => e.stopPropagation());

    function drawTabs() {
        tabs.textContent = "";
        tabs.append(...TABS.map(([id, label]) => h("span", { cls: (tab === id ? "vm-active" : "") + (unread[id] ? " vm-new" : ""),
            onclick: () => { tab = id; unread[id] = false; drawn = -1; drawTabs(); } }, label)));
    }
    const idleLabel = () => { channel.textContent = custom ? custom.label : sticky ? "Grupo:" : "Decir:"; };

    function start(text) {
        input.value = text;
        input.focus();
    }
    function richText(text) {
        return String(text).split(/(\*\*.*?\*\*|\*.*?\*)/g).filter(Boolean).map(part =>
            part.length > 1 && part.startsWith("*") && part.endsWith("*") ? h("i", null, part.replace(/^\*+|\*+$/g, "")) : part);
    }
    function line(m) {
        const kind = channelOf(m), o = opt();
        const who = m.speaker;
        let name = null;
        if (who) {
            const other = who.startsWith("Para ") ? who.slice(5) : who.endsWith(" susurra") ? who.slice(0, -8) : null;
            const target = other || (kind === "say" && !m.npc ? who : null);
            name = h("a", { title: target ? "Susurrar" : "", onclick: target ? () => start(`/s ${target} `) : null },
                kind === "group" ? `${who}: ` : m.isNarration ? `${who} ` : `[${who}]: `);
            if (kind === "say") name.style.color = P.ColorName;
        }
        const time = o.chatTime && m.time ? h("time", null, new Date(m.time).toTimeString().slice(0, 5)) : null;
        return h("div", { css: `color:${COLORS[kind]}` }, time, name, richText(m.text));
    }

    function render() {
        const all = $gameSystem.getWoWLogMessages(), total = $gameSystem.getWoWLogTotalCount();
        const filter = TABS.find(t => t[0] === tab)[2];
        const fresh = system !== $gameSystem ? 0 : total - drawn;
        if (system === $gameSystem && fresh === 0 && drawn >= 0) return;
        const bottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 8 || drawn < 0 || system !== $gameSystem;
        if (system === $gameSystem && drawn >= 0) {
            for (const m of all.slice(-fresh)) {
                const kind = channelOf(m);
                for (const [id, , kinds] of TABS) if (kinds && id !== tab && (kind === "whisper" || kind === "group") && kinds.includes(kind) && id !== "talk") unread[id] = true;
            }
            lastActivity = Date.now();
            drawTabs();
        }
        system = $gameSystem;
        drawn = total;
        log.textContent = "";
        log.append(...all.filter(m => !filter || filter.includes(channelOf(m))).map(line));
        if (bottom) log.scrollTop = log.scrollHeight;
    }

    // ---------- Envío ----------
    const say = (text, extra) => {
        if (!V.Net || !V.Net.room()) return V.Net.log("Sin conexión: nadie puede oírte.");
        V.Net.say(text, extra);
    };
    // /bug: el aviso llega a la base de datos (bugs/) con el sitio exacto
    let bugAt = 0;
    function reportBug(text) {
        if (!text) return V.Net.log("Escribe /bug y lo que ha pasado. Ejemplo: /bug me quedo atascado junto al pozo");
        if (!V.Net || !V.Net.online()) return V.Net.log("No hay conexión: no se ha podido enviar.");
        if (Date.now() - bugAt < 20000) return V.Net.log("Espera unos segundos antes de enviar otro.");
        bugAt = Date.now();
        const a = $gameParty.leader();
        V.Net.db("POST", `bugs/${V.Net.uid()}`, {
            text: text.slice(0, 500), name: a.name(), level: a.level, cls: a.currentClass().name,
            map: $gameMap.mapId(), zone: $gameMap.displayName(), x: $gamePlayer.x, y: $gamePlayer.y, t: { ".sv": "timestamp" }
        }).then(() => V.Net.log("¡Gracias! Aviso enviado."))
            .catch(() => { bugAt = 0; V.Net.log("No se pudo enviar el aviso."); });
    }
    function submit(text) {
        if (custom) return custom.send(emoticons(text));
        if (text === "/g") { sticky = "/g "; return idleLabel(); }
        if (text === "/d" || text === "/decir") { sticky = ""; return idleLabel(); }
        if (text.startsWith("/g ")) sticky = "/g ";
        else if (text.startsWith("/d ")) { sticky = ""; text = text.slice(3); }
        else if (sticky && text[0] !== "/") text = sticky + text;
        idleLabel();
        if (text[0] !== "/") return say(emoticons(text));
        const [cmd, ...rest] = text.slice(1).split(" ");
        const emote = EMOTES[cmd.toLowerCase()];
        if (emote) return say(`**${emote[1]} ${emote[0]}${rest.length ? " a " + rest.join(" ") : ""}**`, { b: emote[2] });
        if (cmd === "bug") return reportBug(rest.join(" ").trim());
        if (cmd === "ayuda") {
            V.Net.log("Chat: /g grupo · /d decir · /s Nombre mensaje (susurro) · /r responder · /invitar Nombre · /salir (del grupo)");
            V.Net.log("/bug texto: avisar de un error (se guarda dónde estás)");
            V.Net.log("Emotes: " + Object.keys(EMOTES).map(e => "/" + e).join(" "));
            return;
        }
        if (V.chatCommand) V.chatCommand(`/${cmd} ${emoticons(rest.join(" "))}`.trim());
    }

    input.onfocus = () => { Input.clear(); lastActivity = Date.now(); };
    input.onblur = () => { setTimeout(() => { if (document.activeElement !== input) { custom = null; input.placeholder = "Intro para escribir · /ayuda"; idleLabel(); } }, 150); };
    ["keyup", "keypress"].forEach(t => input.addEventListener(t, e => e.stopPropagation()));
    input.addEventListener("keydown", e => {
        e.stopPropagation();
        if (e.key === "Enter") {
            const text = input.value.trim();
            input.value = "";
            picker.style.display = "none";
            if (text) {
                if (!custom) { history.push(text); history = history.slice(-20); cursor = history.length; }
                submit(text);
            }
            custom = null;
            input.blur();
        } else if (e.key === "Escape") {
            input.value = "";
            picker.style.display = "none";
            input.blur();
        } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            cursor = Math.max(0, Math.min(history.length, cursor + (e.key === "ArrowUp" ? -1 : 1)));
            input.value = history[cursor] || "";
        }
    });
    input.placeholder = "Intro para escribir · /ayuda";
    drawTabs();
    idleLabel();

    V.chat = {
        el: chat,
        open(placeholder, send) {
            custom = send ? { send, label: (placeholder || "").replace(/\.\.\.$/, ":") } : null;
            if ($gameSystem.getWoWLogMode() === 0) $gameSystem.setWoWLogMode(1);
            idleLabel();
            Input.clear();
            input.focus();
        },
        restyle() {
            const o = opt();
            log.style.fontSize = o.chatSize + "px";
            chat.style.setProperty("--a", o.chatAlpha / 100);
            drawn = -1;
        }
    };

    // ---------- Bocadillos ----------
    const layer = h("div", { cls: "vm-bubbles" });
    V.ui.root.insertBefore(layer, V.ui.root.firstChild);
    const bubbles = new Map(); // personaje -> { el, until }
    V.bubble = (who, text) => {
        if (!who || !opt().bubbles) return;
        const old = bubbles.get(who);
        if (old) old.el.remove();
        const emote = text.startsWith("**");
        const clean = text.replace(/\*/g, "");
        const onlyEmoji = !/[A-Za-z0-9ÁÉÍÓÚáéíóúÑñ]/.test(clean) && clean.length <= 8;
        const el = h("div", { cls: "vm-bubble" + (emote ? " vm-emote" : "") + (onlyEmoji ? " vm-big" : "") }, clean);
        layer.appendChild(el);
        bubbles.set(who, { el, until: Date.now() + Math.min(9000, 3000 + clean.length * 60) });
    };
    function updateBubbles() {
        if (!bubbles.size) return;
        const rect = Graphics._canvas.getBoundingClientRect(), k = rect.width / Graphics.width;
        for (const [who, b] of bubbles) {
            if (Date.now() > b.until) { b.el.remove(); bubbles.delete(who); continue; }
            const sy = (who._vermilionScale && who._vermilionScale.y) || 1;
            b.el.style.left = rect.left + who.screenX() * k + "px";
            b.el.style.top = rect.top + (who.screenY() - 52 * sy - 22) * k + "px";
        }
    }

    const _update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _update.call(this);
        render();
        updateBubbles();
        const mode = $gameSystem.getWoWLogMode();
        log.style.display = mode === 1 ? "" : "none";
        const active = hover || document.activeElement === input || Date.now() - lastActivity < 12000;
        chat.classList.toggle("vm-idle", !!opt().chatFade && !active);
    };
    const _terminate = Scene_Map.prototype.terminate;
    Scene_Map.prototype.terminate = function() {
        _terminate.call(this);
        bubbles.forEach(b => b.el.remove());
        bubbles.clear();
        drawn = -1;
    };
})();
