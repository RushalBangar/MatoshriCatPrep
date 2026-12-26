// ============================================================
// galaxy.js - Smooth Cosmic Starfield & Luminous Cursor Ribbon
// ============================================================

class GalaxyAnimation {
    constructor() {
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.stars = [];
        this.warpStars = [];
        this.shootingStars = [];
        this.nextShootTime = performance.now() + 2600 + Math.random() * 3500;
        this.pointer = { x: 0, y: 0, tx: 0, ty: 0, sx: -9999, sy: -9999 };
        this.scrollY = window.scrollY || 0;
        this.isPaused = false;
        this.rafId = null;
        this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        this.applyPageMood();
        this.ensureAuroraOrb();
        this.setupCanvas();
        this.initStars();
        this.bindEvents();
        this.animate(performance.now());
    }

    applyPageMood() {
        const path = window.location.pathname.toLowerCase();
        if (path.includes('dashboard')) document.body.dataset.page = 'dashboard';
        else if (path.includes('quiz') || path.includes('fds') || path.includes('/os') || path.includes('iot') || path.includes('math')) document.body.dataset.page = 'quiz';
        else if (path.includes('admin')) document.body.dataset.page = 'dashboard';
        else document.body.dataset.page = 'home';
    }

    ensureAuroraOrb() {
        if (!document.querySelector('.orb-tertiary')) {
            const orb = document.createElement('div');
            orb.className = 'bg-orb orb-tertiary';
            document.body.insertBefore(orb, document.body.firstChild);
        }
    }

