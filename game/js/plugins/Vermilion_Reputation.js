//=============================================================================
// Vermilion_Reputation.js
//=============================================================================

/*:
 * @target MZ
 * @plugindesc [v1.0.0] Sistema de relaciones y reputación (personas, regiones, facciones) con menú propio estilizado.
 * @author Vermilion Games
 *
 * @help
 * ============================================================================
 *  VERMILION REPUTATION
 * ============================================================================
 * Un diario de relaciones al estilo de la reputación de WoW, separado en
 * pestañas: Personas, Regiones y Facciones (y "Otros").
 *
 * INICIO RÁPIDO
 * 1) En el parámetro "Entradas" añade una entrada por cada persona, región
 *    o facción. Lo único obligatorio es el ID (texto único, sin espacios,
 *    p. ej. "elara") y la categoría.
 * 2) Elige cuándo aparece cada entrada con "Modo de desbloqueo":
 *      - Siempre visible
 *      - Al activar un interruptor (pon el interruptor en "Interruptor")
 *      - Al visitar un mapa (pon el ID del mapa en "Mapa")
 *      - Solo por comando (comando de plugin "Descubrir entrada")
 *    Además, si "Descubrir al cambiar reputación" está activo, cualquier
 *    entrada se descubre sola la primera vez que le cambias la reputación.
 * 3) Cambia la reputación con el comando de plugin "Cambiar reputación".
 *
 * RANGOS
 * Cada pestaña tiene su propia lista de rangos (Enemigo, Hostil, ... Amigo).
 * Cada rango empieza en un valor ("Desde"). El primer rango marca el valor
 * mínimo y el último rango marca el valor máximo. Si dejas las listas
 * vacías se usan unos rangos por defecto.
 *
 * HITOS (beneficios)
 * Cada entrada puede tener hitos: al llegar a cierto valor se muestra como
 * conseguido en el diario y, opcionalmente, se activa un interruptor y/o se
 * ejecuta un evento común (una sola vez). Úsalos para descuentos, misiones,
 * diálogos nuevos, etc.
 *
 * PISTAS "???"
 * Con "Mostrar pista ???" la entrada aparece en la lista como desconocida
 * antes de desbloquearse, para dar curiosidad al jugador.
 *
 * LLAMADAS DE SCRIPT (para condiciones y scripts)
 *   Vermilion.Reputation.get("elara")            valor actual
 *   Vermilion.Reputation.tierIndex("elara")      número de rango (1 = el más bajo)
 *   Vermilion.Reputation.tierName("elara")       nombre del rango
 *   Vermilion.Reputation.atLeast("elara", 250)   true/false
 *   Vermilion.Reputation.add("elara", 50)        sumar (3er argumento true = sin aviso)
 *   Vermilion.Reputation.set("elara", 0)
 *   Vermilion.Reputation.discover("elara")
 *   Vermilion.Reputation.isVisible("elara")
 *   Vermilion.Reputation.open()                  abre el diario
 *
 * ATAJOS
 * El diario se añade al menú principal (se puede desactivar) y puede abrirse
 * en el mapa con una tecla (parámetro "Tecla de atajo", por defecto R).
 * Controles dentro del diario: arriba/abajo = elegir entrada, izquierda/derecha
 * o Q/W = cambiar de pestaña, Aceptar = desplazar la descripción si es larga.
 *
 * ESTILO
 * "Estilizada" dibuja los paneles por código (sin usar el windowskin).
 * "Clásica" usa las ventanas normales de RPG Maker MZ.
 *
 * ============================================================================
 *
 * @param Interfaz
 *
 * @param UIStyle
 * @parent Interfaz
 * @text Estilo de interfaz
 * @type select
 * @option Estilizada (dibujada)
 * @value stylized
 * @option Clásica de RPG Maker
 * @value classic
 * @default stylized
 *
 * @param AccentColor
 * @parent Interfaz
 * @text Color de acento
 * @desc Color en formato #rrggbb.
 * @type string
 * @default #e34234
 *
 * @param PanelColor
 * @parent Interfaz
 * @text Color de los paneles
 * @desc Formato CSS, p. ej. rgba(20,16,28,0.94). Solo estilo estilizado.
 * @type string
 * @default rgba(20,16,28,0.94)
 *
 * @param BackgroundImage
 * @parent Interfaz
 * @text Imagen de fondo
 * @desc Opcional (img/pictures). Vacío = pantalla anterior difuminada.
 * @type file
 * @dir img/pictures/
 *
 * @param MenuName
 * @parent Interfaz
 * @text Nombre del diario
 * @type string
 * @default Reputación
 *
 * @param AddToMenu
 * @parent Interfaz
 * @text Añadir al menú principal
 * @type boolean
 * @default true
 *
 * @param MenuSwitch
 * @parent Interfaz
 * @text Interruptor para activar el diario
 * @desc 0 = siempre disponible. Si es otro, el diario solo se puede abrir con ese interruptor activado.
 * @type switch
 * @default 0
 *
 * @param Hotkey
 * @parent Interfaz
 * @text Tecla de atajo en el mapa
 * @desc Una letra. Vacío = sin atajo. Evita Q, W, X y Z.
 * @type string
 * @default R
 *
 * @param UnknownName
 * @parent Interfaz
 * @text Nombre de entrada desconocida
 * @type string
 * @default ???
 *
 * @param Avisos
 *
 * @param ShowToasts
 * @parent Avisos
 * @text Mostrar avisos en el mapa
 * @type boolean
 * @default true
 *
 * @param ToastPosition
 * @parent Avisos
 * @text Posición de los avisos
 * @type select
 * @option Arriba derecha
 * @value topRight
 * @option Arriba izquierda
 * @value topLeft
 * @option Abajo derecha
 * @value bottomRight
 * @option Abajo izquierda
 * @value bottomLeft
 * @default topRight
 *
 * @param ToastDuration
 * @parent Avisos
 * @text Duración del aviso (frames)
 * @type number
 * @min 60
 * @default 200
 *
 * @param ToastSE
 * @parent Avisos
 * @text Sonido del aviso
 * @type file
 * @dir audio/se/
 *
 * @param AutoDiscover
 * @parent Avisos
 * @text Descubrir al cambiar reputación
 * @desc Si una entrada oculta recibe puntos de reputación, se descubre automáticamente.
 * @type boolean
 * @default true
 *
 * @param Pestañas y rangos
 *
 * @param TabPeople
 * @parent Pestañas y rangos
 * @text Nombre pestaña Personas
 * @type string
 * @default Personas
 *
 * @param TabRegions
 * @parent Pestañas y rangos
 * @text Nombre pestaña Regiones
 * @type string
 * @default Regiones
 *
 * @param TabFactions
 * @parent Pestañas y rangos
 * @text Nombre pestaña Facciones
 * @type string
 * @default Facciones
 *
 * @param TabOther
 * @parent Pestañas y rangos
 * @text Nombre pestaña Otros
 * @type string
 * @default Otros
 *
 * @param HideEmptyTabs
 * @parent Pestañas y rangos
 * @text Ocultar pestañas vacías
 * @type boolean
 * @default true
 *
 * @param TiersPeople
 * @parent Pestañas y rangos
 * @text Rangos de Personas
 * @desc Vacío = rangos por defecto (Enemigo ... Inseparable).
 * @type struct<Tier>[]
 * @default []
 *
 * @param TiersRegions
 * @parent Pestañas y rangos
 * @text Rangos de Regiones
 * @desc Vacío = rangos por defecto (Odiado ... Exaltado).
 * @type struct<Tier>[]
 * @default []
 *
 * @param TiersFactions
 * @parent Pestañas y rangos
 * @text Rangos de Facciones y Otros
 * @desc Vacío = rangos por defecto (Odiado ... Exaltado).
 * @type struct<Tier>[]
 * @default []
 *
 * @param Entries
 * @text Entradas
 * @desc Personas, regiones y facciones del juego.
 * @type struct<Entry>[]
 * @default []
 *
 * @param Textos
 *
 * @param TxtNext
 * @parent Textos
 * @text Siguiente rango
 * @type string
 * @default Siguiente rango
 *
 * @param TxtMax
 * @parent Textos
 * @text Rango máximo
 * @type string
 * @default Rango máximo
 *
 * @param TxtRemaining
 * @parent Textos
 * @text Faltan
 * @type string
 * @default Faltan
 *
 * @param TxtPerks
 * @parent Textos
 * @text Título de hitos
 * @type string
 * @default Hitos y beneficios
 *
 * @param TxtNewEntry
 * @parent Textos
 * @text Aviso nueva entrada
 * @type string
 * @default Nueva entrada
 *
 * @param TxtPerkUnlocked
 * @parent Textos
 * @text Aviso hito conseguido
 * @type string
 * @default Hito conseguido
 *
 * @param TxtHint
 * @parent Textos
 * @text Texto de entrada por descubrir
 * @type string
 * @default Aún por descubrir
 *
 * @param TxtEmpty
 * @parent Textos
 * @text Texto cuando no hay nada
 * @type string
 * @default Nada que mostrar todavía
 *
 * @command addRep
 * @text Cambiar reputación (sumar/restar)
 * @desc Suma (o resta con un número negativo) reputación a una entrada.
 *
 * @arg entryId
 * @text ID de la entrada
 * @type string
 *
 * @arg amount
 * @text Cantidad
 * @type number
 * @min -99999999
 * @default 50
 *
 * @arg silent
 * @text Sin aviso en pantalla
 * @type boolean
 * @default false
 *
 * @command setRep
 * @text Fijar reputación
 * @desc Pone la reputación de una entrada en un valor exacto.
 *
 * @arg entryId
 * @text ID de la entrada
 * @type string
 *
 * @arg value
 * @text Valor
 * @type number
 * @min -99999999
 * @default 0
 *
 * @arg silent
 * @text Sin aviso en pantalla
 * @type boolean
 * @default false
 *
 * @command discover
 * @text Descubrir entrada
 * @desc Hace visible una entrada en el diario (aunque estuviera oculta).
 *
 * @arg entryId
 * @text ID de la entrada
 * @type string
 *
 * @command hide
 * @text Ocultar entrada
 * @desc Oculta una entrada del diario hasta que se vuelva a descubrir.
 *
 * @arg entryId
 * @text ID de la entrada
 * @type string
 *
 * @command getRep
 * @text Guardar reputación en variable
 * @desc Guarda el valor (y opcionalmente el número de rango) en variables.
 *
 * @arg entryId
 * @text ID de la entrada
 * @type string
 *
 * @arg valueVariable
 * @text Variable para el valor
 * @type variable
 * @default 0
 *
 * @arg tierVariable
 * @text Variable para el rango (1 = más bajo)
 * @type variable
 * @default 0
 *
 * @command open
 * @text Abrir diario de reputación
 * @desc Abre la pantalla de reputación.
 */

