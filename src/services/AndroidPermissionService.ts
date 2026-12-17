import {
  Linking,
  PermissionsAndroid,
  Platform,
  type Permission,
} from 'react-native';
import type { PermissionResult, PermissionService } from './contracts';

const REQUIRED: Permission[] = [
  PermissionsAndroid.PERMISSIONS.CAMERA,
  PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
];

// Only needed to show the ongoing-call notification; the call still works without it.
const OPTIONAL: Permission[] =
  Platform.OS === 'android' && Number(Platform.Version) >= 33
    ? [PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS]
    : [];

export class AndroidPermissionService implements PermissionService {
  async requestCallPermissions(): Promise<PermissionResult> {
    if (await this.hasCallPermissions()) {
      return 'granted';
    }
    const results = await PermissionsAndroid.requestMultiple([
      ...REQUIRED,
      ...OPTIONAL,
    ]);
    const required = REQUIRED.map(permission => results[permission]);
    if (required.every(r => r === PermissionsAndroid.RESULTS.GRANTED)) {
      return 'granted';
    }
    return required.some(r => r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)
      ? 'blocked'
      : 'denied';
  }

  async hasCallPermissions(): Promise<boolean> {
    const checks = await Promise.all(
      REQUIRED.map(p => PermissionsAndroid.check(p)),
    );
    return checks.every(Boolean);
  }

  openSettings(): Promise<void> {
    return Linking.openSettings();
  }
}
