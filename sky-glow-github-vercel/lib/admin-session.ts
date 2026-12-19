// Use browser-session storage unless the owner explicitly chooses to stay signed in.
export const REMEMBER_KEY = 'skyglow-admin-remember';
export function adminSessionStorage(persistent: Storage, temporary: Storage) {
  return {
    getItem(key: string) { return (persistent.getItem(REMEMBER_KEY) === 'yes' ? persistent : temporary).getItem(key); },
    setItem(key: string, value: string) {
      const keep = persistent.getItem(REMEMBER_KEY) === 'yes';
      (keep ? persistent : temporary).setItem(key, value);
      (keep ? temporary : persistent).removeItem(key);
    },
    removeItem(key: string) { persistent.removeItem(key); temporary.removeItem(key); }
  };
}
