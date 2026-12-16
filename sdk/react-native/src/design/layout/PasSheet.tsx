import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { easeOut, useReduceMotion } from '../foundation/motion.js';
import { useColors } from '../foundation/theme.js';
import { PasDuration, PasShapes, PasSize, PasSpace } from '../tokens/tokens.generated.js';

/**
 * A bottom sheet surface: the grabber, then `children`, scrolling when it does not fit. The
 * surface alone; {@link PasSheetModal} puts it in a window.
 */
export function PasSheet({ bottomInset = 0, children }: { bottomInset?: number; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[PasShapes.sheet, { flexShrink: 1, backgroundColor: c.surface, overflow: 'hidden' }]}>
      <ScrollView
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: PasSpace.s6, paddingTop: PasSpace.s5, paddingBottom: PasSpace.s6 + bottomInset }}
      >
        <View
          style={[
            PasShapes.badge,
            { alignSelf: 'center', width: PasSize.grabberWidth, height: PasSize.grabberHeight, marginBottom: PasSpace.s6, backgroundColor: c.lineStrong },
          ]}
        />
        {children}
      </ScrollView>
    </View>
  );
}

/** Fades the content in each time `step` changes. */
// ponytail: the old step leaves at once; keep it mounted for 233 ms if the cut ever shows.
export function PasStepFade({ step, children }: { step: string; children: ReactNode }) {
  const still = useReduceMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  const shown = useRef(step);
  useLayoutEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    if (still) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: PasDuration.stepIn, easing: easeOut, useNativeDriver: true }).start();
  }, [step, still, opacity]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

export interface PasSheetModalProps {
  visible: boolean;
  /** The customer tapped outside or went back. */
  onDismiss: () => void;
  dismissLabel: string;
  /** The sheet's content, given the room to leave under it. */
  children: (bottomInset: number) => ReactNode;
}

/** Shows a sheet over the app, sliding up on the scrim, and sliding away before it unmounts. */
export function PasSheetModal({ visible, onDismiss, dismissLabel, children }: PasSheetModalProps) {
  const still = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const [height, setHeight] = useState(0);
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted || (visible && !height)) return;
    // The keyboard leaves with the sheet: it would stay over the app once the field is gone.
    if (!visible) Keyboard.dismiss();
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: still ? 0 : visible ? PasDuration.stepIn : PasDuration.stepOut,
      easing: easeOut,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => finished && !visible && setMounted(false));
    return () => animation.stop();
  }, [visible, mounted, height, still, progress]);

  const c = useColors();
  const window = useWindowDimensions();
  if (!mounted) return null;
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onDismiss}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim, opacity: progress }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={dismissLabel} style={StyleSheet.absoluteFill} onPress={onDismiss} />
        </Animated.View>
        <SheetWindow>
          {(bottomInset) => (
            <Animated.View
              accessibilityViewIsModal
              onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
              style={{
                flexShrink: 1,
                width: '100%',
                maxWidth: PasSize.sheetMaxWidth,
                opacity: height ? 1 : 0,
                transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }],
              }}
            >
              {/* The surface goes on behind the keyboard, which is translucent and has round corners. */}
              <View style={{ position: 'absolute', top: '100%', left: 0, right: 0, height: window.height, backgroundColor: c.surface }} />
              {children(bottomInset)}
            </Animated.View>
          )}
        </SheetWindow>
      </SafeAreaProvider>
    </Modal>
  );
}

/** Keeps the sheet above the keyboard, which already covers the bottom safe area. */
function SheetWindow({ children }: { children: (bottomInset: number) => ReactNode }) {
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return (
    <KeyboardAvoidingView
      behavior="padding"
      pointerEvents="box-none"
      style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingTop: insets.top }}
    >
      {children(keyboard ? 0 : insets.bottom)}
    </KeyboardAvoidingView>
  );
}
