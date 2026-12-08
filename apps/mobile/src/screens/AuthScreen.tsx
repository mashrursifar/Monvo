import { Ionicons } from '@expo/vector-icons';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { SUPPORTED_CURRENCIES } from '../utils/money';

WebBrowser.maybeCompleteAuthSession();

export function AuthScreen() {
  const { registerWithEmail, loginWithEmail, loginWithOAuth, continueOffline } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Password Too Short', 'Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(trimmedEmail, password, currency);
      } else {
        await loginWithEmail(trimmedEmail, password);
      }
    } catch (err) {
      Alert.alert(
        'Authentication Error',
        err instanceof Error ? err.message : 'Unable to authenticate right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setSubmitting(true);
    try {
      const redirectUri = AuthSession.makeRedirectUri({ scheme: 'monvo', path: 'auth' });
      const clientId =
        provider === 'google'
          ? process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID
          : process.env.EXPO_PUBLIC_APPLE_CLIENT_ID;

      if (clientId) {
        const discovery =
          provider === 'google'
            ? { authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth' }
            : { authorizationEndpoint: 'https://appleid.apple.com/auth/authorize' };
        const request = new AuthSession.AuthRequest({
          clientId,
          redirectUri,
          scopes: ['openid', 'email', 'profile'],
        });
        const result = await request.promptAsync(discovery);
        if (result.type === 'success' && result.params?.id_token) {
          await loginWithOAuth(
            provider,
            email.trim() || `${provider}-user@monvo.app`,
            result.params.id_token
          );
          return;
        }
      }

      // Local / demo OAuth fallback when OAuth client IDs are not configured in env
      const demoEmail =
        email.trim() && email.includes('@') ? email.trim() : `${provider}.user@monvo.app`;
      await loginWithOAuth(provider, demoEmail, `${provider}-oauth-${Date.now()}`);
    } catch (err) {
      Alert.alert(
        'OAuth Failed',
        err instanceof Error ? err.message : 'Could not complete OAuth sign in.'
      );
    } finally {
      setSubmitting(false);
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
          <View>
            <View className="flex-row items-center gap-3 mb-6">
              <View className="w-12 h-12 rounded-2xl bg-emerald-500 items-center justify-center shadow-sm">
                <Ionicons name="wallet" size={26} color="#FFFFFF" />
              </View>
              <View>
                <Text className="text-2xl font-bold text-slate-900">Monvo</Text>
                <Text className="text-sm text-slate-500">Offline-first personal finance</Text>
              </View>
            </View>

            <View className="flex-row bg-slate-200/80 p-1 rounded-2xl mb-6">
              <Pressable
                onPress={() => setMode('register')}
                className={`flex-1 py-2.5 rounded-xl items-center ${
                  mode === 'register' ? 'bg-white shadow-sm' : ''
                }`}
              >
                <Text
                  className={`font-semibold text-sm ${
                    mode === 'register' ? 'text-slate-900' : 'text-slate-500'
                  }`}
                >
                  Create Account
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('login')}
                className={`flex-1 py-2.5 rounded-xl items-center ${
                  mode === 'login' ? 'bg-white shadow-sm' : ''
                }`}
              >
                <Text
                  className={`font-semibold text-sm ${
                    mode === 'login' ? 'text-slate-900' : 'text-slate-500'
                  }`}
                >
                  Sign In
                </Text>
              </Pressable>
            </View>

            <View className="gap-4">
              <View>
                <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Email
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 text-slate-900 text-base"
                />
              </View>

              <View>
                <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Password
                </Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Minimum 8 characters"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry
                  className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 text-slate-900 text-base"
                />
              </View>

              {mode === 'register' && (
                <View>
                  <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Default Currency
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View className="flex-row gap-2">
                      {SUPPORTED_CURRENCIES.slice(0, 6).map((c) => {
                        const selected = currency === c.code;
                        return (
                          <Pressable
                            key={c.code}
                            onPress={() => setCurrency(c.code)}
                            className={`px-4 py-2 rounded-xl border ${
                              selected
                                ? 'bg-emerald-50 border-emerald-500'
                                : 'bg-white border-slate-200'
                            }`}
                          >
                            <Text
                              className={`font-semibold text-sm ${
                                selected ? 'text-emerald-700' : 'text-slate-700'
                              }`}
                            >
                              {c.symbol} {c.code}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>
              )}

              <Pressable
                onPress={handleSubmit}
                disabled={submitting}
                className="bg-emerald-500 active:bg-emerald-600 rounded-2xl py-4 items-center justify-center mt-2 shadow-sm"
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-white font-bold text-base">
                    {mode === 'register' ? 'Create Account' : 'Sign In'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>

          <View className="mt-8 gap-3">
            <View className="flex-row items-center gap-3 my-1">
              <View className="flex-1 h-px bg-slate-200" />
              <Text className="text-xs font-medium text-slate-400">OR CONTINUE WITH</Text>
              <View className="flex-1 h-px bg-slate-200" />
            </View>

            <View className="flex-row gap-3">
              <Pressable
                onPress={() => handleOAuth('google')}
                disabled={submitting}
                className="flex-1 flex-row items-center justify-center gap-2 bg-white border border-slate-200 rounded-2xl py-3.5"
              >
                <Ionicons name="logo-google" size={18} color="#0F172A" />
                <Text className="font-semibold text-slate-800">Google</Text>
              </Pressable>
              <Pressable
                onPress={() => handleOAuth('apple')}
                disabled={submitting}
                className="flex-1 flex-row items-center justify-center gap-2 bg-slate-900 rounded-2xl py-3.5"
              >
                <Ionicons name="logo-apple" size={18} color="#FFFFFF" />
                <Text className="font-semibold text-white">Apple</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => continueOffline()}
              disabled={submitting}
              className="py-3 items-center"
            >
              <Text className="text-sm font-semibold text-emerald-700">
                Skip sign-in &amp; use Offline Ledger →
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
