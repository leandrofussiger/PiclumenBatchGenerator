// background.js (Service Worker)

// Objeto de estado global que será salvo/carregado
let appState = {
  currentPrompts: [],
  currentPromptIndex: 0,
  totalPrompts: 0,
  isGenerating: false,
  stopRequested: false,
  generationDelay: 15, // Padrão: tempo de espera entre o envio de prompts
  downloadDelay: 30, // Novo: Atraso mínimo para iniciar download após o prompt ser enviado
  picLumenTabId: null, // ID da aba do PicLumen onde a geração está ocorrendo
  autoDownloadEnabledForThisBatch: false, // Flag para o lote atual de geração
  pendingDownloads: [] // Array para armazenar { promptText: '...', timestamp: Date.now() }
};

// Variáveis de controle do monitor de download
let downloadMonitorIntervalId = null;
const DOWNLOAD_CHECK_INTERVAL_MS = 10 * 1000; // Verificar downloads a cada 10 segundos

// --- Funções de salvamento/carregamento de estado ---
async function loadAppState() {
  const data = await chrome.storage.local.get('appState');
  if (data.appState) {
    Object.assign(appState, data.appState);
  }
  // Normalizar estado ao carregar (se isGenerating for true mas stopRequested também)
  if (appState.isGenerating && appState.stopRequested) {
    appState.isGenerating = false;
    appState.stopRequested = false;
  }
  console.log('Estado carregado:', appState);
  // Garante que o estado recém-carregado seja enviado para qualquer popup que possa estar aberto
  broadcastStatus();

  // Reinicia o monitor de download se houver downloads pendentes ou a geração estava ativa
  if (appState.autoDownloadEnabledForThisBatch && (appState.isGenerating || appState.pendingDownloads.length > 0)) {
      startAutoDownloadMonitor();
  } else {
      stopAutoDownloadMonitor(); // Garante que não esteja rodando sem necessidade
  }
}

async function saveAppState() {
  await chrome.storage.local.set({ appState: appState });
  console.log('Estado salvo:', appState);
}

// --- Funções para interagir com a página do PicLumen (injetadas) ---

/**
 * Injeta e executa na aba do PicLumen para enviar o prompt.
 * @param {string} promptText O texto do prompt a ser inserido.
 */
async function sendPromptToPicLumenPage(promptText) {
  const inputElement = document.querySelector('textarea.n-input__textarea-el');
  const generateButton = document.querySelector('button.n-button.n-button--primary-type.n-button--medium-type');
  
  if (!inputElement || !generateButton) {
    console.error('sendPromptToPicLumenPage: Elementos essenciais do PicLumen não encontrados (input ou botão de gerar).');
    // Envia uma mensagem de erro para o service worker
    chrome.runtime.sendMessage({ action: 'criticalPageError', message: 'Input or generate button not found' });
    return { success: false, error: 'Input or generate button not found' };
  }

  // Limpar campo de prompt anterior antes de injetar o novo
  inputElement.value = '';
  inputElement.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 100)); // Pequena espera

  inputElement.focus();
  inputElement.value = promptText;
  inputElement.dispatchEvent(new Event('input', { bubbles: true }));
  inputElement.dispatchEvent(new Event('change', { bubbles: true }));
  inputElement.dispatchEvent(new Event('blur', { bubbles: true }));

  await new Promise(resolve => setTimeout(resolve, 300)); // Pequena espera para o input estabilizar

  generateButton.click();
  console.log(`sendPromptToPicLumenPage: Prompt '${promptText}' inserido e botão de gerar clicado.`);

  return { success: true };
}

/**
 * Injeta e executa na aba do PicLumen para realizar o download de imagens.
 * Procura por novas imagens (não marcadas como baixadas) e clica no botão de download.
 * @param {string} promptText O prompt associado (para identificação nos logs, não usado na lógica de seleção da imagem).
 */
