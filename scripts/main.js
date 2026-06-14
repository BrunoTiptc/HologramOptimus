import HologramRobot from './HologramRobot.js';

const robot = new HologramRobot('hologram-display');
window.robot = robot;

let ws = null;
const BACKEND_URL = "127.0.0.1:8000";

const connDot         = document.getElementById("conn-dot");
const brainStatusText = document.getElementById("conn-text");
const hologramStateEl = document.getElementById("hologram-state");
const logTerminal     = document.getElementById("log-terminal");

// Drawer equivalents
const dConnDot    = document.getElementById("drawer-conn-dot");
const dConnText   = document.getElementById("drawer-conn-text");
const dStateEl    = document.getElementById("drawer-hologram-state");

const phrases = {
  welcome:   "Olá, operador! Eu sou o cérebro virtual do Optimus.",
  diagnosis: () => {
    const ok = ws && ws.readyState === WebSocket.OPEN;
    return ok
      ? "Iniciando autodiagnóstico. Conexão ativa com o cérebro FastAPI."
      : "Iniciando autodiagnóstico. Atenção: sem conexão com o cérebro. Operando em modo local.";
  },
  mirror: "Espelho, espelho meu... existe alguma IA com código mais limpo do que eu?"
};

// ── Gaveta ──────────────────────────────────────────────────────────────────
window.togglePanel = function() {
  const drawer   = document.getElementById('panel-drawer');
  const backdrop = document.getElementById('panel-backdrop');
  const open = drawer.classList.toggle('open');
  backdrop.classList.toggle('open', open);
};

// ── Logs ─────────────────────────────────────────────────────────────────────
function addLog(message, type = "info") {
  if (!logTerminal) return;
  const entry = document.createElement("div");
  entry.className = `log-entry log-entry-${type}`;
  entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
  logTerminal.appendChild(entry);
  logTerminal.scrollTop = logTerminal.scrollHeight;
}
window.addLog = addLog;

// ── Status ────────────────────────────────────────────────────────────────────
function setStatus(text, dotClass, stateText, stateClass) {
  if (brainStatusText) brainStatusText.textContent = text;
  if (connDot)         connDot.className = dotClass;
  if (hologramStateEl) { hologramStateEl.textContent = stateText; hologramStateEl.className = stateClass; }
  // Gaveta
  if (dConnText) dConnText.textContent = text;
  if (dConnDot)  dConnDot.className = dotClass;
  if (dStateEl)  { dStateEl.textContent = stateText; dStateEl.className = `drawer-status-value ${stateClass}`; }
}

// ── Linhas de boot reais ──────────────────────────────────────────────────────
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

  _addBootLine('Renderizador 3D', hasWebGL ? 'OK' : 'FALLBACK', hasWebGL ? 'boot-log-ok' : 'boot-log-warn', 300);
  _addBootLine('Síntese de voz',  hasVoice ? 'OK' : 'INDISP.',  hasVoice ? 'boot-log-ok' : 'boot-log-warn', 650);
  _addBootLine('Cérebro FastAPI', 'AGUARDANDO', 'boot-log-wait', 1000);
}
_runBootLog();

// ── Memória de Vozes (localStorage) ──────────────────────────────────────────
const HISTORY_KEY = "optimus_voice_history";
const HISTORY_MAX = 20;

function saveVoiceEntry(text, source = "manual") {
  try {
    const history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    history.unshift({ text, source, ts: Date.now() });
    if (history.length > HISTORY_MAX) history.pop();
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    _renderVoiceHistory();
  } catch(e) {}
}

function _renderVoiceHistory() {
  const list = document.getElementById("voice-history-list");
  if (!list) return;
  try {
    const history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    if (history.length === 0) {
      list.innerHTML = '<div class="voice-history-empty">Nenhuma fala registrada ainda.</div>';
      return;
    }
    const srcLabel = { manual: "Manual", redis: "Redis", boot: "Boot" };
    list.innerHTML = history.map(e => `
      <div class="voice-history-item source-${e.source||'manual'}">
        <div class="voice-history-text">"${e.text}"</div>
        <div class="voice-history-meta">
          <span>${new Date(e.ts).toLocaleTimeString()}</span>
          <span class="voice-history-source-tag">${srcLabel[e.source]||e.source}</span>
        </div>
      </div>`).join('');
  } catch(e) {}
}

