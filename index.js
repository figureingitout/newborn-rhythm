import React from 'react';
import { ScrollView, Text } from 'react-native';
import { registerRootComponent } from 'expo';

const Fail = ({ msg }) => (
  <ScrollView style={{ flex: 1, backgroundColor: '#fff' }} contentContainerStyle={{ padding: 24, paddingTop: 80 }}>
    <Text style={{ fontSize: 22, fontWeight: '700', marginBottom: 12 }}>Newborn Rhythm hit an error</Text>
    <Text style={{ marginBottom: 12 }}>Take a screenshot and send it to your assistant.</Text>
    <Text selectable style={{ fontSize: 12 }}>{msg}</Text>
  </ScrollView>
);

class Boundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (this.state.err) return <Fail msg={String((this.state.err && this.state.err.stack) || this.state.err)} />;
    return this.props.children;
  }
}

let Inner;
try {
  const App = require('./App').default;
  Inner = () => (<Boundary><App /></Boundary>);
} catch (e) {
  const msg = String((e && e.stack) || e);
  Inner = () => <Fail msg={msg} />;
}

registerRootComponent(Inner);
