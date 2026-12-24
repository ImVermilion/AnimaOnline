/*:
 * @target MZ
 * @plugindesc [v40] Creador de personajes (debe ir después de Vermilion_UI)
 * @author Vermilion Games 
 * @orderAfter Vermilion_Visual_Equipment
 *
 * @help
 * Vermilion Character Creation v40
 * Razas, clases y peinados se editan en Vermilion.CC.Data (más abajo).
 * Usa la interfaz de Vermilion_UI, así que debe cargarse después de él.
 *
 * @param showFactions
 * @text Mostrar facciones
 * @desc Si está activado, las razas salen separadas en dos bandos. Desactivado, en una sola lista.
 * @type boolean
 * @default false
 *
 * @param faction1Name
 * @text Nombre del bando 1
 * @default Alianza
 *
 * @param faction2Name
 * @text Nombre del bando 2
 * @default Horda
 *
 * @command startCreation
 * @text Iniciar Creación
 * @desc Inicia la escena.
 */

(() => {
    "use strict";

    if (!window.Vermilion) window.Vermilion = {};
    Vermilion.CC = {};

    // ==============================================================================
    //  DATOS DE CONFIGURACIÓN
    // ==============================================================================
    Vermilion.CC.Data = {
        actorId: 1, 
        creationBgm: { name: "Forge-of-Legends", volume: 50, pitch: 100, pan: 0 },
        genderVarId: 1,
        raceVarId: 2,

        hairColors: [
            { name: "Negro",   id: 1, shadow: [10, 10, 10],   highlight: [60, 60, 60] },
            { name: "Rubio",   id: 2, shadow: [120, 90, 20],  highlight: [240, 220, 100] },
            { name: "Rojo",    id: 3, shadow: [48, 43, 88],   highlight: [148, 0, 0] },
            { name: "Castaño", id: 4, shadow: [50, 30, 10],   highlight: [130, 90, 60] },
            { name: "Blanco",  id: 5, shadow: [120, 120, 130],highlight: [220, 220, 220] },
            { name: "Verde",   id: 6, shadow: [10, 60, 10],   highlight: [50, 200, 50] },
            { name: "Azul",    id: 7, shadow: [10, 10, 80],   highlight: [50, 80, 255] },
            { name: "Rosa",    id: 8, shadow: [120, 40, 60],  highlight: [255, 140, 170] }
        ],

        factions: {
            alliance: ["human", "elvemir", "dimidian"],
            horde: ["gouvlard", "siverett"]
        },

        races: {
            human: {
                name: "Humano", iconIndex: 1, background: "HumanBG", spawn: { mapId: 2, x: 37, y: 29 }, scale: [1.0, 1.0], allowedClasses: [1, 2, 3, 4, 5, 6, 7, 8], allowedHairColors: [0, 1, 2, 3, 4], 
                male: { skin: [ { name: "Palido", file: "Base_Humano", index: 0}, { name: "Clara", file: "Base_Humano",index: 1 }, { name: "Bronceada", file: "Base_Humano", index: 2 }, { name: "Oscura", file: "Base_Humano", index: 3 } ], hair: [ { name: "Corto", file: "Pelo1", itemId: 100 }, { name: "Hacia Atrás", file: "Pelo2", itemId: 101 }, { name: "Flequillo", file: "Pelo3", itemId: 102 }, { name: "Largo", file: "Pelo4", itemId: 103 }, { name: "Greñas", file: "Pelo5", itemId: 114 }, { name: "Cresta", file: "Pelo6", itemId: 115 }, { name: "Con puntas", file: "Pelo7", itemId: 116 }, { name: "Coleta", file: "Pelo9", itemId: 118 }, { name: "Rapado", file: "", itemId: 0 } ], beard: [ { name: "Afeitado", file: "", itemId: 0 }, { name: "Poblada", file: "Barba1", itemId: 150 }, { name: "Base", file: "Barba2", itemId: 151 }, { name: "Bigote 1", file: "Barba3", itemId: 152 }, { name: "Bigote 2", file: "Barba4", itemId: 153 }, { name: "Recortada", file: "Barba5", itemId: 154 }, { name: "Perilla", file: "Barba6", itemId: 155 } ] },
                female: { skin: [ { name: "Palido", file: "Base_Humano", index: 4}, { name: "Clara", file: "Base_Humano",index: 5 }, { name: "Bronceada", file: "Base_Humano", index: 6 }, { name: "Oscura", file: "Base_Humano", index: 7 } ], hair: [ { name: "Largo", file: "Pelo1M", itemId: 104 }, { name: "Coleta lado", file: "Pelo2M", itemId: 105 }, { name: "Moño", file: "Pelo3M", itemId: 106 }, { name: "Corto", file: "Pelo4M", itemId: 107 }, { name: "Coleta corta", file: "Pelo5M", itemId: 108 }, { name: "Coletas", file: "Pelo6M", itemId: 109 }, { name: "Coletas 2", file: "Pelo7M", itemId: 110 }, { name: "Coleta larga", file: "Pelo8M", itemId: 111 }, { name: "Coleta larga 2", file: "Pelo9M", itemId: 112 }, { name: "Corto 2", file: "Pelo10M", itemId: 113 }, { name: "Rapado", file: "", itemId: 0 }, ], beard: [] }
            },
            dimidian: {
                name: "Mediano", iconIndex: 1, background: "DimidianBG", spawn: { mapId: 6, x: 26, y: 21 }, scale: [0.85, 0.85], allowedClasses: [1, 2, 3, 4, 5, 6, 7, 8],
                male: { skin: [ { name: "Palido", file: "Base_Dimidian", index: 0}, { name: "Clara", file: "Base_Dimidian",index: 1 }, { name: "Bronceada", file: "Base_Dimidian", index: 2 }, { name: "Oscura", file: "Base_Dimidian", index: 3 } ], hair: [ { name: "Corto", file: "Pelo1", itemId: 100 }, { name: "Hacia Atrás", file: "Pelo2", itemId: 101 }, { name: "Flequillo", file: "Pelo3", itemId: 102 }, { name: "Largo", file: "Pelo4", itemId: 103 }, { name: "Greñas", file: "Pelo5", itemId: 114 }, { name: "Cresta", file: "Pelo6", itemId: 115 }, { name: "Con puntas", file: "Pelo7", itemId: 116 }, { name: "Coleta", file: "Pelo9", itemId: 118 }, { name: "Rapado", file: "", itemId: 0 } ], beard: [ { name: "Afeitado", file: "", itemId: 0 }, { name: "Poblada", file: "Barba1", itemId: 150 }, { name: "Perilla", file: "Barba6", itemId: 155 } ] },
                female: { skin: [ { name: "Palido", file: "Base_Dimidian", index: 4}, { name: "Clara", file: "Base_Dimidian",index: 5 }, { name: "Bronceada", file: "Base_Dimidian", index: 6 }, { name: "Oscura", file: "Base_Dimidian", index: 7 } ], hair: [ { name: "Largo", file: "Pelo1M", itemId: 104 }, { name: "Coleta lado", file: "Pelo2M", itemId: 105 }, { name: "Moño", file: "Pelo3M", itemId: 106 }, { name: "Corto", file: "Pelo4M", itemId: 107 }, { name: "Coleta corta", file: "Pelo5M", itemId: 108 }, { name: "Coletas", file: "Pelo6M", itemId: 109 }, { name: "Coletas 2", file: "Pelo7M", itemId: 110 }, { name: "Coleta larga", file: "Pelo8M", itemId: 111 }, { name: "Coleta larga 2", file: "Pelo9M", itemId: 112 }, { name: "Corto 2", file: "Pelo10M", itemId: 113 }, { name: "Rapado", file: "", itemId: 0 }, ], beard: [] }
            },
            elvemir: { 
                name: "Elvemir", iconIndex: 2, background: "ElvemirBG", spawn: { mapId: 3, x: 26, y: 21 }, scale: [1.0, 1.15], allowedClasses: [1, 2, 3, 4, 5, 6, 7, 8], allowedHairColors: [4, 5, 6, 7], 
                male: { skin: [ { name: "Clara", file: "Base_Elvemir", index: 0}, { name: "Azulada", file: "Base_Elvemir",index: 1 }, { name: "Morada", file: "Base_Elvemir", index: 2 }, { name: "Rosa", file: "Base_Elvemir", index: 3 } ], hair: [ { name: "Corto", file: "Pelo2", itemId: 101 }, { name: "Flequillo", file: "Pelo3", itemId: 102 }, { name: "Largo", file: "Pelo4", itemId: 103 }, { name: "Muy largo", file: "Pelo8", itemId: 117 }, { name: "Coleta", file: "Pelo9", itemId: 118 }, { name: "Rapado", file: "", itemId: 0 } ], beard: [] }, 
                female: { skin: [ { name: "Clara", file: "Base_Elvemir", index: 4}, { name: "Azulada", file: "Base_Elvemir",index: 5 }, { name: "Morada", file: "Base_Elvemir", index: 6 }, { name: "Rosa", file: "Base_Elvemir", index: 7 } ], hair: [ { name: "Largo", file: "Pelo1M", itemId: 104 }, { name: "Coleta lado", file: "Pelo2M", itemId: 105 }, { name: "Moño", file: "Pelo3M", itemId: 106 }, { name: "Corto", file: "Pelo4MB", itemId: 120 }, { name: "Coleta corta", file: "Pelo5M", itemId: 108 }, { name: "Coletas", file: "Pelo6M", itemId: 109 }, { name: "Coletas 2", file: "Pelo7MB", itemId: 123 }, { name: "Coleta larga", file: "Pelo8M", itemId: 111 }, { name: "Coleta larga 2", file: "Pelo9M", itemId: 112 }, { name: "Corto 2", file: "Pelo10M", itemId: 113 }, { name: "Rapado", file: "", itemId: 0 }, ], beard: [] }
            },
            gouvlard: {
                name: "Gouvlard", iconIndex: 3, background: "GouvlardBG", spawn: { mapId: 5, x: 26, y: 21 }, scale: [0.8, 0.7], allowedClasses: [1, 2, 3, 4, 5, 6, 7, 8],
                male: { skin: [{ name: "Verde", file: "Base_Gouvlard", index: 0}, { name: "Oscurecida", file: "Base_Gouvlard",index: 1 }, { name: "Azulada", file: "Base_Gouvlard", index: 2 }, { name: "Amarillenta", file: "Base_Gouvlard", index: 3 }], hair: [ { name: "Corto", file: "Pelo1", itemId: 100 }, { name: "Hacia Atrás", file: "Pelo2", itemId: 101 }, { name: "Flequillo", file: "Pelo3", itemId: 102 }, { name: "Largo", file: "Pelo4", itemId: 103 }, { name: "Greñas", file: "Pelo5", itemId: 114 }, { name: "Cresta", file: "Pelo6", itemId: 115 }, { name: "Con puntas", file: "Pelo7", itemId: 116 }, { name: "Coleta", file: "Pelo9", itemId: 118 }, { name: "Rapado", file: "", itemId: 0 } ], beard: [ { name: "Afeitado", file: "", itemId: 0 }, { name: "Poblada", file: "Barba1", itemId: 150 }, { name: "Perilla", file: "Barba6", itemId: 155 } ] },
                female: { skin: [{ name: "Verde", file: "Base_Gouvlard", index: 4}, { name: "Oscurecida", file: "Base_Gouvlard",index: 5 }, { name: "Azulada", file: "Base_Gouvlard", index: 6 }, { name: "Amarillenta", file: "Base_Gouvlard", index: 7 }], hair: [ { name: "Largo", file: "Pelo1M", itemId: 104 }, { name: "Coleta lado", file: "Pelo2M", itemId: 105 }, { name: "Moño", file: "Pelo3M", itemId: 106 }, { name: "Corto", file: "Pelo4MB", itemId: 120 }, { name: "Coleta corta", file: "Pelo5M", itemId: 108 }, { name: "Coletas", file: "Pelo6M", itemId: 109 }, { name: "Coletas 2", file: "Pelo7MB", itemId: 123 }, { name: "Coleta larga", file: "Pelo8M", itemId: 111 }, { name: "Coleta larga 2", file: "Pelo9M", itemId: 112 }, { name: "Corto 2", file: "Pelo10M", itemId: 113 }, { name: "Rapado", file: "", itemId: 0 }, ], beard: [] }
            },
            siverett: {
                name: "Siverett", iconIndex: 4, background: "SiverettBG", spawn: { mapId: 4, x: 26, y: 21 }, scale: [1.0, 1.0], allowedClasses: [1, 2, 3, 4, 5, 6, 7, 8], allowedHairColors: [0, 1, 2, 3, 4],
                male: { skin: [{ name: "Palido", file: "Base_Siverett", index:0 }], hair: [ { name: "Corto", file: "Pelo1", itemId: 100 }, { name: "Hacia Atrás", file: "Pelo2", itemId: 101 }, { name: "Flequillo", file: "Pelo3", itemId: 102 }, { name: "Largo", file: "Pelo4", itemId: 103 }, { name: "Greñas", file: "Pelo5", itemId: 114 }, { name: "Cresta", file: "Pelo6", itemId: 115 }, { name: "Con puntas", file: "Pelo7", itemId: 116 }, { name: "Coleta", file: "Pelo9", itemId: 118 }, { name: "Rapado", file: "", itemId: 0 } ], beard: [] }, 
                female: { skin: [{ name: "Palido", file: "Base_Siverett", index: 4 }], hair: [ { name: "Largo", file: "Pelo1M", itemId: 104 }, { name: "Coleta lado", file: "Pelo2M", itemId: 105 }, { name: "Moño", file: "Pelo3M", itemId: 106 }, { name: "Corto", file: "Pelo4M", itemId: 107 }, { name: "Coleta corta", file: "Pelo5M", itemId: 108 }, { name: "Coletas", file: "Pelo6M", itemId: 109 }, { name: "Coletas 2", file: "Pelo7M", itemId: 110 }, { name: "Coleta larga", file: "Pelo8M", itemId: 111 }, { name: "Coleta larga 2", file: "Pelo9M", itemId: 112 }, { name: "Corto 2", file: "Pelo10M", itemId: 113 }, { name: "Rapado", file: "", itemId: 0 }, ], beard: [] }
            }
            
        },
        classesInfo: {
            1: { name: "Guerrero", iconIndex: 76, previewArmorFile: "Armadura2" }, 
            2: { name: "Arcanista", iconIndex: 79, previewArmorFile: "Ropa_Roja" },    
            3: { name: "Pícaro", iconIndex: 77, previewArmorFile: "Ropa_Verde" }, 
            4: { name: "Cazador", iconIndex: 80, previewArmorFile: "Ropa_Marinero" },
            5: { name: "Paladin", iconIndex: 80, previewArmorFile: "Ropa_Marinero" },
            6: { name: "Sacerdote", iconIndex: 80, previewArmorFile: "Ropa_Marinero" },
            7: { name: "Brujo", iconIndex: 80, previewArmorFile: "Ropa_Marinero" },
            8: { name: "Monje", iconIndex: 80, previewArmorFile: "Ropa_Marinero" }
        }
    };

    if (Vermilion.Core) {
        const normalizeColor = (rgb) => [rgb[0]/255, rgb[1]/255, rgb[2]/255];
        Vermilion.Core.hairColorMap = {}; 
        Vermilion.CC.Data.hairColors.forEach(c => {
            Vermilion.Core.hairColorMap[c.id] = { shadow: normalizeColor(c.shadow), highlight: normalizeColor(c.highlight) };
        });
        Vermilion.Core.getActiveHairColorSwitch = function() {
            if (Vermilion.CC && Vermilion.CC.Temp && Vermilion.CC.Temp.active) {
                const d = Vermilion.CC.Temp.data;
                const colData = Vermilion.CC.Data.hairColors[d.colorIndex];
                return colData ? colData.id : 1;
            }
            const leader = $gameParty.leader();
            if (leader && leader._hairColorId) return leader._hairColorId;
            for (const id in Vermilion.Core.hairColorMap) { if ($gameSwitches.value(Number(id))) return Number(id); }
            return 1;
        };
    }

    Vermilion.CC.Temp = {
        active: false,
        data: { name: "Heroe", raceId: "human", gender: 0, classId: 1, skinIndex: 0, hairIndex: 0, beardIndex: 0, colorIndex: 0, showArmor: true, extras: {} },
        _lastStateStr: "",
        _cachedEquips: null,
        _updateIdCounter: 9000,
        
        currentRace: function() { return Vermilion.CC.Data.races[this.data.raceId] || Vermilion.CC.Data.races["human"]; },
        currentOptions: function() { const race = this.currentRace(); return this.data.gender === 0 ? race.male : race.female; },
        
        getFakeEquips: function() {
            try {
                // OPTIMIZACIÓN Y FIX: Verificamos si realmente hubo un cambio de apariencia.
                const currentState = JSON.stringify(this.data);
                if (this._lastStateStr === currentState && this._cachedEquips) {
                    return this._cachedEquips;
                }
                
                this._lastStateStr = currentState;
                // Incrementamos agresivamente el bloque de IDs para que el Visual Equipment se entere del cambio.
                this._updateIdCounter += 10; 
                
                const d = this.data; 
                const opts = this.currentOptions(); 
                const hairColors = Vermilion.CC.Data.hairColors; 
                const rawColor = hairColors[d.colorIndex] || hairColors[0]; 
                const fakeItems = [];
                let currentId = this._updateIdCounter;
                
                const createFake = (file, type, applyColor, forceIndex = null) => {
                    if (!file) return null;
                    const itemMeta = { "equipment image": file, "DisplayId": type };
                    let note = `<equipment image: ${file}>\n<DisplayId: ${type}>`;
                    if (applyColor && rawColor) { 
                        note += `\n<ColorId: ${rawColor.id}>\n<Colorable: true>`; 
                        itemMeta["ColorId"] = String(rawColor.id); 
                        itemMeta["Colorable"] = "true"; 
                    }
                    if (forceIndex !== null) { 
                        note += `\n<index: ${forceIndex}>`; 
                        itemMeta["index"] = String(forceIndex); 
                    }
                    
                    const item = { 
                        id: currentId++, 
                        name: "PreviewItem", 
                        traits: [], 
                        params: [0, 0, 0, 0, 0, 0, 0, 0], 
                        note: note, 
                        meta: itemMeta, 
                        etypeId: 2, 
                        index: forceIndex !== null ? forceIndex : 0 
                    };
                    return item;
                };
                
                if (opts.hair && opts.hair[d.hairIndex]) fakeItems.push(createFake(opts.hair[d.hairIndex].file, "hair", true));
                if (opts.beard && opts.beard[d.beardIndex]) fakeItems.push(createFake(opts.beard[d.beardIndex].file, "hair", true));
                if (opts.extras) {
                    opts.extras.forEach(extraCat => {
                        const selIdx = d.extras[extraCat.id] || 0; 
                        const option = extraCat.options[selIdx];
                        if (option && option.file && option.file !== "") {
                            let skinIdx = 0;
                            if (extraCat.matchSkin) { 
                                const currentSkin = opts.skin[d.skinIndex]; 
                                if (currentSkin && typeof currentSkin.index === 'number') { skinIdx = currentSkin.index; } 
                            }
                            const extraFake = createFake(option.file, "head", false, skinIdx);
                            if (extraFake) fakeItems.push(extraFake);
                        }
                    });
                }
                
                if (d.showArmor) {
                    const classInfo = Vermilion.CC.Data.classesInfo[d.classId];
                    if (classInfo && classInfo.previewArmorFile) { 
                        // LLAMADA CON matchSkin = true
                        const skin = opts.skin[d.skinIndex];
fakeItems.push(createFake(classInfo.previewArmorFile, "body", false));
                    }
                }
                
                this._cachedEquips = fakeItems;
                return fakeItems;
                
            } catch (e) { 
                console.error("CC Error:", e); 
                return []; 
            }
        }
    };

    const _Game_Actor_equips = Game_Actor.prototype.equips;
    Game_Actor.prototype.equips = function() {
        if (Vermilion.CC.Temp.active && this.actorId() === Vermilion.CC.Data.actorId) { return Vermilion.CC.Temp.getFakeEquips(); }
        return _Game_Actor_equips.call(this);
    };

    // ==============================================================================
    //  INTERFAZ (DOM, mismo estilo que el selector de personajes)
    // ==============================================================================
    const style = document.createElement("style");
    style.textContent = `
    .vm-cc{position:absolute;top:0;left:0;right:0;bottom:0}
    .vm-cc>*{position:absolute;pointer-events:auto}
    .vm-cc-panel{top:2vh;bottom:2vh;width:clamp(240px,26vw,350px);display:flex;flex-direction:column;
      background:linear-gradient(#17131cee,#0a090dee);border:1px solid #8a6d3b;border-radius:10px;box-shadow:0 10px 40px #000c}
    .vm-cc-left{left:1.5vw} .vm-cc-right{right:1.5vw}
    .vm-cc-title{padding:1.4vh 14px;font:600 clamp(15px,2.6vh,22px) Georgia,serif;color:#ffd36b;border-bottom:1px solid #5c4a2a}
    .vm-cc-scroll{flex:1;overflow:auto;padding:0 12px 10px}
    .vm-cc-label{margin:1.4vh 0 .6vh;color:#a99a78;font-size:12px;letter-spacing:.08em;text-transform:uppercase}
    .vm-cc-grid{display:grid;grid-template-columns:repeat(var(--c,2),1fr);grid-gap:6px}
    .vm-cc-chip{display:flex;align-items:center;justify-content:center;gap:6px;padding:.8vh 6px;cursor:pointer;
      border:1px solid #ffffff1c;border-radius:8px;background:#ffffff08;font-size:clamp(12px,2vh,15px)}
    .vm-cc-chip:hover{border-color:#8a6d3b}
    .vm-cc-chip.vm-active{border-color:#ffd36b;background:#ffd36b1f;box-shadow:0 0 10px #ffd36b40}
    .vm-cc-chip canvas{width:clamp(20px,3.6vh,32px);height:clamp(20px,3.6vh,32px)}
    .vm-cc-stat{display:flex;align-items:center;gap:8px;font-size:12px;margin:2px 0}
    .vm-cc-stat span{width:84px;color:#a99a78}
    .vm-cc-stat i{flex:1;height:6px;border-radius:3px;background:#ffffff14;overflow:hidden}
    .vm-cc-stat i b{display:block;height:6px;background:linear-gradient(90deg,#8a6d3b,#ffd36b)}
    .vm-cc-opt{display:flex;align-items:center;gap:6px;margin-bottom:6px}
    .vm-cc-opt>div{flex:1;text-align:center;line-height:1.2;font-size:clamp(12px,2vh,15px)}
    .vm-cc-opt small{display:block;color:#a99a78;font-size:11px}
    .vm-cc-colors{display:flex;flex-wrap:wrap;gap:8px}
    .vm-cc-color{width:clamp(22px,3.6vh,30px);height:clamp(22px,3.6vh,30px);border-radius:50%;border:2px solid #0008;cursor:pointer}
    .vm-cc-color.vm-active{border-color:#ffd36b;box-shadow:0 0 10px #ffd36b}
    .vm-cc-foot{padding:10px 12px;border-top:1px solid #5c4a2a}
    .vm-cc-foot input{width:100%;box-sizing:border-box;text-align:center;font-size:18px;padding:8px;margin-bottom:8px;
      background:#000b;color:#fff;border:1px solid #5c4a2a;border-radius:6px;outline:none}
    .vm-cc-foot input:focus{border-color:#ffd36b}
    .vm-cc .vm-main{width:100%;background:linear-gradient(#2f8f22,#145012);color:#fff;font-size:clamp(14px,2.4vh,19px);padding:1.2vh}
    .vm-cc-bar{left:clamp(250px,28vw,370px);right:clamp(250px,28vw,370px);bottom:3vh;display:flex;justify-content:center;flex-wrap:wrap;gap:10px}
    .vm-cc-bar .vm-btn{font-size:clamp(13px,2.2vh,17px);padding:1vh 16px}`;
    document.head.appendChild(style);

    const CC = () => Vermilion.CC.Data;
    const temp = () => Vermilion.CC.Temp;
    const pickOne = list => list[Math.floor(Math.random() * list.length)];
    const randomIndex = list => (list && list.length ? Math.floor(Math.random() * list.length) : 0);
    const colorsOf = race => race.allowedHairColors || CC().hairColors.map((_, i) => i);
    const params = PluginManager.parameters("Vermilion_CharacterCreation");
    const SHOW_FACTIONS = params.showFactions === "true";
    const FACTIONS = [params.faction1Name || "Alianza", params.faction2Name || "Horda"];
    const factionOf = id => FACTIONS[CC().factions.alliance.includes(id) ? 0 : 1];
    // Arma con la que empieza cada clase
    const START_WEAPON = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 2, 7: 2, 8: 7 };

    function randomName(gender) {
        const a = ["Al", "Bre", "Cae", "Dar", "El", "Fen", "Gal", "Ith", "Kor", "Lun", "Mor", "Ner", "Or", "Syl", "Tha", "Vel"];
        const b = ["a", "e", "i", "o", "an", "en", "or", "il"];
        const c = gender ? ["ra", "lia", "nna", "wyn", "sa", "ris", "th"] : ["n", "r", "dor", "mir", "ric", "th", "gar"];
        return (pickOne(a) + pickOne(b) + pickOne(c)).replace(/(.)\1\1+/g, "$1$1").slice(0, 12);
    }

    class Scene_WoWCreation extends Scene_MenuBase {
        create() {
            super.create();
            const bgm = CC().creationBgm;
            if (bgm) AudioManager.playBgm(typeof bgm === "string" ? { name: bgm, volume: 90, pitch: 100, pan: 0 } : bgm);
            $gamePlayer.setDirection(2);
            $gamePlayer.setTransparent(false);
            $gamePlayer.setStepAnime(true);
            this.createCharacterSprite();
            this.createInterface();
            this.onUserChange();
        }

        // La escena dibuja su propio fondo y no usa el botón de volver del motor
        createBackground() {
            this._backgroundSprite = new Sprite();
            this._backgroundSprite.anchor.set(0.5);
            this._backgroundSprite.x = Graphics.width / 2;
            this._backgroundSprite.y = Graphics.height / 2;
            this.addChild(this._backgroundSprite);
        }
        createButtons() {}

        updateBackground() {
            const name = temp().currentRace().background;
            const bitmap = name ? ImageManager.loadPicture(name) : SceneManager.backgroundBitmap();
            if (this._backgroundSprite.bitmap === bitmap) return;
            this._backgroundSprite.bitmap = bitmap;
            bitmap.addLoadListener(() => {
                if (this._backgroundSprite.bitmap !== bitmap) return;
                const s = Math.max(Graphics.width / bitmap.width, Graphics.height / bitmap.height);
                this._backgroundSprite.scale.set(s, s);
            });
        }

        createCharacterSprite() {
            const x = () => Graphics.width / 2, y = () => Math.round(Graphics.height * 0.7);
            const shadow = new Sprite(new Bitmap(240, 60));
            const ctx = shadow.bitmap.context;
            const glow = ctx.createRadialGradient(120, 120, 10, 120, 120, 120);
            glow.addColorStop(0, "rgba(0,0,0,0.65)");
            glow.addColorStop(1, "rgba(0,0,0,0)");
            ctx.save();
            ctx.scale(1, 0.25);
            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, 240, 240);
            ctx.restore();
            shadow.anchor.set(0.5);
            shadow.x = x();
            shadow.y = y() - 4;
            this.addChild(shadow);

            const sprite = this._actorSprite = new Sprite_Character($gamePlayer);
            sprite.updateOther = function() {
                Sprite_Character.prototype.updateOther.call(this);
                const race = temp().currentRace().scale || [1, 1];
                const base = (Graphics.height / 720) * 3.4;
                this.scale.x = base * race[0];
                this.scale.y = base * race[1];
            };
            const updateBitmap = sprite.updateBitmap;
            sprite.updateBitmap = function() {
                updateBitmap.call(this);
                if (this.bitmap) this.bitmap.smooth = false;
            };
            sprite.updatePosition = function() { this.x = x(); this.y = y(); this.z = 1; };
            this.addChild(sprite);
        }

        createInterface() {
            const { h, btn } = Vermilion.ui;
            this._races = h("div", { cls: "vm-cc-scroll" });
            this._looks = h("div", { cls: "vm-cc-scroll" });
            this._name = h("input", { maxLength: 12, placeholder: "Nombre del personaje", spellcheck: false,
                oninput: () => { temp().data.name = this._name.value; },
                onkeydown: e => { if (e.key === "Enter") this.onFinish(); } });
            const create = btn("Crear personaje", () => this.onFinish(), { cls: "vm-btn vm-main" });
            this._dom = h("div", { cls: "vm-cc" },
                h("div", { cls: "vm-cc-panel vm-cc-left" }, h("div", { cls: "vm-cc-title" }, "Crea tu héroe"), this._races),
                h("div", { cls: "vm-cc-panel vm-cc-right" }, h("div", { cls: "vm-cc-title" }, "Apariencia"), this._looks,
                    h("div", { cls: "vm-cc-foot" }, this._name, create)),
                h("div", { cls: "vm-cc-bar" },
                    btn("← Volver", () => this.onBack()),
                    btn("⟲", () => $gamePlayer.turnRight90(), { title: "Girar" }),
                    btn("⟳", () => $gamePlayer.turnLeft90(), { title: "Girar" }),
                    btn("🎲 Aleatorio", () => this.onRandom())));
            Vermilion.ui.root.appendChild(this._dom);
        }

        update() {
            super.update();
            $gamePlayer.updateAnimation();
        }

        terminate() {
            super.terminate();
            if (this._dom) this._dom.remove();
            this._dom = null;
            $gamePlayer.setStepAnime(false);
        }

        chip(label, active, onclick, iconIndex) {
            const { h, icon } = Vermilion.ui;
            return h("div", { cls: "vm-cc-chip" + (active ? " vm-active" : ""), onclick: () => { SoundManager.playCursor(); onclick(); } },
                iconIndex ? icon(iconIndex) : null, label);
        }

        renderRaces() {
            const { h } = Vermilion.ui;
            const d = temp().data, race = temp().currentRace();
            const label = text => h("div", { cls: "vm-cc-label" }, text);
            const faction = (title, ids) => [label(title), h("div", { cls: "vm-cc-grid" },
                ids.map(id => this.chip(CC().races[id].name, d.raceId === id, () => this.onRaceSelect(id))))];

            const params = id => ($dataClasses[id] ? $dataClasses[id].params.map(p => p[1]) : []);
            const stats = params(d.classId).map((value, i) => {
                const best = Math.max(1, ...race.allowedClasses.map(c => params(c)[i] || 0));
                return h("div", { cls: "vm-cc-stat" }, h("span", null, TextManager.param(i)),
                    h("i", null, h("b", { css: `width:${Math.round(value / best * 100)}%` })));
            });

            this._races.textContent = "";
            this._races.append(...[
                ...(SHOW_FACTIONS
                    ? [...faction(FACTIONS[0], CC().factions.alliance), ...faction(FACTIONS[1], CC().factions.horde)]
                    : faction("Raza", [...CC().factions.alliance, ...CC().factions.horde])),
                label("Género"),
                h("div", { cls: "vm-cc-grid" },
                    this.chip("♂ Hombre", d.gender === 0, () => this.onGenderSelect(0)),
                    this.chip("♀ Mujer", d.gender === 1, () => this.onGenderSelect(1))),
                label("Clase"),
                h("div", { cls: "vm-cc-grid" }, race.allowedClasses.filter(c => CC().classesInfo[c]).map(c =>
                    this.chip(CC().classesInfo[c].name, d.classId === c, () => this.onClassSelect(c), CC().classesInfo[c].iconIndex))),
                label([race.name, CC().classesInfo[d.classId].name, SHOW_FACTIONS ? factionOf(d.raceId) : ""].filter(Boolean).join(" · ")),
                ...stats
            ]);
        }

        renderLooks() {
            const { h, btn } = Vermilion.ui;
            const d = temp().data, opts = temp().currentOptions(), race = temp().currentRace();
            const rows = [h("div", { cls: "vm-cc-label" }, "Rasgos")];
            const selector = (title, list, index, set) => {
                if (!list || !list.length) return;
                const step = dir => { set((index + dir + list.length) % list.length); this.onUserChange(); };
                rows.push(h("div", { cls: "vm-cc-opt" }, btn("‹", () => step(-1)),
                    h("div", null, h("small", null, `${title} ${index + 1}/${list.length}`), (list[index] || list[0]).name),
                    btn("›", () => step(1))));
            };
            selector("Piel", opts.skin, d.skinIndex, i => { d.skinIndex = i; });
            selector("Peinado", opts.hair, d.hairIndex, i => { d.hairIndex = i; });
            selector("Barba", opts.beard, d.beardIndex, i => { d.beardIndex = i; });
            (opts.extras || []).forEach(x => selector(x.label.replace(":", ""), x.options, d.extras[x.id] || 0, i => { d.extras[x.id] = i; }));
            rows.push(h("div", { cls: "vm-cc-label" }, `Color de pelo: ${CC().hairColors[d.colorIndex].name}`),
                h("div", { cls: "vm-cc-colors" }, colorsOf(race).map(i => h("div", {
                    cls: "vm-cc-color" + (d.colorIndex === i ? " vm-active" : ""),
                    title: CC().hairColors[i].name,
                    css: `background:linear-gradient(135deg,rgb(${CC().hairColors[i].highlight}),rgb(${CC().hairColors[i].shadow}))`,
                    onclick: () => { SoundManager.playCursor(); d.colorIndex = i; this.onUserChange(); }
                }))),
                h("div", { cls: "vm-cc-label" }, "Vista previa"),
                h("div", { cls: "vm-cc-grid" }, this.chip(d.showArmor ? "✔ Con armadura" : "Sin armadura", d.showArmor,
                    () => { d.showArmor = !d.showArmor; this.onUserChange(); })));
            const top = this._looks.scrollTop;
            this._looks.textContent = "";
            this._looks.append(...rows);
            this._looks.scrollTop = top;
        }

        onRaceSelect(id) {
            const d = temp().data;
            if (d.raceId === id) return;
            const race = CC().races[id];
            d.raceId = id;
            if (!race.allowedClasses.includes(d.classId)) d.classId = race.allowedClasses[0];
            d.skinIndex = d.hairIndex = d.beardIndex = 0;
            d.extras = {};
            if (!colorsOf(race).includes(d.colorIndex)) d.colorIndex = colorsOf(race)[0];
            this.onUserChange();
        }

        onClassSelect(id) {
            temp().data.classId = id;
            this.onUserChange();
        }

        onGenderSelect(g) {
            const d = temp().data;
            if (d.gender === g) return;
            d.gender = g;
            d.skinIndex = d.hairIndex = d.beardIndex = 0;
            d.extras = {};
            this.onUserChange();
        }

        onRandom() {
            const d = temp().data;
            d.gender = Math.random() < 0.5 ? 0 : 1;
            const opts = temp().currentOptions(), race = temp().currentRace();
            d.skinIndex = randomIndex(opts.skin);
            d.hairIndex = randomIndex(opts.hair);
            d.beardIndex = randomIndex(opts.beard);
            (opts.extras || []).forEach(x => { d.extras[x.id] = randomIndex(x.options); });
            d.colorIndex = pickOne(colorsOf(race));
            if (!this._name.value.trim() || this._name.value === this._lastRandom) {
                d.name = this._lastRandom = this._name.value = randomName(d.gender);
            }
            this.onUserChange();
        }

        onBack() {
            temp().active = false;
            SceneManager.goto(Scene_Title);
        }

        onUserChange() {
            const d = temp().data, race = temp().currentRace(), opts = temp().currentOptions();
            const actor = $gameParty.leader();
            let file = d.gender === 0 ? race.baseMale : race.baseFemale, index = 0;
            if (opts.skin && opts.skin.length) {
                if (d.skinIndex >= opts.skin.length) d.skinIndex = 0;
                file = opts.skin[d.skinIndex].file;
                index = opts.skin[d.skinIndex].index || 0;
            }
            actor.setCharacterImage(file, index);
            actor._hairColorId = CC().hairColors[d.colorIndex].id;
            this.updateBackground();
            this.renderRaces();
            this.renderLooks();
            $gamePlayer.refresh();
        }

        onFinish() {
            if (this._finished) return;
            const d = temp().data, opts = temp().currentOptions(), actor = $gameParty.leader();
            const name = d.name.replace(/[<>\\#\/]/g, "").replace(/\s+/g, " ").trim();
            if (name.length < 2) {
                Vermilion.ui.toast("Ponle un nombre de al menos 2 letras.", true);
                return this._name.focus();
            }
            const classId = Number(d.classId), classObj = $dataClasses[classId];
            if (!classObj || !classObj.traits) { console.error("Clase inválida"); SoundManager.playBuzzer(); return; }
            this._finished = true;
            SoundManager.playOk();

            temp().active = false;
            if (CC().raceVarId) $gameVariables.setValue(CC().raceVarId, d.raceId);
            if (CC().genderVarId) $gameVariables.setValue(CC().genderVarId, d.gender);
            actor.setName(name);
            // Sin arma antes de cambiar de clase, o la de partida acabaría en la mochila
            const oldHand = actor.equipSlots().indexOf(1);
            if (oldHand >= 0) actor.forceChangeEquip(oldHand, null);
            actor.changeClass(classId, false);

            // Empieza vestido con el equipo inicial de la base de datos; solo se cambian pelo y barba
            actor.equipSlots().forEach((type, i) => {
                if (/^(pelo|barba)/i.test($dataSystem.equipTypes[type])) actor.forceChangeEquip(i, null);
            });
            const forceEquip = itemId => {
                const item = itemId && $dataArmors[itemId];
                if (!item) return;
                const slots = actor.equipSlots(), equips = actor.equips();
                let slot = slots.findIndex((type, i) => type === item.etypeId && !equips[i]);
                if (slot < 0) slot = slots.indexOf(item.etypeId);
                if (slot >= 0) actor.forceChangeEquip(slot, item);
            };
            if (opts.hair && opts.hair[d.hairIndex]) forceEquip(opts.hair[d.hairIndex].itemId);
            if (opts.beard && opts.beard[d.beardIndex]) forceEquip(opts.beard[d.beardIndex].itemId);
            (opts.extras || []).forEach(x => {
                const option = x.options[d.extras[x.id] || 0];
                if (option) forceEquip(option.itemId);
            });

            // Equipo de novato: el arma de su clase, algo de pan y unas monedas
            const weapon = $dataWeapons[START_WEAPON[classId]], hand = actor.equipSlots().indexOf(1);
            if (weapon && hand >= 0) actor.forceChangeEquip(hand, weapon);
            if ($dataItems[10]) $gameParty.gainItem($dataItems[10], 5);
            if (Vermilion.money) Vermilion.money.set(50);

            actor.recoverAll();
            actor._hairColorId = CC().hairColors[d.colorIndex].id;
            const race = temp().currentRace(), scale = race.scale || [1, 1];
            $gamePlayer.setVermilionScale(scale[0], scale[1]);
            $gamePlayer.refresh();
            const dest = race.spawn || { mapId: 1, x: 10, y: 10 };
            $gamePlayer.reserveTransfer(dest.mapId, dest.x, dest.y, 2, 0);
            SceneManager.goto(Scene_Map);
        }
    }

    Vermilion.CC.start = function() {
        Vermilion.CC.Temp.active = true;
        const first = Vermilion.CC.Data.races.human;
        Vermilion.CC.Temp.data = { name: "", raceId: "human", gender: 0, classId: first.allowedClasses[0], skinIndex: 0,
            hairIndex: 0, beardIndex: 0, colorIndex: 0, showArmor: true, extras: {} };
        SceneManager.push(Scene_WoWCreation);
    };

    PluginManager.registerCommand("Vermilion_CharacterCreation", "startCreation", () => Vermilion.CC.start());
})();
