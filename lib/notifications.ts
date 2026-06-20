import { AuthorizationStatus, getToken, requestPermission } from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';
import { firestore, messaging } from '@/lib/firebase';
import { doc, setDoc } from '@react-native-firebase/firestore';

export type PriceAlert = {
  symbol: string;
  high?: number;
  low?: number;
  enabled: boolean;
};

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    if (Platform.Version >= 33) {
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      return result === PermissionsAndroid.RESULTS.GRANTED;
    }
    return true;
  }
  const status = await requestPermission(messaging);
  return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;
}

export async function saveFcmToken(uid: string): Promise<void> {
  const token = await getToken(messaging);
  const ref = doc(firestore, `users/${uid}/config/fcmToken`);
  await setDoc(ref, { token });
}

export async function saveAlert(uid: string, alert: PriceAlert): Promise<void> {
  const ref = doc(firestore, `users/${uid}/alerts/${alert.symbol}`);
  await setDoc(ref, alert, { merge: true });
}

export async function getAlert(uid: string, symbol: string): Promise<PriceAlert | null> {
  const snap = await doc(firestore, `users/${uid}/alerts/${symbol}`).get();
  return snap.exists() ? (snap.data() as PriceAlert) : null;
}

export async function deleteAlert(uid: string, symbol: string): Promise<void> {
  await doc(firestore, `users/${uid}/alerts/${symbol}`).delete();
}
