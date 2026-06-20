import { Tabs } from 'expo-router';
import { AntDesign } from '@expo/vector-icons';
import { useColors } from '@/hooks/use-theme-color';

export default function MainLayout() {
  const { background, tabIconDefault, tabIconSelected } = useColors();

  return (
    <Tabs
      initialRouteName={'stocks'}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: tabIconSelected,
        tabBarInactiveTintColor: tabIconDefault,
        tabBarStyle: { backgroundColor: background },
      }}
    >
      <Tabs.Screen
        name="stocks"
        options={{
          title: 'Stocks',
          tabBarIcon: ({ color, size }) => <AntDesign name={'stock'} color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
