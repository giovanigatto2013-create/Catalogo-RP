import { Client } from '../types';
import { processCSVToClients } from './parser';
import { DEFAULT_CLIENTS } from './defaultClients';

const CLIENTS_STORAGE_KEY = 'catalogo_reval_clients_v2';
const CLIENTS_SYNC_TIME_KEY = 'catalogo_reval_clients_sync_time';

export const GOOGLE_SHEET_CLIENTS_GVIZ_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/gviz/tq?tqx=out:csv&sheet=Clientes';

export const GOOGLE_SHEET_CLIENTS_EXPORT_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/export?format=csv&sheet=Clientes';

export function loadClients(): Client[] {
  try {
    const raw = localStorage.getItem(CLIENTS_STORAGE_KEY);
    if (!raw) {
      // Check legacy key v1 and see if it was dummy or real
      const legacyRaw = localStorage.getItem('catalogo_reval_clients_v1');
      if (legacyRaw) {
        try {
          const parsedLegacy = JSON.parse(legacyRaw);
          if (
            Array.isArray(parsedLegacy) &&
            parsedLegacy.length > 0 &&
            !parsedLegacy.some((c: any) => c.razaoSocial === 'Papelaria Central & Livraria Ltda')
          ) {
            saveClients(parsedLegacy);
            return parsedLegacy;
          }
        } catch {
          // ignore
        }
      }
      saveClients(DEFAULT_CLIENTS);
      return DEFAULT_CLIENTS;
    }

    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      // If it still contains the dummy starter records, upgrade to DEFAULT_CLIENTS
      const isDummyOnly =
        parsed.length <= 3 &&
        parsed.some((c: any) => c.razaoSocial === 'Papelaria Central & Livraria Ltda');
      if (isDummyOnly) {
        saveClients(DEFAULT_CLIENTS);
        return DEFAULT_CLIENTS;
      }
      return parsed;
    }
    return DEFAULT_CLIENTS;
  } catch {
    return DEFAULT_CLIENTS;
  }
}

export function saveClients(clients: Client[]): void {
  try {
    localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(clients));
  } catch (err) {
    console.error('Falha ao salvar clientes no localStorage:', err);
  }
}

export function getLastClientsSyncTime(): string | null {
  try {
    return localStorage.getItem(CLIENTS_SYNC_TIME_KEY);
  } catch {
    return null;
  }
}

export function setLastClientsSyncTime(isoString: string): void {
  try {
    localStorage.setItem(CLIENTS_SYNC_TIME_KEY, isoString);
  } catch {
    // ignore
  }
}

export interface SyncClientsResult {
  clients: Client[];
  lastUpdated: Date;
  source: 'api' | 'gviz_sheet' | 'direct_sheet';
}

/**
 * Fetches the latest clients directly from Google Sheets (tab Clientes) or backend /api/clients.
 * Persists the updated clients to localStorage.
 */
