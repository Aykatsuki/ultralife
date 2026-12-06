import React, { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, haptic } from '../../components/ui';
import { lookupBarcode } from '../../lib/foods';
import type { RootStack } from '../../navigation';
import { font, useTheme } from '../../theme';

export default function ScannerScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'Scanner'>) {
  const t = useTheme();
  const { meal, date } = route.params;
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const handled = useRef(false);

  if (!permission) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  if (!permission.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={[font.headline, { color: t.text, textAlign: 'center' }]}>Camera access is needed to scan barcodes.</Text>
        <Button title="Allow Camera" onPress={requestPermission} style={{ marginTop: 16, alignSelf: 'stretch' }} />
      </View>
    );
  }

  const onScan = async ({ data }: { data: string }) => {
    if (handled.current) return;
    handled.current = true;
    haptic('success');
    setBusy(true);
    setMessage('');
    try {
      const food = await lookupBarcode(data);
      if (food) {
        navigation.replace('FoodDetail', { food, meal, date });
        return;
      }
      setMessage(`No product found for ${data}. Try searching by name, or create it under “My foods”.`);
    } catch {
      setMessage('Couldn’t reach the food database. Check your connection.');
    }
    setBusy(false);
    setTimeout(() => (handled.current = false), 2500);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'] }}
        onBarcodeScanned={busy ? undefined : onScan}
      />
      <View style={styles.overlay} pointerEvents="none">
        <View style={styles.frame} />
        <Text style={[font.subhead, { color: '#fff', marginTop: 20 }]}>Point at a barcode</Text>
      </View>
      {busy || message ? (
        <View style={styles.toast}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={[font.subhead, { color: '#fff', textAlign: 'center' }]}>{message}</Text>}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 260, height: 160, borderRadius: 20, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  toast: { position: 'absolute', left: 20, right: 20, bottom: 60, backgroundColor: 'rgba(30,30,30,0.9)', borderRadius: 16, padding: 16 },
});
