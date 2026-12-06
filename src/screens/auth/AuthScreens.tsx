import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { authMessage, useAuth } from '../../lib/auth';
import { firebaseEnabled } from '../../lib/firebase';
import { Button, Field, haptic } from '../../components/ui';
import { font, useTheme, fonts } from '../../theme';

export type AuthStack = { Login: undefined; SignUp: undefined; Forgot: { email?: string } | undefined };

function Layout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.card }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: insets.top + 48, paddingBottom: 40, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 32 }}>
          <View style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: t.text, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
            <Text style={{ color: t.card, fontSize: 34, fontFamily: fonts.display, letterSpacing: -1 }}>U</Text>
          </View>
          <Text style={[font.largeTitle, { color: t.text, textAlign: 'center' }]}>{title}</Text>
          <Text style={[font.callout, { color: t.textSecondary, textAlign: 'center', marginTop: 6 }]}>{subtitle}</Text>
        </View>
        {!firebaseEnabled ? (
          <View style={{ backgroundColor: t.cardAlt, borderRadius: 12, padding: 12, marginBottom: 18, flexDirection: 'row' }}>
            <Ionicons name="phone-portrait-outline" size={18} color={t.textSecondary} style={{ marginRight: 8, marginTop: 1 }} />
            <Text style={[font.footnote, { color: t.textSecondary, flex: 1 }]}>
              Test mode: accounts and data are saved on this phone only. Add your Firebase keys (see README) to sync across devices.
            </Text>
          </View>
        ) : null}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ErrorText({ msg }: { msg: string }) {
  const t = useTheme();
  if (!msg) return null;
  return <Text style={[font.footnote, { color: t.danger, marginBottom: 12, marginLeft: 4 }]}>{msg}</Text>;
}

function LinkText({ children, onPress }: { children: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={[font.subhead, { color: t.tint, fontFamily: fonts.semibold }]}>{children}</Text>
    </Pressable>
  );
}

export function LoginScreen({ navigation }: NativeStackScreenProps<AuthStack, 'Login'>) {
  const t = useTheme();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (!email || !password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      await signIn(email, password);
      haptic('success');
    } catch (e) {
      haptic('warning');
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layout title="UltraLife" subtitle="Your day, all in one place.">
      <Field placeholder="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" value={email} onChangeText={setEmail} />
      <Field placeholder="Password" secureTextEntry autoComplete="password" textContentType="password" value={password} onChangeText={setPassword} onSubmitEditing={submit} returnKeyType="go" />
      <View style={{ alignItems: 'flex-end', marginBottom: 18, marginTop: -2 }}>
        <LinkText onPress={() => navigation.navigate('Forgot', { email })}>Forgot password?</LinkText>
      </View>
      <ErrorText msg={error} />
      <Button title="Sign In" onPress={submit} loading={busy} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 28 }}>
        <Text style={[font.subhead, { color: t.textSecondary }]}>New to UltraLife? </Text>
        <LinkText onPress={() => navigation.navigate('SignUp')}>Create account</LinkText>
      </View>
    </Layout>
  );
}

export function SignUpScreen({ navigation }: NativeStackScreenProps<AuthStack, 'SignUp'>) {
  const t = useTheme();
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (!name.trim()) return setError('Enter your name.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (password.length < 6) return setError('Use a password of at least 6 characters.');
    if (password !== confirm) return setError('Passwords don’t match.');
    setBusy(true);
    try {
      await signUp(name.trim(), email, password);
      haptic('success');
    } catch (e) {
      haptic('warning');
      setError(authMessage(e));
      setBusy(false);
    }
  };

  return (
    <Layout title="Create Account" subtitle="Plan, reflect, pray and eat well.">
      <Field placeholder="Name" autoComplete="name" textContentType="name" value={name} onChangeText={setName} />
      <Field placeholder="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" value={email} onChangeText={setEmail} />
      <Field placeholder="Password (6+ characters)" secureTextEntry textContentType="newPassword" value={password} onChangeText={setPassword} />
      <Field placeholder="Confirm password" secureTextEntry textContentType="newPassword" value={confirm} onChangeText={setConfirm} onSubmitEditing={submit} />
      <ErrorText msg={error} />
      <Button title="Create Account" onPress={submit} loading={busy} style={{ marginTop: 6 }} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 28 }}>
        <Text style={[font.subhead, { color: t.textSecondary }]}>Already have an account? </Text>
        <LinkText onPress={() => navigation.goBack()}>Sign in</LinkText>
      </View>
    </Layout>
  );
}

export function ForgotScreen({ navigation, route }: NativeStackScreenProps<AuthStack, 'Forgot'>) {
  const t = useTheme();
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    try {
      await resetPassword(email);
      setSent(true);
      haptic('success');
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layout title="Reset Password" subtitle="We’ll email you a link to choose a new password.">
      {sent ? (
        <View style={{ alignItems: 'center' }}>
          <Ionicons name="mail-open-outline" size={44} color={t.success} />
          <Text style={[font.body, { color: t.text, textAlign: 'center', marginTop: 12 }]}>
            If an account exists for {email.trim()}, a reset link is on its way. Check your inbox and spam folder.
          </Text>
          <Button title="Back to Sign In" onPress={() => navigation.navigate('Login')} style={{ marginTop: 24, alignSelf: 'stretch' }} />
        </View>
      ) : (
        <>
          <Field placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} onSubmitEditing={submit} />
          <ErrorText msg={error} />
          <Button title="Send Reset Link" onPress={submit} loading={busy} />
          <View style={{ alignItems: 'center', marginTop: 24 }}>
            <LinkText onPress={() => navigation.goBack()}>Back to Sign In</LinkText>
          </View>
        </>
      )}
    </Layout>
  );
}
