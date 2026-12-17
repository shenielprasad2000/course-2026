export type User = {
  id: number;
  name: string;
  age: number;
};

export const MAX_AGE = 120;

// Returns an error message, or null when the input is correct
export function validateUser(name: string, age: string): string | null {
  if (name.trim() === '') {
    return 'Please enter your name.';
  }
  // Only whole numbers: the keyboard can still type characters like . and -
  if (!/^\d+$/.test(age.trim()) || Number(age) > MAX_AGE) {
    return `Please enter an age from 0 to ${MAX_AGE}.`;
  }
  return null;
}
