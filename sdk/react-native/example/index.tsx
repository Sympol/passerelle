import { passerelleFonts } from '@nativia/passerelle-react-native/fonts';
import { registerRootComponent } from 'expo';
import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { Linking, Platform, Settings } from 'react-native';
import { Screenshot } from './Screenshot';
import { Shop } from './Shop';

function App() {
  const [fontsReady] = useFonts(passerelleFonts);
  // screenshots.sh asks for one scene at a time; the app opens on the shop otherwise.
  const [scene, setScene] = useState<string | null | undefined>(Platform.OS === 'ios' ? (Settings.get('scene') ?? null) : undefined);
  useEffect(() => {
    if (scene === undefined) Linking.getInitialURL().then((url) => setScene(url?.split('://scene/')[1] ?? null));
  }, [scene]);
  if (!fontsReady || scene === undefined) return null;
  return scene ? <Screenshot scene={scene} /> : <Shop />;
}

registerRootComponent(App);
