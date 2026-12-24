/*:
 * @target MZ
 * @plugindesc [WoW] Advanced Professions & Crafting System.
 * @author Vermilion Games
 *
 * @param Professions
 * @type struct<Profession>[]
 * @desc Defines all available professions.
 * @default []
 *
 * @param Recipes
 * @type struct<Recipe>[]
 * @desc Database for recipes. Use the visual selectors!
 * @default []
 *
 * @param MaxProfessions
 * @type number
 * @desc Maximum number of crafting professions allowed per player.
 * @default 2
 *
 * @param UseBackgroundImage
 * @text Use Background Image
 * @type boolean
 * @desc TRUE: Uses the image below and transparent windows. FALSE: Uses default opaque windows.
 * @default true
 *
 * @param BackgroundImage
 * @text Background Image
 * @type file
 * @dir img/pictures
 * @desc Name of the background image (if Use Background Image is true).
 * @default DiarioCraft
 *
 * @param StartSound
 * @text Global Start Sound
 * @type file
 * @dir audio/se
 * @desc Default sound when STARTING the crafting bar.
 * @default Absorb2
 *
 * @param FinishSound
 * @text Global Finish Sound
 * @type file
 * @dir audio/se
 * @desc Default sound when FINISHING the craft.
 * @default Hammer
 *
 * @param CraftingDuration
 * @type number
 * @desc Duration of the progress bar in frames.
 * @default 60
 *
 * @command OpenProfessionWindow
 * @text Open Profession Window
 * @desc Opens the main profession interface.
 *
 * @command learnProfession
 * @text Learn Profession
 * @arg id
 * @text Profession ID
 * @type text
 *
 * @command forgetProfession
 * @text Forget Profession
 * @arg id
 * @text Profession ID
 * @type text
 *
 * @command checkProfession
 * @text Check Profession Level
 * @arg professionId
 * @type text
 * @arg requiredLevel
 * @type number
 * @default 1
 * @arg switchId
 * @type switch
 * @default 0
 *
 * @command learnRecipe
 * @text Learn Specific Recipe
 * @arg id
 * @text Recipe ID
 * @type text
 *
 * @command checkRecipe
 * @text Check Learned Recipe
 * @arg professionId
 * @type text
 * @arg recipeId
 * @type text
 * @arg switchId
 * @type switch
 * @default 0
 *
 * @command gatherResource
 * @text Gather Resource (Node)
 * @arg id
 * @text Recipe ID (Gathering)
 * @type text
 *
 * @help
 * ---------------------------------------------------------------------------
 * Advanced Professions System - Vermilion Games
 * ---------------------------------------------------------------------------
 *
 * RECIPE MANAGEMENT:
 * 1. Open the "Recipes" parameter.
 * 2. Create a new recipe.
 * 3. In "Result Type", choose Item, Weapon, or Armor.
 * 4. Just below, click the corresponding field to select from your database.
 * * LEARN RECIPES FROM ITEMS (Note Tags):
 * <VC: learn recipe RECIPE_ID>
 * ---------------------------------------------------------------------------
 */

/*~struct~Profession:
 * @param id
 * @type text
 * @desc Unique ID (e.g., Blacksmithing).
 * @param name
 * @type text
 * @desc Visible name.
 * @param type
 * @type select
 * @option Gathering
 * @option Crafting
 * @desc Profession type.
 * @param maxLevel
 * @type number
 * @desc Maximum level.
 * @param iconIndex
 * @type number
 * @desc Icon index.
 * @default 0
 * @param startSound
 * @text Start Sound (Optional)
 * @type file
 * @dir audio/se
 * @param finishSound
 * @text Finish Sound (Optional)
 * @type file
 * @dir audio/se
 */

/*~struct~Recipe:
 * @param id
 * @text Unique ID (Code)
 * @type text
 * @desc Unique ID for plugin commands (e.g., REC_IRON_SWORD).
 * @param name
 * @text Visible Name
 * @type text
 * @desc Name shown in the list.
 * @param profession
 * @text Profession ID
 * @type text
 * @desc ID of the profession (e.g., Blacksmithing).
 * @param requiredLevel
 * @text Required Level
 * @type number
 * @min 1
 * @default 1
 * @param xpGiven
 * @text Granted XP
 * @type number
 * @min 0
 * @default 5
 * @param autoLearn
 * @text Auto Learn
 * @type boolean
 * @desc TRUE: Learned on level up. FALSE: Requires item/trainer.
 * @default true
 * @param materials
 * @text Materials List
 * @type struct<Material>[]
 * @desc Ingredients required to craft.
 * @param SepResult
 * @text -----------------
 * @desc Visual separator
 * @param ResultType
 * @text Result Type
 * @type select
 * @option Item
 * @option Weapon
 * @option Armor
 * @desc What kind of object is created?
 * @default Item
 * @param ResultItem
 * @text Result Item
 * @parent ResultType
 * @type item
 * @desc Select item if type is Item.
 * @param ResultWeapon
 * @text Result Weapon
 * @parent ResultType
 * @type weapon
 * @desc Select weapon if type is Weapon.
 * @param ResultArmor
 * @text Result Armor
 * @parent ResultType
 * @type armor
 * @desc Select armor if type is Armor.
 * @param resultCount
 * @text Amount Created
 * @type number
 * @min 1
 * @default 1
 * @param SepDiff
 * @text -----------------
 * @desc Visual separator
 * @param orangeT
 * @text Orange Difficulty (+)
 * @type number
 * @desc Level range for High difficulty.
 * @default 5
 * @param yellowT
 * @text Yellow Difficulty (+)
 * @type number
 * @desc Level range for Medium difficulty.
 * @default 15
 * @param greenT
 * @text Green Difficulty (+)
 * @type number
 * @desc Level range for Low difficulty.
 * @default 30
 */

