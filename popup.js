// popup.js

// Variáveis de estado da UI
let isGenerating = false;
let stopRequested = false;
let currentPromptIndex = 0;
let totalPrompts = 0;
let generationDelay = 15; // Será o valor da config salva
let downloadDelay = 30; // Novo: Atraso para download
let isDarkMode = false;
let autoDownloadEnabled = false; // Novo: Estado do toggle de download
let activeTab = 'generator'; // Estado da aba ativa

// Elementos da UI
const promptInput = document.getElementById('promptInput');
const generateBtn = document.getElementById('generateBtn');
const stopBtn = document.getElementById('stopBtn');
const clearBtn = document.getElementById('clearBtn');
const statusDiv = document.getElementById('statusMessage');
const delayInput = document.getElementById('delayInput');
const downloadDelayInput = document.getElementById('downloadDelayInput');
const autoDownloadToggle = document.getElementById('autoDownloadToggle');
const finalMessageDiv = document.getElementById('finalMessage');
const darkModeToggle = document.getElementById('darkModeToggle');

const tabButtons = document.querySelectorAll('.tab-button');
const tabContents = document.querySelectorAll('.tab-content');

const helpLink = document.getElementById('helpLink');
if (helpLink) {
    helpLink.addEventListener('click', (e) => {
        e.preventDefault();
        chrome.tabs.create({ url: chrome.runtime.getURL('help.html') });
    });
}
// --- Funções de salvamento/carregamento de configurações (do popup) ---
async function loadPopupSettings() {
  const data = await chrome.storage.local.get(['generationDelay', 'downloadDelay', 'isDarkMode', 'autoDownloadEnabled', 'activeTab']);
  
  if (data.generationDelay !== undefined) {
    generationDelay = data.generationDelay;
  }
  if (data.downloadDelay !== undefined) {
    downloadDelay = data.downloadDelay;
  }
  if (data.isDarkMode !== undefined) {
    isDarkMode = data.isDarkMode;
  }
  if (data.autoDownloadEnabled !== undefined) {
    autoDownloadEnabled = data.autoDownloadEnabled;
  }
  if (data.activeTab !== undefined) { // Carrega a aba ativa
      activeTab = data.activeTab;
  }

  delayInput.value = generationDelay;
  downloadDelayInput.value = downloadDelay;
  darkModeToggle.checked = isDarkMode;
  autoDownloadToggle.checked = autoDownloadEnabled;
  
  applyDarkMode(isDarkMode); // Aplica o tema ao carregar
  showTab(activeTab); // Mostra a aba salva
}

async function savePopupSettings() {
  const newGenerationDelay = parseInt(delayInput.value, 10);
  if (isNaN(newGenerationDelay) || newGenerationDelay < 5) {
    generationDelay = 5;
    delayInput.value = 5;
  } else {
    generationDelay = newGenerationDelay;
  }

  const newDownloadDelay = parseInt(downloadDelayInput.value, 10);
  if (isNaN(newDownloadDelay) || newDownloadDelay < 5) {
    downloadDelay = 5;
    downloadDelayInput.value = 5;
  } else {
    downloadDelay = newDownloadDelay;
  }

  isDarkMode = darkModeToggle.checked;
  autoDownloadEnabled = autoDownloadToggle.checked;

  await chrome.storage.local.set({
    generationDelay: generationDelay,
    downloadDelay: downloadDelay,
    isDarkMode: isDarkMode,
    autoDownloadEnabled: autoDownloadEnabled,
    activeTab: activeTab // Salva a aba ativa
  });

  // Notifica o background script sobre a mudança no delay (apenas o delay de geração é direto)
  chrome.runtime.sendMessage({
    action: 'updateSettings',
    delay: generationDelay
  });

  applyDarkMode(isDarkMode); // Aplica o tema imediatamente
}


// --- Funções de UI ---

function applyDarkMode(enable) {
  if (enable) {
    document.body.classList.add('dark-mode');
  } else {
    document.body.classList.remove('dark-mode');
  }
}