export async function syncClientsFromSheet(isManual = false): Promise<SyncClientsResult> {
  let lastError: Error | null = null;

  // 1. Tier 1: Try internal API endpoint
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    const apiRes = await fetch(`/api/clients${isManual ? '?refresh=true' : ''}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    const contentType = apiRes.headers.get('content-type') || '';
    if (apiRes.ok && contentType.includes('application/json')) {
      const data = await apiRes.json();
      if (Array.isArray(data.clients) && data.clients.length > 0) {
        const clients: Client[] = data.clients;
        saveClients(clients);
        setLastClientsSyncTime(new Date().toISOString());
        return {
          clients,
          lastUpdated: data.lastUpdated ? new Date(data.lastUpdated) : new Date(),
          source: 'api',
        };
      }
    }
  } catch (err: any) {
    console.warn('API /api/clients unavailable, falling back to direct Google Sheets fetch:', err.message);
    lastError = err;
  }

  // 2. Tier 2: Direct Google Sheets GVIZ CSV Export
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const gvizRes = await fetch(
      `${GOOGLE_SHEET_CLIENTS_GVIZ_URL}&_cb=${isManual ? Date.now() : Math.floor(Date.now() / 60000)}`,
      {
        signal: controller.signal,
        headers: { Accept: 'text/csv,text/plain,*/*' },
      }
    );
    clearTimeout(timer);

    if (gvizRes.ok) {
      const csvText = await gvizRes.text();
      if (csvText && csvText.length > 50) {
        const clients = processCSVToClients(csvText);
        if (clients.length > 0) {
          saveClients(clients);
          setLastClientsSyncTime(new Date().toISOString());
          return {
            clients,
            lastUpdated: new Date(),
            source: 'gviz_sheet',
          };
        }
      }
    }
  } catch (err: any) {
    console.warn('Google Sheets GVIZ fetch failed, trying direct export:', err.message);
    lastError = err;
  }

  // 3. Tier 3: Direct Google Sheets Export CSV
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const exportRes = await fetch(
      `${GOOGLE_SHEET_CLIENTS_EXPORT_URL}&_cb=${isManual ? Date.now() : Math.floor(Date.now() / 60000)}`,
      {
        signal: controller.signal,
        headers: { Accept: 'text/csv,text/plain,*/*' },
      }
    );
    clearTimeout(timer);

    if (exportRes.ok) {
      const csvText = await exportRes.text();
      if (csvText && csvText.length > 50) {
        const clients = processCSVToClients(csvText);
        if (clients.length > 0) {
          saveClients(clients);
          setLastClientsSyncTime(new Date().toISOString());
          return {
            clients,
            lastUpdated: new Date(),
            source: 'direct_sheet',
          };
        }
      }
    }
  } catch (err: any) {
    console.warn('Google Sheets direct export failed:', err.message);
    lastError = err;
  }

  // Fallback: return currently saved clients or DEFAULT_CLIENTS
  const current = loadClients();
  if (current.length > 0) {
    return {
      clients: current,
      lastUpdated: new Date(),
      source: 'api',
    };
  }

  throw lastError || new Error('Não foi possível carregar os clientes da planilha.');
}

export function addClient(data: {
  razaoSocial: string;
  telefone: string;
  cidade?: string;
  comprador?: string;
  visitar?: string;
  proxVisita?: string;
  enderecoObs?: string;
  obs?: string;
  ultCompra?: string;
}): Client {
  const clients = loadClients();
  const enderecoObsVal = data.enderecoObs || data.obs;
  const newClient: Client = {
    id: `cli-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    razaoSocial: data.razaoSocial.trim(),
    telefone: data.telefone ? data.telefone.trim() : '',
    cidade: data.cidade ? data.cidade.trim() : undefined,
    comprador: data.comprador ? data.comprador.trim() : undefined,
    visitar: data.visitar ? data.visitar.trim() : undefined,
    proxVisita: data.proxVisita ? data.proxVisita.trim() : undefined,
    enderecoObs: enderecoObsVal ? enderecoObsVal.trim() : undefined,
    obs: enderecoObsVal ? enderecoObsVal.trim() : undefined,
    ultCompra: data.ultCompra ? data.ultCompra.trim() : undefined,
    createdAt: new Date().toISOString(),
  };

  const updated = [newClient, ...clients];
  saveClients(updated);

  // Sincroniza automaticamente com o banco de dados no backend
  fetch('/api/clients', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).catch((err) => {
    console.warn('Falha na sincronização do novo cliente com o banco de dados:', err);
  });

  return newClient;
}

export async function addClientAsync(data: {
  razaoSocial: string;
  telefone: string;
  cidade?: string;
  comprador?: string;
  visitar?: string;
  proxVisita?: string;
  enderecoObs?: string;
  obs?: string;
  ultCompra?: string;
}): Promise<Client> {
  const localClient = addClient(data);
  try {
    const res = await fetch('/api/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.client) {
        const current = loadClients();
        const merged = current.map((c) => (c.id === localClient.id ? json.client : c));
        saveClients(merged);
        return json.client;
      }
    }
  } catch (err) {
    console.warn('Erro ao salvar novo cliente no banco de dados:', err);
  }
  return localClient;
}