/*~struct~Material:
 * @param Type
 * @text Material Type
 * @type select
 * @option Item
 * @option Weapon
 * @option Armor
 * @desc What kind of object is this material?
 * @default Item
 * @param ItemId
 * @text Select Item
 * @parent Type
 * @type item
 * @param WeaponId
 * @text Select Weapon
 * @parent Type
 * @type weapon
 * @param ArmorId
 * @text Select Armor
 * @parent Type
 * @type armor
 * @param count
 * @text Required Amount
 * @type number
 * @min 1
 * @default 1
 */

(function() {
    const PLUGIN_NAME = "Vermilion_Advanced Profesions and Crafting";
    const parameters = PluginManager.parameters(PLUGIN_NAME);

    const parseStruct = (name) => {
        try {
            return JSON.parse(parameters[name] || "[]").map(item => JSON.parse(item));
        } catch (e) {
            return [];
        }
    };

    const resolveIdFromStruct = (struct, typeKey, itemKey, weaponKey, armorKey) => {
        const type = struct[typeKey] || 'Item';
        let id = 0;
        if (type === 'Weapon') id = Number(struct[weaponKey]);
        else if (type === 'Armor') id = Number(struct[armorKey]);
        else id = Number(struct[itemKey]);
        return { type: type, id: id };
    };

    const parseRecipes = (paramName) => {
        try {
            const rawList = JSON.parse(parameters[paramName] || "[]");
            return rawList.map(jsonStr => {
                const obj = JSON.parse(jsonStr);
                
                let mats = [];
                if (obj.materials) {
                    try {
                        mats = JSON.parse(obj.materials).map(m => {
                            const mObj = JSON.parse(m);
                            const resolved = resolveIdFromStruct(mObj, 'Type', 'ItemId', 'WeaponId', 'ArmorId');
                            return { 
                                type: resolved.type,
                                id: resolved.id,
                                count: Number(mObj.count) 
                            };
                        });
                    } catch(e) { mats = []; }
                }
                
                const resResolved = resolveIdFromStruct(obj, 'ResultType', 'ResultItem', 'ResultWeapon', 'ResultArmor');

                return {
                    id: obj.id,
                    name: obj.name,
                    profession: obj.profession,
                    requiredLevel: Number(obj.requiredLevel),
                    xpGiven: Number(obj.xpGiven),
                    autoLearn: String(obj.autoLearn) === "true",
                    materials: mats,
                    result: {
                        type: resResolved.type,
                        id: resResolved.id,
                        count: Number(obj.resultCount)
                    },
                    orangeThreshold: Number(obj.orangeT),
                    yellowThreshold: Number(obj.yellowT),
                    greenThreshold: Number(obj.greenT)
                };
            });
        } catch (e) {
            console.error("Error parsing Recipes parameter", e);
            return [];
        }
    };
    
    const parseSound = (param, defaultName) => {
        try {
            if (typeof param === 'string' && param.trim().startsWith('{')) {
                return JSON.parse(param);
            } else if (typeof param === 'string' && param.length > 0) {
                 const name = param.replace(/"/g, "").trim();
                 return {name: name, volume: 90, pitch: 100, pan: 0};
            }
        } catch (e) {
            if (defaultName) return {name: defaultName, volume:90, pitch:100, pan:0};
            return null;
        }
        if (defaultName) return {name: defaultName, volume:90, pitch:100, pan:0};
        return null;
    }

    const paramData = {
        Professions: parseStruct('Professions'),
        Recipes: parseRecipes('Recipes'),
        MaxProfessions: Number(parameters.MaxProfessions || 2),
        UseBackgroundImage: String(parameters.UseBackgroundImage) === "true",
        BackgroundImage: String(parameters.BackgroundImage || "DiarioCraft"),
        StartSound: parseSound(parameters.StartSound, "Absorb2"),
        FinishSound: parseSound(parameters.FinishSound, "Hammer"),
        CraftingDuration: Number(parameters.CraftingDuration || 60)
    };
    
    const DEFAULT_THRESHOLDS = { orange: 5, yellow: 15, green: 30 }; 

    const MZ_ProfesionesWoW = {};
    MZ_ProfesionesWoW.RECIPES = paramData.Recipes;

    PluginManager.registerCommand(PLUGIN_NAME, "OpenProfessionWindow", () => { SceneManager.push(Scene_Profession); });
    PluginManager.registerCommand(PLUGIN_NAME, "learnProfession", args => { $gameSystem.learnProfession(args.id); });
    PluginManager.registerCommand(PLUGIN_NAME, "forgetProfession", args => { $gameSystem.forgetProfession(args.id); });
    PluginManager.registerCommand(PLUGIN_NAME, "checkProfession", args => {
        const result = $gameSystem.checkProfessionLevel(args.professionId, Number(args.requiredLevel));
        $gameSwitches.setValue(Number(args.switchId), result);
    });
    PluginManager.registerCommand(PLUGIN_NAME, "learnRecipe", args => { $gameSystem.learnRecipe(args.id); });
    PluginManager.registerCommand(PLUGIN_NAME, "checkRecipe", args => {
        const result = $gameSystem.checkRecipeLearned(args.professionId, args.recipeId);
        $gameSwitches.setValue(Number(args.switchId), result);
    });
    PluginManager.registerCommand(PLUGIN_NAME, "gatherResource", args => { $gameSystem.gatherResource(args.id); });

    const _Game_System_initialize = Game_System.prototype.initialize;
    Game_System.prototype.initialize = function() {
        _Game_System_initialize.apply(this, arguments);
        this._professions = {}; 
        this._professionMessages = []; 
    };

    Game_System.prototype.getProfessionData = function(id) {
        if (!this._professions) this._professions = {};
        return this._professions[id];
    };

    Game_System.prototype.hasProfession = function(id) {
        if (!this._professions) this._professions = {};
        return !!this._professions[id];
    };
    
    Game_System.prototype.getProfessionName = function(id) {
        const prof = paramData.Professions.find(p => p.id === id);
        return prof ? prof.name : "N/A";
    };
    
    Game_System.prototype.resolveDbObject = function(type, id) {
        if (type === 'Weapon') return $dataWeapons[id];
        if (type === 'Armor') return $dataArmors[id];
        return $dataItems[id];
    };

    Game_System.prototype.learnProfession = function(id) {
        const professionParam = paramData.Professions.find(p => p.id === id);
        if (!professionParam || this.hasProfession(id)) return false;

        if (professionParam.type === 'Crafting') {
            const currentFabCount = Object.keys(this._professions).filter(key => {
                const p = paramData.Professions.find(p => p.id === key);
                return p && p.type === 'Crafting';
            }).length;
            if (currentFabCount >= paramData.MaxProfessions) {
                 $gameMessage.add(`You have reached the maximum number of crafting professions (${paramData.MaxProfessions})!`);
                 return false; 
            }
        }

        const startingRecipes = MZ_ProfesionesWoW.RECIPES
            .filter(r => r.profession === id && r.requiredLevel === 1 && r.autoLearn === true)
            .map(r => r.id);

        this._professions[id] = {
            level: 1, currentExp: 0,
            learnedRecipes: startingRecipes,
            maxLevel: parseInt(professionParam.maxLevel)
        };
        $gameMessage.add(`You have learned ${professionParam.name}!`);
        return true;
    };
    
    Game_System.prototype.forgetProfession = function(id) {
        if (this._professions && this._professions[id]) {
            const name = this.getProfessionName(id);
            delete this._professions[id];
            $gameMessage.add(`You have forgotten the profession: ${name}.`);
        }
    };
    
    Game_System.prototype.learnRecipe = function(recipeId) {
        const recipe = MZ_ProfesionesWoW.RECIPES.find(r => r.id === recipeId);
        if (!recipe) {
            console.warn("Recipe not found in DB: " + recipeId);
            return false;
        }

        const profData = this.getProfessionData(recipe.profession);
        
        if (!profData) {
            const pName = this.getProfessionName(recipe.profession);
            $gameMessage.add(`Error: You need to learn ${pName} first.`);
            return false; 
        }

        if (profData.learnedRecipes.includes(recipeId)) {
            $gameMessage.add(`You already know the recipe: ${recipe.name}.`); 
            return false; 
        }
        
        if (profData.level < recipe.requiredLevel) {
             const pName = this.getProfessionName(recipe.profession);
             $gameMessage.add(`Error: You need level ${recipe.requiredLevel} in ${pName}.`);
             return false;
        }

        profData.learnedRecipes.push(recipeId);
        $gameMessage.add(`You have learned the recipe: ${recipe.name}!`);
        return true;
    };
    
    Game_System.prototype.checkProfessionLevel = function(id, requiredLevel) {
        const data = this.getProfessionData(id);
        return data && data.level >= requiredLevel;
    };

    Game_System.prototype.checkRecipeLearned = function(professionId, recipeId) {
        const profData = this.getProfessionData(professionId);
        return !!profData && profData.learnedRecipes.includes(recipeId);
    };

    Game_System.prototype.expForNextLevel = function(level) {
        return level * 10; 
    };
    
    Game_System.prototype.gainProfessionExp = function(id, expAmount) {
        const data = this.getProfessionData(id);
        if (!data || data.level >= data.maxLevel) return;

        if (!this._professionMessages) this._professionMessages = [];

        data.currentExp += expAmount;
        while (data.currentExp >= this.expForNextLevel(data.level)) {
            data.currentExp -= this.expForNextLevel(data.level);
            data.level++;
            
            const message = `${this.getProfessionName(id)} reached level ${data.level}!`;
            if (SceneManager._scene.constructor === Scene_Profession) {
                 this._professionMessages.push(message); 
            } else {
                 $gameMessage.add(message);
            }

            const newRecipes = MZ_ProfesionesWoW.RECIPES.filter(r => 
                r.profession === id && 
                r.requiredLevel <= data.level && 
                r.autoLearn === true &&
                !data.learnedRecipes.includes(r.id)
            );

            newRecipes.forEach(r => {
                data.learnedRecipes.push(r.id);
                const msg = `New recipe unlocked: ${r.name}!`;
                if (SceneManager._scene.constructor === Scene_Profession) {
                     this._professionMessages.push(msg);
                } else {
                     $gameMessage.add(msg);
                }
            });

            if (data.level >= data.maxLevel) {
                data.level = data.maxLevel;
                data.currentExp = 0;
                break;
            }
        }
    };
    
    Game_System.prototype.calculateRecipeExp = function(recipe) {
        const profData = this.getProfessionData(recipe.profession);
        if (!profData) return 0;
        
        const thresholds = {
            orange: recipe.orangeThreshold || DEFAULT_THRESHOLDS.orange,
            yellow: recipe.yellowThreshold || DEFAULT_THRESHOLDS.yellow,
            green: recipe.greenThreshold || DEFAULT_THRESHOLDS.green,
        };
        
        const levelDiff = profData.level - recipe.requiredLevel;
        let xpMultiplier = 1.0; 

        if (profData.level < recipe.requiredLevel) return 0; 
        if (levelDiff <= thresholds.orange) xpMultiplier = 1.0; 
        else if (levelDiff <= thresholds.yellow) xpMultiplier = 0.6; 
        else if (levelDiff <= thresholds.green) xpMultiplier = 0.2; 
        else xpMultiplier = 0.0; 

        return Math.ceil(recipe.xpGiven * xpMultiplier);
    };
    
    Game_System.prototype.getRecipeDifficultyColor = function(recipe) {
        const profData = this.getProfessionData(recipe.profession);
        if (!profData) return 0;

        const thresholds = {
            orange: recipe.orangeThreshold || DEFAULT_THRESHOLDS.orange,
            yellow: recipe.yellowThreshold || DEFAULT_THRESHOLDS.yellow,
            green: recipe.greenThreshold || DEFAULT_THRESHOLDS.green,
        };
        
        const levelDiff = profData.level - recipe.requiredLevel;

        if (profData.level < recipe.requiredLevel) return 7; 
        else if (levelDiff <= thresholds.orange) return 2; 
        else if (levelDiff <= thresholds.yellow) return 3; 
        else if (levelDiff <= thresholds.green) return 1; 
        else return 8; 
    };
    
    Game_System.prototype.canCraft = function(recipe) {
        if (!recipe) return false;
        const profData = this.getProfessionData(recipe.profession);
        if (!profData || profData.level < recipe.requiredLevel || !profData.learnedRecipes.includes(recipe.id)) return false;
        
        if (recipe.materials.length === 0) return true;
        for (const mat of recipe.materials) {
            const item = this.resolveDbObject(mat.type, mat.id);
            if (!item || $gameParty.numItems(item) < mat.count) return false;
        }
        return true;
    };

    Game_System.prototype.craftItem = function(recipe) {
        if (!recipe) return false;
        if (recipe.materials && recipe.materials.length > 0) {
            for (const mat of recipe.materials) {
                const item = this.resolveDbObject(mat.type, mat.id);
                $gameParty.loseItem(item, mat.count);
            }
        }
        const resultItem = this.resolveDbObject(recipe.result.type, recipe.result.id);
        $gameParty.gainItem(resultItem, recipe.result.count);
        const xpToGain = this.calculateRecipeExp(recipe);
        if (xpToGain > 0) this.gainProfessionExp(recipe.profession, xpToGain);
        return true;
    };
    
    Game_System.prototype.gatherResource = function(recipeId) {
        const recipe = MZ_ProfesionesWoW.RECIPES.find(r => r.id === recipeId);
        if (!recipe) return false;
        
        const profData = this.getProfessionData(recipe.profession);
        if (!profData || !profData.learnedRecipes.includes(recipeId)) {
            $gameMessage.add(`You don't know how to gather this!`);
            return false;
        }

        const resultItem = this.resolveDbObject(recipe.result.type, recipe.result.id);
        if (resultItem) {
            $gameParty.gainItem(resultItem, recipe.result.count);
        }

        const xpToGain = this.calculateRecipeExp(recipe);
        if (xpToGain > 0) this.gainProfessionExp(recipe.profession, xpToGain);
        
        let sound = paramData.FinishSound;
        const profParam = paramData.Professions.find(p => p.id === recipe.profession);
        if (profParam && profParam.finishSound) {
             const customS = parseSound(profParam.finishSound, null);
             if (customS) sound = customS;
        }
        AudioManager.playSe(sound);
        return true;
    };

    const _Scene_Map_start = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _Scene_Map_start.apply(this, arguments);
        if (this.isActive() && $gameSystem._professionMessages && $gameSystem._professionMessages.length > 0) { 
            $gameSystem._professionMessages.forEach(msg => $gameMessage.add(msg));
            $gameSystem._professionMessages = []; 
        }
    };

    const _Game_Battler_useItem = Game_Battler.prototype.useItem;
    Game_Battler.prototype.useItem = function(item) {
        _Game_Battler_useItem.call(this, item); 
        
        if (DataManager.isItem(item) && item.note) {
            const match = item.note.match(/<VC:\s*learn\s*recipe\s*([A-Za-z0-9_]+)>/i);
            if (match) {
                const recipeId = match[1];
                const success = $gameSystem.learnRecipe(recipeId);
                if (!success && item.consumable && !$gameParty.inBattle()) {
                    $gameParty.gainItem(item, 1);
                }
            }
        }
    };

    function Scene_Profession() {
        this.initialize(...arguments);
    }

    Scene_Profession.prototype = Object.create(Scene_MenuBase.prototype);
    Scene_Profession.prototype.constructor = Scene_Profession;

    Scene_Profession.prototype.initialize = function() {
        Scene_MenuBase.prototype.initialize.call(this);
    };

    Scene_Profession.prototype.create = function() {
        Scene_MenuBase.prototype.create.call(this); 
        this.createProfessionWindow();
        this.createRecipeListWindow();
        this.createRecipeDetailsWindow();
        
        this._recipeListWindow.setDetailsWindow(this._recipeDetailsWindow);
        this._recipeDetailsWindow.setListWindow(this._recipeListWindow);
        this._recipeDetailsWindow.setProfessionWindow(this._professionWindow);

        this._professionWindow.activate(); 
        
        if (this._professionWindow.maxItems() > 0) {
            this._professionWindow.select(0);
            const firstProfId = this._professionWindow.currentExt();
            if (firstProfId) this._recipeListWindow.setProfession(firstProfId);
        } else {
            this._professionWindow.select(-1); 
            this._recipeListWindow.hide();
            this._recipeDetailsWindow.hide();
            this.createEmptyMessage();        
        }
    };

    Scene_Profession.prototype.createBackground = function() {
        if (paramData.UseBackgroundImage) {
            this._backgroundSprite = new Sprite();
            this._backgroundSprite.bitmap = ImageManager.loadPicture(paramData.BackgroundImage);
            this.addChild(this._backgroundSprite);
        } else {
            Scene_MenuBase.prototype.createBackground.call(this);
        }
    };

    Scene_Profession.prototype.createEmptyMessage = function() {
        const rect = new Rectangle(0, 0, Graphics.boxWidth, Graphics.boxHeight);
        this._emptyWindow = new Window_Base(rect);
        this._emptyWindow.setBackgroundType(paramData.UseBackgroundImage ? 2 : 0); 
        this.addWindow(this._emptyWindow);
        
        const text = "You haven't learned any professions.";
        const y = (rect.height - this._emptyWindow.lineHeight()) / 2;
        this._emptyWindow.drawText(text, 0, y, rect.width, 'center');
    };

    const WINDOW_MARGIN = 60;  
    const COL_SPACING = 20;

    Scene_Profession.prototype.createProfessionWindow = function() {
        const width = 260; 
        const height = Graphics.boxHeight - (WINDOW_MARGIN * 2);
        const rect = new Rectangle(WINDOW_MARGIN, WINDOW_MARGIN, width, height);
        
        this._professionWindow = new Window_ProfessionSelect(rect);
        this._professionWindow.setHandler('ok', this.onProfessionOk.bind(this));
        this._professionWindow.setHandler('cancel', this.popScene.bind(this)); 
        this.addWindow(this._professionWindow);
    };
    
    Scene_Profession.prototype.createRecipeListWindow = function() {
        const x = WINDOW_MARGIN + 260 + COL_SPACING;
        const width = Graphics.boxWidth - x - WINDOW_MARGIN;
        const height = (Graphics.boxHeight - (WINDOW_MARGIN * 2)) * 0.55; 
        const rect = new Rectangle(x, WINDOW_MARGIN, width, height);
        
        this._recipeListWindow = new Window_RecipeList(rect);
        this._recipeListWindow.setHandler('ok', this.onRecipeListOk.bind(this)); 
        this._recipeListWindow.setHandler('cancel', this.onRecipeListCancel.bind(this));
        this.addWindow(this._recipeListWindow);
    };

    Scene_Profession.prototype.createRecipeDetailsWindow = function() {
        const x = WINDOW_MARGIN + 260 + COL_SPACING;
        const width = Graphics.boxWidth - x - WINDOW_MARGIN;
        const height = (Graphics.boxHeight - (WINDOW_MARGIN * 2)) * 0.45; 
        const y = WINDOW_MARGIN + ((Graphics.boxHeight - (WINDOW_MARGIN * 2)) * 0.55);
        
        const rect = new Rectangle(x, y, width, height);
        this._recipeDetailsWindow = new Window_RecipeDetails(rect);
        this._recipeDetailsWindow.setHandler('ok', this.onRecipeDetailsOk.bind(this)); 
        this._recipeDetailsWindow.setHandler('cancel', this.onRecipeDetailsCancel.bind(this));
        this.addWindow(this._recipeDetailsWindow);
    };

    Scene_Profession.prototype.onProfessionOk = function() {
        const professionId = this._professionWindow.currentExt();
        if (!professionId) {
             this._professionWindow.activate();
             return;
        }
        this._recipeListWindow.setProfession(professionId);
        this._professionWindow.deactivate();
        if (this._recipeListWindow.maxItems() > 0) {
            this._recipeListWindow.activate();
            this._recipeListWindow.select(0);
        } else {
            this._recipeDetailsWindow.setRecipe(null);
            this._professionWindow.activate(); 
        }
    };

    Scene_Profession.prototype.onRecipeListCancel = function() {
        this._recipeDetailsWindow.setRecipe(null); 
        this._recipeListWindow.deactivate();
        this._professionWindow.activate();
    };
    
    Scene_Profession.prototype.onRecipeListOk = function() {
        if (this._recipeListWindow.item()) {
            this._recipeDetailsWindow.processOk();
        }
    };
    
    Scene_Profession.prototype.onRecipeDetailsOk = function() {
        this._recipeDetailsWindow.processOk();
    };

    Scene_Profession.prototype.onRecipeDetailsCancel = function() {
        this._recipeDetailsWindow.deselect();
        this._recipeDetailsWindow.deactivate();
        this._recipeListWindow.activate();
    };

    function Window_ProfessionSelect() { this.initialize(...arguments); }
    Window_ProfessionSelect.prototype = Object.create(Window_Selectable.prototype);
    Window_ProfessionSelect.prototype.constructor = Window_ProfessionSelect;

    Window_ProfessionSelect.prototype.initialize = function(rect) {
        Window_Selectable.prototype.initialize.call(this, rect);
        this.setBackgroundType(paramData.UseBackgroundImage ? 2 : 0); 
        
        const learned = Object.keys($gameSystem._professions || {});
        this._data = learned.filter(id => {
            return paramData.Professions.some(p => p.id === id);
        });

        this.refresh();
    };

    Window_ProfessionSelect.prototype.itemHeight = function() { return this.lineHeight() * 3; };
    Window_ProfessionSelect.prototype.maxItems = function() { return this._data ? this._data.length : 0; };
    Window_ProfessionSelect.prototype.currentExt = function() { return this._data ? this._data[this.index()] : null; };
    
    Window_ProfessionSelect.prototype.drawItem = function(index) {
        const professionId = this._data[index];
        const prof = paramData.Professions.find(p => p.id === professionId);
        const data = $gameSystem.getProfessionData(professionId);
        const rect = this.itemLineRect(index);
        
        if (!prof || !data) return; 
        
        this.drawIcon(prof.iconIndex, rect.x, rect.y);
        
        const lvlTextWidth = 60;
        const nameX = rect.x + ImageManager.iconWidth + 4;
        const nameWidth = rect.width - nameX - lvlTextWidth; 
        
        this.drawText(prof.name, nameX, rect.y, nameWidth); 
        
        const originalFontSize = this.contents.fontSize;
        this.contents.fontSize = 16;
        
        this.changeTextColor(ColorManager.systemColor());
        this.drawText(`Lvl: ${data.level}`, rect.x, rect.y + 2, rect.width, 'right');
        
        this.contents.fontSize = originalFontSize;
        
        const gaugeY = rect.y + this.lineHeight();
        const nextExp = $gameSystem.expForNextLevel(data.level);
        const rate = data.level < data.maxLevel ? data.currentExp / nextExp : 1;
        const maxText = data.level < data.maxLevel ? `${data.currentExp} / ${nextExp}` : "MAX";

        const gX = rect.x + 4;
        const gH = 12; 
        const gY = gaugeY + this.lineHeight() - gH - 4; 
        const gW = rect.width - 8;
        const fillW = Math.floor(gW * rate);
        
        this.contents.fillRect(gX, gY, gW, gH, ColorManager.textColor(19));
        
        if (fillW > 0) {
            this.contents.gradientFillRect(gX, gY, fillW, gH, ColorManager.textColor(14), ColorManager.textColor(27));
        }

        this.changeTextColor(ColorManager.normalColor());
        this.drawText(maxText, rect.x + 4, gaugeY, rect.width - 8, 'center');
    };

    function Window_RecipeList() { this.initialize(...arguments); }
    Window_RecipeList.prototype = Object.create(Window_Selectable.prototype);
    Window_RecipeList.prototype.constructor = Window_RecipeList;

    Window_RecipeList.prototype.initialize = function(rect) {
        Window_Selectable.prototype.initialize.call(this, rect);
        this.setBackgroundType(paramData.UseBackgroundImage ? 2 : 0); 
        this._professionId = null;
        this._detailsWindow = null;
        this._data = []; 
        this.hide();
        this.deactivate();
        this.refresh();
    };

    Window_RecipeList.prototype.setDetailsWindow = function(win) { this._detailsWindow = win; };
    Window_RecipeList.prototype.setProfession = function(id) {
        if (this._professionId !== id) {
             this._professionId = id;
             const profData = $gameSystem.getProfessionData(id);
             if (profData) {
                 this._data = MZ_ProfesionesWoW.RECIPES.filter(r => r.profession === id && profData.learnedRecipes.includes(r.id));
             } else {
                 this._data = [];
             }
             this.refresh();
             this.show();
             this.select(0);
        }
    };
    Window_RecipeList.prototype.maxItems = function() { return this._data.length; };
    Window_RecipeList.prototype.item = function() { return this._data[this.index()]; };
    
    Window_RecipeList.prototype.select = function(index) {
        Window_Selectable.prototype.select.call(this, index);
        if (this._detailsWindow) this._detailsWindow.setRecipe(this.item());
    };
    
    Window_RecipeList.prototype.drawItem = function(index) {
        const recipe = this._data[index];
        if (!recipe) return;
        const rect = this.itemLineRect(index);
        
        const colorId = $gameSystem.getRecipeDifficultyColor(recipe);
        this.changeTextColor(ColorManager.textColor(colorId));
        this.drawText(recipe.name, rect.x, rect.y, rect.width);
    };

    function Window_RecipeDetails() { this.initialize(...arguments); }
    Window_RecipeDetails.prototype = Object.create(Window_Selectable.prototype);
    Window_RecipeDetails.prototype.constructor = Window_RecipeDetails;

    Window_RecipeDetails.prototype.initialize = function(rect) {
        Window_Selectable.prototype.initialize.call(this, rect);
        this.setBackgroundType(paramData.UseBackgroundImage ? 2 : 0); 
        this._recipe = null;
        this._isCrafting = false;
        this._craftTimer = 0;
        this.refresh();
        this.deactivate();
        this.deselect();
    };
    
    Window_RecipeDetails.prototype.maxItems = function() { 
        return 0; 
    };

    Window_RecipeDetails.prototype.setListWindow = function(w) { this._listWindow = w; };
    Window_RecipeDetails.prototype.setProfessionWindow = function(w) { this._professionWindow = w; };

    Window_RecipeDetails.prototype.setRecipe = function(recipe) {
        if (this._recipe !== recipe) {
            this._recipe = recipe;
            this.deselect();
            this.refresh();
        }
    };
    
    Window_RecipeDetails.prototype.refresh = function() {
        this.contents.clear();
        
        const hasProf = (this._professionWindow && this._professionWindow.maxItems() > 0);

        if (!hasProf) {
        } else if (this._isCrafting) {
             this.drawCraftingBar();
        } else if (this._recipe) {
             this.drawRecipeContent();
        } else {
             this.drawText("Select a recipe...", 0, 0, this.contents.width, 'center');
        }
        
        if (!this._isCrafting && this._recipe && hasProf) {
             this.drawCraftButton();
        }
    };
    
    Window_RecipeDetails.prototype.drawCraftButton = function() {
        const w = 240;
        const h = this.lineHeight();
        const x = this.contents.width - w - 10;
        const y = this.contents.height - h - 10;
        
        const prof = paramData.Professions.find(p => p.id === this._recipe.profession);
        if (prof && prof.type === 'Gathering') {
            this.changeTextColor(ColorManager.systemColor());
            this.drawText("Map Skill", x, y, w, 'center');
            return;
        }

        const canCraft = $gameSystem.canCraft(this._recipe);
        const text = canCraft ? "Click / Enter to Craft" : "MISSING MATERIALS";
        this.changeTextColor(canCraft ? ColorManager.powerUpColor() : ColorManager.textColor(7));
        this.drawText(text, x, y, w, 'center');
    };

    Window_RecipeDetails.prototype.drawRecipeContent = function() {
        const recipe = this._recipe;
        let y = 0;
        this.changeTextColor(ColorManager.systemColor());
        this.drawText("Materials:", 0, y, 200);
        y += this.lineHeight();

        if (recipe.materials.length > 0) {
            recipe.materials.forEach(mat => {
                const item = $gameSystem.resolveDbObject(mat.type, mat.id);
                if (!item) return;
                const has = $gameParty.numItems(item);
                const col = has < mat.count ? ColorManager.textColor(2) : ColorManager.normalColor();
                this.drawIcon(item.iconIndex, 0, y);
                this.changeTextColor(col);
                this.drawText(`${item.name}: ${has}/${mat.count}`, 36, y, 300);
                y += this.lineHeight();
            });
        } else {
             this.drawText("No materials (Gathering)", 20, y, 300);
             y += this.lineHeight();
        }
        
        y += 4; 
        
        this.changeTextColor(ColorManager.systemColor());
        this.drawText("Result:", 0, y, 200);
        y += this.lineHeight();
        
        const res = $gameSystem.resolveDbObject(recipe.result.type, recipe.result.id);
        if (res) {
            this.drawIcon(res.iconIndex, 0, y);
            this.changeTextColor(ColorManager.normalColor());
            this.drawText(`${res.name} x${recipe.result.count}`, 36, y, 300);
        }
        y += this.lineHeight() + 4;
        
        const xp = $gameSystem.calculateRecipeExp(recipe);
        const colXp = $gameSystem.getRecipeDifficultyColor(recipe);
        this.changeTextColor(ColorManager.textColor(colXp));
        this.drawText(`XP: ${xp}`, 0, y, 200);
    };

    Window_RecipeDetails.prototype.drawCraftingBar = function() {
        const barWidth = 300;
        const barHeight = 24;
        const x = (this.contents.width - barWidth) / 2;
        const y = (this.contents.height - barHeight) / 2;

        this.contents.clearRect(0, y - 40, this.contents.width, 100);

        this.changeTextColor(ColorManager.systemColor());
        this.drawText("Crafting...", 0, y - 36, this.contents.width, 'center');

        const border = 2;
        this.contents.fillRect(x - border, y - border, barWidth + (border*2), barHeight + (border*2), "#000000");
        this.contents.fillRect(x, y, barWidth, barHeight, "#404040");

        const rate = (paramData.CraftingDuration - this._craftTimer) / paramData.CraftingDuration;
        const fillW = Math.floor(barWidth * rate);
        const color1 = ColorManager.textColor(20); 
        const color2 = ColorManager.textColor(21); 

        if (fillW > 0) {
            this.contents.gradientFillRect(x, y, fillW, barHeight, color1, color2);
        }

        this.changeTextColor(ColorManager.normalColor());
        this.drawText(this._craftingRecipe.name, 0, y + barHeight + 4, this.contents.width, 'center');
    };

    Window_RecipeDetails.prototype.update = function() {
        Window_Selectable.prototype.update.call(this);
        if (this._isCrafting) {
            this._craftTimer--;
            this.refresh(); 
            if (this._craftTimer <= 0) {
                this._isCrafting = false;
                
                let sound = paramData.FinishSound;
                if (this._craftingRecipe) {
                    const profParam = paramData.Professions.find(p => p.id === this._craftingRecipe.profession);
                    if (profParam && profParam.finishSound) {
                        const customS = parseSound(profParam.finishSound, null);
                        if (customS) sound = customS;
                    }
                }
                
                $gameSystem.craftItem(this._craftingRecipe);
                AudioManager.playSe(sound);
                
                this._craftingRecipe = null;
                this.refresh(); 
                this._listWindow.refresh();
                this._listWindow.activate(); 
                if (this._professionWindow) {
                    this._professionWindow.refresh(); 
                }
            }
        }
    };
    
    Window_RecipeDetails.prototype.processOk = function() {
        if (!this._recipe || this._isCrafting) {
            if (this._listWindow) this._listWindow.activate();
            return;
        }

        const prof = paramData.Professions.find(p => p.id === this._recipe.profession);
        if (prof && prof.type === 'Gathering') {
             AudioManager.playSe({"name":"Buzzer1","volume":90,"pitch":100,"pan":0});
             if (this._listWindow) this._listWindow.activate();
             return;
        }

        if ($gameSystem.canCraft(this._recipe)) {
            let sound = paramData.StartSound;
            if (prof && prof.startSound) {
                const customS = parseSound(prof.startSound, null);
                if (customS) sound = customS;
            }
            AudioManager.playSe(sound);
            
            this._isCrafting = true;
            this._craftTimer = paramData.CraftingDuration; 
            this._craftingRecipe = this._recipe;
            this.refresh();
            
            if (this._listWindow) this._listWindow.deactivate(); 
        } else {
            AudioManager.playSe({"name":"Buzzer1","volume":90,"pitch":100,"pan":0});
            if (this._listWindow) this._listWindow.activate();
        }
    };

})();