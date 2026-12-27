// ============================================================
// galaxy.js - 120Hz Delta-Time Cosmic Starfield & Cursor Ribbon
// Uses pre-rendered offscreen glow sprites for ultra-low GPU cost
// ============================================================

function createGlowSprite(r, g, b, size = 32) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
    grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.55)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return c;
}

class GalaxyAnimation {
    constructor() {
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d', { alpha: true });
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.stars = [];
        this.warpStars = [];
        this.shootingStars = [];
        this.nextShootTime = performance.now() + 2600 + Math.random() * 3500;
        this.lastTime = performance.now();
        this.pointer = { x: 0, y: 0, tx: 0, ty: 0, sx: -9999, sy: -9999 };
        this.scrollY = window.scrollY || 0;
        this.isPaused = false;
        this.rafId = null;
        this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // Pre-rendered glow sprites (eliminates thousands of radial gradients/sec at 120Hz)
        this.palette = [
            { r: 255, g: 255, b: 255 },
            { r: 255, g: 255, b: 255 },
            { r: 186, g: 230, b: 253 },
            { r: 221, g: 214, b: 254 },
            { r: 253, g: 230, b: 138 },
            { r: 251, g: 207, b: 232 }
        ];
        this.sprites = this.palette.map(c => createGlowSprite(c.r, c.g, c.b, 32));

        this.applyPageMood();
        this.ensureCosmicBackdrop();
        this.setupCanvas();
        this.initStars();
        this.bindEvents();
        this.animate(performance.now());
    }

    applyPageMood() {
        const path = window.location.pathname.toLowerCase();
        if (path.includes('dashboard') || path.includes('admin')) document.body.dataset.page = 'dashboard';
        else if (path.includes('quiz') || path.includes('fds') || path.includes('/os') || path.includes('iot') || path.includes('math')) document.body.dataset.page = 'quiz';
        else document.body.dataset.page = 'home';
    }

    ensureCosmicBackdrop() {
        let backdrop = document.getElementById('cosmic-bg');
        if (!backdrop) {
            backdrop = document.createElement('div');
            backdrop.id = 'cosmic-bg';
            document.body.insertBefore(backdrop, document.body.firstChild);
        }
        // Move existing static orbs inside #cosmic-bg so all layers stay in one safe fixed container
        document.querySelectorAll('.bg-orb').forEach(orb => {
            if (orb.parentElement !== backdrop) {
                backdrop.appendChild(orb);
            }
        });
        if (!backdrop.querySelector('.orb-tertiary')) {
            const orb = document.createElement('div');
            orb.className = 'bg-orb orb-tertiary';
            backdrop.appendChild(orb);
        }
        this.backdrop = backdrop;
    }

