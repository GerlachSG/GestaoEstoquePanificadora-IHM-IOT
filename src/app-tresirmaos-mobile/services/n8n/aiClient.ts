import { getStoredToken } from '../api/apiClient';

export type AllowedAiAction = 'atualizarLimite' | 'solicitarReabastecimento';

export interface ActionCard {
  label: string;
  confirmText: string;
  rejectText: string;
  execute: string;
  params: Record<string, any>;
}

export interface N8nResponse {
  text: string;
  actions?: ActionCard[];
  error?: boolean;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface SendPromptOptions {
  contexto?: 'planejamento' | 'analise';
  operadorEmail?: string | null;
  role?: string | null;
  anoMes?: string;
  decisoesSessao?: string[];
  timeoutMs?: number;
  signal?: AbortSignal;
}

const ALLOWED_EXECUTES = new Set<string>(['atualizarLimite', 'solicitarReabastecimento']);
const MAX_PROMPT_LENGTH = 600;
const MAX_HISTORY_ITEM_LENGTH = 280;
const DEFAULT_TIMEOUT_MS = 45000;

export function sanitizarTextoUsuario(texto: string, maxLength = MAX_PROMPT_LENGTH): string {
  return String(texto || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength);
}

function getAnoMesAtualBr(): string {
  const agora = new Date();
  const br = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  return `${br.getUTCFullYear()}-${String(br.getUTCMonth() + 1).padStart(2, '0')}`;
}

function extrairJsonBalanceado(texto: string): Record<string, any> | null {
  if (!texto || typeof texto !== 'string') return null;

  const limpo = texto
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(limpo);
    if (Array.isArray(parsed)) {
      return parsed[0] && typeof parsed[0] === 'object' ? parsed[0] : null;
    }
    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
  } catch {
    // Segue para extração defensiva
  }

  const fence = limpo.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence && fence[1]) {
    try {
      const parsed = JSON.parse(fence[1].trim());
      if (Array.isArray(parsed)) {
        return parsed[0] && typeof parsed[0] === 'object' ? parsed[0] : null;
      }
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch {
      // Continua para extração por chaves balanceadas
    }
  }

  let inicio = -1;
  let profundidade = 0;
  let emString = false;
  let escape = false;

  for (let i = 0; i < limpo.length; i++) {
    const ch = limpo[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      emString = !emString;
      continue;
    }
    if (emString) continue;

    if (ch === '{') {
      if (profundidade === 0) inicio = i;
      profundidade++;
    } else if (ch === '}' && profundidade > 0) {
      profundidade--;
      if (profundidade === 0 && inicio !== -1) {
        const candidato = limpo.slice(inicio, i + 1);
        try {
          const obj = JSON.parse(candidato);
          if (obj && typeof obj === 'object' && (obj.text !== undefined || obj.actions !== undefined || obj.output !== undefined)) {
            return obj;
          }
        } catch {
          // Ignora bloco inválido e continua procurando
        }
        inicio = -1;
      }
    }
  }

  return null;
}

function normalizarActions(actionsRaw: unknown): ActionCard[] {
  if (!Array.isArray(actionsRaw)) return [];

  const validas: ActionCard[] = [];

  for (const item of actionsRaw) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, any>;
    const execute = String(raw.execute || '').trim();
    if (!ALLOWED_EXECUTES.has(execute)) continue;

    const paramsOriginais = raw.params && typeof raw.params === 'object' ? { ...raw.params } : {};
    const instrucao = String(paramsOriginais.instrucao || paramsOriginais.motivo || '').trim();
    paramsOriginais.instrucao = instrucao;

    const alvo = String(paramsOriginais.produtoId || paramsOriginais.produto || '').trim();
    if (!alvo) continue;

    if (execute === 'atualizarLimite') {
      const novoMin = Number(paramsOriginais.novoMin);
      const novoMax = Number(paramsOriginais.novoMax);
      if (!Number.isFinite(novoMin) || !Number.isFinite(novoMax) || novoMin < 0 || novoMax < novoMin) {
        continue;
      }
      paramsOriginais.novoMin = novoMin;
      paramsOriginais.novoMax = novoMax;
      if (paramsOriginais.minAtual !== undefined) {
        const minAtual = Number(paramsOriginais.minAtual);
        if (Number.isFinite(minAtual)) paramsOriginais.minAtual = minAtual;
      }
      if (paramsOriginais.maxAtual !== undefined) {
        const maxAtual = Number(paramsOriginais.maxAtual);
        if (Number.isFinite(maxAtual)) paramsOriginais.maxAtual = maxAtual;
      }
    }

    if (execute === 'solicitarReabastecimento') {
      const qtd = Number(paramsOriginais.quantidadeRequerida);
      paramsOriginais.quantidadeRequerida = Number.isFinite(qtd) && qtd > 0 ? Math.ceil(qtd) : 1;
      paramsOriginais.severidade = paramsOriginais.severidade === 'alerta' ? 'alerta' : 'urgente';
    }

    const labelPadrao =
      execute === 'atualizarLimite'
        ? `Atualizar limite: ${paramsOriginais.produto || alvo}`
        : `Reposição: ${paramsOriginais.produto || alvo}`;

    validas.push({
      label: String(raw.label || labelPadrao).trim().slice(0, 80),
      confirmText: String(raw.confirmText || (execute === 'atualizarLimite' ? 'ATUALIZAR' : 'SOLICITAR')).trim().slice(0, 24),
      rejectText: String(raw.rejectText || 'IGNORAR').trim().slice(0, 24),
      execute,
      params: paramsOriginais,
    });
  }

  return validas.slice(0, 5);
}

