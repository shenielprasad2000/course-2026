import { StyleSheet, Switch, Text, View } from 'react-native';

type SwitchRowProps = {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
};

function SwitchRow({ label, value, onValueChange }: SwitchRowProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
        trackColor={{ false: '#9ca3af', true: '#93c5fd' }}
        thumbColor={value ? '#1d4ed8' : '#f3f4f6'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  label: {
    flexShrink: 1,
    color: '#111827',
    fontSize: 16,
  },
});

export default SwitchRow;
