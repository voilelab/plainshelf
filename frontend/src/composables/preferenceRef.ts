import { getCurrentScope, onScopeDispose, ref, type Ref } from 'vue';
import { getPreference, setPreference, subscribePreference } from '@/storage/preferences';

interface PreferenceCodec<T> {
  parse(raw: string | null): T;
  serialize(value: T): string | null;
}

interface PreferenceRef<T> {
  value: Ref<T>;
  set(value: T): void;
  reload(): T;
}

export function booleanPreference(whenUnset: boolean): PreferenceCodec<boolean> {
  return {
    parse: (raw) => (whenUnset ? raw !== 'false' : raw === 'true'),
    serialize: (value) => (value ? 'true' : 'false')
  };
}

export function preferenceRef<T>(key: string, codec: PreferenceCodec<T>): PreferenceRef<T> {
  const value = ref(codec.parse(getPreference(key))) as Ref<T>;
  const unsubscribe = subscribePreference(key, (raw) => {
    value.value = codec.parse(raw);
  });
  if (getCurrentScope()) onScopeDispose(unsubscribe);

  return {
    value,
    set(next) {
      value.value = codec.parse(codec.serialize(next));
      setPreference(key, codec.serialize(value.value));
    },
    reload() {
      value.value = codec.parse(getPreference(key));
      return value.value;
    }
  };
}