export function parseN8nResponseText(responseText: string): N8nResponse {
  const bruto = String(responseText || '').trim();
  if (!bruto) {
    return {
      text: 'A Inteligência não retornou conteúdo. Tente reformular a pergunta.',
      actions: [],
      error: true,
    };
  }

  let parsed = extrairJsonBalanceado(bruto);

  // Trata envelope { output: "..." } retornado por nós AI Agent do n8n
  if (parsed && typeof parsed.output === 'string' && parsed.text === undefined) {
    const innerOutput = extrairJsonBalanceado(parsed.output);
    if (innerOutput) {
      parsed = innerOutput;
    } else {
      return {
        text: parsed.output.replace(/\\n/g, '\n').trim(),
        actions: [],
      };
    }
  }

  // Se o LLM embutiu JSON dentro do próprio campo text
  if (parsed && typeof parsed.text === 'string' && parsed.text.includes('{') && parsed.text.includes('}')) {
    const inner = extrairJsonBalanceado(parsed.text);
    if (inner && typeof inner.text === 'string') {
      parsed = {
        ...parsed,
        ...inner,
        actions: inner.actions ?? parsed.actions,
      };
    }
  }

  if (parsed) {
    const texto =
      typeof parsed.text === 'string' && parsed.text.trim()
        ? parsed.text.replace(/\\n/g, '\n').trim()
        : 'Análise concluída.';
    return {
      text: texto,
      actions: normalizarActions(parsed.actions),
      error: Boolean(parsed.error),
    };
  }

  return {
    text: bruto.replace(/\\n/g, '\n'),
    actions: [],
  };
}

export const sendPromptToN8n = async (
  prompt: string,
  history: ChatMessage[] = [],
  sessionId: string = 'gestor-app',
  options: SendPromptOptions = {}
): Promise<N8nResponse> => {
  const promptLimpo = sanitizarTextoUsuario(prompt, MAX_PROMPT_LENGTH);
  if (!promptLimpo) {
    return {
      text: 'Digite uma pergunta ou escolha um dos atalhos para iniciar a análise.',
      actions: [],
      error: true,
    };
  }

  const webhookUrl = (process.env.EXPO_PUBLIC_N8N_WEBHOOK_URL || '').trim();
  if (!webhookUrl) {
    return {
      text: 'URL do webhook da Inteligência Operacional não configurada nas variáveis de ambiente.',
      actions: [],
      error: true,
    };
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();

  if (options.signal) {
    if (options.signal.aborted) {
      return { text: 'Consulta cancelada.', actions: [], error: true };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Últimas 4 mensagens truncadas em 280 chars para manter o custo de tokens mínimo
    const recentHistory = history
      .slice(-4)
      .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
      .map((m) => ({
        role: m.role,
        content: sanitizarTextoUsuario(m.content, MAX_HISTORY_ITEM_LENGTH),
      }));

    const decisoesSessao = Array.isArray(options.decisoesSessao)
      ? options.decisoesSessao.map((d) => sanitizarTextoUsuario(d, 100)).filter(Boolean).slice(-20)
      : [];

    const payload = {
      prompt: promptLimpo,
      history: recentHistory,
      sessionId: sanitizarTextoUsuario(sessionId, 80) || 'gestor-app',
      contexto: options.contexto || 'planejamento',
      operadorEmail: options.operadorEmail || '',
      role: options.role || 'Gestor',
      anoMes: options.anoMes || getAnoMesAtualBr(),
      decisoesSessao,
      timestamp: new Date().toISOString(),
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Bypass-Tunnel-Reminder': 'true',
      'ngrok-skip-browser-warning': 'true',
    };

    const webhookApiKey = (process.env.EXPO_PUBLIC_N8N_API_KEY || '').trim();
    if (webhookApiKey) {
      headers['X-Webhook-Key'] = webhookApiKey;
    }

    const token = await getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 401) {
        return {
          text: 'Sessão corporativa expirada ou não autorizada para consultar a IA. Faça login novamente.',
          actions: [],
          error: true,
        };
      }
      if (response.status === 403) {
        return {
          text: 'Acesso negado ao servidor de Inteligência Operacional (chave de segurança inválida).',
          actions: [],
          error: true,
        };
      }
      if (response.status === 429) {
        return {
          text: 'A Inteligência recebeu muitas solicitações seguidas. Aguarde alguns segundos e tente novamente.',
          actions: [],
          error: true,
        };
      }
      throw new Error(`Erro N8N HTTP ${response.status}`);
    }

    const responseText = await response.text();
    return parseN8nResponseText(responseText);
  } catch (error: any) {
    console.error('Erro n8n:', error);
    if (error?.name === 'AbortError') {
      return {
        text: `Tempo limite excedido (${Math.round(timeoutMs / 1000)}s) ao aguardar a Inteligência Operacional. Tente novamente.`,
        actions: [],
        error: true,
      };
    }
    return {
      text: 'Erro de comunicação com a Inteligência Operacional. Verifique a conexão com o servidor.',
      actions: [],
      error: true,
    };
  } finally {
    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
};
