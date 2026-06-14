let ws = null;
const BACKEND_URL = "127.0.0.1:8000";

const brainStatusText = document.getElementById("conn-text");
const connDot         = document.getElementById("conn-dot");
const hologramStateEl = document.getElementById("hologram-state");
const logTerminal     = document.getElementById("log-terminal");

const phrases = {
  diagnosis: () => {
    const ok = ws && ws.readyState === WebSocket.OPEN;
    return ok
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

function connectWebSocket() {
  ws = new WebSocket(`ws://${BACKEND_URL}/ws/hologram`);

  ws.onopen = () => {
    addLog("Conectado ao FastAPI!", "success");
    setStatus("Conectado", "dot dot-connected", "IDLE", "status-value state-idle");
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);

      if (data.event === "state_change") {
        // Suporta formato novo {payload:{state}} e legado {state}
        const state = data.payload?.state ?? data.state;
        if (!state) return;
        addLog(`Estado: ${state}`, "info");
        if (hologramStateEl) {
          hologramStateEl.textContent = state.toUpperCase();
          hologramStateEl.className = `status-value state-${state}`;
        }
      }

      // Voz recebida via Redis de outra sessão
      else if (data.event === "voice_broadcast") {
        const text = data.payload?.text;
        if (text) {
          addLog(`[REDIS] Voz recebida: "${text.substring(0, 50)}"`, "info");
          speakText(text);
        }
      }

    } catch (e) { console.error("Erro WebSocket:", e); }
  };

  ws.onclose = () => {
    setStatus("Desconectado", "dot dot-disconnected", "OFFLINE", "status-value state-error");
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
  } catch (err) { addLog("Erro ao enviar comando.", "error"); }
};

const synth = window.speechSynthesis;

function speakText(text) {
  if (!synth) return;
  if (synth.speaking) synth.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.lang  = "pt-BR";
  utt.pitch = 0.85;
  utt.rate  = 1.05;
  addLog(`[VOZ] "${text.substring(0, 50)}"`, "info");
  synth.speak(utt);
}

window.speakPhrase = (key) => {
  const phrase = phrases[key];
  if (phrase) speakText(typeof phrase === 'function' ? phrase() : phrase);
};
window.speakCustomText = () => {
  const input = document.getElementById("voice-input");
  if (input && input.value.trim()) { speakText(input.value.trim()); input.value = ""; }
};
window.handleVoiceKeyPress = (e) => { if (e.key === 'Enter') window.speakCustomText(); };
