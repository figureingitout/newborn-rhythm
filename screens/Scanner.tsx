import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, ScrollView, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Btn, Card, F, s } from '../lib/ui';
import { buyLinks, lookupProduct, Product } from '../lib/products';

export default function Scanner({ t, visible, onClose, onAdd }: any) {
  const [perm, ask] = useCameraPermissions();
  const [code, setCode] = useState<string | null>(null);
  const [prod, setProd] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [miss, setMiss] = useState(false);
  const locked = useRef(false);

  useEffect(() => {
    if (!visible) return;
    locked.current = false; setCode(null); setProd(null); setMiss(false); setBusy(false);
    if (perm && !perm.granted && perm.canAskAgain) ask();
  }, [visible]);

  const onScan = async (r: any) => {
    if (locked.current || !r?.data) return;
    locked.current = true;
    setCode(r.data); setBusy(true);
    const p = await lookupProduct(r.data);
    setBusy(false);
    if (p) setProd(p); else setMiss(true);
  };
  const again = () => { locked.current = false; setCode(null); setProd(null); setMiss(false); };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
        <Text style={[s.h1, { color: t.text }]}>Scan a product</Text>

        {!perm ? null : !perm.granted ? (
          <Card t={t}>
            <Text style={{ color: t.text, lineHeight: 21, marginBottom: 10 }}>The camera is only used to read barcodes. Nothing is saved or uploaded.</Text>
            {perm.canAskAgain ? <Btn t={t} label="Allow camera" onPress={() => ask()} /> : <Btn t={t} label="Open iPhone Settings" onPress={() => Linking.openSettings()} />}
          </Card>
        ) : !code ? (
          <View>
            <View style={{ height: 300, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
              <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }} onBarcodeScanned={onScan} />
            </View>
            <Text style={{ color: t.sub, textAlign: 'center', marginTop: 10 }}>Hold the barcode in the camera view. It scans on its own.</Text>
          </View>
        ) : null}

        {busy ? (
          <View style={{ alignItems: 'center', paddingVertical: 30 }}>
            <ActivityIndicator color={t.accent} />
            <Text style={{ color: t.sub, marginTop: 10 }}>Looking up {code}...</Text>
          </View>
        ) : null}

        {miss ? (
          <Card t={t}>
            <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 17 }}>Not found</Text>
            <Text style={{ color: t.sub, marginVertical: 8 }}>No match for {code}. The free product lists do not cover everything. You can try again or add the item by typing its name.</Text>
            <Btn t={t} label="Scan again" onPress={again} />
          </Card>
        ) : null}

        {prod ? (
          <View>
            <Card t={t}>
              {prod.image ? <Image source={{ uri: prod.image }} style={{ width: '100%', height: 160, resizeMode: 'contain', marginBottom: 10 }} /> : null}
              <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 18 }}>{prod.name}</Text>
              {prod.brand ? <Text style={{ color: t.sub, marginTop: 2 }}>{prod.brand}</Text> : null}
              <Text style={{ color: t.sub, fontSize: 12, marginTop: 4 }}>Barcode {prod.code}</Text>
            </Card>
            <Btn t={t} label="Add to my supplies" onPress={() => onAdd(prod)} />
            <Text style={[s.h2, { color: t.text }]}>Where to buy</Text>
            {prod.offers.map((o, i) => (
              <View key={`o${i}`} style={{ marginBottom: 8 }}>
                <Btn t={t} soft label={`${o.merchant}${o.price ? ` · $${o.price}` : ''}`} onPress={() => Linking.openURL(o.link)} />
              </View>
            ))}
            {buyLinks(prod.name, prod.brand).map((l) => (
              <View key={l.label} style={{ marginBottom: 8 }}>
                <Btn t={t} soft label={`Search ${l.label}`} onPress={() => Linking.openURL(l.url)} />
              </View>
            ))}
            <Text style={{ color: t.sub, fontSize: 12, marginTop: 4 }}>Prices from stores can be out of date. These links are plain searches and do not earn anyone a commission.</Text>
            <View style={{ height: 12 }} />
            <Btn t={t} soft label="Scan another" onPress={again} />
          </View>
        ) : null}

        <View style={{ height: 12 }} />
        <Btn t={t} soft label="Close" onPress={onClose} />
      </ScrollView>
    </Modal>
  );
}