// Função para mostrar a aba selecionada
function showTab(tabId) {
    tabContents.forEach(content => {
        content.classList.remove('active');
    });
    tabButtons.forEach(button => {
        button.classList.remove('active');
    });

    document.getElementById(tabId).classList.add('active');
    document.querySelector(`.tab-button[data-tab="${tabId}"]`).classList.add('active');
    activeTab = tabId; // Atualiza a aba ativa
    savePopupSettings(); // Salva a aba ativa para persistência
}


// Atualiza o contador e o status na interface do pop-up
function updateStatusMessage() {
  finalMessageDiv.style.display = 'none';

  if (stopRequested) {
    statusDiv.textContent = `Geração parada pelo usuário ( ${currentPromptIndex} de ${totalPrompts} ).`;
    generateBtn.disabled = false;
    stopBtn.disabled = true;
    clearBtn.disabled = false;
    finalMessageDiv.textContent = `A geração foi interrompida após ${currentPromptIndex} de ${totalPrompts} prompts.`;
    finalMessageDiv.style.display = 'block';
    finalMessageDiv.style.borderColor = '#ffc107'; // Borda amarela para parada
    finalMessageDiv.style.backgroundColor = 'var(--warning-bg-color, #fff3cd)';
    finalMessageDiv.style.color = 'var(--warning-text-color, #856404)';
  } else if (isGenerating) {
    statusDiv.textContent = `Gerando imagem ${currentPromptIndex + 1} de ${totalPrompts}...`;
    generateBtn.disabled = true;
    stopBtn.disabled = false;
    clearBtn.disabled = true;
  } else if (totalPrompts > 0 && currentPromptIndex === totalPrompts) {
    statusDiv.textContent = `Geração concluída! ${totalPrompts} imagens processadas.`;
    generateBtn.disabled = false;
    stopBtn.disabled = true;
    clearBtn.disabled = false;
    finalMessageDiv.textContent = `🎉 Todos os ${totalPrompts} prompts foram processados com sucesso!`;
    finalMessageDiv.style.display = 'block';
    finalMessageDiv.style.borderColor = '#28a745'; // Borda verde para sucesso
    finalMessageDiv.style.backgroundColor = 'var(--success-bg-color, #d4edda)';
    finalMessageDiv.style.color = 'var(--success-text-color, #155724)';
  } else {
    statusDiv.textContent = 'Aguardando prompts para gerar...';
    generateBtn.disabled = false;
    stopBtn.disabled = true;
    clearBtn.disabled = false;
  }
}

// --- Listeners de comunicação com o Service Worker ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'updatePopupStatus') {
    const state = request.state;
    isGenerating = state.isGenerating;
    stopRequested = state.stopRequested;
    currentPromptIndex = state.currentPromptIndex;
    totalPrompts = state.totalPrompts;
    // Filtra prompts vazios para não aparecerem na textarea
    promptInput.value = state.currentPrompts.filter(p => p !== '').join('\n');
    updateStatusMessage();
  }
});


// Função para obter o estado inicial do background script ao abrir o popup
async function getInitialAppState() {
    try {
        const response = await chrome.runtime.sendMessage({ action: 'requestAppState' });
        const state = response.appState;
        isGenerating = state.isGenerating;
        stopRequested = state.stopRequested;
        currentPromptIndex = state.currentPromptIndex;
        totalPrompts = state.totalPrompts;
        // Preenche com prompts restantes, filtrando os vazios
        promptInput.value = state.currentPrompts.filter(p => p !== '').join('\n');
        
        // Atualiza os valores dos inputs com o estado do background (se diferente do local)
        generationDelay = state.generationDelay;
        delayInput.value = state.generationDelay;
        downloadDelay = state.downloadDelay;
        downloadDelayInput.value = state.downloadDelay;
        autoDownloadEnabled = state.autoDownloadEnabledForThisBatch; // Usa o estado do SW
        autoDownloadToggle.checked = state.autoDownloadEnabledForThisBatch;

        updateStatusMessage();
    } catch (e) {
        console.warn("Não foi possível obter o estado do service worker, inicializando UI com estado padrão.", e);
        // Reseta o estado local da UI em caso de erro na comunicação
        isGenerating = false;
        stopRequested = false;
        currentPromptIndex = 0;
        totalPrompts = 0;
        promptInput.value = ''; 
        updateStatusMessage();
    }
}

