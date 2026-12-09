// Plain JavaScript validation rules (no schema library). Each rule returns an error message (string) when the
// value is wrong, or undefined when it is fine. Messages are plain words a counter user can act on.
//
// Use with React Hook Form:  register('phone', { validate: rules(required('Mobile'), indianMobile()) })
// The backend checks the same rules again - the browser check is for speed, the server check is the real one.

const isEmpty = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

export const required = (label = 'This field') => (v) => (isEmpty(v) ? `${label} is required` : undefined);

export const minLength = (n, label = 'This field') => (v) =>
  !isEmpty(v) && String(v).trim().length < n ? `${label} must be at least ${n} characters` : undefined;

export const maxLength = (n, label = 'This field') => (v) =>
  !isEmpty(v) && String(v).trim().length > n ? `${label} must be at most ${n} characters` : undefined;

export const pattern = (regex, message) => (v) => (!isEmpty(v) && !regex.test(String(v).trim()) ? message : undefined);

/** Indian mobile: 10 digits starting 6-9 (lab spec PM-3). Spaces and a leading +91 / 0 are allowed. */
export const indianMobile = (message = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9') => (v) => {
  if (isEmpty(v)) return undefined;
  const digits = String(v).replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? undefined : message;
};

export const email = (message = 'Enter a valid email address') =>
  pattern(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, message);

export const pincode = (message = 'Enter a 6-digit PIN code') => pattern(/^[1-9]\d{5}$/, message);

/** Whole or decimal number within [min, max]. */
export const numberRange = (min, max, label = 'Value') => (v) => {
  if (isEmpty(v)) return undefined;
  const n = Number(v);
  if (Number.isNaN(n)) return `${label} must be a number`;
  if (min !== undefined && n < min) return `${label} must be ${min} or more`;
  if (max !== undefined && n > max) return `${label} must be ${max} or less`;
  return undefined;
};

export const wholeNumber = (label = 'Value') => (v) =>
  isEmpty(v) || /^\d+$/.test(String(v).trim()) ? undefined : `${label} must be a whole number`;

/** A yyyy-mm-dd date that is not in the future (date of birth, manufacturing date). */
export const notFutureDate = (label = 'Date', today = new Date()) => (v) => {
  if (isEmpty(v)) return undefined;
  const d = new Date(`${v}T00:00:00`);
  if (Number.isNaN(d.getTime())) return `${label} is not a valid date`;
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return d > t ? `${label} cannot be in the future` : undefined;
};

/**
 * New password rules - the same as the server's PasswordPolicy: 8-64 characters, a letter and a number, and not the
 * username. `getUsername` is called at check time so a form can pass the signed-in user's name.
 */
export const passwordRules = (getUsername = () => '') => (v) => {
  if (isEmpty(v)) return undefined;
  const p = String(v);
  if (p.length < 8 || p.length > 64) return 'Use 8 to 64 characters';
  if (!/\p{L}/u.test(p) || !/\d/.test(p)) return 'Include at least one letter and one number';
  const name = String(getUsername() || '').toLowerCase();
  if (name && p.toLowerCase().includes(name)) return 'Do not include your username';
  return undefined;
};

/** The value must equal another field of the same form (e.g. "Confirm new password"). */
export const sameAs = (field, message = 'The two entries do not match') => (v, formValues) =>
  isEmpty(v) || v === formValues?.[field] ? undefined : message;

/** Runs rules in order and returns the first message. React Hook Form treats a string as the error. */
export const rules = (...checks) => (value, formValues) => {
  for (const check of checks) {
    const message = check(value, formValues);
    if (message) return message;
  }
  return true;
};
