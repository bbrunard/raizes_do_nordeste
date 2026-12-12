const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatBRL(valueInCents: number): string {
  return brl.format(valueInCents / 100);
}
