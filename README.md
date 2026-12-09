<div align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:161D1E,50:2D393B,100:46585B&height=175&section=header&text=GesP%C3%A3o%20%E2%80%A2%20SIGE%204.0&fontSize=42&fontColor=FFFFFF&animation=fadeIn&fontAlignY=35&desc=Gest%C3%A3o%20Industrial%20de%20Estoque%2C%20Telemetria%20IIoT%20e%20IA%20Operacional&descAlignY=58&descSize=16" width="100%" alt="Banner GesPão" />
  <br />
  <p>
    <img src="https://img.shields.io/badge/STATUS-MVP_CONCLU%C3%8DDO-2D393B?style=for-the-badge" height="30" alt="Status" />
    <img src="https://img.shields.io/badge/CLOUD-MICROSOFT_AZURE-2D393B?style=for-the-badge&logo=microsoftazure&logoColor=white" height="30" alt="Azure" />
    <img src="https://img.shields.io/badge/MOBILE-EXPO_%26_REACT_NATIVE-2D393B?style=for-the-badge&logo=expo&logoColor=white" height="30" alt="Expo" />
    <img src="https://img.shields.io/badge/IIoT-ESP32_%26_FLASK-2D393B?style=for-the-badge&logo=espressif&logoColor=white" height="30" alt="ESP32" />
    <img src="https://img.shields.io/badge/IA-n8n_%26_VERTEX_AI-2D393B?style=for-the-badge&logo=n8n&logoColor=white" height="30" alt="n8n" />
  </p>
</div>

<br />

<h2>Showcase do Ecossistema</h2>

<p align="center">
  <a href="https://www.youtube.com/watch?v=xQYC1Z3-BDk">
    <img src="https://img.youtube.com/vi/xQYC1Z3-BDk/hqdefault.jpg" width="100%" alt="Assistir ao vídeo do Showcase do Ecossistema no YouTube" />
  </a>
  <br />
  <a href="https://www.youtube.com/watch?v=xQYC1Z3-BDk">▶ Assistir ao vídeo no YouTube</a>
</p>

<blockquote>
  Ecossistema industrial desenvolvido para a <strong>Panificadora Três Irmãos</strong>, integrando <strong>IHM Mobile</strong>, <strong>Painel Industrial Kiosk</strong>, <strong>Monitoramento IIoT de Câmara Fria</strong>, <strong>Backend Serverless Azure</strong> e <strong>Agentes de IA no n8n</strong> para rastreabilidade de lotes, redução de perdas e conformidade sanitária.
</blockquote>

<br />

<h2>Pilares da Solução</h2>

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <h4>1. Controle FEFO e Rastreabilidade por QR Code</h4>
      <p>Geração e impressão de etiquetas térmicas (300 px) por volume físico. O algoritmo <strong>FEFO</strong> (<em>First Expired, First Out</em>) prioriza automaticamente os insumos mais próximos do vencimento durante a retirada para produção e emite alertas visuais por faixa crítica.</p>
    </td>
    <td width="50%" valign="top">
      <h4>2. Telemetria IIoT com Tripla Redundância</h4>
      <p>Monitoramento contínuo da câmara fria a cada <strong>2,5 s</strong> via <strong>ESP32 + 3 sensores DHT11</strong>. Desvios superiores a <strong>5,0 °C</strong> ou <strong>35,0%</strong> de umidade em relação à média isolam falhas de hardware e abrem tarefas automáticas de manutenção na nuvem.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>3. Copiloto IA e Automação Operacional</h4>
      <p>Fluxos no <strong>n8n + Google Vertex AI</strong> permitem consultas em linguagem natural sobre o estado da fábrica, retornando cartões interativos de ação (ajuste de estoque mínimo/máximo) e gerando tarefas preventivas de reposição e descarte a cada 12 horas.</p>
    </td>
    <td width="50%" valign="top">
      <h4>4. Visão Chão de Fábrica (Kiosk) e Segurança</h4>
      <p>Painel industrial <strong>Kiosk v2.2</strong> de alto contraste projetado para leitura a 5 metros em Raspberry Pi 4, aliado à autenticação corporativa via <strong>Microsoft Entra ID (OAuth 2.0 + PKCE + 2FA)</strong> e controle de acesso por papéis (RBAC).</p>
    </td>
  </tr>
</table>

<br />

