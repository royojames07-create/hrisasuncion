// Amounts in words, as written on certifications: "FIFTEEN THOUSAND EIGHT HUNDRED FIFTY-TWO PESOS ONLY"
const ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
function hundreds(n) {
  const out = [];
  if (n >= 100) { out.push(ONES[Math.floor(n / 100)] + ' HUNDRED'); n %= 100; }
  if (n >= 20) out.push(TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
  else if (n) out.push(ONES[n]);
  return out.join(' ');
}
export function pesosInWords(amount) {
  const v = Math.round((Number(amount) || 0) * 100);
  let p = Math.floor(v / 100);
  const c = v % 100;
  const parts = [];
  for (const [d, w] of [[1e9, 'BILLION'], [1e6, 'MILLION'], [1e3, 'THOUSAND'], [1, '']]) {
    const q = Math.floor(p / d);
    if (q) { parts.push(hundreds(q) + (w ? ' ' + w : '')); p %= d; }
  }
  const pesos = (parts.join(' ') || 'ZERO') + ' PESOS';
  return c ? `${pesos} AND ${String(c).padStart(2, '0')}/100` : `${pesos} ONLY`;
}
