import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MessageSquare, Send, Sparkles, X } from 'lucide-react-native';
import { api } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText } from '@/components/ui';
import { radius, type } from '@/theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Message = { id: string; role: 'user' | 'assistant'; text: string };

const suggestions = [
  'Which products are my top sellers this month?',
  'How much am I owed right now?',
  'What should I restock first?',
  'Any products expiring soon?',
];

export function ShopAssistantWidget() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [asking, setAsking] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (open) requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }, [messages, asking, open]);

  const send = async (text = question) => {
    const nextQuestion = text.trim();
    if (!nextQuestion || asking || !currentShop) return;
    const history = messages.map((message) => ({ role: message.role, content: message.text }));
    const userMessage: Message = { id: `user-${Date.now()}`, role: 'user', text: nextQuestion };
    setMessages((current) => [...current, userMessage]);
    setQuestion('');
    setAsking(true);
    try {
      const result = await api.ai.assistant(currentShop.id, nextQuestion, history);
      setMessages((current) => [...current, { id: `assistant-${Date.now()}`, role: 'assistant', text: result.answer }]);
    } catch {
      setMessages((current) => [...current, { id: `assistant-${Date.now()}`, role: 'assistant', text: 'Sorry, I could not answer that right now. Try again in a moment.' }]);
    } finally {
      setAsking(false);
    }
  };

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Open shop assistant" onPress={() => setOpen(true)} style={({ pressed }) => [styles.fab, { bottom: Math.max(16, insets.bottom + 10), backgroundColor: theme.brand, opacity: pressed ? 0.8 : 1 }]}>
      <MessageSquare size={25} color="#fff" />
    </Pressable>
    <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.modalRoot}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} onPress={() => setOpen(false)} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.sheetWrap, { paddingBottom: Math.max(12, insets.bottom) }]} pointerEvents="box-none">
          <View style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <LinearGradient colors={[theme.brand, '#3730a3']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.chatHeader}>
              <Sparkles size={20} color="#fff" />
              <View style={{ flex: 1 }}><AppText style={[type.bodyMedium, { color: '#fff' }]}>Shop Assistant</AppText><AppText style={[type.caption, { color: '#dbeafe' }]}>Ask about your shop’s data</AppText></View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close shop assistant" onPress={() => setOpen(false)} style={({ pressed }) => [styles.close, { opacity: pressed ? 0.7 : 1 }]}><X size={20} color="#fff" /></Pressable>
            </LinearGradient>
            <ScrollView ref={scrollRef} contentContainerStyle={styles.chatBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {messages.length === 0 ? <View style={{ gap: 12 }}><AppText style={{ color: theme.textMuted }}>Hi! Ask me anything about your shop — sales, stock, debtors, or expiring products.</AppText><View style={{ gap: 8 }}>{suggestions.map((suggestion) => <Pressable key={suggestion} onPress={() => void send(suggestion)} style={({ pressed }) => [styles.suggestion, { backgroundColor: theme.surfaceMuted, opacity: pressed ? 0.72 : 1 }]}><AppText style={[type.caption, { color: theme.text }]}>{suggestion}</AppText></Pressable>)}</View></View> : messages.map((message) => <View key={message.id} style={[styles.messageRow, { justifyContent: message.role === 'user' ? 'flex-end' : 'flex-start' }]}><View style={[styles.message, { backgroundColor: message.role === 'user' ? theme.brand : theme.surfaceMuted, borderColor: message.role === 'user' ? theme.brand : theme.border }]}><AppText style={{ color: message.role === 'user' ? '#fff' : theme.text }}>{message.text}</AppText></View></View>)}
              {asking ? <View style={styles.messageRow}><View style={[styles.message, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}><AppText style={{ color: theme.textMuted }}>Thinking…</AppText></View></View> : null}
            </ScrollView>
            <View style={[styles.composer, { borderTopColor: theme.border }]}>
              <TextInput value={question} onChangeText={setQuestion} onSubmitEditing={() => void send()} editable={!asking} maxLength={1000} placeholder="Ask about your shop…" placeholderTextColor={theme.textSubtle} selectionColor={theme.brand} style={[styles.composerInput, type.body, { color: theme.text, backgroundColor: theme.surfaceMuted }]} />
              <Pressable accessibilityRole="button" accessibilityLabel="Send question" disabled={asking || !question.trim() || !currentShop} onPress={() => void send()} style={({ pressed }) => [styles.send, { backgroundColor: theme.brand, opacity: asking || !question.trim() || !currentShop ? 0.45 : pressed ? 0.75 : 1 }]}><Send size={17} color="#fff" /></Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 18, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', elevation: 8, shadowColor: '#111827', shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetWrap: { width: '100%', paddingHorizontal: 12 },
  sheet: { width: '100%', maxHeight: '78%', borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  chatHeader: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15, paddingVertical: 12 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  chatBody: { gap: 10, padding: 14 },
  suggestion: { minHeight: 38, borderRadius: radius.md, paddingHorizontal: 11, paddingVertical: 9, justifyContent: 'center' },
  messageRow: { flexDirection: 'row' },
  message: { maxWidth: '86%', borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 9 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, padding: 10 },
  composerInput: { flex: 1, minHeight: 42, borderRadius: radius.md, paddingHorizontal: 11, paddingVertical: 8 },
  send: { width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
