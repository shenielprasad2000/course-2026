import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ENTITIES } from '../../../../domain';
import { useSession } from '../hooks/useSession';
import { AlertsScreen } from '../screens/AlertsScreen';
import { EntityDetailScreen } from '../screens/EntityDetailScreen';
import { EntityFormScreen } from '../screens/EntityFormScreen';
import { EntityListScreen } from '../screens/EntityListScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { MovementFormScreen } from '../screens/MovementFormScreen';
import { ScanScreen } from '../screens/ScanScreen';
import { StockScreen } from '../screens/StockScreen';
import { colors } from '../theme';
import type { RootStackParamList, TabParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

function MainTabs() {
  return (
    <Tabs.Navigator screenOptions={{ tabBarActiveTintColor: colors.primary, headerTitleAlign: 'left' }}>
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Scan" component={ScanScreen} />
      <Tabs.Screen name="Stock" component={StockScreen} />
      <Tabs.Screen name="Alerts" component={AlertsScreen} />
      <Tabs.Screen name="More" component={MoreScreen} />
    </Tabs.Navigator>
  );
}

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.background, primary: colors.primary } };

/** Signed out: only the login screen exists. Signed in: tabs plus the detail / form stack. */
export function RootNavigator() {
  const session = useSession();
  return (
    <NavigationContainer theme={theme}>
      <Stack.Navigator>
        {!session ? (
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="EntityList" component={EntityListScreen} options={({ route }) => ({ title: route.params.title ?? ENTITIES[route.params.entity].plural })} />
            <Stack.Screen name="EntityDetail" component={EntityDetailScreen} options={({ route }) => ({ title: ENTITIES[route.params.entity].label })} />
            <Stack.Screen name="EntityForm" component={EntityFormScreen} />
            <Stack.Screen name="MovementForm" component={MovementFormScreen} options={{ title: 'Record movement' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
