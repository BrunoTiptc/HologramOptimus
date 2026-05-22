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

        // PRETO ABSOLUTO = essencial pro holograma
        this.scene.background = new THREE.Color(0x000000);

        this.camera = new THREE.PerspectiveCamera(
            45,
            this.container.clientWidth / this.container.clientHeight,
            0.1,
            100
        );

        this.camera.position.set(0, 0, 7);

        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: false
        });

        this.renderer.setSize(
            this.container.clientWidth,
            this.container.clientHeight
        );

        this.renderer.setPixelRatio(
            Math.min(window.devicePixelRatio, 2)
        );

        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;

        this.container.appendChild(this.renderer.domElement);
    }

    _initLights() {
        const ambientLight = new THREE.AmbientLight(0x222222);
        this.scene.add(ambientLight);

        this.keyLight = new THREE.DirectionalLight(0x00ffaa, 1.5);
        this.keyLight.position.set(5, 5, 5);
        this.scene.add(this.keyLight);

        this.fillLight = new THREE.DirectionalLight(0x003366, 1.0);
        this.fillLight.position.set(-5, -2, 2);
        this.scene.add(this.fillLight);
    }

    _createRobot() {
        this.robotGroup = new THREE.Group();

        // =========================================
        // SHADER HOLOGRÁFICO (ROSTO CINZA OPACO/TRANSPARENTE)
        // =========================================
        const vertexShader = `
            varying vec3 vNormal;
            varying vec3 vWorldPosition;

            void main() {
                vNormal = normalize(normalMatrix * normal);
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPos.xyz;
                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `;

        const fragmentShader = `
            varying vec3 vNormal;
            varying vec3 vWorldPosition;

            uniform vec3 baseColor;
            uniform float time;

            void main() {
                // Efeito de silhueta holográfica nas bordas
                float edge = pow(1.0 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.0);
                vec3 edgeGlow = baseColor * edge * 1.5;

                // Linhas de escaneamento suaves
                float scanline = sin(vWorldPosition.y * 60.0 - time * 3.0) * 0.05;

                // Mistura final do Cinza com a transparência
                vec3 finalColor = baseColor + edgeGlow + vec3(scanline);
                gl_FragColor = vec4(finalColor, 0.65); // Opacidade sutil de escudo holográfico
            }
        `;

        this.robotMaterial = new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,
            uniforms: {
                baseColor: { value: new THREE.Color(0x55625b) }, // Tom cinza industrial tecnológico
                time: { value: 0 }
            },
            transparent: true,
            depthWrite: true // Permite que objetos fiquem atrás/frente dele corretamente
        });

        // =========================================
        // MATERIAIS DOS COMPONENTES FACIAIS
        // =========================================
        // Olhos sólidos vermelhos de alta definição (Sem transparência para não oscilar)
        this.eyeMaterial = new THREE.MeshBasicMaterial({
            color: 0xff3333,
            transparent: false,
            depthTest: true,
            depthWrite: true
        });

        // Boca preta sólida posicionada cirurgicamente à frente
        this.mouthMaterial = new THREE.MeshBasicMaterial({
            color: 0x000000,
            transparent: false,
            depthTest: true,
            depthWrite: true
        });

        this.antennaTipMaterial = new THREE.MeshBasicMaterial({
            color: 0xff3333
        });

        // =========================================
        // CABEÇA (MÁSCARA)
        // =========================================
        const headGeo = new THREE.BoxGeometry(1.8, 1.6, 1.2);
        const pos = headGeo.attributes.position;

        for (let i = 0; i < pos.count; i++) {
            let x = pos.getX(i);
            let y = pos.getY(i);
            x *= (1.0 + (y * 0.08)); // Topo sutilmente mais largo
            pos.setX(i, x);
        }

        headGeo.computeVertexNormals();

        this.head = new THREE.Mesh(headGeo, this.robotMaterial);
        this.head.position.y = 0.5;
        this.head.renderOrder = 1; // Camada base de renderização
        this.robotGroup.add(this.head);

        // =========================================
        // OLHOS (SÓLIDOS)
        // =========================================
        const eyeGeo = new THREE.PlaneGeometry(0.38, 0.18);

        this.leftEye = new THREE.Mesh(eyeGeo, this.eyeMaterial);
        this.leftEye.position.set(-0.38, 0.65, 0.62); // Afastado para frente do plano do rosto
        this.leftEye.rotation.z = -0.15;
        this.leftEye.renderOrder = 2; // Força desenhar por cima do rosto

        this.rightEye = new THREE.Mesh(eyeGeo, this.eyeMaterial.clone());
        this.rightEye.position.set(0.38, 0.65, 0.62);
        this.rightEye.rotation.z = 0.15;
        this.rightEye.renderOrder = 2;

        this.robotGroup.add(this.leftEye, this.rightEye);

        // =========================================
        // BOCA DIGITAL REPOSICIONADA
        // =========================================
        const mouthGeo = new THREE.PlaneGeometry(0.42, 0.06);
        this.mouth = new THREE.Mesh(mouthGeo, this.mouthMaterial);
        this.mouth.position.set(0, 0.15, 0.62); // Trava o eixo Z para não sumir dentro da caixa
        this.mouth.renderOrder = 2; // Garante que sobreponha o cinza da máscara
        this.robotGroup.add(this.mouth);

        // =========================================
        // DUAS ANTENAS FIXAS
        // =========================================
        const antennaPoleGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8);
        const antennaTipGeo = new THREE.SphereGeometry(0.08, 16, 16);

        // Antena Esquerda
        this.antennaLeft = new THREE.Group();
        const poleL = new THREE.Mesh(antennaPoleGeo, this.robotMaterial);
        poleL.position.y = 0.2;
        const tipL = new THREE.Mesh(antennaTipGeo, this.antennaTipMaterial);
        tipL.position.y = 0.4;
        this.antennaLeft.add(poleL, tipL);
        this.antennaLeft.position.set(-0.4, 1.25, 0);
        this.antennaLeft.rotation.z = 0.25;

        // Antena Direita
        this.antennaRight = new THREE.Group();
        const poleR = new THREE.Mesh(antennaPoleGeo, this.robotMaterial);
        poleR.position.y = 0.2;
        const tipR = new THREE.Mesh(antennaTipGeo, this.antennaTipMaterial.clone());
        tipR.position.y = 0.4;
        this.antennaRight.add(poleR, tipR);
        this.antennaRight.position.set(0.4, 1.25, 0);
        this.antennaRight.rotation.z = -0.25;

        this.robotGroup.add(this.antennaLeft, this.antennaRight);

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
        this.currentState = state;

        switch (state) {
            case "idle":
                this.leftEye.material.color.setHex(0x00ffff);
                this.rightEye.material.color.setHex(0x00ffff);
                this.antennaLeft.children[1].material.color.setHex(0x00ffff);
                this.antennaRight.children[1].material.color.setHex(0x00ffff);
                this.leftEye.material.opacity = 1.0;
                this.rightEye.material.opacity = 1.0;
                break;

            case "speaking":
                // Cor roxa tecnológica/magenta para estado de fala
                this.leftEye.material.color.setHex(0xd880ff);
                this.rightEye.material.color.setHex(0xd880ff);
                this.antennaLeft.children[1].material.color.setHex(0xd880ff);
                this.antennaRight.children[1].material.color.setHex(0xd880ff);
                this.leftEye.material.opacity = 1.0;
                this.rightEye.material.opacity = 1.0;
                break;

            case "processing":
                this.leftEye.material.color.setHex(0xffaa00);
                this.rightEye.material.color.setHex(0xffaa00);
                this.antennaLeft.children[1].material.color.setHex(0xffaa00);
                this.antennaRight.children[1].material.color.setHex(0xffaa00);
                break;

            case "success":
                this.leftEye.material.color.setHex(0x00ff66);
                this.rightEye.material.color.setHex(0x00ff66);
                this.antennaLeft.children[1].material.color.setHex(0x00ff66);
                this.antennaRight.children[1].material.color.setHex(0x00ff66);
                this.leftEye.material.opacity = 1.0;
                this.rightEye.material.opacity = 1.0;
                break;

            case "error":
                this.leftEye.material.color.setHex(0xff3333);
                this.rightEye.material.color.setHex(0xff3333);
                this.antennaLeft.children[1].material.color.setHex(0xff3333);
                this.antennaRight.children[1].material.color.setHex(0xff3333);
                this.leftEye.material.opacity = 1.0;
                this.rightEye.material.opacity = 1.0;
                break;
        }
    }

    _initAnimationLoop() {
        const clock = new THREE.Clock();

        const animate = () => {
            requestAnimationFrame(animate);

            const elapsedTime = clock.getElapsedTime();

            // Shader time
            this.robotMaterial.uniforms.time.value = elapsedTime;

            // Movimento principal de flutuação
            this.robotGroup.position.y = Math.sin(elapsedTime * 0.6) * 0.08;

            // Inclinação leve orgânica
            this.robotGroup.rotation.y = Math.sin(elapsedTime * 0.3) * 0.06;
            this.robotGroup.rotation.x = Math.cos(elapsedTime * 0.2) * 0.02;

            // Partículas orbitando
            this.particles.rotation.y = elapsedTime * 0.05;

            // Antenas pulsando sincronizadas através dos nós de ponta (children[1])
            const antennaPulse = (Math.sin(elapsedTime * 2.5) * 0.15) + 1;
            this.antennaLeft.children[1].scale.set(antennaPulse, antennaPulse, antennaPulse);
            this.antennaRight.children[1].scale.set(antennaPulse, antennaPulse, antennaPulse);

            // Boca animando conforme o estado
            if (this.currentState === "speaking") {
                // Animação orgânica de fala (abrindo e fechando rápido no eixo Y e X)
                const speakFreq = elapsedTime * 22.0;
                const mouthOpenY = (Math.abs(Math.sin(speakFreq)) * 5.0) + 1.0; // Varia bastante a altura
                const mouthOpenX = (Math.sin(speakFreq * 0.5) * 0.18) + 0.9;   // Modulação suave de largura
                
                this.mouth.scale.y = mouthOpenY;
                this.mouth.scale.x = mouthOpenX;

                // Pequeno tremor orgânico na cabeça durante a fala
                this.robotGroup.position.y += Math.sin(elapsedTime * 8.0) * 0.015;
            } else {
                // Respiração padrão (apenas pulsação horizontal suave)
                this.mouth.scale.y = 1.0;
                const mouthAnim = (Math.sin(elapsedTime * 4.0) * 0.12) + 1;
                this.mouth.scale.x = mouthAnim;
            }

            // Comportamento do estado PROCESSING (Piscar de olhos)
            if (this.currentState === "processing") {
                // Altera temporariamente a opacidade para piscar rápido
                this.leftEye.material.transparent = true;
                this.rightEye.material.transparent = true;
                
                const flash = (Math.sin(elapsedTime * 14.0) * 0.5) + 0.5;
                this.leftEye.material.opacity = flash;
                this.rightEye.material.opacity = flash;

                this.robotGroup.position.y = Math.sin(elapsedTime * 2.5) * 0.05;
            } else {
                // Garante solidez total fora do modo de processamento
                if(this.leftEye.material.transparent) {
                    this.leftEye.material.transparent = false;
                    this.rightEye.material.transparent = false;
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