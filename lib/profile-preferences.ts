// Optimistic preferences are layered over the most recent server-confirmed values.
export type PreferencePatch = { lang?: "en" | "ur"; photoReminder?: boolean; warning200?: boolean };
export type Preferences = Required<PreferencePatch>;
export type PreferenceWrite = { patch: PreferencePatch };
export type PreferenceQueue = {
  epoch: number;
  tail: Promise<void>;
  confirmed: Preferences;
  pending: PreferenceWrite[];
};

export function preferencePatch(input: PreferencePatch): PreferencePatch {
  return {
    ...(input.lang !== undefined ? { lang: input.lang } : {}),
    ...(input.photoReminder !== undefined ? { photoReminder: input.photoReminder } : {}),
    ...(input.warning200 !== undefined ? { warning200: input.warning200 } : {}),
  };
}

export function visiblePreferences(queue: PreferenceQueue): Preferences {
  return queue.pending.reduce<Preferences>((values, write) => ({ ...values, ...write.patch }), { ...queue.confirmed });
}

export function removePreferenceWrite(queue: PreferenceQueue, write: PreferenceWrite): void {
  queue.pending = queue.pending.filter((item) => item !== write);
}
