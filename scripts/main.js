import HologramRobot from './HologramRobot.js';

const robot = new HologramRobot('hologram-display');
window.robot = robot; 

let ws = null;
const BACKEND_URL = "127.0.0.1:8000"; 

const brainStatusText = document.getElementById("conn-text");
const connDot = document.getElementById("conn-dot");
const hologramStateEl = document.getElementById("hologram-state");
const logTerminal = document.getElementById("log-terminal");

const phrases = {
  welcome: "Olá, operador! Eu sou o cérebro virtual do Optimus.",
  diagnosis: "Iniciando autodiagnóstico. Conexão ativa.",
  mirror: "Espelho, espelho meu... existe alguma IA com código mais limpo do que eu?"
};

function addLog(message, type = "info") {
  const entry = document.createElement("div");
  entry.className = `log-entry log-entry-${type}`;
  entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
  logTerminal.appendChild(entry);
  logTerminal.scrollTop = logTerminal.scrollHeight;
}
window.addLog = addLog;

function connectWebSocket() {
  ws = new WebSocket(`ws://${BACKEND_URL}/ws/hologram`);

  ws.onopen = () => {
    addLog("Conectado ao FastAPI!", "success");
    brainStatusText.textContent = "Conectado";
    connDot.className = "dot dot-connected";
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      
      // Tratamento do novo formato unificado: {"event": "...", "payload": {...}}
      if (data.event === "state_change") {
        const state = data.payload?.state;
        if (!state) return;

        // Evita sobrepor animação se o robô estiver falando localmente e o evento for 'idle'
        if (window.speechSynthesis?.speaking && state === "idle") return;
        
        robot.setRobotState(state);
        hologramStateEl.textContent = state.toUpperCase();
        hologramStateEl.className = `status-value state-${state}`;
        addLog(`Estado alterado via WebSocket para: ${state}`, "info");
      } 
      
      // Handler para eventos externos propagados (ex: Redis Broadcaster de Voz)
      else if (data.event === "voice_broadcast") {
        const textToSpeak = data.payload?.text;
        if (textToSpeak) {
          addLog(`[REDIS] Voz recebida de outra sessão: "${textToSpeak}"`, "info");
          speakText(textToSpeak);
        }
      }
    } catch (e) { 
      console.error("Erro ao processar mensagem do WebSocket:", e); 
    }
  };

  ws.onclose = () => {
    brainStatusText.textContent = "Desconectado";
    connDot.className = "dot dot-disconnected";
    setTimeout(connectWebSocket, 3000);
  };
}
connectWebSocket();

window.triggerAction = async function(command, readableName) {
  try {
    await fetch(`http://${BACKEND_URL}/robot/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actionId: "act_" + Date.now(), userId: "user_123", command })
    });
    addLog(`[FIRESTORE] ${readableName} disparado.`, "pending");
  } catch (err) { console.error(err); }
};

// Sintetizador de voz
const synth = window.speechSynthesis;
let currentUtterance = null;

function speakText(text) {
  if (!synth) return;
  if (synth.speaking) synth.cancel();

  currentUtterance = new SpeechSynthesisUtterance(text);
  currentUtterance.lang = "pt-BR";
  currentUtterance.pitch = 0.85; 
  currentUtterance.rate = 1.05;  

  robot.setRobotState("speaking");
  hologramStateEl.textContent = "SPEAKING";
  hologramStateEl.className = "status-value state-speaking";

  currentUtterance.onend = () => {
    robot.setRobotState("idle");
    hologramStateEl.textContent = "IDLE";
    hologramStateEl.className = "status-value state-idle";
    currentUtterance = null;
  };

  currentUtterance.onerror = () => {
    robot.setRobotState("idle");
    hologramStateEl.textContent = "IDLE";
    hologramStateEl.className = "status-value state-idle";
    currentUtterance = null;
  };

  if (synth.paused) synth.resume();
  synth.speak(currentUtterance);
}
window.speakText = speakText;

window.speakPhrase = (key) => { if (phrases[key]) speakText(phrases[key]); };
window.speakCustomText = () => {
  const input = document.getElementById("voice-input");
  if (input.value.trim()) {
    speakText(input.value.trim());
    input.value = "";
  }
};
window.handleVoiceKeyPress = (e) => { if (e.key === 'Enter') window.speakCustomText(); };

window.addEventListener('keydown', (event) => {
  if (document.activeElement.tagName === 'INPUT') return;
  if (event.key === '1') window.speakPhrase('welcome');
  if (event.key === '2') window.speakPhrase('diagnosis');
  if (event.key === '3') window.speakPhrase('mirror');
});