    setupCanvas() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.canvas.width = Math.floor(this.width * this.dpr);
        this.canvas.height = Math.floor(this.height * this.dpr);
        this.canvas.style.position = 'absolute';
        this.canvas.style.inset = '0';
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.canvas.style.zIndex = '1';
        this.canvas.style.pointerEvents = 'none';
        this.canvas.style.background = 'transparent';

        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        if (this.backdrop && !this.backdrop.contains(this.canvas)) {
            this.backdrop.appendChild(this.canvas);
        }
    }

    bindEvents() {
        let resizeTimer;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                this.setupCanvas();
                this.initStars();
            }, 120);
        }, { passive: true });

        window.addEventListener('mousemove', (e) => {
            this.pointer.tx = (e.clientX / this.width - 0.5) * 2;
            this.pointer.ty = (e.clientY / this.height - 0.5) * 2;
            this.pointer.sx = e.clientX;
            this.pointer.sy = e.clientY;
        }, { passive: true });

        window.addEventListener('mouseleave', () => {
            this.pointer.sx = -9999;
            this.pointer.sy = -9999;
        });

        window.addEventListener('scroll', () => {
            this.scrollY = window.scrollY || 0;
        }, { passive: true });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.isPaused = true;
                if (this.rafId) cancelAnimationFrame(this.rafId);
                this.rafId = null;
            } else {
                this.isPaused = false;
                this.lastTime = performance.now();
                this.nextShootTime = this.lastTime + 3500;
                this.animate(this.lastTime);
            }
        });
    }

    initStars() {
        const isMobile = this.width < 768;
        const ambientCount = isMobile ? 80 : 160;
        const warpCount = isMobile ? 40 : 100;

        this.stars = [];
        for (let i = 0; i < ambientCount; i++) {
            const ci = Math.floor(Math.random() * this.palette.length);
            const c = this.palette[ci];
            this.stars.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                size: (Math.random() * 1.8 + 0.45) * (isMobile ? 1.15 : 1),
                depth: Math.random() * 0.9 + 0.15,
                alphaBase: Math.random() * 0.55 + 0.3,
                twinkleSpeed: Math.random() * 0.0022 + 0.0008,
                twinklePhase: Math.random() * Math.PI * 2,
                vx: (Math.random() - 0.5) * 0.06,
                vy: (Math.random() - 0.5) * 0.04,
                glow: Math.random() > 0.65,
                sprite: this.sprites[ci],
                fillStyle: `rgb(${c.r},${c.g},${c.b})`
            });
        }

        this.warpStars = [];
        for (let i = 0; i < warpCount; i++) {
            const ci = Math.floor(Math.random() * this.palette.length);
            this.warpStars.push({
                x: (Math.random() - 0.5) * this.width * 1.6,
                y: (Math.random() - 0.5) * this.height * 1.6,
                z: Math.random() * this.width,
                pz: 0,
                speed: Math.random() * 1.1 + 0.35,
                color: this.palette[ci]
            });
        }
    }

    spawnShootingStar() {
        const startX = Math.random() * this.width * 0.85;
        const startY = Math.random() * this.height * 0.45;
        const speed = 7 + Math.random() * 4.5;
        const angle = (Math.PI / 6) + Math.random() * 0.25;

        this.shootingStars.push({
            x: startX,
            y: startY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            length: 90 + Math.random() * 80,
            life: 1,
            decay: 0.016 + Math.random() * 0.01
        });
    }

    drawAmbientStars(now, step) {
        const ctx = this.ctx;
        const ox = this.pointer.x * 16;
        const oy = this.pointer.y * 12;
        const isMobile = this.width < 768;
        const linkDist = isMobile ? 76 : 106;
        const linkDistSq = linkDist * linkDist;
        const cursorDist = 145;
        const cursorDistSq = cursorDist * cursorDist;
        const wrapH = this.height + 20;
        const projected = [];

        for (let i = 0; i < this.stars.length; i++) {
            const s = this.stars[i];
            if (!this.reducedMotion) {
                s.x += s.vx * step;
                s.y += s.vy * step;
                if (s.x < -10) s.x = this.width + 10;
                else if (s.x > this.width + 10) s.x = -10;
                if (s.y < -10) s.y = this.height + 10;
                else if (s.y > this.height + 10) s.y = -10;
            }

            const twinkle = 0.65 + 0.35 * Math.sin(now * s.twinkleSpeed + s.twinklePhase);
            const alpha = Math.min(1, s.alphaBase * twinkle);
            const px = s.x + ox * s.depth;
            const rawPy = s.y + oy * s.depth - this.scrollY * s.depth * 0.14;
            const py = ((rawPy % wrapH) + wrapH) % wrapH - 10;

            if (s.depth > 0.48) {
                projected.push({ x: px, y: py });
            }

            if (s.glow) {
                const gs = s.size * 8.5;
                ctx.globalAlpha = alpha * 0.72;
                ctx.drawImage(s.sprite, px - gs * 0.5, py - gs * 0.5, gs, gs);
            }

            ctx.globalAlpha = alpha;
            ctx.fillStyle = s.fillStyle;
            ctx.beginPath();
            ctx.arc(px, py, s.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Fast squared-distance constellation lines
        ctx.lineWidth = 0.65;
        const pCount = projected.length;
        for (let i = 0; i < pCount; i++) {
            const a = projected[i];
            for (let j = i + 1; j < pCount; j++) {
                const b = projected[j];
                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const dSq = dx * dx + dy * dy;
                if (dSq < linkDistSq) {
                    const lineAlpha = (1 - Math.sqrt(dSq) / linkDist) * 0.14;
                    ctx.strokeStyle = `rgba(186, 230, 253, ${lineAlpha})`;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                }
            }

            if (this.pointer.sx > -1000) {
                const dxc = a.x - this.pointer.sx;
                const dyc = a.y - this.pointer.sy;
                const dcSq = dxc * dxc + dyc * dyc;
                if (dcSq < cursorDistSq) {
                    const lineAlpha = (1 - Math.sqrt(dcSq) / cursorDist) * 0.28;
                    ctx.strokeStyle = `rgba(125, 211, 252, ${lineAlpha})`;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(this.pointer.sx, this.pointer.sy);
                    ctx.stroke();
                }
            }
        }
    }

    drawWarpStars(step) {
        const ctx = this.ctx;
        const cx = this.width * 0.5 + this.pointer.x * 28;
        const cy = this.height * 0.5 + this.pointer.y * 20;
        const fov = this.width * 0.9;

        ctx.lineCap = 'round';
        for (let i = 0; i < this.warpStars.length; i++) {
            const ws = this.warpStars[i];
            ws.pz = ws.z;

            if (!this.reducedMotion) {
                ws.z -= ws.speed * step;
                if (ws.z <= 1) {
                    ws.x = (Math.random() - 0.5) * this.width * 1.6;
                    ws.y = (Math.random() - 0.5) * this.height * 1.6;
                    ws.z = this.width;
                    ws.pz = ws.z;
                }
            }

            const sx = (ws.x / ws.z) * fov + cx;
            const sy = (ws.y / ws.z) * fov + cy;
            if (sx < -20 || sx > this.width + 20 || sy < -20 || sy > this.height + 20) continue;

            const px = (ws.x / ws.pz) * fov + cx;
            const py = (ws.y / ws.pz) * fov + cy;
            const depthRatio = 1 - ws.z / this.width;
            const alpha = Math.max(0, Math.min(0.85, depthRatio * 0.9));
            const size = Math.max(0.5, depthRatio * 2.2);
            const { r, g, b } = ws.color;

            ctx.strokeStyle = `rgba(${r},${g},${b},${alpha * 0.55})`;
            ctx.lineWidth = size;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(sx, sy);
            ctx.stroke();

            ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
            ctx.beginPath();
            ctx.arc(sx, sy, size * 0.65, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    drawShootingStars(now, step) {
        if (this.reducedMotion) return;

        if (now > this.nextShootTime) {
            this.spawnShootingStar();
            this.nextShootTime = now + 4500 + Math.random() * 5500;
        }

        const ctx = this.ctx;
        for (let i = this.shootingStars.length - 1; i >= 0; i--) {
            const st = this.shootingStars[i];
            st.x += st.vx * step;
            st.y += st.vy * step;
            st.life -= st.decay * step;

            if (st.life <= 0) {
                this.shootingStars.splice(i, 1);
                continue;
            }

            const mag = Math.hypot(st.vx, st.vy);
            const tx = st.x - (st.vx / mag) * st.length;
            const ty = st.y - (st.vy / mag) * st.length;

            const grad = ctx.createLinearGradient(st.x, st.y, tx, ty);
            grad.addColorStop(0, `rgba(255,255,255,${st.life * 0.9})`);
            grad.addColorStop(0.35, `rgba(125,211,252,${st.life * 0.55})`);
            grad.addColorStop(1, 'rgba(167,139,250,0)');

            ctx.strokeStyle = grad;
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(st.x, st.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();

            ctx.globalAlpha = st.life;
            ctx.drawImage(this.sprites[0], st.x - 10, st.y - 10, 20, 20);
            ctx.globalAlpha = 1;
        }
    }

    animate(now) {
        if (this.isPaused) return;
        // Delta-time step normalized to 60Hz (so 120Hz/144Hz runs at exact natural speed)
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        const step = dt * 60;

        // Refresh-rate-independent exponential smoothing for parallax
        const smooth = 1 - Math.pow(0.95, step);
        this.pointer.x += (this.pointer.tx - this.pointer.x) * smooth;
        this.pointer.y += (this.pointer.ty - this.pointer.y) * smooth;

        this.ctx.clearRect(0, 0, this.width, this.height);
        this.drawAmbientStars(now, step);
        this.drawWarpStars(step);
        this.drawShootingStars(now, step);

        this.rafId = requestAnimationFrame((t) => this.animate(t));
    }
}

class CursorTrail {
    constructor() {
        this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        // Skip comet ribbon on touch-only mobile devices (prevents laser lines while scrolling)
        this.isFinePointer = !window.matchMedia || window.matchMedia('(pointer: fine)').matches;
        if (this.reducedMotion || !this.isFinePointer) return;

        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d', { alpha: true });
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.points = [];
        this.sparks = [];
        this.maxPoints = 28;
        this.lastPos = null;
        this.lastTime = performance.now();
        this.isPaused = false;
        this.rafId = null;

        this.sparkSprites = [
            createGlowSprite(255, 255, 255, 24),
            createGlowSprite(56, 189, 248, 24),
            createGlowSprite(167, 139, 250, 24),
            createGlowSprite(244, 114, 182, 24)
        ];

        this.setupCanvas();
        this.bindEvents();
        this.animate(performance.now());
    }

    setupCanvas() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.canvas.width = Math.floor(this.width * this.dpr);
        this.canvas.height = Math.floor(this.height * this.dpr);
        this.canvas.style.position = 'absolute';
        this.canvas.style.inset = '0';
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.canvas.style.pointerEvents = 'none';
        this.canvas.style.zIndex = '2';

        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        const backdrop = document.getElementById('cosmic-bg') || document.body;
        if (!backdrop.contains(this.canvas)) {
            backdrop.appendChild(this.canvas);
        }
    }

    addPoint(x, y, isTouch = false) {
        this.points.push({ x, y, life: 1 });
        if (this.points.length > this.maxPoints) {
            this.points.shift();
        }

        const dist = this.lastPos ? Math.hypot(x - this.lastPos.x, y - this.lastPos.y) : 6;
        this.lastPos = { x, y };

        const count = isTouch ? 2 : Math.min(3, Math.max(1, Math.floor(dist / 12)));
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const spd = Math.random() * 1.1 + 0.25;
            this.sparks.push({
                x: x + (Math.random() - 0.5) * 6,
                y: y + (Math.random() - 0.5) * 6,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd - 0.15,
                size: Math.random() * 2.2 + 0.9,
                life: 1,
                decay: 0.022 + Math.random() * 0.018,
                sprite: this.sparkSprites[Math.floor(Math.random() * this.sparkSprites.length)]
            });
        }
    }

    bindEvents() {
        window.addEventListener('resize', () => this.setupCanvas(), { passive: true });

        window.addEventListener('mousemove', (e) => {
            this.addPoint(e.clientX, e.clientY, false);
        }, { passive: true });

        window.addEventListener('mouseleave', () => {
            this.lastPos = null;
        });

        window.addEventListener('touchmove', (e) => {
            if (e.touches.length > 0) {
                this.addPoint(e.touches[0].clientX, e.touches[0].clientY, true);
            }
        }, { passive: true });

        window.addEventListener('touchend', () => {
            this.lastPos = null;
        }, { passive: true });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.isPaused = true;
                if (this.rafId) cancelAnimationFrame(this.rafId);
                this.rafId = null;
            } else {
                this.isPaused = false;
                this.lastTime = performance.now();
                this.animate(this.lastTime);
            }
        });
    }

    animate(now) {
        if (this.isPaused) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        const step = dt * 60;

        // Zero work when idle
        if (this.points.length === 0 && this.sparks.length === 0) {
            this.rafId = requestAnimationFrame((t) => this.animate(t));
            return;
        }

        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.width, this.height);
        ctx.globalCompositeOperation = 'screen';

        if (this.points.length > 2) {
            ctx.lineCap = 'round';
            for (let i = 1; i < this.points.length; i++) {
                const p0 = this.points[i - 1];
                const p1 = this.points[i];
                const t = i / this.points.length;
                const alpha = t * p1.life * 0.65;
                if (alpha <= 0.01) continue;

                const r = Math.round(167 + (56 - 167) * t);
                const g = Math.round(139 + (189 - 139) * t);
                const b = Math.round(250 + (248 - 250) * t);

                ctx.strokeStyle = `rgba(${r},${g},${b},${alpha * 0.32})`;
                ctx.lineWidth = t * 14;
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();

                ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.85})`;
                ctx.lineWidth = t * 2.8;
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();
            }

            const tip = this.points[this.points.length - 1];
            ctx.globalAlpha = tip.life * 0.55;
            ctx.drawImage(this.sparkSprites[1], tip.x - 24, tip.y - 24, 48, 48);
            ctx.globalAlpha = 1;
        }

        for (let i = this.points.length - 1; i >= 0; i--) {
            this.points[i].life -= 0.032 * step;
            if (this.points[i].life <= 0) {
                this.points.splice(i, 1);
            }
        }

        const drag = Math.pow(0.985, step);
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.x += s.vx * step;
            s.y += s.vy * step;
            s.vx *= drag;
            s.vy *= drag;
            s.life -= s.decay * step;

            if (s.life <= 0) {
                this.sparks.splice(i, 1);
                continue;
            }

            const gs = s.size * s.life * 6.4;
            ctx.globalAlpha = s.life * 0.9;
            ctx.drawImage(s.sprite, s.x - gs * 0.5, s.y - gs * 0.5, gs, gs);
        }
        ctx.globalAlpha = 1;

        ctx.globalCompositeOperation = 'source-over';
        this.rafId = requestAnimationFrame((t) => this.animate(t));
    }
}

function initCosmicEffects() {
    new GalaxyAnimation();
    new CursorTrail();
}

// Defer canvas startup until browser is idle so first paint & LCP stay ultra-fast
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        if ('requestIdleCallback' in window) {
            requestIdleCallback(initCosmicEffects, { timeout: 600 });
        } else {
            setTimeout(initCosmicEffects, 0);
        }
    });
} else if ('requestIdleCallback' in window) {
    requestIdleCallback(initCosmicEffects, { timeout: 600 });
} else {
    setTimeout(initCosmicEffects, 0);
}