/*~struct~Tier:
 * @param name
 * @text Nombre del rango
 * @type string
 * @default Neutral
 *
 * @param from
 * @text Desde (valor)
 * @desc Valor a partir del cual empieza este rango.
 * @type number
 * @min -99999999
 * @default 0
 *
 * @param color
 * @text Color
 * @desc Formato #rrggbb.
 * @type string
 * @default #c9c9d3
 */

/*~struct~Perk:
 * @param value
 * @text Valor necesario
 * @type number
 * @min -99999999
 * @default 500
 *
 * @param text
 * @text Descripción del hito
 * @type string
 * @default Descuento en tiendas
 *
 * @param switchId
 * @text Interruptor a activar
 * @type switch
 * @default 0
 *
 * @param commonEvent
 * @text Evento común a ejecutar
 * @type common_event
 * @default 0
 */

/*~struct~Entry:
 * @param id
 * @text ID único
 * @desc Texto sin espacios, p. ej. elara o gremio_mercaderes.
 * @type string
 *
 * @param name
 * @text Nombre
 * @type string
 *
 * @param category
 * @text Categoría
 * @type select
 * @option Personas
 * @value people
 * @option Regiones
 * @value regions
 * @option Facciones
 * @value factions
 * @option Otros
 * @value other
 * @default people
 *
 * @param subtitle
 * @text Subtítulo
 * @desc Ej.: "Herrera de Cobre Viejo" o "Capital del norte".
 * @type string
 *
 * @param description
 * @text Descripción
 * @type multiline_string
 *
 * @param image
 * @text Retrato / imagen
 * @type file
 * @dir img/pictures/
 *
 * @param icon
 * @text Icono (si no hay imagen)
 * @type number
 * @min 0
 * @default 0
 *
 * @param startValue
 * @text Valor inicial
 * @type number
 * @min -99999999
 * @default 0
 *
 * @param unlockMode
 * @text Modo de desbloqueo
 * @type select
 * @option Siempre visible
 * @value always
 * @option Al activar un interruptor
 * @value switch
 * @option Al visitar un mapa
 * @value map
 * @option Solo por comando (manual)
 * @value manual
 * @default always
 *
 * @param unlockSwitch
 * @text Interruptor (modo interruptor)
 * @type switch
 * @default 0
 *
 * @param unlockMap
 * @text ID de mapa (modo mapa)
 * @type number
 * @min 0
 * @default 0
 *
 * @param showHint
 * @text Mostrar pista ??? antes de desbloquear
 * @type boolean
 * @default false
 *
 * @param perks
 * @text Hitos
 * @type struct<Perk>[]
 * @default []
 */

