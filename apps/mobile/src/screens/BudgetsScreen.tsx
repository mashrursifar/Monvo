import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import type { BudgetPeriod } from '../types/domain';
import { formatMinorCurrency, getCurrencyMeta, parseDecimalStringToMinor } from '../utils/money';

export function BudgetsScreen() {
  const { user, budgets, categories, createNewBudget } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [period, setPeriod] = useState<BudgetPeriod>('monthly');
  const [limitStr, setLimitStr] = useState('500');

  const currency = user?.default_currency ?? 'USD';
  const currencyMeta = getCurrencyMeta(currency);
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const handleSave = async () => {
    let limitMinor = 0;
    try {
      limitMinor = parseDecimalStringToMinor(limitStr, currency);
    } catch {
      Alert.alert('Invalid Limit', 'Enter a valid numeric spending limit.');
      return;
    }
    if (limitMinor <= 0) {
      Alert.alert('Limit Required', 'Spending limit must be greater than 0.');
      return;
    }
    await createNewBudget({
      categoryId: selectedCategoryId,
      limitMinor,
      period,
    });
    setShowModal(false);
    setLimitStr('500');
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        <View className="flex-row items-center justify-between mb-4">
          <View>
            <Text className="text-2xl font-extrabold text-slate-900">Budgets</Text>
            <Text className="text-xs text-slate-500">Weekly &amp; monthly spending limits</Text>
          </View>
          <Pressable
            onPress={() => setShowModal(true)}
            className="flex-row items-center gap-1.5 bg-slate-900 px-3.5 py-2 rounded-2xl"
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white">New Budget</Text>
          </Pressable>
        </View>

        {budgets.length === 0 ? (
          <View className="bg-white rounded-3xl p-8 items-center border border-slate-100 mt-4">
            <Ionicons name="pie-chart-outline" size={34} color="#10B981" />
            <Text className="text-base font-bold text-slate-900 mt-3 mb-1">
              No budgets configured
            </Text>
            <Text className="text-xs text-slate-500 text-center mb-4">
              Set a monthly or weekly cap per category to get instant threshold feedback.
            </Text>
            <Pressable
              onPress={() => setShowModal(true)}
              className="bg-emerald-500 px-5 py-2.5 rounded-2xl"
            >
              <Text className="text-white font-bold text-xs">Create First Budget</Text>
            </Pressable>
          </View>
        ) : (
          <View className="gap-3">
            {budgets.map((b) => {
              const pct = Math.min(100, Math.round((b.spent_minor * 100) / b.limit_minor));
              const rawPct = Math.round((b.spent_minor * 100) / b.limit_minor);
              const barColor =
                rawPct >= 100 ? '#EF4444' : rawPct >= 80 ? '#F59E0B' : '#10B981';
              const statusText =
                rawPct >= 100 ? 'Over limit' : rawPct >= 80 ? 'Approaching limit' : 'On track';

              return (
                <View
                  key={b.id}
                  className="bg-white rounded-3xl p-4 border border-slate-100"
                >
                  <View className="flex-row items-center justify-between mb-2">
                    <View className="flex-row items-center gap-2">
                      <View
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: b.category_color ?? '#10B981' }}
                      />
                      <Text className="text-sm font-bold text-slate-900">
                        {b.category_name ?? 'All Expenses'}
                      </Text>
                    </View>
                    <Text className="text-xs font-semibold capitalize text-slate-400">
                      {b.period}
                    </Text>
                  </View>

                  <View className="h-2.5 bg-slate-100 rounded-full overflow-hidden mb-2">
                    <View
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: barColor }}
                    />
                  </View>

                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-semibold text-slate-600">
                      {formatMinorCurrency(b.spent_minor, currency)} of{' '}
                      {formatMinorCurrency(b.limit_minor, currency)}
                    </Text>
                    <Text className="text-xs font-bold" style={{ color: barColor }}>
                      {rawPct}% • {statusText}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
        <View className="flex-1 justify-end bg-black/45">
          <Pressable className="flex-1" onPress={() => setShowModal(false)} />
          <View className="bg-white rounded-t-3xl p-6 gap-4">
            <Text className="text-lg font-bold text-slate-900">Create Budget</Text>

            <View className="flex-row gap-2">
              {(['weekly', 'monthly'] as BudgetPeriod[]).map((p) => (
                <Pressable
                  key={p}
                  onPress={() => setPeriod(p)}
                  className={`flex-1 py-2.5 rounded-xl items-center border ${
                    period === p
                      ? 'bg-slate-900 border-slate-900'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold capitalize ${
                      period === p ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    {p}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                <Pressable
                  onPress={() => setSelectedCategoryId(null)}
                  className={`px-3.5 py-2 rounded-xl border ${
                    selectedCategoryId === null
                      ? 'bg-emerald-500 border-emerald-500'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      selectedCategoryId === null ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    All Expenses
                  </Text>
                </Pressable>
                {expenseCategories.map((c) => {
                  const active = selectedCategoryId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setSelectedCategoryId(c.id)}
                      className={`px-3.5 py-2 rounded-xl border ${
                        active
                          ? 'bg-emerald-500 border-emerald-500'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          active ? 'text-white' : 'text-slate-700'
                        }`}
                      >
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-4">
              <Text className="text-base font-bold text-slate-500 mr-2">{currencyMeta.symbol}</Text>
              <TextInput
                value={limitStr}
                onChangeText={setLimitStr}
                keyboardType="decimal-pad"
                className="flex-1 py-3 text-slate-900 font-bold text-base"
              />
            </View>

            <Pressable
              onPress={() => void handleSave()}
              className="bg-emerald-500 rounded-2xl py-3.5 items-center"
            >
              <Text className="text-white font-bold text-base">Save Budget</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
