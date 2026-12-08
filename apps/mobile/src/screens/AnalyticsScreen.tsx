import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BarChart, PieChart } from 'react-native-gifted-charts';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import type { MonthlyBreakdown } from '../types/domain';
import { formatMonthLabel, getMonthKey, shiftMonthKey } from '../utils/grouping';
import { formatMinorCurrency, getCurrencyMeta } from '../utils/money';

export function AnalyticsScreen() {
  const { user, wallets, transactions, getMonthSummary } = useApp();
  const [monthKey, setMonthKey] = useState(getMonthKey());
  const [summary, setSummary] = useState<MonthlyBreakdown>({
    month: getMonthKey(),
    total_income_minor: 0,
    total_expense_minor: 0,
    net_flow_minor: 0,
    categories: [],
    daily_series: [],
  });

  const currency = user?.default_currency ?? wallets[0]?.currency ?? 'USD';
  const factor = 10 ** getCurrencyMeta(currency).decimals;

  useEffect(() => {
    let active = true;
    void getMonthSummary(monthKey).then((data) => {
      if (active) setSummary(data);
    });
    return () => {
      active = false;
    };
  }, [monthKey, transactions, getMonthSummary]);

  const pieData = summary.categories.map((cat) => ({
    value: cat.total_minor,
    color: cat.color_hex,
    text: `${Math.round(cat.percentage)}%`,
  }));

  const barData = summary.daily_series.flatMap((week) => [
    {
      value: week.income_minor / factor,
      label: week.label,
      frontColor: '#10B981',
      spacing: 4,
    },
    {
      value: week.expense_minor / factor,
      frontColor: '#F43F5E',
      spacing: 16,
    },
  ]);

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        {/* Header + Month Selector */}
        <View className="flex-row items-center justify-between mb-4">
          <Text className="text-2xl font-extrabold text-slate-900">Analytics</Text>
          <View className="flex-row items-center bg-white border border-slate-200 rounded-2xl px-2 py-1.5 gap-2">
            <Pressable
              onPress={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              className="p-1"
            >
              <Ionicons name="chevron-back" size={18} color="#0F172A" />
            </Pressable>
            <Text className="text-xs font-bold text-slate-800 min-w-[105px] text-center">
              {formatMonthLabel(monthKey)}
            </Text>
            <Pressable
              onPress={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              className="p-1"
            >
              <Ionicons name="chevron-forward" size={18} color="#0F172A" />
            </Pressable>
          </View>
        </View>

        {/* Net Flow Totals (Transfers strictly excluded) */}
        <View className="bg-white rounded-3xl p-4 border border-slate-100 mb-4">
          <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Monthly Net Flow
          </Text>
          <Text
            className={`text-3xl font-extrabold mb-4 ${
              summary.net_flow_minor >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatMinorCurrency(summary.net_flow_minor, currency, { signed: true })}
          </Text>

          <View className="flex-row gap-3">
            <View className="flex-1 bg-emerald-50 rounded-2xl p-3">
              <Text className="text-[11px] font-semibold text-emerald-700">Income</Text>
              <Text className="text-base font-extrabold text-emerald-800 mt-0.5">
                {formatMinorCurrency(summary.total_income_minor, currency)}
              </Text>
            </View>
            <View className="flex-1 bg-rose-50 rounded-2xl p-3">
              <Text className="text-[11px] font-semibold text-rose-700">Expenses</Text>
              <Text className="text-base font-extrabold text-rose-800 mt-0.5">
                {formatMinorCurrency(summary.total_expense_minor, currency)}
              </Text>
            </View>
          </View>
        </View>

        {/* Category Donut Chart */}
        <View className="bg-white rounded-3xl p-4 border border-slate-100 mb-4">
          <Text className="text-base font-bold text-slate-900 mb-3">
            Spending by Category
          </Text>

          {pieData.length === 0 ? (
            <View className="py-8 items-center">
              <Text className="text-sm text-slate-400">
                No expenses recorded for {formatMonthLabel(monthKey)}.
              </Text>
            </View>
          ) : (
            <>
              <View className="items-center my-2">
                <PieChart
                  data={pieData}
                  donut
                  radius={92}
                  innerRadius={58}
                  innerCircleColor="#FFFFFF"
                  centerLabelComponent={() => (
                    <View className="items-center">
                      <Text className="text-[11px] font-semibold text-slate-400">Spent</Text>
                      <Text className="text-sm font-extrabold text-slate-900">
                        {formatMinorCurrency(summary.total_expense_minor, currency)}
                      </Text>
                    </View>
                  )}
                />
              </View>

              <View className="mt-4 gap-2.5">
                {summary.categories.map((cat) => (
                  <View
                    key={cat.category_id ?? cat.name}
                    className="flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center gap-2.5 flex-1">
                      <View
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: cat.color_hex }}
                      />
                      <Text className="text-sm font-semibold text-slate-800" numberOfLines={1}>
                        {cat.name}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-3">
                      <Text className="text-xs font-semibold text-slate-400">
                        {cat.percentage}%
                      </Text>
                      <Text className="text-sm font-bold text-slate-900 min-w-[78px] text-right">
                        {formatMinorCurrency(cat.total_minor, currency)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>

        {/* Cash-Flow Bar Chart */}
        <View className="bg-white rounded-3xl p-4 border border-slate-100">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-slate-900">Weekly Cash Flow</Text>
            <View className="flex-row items-center gap-3">
              <View className="flex-row items-center gap-1">
                <View className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                <Text className="text-[11px] text-slate-500 font-medium">In</Text>
              </View>
              <View className="flex-row items-center gap-1">
                <View className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                <Text className="text-[11px] text-slate-500 font-medium">Out</Text>
              </View>
            </View>
          </View>

          {summary.total_income_minor === 0 && summary.total_expense_minor === 0 ? (
            <View className="py-6 items-center">
              <Text className="text-sm text-slate-400">No cash flow data this month.</Text>
            </View>
          ) : (
            <View className="items-center overflow-hidden">
              <BarChart
                data={barData}
                barWidth={14}
                roundedTop
                hideRules
                xAxisThickness={1}
                xAxisColor="#E2E8F0"
                yAxisThickness={0}
                yAxisTextStyle={{ color: '#94A3B8', fontSize: 10 }}
                xAxisLabelTextStyle={{ color: '#64748B', fontSize: 11 }}
                noOfSections={4}
                height={150}
              />
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
