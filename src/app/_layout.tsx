import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
} from '@expo-google-fonts/jetbrains-mono';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { router, usePathname } from 'expo-router';
import { Tabs, TabList, TabSlot, TabTrigger } from 'expo-router/ui';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { FloatingDock } from '@/components/farmcrew/floating-dock';
import { PodPairingSheet } from '@/components/farmcrew/pod-pairing-sheet';
import { QuickActionSheet } from '@/components/farmcrew/quick-action-sheet';
import { FarmCrewProvider, useFarmCrew } from '@/store/farmcrew-store';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts([
    {
      fontFamily: 'PlusJakartaSans',
      fontDefinitions: [
        { path: PlusJakartaSans_400Regular, weight: 400, style: 'normal' },
        { path: PlusJakartaSans_500Medium, weight: 500, style: 'normal' },
        { path: PlusJakartaSans_600SemiBold, weight: 600, style: 'normal' },
      ],
    },
    {
      fontFamily: 'JetBrainsMono',
      fontDefinitions: [
        { path: JetBrainsMono_400Regular, weight: 400, style: 'normal' },
        { path: JetBrainsMono_500Medium, weight: 500, style: 'normal' },
        { path: JetBrainsMono_600SemiBold, weight: 600, style: 'normal' },
      ],
    },
  ]);

  const [iconsLoaded, iconError] = useFonts(Ionicons.font);

  const ready = (fontsLoaded || Boolean(fontError)) && (iconsLoaded || Boolean(iconError));

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <FarmCrewProvider>
      <AppShell />
    </FarmCrewProvider>
  );
}

function AppShell() {
  const { user, authReady } = useFarmCrew();
  const pathname = usePathname();
  const needsAuthRedirect = !authReady || (!user.authenticated && pathname !== '/auth');

  useEffect(() => {
    if (!authReady) return;
    if (!user.authenticated && pathname !== '/auth') {
      router.replace('/auth');
    }
  }, [authReady, pathname, user.authenticated]);

  return (
    <>
      <StatusBar style={pathname === '/auth' ? 'light' : 'dark'} />
      <View style={styles.root}>
        <Tabs style={styles.tabs}>
          <TabSlot style={styles.tabSlot} />
          <FloatingDock />
          <TabList style={styles.hiddenList}>
            <TabTrigger name="index" href="/" />
            <TabTrigger name="agents" href="/agents" />
            <TabTrigger name="history" href="/history" />
            <TabTrigger name="settings" href="/settings" />
            <TabTrigger name="monitoring" href="/monitoring" />
            <TabTrigger name="auth" href="/auth" />
          </TabList>
        </Tabs>
        {user.authenticated ? (
          <>
            <QuickActionSheet />
            <PodPairingSheet />
          </>
        ) : null}
        {needsAuthRedirect ? (
          <View pointerEvents="auto" style={[StyleSheet.absoluteFill, styles.authGateCover]} />
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    height: '100%',
    minHeight: 0,
    backgroundColor: '#F1F7ED',
  },
  tabs: {
    flex: 1,
    height: '100%',
    minHeight: 0,
  },
  tabSlot: {
    flex: 1,
    height: '100%',
    minHeight: 0,
    overflow: 'hidden',
  },
  hiddenList: {
    display: 'none',
  },
  authGateCover: {
    backgroundColor: '#0A120D',
  },
});