async function performDownloadsForPrompt(promptText) {
  // Seletor para o container principal onde as imagens são adicionadas
  const imageGridContainer = document.querySelector('div.grid.gap-2.shrink-0.flex-1'); 

  if (!imageGridContainer) {
    console.warn('performDownloadsForPrompt: Container de grid de imagens do PicLumen não encontrado. Pode ser que a página ainda não tenha carregado completamente ou o layout mudou.');
    return { success: false, error: 'Image grid container not found' };
  }

  let downloadedCount = 0;
  // Obter todos os contêineres de imagem
  const allImageContainers = document.querySelectorAll('div.relative.virtual-item-img');

  for (const container of allImageContainers) {
    // Verificar se a imagem já foi processada para download neste batch
    if (container.dataset.downloaded === 'true') {
        continue; // Pular se já marcou
    }

    const imgElement = container.querySelector('img');
    // Verifica se há um elemento de imagem, se a imagem está carregada (src, complete, naturalWidth)
    if (imgElement && imgElement.src && imgElement.complete && imgElement.naturalWidth > 0) {
      // Seletor do SVG dentro do botão de download (caminho do ícone de download)
      const downloadSvgPath = 'path[d*="M15.001 16.668C15.4612 16.668 15.834 17.0407 15.834 17.501C15.834 17.9612 15.4612 18.334 15.001 18.334H5.00098C4.54074 18.334 4.16797 17.9612 4.16797 17.501C4.16797 17.0407 4.54074 16.668 5.00098 16.668H15.001ZM10.001 1.66797C10.4612 1.66797 10.834 2.04074 10.834 2.50098V12.1562L14.4121 8.57812C14.7375 8.25312 15.2645 8.25312 15.5898 8.57812C15.9153 8.90356 15.9153 9.4314 15.5898 9.75684L10.5898 14.7568C10.2644 15.0821 9.7375 15.0821 9.41211 14.7568L4.41211 9.75684C4.08667 9.4314 4.08667 8.90356 4.41211 8.57812C4.73746 8.25312 5.26449 8.25312 5.58984 8.57812L9.16797 12.1562V2.50098C9.16797 2.04074 9.54074 1.66797 10.001 1.66797Z"]';
      const downloadButtonSvg = container.querySelector(downloadSvgPath);
      
      if (downloadButtonSvg) {
        const clickableDownloadAction = downloadButtonSvg.closest('.action-item');
        if (clickableDownloadAction) {
          clickableDownloadAction.click(); // Clica no botão de download
          container.dataset.downloaded = 'true'; // Marca este container como "baixado" para não tentar de novo
          downloadedCount++;
          console.log(`performDownloadsForPrompt: Download iniciado para imagem ${imgElement.src.substring(0, 50)}...`);
          await new Promise(r => setTimeout(r, 500)); // Pequena pausa entre downloads para evitar sobrecarga
        } else {
            console.warn('performDownloadsForPrompt: Botão clicável de download não encontrado para um SVG de download.');
        }
      } else {
          // console.log('performDownloadsForPrompt: SVG de download não encontrado para esta imagem.');
      }
    }
  }

  if (downloadedCount > 0) {
    console.log(`performDownloadsForPrompt: Total de ${downloadedCount} imagens baixadas para este monitoramento. (Prompt: "${promptText}")`);
    return { success: true, downloadedCount: downloadedCount };
  } else {
    // console.log('performDownloadsForPrompt: Nenhuma nova imagem detectada ou pronta para download neste momento.');
    return { success: false, downloadedCount: 0, message: 'No new images found or ready' };
  }
}


/**
 * Injeta e executa na aba do PicLumen para limpar o campo de texto do prompt.
 */
async function clearInputField() {
  const inputElement = document.querySelector('textarea.n-input__textarea-el');
  if (inputElement) {
    inputElement.value = '';
    inputElement.dispatchEvent(new Event('input', { bubbles: true }));
    inputElement.dispatchEvent(new Event('change', { bubbles: true }));
    console.log('clearInputField: Campo de prompt limpo na página.');
    return { success: true };
  } else {
    console.error('clearInputField: Elemento de input do PicLumen não encontrado.');
    return { success: false, error: 'Input element not found' };
  }
}