<h2>Arquitetura do Ecossistema</h2>

<table width="100%">
  <tr>
    <td width="33.3%" valign="top">
      <div align="center">
        <img src="https://img.shields.io/badge/1._BORDA_%26_CH%C3%83O_DE_F%C3%81BRICA-2D393B?style=for-the-badge" width="100%" height="28" alt="Borda" />
      </div>
      <br />
      <ul>
        <li><strong>ESP32 + 3x DHT11</strong> (GPIOs 4, 5 e 21) enviando telemetria HTTP a cada <code>2,5s</code>.</li>
        <li><strong>Servidor Orquestrador Flask</strong> filtrando leituras em memória e convertendo desvios em tarefas.</li>
        <li><strong>IHM Mobile (Expo)</strong> imprimindo etiquetas QR na <strong>Zebra ZD230</strong> e operando lotes/turnos.</li>
        <li><strong>Painel Kiosk v2.2</strong> em Raspberry Pi 4 consultando Flask (<code>30s</code>) e Azure (<code>10min</code>).</li>
      </ul>
    </td>
    <td width="33.3%" valign="top">
      <div align="center">
        <img src="https://img.shields.io/badge/2._NUVEM_MICROSOFT_AZURE-2D393B?style=for-the-badge" width="100%" height="28" alt="Nuvem Azure" />
      </div>
      <br />
      <ul>
        <li><strong>Microsoft Entra ID</strong> provendo login corporativo OAuth 2.0 + PKCE com 2FA obrigatório.</li>
        <li><strong>Azure Functions (Node.js)</strong> expondo 9 endpoints REST para toda a regra de negócio.</li>
        <li><strong>Azure Cosmos DB (NoSQL)</strong> centralizando 7 containers particionados como fonte única de verdade.</li>
      </ul>
    </td>
    <td width="33.3%" valign="top">
      <div align="center">
        <img src="https://img.shields.io/badge/3._INTELIG%C3%8ANCIA_OPERACIONAL-2D393B?style=for-the-badge" width="100%" height="28" alt="Inteligencia" />
      </div>
      <br />
      <ul>
        <li><strong>Agente Analise IA (n8n)</strong> integrado ao <strong>Google Vertex AI</strong> via webhook HTTPS.</li>
        <li><strong>Subfluxo de Contexto</strong> consolidando inventário, tarefas e movimentações em tempo real.</li>
        <li><strong>Gerador de Tarefas</strong> rodando a cada <code>12h</code> para criar ordens de reposição e descarte.</li>
      </ul>
    </td>
  </tr>
</table>

<table width="100%">
  <thead>
    <tr>
      <th align="left">Módulo</th>
      <th align="left">Diretório</th>
      <th align="left">Stack Principal</th>
      <th align="left">Responsabilidade</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>IHM Mobile</strong></td>
      <td><code>src/app-tresirmaos-mobile</code></td>
      <td>React Native 0.88, Expo 58, TypeScript, Zustand</td>
      <td>Operação de lotes, scanner QR, produção FEFO, tarefas, relatórios PDF e chat IA (com cache e fila de contingência).</td>
    </tr>
    <tr>
      <td><strong>Painel Kiosk</strong></td>
      <td><code>src/app-tresirmaos-desktop</code></td>
      <td>HTML5, CSS3, JavaScript Vanilla</td>
      <td>Dashboard industrial para Raspberry Pi 4 + monitor PDV com gráficos térmicos e rotação automática.</td>
    </tr>
    <tr>
      <td><strong>API Serverless</strong></td>
      <td><code>src/Functions API</code></td>
      <td>Azure Functions (Node.js), Cosmos DB</td>
      <td>9 funções REST gerenciando 7 containers NoSQL (<code>catalogo</code>, <code>lotes</code>, <code>movimentacoes</code>, <code>turnos</code>, <code>producao_eventos</code>, <code>produtos</code>, <code>tarefas</code>).</td>
    </tr>
    <tr>
      <td><strong>Orquestrador IoT</strong></td>
      <td><code>src/servidor</code></td>
      <td>Python 3.10+, Flask, Requests</td>
      <td>Recepção de telemetria em memória, proxy Azure e conversão automática de anomalias de sensores em tarefas de manutenção.</td>
    </tr>
    <tr>
      <td><strong>Firmware Câmara</strong></td>
      <td><code>src/esp32</code></td>
      <td>C++ (Arduino), DHT Sensor Library</td>
      <td>Leitura tripla redundante, filtragem de erros, cálculo de desvio térmico/umidade e modo <code>Debug.ino</code> para simulação serial.</td>
    </tr>
    <tr>
      <td><strong>Agentes de IA</strong></td>
      <td><code>n8n</code></td>
      <td>n8n, Google Vertex AI, JavaScript</td>
      <td>3 fluxos integrados: Análise Conversacional, Consulta de Contexto da Padaria e Gerador Preventivo de Tarefas.</td>
    </tr>
  </tbody>
