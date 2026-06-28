import HologramRobot from './HologramRobot.js';

const robot = new HologramRobot('hologram-display');
window.robot = robot; 

let ws = null;
const BACKEND_URL = "127.0.0.1:8000"; // <-- Limpo e apontando para o IP estável

const brainStatusText = document.getElementById("conn-text");
const connDot = document.getElementById("conn-dot");
const hologramStateEl = document.getElementById("drawer-hologram-state");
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
  
  // Atualiza a gaveta do painel
  const drawerConnText = document.getElementById("drawer-conn-text");
  const drawerConnDot = document.getElementById("drawer-conn-dot");
  if (drawerConnText) drawerConnText.textContent = "Conectado";
  if (drawerConnDot) drawerConnDot.className = "dot dot-connected";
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
  
  // Atualiza a gaveta do painel
  const drawerConnText = document.getElementById("drawer-conn-text");
  const drawerConnDot = document.getElementById("drawer-conn-dot");
  if (drawerConnText) drawerConnText.textContent = "Desconectado";
  if (drawerConnDot) drawerConnDot.className = "dot dot-disconnected";
  
  if (hologramStateEl) {
    hologramStateEl.textContent = "OFFLINE";
    hologramStateEl.className = "status-value state-error";
  }
  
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

// --- 1. SEUS ATALHOS ATUAIS (Mantidos para teste rápido) ---
window.addEventListener('keydown', (event) => {
  if (document.activeElement.tagName === 'INPUT') return;
  if (event.key === '1') window.speakPhrase('welcome');
  if (event.key === '2') window.speakPhrase('diagnosis');
  if (event.key === '3') window.speakPhrase('mirror');
});