// --- Monitor de Download Automático em Segundo Plano ---
async function autoDownloadMonitorLoop() {
  if (!appState.autoDownloadEnabledForThisBatch || appState.pendingDownloads.length === 0 || !appState.picLumenTabId) {
    // console.log("Download monitor inativo ou sem downloads pendentes.");
    return; // Não faz nada se o download automático não estiver ativo ou não houver itens
  }

  const now = Date.now();
  // Filtra downloads que já passaram do atraso mínimo configurado
  const downloadsToProcess = appState.pendingDownloads.filter(item => {
    return now - item.timestamp >= (appState.downloadDelay * 1000);
  });

  if (downloadsToProcess.length === 0) {
      // console.log("Nenhum download pendente atingiu o atraso mínimo ainda.");
      return;
  }

  console.log(`DownloadMonitor: Tentando processar ${downloadsToProcess.length} downloads pendentes.`);

  // Para cada item que passou do delay, tenta baixar
  for (const downloadItem of downloadsToProcess) {
    try {
        const result = await chrome.scripting.executeScript({
            target: { tabId: appState.picLumenTabId },
            function: performDownloadsForPrompt,
            args: [downloadItem.promptText] // Passa o prompt para identificação nos logs
        });

        if (result && result[0] && result[0].result && result[0].result.success) {
            console.log(`DownloadMonitor: Sucesso na tentativa de download para prompt "${downloadItem.promptText}".`);
            // Remove o item da lista de pendentes APENAS se a tentativa de script foi bem-sucedida,
            // indicando que o script foi executado e tentou baixar.
            appState.pendingDownloads = appState.pendingDownloads.filter(item => item !== downloadItem);
            await saveAppState(); // Salva o estado após remover
        } else {
            console.warn(`DownloadMonitor: Tentativa de download para prompt "${downloadItem.promptText}" falhou ou nenhuma imagem nova. Irá tentar novamente (se ainda estiver na lista).`);
            // Se o script falhou (ex: elementos não encontrados), ele permanece na lista para uma próxima tentativa.
            // Para evitar loops infinitos, poderíamos adicionar um contador de tentativas ou um tempo máximo de vida aqui.
        }
    } catch (error) {
        console.error(`DownloadMonitor: Erro crítico durante a execução do script de download para prompt "${downloadItem.promptText}":`, error);
        // Se a aba foi fechada ou há um erro crítico, remove da lista para não travar
        appState.pendingDownloads = appState.pendingDownloads.filter(item => item !== downloadItem);
        await saveAppState();
    }
  }
}

function startAutoDownloadMonitor() {
  if (downloadMonitorIntervalId) {
    clearInterval(downloadMonitorIntervalId); // Limpa qualquer monitor anterior
  }
  downloadMonitorIntervalId = setInterval(autoDownloadMonitorLoop, DOWNLOAD_CHECK_INTERVAL_MS);
  console.log(`Download Monitor iniciado, verificando a cada ${DOWNLOAD_CHECK_INTERVAL_MS / 1000} segundos.`);
}

function stopAutoDownloadMonitor() {
  if (downloadMonitorIntervalId) {
    clearInterval(downloadMonitorIntervalId);
    downloadMonitorIntervalId = null;
    console.log('Download Monitor parado.');
  }
  appState.pendingDownloads = []; // Limpa downloads pendentes ao parar o monitor
  saveAppState();
}

