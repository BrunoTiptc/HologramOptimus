import HologramRobot from './HologramRobot.js';

const robot = new HologramRobot('hologram-display');
window.robot = robot;

let ws = null;
const BACKEND_URL = "127.0.0.1:8000";

const brainStatusText = document.getElementById("conn-text");
const connDot         = document.getElementById("conn-dot");
const hologramStateEl = document.getElementById("hologram-state");
const logTerminal     = document.getElementById("log-terminal");

const phrases = {
  welcome: "Olá, operador! Eu sou o cérebro virtual do Optimus.",
  diagnosis: () => {
    const conectado = ws && ws.readyState === WebSocket.OPEN;
    return conectado
      ? "Iniciando autodiagnóstico. Conexão ativa com o cérebro FastAPI."
      : "Iniciando autodiagnóstico. Atenção: sem conexão com o cérebro. Operando em modo local.";
  },
  mirror: "Espelho, espelho meu... existe alguma IA com código mais limpo do que eu?"
};

function addLog(message, type = "info") {
  if (!logTerminal) return;
  const entry = document.createElement("div");
  entry.className = `log-entry log-entry-${type}`;
  entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
  logTerminal.appendChild(entry);
  logTerminal.scrollTop = logTerminal.scrollHeight;
}
window.addLog = addLog;

function setStatus(text, dotClass, stateText, stateClass) {
  if (brainStatusText) brainStatusText.textContent = text;
  if (connDot)         connDot.className = dotClass;
  if (hologramStateEl) { hologramStateEl.textContent = stateText; hologramStateEl.className = stateClass; }
}

// ── Linhas de boot reais ──
function _addBootLine(label, value, valueClass, delay) {
  const log = document.getElementById('boot-log');
  if (!log) return;
  setTimeout(() => {
    const line = document.createElement('div');
    line.className = 'boot-log-line';
    line.innerHTML = `<span>${label}</span><span class="${valueClass}">${value}</span>`;
    log.appendChild(line);
  }, delay);
}

function _runBootLog() {
  const hasWebGL = (() => {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl') || c.getContext('experimental-webgl'));
    } catch(e) { return false; }
  })();
  const hasVoice = !!window.speechSynthesis;

  _addBootLine('Renderizador 3D',  hasWebGL ? 'OK'          : 'FALLBACK', hasWebGL ? 'boot-log-ok' : 'boot-log-warn', 300);
  _addBootLine('Síntese de voz',   hasVoice ? 'OK'          : 'INDISP.',  hasVoice ? 'boot-log-ok' : 'boot-log-warn', 650);
  _addBootLine('Cérebro FastAPI',  'AGUARDANDO', 'boot-log-wait', 1000);
}
_runBootLog();

function connectWebSocket() {
  ws = new WebSocket(`ws://${BACKEND_URL}/ws/hologram`);

  ws.onopen = () => {
    addLog("Conectado ao FastAPI!", "success");
    setStatus("Conectado", "dot dot-connected", "IDLE", "status-value state-idle");
    robot.setRobotState("idle");
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.event === "state_change") {
        const state = data.state;
        if (window.speechSynthesis?.speaking && state === "idle") return;
        robot.setRobotState(state);
        if (hologramStateEl) {
          hologramStateEl.textContent = state.toUpperCase();
          hologramStateEl.className = `status-value state-${state}`;
        }
      }
    } catch (e) { console.error(e); }
  };

  ws.onclose = () => {
    setStatus("Desconectado", "dot dot-disconnected", "OFFLINE", "status-value state-error");
    robot.setRobotState("idle");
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
  if (hologramStateEl) {
    hologramStateEl.textContent = "SPEAKING";
    hologramStateEl.className = "status-value state-speaking";
  }

  currentUtterance.onend = () => {
    robot.setRobotState("idle");
    if (hologramStateEl) {
      hologramStateEl.textContent = "IDLE";
      hologramStateEl.className = "status-value state-idle";
    }
    currentUtterance = null;
  };

  currentUtterance.onerror = () => {
    robot.setRobotState("idle");
    if (hologramStateEl) {
      hologramStateEl.textContent = "IDLE";
      hologramStateEl.className = "status-value state-idle";
    }
    currentUtterance = null;
  };

  if (synth.paused) synth.resume();
  synth.speak(currentUtterance);
}
window.speakText = speakText;

window.speakPhrase = (key) => {
  const phrase = phrases[key];
  if (phrase) speakText(typeof phrase === 'function' ? phrase() : phrase);
};
window.speakCustomText = () => {
  const input = document.getElementById("voice-input");
  if (input && input.value.trim()) {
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