// --- 2. NOVA INTEGRAÇÃO COM O CÉREBRO FASTAPI ---
// Aguarda o HTML carregar para mapear os elementos da tela
document.addEventListener('DOMContentLoaded', () => {
    // ATENÇÃO: Verifique no seu index.html se os IDs são exatamente esses ('chat-input' e 'send-btn')
    const chatInput = document.getElementById('chat-input') || document.querySelector('input[type="text"]');
    const sendButton = document.getElementById('send-btn') || document.querySelector('button');

    if (!chatInput) {
        console.warn("Aviso: Campo de entrada de texto não encontrado no HTML.");
        return;
    }

    // Função principal que envia a mensagem para a FastAPI
    async function handleSendMessage() {
        const text = chatInput.value.trim();
        if (!text) return;

        try {
            // Desativa o input e o botão para evitar múltiplos envios enquanto a IA processa
            chatInput.disabled = true;
            if (sendButton) sendButton.disabled = true;

            // Envia o texto para o motor de NLP/Watson na FastAPI
            const response = await fetch(`http://${BACKEND_URL}/robot/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    message: text,
                    userId: "operador_default", // Mude aqui se tiver controle de usuários
                    sessionId: "sessao_ativa"    // Mude aqui para controlar as 5 interações do Watson
                })
            });

            if (!response.ok) {
                throw new Error(`Erro na API: ${response.status}`);
            }

            const data = await response.json();

            // Envia a resposta da IA para a sua Web Speech API local (que ativa o rosto magenta/púrpura)
            if (data && data.response) {
                // Usando window.speakText (ou ajuste para a sua função nativa de fala)
                if (typeof window.speakText === 'function') {
                    window.speakText(data.response);
                } else {
                    console.log("IA Respondeu:", data.response);
                }
            }

        } catch (error) {
            console.error("Erro ao conectar com o cérebro FastAPI:", error);
            if (typeof window.speakText === 'function') {
                window.speakText("Erro de comunicação com o sistema central.");
            }
        } finally {
            // Reativa os campos e limpa a caixa de texto
            chatInput.disabled = false;
            if (sendButton) sendButton.disabled = false;
            chatInput.value = '';
            chatInput.focus();
        }
    }


    // Dispara ao clicar no botão 🗣️
    if (sendButton) {
        sendButton.addEventListener('click', handleSendMessage);
    }

    // Dispara ao apertar "Enter" dentro do campo de texto
    chatInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            handleSendMessage();
        }
    });
});

// --- INTEGRAÇÃO DO CHAT COM A FASTAPI (PROJECT OPTIMUS) ---

// Torna as funções globais para que o index.html consiga acessá-las via onclick/onkeypress
window.speakCustomText = async function() {
    const voiceInput = document.getElementById('voice-input');
    const sendButton = document.querySelector('.btn-send');
    
    // Mapeia os novos elementos do Live Inspector
    const watsonIntent = document.getElementById('watson-intent');
    const watsonOperator = document.getElementById('watson-operator');
    const watsonSlots = document.getElementById('watson-slots');
    
    if (!voiceInput) return;
    
    const text = voiceInput.value.trim();
    if (!text) return;

    try {
        voiceInput.disabled = true;
        if (sendButton) sendButton.style.opacity = '0.5';

        const response = await fetch('http://127.0.0.1:8000/robot/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: text,
                userId: "operador_default",
                sessionId: "sessao_ativa"
            })
        });

        if (!response.ok) throw new Error(`Erro na API: ${response.status}`);
        const data = await response.json();

        // --- ATUALIZAÇÃO DO LIVE INSPECTOR ---
        if (data) {
            // Atualiza a Intenção Detectada (Ex: saudações, diagnóstico)
            if (watsonIntent) {
                watsonIntent.textContent = (data.intent || 'NÃO DETECTADA').toUpperCase();
                watsonIntent.className = data.intent ? "state-success" : "state-error"; 
                // Nota: usei as classes padrão do seu CSS se existirem, ou mude para ajustar a cor
            }

            // Atualiza o Operador extraído via Slot-Filling
            if (watsonOperator) {
                // Tenta buscar de dentro dos slots ou do contexto do Watson
                const nomeOperador = data.slots?.operador || data.context?.operador || '-';
                watsonOperator.textContent = nomeOperador;
            }

            // Exibe o JSON completo de variáveis de contexto limpo e formatado
            if (watsonSlots) {
                const contextoExibicao = data.slots || data.context || {};
                watsonSlots.textContent = JSON.stringify(contextoExibicao, null, 2);
            }
        }
        // -------------------------------------

        // Fluxo de áudio normal
        if (data && data.response) {
            if (typeof window.speakText === 'function') {
                window.speakText(data.response);
            } else if (typeof window.speakPhrase === 'function') {
                window.speakPhrase(data.response); 
            }
        }

    } catch (error) {
        console.error("Erro ao conectar com a FastAPI:", error);
        if (typeof window.speakText === 'function') {
            window.speakText("Erro de comunicação com o sistema central.");
        }
    } finally {
        voiceInput.disabled = false;
        if (sendButton) sendButton.style.opacity = '1';
        voiceInput.value = '';
        voiceInput.focus();
    }
};

// Substitua o seu fetch por este:
const response = await fetch("http://127.0.0.1:8000/robot/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ 
    userId: "operador_bruno",      // ID do usuário (pode ser dinâmico ou fixo para teste)
    sessionId: "sessao_optimus_1", // ID da sessão atual (pode ser dinâmico ou fixo para teste)
    message: "teste"               // A mensagem do usuário
  })
});

const data = await response.json();
console.log(data); // aqui você vê a resposta

// Função para limpar o terminal de logs/histórico de voz
window.clearVoiceHistory = function() {
    const logTerminal = document.getElementById("log-terminal");
    if (logTerminal) {
        logTerminal.innerHTML = ""; // Apaga todas as linhas de log na tela
        addLog("Histórico de logs limpo pelo operador.", "info");
    } else {
        console.warn("Elemento 'log-terminal' não foi encontrado para limpar.");
    }
};