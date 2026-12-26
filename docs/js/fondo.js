// El portal de la pantalla de entrada del juego, como fondo de la web
(() => {
"use strict";
    const sheet = (w, h, draw) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        draw(c.getContext("2d"), w, h);
        return c;
    };
    const dot = rgb => sheet(64, 64, x => {
        const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, `rgba(${rgb},1)`);
        g.addColorStop(0.25, `rgba(${rgb},.55)`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        x.fillStyle = g;
        x.fillRect(0, 0, 64, 64);
    });
    // Azar repetible: el paisaje sale igual siempre
    let seed = 7;
    const rnd = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (seed / 2147483647) * (a - b); };

    const PX = 640, PY = 328, RX = 128, RY = 166;

    function swirl(arms, rgb, width) {
        return sheet(512, 512, x => {
            x.translate(256, 256);
            x.lineCap = "round";
            for (let a = 0; a < arms; a++) {
                const off = a / arms * Math.PI * 2 + rnd(0.5);
                for (let i = 0; i < 90; i++) {
                    const k = i / 90, r = 8 + k * 244, ang = off + k * 5.2;
                    x.strokeStyle = `rgba(${rgb},${(1 - k) * 0.22 + 0.02})`;
                    x.lineWidth = width * (0.3 + Math.sin(k * Math.PI)) + rnd(3);
                    x.beginPath();
                    x.arc(0, 0, r, ang, ang + 0.34);
                    x.stroke();
                }
            }
        });
    }

    function sky() {
        return sheet(1360, 760, (x, w, h) => {
            const g = x.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, "#04030c");
            g.addColorStop(0.55, "#150f35");
            g.addColorStop(0.8, "#2a1650");
            g.addColorStop(1, "#07050f");
            x.fillStyle = g;
            x.fillRect(0, 0, w, h);
            x.globalCompositeOperation = "lighter";
            const cloud = [dot("110,60,190"), dot("40,90,170"), dot("160,50,120"), dot("50,150,160")];
            for (let i = 0; i < 90; i++) {
                const s = rnd(420, 120), cx = rnd(w), cy = rnd(h * 0.75);
                x.globalAlpha = rnd(0.13, 0.03);
                x.drawImage(cloud[i % 4], cx - s / 2, cy - s / 4, s, s / 2);
            }
            x.globalAlpha = 1;
            x.fillStyle = "#cfd6ff";
            for (let i = 0; i < 420; i++) {
                x.globalAlpha = rnd(0.7, 0.1);
                x.fillRect(rnd(w), rnd(h * 0.72), rnd(2, 0.6), rnd(2, 0.6));
            }
        });
    }

    const ridge = (x, base, amp, color, step) => {
        x.fillStyle = color;
        x.beginPath();
        x.moveTo(0, 760);
        for (let px = 0; px <= 1360; px += step) {
            const center = Math.min(1, Math.abs(px - 680) / 520); // valle tras el portal
            x.lineTo(px, base - rnd(amp) * center - amp * 0.6 * center);
        }
        x.lineTo(1360, 760);
        x.fill();
    };

    // Arco de piedra con runas y escalinata
    function stonework() {
        return sheet(1280, 720, x => {
            const stone = (pts, light) => {
                x.beginPath();
                pts.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py));
                x.closePath();
                const g = x.createLinearGradient(pts[0][0], 0, pts[0][0] + 90, 0);
                g.addColorStop(0, light ? "#2d2a4a" : "#1c1a32");
                g.addColorStop(1, "#0b0a18");
                x.fillStyle = g;
                x.fill();
                x.strokeStyle = "#6a5f9a66";
                x.lineWidth = 1.5;
                x.stroke();
            };
            // Anillo de dovelas, roto en la clave
            for (let i = 0; i < 26; i++) {
                const a0 = Math.PI * (0.82 + i * 1.36 / 26), a1 = a0 + Math.PI * 1.36 / 26 - 0.018;
                if (i === 12 || i === 13) continue;
                const out = 46 + rnd(16);
                const p = (a, extra) => [PX + Math.cos(a) * (RX + extra), PY + Math.sin(a) * (RY + extra)];
                stone([p(a0, 6), p(a0, out), p(a1, out + rnd(8, -6)), p(a1, 6)], i < 13);
            }
            // Pilares con forma de colmillo
            for (const side of [-1, 1]) {
                const at = (dx, y) => [PX + side * dx, y];
                stone([at(128, 560), at(146, 430), at(158, 352), at(214, 372), at(232, 470), at(226, 560)], side < 0);
                stone([at(206, 560), at(238, 250), at(262, 150), at(270, 300), at(300, 560)], side < 0);
                stone([at(288, 560), at(322, 392), at(352, 560)], side < 0);
            }
            // Escalones
            for (let i = 0; i < 4; i++) {
                const y = 540 + i * 24, half = 250 + i * 62;
                stone([[PX - half, y + 26], [PX - half + 26, y], [PX + half - 26, y], [PX + half, y + 26]], false);
                x.fillStyle = "#8d7fc433";
                x.fillRect(PX - half + 28, y, (half - 28) * 2, 2);
            }
        });
    }
    const RUNES = ["ᚨ", "ᚱ", "ᛉ", "ᛟ", "ᚦ", "ᛇ", "ᛗ", "ᛜ", "ᚺ", "ᛏ", "ᛒ", "ᛞ"];

    class Portal {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext("2d");
            seed = 7;
            this.sky = sky();
            this.far = sheet(1360, 760, x => ridge(x, 600, 190, "#140f30", 34));
            this.near = sheet(1360, 760, x => ridge(x, 690, 150, "#0a0819", 26));
            this.arch = stonework();
            this.swirlA = swirl(5, "150,110,255", 15);
            this.swirlB = swirl(7, "99,216,208", 7);
            this.glow = { violet: dot("140,90,255"), teal: dot("99,216,208"), gold: dot("255,206,120"), white: dot("255,255,255") };
            this.motes = Array.from({ length: 260 }, () => this.spawn({}, true));
            this.embers = Array.from({ length: 90 }, () => ({ x: rnd(1280), y: rnd(720), s: rnd(5, 1.5), v: rnd(26, 8), p: rnd(6.3) }));
            this.rocks = Array.from({ length: 9 }, (_, i) => ({ x: (i % 2 ? rnd(330, 40) : rnd(1240, 950)), y: rnd(420, 90), s: rnd(34, 9), p: rnd(6.3),
                pts: Array.from({ length: 6 }, () => rnd(1.3, 0.6)) }));
            this.mx = this.my = this.tx = this.ty = 0;
            this.surge = 0;
            this.time = 0;
        }
        spawn(m, anywhere) {
            m.a = rnd(Math.PI * 2);
            m.r = anywhere ? rnd(2.6, 0.1) : rnd(2.8, 1.5);
            m.v = rnd(0.34, 0.08);
            m.s = rnd(11, 3);
            m.kind = rnd() < 0.55 ? "teal" : rnd() < 0.6 ? "violet" : "gold";
            return m;
        }
        frame(dt, quality) {
            const x = this.ctx, W = this.canvas.width, H = this.canvas.height, g = this.glow;
            const t = this.time += dt;
            this.mx += (this.tx - this.mx) * 0.04;
            this.my += (this.ty - this.my) * 0.04;
            const boost = 1 + this.surge * 5;
            const s = Math.max(W / 1280, H / 720) * (1 + this.surge * this.surge * 1.4);
            const at = (depth, fn) => {
                x.setTransform(s, 0, 0, s, W / 2 - PX * s - this.mx * depth * s, H / 2 - 360 * s + (360 - PY) * (s - Math.max(W / 1280, H / 720)) - this.my * depth * s);
                fn();
            };
            x.setTransform(1, 0, 0, 1, 0, 0);
            x.globalCompositeOperation = "source-over";
            x.globalAlpha = 1;
            at(5, () => x.drawImage(this.sky, -40, -20));
            const light = (img, cx, cy, w, h, alpha) => { x.globalAlpha = alpha; x.drawImage(img, cx - w / 2, cy - h / 2, w, h); };
            const pulse = 0.5 + Math.sin(t * 1.3) * 0.5;
            // Rayos de luz que giran tras el arco
            at(9, () => {
                x.globalCompositeOperation = "lighter";
                for (let i = 0; i < 12; i++) {
                    const a = i / 12 * Math.PI * 2 + t * 0.045;
                    x.save();
                    x.translate(PX, PY);
                    x.rotate(a);
                    light(g.violet, 330, 0, 640, 34 + Math.sin(t + i * 2) * 14, 0.2 + this.surge * 0.5);
                    x.restore();
                }
                light(g.violet, PX, PY, 940, 760, 0.34 + pulse * 0.08);
                x.globalCompositeOperation = "source-over";
                x.globalAlpha = 1;
                x.drawImage(this.far, -40, -20);
            });
            // Rocas flotantes
            at(16, () => {
                for (const r of this.rocks) {
                    const y = r.y + Math.sin(t * 0.6 + r.p) * 9;
                    x.globalAlpha = 1;
                    const pts = r.pts.map((k, i) => {
                        const a = i / r.pts.length * Math.PI * 2;
                        return [r.x + Math.cos(a) * r.s * k, y + Math.sin(a) * r.s * k * (a < Math.PI ? 1.6 : 0.55)];
                    });
                    const face = (list, color) => {
                        x.fillStyle = color;
                        x.beginPath();
                        list.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py));
                        x.fill();
                    };
                    face(pts, "#120e29");
                    face([pts[3], pts[4], pts[5], pts[0], [r.x, y + r.s * 0.15]], "#2b2255");
                    face([pts[3], pts[4], [r.x, y + r.s * 0.15]], "#3b2f70");
                    x.globalCompositeOperation = "lighter";
                    light(g.teal, r.x, y + r.s * 1.8, r.s * 1.6, r.s * 0.8, 0.3);
                    x.globalCompositeOperation = "source-over";
                }
                x.globalAlpha = 1;
                x.drawImage(this.near, -40, -20);
            });
            // El interior del portal: otro mundo
            at(12, () => {
                x.save();
                x.beginPath();
                x.ellipse(PX, PY, RX + 8, RY + 8, 0, 0, Math.PI * 2);
                x.clip();
                const bg = x.createRadialGradient(PX, PY, 10, PX, PY, RY);
                bg.addColorStop(0, "#fff1cf");
                bg.addColorStop(0.16, "#b48bff");
                bg.addColorStop(0.5, "#3b1f8a");
                bg.addColorStop(1, "#0b0624");
                x.globalAlpha = 1;
                x.fillStyle = bg;
                x.fillRect(PX - RX - 9, PY - RY - 9, RX * 2 + 18, RY * 2 + 18);
                x.globalCompositeOperation = "lighter";
                const spin = (img, angle, size, alpha) => {
                    x.save();
                    x.translate(PX, PY);
                    x.scale(RX / RY, 1);
                    x.rotate(angle);
                    x.globalAlpha = alpha;
                    x.drawImage(img, -size / 2, -size / 2, size, size);
                    x.restore();
                };
                spin(this.swirlA, -t * 0.34 * boost, 470, 0.95);
                spin(this.swirlB, -t * 0.62 * boost, 420, 0.7);
                spin(this.swirlA, t * 0.13, 300, 0.45);
                light(g.gold, PX, PY, 190 + pulse * 40, 220 + pulse * 40, 0.75);
                light(g.white, PX, PY, 70 + pulse * 16, 90 + pulse * 16, 0.9);
                x.restore();
                x.globalCompositeOperation = "lighter";
                // Borde de energía
                for (let i = 0; i < 3; i++) {
                    x.globalAlpha = 0.65 - i * 0.18;
                    x.strokeStyle = i ? "#8a5bff" : "#bdf8f3";
                    x.lineWidth = 2 + i * 5;
                    x.beginPath();
                    for (let k = 0; k <= 90; k++) {
                        const a = k / 90 * Math.PI * 2;
                        const w = Math.sin(a * 9 + t * 3 + i) * 2.2 + Math.sin(a * 4 - t * 2) * 2;
                        const px = PX + Math.cos(a) * (RX + w), py = PY + Math.sin(a) * (RY + w);
                        if (k) x.lineTo(px, py); else x.moveTo(px, py);
                    }
                    x.stroke();
                }
                x.globalCompositeOperation = "source-over";
                x.globalAlpha = 1;
                x.drawImage(this.arch, 0, 0);
                // Runas que se encienden en cadena
                x.font = "22px serif";
                x.textAlign = "center";
                x.textBaseline = "middle";
                x.globalCompositeOperation = "lighter";
                RUNES.forEach((rune, i) => {
                    const a = Math.PI * (0.87 + i * 1.26 / (RUNES.length - 1));
                    const px = PX + Math.cos(a) * (RX + 29), py = PY + Math.sin(a) * (RY + 29);
                    const lit = Math.pow(0.5 + Math.sin(t * 1.6 - i * 0.55) * 0.5, 2);
                    light(g.teal, px, py, 52, 52, 0.12 + lit * 0.4);
                    x.globalAlpha = 0.35 + lit * 0.65;
                    x.fillStyle = "#bdf8f3";
                    x.fillText(rune, px, py);
                });
                // Cristal de la clave
                const cy = PY - RY - 34 + Math.sin(t * 1.1) * 7;
                light(g.teal, PX, cy, 130, 130, 0.45 + pulse * 0.25);
                x.globalCompositeOperation = "source-over";
                x.globalAlpha = 1;
                x.fillStyle = "#7fe6de";
                x.beginPath();
                x.moveTo(PX, cy - 28);
                x.lineTo(PX + 13, cy);
                x.lineTo(PX, cy + 28);
                x.lineTo(PX - 13, cy);
                x.fill();
                x.fillStyle = "#e8fffd";
                x.beginPath();
                x.moveTo(PX, cy - 28);
                x.lineTo(PX + 3, cy);
                x.lineTo(PX, cy + 28);
                x.lineTo(PX - 13, cy);
                x.fill();
                x.globalCompositeOperation = "lighter";
                light(g.violet, PX, 556, 560, 90, 0.45 + pulse * 0.15);
                // Almas que caen en espiral hacia el portal
                const count = Math.round(this.motes.length * quality);
                for (let i = 0; i < count; i++) {
                    const m = this.motes[i];
                    m.r -= m.v * dt * boost * (0.5 + 0.6 / Math.max(0.35, m.r));
                    m.a -= dt * boost * (0.25 + 0.45 / Math.max(0.3, m.r));
                    if (m.r < 0.08) this.spawn(m);
                    const px = PX + Math.cos(m.a) * RX * m.r * 1.25, py = PY + Math.sin(m.a) * RY * m.r * 0.92;
                    light(g[m.kind], px, py, m.s * 1.7, m.s * 1.7, Math.min(1, m.r * 1.6) * Math.min(1, (2.8 - m.r)) * 0.85);
                }
            });
            // Ascuas en primer plano
            at(34, () => {
                x.globalCompositeOperation = "lighter";
                const count = Math.round(this.embers.length * quality);
                for (let i = 0; i < count; i++) {
                    const e = this.embers[i];
                    e.y -= e.v * dt * boost;
                    if (e.y < -20) { e.y = 740; e.x = rnd(1280); }
                    light(g.gold, e.x + Math.sin(t * 0.8 + e.p) * 18, e.y, e.s * 2.4, e.s * 2.4, 0.35 + Math.sin(t * 3 + e.p) * 0.25);
                }
                x.globalCompositeOperation = "source-over";
                x.globalAlpha = 1;
            });
        }
    }


    const canvas = document.getElementById("fondo");
    const portal = new Portal(canvas);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = () => window.innerWidth < 800;
    function size() {
        const k = small() ? 0.6 : 0.75;
        canvas.width = Math.round(window.innerWidth * k);
        canvas.height = Math.round(window.innerHeight * k);
        portal.frame(0, small() ? 0.4 : 0.8);
    }
    window.addEventListener("resize", size);
    window.addEventListener("mousemove", e => { portal.tx = (e.clientX / window.innerWidth - 0.5) * 2; portal.ty = (e.clientY / window.innerHeight - 0.5) * 2; });
    size();
    let last = performance.now();
    function loop(now) {
        requestAnimationFrame(loop);
        if (still || document.hidden || now - last < 33) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        portal.frame(dt, small() ? 0.4 : 0.8);
    }
    requestAnimationFrame(loop);
})();
