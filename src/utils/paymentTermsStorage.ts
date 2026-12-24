export interface PaymentTermOption {
  id: string;
  name: string;
  minAmountText?: string;
}

export interface PaymentTermGroup {
  id: string;
  title: string;
  minAmount?: number;
  category: 'boleto' | 'cartao' | 'outros';
  options: PaymentTermOption[];
}

export const DEFAULT_PAYMENT_TERM_GROUPS: PaymentTermGroup[] = [
  {
    id: 'grp-400',
    title: 'Acima de R$ 400,00 (Sem Financeiro)',
    minAmount: 400,
    category: 'boleto',
    options: [
      { id: 'opt-400-1', name: '07 DIAS' },
      { id: 'opt-400-2', name: '10 DIAS' },
      { id: 'opt-400-3', name: '30 DIAS' },
      { id: 'opt-400-4', name: '45 DIAS' },
      { id: 'opt-400-5', name: '60 DIAS' },
    ],
  },
  {
    id: 'grp-450',
    title: 'Acima de R$ 450,00 (Sem Financeiro)',
    minAmount: 450,
    category: 'boleto',
    options: [
      { id: 'opt-450-1', name: '20/40 Dias' },
    ],
  },
  {
    id: 'grp-500',
    title: 'Acima de R$ 500,00 (Sem Financeiro)',
    minAmount: 500,
    category: 'boleto',
    options: [
      { id: 'opt-500-1', name: '30/60 Dias' },
      { id: 'opt-500-2', name: '30/45/60 Dias' },
    ],
  },
  {
    id: 'grp-700',
    title: 'Acima de R$ 700,00 (Sem Financeiro)',
    minAmount: 700,
    category: 'boleto',
    options: [
      { id: 'opt-700-1', name: '90 DIAS' },
    ],
  },
  {
    id: 'grp-750',
    title: 'Acima de R$ 750,00 (Sem Financeiro)',
    minAmount: 750,
    category: 'boleto',
    options: [
      { id: 'opt-750-1', name: '30/60/90 Dias' },
      { id: 'opt-750-2', name: '30/45/60/75/90 Dias' },
    ],
  },
  {
    id: 'grp-900',
    title: 'Acima de R$ 900,00 (Sem Financeiro)',
    minAmount: 900,
    category: 'boleto',
    options: [
      { id: 'opt-900-1', name: '30/40/50/60/70/80/90 Dias' },
    ],
  },
  {
    id: 'grp-1600',
    title: 'Acima de R$ 1.600,00 (Sem Financeiro)',
    minAmount: 1600,
    category: 'boleto',
    options: [
      { id: 'opt-1600-1', name: '30/60/90/120 Dias' },
    ],
  },
  {
    id: 'grp-cartao',
    title: 'Cartão de Crédito',
    category: 'cartao',
    options: [
      { id: 'opt-card-1', name: '1x no cartão', minAmountText: 'Pedido Mínimo R$ 400,00' },
      { id: 'opt-card-2', name: '2x no cartão', minAmountText: 'Pedido Mínimo R$ 600,00' },
      { id: 'opt-card-3', name: '3x no cartão', minAmountText: 'Pedido Mínimo R$ 900,00' },
      { id: 'opt-card-4', name: '4x no cartão', minAmountText: 'Pedido Mínimo R$ 1.200,00' },
    ],
  },
];

const STORAGE_KEY = 'catalogo_reval_payment_term_groups_v1';

export function loadPaymentTermGroups(): PaymentTermGroup[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      savePaymentTermGroups(DEFAULT_PAYMENT_TERM_GROUPS);
      return DEFAULT_PAYMENT_TERM_GROUPS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return DEFAULT_PAYMENT_TERM_GROUPS;
  } catch {
    return DEFAULT_PAYMENT_TERM_GROUPS;
  }
}

export function savePaymentTermGroups(groups: PaymentTermGroup[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(groups));
  } catch (err) {
    console.error('Falha ao salvar condições de pagamento no localStorage:', err);
  }
}

export function resetPaymentTermGroups(): PaymentTermGroup[] {
  savePaymentTermGroups(DEFAULT_PAYMENT_TERM_GROUPS);
  return DEFAULT_PAYMENT_TERM_GROUPS;
}

export function addOptionToGroup(
  groupId: string,
  optionName: string,
  minAmountText?: string
): PaymentTermGroup[] {
  const groups = loadPaymentTermGroups();
  const updated = groups.map((grp) => {
    if (grp.id === groupId) {
      return {
        ...grp,
        options: [
          ...grp.options,
          {
            id: `opt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            name: optionName.trim(),
            minAmountText: minAmountText?.trim() || undefined,
          },
        ],
      };
    }
    return grp;
  });
  savePaymentTermGroups(updated);
  return updated;
}

export function removeOptionFromGroup(groupId: string, optionId: string): PaymentTermGroup[] {
  const groups = loadPaymentTermGroups();
  const updated = groups.map((grp) => {
    if (grp.id === groupId) {
      return {
        ...grp,
        options: grp.options.filter((opt) => opt.id !== optionId),
      };
    }
    return grp;
  });
  savePaymentTermGroups(updated);
  return updated;
}

export function addPaymentGroup(data: {
  title: string;
  category: 'boleto' | 'cartao' | 'outros';
  minAmount?: number;
  initialOption?: string;
}): PaymentTermGroup[] {
  const groups = loadPaymentTermGroups();
  const newGroup: PaymentTermGroup = {
    id: `grp-${Date.now()}`,
    title: data.title.trim(),
    category: data.category,
    minAmount: data.minAmount,
    options: data.initialOption
      ? [
          {
            id: `opt-${Date.now()}`,
            name: data.initialOption.trim(),
          },
        ]
      : [],
  };
  const updated = [...groups, newGroup];
  savePaymentTermGroups(updated);
  return updated;
}

export function removePaymentGroup(groupId: string): PaymentTermGroup[] {
  const groups = loadPaymentTermGroups();
  const updated = groups.filter((g) => g.id !== groupId);
  savePaymentTermGroups(updated);
  return updated;
}

export function getAllPaymentTermsFlat(): string[] {
  const groups = loadPaymentTermGroups();
  const terms: string[] = ['À vista / PIX'];
  groups.forEach((grp) => {
    grp.options.forEach((opt) => {
      const label = opt.minAmountText ? `${opt.name} (${opt.minAmountText})` : opt.name;
      if (!terms.includes(label)) {
        terms.push(label);
      }
    });
  });
  return terms;
}
