import NetInfo, { NetInfoState } from '@react-native-community/netinfo';

type NetworkCallback = (isConnected: boolean) => void;

let isConnected: boolean = true;
const listeners: Set<NetworkCallback> = new Set();
let unsubscribeNetInfo: (() => void) | null = null;

export function getNetworkStatus(): boolean {
  return isConnected;
}

export function onNetworkChange(callback: NetworkCallback): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function startNetworkMonitor(): void {
  if (unsubscribeNetInfo) return;

  unsubscribeNetInfo = NetInfo.addEventListener((state: NetInfoState) => {
    // Ignora o estado null inicial do iOS para não marcar como offline por engano
    if (state.isConnected === null) return;

    const novoEstado = state.isConnected;
    const voltouOnline = !isConnected && novoEstado;
    
    isConnected = novoEstado;

    listeners.forEach(cb => cb(isConnected));

    if (voltouOnline) {
      console.log('[Network] 🌐 Conexão restaurada! Fila de sincronização será processada.');
    } else if (!isConnected) {
      console.log('[Network] 📴 Sem conexão de rede.');
    }
  });

  console.log('[Network] Monitor de rede iniciado.');
}

export function stopNetworkMonitor(): void {
  if (unsubscribeNetInfo) {
    unsubscribeNetInfo();
    unsubscribeNetInfo = null;
  }
  listeners.clear();
}