import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { WALLET_PRESETS } from '../db/defaults';
import { getCurrencyMeta, parseDecimalStringToMinor } from '../utils/money';

interface AddWalletModalProps {
  visible: boolean;
  onClose: () => void;
}

export function AddWalletModal({ visible, onClose }: AddWalletModalProps) {
  const { user, createNewWallet } = useApp();
  const [presetIdx, setPresetIdx] = useState(1);
  const [name, setName] = useState('Bank Account');
  const [balanceStr, setBalanceStr] = useState('0');
  const [saving, setSaving] = useState(false);

  const currency = user?.default_currency ?? 'USD';
  const currencyMeta = getCurrencyMeta(currency);
  const preset = WALLET_PRESETS[presetIdx];

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Wallet Name', 'Please enter a wallet name.');
      return;
    }
    let initialBalanceMinor = 0;
    try {
      initialBalanceMinor = parseDecimalStringToMinor(balanceStr || '0', currency);
    } catch {
      Alert.alert('Invalid Amount', 'Please enter a valid opening balance.');
      return;
    }
    setSaving(true);
    try {
      await createNewWallet({
        name: trimmed,
        currency,
        initialBalanceMinor,
        icon: preset.icon,
        colorHex: preset.color_hex,
      });
      setBalanceStr('0');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/45">
        <Pressable className="flex-1" onPress={onClose} />
        <View className="bg-white rounded-t-3xl p-6 gap-4">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold text-slate-900">New Wallet</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748B" />
            </Pressable>
          </View>

          <View className="flex-row flex-wrap gap-2">
            {WALLET_PRESETS.map((p, idx) => {
              const active = idx === presetIdx;
              return (
                <Pressable
                  key={p.label}
                  onPress={() => {
                    setPresetIdx(idx);
                    setName(p.label);
                  }}
                  className={`flex-row items-center gap-1.5 px-3 py-2 rounded-xl border ${
                    active ? 'bg-slate-900 border-slate-900' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <Ionicons
                    name={p.icon as keyof typeof Ionicons.glyphMap}
                    size={16}
                    color={active ? '#FFFFFF' : p.color_hex}
                  />
                  <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-700'}`}>
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Wallet name"
            className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-900"
          />

          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-4">
            <Text className="text-base font-bold text-slate-500 mr-2">{currencyMeta.symbol}</Text>
            <TextInput
              value={balanceStr}
              onChangeText={setBalanceStr}
              keyboardType="decimal-pad"
              placeholder="Opening balance"
              className="flex-1 py-3 text-slate-900 font-semibold"
            />
          </View>

          <Pressable
            onPress={handleCreate}
            disabled={saving}
            className="bg-emerald-500 rounded-2xl py-3.5 items-center mt-1"
          >
            <Text className="text-white font-bold text-base">
              {saving ? 'Adding...' : 'Create Wallet'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
