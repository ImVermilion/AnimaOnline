//=============================================================================
// Vermilion_Combat.js
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v2.0] Combate: habilidades por clase, amenaza, IA, botín y experiencia (sustituye a Vermilion_ABS)
 * @author Vermilion Games
 * @help
 * ============================================================================
 * Orden: ... Vermilion_Online, Vermilion_Social, Vermilion_CombatFX,
 * Vermilion_Combat, Vermilion_HUD.   Desactiva Vermilion_ABS.
 * ============================================================================
 * ENEMIGOS
 * La vida, ataque, defensa, experiencia, oro y "objetos que suelta" salen de
 * la pestaña Enemigos de la base de datos. El resto son etiquetas que puedes
 * poner en la NOTA del enemigo (valen para todos) o en un COMENTARIO del
 * evento (solo ese enemigo; tienen prioridad).
 *
 * Imprescindible en el evento:  <enemyId: 1>
 *
 * <nivel: 3>
 * <vision: 6>           distancia a la que te ve (antes absSight)
 * <correa: 15>          distancia máxima desde su sitio (antes absReset)
 * <alcance: 1.2>        distancia de ataque (antes absRange)
 * <velocidad: 3.5>
 * <ritmo: 2>            segundos entre ataques
 * <reaparece: 30>       segundos
 * <disparo: arrow>      ataca a distancia: arrow, rock, fire, shadow, frost, knife
 * <agresivo: no>        no ataca hasta que le pegan
 * <jefe>
 * <habilidad: carga>    puedes poner varias líneas. Disponibles:
 *     carga, golpe, bola_fuego, rayo, veneno, telarana, desgarro,
 *     curarse, aullido, enfurecer
 *
 * BOTÍN (además de "objetos que suelta" de la base de datos)
 * <loot: Carne de Jabalí, 50%, 1-2>     nombre, probabilidad, cantidad
 * <loot: arma 3, 5%>                    también "objeto 28" o "armadura 2"
 * <oro: 3-8>
 *
 * AL MORIR (igual que antes)
 * <dieVar: ID, VAL>  <dieSwitch: ID>  <dieSelfSw: A>  <noErase: true>
 */
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};
    const fx = V.fx;

    const rand = (a, b) => a + Math.random() * (b - a);
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const opt = () => V.opt || {};
    const hero = () => $gameParty.leader();
    const dead = () => !!hero() && hero().hp <= 0;
    const onMap = () => SceneManager._scene instanceof Scene_Map;
    const log = text => $gameSystem.addWoWLog && $gameSystem.addWoWLog({ speaker: "", text, isSystem: true });
    const warn = text => { if (V.ui) V.ui.toast(text, true); };

    // =====================================================================
    // RED (sin conexión todo funciona igual, solo en local)
    // =====================================================================
    const net = () => (V.Net && V.Net.room && V.Net.room() ? V.Net : null);
    const myUid = () => (net() ? net().uid() : "local");
    const now = () => (net() ? net().now() : Date.now());
    const linked = ev => !!net() && net().shared(ev);
    const leads = ev => !linked(ev) || net().isHost();
    const inc = value => ({ ".sv": { increment: value } });
    const enemyKey = ev => "e" + ev.eventId();
    const node = ev => (linked(ev) ? (net().tree().enemies || {})[enemyKey(ev)] : null);
    const localNode = ev => {
        const tree = net().tree();
        tree.enemies = tree.enemies || {};
        return (tree.enemies[enemyKey(ev)] = tree.enemies[enemyKey(ev)] || {});
    };
    const send = (method, path, body) => net() && net().db(method, `maps/${net().room()}/${path}`, body).catch(e => console.warn("[Combate]", e.message || e));

    // =====================================================================
    // CLASES Y HABILIDADES
    // =====================================================================
    // res: mana | ira | energia | concentracion
    const CLASSES = {
        1: { res: "ira", auto: { range: 1.6, rate: 100 } },
        2: { res: "mana", auto: { range: 6, rate: 115, shot: "arcane", magic: true } },
        3: { res: "energia", auto: { range: 1.6, rate: 72 } },
        4: { res: "concentracion", auto: { range: 7, rate: 100, shot: "arrow" } },
        5: { res: "mana", auto: { range: 1.6, rate: 105 } },
        6: { res: "mana", auto: { range: 6, rate: 115, shot: "holy", magic: true } },
        7: { res: "mana", auto: { range: 6, rate: 115, shot: "shadow", magic: true } },
        8: { res: "energia", auto: { range: 1.6, rate: 80 } }
    };
    const RES = {
        mana: { name: "Maná", color: "mana" },
        ira: { name: "Ira", color: "rage", regen: -1, start: 0 },
        energia: { name: "Energía", color: "energy", regen: 11, start: 100 },
        concentracion: { name: "Concentración", color: "focus", regen: 8, start: 100 }
    };

    // [clase, nivel, id, nombre, icono, coste, reutilización s, lanzamiento s, alcance, tipo, datos, descripción]
    const TABLE = [
        [1, 1, "golpe", "Golpe heroico", 77, 15, 3, 0, 1.6, "hit", { power: 1.9, color: 0xffc14d }, "Un tajo brutal."],
        [1, 1, "cargar", "Cargar", 82, 0, 12, 0, 8, "dash", { power: 0.8, stun: 1.5, gain: 25 }, "Embistes al enemigo y lo aturdes."],
        [1, 2, "torbellino", "Torbellino", 69, 30, 8, 0, 0, "area", { at: "self", radius: 1.9, power: 1.4, fx: "whirl" }, "Golpeas a todo lo que te rodea."],
        [1, 3, "grito", "Grito de guerra", 34, 10, 30, 0, 0, "buff", { radius: 6, time: 20, atk: 1.25, color: 0xff5a3a, shout: true }, "+25% de ataque a ti y a tu grupo."],
        [1, 4, "provocar", "Provocar", 5, 0, 8, 0, 7, "taunt", {}, "El enemigo te ataca a ti."],
        [1, 6, "terremoto", "Terremoto", 68, 45, 20, 0, 0, "area", { at: "self", radius: 3, power: 1.8, stun: 2, fx: "earth" }, "Revientas el suelo y aturdes."],

        [2, 1, "bolafuego", "Bola de fuego", 64, 14, 0, 1.6, 7, "hit", { power: 2.3, magic: true, shot: "fire", dot: { time: 4, power: 0.5, kind: "burn" } }, "Deja al objetivo ardiendo."],
        [2, 1, "escarcha", "Descarga de escarcha", 65, 11, 0, 1.0, 7, "hit", { power: 1.5, magic: true, shot: "frost", slow: 5 }, "Daña y ralentiza."],
        [2, 2, "novahielo", "Nova de escarcha", 65, 22, 15, 0, 0, "area", { at: "self", radius: 2.8, power: 0.8, magic: true, stun: 3, fx: "frost" }, "Congela a los enemigos cercanos."],
        [2, 4, "relampago", "Cadena de relámpagos", 66, 28, 8, 0.8, 7, "chain", { power: 1.8, magic: true, jumps: 3 }, "Salta hasta a tres enemigos."],
        [2, 6, "barrera", "Barrera arcana", 81, 24, 25, 0, 0, "shield", { self: true, power: 7, time: 15, color: 0xb36bff }, "Absorbe daño."],
        [2, 8, "meteoro", "Meteoro", 64, 45, 30, 2.0, 8, "area", { at: "target", radius: 2.6, power: 3.3, magic: true, fx: "meteor" }, "Cae fuego del cielo."],

        [3, 1, "punalada", "Puñalada", 96, 40, 0, 0, 1.6, "hit", { power: 1.7, color: 0xff6060 }, "Golpe rápido y certero."],
        [3, 1, "envenenar", "Hoja envenenada", 2, 35, 3, 0, 1.6, "hit", { power: 0.6, color: 0x7dff5a, dot: { time: 10, power: 2, kind: "poison" } }, "Envenena al objetivo."],
        [3, 2, "cuchillo", "Lanzar cuchillo", 96, 25, 6, 0, 6, "hit", { power: 1.1, shot: "knife", slow: 4 }, "Daña y ralentiza a distancia."],
        [3, 4, "abanico", "Abanico de cuchillos", 69, 45, 8, 0, 0, "area", { at: "self", radius: 2.8, power: 1.2, fx: "knives" }, "Cuchillos en todas direcciones."],
        [3, 6, "esfumarse", "Esfumarse", 6, 0, 40, 0, 0, "vanish", { time: 6 }, "Desapareces: los enemigos te olvidan."],
        [3, 8, "letal", "Golpe mortal", 1, 50, 10, 0, 1.6, "hit", { power: 2.6, execute: 2, color: 0xff2020 }, "Daño doble a enemigos con poca vida."],

        [4, 1, "certero", "Disparo certero", 102, 30, 0, 0.9, 8, "hit", { power: 2, shot: "arrow", color: 0xffd34d }, "Un disparo potente."],
        [4, 1, "conmocion", "Disparo de conmoción", 9, 20, 10, 0, 8, "hit", { power: 0.8, shot: "arrow", slow: 6 }, "Ralentiza mucho al enemigo."],
        [4, 2, "aguijon", "Picadura de serpiente", 2, 25, 4, 0, 8, "hit", { power: 0.4, shot: "poison", dot: { time: 12, power: 2.4, kind: "poison" } }, "Veneno de larga duración."],
        [4, 3, "multidisparo", "Multidisparo", 103, 35, 8, 0, 8, "area", { at: "target", radius: 2.6, power: 1.3, fx: "volley" }, "Alcanza a varios enemigos."],
        [4, 5, "destrabarse", "Destrabarse", 82, 0, 15, 0, 0, "leap", { tiles: -3 }, "Saltas hacia atrás."],
        [4, 8, "lluvia", "Lluvia de flechas", 102, 50, 20, 1.2, 8, "area", { at: "target", radius: 2.6, power: 2.4, fx: "arrows", ticks: 4 }, "Flechas sobre una zona."],

        [5, 1, "cruzado", "Golpe de cruzado", 70, 8, 4, 0, 1.6, "hit", { power: 1.6, color: 0xffe680, holy: true }, "Tajo sagrado."],
        [5, 1, "luz", "Luz sagrada", 72, 20, 0, 1.6, 8, "heal", { power: 8, color: 0xffe680 }, "Cura a un aliado o a ti."],
        [5, 2, "sentencia", "Sentencia", 70, 10, 8, 0, 6, "hit", { power: 1.3, shot: "hammer", threat: 2.5 }, "Martillo que genera mucha amenaza."],
        [5, 4, "consagracion", "Consagración", 78, 22, 10, 0, 0, "area", { at: "self", radius: 2.6, power: 1.8, magic: true, fx: "consecrate", ticks: 6, threat: 1.8 }, "El suelo arde con luz sagrada."],
        [5, 6, "escudodivino", "Escudo divino", 81, 18, 60, 0, 0, "shield", { self: true, power: 40, time: 8, color: 0xffd34d }, "Casi invulnerable unos segundos."],
        [5, 8, "martillo", "Martillo de justicia", 77, 16, 20, 0, 6, "hit", { power: 1, shot: "hammer", stun: 4 }, "Aturde al enemigo."],

        [6, 1, "punicion", "Punición", 70, 11, 0, 1.2, 7, "hit", { power: 1.8, magic: true, shot: "holy" }, "Luz que hiere."],
        [6, 1, "sanacion", "Sanación", 72, 20, 0, 1.5, 8, "heal", { power: 8, color: 0x6dff7a }, "Cura a un aliado o a ti."],
        [6, 2, "renovar", "Renovar", 84, 16, 0, 0, 8, "heal", { power: 8, hot: 12, color: 0x6dff7a }, "Cura poco a poco."],
        [6, 3, "escudo", "Palabra de poder: escudo", 81, 20, 6, 0, 8, "shield", { power: 6, time: 20, color: 0xfff0a0 }, "Protege a un aliado."],
        [6, 5, "dolor", "Palabra de sombra: dolor", 71, 15, 0, 0, 7, "hit", { power: 0.3, magic: true, shot: "shadow", dot: { time: 12, power: 2.6, kind: "shadow" } }, "Daño de sombra continuado."],
        [6, 8, "novasagrada", "Nova sagrada", 78, 32, 15, 0, 0, "area", { at: "self", radius: 3, power: 1.3, magic: true, fx: "holy", healAllies: 4 }, "Hiere enemigos y cura aliados."],

        [7, 1, "sombras", "Descarga de las sombras", 71, 14, 0, 1.6, 7, "hit", { power: 2.3, magic: true, shot: "shadow" }, "Un golpe de oscuridad."],
        [7, 1, "corrupcion", "Corrupción", 1, 12, 0, 0, 7, "hit", { power: 0.2, magic: true, shot: "shadow", dot: { time: 12, power: 2.6, kind: "shadow" } }, "Consume al enemigo."],
        [7, 2, "drenar", "Drenar vida", 84, 18, 6, 0.8, 6, "hit", { power: 1.5, magic: true, shot: "shadow", leech: 1, drain: true }, "Te curas con el daño que haces."],
        [7, 4, "debilidad", "Maldición de debilidad", 58, 10, 8, 0, 7, "hit", { power: 0.2, magic: true, shot: "shadow", weak: 12 }, "El enemigo pega un 40% menos."],
        [7, 6, "lluviafuego", "Lluvia de fuego", 64, 35, 15, 1.0, 8, "area", { at: "target", radius: 2.6, power: 2.4, magic: true, fx: "firerain", ticks: 4 }, "Fuego sobre una zona."],
        [7, 8, "demoniaca", "Piel demoníaca", 37, 20, 40, 0, 0, "buff", { time: 20, def: 1.4, mat: 1.2, color: 0x9b4dff }, "+defensa y +poder mágico."],

        [8, 1, "palma", "Palma del tigre", 77, 30, 0, 0, 1.6, "hit", { power: 1.6, color: 0x7fffd4 }, "Golpe veloz."],
        [8, 1, "giratoria", "Patada giratoria", 69, 40, 6, 0, 0, "area", { at: "self", radius: 1.9, power: 1.3, fx: "whirl", color: 0x7fffd4 }, "Golpeas a tu alrededor."],
        [8, 2, "rodar", "Rodar", 82, 0, 8, 0, 0, "leap", { tiles: 4 }, "Te lanzas hacia delante."],
        [8, 3, "toque", "Toque curativo", 72, 30, 8, 0, 6, "heal", { power: 9, color: 0x7fffd4 }, "Cura a un aliado o a ti."],
        [8, 5, "voladora", "Patada voladora", 82, 25, 14, 0, 7, "dash", { power: 1.2, stun: 2 }, "Saltas sobre el enemigo y lo aturdes."],
        [8, 8, "punos", "Puños de furia", 78, 50, 20, 0, 1.6, "hit", { power: 0.75, hits: 5, color: 0x7fffd4 }, "Cinco golpes seguidos."]
    ];
    const ABILITIES = {};
    for (const [cls, level, id, name, icon, cost, cd, cast, range, type, data, desc] of TABLE) {
        ABILITIES[id] = Object.assign({ cls, level, id, name, icon, cost, cd: cd * 60, cast: Math.round(cast * 60), range, type, desc }, data);
    }

    const klass = () => CLASSES[hero().currentClass().id] || CLASSES[1];
    const autoAbility = () => {
        const weapon = hero().weapons()[0], base = klass().auto;
        return { id: "auto", name: "Atacar", icon: weapon ? weapon.iconIndex : 76, level: 1, cost: 0, cd: 0, cast: 0,
            range: base.range, type: "auto", desc: "Ataque básico. Se repite solo mientras estés a su alcance." };
    };
    const ability = id => (id === "auto" ? autoAbility() : ABILITIES[id]);
    const classAbilities = () => [autoAbility()].concat(Object.values(ABILITIES)
        .filter(a => a.cls === hero().currentClass().id).sort((a, b) => a.level - b.level));
    // Lo aprendido con el instructor (los personajes antiguos conservan lo que ya tenían)
    function learnedSet() {
        if (!$gameSystem._vmLearned) {
            $gameSystem._vmLearned = {};
            for (const a of classAbilities()) if (a.level > 1 && a.level <= hero().level) $gameSystem._vmLearned[a.id] = true;
        }
        return $gameSystem._vmLearned;
    }
    const learned = id => { const a = ability(id); return !!a && (a.level <= 1 || !!learnedSet()[id]); };
    const learn = id => { learnedSet()[id] = true; };
    const known = () => classAbilities().filter(a => a.level <= hero().level && learned(a.id));

    // =====================================================================
    // ESTADO DEL JUGADOR
    // =====================================================================
    const P = { cd: {}, gcd: 0, cast: null, auto: 0, buffs: [], combatUntil: 0, engaged: false, res: {}, fx: [], n: 0 };
    let target = null;      // { ev, map } enemigo  |  { uid } jugador

    const inCombat = () => Date.now() < P.combatUntil;
    const touchCombat = () => { P.combatUntil = Date.now() + 5000; };
    const buffs = () => P.buffs.filter(b => b.until > Date.now());
    const mod = key => buffs().reduce((m, b) => m * (b[key] || 1), 1);
    const has = key => buffs().some(b => b[key]);
    const addBuff = b => {
        P.buffs = P.buffs.filter(x => x.id !== b.id);
        P.buffs.push(Object.assign({ until: Date.now() + b.time * 1000, tick: 60 }, b));
    };

    function resource() {
        const type = klass().res, info = RES[type], a = hero();
        if (type === "mana") return { type, name: info.name, color: info.color, cur: a.mp, max: a.mmp };
        if (P.res[type] === undefined) P.res[type] = info.start;
        return { type, name: info.name, color: info.color, cur: Math.round(P.res[type]), max: 100 };
    }
    function gain(amount) {
        const type = klass().res;
        if (type === "mana") hero().gainMp(Math.round(amount));
        else P.res[type] = Math.max(0, Math.min(100, resource().cur + amount));
    }

    const _lv = Game_Actor.prototype.shouldDisplayLevelUp;
    Game_Actor.prototype.shouldDisplayLevelUp = function() { return this === hero() ? false : _lv.call(this); };

    // =====================================================================
    // ENEMIGOS: datos
    // =====================================================================
    function readTags(text, into) {
        const re = /<\s*([^<>:]+?)\s*(?::\s*([^<>]*?))?\s*>/g;
        let m;
        while ((m = re.exec(text || ""))) {
            const key = m[1].toLowerCase(), value = m[2] === undefined ? true : m[2].trim();
            (into[key] = into[key] || []).push(value);
        }
        return into;
    }
    function enemyInfo(ev) {
        const comments = readTags(ev.event().note, {});
        const page = ev.page();
        if (page) readTags(page.list.filter(c => c.code === 108 || c.code === 408).map(c => c.parameters[0]).join("\n"), comments);
        const id = Number((comments.enemyid || [0])[0]);
        const data = $dataEnemies[id];
        if (!data) return null;
        const base = readTags(data.note, {});
        const get = (...keys) => { for (const src of [comments, base]) for (const k of keys) if (src[k]) return src[k][0]; return undefined; };
        const num = (fallback, ...keys) => { const v = Number(get(...keys)); return Number.isFinite(v) ? v : fallback; };
        const all = key => (base[key] || []).concat(comments[key] || []);
        const gold = String(get("oro") || "").split("-").map(Number);
        const shot = get("disparo");
        return {
            id, data, name: data.name, level: num(1, "nivel"),
            sight: num(5, "vision", "abssight"), leash: num(15, "correa", "absreset"),
            range: num(shot ? 5 : 1.2, "alcance", "absrange"), speed: num(3.5, "velocidad"),
            rate: Math.round(num(1.8, "ritmo") * 60), respawn: num(0, "reaparece"),
            shot: shot && shot !== true ? shot : null, neutral: String(get("agresivo")).toLowerCase() === "no",
            boss: !!get("jefe"), abilities: all("habilidad").map(String),
            loot: all("loot").map(String), gold: gold[0] > 0 ? [gold[0], gold[1] || gold[0]] : null,
            die: {
                dieVar: get("dievar"), dieSwitch: get("dieswitch"), dieSelfSw: get("dieselfsw"), noErase: !!get("noerase")
            }
        };
    }
    const isEnemy = ev => !!(ev && ev._cbInfo && !ev._erased && ev._hp > 0);
    const enemies = () => $gameMap.events().filter(isEnemy);

    const freshState = () => ({ threat: {}, forgot: {}, st: {}, dots: [], aggro: false, returning: false, target: null,
        atk: 60, cool: {}, n: 0, c: 0, last: null, mine: false, stuck: 0, pos: "", home: 0, netDead: false, deadAt: 0, hl: 0 });

    const _setupPage = Game_Event.prototype.setupPage;
    Game_Event.prototype.setupPage = function() {
        _setupPage.call(this);
        this.refreshCombat();
    };
    Game_Event.prototype.refreshCombat = function() {
        // Muerto (borrado): se conservan sus datos para poder reaparecer
        if (this._erased) return;
        const info = this.page() ? enemyInfo(this) : null;
        this._cbInfo = info;
        if (!info) { this._absHpMax = 0; return; }
        const max = info.data.params[0];
        if (this._hp === undefined || this._absHpMax !== max) this._hp = max;
        this._absHpMax = max;
        this._cb = this._cb || freshState();
        this.setPriorityType(1);
    };

    const status = (ev, kind) => {
        const n = node(ev);
        const until = Math.max((ev._cb.st[kind] || 0), (n && n.st && n.st[kind]) || 0);
        return until > now();
    };
    function setStatus(ev, kind, seconds) {
        const until = now() + seconds * 1000;
        ev._cb.st[kind] = until;
        if (linked(ev)) {
            const n = localNode(ev);
            (n.st = n.st || {})[kind] = until;
            send("PATCH", `enemies/${enemyKey(ev)}`, { [`st/${kind}`]: until, t: { ".sv": "timestamp" } });
        }
    }
    const debuffs = ev => ["stun", "slow", "weak", "poison", "burn", "shadow"].filter(k => status(ev, k));

    // =====================================================================
    // NÚMEROS FLOTANTES Y GESTOS
    // =====================================================================
    class Sprite_Popup extends Sprite {
        constructor(target, value, color, big) {
            super(new Bitmap(220, 52));
            this._target = target;
            this._t = 0;
            this._dx = rand(-14, 14);
            const b = this.bitmap;
            b.fontSize = big ? 34 : 22;
            b.fontBold = true;
            b.fontFace = $gameSystem.mainFontFace();
            b.textColor = color;
            b.outlineColor = "rgba(0,0,0,0.85)";
            b.outlineWidth = 4;
            b.drawText(String(value), 0, 0, 220, 52, "center");
            this.anchor.set(0.5, 1);
            this.z = 9;
            this._big = big;
            this.update();
        }
        update() {
            super.update();
            this._t++;
            const pop = this._big ? Math.max(1, 1.6 - this._t * 0.06) : 1;
            this.scale.set(pop, pop);
            this.x = this._target.screenX() + this._dx;
            this.y = this._target.screenY() - 36 - this._t * 0.9;
            if (this._t > 40) this.opacity = 255 * (1 - (this._t - 40) / 18);
            if (this._t > 58 && this.parent) this.parent.removeChild(this);
        }
    }
    Scene_Map.prototype.createAbsPopup = function(target, value, isRed, style = {}) {
        if (!this._spriteset) return;
        const color = style.color || (isRed ? "#ff4a3d" : style.crit ? "#ffd21a" : "#ffffff");
        this._spriteset._tilemap.addChild(new Sprite_Popup(target, value, color, !!style.crit));
    };
    const popup = (target, value, isRed, style) => onMap() && SceneManager._scene.createAbsPopup(target, value, isRed, style);

    const lunge = who => { who._cbLunge = 12; };
    const flash = who => { who._cbFlash = 8; };

    const _updatePosition = Sprite_Character.prototype.updatePosition;
    Sprite_Character.prototype.updatePosition = function() {
        _updatePosition.call(this);
        const c = this._character;
        if (c && c._cbLunge > 0) {
            const k = Math.sin(Math.PI * (c._cbLunge / 12)) * 12, d = c.direction();
            this.x += d === 6 ? k : d === 4 ? -k : 0;
            this.y += d === 2 ? k : d === 8 ? -k : 0;
        }
    };
    const _scUpdate = Sprite_Character.prototype.update;
    Sprite_Character.prototype.update = function() {
        _scUpdate.call(this);
        const c = this._character;
        if (!c) return;
        if (c._cbLunge > 0) c._cbLunge--;
        if (c._cbFlash > 0) {
            c._cbFlash--;
            this.setBlendColor([255, 255, 255, c._cbFlash * 26]);
        }
    };

    // =====================================================================
    // DAÑO A ENEMIGOS
    // =====================================================================
    function damageEnemy(ev, amount, o = {}) {
        if (!isEnemy(ev) || ev._hp <= 0) return 0;
        const cb = ev._cb, returning = cb.returning || (node(ev) && node(ev).r);
        if (returning) { popup(ev, "Evadido", false, { color: "#cccccc" }); return 0; }
        const value = Math.max(1, Math.round(amount));
        const threat = Math.round(value * (o.threat || 1) * (hero().currentClass().id === 5 ? 1.3 : 1));
        const uid = myUid();
        ev._hp -= value;
        cb.mine = true;
        touchCombat();
        popup(ev, value, false, { crit: o.crit, color: o.color });
        if (!o.dot) flash(ev);
        if (linked(ev)) {
            const n = localNode(ev);
            n.d = (n.d || 0) + value;
            n.u = uid;
            n.t = now();
            (n.th = n.th || {})[uid] = (n.th[uid] || 0) + threat;
            (n.h = n.h || {})[uid] = true;
            send("PATCH", `enemies/${enemyKey(ev)}`, { d: inc(value), u: uid, t: { ".sv": "timestamp" }, [`h/${uid}`]: true, [`th/${uid}`]: inc(threat) });
        } else {
            cb.threat[uid] = (cb.threat[uid] || 0) + threat;
        }
        if (ev._hp <= 0) kill(ev);
        return value;
    }

    // Daño de una habilidad del jugador (con variación y crítico)
    function strikeEnemy(ev, ab, mult = 1) {
        if (!isEnemy(ev)) return 0;
        const a = hero(), magic = ab.magic;
        const stat = magic ? a.mat * mod("mat") : a.atk * mod("atk");
        const def = ev._cbInfo.data.params[magic ? 5 : 3];
        let value = stat * (ab.power || 1) * mult * (100 / (100 + def)) * rand(0.9, 1.1);
        if (ab.execute && ev._hp / ev._absHpMax < 0.35) value *= ab.execute;
        const crit = Math.random() < 0.1 * mod("crit");
        if (crit) value *= 1.75;
        const done = damageEnemy(ev, value, { crit, threat: ab.threat });
        if (done && isEnemy(ev)) {
            if (ab.stun) setStatus(ev, "stun", ev._cbInfo.boss ? ab.stun / 2 : ab.stun);
            if (ab.slow) setStatus(ev, "slow", ab.slow);
            if (ab.weak) setStatus(ev, "weak", ab.weak);
            if (ab.dot) {
                setStatus(ev, ab.dot.kind, ab.dot.time);
                const ticks = Math.max(1, Math.round(ab.dot.time / 2));
                ev._cb.dots = ev._cb.dots.filter(d => d.id !== ab.id);
                ev._cb.dots.push({ id: ab.id, ticks, wait: 120, value: stat * ab.dot.power * (100 / (100 + def)) / ticks });
            }
        }
        if (done && ab.leech) healMe(Math.round(done * ab.leech));
        return done;
    }

    function kill(ev) {
        if (linked(ev)) {
            localNode(ev).dead = now();
            send("PATCH", `enemies/${enemyKey(ev)}`, { dead: { ".sv": "timestamp" } });
        }
        reward(ev);
        die(ev);
    }

    function die(ev) {
        const cb = ev._cb;
        cb.netDead = true;
        cb.deadAt = now();
        cb.dots = [];
        fx.death(ev);
        AudioManager.playSe({ name: "Collapse1", volume: 45, pitch: 120, pan: 0 });
        if (target && target.ev === ev) { target = null; P.engaged = false; }
        if (!ev._cbInfo.die.noErase) ev.erase();
    }

    function respawn(ev) {
        ev._cb = freshState();
        ev._erased = false;
        ev._hp = ev._absHpMax;
        if (ev._spawnX != null) ev.locate(ev._spawnX, ev._spawnY);
        ev._pageIndex = -2;
        ev.refresh();
    }
    const respawnSeconds = ev => ev._cbInfo.respawn || (ev._cbInfo.boss ? 120 : (net() ? net().respawnTime() / 1000 : 30));

    // =====================================================================
    // RECOMPENSAS Y BOTÍN
    // =====================================================================
    const corpses = [];
    const onKill = []; // otros plugins (misiones) se enteran de cada muerte en la que participas

    function findItem(name) {
        const m = name.match(/^(objeto|item|arma|weapon|armadura|armor)\s+(\d+)$/i);
        if (m) {
            const k = m[1].toLowerCase();
            const list = k === "objeto" || k === "item" ? $dataItems : k === "arma" || k === "weapon" ? $dataWeapons : $dataArmors;
            return list[Number(m[2])];
        }
        const lower = name.toLowerCase();
        for (const list of [$dataItems, $dataWeapons, $dataArmors]) {
            const found = list.find(i => i && i.name.toLowerCase() === lower);
            if (found) return found;
        }
        console.warn(`[Combate] Botín: no existe ningún objeto llamado "${name}"`);
        return null;
    }
    function rollLoot(info) {
        const items = [];
        const put = (item, amount) => {
            if (!item || amount <= 0) return;
            const slot = items.find(s => s.item === item);
            if (slot) slot.amount += amount;
            else items.push({ item, amount });
        };
        for (const d of info.data.dropItems) {
            if (d.kind > 0 && Math.random() * d.denominator < 1) {
                put([null, $dataItems, $dataWeapons, $dataArmors][d.kind][d.dataId], 1);
            }
        }
        for (const line of info.loot) {
            const [name, chance = "100%", amount = "1"] = line.split(",").map(s => s.trim());
            if (Math.random() * 100 >= parseFloat(chance)) continue;
            const [min, max = min] = amount.split("-").map(Number);
            put(findItem(name), Math.round(rand(min - 0.49, max + 0.49)));
        }
        const range = info.gold || (info.data.gold ? [Math.ceil(info.data.gold * 0.8), Math.ceil(info.data.gold * 1.2)] : [0, 0]);
        return { items, gold: Math.round(rand(range[0], range[1])) };
    }

    function reward(ev) {
        const info = ev._cbInfo, die_ = info.die;
        if (die_.dieVar) {
            const [id, value = 1] = String(die_.dieVar).split(",").map(Number);
            if (id > 0) $gameVariables.setValue(id, $gameVariables.value(id) + value);
        }
        if (die_.dieSwitch) $gameSwitches.setValue(Number(die_.dieSwitch), true);
        if (die_.dieSelfSw) $gameSelfSwitches.setValue([$gameMap.mapId(), ev.eventId(), String(die_.dieSelfSw).toUpperCase()], true);
        killExp(info);
        for (const f of onKill) f(info.id);
        const loot = rollLoot(info);
        if (!loot.items.length && !loot.gold) return;
        const corpse = Object.assign({ map: $gameMap.mapId(), x: ev.x, y: ev.y, name: info.name, until: Date.now() + 90000 }, loot);
        corpses.push(corpse);
        if (opt().autoLoot) takeAll(corpse);
        if (!emptyCorpse(corpse)) fx.sparkle(corpse, () => !emptyCorpse(corpse) && corpses.includes(corpse));
    }

    function killExp(info) {
        const scale = Math.max(0.1, Math.min(1, 1 - Math.max(0, hero().level - info.level - 3) * 0.2));
        gainExp(Math.round(info.data.exp * scale));
    }
    function gainExp(amount) {
        const a = hero(), before = a.level;
        if (amount <= 0 || a.isMaxLevel()) return;
        learnedSet();
        a.gainExp(amount);
        popup($gamePlayer, `+${amount} XP`, false, { color: "#c58bff" });
        log(`Has ganado ${amount} de experiencia.`);
        if (a.level === before) return;
        a.recoverAll();
        fx.levelUp($gamePlayer);
        log(`¡Has subido al nivel ${a.level}!`);
        if (V.ui) V.ui.toast(`¡Nivel ${a.level}!`);
        for (const x of classAbilities()) if (x.level > before && x.level <= a.level && !learned(x.id)) log(`Nueva habilidad disponible en tu instructor: ${x.name}.`);
    }

    const emptyCorpse = c => !c.gold && !c.items.length;
    function takeGold(c) {
        if (!c.gold) return;
        V.money.add(c.gold);
        log(`Has obtenido: ${V.money.text(c.gold)}`);
        c.gold = 0;
        fx.sound("Coin", 70);
    }
    function takeItem(c, slot) {
        const fits = !$gameParty.hasWoWSpaceFor || $gameParty.hasWoWSpaceFor(slot.item);
        if (!fits) { warn("No te cabe en las bolsas."); return false; }
        $gameParty.gainItem(slot.item, slot.amount);
        c.items.splice(c.items.indexOf(slot), 1);
        return true;
    }
    function takeAll(c) {
        takeGold(c);
        for (const slot of c.items.slice()) if (!takeItem(c, slot)) break;
    }
    function openLoot(c) {
        if (!V.ui) return takeAll(c);
        const { h, btn, win, slot } = V.ui;
        const w = win("botin", `Botín: ${c.name}`, { width: 250, modal: false });
        const render = () => {
            if (emptyCorpse(c)) return w.close();
            const rows = c.items.map(s => h("div", { cls: "vm-line", onclick: () => { takeItem(c, s); render(); } },
                slot(s.item, s.amount, {}), h("div", { cls: "vm-grow" }, h("b", null, s.item.name))));
            if (c.gold) rows.unshift(h("div", { cls: "vm-line", onclick: () => { takeGold(c); render(); } },
                h("div", { css: "font-size:24px;width:38px;text-align:center" }, "🪙"), h("div", { cls: "vm-grow" }, h("b", null, V.ui.money(c.gold)))));
            w.render(rows, h("div", { cls: "vm-row", css: "justify-content:center;margin-top:8px" },
                btn("Tomar todo", () => { takeAll(c); render(); })));
        };
        fx.sound("Item1", 60);
        render();
    }
    const nearCorpse = () => corpses.find(c => c.map === $gameMap.mapId() && !emptyCorpse(c) && dist(c, $gamePlayer) <= 1.6);

    // =====================================================================
    // DAÑO Y CURAS AL JUGADOR
    // =====================================================================
    function healMe(amount, quiet) {
        const a = hero(), value = Math.min(amount, a.mhp - a.hp);
        if (dead() || value <= 0) return 0;
        a.gainHp(value);
        popup($gamePlayer, `+${value}`, false, { color: "#5dff6a" });
        if (!quiet) fx.heal($gamePlayer);
        return value;
    }
    function hurtMe(amount, o = {}) {
        if (dead() || !onMap()) return;
        const a = hero();
        let value = o.raw ? amount : amount * (100 / (100 + a.def * mod("def") * 2)) * rand(0.9, 1.1);
        value = Math.max(1, Math.round(value));
        touchCombat();
        for (const b of buffs()) {
            if (!b.shield || value <= 0) continue;
            const absorbed = Math.min(b.shield, value);
            b.shield -= absorbed;
            value -= absorbed;
            if (b.shield <= 0) b.until = 0;
        }
        if (value <= 0) return popup($gamePlayer, "Absorbido", false, { color: "#bfe3ff" });
        a.gainHp(-value);
        popup($gamePlayer, value, true);
        flash($gamePlayer);
        if (klass().res === "ira") gain(5);
        if (dead()) {
            P.buffs = [];
            P.cast = null;
            P.engaged = false;
            $gamePlayer.refresh();
            SceneManager.goto(Scene_Gameover);
        }
    }

    // =====================================================================
    // OBJETIVO
    // =====================================================================
    function current() {
        if (!target) return null;
        if (target.uid) return net() && (net().tree().players || {})[target.uid] ? target : (target = null);
        if (target.map !== $gameMap.mapId() || !isEnemy(target.ev)) { target = null; P.engaged = false; }
        return target;
    }
    function selectEnemy(ev) {
        if (!target || target.ev !== ev) P.engaged = false;
        target = { ev, map: $gameMap.mapId() };
    }
    function selectPlayer(uid) {
        target = { uid };
        P.engaged = false;
    }
    function clearTarget() {
        const had = !!current() || !!P.cast;
        target = null;
        P.engaged = false;
        P.cast = null;
        return had;
    }
    const nearby = range => enemies().filter(ev => dist(ev, $gamePlayer) <= range).sort((a, b) => dist(a, $gamePlayer) - dist(b, $gamePlayer));
    function cycle() {
        const list = nearby(11);
        if (!list.length) return;
        const cur = current() && target.ev;
        selectEnemy(list[(list.indexOf(cur) + 1) % list.length]);
        SoundManager.playCursor();
    }
    // Enemigo al que apunta una habilidad (si no hay, el más cercano)
    function foe(range) {
        if (current() && target.ev) return target.ev;
        const ev = nearby(range + 0.3)[0];
        if (ev) selectEnemy(ev);
        return ev || null;
    }
    const friend = () => {
        if (current() && target.uid) {
            const who = net().remote(target.uid);
            if (who) return { uid: target.uid, who };
        }
        return { uid: myUid(), who: $gamePlayer, self: true };
    };

    // =====================================================================
    // USO DE HABILIDADES
    // =====================================================================
    function check(ab) {
        if (dead() || !onMap() || $gameMessage.isBusy() || $gameMap.isEventRunning()) return "";
        if (ab.level > hero().level) return `Necesitas nivel ${ab.level}.`;
        if (ab.id !== "auto" && ab.cls !== hero().currentClass().id) return "Tu clase no usa esa habilidad.";
        if (P.cast || P.gcd > 0) return "";
        if (P.cd[ab.id] > 0) return "Aún no está lista.";
        if (ab.cost > resource().cur) return `No tienes suficiente ${resource().name.toLowerCase()}.`;
        return null;
    }
    const needsFoe = ab => ab.type === "hit" || ab.type === "chain" || ab.type === "dash" || ab.type === "taunt" || (ab.type === "area" && ab.at === "target");

    function use(id) {
        const ab = ability(id);
        if (!ab) return;
        if (ab.type === "auto") {
            const ev = foe(12);
            if (!ev) return warn("No hay ningún enemigo cerca.");
            P.engaged = true;
            if (dist(ev, $gamePlayer) > ab.range + 0.3) warn("Demasiado lejos.");
            return;
        }
        const problem = check(ab);
        if (problem !== null) { if (problem) warn(problem); return; }
        let victim = null, ally = null;
        if (needsFoe(ab)) {
            victim = foe(ab.range);
            if (!victim) return warn("No tienes objetivo.");
            if (dist(victim, $gamePlayer) > ab.range + 0.3) return warn("Demasiado lejos.");
        }
        if (ab.type === "heal" || (ab.type === "shield" && !ab.self)) {
            ally = friend();
            if (!ally.self && dist(ally.who, $gamePlayer) > ab.range) return warn("Ese aliado está demasiado lejos.");
        }
        if (ab.cast) {
            if ($gamePlayer.isMoving()) return warn("No puedes lanzarlo en movimiento.");
            P.cast = { ab, t: 0, total: ab.cast, victim, ally };
            if (victim) $gamePlayer.turnTowardCharacter(victim);
            fx.sound("Magic6", 35, 130);
            return;
        }
        execute(ab, victim, ally);
    }

    function broadcast(ab, targetKey, pos, amount) {
        if (!net()) return;
        P.fx.push([++P.n, ab.id, targetKey, pos.x, pos.y, amount || 0]);
        P.fx = P.fx.slice(-4);
        net().soon();
    }

    function execute(ab, victim, ally) {
        if (needsFoe(ab) && !isEnemy(victim)) return warn("El objetivo ya no está.");
        if (ab.cost > resource().cur) return warn(`No tienes suficiente ${resource().name.toLowerCase()}.`);
        gain(-ab.cost);
        if (ab.gain) gain(ab.gain);
        P.cd[ab.id] = ab.cd;
        P.gcd = 60;
        if (victim) {
            $gamePlayer.turnTowardCharacter(victim);
            P.engaged = true;
            touchCombat();
        }
        const me = $gamePlayer;
        const magicPower = () => hero().mat * mod("mat");

        if (ab.type === "hit") {
            visual(ab, me, victim, () => strikeEnemy(victim, ab));
            broadcast(ab, enemyKey(victim), victim);
        } else if (ab.type === "chain") {
            const chain = [victim];
            while (chain.length < ab.jumps) {
                const from = chain[chain.length - 1];
                const next = enemies().filter(e => !chain.includes(e) && dist(e, from) <= 4).sort((a, b) => dist(a, from) - dist(b, from))[0];
                if (!next) break;
                chain.push(next);
            }
            chain.forEach((ev, i) => {
                fx.lightning(i ? chain[i - 1] : me, ev, 0x8fd0ff, i * 7);
                setTimeout(() => strikeEnemy(ev, ab, 1 - i * 0.2), i * 120);
            });
            broadcast(ab, enemyKey(victim), victim);
        } else if (ab.type === "area") {
            const center = ab.at === "self" ? { x: me.x, y: me.y } : { x: victim.x, y: victim.y };
            const ticks = ab.ticks || 1;
            visual(ab, me, center, () => {
                for (const ev of enemies()) if (dist(ev, center) <= ab.radius) strikeEnemy(ev, ab, 1 / ticks);
                if (ab.healAllies) healMe(Math.round(magicPower() * ab.healAllies));
            });
            broadcast(ab, "", center, ab.healAllies ? Math.round(magicPower() * ab.healAllies) : 0);
        } else if (ab.type === "dash") {
            dashTo(victim);
            strikeEnemy(victim, ab);
            broadcast(ab, enemyKey(victim), victim);
        } else if (ab.type === "leap") {
            leap(ab.tiles);
            broadcast(ab, "", me);
        } else if (ab.type === "heal") {
            const amount = Math.round((ab.cls === 8 ? hero().atk * mod("atk") : magicPower()) * ab.power);
            fx.heal(ally.who);
            if (ally.self) applyHeal(ab, amount);
            healThreat(ally.uid, amount);
            broadcast(ab, "p" + ally.uid, ally.who, amount);
        } else if (ab.type === "shield") {
            const who = ab.self ? { uid: myUid(), who: me, self: true } : ally;
            const amount = Math.round(magicPower() * ab.power);
            if (who.self) applyShield(ab, amount);
            else fx.buff(who.who, ab.color);
            broadcast(ab, "p" + who.uid, who.who, amount);
        } else if (ab.type === "buff") {
            applyBuff(ab);
            if (ab.shout) fx.shout(me, ab.color);
            broadcast(ab, "", me);
        } else if (ab.type === "taunt") {
            taunt(victim);
            broadcast(ab, enemyKey(victim), victim);
        } else if (ab.type === "vanish") {
            fx.smoke(me);
            addBuff({ id: ab.id, name: ab.name, icon: ab.icon, time: ab.time, stealth: true, speed: 0.6 });
            P.engaged = false;
            P.combatUntil = 0;
            me.setOpacity(100);
        }
    }

    const applyHeal = (ab, amount) => {
        if (ab.hot) addBuff({ id: ab.id, name: ab.name, icon: ab.icon, time: ab.hot, hot: Math.ceil(amount / (ab.hot / 2)), tick: 120 });
        else healMe(amount, true);
    };
    const applyShield = (ab, amount) => {
        addBuff({ id: ab.id, name: ab.name, icon: ab.icon, time: ab.time, shield: amount });
        fx.bubble($gamePlayer, ab.color, () => buffs().some(b => b.id === ab.id && b.shield > 0));
    };
    const applyBuff = ab => {
        addBuff({ id: ab.id, name: ab.name, icon: ab.icon, time: ab.time, atk: ab.atk, def: ab.def, mat: ab.mat });
        fx.buff($gamePlayer, ab.color);
    };

    function healThreat(uid, amount) {
        for (const ev of enemies()) {
            const n = node(ev), mine = myUid();
            const involved = n ? (n.th || {})[uid] > 0 : ev._cb.threat[uid] > 0;
            if (!involved) continue;
            const value = Math.round(amount * 0.5);
            if (n) {
                (n.th = n.th || {})[mine] = (n.th[mine] || 0) + value;
                (n.h = n.h || {})[mine] = true;
                send("PATCH", `enemies/${enemyKey(ev)}`, { [`th/${mine}`]: inc(value), [`h/${mine}`]: true, t: { ".sv": "timestamp" } });
            } else ev._cb.threat[mine] = (ev._cb.threat[mine] || 0) + value;
            ev._cb.mine = true;
        }
    }
    function taunt(ev) {
        fx.shout($gamePlayer);
        fx.debuff(ev, 0xff3a2a);
        const uid = myUid();
        if (linked(ev)) {
            const n = localNode(ev), top = Math.max(1, ...Object.values(n.th || {}));
            const value = Math.round(top * 1.2);
            (n.th = n.th || {})[uid] = value;
            n.tn = { u: uid, until: now() + 4000 };
            send("PATCH", `enemies/${enemyKey(ev)}`, { [`th/${uid}`]: value, tn: n.tn, t: { ".sv": "timestamp" } });
        } else {
            ev._cb.threat[uid] = Math.max(1, ...Object.values(ev._cb.threat)) * 1.2;
            ev._cb.aggro = true;
        }
    }

    const free = (x, y) => $gameMap.isValid(x, y) && !$gameMap.events().some(e => !e._erased && e.isNormalPriority() && e.pos(x, y));
    function dashTo(ev) {
        const me = $gamePlayer, from = { x: me.x, y: me.y };
        const spot = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: ev.x + dx, y: ev.y + dy }))
            .filter(p => free(p.x, p.y) && [2, 4, 6, 8].some(d => $gameMap.isPassable(p.x, p.y, d)))
            .sort((a, b) => dist(a, from) - dist(b, from))[0];
        if (spot) me.locate(spot.x, spot.y);
        me.turnTowardCharacter(ev);
        fx.dash(me, from, me);
        fx.hit(ev, 0xffffff, true);
        fx.shake(3);
    }
    // Salto en línea recta (positivo hacia delante, negativo hacia atrás)
    function leap(tiles) {
        const me = $gamePlayer, from = { x: me.x, y: me.y };
        const facing = me.direction(), dir = tiles > 0 ? facing : 10 - facing;
        let x = me.x, y = me.y;
        for (let i = 0; i < Math.abs(tiles); i++) {
            const nx = $gameMap.roundXWithDirection(x, dir), ny = $gameMap.roundYWithDirection(y, dir);
            if (!me.canPass(x, y, dir)) break;
            x = nx;
            y = ny;
        }
        me.locate(x, y);
        me.setDirection(facing);
        fx.dash(me, from, me);
    }

    // =====================================================================
    // EFECTOS DE CADA HABILIDAD (iguales para ti y para los demás)
    // =====================================================================
    function visual(ab, caster, to, impact = () => {}) {
        const item = casterWeapon(caster);
        // Solo los personajes (no los monstruos) enseñan su arma, o los puños si no llevan
        const wields = caster === $gamePlayer || !!caster.items;
        if (ab.type === "auto" || ab.type === "hit") {
            if (ab.shot) {
                if (wields) fx.shoot(caster, item, to, ab.color);
                lunge(caster);
                const frames = fx.projectile(caster, to, ab.shot, () => { impact(); fx.hit(to, ab.color, !ab.auto); }, { big: ab.type === "hit" && ab.power >= 1.8, color: ab.color });
                if (ab.drain) fx.projectile(to, caster, "poison", null, { delay: frames, quiet: true });
                return;
            }
            const hits = ab.hits || 1;
            for (let i = 0; i < hits; i++) {
                setTimeout(() => {
                    if (!onMap()) return;
                    lunge(caster);
                    if (wields) fx.swing(caster, item, to, i);
                    const style = wields ? fx.weaponKind(item) : "claw";
                    if (!["fists", "dagger", "spear"].includes(style)) fx.slash(caster, ab.color || 0xdfe8ff, ab.type === "hit" ? 1.25 : 1);
                    fx.sound(hits > 1 ? "Blow2" : ab.type === "hit" ? "Sword4" : "Slash1", 65);
                    setTimeout(() => {
                        if (!onMap()) return;
                        fx.hit(to, ab.color, ab.type === "hit" && hits === 1);
                        if (ab.holy) fx.pillar(to, 0xffe680, 90);
                        if (ab.dot) fx.debuff(to, 0x7dff5a);
                        fx.sound(ab.type === "hit" ? "Blow3" : "Damage1", 55);
                        impact();
                    }, 90);
                }, i * 170);
            }
            return;
        }
        if (ab.type !== "area") return;
        lunge(caster);
        const hitAll = () => impact();
        const repeat = (delay, gap) => { for (let i = 0; i < (ab.ticks || 1); i++) setTimeout(() => onMap() && impact(), delay + i * gap); };
        if (ab.fx === "whirl") { fx.whirl(caster, ab.color || 0xdfe8ff, ab.radius); setTimeout(hitAll, 200); }
        else if (ab.fx === "earth") { fx.nova(caster, ab.radius, 0xc49a6a, "earth"); setTimeout(hitAll, 180); }
        else if (ab.fx === "frost") { fx.nova(caster, ab.radius, 0x7fd4ff, "frost"); setTimeout(hitAll, 180); }
        else if (ab.fx === "holy") { fx.nova(caster, ab.radius, 0xffe680, "holy"); fx.pillar(caster); setTimeout(hitAll, 180); }
        else if (ab.fx === "consecrate") { fx.cloud(to, ab.radius, 0xffd34d, 360); repeat(100, 1000); }
        else if (ab.fx === "knives") {
            for (let i = 0; i < 10; i++) {
                const a = i / 10 * Math.PI * 2;
                fx.projectile(caster, { x: to.x + Math.cos(a) * ab.radius, y: to.y + Math.sin(a) * ab.radius }, "knife", null, { quiet: i > 0 });
            }
            setTimeout(hitAll, 150);
        } else if (ab.fx === "volley") {
            for (const [i, d] of [[0, 0], [-1.3, 0.4], [1.3, -0.4], [0.3, 1.3], [-0.3, -1.3]].entries()) {
                fx.projectile(caster, { x: to.x + d[0], y: to.y + d[1] }, "arrow", i ? null : hitAll, { quiet: i > 0 });
            }
        } else if (ab.fx === "arrows") { fx.rain(to, ab.radius, "arrow", 100); repeat(300, 350); }
        else if (ab.fx === "firerain") { fx.rain(to, ab.radius, "fire", 100); repeat(300, 350); }
        else if (ab.fx === "meteor") fx.meteor(to, ab.radius, hitAll);
    }
    function casterWeapon(c) {
        const items = c === $gamePlayer ? hero().weapons() : c.items ? c.items().filter(i => DataManager.isWeapon(i)) : [];
        return items[0] || null;
    }
    const autoVisual = cls => {
        const base = (CLASSES[cls] || CLASSES[1]).auto;
        return { type: "auto", auto: true, shot: base.shot, range: base.range };
    };

    // ---------- Lo que hacen los demás jugadores ----------
    const seenFx = new Map();
    function remoteFx() {
        if (!net()) return seenFx.clear();
        const players = net().tree().players || {}, mine = myUid();
        for (const uid in players) {
            if (uid === mine) continue;
            const list = players[uid].fx || [];
            const newest = list.length ? list[list.length - 1][0] : 0;
            const seen = seenFx.get(uid);
            seenFx.set(uid, newest);
            const who = net().remote(uid);
            if (seen === undefined || !who || newest <= seen) continue;
            for (const [n, id, key, x, y, amount] of list) {
                if (n > seen) playRemote(uid, who, players[uid], id, key, { x, y }, amount);
            }
        }
    }
    function playRemote(uid, who, data, id, key, pos, amount) {
        const ev = key && key[0] === "e" ? $gameMap.event(Number(key.slice(1))) : null;
        const forMe = key === "p" + myUid();
        const groupMate = V.isGroupUid && V.isGroupUid(uid);
        const to = ev || (forMe ? $gamePlayer : key && key[0] === "p" ? net().remote(key.slice(1)) : null) || pos;
        if (ev) who.turnTowardCharacter(ev);
        if (id === "auto") return visual(autoVisual(data.cl), who, to);
        const ab = ABILITIES[id];
        if (!ab) return;
        if (ab.type === "hit") visual(ab, who, to);
        else if (ab.type === "chain") fx.lightning(who, to);
        else if (ab.type === "area") {
            visual(ab, who, pos);
            if (ab.healAllies && groupMate && dist(pos, $gamePlayer) <= ab.radius) healMe(amount);
        } else if (ab.type === "dash") { fx.dash(who, who, to); fx.hit(to, 0xffffff, true); }
        else if (ab.type === "leap") fx.dash(who, who, pos);
        else if (ab.type === "heal") { fx.heal(to); if (forMe) applyHeal(ab, amount); }
        else if (ab.type === "shield") { if (forMe) applyShield(ab, amount); else fx.buff(to, ab.color); }
        else if (ab.type === "buff") {
            if (ab.shout) fx.shout(who, ab.color);
            if (ab.radius && groupMate && dist(who, $gamePlayer) <= ab.radius) applyBuff(ab);
            else fx.buff(who, ab.color);
        } else if (ab.type === "taunt") { fx.shout(who); fx.debuff(to, 0xff3a2a); }
    }

    // =====================================================================
    // JUGADOR: cada fotograma
    // =====================================================================
    function updateHero() {
        const me = $gamePlayer, a = hero();
        for (const id in P.cd) if (P.cd[id] > 0) P.cd[id]--;
        if (P.gcd > 0) P.gcd--;
        if (dead()) { P.cast = null; return; }

        if (P.cast) {
            if (me.isMoving() || Input.dir4 > 0) {
                P.cast = null;
                warn("Interrumpido.");
            } else if (++P.cast.t >= P.cast.total) {
                const c = P.cast;
                P.cast = null;
                if (c.done) c.done();
                else execute(c.ab, c.victim, c.ally);
            } else if (P.cast.t % 6 === 0) fx.debuff(me, 0x8fb4ff);
        }

        // Ataque básico
        if (P.auto > 0) P.auto--;
        if (P.engaged && !P.cast && current() && target.ev && !$gameMessage.isBusy()) {
            const ev = target.ev, base = klass().auto;
            if (dist(ev, me) <= base.range + 0.3 && P.auto <= 0 && !me.isMoving()) {
                P.auto = base.rate;
                me.turnTowardCharacter(ev);
                touchCombat();
                const ab = autoVisual(a.currentClass().id);
                const power = base.magic ? { magic: true, power: 0.75 } : { power: base.shot ? 0.95 : 1 };
                visual(ab, me, ev, () => { if (strikeEnemy(ev, power) && klass().res === "ira") gain(9); });
                broadcast({ id: "auto" }, enemyKey(ev), ev);
            }
        }

        // Regeneración y efectos en el tiempo
        if (Graphics.frameCount % 30 === 0) {
            const type = klass().res;
            if (type === "mana") a.gainMp(Math.ceil(a.mmp * (inCombat() ? 0.006 : 0.03)));
            else if (type === "ira") { if (!inCombat()) gain(-4); }
            else gain(RES[type].regen / 2);
            if (!inCombat() && a.hp < a.mhp && Graphics.frameCount % 60 === 0) a.gainHp(Math.ceil(a.mhp * 0.04));
        }
        for (const b of buffs()) {
            if (!(b.hot || b.dot) || --b.tick > 0) continue;
            if (b.hot) { b.tick = 120; healMe(b.hot, true); }
            else { b.tick = 60; hurtMe(b.dot, { raw: true }); }
        }
        const stealth = has("stealth");
        if (!stealth && me.opacity() === 100) me.setOpacity(255);

        // Daño continuado sobre enemigos
        for (const ev of enemies()) {
            for (const d of ev._cb.dots.slice()) {
                if (--d.wait > 0) continue;
                d.wait = 120;
                if (--d.ticks <= 0) ev._cb.dots.splice(ev._cb.dots.indexOf(d), 1);
                damageEnemy(ev, d.value, { dot: true, color: "#c9ff7a" });
                if (!isEnemy(ev)) break;
            }
        }
    }

    const _speed = Game_Player.prototype.realMoveSpeed;
    Game_Player.prototype.realMoveSpeed = function() {
        return _speed.call(this) + buffs().reduce((s, b) => s + (b.speed || 0), 0);
    };
    const _canMove = Game_Player.prototype.canMove;
    Game_Player.prototype.canMove = function() { return !has("root") && _canMove.call(this); };

    // =====================================================================
    // IA DE LOS ENEMIGOS
    // =====================================================================
    function candidates() {
        const list = [];
        if (!dead() && !has("stealth") && !$gameMessage.isBusy()) list.push({ uid: myUid(), x: $gamePlayer.x, y: $gamePlayer.y });
        if (net()) {
            const players = net().tree().players || {};
            for (const uid in players) {
                const p = players[uid];
                if (uid !== myUid() && !p.away && p.chr !== undefined && now() - p.ts < 12000) list.push({ uid, x: p.x, y: p.y });
            }
        }
        return list;
    }
    const charOf = uid => (uid === myUid() ? $gamePlayer : net() && net().remote(uid));

    function step(ev, to) {
        if (ev.isMoving()) return;
        const d = ev.findDirectionTo(to.x, to.y);
        if (d > 0) ev.moveStraight(d);
    }

    function threatTable(ev) {
        const cb = ev._cb, n = node(ev), table = {};
        for (const uid in cb.threat) table[uid] = cb.threat[uid];
        for (const uid in (n && n.th) || {}) table[uid] = (table[uid] || 0) + Math.max(0, n.th[uid] - (cb.forgot[uid] || 0));
        for (const uid in table) if (table[uid] <= 0) delete table[uid];
        return table;
    }
    function forgive(ev, uid) {
        const cb = ev._cb, n = node(ev);
        delete cb.threat[uid];
        if (n && n.th && n.th[uid]) cb.forgot[uid] = n.th[uid];
    }

    function evade(ev) {
        const cb = ev._cb;
        cb.returning = true;
        cb.aggro = false;
        cb.target = null;
        cb.threat = {};
        cb.st = {};
        cb.dots = [];
        cb.home = 0;
        $gameTemp.requestBalloon(ev, 2);
    }

    function hostAI(ev) {
        const cb = ev._cb, info = ev._cbInfo;
        if (cb.returning) {
            const home = { x: ev._spawnX, y: ev._spawnY };
            ev.setMoveSpeed(5);
            step(ev, home);
            // Si no encuentra el camino, aparece en su sitio
            if (dist(ev, home) <= 0.5 || ++cb.home > 420) {
                ev.locate(home.x, home.y);
                ev._cb = freshState();
                ev._cb.hl = cb.hl;
                ev._cb.c = cb.c;
                ev._cb.n = cb.n;
                ev._hp = ev._absHpMax;
                ev.setMoveSpeed(3);
                if (linked(ev) && node(ev)) { delete net().tree().enemies[enemyKey(ev)]; send("DELETE", `enemies/${enemyKey(ev)}`); }
            }
            return;
        }

        const list = candidates();
        let table = threatTable(ev);
        if (!cb.aggro) {
            const seen = info.neutral ? null : list.filter(c => dist(c, ev) <= info.sight).sort((a, b) => dist(a, ev) - dist(b, ev))[0];
            const attacker = list.find(c => table[c.uid] > 0);
            if (!seen && !attacker) {
                // Los que pasean no se alejan de su sitio
                const home = { x: ev._spawnX, y: ev._spawnY };
                if (dist(ev, home) > 3) step(ev, home);
                return;
            }
            cb.aggro = true;
            cb.atk = 30;
            if (seen && !table[seen.uid]) cb.threat[seen.uid] = 1;
            $gameTemp.requestBalloon(ev, 1);
            for (const name of info.abilities) cb.cool[name] = 150;
            table = threatTable(ev);
        }

        // Se olvida de quien ha muerto, se ha ido o está demasiado lejos
        const reach = Math.max(14, info.sight + 5);
        for (const uid in table) {
            const c = list.find(x => x.uid === uid);
            if (!c || dist(c, ev) > reach) { forgive(ev, uid); delete table[uid]; }
        }
        for (const c of list) if (!table[c.uid] && !info.neutral && dist(c, ev) <= info.sight) cb.threat[c.uid] = table[c.uid] = 1;

        const uids = Object.keys(table);
        if (!uids.length || dist({ x: ev._spawnX, y: ev._spawnY }, ev) > info.leash) return evade(ev);

        const at = uid => list.find(c => c.uid === uid);
        const top = uids.sort((a, b) => table[b] - table[a])[0];
        const n = node(ev);
        if (n && n.tn && n.tn.until > now() && at(n.tn.u)) cb.target = n.tn.u;
        else if (table[top] <= 1) cb.target = uids.sort((a, b) => dist(at(a), ev) - dist(at(b), ev))[0];
        else if (!table[cb.target] || table[top] > table[cb.target] * 1.1) cb.target = top;
        const aim = at(cb.target) || at(top);

        ev.setMoveSpeed(status(ev, "slow") ? Math.min(2.2, info.speed - 1.3) : info.speed);
        if (status(ev, "stun")) return;
        if (cb.atk > 0) cb.atk--;
        for (const name in cb.cool) if (cb.cool[name] > 0) cb.cool[name]--;
        if (cb.busy > 0) { cb.busy--; return; }

        const d = dist(aim, ev);
        const name = info.abilities.find(k => ENEMY_ABILITIES[k] && !(cb.cool[k] > 0) && ENEMY_ABILITIES[k].when(ev, d));
        if (name) {
            const skill = ENEMY_ABILITIES[name];
            cb.cool[name] = skill.cd;
            cb.busy = skill.busy || 0;
            cb.c++;
            cb.last = { a: name, ax: skill.self ? ev.x : aim.x, ay: skill.self ? ev.y : aim.y, at: cb.target };
            ev.turnTowardCharacter(aim);
            enemyCast(ev, name, cb.last);
            return;
        }
        if (d <= info.range + (info.range < 2 ? 0.2 : 0)) {
            ev.turnTowardCharacter(aim);
            if (cb.atk <= 0) {
                cb.atk = info.rate;
                cb.n++;
                enemyStrike(ev, cb.target);
            }
            cb.stuck = 0;
        } else {
            step(ev, aim);
            // Si no consigue moverse durante un rato, deja la pelea (muros, atajos...)
            const pos = ev.x + "," + ev.y;
            cb.stuck = pos === cb.pos ? cb.stuck + 1 : 0;
            cb.pos = pos;
            if (cb.stuck > 360) evade(ev);
        }
    }

    const power = (ev, mult = 1) => {
        const info = ev._cbInfo;
        const enraged = info.abilities.includes("enfurecer") && ev._hp < ev._absHpMax * 0.35;
        return info.data.params[2] * mult * (enraged ? 1.5 : 1) * (status(ev, "weak") ? 0.6 : 1);
    };

    function enemyStrike(ev, uid) {
        const who = charOf(uid);
        if (!who) return;
        const info = ev._cbInfo, mine = uid === myUid();
        lunge(ev);
        if (info.shot) {
            fx.projectile(ev, who, info.shot, () => { if (mine) hurtMe(power(ev)); });
        } else {
            fx.sound(info.boss ? "Blow6" : "Bite", 50);
            fx.hit(who, 0xff5a3a);
            if (mine) hurtMe(power(ev));
        }
    }

    // Daño de zona: cada jugador comprueba si sigue dentro
    const inside = (pos, radius) => Math.hypot($gamePlayer._realX - pos.x, $gamePlayer._realY - pos.y) <= radius + 0.25;
    const debuffMe = (id, name, icon, time, extra) => addBuff(Object.assign({ id, name, icon, time, bad: true }, extra));

    const ENEMY_ABILITIES = {
        carga: { cd: 600, busy: 55, when: (ev, d) => d > 2.5 && d < 8, run(ev, pos) {
            fx.telegraph(pos, 1, 50, () => {
                if (leads(ev) && isEnemy(ev)) {
                    const from = { x: ev.x, y: ev.y };
                    ev.locate(pos.x, pos.y);
                    fx.dash(ev, from, pos);
                }
                fx.shake(3);
                if (inside(pos, 1) && isEnemy(ev)) { hurtMe(power(ev, 1.6)); debuffMe("stun", "Derribado", 9, 1, { root: true }); }
            });
        } },
        golpe: { cd: 660, busy: 100, self: true, when: (ev, d) => d < 3, run(ev, pos) {
            fx.telegraph(pos, 2.8, 90, () => {
                if (!isEnemy(ev) || status(ev, "stun")) return;
                lunge(ev);
                fx.nova(pos, 2.8, 0xc49a6a, "earth");
                if (inside(pos, 2.8)) hurtMe(power(ev, 2.3));
            });
        } },
        bola_fuego: { cd: 480, busy: 75, when: (ev, d) => d < 8, run(ev, pos) {
            fx.telegraph(pos, 1.6, 70, () => {
                if (!isEnemy(ev) || status(ev, "stun")) return;
                fx.projectile(ev, pos, "fire", () => {
                    fx.explosion(pos, 1.6, 0xff7a1a);
                    if (inside(pos, 1.6)) { hurtMe(power(ev, 1.7)); debuffMe("quemadura", "Quemadura", 64, 6, { dot: 6 }); }
                }, { big: true });
            });
        } },
        rayo: { cd: 420, busy: 60, when: (ev, d) => d < 8, run(ev, pos) {
            fx.telegraph(pos, 1.3, 55, () => {
                if (!isEnemy(ev) || status(ev, "stun")) return;
                fx.lightning({ x: pos.x - 1, y: pos.y - 7 }, pos, 0xcfa0ff);
                if (inside(pos, 1.3)) hurtMe(power(ev, 1.8));
            }, 0x9b4dff);
        } },
        veneno: { cd: 540, when: (ev, d) => d < 6, run(ev, pos, who, mine) {
            fx.projectile(ev, who || pos, "poison", () => { if (mine) debuffMe("veneno", "Veneno", 2, 8, { dot: 5 }); });
        } },
        telarana: { cd: 840, when: (ev, d) => d < 7, run(ev, pos, who, mine) {
            fx.projectile(ev, who || pos, "web", () => {
                if (!mine) return;
                debuffMe("telarana", "Atrapado", 10, 2.5, { root: true });
                const me = $gamePlayer;
                for (let i = 0; i < 1; i++) fx.cloud(me, 0.6, 0xf2f2f2, 150);
            });
        } },
        desgarro: { cd: 540, when: (ev, d) => d < 1.5, run(ev, pos, who, mine) {
            lunge(ev);
            if (!who) return;
            fx.slash(ev, 0xff2020);
            fx.sound("Slash3", 60);
            if (mine) { hurtMe(power(ev, 0.8)); debuffMe("desgarro", "Desgarro", 1, 6, { dot: 4 }); }
        } },
        curarse: { cd: 900, busy: 40, self: true, when: ev => ev._hp < ev._absHpMax * 0.6, run(ev) {
            fx.heal(ev);
            if (!leads(ev)) return;
            const amount = Math.min(ev._absHpMax - ev._hp, Math.round(ev._absHpMax * 0.2));
            ev._hp += amount;
            popup(ev, `+${amount}`, false, { color: "#5dff6a" });
            if (linked(ev) && node(ev)) {
                node(ev).hl = (node(ev).hl || 0) + amount;
                ev._cb.hl = node(ev).hl;
                send("PATCH", `enemies/${enemyKey(ev)}`, { hl: inc(amount) });
            }
        } },
        aullido: { cd: 1200, busy: 40, self: true, when: () => true, run(ev, pos) {
            fx.shout(ev);
            fx.sound("Wolf", 80);
            if (!leads(ev)) return;
            for (const other of enemies()) {
                if (other === ev || other._cbInfo.id !== ev._cbInfo.id || other._cb.aggro || other._cb.returning) continue;
                if (dist(other, ev) <= 8 && ev._cb.target) other._cb.threat[ev._cb.target] = 1;
            }
        } },
        enfurecer: { cd: 99999, self: true, when: ev => ev._hp < ev._absHpMax * 0.35, run(ev) {
            fx.buff(ev, 0xff2a1a);
            fx.shout(ev);
            popup(ev, "¡Enfurecido!", false, { color: "#ff6a4a" });
        } }
    };

    function enemyCast(ev, name, data) {
        const skill = ENEMY_ABILITIES[name];
        if (skill) skill.run(ev, { x: data.ax, y: data.ay }, charOf(data.at), data.at === myUid());
    }

    // ---------- Seguidor: copia lo que decide el anfitrión ----------
    function followHost(ev) {
        const cb = ev._cb, m = (net().tree().mobs || {})[enemyKey(ev)];
        if (!m) return;
        cb.aggro = !!m.g;
        cb.returning = !!m.r;
        cb.target = m.tg || null;
        if (cb.seenN === undefined) { cb.seenN = m.n; cb.seenC = m.c; }
        if (m.n > cb.seenN) enemyStrike(ev, m.tg);
        if (m.c > cb.seenC && m.a) { ev.turnTowardCharacter({ x: m.ax, y: m.ay }); enemyCast(ev, m.a, m); }
        cb.seenN = cb.n = m.n;
        cb.seenC = cb.c = m.c;
        if (ev.isMoving()) return;
        const dx = m.x - ev.x, dy = m.y - ev.y;
        ev.setMoveSpeed(m.s + (Math.abs(dx) + Math.abs(dy) > 1 ? 0.5 : 0));
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) ev.locate(m.x, m.y);
        else if (dx) { ev.setDirection(dx > 0 ? 6 : 4); ev._x += Math.sign(dx); }
        else if (dy) { ev.setDirection(dy > 0 ? 2 : 8); ev._y += Math.sign(dy); }
        else ev.setDirection(m.d);
    }

    const _evUpdate = Game_Event.prototype.update;
    Game_Event.prototype.update = function() {
        _evUpdate.call(this);
        if (this._cbInfo === undefined) this.refreshCombat();
        if (!this._cbInfo || this._erased || this._hp <= 0) return;
        if (this._spawnX == null) { this._spawnX = this.x; this._spawnY = this.y; }
        if (leads(this)) hostAI(this);
        else followHost(this);
    };
    const _selfMove = Game_Event.prototype.updateSelfMovement;
    Game_Event.prototype.updateSelfMovement = function() {
        if (this._cbInfo && (this._cb.aggro || this._cb.returning || status(this, "stun") || !leads(this))) return;
        _selfMove.call(this);
    };

    // ---------- Sincronización de vida, muertes y reapariciones ----------
    function groupKill(n) {
        if (!n.h || !V.isGroupUid) return false;
        return now() - n.dead < 3000 && Object.keys(n.h).some(uid => uid !== myUid() && V.isGroupUid(uid));
    }
    function syncEnemies() {
        for (const ev of $gameMap.events()) {
            if (!ev._cbInfo) continue;
            const cb = ev._cb;
            if (!linked(ev)) {
                if (ev._erased && cb.netDead && now() - cb.deadAt > respawnSeconds(ev) * 1000) respawn(ev);
                continue;
            }
            const key = enemyKey(ev);
            let n = (net().tree().enemies || {})[key];
            const expired = n && (n.dead ? now() - n.dead > respawnSeconds(ev) * 1000 : now() - n.t > 30000 && !cb.aggro);
            if (expired) {
                delete net().tree().enemies[key];
                send("DELETE", `enemies/${key}`);
                cb.forgot = {};
                cb.hl = 0;
                n = null;
            }
            if (n && n.dead) {
                if (!ev._erased && !cb.netDead) {
                    if (cb.mine || groupKill(n)) reward(ev);
                    die(ev);
                }
                continue;
            }
            const seen = (net().tree().mobs || {})[key];
            if (!n && ev._erased && (cb.netDead || (seen && !leads(ev) && !cb.revived && !cb.netDead))) {
                respawn(ev);
                ev._cb.revived = true;
                continue;
            }
            if (ev._erased) continue;
            if (!n) {
                if (ev._hp < ev._absHpMax && !cb.returning) { ev._hp = ev._absHpMax; cb.mine = false; }
                continue;
            }
            const hp = ev._absHpMax - (n.d || 0) + (n.hl || 0);
            if ((n.hl || 0) !== cb.hl) { cb.hl = n.hl || 0; ev._hp = Math.min(ev._absHpMax, hp); }
            if (hp >= ev._hp) continue;
            if (n.u !== myUid()) {
                popup(ev, Math.round(ev._hp - hp), false, { color: "#c8c8c8" });
                flash(ev);
            }
            ev._hp = hp;
            if (hp <= 0) {
                if (cb.mine) reward(ev);
                die(ev);
            }
        }
    }

    const sent = {};
    let sentAt = 0;
    function publish() {
        if (!net() || !net().isHost() || Date.now() - sentAt < 100) return;
        const changed = {};
        for (const ev of enemies()) {
            if (!linked(ev)) continue;
            const cb = ev._cb, key = enemyKey(ev), last = cb.last || {};
            const m = { x: ev.x, y: ev.y, d: ev.direction(), s: ev.moveSpeed(), g: cb.aggro, r: cb.returning,
                tg: cb.target || "", n: cb.n, c: cb.c, a: last.a || "", ax: last.ax || 0, ay: last.ay || 0, at: last.at || "" };
            const json = net().room() + JSON.stringify(m);
            if (json !== sent[key] || !(net().tree().mobs || {})[key]) { changed[key] = m; sent[key] = json; }
        }
        if (!Object.keys(changed).length) return;
        sentAt = Date.now();
        send("PATCH", "mobs", changed);
    }

    // =====================================================================
    // RATÓN E INTERACCIÓN
    // =====================================================================
    let onCanvas = true;
    for (const type of ["mousedown", "touchstart"]) {
        document.addEventListener(type, e => { onCanvas = !V.ui || !V.ui.root.contains(e.target); }, true);
    }
    const under = c => Math.abs(TouchInput.x - c.screenX()) <= 30 && TouchInput.y >= c.screenY() - 64 && TouchInput.y <= c.screenY() + 10;
    const pickEnemy = () => enemies().filter(under).sort((a, b) => Math.abs(TouchInput.x - a.screenX()) - Math.abs(TouchInput.x - b.screenX()))[0];
    function pickPlayer() {
        if (!net()) return null;
        for (const uid in net().tree().players || {}) {
            const who = uid !== myUid() && net().remote(uid);
            if (who && under(who)) return uid;
        }
        return null;
    }

    let consumed = false;
    function mouse() {
        const left = TouchInput.isTriggered(), right = TouchInput.isCancelled();
        if (!left && !right) return;
        consumed = false;
        if (!onCanvas || (V.ui && V.ui.blocking()) || $gameMessage.isBusy() || $gameMap.isEventRunning()) return;
        const ev = pickEnemy();
        if (ev) {
            consumed = true;
            const again = target && target.ev === ev;
            selectEnemy(ev);
            // Clic derecho, o segundo clic, para atacar
            if (right || again) { P.engaged = true; if (dist(ev, $gamePlayer) > klass().auto.range + 0.3) warn("Demasiado lejos."); }
            return;
        }
        const uid = pickPlayer();
        if (uid) {
            consumed = true;
            const again = target && target.uid === uid;
            selectPlayer(uid);
            if (right || again) net().menu(uid);
            return;
        }
        const corpse = corpses.find(c => c.map === $gameMap.mapId() && !emptyCorpse(c) &&
            under({ screenX: () => $gameMap.adjustX(c.x) * 48 + 24, screenY: () => $gameMap.adjustY(c.y) * 48 + 42 }));
        if (corpse) {
            consumed = true;
            if (dist(corpse, $gamePlayer) <= 2) openLoot(corpse);
            else warn("Demasiado lejos.");
            return;
        }
        if (right) {
            const npc = $gameMap.events().find(e => !e._erased && !e._cbInfo && e.list() && e.list().length > 1 && under(e) && dist(e, $gamePlayer) <= 1.6);
            if (npc) { $gamePlayer.turnTowardCharacter(npc); npc.start(); }
        } else if (!opt().clickMove) {
            clearTarget();
        }
    }

    const _touch = Scene_Map.prototype.processMapTouch;
    Scene_Map.prototype.processMapTouch = function() {
        if (opt().clickMove && !consumed) return _touch.call(this);
        $gameTemp.clearDestination();
    };

    // E / Espacio junto a un cadáver abre el botín
    const _action = Game_Player.prototype.triggerButtonAction;
    Game_Player.prototype.triggerButtonAction = function() {
        if (Input.isTriggered("ok")) {
            const corpse = nearCorpse();
            if (corpse) { openLoot(corpse); return true; }
        }
        return _action.call(this);
    };

    // =====================================================================
    // MARCAS, BARRAS DE VIDA Y ESTADOS SOBRE EL MAPA
    // =====================================================================
    const plates = new Map();
    function drawPlate(ev) {
        let s = plates.get(ev);
        const tilemap = SceneManager._scene._spriteset._tilemap;
        if (!s || s.parent !== tilemap) {
            s = new Sprite(new Bitmap(150, 30));
            s.anchor.set(0.5, 1);
            s.z = 7;
            tilemap.addChild(s);
            plates.set(ev, s);
        }
        const cur = target && target.ev === ev;
        const visible = !ev._erased && ev._hp > 0 && (opt().enemyBars !== false) &&
            (cur || ev._cb.aggro || ev._hp < ev._absHpMax || ev._cbInfo.boss || under(ev));
        s.visible = visible;
        if (!visible) return;
        const info = ev._cbInfo, height = ev._cbHeight || 48;
        s.x = ev.screenX();
        s.y = ev.screenY() - height - 2;
        const pct = Math.max(0, ev._hp / ev._absHpMax);
        const key = `${Math.ceil(pct * 100)}|${cur}|${hero().level}`;
        if (s._key === key) return;
        s._key = key;
        const b = s.bitmap, diff = info.level - hero().level;
        b.clear();
        b.fontSize = 13;
        b.fontBold = true;
        b.outlineWidth = 3;
        b.textColor = diff >= 3 ? "#ff4a3d" : diff >= 1 ? "#ffb02a" : diff >= -2 ? "#ffe14d" : "#6fdc3c";
        b.drawText(`${info.boss ? "★ " : ""}${info.name}  ${info.level}`, 0, 0, 150, 18, "center");
        b.fillRect(34, 20, 82, 8, "rgba(0,0,0,0.8)");
        b.fillRect(35, 21, Math.round(80 * pct), 6, info.neutral && !ev._cb.aggro ? "#e8c33a" : "#e23b2e");
    }

    fx.frame.push(() => {
        const t = Graphics.frameCount;
        const spriteset = SceneManager._scene._spriteset;
        for (const s of spriteset._characterSprites) {
            const c = s._character;
            if (c._cbInfo && s.bitmap && s.bitmap.isReady()) c._cbHeight = s.patternHeight();
        }
        const cur = current();
        if (cur) {
            const who = cur.ev || net().remote(cur.uid);
            if (who) fx.marker(who, cur.ev ? (P.engaged ? 0xff3a2a : 0xffb02a) : 0x40ff70, t);
        }
        let hover = false;
        for (const ev of $gameMap.events()) {
            if (!ev._cbInfo) continue;
            drawPlate(ev);
            if (ev._erased || ev._hp <= 0) continue;
            if (under(ev)) hover = true;
            for (const kind of debuffs(ev)) if (kind !== "weak") fx.status(ev, kind, t);
            if (status(ev, "weak")) fx.status(ev, "shadow", t);
        }
        for (const b of buffs()) {
            if (b.root) fx.status($gamePlayer, b.id === "telarana" ? "root" : "stun", t);
            else if (b.dot) fx.status($gamePlayer, b.id === "veneno" ? "poison" : b.id === "quemadura" ? "burn" : "bleed", t);
        }
        Graphics._canvas.style.cursor = hover ? "crosshair" : "";
    });

    let lastMap = 0;
    const _mapUpdate = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        const active = this.isActive();
        if (active) mouse();
        _mapUpdate.call(this);
        if (!active || !hero()) return;
        updateHero();
        syncEnemies();
        publish();
        remoteFx();
        for (let i = corpses.length - 1; i >= 0; i--) if (corpses[i].until < Date.now() || emptyCorpse(corpses[i])) corpses.splice(i, 1);
    };
    const _mapStart = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _mapStart.call(this);
        if (lastMap !== $gameMap.mapId()) {
            target = null;
            P.engaged = false;
            P.cast = null;
            seenFx.clear();
        }
        lastMap = $gameMap.mapId();
        plates.clear();
        for (const c of corpses) if (c.map === lastMap) fx.sparkle(c, () => !emptyCorpse(c) && corpses.includes(c));
    };
    const _newGame = DataManager.createGameObjects;
    DataManager.createGameObjects = function() {
        _newGame.call(this);
        Object.assign(P, { cd: {}, gcd: 0, cast: null, auto: 0, buffs: [], combatUntil: 0, engaged: false, res: {} });
        target = null;
        lastMap = 0;
        corpses.length = 0;
    };

    // =====================================================================
    // API (para la interfaz y la red)
    // =====================================================================
    V.target = { player: selectPlayer, clear: clearTarget };
    V.Combat = {
        ability, classAbilities, known, learned, learn, debuff: debuffMe, use, resource, buffs, debuffs, isEnemy, cycle,
        clear: clearTarget,
        target: current,
        onKill, gainExp,
        // Lanzamiento que no es una habilidad (piedra del hogar...)
        channel(name, icon, seconds, done) {
            if (dead() || P.cast) return;
            if (inCombat()) return warn("No puedes hacerlo en combate.");
            if ($gamePlayer.isMoving()) return warn("Quédate quieto.");
            P.engaged = false;
            P.cast = { ab: { name, icon }, t: 0, total: Math.round(seconds * 60), done };
        },
        casting: () => P.cast && { name: P.cast.ab.name, icon: P.cast.ab.icon, k: P.cast.t / P.cast.total },
        cooldown(id) {
            if (id === "auto") return { k: P.engaged ? P.auto / klass().auto.rate : 0, secs: 0 };
            const ab = ABILITIES[id], left = P.cd[id] || 0;
            if (left > P.gcd) return { k: left / ab.cd, secs: Math.ceil(left / 60) };
            return { k: P.gcd / 60, secs: 0 };
        },
        usable(id) {
            const ab = ability(id);
            if (!ab) return false;
            const ev = target && target.ev;
            return ab.level <= hero().level && ab.cost <= resource().cur && !(ev && needsFoe(ab) && dist(ev, $gamePlayer) > ab.range + 0.3);
        },
        outFx: () => P.fx,
        hidden: () => has("stealth")
    };
})();
