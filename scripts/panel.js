let ws = null;
const BACKEND_URL = "127.0.0.1:8000";

const brainStatusText = document.getElementById("conn-text");
const connDot         = document.getElementById("conn-dot");
const hologramStateEl = document.getElementById("hologram-state");
const logTerminal     = document.getElementById("log-terminal");

const phrases = {
  welcome:   "Olá, operador! Eu sou o cérebro virtual do Optimus.",
  diagnosis: () => {
    const conectado = ws && ws.readyState === WebSocket.OPEN;
    return conectado
      ? "Iniciando autodiagnóstico. Conexão ativa com o cérebro FastAPI."
      : "Iniciando autodiagnóstico. Atenção: sem conexão com o cérebro. Operando em modo local.";
  },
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
    hologramStateEl.textContent = "IDLE";
    hologramStateEl.className = "status-value state-idle";
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.event === "state_change") {
        const state = data.state;
        hologramStateEl.textContent = state.toUpperCase();
        hologramStateEl.className = `status-value state-${state}`;
      }
    } catch (e) { console.error(e); }
  };

  ws.onclose = () => {
    brainStatusText.textContent = "Desconectado";
    connDot.className = "dot dot-disconnected";
    hologramStateEl.textContent = "OFFLINE";
    hologramStateEl.className = "status-value state-error";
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
  } catch (err) { addLog(`Erro ao enviar comando.`, "error"); }
};

const synth = window.speechSynthesis;

function speakText(text) {
  if (!synth) return;
  if (synth.speaking) synth.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.lang = "pt-BR";
  utt.pitch = 0.85;
  utt.rate = 1.05;
  addLog(`[VOZ] "${text.substring(0, 40)}..."`, "voice");
  synth.speak(utt);
}

window.speakPhrase = (key) => {
  const phrase = phrases[key];
  if (phrase) speakText(typeof phrase === 'function' ? phrase() : phrase);
};
window.speakCustomText = () => {
  const input = document.getElementById("voice-input");
  if (input.value.trim()) { speakText(input.value.trim()); input.value = ""; }
};
window.handleVoiceKeyPress = (e) => { if (e.key === 'Enter') window.speakCustomText(); };