</table>

<br />

<h2>Perfis de Acesso (RBAC)</h2>

<table width="100%">
  <thead>
    <tr>
      <th align="left">Funcionalidade</th>
      <th align="center">Gestor</th>
      <th align="center">Operador</th>
      <th align="center">Produção (Padeiro)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Entrada e Baixa de Estoque (Novo Lote / Scanner QR)</td>
      <td align="center">Sim</td>
      <td align="center">Sim</td>
      <td align="center">Sim</td>
    </tr>
    <tr>
      <td>Dashboard (Câmara Fria, Inventário e Alertas FEFO)</td>
      <td align="center">Sim</td>
      <td align="center">Sim</td>
      <td align="center">Sim</td>
    </tr>
    <tr>
      <td>Gestão de Tarefas Operacionais e de Manutenção</td>
      <td align="center">Completa</td>
      <td align="center">Sim</td>
      <td align="center">&mdash;</td>
    </tr>
    <tr>
      <td>Módulo de Produção (Turnos, Consumo FEFO, Fornadas e Perdas)</td>
      <td align="center">&mdash;</td>
      <td align="center">&mdash;</td>
      <td align="center">Sim</td>
    </tr>
    <tr>
      <td>Planejamento IA (Consultas Naturais e Cartões de Ação)</td>
      <td align="center">Sim</td>
      <td align="center">&mdash;</td>
      <td align="center">&mdash;</td>
    </tr>
    <tr>
      <td>Painel Gerencial (Limites de Catálogo, Rendimento e Auditoria PDF)</td>
      <td align="center">Sim</td>
      <td align="center">&mdash;</td>
      <td align="center">&mdash;</td>
    </tr>
  </tbody>
</table>

<br />

<h2>Estrutura do Repositório</h2>

<pre><code>GestaoEstoquePanificadora-IHM-IOT/
├── src/
│   ├── Functions API/                # 9 endpoints Serverless (Azure Functions + Cosmos DB)
│   ├── app-tresirmaos-desktop/       # Painel Industrial Kiosk v2.2 (HTML/CSS/JS)
│   ├── app-tresirmaos-mobile/        # Aplicativo IHM (React Native + Expo Router)
│   │   ├── app/                      # Rotas e telas por perfil RBAC
│   │   ├── components/ui/            # Design System industrial e Chat IA
│   │   ├── services/                 # Clientes Azure, cache offline, fila de sync e n8n
│   │   └── utils/                    # Motor de priorização FEFO
│   ├── esp32/
│   │   ├── Debug/Debug.ino           # Firmware de bancada com injeção de falhas via Serial
│   │   └── firmware/firmware.ino     # Firmware de produção para 3 sensores DHT11
│   └── servidor/                     # Middleware IoT em Flask + cliente de integração Azure
│   ├── n8n/
│       ├── Azure - Analise IA.json
│       ├── Azure - Consultar Contexto Padaria.json
│       └── Azure - Gerador de Tarefas.json
└── README.md</code></pre>

<br />

<h2>Guia de Instalação e Execução</h2>

<p>
  <strong>Pré-requisitos globais:</strong> <code>Git</code>, <code>Python 3.10+</code>, <code>Node.js 24.x</code>, <code>Arduino IDE 2.x</code> (com pacote <code>esp32</code> e biblioteca <code>DHT sensor library</code>), instância <code>n8n</code> e recursos provisionados no <code>Microsoft Azure</code> (Functions, Cosmos DB e Entra ID).
</p>

<pre><code>git clone https://github.com/GerlachSG/GestaoEstoquePanificadora-IHM-IOT.git
cd GestaoEstoquePanificadora-IHM-IOT</code></pre>

