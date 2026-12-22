import { describe, expect, it } from 'vitest';
import { availableStock } from '../src/inventory/inventory.service';

describe('estoque disponível', () => {
  it('separa físico e reservado', () => expect(availableStock(10, 3)).toBe(7));
  it('nunca apresenta disponibilidade negativa', () => expect(availableStock(2, 5)).toBe(0));
});
