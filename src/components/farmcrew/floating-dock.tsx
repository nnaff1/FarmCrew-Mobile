import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname } from 'expo-router';
import { TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import React, { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiquidGlassSurface } from '@/components/farmcrew/liquid-glass-surface';
import { DockShadow, FarmColors, FarmFonts } from '@/constants/farmcrew-theme';
import { useFarmCrew } from '@/store/farmcrew-store';

type DockTabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & {
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
    label: string;
    badgeCount?: number;
  };

function DockTabButton({
  icon,
  activeIcon,
  label,
  badgeCount = 0,
  isFocused,
  ...props
}: DockTabButtonProps) {
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}>
      <View style={[styles.iconBox, isFocused && styles.iconBoxActive]}>
        <Ionicons
          name={isFocused ? activeIcon : icon}
          size={19}
          color={isFocused ? FarmColors.emeraldDark : FarmColors.inkSecondary}
        />
        {badgeCount > 0 ? <View style={styles.badgeDot} /> : null}
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.tabLabel,
          isFocused ? styles.tabLabelActive : styles.tabLabelInactive,
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Floating frosted glass pill bottom navigation bar with a raised circular
 * botanical-green center action button.
 */
export function FloatingDock() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { pendingApprovals, setQuickSheetOpen, emergencyLocked } = useFarmCrew();

  if (pathname === '/monitoring' || pathname === '/auth') {
    return null;
  }

  const bottomOffset = Math.max(insets.bottom, 12);

  const dockContent = (
    <View style={styles.dockInner}>
      <TabTrigger name="index" asChild>
        <DockTabButton
          icon="home-outline"
          activeIcon="home"
          label="Status"
        />
      </TabTrigger>

      <TabTrigger name="agents" asChild>
        <DockTabButton
          icon="pulse-outline"
          activeIcon="pulse"
          label="Agen"
          badgeCount={pendingApprovals.length}
        />
      </TabTrigger>

      <View style={styles.centerSpacer} />

      <TabTrigger name="history" asChild>
        <DockTabButton
          icon="list-outline"
          activeIcon="list"
          label="Riwayat"
        />
      </TabTrigger>

      <TabTrigger name="settings" asChild>
        <DockTabButton
          icon="options-outline"
          activeIcon="options"
          label="Setelan"
        />
      </TabTrigger>
    </View>
  );

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: bottomOffset }]}>
      <View style={[styles.pillContainer, DockShadow]}>
        <LiquidGlassSurface
          intensity={72}
          glassStyle="regular"
          tintColor="rgba(255, 255, 255, 0.16)"
          sheenColors={[
            'rgba(255, 255, 255, 0.72)',
            'rgba(255, 255, 255, 0.14)',
            'rgba(255, 255, 255, 0.04)',
            'rgba(255, 255, 255, 0.36)',
          ]}
          androidFallbackColor="rgba(248, 252, 246, 0.84)"
          style={styles.pillBlur}>
          {dockContent}
        </LiquidGlassSurface>
      </View>

      <Pressable
        onPress={() => setQuickSheetOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Buka Aksi Cepat & Kontrol"
        style={({ pressed }) => [
          styles.centerButtonWrap,
          DockShadow,
          pressed && styles.centerButtonPressed,
        ]}>
        <LiquidGlassSurface
          intensity={70}
          tintColor="rgba(255, 255, 255, 0.22)"
          sheenColors={[
            'rgba(255, 255, 255, 0.75)',
            'rgba(255, 255, 255, 0.18)',
            'rgba(255, 255, 255, 0.38)',
          ]}
          androidFallbackColor="rgba(255, 255, 255, 0.78)"
          style={styles.centerButtonRing}>
          <LinearGradient
            colors={
              emergencyLocked
                ? ['#EF4444', '#B91C1C']
                : [FarmColors.limeBright, FarmColors.emeraldDeep]
            }
            start={{ x: 0.15, y: 0.1 }}
            end={{ x: 0.85, y: 0.9 }}
            style={styles.centerButtonGradient}>
            <Ionicons
              name={emergencyLocked ? 'warning' : 'scan-outline'}
              size={24}
              color="#FFFFFF"
            />
          </LinearGradient>
        </LiquidGlassSurface>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },
  pillContainer: {
    width: '100%',
    maxWidth: 520,
    borderRadius: 34,
    overflow: 'hidden',
    borderWidth: 1.3,
    borderColor: 'rgba(255, 255, 255, 0.88)',
  },
  pillBlur: {
    borderRadius: 34,
  },
  dockInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    height: 64,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 2,
  },
  pressed: {
    opacity: 0.65,
  },
  iconBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 13,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconBoxActive: {
    backgroundColor: 'rgba(218, 248, 184, 0.42)',
    borderColor: 'rgba(255, 255, 255, 0.90)',
  },
  badgeDot: {
    position: 'absolute',
    top: 1,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: FarmColors.dangerBg,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  tabLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 11,
    letterSpacing: -0.1,
  },
  tabLabelActive: {
    fontWeight: '600',
    color: FarmColors.ink,
  },
  tabLabelInactive: {
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  centerSpacer: {
    width: 68,
  },
  centerButtonWrap: {
    position: 'absolute',
    top: -16,
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: 'rgba(255, 255, 255, 0.92)',
  },
  centerButtonRing: {
    flex: 1,
    borderRadius: 32,
    padding: 4,
  },
  centerButtonPressed: {
    transform: [{ scale: 0.94 }],
  },
  centerButtonGradient: {
    flex: 1,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
