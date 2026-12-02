import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Animated,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/Colors';
import { Fonts } from '../../constants/theme';
import {
  sendPromptToN8n,
  ActionCard,
  sanitizarTextoUsuario,
} from '../../services/n8n/aiClient';
import { listarCatalogo, salvarProduto } from '../../services/api/catalogoService';
import { criarTarefa } from '../../services/api/tarefasService';
import { useAppStore } from '../../store/appStore';

interface ChatInterfaceProps {
  contexto?: 'planejamento' | 'analise';
}

type StatusDecisao = 'APROVADO' | 'IGNORADO';

interface MensagemDisplay {
  id: string;
  autor: 'usuario' | 'ia';
  texto: string;
  actions?: ActionCard[];
  isErro?: boolean;
}

const MAX_INPUT_CHARS = 600;
const COOLDOWN_MS = 1500;

const QUICK_PROMPTS = [
  'Resumo geral da padaria hoje',
  'Quais os riscos de ruptura e validade?',
  'Como estão o rendimento e as perdas do mês?',
  'O que devo priorizar no FEFO hoje?',
];

const ETAPAS_LOADING = [
  'Consultando dados da padaria...',
  'Analisando estoque, perdas e turnos...',
  'Preparando diagnóstico estratégico...',
];

function getDataHojeBr(): string {
  const agora = new Date();
  const br = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  return br.toISOString().slice(0, 10);
}

function getStorageKeyDecisoes(): string {
  return `@tresirmaos_ia_decisoes_${getDataHojeBr()}`;
}