// --- Inicialização do Pop-up ---
document.addEventListener('DOMContentLoaded', () => {
  loadPopupSettings(); // Carrega as configurações de UI (dark mode, delay)
  getInitialAppState(); // Obtém o estado da geração do service worker
});

// --- Event Listeners dos Controles da UI ---
delayInput.addEventListener('change', savePopupSettings);
downloadDelayInput.addEventListener('change', savePopupSettings);
darkModeToggle.addEventListener('change', savePopupSettings);
autoDownloadToggle.addEventListener('change', savePopupSettings);

// Event listeners para os botões das abas
tabButtons.forEach(button => {
    button.addEventListener('click', () => {
        const tabId = button.dataset.tab;
        showTab(tabId);
    });
});


// --- Event Listeners dos Botões de Ação ---

// Botão de Gerar Imagens
generateBtn.addEventListener('click', async () => {
  // Pega o estado mais recente do service worker antes de decidir
  try {
      const response = await chrome.runtime.sendMessage({ action: 'requestAppState' });
      if (response.appState.isGenerating) {
        alert('Já existe uma geração em andamento. Por favor, aguarde.');
        return;
      }
  } catch (e) {
      console.warn("Não foi possível obter o estado de geração do service worker, prosseguindo com verificação local.", e);
      if (isGenerating) { // Fallback para a variável local
          alert('Já existe uma geração em andamento. Por favor, aguarde.');
          return;
      }
  }

  const rawPrompts = promptInput.value.split('\n').filter(p => p.trim() !== '');

  if (rawPrompts.length === 0) {
    alert('Por favor, insira pelo menos um prompt.');
    return;
  }

  // Encontra a aba do PicLumen ou cria uma
  let [tab] = await chrome.tabs.query({ url: "https://www.piclumen.com/app/create*" });
  if (!tab) {
    tab = await chrome.tabs.create({ url: "https://www.piclumen.com/app/create" });
    // Dê um tempo extra se a aba foi recém-criada para o URL ser totalmente reconhecido
    await new Promise(resolve => setTimeout(resolve, 1500)); 
  }

  // Envia os prompts, delays e flags para o background script iniciar a geração
  chrome.runtime.sendMessage({
    action: 'startGeneration',
    prompts: rawPrompts,
    tabId: tab.id,
    delay: generationDelay, // Delay entre prompts
    downloadDelay: downloadDelay, // Atraso mínimo para iniciar download
    autoDownload: autoDownloadEnabled // Se o download automático está habilitado
  });

  // O popup vai receber atualizações via 'updatePopupStatus' do service worker
  // isGenerating será true, atualizando a UI
});

// Botão de Parar Geração
stopBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'stopGeneration' });
  // O popup vai receber o status de parada via 'updatePopupStatus'
});

// Botão de Limpar Prompts
clearBtn.addEventListener('click', async () => {
    try {
        const response = await chrome.runtime.sendMessage({ action: 'requestAppState' });
        if (response.appState.isGenerating) {
            alert('Não é possível limpar os prompts durante uma geração ativa. Por favor, pare a geração primeiro.');
            return;
        }
    } catch (e) {
        console.warn("Não foi possível obter o estado de geração do service worker, prosseguindo com verificação local para limpeza.", e);
        if (isGenerating) { // Fallback para a variável local
            alert('Não é possível limpar os prompts durante uma geração ativa. Por favor, pare a geração primeiro.');
            return;
        }
    }

    // Se não estiver gerando, envia a mensagem para o service worker limpar
    chrome.runtime.sendMessage({ action: 'clearPrompts' });
    // O popup vai receber o status de limpeza via 'updatePopupStatus'
});