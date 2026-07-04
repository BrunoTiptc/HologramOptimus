let ws = null;
const BACKEND_URL = "127.0.0.1:8000";
const HISTORY_KEY  = "optimus_voice_history";
const HISTORY_MAX  = 20;

const brainStatusText = document.getElementById("conn-text");
const connDot         = document.getElementById("conn-dot");
const hologramStateEl = document.getElementById("hologram-state");
const logTerminal     = document.getElementById("log-terminal");

// Novos elementos de interface
const firestoreText   = document.getElementById("firestore-text");
const firestoreDot    = document.getElementById("firestore-dot");
const redisText       = document.getElementById("redis-text");
const redisDot        = document.getElementById("redis-dot");
const sessionsListEl  = document.getElementById("firestore-sessions");
const redisKeysListEl = document.getElementById("redis-keys");

const phrases = {
  diagnosis: () => {
    const ok = ws && ws.readyState === WebSocket.OPEN;
    return ok
      ? "Iniciando autodiagnóstico. Conexão ativa com o cérebro FastAPI."
      : "Iniciando autodiagnóstico. Atenção: sem conexão com o cérebro. Operando em modo local.";
  },
  mirror: "Espelho, espelho meu... existe alguma IA com código mais limpo do que eu?"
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

// ── Status Geral ──────────────────────────────────────────────────────────────
function setStatus(text, dotClass, stateText, stateClass) {
  if (brainStatusText) brainStatusText.textContent = text;
  if (connDot)         connDot.className = dotClass;
  if (hologramStateEl) { hologramStateEl.textContent = stateText; hologramStateEl.className = stateClass; }
}

// ── Memória de Vozes (localStorage) ──────────────────────────────────────────
function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; }
  catch { return []; }
}

function saveVoiceEntry(text, source = "manual") {
  const history = loadHistory();
  history.unshift({ text, source, ts: Date.now() });
  if (history.length > HISTORY_MAX) history.pop();
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  const list = document.getElementById("voice-history-list");
  if (!list) return;
  const history = loadHistory();
  if (history.length === 0) {
    list.innerHTML = '<div class="voice-history-empty">Nenhuma fala registrada ainda.</div>';
    return;
  }
  const sourceLabel = { manual: "Manual", redis: "Redis", boot: "Boot" };
  list.innerHTML = history.map(entry => {
    const time = new Date(entry.ts).toLocaleTimeString();
    const src  = entry.source || "manual";
    return `
      <div class="voice-history-item source-${src}">
        <div class="voice-history-text">"${entry.text}"</div>
        <div class="voice-history-meta">
          <span>${time}</span>
          <span class="voice-history-source-tag">${sourceLabel[src] || src}</span>
        </div>
      </div>`;
  }).join('');
}

window.clearVoiceHistory = function() {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
  addLog("Memória de vozes limpa.", "info");
};

// Carrega histórico ao abrir
renderHistory();

// ── WebSocket ─────────────────────────────────────────────────────────────────
function connectWebSocket() {
  ws = new WebSocket(`ws://${BACKEND_URL}/ws/hologram`);

  ws.onopen = () => {
    addLog("Conectado ao FastAPI!", "success");
    setStatus("Conectado", "dot dot-connected", "IDLE", "status-value state-idle");
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);

      // 1. Mudança de Estado Geral do Holograma
      if (data.event === "state_change") {
        const state = data.payload?.state ?? data.state;
        if (!state) return;
        addLog(`Estado: ${state}`, "info");
        if (hologramStateEl) {
          hologramStateEl.textContent = state.toUpperCase();
          hologramStateEl.className = `status-value state-${state}`;
        }
      } 
      
      // 2. Transmissão de Voz via Redis Pub/Sub
      else if (data.event === "voice_broadcast") {
        const text = data.payload?.text;
        if (text) {
          addLog(`[REDIS] Voz recebida: "${text.substring(0, 50)}"`, "info");
          saveVoiceEntry(text, "redis");
          speakText(text);
        }
      } 
      
      // 3. Atualização de Infraestrutura (Redis + Firestore) vinda do Python
      else if (data.event === "infra_status") {
        const payload = data.payload || {};
        
        // Atualiza status visual do Firestore
        if (firestoreText && firestoreDot) {
          firestoreText.textContent = payload.firestore === "connected" ? "Conectado" : "Desconectado";
          firestoreDot.className = payload.firestore === "connected" ? "dot dot-connected" : "dot dot-disconnected";
        }

        // Atualiza status visual do Redis
        if (redisText && redisDot) {
          redisText.textContent = payload.redis === "connected" ? "Conectado" : "Desconectado";
          redisDot.className = payload.redis === "connected" ? "dot dot-connected" : "dot dot-disconnected";
        }

        // Atualiza Lista de Sessões Ativas
        if (sessionsListEl && payload.sessions) {
          if (payload.sessions.length === 0) {
            sessionsListEl.innerHTML = '<div class="voice-history-empty">Nenhuma sessão ativa encontrada.</div>';
          } else {
            sessionsListEl.innerHTML = payload.sessions.map(s => `
              <div style="padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.05);">
                👤 <strong>Sessão:</strong> ${s.id} | <span style="opacity:0.7">Usuário: ${s.userId}</span>
              </div>
            `).join('');
          }
        }

        // Atualiza Lista de Chaves do Redis
        if (redisKeysListEl && payload.redis_keys) {
          if (payload.redis_keys.length === 0) {
            redisKeysListEl.innerHTML = '<div class="voice-history-empty">Nenhuma chave detectada.</div>';
          } else {
            redisKeysListEl.innerHTML = payload.redis_keys.map(k => `
              <div style="color: #00ffcc; padding: 2px 0;">🔑 ${k}</div>
            `).join('');
          }
        }
      }

    } catch (e) { console.error("Erro WebSocket:", e); }
  };

  ws.onclose = () => {
    setStatus("Desconectado", "dot dot-disconnected", "OFFLINE", "status-value state-error");
    if (firestoreText) firestoreText.textContent = "Desconectado";
    if (firestoreDot) firestoreDot.className = "dot dot-disconnected";
    if (redisText) redisText.textContent = "Desconectado";
    if (redisDot) redisDot.className = "dot dot-disconnected";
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
  } catch (err) { addLog("Erro ao enviar comando.", "error"); }
};

// ── Voz ───────────────────────────────────────────────────────────────────────
const synth = window.speechSynthesis;

function speakText(text, source = "manual") {
  if (!synth) return;
  if (synth.speaking) synth.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.lang  = "pt-BR";
  utt.pitch = 0.85;
  utt.rate  = 1.05;
  saveVoiceEntry(text, source);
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