export function updateClient(
  id: string,
  data: {
    razaoSocial: string;
    telefone: string;
    cidade?: string;
    comprador?: string;
    visitar?: string;
    proxVisita?: string;
    enderecoObs?: string;
    obs?: string;
    ultCompra?: string;
  }
): Client | null {
  const clients = loadClients();
  const idx = clients.findIndex((c) => c.id === id);
  if (idx === -1) return null;

  const enderecoObsVal = data.enderecoObs !== undefined ? data.enderecoObs : data.obs;

  const updatedClient: Client = {
    ...clients[idx],
    razaoSocial: data.razaoSocial.trim(),
    telefone: data.telefone ? data.telefone.trim() : '',
    cidade: data.cidade !== undefined ? data.cidade.trim() || undefined : clients[idx].cidade,
    comprador: data.comprador !== undefined ? data.comprador.trim() || undefined : clients[idx].comprador,
    visitar: data.visitar !== undefined ? data.visitar.trim() || undefined : clients[idx].visitar,
    proxVisita: data.proxVisita !== undefined ? data.proxVisita.trim() || undefined : clients[idx].proxVisita,
    enderecoObs: enderecoObsVal !== undefined ? enderecoObsVal.trim() || undefined : (clients[idx].enderecoObs || clients[idx].obs),
    obs: enderecoObsVal !== undefined ? enderecoObsVal.trim() || undefined : (clients[idx].enderecoObs || clients[idx].obs),
    ultCompra: data.ultCompra !== undefined ? data.ultCompra.trim() || undefined : clients[idx].ultCompra,
    updatedAt: new Date().toISOString(),
  };

  clients[idx] = updatedClient;
  saveClients(clients);

  // Sincroniza automaticamente com o banco de dados no backend
  fetch(`/api/clients/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).catch((err) => {
    console.warn('Falha na sincronização da alteração do cliente com o banco de dados:', err);
  });

  return updatedClient;
}

export async function updateClientAsync(
  id: string,
  data: {
    razaoSocial: string;
    telefone: string;
    cidade?: string;
    comprador?: string;
    visitar?: string;
    proxVisita?: string;
    enderecoObs?: string;
    obs?: string;
    ultCompra?: string;
  }
): Promise<Client | null> {
  const localUpdated = updateClient(id, data);
  try {
    const res = await fetch(`/api/clients/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.client) {
        // Salva as configurações aplicadas pelo banco de dados no card
        const current = loadClients();
        const merged = current.map((c) => (c.id === id || c.id === json.client.id ? json.client : c));
        saveClients(merged);
        return json.client;
      }
    }
  } catch (err) {
    console.warn('Erro na chamada async de atualização no banco de dados:', err);
  }
  return localUpdated;
}

export function deleteClient(id: string): void {
  const clients = loadClients();
  const filtered = clients.filter((c) => c.id !== id);
  saveClients(filtered);

  // Sincroniza automaticamente remoção no banco de dados
  fetch(`/api/clients/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }).catch((err) => {
    console.warn('Falha na sincronização da exclusão do cliente com o banco de dados:', err);
  });
}

export async function deleteClientAsync(id: string): Promise<boolean> {
  deleteClient(id);
  try {
    const res = await fetch(`/api/clients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch (err) {
    console.warn('Erro ao remover cliente do banco de dados:', err);
    return false;
  }
}

export async function testSaveDatabaseRoundtrip(): Promise<{
  success: boolean;
  message: string;
  timestamp: string;
  details?: any;
}> {
  try {
    const res = await fetch('/api/clients/test-save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `Servidor respondeu com status ${res.status}`);
    }
    return await res.json();
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Falha ao conectar com o banco de dados',
      timestamp: new Date().toISOString(),
    };
  }
}

export function addClientsBulk(
  clientsList: Array<{
    razaoSocial: string;
    telefone?: string;
    cidade?: string;
    obs?: string;
  }>
): Client[] {
  const current = loadClients();
  const now = new Date().toISOString();
  const valid = clientsList.filter((c) => c.razaoSocial && c.razaoSocial.trim().length > 0);

  const newClients: Client[] = valid.map((c, idx) => ({
    id: `cli-${Date.now()}-${idx}-${Math.floor(100 + Math.random() * 900)}`,
    razaoSocial: c.razaoSocial.trim(),
    telefone: c.telefone ? c.telefone.trim() : '',
    cidade: c.cidade ? c.cidade.trim() : undefined,
    obs: c.obs ? c.obs.trim() : undefined,
    createdAt: now,
  }));

  const updated = [...newClients, ...current];
  saveClients(updated);

  // Sincroniza em lote com o banco de dados
  fetch('/api/clients/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clients: valid }),
  }).catch((err) => {
    console.warn('Falha na sincronização em lote com o banco de dados:', err);
  });

  return newClients;
}
