import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

export function useAndroidBack(handler: () => boolean): void {
  const latest = useRef(handler);
  latest.current = handler;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () =>
      latest.current(),
    );
    return () => subscription.remove();
  }, []);
}
