export type TimeOfDayName = 'morning' | 'afternoon' | 'evening' | 'night';

export const MESSAGES: Record<TimeOfDayName, string> = {
  morning: 'Good morning!',
  afternoon: 'Good afternoon!',
  evening: 'Good evening!',
  night: 'Good night!',
};

// How often the components check the clock, in milliseconds
export const CHECK_INTERVAL = 1000;

export function getTimeOfDay(date: Date = new Date()): TimeOfDayName {
  const hour = date.getHours(); // 0 - 23, in the local time of the device

  if (hour >= 5 && hour < 12) {
    return 'morning';
  }
  if (hour >= 12 && hour < 17) {
    return 'afternoon';
  }
  if (hour >= 17 && hour < 21) {
    return 'evening';
  }
  return 'night';
}