(() => {
  "use strict";

  const PLUGIN_NAME = "Vermilion_Reputation";
  const params = PluginManager.parameters(PLUGIN_NAME);

  //===========================================================================
  // Utilidades de parámetros
  //===========================================================================
  const parseDeep = (value) => {
    if (typeof value === "string") {
      const t = value.trim();
      if (t[0] === "[" || t[0] === "{") {
        try { return parseDeep(JSON.parse(t)); } catch (e) { return value; }
      }
      return value;
    }
    if (Array.isArray(value)) return value.map(parseDeep);
    if (value && typeof value === "object") {
      const o = {};
      for (const k of Object.keys(value)) o[k] = parseDeep(value[k]);
      return o;
    }
    return value;
  };
  const toNum = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const toBool = (v, d = false) => (v === undefined || v === "" ? d : String(v) === "true");
  const fixText = (s) => {
    s = String(s || "");
    const t = s.trim();
    if (t.length > 1 && t[0] === '"' && t[t.length - 1] === '"') {
      try { return String(JSON.parse(t)); } catch (e) { /* sigue */ }
    }
    return s.replace(/\\n/g, "\n");
  };

  const P = {
    style: params.UIStyle === "classic" ? "classic" : "stylized",
    accent: params.AccentColor || "#e34234",
    panel: params.PanelColor || "rgba(20,16,28,0.94)",
    bgImage: params.BackgroundImage || "",
    menuName: params.MenuName || "Reputación",
    addToMenu: toBool(params.AddToMenu, true),
    menuSwitch: toNum(params.MenuSwitch, 0),
    hotkey: String(params.Hotkey || "").trim(),
    unknown: params.UnknownName || "???",
    toasts: toBool(params.ShowToasts, true),
    toastPos: params.ToastPosition || "topRight",
    toastFrames: Math.max(60, toNum(params.ToastDuration, 200)),
    toastSE: params.ToastSE || "",
    autoDiscover: toBool(params.AutoDiscover, true),
    hideEmptyTabs: toBool(params.HideEmptyTabs, true),
    txt: {
      next: params.TxtNext || "Siguiente rango",
      max: params.TxtMax || "Rango máximo",
      remaining: params.TxtRemaining || "Faltan",
      perks: params.TxtPerks || "Hitos y beneficios",
      newEntry: params.TxtNewEntry || "Nueva entrada",
      perkUnlocked: params.TxtPerkUnlocked || "Hito conseguido",
      hint: params.TxtHint || "Aún por descubrir",
      empty: params.TxtEmpty || "Nada que mostrar todavía"
    }
  };
  const isStyled = () => P.style === "stylized";

  //===========================================================================
  // Rangos y categorías
  //===========================================================================
  const DEFAULT_TIERS = {
    people: [
      ["Enemigo", -1000, "#c0392b"], ["Hostil", -500, "#e0662d"],
      ["Receloso", -100, "#e0a02d"], ["Conocido", 0, "#b8b8c4"],
      ["Amistoso", 250, "#8fd16a"], ["Amigo", 750, "#4fc26b"],
      ["Cercano", 1500, "#3fc1c9"], ["Inseparable", 2500, "#f0c44c"]
    ],
    world: [
      ["Odiado", -3000, "#a93226"], ["Hostil", -2000, "#d35400"],
      ["Receloso", -1000, "#e0a02d"], ["Neutral", 0, "#c9c9d3"],
      ["Amistoso", 500, "#8fd16a"], ["Honrado", 1500, "#4fc26b"],
      ["Reverenciado", 3000, "#3fa7d6"], ["Exaltado", 5000, "#f0c44c"]
    ]
  };

  const buildTiers = (list, fallback) => {
    const arr = parseDeep(list || "[]");
    let tiers = (Array.isArray(arr) ? arr : []).map((t) => ({
      name: String(t.name || "?"),
      from: toNum(t.from),
      color: String(t.color || "#c9c9d3")
    }));
    if (tiers.length < 2) tiers = fallback.map(([name, from, color]) => ({ name, from, color }));
    tiers.sort((a, b) => a.from - b.from);
    return tiers;
  };

  const tiersFactions = buildTiers(params.TiersFactions, DEFAULT_TIERS.world);
  const CATEGORIES = [
    { key: "people", label: params.TabPeople || "Personas", tiers: buildTiers(params.TiersPeople, DEFAULT_TIERS.people) },
    { key: "regions", label: params.TabRegions || "Regiones", tiers: buildTiers(params.TiersRegions, DEFAULT_TIERS.world) },
    { key: "factions", label: params.TabFactions || "Facciones", tiers: tiersFactions },
    { key: "other", label: params.TabOther || "Otros", tiers: tiersFactions }
  ];
  const CAT = {};
  CATEGORIES.forEach((c) => { CAT[c.key] = c; });

  //===========================================================================
  // Entradas
  //===========================================================================
  const ENTRIES = (() => {
    const arr = parseDeep(params.Entries || "[]");
    return (Array.isArray(arr) ? arr : [])
      .map((e) => ({
        id: String(e.id || "").trim(),
        name: String(e.name || e.id || "?"),
        category: CAT[e.category] ? e.category : "people",
        subtitle: String(e.subtitle || ""),
        description: fixText(e.description),
        image: String(e.image || ""),
        icon: toNum(e.icon),
        start: toNum(e.startValue),
        unlockMode: e.unlockMode || "always",
        unlockSwitch: toNum(e.unlockSwitch),
        unlockMap: toNum(e.unlockMap),
        showHint: toBool(e.showHint),
        perks: (Array.isArray(e.perks) ? e.perks : [])
          .map((p) => ({
            value: toNum(p.value),
            text: fixText(p.text),
            switchId: toNum(p.switchId),
            commonEvent: toNum(p.commonEvent)
          }))
          .sort((a, b) => a.value - b.value)
      }))
      .filter((e) => e.id);
  })();
  const BY_ID = {};
  ENTRIES.forEach((e) => { BY_ID[e.id.toLowerCase()] = e; });

  //===========================================================================
  // Estado guardado en la partida
  //===========================================================================
  Game_System.prototype.vermilionRep = function () {
    if (!this._vermilionRep) {
      this._vermilionRep = { values: {}, discovered: {}, locked: {}, maps: {}, notified: {}, viewed: {}, perks: {} };
    }
    return this._vermilionRep;
  };
  const st = () => $gameSystem.vermilionRep();

  const _Game_Map_setup = Game_Map.prototype.setup;
  Game_Map.prototype.setup = function (mapId) {
    _Game_Map_setup.call(this, mapId);
    if ($gameSystem) st().maps[mapId] = true;
  };

  //===========================================================================
  // Lógica (API pública: Vermilion.Reputation)
  //===========================================================================
  const toastQueue = [];
  const warned = {};
  const findEntry = (id) => {
    const e = BY_ID[String(id || "").trim().toLowerCase()];
    if (!e && !warned[id]) {
      warned[id] = true;
      console.warn(`[${PLUGIN_NAME}] No existe ninguna entrada con el ID "${id}".`);
    }
    return e || null;
  };
  const limits = (e) => {
    const t = CAT[e.category].tiers;
    return [t[0].from, t[t.length - 1].from];
  };
  const clampValue = (e, v) => {
    const [lo, hi] = limits(e);
    return Math.max(lo, Math.min(hi, v));
  };
  const tierIdxFor = (tiers, v) => {
    let idx = 0;
    for (let i = 0; i < tiers.length; i++) if (v >= tiers[i].from) idx = i;
    return idx;
  };
  const getValue = (e) => {
    const v = st().values[e.id];
    return clampValue(e, v === undefined ? e.start : v);
  };
  const conditionMet = (e) => {
    if (e.unlockMode === "switch") return e.unlockSwitch > 0 && $gameSwitches.value(e.unlockSwitch);
    if (e.unlockMode === "map") return !!st().maps[e.unlockMap];
    return false;
  };
  const isVisible = (e) => {
    const s = st();
    if (s.locked[e.id]) return false;
    return e.unlockMode === "always" || !!s.discovered[e.id] || conditionMet(e);
  };
  // 0 = oculta, 1 = pista "???", 2 = descubierta
  const entryState = (e) => {
    if (isVisible(e)) return 2;
    if (e.showHint && !st().locked[e.id]) return 1;
    return 0;
  };
  const info = (e) => {
    const tiers = CAT[e.category].tiers;
    const value = getValue(e);
    const index = tierIdxFor(tiers, value);
    const tier = tiers[index];
    const next = tiers[index + 1] || null;
    let rate = 1, cur = 0, need = 0;
    if (next) {
      cur = value - tier.from;
      need = next.from - tier.from;
      rate = need > 0 ? cur / need : 1;
    }
    return { value, index, count: tiers.length, tier, next, rate, cur, need, tiers };
  };

  const pushToast = (t) => {
    if (!P.toasts) return;
    toastQueue.push(t);
    if (toastQueue.length > 8) toastQueue.shift();
  };

  const setValue = (id, value, silent) => {
    const e = findEntry(id);
    if (!e) return null;
    const s = st();
    const old = getValue(e);
    const v = clampValue(e, Math.round(value));
    s.values[e.id] = v;
    if (v === old) return v;
    if (P.autoDiscover && !isVisible(e) && !s.locked[e.id]) s.discovered[e.id] = true;
    const tiers = CAT[e.category].tiers;
    const i0 = tierIdxFor(tiers, old);
    const i1 = tierIdxFor(tiers, v);
    const delta = v - old;
    if (!silent) {
      pushToast({
        entry: e,
        title: e.name,
        left: (delta > 0 ? "+" : "") + delta,
        leftColor: delta > 0 ? "#7fe08a" : "#ff7a6b",
        right: (i0 !== i1 ? "→ " : "") + tiers[i1].name,
        rightColor: tiers[i1].color
      });
    }
    e.perks.forEach((p, i) => {
      const key = e.id + ":" + i;
      if (v >= p.value && old < p.value && !s.perks[key]) {
        s.perks[key] = true;
        if (p.switchId > 0) $gameSwitches.setValue(p.switchId, true);
        if (p.commonEvent > 0) $gameTemp.reserveCommonEvent(p.commonEvent);
        if (!silent) {
          pushToast({ entry: e, title: P.txt.perkUnlocked, left: p.text, leftColor: P.accent, right: "" });
        }
      }
    });
    return v;
  };

  const checkUnlocks = () => {
    if (!$gameSystem) return;
    const s = st();
    for (const e of ENTRIES) {
      if (s.locked[e.id]) continue;
      if (!s.discovered[e.id] && conditionMet(e)) s.discovered[e.id] = true;
      if ((s.discovered[e.id] || e.unlockMode === "always") && !s.notified[e.id]) {
        s.notified[e.id] = true;
        if (e.unlockMode !== "always") {
          pushToast({ entry: e, title: P.txt.newEntry, left: e.name, leftColor: P.accent, right: "" });
        }
      }
    }
  };

  const canOpen = () => P.menuSwitch <= 0 || $gameSwitches.value(P.menuSwitch);

  window.Vermilion = window.Vermilion || {};
  const Rep = (Vermilion.Reputation = {
    _lastTab: 0,
    get(id) { const e = findEntry(id); return e ? getValue(e) : 0; },
    set(id, v, silent) { return setValue(id, v, silent); },
    add(id, n, silent) { const e = findEntry(id); return e ? setValue(id, getValue(e) + n, silent) : null; },
    atLeast(id, v) { return Rep.get(id) >= v; },
    tierIndex(id) { const e = findEntry(id); return e ? info(e).index + 1 : 0; },
    tierName(id) { const e = findEntry(id); return e ? info(e).tier.name : ""; },
    discover(id) {
      const e = findEntry(id);
      if (!e) return;
      const s = st();
      delete s.locked[e.id];
      s.discovered[e.id] = true;
    },
    hide(id) {
      const e = findEntry(id);
      if (!e) return;
      const s = st();
      s.locked[e.id] = true;
      delete s.discovered[e.id];
      delete s.notified[e.id];
    },
    isVisible(id) { const e = findEntry(id); return e ? isVisible(e) : false; },
    open() { SceneManager.push(Scene_Reputation); },
    // uso interno
    info, entryState,
    listFor(key) { return ENTRIES.filter((e) => e.category === key && entryState(e) >= 1); },
    knownCount(key) { return ENTRIES.filter((e) => e.category === key && entryState(e) === 2).length; },
    isViewed(e) { return !!st().viewed[e.id]; },
    markViewed(e) { st().viewed[e.id] = true; },
    stateKey(e) { return entryState(e) + ":" + getValue(e); },
    tierNameAt(e, v) { const t = CAT[e.category].tiers; return t[tierIdxFor(t, v)].name; },
    tierColorAt(e, v) { const t = CAT[e.category].tiers; return t[tierIdxFor(t, v)].color; },
    canOpen,
    toasts: toastQueue,
    checkUnlocks
  });

  //===========================================================================
  // Comandos de plugin
  //===========================================================================
  PluginManager.registerCommand(PLUGIN_NAME, "addRep", (a) => {
    Rep.add(a.entryId, toNum(a.amount), toBool(a.silent));
    checkUnlocks();
  });
  PluginManager.registerCommand(PLUGIN_NAME, "setRep", (a) => {
    Rep.set(a.entryId, toNum(a.value), toBool(a.silent));
    checkUnlocks();
  });
  PluginManager.registerCommand(PLUGIN_NAME, "discover", (a) => { Rep.discover(a.entryId); checkUnlocks(); });
  PluginManager.registerCommand(PLUGIN_NAME, "hide", (a) => Rep.hide(a.entryId));
  PluginManager.registerCommand(PLUGIN_NAME, "getRep", (a) => {
    const vv = toNum(a.valueVariable);
    const tv = toNum(a.tierVariable);
    if (vv > 0) $gameVariables.setValue(vv, Rep.get(a.entryId));
    if (tv > 0) $gameVariables.setValue(tv, Rep.tierIndex(a.entryId));
  });
  PluginManager.registerCommand(PLUGIN_NAME, "open", () => Rep.open());

  //===========================================================================
  // Utilidades de dibujo
  //===========================================================================
  const parseColor = (c) => {
    if (typeof c !== "string") return null;
    const s = c.trim();
    let m = /^#([0-9a-f]{6})$/i.exec(s);
    if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    m = /^#([0-9a-f]{3})$/i.exec(s);
    if (m) { const h = m[1]; return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)]; }
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
    if (m) return [+m[1], +m[2], +m[3]];
    return null;
  };
  const rgba = (c, a) => { const p = parseColor(c); return p ? `rgba(${p[0]},${p[1]},${p[2]},${a})` : c; };
  const lighten = (c, t) => {
    const p = parseColor(c);
    return p ? `rgb(${p.map((v) => Math.round(v + (255 - v) * t)).join(",")})` : c;
  };

  const pathRR = (ctx, x, y, w, h, r) => {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  };
  const rr = (bmp, x, y, w, h, r, fill, stroke, lw) => {
    const ctx = bmp.context;
    ctx.save();
    pathRR(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw || 1; ctx.strokeStyle = stroke; ctx.stroke(); }
    ctx.restore();
    bmp._baseTexture.update();
  };
  const circle = (bmp, cx, cy, r, fill, stroke, lw) => {
    const ctx = bmp.context;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw || 1.5; ctx.strokeStyle = stroke; ctx.stroke(); }
    ctx.restore();
    bmp._baseTexture.update();
  };
  const checkMark = (bmp, cx, cy, color) => {
    const ctx = bmp.context;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.lineTo(cx - 1, cy + 3.5);
    ctx.lineTo(cx + 5, cy - 3.5);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
    bmp._baseTexture.update();
  };

  const drawPanel = (bmp, w, h) => {
    const ctx = bmp.context;
    rr(bmp, 1, 1, w - 2, h - 2, 14, P.panel, null);
    ctx.save();
    pathRR(ctx, 1, 1, w - 2, h - 2, 14);
    ctx.clip();
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(255,255,255,0.07)");
    g.addColorStop(0.35, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(0,0,0,0.30)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = rgba(P.accent, 0.9);
    ctx.fillRect(16, 1, Math.min(90, w * 0.3), 2);
    ctx.restore();
    rr(bmp, 1, 1, w - 2, h - 2, 14, null, rgba(P.accent, 0.45), 1.5);
  };

  const styleWindow = (win) => {
    if (!isStyled()) return;
    win.opacity = 0;
    const bmp = new Bitmap(win.width, win.height);
    drawPanel(bmp, win.width, win.height);
    const sp = new Sprite(bmp);
    win.addChildAt(sp, 0);
    win._vrPanel = sp;
  };

  const gauge = (bmp, x, y, w, h, rate, color) => {
    rate = Math.max(0, Math.min(1, rate));
    if (!isStyled()) {
      bmp.fillRect(x, y, w, h, ColorManager.gaugeBackColor());
      bmp.fillRect(x, y, Math.floor(w * rate), h, color);
      return;
    }
    rr(bmp, x, y, w, h, h / 2, "rgba(0,0,0,0.5)", "rgba(255,255,255,0.12)", 1);
    const ctx = bmp.context;
    ctx.save();
    pathRR(ctx, x + 1, y + 1, w - 2, h - 2, (h - 2) / 2);
    ctx.clip();
    const fw = (w - 2) * rate;
    if (fw > 0) {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, lighten(color, 0.3));
      g.addColorStop(1, color);
      ctx.fillStyle = g;
      ctx.fillRect(x + 1, y + 1, fw, h - 2);
    }
    ctx.restore();
    bmp._baseTexture.update();
  };

  const wrap = (win, text, maxW) => {
    const out = [];
    String(text).split("\n").forEach((par) => {
      if (par === "") { out.push(""); return; }
      let line = "";
      par.split(" ").forEach((word) => {
        const test = line ? line + " " + word : word;
        if (win.textWidth(test) <= maxW) { line = test; return; }
        if (line) out.push(line);
        if (win.textWidth(word) > maxW) {
          let seg = "";
          for (const ch of word) {
            if (win.textWidth(seg + ch) > maxW) { out.push(seg); seg = ch; } else seg += ch;
          }
          line = seg;
        } else {
          line = word;
        }
      });
      out.push(line);
    });
    return out;
  };

  // Dibuja el retrato (imagen > icono > inicial) de una entrada.
  const drawEntryImage = (win, e, x, y, size, known) => {
    const bmp = win.contents;
    const styled = isStyled();
    const r = styled ? Math.round(size * 0.22) : 4;
    rr(bmp, x, y, size, size, r, "rgba(0,0,0,0.45)", null);
    let drawn = false;
    if (known && e.image) {
      const b = ImageManager.loadPicture(e.image);
      if (b.isReady()) {
        const side = Math.min(b.width, b.height);
        const sx = (b.width - side) / 2;
        const sy = (b.height - side) * 0.1;
        const ctx = bmp.context;
        ctx.save();
        pathRR(ctx, x, y, size, size, r);
        ctx.clip();
        ctx.drawImage(b._canvas || b._image, sx, sy, side, side, x, y, size, size);
        ctx.restore();
        bmp._baseTexture.update();
        drawn = true;
      } else if (!b._vrListened) {
        b._vrListened = true;
        b.addLoadListener(() => { if (win.contents && win.refresh) win.refresh(); });
      }
    }
    if (!drawn && known && e.icon > 0) {
      const iconSet = ImageManager.loadSystem("IconSet");
      const pw = ImageManager.iconWidth, ph = ImageManager.iconHeight;
      const s = Math.round(size * 0.72);
      bmp.blt(iconSet, (e.icon % 16) * pw, Math.floor(e.icon / 16) * ph, pw, ph,
        x + Math.floor((size - s) / 2), y + Math.floor((size - s) / 2), s, s);
      drawn = true;
    }
    if (!drawn) {
      const ch = known ? String(e.name).charAt(0).toUpperCase() : "?";
      bmp.fontSize = Math.round(size * 0.5);
      bmp.fontBold = true;
      bmp.textColor = known ? rgba(P.accent, 0.95) : "#8d8a99";
      bmp.drawText(ch, x, y, size, size, "center");
      bmp.fontBold = false;
    }
    rr(bmp, x + 0.5, y + 0.5, size - 1, size - 1, r, null, styled ? rgba(P.accent, 0.6) : "rgba(255,255,255,0.35)", 1);
    win.resetFontSettings();
  };

  //===========================================================================
  // Cursor estilizado (sin cursor del windowskin)
  //===========================================================================
  const installStyledCursor = (proto) => {
    const orig = proto.refreshCursor;
    proto.refreshCursor = function () {
      if (!isStyled()) { orig.call(this); return; }
      this.setCursorRect(0, 0, 0, 0);
      const now = this.index();
      const old = this._vrIdx === undefined ? -1 : this._vrIdx;
      if (old !== now) {
        this._vrIdx = now;
        const max = this.maxItems();
        if (this.contents && max > 0) {
          if (old >= 0 && old < max) this.redrawItem(old);
          if (now >= 0 && now < max) this.redrawItem(now);
        }
      }
    };
  };

  //===========================================================================
  // Window_RepTabs
  //===========================================================================
  class Window_RepTabs extends Window_HorzCommand {
    initialize(rect) {
      super.initialize(rect);
      styleWindow(this);
      this.refresh();
      this.deactivate();
    }
    maxCols() { return this._list ? Math.max(1, this._list.length) : 1; }
    makeCommandList() {
      CATEGORIES.forEach((c) => {
        const has = Rep.listFor(c.key).length > 0;
        if (has || !P.hideEmptyTabs) this.addCommand(c.label, c.key);
      });
    }
    drawItem(index) {
      const cmd = this._list[index];
      if (!cmd) return;
      const rect = this.itemRect(index);
      const sel = index === this.index();
      const c = this.contents;
      const n = Rep.knownCount(cmd.symbol);
      if (isStyled()) {
        rr(c, rect.x + 4, rect.y + 3, rect.width - 8, rect.height - 6, 10,
          sel ? rgba(P.accent, 0.32) : "rgba(255,255,255,0.05)",
          sel ? rgba(P.accent, 0.9) : "rgba(255,255,255,0.08)", 1);
        c.textColor = sel ? "#ffffff" : "#a8a5b6";
      } else {
        c.textColor = ColorManager.normalColor();
      }
      c.fontSize = 20;
      c.fontBold = sel;
      c.drawText(`${cmd.name} (${n})`, rect.x, rect.y, rect.width, rect.height, "center");
      this.resetFontSettings();
    }
    update() {
      super.update();
      this.processTabTouch();
    }
    processTabTouch() {
      if (TouchInput.isTriggered() && this.isOpen() && this.visible && this.isTouchedInsideFrame()) {
        const idx = this.hitIndex();
        if (idx >= 0 && idx !== this.index()) {
          SoundManager.playCursor();
          this.select(idx);
        }
      }
    }
  }
  installStyledCursor(Window_RepTabs.prototype);

  //===========================================================================
  // Window_RepList
  //===========================================================================
  class Window_RepList extends Window_Selectable {
    initialize(rect) {
      this._entries = [];
      this._cat = null;
      super.initialize(rect);
      styleWindow(this);
      this.refresh();
    }
    maxItems() { return this._entries.length; }
    itemHeight() { return 64; }
    category() { return this._cat; }
    setCategory(key) {
      if (this._cat === key) return;
      this._cat = key;
      this._entries = key ? Rep.listFor(key) : [];
      this.refresh();
      this.scrollTo(0, 0);
      this.select(this._entries.length > 0 ? 0 : -1);
    }
    currentEntry() { return this._entries[this.index()] || null; }
    cursorLeft() { this.callHandler("tableft"); }
    cursorRight() { this.callHandler("tabright"); }
    activate() {
      super.activate();
      if (isStyled() && this.contents) this.redrawCurrentItem();
    }
    deactivate() {
      super.deactivate();
      if (isStyled() && this.contents) this.redrawCurrentItem();
    }
    refresh() {
      super.refresh();
      if (this.contents && this._entries.length === 0) {
        this.contents.fontSize = 18;
        this.contents.textColor = "#8d8a99";
        this.contents.drawText(P.txt.empty, 0, 24, this.innerWidth, 30, "center");
        this.resetFontSettings();
      }
    }
    drawItem(index) {
      const e = this._entries[index];
      if (!e) return;
      const rect = this.itemRect(index);
      const known = Rep.entryState(e) === 2;
      const sel = index === this.index();
      const c = this.contents;
      if (isStyled()) {
        rr(c, rect.x + 2, rect.y + 3, rect.width - 4, rect.height - 6, 10,
          sel ? rgba(P.accent, this.active ? 0.3 : 0.16) : "rgba(255,255,255,0.045)",
          sel ? rgba(P.accent, 0.85) : "rgba(255,255,255,0.07)", 1);
      }
      const size = 44;
      const ix = rect.x + 10;
      const iy = rect.y + Math.floor((rect.height - size) / 2);
      drawEntryImage(this, e, ix, iy, size, known);
      const tx = ix + size + 12;
      const tw = rect.x + rect.width - tx - 14;
      c.fontSize = 20;
      c.fontBold = true;
      c.textColor = known ? ColorManager.normalColor() : "#8d8a99";
      c.drawText(known ? e.name : P.unknown, tx, rect.y + 6, tw, 26);
      c.fontBold = false;
      c.fontSize = 15;
      if (known) {
        const inf = Rep.info(e);
        c.textColor = inf.tier.color;
        c.drawText(inf.tier.name, tx, rect.y + 31, tw, 20);
        gauge(c, tx, rect.y + rect.height - 17, tw, 6, inf.rate, inf.tier.color);
        if (!Rep.isViewed(e)) c.drawCircle(rect.x + rect.width - 16, rect.y + 16, 5, P.accent);
      } else {
        c.textColor = "#8d8a99";
        c.drawText(P.txt.hint, tx, rect.y + 31, tw, 20);
      }
      this.resetFontSettings();
    }
  }
  installStyledCursor(Window_RepList.prototype);

  //===========================================================================
  // Window_RepDetail
  //===========================================================================
  class Window_RepDetail extends Window_Scrollable {
    initialize(rect) {
      this._entry = null;
      this._stamp = null;
      this._contentH = 0;
      this._onBack = null;
      super.initialize(rect);
      styleWindow(this);
      this.setEntry(null);
    }
    contentsHeight() { return Math.max(this.innerHeight, this._contentH || 0); }
    overallHeight() { return this.contentsHeight(); }
    isWheelScrollEnabled() { return this.isOpen() && this.visible; }
    isTouchScrollEnabled() { return this.isOpen() && this.visible; }
    setBackHandler(fn) { this._onBack = fn; }
    setEntry(e) {
      const stamp = e ? e.id + "|" + Rep.stateKey(e) : "";
      if (stamp === this._stamp) return;
      this._stamp = stamp;
      this._entry = e;
      this.refresh();
      this.scrollTo(0, 0);
    }
    refresh() {
      this._contentH = 0;
      this._contentH = this.render(false);
      this.createContents();
      this.render(true);
    }
    update() {
      super.update();
      if (this.active) this.processKeys();
    }
    processKeys() {
      if (Input.isTriggered("cancel") || Input.isTriggered("ok") || TouchInput.isCancelled()) {
        SoundManager.playCancel();
        this.deactivate();
        if (this._onBack) this._onBack();
        return;
      }
      if (Input.isRepeated("down")) this.smoothScrollBy(0, 48);
      if (Input.isRepeated("up")) this.smoothScrollBy(0, -48);
    }
    render(draw) {
      const c = this.contents;
      const w = this.innerWidth;
      const e = this._entry;
      const font = (size, bold, color) => {
        c.fontSize = size;
        c.fontBold = !!bold;
        c.textColor = color || ColorManager.normalColor();
      };
      const T = (t, x, y, mw, h, al) => { if (draw) c.drawText(t, x, y, mw, h, al || "left"); };
      const gray = "#9a97a8";

      if (!e) {
        font(20, false, "#8d8a99");
        T(P.txt.empty, 0, Math.floor(this.innerHeight / 2) - 20, w, 40, "center");
        this.resetFontSettings();
        return this.innerHeight;
      }

      const known = Rep.entryState(e) === 2;
      const img = 88;
      let y = 4;
      if (draw) drawEntryImage(this, e, 0, y, img, known);
      const x2 = img + 18;
      const tw = w - x2;
      font(28, true, known ? ColorManager.normalColor() : "#8d8a99");
      T(known ? e.name : P.unknown, x2, y + 2, tw, 34);

      if (!known) {
        font(18, false, "#8d8a99");
        wrap(this, P.txt.hint, tw).forEach((l, i) => T(l, x2, y + 42 + i * 24, tw, 24));
        this.resetFontSettings();
        return y + img + 16;
      }

      const inf = Rep.info(e);
      if (e.subtitle) { font(17, false, gray); T(e.subtitle, x2, y + 38, tw, 22); }
      font(21, true, inf.tier.color);
      T(inf.tier.name, x2, y + 60, tw - 70, 28);
      font(16, false, gray);
      T(`${inf.index + 1} / ${inf.count}`, x2, y + 62, tw, 24, "right");
      y += img + 14;

      // Barra de progreso del rango actual
      if (draw) gauge(c, 0, y, w, 24, inf.rate, inf.tier.color);
      font(15, true, "#ffffff");
      T(inf.next ? `${inf.cur} / ${inf.need}` : P.txt.max, 0, y, w, 24, "center");
      y += 24 + 6;

      if (inf.next) {
        font(16, false, gray);
        const label = P.txt.next + ": ";
        T(label, 0, y, w, 22);
        const lw = c.measureTextWidth(label);
        font(16, true, inf.next.color);
        T(inf.next.name, lw, y, w - lw, 22);
        font(16, false, gray);
        T(`${P.txt.remaining} ${inf.need - inf.cur}`, 0, y, w, 22, "right");
      }
      y += 22 + 8;

      // Escalera de rangos
      if (inf.count > 1) {
        if (draw) {
          const gap = 4, n = inf.count, sw = (w - gap * (n - 1)) / n;
          for (let i = 0; i < n; i++) {
            rr(c, i * (sw + gap), y, sw, 6, 3,
              i <= inf.index ? inf.tiers[i].color : "rgba(255,255,255,0.10)", null);
          }
        }
        y += 6 + 4;
        font(13, false, "#8d8a99");
        T(inf.tiers[0].name, 0, y, w / 2, 18);
        T(inf.tiers[inf.count - 1].name, w / 2, y, w / 2, 18, "right");
        y += 18 + 8;
      }

      // Descripción
      if (e.description) {
        if (draw) c.fillRect(0, y, w, 1, "rgba(255,255,255,0.10)");
        y += 12;
        font(18, false, ColorManager.normalColor());
        const lines = wrap(this, e.description, w);
        lines.forEach((l, i) => T(l, 0, y + i * 26, w, 26));
        y += lines.length * 26 + 10;
      }

      // Hitos
      if (e.perks.length > 0) {
        if (draw) c.fillRect(0, y, w, 1, "rgba(255,255,255,0.10)");
        y += 12;
        font(20, true, P.accent);
        T(P.txt.perks, 0, y, w, 28);
        y += 32;
        e.perks.forEach((p) => {
          const reached = inf.value >= p.value;
          const rw = 130;
          const textW = w - 34 - rw - 8;
          font(17, false, reached ? ColorManager.normalColor() : "#8d8a99");
          const lines = wrap(this, p.text, textW);
          const bh = Math.max(26, lines.length * 22 + 4);
          if (draw) {
            if (reached) {
              circle(c, 14, y + 12, 9, rgba(P.accent, 0.95), null);
              checkMark(c, 14, y + 12, "#1a1420");
            } else {
              circle(c, 14, y + 12, 8.5, "rgba(255,255,255,0.05)", "rgba(255,255,255,0.28)", 1.5);
            }
            font(17, false, reached ? ColorManager.normalColor() : "#8d8a99");
            lines.forEach((l, i) => T(l, 34, y + i * 22, textW, 22));
            font(14, true, Rep.tierColorAt(e, p.value));
            T(Rep.tierNameAt(e, p.value), w - rw, y, rw, 22, "right");
          }
          y += bh + 6;
        });
      }

      this.resetFontSettings();
      return y + 6;
    }
  }

  //===========================================================================
  // Window_RepToast (avisos en el mapa)
  //===========================================================================
  class Window_RepToast extends Window_Base {
    initialize() {
      this._cur = null;
      this._t = 0;
      this._dir = 1;
      super.initialize(new Rectangle(0, 0, 360, 84));
      styleWindow(this);
      this.alpha = 0;
      this.visible = false;
    }
    refresh() { if (this._cur) this.drawToast(this._cur); }
    start(t) {
      this._cur = t;
      this._t = 0;
      const m = 14;
      const right = P.toastPos.indexOf("Right") >= 0;
      const bottom = P.toastPos.indexOf("bottom") === 0;
      this._baseX = right ? Graphics.boxWidth - this.width - m : m;
      this.y = bottom ? Graphics.boxHeight - this.height - m : m;
      this._dir = right ? 1 : -1;
      this.drawToast(t);
      this.visible = true;
      if (P.toastSE) AudioManager.playSe({ name: P.toastSE, volume: 80, pitch: 100, pan: 0 });
    }
    update() {
      super.update();
      if (!this._cur) {
        if (toastQueue.length > 0) this.start(toastQueue.shift());
        return;
      }
      this._t++;
      const D = toastQueue.length > 0 ? Math.min(P.toastFrames, 100) : P.toastFrames;
      const a = Math.max(0, Math.min(1, this._t / 16, (D - this._t) / 24));
      this.alpha = a;
      this.x = this._baseX + this._dir * (1 - a) * 40;
      if (this._t >= D) {
        this._cur = null;
        this.visible = false;
        this.alpha = 0;
      }
    }
    drawToast(t) {
      const c = this.contents;
      const w = this.innerWidth;
      const h = this.innerHeight;
      c.clear();
      const size = 44;
      if (t.entry) drawEntryImage(this, t.entry, 0, Math.floor((h - size) / 2), size, true);
      const x = size + 12;
      const tw = w - x;
      c.fontSize = 19;
      c.fontBold = true;
      c.textColor = ColorManager.normalColor();
      c.drawText(t.title, x, 2, tw, 26);
      c.fontBold = false;
      c.fontSize = 17;
      c.textColor = t.leftColor || "#ffffff";
      c.drawText(t.left || "", x, h - 28, t.right ? Math.floor(tw * 0.45) : tw, 24, "left");
      if (t.right) {
        c.fontBold = true;
        c.textColor = t.rightColor || "#ffffff";
        c.drawText(t.right, x, h - 28, tw, 24, "right");
      }
      this.resetFontSettings();
    }
  }

  //===========================================================================
  // Scene_Reputation
  //===========================================================================
  class Scene_Reputation extends Scene_MenuBase {
    create() {
      super.create();
      this.createTitle();
      this.createTabs();
      this.createList();
      this.createDetail();
      this._lastEntry = undefined;
    }
    createBackground() {
      super.createBackground();
      if (!isStyled()) return;
      if (P.bgImage) {
        const s = new Sprite(ImageManager.loadPicture(P.bgImage));
        s.bitmap.addLoadListener(() => {
          const sc = Math.max(Graphics.width / s.bitmap.width, Graphics.height / s.bitmap.height);
          s.scale.set(sc, sc);
          s.x = (Graphics.width - s.bitmap.width * sc) / 2;
          s.y = (Graphics.height - s.bitmap.height * sc) / 2;
        });
        this.addChild(s);
      }
      const bmp = new Bitmap(Graphics.width, Graphics.height);
      const ctx = bmp.context;
      const g = ctx.createLinearGradient(0, 0, 0, Graphics.height);
      g.addColorStop(0, "rgba(10,8,16,0.80)");
      g.addColorStop(1, "rgba(22,10,12,0.90)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, Graphics.width, Graphics.height);
      const glow = ctx.createRadialGradient(Graphics.width / 2, 0, 10, Graphics.width / 2, 0, Graphics.width * 0.7);
      glow.addColorStop(0, rgba(P.accent, 0.22));
      glow.addColorStop(1, rgba(P.accent, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, Graphics.width, Graphics.height);
      bmp._baseTexture.update();
      this.addChild(new Sprite(bmp));
    }
    createTitle() {
      if (!isStyled()) return;
      const h = this.mainAreaTop();
      if (h < 36) return;
      const bmp = new Bitmap(Graphics.boxWidth, h);
      bmp.fontSize = 26;
      bmp.fontBold = true;
      bmp.textColor = P.accent;
      bmp.outlineColor = "rgba(0,0,0,0.7)";
      bmp.outlineWidth = 4;
      bmp.drawText(P.menuName.toUpperCase(), 20, 0, Graphics.boxWidth - 40, h - 4, "left");
      bmp.fillRect(20, h - 6, 60, 2, P.accent);
      const sp = new Sprite(bmp);
      sp.x = (Graphics.width - Graphics.boxWidth) / 2;
      this.addChild(sp);
    }
    margin() { return isStyled() ? 8 : 0; }
    tabsRect() {
      const m = this.margin();
      const h = this.calcWindowHeight(1, true) + (isStyled() ? 6 : 0);
      return new Rectangle(m, this.mainAreaTop(), Graphics.boxWidth - m * 2, h);
    }
    listRect() {
      const m = this.margin();
      const t = this.tabsRect();
      const y = t.y + t.height + m;
      return new Rectangle(m, y, Math.floor(Graphics.boxWidth * 0.38), Graphics.boxHeight - y - m);
    }
    detailRect() {
      const m = this.margin();
      const l = this.listRect();
      const x = l.x + l.width + m;
      return new Rectangle(x, l.y, Graphics.boxWidth - x - m, l.height);
    }
    createTabs() {
      this._tabs = new Window_RepTabs(this.tabsRect());
      const last = Math.min(Rep._lastTab, Math.max(0, this._tabs.maxItems() - 1));
      this._tabs.select(last);
      this.addWindow(this._tabs);
    }
    createList() {
      const w = new Window_RepList(this.listRect());
      w.setHandler("cancel", this.popScene.bind(this));
      w.setHandler("ok", this.onListOk.bind(this));
      w.setHandler("pageup", () => this.changeTab(-1, false));
      w.setHandler("pagedown", () => this.changeTab(1, false));
      w.setHandler("tableft", () => this.changeTab(-1, true));
      w.setHandler("tabright", () => this.changeTab(1, true));
      w.isOkEnabled = () => !!this._detail && this._detail.maxScrollY() > 0;
      this._list = w;
      this.addWindow(w);
      w.setCategory(this._tabs.currentSymbol() || "");
      w.activate();
    }
    createDetail() {
      this._detail = new Window_RepDetail(this.detailRect());
      this._detail.setBackHandler(() => this._list.activate());
      this.addWindow(this._detail);
    }
    changeTab(dir, sound) {
      if (sound) SoundManager.playCursor();
      if (dir > 0) this._tabs.cursorRight(true); else this._tabs.cursorLeft(true);
      this._list.activate();
    }
    onListOk() {
      this._detail.activate();
    }
    update() {
      super.update();
      this.syncSelection();
    }
    syncSelection() {
      const key = this._tabs.currentSymbol() || "";
      if (key !== this._list.category()) {
        this._list.setCategory(key);
        this._lastEntry = undefined;
      }
      Rep._lastTab = Math.max(0, this._tabs.index());
      const e = this._list.currentEntry();
      if (e !== this._lastEntry) {
        this._lastEntry = e;
        this._detail.setEntry(e);
        if (e && Rep.entryState(e) === 2 && !Rep.isViewed(e)) {
          Rep.markViewed(e);
          this._list.redrawCurrentItem();
        }
      }
    }
  }
  window.Scene_Reputation = Scene_Reputation;

  //===========================================================================
  // Integración con el menú principal
  //===========================================================================
  const _addOriginalCommands = Window_MenuCommand.prototype.addOriginalCommands;
  Window_MenuCommand.prototype.addOriginalCommands = function () {
    _addOriginalCommands.call(this);
    if (P.addToMenu && canOpen()) this.addCommand(P.menuName, "vermilionReputation", true);
  };
  const _Scene_Menu_createCommandWindow = Scene_Menu.prototype.createCommandWindow;
  Scene_Menu.prototype.createCommandWindow = function () {
    _Scene_Menu_createCommandWindow.call(this);
    this._commandWindow.setHandler("vermilionReputation", () => SceneManager.push(Scene_Reputation));
  };

  //===========================================================================
  // Mapa: atajo de teclado, avisos y comprobación de desbloqueos
  //===========================================================================
  if (P.hotkey) {
    const code = P.hotkey.toUpperCase().charCodeAt(0);
    if (code && !Input.keyMapper[code]) Input.keyMapper[code] = "vermilionRep";
  }

  const _Scene_Map_createAllWindows = Scene_Map.prototype.createAllWindows;
  Scene_Map.prototype.createAllWindows = function () {
    _Scene_Map_createAllWindows.call(this);
    this._repToast = new Window_RepToast();
    this.addWindow(this._repToast);
  };

  const _Scene_Map_update = Scene_Map.prototype.update;
  Scene_Map.prototype.update = function () {
    _Scene_Map_update.call(this);
    if (Graphics.frameCount % 20 === 0) checkUnlocks();
    if (
      P.hotkey &&
      Input.isTriggered("vermilionRep") &&
      !SceneManager.isSceneChanging() &&
      $gameSystem.isMenuEnabled() &&
      $gamePlayer.canMove() &&
      !$gameMap.isEventRunning() &&
      !$gameMessage.isBusy() &&
      canOpen()
    ) {
      SoundManager.playOk();
      SceneManager.push(Scene_Reputation);
    }
  };
})();