// --- Loop principal de geração (roda no Service Worker) ---
async function startGenerationLoop() {
  if (!appState.isGenerating || !appState.picLumenTabId) {
    console.error("startGenerationLoop: Tentativa de iniciar loop de geração sem estado válido.");
    appState.isGenerating = false;
    await saveAppState();
    stopAutoDownloadMonitor(); // Garante que o monitor pare
    return;
  }

  await saveAppState(); // Salva o estado inicial (isGenerating=true)
  broadcastStatus(); // Notifica o popup

  // Garante que o monitor de download esteja ativo se o auto-download estiver habilitado
  if (appState.autoDownloadEnabledForThisBatch) {
      startAutoDownloadMonitor();
  } else {
      stopAutoDownloadMonitor(); // Garante que esteja parado se não for para baixar
  }

  try {
    const tab = await chrome.tabs.get(appState.picLumenTabId);
    if (!tab) throw new Error('Aba do PicLumen não encontrada.');
    
    // Ativa a aba do PicLumen. ATENÇÃO: Se o usuário mudar de aba, a extensão tentará reativar esta.
    await chrome.tabs.update(appState.picLumenTabId, { active: true });
    await new Promise(resolve => setTimeout(resolve, 2000)); // Espera a aba ficar ativa e carregar um pouco
    
  } catch (error) {
    console.error('startGenerationLoop: Erro ao ativar a aba do PicLumen, abortando geração:', error);
    appState.isGenerating = false;
    appState.stopRequested = true;
    await saveAppState();
    broadcastStatus();
    stopAutoDownloadMonitor(); // Parar o monitor em caso de erro crítico da aba
    return;
  }

  // Loop principal para enviar prompts
  for (let i = appState.currentPromptIndex; i < appState.totalPrompts; i++) {
    if (appState.stopRequested) {
      console.log('startGenerationLoop: Geração interrompida pelo usuário.');
      break;
    }
    
    appState.currentPromptIndex = i;
    await saveAppState(); // Salva o progresso
    broadcastStatus(); // Notifica o popup com o progresso

    const promptToSend = appState.currentPrompts[i];

    try {
      // Injeta e executa a função na aba do PicLumen para enviar o prompt
      const scriptResult = await chrome.scripting.executeScript({
        target: { tabId: appState.picLumenTabId },
        function: sendPromptToPicLumenPage,
        args: [promptToSend]
      });

      if (scriptResult && scriptResult[0] && scriptResult[0].result && scriptResult[0].result.success === false) {
          console.error('startGenerationLoop: Erro na função injetada sendPromptToPicLumenPage. Interrompendo geração.');
          appState.stopRequested = true;
          appState.isGenerating = false;
          await saveAppState();
          broadcastStatus();
          break; // Sai do loop
      }

    } catch (error) {
      console.error('startGenerationLoop: Erro durante a execução do script injetado (aba fechada, navegou, etc.):', error);
      appState.stopRequested = true;
      appState.isGenerating = false;
      await saveAppState();
      broadcastStatus();
      break;
    }

    // Adiciona o prompt para o monitor de download (se o download automático estiver ativo)
    if (appState.autoDownloadEnabledForThisBatch) {
        appState.pendingDownloads.push({
            promptText: promptToSend,
            timestamp: Date.now() // Registra o momento em que o prompt foi enviado
        });
        await saveAppState(); // Salva o estado com o novo download pendente
    }

    appState.currentPrompts[i] = ''; // Marca o prompt como processado (limpa do array)

    // Atraso configurado APÓS o prompt ter sido enviado e antes do próximo
    await new Promise(resolve => setTimeout(resolve, appState.generationDelay * 1000));
  }

  // Finaliza a geração
  appState.isGenerating = false;
  
  if (!appState.stopRequested) {
    console.log('startGenerationLoop: Geração concluída!');
    // Limpar o campo de texto após a conclusão bem-sucedida
    try {
        await chrome.scripting.executeScript({
            target: { tabId: appState.picLumenTabId },
            function: clearInputField
        });
    } catch (error) {
        console.warn('startGenerationLoop: Não foi possível limpar o campo de input na página:', error);
    }
    
    appState.currentPrompts = []; // Limpa prompts completamente
    appState.currentPromptIndex = 0;
    appState.totalPrompts = 0;
  } else {
    console.log('startGenerationLoop: Geração parada pelo usuário.');
  }

  // Salva o estado final
  await saveAppState();
  broadcastStatus(); // Envia o status final para o popup
  
  // Parar o monitor de download se a geração terminou e não há mais downloads pendentes.
  // Se ainda houver downloads pendentes, o monitor pode continuar rodando até processá-los.
  if (appState.pendingDownloads.length === 0) {
      stopAutoDownloadMonitor();
  }
}

// --- Funções de comunicação com o Popup ---

