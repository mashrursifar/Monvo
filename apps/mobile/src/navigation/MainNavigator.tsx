import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { QuickAddModal } from '../components/QuickAddModal';
import { AnalyticsScreen } from '../screens/AnalyticsScreen';
import { BudgetsScreen } from '../screens/BudgetsScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import type { Transaction } from '../types/domain';

const Tab = createBottomTabNavigator();

function EmptyScreen() {
  return null;
}

export function MainNavigator() {
  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const openNewTransaction = () => {
    setEditingTx(null);
    setQuickAddVisible(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setQuickAddVisible(true);
  };

  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false,
          tabBarStyle: {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: 74,
            backgroundColor: '#FFFFFF',
            borderTopWidth: 1,
            borderTopColor: '#F1F5F9',
            paddingBottom: 10,
            paddingTop: 6,
            elevation: 8,
          },
        }}
      >
        <Tab.Screen
          name="Home"
          options={{
            tabBarIcon: ({ focused }) => (
              <View className="items-center justify-center">
                <Ionicons
                  name={focused ? 'home' : 'home-outline'}
                  size={22}
                  color={focused ? '#10B981' : '#64748B'}
                />
                <Text
                  className={`text-[10px] font-semibold mt-0.5 ${
                    focused ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  Home
                </Text>
              </View>
            ),
          }}
        >
          {() => (
            <DashboardScreen
              onOpenEdit={openEditTransaction}
              onOpenQuickAdd={openNewTransaction}
            />
          )}
        </Tab.Screen>

        <Tab.Screen
          name="Budgets"
          component={BudgetsScreen}
          options={{
            tabBarIcon: ({ focused }) => (
              <View className="items-center justify-center">
                <Ionicons
                  name={focused ? 'pie-chart' : 'pie-chart-outline'}
                  size={22}
                  color={focused ? '#10B981' : '#64748B'}
                />
                <Text
                  className={`text-[10px] font-semibold mt-0.5 ${
                    focused ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  Budgets
                </Text>
              </View>
            ),
          }}
        />

        <Tab.Screen
          name="QuickAddTrigger"
          component={EmptyScreen}
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              openNewTransaction();
            },
          }}
          options={{
            tabBarButton: () => (
              <View className="items-center justify-center -mt-6 px-2">
                <Pressable
                  onPress={openNewTransaction}
                  accessibilityLabel="Add Transaction"
                  className="w-16 h-16 rounded-full bg-emerald-500 active:bg-emerald-600 items-center justify-center shadow-lg border-4 border-white"
                >
                  <Ionicons name="add" size={32} color="#FFFFFF" />
                </Pressable>
              </View>
            ),
          }}
        />

        <Tab.Screen
          name="Analytics"
          component={AnalyticsScreen}
          options={{
            tabBarIcon: ({ focused }) => (
              <View className="items-center justify-center">
                <Ionicons
                  name={focused ? 'bar-chart' : 'bar-chart-outline'}
                  size={22}
                  color={focused ? '#10B981' : '#64748B'}
                />
                <Text
                  className={`text-[10px] font-semibold mt-0.5 ${
                    focused ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  Analytics
                </Text>
              </View>
            ),
          }}
        />

        <Tab.Screen
          name="Settings"
          component={SettingsScreen}
          options={{
            tabBarIcon: ({ focused }) => (
              <View className="items-center justify-center">
                <Ionicons
                  name={focused ? 'settings' : 'settings-outline'}
                  size={22}
                  color={focused ? '#10B981' : '#64748B'}
                />
                <Text
                  className={`text-[10px] font-semibold mt-0.5 ${
                    focused ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  Settings
                </Text>
              </View>
            ),
          }}
        />
      </Tab.Navigator>

      <QuickAddModal
        visible={quickAddVisible}
        editingTransaction={editingTx}
        onClose={() => {
          setQuickAddVisible(false);
          setEditingTx(null);
        }}
      />
    </NavigationContainer>
  );
}
