const TZ = 'America/Sao_Paulo';

const MONTHS_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

const monthFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function monthKey(date = new Date()) {
  const parts = monthFormatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year').value;
  const month = parts.find((p) => p.type === 'month').value;
  return `${year}-${month}`;
}

export function isValidMonthKey(key) {
  return typeof key === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(key);
}

export function previousMonthKey(key) {
  if (!isValidMonthKey(key)) throw new Error(`Chave de mês inválida: ${key}`);
  const [year, month] = key.split('-').map(Number);
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, '0')}`;
}

export function formatMonthPt(key) {
  if (!isValidMonthKey(key)) throw new Error(`Chave de mês inválida: ${key}`);
  const [year, month] = key.split('-').map(Number);
  return `${MONTHS_PT[month - 1]} de ${year}`;
}

export function parseMonthInput(text) {
  const match = /^\s*(\d{1,2})\s*\/\s*(\d{4})\s*$/.exec(text ?? '');
  if (!match) return null;
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (month < 1 || month > 12 || year < 2000 || year > 2100) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatClockBR(date) {
  return timeFormatter.format(date);
}
