//=============================================================================
// Vermilion_CombatFX.js
//=============================================================================
/*:
 * @target MZ
 * @plugindesc [v1.0] Efectos de combate dibujados por código (debe ir antes de Vermilion_Combat)
 * @author Vermilion Games
 * @help
 * No necesita imágenes ni animaciones de la base de datos: espadazos,
 * proyectiles, rayos, explosiones, áreas, curas y buffos se dibujan aquí.
 */
(() => {
    "use strict";
    const V = window.Vermilion = window.Vermilion || {};

    const TAU = Math.PI * 2;
    const rand = (a, b) => a + Math.random() * (b - a);
    const list = [];     // efectos en marcha
    const parts = [];    // partículas
    let ground, air, glow, icons; // capas del mapa actual

    // ---------- Posiciones ----------
    // Un punto del mundo en píxeles; admite personajes (se siguen) o casillas {x,y}
    const world = p => (p instanceof Game_CharacterBase
        ? { x: (p._realX + 0.5) * 48, y: p._realY * 48 + 20 }
        : { x: (p.x + 0.5) * 48, y: (p.y + 0.5) * 48 });
    const feet = p => { const w = world(p); if (p instanceof Game_CharacterBase) w.y += 20; return w; };
    const sx = x => x - $gameMap.displayX() * 48;
    const sy = y => y - $gameMap.displayY() * 48;

    function add(dur, draw, opts = {}) {
        const fx = { t: 0, dur, draw, delay: opts.delay || 0, end: opts.end, start: opts.start };
        list.push(fx);
        return fx;
    }
    function spark(x, y, color, o = {}) {
        if (parts.length > 700) return;
        const a = o.angle !== undefined ? o.angle : rand(0, TAU), v = o.speed !== undefined ? o.speed : rand(1, 4);
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.gravity || 0, color,
            r: o.size || rand(1.5, 3.5), life: 0, max: o.life || rand(16, 32), add: o.add !== false, drag: o.drag || 0.94, shape: o.shape });
    }
    const burst = (x, y, color, n, o) => { for (let i = 0; i < n; i++) spark(x, y, color, o); };

    const sound = (name, volume = 70, pitch = 100) => {
        if (name) AudioManager.playSe({ name, volume, pitch: pitch + Math.randomInt(11) - 5, pan: 0 });
    };
    const shake = power => $gameScreen.startShake(power, 8, 14);

    // ---------- Formas básicas (coordenadas de mundo) ----------
    function circle(g, x, y, r, color, alpha) {
        g.beginFill(color, alpha);
        g.drawCircle(sx(x), sy(y), r);
        g.endFill();
    }
    function ring(g, x, y, r, color, alpha, width = 2, squash = 1) {
        g.lineStyle(width, color, alpha);
        g.drawEllipse(sx(x), sy(y), r, r * squash);
        g.lineStyle(0);
    }
    function disc(g, x, y, r, color, alpha, squash = 0.62) {
        g.beginFill(color, alpha);
        g.drawEllipse(sx(x), sy(y), r, r * squash);
        g.endFill();
    }
    function path(g, points, color, width, alpha) {
        g.lineStyle(width, color, alpha);
        g.moveTo(sx(points[0].x), sy(points[0].y));
        for (let i = 1; i < points.length; i++) g.lineTo(sx(points[i].x), sy(points[i].y));
        g.lineStyle(0);
    }
    // Media luna de un tajo
    function crescent(g, x, y, r, from, to, color, alpha, thick) {
        const pts = [];
        const n = 14;
        for (let i = 0; i <= n; i++) {
            const a = from + (to - from) * i / n;
            pts.push(sx(x) + Math.cos(a) * r, sy(y) + Math.sin(a) * r);
        }
        for (let i = n; i >= 0; i--) {
            const a = from + (to - from) * i / n, inner = r - thick * Math.sin(Math.PI * i / n);
            pts.push(sx(x) + Math.cos(a) * inner, sy(y) + Math.sin(a) * inner);
        }
        g.beginFill(color, alpha);
        g.drawPolygon(pts);
        g.endFill();
    }
    function jagged(from, to, jitter, step = 16) {
        const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
        const n = Math.max(3, Math.round(len / step)), pts = [from];
        for (let i = 1; i < n; i++) {
            const k = i / n, off = rand(-jitter, jitter);
            pts.push({ x: from.x + dx * k - dy / len * off, y: from.y + dy * k + dx / len * off });
        }
        pts.push(to);
        return pts;
    }

    const ANGLE = { 2: Math.PI / 2, 4: Math.PI, 6: 0, 8: -Math.PI / 2 };

    // ---------- Efectos ----------
    const fx = {};

    fx.slash = (who, color = 0xffffff, size = 1) => {
        const dir = ANGLE[who.direction()];
        const flip = Math.random() < 0.5 ? 1 : -1;
        add(14, (t, k) => {
            const w = world(who), sweep = Math.min(1, k * 1.8);
            const a0 = dir - 1.5 * flip, a1 = a0 + 3 * flip * sweep;
            crescent(glow, w.x + Math.cos(dir) * 8, w.y + Math.sin(dir) * 8, 40 * size, a0, a1, color, 0.85 * (1 - k), 16 * size);
            crescent(air, w.x + Math.cos(dir) * 8, w.y + Math.sin(dir) * 8, 36 * size, a0, a1, 0xffffff, 0.9 * (1 - k), 6 * size);
        });
    };

    // Cada tipo de arma se dibuja y se mueve a su manera (apuntando hacia +x)
    function weaponShape(g, kind) {
        const box = (color, x, y, w, h) => { g.beginFill(color); g.drawRect(x, y, w, h); g.endFill(); };
        const poly = (color, points) => { g.beginFill(color); g.drawPolygon(points); g.endFill(); };
        g.lineStyle(1.5, 0x1b1620, 1);
        if (kind === "axe") {
            box(0x8a5a2b, -4, -2, 36, 4);
            poly(0xc9d2dc, [19, -2, 25, -14, 37, -12, 34, -2]);
            poly(0xc9d2dc, [24, 2, 27, 7, 33, 2]);
        } else if (kind === "scythe") {
            box(0x6b4526, -8, -2, 44, 4);
            poly(0xc9d2dc, [34, -3, 30, -16, 14, -24, 28, -22, 40, -12, 40, -2]);
        } else if (kind === "hammer") {
            box(0x8a5a2b, -4, -2, 32, 4);
            box(0x9aa3b0, 24, -10, 13, 20);
            box(0xd9b25a, 29, -10, 3, 20);
        } else if (kind === "staff") {
            box(0x8a5a2b, -10, -2, 42, 4);
            box(0xd9b25a, 28, -4, 4, 8);
            g.beginFill(0x8fd0ff); g.drawCircle(37, 0, 6); g.endFill();
        } else if (kind === "spear") {
            box(0x8a5a2b, -14, -1.5, 46, 3);
            poly(0xdfe6ee, [32, -5, 47, 0, 32, 5]);
        } else if (kind === "whip") {
            box(0x6b4526, -3, -2, 10, 4);
            g.lineStyle(2.5, 0x8a5a2b, 1);
            g.moveTo(7, 0); g.bezierCurveTo(20, -14, 30, 12, 46, -2);
        } else if (kind === "fists") {
            g.beginFill(0xe7b48c); g.drawRoundedRect(2, -7, 14, 13, 5); g.endFill();
            box(0xd8cdb4, -5, -6, 7, 11);
            g.lineStyle(1, 0x1b1620, 0.7);
            for (const y of [-3, 0, 3]) { g.moveTo(11, y); g.lineTo(16, y); }
        } else if (kind === "bow") {
            g.lineStyle(4, 0x8a5a2b, 1);
            g.moveTo(2, -20); g.bezierCurveTo(18, -14, 18, 14, 2, 20);
            g.lineStyle(1, 0xf0ead8, 1);
            g.moveTo(2, -20); g.lineTo(-7, 0); g.lineTo(2, 20);
            box(0xd9b25a, -7, -1, 26, 2);
            poly(0xdfe6ee, [19, -4, 27, 0, 19, 4]);
        } else if (kind === "crossbow") {
            box(0x6b4526, -6, -3, 28, 6);
            g.lineStyle(3.5, 0x8a5a2b, 1);
            g.moveTo(14, -15); g.bezierCurveTo(24, -8, 24, 8, 14, 15);
            g.lineStyle(1, 0xf0ead8, 1);
            g.moveTo(14, -15); g.lineTo(4, 0); g.lineTo(14, 15);
        } else {
            const length = kind === "dagger" ? 19 : 31;
            box(0x6b4526, -3, -2.5, 10, 5);
            box(0xd9b25a, 7, -7, 4, 14);
            poly(0xdfe6ee, [11, -3.5, 11 + length - 7, -3.5, 11 + length, 0, 11 + length - 7, 3.5, 11, 3.5]);
            g.lineStyle(1, 0xffffff, 0.9);
            g.moveTo(13, -1);
            g.lineTo(11 + length - 7, -1);
        }
        g.lineStyle(0);
    }
    const weaponKind = weapon => {
        if (!weapon) return "fists";
        const type = (($dataSystem.weaponTypes[weapon.wtypeId] || "") + " " + weapon.name).toLowerCase();
        if (/guadaña|scythe/.test(type)) return "scythe";
        if (/hacha|axe/.test(type)) return "axe";
        if (/martillo|maza|mangual|flail|mayal|hammer/.test(type)) return "hammer";
        if (/baston|bastón|vara|cane|staff/.test(type)) return "staff";
        if (/ballesta|crossbow|pistola/.test(type)) return "crossbow";
        if (/arco|bow/.test(type)) return "bow";
        if (/lanza|spear/.test(type)) return "spear";
        if (/látigo|latigo|whip/.test(type)) return "whip";
        if (/guante|garra|puño|venda/.test(type)) return "fists";
        if (/daga|dagger|cuchillo/.test(type)) return "dagger";
        return "sword";
    };
    fx.weaponKind = weaponKind;

    // pose(k) devuelve { a: giro respecto a la mirada, d: avance, lift: altura }
    function hold(who, kind, frames, dir, pose) {
        const g = new PIXI.Graphics(), holder = new Sprite();
        weaponShape(g, kind);
        g.scale.set(1.2);
        holder.addChild(g);
        holder.visible = false;
        add(frames, (t, k) => {
            if (!holder.parent && icons) icons.addChild(holder);
            const w = world(who), p = pose(k);
            holder.visible = true;
            holder.x = sx(w.x + Math.cos(dir) * (7 + (p.d || 0)));
            holder.y = sy(w.y + 7 + Math.sin(dir) * (4 + (p.d || 0)) - (p.lift || 0));
            holder.rotation = dir + (p.a || 0);
            holder.opacity = k > 0.8 ? 255 * (1 - k) * 5 : 255;
        }, { end: () => holder.parent && holder.parent.removeChild(holder) });
    }
    const aim = (who, to) => {
        if (to) {
            const a = world(who), b = world(to);
            if (a.x !== b.x || a.y !== b.y) return Math.atan2(b.y - a.y, b.x - a.x);
        }
        return ANGLE[who.direction()];
    };
    const out = k => 1 - Math.pow(1 - k, 3);

    fx.swing = (who, weapon, to, n = 0) => {
        const kind = weaponKind(weapon), dir = ANGLE[who.direction()], flip = who.direction() === 4 ? -1 : 1;
        const jab = k => Math.sin(Math.min(1, k * 1.25) * Math.PI);
        if (kind === "dagger") {
            // Dos puñaladas rápidas
            hold(who, kind, 14, aim(who, to), k => ({ a: (k < 0.5 ? -0.25 : 0.25) * flip, d: -6 + 22 * jab((k * 2) % 1) }));
        } else if (kind === "spear") {
            hold(who, kind, 15, aim(who, to), k => ({ d: -14 + 34 * jab(k) }));
        } else if (kind === "fists") {
            // Un puño y luego el otro
            const side = n % 2 ? 1 : -1;
            hold(who, kind, 12, aim(who, to), k => ({ d: -4 + 22 * jab(k), lift: 3 * side }));
        } else if (kind === "axe" || kind === "hammer") {
            // Golpe desde arriba, pesado, que sacude al caer
            hold(who, kind, 18, dir, k => {
                const down = k < 0.4 ? 0 : out((k - 0.4) / 0.6);
                return { a: (-2.2 - k * 0.4 * (k < 0.4) + 3.2 * down) * flip, lift: 10 * (1 - down) };
            });
            if (kind === "hammer") setTimeout(() => { const w = world(who); burst(w.x + Math.cos(dir) * 34, w.y + 12 + Math.sin(dir) * 24, 0xc9b79a, 9, { speed: 2, life: 16 }); }, 190);
        } else if (kind === "bow" || kind === "crossbow") {
            fx.shoot(who, weapon, to);
        } else {
            const wide = kind === "scythe" ? 4.2 : 3;
            hold(who, kind, 13, dir, k => ({ a: (-1.6 + wide * out(k)) * flip }));
        }
    };

    // Disparar o lanzar: el arco se tensa, el bastón se alza y brilla
    fx.shoot = (who, weapon, to, color) => {
        const kind = weaponKind(weapon), dir = aim(who, to);
        if (kind === "bow" || kind === "crossbow") hold(who, kind, 17, dir, k => ({ d: 4 - (k > 0.35 ? 4 * Math.sin((k - 0.35) * 8) * (1 - k) : 0) }));
        else if (kind === "staff") {
            hold(who, kind, 20, -Math.PI / 2, k => ({ a: Math.sin(k * Math.PI) * 0.25, lift: 6 * Math.sin(k * Math.PI) }));
            const w = world(who);
            burst(w.x, w.y - 46, color || 0x8fd0ff, 10, { speed: 1.6, life: 18 });
        } else if (kind !== "fists") hold(who, kind, 12, dir, k => ({ a: -0.3 + 0.3 * out(k), d: 6 * out(k) }));
    };

    fx.hit = (target, color = 0xffe08a, heavy) => {
        const w = world(target);
        burst(w.x, w.y, color, heavy ? 22 : 10, { speed: rand(2, 5), life: 18 });
        burst(w.x, w.y, 0xffffff, heavy ? 8 : 4, { speed: rand(1, 3), life: 10 });
        add(9, (t, k) => {
            const r = (heavy ? 34 : 22) * (0.5 + k);
            for (let i = 0; i < 4; i++) {
                const a = i * Math.PI / 2 + Math.PI / 4;
                path(glow, [{ x: w.x + Math.cos(a) * r * 0.3, y: w.y + Math.sin(a) * r * 0.3 },
                    { x: w.x + Math.cos(a) * r, y: w.y + Math.sin(a) * r }], color, 3 * (1 - k) + 0.5, 1 - k);
            }
            circle(glow, w.x, w.y, (heavy ? 14 : 9) * (1 - k), 0xffffff, 0.8 * (1 - k));
        });
    };

    const SHOTS = {
        arrow: { speed: 16, sound: "Bow3", hit: "Blow3", color: 0xe8d9a0 },
        fire: { speed: 9, sound: "Fire2", hit: "Fire3", color: 0xff7a1a },
        frost: { speed: 10, sound: "Ice2", hit: "Ice4", color: 0x7fd4ff },
        shadow: { speed: 9, sound: "Darkness3", hit: "Darkness1", color: 0x9b4dff },
        arcane: { speed: 12, sound: "Magic1", hit: "Magic2", color: 0xd76bff },
        holy: { speed: 12, sound: "Saint5", hit: "Saint3", color: 0xffe680 },
        hammer: { speed: 9, sound: "Wind7", hit: "Hammer", color: 0xffd34d },
        knife: { speed: 15, sound: "Wind4", hit: "Slash1", color: 0xdfe8ff },
        rock: { speed: 8, sound: "Wind1", hit: "Earth1", color: 0x9a8a72 },
        web: { speed: 9, sound: "Twine", hit: "Paralyze2", color: 0xf2f2f2 },
        poison: { speed: 9, sound: "Poison", hit: "Poison", color: 0x6fdc3c }
    };

    // Devuelve los fotogramas que tarda en llegar
    fx.projectile = (from, to, kind, onHit, opts = {}) => {
        const s = SHOTS[kind] || SHOTS.arcane;
        const a = world(from), b0 = world(to);
        const dur = Math.max(6, Math.round(Math.hypot(b0.x - a.x, b0.y - a.y) / s.speed));
        if (!opts.quiet) sound(s.sound, 60);
        let pos = a;
        add(dur, (t, k) => {
            const b = world(to);
            const prev = pos;
            const arc = kind === "rock" || kind === "hammer" ? -Math.sin(k * Math.PI) * 36 : 0;
            pos = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + arc };
            const ang = Math.atan2(pos.y - prev.y, pos.x - prev.x);
            const c = Math.cos(ang), n = Math.sin(ang);
            const at = (f, side = 0) => ({ x: pos.x + c * f - n * side, y: pos.y + n * f + c * side });
            if (kind === "arrow") {
                path(air, [at(-22), at(4)], 0x6b4a2a, 2.5, 1);
                path(air, [at(-2, 4), at(8), at(-2, -4)], s.color, 2.5, 1);
                path(air, [at(-26, 4), at(-20), at(-26, -4)], 0xffffff, 2, 0.9);
                path(glow, [at(-44), at(-20)], opts.color || s.color, 3, 0.35);
            } else if (kind === "knife") {
                const r = t * 0.9;
                path(air, [{ x: pos.x - Math.cos(r) * 9, y: pos.y - Math.sin(r) * 9 }, { x: pos.x + Math.cos(r) * 9, y: pos.y + Math.sin(r) * 9 }], s.color, 3, 1);
                path(glow, [at(-22), pos], s.color, 2, 0.3);
            } else if (kind === "rock") {
                circle(air, pos.x, pos.y, 8, 0x6f6252, 1);
                circle(air, pos.x - 2, pos.y - 2, 4, s.color, 1);
            } else if (kind === "hammer") {
                const r = t * 0.55, h = { x: pos.x + Math.cos(r) * 9, y: pos.y + Math.sin(r) * 9 };
                path(air, [{ x: pos.x - Math.cos(r) * 11, y: pos.y - Math.sin(r) * 11 }, h], 0x8a6a3a, 4, 1);
                circle(air, h.x, h.y, 7, s.color, 1);
                circle(glow, pos.x, pos.y, 18, s.color, 0.3);
            } else if (kind === "web") {
                ring(air, pos.x, pos.y, 8, s.color, 0.9, 1.5);
                for (let i = 0; i < 4; i++) {
                    const r = i * Math.PI / 4;
                    path(air, [{ x: pos.x - Math.cos(r) * 10, y: pos.y - Math.sin(r) * 10 }, { x: pos.x + Math.cos(r) * 10, y: pos.y + Math.sin(r) * 10 }], s.color, 1, 0.9);
                }
            } else {
                const size = opts.big ? 1.6 : 1;
                circle(glow, pos.x, pos.y, 15 * size + Math.sin(t) * 2, s.color, 0.35);
                circle(glow, pos.x, pos.y, 9 * size, s.color, 0.8);
                circle(air, pos.x, pos.y, 4 * size, 0xffffff, 0.95);
                for (let i = 0; i < 3; i++) spark(pos.x + rand(-4, 4), pos.y + rand(-4, 4), s.color,
                    { speed: rand(0.2, 1.2), life: 18, size: rand(2, 4) * size, up: kind === "fire" ? 0.6 : 0, shape: kind === "frost" ? "diamond" : null });
            }
        }, {
            delay: opts.delay,
            end: () => {
                const b = world(to);
                sound(s.hit, 65);
                burst(b.x, b.y, s.color, kind === "arrow" || kind === "knife" ? 8 : 20, { speed: rand(1.5, 4), life: 22, shape: kind === "frost" ? "diamond" : null });
                if (onHit) onHit();
            }
        });
        return dur + (opts.delay || 0);
    };

    // Rayo entre dos puntos, parpadeando
    fx.lightning = (from, to, color = 0x8fd0ff, delay = 0) => {
        add(16, (t, k) => {
            if (t === 1) {
                sound("Thunder2", 60, 130);
                const b = world(to);
                burst(b.x, b.y, color, 14, { speed: rand(2, 5), life: 16 });
            }
            const pts = jagged(world(from), world(to), 13);
            path(glow, pts, color, 9 * (1 - k) + 2, 0.4 * (1 - k));
            path(glow, pts, color, 3.5, 1 - k);
            path(air, pts, 0xffffff, 1.5, 1 - k);
        }, { delay });
    };

    fx.explosion = (pos, radius = 2, color = 0xff7a1a, silent) => {
        const w = world(pos), r = radius * 48;
        if (!silent) sound("Explosion1", 70);
        shake(radius >= 2 ? 4 : 2);
        burst(w.x, w.y, color, 45, { speed: rand(2, 7), life: 32, size: rand(2, 6) });
        burst(w.x, w.y, 0xffe9a0, 20, { speed: rand(1, 5), life: 22 });
        burst(w.x, w.y, 0x444444, 22, { speed: rand(0.5, 2), life: 45, size: rand(5, 10), add: false, up: 0.8 });
        add(22, (t, k) => {
            const e = 1 - Math.pow(1 - k, 3);
            disc(glow, w.x, w.y, r * e, color, 0.45 * (1 - k));
            disc(glow, w.x, w.y, r * e * 0.55, 0xffe9a0, 0.7 * (1 - k));
            ring(air, w.x, w.y, r * e, 0xfff0c0, 1 - k, 4 * (1 - k) + 1, 0.62);
        });
        add(120, (t, k) => disc(ground, w.x, w.y + 8, r * 0.7, 0x1a120c, 0.35 * (1 - k)));
    };

    // Onda que se abre alrededor
    fx.nova = (pos, radius, color, kind) => {
        const w = feet(pos), r = radius * 48;
        sound(kind === "frost" ? "Ice6" : kind === "earth" ? "Earth3" : kind === "holy" ? "Saint7" : "Wind9", 75);
        if (kind === "earth") shake(6);
        add(26, (t, k) => {
            const e = 1 - Math.pow(1 - k, 2);
            disc(ground, w.x, w.y, r * e, color, 0.35 * (1 - k));
            ring(glow, w.x, w.y, r * e, color, 1 - k, 8 * (1 - k) + 1, 0.62);
            ring(air, w.x, w.y, r * e * 0.93, 0xffffff, 0.7 * (1 - k), 2, 0.62);
        });
        for (let i = 0; i < 40; i++) {
            const a = i / 40 * TAU;
            spark(w.x + Math.cos(a) * 14, w.y + Math.sin(a) * 9, color,
                { angle: a, speed: r / 24, life: 26, size: rand(2, 5), shape: kind === "frost" ? "diamond" : null, add: kind !== "earth", up: kind === "earth" ? 1.5 : 0, gravity: kind === "earth" ? 0.15 : 0 });
        }
        if (kind === "frost" || kind === "earth") {
            const spikes = Array.from({ length: 14 }, () => ({ a: rand(0, TAU), d: rand(0.35, 0.95), h: rand(14, 30) }));
            add(48, (t, k) => {
                for (const s of spikes) {
                    const x = sx(w.x + Math.cos(s.a) * r * s.d), y = sy(w.y + Math.sin(s.a) * r * s.d * 0.62);
                    const h = s.h * Math.min(1, t / 8);
                    air.beginFill(kind === "frost" ? 0xbfeaff : 0x8a7358, 0.9 * Math.min(1, (1 - k) * 3));
                    air.drawPolygon([x - 5, y, x, y - h, x + 5, y]);
                    air.endFill();
                }
            }, { delay: 6 });
        }
    };

    fx.whirl = (who, color = 0xffffff, radius = 1.8) => {
        sound("Wind5", 70, 120);
        add(30, (t, k) => {
            const w = world(who);
            for (let i = 0; i < 3; i++) {
                const a = t * 0.55 + i * TAU / 3;
                crescent(glow, w.x, w.y + 6, radius * 40, a, a + 1.6, color, 0.7 * (1 - k), 18);
                crescent(air, w.x, w.y + 6, radius * 34, a, a + 1.3, 0xffffff, 0.6 * (1 - k), 5);
            }
            if (t % 3 === 0) spark(w.x + rand(-30, 30), w.y + rand(0, 20), 0xc8b89a, { up: 1, add: false, size: rand(2, 5) });
        });
    };

    // Lluvia de flechas, fuego o meteorito sobre una zona
    fx.rain = (pos, radius, kind, duration = 60) => {
        const w = world(pos), r = radius * 48;
        const color = kind === "fire" ? 0xff7a1a : kind === "arrow" ? 0xe8d9a0 : 0x9b4dff;
        sound(kind === "arrow" ? "Bow4" : "Fire7", 70);
        add(duration, (t, k) => {
            disc(ground, w.x, w.y, r, color, 0.18 * Math.min(1, (1 - k) * 3));
            ring(ground, w.x, w.y, r, color, 0.6 * Math.min(1, (1 - k) * 3), 2, 0.62);
        });
        for (let i = 0; i < 26; i++) {
            const a = rand(0, TAU), d = Math.sqrt(Math.random());
            const to = { x: w.x + Math.cos(a) * r * d, y: w.y + Math.sin(a) * r * d * 0.62 };
            add(12, (t, k) => {
                const y = to.y - 190 * (1 - k), x = to.x - 40 * (1 - k);
                if (kind === "arrow") path(air, [{ x: x - 5, y: y - 22 }, { x, y }], color, 2.5, 1);
                else {
                    path(glow, [{ x: x - 9, y: y - 36 }, { x, y }], color, 6, 0.5);
                    circle(air, x, y, 4, 0xfff0c0, 1);
                }
            }, { delay: i * (duration - 16) / 26, end: () => { burst(to.x, to.y, color, kind === "arrow" ? 4 : 10, { up: 1, life: 16 }); if (i % 6 === 0) sound(kind === "arrow" ? "Blow3" : "Fire4", 40); } });
        }
    };

    fx.meteor = (pos, radius, onHit) => {
        const w = world(pos);
        sound("Fire8", 70, 80);
        add(34, (t, k) => {
            const e = k * k;
            const x = w.x - 260 * (1 - e), y = w.y - 340 * (1 - e);
            disc(ground, w.x, w.y, radius * 48 * (0.4 + 0.6 * k), 0x000000, 0.3 * k);
            circle(glow, x, y, 34, 0xff5a10, 0.45);
            circle(glow, x, y, 22, 0xffa030, 0.8);
            circle(air, x, y, 13, 0x5a2a14, 1);
            circle(air, x - 3, y - 3, 6, 0xffd070, 1);
            for (let i = 0; i < 5; i++) spark(x + rand(-12, 12), y + rand(-12, 12), 0xff7a1a, { speed: rand(0.2, 1), life: 24, size: rand(4, 8) });
        }, { end: () => { fx.explosion(pos, radius, 0xff6a10); shake(8); if (onHit) onHit(); } });
        return 34;
    };

    fx.pillar = (who, color = 0xffe680, height = 190) => {
        add(34, (t, k) => {
            const w = feet(who), a = Math.sin(Math.PI * Math.min(1, k * 1.2));
            for (const [width, alpha] of [[44, 0.2], [26, 0.35], [10, 0.7]]) {
                glow.beginFill(color, alpha * a);
                glow.drawRect(sx(w.x) - width / 2, sy(w.y) - height, width, height);
                glow.endFill();
            }
            disc(glow, w.x, w.y, 30, color, 0.6 * a, 0.45);
            if (t % 2 === 0) spark(w.x + rand(-18, 18), w.y - rand(0, 40), color, { speed: 0.2, up: rand(1.5, 3), life: 30, drag: 1 });
        });
    };

    fx.heal = who => {
        sound("Heal3", 70);
        add(40, (t, k) => {
            const w = feet(who);
            ring(glow, w.x, w.y, 24, 0x6dff7a, 1 - k, 3, 0.45);
            disc(glow, w.x, w.y, 24, 0x6dff7a, 0.25 * (1 - k), 0.45);
            if (t % 3 === 0 && k < 0.7) spark(w.x + rand(-20, 20), w.y - rand(0, 30), 0x8dff9a, { speed: 0, up: rand(0.8, 1.8), life: 30, drag: 1, size: rand(3, 5), shape: "cross" });
        });
    };

    fx.buff = (who, color) => {
        sound("Up4", 55, 120);
        add(36, (t, k) => {
            const w = feet(who);
            ring(glow, w.x, w.y - k * 46, 24 * (1 - k * 0.3), color, 1 - k, 3, 0.45);
            ring(glow, w.x, w.y - Math.max(0, k - 0.25) * 60, 24, color, 0.7 * (1 - k), 2, 0.45);
            if (t % 3 === 0) spark(w.x + rand(-18, 18), w.y - rand(0, 20), color, { speed: 0, up: rand(1, 2.5), life: 26, drag: 1 });
        });
    };

    fx.debuff = (who, color) => {
        add(30, (t, k) => {
            const w = world(who);
            for (let i = 0; i < 3; i++) {
                const a = t * 0.25 + i * TAU / 3;
                circle(glow, w.x + Math.cos(a) * 18, w.y - 30 + Math.sin(a) * 6 + k * 24, 4, color, 1 - k);
            }
        });
    };

    // Burbuja protectora mientras dure "alive()"
    fx.bubble = (who, color, alive) => {
        sound("Barrier", 60);
        const e = add(100000, t => {
            if (!alive()) { e.t = e.dur; return; }
            const w = world(who), pulse = 1 + Math.sin(t * 0.08) * 0.04;
            circle(glow, w.x, w.y, 30 * pulse, color, 0.14);
            ring(glow, w.x, w.y, 30 * pulse, color, 0.8, 2);
            ring(air, w.x - 8, w.y - 9, 8, 0xffffff, 0.35, 2);
        });
    };

    fx.shout = (who, color = 0xff5a3a) => {
        sound("Monster6", 60, 130);
        for (let i = 0; i < 3; i++) add(22, (t, k) => {
            const w = world(who);
            ring(glow, w.x, w.y - 8, 14 + k * 70, color, 1 - k, 4 * (1 - k) + 1, 0.62);
        }, { delay: i * 6 });
    };

    fx.cloud = (pos, radius, color, duration) => {
        const w = feet(pos), r = radius * 48;
        sound("Fog1", 60);
        add(duration, (t, k) => {
            disc(ground, w.x, w.y, r, color, 0.2 * Math.min(1, (1 - k) * 4));
            ring(ground, w.x, w.y, r * (0.96 + Math.sin(t * 0.1) * 0.04), color, 0.6 * Math.min(1, (1 - k) * 4), 2, 0.62);
            if (t % 3 === 0) spark(w.x + rand(-r, r) * 0.8, w.y + rand(-r, r) * 0.45, color, { speed: 0.2, up: rand(0.4, 1.4), life: 36, drag: 1, size: rand(3, 6) });
        });
    };

    fx.dash = (who, from, to, color = 0xffffff) => {
        sound("Move1", 70, 130);
        const a = world(from), b = world(to);
        add(18, (t, k) => {
            path(glow, [a, b], color, 16 * (1 - k), 0.35 * (1 - k));
            path(air, [a, b], 0xffffff, 3 * (1 - k), 0.7 * (1 - k));
        });
        for (let i = 0; i <= 8; i++) spark(a.x + (b.x - a.x) * i / 8, a.y + 20 + (b.y - a.y) * i / 8, 0xc8b89a, { add: false, up: 0.6, size: rand(3, 6), speed: 0.6 });
    };

    fx.smoke = who => {
        sound("Wind1", 60, 130);
        const w = world(who);
        burst(w.x, w.y + 8, 0x2a2633, 36, { speed: rand(0.5, 2.5), life: 40, size: rand(6, 11), add: false });
    };

    fx.death = who => {
        const w = world(who);
        burst(w.x, w.y, 0xbdb6c8, 22, { speed: rand(0.3, 1.5), up: 1.2, life: 42, size: rand(2, 5), add: false });
        burst(w.x, w.y, 0xfff0c0, 12, { up: 1.6, life: 34 });
    };

    fx.levelUp = who => {
        sound("Up5", 90);
        fx.pillar(who, 0xffd34d, 260);
        fx.nova(who, 2.2, 0xffd34d, "holy");
    };

    // Aviso en el suelo de un ataque enemigo: se llena y entonces golpea
    fx.telegraph = (pos, radius, frames, onEnd, color = 0xff2a2a) => {
        const w = feet(pos), r = radius * 48;
        add(frames, (t, k) => {
            disc(ground, w.x, w.y, r, color, 0.16);
            disc(ground, w.x, w.y, r * k, color, 0.34);
            ring(ground, w.x, w.y, r, color, 0.95, 2, 0.62);
        }, { end: onEnd });
    };

    // Brillo de un cadáver con botín mientras "alive()"
    fx.sparkle = (pos, alive) => {
        const w = feet(pos);
        const e = add(100000, t => {
            if (!alive()) { e.t = e.dur; return; }
            const a = 0.5 + Math.sin(t * 0.1) * 0.3;
            disc(ground, w.x, w.y - 6, 17, 0xffd34d, a * 0.35, 0.45);
            circle(air, w.x, w.y - 12, 6, 0x6b4a2a, 1);
            circle(air, w.x, w.y - 14, 3, 0xffd34d, 1);
            if (t % 8 === 0) spark(w.x + rand(-14, 14), w.y - rand(6, 26), 0xffe680, { speed: 0, up: 0.5, life: 30, drag: 1, shape: "cross" });
        });
    };

    // Marca bajo los pies del objetivo (se dibuja cada fotograma desde el combate)
    fx.marker = (who, color, t) => {
        const w = feet(who), s = 1 + Math.sin(t * 0.12) * 0.05;
        ring(ground, w.x, w.y - 3, 25 * s, color, 0.95, 2.5, 0.45);
        disc(ground, w.x, w.y - 3, 25 * s, color, 0.18, 0.45);
    };
    fx.status = (who, kind, t) => {
        const w = world(who);
        if (kind === "stun") {
            for (let i = 0; i < 3; i++) {
                const a = t * 0.15 + i * TAU / 3;
                circle(air, w.x + Math.cos(a) * 15, w.y - 30 + Math.sin(a) * 5, 3.5, 0xffe14d, 1);
            }
        } else if (kind === "slow" && t % 9 === 0) spark(w.x + rand(-14, 14), w.y + rand(-10, 16), 0x9fdcff, { speed: 0, up: -0.3, life: 26, drag: 1, shape: "diamond" });
        else if (kind === "poison" && t % 10 === 0) spark(w.x + rand(-12, 12), w.y, 0x6fdc3c, { speed: 0.2, up: 0.8, life: 26 });
        else if (kind === "burn" && t % 6 === 0) spark(w.x + rand(-12, 12), w.y + rand(0, 12), 0xff7a1a, { speed: 0.2, up: 1.2, life: 20 });
        else if (kind === "bleed" && t % 12 === 0) spark(w.x + rand(-10, 10), w.y, 0xc41818, { speed: 0.4, gravity: 0.2, life: 24, add: false });
        else if (kind === "shadow" && t % 10 === 0) spark(w.x + rand(-12, 12), w.y, 0x9b4dff, { speed: 0.2, up: 0.8, life: 28 });
        else if (kind === "root") {
            for (let i = 0; i < 5; i++) path(air, [{ x: w.x - 18 + i * 9, y: w.y + 26 }, { x: w.x - 10 + i * 5, y: w.y + 6 }], 0xf2f2f2, 1.5, 0.9);
        }
    };

    // Flecha que señala en una dirección alrededor del personaje
    fx.arrow = (who, angle, radius, color) => {
        const w = world(who), c = Math.cos(angle), n = Math.sin(angle);
        const at = (f, side) => [sx(w.x + c * f - n * side), sy(w.y + 6 + n * f + c * side)];
        air.lineStyle(1.5, 0x1b1406, 0.9);
        air.beginFill(color, 0.92);
        air.drawPolygon([...at(radius + 14, 0), ...at(radius - 2, -9), ...at(radius + 2, 0), ...at(radius - 2, 9)]);
        air.endFill();
        air.lineStyle(0);
    };
    // Cosa que se puede recoger del suelo (una seta brillante)
    fx.pickup = (pos, t, style = "seta") => {
        const w = world(pos), x = sx(w.x), y = sy(w.y + 8);
        disc(ground, w.x, w.y + 14, 15, 0x7fffee, 0.22 + Math.sin(t * 0.09) * 0.1, 0.45);
        const poly = (color, points) => { air.beginFill(color, 1); air.drawPolygon(points); air.endFill(); };
        const circle = (color, cx, cy, r) => { air.beginFill(color, 1); air.drawCircle(cx, cy, r); air.endFill(); };
        air.lineStyle(1, 0x1b1620, 1);
        if (style === "flor") {
            air.lineStyle(2, 0x3f8f4a, 1); air.moveTo(x, y + 9); air.lineTo(x, y - 3);
            air.lineStyle(1, 0x1b1620, 1);
            poly(0x3f8f4a, [x, y + 5, x + 8, y, x + 3, y + 7]);
            for (let i = 0; i < 5; i++) circle(0xcfe4ff, x + Math.cos(i * 1.257) * 5, y - 5 + Math.sin(i * 1.257) * 5, 3.6);
            circle(0xffd34d, x, y - 5, 2.8);
        } else if (style === "cristal") {
            poly(0x9fe8ff, [x - 2, y + 9, x - 6, y - 2, x - 1, y - 14, x + 4, y - 2, x + 2, y + 9]);
            poly(0x6fc4f0, [x + 3, y + 9, x + 4, y, x + 9, y - 5, x + 11, y + 2, x + 8, y + 9]);
            poly(0xd8f6ff, [x - 9, y + 9, x - 11, y + 2, x - 7, y - 2, x - 4, y + 9]);
        } else if (style === "chatarra") {
            air.lineStyle(3, 0xb8a06a, 1);
            for (let i = 0; i < 4; i++) { air.moveTo(x - 7, y + 8 - i * 5); air.lineTo(x + 7, y + 5 - i * 5); air.lineTo(x - 7, y + 3 - i * 5); }
        } else {
            air.beginFill(0xe9dcc0, 1); air.drawRect(x - 3, y - 2, 6, 10); air.endFill();
            poly(0xc8382c, [x - 11, y, x - 8, y - 7, x, y - 11, x + 8, y - 7, x + 11, y]);
            air.lineStyle(0);
            for (const [dx, dy] of [[-5, -4], [2, -7], [6, -3]]) circle(0xfff4e0, x + dx, y + dy, 1.6);
        }
        air.lineStyle(0);
        if (t % 24 === 0) spark(w.x + rand(-12, 12), w.y, 0xbffff4, { speed: 0, up: 0.5, life: 30, drag: 1, shape: "cross" });
    };

    fx.sound = sound;
    fx.shake = shake;
    V.fx = fx;

    // ---------- Capas y actualización ----------
    function layer(tilemap, z, blend) {
        const holder = new Sprite();
        holder.z = z;
        const g = new PIXI.Graphics();
        if (blend) g.blendMode = PIXI.BLEND_MODES.ADD;
        holder.addChild(g);
        tilemap.addChild(holder);
        return g;
    }

    const _createSpriteset = Scene_Map.prototype.createSpriteset;
    Scene_Map.prototype.createSpriteset = function() {
        _createSpriteset.call(this);
        const tilemap = this._spriteset._tilemap;
        list.length = 0;
        parts.length = 0;
        ground = layer(tilemap, 1.5);
        icons = new Sprite();
        icons.z = 8;
        tilemap.addChild(icons);
        air = layer(tilemap, 8);
        glow = layer(tilemap, 8, true);
    };

    // Se dibuja todo en cada fotograma; los demás plugins añaden en "V.fx.frame"
    fx.frame = [];
    const _update = Scene_Map.prototype.update;
    Scene_Map.prototype.update = function() {
        _update.call(this);
        if (!ground) return;
        ground.clear();
        air.clear();
        glow.clear();
        for (const f of fx.frame) f();
        for (let i = 0; i < list.length; i++) {
            const e = list[i];
            if (e.delay > 0) { e.delay--; continue; }
            e.t++;
            if (e.t <= e.dur) e.draw(e.t, Math.min(1, e.t / e.dur));
            if (e.t >= e.dur) {
                list.splice(i--, 1);
                if (e.end) e.end();
            }
        }
        for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            if (++p.life >= p.max) { parts.splice(i--, 1); continue; }
            p.vx *= p.drag;
            p.vy = p.vy * p.drag + p.g;
            p.x += p.vx;
            p.y += p.vy;
            const a = 1 - p.life / p.max, g = p.add ? glow : air, r = p.r * (0.4 + a * 0.6);
            const x = sx(p.x), y = sy(p.y);
            g.beginFill(p.color, p.add ? a : a * 0.85);
            if (p.shape === "diamond") g.drawPolygon([x, y - r * 1.8, x + r, y, x, y + r * 1.8, x - r, y]);
            else if (p.shape === "cross") { g.drawRect(x - r / 3, y - r, r * 2 / 3, r * 2); g.drawRect(x - r, y - r / 3, r * 2, r * 2 / 3); }
            else g.drawCircle(x, y, r);
            g.endFill();
        }
    };
})();
