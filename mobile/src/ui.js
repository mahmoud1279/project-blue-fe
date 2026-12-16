import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export const colors = {
  text: '#14213d', muted: '#51617a', blue: '#246bfe', sky: '#edf3ff',
  border: '#dce4f0', background: '#f7f8fb', white: '#fff', red: '#a92b25'
};

export function Button({ children, onPress, secondary = false, disabled = false }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.secondary, (disabled || pressed) && styles.dim]}>
    <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{children}</Text>
  </Pressable>;
}

export function Panel({ children }) {
  return <View style={styles.panel}>{children}</View>;
}

export function Heading({ children }) {
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

export function Copy({ children, muted = false }) {
  return <Text style={[styles.copy, muted && styles.muted]}>{children}</Text>;
}

export function Feedback({ children, error }) {
  if (!children) return null;
  return <Text accessibilityRole={error ? 'alert' : 'text'} accessibilityLiveRegion="polite"
    style={[styles.feedback, error && styles.error]}>{children}</Text>;
}

export function Field({ label, ...props }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted}
      {...props} style={[styles.input, props.multiline && styles.multiline]}/>
  </View>;
}

export function Select({ label, options, value, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const selected = options?.find(option => option.id === value);
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${selected?.name || 'select an option'}`}
      disabled={disabled} onPress={() => setOpen(true)} style={styles.input}>
      <Text style={styles.copy}>{selected?.name || `Select ${label.toLowerCase()}`}</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Heading>{label}</Heading>
          <ScrollView keyboardShouldPersistTaps="handled">
            {options?.map(option => <Pressable key={option.id} accessibilityRole="button"
              accessibilityState={{ selected: option.id === value }} style={styles.option}
              onPress={() => { onChange(option.id); setOpen(false); }}>
              <Copy>{option.name}</Copy>
            </Pressable>)}
            {!options?.length && <Copy muted>No options available.</Copy>}
          </ScrollView>
          <Button secondary onPress={() => setOpen(false)}>Close</Button>
        </View>
      </View>
    </Modal>
  </View>;
}

export const styles = StyleSheet.create({
  panel: { padding: 16, gap: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 14 },
  heading: { color: colors.text, fontSize: 21, fontWeight: '700' },
  copy: { color: colors.text, fontSize: 15, lineHeight: 22 },
  muted: { color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  button: { minHeight: 46, justifyContent: 'center', alignItems: 'center', borderRadius: 10, backgroundColor: colors.blue, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: colors.blue },
  buttonText: { fontSize: 15, color: colors.white, fontWeight: '700', textAlign: 'center' },
  secondary: { backgroundColor: colors.white, borderColor: '#b7caef' },
  secondaryText: { color: '#164cae' },
  dim: { opacity: 0.58 },
  feedback: { color: '#183d86', backgroundColor: colors.sky, borderRadius: 9, padding: 12 },
  error: { color: colors.red, backgroundColor: '#fff1f0' },
  field: { gap: 5 },
  label: { color: colors.text, fontSize: 14, fontWeight: '600' },
  input: { backgroundColor: colors.white, minHeight: 46, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, borderWidth: 1, borderColor: colors.border, color: colors.text, fontSize: 16 },
  multiline: { minHeight: 105, textAlignVertical: 'top' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#14213d99' },
  dialog: { maxHeight: '75%', padding: 20, gap: 12, borderRadius: 14, backgroundColor: colors.white },
  option: { minHeight: 46, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border }
});
