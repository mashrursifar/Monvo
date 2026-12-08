import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  SectionList,
  Text,
  View,
} from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddWalletModal } from '../components/AddWalletModal';
import { useApp } from '../context/AppContext';
import type { Transaction } from '../types/domain';
import { groupTransactionsByDate } from '../utils/grouping';
import { formatMinorCurrency } from '../utils/money';

interface DashboardScreenProps {
  onOpenEdit: (tx: Transaction) => void;
  onOpenQuickAdd: () => void;
}

export function DashboardScreen({ onOpenEdit, onOpenQuickAdd }: DashboardScreenProps) {
  const {
    user,
    wallets,
    transactions,
    selectedWalletId,
    setSelectedWalletId,
    pendingSyncCount,
    isOnline,
    deleteTransaction,
    undoDeleteTransaction,
  } = useApp();

  const [showAddWallet, setShowAddWallet] = useState(false);
  const [lastDeletedId, setLastDeletedId] = useState<string | null>(null);

  const defaultCurrency = user?.default_currency ?? wallets[0]?.currency ?? 'USD';

  const netWorthMinor = useMemo(() => {
    if (selectedWalletId) {
      return wallets.find((w) => w.id === selectedWalletId)?.balance_minor ?? 0;
    }
    return wallets.reduce((acc, w) => acc + w.balance_minor, 0);
  }, [wallets, selectedWalletId]);

  const visibleTransactions = useMemo(() => {
    if (!selectedWalletId) return transactions;
    return transactions.filter(
      (t) => t.wallet_id === selectedWalletId || t.target_wallet_id === selectedWalletId
    );
  }, [transactions, selectedWalletId]);

  const sections = useMemo(() => {
    return groupTransactionsByDate(visibleTransactions).map((g) => ({
      title: g.label,
      netMinor: g.netMinor,
      data: g.items,
    }));
  }, [visibleTransactions]);

  const handleDelete = async (tx: Transaction) => {
    await deleteTransaction(tx.id);
    setLastDeletedId(tx.id);
  };

  const handleUndo = async () => {
    if (!lastDeletedId) return;
    const id = lastDeletedId;
    setLastDeletedId(null);
    await undoDeleteTransaction(id);
  };

  const renderRightActions = (tx: Transaction) => (
    <View className="flex-row items-center gap-1.5 pl-2">
      <Pressable
        onPress={() => onOpenEdit(tx)}
        className="bg-slate-800 justify-center items-center px-4 h-full rounded-2xl"
      >
        <Ionicons name="pencil" size={18} color="#FFFFFF" />
        <Text className="text-[11px] font-semibold text-white mt-0.5">Edit</Text>
      </Pressable>
      <Pressable
        onPress={() => void handleDelete(tx)}
        className="bg-rose-500 justify-center items-center px-4 h-full rounded-2xl"
      >
        <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
        <Text className="text-[11px] font-semibold text-white mt-0.5">Delete</Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      {/* Top Net Worth Header */}
      <View className="px-5 pt-3 pb-4 bg-white border-b border-slate-100">
        <View className="flex-row items-center justify-between mb-1">
          <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {selectedWalletId
              ? wallets.find((w) => w.id === selectedWalletId)?.name ?? 'Wallet Balance'
              : 'Total Net Worth'}
          </Text>
          <View className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100">
            <View
              className={`w-2 h-2 rounded-full ${
                !isOnline
                  ? 'bg-amber-500'
                  : pendingSyncCount > 0
                    ? 'bg-blue-500'
                    : 'bg-emerald-500'
              }`}
            />
            <Text className="text-[11px] font-semibold text-slate-600">
              {!isOnline
                ? 'Offline'
                : pendingSyncCount > 0
                  ? `${pendingSyncCount} pending`
                  : 'Synced'}
            </Text>
          </View>
        </View>

        <Text className="text-3xl font-extrabold text-slate-900 tracking-tight mb-4">
          {formatMinorCurrency(netWorthMinor, defaultCurrency)}
        </Text>

        {/* Wallet Balance Carousel */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-2.5 pr-2">
            <Pressable
              onPress={() => setSelectedWalletId(null)}
              className={`px-4 py-3 rounded-2xl border min-w-[110px] justify-between ${
                selectedWalletId === null
                  ? 'bg-slate-900 border-slate-900'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  selectedWalletId === null ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                All Wallets
              </Text>
              <Text
                className={`text-sm font-bold mt-1 ${
                  selectedWalletId === null ? 'text-white' : 'text-slate-900'
                }`}
              >
                {wallets.length} active
              </Text>
            </Pressable>

            {wallets.map((w) => {
              const selected = selectedWalletId === w.id;
              return (
                <Pressable
                  key={w.id}
                  onPress={() => setSelectedWalletId(selected ? null : w.id)}
                  className={`px-4 py-3 rounded-2xl border min-w-[145px] ${
                    selected
                      ? 'bg-emerald-500 border-emerald-500'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <View className="flex-row items-center gap-1.5 mb-1">
                    <Ionicons
                      name={w.icon as keyof typeof Ionicons.glyphMap}
                      size={14}
                      color={selected ? '#FFFFFF' : w.color_hex}
                    />
                    <Text
                      numberOfLines={1}
                      className={`text-xs font-semibold ${
                        selected ? 'text-emerald-50' : 'text-slate-500'
                      }`}
                    >
                      {w.name}
                    </Text>
                  </View>
                  <Text
                    className={`text-base font-bold ${
                      selected ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {formatMinorCurrency(w.balance_minor, w.currency)}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              onPress={() => setShowAddWallet(true)}
              className="px-4 py-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 items-center justify-center min-w-[110px]"
            >
              <Ionicons name="add-circle-outline" size={18} color="#10B981" />
              <Text className="text-xs font-semibold text-emerald-700 mt-0.5">Add Wallet</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>

      {/* Date-grouped Transaction Feed */}
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110, paddingTop: 12 }}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View className="flex-row items-center justify-between pt-3 pb-1.5 px-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {section.title}
            </Text>
            <Text
              className={`text-xs font-bold ${
                section.netMinor > 0
                  ? 'text-emerald-600'
                  : section.netMinor < 0
                    ? 'text-slate-600'
                    : 'text-slate-400'
              }`}
            >
              {formatMinorCurrency(section.netMinor, defaultCurrency, { signed: true })}
            </Text>
          </View>
        )}
        renderItem={({ item }) => {
          const isTransfer = item.type === 'transfer';
          const isIncome = item.type === 'income';
          const iconName = isTransfer
            ? 'swap-horizontal'
            : (item.category_icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline';
          const iconColor = isTransfer ? '#3B82F6' : item.category_color || '#64748B';
          const title = isTransfer
            ? `Transfer → ${item.target_wallet_name ?? 'Wallet'}`
            : item.category_name ?? (isIncome ? 'Income' : 'Expense');
          const subtitle = [item.wallet_name, item.note].filter(Boolean).join(' • ');
          const displayAmount = isTransfer
            ? formatMinorCurrency(item.amount_minor, item.wallet_currency ?? defaultCurrency)
            : formatMinorCurrency(
                isIncome ? item.amount_minor : -item.amount_minor,
                item.wallet_currency ?? defaultCurrency,
                { signed: true }
              );

          return (
            <View className="mb-2">
              <Swipeable renderRightActions={() => renderRightActions(item)} overshootRight={false}>
                <Pressable
                  onPress={() => onOpenEdit(item)}
                  className="flex-row items-center bg-white rounded-2xl p-3.5 border border-slate-100"
                >
                  <View
                    className="w-10 h-10 rounded-xl items-center justify-center mr-3"
                    style={{ backgroundColor: `${iconColor}18` }}
                  >
                    <Ionicons name={iconName} size={20} color={iconColor} />
                  </View>
                  <View className="flex-1 mr-2">
                    <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                      {title}
                    </Text>
                    <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={1}>
                      {subtitle || 'Tap to edit • Swipe to delete'}
                    </Text>
                  </View>
                  <Text
                    className={`text-sm font-extrabold ${
                      isIncome
                        ? 'text-emerald-600'
                        : isTransfer
                          ? 'text-blue-600'
                          : 'text-slate-900'
                    }`}
                  >
                    {displayAmount}
                  </Text>
                </Pressable>
              </Swipeable>
            </View>
          );
        }}
        ListEmptyComponent={
          <View className="items-center justify-center py-16 px-6">
            <View className="w-16 h-16 rounded-3xl bg-emerald-50 items-center justify-center mb-4">
              <Ionicons name="receipt-outline" size={30} color="#10B981" />
            </View>
            <Text className="text-base font-bold text-slate-900 mb-1">No transactions yet</Text>
            <Text className="text-sm text-slate-500 text-center mb-5">
              Tap the center + button below to log your first expense or income in under 5 seconds.
            </Text>
            <Pressable
              onPress={onOpenQuickAdd}
              className="bg-emerald-500 px-5 py-3 rounded-2xl"
            >
              <Text className="text-white font-bold text-sm">Log First Transaction</Text>
            </Pressable>
          </View>
        }
      />

      {/* Undo Delete Banner */}
      {lastDeletedId && (
        <View className="absolute bottom-24 left-4 right-4 bg-slate-900 rounded-2xl px-4 py-3 flex-row items-center justify-between shadow-lg">
          <Text className="text-white text-xs font-medium">Transaction deleted</Text>
          <View className="flex-row items-center gap-4">
            <Pressable onPress={() => void handleUndo()}>
              <Text className="text-emerald-400 font-bold text-xs">UNDO</Text>
            </Pressable>
            <Pressable onPress={() => setLastDeletedId(null)}>
              <Ionicons name="close" size={16} color="#94A3B8" />
            </Pressable>
          </View>
        </View>
      )}

      <AddWalletModal visible={showAddWallet} onClose={() => setShowAddWallet(false)} />
    </SafeAreaView>
  );
}
