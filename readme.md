# 🤖 HologramOptimus - Interface Holográfica 3D

O **HologramOptimus** é o ecossistema front-end do projeto Optimus. Trata-se de uma interface de altíssima fidelidade visual baseada em estética cyberpunk/sci-fi, desenvolvida para atuar como o display holográfico interativo (espelho mágico) do robô. 

O sistema renderiza uma malha digital 3D em tempo real e reage de forma síncrona aos estados computacionais transmitidos via WebSockets pelo cérebro da IA (`brain-core`).

---

## 📸 Interface do Sistema

<p align="center"><img src="https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjRB75SwN0YVieH8jBfWCE29wzSgQXkV3KnFwzKXGeCjDSFZ8_ZlARX4btDrzDYBuIp5_ZMTWT2D7Y3XEB-CHVka1J4C2uXICb_pONhIMcihetcUqEbxqCGG1U6bZVfco4OjdR6Enpj3d5v5kTTAdhkL6WW3jiBLUoBozpu7DHQdE9i_5Lc4IyEctAwwI0/s2400/1000213242.jpg" 
     alt="Optimus Hologram Interface" 
     width="100%" 
     style="border-radius: 15px; border: 1px solid #d880ff;">

</p>

---

## 🌐 Arquitetura Integrada do Ecossistema

O front-end faz parte de uma estrutura distribuída e modularizada:

- **Módulo de Visão/Holograma (Este Repositório):** [BrunoTiptc/HologramOptimus](https://github.com/BrunoTiptc/HologramOptimus)
- **Módulo Central do Backend & Firmware:** [BrunoTiptc/optimus-robot](https://github.com/BrunoTiptc/optimus-robot)

---

## ⚡ Stack Tecnológica

- **[Three.js (r128)](https://threejs.org/)**: Renderização via WebGL da máscara robótica, antenas pulsantes e malha de partículas orbitais.
- **Custom GLSL Shaders**: Shaders de fragmento e vértice injetados na geometria para simular o efeito quântico de linhas de varredura (*scanlines*) e brilho de silhueta (*edge glow*).
- **Web Speech API & Protection Scope:** Mecanismo inteligente de síntese de voz nativo em PT-BR, otimizado com travas de escopo global para impedir interrupções por Garbage Collection do navegador.
- **HTML5 WebSockets API:** Comunicação duplex assíncrona de baixa latência.

---

## 🎮 Gerenciamento de Estados Visuais

O loop gráfico (`_initAnimationLoop`) monitora o ciclo de vida do robô alterando as cores dos componentes (olhos e antenas) e modulando dinamicamente a geometria da boca a 60 FPS:

| Estado | Cor do Sistema | Comportamento Gráfico |
| :--- | :--- | :--- |
| **`idle`** | Cyan Clássico (`#00ffff`) | Respiração harmônica com pulsação horizontal suave na boca. |
| **`speaking`** | Magenta/Roxo (`#d880ff`) | **Sincronia Labial Ativa:** Oscilação matemática contínua (Senoide) simulando fonemas. |
| **`processing`** | Laranja Quântico (`#ffaa00`) | Efeito de oscilação rápida de opacidade (piscadas de alta velocidade) nos olhos. |
| **`success`** | Verde Esmeralda (`#00ff66`) | Confirmação visual de comando ou gravação no Firebase efetuada. |
| **`error`** | Vermelho Alerta (`#ff3333`) | Alerta crítico de barramento ou falha em sensores de hardware. |

---

## 🚀 Como Executar Localmente

Por usar módulos ECMAScript nativos (`import * as THREE from ...`), os navegadores bloqueiam a execução direta clicando duas vezes no arquivo `index.html` por regras de CORS. Siga os passos:

1. Garanta que a sua pasta de projetos esteja organizada exatamente conforme a árvore estrutural:
   ```text
   ├───HologramOptimus  <-- (Você está aqui)
   ├───imagens
   └───optimus-robot
