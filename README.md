code
Markdown
# PicLumen Batch Generator - Extensão para Chrome/Edge

[![Versão](https://img.shields.io/badge/Vers%C3%A3o-V2.4-blue)](https://github.com/leandrofussiger/PiclumenBatchGenerator)
[![Licença](https://img.shields.io/badge/Licen%C3%A7a-MIT-green)](LICENSE)
[![Autor](https://img.shields.io/badge/Autor-@leandrofussiger-lightgrey)](https://github.com/leandrofussiger)

Uma extensão de navegador para automatizar a geração de múltiplas imagens no PicLumen, enviando prompts em lote e, opcionalmente, realizando o download automático das imagens geradas.

## ✨ Funcionalidades

*   **Geração em Lote:** Envie uma lista de prompts, um por linha, para o PicLumen gerar imagens em sequência.
*   **Controle de Geração:** Inicie, pare e limpe o processo de geração diretamente do popup da extensão.
*   **Download Automático:** Opção para baixar automaticamente as imagens geradas após um atraso configurável, garantindo que as imagens estejam prontas.
*   **Tempo de Espera Configurável:** Ajuste o tempo de pausa entre o envio de cada prompt e o atraso para iniciar o download das imagens, otimizando o fluxo de trabalho.
*   **Modo Noturno:** Alterne entre os temas claro e escuro para uma experiência visual confortável.
*   **Interface Organizada:** Configurações separadas em uma aba dedicada para manter a interface principal de geração limpa.
*   **Status em Tempo Real:** Acompanhe o progresso da geração e os prompts restantes.
*   **Persistência de Estado:** O estado da geração e as configurações são salvos, permitindo que a extensão continue de onde parou ou mantenha suas preferências mesmo após o fechamento do navegador.

## 🚀 Instalação

Siga estes passos para instalar a extensão no seu navegador (Chrome ou Edge):

1.  **Baixe o Projeto:**
    *   Clique no botão verde "Code" no GitHub e selecione "Download ZIP".
    *   Descompacte o arquivo ZIP em uma pasta em seu computador.

2.  **Abra o Gerenciador de Extensões:**
    *   No Google Chrome, digite `chrome://extensions` na barra de endereço e pressione Enter.
    *   No Microsoft Edge, digite `edge://extensions` na barra de endereço e pressione Enter.

3.  **Ative o "Modo Desenvolvedor":**
    *   No canto superior direito da página do gerenciador de extensões, ative a chave "Modo Desenvolvedor".

4.  **Carregue a Extensão Descompactada:**
    *   Clique no botão "Carregar sem compactação" (ou "Load unpacked" no Chrome/Edge).
    *   Navegue até a pasta onde você descompactou o projeto (`PicLumen-Batch-Generator-main/`) e selecione-a.

5.  **Fixe a Extensão (Opcional):**
    *   Para facilitar o acesso, clique no ícone de "quebra-cabeça" na barra de ferramentas do navegador e, em seguida, clique no ícone de "alfinete" ao lado do "PicLumen Batch Generator" para fixá-lo.

## 💡 Como Usar

1.  **Navegue até o PicLumen:** Abra uma nova aba no seu navegador e acesse a página de criação do PicLumen: `https://www.piclumen.com/app/create`.
2.  **Abra o Popup da Extensão:** Clique no ícone da extensão "PicLumen Batch Generator" na sua barra de ferramentas do navegador.

### Aba "Gerador"

1.  **Insira os Prompts:** Na área de texto, digite seus prompts, um por linha. Cada linha será usada para gerar uma imagem separada.
2.  **Inicie a Geração:** Clique no botão **"Gerar Imagens"**. A extensão começará a enviar seus prompts para o PicLumen sequencialmente.
3.  **Status e Controle:** O status da geração será exibido na parte inferior do popup. Você pode clicar em **"Parar Geração"** a qualquer momento para interromper o processo ou **"Limpar Prompts"** para esvaziar a área de texto (apenas quando não estiver gerando).

### Aba "Configurações"

1.  **Tempo de Espera entre Prompts:** Defina o número de segundos que a extensão aguardará após o envio de um prompt antes de enviar o próximo.
2.  **Atraso Mínimo para Iniciar Download:** Especifique o tempo (em segundos) que a extensão aguardará após enviar um prompt e antes de tentar iniciar o download das imagens geradas por ele. Isso garante que as imagens tenham sido totalmente processadas e aparecido na página.
3.  **Download Automático:** Ative ou desative esta opção para que as imagens sejam baixadas automaticamente (respeitando o "Atraso mínimo para iniciar download").
4.  **Modo Noturno:** Use o toggle no canto superior direito do popup para alternar o tema da extensão.

## 📝 Observações Importantes

*   A extensão foi otimizada para a página `https://www.piclumen.com/app/create`. Certifique-se de estar nesta página para que a funcionalidade de geração funcione corretamente.
*   Se você mudar para outra aba durante o processo de geração, a extensão tentará reativar a aba do PicLumen para continuar o trabalho.
*   Mantenha o navegador e a aba do PicLumen abertos para garantir o funcionamento ininterrupto da extensão.
*   Em caso de problemas, verifique o console do Service Worker da extensão (em `chrome://extensions`, clique em "Detalhes" da extensão e depois em "Service Worker" ou "Inspect views: background page") para mensagens de erro.

## 🤝 Contribuição

Sinta-se à vontade para abrir issues para sugestões ou bugs, ou enviar pull requests se desejar contribuir com melhorias!

## 📄 Licença

Este projeto está licenciado sob a Licença MIT.

---

**Desenvolvido por [@leandrofussiger](https://github.com/leandrofussiger)**