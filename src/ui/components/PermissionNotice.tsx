import React from 'react';
import type { PermissionResult } from '../../services/contracts';
import { Banner } from './Banner';
import { Button } from './Button';

interface Props {
  permission: PermissionResult | null;
  onRetry: () => void;
  onOpenSettings: () => void;
}

export function PermissionNotice({
  permission,
  onRetry,
  onOpenSettings,
}: Props) {
  if (!permission || permission === 'granted') {
    return null;
  }
  const blocked = permission === 'blocked';
  return (
    <Banner
      tone="danger"
      message={
        blocked
          ? 'Camera and microphone access is blocked. Enable both in system settings to make calls.'
          : 'Camera and microphone access is required for video calls.'
      }
    >
      {blocked ? (
        <Button
          label="Open settings"
          onPress={onOpenSettings}
          variant="secondary"
        />
      ) : (
        <Button label="Grant access" onPress={onRetry} variant="secondary" />
      )}
    </Banner>
  );
}