function normalizarTextoChave(valor?: string | null): string {
  return String(valor || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function gerarChaveAcao(acao: ActionCard): string {
  const params = acao.params || {};
  const alvo = String(params.produtoId || params.loteId || params.alertaId || params.produto || '').trim();
  return `${acao.execute}:${alvo}`.toLowerCase();
}

function dispararHapticSuave() {
  if (Platform.OS === 'web') return;
  try {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } catch {
    // Dispositivo sem suporte a haptics
  }
}

function AnimatedPulseDots() {
  const [dot1] = useState(() => new Animated.Value(0.25));
  const [dot2] = useState(() => new Animated.Value(0.25));
  const [dot3] = useState(() => new Animated.Value(0.25));

  useEffect(() => {
    const pulse = (dot: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, { toValue: 1, duration: 350, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0.25, duration: 350, useNativeDriver: true }),
        ])
      );

    const a1 = pulse(dot1, 0);
    const a2 = pulse(dot2, 180);
    const a3 = pulse(dot3, 360);

    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  return (
    <View style={styles.dotsRow}>
      <Animated.View style={[styles.dot, { opacity: dot1 }]} />
      <Animated.View style={[styles.dot, { opacity: dot2 }]} />
      <Animated.View style={[styles.dot, { opacity: dot3 }]} />
    </View>
  );
}

function FadeInMessage({ children }: { children: React.ReactNode }) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(6));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);

  return <Animated.View style={{ opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}

function ScaleActionButton({
  onPress,
  disabled,
  style,
  children,
}: {
  onPress: () => void;
  disabled?: boolean;
  style: any;
  children: React.ReactNode;
}) {
  const [scale] = useState(() => new Animated.Value(1));

  const animarPara = (valor: number) => {
    Animated.spring(scale, {
      toValue: valor,
      useNativeDriver: true,
      speed: 35,
      bounciness: 4,
    }).start();
  };

  return (
    <Animated.View style={{ flex: 1, minWidth: 110, transform: [{ scale }] }}>
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={disabled}
        style={style}
        onPressIn={() => animarPara(0.96)}
        onPressOut={() => animarPara(1)}
        onPress={() => {
          dispararHapticSuave();
          onPress();
        }}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}

// Renderizador nativo de Markdown com alto contraste (Colors.text.dark sobre Colors.surface)
const renderSimpleMarkdown = (text: string) => {
  if (!text || typeof text !== 'string') return null;
  const lines = text.split('\n');

  const renderInlineBold = (content: string, isHeading = false) => {
    const parts = content.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <Text
            key={i}
            style={{
              fontWeight: '900',
              color: Colors.text.dark,
              fontFamily: Fonts.sans,
              fontSize: isHeading ? 16 : 15,
            }}
          >
            {part.slice(2, -2)}
          </Text>
        );
      }
      return <Text key={i}>{part}</Text>;
    });
  };

  return (
    <View style={{ flexShrink: 1 }}>
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (trimmed === '') return <View key={index} style={{ height: 6 }} />;

        // Títulos (#, ##, ###)
        const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
        if (headingMatch) {
          return (
            <Text
              key={index}
              style={{
                color: Colors.header,
                fontSize: 16,
                fontWeight: '900',
                marginTop: index > 0 ? 6 : 0,
                marginBottom: 4,
                fontFamily: Fonts.sans,
              }}
            >
              {renderInlineBold(headingMatch[1], true)}
            </Text>
          );
        }

        const isSubBullet = /^\s{2,}[*-]\s+/.test(line);
        const isBullet = /^\s*[*-]\s+/.test(line);
        const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);

        let prefixo: string | null = null;
        let content = trimmed;

        if (isBullet) {
          prefixo = isSubBullet ? '◦' : '•';
          content = line.replace(/^\s*[*-]\s+/, '');
        } else if (numberedMatch) {
          prefixo = numberedMatch[1];
          content = numberedMatch[2];
        }

        return (
          <View
            key={index}
            style={{
              flexDirection: 'row',
              marginBottom: isBullet || numberedMatch ? 4 : 8,
              paddingLeft: isSubBullet ? 20 : isBullet || numberedMatch ? 6 : 0,
              flexShrink: 1,
            }}
          >
            {prefixo && (
              <Text
                style={{
                  color: Colors.header,
                  marginRight: 8,
                  fontSize: 15,
                  fontWeight: '900',
                  fontFamily: Fonts.sans,
                }}
              >
                {prefixo}
              </Text>
            )}
            <Text
              style={{
                flexShrink: 1,
                color: Colors.text.dark,
                fontSize: 15,
                lineHeight: 22,
                fontFamily: Fonts.sans,
              }}
            >
              {renderInlineBold(content)}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

function criarMensagemInicial(contexto: 'planejamento' | 'analise'): MensagemDisplay {
  return {
    id: '0',
    autor: 'ia',
    texto:
      contexto === 'planejamento'
        ? 'Olá, Gestão! Posso analisar estoque, alertas FEFO, perdas, rendimento dos turnos e sugerir ajustes práticos para a padaria.'
        : 'Análise de Dashboard ativada. O que deseja investigar agora?',
  };
}

export default function ChatInterface({ contexto = 'planejamento' }: ChatInterfaceProps) {
  const usuarioEmail = useAppStore((state) => state.usuarioEmail);
  const role = useAppStore((state) => state.role);

  const [input, setInput] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [etapaLoadingIdx, setEtapaLoadingIdx] = useState(0);
  const [acoesStatus, setAcoesStatus] = useState<Record<string, StatusDecisao>>({});
  const [acaoExecutandoId, setAcaoExecutandoId] = useState<string | null>(null);
  const [paginasAtivas, setPaginasAtivas] = useState<Record<string, number>>({});
  const [decisoesSessao, setDecisoesSessao] = useState<string[]>([]);
  const [chat, setChat] = useState<MensagemDisplay[]>([criarMensagemInicial(contexto)]);

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const enviandoRef = useRef(false);
  const executandoAcaoRef = useRef(false);
  const ultimoEnvioRef = useRef<{ texto: string; timestamp: number }>({ texto: '', timestamp: 0 });
  const abortControllerRef = useRef<AbortController | null>(null);
  const decisoesMapRef = useRef<Record<string, StatusDecisao>>({});

  // Carrega decisões do dia (aprovadas e ignoradas) do AsyncStorage (0 chamadas no Azure)
  useEffect(() => {
    let ativo = true;
    AsyncStorage.getItem(getStorageKeyDecisoes())
      .then((raw) => {
        if (!ativo || !raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          decisoesMapRef.current = parsed;
          const lista = Object.entries(parsed).map(([k, v]) => `${k}=${v}`);
          setDecisoesSessao(lista);
        }
      })
      .catch(() => {});

    return () => {
      ativo = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  // Auto-scroll suave quando chegam mensagens ou muda estado de carregamento
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [chat, carregando]);

  // Alterna mensagens de etapa durante o loading para feedback dinâmico
  useEffect(() => {
    if (!carregando) return;
    const interval = setInterval(() => {
      setEtapaLoadingIdx((prev) => (prev + 1) % ETAPAS_LOADING.length);
    }, 3200);
    return () => clearInterval(interval);
  }, [carregando]);

  const registrarDecisao = useCallback(async (chaveAcao: string, status: StatusDecisao) => {
    if (!chaveAcao) return;
    const atualizado = {
      ...decisoesMapRef.current,
      [chaveAcao]: status,
    };
    decisoesMapRef.current = atualizado;
    const lista = Object.entries(atualizado).map(([k, v]) => `${k}=${v}`);
    setDecisoesSessao(lista);

    try {
      await AsyncStorage.setItem(getStorageKeyDecisoes(), JSON.stringify(atualizado));
    } catch {
      // Falha silenciosa de persistência local não bloqueia a UX
    }
  }, []);

  const handleLimparConversa = () => {
    Alert.alert(
      'Nova Conversa',
      'Deseja reiniciar o chat e limpar as decisões registradas nesta sessão de hoje?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Reiniciar',
          onPress: async () => {
            abortControllerRef.current?.abort();
            enviandoRef.current = false;
            setCarregando(false);
            setChat([criarMensagemInicial(contexto)]);
            setAcoesStatus({});
            setPaginasAtivas({});
            decisoesMapRef.current = {};
            setDecisoesSessao([]);
            try {
              await AsyncStorage.removeItem(getStorageKeyDecisoes());
            } catch {}
          },
        },
      ]
    );
  };

  const enviarPrompt = useCallback(async (textoBruto?: string) => {
    const textoUsuario = sanitizarTextoUsuario(textoBruto ?? input, MAX_INPUT_CHARS);
    if (!textoUsuario) return;

    // Lock síncrono anti double-tap / flood no n8n
    if (enviandoRef.current) return;
    const agora = Date.now();
    if (agora - ultimoEnvioRef.current.timestamp < COOLDOWN_MS) return;
    if (
      ultimoEnvioRef.current.texto === textoUsuario &&
      agora - ultimoEnvioRef.current.timestamp < 5000
    ) {
      return;
    }

    enviandoRef.current = true;
    ultimoEnvioRef.current = { texto: textoUsuario, timestamp: agora };
    dispararHapticSuave();

    if (textoBruto === undefined) {
      setInput('');
    }

    const msgUsuarioId = String(agora);
    const historicoFormatado = chat
      .filter((m) => m.id !== '0' && !m.isErro)
      .map((m) => ({
        role: m.autor === 'usuario' ? 'user' : 'assistant',
        content: m.texto,
      })) as { role: 'user' | 'assistant'; content: string }[];

    setChat((prev) => [...prev, { id: msgUsuarioId, autor: 'usuario', texto: textoUsuario }]);
    setEtapaLoadingIdx(0);
    setCarregando(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const anoMesAtual = getDataHojeBr().slice(0, 7);
      const sessionId = `${(usuarioEmail || 'gestor').replace(/[^a-z0-9]/gi, '_')}_${getDataHojeBr()}`;
      const listaDecisoesAtual = Object.entries(decisoesMapRef.current).map(([k, v]) => `${k}=${v}`);

      const resp = await sendPromptToN8n(textoUsuario, historicoFormatado, sessionId, {
        contexto,
        operadorEmail: usuarioEmail,
        role,
        anoMes: anoMesAtual,
        decisoesSessao: listaDecisoesAtual,
        signal: controller.signal,
      });

      const pediuRevisao = /(revisar|reconsiderar|refazer|novamente|de novo|alterar mesmo|voltar atras)/i.test(
        textoUsuario
      );

      let acoesFiltradas = resp.actions;
      if (acoesFiltradas && !pediuRevisao) {
        acoesFiltradas = acoesFiltradas.filter((act) => {
          const chave = gerarChaveAcao(act);
          return !decisoesMapRef.current[chave];
        });
      }

      setChat((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          autor: 'ia',
          texto: resp.text,
          actions: acoesFiltradas && acoesFiltradas.length > 0 ? acoesFiltradas : undefined,
          isErro: Boolean(resp.error),
        },
      ]);
    } catch {
      setChat((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          autor: 'ia',
          texto: 'Falha ao se comunicar com a Inteligência Operacional. Tente novamente em instantes.',
          isErro: true,
        },
      ]);
    } finally {
      enviandoRef.current = false;
      abortControllerRef.current = null;
      setEtapaLoadingIdx(0);
      setCarregando(false);
    }
  }, [chat, contexto, input, role, usuarioEmail]);

  const handleIgnorarAcao = useCallback(async (acao: ActionCard, msgId: string, acaoIndex: number) => {
    const acaoId = `${msgId}-${acaoIndex}`;
    if (acoesStatus[acaoId] || executandoAcaoRef.current) return;

    setAcoesStatus((prev) => ({ ...prev, [acaoId]: 'IGNORADO' }));
    await registrarDecisao(gerarChaveAcao(acao), 'IGNORADO');
  }, [acoesStatus, registrarDecisao]);

  const executarAcao = useCallback(async (acao: ActionCard, msgId: string, acaoIndex: number) => {
    const acaoId = `${msgId}-${acaoIndex}`;
    if (acoesStatus[acaoId] || executandoAcaoRef.current) return;

    executandoAcaoRef.current = true;
    setAcaoExecutandoId(acaoId);

    try {
      const params = acao.params || {};

      if (acao.execute === 'atualizarLimite') {
        const novoMin = Number(params.novoMin);
        const novoMax = Number(params.novoMax);

        if (!Number.isFinite(novoMin) || !Number.isFinite(novoMax) || novoMin < 0 || novoMax < novoMin) {
          Alert.alert('Validação', 'Limites sugeridos inválidos (mínimo não pode ser negativo nem maior que o máximo).');
          return;
        }

        // Usa cache em memória do catálogo (0 chamadas extras ao Azure) para preservar displayName e categoria
        const catalogo = await listarCatalogo();
        const alvoIdNorm = normalizarTextoChave(params.produtoId);
        const alvoNomeNorm = normalizarTextoChave(params.produto);

        const produtoReal = catalogo.find(
          (p) =>
            normalizarTextoChave(p.id) === alvoIdNorm ||
            normalizarTextoChave(p.displayName) === alvoNomeNorm ||
            normalizarTextoChave(p.displayName) === alvoIdNorm
        );

        const idFinal = produtoReal?.id || String(params.produtoId || '').trim();
        if (!idFinal) {
          Alert.alert('Validação', 'Produto não encontrado no catálogo oficial.');
          return;
        }

        const displayNameFinal = produtoReal?.displayName || String(params.produto || idFinal).trim();

        await salvarProduto({
          id: idFinal,
          displayName: displayNameFinal,
          min: novoMin,
          max: novoMax,
          ...(produtoReal?.categoria ? { categoria: produtoReal.categoria } : {}),
        });

        setAcoesStatus((prev) => ({ ...prev, [acaoId]: 'APROVADO' }));
        await registrarDecisao(gerarChaveAcao(acao), 'APROVADO');
        Alert.alert('Sucesso', `Limites de ${displayNameFinal} atualizados (${novoMin}kg – ${novoMax}kg).`);
      } else if (acao.execute === 'solicitarReabastecimento') {
        const catalogo = await listarCatalogo();
        const alvoIdNorm = normalizarTextoChave(params.produtoId);
        const alvoNomeNorm = normalizarTextoChave(params.produto);
        const produtoReal = catalogo.find(
          (p) =>
            normalizarTextoChave(p.id) === alvoIdNorm ||
            normalizarTextoChave(p.displayName) === alvoNomeNorm
        );

        const nomeProduto = produtoReal?.displayName || String(params.produto || params.produtoId || '').trim();
        const produtoAlvo = produtoReal?.id || String(params.produtoId || nomeProduto).trim();
        if (!nomeProduto) {
          Alert.alert('Validação', 'Produto não identificado para solicitação de reposição.');
          return;
        }

        const qtd = Number(params.quantidadeRequerida);
        const quantidadeRequerida = Number.isFinite(qtd) && qtd > 0 ? Math.ceil(qtd) : 1;

        await criarTarefa({
          tipo: 'reposicao',
          severidade: params.severidade === 'alerta' ? 'alerta' : 'urgente',
          status: 'pendente',
          produto: nomeProduto,
          produtoAlvo,
          quantidadeRequerida,
          quantidadeAbastecida: 0,
          instrucao:
            String(params.instrucao || params.motivo || '').trim() ||
            `Reposição recomendada pela IA: ${quantidadeRequerida}kg de ${nomeProduto}.`,
          criadoPor: 'ia_consultor',
        });

        setAcoesStatus((prev) => ({ ...prev, [acaoId]: 'APROVADO' }));
        await registrarDecisao(gerarChaveAcao(acao), 'APROVADO');
        Alert.alert('Sucesso', `Tarefa de reposição criada para ${nomeProduto} (${quantidadeRequerida}kg).`);
      } else {
        Alert.alert('Ação não permitida', 'Esta ação não está autorizada para execução direta.');
      }
    } catch (error: any) {
      console.error('Erro ao executar ação da IA:', error);
      Alert.alert('Erro', error?.message || 'Não foi possível concluir a ação no servidor. Tente novamente.');
    } finally {
      executandoAcaoRef.current = false;
      setAcaoExecutandoId(null);
    }
  }, [acoesStatus, registrarDecisao]);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 80}
    >
      {/* BARRA SUPERIOR DISCRETA PARA NOVA CONVERSA / CONTADOR DE DECISÕES */}
      {(chat.length > 1 || decisoesSessao.length > 0) && (
        <View style={styles.topUtilityBar}>
          <Text style={styles.topUtilityInfo}>
            {decisoesSessao.length > 0
              ? `${decisoesSessao.length} decisão(ões) registrada(s) hoje`
              : 'Sessão ativa'}
          </Text>
          <TouchableOpacity style={styles.btnNovaConversa} onPress={handleLimparConversa}>
            <Ionicons name="refresh-outline" size={14} color={Colors.text.dark} style={{ marginRight: 4 }} />
            <Text style={styles.btnNovaConversaTexto}>Nova conversa</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.chatArea}
        keyboardShouldPersistTaps="handled"
      >
        {chat.map((msg) => {
          const isUser = msg.autor === 'usuario';
          const indexAtual = paginasAtivas[msg.id] || 0;
          const totalAcoes = msg.actions ? msg.actions.length : 0;
          const acaoH = totalAcoes > 0 ? msg.actions![indexAtual] : null;

          const acaoId = `${msg.id}-${indexAtual}`;
          const statusDecisao = acoesStatus[acaoId];
          const estaExecutando = acaoExecutandoId === acaoId;
          const params = acaoH?.params || {};
          const motivoTexto = String(params.instrucao || params.motivo || '').trim();
          const cabecalhoTexto = acaoH
            ? params.loteId
              ? `${acaoH.label} | Lote: ${params.loteId}`
              : acaoH.label
            : '';

          return (
            <FadeInMessage key={msg.id}>
              <View style={styles.mensagemContainer}>
                {/* BALÃO DE TEXTO COM CONTRASTE WCAG AAA */}
                <View
                  style={[
                    styles.balao,
                    isUser ? styles.balaoUser : styles.balaoIa,
                    msg.isErro && styles.balaoErro,
                  ]}
                >
                  <View style={styles.autorRow}>
                    <Ionicons
                      name={
                        isUser
                          ? 'person-outline'
                          : msg.isErro
                            ? 'alert-circle-outline'
                            : 'analytics-outline'
                      }
                      size={14}
                      color={isUser ? Colors.surface : Colors.header}
                      style={{ marginRight: 6 }}
                    />
                    <Text style={[styles.nomeAutor, isUser ? styles.autorUser : styles.autorIa]}>
                      {isUser ? 'GESTOR' : msg.isErro ? 'AVISO DO SISTEMA' : 'CONSULTOR ESTRATÉGICO IA'}
                    </Text>
                  </View>

                  {isUser ? (
                    <Text style={styles.textoUsuario}>{msg.texto}</Text>
                  ) : (
                    renderSimpleMarkdown(msg.texto)
                  )}
                </View>

                {/* CARD DE AÇÃO (PALETA NEUTRA ACESSÍVEL + ÍCONES EXPLÍCITOS) */}
                {acaoH && totalAcoes > 0 && (
                  <View style={styles.actionWrapper}>
                    <View style={styles.actionHeader}>
                      <Ionicons name="options-outline" size={14} color={Colors.text.light} style={{ marginRight: 6 }} />
                      <Text style={styles.actionTitle} numberOfLines={1}>
                        AÇÃO RECOMENDADA ({indexAtual + 1}/{totalAcoes})
                      </Text>
                    </View>

                    <View style={[styles.actionCard, statusDecisao && styles.actionCardFinalizada]}>
                      <Text style={styles.actionCabecalhoTexto}>{cabecalhoTexto}</Text>

                      {/* PREVIEW DE LIMITES (ANTES -> DEPOIS QUANDO DISPONÍVEL) */}
                      {acaoH.execute === 'atualizarLimite' &&
                        params.novoMin !== undefined &&
                        params.novoMax !== undefined && (
                          <View style={styles.parametrosContainer}>
                            <Text style={styles.textoParametro}>
                              <Text style={styles.parametroLabel}>Mínimo: </Text>
                              {params.minAtual !== undefined ? `${params.minAtual}kg → ` : ''}
                              {params.novoMin}kg
                            </Text>
                            <Text style={styles.textoParametro}>
                              <Text style={styles.parametroLabel}>Máximo: </Text>
                              {params.maxAtual !== undefined ? `${params.maxAtual}kg → ` : ''}
                              {params.novoMax}kg
                            </Text>
                          </View>
                        )}

                      {/* PREVIEW DE REPOSIÇÃO */}
                      {acaoH.execute === 'solicitarReabastecimento' && (
                        <View style={styles.parametrosContainer}>
                          <Text style={styles.textoParametro}>
                            <Text style={styles.parametroLabel}>Quantidade: </Text>
                            {params.quantidadeRequerida || 1}kg
                          </Text>
                          <Text style={styles.textoParametro}>
                            <Text style={styles.parametroLabel}>Prioridade: </Text>
                            {String(params.severidade || 'urgente').toUpperCase()}
                          </Text>
                        </View>
                      )}

                      {motivoTexto ? (
                        <Text style={styles.actionMotivo}>
                          <Text style={styles.parametroLabel}>Justificativa: </Text>
                          {motivoTexto}
                        </Text>
                      ) : null}

                      <View style={styles.actionControls}>
                        {totalAcoes > 1 && (
                          <TouchableOpacity
                            disabled={indexAtual === 0}
                            style={[styles.btnNav, indexAtual === 0 && styles.btnNavDisabled]}
                            onPress={() => {
                              dispararHapticSuave();
                              setPaginasAtivas((prev) => ({ ...prev, [msg.id]: indexAtual - 1 }));
                            }}
                          >
                            <Ionicons name="chevron-back" size={18} color={Colors.text.light} />
                          </TouchableOpacity>
                        )}

                        <View style={[styles.btnAcoesContainer, totalAcoes === 1 && { paddingHorizontal: 0 }]}>
                          {statusDecisao ? (
                            <View
                              style={[
                                styles.badgeDecisao,
                                statusDecisao === 'APROVADO'
                                  ? styles.badgeAprovado
                                  : styles.badgeIgnorado,
                              ]}
                            >
                              <Ionicons
                                name={
                                  statusDecisao === 'APROVADO'
                                    ? 'checkmark-done-outline'
                                    : 'ban-outline'
                                }
                                size={16}
                                color={Colors.text.dark}
                                style={{ marginRight: 6 }}
                              />
                              <Text style={styles.badgeDecisaoTexto}>
                                {statusDecisao === 'APROVADO' ? 'AÇÃO APROVADA' : 'AÇÃO IGNORADA'}
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.botoesDupla}>
                              <ScaleActionButton
                                disabled={estaExecutando}
                                style={styles.btnConfirmar}
                                onPress={() => executarAcao(acaoH, msg.id, indexAtual)}
                              >
                                {estaExecutando ? (
                                  <ActivityIndicator size="small" color={Colors.text.light} />
                                ) : (
                                  <View style={styles.btnConteudo}>
                                    <Ionicons
                                      name="checkmark-outline"
                                      size={16}
                                      color={Colors.text.light}
                                      style={{ marginRight: 5 }}
                                    />
                                    <Text style={styles.btnConfirmarTexto}>
                                      {acaoH.confirmText.toUpperCase()}
                                    </Text>
                                  </View>
                                )}
                              </ScaleActionButton>

                              <ScaleActionButton
                                disabled={estaExecutando}
                                style={styles.btnRejeitar}
                                onPress={() => handleIgnorarAcao(acaoH, msg.id, indexAtual)}
                              >
                                <View style={styles.btnConteudo}>
                                  <Ionicons
                                    name="close-outline"
                                    size={16}
                                    color={Colors.text.dark}
                                    style={{ marginRight: 5 }}
                                  />
                                  <Text style={styles.btnRejeitarTexto}>
                                    {acaoH.rejectText.toUpperCase()}
                                  </Text>
                                </View>
                              </ScaleActionButton>
                            </View>
                          )}
                        </View>

                        {totalAcoes > 1 && (
                          <TouchableOpacity
                            disabled={indexAtual === totalAcoes - 1}
                            style={[styles.btnNav, indexAtual === totalAcoes - 1 && styles.btnNavDisabled]}
                            onPress={() => {
                              dispararHapticSuave();
                              setPaginasAtivas((prev) => ({ ...prev, [msg.id]: indexAtual + 1 }));
                            }}
                          >
                            <Ionicons name="chevron-forward" size={18} color={Colors.text.light} />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </View>
                )}
              </View>
            </FadeInMessage>
          );
        })}

        {/* ATALHOS RÁPIDOS NA ABERTURA DO CHAT */}
        {chat.length === 1 && !carregando && (
          <View style={styles.quickPromptsContainer}>
            <Text style={styles.quickPromptsLabel}>SUGESTÕES RÁPIDAS</Text>
            {QUICK_PROMPTS.map((sugestao) => (
              <TouchableOpacity
                key={sugestao}
                style={styles.quickPromptChip}
                activeOpacity={0.8}
                onPress={() => enviarPrompt(sugestao)}
              >
                <Text style={styles.quickPromptTexto}>{sugestao}</Text>
                <Ionicons name="arrow-forward" size={16} color={Colors.header} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {carregando && (
          <View style={styles.loadingContainer}>
            <AnimatedPulseDots />
            <Text style={styles.loadingText}>{ETAPAS_LOADING[etapaLoadingIdx]}</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.inputArea}>
        {input.length >= 450 && (
          <Text style={styles.charCounter}>
            {input.length}/{MAX_INPUT_CHARS} caracteres
          </Text>
        )}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="Descreva a situação ou faça uma pergunta..."
            placeholderTextColor={Colors.text.muted}
            value={input}
            onChangeText={setInput}
            maxLength={MAX_INPUT_CHARS}
            editable={!carregando}
            multiline
          />
          <TouchableOpacity
            style={[styles.btnEnvio, (!input.trim() || carregando) && styles.btnEnvioDisabled]}
            onPress={() => enviarPrompt()}
            disabled={!input.trim() || carregando}
          >
            <Ionicons name="send" size={19} color={Colors.text.dark} />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  topUtilityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: Colors.header,
    borderBottomWidth: 1,
    borderBottomColor: '#3A484A',
  },
  topUtilityInfo: {
    color: Colors.surface,
    fontSize: 12,
    fontWeight: '600',
    fontFamily: Fonts.sans,
  },
  btnNovaConversa: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  btnNovaConversaTexto: {
    color: Colors.text.dark,
    fontSize: 12,
    fontWeight: '700',
    fontFamily: Fonts.sans,
  },
  chatArea: { padding: 16, paddingBottom: 32 },
  mensagemContainer: { marginBottom: 20, flexShrink: 1 },

  // Balões com contraste acessível (WCAG AAA)
  balao: {
    padding: 15,
    borderRadius: 16,
    maxWidth: '88%',
    flexShrink: 1,
    elevation: 2,
  },
  balaoUser: {
    backgroundColor: Colors.header,
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
    borderWidth: 1,
    borderColor: '#435254',
  },
  balaoIa: {
    backgroundColor: Colors.surface,
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
  },
  balaoErro: {
    borderLeftWidth: 4,
    borderLeftColor: Colors.header,
  },
  autorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  nomeAutor: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    fontFamily: Fonts.sans,
  },
  autorUser: { color: Colors.surface },
  autorIa: { color: Colors.header },
  textoUsuario: {
    color: Colors.text.light,
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Fonts.sans,
    flexShrink: 1,
  },

  // Quick Prompts
  quickPromptsContainer: {
    marginTop: 4,
    marginBottom: 12,
    gap: 8,
  },
  quickPromptsLabel: {
    color: Colors.text.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 2,
    fontFamily: Fonts.sans,
  },
  quickPromptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceLight,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.status.normal,
  },
  quickPromptTexto: {
    flex: 1,
    color: Colors.text.dark,
    fontSize: 14,
    fontWeight: '600',
    marginRight: 8,
    fontFamily: Fonts.sans,
  },

  // Card de Ação (Paleta Neutra Oficial + Daltonismo-Safe)
  actionWrapper: {
    marginTop: 10,
    alignSelf: 'flex-start',
    width: '94%',
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 3,
  },
  actionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.header,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  actionTitle: {
    color: Colors.text.light,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    fontFamily: Fonts.sans,
  },
  actionCard: {
    backgroundColor: Colors.surface,
    padding: 14,
  },
  actionCardFinalizada: {
    opacity: 0.9,
  },
  actionCabecalhoTexto: {
    fontSize: 15,
    fontWeight: '900',
    color: Colors.text.dark,
    marginBottom: 10,
    textTransform: 'uppercase',
    fontFamily: Fonts.sans,
  },
  parametrosContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 14,
    marginBottom: 10,
    backgroundColor: Colors.surfaceLight,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.status.normal,
  },
  parametroLabel: {
    fontWeight: '800',
    color: Colors.header,
  },
  textoParametro: {
    fontSize: 14,
    color: Colors.text.dark,
    fontFamily: Fonts.sans,
  },
  actionMotivo: {
    fontSize: 14,
    color: Colors.text.dark,
    lineHeight: 20,
    marginBottom: 14,
    fontFamily: Fonts.sans,
  },

  // Controles do Card
  actionControls: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  btnNav: {
    backgroundColor: Colors.header,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnNavDisabled: { opacity: 0.25 },
  btnAcoesContainer: { flex: 1, paddingHorizontal: 10 },
  botoesDupla: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flex: 1 },
  btnConteudo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  btnConfirmar: {
    backgroundColor: Colors.header,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnConfirmarTexto: {
    color: Colors.text.light,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.5,
    fontFamily: Fonts.sans,
  },
  btnRejeitar: {
    backgroundColor: Colors.surfaceLight,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.header,
  },
  btnRejeitarTexto: {
    color: Colors.text.dark,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.5,
    fontFamily: Fonts.sans,
  },
  badgeDecisao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  badgeAprovado: {
    backgroundColor: Colors.status.normal,
    borderColor: Colors.header,
  },
  badgeIgnorado: {
    backgroundColor: Colors.surfaceLight,
    borderColor: Colors.text.muted,
  },
  badgeDecisaoTexto: {
    color: Colors.text.dark,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.5,
    fontFamily: Fonts.sans,
  },

  // Loading nativo
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.header,
    alignSelf: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    marginTop: 4,
  },
  loadingText: {
    color: Colors.text.light,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 10,
    fontFamily: Fonts.sans,
  },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: Colors.surfaceLight },

  // Input
  inputArea: {
    padding: 12,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: '#2E3A3C',
  },
  charCounter: {
    color: Colors.text.muted,
    fontSize: 11,
    textAlign: 'right',
    marginBottom: 4,
    marginRight: 8,
    fontFamily: Fonts.sans,
  },
  inputContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.header,
    borderRadius: 24,
    alignItems: 'flex-end',
    padding: 6,
    borderWidth: 1,
    borderColor: '#435254',
  },
  input: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    minHeight: 40,
    maxHeight: 120,
    color: Colors.text.light,
    fontSize: 15,
    fontFamily: Fonts.sans,
  },
  btnEnvio: {
    backgroundColor: Colors.surfaceLight,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnEnvioDisabled: {
    opacity: 0.45,
  },
});
