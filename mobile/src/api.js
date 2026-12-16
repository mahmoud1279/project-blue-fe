import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const base = (process.env.EXPO_PUBLIC_API_URL || 'https://project-blue-be.onrender.com/api').replace(/\/+$/, '');

export async function request(path, { method = 'GET', body, token, signal } = {}) {
  const response = await fetch(base + path, {
    method,
    signal,
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.message || 'Priority Desk could not complete this request. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function useResource(api, path, revision, live = false) {
  const [result, setResult] = useState({ path: null, data: null, error: '' });
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let loading = false;
    const load = async () => {
      if (loading || controller.signal.aborted) return;
      loading = true;
      try {
        const data = await api(path, { signal: controller.signal });
        if (!controller.signal.aborted) setResult({ path, data, error: '' });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult(previous => ({ path, data: previous.path === path ? previous.data : null, error: error.message }));
        }
      } finally {
        loading = false;
      }
    };
    load();
    const timer = live && setInterval(() => { if (AppState.currentState === 'active') load(); }, 10000);
    const listener = live && AppState.addEventListener('change', state => { if (state === 'active') load(); });
    return () => {
      controller.abort();
      if (timer) clearInterval(timer);
      if (listener) listener.remove();
    };
  }, [api, path, revision, live]);
  return result.path === path ? result : { data: null, error: '' };
}

export function formatDate(value) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
