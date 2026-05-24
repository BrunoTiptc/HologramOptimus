import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';

class HologramRobot {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.currentState = "idle";

        // Glitch timing
        this.glitchActive = false;
        this.glitchTimer = 0;
        this.glitchInterval = 10.0;   // segundos entre glitches no modo normal
        this.glitchDuration = 0;
        this.glitchSeed = 0;

        this._initScene();
        this._initLights();
        this._createRobot();
        this._createParticles();
        this._initAudio();
        this._initAnimationLoop();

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
        const faceTexture = textureLoader.load('/assets/robot-face-bg.png');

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

        const facePlane = new THREE.PlaneGeometry(3.4, 3.4);
        this.faceMesh = new THREE.Mesh(facePlane, this.faceMaterial);
        this.faceMesh.position.set(0, 0.1, 0);
        this.robotGroup.add(this.faceMesh);

        // =========================================
        // OLHOS — sobreposição colorida com blending aditivo
        // =========================================
        const eyeGeo = new THREE.PlaneGeometry(0.32, 0.5);

        this.eyeMaterialLeft = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.75,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.eyeMaterialRight = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.75,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.leftEye = new THREE.Mesh(eyeGeo, this.eyeMaterialLeft);
        this.leftEye.position.set(-0.56, 0.08, 0.01);

        this.rightEye = new THREE.Mesh(eyeGeo, this.eyeMaterialRight);
        this.rightEye.position.set(0.56, 0.08, 0.01);

        this.robotGroup.add(this.leftEye, this.rightEye);

        // =========================================
        // PONTAS DAS ANTENAS pulsantes
        // =========================================
        const antennaTipGeo = new THREE.SphereGeometry(0.1, 16, 16);

        this.antennaTipMaterialLeft = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.9 });
        this.antennaTipMaterialRight = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.9 });

        this.antennaTipLeft = new THREE.Mesh(antennaTipGeo, this.antennaTipMaterialLeft);
        this.antennaTipLeft.position.set(-0.62, 1.72, 0.01);

        this.antennaTipRight = new THREE.Mesh(antennaTipGeo, this.antennaTipMaterialRight);
        this.antennaTipRight.position.set(0.62, 1.72, 0.01);

        this.robotGroup.add(this.antennaTipLeft, this.antennaTipRight);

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
        this.eyeMaterialLeft.color.setHex(hex);
        this.eyeMaterialRight.color.setHex(hex);
        this.antennaTipMaterialLeft.color.setHex(hex);
        this.antennaTipMaterialRight.color.setHex(hex);
        this.eyeMaterialLeft.opacity = 0.75;
        this.eyeMaterialRight.opacity = 0.75;

        this.mouthMaterial.opacity = state === "speaking" ? 0.8 : 0.0;

        // Em erro: intervalo curto e glitch imediato
        if (state === "error") {
            this.glitchInterval = 1.5;
            this._triggerGlitch(true);
        } else {
            this.glitchInterval = 10.0;
        }
    }

    // =========================================
    // ÁUDIO — som elétrico estilo Dragon Ball
    // =========================================
    _initAudio() {
        this.audioCtx = null;
        // Web Audio API exige interação do usuário antes de iniciar
        const unlock = () => {
            if (!this.audioCtx) {
                this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
        };
        document.addEventListener('click', unlock, { once: false });
        document.addEventListener('keydown', unlock, { once: false });
    }

    _playGlitchSound(isError = false) {
        if (!this.audioCtx) return;

        const intensity = isError ? 1.0 : 0.45;
        const duration  = isError ? 0.38 : 0.18;
        const now = this.audioCtx.currentTime;

        // --- CRACKLE: ruído branco filtrado (faísca) ---
        const sampleRate  = this.audioCtx.sampleRate;
        const bufferSize  = Math.floor(sampleRate * duration);
        const noiseBuffer = this.audioCtx.createBuffer(1, bufferSize, sampleRate);
        const data        = noiseBuffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            // Rajadas intermitentes de ruído — padrão de choque elétrico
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
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noise.connect(bandpass);
        bandpass.connect(noiseGain);
        noiseGain.connect(this.audioCtx.destination);
        noise.start(now);

        // --- BUZZ: oscilador que salta entre frequências (choque Dragon Ball) ---
        const numBursts = isError ? 5 : 2;
        for (let b = 0; b < numBursts; b++) {
            const osc  = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();

            osc.type = 'sawtooth';
            const baseFreq = 80 + Math.random() * 120;
            osc.frequency.setValueAtTime(baseFreq, now);
            osc.frequency.linearRampToValueAtTime(baseFreq * (2 + Math.random()), now + duration * 0.5);

            const start = now + (b / numBursts) * duration * 0.6;
            const end   = start + duration / numBursts;

            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(0.18 * intensity, start + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, end);

            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.start(start);
            osc.stop(end);
        }
    }

    _triggerGlitch(isError = false) {
        this.glitchActive = true;
        this.glitchSeed = Math.random() * 100;
        // Glitch de erro: mais longo e intenso; normal: rápido e leve
        this.glitchDuration = isError
            ? 0.35 + Math.random() * 0.4
            : 0.18 + Math.random() * 0.2;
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

            // Pulso antenas
            const pulse = (Math.sin(t * 2.5) * 0.15) + 1;
            this.antennaTipLeft.scale.set(pulse, pulse, pulse);
            this.antennaTipRight.scale.set(pulse, pulse, pulse);

            // Olhos — estado processing pisca
            if (this.currentState === "processing") {
                const flash = (Math.sin(t * 14.0) * 0.5) + 0.5;
                this.eyeMaterialLeft.opacity = flash * 0.85;
                this.eyeMaterialRight.opacity = flash * 0.85;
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
                // Muda o seed durante o glitch pra parecer "pulando"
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
