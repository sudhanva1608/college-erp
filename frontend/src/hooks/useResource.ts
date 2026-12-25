import { useEffect, useState } from 'react';
import { apiMessage } from '../services/api';

export function useResource<T>(load: () => Promise<T>, initial: T, fallback: string) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    load().then(value => {
      if (active) setData(value);
    }).catch(error => {
      if (active) setError(apiMessage(error, fallback));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [load, fallback, attempt]);

  return { data, loading, error, retry: () => setAttempt(n => n + 1) };
}
