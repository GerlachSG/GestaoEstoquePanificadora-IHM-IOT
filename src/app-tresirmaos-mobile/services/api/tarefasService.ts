// services/api/tarefasService.ts
// CRUD completo de tarefas (Reposição, Manutenção, Descarte) via Azure Functions REST.

import { apiRequest } from './apiClient';
import { CACHE_KEYS } from '../cache/cacheService';

export interface TarefaDoc {
  id: string;
  tipo?: string;
  severidade?: string;
  status?: string;
  produto?: string | null;
  produtoAlvo?: string | null;
  loteId?: string | null;
  local?: string | null;
  instrucao?: string | null;
  criadoEm?: string | null;
  operadorEmail?: string | null;
  concluidoEm?: string | null;
  quantidadeRequerida?: number;
  quantidadeAbastecida?: number | null;
  criadoPor?: string;
}

export interface NovaTarefaPayload {
  tipo: string;
  severidade?: string;
  status?: string;
  produto?: string | null;
  produtoAlvo?: string | null;
  loteId?: string | null;
  local?: string | null;
  instrucao?: string;
  quantidadeRequerida?: number;
  quantidadeAbastecida?: number | null;
  criadoPor?: string;
}

/**
 * Lista tarefas com filtro opcional de status e tipo.
 * Se offline, retorna dados do cache local (até 3h).
 */
export async function listarTarefas(filtro?: { status?: string; tipo?: string }): Promise<TarefaDoc[]> {
  try {
    let endpoint = '/api/tarefas';
    const params: string[] = [];

    if (filtro?.status) params.push(`status=${encodeURIComponent(filtro.status)}`);
    if (filtro?.tipo) params.push(`tipo=${encodeURIComponent(filtro.tipo)}`);

    if (params.length > 0) endpoint += `?${params.join('&')}`;

    const data = await apiRequest<TarefaDoc[]>(endpoint, {
      cacheKey: CACHE_KEYS.TAREFAS,
    });
    if (!Array.isArray(data)) return [];

    // Garante filtragem exata mesmo quando o backend não filtra query param `status`
    return data.filter((t) => {
      if (filtro?.status && t.status !== filtro.status) return false;
      if (filtro?.tipo && t.tipo !== filtro.tipo) return false;
      return true;
    });
  } catch (error) {
    console.error('Erro ao listar tarefas:', error);
    return [];
  }
}

/**
 * Cria uma nova tarefa (manual ou via IA).
 */
export async function criarTarefa(tarefa: NovaTarefaPayload): Promise<void> {
  await apiRequest('/api/tarefas', {
    method: 'POST',
    body: {
      ...tarefa,
      status: tarefa.status || 'pendente',
      criadoEm: new Date().toISOString(),
    },
  });
}

/**
 * Conclui uma tarefa: marca como 'concluida' com email e timestamp.
 */
export async function concluirTarefa(tarefaId: string, operadorEmail: string, tipo: string): Promise<void> {
  await apiRequest('/api/tarefas', {
    method: 'PUT',
    body: {
      id: tarefaId,
      tipo,
      status: 'concluida',
      operadorEmail,
      concluidoEm: new Date().toISOString(),
    },
  });
}

/**
 * Reabre uma tarefa concluída: reverte para 'pendente'.
 */
export async function reabrirTarefa(tarefaId: string, tipo: string): Promise<void> {
  await apiRequest('/api/tarefas', {
    method: 'PUT',
    body: {
      id: tarefaId,
      tipo,
      status: 'pendente',
      operadorEmail: null,
      concluidoEm: null,
    },
  });
}

/**
 * Atualiza campos de uma tarefa existente.
 */
export async function atualizarTarefa(tarefa: Partial<TarefaDoc> & { id: string; tipo: string }): Promise<void> {
  await apiRequest('/api/tarefas', {
    method: 'PUT',
    body: tarefa,
  });
}

/**
 * Deleta uma tarefa pelo ID.
 */
export async function deletarTarefa(tarefaId: string, tipo: string): Promise<void> {
  await apiRequest(`/api/tarefas?id=${encodeURIComponent(tarefaId)}&tipo=${encodeURIComponent(tipo)}`, {
    method: 'DELETE',
  });
}
