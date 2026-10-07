// 📅 우리의 날들: 그녀에 대한 날짜별 기록 (자동: 대화 속 일정·그날 기억·기분·기념일 / 직접: 스티커 + 한 줄 + 시간 칩)
// 직관·심플·아기자기: 날짜 톡 → ➕ → 스티커 고르고 한 줄 → 시간 칩 톡 → 끝. 앞날 일정은 남친이 그날 챙김(안부 예약)
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, font, radius, size } from '../theme';
import { t, type Lang } from '../i18n';
import { BackIcon, CloseIcon, NextIcon, PlusIcon } from '../icons';
import { ScreenHeader } from './ScreenHeader';
import { dayInfo, monthGrid, STICKERS, TIME_CHIPS, type CalData, type CalNote } from '../calendar';
import { dayKey } from '../mood';
import { addFollowup, eventName, listFollowups, removeFollowup } from '../proactive';
import { manualEvent } from '../schedule';
import { loadCalendar, loadMood, loadRelationship, saveCalendar } from '../storage';
import { deleteMemory, loadMemory } from '../memory/store';

interface Props {
  lang: Lang;
  name: string; // 남친 이름 (안부 알림 제목)
  onClose: () => void;
}

const uid = () => Math.random().toString(36).slice(2);
// 자동 기록(일정·기억·기분·기념일) + 직접 기록을 한 번에
const loadData = async (): Promise<CalData> => {
  const [notes, followups, mem, mood, rel] = await Promise.all([loadCalendar(), listFollowups(), loadMemory(), loadMood(), loadRelationship()]);
  return { notes, followups, memories: mem.items, mood, since: rel.since };
};
const hhmm = (ts: number) => `${String(new Date(ts).getHours()).padStart(2, '0')}:${String(new Date(ts).getMinutes()).padStart(2, '0')}`;

