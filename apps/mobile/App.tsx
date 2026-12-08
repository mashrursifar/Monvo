import './global.css';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/context/AppContext';
import { MainNavigator } from './src/navigation/MainNavigator';
import { AuthScreen } from './src/screens/AuthScreen';
import { BiometricLockScreen } from './src/screens/BiometricLockScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';

function RootRouter() {
  const { isReady, isLocked, user } = useApp();

  if (!isReady) {
    return (
      <View className="flex-1 bg-slate-50 items-center justify-center gap-3">
        <ActivityIndicator size="large" color="#10B981" />
        <Text className="text-sm font-semibold text-slate-500">Loading Monvo ledger...</Text>
      </View>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (isLocked) {
    return <BiometricLockScreen />;
  }

  if (!user.onboarding_completed) {
    return <OnboardingScreen />;
  }

  return <MainNavigator />;
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <StatusBar style="dark" />
          <RootRouter />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
