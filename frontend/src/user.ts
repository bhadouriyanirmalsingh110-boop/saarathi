import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'saarthi.user_id';

function makeId() {
  // simple uuid-ish
  return 'usr-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

let cached: string | null = null;

export async function getUserId(): Promise<string> {
  if (cached) return cached;
  let id = await AsyncStorage.getItem(KEY);
  if (!id) {
    id = makeId();
    await AsyncStorage.setItem(KEY, id);
  }
  cached = id;
  return id;
}