<details>
  <summary><strong>1. Nuvem: Azure Functions, Cosmos DB e Microsoft Entra ID</strong></summary>
  <br />
  <ol>
    <li>Crie um banco NoSQL no <strong>Azure Cosmos DB</strong> (<code>default</code>) contendo os 7 containers e suas chaves de partição: <code>catalogo</code> (<code>/tipoItem</code>), <code>lotes</code> (<code>/item</code>), <code>movimentacoes</code> (<code>/anoMes</code>), <code>turnos</code> (<code>/anoMes</code>), <code>producao_eventos</code> (<code>/turnoId</code>), <code>produtos</code> (<code>/categoria</code>) e <code>tarefas</code> (<code>/tipo</code>).</li>
    <li>Publique os 9 endpoints de <code>src/Functions API/</code> em uma Function App Node.js configurando a variável <code>COSMOS_DB_CONNECTION_STRING</code>.</li>
    <li>No <strong>Microsoft Entra ID</strong>, crie um registro de aplicativo como <em>Cliente público/nativo</em>, ative o 2FA, cadastre as <em>App Roles</em> (<code>Gestor</code>, <code>Operador</code>, <code>Producao</code>) e copie o <code>Tenant ID</code> e o <code>Client ID</code>.</li>
  </ol>
</details>

<details>
  <summary><strong>2. Servidor Orquestrador IoT (Python + Flask)</strong></summary>
  <br />
  <p>Entre no diretório do servidor, crie o ambiente virtual e instale as dependências:</p>
  <pre><code>cd src/servidor
python -m venv venv
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# Linux / Raspberry Pi:
source venv/bin/activate
pip install Flask flask-cors requests</code></pre>
  <p>Crie um arquivo <code>.env</code> dentro de <code>src/servidor/</code> informando o endereço da sua Function App:</p>
  <pre><code>IOT_HOST=0.0.0.0
IOT_PORT=8081
AZURE_API_URL=https://&lt;SUA-FUNCTION-APP&gt;.azurewebsites.net</code></pre>
  <p>Inicie o servidor e anote o IP local exibido no terminal (lembre-se de liberar a porta <code>8081/tcp</code> no firewall):</p>
  <pre><code>python app.py</code></pre>
</details>

<details>
  <summary><strong>3. Hardware IIoT: Montagem e Gravação do ESP32</strong></summary>
  <br />
  <ol>
    <li>Conecte os 3 sensores <strong>DHT11</strong> na alimentação <code>3V3</code> e <code>GND</code>, ligando os pinos de dados em <code>GPIO 4</code> (Sensor 1), <code>GPIO 5</code> (Sensor 2) e <code>GPIO 21</code> (Sensor 3).</li>
    <li>Abra <code>src/esp32/firmware/firmware.ino</code> (produção) ou <code>src/esp32/Debug/Debug.ino</code> (simulação em bancada via Monitor Serial a <code>115200 baud</code> usando os comandos <code>alerta1</code>, <code>alerta2</code>, <code>alerta3</code> e <code>normal</code>).</li>
    <li>Configure a rede Wi-Fi <strong>2.4 GHz</strong> e o IP do servidor Flask nas constantes iniciais:</li>
  </ol>
  <pre><code>const char* WIFI_SSID = "&lt;SUA_REDE_2_4GHZ&gt;";
const char* WIFI_PASSWORD = "&lt;SUA_SENHA&gt;";
const char* IOT_BASE_URL = "http://&lt;IP_DO_SERVIDOR&gt;:8081";</code></pre>
  <p>Selecione a placa <code>DOIT ESP32 DEVKIT V1</code> na Arduino IDE e faça o upload.</p>
</details>

<details>
  <summary><strong>4. Fluxos de Automação e IA (n8n + Vertex AI)</strong></summary>
  <br />
  <ol>
    <li>No <strong>n8n</strong>, importe primeiro <code>n8n/Azure - Consultar Contexto Padaria.json</code> e, na sequência, <code>Azure - Analise IA.json</code> e <code>Azure - Gerador de Tarefas.json</code>.</li>
    <li>Associe sua credencial <em>Google Service Account (Vertex AI)</em> ao modelo de chat no fluxo <code>Analise IA</code> e selecione o subfluxo <code>Consultar Contexto Padaria</code> na ferramenta do agente.</li>
    <li>Confira o domínio da sua Function App nos nós HTTP Request, ative os workflows e copie a <strong>Production URL</strong> (terminada em <code>/webhook/ia-analysis</code>).</li>
  </ol>
