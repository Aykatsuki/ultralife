import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, Text, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { authMessage, useAuth } from '../../lib/auth';
import { firebaseEnabled } from '../../lib/firebase';
import { Button, Field, haptic } from '../../components/ui';
import { font, useTheme, fonts } from '../../theme';

export type AuthStack = { Login: undefined; SignUp: undefined; Forgot: { email?: string } | undefined };

/** Scrolls the focused field into view above the keyboard. */
const RevealContext = createContext<() => void>(() => {});

/**
 * Keyboard-aware layout. Android draws edge-to-edge, so the window no longer shrinks when the
 * keyboard opens: we add the keyboard's height as bottom padding (so everything can be scrolled
 * into view) and scroll the focused field up above the keyboard.
 */
function Layout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const [kb, setKb] = useState(0);

  const reveal = useCallback(() => {
    // wait a frame for the keyboard/padding to settle, then bring the focused field into view
    setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput?.();
      if (!input || !content.current || !scroll.current) return;
      (input as any).measureLayout(
        content.current,
        (_x: number, y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - 140), animated: true }),
        () => {},
      );
    }, Platform.OS === 'ios' ? 50 : 120);
  }, []);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => {
      setKb(e.endCoordinates.height);
      reveal();
    });
    const hide = Keyboard.addListener(hideEvt, () => {
      setKb(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [reveal]);

  return (
    <RevealContext.Provider value={reveal}>
      <View style={{ flex: 1, backgroundColor: t.card }}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={{ padding: 24, paddingTop: insets.top + 48, paddingBottom: 40 + Math.max(insets.bottom, 0) + kb, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
        >
          <View ref={content} collapsable={false}>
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
          </View>
        </ScrollView>
      </View>
    </RevealContext.Provider>
  );
}

/** A Field that scrolls itself above the keyboard when focused. */
function AuthField({ onFocus, ...props }: TextInputProps & { label?: string }) {
  const reveal = useContext(RevealContext);
  return (
    <Field
      {...props}
      onFocus={(e) => {
        onFocus?.(e);
        reveal();
      }}
    />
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
      <AuthField placeholder="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" value={email} onChangeText={setEmail} />
      <AuthField placeholder="Password" secureTextEntry autoComplete="password" textContentType="password" value={password} onChangeText={setPassword} onSubmitEditing={submit} returnKeyType="go" />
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
      <AuthField placeholder="Name" autoComplete="name" textContentType="name" value={name} onChangeText={setName} />
      <AuthField placeholder="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" value={email} onChangeText={setEmail} />
      <AuthField placeholder="Password (6+ characters)" secureTextEntry textContentType="newPassword" value={password} onChangeText={setPassword} />
      <AuthField placeholder="Confirm password" secureTextEntry textContentType="newPassword" value={confirm} onChangeText={setConfirm} onSubmitEditing={submit} />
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
          <AuthField placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} onSubmitEditing={submit} />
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
