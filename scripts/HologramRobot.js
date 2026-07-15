import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';

class HologramRobot {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.currentState = "idle";

        // Glitch timing
        this.glitchActive = false;
        this.glitchTimer = 0;
        this.glitchInterval = 12.0;   // segundos entre glitches no modo normal
        this.glitchDuration = 0;
        this.glitchSeed = 0;

        this.booting = true;
        this.bootTimer = 0;

        this._initScene();
        this._initLights();
        this._createRobot();
        this._createParticles();
        this._initAudio();
        this._initAnimationLoop();
        this._bootSequence();

        window.addEventListener('resize', () => this._onWindowResize());
    }

    _initScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);

        this.camera = new THREE.PerspectiveCamera(
            45,
            this.container.clientWidth / this.container.clientHeight,
            0.1,
            100
        );
        this.camera.position.set(0, 0, 7);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;

        this.container.appendChild(this.renderer.domElement);
    }

    _initLights() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        this.keyLight = new THREE.DirectionalLight(0x00ffff, 0.5);
        this.keyLight.position.set(5, 5, 5);
        this.scene.add(this.keyLight);
    }

    _createRobot() {
        this.robotGroup = new THREE.Group();

        // =========================================
        // SHADER DO ROSTO COM EFEITO GLITCH
        // =========================================
        const vertexShader = `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `;

        const fragmentShader = `
            uniform sampler2D map;
            uniform float glitchIntensity;
            uniform float seed;

            varying vec2 vUv;

            float rand(vec2 co) {
                return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
            }

            void main() {
                vec2 uv = vUv;

                if (glitchIntensity > 0.0) {
                    // Deslocamento horizontal em bandas aleatórias
                    float bandHeight = 0.06 + rand(vec2(seed, 1.0)) * 0.08;
                    float bandY = floor(uv.y / bandHeight) * bandHeight;
                    float chance = rand(vec2(seed + 1.0, bandY));

                    if (chance < glitchIntensity * 0.85) {
                        float shift = (rand(vec2(seed + 2.0, bandY)) - 0.5) * 0.12 * glitchIntensity;
                        uv.x = clamp(uv.x + shift, 0.0, 1.0);
                    }

                    // Aberração cromática (separa R, G, B)
                    float aber = glitchIntensity * 0.025;
                    float r = texture2D(map, clamp(uv + vec2(aber, 0.0), 0.0, 1.0)).r;
                    float g = texture2D(map, uv).g;
                    float b = texture2D(map, clamp(uv - vec2(aber, 0.0), 0.0, 1.0)).b;

                    // Flash de scanline aleatória
                    float scanFlash = step(0.93, rand(vec2(seed + 3.0, floor(uv.y * 18.0)))) * glitchIntensity * 0.6;

                    vec4 base = texture2D(map, uv);
                    gl_FragColor = vec4(r + scanFlash, g, b, base.a);
                } else {
                    gl_FragColor = texture2D(map, uv);
                }
            }
        `;

        const textureLoader = new THREE.TextureLoader();
        const faceTexture = textureLoader.load('../assets/robot-face-bg.png');

        this.faceMaterial = new THREE.ShaderMaterial({
            uniforms: {
                map:             { value: faceTexture },
                glitchIntensity: { value: 0.0 },
                seed:            { value: 0.0 }
            },
            vertexShader,
            fragmentShader,
            transparent: true,
            depthWrite: false
        });

        const facePlane = new THREE.PlaneGeometry(2.4, 2.4);
        this.faceMesh = new THREE.Mesh(facePlane, this.faceMaterial);
        this.faceMesh.position.set(0, 0.0, 0);
        this.robotGroup.add(this.faceMesh);


        // =========================================
        // OLHOS — brilho oval suave (sem quadrado visível)
        // =========================================
        const eyeGlowVert = `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `;
        const eyeGlowFrag = `
            uniform vec3 glowColor;
            uniform float glowOpacity;
            varying vec2 vUv;
            void main() {
                vec2 c = vUv - vec2(0.5);
                c.x *= 0.7; // oval horizontal
                float glow = exp(-dot(c, c) * 18.0);
                gl_FragColor = vec4(glowColor, glow * glowOpacity);
            }
        `;

        const eyeGeo = new THREE.PlaneGeometry(0.38, 0.38);

        this.eyeMaterialLeft = new THREE.ShaderMaterial({
            uniforms: { glowColor: { value: new THREE.Color(0x00ffff) }, glowOpacity: { value: 0.9 } },
            vertexShader: eyeGlowVert,
            fragmentShader: eyeGlowFrag,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.eyeMaterialRight = new THREE.ShaderMaterial({
            uniforms: { glowColor: { value: new THREE.Color(0x00ffff) }, glowOpacity: { value: 0.9 } },
            vertexShader: eyeGlowVert,
            fragmentShader: eyeGlowFrag,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.leftEye = new THREE.Mesh(eyeGeo, this.eyeMaterialLeft);
        this.leftEye.position.set(-0.39, 0.06, 0.01);

        this.rightEye = new THREE.Mesh(eyeGeo, this.eyeMaterialRight);
        this.rightEye.position.set(0.39, 0.06, 0.01);

        this.robotGroup.add(this.leftEye, this.rightEye);

        // =========================================
        // BOCA — anima ao falar
        // =========================================
        const mouthGeo = new THREE.PlaneGeometry(0.45, 0.07);
        this.mouthMaterial = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.mouth = new THREE.Mesh(mouthGeo, this.mouthMaterial);
        this.mouth.position.set(0, -0.58, 0.01);
        this.robotGroup.add(this.mouth);

        this.scene.add(this.robotGroup);
    }

    _createParticles() {
        const particlesGeometry = new THREE.BufferGeometry();
        const particlesCount = 120;
        const positions = [];

        for (let i = 0; i < particlesCount; i++) {
            positions.push(
                (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 6
            );
        }

        particlesGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

        const particlesMaterial = new THREE.PointsMaterial({
            color: 0x00ffff,
            size: 0.03,
            transparent: true,
            opacity: 0.5
        });

        this.particles = new THREE.Points(particlesGeometry, particlesMaterial);
        this.scene.add(this.particles);
    }

    setRobotState(state) {
        if (window.speechSynthesis && window.speechSynthesis.speaking && state === "idle") return;

        this.currentState = state;

        const colors = {
            idle:       0x00ffff,
            speaking:   0xd880ff,
            processing: 0xffaa00,
            success:    0x00ff66,
            error:      0xff3333
        };

        const hex = colors[state] ?? 0x00ffff;
        this.eyeMaterialLeft.uniforms.glowColor.value.setHex(hex);
        this.eyeMaterialRight.uniforms.glowColor.value.setHex(hex);
        this.eyeMaterialLeft.uniforms.glowOpacity.value = 0.9;
        this.eyeMaterialRight.uniforms.glowOpacity.value = 0.9;
        this.mouthMaterial.opacity = state === "speaking" ? 0.8 : 0.0;

        // Em erro: intervalo curto e glitch imediato
        if (state === "error") {
            this.glitchInterval = 3.0;
            this._triggerGlitch(true);
        } else {
            this.glitchInterval = 12.0;
        }
    }

    // =========================================
    // ÁUDIO — som elétrico estilo Dragon Ball
    // =========================================
    _bootSequence() {
        // Começa invisível
        this.container.style.opacity = '0';
        this.container.style.transition = 'opacity 1.2s ease';

        // Som de boot imediato (sub-grave → sweep → beeps)
        // this._playBootSound(); // Defer boot sound until user interaction

        // Fase 1 (1.8s): overlay ainda visível, Three.js já carregando
        setTimeout(() => {
            this.container.style.opacity = '1';
        }, 1800);

        // Fase 2 (2.2s): primeiro glitch de boot
        setTimeout(() => {
            this._triggerGlitch(false);
        }, 2200);

        // Fase 3 (2.8s): glitch forte de "inicialização"
        setTimeout(() => {
            this.glitchSeed = Math.random() * 100;
            this.glitchDuration = 0.9;
            this.glitchTimer = 0;
            this.glitchActive = true;
            this._playGlitchSound(true);
        }, 2800);

        // Fase 4 (4s): olhos piscam e ficam estáveis
        setTimeout(() => {
            this.eyeMaterialLeft.uniforms.glowOpacity.value = 0;
            this.eyeMaterialRight.uniforms.glowOpacity.value = 0;
            setTimeout(() => {
                this.eyeMaterialLeft.uniforms.glowOpacity.value = 0.9;
                this.eyeMaterialRight.uniforms.glowOpacity.value = 0.9;
            }, 150);
            this.booting = false;
        }, 4000);

        // Overlay de boot some
        const overlay = document.getElementById('boot-overlay');
        if (overlay) {
            setTimeout(() => overlay.classList.add('fade-out'), 2000);
            setTimeout(() => overlay.classList.add('hidden'), 2900);
        }
    }

    _initAudio() {
        // Initialize audio context lazily; will be created on first user interaction.
        this.audioCtx = null;
        this._bootSoundPlayed = false;

        // Attach listeners that will unlock audio on first user gesture.
        this._attachAudioUnlockListeners();

        // Create visual hint overlay to prompt the user.
        this._createAudioHint();
    }

    // Helper: attach listeners to unlock AudioContext on first user interaction
    _attachAudioUnlockListeners() {
        const unlock = () => {
            if (!this.audioCtx) {
                this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
            const resumePromise = this.audioCtx.state === 'suspended'
                ? this.audioCtx.resume()
                : Promise.resolve();
            resumePromise.then(() => {
                if (!this._bootSoundPlayed) {
                    this._bootSoundPlayed = true;
                    this._playBootSound();
                }
            });
            // hide UI hint if present
            const hint = document.getElementById('audio-hint');
            if (hint) hint.style.display = 'none';
        };
        window.addEventListener('click', unlock, { once: true });
        window.addEventListener('keydown', unlock, { once: true });
        window.addEventListener('touchstart', unlock, { once: true });
    }

    // Helper: create a fixed audio hint overlay prompting user interaction
    _createAudioHint() {
        if (!document.getElementById('audio-hint')) {
            const hintDiv = document.createElement('div');
            hintDiv.id = 'audio-hint';
            hintDiv.textContent = '👍 Click, press any key or tap to enable audio';
            Object.assign(hintDiv.style, {
                position: 'fixed',
                top: '12px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: 'rgba(0,0,0,0.8)',
                color: '#fff',
                padding: '8px 14px',
                borderRadius: '6px',
                zIndex: 9999,
                fontFamily: 'Outfit, sans-serif',
                fontSize: '14px',
                cursor: 'pointer',
                userSelect: 'none',
                boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
            });
            document.body.appendChild(hintDiv);
        }
    }

    _ensureAudioContext() {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume();
        }
    }

    _playBootSound() {


        if (!this.audioCtx) return;
        if (this.audioCtx.state === 'suspended') return;
        const ctx = this.audioCtx;
        const now = ctx.currentTime;  // --- FASE 1 (0–0.6s): Sub-grave pulsando — máquina acordando ---
        const sub = ctx.createOscillator();
        const subGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(40, now);
        sub.frequency.linearRampToValueAtTime(90, now + 0.6);
        subGain.gain.setValueAtTime(0, now);
        subGain.gain.linearRampToValueAtTime(0.35, now + 0.15);
        subGain.gain.linearRampToValueAtTime(0.0, now + 0.6);
        sub.connect(subGain);
        subGain.connect(ctx.destination);
        sub.start(now);
        sub.stop(now + 0.65);

        // --- FASE 2 (0.3–1.4s): Sweep eletrônico subindo (power-up) ---
        const sweep = ctx.createOscillator();
        const sweepGain = ctx.createGain();
        sweep.type = 'sawtooth';
        sweep.frequency.setValueAtTime(80, now + 0.3);
        sweep.frequency.exponentialRampToValueAtTime(1200, now + 1.4);
        sweepGain.gain.setValueAtTime(0, now + 0.3);
        sweepGain.gain.linearRampToValueAtTime(0.12, now + 0.5);
        sweepGain.gain.linearRampToValueAtTime(0.08, now + 1.2);
        sweepGain.gain.linearRampToValueAtTime(0.0, now + 1.5);

        // Filtro passa-baixa pra suavizar o dente-de-serra
        const sweepFilter = ctx.createBiquadFilter();
        sweepFilter.type = 'lowpass';
        sweepFilter.frequency.setValueAtTime(600, now + 0.3);
        sweepFilter.frequency.exponentialRampToValueAtTime(3000, now + 1.4);
        sweep.connect(sweepFilter);
        sweepFilter.connect(sweepGain);
        sweepGain.connect(ctx.destination);
        sweep.start(now + 0.3);
        sweep.stop(now + 1.55);

        // --- FASE 3 (1.0–1.6s): Estática de inicialização ---
        const sampleRate = ctx.sampleRate;
        const bufSz = Math.floor(sampleRate * 0.55);
        const buf = ctx.createBuffer(1, bufSz, sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < bufSz; i++) {
            d[i] = (Math.random() * 2 - 1) * (Math.random() > 0.6 ? 1 : 0.1);
        }
        const static_ = ctx.createBufferSource();
        static_.buffer = buf;
        const staticFilter = ctx.createBiquadFilter();
        staticFilter.type = 'bandpass';
        staticFilter.frequency.value = 2400;
        staticFilter.Q.value = 0.8;
        const staticGain = ctx.createGain();
        staticGain.gain.setValueAtTime(0, now + 1.0);
        staticGain.gain.linearRampToValueAtTime(0.18, now + 1.1);
        staticGain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
        static_.connect(staticFilter);
        staticFilter.connect(staticGain);
        staticGain.connect(ctx.destination);
        static_.start(now + 1.0);

        // --- FASE 4 (1.7s / 1.95s): Dois beeps de confirmação ---
        const beepFreqs = [880, 1320];
        const beepTimes = [1.7, 1.95];
        beepFreqs.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const t = now + beepTimes[i];
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(0.22, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.2);
        });
    }

    _playGlitchSound(isError = false) {
        // Ensure AudioContext is available but do not force playback if still suspended.
        if (!this.audioCtx) {
            this._ensureAudioContext();
        }
        if (!this.audioCtx || this.audioCtx.state === 'suspended') return;

        const intensity = isError ? 1.0 : 0.45;
        const duration  = isError ? 0.85 : 0.55;
        const now = this.audioCtx.currentTime;

        // --- CRACKLE: ruído branco filtrado (faísca) ---
        const sampleRate  = this.audioCtx.sampleRate;
        const bufferSize  = Math.floor(sampleRate * duration);
        const noiseBuffer = this.audioCtx.createBuffer(1, bufferSize, sampleRate);
        const data        = noiseBuffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() > 0.55 ? (Math.random() * 2 - 1) : 0;
        }

        const noise = this.audioCtx.createBufferSource();
        noise.buffer = noiseBuffer;

        const bandpass = this.audioCtx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.frequency.value = 1800 + intensity * 1200;
        bandpass.Q.value = 1.8;

        const noiseGain = this.audioCtx.createGain();
        noiseGain.gain.setValueAtTime(0, now);
        noiseGain.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.01);
        noiseGain.gain.linearRampToValueAtTime(0.18 * intensity, now + duration * 0.6);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noise.connect(bandpass);
        bandpass.connect(noiseGain);
        noiseGain.connect(this.audioCtx.destination);
        noise.start(now);

        // --- BUZZ: oscilador que salta entre frequências ---
        const numBursts = isError ? 8 : 5;
        for (let b = 0; b < numBursts; b++) {
            const osc  = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();

            osc.type = 'sawtooth';
            const baseFreq = 60 + Math.random() * 140;
            osc.frequency.setValueAtTime(baseFreq, now);
            osc.frequency.linearRampToValueAtTime(baseFreq * (1.5 + Math.random() * 2), now + duration * 0.7);

            const start = now + (b / numBursts) * duration * 0.75;
            const end   = start + (duration / numBursts) * 1.2;

            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(0.18 * intensity, start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, end);

            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.start(start);
            osc.stop(end + 0.05);
        }
    }

    _triggerGlitch(isError = false) {
        this.glitchActive = true;
        this.glitchSeed = Math.random() * 100;
        // Glitch de erro: mais longo e intenso; normal: rápido e leve
        this.glitchDuration = isError
            ? 0.7 + Math.random() * 0.5
            : 0.45 + Math.random() * 0.35;
        this.glitchTimer = 0;
        this._playGlitchSound(isError);
    }

    _initAnimationLoop() {
        const clock = new THREE.Clock();
        let lastDelta = 0;

        const animate = () => {
            requestAnimationFrame(animate);
            const t = clock.getElapsedTime();
            const delta = t - lastDelta;
            lastDelta = t;

            // Flutuação e rotação suave
            this.robotGroup.position.y = Math.sin(t * 0.6) * 0.08;
            this.robotGroup.rotation.y = Math.sin(t * 0.3) * 0.06;
            this.robotGroup.rotation.x = Math.cos(t * 0.2) * 0.02;

            // Partículas
            this.particles.rotation.y = t * 0.05;

            // Olhos — estado processing pisca
            if (this.currentState === "processing") {
                const flash = (Math.sin(t * 14.0) * 0.5) + 0.5;
                this.eyeMaterialLeft.uniforms.glowOpacity.value = flash * 0.95;
                this.eyeMaterialRight.uniforms.glowOpacity.value = flash * 0.95;
            }

            // Boca ao falar
            if (this.currentState === "speaking") {
                this.mouth.scale.y = (Math.abs(Math.sin(t * 22.0)) * 3.0) + 1.0;
                this.robotGroup.position.y += Math.sin(t * 8.0) * 0.015;
            } else {
                this.mouth.scale.y = 1.0;
            }

            // =============================================
            // GLITCH — temporizador e ativação
            // =============================================
            this.glitchTimer += delta;

            if (this.glitchActive) {
                const progress = this.glitchTimer / this.glitchDuration;
                const isError = this.currentState === "error";

                // Intensidade: sobe rápido, desce suave
                const intensity = isError
                    ? Math.sin(progress * Math.PI) * 0.95
                    : Math.sin(progress * Math.PI) * 0.45;

                this.faceMaterial.uniforms.glitchIntensity.value = Math.max(0, intensity);
                this.faceMaterial.uniforms.seed.value = this.glitchSeed + Math.floor(t * 20) * 0.1;

                if (this.glitchTimer >= this.glitchDuration) {
                    this.glitchActive = false;
                    this.glitchTimer = 0;
                    this.faceMaterial.uniforms.glitchIntensity.value = 0.0;
                }
            } else {
                // Aguarda o intervalo e dispara novo glitch
                const interval = this.currentState === "error"
                    ? this.glitchInterval + (Math.random() * 0.5 - 0.25)
                    : this.glitchInterval + (Math.random() * 2 - 1);

                if (this.glitchTimer >= interval) {
                    this._triggerGlitch(this.currentState === "error");
                }
            }

            this.renderer.render(this.scene, this.camera);
        };

        animate();
    }

    _onWindowResize() {
        this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    }
}

export default HologramRobot;
