import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';

class HologramRobot {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.currentState = "idle";

        this._initScene();
        this._initLights();
        this._createRobot();
        this._createParticles();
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
        // ROSTO: Imagem como textura em um plano
        // =========================================
        const textureLoader = new THREE.TextureLoader();
        const faceTexture = textureLoader.load('/assets/robot-face.jpg');

        const facePlane = new THREE.PlaneGeometry(3.4, 3.4);
        const faceMaterial = new THREE.MeshBasicMaterial({
            map: faceTexture,
            transparent: false
        });

        this.faceMesh = new THREE.Mesh(facePlane, faceMaterial);
        this.faceMesh.position.set(0, 0.1, 0);
        this.robotGroup.add(this.faceMesh);

        // =========================================
        // OLHOS: Planos coloridos sobrepostos na posição dos olhos da imagem
        // Ajustados para coincidir com os olhos ciano da imagem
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
        // PONTAS DAS ANTENAS: Esferas que pulsam
        // Posicionadas sobre as antenas da imagem
        // =========================================
        const antennaTipGeo = new THREE.SphereGeometry(0.1, 16, 16);

        this.antennaTipMaterialLeft = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.9
        });
        this.antennaTipMaterialRight = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.9
        });

        this.antennaTipLeft = new THREE.Mesh(antennaTipGeo, this.antennaTipMaterialLeft);
        this.antennaTipLeft.position.set(-0.62, 1.72, 0.01);

        this.antennaTipRight = new THREE.Mesh(antennaTipGeo, this.antennaTipMaterialRight);
        this.antennaTipRight.position.set(0.62, 1.72, 0.01);

        this.robotGroup.add(this.antennaTipLeft, this.antennaTipRight);

        // =========================================
        // BOCA: Plano que anima ao falar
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

        particlesGeometry.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(positions, 3)
        );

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
        if (window.speechSynthesis && window.speechSynthesis.speaking && state === "idle") {
            return;
        }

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

        if (state === "speaking") {
            this.mouthMaterial.opacity = 0.8;
        } else {
            this.mouthMaterial.opacity = 0.0;
        }
    }

    _initAnimationLoop() {
        const clock = new THREE.Clock();

        const animate = () => {
            requestAnimationFrame(animate);
            const t = clock.getElapsedTime();

            // Flutuação e rotação suave
            this.robotGroup.position.y = Math.sin(t * 0.6) * 0.08;
            this.robotGroup.rotation.y = Math.sin(t * 0.3) * 0.06;
            this.robotGroup.rotation.x = Math.cos(t * 0.2) * 0.02;

            // Partículas girando
            this.particles.rotation.y = t * 0.05;

            // Pulso das antenas
            const pulse = (Math.sin(t * 2.5) * 0.15) + 1;
            this.antennaTipLeft.scale.set(pulse, pulse, pulse);
            this.antennaTipRight.scale.set(pulse, pulse, pulse);

            // Animação dos olhos por estado
            if (this.currentState === "processing") {
                const flash = (Math.sin(t * 14.0) * 0.5) + 0.5;
                this.eyeMaterialLeft.opacity = flash * 0.85;
                this.eyeMaterialRight.opacity = flash * 0.85;
            }

            // Animação da boca ao falar
            if (this.currentState === "speaking") {
                const mouthScale = (Math.abs(Math.sin(t * 22.0)) * 3.0) + 1.0;
                this.mouth.scale.y = mouthScale;
                this.robotGroup.position.y += Math.sin(t * 8.0) * 0.015;
            } else {
                this.mouth.scale.y = 1.0;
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
