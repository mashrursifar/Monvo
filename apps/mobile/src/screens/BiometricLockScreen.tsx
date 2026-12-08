import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';

export function BiometricLockScreen() {
  const { unlockWithBiometrics, signOut } = useApp();

  return (
    <SafeAreaView className="flex-1 bg-slate-900 items-center justify-center px-6">
      <View className="w-20 h-20 rounded-3xl bg-emerald-500/20 items-center justify-center mb-6">
        <Ionicons name="lock-closed" size={40} color="#10B981" />
      </View>
      <Text className="text-2xl font-bold text-white mb-2">Monvo Locked</Text>
      <Text className="text-sm text-slate-400 text-center mb-8">
        Authenticate with Face ID or Fingerprint to view your wallets and transactions.
      </Text>
      <Pressable
        onPress={() => void unlockWithBiometrics()}
        className="w-full bg-emerald-500 rounded-2xl py-4 items-center mb-4"
      >
        <Text className="text-white font-bold text-base">Unlock with Biometrics</Text>
      </Pressable>
      <Pressable onPress={() => void signOut()} className="py-2">
        <Text className="text-slate-400 text-sm">Sign Out</Text>
      </Pressable>
    </SafeAreaView>
  );
}
