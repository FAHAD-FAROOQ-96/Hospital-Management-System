export const hospitalTimeZone = 'Asia/Karachi';
export const slotMinutes = 30;

export function hospitalDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: hospitalTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function timeLabel(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

export function timeMinute(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}
