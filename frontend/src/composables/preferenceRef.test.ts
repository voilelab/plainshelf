/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { effectScope } from 'vue';
import { setPreference } from '@/storage/preferences';
import { booleanPreference, preferenceRef } from './preferenceRef';

type Size = 's' | 'l';

const size = {
  parse: (raw: string | null): Size => (raw === 'l' ? 'l' : 's'),
  serialize: (value: Size) => (value === 's' ? null : value)
};

describe('preferenceRef', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('starts from the parsed stored value', () => {
    window.localStorage.setItem('size', 'l');
    expect(preferenceRef('size', size).value.value).toBe('l');
  });

  it('stores the serialized value and clears the key on null', () => {
    const pref = preferenceRef('size', size);
    pref.set('l');
    expect(window.localStorage.getItem('size')).toBe('l');
    pref.set('s');
    expect(window.localStorage.getItem('size')).toBeNull();
    expect(pref.value.value).toBe('s');
  });

  it('normalizes an invalid value before keeping and storing it', () => {
    const pref = preferenceRef('size', size);
    window.localStorage.setItem('size', 'l');
    pref.set('x' as 'l');
    expect(pref.value.value).toBe('s');
    expect(window.localStorage.getItem('size')).toBeNull();
  });

  it('follows writes made elsewhere', () => {
    const pref = preferenceRef('size', size);
    setPreference('size', 'l');
    expect(pref.value.value).toBe('l');
  });

  it('rereads storage on reload', () => {
    const pref = preferenceRef('size', size);
    window.localStorage.setItem('size', 'l');
    expect(pref.reload()).toBe('l');
    expect(pref.value.value).toBe('l');
  });

  it('stops following writes once its scope is disposed', () => {
    const scope = effectScope();
    const pref = scope.run(() => preferenceRef('size', size))!;
    scope.stop();
    setPreference('size', 'l');
    expect(pref.value.value).toBe('s');
  });
});

describe('booleanPreference', () => {
  it('reads an unset key as its default and anything else by text', () => {
    expect(booleanPreference(true).parse(null)).toBe(true);
    expect(booleanPreference(true).parse('false')).toBe(false);
    expect(booleanPreference(false).parse(null)).toBe(false);
    expect(booleanPreference(false).parse('true')).toBe(true);
  });
});
