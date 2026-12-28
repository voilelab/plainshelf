import type { InjectionKey, Ref } from 'vue';

export const spoilerScopeKey: InjectionKey<Ref<string>> = Symbol('spoilerScope');
