import { CartItem } from '../types';
import { formatBRL } from './parser';

export function generateOrderText(items: CartItem[]): string {
  if (items.length === 0) return '';

  return items
    .map((item) => {
      const subtotal = item.product.price * item.quantity;
      return `Cód: ${item.product.code}, Qtd: *${item.quantity}* × ${item.product.priceFormatted} = *${formatBRL(subtotal)}*`;
    })
    .join('\n');
}
