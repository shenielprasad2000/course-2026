import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { User } from '../utils/user';

type UserListProps = {
  users: User[];
  expanded: boolean;
};

function UserList({ users, expanded }: UserListProps) {
  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.content}>
      {users.length === 0 && (
        <Text style={styles.empty}>No information submitted yet.</Text>
      )}
      {users.map(user =>
        expanded ? (
          <View key={user.id} style={[styles.card, styles.expandedCard]}>
            <Text style={styles.label}>Name</Text>
            <Text style={styles.largeText}>{user.name}</Text>
            <Text style={styles.label}>Age</Text>
            <Text style={styles.largeText}>{user.age}</Text>
          </View>
        ) : (
          <View key={user.id} style={[styles.card, styles.compactCard]}>
            <Text style={[styles.text, styles.compactName]} numberOfLines={1}>
              {user.name}
            </Text>
            <Text style={styles.text}>{user.age}</Text>
          </View>
        ),
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  content: {
    gap: 8,
    paddingBottom: 16,
  },
  empty: {
    paddingVertical: 24,
    color: '#4b5563',
    fontSize: 16,
    textAlign: 'center',
  },
  card: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    backgroundColor: 'white',
  },
  compactCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  compactName: {
    flexShrink: 1,
  },
  expandedCard: {
    padding: 16,
  },
  label: {
    color: '#4b5563',
    fontSize: 14,
  },
  text: {
    color: '#111827',
    fontSize: 16,
  },
  largeText: {
    marginBottom: 8,
    color: '#111827',
    fontSize: 22,
    fontWeight: 'bold',
  },
});

export default UserList;
