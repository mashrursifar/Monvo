import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { WALLET_PRESETS } from '../db/defaults';
import {
  SUPPORTED_CURRENCIES,
  getCurrencyMeta,
  parseDecimalStringToMinor,
} from '../utils/money';

export function OnboardingScreen() {
  const { user, completeOnboarding } = useApp();
  const [currency, setCurrency] = useState(user?.default_currency ?? 'USD');
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);
  const [walletName, setWalletName] = useState(WALLET_PRESETS[0].label);
  const [balanceInput, setBalanceInput] = useState('0');
  const [saving, setSaving] = useState(false);

  const selectedPreset = WALLET_PRESETS[selectedPresetIdx];
  const currencyMeta = getCurrencyMeta(currency);

  const handleSelectPreset = (idx: number) => {
    setSelectedPresetIdx(idx);
    setWalletName(WALLET_PRESETS[idx].label);
  };

  const handleFinish = async () => {
    const trimmed = walletName.trim();
    if (!trimmed) {
      Alert.alert('Wallet Name Required', 'Please name your starting wallet.');
      return;
    }

    let initialBalanceMinor = 0;
    try {
      initialBalanceMinor = parseDecimalStringToMinor(balanceInput || '0', currency);
    } catch {
      Alert.alert('Invalid Amount', 'Please enter a valid numeric starting balance.');
      return;
    }

    setSaving(true);
    try {
      await completeOnboarding({
        name: trimmed,
        currency,
        initialBalanceMinor,
        icon: selectedPreset.icon,
        colorHex: selectedPreset.color_hex,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-between px-6 py-8"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-6">
            <View>
              <Text className="text-xs font-bold uppercase tracking-widest text-emerald-600 mb-1">
                Welcome to Monvo
              </Text>
              <Text className="text-3xl font-bold text-slate-900">
                Set up your primary wallet
              </Text>
              <Text className="text-sm text-slate-500 mt-1">
                Everything saves instantaneously to your device first. You can add more wallets later.
              </Text>
            </View>

            <View>
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                1. Base Currency
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {SUPPORTED_CURRENCIES.map((c) => {
                  const active = c.code === currency;
                  return (
                    <Pressable
                      key={c.code}
                      onPress={() => setCurrency(c.code)}
                      className={`px-3.5 py-2.5 rounded-xl border ${
                        active ? 'bg-emerald-500 border-emerald-500' : 'bg-white border-slate-200'
                      }`}
                    >
                      <Text
                        className={`font-semibold text-sm ${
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

            <View>
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                2. Wallet Type
              </Text>
              <View className="flex-row flex-wrap gap-2.5">
                {WALLET_PRESETS.map((preset, idx) => {
                  const active = idx === selectedPresetIdx;
                  return (
                    <Pressable
                      key={preset.label}
                      onPress={() => handleSelectPreset(idx)}
                      className={`flex-row items-center gap-2 px-4 py-3 rounded-2xl border ${
                        active ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-200'
                      }`}
                    >
                      <Ionicons
                        name={preset.icon as keyof typeof Ionicons.glyphMap}
                        size={18}
                        color={active ? '#FFFFFF' : preset.color_hex}
                      />
                      <Text
                        className={`font-semibold text-sm ${
                          active ? 'text-white' : 'text-slate-800'
                        }`}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="gap-4">
              <View>
                <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  3. Wallet Name
                </Text>
                <TextInput
                  value={walletName}
                  onChangeText={setWalletName}
                  placeholder="e.g. Daily Cash"
                  placeholderTextColor="#94A3B8"
                  className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 text-slate-900 text-base"
                />
              </View>

              <View>
                <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  4. Opening Balance ({currency})
                </Text>
                <View className="flex-row items-center bg-white border border-slate-200 rounded-2xl px-4">
                  <Text className="text-lg font-bold text-slate-500 mr-2">
                    {currencyMeta.symbol}
                  </Text>
                  <TextInput
                    value={balanceInput}
                    onChangeText={setBalanceInput}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor="#94A3B8"
                    className="flex-1 py-3.5 text-slate-900 text-lg font-semibold"
                  />
                </View>
              </View>
            </View>
          </View>

          <Pressable
            onPress={handleFinish}
            disabled={saving}
            className="bg-emerald-500 active:bg-emerald-600 rounded-2xl py-4 items-center mt-8 shadow-sm"
          >
            <Text className="text-white font-bold text-base">
              {saving ? 'Creating Wallet...' : 'Start Tracking'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