// Envia o estado atual para todos os popups abertos
function broadcastStatus() {
  chrome.runtime.sendMessage({
    action: 'updatePopupStatus',
    state: appState
  }).catch(e => {
    // Captura o erro "Receiving end does not exist" se o popup estiver fechado
    // Este é um comportamento normal e esperado para popups, não é um erro fatal.
    if (e.message.includes("Receiving end does not exist")) {
        // console.log("Popup não está aberto para receber a atualização de status.");
    } else {
        console.error("Erro ao enviar mensagem para o popup:", e);
    }
  });
}

// Listener para mensagens do popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  (async () => { // Usar uma IIFE assíncrona para lidar com async/await no listener
    if (request.action === 'startGeneration') {
      if (appState.isGenerating) {
        sendResponse({ success: false, message: 'Já existe uma geração em andamento.' });
        return;
      }
      appState.currentPrompts = request.prompts;
      appState.totalPrompts = request.prompts.length;
      appState.currentPromptIndex = 0;
      appState.isGenerating = true;
      appState.stopRequested = false;
      appState.generationDelay = request.delay;
      appState.downloadDelay = request.downloadDelay; // Atualiza o delay de download
      appState.autoDownloadEnabledForThisBatch = request.autoDownload; // Atualiza a flag de auto-download
      appState.picLumenTabId = request.tabId;
      appState.pendingDownloads = []; // Limpa quaisquer downloads pendentes de sessões anteriores
      await saveAppState();
      startGenerationLoop();
      sendResponse({ success: true, message: 'Geração iniciada.' });

    } else if (request.action === 'stopGeneration') {
      appState.stopRequested = true;
      appState.isGenerating = false; // Parar imediatamente a flag de geração
      // O monitor de download pode continuar rodando para downloads pendentes ou parar se não houver mais.
      // A lógica dentro de startGenerationLoop e autoDownloadMonitorLoop irá lidar com isso.
      await saveAppState();
      broadcastStatus(); // Notifica o popup imediatamente sobre a parada
      sendResponse({ success: true, message: 'Solicitação de parada enviada.' });

    } else if (request.action === 'clearPrompts') {
      if (appState.isGenerating) {
        sendResponse({ success: false, message: 'Não é possível limpar prompts durante a geração.' });
        return;
      }
      appState.currentPrompts = [];
      appState.currentPromptIndex = 0;
      appState.totalPrompts = 0;
      appState.isGenerating = false;
      appState.stopRequested = false;
      appState.picLumenTabId = null;
      appState.pendingDownloads = []; // Limpa também os downloads pendentes
      stopAutoDownloadMonitor(); // Garante que o monitor pare
      await saveAppState();
      broadcastStatus(); // Notifica o popup sobre a limpeza
      sendResponse({ success: true, message: 'Prompts limpos.' });

    } else if (request.action === 'updateSettings') {
      // Usado para o popup notificar o service worker sobre mudanças em configurações que ele precisa saber.
      appState.generationDelay = request.delay;
      // appState.downloadDelay = request.downloadDelay; // O downloadDelay será enviado na startGeneration
      // appState.autoDownloadEnabledForThisBatch = request.autoDownload; // Será enviado na startGeneration
      await saveAppState();
      sendResponse({ success: true, message: 'Configurações atualizadas.' });

    } else if (request.action === 'requestAppState') {
      // Quando o popup abre, ele pede o estado atual do service worker
      sendResponse({ appState: appState });
    } else if (request.action === 'criticalPageError') {
      // Handler para erros críticos reportados pelo script injetado
      console.error('Service Worker: Erro crítico reportado do script injetado:', request.message);
      appState.isGenerating = false;
      appState.stopRequested = true;
      await saveAppState();
      broadcastStatus();
      stopAutoDownloadMonitor();
    }
  })();
  return true; // Indica que a resposta será enviada assincronamente
});

// --- Inicialização do Service Worker ---
chrome.runtime.onInstalled.addListener(() => {
  console.log('Auto Piclumen Service Worker instalado.');
  loadAppState();
});

chrome.runtime.onStartup.addListener(() => {
  console.log('Auto Piclumen Service Worker iniciado.');
  loadAppState();
});

// Listener para manter o Service Worker ativo (opcional, para cenários específicos)
// window.setInterval(() => {}, 10000); // Exemplo de keep-alive, se necessário, mas pode não ser ideal.