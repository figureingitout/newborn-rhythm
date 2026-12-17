import React from 'react';
import { Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerRootComponent } from 'expo';

let Splash = null;
try { Splash = require('expo-splash-screen'); } catch (e) { Splash = null; }
let Clipboard = null;
try { Clipboard = require('expo-clipboard'); } catch (e) { Clipboard = null; }

const VERSION = require('./app.json').expo.version;
const KEY = 'crash_log';
const clean = (m) => String(m).replace(/\/Users\/[^\s)]*main\.jsbundle/g, 'bundle').split('\n').slice(0, 14).join('\n');
const header = () => `Newborn Rhythm v${VERSION}\n${Platform.OS} ${Platform.Version}\n${new Date().toString()}\n\n`;
const report = (msg) => header() + clean(msg);
const save = (msg) => { AsyncStorage.setItem(KEY, report(msg)).catch(() => {}); };
const share = (text) => { Share.share({ message: text }).catch(() => {}); };

let listener = null;
if (global.ErrorUtils) {
  const prev = global.ErrorUtils.getGlobalHandler && global.ErrorUtils.getGlobalHandler();
  global.ErrorUtils.setGlobalHandler((e, fatal) => {
    const msg = String((e && e.stack) || e);
    save(msg);
    if (fatal && listener) listener(msg);
    else if (prev) prev(e, fatal);
  });
}

const Btn = ({ label, onPress }) => (
  <Pressable onPress={onPress} style={{ backgroundColor: '#8E86E8', padding: 14, borderRadius: 14, alignItems: 'center', marginBottom: 10 }}>
    <Text style={{ color: '#fff', fontWeight: '600', fontSize: 16 }}>{label}</Text>
  </Pressable>
);

function Fail({ msg, onRetry }) {
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => { if (Splash) Splash.hideAsync().catch(() => {}); }, []); // never hide an error behind the splash
  const text = report(msg);
  const copy = async () => {
    try {
      if (Clipboard && Clipboard.setStringAsync) { await Clipboard.setStringAsync(text); setCopied(true); return; }
    } catch (e) {}
    share(text);
  };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#fff' }} contentContainerStyle={{ padding: 24, paddingTop: 80 }}>
      <Text style={{ fontSize: 22, fontWeight: '700', marginBottom: 8 }}>Something went wrong</Text>
      <Text style={{ marginBottom: 16, color: '#555' }}>Tap Copy error, then paste it into your chat with your assistant.</Text>
      <Btn label={copied ? 'Copied ✓ Now paste it in the chat' : 'Copy error'} onPress={copy} />
      <Btn label="Share error report" onPress={() => share(text)} />
      {onRetry ? <Btn label="Try again" onPress={onRetry} /> : null}
      <Text selectable style={{ fontSize: 11, marginTop: 8 }}>{text}</Text>
    </ScrollView>
  );
}

class Boundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { save(String((err && err.stack) || err)); }
  render() {
    if (this.state.err) return <Fail msg={String((this.state.err && this.state.err.stack) || this.state.err)} onRetry={() => this.setState({ err: null })} />;
    return this.props.children;
  }
}

let Inner;
try {
  const App = require('./App').default;
  Inner = function Root() {
    const [fatal, setFatal] = React.useState(null);
    const [old, setOld] = React.useState(null);
    const [key, setKey] = React.useState(0);
    React.useEffect(() => {
      listener = setFatal;
      AsyncStorage.getItem(KEY).then((v) => { if (v) setOld(v); }).catch(() => {});
      return () => { listener = null; };
    }, []);
    if (fatal) return <Fail msg={fatal} onRetry={() => { setFatal(null); setKey((k) => k + 1); }} />;
    return (
      <View style={{ flex: 1 }}>
        <Boundary key={key}><App /></Boundary>
        {old ? (
          <View style={{ position: 'absolute', top: 54, left: 12, right: 12, backgroundColor: '#FBD9C0', borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center' }}>
            <Pressable style={{ flex: 1 }} onPress={() => share(old)}><Text style={{ color: '#3A3550', fontWeight: '600' }}>The app had a problem earlier. Tap to share the report.</Text></Pressable>
            <Pressable onPress={() => { AsyncStorage.removeItem(KEY).catch(() => {}); setOld(null); }}><Text style={{ color: '#3A3550', fontSize: 20, paddingLeft: 12 }}>✕</Text></Pressable>
          </View>
        ) : null}
      </View>
    );
  };
} catch (e) {
  const msg = String((e && e.stack) || e);
  save(msg);
  Inner = () => <Fail msg={msg} />;
}

registerRootComponent(Inner);
