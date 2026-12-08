import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import type { Transaction, TransactionType } from '../types/domain';
import {
  getCurrencyMeta,
  minorToInputString,
  parseDecimalStringToMinor,
} from '../utils/money';

interface QuickAddModalProps {
  visible: boolean;
  editingTransaction?: Transaction | null;
  onClose: () => void;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'BACKSPACE'],
];

function triggerLightHaptic() {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function QuickAddModal({ visible, editingTransaction, onClose }: QuickAddModalProps) {
  const { wallets, categories, selectedWalletId, addTransaction, editTransaction } = useApp();

  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amountStr, setAmountStr] = useState('0');
  const [walletId, setWalletId] = useState<string>('');
  const [targetWalletId, setTargetWalletId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [dayOffset, setDayOffset] = useState<0 | -1>(0);
  const [saving, setSaving] = useState(false);

  const activeWallet = useMemo(
    () => wallets.find((w) => w.id === walletId) ?? wallets[0],
    [wallets, walletId]
  );
  const currencyCode = activeWallet?.currency ?? 'USD';
  const currencyMeta = getCurrencyMeta(currencyCode);

  const filteredCategories = useMemo(() => {
    if (txType === 'transfer') return [];
    return categories.filter((c) => c.type === txType);
  }, [categories, txType]);

  useEffect(() => {
    if (!visible) return;

    if (editingTransaction) {
      setTxType(editingTransaction.type);
      const wallet = wallets.find((w) => w.id === editingTransaction.wallet_id) ?? wallets[0];
      setWalletId(editingTransaction.wallet_id);
      setTargetWalletId(editingTransaction.target_wallet_id);
      setCategoryId(editingTransaction.category_id);
      setAmountStr(
        minorToInputString(editingTransaction.amount_minor, wallet?.currency ?? 'USD')
      );
      setNote(editingTransaction.note ?? '');
      setShowNoteInput(Boolean(editingTransaction.note));
      setDayOffset(0);
    } else {
      const initialWallet =
        wallets.find((w) => w.id === selectedWalletId)?.id ?? wallets[0]?.id ?? '';
      setTxType('expense');
      setAmountStr('0');
      setWalletId(initialWallet);
      setTargetWalletId(wallets.find((w) => w.id !== initialWallet)?.id ?? null);
      const firstExpenseCat = categories.find((c) => c.type === 'expense');
      setCategoryId(firstExpenseCat?.id ?? null);
      setNote('');
      setShowNoteInput(false);
      setDayOffset(0);
    }
  }, [visible, editingTransaction, wallets, categories, selectedWalletId]);

  // Keep category aligned when switching between expense & income
  useEffect(() => {
    if (txType === 'transfer') {
      setCategoryId(null);
      if (!targetWalletId || targetWalletId === walletId) {
        setTargetWalletId(wallets.find((w) => w.id !== walletId)?.id ?? null);
      }
      return;
    }
    const stillValid = filteredCategories.some((c) => c.id === categoryId);
    if (!stillValid) {
      setCategoryId(filteredCategories[0]?.id ?? null);
    }
  }, [txType, filteredCategories, categoryId, walletId, targetWalletId, wallets]);

  const handleKeyPress = (key: string) => {
    triggerLightHaptic();
    if (key === 'BACKSPACE') {
      setAmountStr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '.') {
      if (currencyMeta.decimals === 0) return;
      setAmountStr((prev) => (prev.includes('.') ? prev : `${prev}.`));
      return;
    }
    setAmountStr((prev) => {
      if (prev === '0') return key;
      const dotIdx = prev.indexOf('.');
      if (dotIdx !== -1 && prev.length - dotIdx - 1 >= currencyMeta.decimals) {
        return prev;
      }
      if (prev.replace('.', '').length >= 9) return prev;
      return prev + key;
    });
  };

  const handleSave = async () => {
    if (!activeWallet) {
      Alert.alert('No Wallet', 'Please create a wallet first.');
      return;
    }
    let amountMinor = 0;
    try {
      amountMinor = parseDecimalStringToMinor(amountStr, currencyCode);
    } catch {
      Alert.alert('Invalid Amount', 'Please enter a valid number.');
      return;
    }
    if (amountMinor <= 0) {
      Alert.alert('Amount Required', 'Enter an amount greater than 0.');
      return;
    }
    if (txType === 'transfer') {
      if (!targetWalletId || targetWalletId === activeWallet.id) {
        Alert.alert('Target Wallet Needed', 'Select a different destination wallet for transfer.');
        return;
      }
    }

    const occurredDate = editingTransaction
      ? editingTransaction.occurred_at
      : new Date(Date.now() + dayOffset * 86400 * 1000).toISOString();

    setSaving(true);
    try {
      if (editingTransaction) {
        await editTransaction(editingTransaction.id, {
          walletId: activeWallet.id,
          targetWalletId: txType === 'transfer' ? targetWalletId : null,
          categoryId: txType === 'transfer' ? null : categoryId,
          amountMinor,
          type: txType,
          note: note.trim() || null,
          occurredAt: occurredDate,
        });
      } else {
        await addTransaction({
          walletId: activeWallet.id,
          targetWalletId: txType === 'transfer' ? targetWalletId : null,
          categoryId: txType === 'transfer' ? null : categoryId,
          amountMinor,
          type: txType,
          note: note.trim() || null,
          occurredAt: occurredDate,
        });
      }
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const typeAccent =
    txType === 'income'
      ? 'text-emerald-600'
      : txType === 'transfer'
        ? 'text-blue-600'
        : 'text-rose-600';

  const saveBg =
    txType === 'income'
      ? 'bg-emerald-500'
      : txType === 'transfer'
        ? 'bg-blue-600'
        : 'bg-slate-900';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/45">
        <Pressable className="flex-1" onPress={onClose} />

        <View className="bg-white rounded-t-3xl px-4 pt-3 pb-6 shadow-2xl max-h-[88%]">
          {/* Drag Handle + Header */}
          <View className="items-center mb-2">
            <View className="w-10 h-1 rounded-full bg-slate-300" />
          </View>

          {/* Segmented Control */}
          <View className="flex-row items-center justify-between gap-2 mb-3">
            <View className="flex-1 flex-row bg-slate-100 p-1 rounded-2xl">
              {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => {
                const active = txType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => {
                      triggerLightHaptic();
                      setTxType(t);
                    }}
                    className={`flex-1 py-2 rounded-xl items-center ${
                      active ? 'bg-white shadow-sm' : ''
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold capitalize ${
                        active ? 'text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {t}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={onClose}
              className="w-9 h-9 rounded-full bg-slate-100 items-center justify-center"
            >
              <Ionicons name="close" size={20} color="#475569" />
            </Pressable>
          </View>

          {/* Amount Display */}
          <View className="items-center py-2">
            <Text className={`text-4xl font-extrabold tracking-tight ${typeAccent}`}>
              {txType === 'expense' ? '-' : txType === 'income' ? '+' : ''}
              {currencyMeta.symbol}
              {amountStr}
            </Text>
          </View>

          {/* Wallet, Date & Memo Chips */}
          <View className="flex-row items-center gap-2 mb-3">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-1">
              <View className="flex-row items-center gap-2">
                {wallets.map((w) => {
                  const selected = w.id === activeWallet?.id;
                  return (
                    <Pressable
                      key={w.id}
                      onPress={() => setWalletId(w.id)}
                      className={`flex-row items-center gap-1.5 px-3 py-1.5 rounded-full border ${
                        selected
                          ? 'bg-slate-900 border-slate-900'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <Ionicons
                        name={w.icon as keyof typeof Ionicons.glyphMap}
                        size={14}
                        color={selected ? '#FFFFFF' : w.color_hex}
                      />
                      <Text
                        className={`text-xs font-semibold ${
                          selected ? 'text-white' : 'text-slate-700'
                        }`}
                      >
                        {w.name}
                      </Text>
                    </Pressable>
                  );
                })}

                {!editingTransaction && (
                  <Pressable
                    onPress={() => setDayOffset((prev) => (prev === 0 ? -1 : 0))}
                    className="flex-row items-center gap-1 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200"
                  >
                    <Ionicons name="calendar-outline" size={14} color="#475569" />
                    <Text className="text-xs font-semibold text-slate-700">
                      {dayOffset === 0 ? 'Today' : 'Yesterday'}
                    </Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => setShowNoteInput((v) => !v)}
                  className={`flex-row items-center gap-1 px-3 py-1.5 rounded-full border ${
                    showNoteInput || note
                      ? 'bg-emerald-50 border-emerald-300'
                      : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  <Ionicons name="create-outline" size={14} color="#059669" />
                  <Text className="text-xs font-semibold text-emerald-700">
                    {note ? 'Memo ✓' : 'Memo'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>

          {showNoteInput && (
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Add a note (e.g. Morning coffee)"
              placeholderTextColor="#94A3B8"
              className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 mb-3"
            />
          )}

          {/* Category Grid or Transfer Destination Selector (Thumb-reachable) */}
          {txType === 'transfer' ? (
            <View className="mb-3 bg-slate-50 rounded-2xl p-3 border border-slate-200">
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Transfer To Destination Wallet
              </Text>
              {wallets.length < 2 ? (
                <Text className="text-xs text-slate-500">
                  Add a second wallet from the Dashboard to record transfers.
                </Text>
              ) : (
                <View className="flex-row flex-wrap gap-2">
                  {wallets
                    .filter((w) => w.id !== activeWallet?.id)
                    .map((w) => {
                      const active = w.id === targetWalletId;
                      return (
                        <Pressable
                          key={w.id}
                          onPress={() => setTargetWalletId(w.id)}
                          className={`flex-row items-center gap-1.5 px-3.5 py-2 rounded-xl border ${
                            active
                              ? 'bg-blue-600 border-blue-600'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <Ionicons
                            name={w.icon as keyof typeof Ionicons.glyphMap}
                            size={16}
                            color={active ? '#FFFFFF' : w.color_hex}
                          />
                          <Text
                            className={`text-xs font-semibold ${
                              active ? 'text-white' : 'text-slate-700'
                            }`}
                          >
                            {w.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                </View>
              )}
            </View>
          ) : (
            <ScrollView
              className="max-h-36 mb-3"
              showsVerticalScrollIndicator={false}
            >
              <View className="flex-row flex-wrap justify-between gap-y-2">
                {filteredCategories.map((cat) => {
                  const selected = cat.id === categoryId;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => {
                        triggerLightHaptic();
                        setCategoryId(cat.id);
                      }}
                      className={`w-[23.5%] items-center py-2 px-1 rounded-2xl border ${
                        selected
                          ? 'bg-emerald-50 border-emerald-500'
                          : 'bg-slate-50 border-transparent'
                      }`}
                    >
                      <View
                        className="w-8 h-8 rounded-full items-center justify-center mb-1"
                        style={{ backgroundColor: `${cat.color_hex}20` }}
                      >
                        <Ionicons
                          name={cat.icon as keyof typeof Ionicons.glyphMap}
                          size={16}
                          color={cat.color_hex}
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        className={`text-[11px] font-medium ${
                          selected ? 'text-emerald-800 font-bold' : 'text-slate-600'
                        }`}
                      >
                        {cat.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          )}

          {/* Custom Integrated Numeric Keypad anchored in bottom third */}
          <View className="gap-2">
            {KEYPAD_ROWS.map((row, rIdx) => (
              <View key={rIdx} className="flex-row gap-2">
                {row.map((key) => {
                  const isBackspace = key === 'BACKSPACE';
                  return (
                    <Pressable
                      key={key}
                      onPress={() => handleKeyPress(key)}
                      className="flex-1 h-12 rounded-2xl bg-slate-100 active:bg-slate-200 items-center justify-center"
                    >
                      {isBackspace ? (
                        <Ionicons name="backspace-outline" size={22} color="#0F172A" />
                      ) : (
                        <Text className="text-xl font-bold text-slate-900">{key}</Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}

            <Pressable
              onPress={handleSave}
              disabled={saving}
              className={`${saveBg} active:opacity-90 rounded-2xl py-3.5 items-center justify-center mt-1`}
            >
              <Text className="text-white font-bold text-base">
                {saving
                  ? 'Saving...'
                  : editingTransaction
                    ? 'Update Transaction'
                    : `Save ${txType.charAt(0).toUpperCase() + txType.slice(1)}`}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