</details>

<details>
  <summary><strong>5. Aplicativo Móvel IHM (React Native + Expo)</strong></summary>
  <br />
  <pre><code>cd src/app-tresirmaos-mobile
npm install
cp .env.example .env</code></pre>
  <p>Preencha as variáveis de ambiente no arquivo <code>.env</code>:</p>
  <pre><code>EXPO_PUBLIC_AZURE_API_URL=https://&lt;SUA-FUNCTION-APP&gt;.azurewebsites.net
EXPO_PUBLIC_IOT_API_URL=http://&lt;IP_DO_SERVIDOR&gt;:8081
EXPO_PUBLIC_N8N_WEBHOOK_URL=https://&lt;SEU-N8N&gt;/webhook/ia-analysis
EXPO_PUBLIC_ENTRA_TENANT_ID=&lt;SEU_TENANT_ID&gt;
EXPO_PUBLIC_ENTRA_CLIENT_ID=&lt;SEU_CLIENT_ID&gt;
EXPO_PUBLIC_REDIRECT_URI=exp://localhost:8081</code></pre>
  <p>Execute em desenvolvimento no Expo Go ou gere o instalador APK Android via EAS:</p>
  <pre><code>npx expo start -c
eas build --platform android --profile preview</code></pre>
</details>

<details>
  <summary><strong>6. Painel Industrial Kiosk v2.2 (Web / Raspberry Pi 4)</strong></summary>
  <br />
  <p>Em <code>src/app-tresirmaos-desktop/</code>, copie <code>config.example.js</code> para <code>config.local.js</code>, configure os endereços das APIs e sirva a aplicação via HTTP:</p>
  <pre><code>cd src/app-tresirmaos-desktop
python3 -m http.server 8000
# Abrir em tela cheia no Raspberry Pi OS:
chromium-browser --kiosk http://localhost:8000</code></pre>
</details>

<br />

<h2>Equipe GesPão</h2>

<table width="100%">
  <tr>
    <td width="33.3%" align="center" valign="top">
      <br />
      <a href="https://github.com/eduardoamjunior">
        <img src="https://github.com/eduardoamjunior.png" width="115" alt="Eduardo Augusto Miranda Junior" />
      </a>
      <br /><br />
      <strong>Eduardo Augusto Miranda Junior</strong>
      <br /><br />
      <a href="https://github.com/eduardoamjunior"><img src="https://img.shields.io/badge/%E2%80%80GITHUB%E2%80%80-2D393B?style=for-the-badge&logo=github&logoColor=white" height="30" alt="GitHub Eduardo" /></a>
    </td>
    <td width="33.3%" align="center" valign="top">
      <br />
      <a href="https://github.com/GerlachSG">
        <img src="https://github.com/GerlachSG.png" width="115" alt="Igor Costa Gerlach" />
      </a>
      <br /><br />
      <strong>Igor Costa Gerlach</strong>
      <br /><br />
      <a href="https://github.com/GerlachSG"><img src="https://img.shields.io/badge/%E2%80%80GITHUB%E2%80%80-2D393B?style=for-the-badge&logo=github&logoColor=white" height="30" alt="GitHub Igor" /></a>
    </td>
    <td width="33.3%" align="center" valign="top">
      <br />
      <a href="https://github.com/julioCesarMorais78">
        <img src="https://github.com/julioCesarMorais78.png" width="115" alt="Julio César Santos de Morais" />
      </a>
      <br /><br />
      <strong>Julio César Santos de Morais</strong>
      <br /><br />
      <a href="https://github.com/julioCesarMorais78"><img src="https://img.shields.io/badge/%E2%80%80GITHUB%E2%80%80-2D393B?style=for-the-badge&logo=github&logoColor=white" height="30" alt="GitHub Julio" /></a>
    </td>
  </tr>
</table>

<p align="center">
  <sub>Curso Superior de Tecnologia em Análise e Desenvolvimento de Sistemas &bull; <strong>SENAI Taubaté</strong> (2026)<br />Orientação: Prof. Wesley Fioreze &bull; Prof. Orlando Rosa</sub>
</p>

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:46585B,50:2D393B,100:161D1E&height=110&section=footer" width="100%" alt="Footer GesPão" />