window.clearVoiceHistory = function() {
  localStorage.removeItem(HISTORY_KEY);
  _renderVoiceHistory();
  addLog("Memória de vozes limpa.", "info");
};

// Carrega histórico ao abrir a gaveta
_renderVoiceHistory();

// ── Boas-vindas automático após boot (6s — depois que tudo assentou) ──────────
setTimeout(() => {
  const welcome = "Olá, operador! Eu sou o cérebro virtual do Optimus.";
  speakText(welcome, "boot");
}, 6000);

// ── WebSocket ─────────────────────────────────────────────────────────────────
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
        // Suporta formato novo {payload:{state}} e legado {state}
        const state = data.payload?.state ?? data.state;
        if (!state) return;
        if (window.speechSynthesis?.speaking && state === "idle") return;
        robot.setRobotState(state);
        addLog(`Estado: ${state}`, "info");
        const txt = state.toUpperCase();
        const cls = `status-value state-${state}`;
        if (hologramStateEl) { hologramStateEl.textContent = txt; hologramStateEl.className = cls; }
        if (dStateEl)         { dStateEl.textContent = txt; dStateEl.className = `drawer-status-value ${cls}`; }
      }

      // Voz recebida via Redis/broadcast de outra sessão
      else if (data.event === "voice_broadcast") {
        const textToSpeak = data.payload?.text;
        if (textToSpeak) {
          addLog(`[REDIS] Voz recebida: "${textToSpeak}"`, "info");
          speakText(textToSpeak, "redis");
        }
      }
    } catch (e) { console.error("Erro WebSocket:", e); }
  };

  ws.onclose = () => {
    setStatus("Desconectado", "dot dot-disconnected", "OFFLINE", "status-value state-error");
    robot.setRobotState("idle");
    setTimeout(connectWebSocket, 3000);
  };
}
connectWebSocket();

// ── Ações ──────────────────────────────────────────────────────────────────────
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

// ── Voz ───────────────────────────────────────────────────────────────────────
const synth = window.speechSynthesis;
let currentUtterance = null;

function speakText(text, source = "manual") {
  if (!synth) return;
  if (synth.speaking) synth.cancel();

  saveVoiceEntry(text, source);

  currentUtterance = new SpeechSynthesisUtterance(text);
  currentUtterance.lang   = "pt-BR";
  currentUtterance.pitch  = 0.85;
  currentUtterance.rate   = 1.05;

  robot.setRobotState("speaking");
  const speakCls = "status-value state-speaking";
  if (hologramStateEl) { hologramStateEl.textContent = "SPEAKING"; hologramStateEl.className = speakCls; }
  if (dStateEl)         { dStateEl.textContent = "SPEAKING"; dStateEl.className = `drawer-status-value ${speakCls}`; }

  const onDone = () => {
    robot.setRobotState("idle");
    const idleCls = "status-value state-idle";
    if (hologramStateEl) { hologramStateEl.textContent = "IDLE"; hologramStateEl.className = idleCls; }
    if (dStateEl)         { dStateEl.textContent = "IDLE"; dStateEl.className = `drawer-status-value ${idleCls}`; }
    currentUtterance = null;
  };
  currentUtterance.onend   = onDone;
  currentUtterance.onerror = onDone;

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
  if (input && input.value.trim()) { speakText(input.value.trim()); input.value = ""; }
};
window.handleVoiceKeyPress = (e) => { if (e.key === 'Enter') window.speakCustomText(); };

window.addEventListener('keydown', (event) => {
  if (document.activeElement.tagName === 'INPUT') return;
  if (event.key === '1') window.speakPhrase('welcome');
  if (event.key === '2') window.speakPhrase('diagnosis');
  if (event.key === '3') window.speakPhrase('mirror');
});
