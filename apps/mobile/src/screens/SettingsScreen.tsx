import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { SUPPORTED_CURRENCIES } from '../utils/money';

export function SettingsScreen() {
  const {
    user,
    biometricsSupported,
    isOnline,
    isSyncing,
    pendingSyncCount,
    lastSyncedAt,
    toggleBiometrics,
    updateDefaultCurrency,
    triggerSync,
    signOut,
  } = useApp();

  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const handleSync = async () => {
    const res = await triggerSync();
    setSyncMessage(res.message);
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Signing out will clear the local ledger from this device. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: () => void signOut() },
      ]
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        <Text className="text-2xl font-extrabold text-slate-900 mb-4">Profile &amp; Settings</Text>

        {/* User Card */}
        <View className="bg-white rounded-3xl p-4 border border-slate-100 mb-4 flex-row items-center gap-3">
          <View className="w-12 h-12 rounded-2xl bg-emerald-100 items-center justify-center">
            <Ionicons name="person" size={22} color="#059669" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-slate-900">{user?.email}</Text>
            <Text className="text-xs text-slate-500 capitalize mt-0.5">
              Auth: {user?.auth_provider ?? 'local'} • {user?.default_currency ?? 'USD'}
            </Text>
          </View>
        </View>

        {/* Cloud Sync Status */}
        <View className="bg-white rounded-3xl p-4 border border-slate-100 mb-4">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-sm font-bold text-slate-900">Offline-First Sync</Text>
            <View className="flex-row items-center gap-1.5">
              <View
                className={`w-2 h-2 rounded-full ${
                  isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <Text className="text-xs font-semibold text-slate-500">
                {isOnline ? 'Online' : 'Offline'}
              </Text>
            </View>
          </View>
          <Text className="text-xs text-slate-500 mb-3">
            Pending local changes: {pendingSyncCount}
            {lastSyncedAt
              ? ` • Last synced: ${new Date(lastSyncedAt).toLocaleTimeString()}`
              : ' • Not synced yet'}
          </Text>
          {syncMessage && (
            <Text className="text-xs font-medium text-emerald-700 mb-3">{syncMessage}</Text>
          )}
          <Pressable
            onPress={() => void handleSync()}
            disabled={isSyncing}
            className="bg-slate-900 rounded-2xl py-3 items-center"
          >
            <Text className="text-white font-bold text-xs">
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </Text>
          </Pressable>
        </View>

        {/* Default Currency */}
        <View className="bg-white rounded-3xl p-4 border border-slate-100 mb-4">
          <Text className="text-sm font-bold text-slate-900 mb-3">Default Display Currency</Text>
          <View className="flex-row flex-wrap gap-2">
            {SUPPORTED_CURRENCIES.map((c) => {
              const active = user?.default_currency === c.code;
              return (
                <Pressable
                  key={c.code}
                  onPress={() => void updateDefaultCurrency(c.code)}
                  className={`px-3 py-2 rounded-xl border ${
                    active ? 'bg-emerald-500 border-emerald-500' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      active ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    {c.symbol} {c.code}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Biometrics */}
        <View className="bg-white rounded-3xl p-4 border border-slate-100 mb-6 flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text className="text-sm font-bold text-slate-900">Biometric Unlock</Text>
            <Text className="text-xs text-slate-500 mt-0.5">
              {biometricsSupported
                ? 'Require Face ID or Fingerprint when opening Monvo'
                : 'Biometric hardware not enrolled on this device'}
            </Text>
          </View>
          <Switch
            value={Boolean(user?.biometrics_enabled)}
            disabled={!biometricsSupported}
            onValueChange={(val) => void toggleBiometrics(val)}
            trackColor={{ false: '#CBD5E1', true: '#10B981' }}
          />
        </View>

        <Pressable
          onPress={handleSignOut}
          className="bg-rose-50 border border-rose-200 rounded-2xl py-3.5 items-center"
        >
          <Text className="text-rose-600 font-bold text-sm">Sign Out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
