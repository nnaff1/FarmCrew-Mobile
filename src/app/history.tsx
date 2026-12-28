import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { FarmColors, FarmFonts, FarmRadius, FarmShadow } from '@/constants/farmcrew-theme';
import { ActuatorLog, useFarmCrew } from '@/store/farmcrew-store';

type LogFilter = 'all' | 'agent' | 'user' | 'blocked';

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const { activePod, logs } = useFarmCrew();
  const [filter, setFilter] = useState<LogFilter>('all');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    if (filter === 'blocked') return logs.filter((l) => l.status === 'blocked' || l.status === 'rejected');
    return logs.filter((l) => l.triggeredBy === filter);
  }, [filter, logs]);

  const handleExportCsv = async () => {
    const escapeCsv = (val: string | number) =>
      `"${String(val).replace(/"/g, '""')}"`;
    const header = 'timestamp,pod,target,label,duration_sec,triggered_by,status,note';
    const rows = filteredLogs.map((l) =>
      [
        l.timestamp,
        activePod.name,
        l.target,
        l.label,
        l.durationSec,
        l.triggeredBy,
        l.status,
        l.note,
      ]
        .map(escapeCsv)
        .join(','),
    );
    const csv = [header, ...rows].join('\n');

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `farmcrew-logs-${activePod.id}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExportStatus(`Berhasil mengunduh ${filteredLogs.length} baris log CSV.`);
      return;
    }

    try {
      await Share.share({
        title: `FarmCrew Audit Logs (${activePod.name})`,
        message: csv,
      });
      setExportStatus(`Log CSV (${filteredLogs.length} baris) siap dibagikan.`);
    } catch {
      setExportStatus('Gagal membagikan file CSV.');
    }
  };

  return (
    <View style={styles.root}>
      <AtmosphericBackdrop />

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 8, 20),
            paddingBottom: Math.max(insets.bottom + 104, 118),
          },
        ]}>
        <View style={styles.headerRow}>
          <View style={styles.header}>
            <Text style={styles.screenTitle}>Riwayat Aktuator</Text>
            <Text style={styles.screenSub}>
              Menampilkan {filteredLogs.length} dari maks 20 log aktivitas terakhir
            </Text>
          </View>
          <Pressable
            onPress={handleExportCsv}
            style={({ pressed }) => [styles.csvBtn, FarmShadow, pressed && { opacity: 0.85 }]}>
            <Ionicons name="download-outline" size={14} color={FarmColors.emeraldDark} />
            <Text style={styles.csvBtnText}>Ekspor CSV</Text>
          </Pressable>
        </View>

        {exportStatus ? (
          <View style={styles.exportBanner}>
            <Ionicons name="checkmark-circle-outline" size={14} color={FarmColors.emeraldDark} />
            <Text style={styles.exportBannerText}>{exportStatus}</Text>
          </View>
        ) : null}

        {/* Pill filter track */}
        <View style={[styles.filterTrack, FarmShadow]}>
          {(
            [
              { key: 'all', label: 'Semua' },
              { key: 'agent', label: 'Agen AI' },
              { key: 'user', label: 'Manual' },
              { key: 'blocked', label: 'Diblokir' },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}>
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Log cards */}
        <View style={styles.listGap}>
          {filteredLogs.length === 0 ? (
            <GlassCard>
              <Text style={styles.emptyText}>Belum ada catatan aktivitas untuk filter ini.</Text>
            </GlassCard>
          ) : (
            filteredLogs.map((log) => <LogItemCard key={log.id} item={log} />)
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function LogItemCard({ item }: { item: ActuatorLog }) {
  const statusColor =
    item.status === 'executed' || item.status === 'approved'
      ? FarmColors.dotOptimal
      : item.status === 'blocked' || item.status === 'rejected'
        ? FarmColors.dotDanger
        : FarmColors.dotWarning;

  const iconName: keyof typeof Ionicons.glyphMap =
    item.target === 'pump_dose'
      ? 'water-outline'
      : item.target === 'pump_circ'
        ? 'sync-outline'
        : item.target === 'fan'
          ? 'snow-outline'
          : item.target === 'light'
            ? 'sunny-outline'
            : 'shield-outline';

  return (
    <GlassCard style={styles.logCard}>
      <View style={styles.logRow}>
        <View style={styles.logIconCircle}>
          <Ionicons name={iconName} size={18} color={FarmColors.emeraldDark} />
        </View>

        <View style={styles.logMain}>
          <View style={styles.logTitleRow}>
            <Text style={styles.logTitle} numberOfLines={1}>
              {item.label}
            </Text>
            <Text style={styles.logTime}>{item.timestamp}</Text>
          </View>
          <Text style={styles.logNote}>{item.note}</Text>

          <View style={styles.tagRow}>
            <View style={styles.metaChip}>
              <Text style={styles.metaChipText}>
                Pemicu: {item.triggeredBy.toUpperCase()}
              </Text>
            </View>
            {item.durationSec > 0 ? (
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>{item.durationSec} dtk</Text>
              </View>
            ) : null}
            <View style={[styles.statusBadge, { backgroundColor: `${statusColor}1F` }]}>
              <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.statusText, { color: statusColor }]}>
                {item.status.toUpperCase()}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    height: '100%',
    minHeight: 0,
  },
  scrollView: {
    flex: 1,
    minHeight: 0,
  },
  scrollContent: {
    paddingHorizontal: 18,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  header: {
    flex: 1,
    gap: 2,
  },
  csvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: FarmRadius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.94)',
  },
  csvBtnText: {
    fontFamily: FarmFonts.sans,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  exportBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(218, 248, 184, 0.75)',
    borderRadius: FarmRadius.sm,
    borderWidth: 1,
    borderColor: FarmColors.limeMid,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  exportBannerText: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  screenTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 22,
    fontWeight: '600',
    color: FarmColors.ink,
    letterSpacing: -0.4,
  },
  screenSub: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
  },
  filterTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.48)',
    borderRadius: FarmRadius.pill,
    padding: 4,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    gap: 4,
  },
  filterPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: FarmRadius.pill,
  },
  filterPillActive: {
    backgroundColor: '#FFFFFF',
  },
  filterText: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  filterTextActive: {
    color: FarmColors.ink,
    fontWeight: '600',
  },
  listGap: {
    gap: 10,
  },
  emptyText: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    color: FarmColors.inkSecondary,
    textAlign: 'center',
  },
  logCard: {
    borderRadius: FarmRadius.md,
  },
  logRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  logIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EAF7D8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  logMain: {
    flex: 1,
    gap: 4,
  },
  logTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  logTitle: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 14,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  logTime: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  logNote: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    color: FarmColors.inkSecondary,
    lineHeight: 17,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  metaChip: {
    backgroundColor: 'rgba(24, 36, 27, 0.06)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: FarmRadius.pill,
  },
  metaChipText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: FarmRadius.pill,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '600',
  },
});
