import { describe, expect, it } from 'vitest';
import { email, indianMobile, maxLength, minLength, notFutureDate, numberRange, passwordRules, pincode, required, rules, sameAs, wholeNumber } from './validators.js';

describe('validators', () => {
  it('required', () => {
    expect(required('Name')('')).toBe('Name is required');
    expect(required('Name')('   ')).toBe('Name is required');
    expect(required('Name')(null)).toBe('Name is required');
    expect(required('Name')('Kavya')).toBeUndefined();
    expect(required()(0)).toBeUndefined();
  });

  it('indian mobile (lab spec PM-3: ^[6-9]\\d{9}$)', () => {
    const check = indianMobile();
    expect(check('9876543210')).toBeUndefined();
    expect(check('+91 98765 43210')).toBeUndefined();
    expect(check('09876543210')).toBeUndefined();
    expect(check('5876543210')).toMatch(/10-digit/);
    expect(check('98765')).toMatch(/10-digit/);
    expect(check('')).toBeUndefined(); // empty is required()'s job
  });

  it('email, pincode, lengths', () => {
    expect(email()('a@b.in')).toBeUndefined();
    expect(email()('a@b')).toBeDefined();
    expect(pincode()('635109')).toBeUndefined();
    expect(pincode()('035109')).toBeDefined();
    expect(minLength(3, 'Name')('ab')).toBe('Name must be at least 3 characters');
    expect(maxLength(3, 'Code')('abcd')).toBe('Code must be at most 3 characters');
  });

  it('numbers', () => {
    expect(numberRange(0, 120, 'Age')('130')).toBe('Age must be 120 or less');
    expect(numberRange(0, 120, 'Age')('-1')).toBe('Age must be 0 or more');
    expect(numberRange(0, 120, 'Age')('x')).toBe('Age must be a number');
    expect(numberRange(0, 120, 'Age')('45')).toBeUndefined();
    expect(wholeNumber('Qty')('2.5')).toBe('Qty must be a whole number');
    expect(wholeNumber('Qty')('3')).toBeUndefined();
  });

  it('date not in the future', () => {
    const today = new Date(2026, 11, 8);
    expect(notFutureDate('Date of birth', today)('2026-12-09')).toBe('Date of birth cannot be in the future');
    expect(notFutureDate('Date of birth', today)('2026-12-08')).toBeUndefined();
    expect(notFutureDate('Date of birth', today)('not-a-date')).toBe('Date of birth is not a valid date');
  });

  it('rules() returns the first failing message or true', () => {
    const phone = rules(required('Mobile'), indianMobile());
    expect(phone('')).toBe('Mobile is required');
    expect(phone('123')).toMatch(/10-digit/);
    expect(phone('9876543210')).toBe(true);
  });

  it('passwordRules match the server policy', () => {
    const check = passwordRules(() => 'reception');
    expect(check('')).toBeUndefined();
    expect(check('abc1')).toBe('Use 8 to 64 characters');
    expect(check('abcdefgh')).toBe('Include at least one letter and one number');
    expect(check('12345678')).toBe('Include at least one letter and one number');
    expect(check('Reception1')).toBe('Do not include your username');
    expect(check('Counter2026')).toBeUndefined();
  });

  it('sameAs compares with another field', () => {
    expect(sameAs('newPassword')('abc', { newPassword: 'abc' })).toBeUndefined();
    expect(sameAs('newPassword', 'No match')('abd', { newPassword: 'abc' })).toBe('No match');
  });
});
