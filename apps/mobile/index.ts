import './src/core/langue'; // en premier : les textes en dépendent
import { registerRootComponent } from 'expo';
import { registerGlobals } from '@livekit/react-native';
import App from './App';

registerGlobals(); // WebRTC, à faire avant tout appel
registerRootComponent(App);