    setupCanvas() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.canvas.width = Math.floor(this.width * this.dpr);
        this.canvas.height = Math.floor(this.height * this.dpr);
        this.canvas.style.position = 'fixed';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.width = '100vw';
        this.canvas.style.height = '100vh';
        this.canvas.style.zIndex = '-2';
        this.canvas.style.pointerEvents = 'none';
        this.canvas.style.background = 'transparent';

        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        if (!document.body.contains(this.canvas)) {
            document.body.insertBefore(this.canvas, document.body.firstChild);
        }
    }

    bindEvents() {
        window.addEventListener('resize', () => {
            this.setupCanvas();
            this.initStars();
        });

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
                this.nextShootTime = performance.now() + 3500;
                this.animate(performance.now());
            }
        });
    }

    getStarColor() {
        const palette = [
            { r: 255, g: 255, b: 255 }, // Pure starlight
            { r: 255, g: 255, b: 255 },
            { r: 186, g: 230, b: 253 }, // Ice blue
            { r: 221, g: 214, b: 254 }, // Soft lavender
            { r: 253, g: 230, b: 138 }, // Warm gold
            { r: 251, g: 207, b: 232 }  // Soft rose
        ];
        return palette[Math.floor(Math.random() * palette.length)];
    }

    initStars() {
        const isMobile = this.width < 768;
        const ambientCount = isMobile ? 85 : 170;
        const warpCount = isMobile ? 42 : 110;

        this.stars = [];
        for (let i = 0; i < ambientCount; i++) {
            const color = this.getStarColor();
            this.stars.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                size: (Math.random() * 1.8 + 0.4) * (isMobile ? 1.15 : 1),
                depth: Math.random() * 0.9 + 0.15,
                alphaBase: Math.random() * 0.55 + 0.3,
                twinkleSpeed: Math.random() * 0.0022 + 0.0008,
                twinklePhase: Math.random() * Math.PI * 2,
                vx: (Math.random() - 0.5) * 0.06,
                vy: (Math.random() - 0.5) * 0.04,
                glow: Math.random() > 0.72,
                color
            });
        }

        this.warpStars = [];
        for (let i = 0; i < warpCount; i++) {
            this.warpStars.push({
                x: (Math.random() - 0.5) * this.width * 1.6,
                y: (Math.random() - 0.5) * this.height * 1.6,
                z: Math.random() * this.width,
                pz: 0,
                speed: Math.random() * 1.15 + 0.35,
                color: this.getStarColor()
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

    drawAmbientStars(now) {
        const ctx = this.ctx;
        const ox = this.pointer.x * 16;
        const oy = this.pointer.y * 12;
        const isMobile = this.width < 768;
        const linkDist = isMobile ? 78 : 108;
        const cursorDist = 145;
        const projected = [];

        for (let i = 0; i < this.stars.length; i++) {
            const s = this.stars[i];
            if (!this.reducedMotion) {
                s.x += s.vx;
                s.y += s.vy;
                if (s.x < -10) s.x = this.width + 10;
                if (s.x > this.width + 10) s.x = -10;
                if (s.y < -10) s.y = this.height + 10;
                if (s.y > this.height + 10) s.y = -10;
            }

            const twinkle = 0.65 + 0.35 * Math.sin(now * s.twinkleSpeed + s.twinklePhase);
            const alpha = Math.min(1, s.alphaBase * twinkle);
            const px = s.x + ox * s.depth;
            // Subtle scroll-linked vertical depth parallax wrapped cleanly within viewport
            const rawPy = s.y + oy * s.depth - this.scrollY * s.depth * 0.14;
            const py = ((rawPy % (this.height + 20)) + (this.height + 20)) % (this.height + 20) - 10;
            const { r, g, b } = s.color;

            if (s.depth > 0.45) {
                projected.push({ x: px, y: py, a: alpha });
            }

            if (s.glow) {
                const grad = ctx.createRadialGradient(px, py, 0, px, py, s.size * 4.2);
                grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha * 0.65})`);
                grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(px, py, s.size * 4.2, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
            ctx.beginPath();
            ctx.arc(px, py, s.size, 0, Math.PI * 2);
            ctx.fill();
        }

        // Delicate interactive constellation lines between nearby stars & cursor
        ctx.lineWidth = 0.65;
        for (let i = 0; i < projected.length; i++) {
            const a = projected[i];
            for (let j = i + 1; j < projected.length; j++) {
                const b = projected[j];
                const d = Math.hypot(a.x - b.x, a.y - b.y);
                if (d < linkDist) {
                    const lineAlpha = (1 - d / linkDist) * 0.14;
                    ctx.strokeStyle = `rgba(186, 230, 253, ${lineAlpha})`;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                }
            }

            if (this.pointer.sx > -1000) {
                const dc = Math.hypot(a.x - this.pointer.sx, a.y - this.pointer.sy);
                if (dc < cursorDist) {
                    const lineAlpha = (1 - dc / cursorDist) * 0.28;
                    ctx.strokeStyle = `rgba(125, 211, 252, ${lineAlpha})`;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(this.pointer.sx, this.pointer.sy);
                    ctx.stroke();
                }
            }
        }
    }

    drawWarpStars() {
        const ctx = this.ctx;
        const cx = this.width * 0.5 + this.pointer.x * 28;
        const cy = this.height * 0.5 + this.pointer.y * 20;
        const fov = this.width * 0.9;

        for (let i = 0; i < this.warpStars.length; i++) {
            const ws = this.warpStars[i];
            ws.pz = ws.z;

            if (!this.reducedMotion) {
                ws.z -= ws.speed;
                if (ws.z <= 1) {
                    ws.x = (Math.random() - 0.5) * this.width * 1.6;
                    ws.y = (Math.random() - 0.5) * this.height * 1.6;
                    ws.z = this.width;
                    ws.pz = ws.z;
                }
            }

            const sx = (ws.x / ws.z) * fov + cx;
            const sy = (ws.y / ws.z) * fov + cy;
            const px = (ws.x / ws.pz) * fov + cx;
            const py = (ws.y / ws.pz) * fov + cy;

            if (sx < -20 || sx > this.width + 20 || sy < -20 || sy > this.height + 20) continue;

            const depthRatio = 1 - ws.z / this.width;
            const alpha = Math.max(0, Math.min(0.85, depthRatio * 0.9));
            const size = Math.max(0.5, depthRatio * 2.2);
            const { r, g, b } = ws.color;

            // Delicate motion streak
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.55})`;
            ctx.lineWidth = size;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(sx, sy);
            ctx.stroke();

            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
            ctx.beginPath();
            ctx.arc(sx, sy, size * 0.65, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    drawShootingStars(now) {
        if (this.reducedMotion) return;

        if (now > this.nextShootTime) {
            this.spawnShootingStar();
            this.nextShootTime = now + 4500 + Math.random() * 5500;
        }

        const ctx = this.ctx;
        for (let i = this.shootingStars.length - 1; i >= 0; i--) {
            const st = this.shootingStars[i];
            st.x += st.vx;
            st.y += st.vy;
            st.life -= st.decay;

            if (st.life <= 0) {
                this.shootingStars.splice(i, 1);
                continue;
            }

            const mag = Math.hypot(st.vx, st.vy);
            const tx = st.x - (st.vx / mag) * st.length;
            const ty = st.y - (st.vy / mag) * st.length;

            const grad = ctx.createLinearGradient(st.x, st.y, tx, ty);
            grad.addColorStop(0, `rgba(255, 255, 255, ${st.life * 0.9})`);
            grad.addColorStop(0.35, `rgba(125, 211, 252, ${st.life * 0.55})`);
            grad.addColorStop(1, 'rgba(167, 139, 250, 0)');

            ctx.strokeStyle = grad;
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(st.x, st.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();

            const head = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, 5);
            head.addColorStop(0, `rgba(255, 255, 255, ${st.life})`);
            head.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = head;
            ctx.beginPath();
            ctx.arc(st.x, st.y, 5, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    animate(now) {
        if (this.isPaused) return;
        // Smooth parallax easing
        this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.05;
        this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.05;

        this.ctx.clearRect(0, 0, this.width, this.height);
        this.drawAmbientStars(now);
        this.drawWarpStars();
        this.drawShootingStars(now);

        this.rafId = requestAnimationFrame((t) => this.animate(t));
    }
}

class CursorTrail {
    constructor() {
        this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (this.reducedMotion) return;

        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.points = [];
        this.sparks = [];
        this.maxPoints = 28;
        this.lastPos = null;
        this.isPaused = false;
        this.rafId = null;

        this.sparkColors = [
            'rgba(255, 255, 255,',
            'rgba(56, 189, 248,',
            'rgba(167, 139, 250,',
            'rgba(244, 114, 182,'
        ];

        this.setupCanvas();
        this.bindEvents();
        this.animate();
    }

    setupCanvas() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.canvas.width = Math.floor(this.width * this.dpr);
        this.canvas.height = Math.floor(this.height * this.dpr);
        this.canvas.style.position = 'fixed';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.width = '100vw';
        this.canvas.style.height = '100vh';
        this.canvas.style.pointerEvents = 'none';
        // Glows cleanly behind frosted glass cards & modals
        this.canvas.style.zIndex = '-1';

        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        if (!document.body.contains(this.canvas)) {
            document.body.appendChild(this.canvas);
        }
    }

    addPoint(x, y, isTouch = false) {
        this.points.push({ x, y, life: 1 });
        if (this.points.length > this.maxPoints) {
            this.points.shift();
        }

        const dist = this.lastPos ? Math.hypot(x - this.lastPos.x, y - this.lastPos.y) : 6;
        this.lastPos = { x, y };

        // Emit soft stardust sparkles proportional to cursor velocity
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
                color: this.sparkColors[Math.floor(Math.random() * this.sparkColors.length)]
            });
        }
    }

    bindEvents() {
        window.addEventListener('resize', () => this.setupCanvas());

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
                this.animate();
            }
        });
    }

    animate() {
        if (this.isPaused) return;
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.width, this.height);
        ctx.globalCompositeOperation = 'screen';

        // Tapered glowing comet ribbon along cursor path
        if (this.points.length > 2) {
            for (let i = 1; i < this.points.length; i++) {
                const p0 = this.points[i - 1];
                const p1 = this.points[i];
                const t = i / this.points.length;
                const alpha = t * p1.life * 0.65;
                if (alpha <= 0.01) continue;

                // Blend cyan -> lavender -> pink along tail
                const r = Math.round(167 + (56 - 167) * t);
                const g = Math.round(139 + (189 - 139) * t);
                const b = Math.round(250 + (248 - 250) * t);

                // Soft outer halo
                ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.32})`;
                ctx.lineWidth = t * 14;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();

                // Crisp luminous core
                ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.85})`;
                ctx.lineWidth = t * 2.8;
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();
            }

            // Soft glowing tip aura
            const tip = this.points[this.points.length - 1];
            const tipGrad = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 26);
            tipGrad.addColorStop(0, `rgba(255, 255, 255, ${tip.life * 0.42})`);
            tipGrad.addColorStop(0.35, `rgba(56, 189, 248, ${tip.life * 0.25})`);
            tipGrad.addColorStop(1, 'rgba(167, 139, 250, 0)');
            ctx.fillStyle = tipGrad;
            ctx.beginPath();
            ctx.arc(tip.x, tip.y, 26, 0, Math.PI * 2);
            ctx.fill();
        }

        // Decay trail points smoothly
        for (let i = this.points.length - 1; i >= 0; i--) {
            this.points[i].life -= 0.032;
            if (this.points[i].life <= 0) {
                this.points.splice(i, 1);
            }
        }

        // Draw glowing stardust sparkles
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.x += s.vx;
            s.y += s.vy;
            s.vx *= 0.985;
            s.vy *= 0.985;
            s.life -= s.decay;

            if (s.life <= 0) {
                this.sparks.splice(i, 1);
                continue;
            }

            const radius = s.size * s.life;
            const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, radius * 3.2);
            glow.addColorStop(0, `${s.color}${s.life * 0.9})`);
            glow.addColorStop(1, `${s.color}0)`);

            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(s.x, s.y, radius * 3.2, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalCompositeOperation = 'source-over';
        this.rafId = requestAnimationFrame(() => this.animate());
    }
}

// Initialize animations when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new GalaxyAnimation();
    new CursorTrail();
});