export function CalendarScreen({ lang, name, onClose }: Props) {
  const [today] = useState(() => dayKey(Date.now())); // 렌더 중 Date.now() 금지 (React 규칙) — 화면을 연 날 기준
  const [ym, setYm] = useState(() => ({ y: new Date().getFullYear(), m: new Date().getMonth() }));
  const [sel, setSel] = useState(today);
  const [data, setData] = useState<CalData | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState(STICKERS[0]);
  const [hour, setHour] = useState<number | null>(null);

  const reload = useCallback(() => loadData().then(setData), []);
  useEffect(() => {
    loadData().then(setData);
  }, []);

  const move = (d: number) => setYm(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 }));

  const add = async () => {
    const text = title.trim();
    if (!text || !data) return;
    const [y, m, d] = sel.split('-').map(Number);
    const ev = manualEvent(new Date(y, m - 1, d), hour != null ? { h: hour, m: 0 } : null, `${emoji}${text}`);
    const follow = ev ? await addFollowup(ev, name, lang).catch(() => null) : null; // 앞날이면 그날 남친이 챙김
    const note: CalNote = { id: uid(), date: sel, title: text, emoji, ...(hour != null ? { time: `${String(hour).padStart(2, '0')}:00` } : {}), ...(follow ? { followId: follow.id } : {}) };
    await saveCalendar([...data.notes, note]);
    setTitle('');
    setHour(null);
    setAdding(false);
    reload();
  };
  const removeNote = async (n: CalNote) => {
    if (!data) return;
    if (n.followId) await removeFollowup(n.followId);
    await saveCalendar(data.notes.filter((x) => x.id !== n.id));
    reload();
  };

  const info = data ? dayInfo(sel, data) : null;
  const week = t(lang, 'calWeek');
  const [, sm, sd] = sel.split('-').map(Number);
  const heavy = info?.mood && (info.mood.crisis || (info.mood.total >= 2 && info.mood.heavy / info.mood.total >= 0.5));

  return (
    <View style={styles.root}>
      <ScreenHeader title={t(lang, 'calTitle')} backLabel={t(lang, 'a11yBack')} onBack={onClose} />

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.monthRow}>
          <Pressable onPress={() => move(-1)} style={styles.nav} accessibilityRole="button" accessibilityLabel={t(lang, 'a11yPrev')}>
            <BackIcon size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.month}>{t(lang, 'calMonth').replace('{y}', String(ym.y)).replace('{m}', String(ym.m + 1))}</Text>
          <Pressable onPress={() => move(1)} style={styles.nav} accessibilityRole="button" accessibilityLabel={t(lang, 'a11yNext')}>
            <NextIcon size={22} color={colors.primaryText} />
          </Pressable>
        </View>

        <View style={styles.grid}>
          {[...week].map((w, i) => (
            <Text key={`w${i}`} style={[styles.week, i === 0 && styles.sun]}>
              {w}
            </Text>
          ))}
          {monthGrid(ym.y, ym.m).map((date, i) => {
            if (!date || !data) return <View key={`e${i}`} style={styles.cell} />;
            const d = dayInfo(date, data);
            const sticker = d.notes[0]?.emoji ?? (d.events.length ? '📌' : '');
            const mood = d.mood ? (d.mood.crisis || (d.mood.total >= 2 && d.mood.heavy / d.mood.total >= 0.5) ? '🩵' : '💗') : '';
            const on = date === sel;
            return (
              <Pressable key={date} onPress={() => setSel(date)} style={[styles.cell, on && styles.cellOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Text style={[styles.num, date === today && styles.today, i % 7 === 0 && styles.sun]}>{Number(date.slice(8))}</Text>
                <Text style={styles.marks}>{`${d.milestone ? '💝' : ''}${sticker}${mood}` || ' '}</Text>
              </Pressable>
            );
          })}
        </View>

        {info && (
          <View style={styles.card}>
            <Text style={styles.day}>{`${sm}/${sd} (${week[new Date(`${sel}T12:00:00`).getDay()]})`}</Text>
            {info.milestone && (
              <Text style={styles.line}>
                {'days' in info.milestone ? t(lang, 'calDays').replace('{n}', String(info.milestone.days)) : t(lang, 'calYears').replace('{n}', String(info.milestone.years))}
              </Text>
            )}
            {info.mood && <Text style={styles.line}>{heavy ? t(lang, 'calHeavy') : t(lang, 'calTalked').replace('{n}', String(info.mood.total))}</Text>}

            {(info.notes.length > 0 || info.events.length > 0) && <Text style={styles.section}>{t(lang, 'calPlans')}</Text>}
            {info.notes.map((n) => (
              <Item key={n.id} lang={lang} icon={n.emoji} text={`${n.time ? `${n.time}  ` : ''}${n.title}`} onDelete={() => removeNote(n)} />
            ))}
            {info.events.map((f) => (
              <Item key={f.id} lang={lang} icon="📌" text={`${f.event.timeKnown ? `${hhmm(f.event.start)}  ` : ''}${eventName(f, lang)}`} onDelete={() => removeFollowup(f.id).then(reload)} />
            ))}

            {info.memories.length > 0 && <Text style={styles.section}>{t(lang, 'calMemories')}</Text>}
            {info.memories.map((m) => (
              <Item key={m.id} lang={lang} icon="💭" text={m.text} onDelete={() => deleteMemory(m.id).then(reload)} />
            ))}

            {!info.notes.length && !info.events.length && !info.memories.length && !info.mood && !info.milestone && !adding && (
              <Text style={styles.empty}>{t(lang, 'calEmpty')}</Text>
            )}

            {adding ? (
              <View style={styles.add}>
                {/* 스티커 32종: 한 줄 가로 스크롤 (화면은 심플하게) */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stickers} keyboardShouldPersistTaps="handled">
                  {STICKERS.map((s) => (
                    <Pressable key={s} onPress={() => setEmoji(s)} style={[styles.sticker, s === emoji && styles.stickerOn]} accessibilityLabel={s}>
                      <Text style={styles.stickerText}>{s}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <TextInput
                  style={styles.input}
                  value={title}
                  onChangeText={(v) => setTitle(v.slice(0, 40))}
                  placeholder={t(lang, 'calAddPh')}
                  placeholderTextColor={colors.sub}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={add}
                />
                <View style={styles.row}>
                  {[null, ...TIME_CHIPS].map((h) => (
                    <Pressable key={String(h)} onPress={() => setHour(h)} style={[styles.chip, h === hour && styles.chipOn]}>
                      <Text style={[styles.chipText, h === hour && styles.chipTextOn]}>{h == null ? t(lang, 'calNoTime') : t(lang, 'calHour').replace('{h}', String(h))}</Text>
                    </Pressable>
                  ))}
                </View>
                {sel >= today && <Text style={styles.care}>{t(lang, 'calWillCare')}</Text>}
                <Pressable onPress={add} disabled={!title.trim()} style={[styles.save, !title.trim() && styles.off]} accessibilityRole="button">
                  <Text style={styles.saveText}>{`${emoji} OK`}</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={() => setAdding(true)} style={styles.plus} accessibilityRole="button" accessibilityLabel={t(lang, 'a11yAdd')}>
                <PlusIcon />
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

// 지우기는 두 번 톡 (첫 톡 → "지울까?") — 기억 삭제는 AI 기억에서도 지워져 되돌릴 수 없음
function Item({ lang, icon, text, onDelete }: { lang: Lang; icon: string; text: string; onDelete: () => void }) {
  const [ask, setAsk] = useState(false);
  return (
    <View style={styles.item}>
      <Text style={styles.itemIcon}>{icon}</Text>
      <Text style={styles.itemText}>{text}</Text>
      <Pressable onPress={() => (ask ? onDelete() : setAsk(true))} style={styles.del} accessibilityRole="button" accessibilityLabel={t(lang, ask ? 'delAsk' : 'del')}>
        {ask ? <Text style={styles.delAsk}>{t(lang, 'delAsk')}</Text> : <CloseIcon />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 16, paddingBottom: 48 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginVertical: 8 },
  nav: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  month: { fontFamily: font, fontSize: size.title, fontWeight: '800', color: colors.text, minWidth: 120, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.surface, borderRadius: radius.card, padding: 8, borderWidth: 1, borderColor: colors.border },
  week: { width: '14.28%', textAlign: 'center', fontFamily: font, fontSize: size.meta, fontWeight: '700', color: colors.sub, paddingVertical: 6 },
  cell: { width: '14.28%', aspectRatio: 0.9, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 6, borderRadius: 14 },
  cellOn: { backgroundColor: colors.bubbleBf },
  num: { fontFamily: font, fontSize: size.small, color: colors.text, width: 28, height: 28, lineHeight: 28, textAlign: 'center', borderRadius: 14, overflow: 'hidden' },
  today: { backgroundColor: colors.primary, color: colors.onPrimary, fontWeight: '800' },
  sun: { color: colors.primaryText },
  marks: { fontSize: 10, marginTop: 2 },
  card: { marginTop: 14, backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, borderWidth: 1, borderColor: colors.border },
  day: { fontFamily: font, fontSize: size.title, fontWeight: '800', color: colors.text, marginBottom: 6 },
  line: { fontFamily: font, fontSize: size.small, color: colors.text, marginTop: 4 },
  section: { fontFamily: font, fontSize: size.meta, fontWeight: '800', color: colors.sub, marginTop: 16, marginBottom: 4, letterSpacing: 0.3 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingLeft: 12, marginTop: 6, borderRadius: 14, backgroundColor: colors.bg },
  itemIcon: { fontSize: 18 },
  itemText: { flex: 1, fontFamily: font, fontSize: size.small, color: colors.text, paddingVertical: 8 },
  del: { minWidth: 44, height: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  delAsk: { fontFamily: font, fontSize: size.caption, fontWeight: '700', color: colors.danger },
  empty: { fontFamily: font, fontSize: size.small, color: colors.sub, marginTop: 8 },
  plus: { alignSelf: 'center', marginTop: 16, width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  add: { marginTop: 14, gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stickers: { gap: 6, paddingVertical: 2 },
  sticker: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  stickerOn: { backgroundColor: colors.bubbleBf, borderWidth: 2, borderColor: colors.primary },
  stickerText: { fontSize: 20 },
  input: { minHeight: 48, borderRadius: 16, backgroundColor: colors.bg, paddingHorizontal: 14, fontFamily: font, fontSize: size.body, color: colors.text },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.bg },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontFamily: font, fontSize: size.caption, color: colors.text },
  chipTextOn: { color: colors.onPrimary, fontWeight: '700' },
  care: { fontFamily: font, fontSize: size.caption, color: colors.primaryText },
  save: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 22, backgroundColor: colors.primary },
  off: { opacity: 0.35 },
  saveText: { fontFamily: font, color: colors.onPrimary, fontWeight: '800', fontSize: size.small },
});
