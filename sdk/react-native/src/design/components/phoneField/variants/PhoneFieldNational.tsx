import { type ComponentRef, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useColors, wellColor, withAlpha } from '../../../foundation/theme.js';
import { typeStyle } from '../../../foundation/typography.js';
import { type PasserelleColors, PasDuration, PasShapes, PasSize, PasSpace, PasTypeTokens } from '../../../tokens/tokens.generated.js';
import type { PasFieldState } from '../../label/models/labelUiModel.js';
import { PasLabel } from '../../label/PasLabel.js';
import { PasText } from '../../text/PasText.js';
import type { PhoneFieldUiModel } from '../models/phoneFieldUiModel.js';
import { editedDigits, groupDigits } from '../primitives/digitGroups.js';
import { WellPrimitive } from '../primitives/WellPrimitive.js';

/** Idle: a tint. Focused: the surface and a cobalt ring. Error: red surface and ring. */
function wellColors(state: PasFieldState, c: PasserelleColors) {
  return {
    idle: { background: wellColor(c), ring: withAlpha(c.focus, 0), ringWidth: PasSize.ringFocus },
    focused: { background: c.surface, ring: c.focus, ringWidth: PasSize.ringFocus },
    error: { background: c.dangerSurface, ring: c.danger, ringWidth: PasSize.ringError },
  }[state];
}

export interface PhoneFieldNationalProps {
  model: PhoneFieldUiModel;
  onValueChange: (digits: string) => void;
  onSubmit?: () => void;
}

export function PhoneFieldNational({ model, onValueChange, onSubmit }: PhoneFieldNationalProps) {
  const c = useColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const state = model.error ? 'error' : focused ? 'focused' : 'idle';
  const shown = groupDigits(model.digits, model.groups);
  // A single line input centres its text by itself; a line height would push it off centre on iOS.
  const { lineHeight: _, ...field } = typeStyle(PasTypeTokens.field);
  return (
    <View>
      <PasLabel model={{ kind: 'field', text: model.label, state }} />
      <WellPrimitive
        {...wellColors(state, c)}
        corners={PasShapes.input}
        style={{ minHeight: PasSize.control, paddingHorizontal: PasSpace.s6 }}
        nudge={Boolean(model.error)}
        nudgeDistance={PasSize.nudge}
        nudgeMs={PasDuration.stepIn}
      >
        <Text
          accessible={false}
          importantForAccessibility="no"
          onPress={() => input.current?.focus()}
          style={[field, { marginRight: PasSpace.s4, color: focused || model.digits ? c.text : c.textMuted }]}
        >
          {model.prefix}
        </Text>
        <TextInput
          ref={input}
          value={shown}
          onChangeText={(next) => onValueChange(editedDigits(shown, next))}
          onSubmitEditing={onSubmit}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={model.enabled ?? true}
          accessibilityLabel={model.accessibilityLabel}
          keyboardType="phone-pad"
          returnKeyType="done"
          autoComplete="tel"
          cursorColor={c.focus}
          selectionColor={c.focus}
          underlineColorAndroid="transparent"
          style={[field, { flex: 1, alignSelf: 'stretch', padding: 0, color: c.text }]}
        />
      </WellPrimitive>
      {(model.error || model.hint) && (
        <View style={{ marginTop: PasSpace.s4 }}>
          <PasText
            model={
              model.error
                ? { kind: 'plain', text: model.error, style: 'caption', tone: 'danger', emphasis: true, announce: true }
                : { kind: 'plain', text: model.hint ?? '', style: 'caption', tone: 'muted' }
            }
          />
        </View>
      )}
    </View>
  );
}
