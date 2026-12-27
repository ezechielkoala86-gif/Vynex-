import { Component, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { noteError } from './journal';

/** Une erreur d'affichage ne ferme plus l'app : un écran propose de reprendre. N'utilise rien qui puisse échouer à son tour. */
export class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: unknown) { void noteError(e); }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14, backgroundColor: '#0B0C11' }}>
        <Text style={{ color: '#fff', fontSize: 20, textAlign: 'center' }}>Un problème est survenu</Text>
        <Text style={{ color: '#A9A9B8', textAlign: 'center' }}>Vos messages et votre compte sont conservés.</Text>
        <Pressable accessibilityRole="button" onPress={() => this.setState({ broken: false })} style={{ minHeight: 48, paddingHorizontal: 28, borderRadius: 14, backgroundColor: '#C084FC', justifyContent: 'center' }}><Text style={{ color: '#1B1026', fontSize: 16 }}>Réessayer</Text></Pressable>
      </View>
    );
  }
}
